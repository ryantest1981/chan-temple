#!/usr/bin/env node
/* 回滚演练（本地可执行）：
 * 1) 构建版本 A → 校验 build-manifest 完整性 → 存为回滚快照
 * 2) 构建版本 B（覆盖发布目录）
 * 3) 执行回滚：把快照还原为发布目录
 * 4) 静态服务发布目录，校验首页版本号与文件哈希一致
 * 5) 记录「发现问题 → 恢复旧版」耗时，断言 ≤ 5 分钟
 *
 * 用法：node tests/rollback-drill.mjs [--keep]
 * 产物：tests/results-rollback.json
 */
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const BUILD = path.join(ROOT, 'deploy', 'scripts', 'build-static.mjs');
const KEEP = process.argv.includes('--keep');
const LIMIT_MS = 5 * 60 * 1000;
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'chan-rollback-'));
const LIVE = path.join(WORK, 'live');       // 模拟线上发布目录
const RELEASES = path.join(WORK, 'releases');
fs.mkdirSync(RELEASES, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);

function runBuild(outDir, version) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [BUILD, '--out', outDir], {
      cwd: ROOT,
      env: { ...process.env, BUILD_VERSION: version },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { out += d; });
    p.on('error', reject);
    p.on('exit', (code) => (code === 0 ? resolve(out) : reject(new Error('build failed: ' + out.slice(-800)))));
  });
}

function sha16(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 16);
}

function verifyManifest(dir) {
  const mf = JSON.parse(fs.readFileSync(path.join(dir, 'build-manifest.json'), 'utf8'));
  const bad = [];
  for (const f of mf.files || []) {
    const p = path.join(dir, f.path);
    if (!fs.existsSync(p)) { bad.push('missing ' + f.path); continue; }
    if (sha16(p) !== f.sha256) bad.push('hash ' + f.path);
  }
  return { version: mf.version, builtAt: mf.builtAt, files: (mf.files || []).length, bad };
}

function copyDir(src, dst) {
  fs.rmSync(dst, { recursive: true, force: true });
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const a = path.join(src, ent.name);
    const b = path.join(dst, ent.name);
    if (ent.isDirectory()) copyDir(a, b);
    else fs.copyFileSync(a, b);
  }
}

function serve(dir) {
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8' };
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = u === '/' ? 'index.html' : u.slice(1);
      const file = path.resolve(dir, rel);
      if (!file.startsWith(dir + path.sep) || !fs.existsSync(file)) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(fs.readFileSync(file));
    });
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

async function fetchText(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(url + ' -> ' + res.status);
  return res.text();
}

const result = { startedAt: new Date().toISOString(), steps: [], ok: false };

try {
  const verA = 'rollback-a-' + Date.now();
  const verB = 'rollback-b-' + Date.now();

  let t = Date.now();
  await runBuild(LIVE, verA);
  const mfA = verifyManifest(LIVE);
  if (mfA.bad.length) throw new Error('版本 A 清单校验失败: ' + mfA.bad.join(', '));
  const snapA = path.join(RELEASES, verA);
  copyDir(LIVE, snapA);
  result.steps.push({ step: 'build-A', version: mfA.version, files: mfA.files, ms: Date.now() - t });
  log('build-A', mfA.version, mfA.files, 'files ok');

  t = Date.now();
  await runBuild(LIVE, verB);
  const mfB = verifyManifest(LIVE);
  if (mfB.bad.length) throw new Error('版本 B 清单校验失败: ' + mfB.bad.join(', '));
  copyDir(LIVE, path.join(RELEASES, verB));
  result.steps.push({ step: 'build-B(坏版本)', version: mfB.version, files: mfB.files, ms: Date.now() - t });
  log('build-B', mfB.version, 'files ok');

  /* ---- 回滚计时开始 ---- */
  const t0 = Date.now();
  copyDir(snapA, LIVE);
  const mfR = verifyManifest(LIVE);
  if (mfR.bad.length) throw new Error('回滚后清单校验失败: ' + mfR.bad.join(', '));

  const srv = await serve(LIVE);
  const port = srv.address().port;
  const base = `http://127.0.0.1:${port}`;
  const html = await fetchText(base + '/');
  const cfg = await fetchText(base + '/runtime-config.js');
  const sw = await fetchText(base + '/sw.js');
  const liveMf = JSON.parse(await fetchText(base + '/build-manifest.json'));
  if (srv.closeAllConnections) srv.closeAllConnections();
  await new Promise((r) => srv.close(r));

  const checks = {
    versionRestored: mfR.version === mfA.version,
    servedManifestVersion: liveMf.version === mfA.version,
    htmlBoot: html.includes('id="splash"'),
    runtimeConfigVersion: cfg.includes(mfA.version),
    swVersion: sw.includes(mfA.version),
    hashOk: mfR.bad.length === 0
  };
  const elapsed = Date.now() - t0;
  result.steps.push({ step: 'rollback', from: mfB.version, to: mfR.version, checks, ms: elapsed });
  result.versionRestored = checks.versionRestored && checks.servedManifestVersion && checks.htmlBoot && checks.runtimeConfigVersion && checks.swVersion && checks.hashOk;
  result.elapsedMs = elapsed;
  result.limitMs = LIMIT_MS;
  result.ok = result.versionRestored && elapsed <= LIMIT_MS;
  if (!result.ok) throw new Error('回滚校验未通过: ' + JSON.stringify(checks));
  log('rollback ok in', elapsed, 'ms');
} catch (e) {
  result.error = String(e && e.message || e);
  console.error('rollback drill FAILED:', result.error);
} finally {
  result.finishedAt = new Date().toISOString();
  const out = path.join(ROOT, 'tests', 'results-rollback.json');
  fs.writeFileSync(out, JSON.stringify(result, null, 2));
  if (!KEEP) fs.rmSync(WORK, { recursive: true, force: true });
  else console.log('kept drill dir:', WORK);
  console.log('wrote', out);
  process.exitCode = result.ok ? 0 : 1;
}
