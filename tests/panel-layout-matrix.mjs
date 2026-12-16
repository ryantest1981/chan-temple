import { getChrome } from './chrome-path.mjs';
/* 面板设备矩阵：320 / 360 / 390 / 768 / 1024 视口下的共修、地图、设置、隐私面板布局 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const CHROME = getChrome();
const BASE = process.env.TEST_URL || 'http://127.0.0.1:2628/';
const PORT = 9980 + Math.floor(Math.random() * 15);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'chan-matrix-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const VIEWPORTS = [
  { name: '320x568', w: 320, h: 568, dpr: 2, mobile: true },
  { name: '360x640', w: 360, h: 640, dpr: 2, mobile: true },
  { name: '390x844', w: 390, h: 844, dpr: 3, mobile: true },
  { name: '768x1024', w: 768, h: 1024, dpr: 2, mobile: true },
  { name: '1024x768', w: 1024, h: 768, dpr: 2, mobile: false },
];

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
      setTimeout(() => { if (this.pending.delete(id)) reject(new Error('timeout ' + method)); }, 30000);
    });
  }
}

const proc = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
  '--no-first-run', '--no-default-browser-check', '--no-sandbox', '--ignore-gpu-blocklist',
  '--use-angle=d3d11', '--hide-scrollbars', '--mute-audio', '--window-size=1024,900', 'about:blank',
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
  const READY = `(() => {
    const chip = document.getElementById('fpsChip');
    const splash = document.getElementById('splash');
    return !!(chip && chip.textContent && chip.textContent !== '-- FPS' && (!splash || splash.classList.contains('hide') || splash.parentNode === null) && window.__moreReady === true);
  })()`;

  const results = [];
  for (const vp of VIEWPORTS) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: vp.w, height: vp.h, deviceScaleFactor: vp.dpr,
      mobile: vp.mobile, screenWidth: vp.w, screenHeight: vp.h
    });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: vp.mobile, maxTouchPoints: vp.mobile ? 5 : 1 });
    await cdp.send('Page.navigate', { url: BASE + '?matrix=' + encodeURIComponent(vp.name) + '&t=' + Date.now() });
    let ready = false;
    for (let i = 0; i < 120; i++) {
      await sleep(250);
      try { if (await evalV(READY)) { ready = true; break; } } catch (_) { }
    }
    if (!ready) { results.push({ viewport: vp.name, ready: false }); continue; }
    await sleep(3000);
    const guide = await evalV(`document.getElementById('guideMask').classList.contains('show')`);
    if (guide) await evalV(`document.getElementById('btnGuideSkip').click()`);
    await evalV(`document.getElementById('btnMore').click()`);
    await sleep(350);
    const layout = await evalV(`(() => {
      const p = document.getElementById('morePanel').getBoundingClientRect();
      const b = document.getElementById('btnMore').getBoundingClientRect();
      const tabs = [...document.querySelectorAll('.more-tab')].map((x) => Math.round(x.getBoundingClientRect().width));
      return {
        vw: innerWidth, vh: innerHeight,
        scrollW: document.documentElement.scrollWidth,
        panelW: Math.round(p.width), panelH: Math.round(p.height),
        btnLeft: Math.round(b.left), btnRight: Math.round(b.right),
        tabs, tabCount: tabs.length
      };
    })()`);
    await evalV(`document.querySelector('[data-more-tab="settings"]').click()`);
    await sleep(200);
    await evalV(`document.getElementById('btnLegal').click()`);
    await sleep(300);
    const legal = await evalV(`(() => {
      const s = document.getElementById('legalSheet').getBoundingClientRect();
      return {
        open: document.getElementById('legalSheet').classList.contains('open'),
        w: Math.round(s.width), vw: innerWidth,
        scrollW: document.documentElement.scrollWidth
      };
    })()`);
    await evalV(`document.getElementById('btnLegalClose').click()`);
    await evalV(`document.getElementById('btnMoreClose').click()`);
    results.push({ viewport: vp.name, ready: true, guide, layout, legal, pass: true });
  }

  const failed = results.filter((r) => !r.ready || r.layout.scrollW > r.layout.vw + 1 ||
    r.layout.panelW > r.layout.vw || r.layout.btnLeft < 0 || r.layout.btnRight > r.layout.vw ||
    r.layout.tabCount !== 4 || !r.legal.open || r.legal.w > r.legal.vw ||
    r.legal.scrollW > r.legal.vw + 1);
  console.log(JSON.stringify({ results, pageErrors, failed: failed.length }, null, 2));
  if (pageErrors.length) throw new Error('runtime errors: ' + pageErrors.join(' | '));
  if (failed.length) throw new Error('layout matrix failed: ' + failed.map((f) => f.viewport).join(', '));
  console.log('panel layout matrix OK');
} finally {
  try { proc.kill(); } catch (_) { }
}
