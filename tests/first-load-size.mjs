#!/usr/bin/env node
/* 首屏资源画像：统计 dist/ 关键路径文件体积（原始 / gzip / brotli），为 L2 分片决策提供数据。
 * 用法：node tests/first-load-size.mjs
 * 产物：tests/results-first-load.json
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, process.env.DIST_DIR || 'dist');

const CRITICAL = [
  'index.html',
  'runtime-config.js',
  'manifest.webmanifest',
  'sw.js',
  'vendor/three.module.js',
  'vendor/socket.io.esm.min.js',
  'vendor/colyseus.browser.mjs'
];

const OPTIONAL = [
  'vendor/socket.io.min.js',
  'vendor/colyseus.js',
  'do-transport.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png'
];

function stat(rel) {
  const file = path.join(DIST, rel);
  if (!fs.existsSync(file)) return null;
  const buf = fs.readFileSync(file);
  return {
    path: rel,
    raw: buf.length,
    gzip: zlib.gzipSync(buf, { level: 9 }).length,
    br: zlib.brotliCompressSync(buf, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length
      }
    }).length
  };
}

const sum = (arr, k) => arr.reduce((a, b) => a + (b[k] || 0), 0);
const kb = (n) => Math.round(n / 1024 * 10) / 10;

if (!fs.existsSync(DIST)) {
  console.error('缺少 dist/，先运行：node deploy/scripts/build-static.mjs');
  process.exit(1);
}

const critical = CRITICAL.map(stat).filter(Boolean);
const optional = OPTIONAL.map(stat).filter(Boolean);
const manifestFile = path.join(DIST, 'build-manifest.json');
const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : {};

const criticalGzip = sum(critical, 'gzip');
const criticalBr = sum(critical, 'br');
const out = {
  version: manifest.version || 'unknown',
  critical: critical.map((f) => ({ ...f, rawKb: kb(f.raw), gzipKb: kb(f.gzip), brKb: kb(f.br) })),
  optional: optional.map((f) => ({ ...f, rawKb: kb(f.raw), gzipKb: kb(f.gzip), brKb: kb(f.br) })),
  total: {
    criticalRawKb: kb(sum(critical, 'raw')),
    criticalGzipKb: kb(criticalGzip),
    criticalBrKb: kb(criticalBr),
    optionalRawKb: kb(sum(optional, 'raw'))
  },
  shardingCandidate: {
    three: 'vendor/three.module.js 只能整体加载（核心渲染依赖）',
    scenes: ['buildZen', 'buildCourt', 'buildOut', 'buildPagoda 内联在 index.html，可按场景动态 import'],
    estimateFirstScreenGainKb: kb(Math.max(0, criticalGzip - (kb(sum(critical.filter((f) => f.path === 'index.html'), 'gzip')) > 0 ? 0 : 0)))
  }
};

const outFile = path.join(ROOT, 'tests', 'results-first-load.json');
fs.writeFileSync(outFile, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out.total, null, 2));
for (const f of out.critical) console.log(f.path, f.rawKb + 'KB ->', f.gzipKb + 'KB gzip /', f.brKb + 'KB br');
console.log('wrote', outFile);
