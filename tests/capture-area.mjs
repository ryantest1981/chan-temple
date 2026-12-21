import { getChrome } from './chrome-path.mjs';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ROOT = path.resolve(import.meta.dirname, '..');
const CHROME = getChrome();
const BASE = process.env.TEST_URL || 'http://127.0.0.1:2752/';
const AREA = process.env.CAP_AREA || 'out';
const VIEWS = JSON.parse(process.env.CAP_VIEWS || '[[0,14,0],[0,14,1.2],[0,14,-1.2],[0,14,3.14]]');
const OUTDIR = process.env.CAP_OUT || path.join(ROOT, 'tests', 'screenshots', 'views');
const PORT = 9800 + Math.floor(Math.random() * 150);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'chan-cap-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUTDIR, { recursive: true });

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map();
    ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id);
        m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); } }); }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject });
      setTimeout(() => { if (this.pending.delete(id)) reject(new Error('timeout ' + method)); }, 60000); }); }
}

const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
  '--no-first-run', '--no-default-browser-check', '--no-sandbox', '--ignore-gpu-blocklist',
  '--use-angle=d3d11', '--hide-scrollbars', '--mute-audio', '--window-size=1280,900', 'about:blank'],
{ stdio: ['ignore', 'pipe', 'pipe'] });
proc.stderr.on('data', () => { });
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch (_) { } await sleep(200); }
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
const cdp = new CDP(ws);
const ev = async (expr) => (await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result.value;
await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
await cdp.send('Page.navigate', { url: BASE + (BASE.includes('?') ? '&' : '?') + 'baseline=1' });
for (let i = 0; i < 150; i++) { if (await ev(`!!(window.__areaDebug && document.querySelector('[data-map-area="hall"]'))`)) break; await sleep(200); }
await sleep(1500);
await ev(`(() => { const b = [...document.querySelectorAll('button')].find((n) => (n.textContent || '').includes('跳过')); if (b) b.click(); return !!b; })()`);
await sleep(500);
if (AREA !== 'hall') {
  let done = false;
  for (let i = 0; i < 24 && !done; i++) {
    if (await ev('document.body.dataset.area') === AREA) { done = true; break; }
    await ev(`window.__switchArea ? window.__switchArea('${AREA}') : document.querySelector('[data-map-area="${AREA}"]').click()`);
    await sleep(700);
  }
  if (!done) throw new Error('切换场景失败: ' + AREA);
}
await sleep(1200);
if (process.env.CAP_FPS) {
  for (let i = 0; i < 6; i++) {
    await sleep(900);
    console.log('fps', await ev(`(document.getElementById('fpsChip')||{}).textContent`), 'budget', JSON.stringify(await ev('window.__renderInfo()')));
  }
}
let n = 0;
for (const [x, z, yaw, pitch, dist] of VIEWS) {
  await ev(`window.__poseDebug.place(${x}, ${z}); window.__poseDebug.look(${yaw}${pitch == null ? '' : ', ' + pitch}${dist == null ? '' : ', ' + dist});`);
  await sleep(650);
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const file = path.join(OUTDIR, `${AREA}-${n}.png`);
  fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
  console.log('saved', file);
  n++;
}
cdp.ws.close(); proc.kill();
setTimeout(() => process.exit(0), 200);
