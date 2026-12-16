import { getChrome } from './chrome-path.mjs';
/* 视觉基线截图：390×844 手机视口，关键场景与面板 */
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const CHROME = getChrome();
const BASE = process.env.TEST_URL || 'http://127.0.0.1:2632/';
const UPDATE = process.argv.includes('--update');
const OUT = path.resolve(import.meta.dirname, 'screenshots', UPDATE ? 'baseline' : 'current');
const PORT = 9960 + Math.floor(Math.random() * 8);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'chan-baseline-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
      setTimeout(() => { if (this.pending.delete(id)) reject(new Error('timeout ' + method)); }, 120000);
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
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') pageErrors.push(String(m.params.exceptionDetails.text));
  });
  const evalV = async (expr) => {
    const r2 = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r2.exceptionDetails) throw new Error(r2.exceptionDetails.text);
    return r2.result.value;
  };
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true, screenWidth: 390, screenHeight: 844 });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await cdp.send('Page.navigate', { url: BASE + '?baseline=' + Date.now() });
  const READY = `(() => {
    const chip = document.getElementById('fpsChip');
    const splash = document.getElementById('splash');
    return !!(chip && chip.textContent && chip.textContent !== '-- FPS' && (!splash || splash.classList.contains('hide') || splash.parentNode === null) && window.__moreReady === true);
  })()`;
  let ready = false;
  for (let i = 0; i < 400; i++) {
    await sleep(250);
    try { if (await evalV(READY)) { ready = true; break; } } catch (_) { }
  }
  if (!ready) {
    let diag = '';
    try {
      diag = JSON.stringify(await evalV(`({
        more: window.__moreReady, moreError: window.__moreError || '',
        fps: (document.getElementById('fpsChip') || {}).textContent || '',
        splash: !!document.getElementById('splash'),
        splashHide: !!document.querySelector('#splash.hide')
      })`));
    } catch (_) { }
    throw new Error('page not ready: ' + pageErrors.join(' | ') + ' ' + diag);
  }
  // 等新手引导自动出现并跳过，避免遮住基线截图
  await sleep(3000);
  if (await evalV(`document.getElementById('guideMask').classList.contains('show')`)) {
    await evalV(`document.getElementById('btnGuideSkip').click()`);
  }
  await sleep(500);

  fs.mkdirSync(OUT, { recursive: true });
  const files = [];
  const shot = async (name) => {
    await sleep(450);
    const data = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    const buf = Buffer.from(data.data, 'base64');
    const file = path.join(OUT, name + '.png');
    fs.writeFileSync(file, buf);
    files.push({ name, size: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16) });
  };
  const goArea = async (id) => {
    if (id === 'hall') {
      if (await evalV(`document.body.dataset.area`) !== 'hall') {
        await evalV(`document.getElementById('btnMore').click()`);
        await evalV(`document.querySelector('[data-more-tab="map"]').click()`);
        await evalV(`document.querySelector('[data-map-area="hall"]').click()`);
        await sleep(1600);
      }
      return;
    }
    await evalV(`document.getElementById('btnMore').click()`);
    await evalV(`document.querySelector('[data-more-tab="map"]').click()`);
    await evalV(`document.querySelector('[data-map-area="${id}"]').click()`);
    await sleep(1900);
  };

  // 首屏截图前主动触发一次 resize，确保 canvas backing size 与后续场景一致
  await evalV(`window.dispatchEvent(new Event('resize'))`);
  await sleep(500);
  await shot('01-hall');
  await goArea('court');
  await shot('02-court');
  await goArea('out');
  await shot('03-out');
  await goArea('pagoda');
  await shot('04-pagoda');

  await goArea('hall');
  await evalV(`document.getElementById('btnMore').click()`);
  await sleep(300);
  await shot('05-more-collective');
  await evalV(`document.querySelector('[data-more-tab="sit"]').click()`);
  await shot('06-more-sit');
  await evalV(`document.querySelector('[data-more-tab="map"]').click()`);
  await shot('07-more-map');
  await evalV(`document.querySelector('[data-more-tab="settings"]').click()`);
  await shot('08-more-settings');
  await evalV(`document.getElementById('btnLegal').click()`);
  await shot('09-legal');
  await evalV(`document.getElementById('btnLegalClose').click()`);
  await evalV(`document.getElementById('btnMore').click()`);
  await evalV(`document.querySelector('[data-more-tab="settings"]').click()`);
  await evalV(`document.getElementById('btnGuideReplay').click()`);
  await shot('10-guide');
  await evalV(`document.getElementById('btnGuideSkip').click()`);

  const manifest = {
    generatedAt: new Date().toISOString(),
    url: BASE,
    viewport: '390x844@3x',
    files
  };
  fs.writeFileSync(path.join(OUT, UPDATE ? 'manifest.json' : 'current-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(JSON.stringify({ output: OUT, update: UPDATE, count: files.length, pageErrors }, null, 2));
  if (pageErrors.length) throw new Error('runtime errors: ' + pageErrors.join(' | '));
  console.log(UPDATE ? 'screenshot baseline updated' : 'screenshot current captured');
} finally {
  try { proc.kill(); } catch (_) { }
}

