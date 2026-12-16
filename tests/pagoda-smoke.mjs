import { getChrome } from './chrome-path.mjs';
/* =====================================================================
   塔院专项冒烟（移动端 Chrome 仿真）
   · 进入塔院，确认场景与石塔可见
   · 「绕塔」开始 / 停止状态
   · 「撞钟」提示与无运行时错误
   结果：tests/results-pagoda.json
   ===================================================================== */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'tests', 'results-pagoda.json');
const CHROME = getChrome();
const BASE = process.env.TEST_URL || 'http://127.0.0.1:2639/';
const PORT = 9960 + Math.floor(Math.random() * 60);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'pagoda-smoke-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = [];
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Runtime.exceptionThrown') {
        this.errors.push(m.params.exceptionDetails.text || 'exception');
      }
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        this.errors.push(m.params.args.map((a) => a.value || a.description || '').join(' '));
      }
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
    '--use-angle=d3d11', '--hide-scrollbars', '--mute-audio', '--window-size=400,900', 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stderr.on('data', () => { });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) return proc; } catch (_) { }
    await sleep(200);
  }
  throw new Error('Chrome 启动超时');
}

async function newPage() {
  const r = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
  const t = await r.json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  return { cdp: new CDP(ws), id: t.id };
}

const proc = await launch();
const { cdp, id } = await newPage();
const results = { ok: false, checks: [], errors: [], screenshot: '' };
const check = (name, pass, detail) => {
  results.checks.push({ name, pass: !!pass, detail });
};

try {
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 3, mobile: true, screenWidth: 390, screenHeight: 844,
  });
  await cdp.send('Page.navigate', { url: BASE + '?pagoda=' + Date.now() });
  const evalV = async (expr) => {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };
  for (let i = 0; i < 120; i++) {
    await sleep(250);
    try { if (await evalV(`window.__moreReady === true && document.getElementById('fpsChip').textContent !== '-- FPS'`)) break; } catch (_) { }
  }
  await sleep(3200);
  if (await evalV(`document.getElementById('guideMask').classList.contains('show')`)) {
    await evalV(`document.getElementById('btnGuideSkip').click()`);
  }
  await evalV(`document.getElementById('btnMore').click()`);
  await evalV(`document.querySelector('[data-more-tab="map"]').click()`);
  await evalV(`document.querySelector('[data-map-area="pagoda"]').click()`);
  await sleep(2200);

  const area = await evalV(`document.body.dataset.area`);
  const dbg = await evalV(`window.__areaDebug || null`);
  check('进入塔院', area === 'pagoda' && dbg && dbg.visible === true, JSON.stringify({ area, dbg }));

  await evalV(`document.querySelector('[data-act="circle"]').click()`);
  await sleep(700);
  const walkOn = await evalV(`document.body.dataset.pagodaWalk === '1'`);
  check('绕塔开始', walkOn, `pagodaWalk=${await evalV(`document.body.dataset.pagodaWalk || ''`)}`);

  await evalV(`document.querySelector('[data-act="circle"]').click()`);
  await sleep(400);
  const walkOff = await evalV(`document.body.dataset.pagodaWalk !== '1'`);
  check('绕塔停止', walkOff, `pagodaWalk=${await evalV(`document.body.dataset.pagodaWalk || ''`)}`);

  await evalV(`document.querySelector('[data-act="bell"]').click()`);
  await sleep(600);
  const toastText = await evalV(`document.getElementById('toast').textContent || ''`);
  check('撞钟提示', /钟|bell/i.test(toastText), toastText);

  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  const file = path.join(ROOT, 'tests', 'screenshots', 'pagoda-smoke.png');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
  results.screenshot = path.relative(ROOT, file).replaceAll('\\', '/');

  results.errors = cdp.errors.slice(0, 20);
  results.ok = results.checks.every((c) => c.pass) && results.errors.length === 0;
} catch (e) {
  results.errors.push(String((e && e.stack) || e));
} finally {
  try { proc.kill(); } catch (_) { }
}

fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
if (!results.ok) process.exitCode = 1;
