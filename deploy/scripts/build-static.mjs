#!/usr/bin/env node
/* =====================================================================
   禅意佛堂 · 静态前端构建（Vercel / Netlify / 任意 CDN）
   ---------------------------------------------------------------------
   用法：
     node deploy/scripts/build-static.mjs
     node deploy/scripts/build-static.mjs --out dist

   环境变量：
     PUBLIC_API_BASE   https://api.example.com
     PUBLIC_WS_BASE    wss://api.example.com（默认由 API_BASE 推导）
     PUBLIC_ASSET_BASE ""（子路径 / CDN 前缀）
     PUBLIC_NET_MODE   do | colyseus
     PUBLIC_START_AREA hall | out | zen | court | pagoda（默认 hall）
     PUBLIC_ANALYTICS  1 | 0
     BUILD_VERSION     自定义版本号（默认时间戳）

   产物：
     dist/index.html  runtime-config.js  sw.js  manifest.webmanifest
     dist/vendor/*    three / colyseus / socket.io 同源兜底
     dist/do-transport.js  dist/icons/*
     dist/vercel.json  dist/netlify.toml  dist/_headers  dist/_redirects
     dist/build-manifest.json（文件 SHA-256，便于回滚核对）
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const SERVER = path.join(ROOT, 'server');
const FRONTEND = path.join(ROOT, 'deploy', 'frontend');

function arg(name, dft) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : dft;
}
const OUT = path.resolve(ROOT, arg('out', 'dist'));

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}
function rmrf(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}
function copyFile(src, dest) {
  if (!fs.existsSync(src)) throw new Error('缺少文件: ' + src);
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
}
function writeFile(dest, data) {
  ensureDir(path.dirname(dest));
  fs.writeFileSync(dest, data);
}
function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 16);
}
function walk(dir, base) {
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const rel = base ? base + '/' + name : name;
    const st = fs.statSync(full);
    if (st.isDirectory()) out.push(...walk(full, rel));
    else out.push({ rel, size: st.size });
  }
  return out;
}
function normalizeBase(v) {
  return String(v || '').trim().replace(/\/+$/, '');
}
function wsFromApi(api) {
  const s = normalizeBase(api);
  if (!s) return '';
  return s.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
}

const API_BASE = normalizeBase(process.env.PUBLIC_API_BASE);
const WS_BASE = normalizeBase(process.env.PUBLIC_WS_BASE || wsFromApi(API_BASE));
const ASSET_BASE = normalizeBase(process.env.PUBLIC_ASSET_BASE);
// 默认 colyseus：即使没配后端，也能配合现有 Node 网关同源/跨域运行；DO 灰度时显式设 do
const NET_MODE = (process.env.PUBLIC_NET_MODE || 'colyseus').toLowerCase() === 'do' ? 'do' : 'colyseus';
const ANALYTICS = process.env.PUBLIC_ANALYTICS !== '0';
const START_AREA = ['hall', 'zen', 'court', 'out', 'pagoda'].includes(process.env.PUBLIC_START_AREA) ? process.env.PUBLIC_START_AREA : 'hall';
const VERSION = (process.env.BUILD_VERSION || new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14)).trim();

/* ---------- 清空并创建 ---------- */
rmrf(OUT);
ensureDir(OUT);

/* ---------- 1. 页面 ---------- */
let html = fs.readFileSync(path.join(ROOT, 'buddhist-hall.html'), 'utf8');
if (ASSET_BASE) {
  html = html
    .replace(/src="\/runtime-config\.js"/g, 'src="' + ASSET_BASE + '/runtime-config.js"')
    .replace(/href="\/manifest\.webmanifest"/g, 'href="' + ASSET_BASE + '/manifest.webmanifest"')
    .replace(/href="\/icons\//g, 'href="' + ASSET_BASE + '/icons/');
}
writeFile(path.join(OUT, 'index.html'), html);

/* ---------- 2. 前端资产 ---------- */
copyFile(path.join(FRONTEND, 'do-transport.js'), path.join(OUT, 'do-transport.js'));
const manifest = JSON.parse(fs.readFileSync(path.join(FRONTEND, 'manifest.webmanifest'), 'utf8'));
if (ASSET_BASE) {
  manifest.start_url = ASSET_BASE + '/?source=pwa';
  manifest.scope = ASSET_BASE + '/';
  manifest.icons = manifest.icons.map((i) => Object.assign({}, i, {
    src: i.src.startsWith('/') ? ASSET_BASE + i.src : i.src
  }));
  manifest.shortcuts = (manifest.shortcuts || []).map((s) => Object.assign({}, s, {
    url: ASSET_BASE + '/?source=shortcut',
    icons: (s.icons || []).map((i) => Object.assign({}, i, { src: ASSET_BASE + i.src }))
  }));
}
writeFile(path.join(OUT, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));
for (const name of fs.readdirSync(path.join(FRONTEND, 'icons'))) {
  copyFile(path.join(FRONTEND, 'icons', name), path.join(OUT, 'icons', name));
}

// Service Worker：替换版本号
const sw = fs.readFileSync(path.join(FRONTEND, 'sw.js'), 'utf8')
  .replace(/__BUILD_VERSION__/g, VERSION);
writeFile(path.join(OUT, 'sw.js'), sw);

/* ---------- 2.1 运营页（只读看板；写操作接口仍需令牌） ---------- */
const ADMIN = path.join(ROOT, 'deploy', 'admin');
if (fs.existsSync(ADMIN)) {
  for (const name of fs.readdirSync(ADMIN)) {
    if (!name.endsWith('.html')) continue;
    const src = fs.readFileSync(path.join(ADMIN, name), 'utf8')
      .replace(/<\/head>/i, '<script>window.__CHAN_CONFIG__=window.__CHAN_CONFIG__||{API_BASE:' +
        JSON.stringify(API_BASE || '') + '};</script>\n</head>');
    writeFile(path.join(OUT, 'admin', name), src);
  }
}

/* ---------- 3. 运行时配置 ---------- */
const cfg = {
  API_BASE, WS_BASE, ASSET_BASE, NET_MODE, START_AREA, ANALYTICS, BUILD_VERSION: VERSION
};
writeFile(
  path.join(OUT, 'runtime-config.js'),
  '/* generated by deploy/scripts/build-static.mjs */\n' +
  'window.__CHAN_CONFIG__ = ' + JSON.stringify(cfg, null, 2) + ';\n'
);

/* ---------- 4. 同源 vendor 兜底 ---------- */
const vendorMap = [
  [path.join(SERVER, 'node_modules', 'three', 'build', 'three.module.js'), 'three.module.js'],
  [path.join(SERVER, 'vendor', 'colyseus.browser.mjs'), 'colyseus.browser.mjs'],
  [path.join(SERVER, 'node_modules', 'socket.io-client', 'dist', 'socket.io.esm.min.js'), 'socket.io.esm.min.js'],
  [path.join(SERVER, 'node_modules', 'socket.io-client', 'dist', 'socket.io.min.js'), 'socket.io.min.js']
];
for (const [src, name] of vendorMap) {
  copyFile(src, path.join(OUT, 'vendor', name));
}

/* ---------- 4.1 第三方许可文本（随部署包分发） ---------- */
const LICENSE_PKGS = [
  'three', 'colyseus', 'colyseus.js', '@colyseus/schema',
  'socket.io', 'socket.io-client', 'socket.io-parser',
  'engine.io', 'engine.io-client', 'engine.io-parser',
  '@socket.io/component-emitter', 'ws', 'msgpackr'
];
ensureDir(path.join(OUT, 'LICENSES'));
const licenseRows = [];
for (const pkg of LICENSE_PKGS) {
  const dir = path.join(SERVER, 'node_modules', pkg);
  if (!fs.existsSync(dir)) continue;
  const file = fs.readdirSync(dir).find((name) => /^(LICENSE|LICENCE|COPYING)/i.test(name));
  if (!file) continue;
  const safe = pkg.replace(/[@/]/g, '_');
  const dest = path.join(OUT, 'LICENSES', safe + '-LICENSE.txt');
  copyFile(path.join(dir, file), dest);
  licenseRows.push({ pkg, file: 'LICENSES/' + safe + '-LICENSE.txt' });
}
writeFile(path.join(OUT, 'LICENSES', 'README.md'),
  '# 第三方许可\n\n' +
  '本目录随部署包分发，包含运行时/打包依赖的许可文本。\n\n' +
  '| 包 | 许可文本 |\n| --- | --- |\n' +
  licenseRows.map((r) => '| ' + r.pkg + ' | [' + r.file.split('/').pop() + '](' + r.file.split('/').pop() + ') |').join('\n') +
  '\n\nNode.js 运行时由部署环境提供，不随前端静态包分发。\n');

/* ---------- 5. 托管配置 ---------- */
copyFile(path.join(FRONTEND, 'vercel.json'), path.join(OUT, 'vercel.json'));
copyFile(path.join(FRONTEND, 'netlify.toml'), path.join(OUT, 'netlify.toml'));
copyFile(path.join(FRONTEND, '_headers'), path.join(OUT, '_headers'));
copyFile(path.join(FRONTEND, '_redirects'), path.join(OUT, '_redirects'));

writeFile(path.join(OUT, 'robots.txt'),
  'User-agent: *\nAllow: /\nSitemap: ' + (API_BASE || '') + '/sitemap.xml\n');

/* ---------- 6. 构建清单 ---------- */
const files = walk(OUT, '').map((f) => ({
  path: f.rel, size: f.size, sha256: sha256(path.join(OUT, f.rel))
}));
writeFile(path.join(OUT, 'build-manifest.json'), JSON.stringify({
  version: VERSION,
  builtAt: new Date().toISOString(),
  config: cfg,
  files
}, null, 2));

/* ---------- 7. 输出摘要 ---------- */
const total = files.reduce((s, f) => s + f.size, 0);
console.log('✔ 构建完成:', OUT);
console.log('  版本     :', VERSION);
console.log('  API_BASE :', API_BASE || '(同源)');
console.log('  WS_BASE  :', WS_BASE || '(同源)');
console.log('  NET_MODE :', NET_MODE, '| ANALYTICS:', ANALYTICS);
console.log('  文件     :', files.length, '个 /', (total / 1024).toFixed(1) + ' KB');
for (const f of files.sort((a, b) => b.size - a.size).slice(0, 8)) {
  console.log('   ', String(f.size).padStart(8), 'B ', f.path);
}
console.log('\n下一步：');
console.log('  Vercel : vercel deploy --prod dist');
console.log('  Netlify: netlify deploy --prod --dir dist');
