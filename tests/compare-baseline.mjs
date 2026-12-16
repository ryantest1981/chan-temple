/* 视觉基线比对：node tests/compare-baseline.mjs
 * 先运行 node tests/screenshot-baseline.mjs 生成 current/，再比对 baseline/。
 * 阈值：VISUAL_THRESHOLD（默认 0.005 = 0.5% 像素）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

const ROOT = path.resolve(import.meta.dirname);
const BASE = path.join(ROOT, 'screenshots', 'baseline');
const CUR = path.join(ROOT, 'screenshots', 'current');
const DIFF = path.join(ROOT, 'screenshots', 'diff');
const LIMIT = Number(process.env.VISUAL_THRESHOLD || '0.005');

function listPng(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((n) => n.endsWith('.png')).sort();
}
function readPng(file) {
  return PNG.sync.read(fs.readFileSync(file));
}

const baseFiles = listPng(BASE).filter((n) => !n.startsWith('debug-'));
const curFiles = new Set(listPng(CUR));
if (!baseFiles.length) {
  console.error('缺少视觉基线，请先运行：node tests/screenshot-baseline.mjs --update');
  process.exit(1);
}
if (!curFiles.size) {
  console.error('缺少当前截图，请先运行：node tests/screenshot-baseline.mjs');
  process.exit(1);
}

fs.rmSync(DIFF, { recursive: true, force: true });
fs.mkdirSync(DIFF, { recursive: true });
const results = [];
for (const name of baseFiles) {
  if (!curFiles.has(name)) {
    results.push({ name, pass: false, reason: 'missing-current' });
    continue;
  }
  const a = readPng(path.join(BASE, name));
  const b = readPng(path.join(CUR, name));
  if (a.width !== b.width || a.height !== b.height) {
    results.push({ name, pass: false, reason: `size ${a.width}x${a.height} != ${b.width}x${b.height}` });
    continue;
  }
  const diff = new PNG({ width: a.width, height: a.height });
  const pixels = pixelmatch(a.data, b.data, diff.data, a.width, a.height, {
    threshold: 0.1,
    includeAA: false,
    alpha: 0.1
  });
  const ratio = pixels / (a.width * a.height);
  const pass = ratio <= LIMIT;
  if (!pass) fs.writeFileSync(path.join(DIFF, name), PNG.sync.write(diff));
  results.push({ name, pass, ratio: Number((ratio * 100).toFixed(3)), pixels });
}

const failed = results.filter((r) => !r.pass);
console.log(JSON.stringify({
  thresholdPercent: LIMIT * 100,
  total: results.length,
  failed: failed.length,
  results
}, null, 2));
if (failed.length) {
  console.error('视觉回归失败，diff 图见 tests/screenshots/diff/');
  process.exit(1);
}
console.log('visual baseline OK');
