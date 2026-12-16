import { getChrome } from './chrome-path.mjs';
/* 共修面板 UI 冒烟：入口 / 三页签 / 静坐计时 / 四轨音效 / 减弱动效 / 引导 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const CHROME = getChrome();
const BASE = process.env.TEST_URL || 'http://127.0.0.1:2599/';
const PORT = 9950 + Math.floor(Math.random() * 40);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'chan-more-'));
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
      setTimeout(() => { if (this.pending.delete(id)) reject(new Error('timeout ' + method)); }, 30000);
    });
  }
}

const proc = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
  '--no-first-run', '--no-default-browser-check', '--no-sandbox', '--ignore-gpu-blocklist',
  '--use-angle=d3d11', '--hide-scrollbars', '--mute-audio', '--window-size=390,844', 'about:blank',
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
  const errors = [];
  cdp.send('Runtime.enable');
  cdp.send('Page.enable');
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') errors.push(String(m.params.exceptionDetails.text));
  });
  const evalV = async (expr) => {
    const r2 = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r2.exceptionDetails) throw new Error(r2.exceptionDetails.text + ' ' + (r2.exceptionDetails.exception && r2.exceptionDetails.exception.description || ''));
    return r2.result.value;
  };
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true, screenWidth: 390, screenHeight: 844 });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__errs = []; addEventListener('error', (e) => window.__errs.push(String(e.message || e.error))); addEventListener('unhandledrejection', (e) => window.__errs.push('rej:' + String(e.reason)));`
  });
  await cdp.send('Page.navigate', { url: BASE + '?more=' + Date.now() });
  const READY = `(() => {
    const chip = document.getElementById('fpsChip');
    const splash = document.getElementById('splash');
    return !!(chip && chip.textContent && chip.textContent !== '-- FPS' && (!splash || splash.classList.contains('hide') || splash.parentNode === null));
  })()`;
  for (let i = 0; i < 120; i++) {
    await sleep(250);
    try { if (await evalV(READY)) break; } catch (_) { }
  }
  // 等 3D/共修 UI 初始化完成（灯位与静坐时长由 JS 生成）
  for (let i = 0; i < 80; i++) {
    await sleep(250);
    try {
      const ok = await evalV(`document.getElementById('lanternGrid').children.length === 24 && document.getElementById('sitDurations').children.length === 5`);
      if (ok) break;
    } catch (_) { }
  }
  await sleep(1200);
  const moreReady = await evalV(`window.__moreReady === true`);
  const moreError = await evalV(`window.__moreError || ''`);
  const pageErrors = await evalV(`window.__errs || []`);

  const guideShown = await evalV(`document.getElementById('guideMask').classList.contains('show')`);
  if (guideShown) await evalV(`document.getElementById('btnGuideSkip').click()`);

  await evalV(`document.getElementById('btnMore').click()`);
  await sleep(300);
  let opened = await evalV(`document.getElementById('morePanel').classList.contains('open')`);
  if (!opened) {
    await evalV(`document.getElementById('btnMore').click()`);
    await sleep(300);
    opened = await evalV(`document.getElementById('morePanel').classList.contains('open')`);
  }
  const slots = await evalV(`document.querySelectorAll('#lanternGrid .lantern-slot').length`);
  const colors = await evalV(`document.querySelectorAll('#lanternColors .lantern-color').length`);

  await evalV(`document.querySelector('[data-more-tab="sit"]').click()`);
  const durations = await evalV(`document.querySelectorAll('#sitDurations .sit-duration').length`);
  await evalV(`document.querySelector('#sitDurations .sit-duration[data-min="5"]').click()`);
  await evalV(`document.getElementById('btnSitStart').click()`);
  await sleep(1300);
  const sit = await evalV(`({
    chip: document.getElementById('sitChip').classList.contains('show'),
    clock: document.getElementById('sitClock').textContent,
    state: document.getElementById('sitState').textContent
  })`);
  await evalV(`document.getElementById('btnSitStop').click()`);

  await evalV(`document.querySelector('[data-more-tab="settings"]').click()`);
  await evalV(`(() => { const el = document.getElementById('mixRain'); el.value = '50'; el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const mixSaved = await evalV(`localStorage.getItem('chan_mix_v1')`);
  await evalV(`(() => { const el = document.getElementById('setReduce'); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  const reduced = await evalV(`document.body.classList.contains('reduce-motion')`);
  await evalV(`document.querySelector('#seasonPicker [data-season="autumn"]').click()`);
  const season = await evalV(`document.body.dataset.season`);
  const seasonSaved = await evalV(`localStorage.getItem('chan_season_v1')`);

  await evalV(`document.getElementById('btnLegal').click()`);
  await sleep(300);
  const legalOpen = await evalV(`document.getElementById('legalSheet').classList.contains('open') && document.querySelector('.legal-body').textContent.length > 40`);
  await evalV(`document.getElementById('btnLegalClose').click()`);
  await evalV(`document.getElementById('btnMore').click()`);

  await sleep(2200);
  const roomName = await evalV(`document.getElementById('roomChipName').textContent`);
  let lanternAdded = false;
  let lanternOps = false;
  let lanternEdited = false;
  let lanternDeleted = false;
  let tileAdded = false;
  let incenseJoined = false;
  let incenseMine = '';
  let roomInUrl = false;
  if (roomName && !/连接|未连接|单机|offline|connecting/i.test(roomName)) {
    roomInUrl = await evalV(`location.search.includes('room=')`);
    await evalV(`document.querySelector('[data-more-tab="collective"]').click()`);
    await evalV(`document.getElementById('lanternGrid').children[0].click()`);
    await evalV(`document.getElementById('lanternWish').value = '愿测试平安'`);
    await evalV(`document.getElementById('btnLanternAdd').click()`);
    await sleep(900);
    lanternAdded = await evalV(`document.querySelectorAll('#lanternList .lantern-item').length > 0`);
    lanternOps = await evalV(`document.querySelectorAll('#lanternList .lantern-item .op').length >= 2`);
    await sleep(2700);
    const opsNow = await evalV(`document.querySelectorAll('#lanternList .lantern-item .op').length`);
    if (!opsNow) throw new Error('lantern author ops disappeared');
    await evalV(`document.querySelector('#lanternList .lantern-item .op').click()`);
    await evalV(`document.getElementById('lanternWish').value = '愿测试更新'`);
    await evalV(`document.getElementById('btnLanternAdd').click()`);
    await sleep(700);
    lanternEdited = await evalV(`document.getElementById('lanternList').textContent.includes('愿测试更新')`);
    await evalV(`document.querySelectorAll('#lanternList .lantern-item .op')[1].click()`);
    await sleep(600);
    lanternDeleted = await evalV(`document.querySelectorAll('#lanternList .lantern-item').length === 0`);
    await evalV(`document.getElementById('btnTileAdd').click()`);
    await sleep(500);
    tileAdded = await evalV(`document.getElementById('tileText').textContent.indexOf('0 / 1080') !== 0`);
    await evalV(`document.getElementById('btnIncenseJoin').click()`);
    await sleep(2200);
    incenseJoined = await evalV(`!document.getElementById('btnIncenseLeave').disabled`);
    incenseMine = await evalV(`document.getElementById('incenseMine').textContent`);
    await evalV(`document.getElementById('btnIncenseLeave').click()`);
  }

  await evalV(`document.getElementById('btnMore').click()`);
  await evalV(`document.querySelector('[data-more-tab="map"]').click()`);
  const mapCards = await evalV(`document.querySelectorAll('.map-card').length`);
  const mapPois = await evalV(`document.querySelectorAll('.map-pois button').length`);
  await evalV(`document.querySelector('[data-map-area="court"]').click()`);
  await sleep(1600);
  const mapArea = await evalV(`document.body.dataset.area`);
  await evalV(`document.getElementById('btnMore').click()`);
  await evalV(`document.querySelector('[data-more-tab="map"]').click()`);
  await evalV(`document.querySelector('[data-map-area="hall"]').click()`);
  await sleep(1400);
  const mapBack = await evalV(`document.body.dataset.area`);

  await evalV(`document.getElementById('btnMore').click()`);
  await evalV(`document.querySelector('[data-more-tab="map"]').click()`);
  await evalV(`document.querySelector('[data-map-area="pagoda"]').click()`);
  await sleep(1900);
  const pagodaArea = await evalV(`document.body.dataset.area`);
  const pagodaDock = await evalV(`!!document.querySelector('#areaDock [data-act="circle"]') && !!document.querySelector('#areaDock [data-act="bell"]')`);
  await evalV(`document.querySelector('#areaDock [data-act="circle"]').click()`);
  await sleep(700);
  const pagodaWalking = await evalV(`document.body.dataset.pagodaWalk === '1'`);
  await evalV(`document.querySelector('#areaDock [data-act="bell"]').click()`);
  await sleep(300);
  const bellToast = await evalV(`document.getElementById('toast').textContent`);
  await evalV(`document.getElementById('btnMore').click()`);
  await evalV(`document.querySelector('[data-more-tab="map"]').click()`);
  await evalV(`document.querySelector('[data-map-area="hall"]').click()`);
  await sleep(1400);
  const backHall2 = await evalV(`document.body.dataset.area`);
  const pagodaWalkStopped = await evalV(`!document.body.dataset.pagodaWalk`);

  await evalV(`document.getElementById('btnPractice').click()`);
  await sleep(250);
  await evalV(`document.querySelector('[data-prac="bow"]').click()`);
  await sleep(250);
  await evalV(`(() => { for (let i = 0; i < 25; i++) document.getElementById('btnBowTap').click(); })()`);
  await sleep(500);
  const bowTotal = await evalV(`document.getElementById('bowTotal').textContent`);
  await evalV(`document.getElementById('btnBowClose').click()`);
  await sleep(250);
  await evalV(`document.getElementById('btnMore').click()`);
  await sleep(350);
  const teaStatus = await evalV(`document.getElementById('teaStatus').textContent`);
  const teaBrewEnabled = await evalV(`!document.getElementById('btnTeaBrew').disabled`);
  await evalV(`document.getElementById('btnTeaBrew').click()`);
  await sleep(3300);
  const teaHolding = await evalV(`!document.getElementById('btnTeaSip').disabled && document.getElementById('teaBar').style.width === '100%'`);
  await evalV(`document.getElementById('btnTeaSip').click()`);
  await sleep(150);
  await evalV(`document.getElementById('btnTeaSip').click()`);
  await sleep(150);
  await evalV(`document.getElementById('btnTeaSip').click()`);
  await sleep(300);
  const teaFinished = await evalV(`document.getElementById('btnTeaSip').disabled && document.getElementById('teaStatus').textContent.includes('再拜 25')`);

  const layout = await evalV(`(() => {
    const p = document.getElementById('morePanel').getBoundingClientRect();
    const b = document.getElementById('btnMore').getBoundingClientRect();
    return {
      panelW: Math.round(p.width), vw: innerWidth,
      scrollW: document.documentElement.scrollWidth,
      btnLeft: Math.round(b.left), btnRight: Math.round(b.right), btnW: Math.round(b.width)
    };
  })()`);

  const result = {
  moreReady, moreError, pageErrors,
  opened, slots, colors, durations, sit, mixSaved, reduced, guideShown,
  roomName, roomInUrl, lanternAdded, lanternOps, lanternEdited, lanternDeleted, tileAdded, incenseJoined, incenseMine,
  mapCards, mapPois, mapArea, mapBack, pagodaArea, pagodaDock, pagodaWalking, bellToast,
  backHall2, pagodaWalkStopped, bowTotal, teaStatus, teaBrewEnabled, teaHolding, teaFinished, season, seasonSaved, legalOpen, layout, errors
};
  console.log(JSON.stringify(result, null, 2));
  if (!moreReady) throw new Error('initMoreUI did not complete: ' + moreError);
  if (moreError) throw new Error('initMoreUI error: ' + moreError);
  if (pageErrors && pageErrors.length) throw new Error('page errors: ' + pageErrors.join(' | '));
  if (!opened || slots !== 24 || colors !== 4 || durations !== 5) throw new Error('panel structure failed');
  if (mapCards !== 5 || mapPois !== 4) throw new Error('map structure failed');
  if (mapArea !== 'court' || mapBack !== 'hall') throw new Error('map teleport failed');
  if (pagodaArea !== 'pagoda' || backHall2 !== 'hall') throw new Error('pagoda teleport failed');
  if (!pagodaDock) throw new Error('pagoda actions missing');
  if (!pagodaWalking) throw new Error('pagoda walk did not start');
  if (!String(bellToast).includes('梵钟')) throw new Error('bell action failed: ' + bellToast);
  if (!pagodaWalkStopped) throw new Error('pagoda walk did not stop on leaving');
  if (!String(bowTotal).includes('25')) throw new Error('bow total not updated: ' + bowTotal);
  if (!String(teaStatus).includes('可奉 1')) throw new Error('tea unlock failed: ' + teaStatus);
  if (!teaBrewEnabled) throw new Error('tea brew not enabled');
  if (!teaHolding) throw new Error('tea brewing did not reach holding');
  if (!teaFinished) throw new Error('tea sips did not finish the cup');
  if (season !== 'autumn' || seasonSaved !== 'autumn') throw new Error('season switch failed');
  if (!legalOpen) throw new Error('legal sheet did not open');
  if (layout.scrollW > layout.vw + 1 || layout.panelW > layout.vw) throw new Error('horizontal overflow in more panel');
  if (layout.btnLeft < 0 || layout.btnRight > layout.vw) throw new Error('more button out of viewport');
  if (!sit.chip || sit.clock === '05:00') throw new Error('sit timer did not start');
  if (!mixSaved || !String(mixSaved).includes('50')) throw new Error('mix not saved');
  if (!reduced) throw new Error('reduce motion not applied');
  if (roomName && !/连接|未连接|单机|offline|connecting/i.test(roomName)) {
    if (!roomInUrl) throw new Error('room id missing from URL');
    if (!lanternAdded) throw new Error('lantern add via UI failed');
    if (!lanternOps) throw new Error('lantern author ops missing');
    if (!lanternEdited) throw new Error('lantern edit via UI failed');
    if (!lanternDeleted) throw new Error('lantern delete via UI failed');
    if (!tileAdded) throw new Error('tile add via UI failed');
    if (!incenseJoined) throw new Error('incense join via UI failed');
  }
  if (errors.length) throw new Error('runtime errors: ' + errors.join(' | '));
  console.log('collective UI smoke OK');
} finally {
  try { proc.kill(); } catch (_) { }
}
