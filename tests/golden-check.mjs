import { getChrome } from './chrome-path.mjs';
import { diffPNG } from './png.mjs';
/* =====================================================================
   黄金样例校验（Golden Check）
   每项改造任务完成后运行：
   · 五个场景逐一进入，采集固定机位截图 → tests/golden/<area>-<i>.png
   · 断言：场景切换成功、画布存在、玩家位置合法、无运行时错误
   · 渲染预算（drawcall/三角面/几何/贴图）不超上限，且环比增长 ≤25%
   · 截图与黄金基线逐像素比对：平均差 ≤ MEAN_MAX，变化像素占比 ≤ RATIO_MAX
   用法：
     node tests/golden-check.mjs            # 校验（基线不存在则自动建立）
     node tests/golden-check.mjs --update   # 重新建立黄金基线
     node tests/golden-check.mjs --area out # 只校验单个场景
   结果：tests/results-golden.json
   ===================================================================== */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'tests', 'results-golden.json');
const GOLD = path.join(ROOT, 'tests', 'golden');
const BASE_JSON = path.join(ROOT, 'tests', 'golden-baseline.json');
const CHROME = getChrome();
const BASE = process.env.TEST_URL || 'http://127.0.0.1:2752/';
const PAGE = BASE + (BASE.includes('?') ? '&' : '?') + 'baseline=1';
const PORT = 9800 + Math.floor(Math.random() * 150);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'chan-golden-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UPDATE = process.argv.includes('--update');
const ONLY = (() => { const i = process.argv.indexOf('--area'); return i > 0 ? process.argv[i + 1] : null; })();
const AREAS = ['hall', 'zen', 'court', 'out', 'pagoda'].filter((a) => !ONLY || a === ONLY);
const LIMIT = { calls: 420, triangles: 950000, geometries: 900, textures: 220 };
const GROWTH = 0.25;
const MEAN_MAX = 0.045;
const RATIO_MAX = 0.14;
/* 固定机位（世界坐标 [x, z, yaw]） */
const VIEWS = {
  hall: [[0, 2.2, 0], [0, 2.2, 1.0]],
  zen: [[0, 2.2, 0], [0, 2.2, 1.0]],
  court: [[0, 5.0, 0], [0, 5.0, 1.1]],
  out: [[0, 11.6, 0], [0, 11.6, 1.15]],
  pagoda: [[0, 5.0, 0], [0, 5.0, 1.1]]
};

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const p = this.pending.get(m.id); this.pending.delete(m.id);
        m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => { if (this.pending.delete(id)) reject(new Error('timeout ' + method)); }, 60000);
    });
  }
}

async function launch() {
  const proc = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
    '--no-first-run', '--no-default-browser-check', '--no-sandbox', '--ignore-gpu-blocklist',
    '--use-angle=d3d11', '--hide-scrollbars', '--mute-audio', '--window-size=1280,900', 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stderr.on('data', () => { });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) return proc; } catch (_) { }
    await sleep(200);
  }
  throw new Error('Chrome 启动超时');
}

async function openPage() {
  const r = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
  const target = await r.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  const cdp = new CDP(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  const errors = [];
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      errors.push(d.exception ? (d.exception.description || d.exception.value) : d.text);
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push(m.params.args.map((a) => a.value || a.description || '').join(' '));
    }
  });
  await cdp.send('Page.navigate', { url: PAGE });
  for (let i = 0; i < 150; i++) {
    const ok = await evalV(cdp, `!!(window.__areaDebug && document.querySelector('[data-map-area="hall"]'))`);
    if (ok) break;
    await sleep(200);
  }
  await evalV(cdp, `(() => { try { localStorage.setItem('chan_guide_v1', '1'); } catch (_) { } return true; })()`);
  for (let i = 0; i < 20; i++) {
    const clicked = await evalV(cdp, `(() => { const m = document.getElementById('guideMask'); if (!m || !m.classList.contains('show')) return false; const b = document.getElementById('btnGuideSkip'); if (b) b.click(); return true; })()`);
    if (!clicked) break;
    await sleep(250);
  }
  return { cdp, errors };
}

async function evalV(cdp, expr) {
  const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description));
  return r.result.value;
}

function budgetOf(info) {
  return { calls: info.calls, triangles: info.triangles, geometries: info.geometries, textures: info.textures };
}

async function shoot(cdp) {
  const s = await cdp.send('Page.captureScreenshot', { format: 'png' });
  return Buffer.from(s.data, 'base64');
}

async function dismissGuide(cdp) {
  for (let i = 0; i < 20; i++) {
    const clicked = await evalV(cdp, `(() => { const m = document.getElementById('guideMask'); if (!m || !m.classList.contains('show')) return false; const b = document.getElementById('btnGuideSkip'); if (b) b.click(); return true; })()`);
    if (!clicked) return;
    await new Promise((r) => setTimeout(r, 250));
  }
}

async function main() {
  fs.mkdirSync(GOLD, { recursive: true });
  if (UPDATE && fs.existsSync(BASE_JSON)) fs.rmSync(BASE_JSON);
  const proc = await launch();
  const { cdp, errors } = await openPage();
  const results = { generatedAt: new Date().toISOString(), base: BASE, update: UPDATE, areas: {}, shots: [], errors, failures: [] };
  const fresh = !fs.existsSync(BASE_JSON);
  const prev = fresh ? null : JSON.parse(fs.readFileSync(BASE_JSON, 'utf8'));

  for (const id of AREAS) {
    const clicked = await evalV(cdp, `(() => { const b = document.querySelector('[data-map-area="${id}"]'); if (!b) return false; b.click(); return true; })()`);
    if (!clicked) { results.failures.push(`${id}: 无法点击场景入口`); continue; }
    for (let i = 0; i < 40; i++) {
      if (await evalV(cdp, `document.body.dataset.area`) === id) break;
      await sleep(200);
    }
    await sleep(1600);
    const views = VIEWS[id] || [[0, 2.2, 0]];
    await evalV(cdp, `window.__poseDebug && window.__poseDebug.place(${views[0][0]}, ${views[0][1]}); window.__poseDebug && window.__poseDebug.look(${views[0][2]}); true`);
    await sleep(700);
    const snap = await evalV(cdp, `(() => {
      const dbg = window.__areaDebug || {};
      const info = window.__renderInfo ? window.__renderInfo() : null;
      return { area: document.body.dataset.area, debug: dbg, info, canvas: !!document.querySelector('canvas') };
    })()`);
    results.areas[id] = snap;
    if (snap.area !== id) results.failures.push(`${id}: 场景未切换（实际 ${snap.area}）`);
    if (!snap.canvas) results.failures.push(`${id}: 画布缺失`);
    if (!snap.info) results.failures.push(`${id}: 渲染统计缺失`);
    else {
      const b = budgetOf(snap.info);
      for (const key of Object.keys(LIMIT)) {
        if (b[key] > LIMIT[key]) results.failures.push(`${id}: ${key}=${b[key]} 超出上限 ${LIMIT[key]}`);
      }
    }
    if (!snap.debug || !snap.debug.player) results.failures.push(`${id}: 玩家位置缺失`);
    const p = snap.debug && snap.debug.player;
    const cam = snap.debug && snap.debug.cam;
    if (p) {
      const out = Math.abs(p.x) > 200 || Math.abs(p.z) > 200 || !Number.isFinite(p.x + p.z);
      if (out) results.failures.push(`${id}: 玩家坐标异常 ${JSON.stringify(p)}`);
    }
    if (cam && (cam.dist < 2.5 || cam.dist > 9.5)) results.failures.push(`${id}: 相机距离异常 ${cam.dist}`);

    const views2 = VIEWS[id] || [[0, 2.2, 0]];
    for (let i = 0; i < views2.length; i++) {
      const [x, z, yaw] = views2[i];
      await evalV(cdp, `window.__poseDebug && window.__poseDebug.place(${x}, ${z}); window.__poseDebug && window.__poseDebug.look(${yaw}); true`);
      await sleep(900);
      await dismissGuide(cdp);
      const png = await shoot(cdp);
      const name = `${id}-${i}.png`;
      const file = path.join(GOLD, name);
      const rec = { name, bytes: png.length };
      if (UPDATE || !fs.existsSync(file)) {
        fs.writeFileSync(file, png);
        rec.mode = 'baseline';
      } else {
        const d = diffPNG(fs.readFileSync(file), png);
        rec.mode = 'compare'; rec.mean = +d.mean.toFixed(4); rec.ratio = +d.ratio.toFixed(4);
        if (d.sizeMismatch) results.failures.push(`${name}: 截图尺寸变化`);
        else if (d.mean > MEAN_MAX) results.failures.push(`${name}: 画面平均差 ${rec.mean} 超出 ${MEAN_MAX}`);
        else if (d.ratio > RATIO_MAX) results.failures.push(`${name}: 画面变化像素 ${(d.ratio * 100).toFixed(1)}% 超出 ${RATIO_MAX * 100}%`);
        if (process.env.GOLDEN_SAVE_ACTUAL) {
          const dir = path.join(ROOT, 'tests', 'golden-actual');
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, name), png);
        }
      }
      results.shots.push(rec);
    }
  }
  const badErrors = errors.filter((e) => e && !/favicon|net::ERR_INTERNET_DISCONNECTED|WebSocket|ws:\/\/|https?:\/\/.*(fetch|Failed to fetch)/i.test(e));
  results.failures.push(...badErrors.map((e) => '运行时错误: ' + String(e).slice(0, 160)));

  if (prev) {
    for (const id of Object.keys(results.areas)) {
      const p = prev.areas && prev.areas[id];
      const c = results.areas[id];
      if (!p || !p.info || !c.info) continue;
      for (const key of ['calls', 'triangles']) {
        if (p.info[key] > 0 && c.info[key] > p.info[key] * (1 + GROWTH)) {
          results.failures.push(`${id}: ${key} 增长 ${(c.info[key] / p.info[key] * 100 - 100).toFixed(0)}% 超过 ${GROWTH * 100}%`);
        }
      }
    }
  }

  fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
  if (UPDATE || fresh) {
    fs.writeFileSync(BASE_JSON, JSON.stringify({ generatedAt: results.generatedAt, areas: Object.fromEntries(Object.entries(results.areas).map(([k, v]) => [k, { info: v.info }])) }, null, 2));
  }
  console.log(JSON.stringify({
    mode: UPDATE ? 'update' : (fresh ? 'baseline' : 'compare'),
    failures: results.failures,
    budgets: Object.fromEntries(Object.entries(results.areas).map(([k, v]) => [k, v.info])),
    shots: results.shots.map((s) => (s.mode === 'compare' ? `${s.name} mean=${s.mean} ratio=${s.ratio}` : `${s.name} baseline`))
  }, null, 2));
  cdp.ws.close();
  proc.kill();
  if (results.failures.length) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => setTimeout(() => process.exit(process.exitCode || 0), 200));
