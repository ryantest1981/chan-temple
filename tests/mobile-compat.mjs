import { getChrome } from './chrome-path.mjs';
/* =====================================================================
   移动端兼容性 / 弱网 / 性能测试（Chrome DevTools Protocol 驱动）
   ---------------------------------------------------------------------
   · 使用本机 Chrome 无头模式 + 设备仿真（视口 / DPR / 触摸 / UA）
   · 2G / 3G 通过 Network.emulateNetworkConditions 注入
   · 指标：WebGL、布局重叠、面板溢出、FPS、JS 堆、加载耗时、控制台错误
   · 结果写入 tests/results.json，截图写入 tests/screenshots/
   ===================================================================== */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT, 'tests');
const SHOT_DIR = path.join(OUT_DIR, 'screenshots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const CHROME = getChrome();
if (!CHROME) throw new Error('未找到 Chrome / Edge');

const BASE = process.env.TEST_URL || 'http://localhost:2567/';
const DEBUG_PORT = 9333 + Math.floor(Math.random() * 400);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'chan-mobile-'));

const UA = {
  ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  iosWechat: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.49(0x18003137) NetType/WIFI Language/zh_CN',
  android: 'Mozilla/5.0 (Linux; Android 14; 23127PN0CC) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  androidWechat: 'Mozilla/5.0 (Linux; Android 14; 23127PN0CC) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/116.0.0.0 Mobile Safari/537.36 MicroMessenger/8.0.49.2600(0x28003137) WeChat/arm64 Weixin NetType/WIFI Language/zh_CN',
  edgeAndroid: 'Mozilla/5.0 (Linux; Android 14; 23127PN0CC) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 EdgA/126.0.2592.106',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
};

const NET = {
  none: { latency: 0, downloadThroughput: -1, uploadThroughput: -1 },
  '3g': { latency: 100, downloadThroughput: 96 * 1024, uploadThroughput: 48 * 1024 },   // ~750 kbps
  '2g': { latency: 300, downloadThroughput: 32 * 1024, uploadThroughput: 16 * 1024 },   // ~250 kbps
};

const SCENARIOS = [
  { id: 'iphone12-portrait', label: 'iPhone 12 竖屏 · Safari', w: 390, h: 844, dpr: 3, ua: UA.ios, mobile: true, cpu: 2, net: 'none' },
  { id: 'iphone12-landscape', label: 'iPhone 12 横屏 · Safari', w: 844, h: 390, dpr: 3, ua: UA.ios, mobile: true, cpu: 2, net: 'none' },
  { id: 'iphone15pm-portrait', label: 'iPhone 15 Pro Max 竖屏 · Safari', w: 430, h: 932, dpr: 3, ua: UA.ios, mobile: true, cpu: 2, net: 'none' },
  { id: 'android-360-portrait', label: '安卓 360×800 竖屏 · Chrome', w: 360, h: 800, dpr: 3, ua: UA.android, mobile: true, cpu: 3, net: 'none' },
  { id: 'android-360-landscape', label: '安卓 360×800 横屏 · Chrome', w: 800, h: 360, dpr: 3, ua: UA.android, mobile: true, cpu: 3, net: 'none' },
  { id: 'android-393-portrait', label: '小米 / vivo 393×873 竖屏 · Chrome', w: 393, h: 873, dpr: 2.75, ua: UA.android, mobile: true, cpu: 2, net: 'none' },
  { id: 'android-412-portrait', label: '华为 412×915 竖屏 · Chrome', w: 412, h: 915, dpr: 2.625, ua: UA.android, mobile: true, cpu: 2, net: 'none' },
  { id: 'wechat-ios-portrait', label: '微信内置 · iPhone 竖屏', w: 390, h: 844, dpr: 3, ua: UA.iosWechat, mobile: true, cpu: 2, net: 'none' },
  { id: 'wechat-android-landscape', label: '微信内置 · 安卓横屏', w: 800, h: 360, dpr: 3, ua: UA.androidWechat, mobile: true, cpu: 3, net: 'none' },
  { id: 'edge-android-portrait', label: 'Edge 安卓 · 393×873 竖屏', w: 393, h: 873, dpr: 2.75, ua: UA.edgeAndroid, mobile: true, cpu: 2, net: 'none' },
  { id: 'ipad-portrait', label: 'iPad 10 竖屏 · Safari', w: 820, h: 1180, dpr: 2, ua: UA.ipad, mobile: true, tablet: true, cpu: 1, net: 'none' },
  { id: 'ipad-landscape', label: 'iPad 10 横屏 · Safari', w: 1180, h: 820, dpr: 2, ua: UA.ipad, mobile: true, tablet: true, cpu: 1, net: 'none' },
  { id: 'iphone12-3g', label: 'iPhone 12 竖屏 · 3G 弱网', w: 390, h: 844, dpr: 3, ua: UA.ios, mobile: true, cpu: 2, net: '3g' },
  // 2G 冷启动单独用 tests/network-matrix.mjs（NET_2G=1），避免移动端矩阵整体超时
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------- CDP 客户端 ---------------- */
class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.handlers = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        const list = this.handlers.get(msg.method) || [];
        for (const fn of list) fn(msg.params);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error('CDP timeout: ' + method));
        }
      }, 180000);
    });
  }
  on(method, fn) {
    const list = this.handlers.get(method) || [];
    list.push(fn);
    this.handlers.set(method, list);
  }
  once(method) {
    return new Promise((resolve) => this.on(method, resolve));
  }
}

async function launch() {
  const proc = spawn(CHROME, [
    '--headless=new',
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${PROFILE}`,
    '--no-first-run', '--no-default-browser-check', '--no-sandbox',
    '--disable-features=Translate,MediaRouter,OptimizationHints',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--hide-scrollbars', '--mute-audio',
    '--ignore-gpu-blocklist',
    ...(process.env.SWIFT === '1' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11']),
    '--window-size=1280,900',
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stderr.on('data', () => { });
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      if (r.ok) return proc;
    } catch (_) { }
    await sleep(200);
  }
  throw new Error('Chrome 启动超时');
}

async function newPage() {
  const r = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/new?about:blank`, { method: 'PUT' });
  const target = await r.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  return { cdp: new CDP(ws), targetId: target.id };
}

async function closePage(targetId) {
  try { await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/close/${targetId}`); } catch (_) { }
}

/* ---------------- 页面内测量脚本 ---------------- */
const MEASURE_LAYOUT = `(() => {
  const ids = ['titleChip','fpsChip','roomChip','nickCard','btnLook','hint','buttons','ritualDock','joyZone','volPanel','focusChip','charInfo','blessSheet','toast'];
  const vw = innerWidth, vh = innerHeight;
  const info = {};
  for (const id of ids) {
    const el = document.getElementById(id);
    if (!el) continue;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const visible = s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > .05 && r.width > 1 && r.height > 1;
    info[id] = { visible, x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
      right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) };
  }
  const vis = Object.entries(info).filter(([, v]) => v.visible);
  const overlaps = [];
  for (let i = 0; i < vis.length; i++) {
    for (let j = i + 1; j < vis.length; j++) {
      const [a, ra] = vis[i], [b, rb] = vis[j];
      // toast 是瞬时、不可点击的提示层，不参与静态布局碰撞判定
      if (a === 'toast' || b === 'toast') continue;
      const ox = Math.min(ra.right, rb.right) - Math.max(ra.x, rb.x);
      const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.y, rb.y);
      if (ox > 2 && oy > 2) overlaps.push({ a, b, area: Math.round(ox * oy), w: Math.round(ox), h: Math.round(oy) });
    }
  }
  const offscreen = vis.filter(([, v]) => v.x < -1 || v.y < -1 || v.right > vw + 1 || v.bottom > vh + 1)
    .map(([id, v]) => ({ id, x: v.x, y: v.y, right: v.right, bottom: v.bottom }));
  const chip = document.getElementById('roomChip');
  const chipOverflow = chip ? { scrollWidth: chip.scrollWidth, clientWidth: chip.clientWidth } : null;
  const smallTargets = [...document.querySelectorAll('#hud button')].filter((b) => {
    if (b.checkVisibility && !b.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const s = getComputedStyle(b);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < .05) return false;
    const r = b.getBoundingClientRect();
    const onScreen = r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
    return onScreen && r.width > 1 && (r.width < 44 || r.height < 44);
  }).map((b) => ({ id: b.id, w: +b.getBoundingClientRect().width.toFixed(1), h: +b.getBoundingClientRect().height.toFixed(1) }));
  return { vw, vh, dpr: devicePixelRatio, info, overlaps, offscreen, chipOverflow, smallTargets,
    body: document.body.className, fps: document.getElementById('fpsChip').textContent,
    screen: { w: screen.width, h: screen.height },
    canvas: (() => { const c = document.getElementById('scene'); return c ? { w: c.width, h: c.height, cssW: c.clientWidth, cssH: c.clientHeight } : null; })() };
})()`;

const MEASURE_WEBGL = `(() => {
  const c = document.getElementById('scene');
  const gl = c && (c.getContext('webgl2') || c.getContext('webgl'));
  if (!gl) return { ok: false, reason: 'no context' };
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  return {
    ok: true,
    version: gl.getParameter(gl.VERSION),
    vendor: gl.getParameter(gl.VENDOR),
    renderer: gl.getParameter(gl.RENDERER),
    unmasked: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null,
    maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    lost: gl.isContextLost()
  };
})()`;

const SAMPLE_FPS = (ms) => `new Promise((resolve) => {
  let frames = 0, t0 = 0;
  function tick(t) {
    if (!t0) t0 = t;
    frames++;
    if (t - t0 >= ${ms}) resolve({ rafFps: +(frames * 1000 / (t - t0)).toFixed(1), frames, span: Math.round(t - t0) });
    else requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})`;

const SAMPLE_CHIP_FPS = `new Promise((resolve) => {
  const vals = [];
  const read = () => {
    const m = /(\\d+)/.exec(document.getElementById('fpsChip').textContent || '');
    if (m) vals.push(Number(m[1]));
  };
  read();
  const timer = setInterval(read, 500);
  setTimeout(() => {
    clearInterval(timer);
    read();
    const good = vals.filter((v) => v > 0);
    const avg = good.length ? +(good.reduce((a, b) => a + b, 0) / good.length).toFixed(1) : 0;
    resolve({ samples: vals, avg, min: good.length ? Math.min(...good) : 0, max: good.length ? Math.max(...good) : 0 });
  }, 5200);
})`;

const PANEL_CHECK = `(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = {};
  const check = async (id, openFn, closeFn) => {
    try {
      openFn();
      await sleep(430);
      const p = document.getElementById(id);
      const r = p.getBoundingClientRect();
      const s = getComputedStyle(p);
      const first = p.querySelector('button, input');
      const last = [...p.querySelectorAll('button, input')].pop();
      out[id] = {
        open: p.classList.contains('open') || p.classList.contains('show'),
        x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
        right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1),
        scrollH: p.scrollHeight, clientH: p.clientHeight,
        overflowY: s.overflowY, fitsH: r.height <= innerHeight + 1,
        contentOverflow: p.scrollHeight > p.clientHeight + 2,
        lastBottom: last ? +last.getBoundingClientRect().bottom.toFixed(1) : null,
        firstBottom: first ? +first.getBoundingClientRect().bottom.toFixed(1) : null
      };
      closeFn();
      await sleep(380);
    } catch (e) { out[id] = { error: String(e && e.message || e) }; }
  };
  await check('lookPanel', () => document.getElementById('btnLook').click(), () => document.getElementById('btnPanelClose').click());
  await check('perfPanel', () => document.getElementById('fpsChip').click(), () => document.getElementById('btnPerfClose').click());
  await check('roomPanel', () => {
    const c = document.getElementById('roomChip');
    c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10, pointerId: 1 }));
    c.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 10, clientY: 10, pointerId: 1 }));
  }, () => document.getElementById('btnRoomClose').click());
  await check('volBody', () => document.getElementById('btnVol').click(), () => document.getElementById('btnVol').click());
  try {
    document.getElementById('btnVol').click();
    await sleep(430);
    const wrap = document.getElementById('volPanel');
    const wr = wrap.getBoundingClientRect();
    const bodyEl = document.getElementById('volBody');
    const br = bodyEl ? bodyEl.getBoundingClientRect() : wr;
    const hit = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const ox = Math.min(br.right, r.right) - Math.max(br.left, r.left);
      const oy = Math.min(br.bottom, r.bottom) - Math.max(br.top, r.top);
      return ox > 2 && oy > 2 ? { sel, w: Math.round(ox), h: Math.round(oy) } : null;
    };
    out.volPanel = {
      x: +wr.x.toFixed(1), y: +wr.y.toFixed(1), w: +wr.width.toFixed(1), h: +wr.height.toFixed(1),
      right: +wr.right.toFixed(1), bottom: +wr.bottom.toFixed(1),
      body: { x: +br.x.toFixed(1), y: +br.y.toFixed(1), w: +br.width.toFixed(1), h: +br.height.toFixed(1), bottom: +br.bottom.toFixed(1) },
      inside: wr.x >= -1 && wr.y >= -1 && wr.right <= innerWidth + 1 && wr.bottom <= innerHeight + 1
        && br.x >= -1 && br.y >= -1 && br.right <= innerWidth + 1 && br.bottom <= innerHeight + 1,
      overlap: [hit('#buttons'), hit('#ritualDock'), hit('#joyZone')].filter(Boolean)
    };
    document.getElementById('btnVol').click();
    await sleep(320);
  } catch (e) { out.volPanel = { error: String(e && e.message || e) }; }
  return out;
})()`;

const READY = `(() => {
  const splash = document.getElementById('splash');
  const chip = document.getElementById('fpsChip');
  return !!(chip && chip.textContent && chip.textContent !== '-- FPS' && (!splash || splash.classList.contains('hide') || splash.parentNode === null));
})()`;

const TIMING = `(() => {
  const n = performance.getEntriesByType('navigation')[0] || {};
  const res = performance.getEntriesByType('resource');
  const by = (re) => res.filter((r) => re.test(r.name)).reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0);
  return {
    domContentLoaded: Math.round(n.domContentLoadedEventEnd || 0),
    loadEvent: Math.round(n.loadEventEnd || 0),
    firstPaint: Math.round((performance.getEntriesByName('first-paint')[0] || {}).startTime || 0),
    transferTotal: res.reduce((s, r) => s + (r.transferSize || 0), 0),
    transferHtml: by(/(\\/|buddhist-hall\\.html)(\\?|$)/),
    transferThree: by(/three\\.module\\.js/),
    resources: res.map((r) => ({ name: r.name.split('/').pop(), size: r.transferSize || 0, dur: Math.round(r.duration || 0) })).slice(0, 20)
  };
})()`;

/* ---------------- 单场景 ---------------- */
async function runScenario(sc) {
  const { cdp, targetId } = await newPage();
  const errors = [];
  const logs = [];
  cdp.on('Runtime.exceptionThrown', (p) => errors.push('exception: ' + (p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'unknown')));
  cdp.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error' || p.type === 'assert') {
      const text = (p.args || []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300);
      errors.push(p.type + ': ' + text);
    }
  });
  cdp.on('Log.entryAdded', (p) => {
    logs.push({ level: p.entry.level, text: String(p.entry.text || '').slice(0, 300), url: p.entry.url });
    if (p.entry.level === 'error') errors.push('log: ' + String(p.entry.text || '').slice(0, 200));
  });
  await Promise.all([
    cdp.send('Page.enable'), cdp.send('Runtime.enable'), cdp.send('Network.enable'),
    cdp.send('Performance.enable'), cdp.send('Log.enable'),
  ]);
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: sc.w, height: sc.h, deviceScaleFactor: sc.dpr, mobile: !!sc.mobile,
    screenWidth: sc.w, screenHeight: sc.h,
  });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: !!sc.mobile, maxTouchPoints: 5 });
  await cdp.send('Emulation.setUserAgentOverride', {
    userAgent: sc.ua, platform: sc.tablet ? 'iPad' : (/\biPhone|\biPad/.test(sc.ua) ? 'iPhone' : 'Linux armv8l'),
    acceptLanguage: 'zh-CN,zh;q=0.9',
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: sc.cpu || 1 });
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const net = NET[sc.net] || NET.none;
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: net.latency, downloadThroughput: net.downloadThroughput, uploadThroughput: net.uploadThroughput,
    connectionType: sc.net === '2g' ? 'cellular2g' : sc.net === '3g' ? 'cellular3g' : 'wifi',
  });
  try {
    await cdp.send('Storage.clearDataForOrigin', { origin: new URL(BASE).origin, storageTypes: 'all' });
  } catch (_) { }
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: BASE + (BASE.includes('?') ? '&' : '?') + 't=' + t0 });
  let ready = false, readyMs = 0;
  const readyLimit = sc.net === '2g' ? 240000 : sc.net === '3g' ? 90000 : 45000;
  while (Date.now() - t0 < readyLimit) {
    await sleep(250);
    try {
      const r = await cdp.send('Runtime.evaluate', { expression: READY, returnByValue: true });
      if (r.result && r.result.value) { ready = true; readyMs = Date.now() - t0; break; }
    } catch (_) { }
  }
  const result = { id: sc.id, label: sc.label, viewport: `${sc.w}x${sc.h}@${sc.dpr}x`, net: sc.net, cpu: sc.cpu, ready, readyMs };
  if (!ready) {
    let body = '';
    try { const r = await cdp.send('Runtime.evaluate', { expression: `document.body ? document.body.innerText.slice(0, 400) : 'no body'`, returnByValue: true }); body = r.result.value; } catch (_) { }
    result.timeoutBody = body;
    result.errors = errors;
    await closePage(targetId);
    return result;
  }
  await sleep(sc.net === 'none' ? 2200 : 1200);
  const evalV = async (expr) => {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'eval error');
    return r.result.value;
  };
  if (process.env.TEST_QUALITY_CLICK) {
    await evalV(`document.getElementById('btnQuality').click()`);
    await sleep(2600);
  }
  result.timing = await evalV(TIMING);
  result.webgl = await evalV(MEASURE_WEBGL);
  result.layout = await evalV(MEASURE_LAYOUT);
  result.panels = await evalV(PANEL_CHECK);
  if (process.env.TEST_PANELS === '1') {
    const shot = async (name) => {
      const s = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 80, fromSurface: true });
      fs.writeFileSync(path.join(SHOT_DIR, sc.id + '-' + name + '.jpg'), Buffer.from(s.data, 'base64'));
    };
    const act = async (expr) => { await evalV(expr); await sleep(520); };
    await act(`document.getElementById('fpsChip').click()`); await shot('perf');
    await act(`document.getElementById('perfPanel').scrollTop = 99999`); await shot('perf-bottom');
    await evalV(`document.getElementById('btnPerfClose').click()`); await sleep(380);
    await act(`document.getElementById('btnVol').click()`); await shot('volume');
    await evalV(`document.getElementById('btnVol').click()`); await sleep(320);
    await act(`document.getElementById('btnLook').click()`); await shot('look');
    await evalV(`document.getElementById('btnPanelClose').click()`); await sleep(380);
  }
  // 触摸交互：摇杆按下 / 双指捏合，确认不触发页面滚动或缩放
  const joyRect = result.layout.info.joyZone;
  const touch = {};
  if (joyRect && joyRect.visible) {
    const cx = Math.round(joyRect.x + joyRect.w / 2);
    const cy = Math.round(joyRect.y + joyRect.h / 2);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] });
    await sleep(150);
    touch.joyActive = await evalV(`document.getElementById('joyZone').classList.contains('active')`);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + 24, y: cy - 24, id: 1 }] });
    await sleep(250);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    touch.joyMoved = await evalV(`document.getElementById('joyZone').className`);
  }
  const vw = result.layout.vw, vh = result.layout.vh;
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: vw / 2 - 45, y: vh / 2, id: 11 }, { x: vw / 2 + 45, y: vh / 2, id: 12 }],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: vw / 2 - 95, y: vh / 2, id: 11 }, { x: vw / 2 + 95, y: vh / 2, id: 12 }],
  });
  await sleep(250);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  touch.scrollY = await evalV('Math.round(scrollY)');
  touch.viewScale = await evalV('visualViewport ? +visualViewport.scale.toFixed(2) : 1');
  result.touch = touch;
  const raf = await evalV(SAMPLE_FPS(2000));
  const chipFps = await evalV(SAMPLE_CHIP_FPS);
  result.fps = { ...chipFps, rafFps: raf.rafFps };
  result.layoutAfter = await evalV(MEASURE_LAYOUT);
  try {
    const perf = await cdp.send('Performance.getMetrics');
    const m = Object.fromEntries(perf.metrics.map((x) => [x.name, x.value]));
    result.memory = {
      jsHeapUsedMB: +(m.JSHeapUsedSize / 1048576).toFixed(1),
      jsHeapTotalMB: +(m.JSHeapTotalSize / 1048576).toFixed(1),
      nodes: m.Nodes, documents: m.Documents,
    };
    const counters = await cdp.send('Memory.getDOMCounters');
    result.memory.domNodes = counters.nodes;
  } catch (_) { }
  result.errors = errors;
  result.logs = logs.filter((l) => l.level === 'error').slice(0, 5);
  try {
    const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 78, fromSurface: true });
    const file = path.join(SHOT_DIR, sc.id + '.jpg');
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
    result.screenshot = 'screenshots/' + sc.id + '.jpg';
  } catch (e) { result.screenshotError = String(e.message); }
  await closePage(targetId);
  return result;
}

/* ---------------- 主流程 ---------------- */
const ONLY = (process.env.TEST_ONLY || '').split(',').map((s) => s.trim()).filter(Boolean);
const CPU_OVERRIDE = Number(process.env.TEST_CPU || 0);
const RUN = ONLY.length ? SCENARIOS.filter((s) => ONLY.includes(s.id)) : SCENARIOS;
if (CPU_OVERRIDE > 0) for (const s of RUN) s.cpu = CPU_OVERRIDE;
const proc = await launch();
const results = [];
const RESULT_FILE = path.join(OUT_DIR, process.env.TEST_OUT || 'results.json');
try {
  for (const sc of RUN) {
    process.stdout.write(`\n▶ ${sc.label} ... `);
    const r = await runScenario(sc);
    results.push(r);
    console.log(r.ready ? `ready ${r.readyMs}ms · ${r.fps ? r.fps.avg + 'fps' : '?'}` : 'TIMEOUT');
    fs.writeFileSync(RESULT_FILE, JSON.stringify({ base: BASE, at: new Date().toISOString(), results }, null, 2));
  }
} finally {
  try { proc.kill(); } catch (_) { }
  await sleep(500);
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch (_) { }
}
console.log('\n完成 → ' + RESULT_FILE);
process.exit(0);
