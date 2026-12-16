import { getChrome } from './chrome-path.mjs';
/* =====================================================================
   功能回归冒烟测试（移动端 Chrome 仿真）
   · 法号 / 形象持久化（localStorage → 刷新后恢复）
   · 画质三档循环（自动 → 节能 → 高清）与渲染像素比变化
   · 木鱼 / 念珠 / 上香 仪式按钮
   · 视角面板、随喜面板、性能面板打开关闭
   · 运行时无报错
   结果：tests/results-smoke.json
   ===================================================================== */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'tests', 'results-smoke.json');
const CHROME = getChrome();
const BASE = process.env.TEST_URL || 'http://localhost:2567/';
const PORT = 9800 + Math.floor(Math.random() * 150);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'chan-smoke-'));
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

async function newPage() {
  const r = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
  const t = await r.json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  return { cdp: new CDP(ws), id: t.id };
}

const READY = `(() => {
  const chip = document.getElementById('fpsChip');
  const splash = document.getElementById('splash');
  return !!(chip && chip.textContent && chip.textContent !== '-- FPS' && (!splash || splash.classList.contains('hide') || splash.parentNode === null));
})()`;

const proc = await launch();
const { cdp, id } = await newPage();
const errors = [];
cdp.send('Runtime.enable');
cdp.send('Page.enable');
cdp.send('Log.enable');
cdp.ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.method === 'Runtime.exceptionThrown') errors.push(String(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
    const text = String(m.params.entry.text);
    if (!/navigator\.vibrate/.test(text)) errors.push(text.slice(0, 200)); // 无用户手势时的震动限制，不是页面错误
  }
});
const evalV = async (expr) => {
  const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
  return r.result.value;
};
const waitReady = async (limit = 30000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < limit) {
    await sleep(250);
    try { if (await evalV(READY)) return true; } catch (_) { }
  }
  return false;
};

await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true, screenWidth: 390, screenHeight: 844 });
await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await cdp.send('Emulation.setUserAgentOverride', {
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  platform: 'iPhone', acceptLanguage: 'zh-CN,zh;q=0.9',
});
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
await cdp.send('Page.navigate', { url: BASE + '?smoke=' + Date.now() });
const ready = await waitReady();
const report = { ready, steps: {} };

/* 1. 写入法号 / 形象，刷新验证持久化 */
await evalV(`localStorage.setItem('chan_nick_v1','测试法号'); localStorage.setItem('chan_look_v1','jade')`);
await cdp.send('Page.reload', { ignoreCache: true });
await waitReady();
await sleep(1200);
report.steps.persist = await evalV(`({
  nick: document.getElementById('nickName').textContent,
  look: document.getElementById('ciLook').textContent,
  savedNick: localStorage.getItem('chan_nick_v1'),
  savedLook: localStorage.getItem('chan_look_v1'),
  body: document.body.className,
  webgl: (() => { const c = document.getElementById('scene'); const gl = c.getContext('webgl2') || c.getContext('webgl'); return gl ? { ok: true, lost: gl.isContextLost() } : { ok: false }; })()
})`);

/* 2. 画质三档循环 + 像素比变化 */
report.steps.quality = await evalV(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const btn = document.getElementById('btnQuality');
  const canvas = document.getElementById('scene');
  const out = [];
  for (let i = 0; i < 3; i++) {
    out.push({ mode: btn.textContent, w: canvas.width, h: canvas.height });
    btn.click();
    await sleep(900);
  }
  out.push({ mode: btn.textContent, w: canvas.width, h: canvas.height });
  return out;
})()`);

/* 3. 仪式按钮：木鱼 / 念珠 / 上香 */
report.steps.ritual = await evalV(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const read = () => ({
    wood: document.getElementById('woodBadge').textContent,
    beads: document.getElementById('beadBadge').textContent,
    incense: document.getElementById('incenseBadge').textContent,
    toast: document.getElementById('toast').textContent
  });
  const before = read();
  document.getElementById('btnWoodfish').click(); await sleep(260);
  const afterWood = read();
  document.getElementById('btnBeads').click(); await sleep(260);
  document.getElementById('btnIncense').click(); await sleep(700);
  return { before, afterWood, after: read() };
})()`);

/* 4. 面板打开 / 关闭 */
report.steps.panels = await evalV(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = {};
  const one = async (name, openSel, closeSel, cls) => {
    document.querySelector(openSel).click();
    await sleep(420);
    const p = document.querySelector(openSel);
    const target = document.getElementById(cls);
    out[name] = { open: target ? target.classList.contains('open') || target.classList.contains('show') : null };
    if (closeSel) document.querySelector(closeSel).click();
    else p.click();
    await sleep(360);
    out[name].closed = target ? !(target.classList.contains('open') || target.classList.contains('show')) : null;
  };
  await one('look', '#btnLook', '#btnPanelClose', 'lookPanel');
  const donateBtn = document.getElementById('btnDonate');
  if (!donateBtn) {
    out.donate = { absent: true, compliant: true };
  } else {
    out.donate = { absent: false, compliant: false };
  }
  await one('perf', '#fpsChip', '#btnPerfClose', 'perfPanel');
  return out;
})()`);

/* 5. 修行四事：108 拜 / 祈福 / 每日禅语（不发语音权限） */
report.steps.practice = await evalV(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = {};
  out.quoteIdle = !document.getElementById('quoteScreen').classList.contains('show');
  document.getElementById('btnPractice').click();
  await sleep(320);
  out.open = document.getElementById('practiceSheet').classList.contains('show');
  out.tiles = document.querySelectorAll('.practice-tile').length;
  out.date = document.getElementById('pracDate').textContent;
  document.querySelector('.practice-tile[data-prac="bow"]').click();
  await sleep(360);
  out.bowOpen = document.getElementById('bowSheet').classList.contains('show');
  document.getElementById('btnBowTap').click();
  document.getElementById('btnBowTap').click();
  await sleep(160);
  out.bowCount = document.getElementById('bowCount').textContent;
  const saved = JSON.parse(localStorage.getItem('chan_bow108_v1') || '{}');
  out.bowSaved = saved.count === 2 && saved.total >= 2;
  out.bowDots = document.querySelectorAll('#bowDots i.on').length;
  document.getElementById('btnBowReset').click();
  await sleep(120);
  out.bowReset = document.getElementById('bowCount').textContent === '0' &&
    JSON.parse(localStorage.getItem('chan_bow108_v1') || '{}').count === 0;
  document.getElementById('btnBowClose').click();
  await sleep(260);
  out.bowClosed = !document.getElementById('bowSheet').classList.contains('show');

  document.getElementById('btnPractice').click();
  await sleep(240);
  document.querySelector('.practice-tile[data-prac="wish"]').click();
  await sleep(340);
  out.wishOpen = document.getElementById('wishSheet').classList.contains('show');
  document.getElementById('wishText').value = '愿测试同修平安';
  document.getElementById('btnWishHang').click();
  await sleep(380);
  const wishes = JSON.parse(localStorage.getItem('chan_wish_v1') || '[]');
  out.wishSaved = wishes[0] && wishes[0].text === '愿测试同修平安';
  out.wishCount = document.getElementById('wishCount').textContent;
  out.wishClosed = !document.getElementById('wishSheet').classList.contains('show');

  document.getElementById('btnPractice').click();
  await sleep(240);
  document.querySelector('.practice-tile[data-prac="quote"]').click();
  await sleep(380);
  out.quoteOpen = document.getElementById('quoteScreen').classList.contains('show');
  out.quoteText = document.getElementById('quoteText').textContent;
  out.quoteFrom = document.getElementById('quoteFrom').textContent;
  out.clock = /^\\d{2}:\\d{2}$/.test(document.getElementById('quoteClock').textContent);
  document.getElementById('btnQuoteCopy').click();
  const auto = document.getElementById('quoteAuto');
  auto.checked = true; auto.dispatchEvent(new Event('change', { bubbles: true }));
  out.autoOn = localStorage.getItem('chan_quote_auto_v1') === '1';
  auto.checked = false; auto.dispatchEvent(new Event('change', { bubbles: true }));
  out.autoOff = localStorage.getItem('chan_quote_auto_v1') === '0';
  document.getElementById('btnQuoteClose').click();
  await sleep(300);
  out.quoteClosed = !document.getElementById('quoteScreen').classList.contains('show');
  return out;
})()`);

/* 6. 场景切换：禅房抄经 / 庭院赏花喂鱼 / 户外远眺听风 / 返回佛堂 */
report.steps.scenes = await evalV(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitArea = async (id, ms = 15000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      if (document.body.dataset.area === id && !document.getElementById('areaLoad').classList.contains('show')) return true;
      await sleep(140);
    }
    return false;
  };
  const openPanel = () => {
    const b = document.getElementById('btnArea'); const r = b.getBoundingClientRect();
    const o = { bubbles: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, pointerId: 1, pointerType: 'touch' };
    b.dispatchEvent(new PointerEvent('pointerdown', o));
    b.dispatchEvent(new PointerEvent('pointerup', o));
  };
  const go = async (id) => {
    openPanel(); await sleep(340);
    document.querySelector('#areaStrip .area-card[data-id="' + id + '"]').click();
    return waitArea(id);
  };
  const acts = () => [...document.querySelectorAll('#areaDock .ritual-btn')].map((b) => b.dataset.act);
  const toast = () => document.getElementById('toast').textContent;
  const out = {};
  out.zen = await go('zen');
  out.dockZen = acts();
  document.querySelector('#areaDock .ritual-btn[data-act="sutra"]').click();
  await sleep(360);
  out.sutraOpen = document.getElementById('sutraSheet').classList.contains('show');
  // 手写：合成一笔横画，等待自动识别
  const pad = document.getElementById('sutraPad');
  const r = pad.getBoundingClientRect();
  const fire = (type, x, y) => pad.dispatchEvent(new PointerEvent(type, {
    clientX: x, clientY: y, pointerId: 21, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true
  }));
  fire('pointerdown', r.left + r.width * .2, r.top + r.height * .5);
  for (let i = 1; i <= 10; i++) fire('pointermove', r.left + r.width * (.2 + .6 * i / 10), r.top + r.height * .5);
  fire('pointerup', r.left + r.width * .8, r.top + r.height * .5);
  await sleep(1250);
  out.handwrite = {
    chars: document.querySelectorAll('#sutraLine .sutra-line-char').length,
    cands: document.querySelectorAll('#sutraCands button').length,
    sub: document.getElementById('sutraSub').textContent
  };
  if (out.handwrite.cands) document.querySelector('#sutraCands button').click();
  const input = document.getElementById('sutraInput');
  input.value = '心';
  document.getElementById('btnSutraInput').click();
  await sleep(120);
  out.sutraLine = document.getElementById('sutraLine').textContent.trim();
  const before = parseInt(localStorage.getItem('chan_sutra_v1') || '0', 10);
  document.getElementById('btnSutraDone').click();
  await sleep(420);
  out.sutraPreview = document.getElementById('scrollPreview').classList.contains('show');
  out.sutraScroll = (() => { try { return JSON.parse(localStorage.getItem('chan_sutra_scroll_v1') || '{}').text || ''; } catch (_) { return ''; } })();
  out.sutraInc = parseInt(localStorage.getItem('chan_sutra_v1') || '0', 10) === before + 1;
  out.scrollImg = (document.getElementById('scrollImg').src || '').startsWith('data:image/png');
  document.getElementById('btnScrollClose').click();
  out.sutraClosed = !document.getElementById('sutraSheet').classList.contains('show');
  document.querySelector('#areaDock .ritual-btn[data-act="tea"]').click();
  await sleep(320);
  out.teaToast = toast();
  out.court = await go('court');
  out.dockCourt = acts();
  document.querySelector('#areaDock .ritual-btn[data-act="flower"]').click();
  await sleep(320);
  out.flowerToast = toast();
  document.querySelector('#areaDock .ritual-btn[data-act="koi"]').click();
  await sleep(320);
  out.koiToast = toast();
  out.out = await go('out');
  out.dockOut = acts();
  document.querySelector('#areaDock .ritual-btn[data-act="vista"]').click();
  await sleep(400);
  out.vistaToast = toast();
  document.querySelector('#areaDock .ritual-btn[data-act="vista"]').click();
  document.querySelector('#areaDock .ritual-btn[data-act="wind"]').click();
  await sleep(320);
  out.windToast = toast();
  document.querySelector('#areaDock .ritual-btn[data-act="river"]').click();
  await sleep(360);
  out.riverToast = toast();
  out.hall = await go('hall');
  out.hallRoom = document.getElementById('roomChipName').textContent;
  out.ritualDock = getComputedStyle(document.getElementById('ritualDock')).display;
  out.areaDock = getComputedStyle(document.getElementById('areaDock')).display;
  return out;
})()`);

/* 7. 多语言：语言面板打开 / 切 EN / 持久化 / 无溢出 / 切回中文 */
report.steps.lang = await evalV(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = {};
  const fit = (sel) => [...document.querySelectorAll(sel)].every((el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1);
  const fitBad = (sel) => [...document.querySelectorAll(sel)].filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
    .map((el) => ({ id: el.id || el.className, sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight, fs: getComputedStyle(el).fontSize, text: (el.textContent || '').trim().slice(0, 20) }));
  document.getElementById('btnLang').click();
  await sleep(420);
  out.panelOpen = document.getElementById('langPanel').classList.contains('open');
  out.cards = document.querySelectorAll('#langStrip .lang-card').length;
  out.btnLabelZh = document.getElementById('btnLang').textContent;
  document.querySelector('#langStrip .lang-card[data-lang="en"]').click();
  await sleep(520);
  out.langAfterSwitch = document.body.dataset.lang;
  out.titleAfterSwitch = document.title;
  out.btnLabelEn = document.getElementById('btnLang').textContent;
  out.titleChipEn = document.getElementById('titleChip').textContent;
  out.hintEn = document.getElementById('hint').textContent.slice(0, 30);
  out.practiceAriaEn = document.getElementById('btnPractice').getAttribute('aria-label');
  out.savedEn = localStorage.getItem('chan_lang_v1');
  out.noOverflowEn = fit('#btnLang') && fit('.rbtn') && fit('#btnLook') && fit('#btnArea');
  if (!out.noOverflowEn) {
    out.fitBad = [...fitBad('#btnLang'), ...fitBad('.rbtn'), ...fitBad('#btnLook'), ...fitBad('#btnArea')];
  }
  document.getElementById('btnLangDone').click();
  await sleep(320);
  out.panelClosed = !document.getElementById('langPanel').classList.contains('open');
  await new Promise((r) => setTimeout(r, 0));
  return out;
})()`);
await cdp.send('Page.reload', { ignoreCache: true });
await waitReady();
await sleep(1000);
report.steps.langPersist = await evalV(`({
  lang: document.body.dataset.lang,
  title: document.title,
  btn: document.getElementById('btnLang').textContent,
  chip: document.getElementById('titleChip').textContent
})`);
report.steps.langBack = await evalV(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  document.getElementById('btnLang').click();
  await sleep(420);
  document.querySelector('#langStrip .lang-card[data-lang="zh"]').click();
  await sleep(520);
  const out = {
    lang: document.body.dataset.lang,
    title: document.title,
    chip: document.getElementById('titleChip').textContent,
    htmlLang: document.documentElement.lang
  };
  document.getElementById('btnLangDone').click();
  await sleep(300);
  return out;
})()`);

report.errors = errors;
fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
try { proc.kill(); } catch (_) { }
await sleep(400);
try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch (_) { }
process.exit(0);
