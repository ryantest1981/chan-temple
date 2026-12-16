import { getChrome } from './chrome-path.mjs';
/* =====================================================================
   网络矩阵：3G / 2G / 断网 / 恢复
   · 3G 冷启动可进入并记录首屏时间
   · 2G 冷启动较慢，默认跳过；用 NET_2G=1 单独执行
   · 断网后 Service Worker 回退可进入
   · 恢复联网后回到在线状态
   结果：tests/results-network-matrix.json
   ===================================================================== */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'tests', 'results-network-matrix.json');
const CHROME = getChrome();
const BASE = process.env.TEST_URL || 'http://127.0.0.1:2646/';
const PORT = 10020 + Math.floor(Math.random() * 30);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'chan-network-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.exceptions = [];
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Runtime.exceptionThrown') this.exceptions.push(m.params.exceptionDetails.text || 'exception');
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
const { cdp } = await newPage();
const result = { ok: false, checks: [], timings: {}, errors: [] };

try {
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Network.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 3, mobile: true, screenWidth: 390, screenHeight: 844,
  });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const evalV = async (expr) => {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };
  const READY = `(() => {
    const chip = document.getElementById('fpsChip');
    const splash = document.getElementById('splash');
    return !!(chip && chip.textContent && chip.textContent !== '-- FPS' && (!splash || splash.classList.contains('hide') || splash.parentNode === null) && window.__moreReady === true);
  })()`;
  const waitReady = async (maxMs) => {
    const t0 = Date.now();
    for (let i = 0; i < Math.ceil(maxMs / 250); i++) {
      await sleep(250);
      try { if (await evalV(READY)) return Date.now() - t0; } catch (_) { }
    }
    return -1;
  };
  const waitUrl = async (needle, maxMs) => {
    for (let i = 0; i < Math.ceil(maxMs / 200); i++) {
      await sleep(200);
      try { if (await evalV(`location.search.includes(${JSON.stringify(needle)})`)) return true; } catch (_) { }
    }
    return false;
  };
  const evalOn = async (c, expr) => {
    const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };
  const waitUrlOn = async (c, needle, maxMs) => {
    for (let i = 0; i < Math.ceil(maxMs / 200); i++) {
      await sleep(200);
      try { if (await evalOn(c, `location.search.includes(${JSON.stringify(needle)})`)) return true; } catch (_) { }
    }
    return false;
  };
  const waitReadyOn = async (c, maxMs) => {
    const t0 = Date.now();
    for (let i = 0; i < Math.ceil(maxMs / 250); i++) {
      await sleep(250);
      try { if (await evalOn(c, READY)) return Date.now() - t0; } catch (_) { }
    }
    return -1;
  };
  const clearColdState = async () => {
    try {
      await evalV(`(async () => {
        const rs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(rs.map((r) => r.unregister()));
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
        return true;
      })()`);
    } catch (_) { }
    // 离开当前文档，释放旧 Service Worker 控制器，避免冷启动被旧缓存拦截
    try { await cdp.send('Page.navigate', { url: 'about:blank' }); } catch (_) { }
    await sleep(600);
    try { await cdp.send('Network.clearBrowserCache'); } catch (_) { }
    try { await cdp.send('Storage.clearDataForOrigin', { origin: new URL(BASE).origin, storageTypes: 'all' }); } catch (_) { }
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  };
  const setNet = (offline, latencyMs, bytesPerSec) => cdp.send('Network.emulateNetworkConditions', {
    offline, latency: latencyMs, downloadThroughput: bytesPerSec, uploadThroughput: Math.max(1024, Math.round(bytesPerSec / 4)),
    connectionType: offline ? 'none' : (bytesPerSec > 100000 ? 'wifi' : 'cellular3g')
  });

  // 1) 联网预热 + Service Worker 控制
  await setNet(false, 0, -1);
  await cdp.send('Page.navigate', { url: BASE + '?net=' + Date.now() });
  const t0 = Date.now();
  let ready = await waitReady(120000);
  result.timings.warmMs = ready < 0 ? -1 : Date.now() - t0;
  await evalV(`navigator.serviceWorker && navigator.serviceWorker.ready.then(() => true)`);
  await sleep(1200);
  await cdp.send('Page.reload', { ignoreCache: false });
  ready = await waitReady(120000);
  result.checks.push({ name: '联网预热', pass: ready >= 0, ms: result.timings.warmMs });
  await sleep(3000);
  if (await evalV(`document.getElementById('guideMask').classList.contains('show')`)) {
    await evalV(`document.getElementById('btnGuideSkip').click()`);
  }

  // 2) 断网重载：SW 回退
  await setNet(true, 0, 0);
  await cdp.send('Page.reload', { ignoreCache: false });
  const offlineReady = await waitReady(60000);
  const offlineState = await evalV(`({
    online: navigator.onLine,
    area: document.body.dataset.area || '',
    chip: (document.getElementById('roomChipName') || {}).textContent || '',
    hasCanvas: !!document.querySelector('canvas')
  })`);
  result.checks.push({
    name: '断网进入',
    pass: offlineReady >= 0 && offlineState.online === false && offlineState.hasCanvas,
    ms: offlineReady, state: offlineState
  });
  await sleep(1500);

  // 3) 恢复联网
  await setNet(false, 0, -1);
  let reconnected = false;
  let onlineState = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    onlineState = await evalV(`({
      online: navigator.onLine,
      chip: (document.getElementById('roomChipName') || {}).textContent || '',
      area: document.body.dataset.area || ''
    })`);
    if (onlineState.online === true && onlineState.chip && !/离线|Offline|オフライン|오프라인|无服务器|No server|未连接/i.test(onlineState.chip)) {
      reconnected = true; break;
    }
  }
  result.checks.push({ name: '断网恢复', pass: onlineState && onlineState.online === true && reconnected, state: onlineState });

  // 4) 3G 冷启动：清 SW / HTTP 缓存后限速
  await clearColdState();
  await setNet(false, 300, 50 * 1024);
  const t3 = Date.now();
  await cdp.send('Page.navigate', { url: BASE + '?net3g=' + Date.now() });
  await waitUrl('net3g', 30000);
  const ready3g = await waitReady(240000);
  result.timings.threeGMs = ready3g < 0 ? -1 : Date.now() - t3;
  result.checks.push({ name: '3G 冷启动', pass: ready3g >= 0 && result.timings.threeGMs < 240000, ms: result.timings.threeGMs });

  // 5) 2G 冷启动：默认跳过；CI 可用 NET_2G=1 单独跑，避免慢速冷启动拖垮整套回归
  if (process.env.NET_2G === '1') {
    await clearColdState();
    const p2 = await newPage();
    const c2 = p2.cdp;
    await c2.send('Runtime.enable');
    await c2.send('Page.enable');
    await c2.send('Network.enable');
    await c2.send('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, deviceScaleFactor: 3, mobile: true, screenWidth: 390, screenHeight: 844,
    });
    await c2.send('Network.setCacheDisabled', { cacheDisabled: true });
    await c2.send('Network.emulateNetworkConditions', {
      offline: false, latency: 800, downloadThroughput: 25 * 1024, uploadThroughput: 6 * 1024,
      connectionType: 'cellular2g'
    });
    const t2 = Date.now();
    await c2.send('Page.navigate', { url: BASE + '?net2g=' + Date.now() });
    await waitUrlOn(c2, 'net2g', 30000);
    const ready2g = await waitReadyOn(c2, 240000);
    result.timings.twoGMs = ready2g < 0 ? -1 : Date.now() - t2;
    result.checks.push({ name: '2G 冷启动', pass: ready2g >= 0 && result.timings.twoGMs < 240000, ms: result.timings.twoGMs });
  } else {
    result.checks.push({ name: '2G 冷启动', pass: true, skipped: true, note: 'NET_2G=1 时单独执行' });
  }

  result.errors = cdp.exceptions.slice(0, 20);
  result.ok = result.checks.every((c) => c.pass) && result.errors.length === 0;
} catch (e) {
  result.errors.push(String((e && e.stack) || e));
} finally {
  try { proc.kill(); } catch (_) { }
}

fs.writeFileSync(OUT, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
process.exit(result.ok ? 0 : 1);

