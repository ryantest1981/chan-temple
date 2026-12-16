import { getChrome } from './chrome-path.mjs';
/* 低端机性能基线：360×800 + CPU 4×，佛堂 / 庭院 / 户外 / 塔院 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const CHROME = getChrome();
const BASE = process.env.TEST_URL || 'http://127.0.0.1:2631/';
const PORT = 9970 + Math.floor(Math.random() * 8);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'chan-perf-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const AREAS = ['hall', 'court', 'out', 'pagoda'];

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
      setTimeout(() => { if (this.pending.delete(id)) reject(new Error('timeout ' + method)); }, 40000);
    });
  }
}

const proc = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
  '--no-first-run', '--no-default-browser-check', '--no-sandbox', '--ignore-gpu-blocklist',
  '--use-angle=d3d11', '--hide-scrollbars', '--mute-audio', '--window-size=400,900', 'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });
proc.stderr.on('data', () => { });

try {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch (_) { }
    await sleep(200);
  }
  const r = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
  const t = await r.json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  const cdp = new CDP(ws);
  const pageErrors = [];
  cdp.send('Runtime.enable');
  cdp.send('Page.enable');
  cdp.send('Performance.enable');
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') pageErrors.push(String(m.params.exceptionDetails.text));
  });
  const evalV = async (expr) => {
    const r2 = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r2.exceptionDetails) throw new Error(r2.exceptionDetails.text);
    return r2.result.value;
  };
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 3, mobile: true, screenWidth: 360, screenHeight: 800 });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Page.navigate', { url: BASE + '?perf=' + Date.now() });
  const READY = `(() => {
    const chip = document.getElementById('fpsChip');
    const splash = document.getElementById('splash');
    return !!(chip && chip.textContent && chip.textContent !== '-- FPS' && (!splash || splash.classList.contains('hide') || splash.parentNode === null) && window.__moreReady === true);
  })()`;
  let ready = false;
  for (let i = 0; i < 140; i++) {
    await sleep(250);
    try { if (await evalV(READY)) { ready = true; break; } } catch (_) { }
  }
  if (!ready) throw new Error('page not ready');
  await sleep(3000);
  if (await evalV(`document.getElementById('guideMask').classList.contains('show')`)) {
    await evalV(`document.getElementById('btnGuideSkip').click()`);
  }
  await sleep(400);

  const sampleFps = async () => {
    const vals = [];
    for (let i = 0; i < 3; i++) {
      await sleep(1100);
      const txt = await evalV(`document.getElementById('fpsChip').textContent`);
      const n = parseFloat(String(txt).match(/([0-9.]+)/)?.[1] || '0');
      if (n > 0) vals.push(n);
    }
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
  };
  const heap = async () => {
    const m = await cdp.send('Performance.getMetrics');
    const item = m.metrics.find((x) => x.name === 'JSHeapUsedSize');
    return item ? Math.round(item.value / 1024 / 1024 * 10) / 10 : 0;
  };

  const results = [];
  for (const area of AREAS) {
    if (area !== 'hall') {
      await evalV(`document.getElementById('btnMore').click()`);
      await evalV(`document.querySelector('[data-more-tab="map"]').click()`);
      await evalV(`document.querySelector('[data-map-area="${area}"]').click()`);
      await sleep(2200);
    }
    const actual = await evalV(`document.body.dataset.area`);
    const fpsList = [];
    for (let i = 0; i < 3; i++) {
      await sleep(1100);
      const txt = await evalV(`document.getElementById('fpsChip').textContent`);
      const n = parseFloat(String(txt).match(/([0-9.]+)/)?.[1] || '0');
      if (n > 0) fpsList.push(n);
    }
    const fps = fpsList.length ? Math.round(fpsList.reduce((a, b) => a + b, 0) / fpsList.length) : 0;
    const heapMb = await heap();
    results.push({ area, actual, fps, heapMb });
  }

  console.log(JSON.stringify({ ready, results, pageErrors }, null, 2));
  if (pageErrors.length) throw new Error('runtime errors: ' + pageErrors.join(' | '));
  const bad = results.filter((x) => x.actual !== x.area || x.fps < 12);
  if (bad.length) throw new Error('performance thresholds failed: ' + JSON.stringify(bad));
  console.log('new scene perf baseline OK');
} finally {
  try { proc.kill(); } catch (_) { }
}
