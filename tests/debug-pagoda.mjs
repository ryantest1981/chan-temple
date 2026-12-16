import { getChrome } from './chrome-path.mjs';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const CHROME = getChrome();
const BASE = process.env.TEST_URL || 'http://127.0.0.1:2634/';
const PORT = 9950;
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'dbg-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, '--no-sandbox', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--mute-audio', '--window-size=400,900', 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
proc.stderr.on('data', () => { });
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch (_) { } await sleep(200); }
  const r = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
  const t = await r.json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  let id = 0; const pending = new Map();
  ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); } });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); setTimeout(() => { if (pending.delete(i)) reject(new Error('timeout ' + method)); }, 30000); });
  const evalV = async (expr) => { const r2 = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r2.exceptionDetails) throw new Error(r2.exceptionDetails.text); return r2.result.value; };
  send('Runtime.enable'); send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true, screenWidth: 390, screenHeight: 844 });
  await send('Page.navigate', { url: BASE + '?dbg=' + Date.now() });
  for (let i = 0; i < 120; i++) { await sleep(250); try { if (await evalV(`window.__moreReady === true && document.getElementById('fpsChip').textContent !== '-- FPS'`)) break; } catch (_) { } }
  await sleep(3000);
  if (await evalV(`document.getElementById('guideMask').classList.contains('show')`)) await evalV(`document.getElementById('btnGuideSkip').click()`);
  await evalV(`document.getElementById('btnMore').click()`);
  await evalV(`document.querySelector('[data-more-tab="map"]').click()`);
  await evalV(`document.querySelector('[data-map-area="pagoda"]').click()`);
  await sleep(2400);
  console.log(JSON.stringify(await evalV(`window.__areaDebug`), null, 2));
  console.log('body', await evalV(`document.body.dataset.area`));
  const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  fs.writeFileSync(path.join(import.meta.dirname, 'screenshots', 'baseline', 'debug-pagoda.png'), Buffer.from(shot.data, 'base64'));
} finally { try { proc.kill(); } catch (_) { } }
