#!/usr/bin/env node
/* 可观测性冒烟：/api/metrics 上报 → /api/metrics/summary 聚合 → /metrics Prometheus 暴露
 * 使用独立网关与临时 METRICS_FILE，不污染真实数据。
 *
 * 用法：node tests/metrics-smoke.mjs
 * 产物：tests/results-metrics.json
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chan-metrics-'));
const METRICS_FILE = path.join(TMP, 'metrics.json');

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const p = srv.address().port;
      srv.close(() => resolve(p));
    });
  });
}

const result = { startedAt: new Date().toISOString(), checks: {}, errors: [] };
let ok = true;
const check = (name, cond, extra) => {
  result.checks[name] = cond ? true : { pass: false, extra: extra === undefined ? null : extra };
  if (!cond) { ok = false; result.errors.push(name); }
};

async function json(url, opts) {
  const res = await fetch(url, opts);
  let body = {};
  try { body = await res.json(); } catch (_) { }
  return { status: res.status, body };
}

let gateway = null;
try {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  gateway = spawn(process.execPath, [path.join(ROOT, 'server', 'index.mjs')], {
    cwd: path.join(ROOT, 'server'),
    env: { ...process.env, PORT: String(port), WORKER_PORT_BASE: String(port + 500), METRICS_FILE, METRICS_SAVE_MS: '250', ADMIN_TOKEN: 'x' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let gwOut = '';
  gateway.stdout.on('data', (d) => { gwOut += d; });
  gateway.stderr.on('data', (d) => { gwOut += d; });

  let ready = false;
  for (let i = 0; i < 80; i++) {
    try {
      const h = await json(base + '/health');
      if (h.status === 200 && h.body.ok) { ready = true; break; }
    } catch (_) { }
    await sleep(250);
  }
  if (!ready) throw new Error('gateway not ready: ' + gwOut.slice(-600));

  const samples = [
    { sid: 'smoke-a', device: 'mobile', webgl: 2, quality: 'high', load: 1200, fps: 58, fpsMin: 40, crash: 0, errors: [], online: 1 },
    { sid: 'smoke-b', device: 'mobile', webgl: 2, quality: 'low', load: 3000, fps: 44, fpsMin: 28, crash: 0, errors: ['WebGL context lost'], online: 1 },
    { sid: 'smoke-c', device: 'desktop', webgl: 2, quality: 'high', load: 700, fps: 60, fpsMin: 55, crash: 1, errors: [], online: 1 }
  ];
  for (const s of samples) {
    const r = await json(base + '/api/metrics', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s)
    });
    check('ingest_' + s.sid, r.status === 200 && r.body.ok === true, r.status);
  }

  const sum = await json(base + '/api/metrics/summary');
  check('summary_ok', sum.status === 200 && sum.body.sessions === 3, sum.status);
  check('summary_crash_rate', Math.abs(sum.body.crashRate - 1 / 3) < 0.01, sum.body.crashRate);
  check('summary_fps', sum.body.fpsAvg > 0 && sum.body.fpsP50 > 0, sum.body.fpsAvg);
  check('summary_load_p95', sum.body.loadP95 >= sum.body.loadP50 && sum.body.loadP95 > 0, [sum.body.loadP50, sum.body.loadP95]);
  check('summary_devices', sum.body.byDevice.mobile === 2 && sum.body.byDevice.desktop === 1, sum.body.byDevice);
  check('summary_top_errors', (sum.body.topErrors || []).some((e) => String(e.msg).includes('WebGL')), sum.body.topErrors);

  const prom = await fetch(base + '/metrics');
  const text = await prom.text();
  check('prom_up', prom.status === 200 && /^chan_up 1$/m.test(text));
  check('prom_crash_rate', /^chan_crash_rate 0\.3333$/m.test(text), text.match(/^chan_crash_rate .*$/m));
  check('prom_devices', /chan_sessions_by_device\{device="mobile"\} 2/.test(text) && /chan_sessions_by_device\{device="desktop"\} 1/.test(text));
  check('prom_has_help_type', /# HELP chan_online_current/.test(text) && /# TYPE chan_online_current gauge/.test(text));
  check('prom_no_secrets', !text.includes('smoke-a') && !text.includes('Authorization'));

  const dash = await fetch(base + '/admin/metrics.html');
  const dashHtml = await dash.text();
  check('dashboard_served', dash.status === 200 && dashHtml.includes('运行看板') && dashHtml.includes('/api/metrics/summary'), dash.status);

  /* 落盘检查：metrics.json 只含白名单字段 */
  await sleep(300);
  const persisted = fs.existsSync(METRICS_FILE) ? JSON.parse(fs.readFileSync(METRICS_FILE, 'utf8') || '{}') : {};
  result.persistedSessions = Object.keys(persisted).length;
  check('persisted_whitelist', result.persistedSessions === 3 && Object.keys(persisted).every((k) => !('wish' in persisted[k]) && !('nick' in persisted[k])), result.persistedSessions);
} catch (e) {
  ok = false;
  result.errors.push(String(e && e.message || e));
} finally {
  if (gateway) {
    try { gateway.kill('SIGTERM'); } catch (_) { }
    await sleep(800);
    try { gateway.kill(); } catch (_) { }
  }
  fs.rmSync(TMP, { recursive: true, force: true });
  result.ok = ok;
  result.finishedAt = new Date().toISOString();
  const out = path.join(ROOT, 'tests', 'results-metrics.json');
  fs.writeFileSync(out, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = ok ? 0 : 1;
}
