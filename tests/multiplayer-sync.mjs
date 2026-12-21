import { getChrome } from './chrome-path.mjs';
/* =====================================================================
   多人同步回归：两个独立客户端进入同一房间
   · 位置/朝向同步（含放大后的场景边界）
   · 动作同步：上香 / 盘坐 / 合掌(念珠) / 敲木鱼
   · 同时校验远端模型细节（盘坐交叠腿、香、念珠显隐）
   结果：tests/results-multiplayer.json
   ===================================================================== */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'tests', 'results-multiplayer.json');
const CHROME = getChrome();
const BASE = process.env.TEST_URL || 'http://127.0.0.1:2752/';
const ROOM = 'mp-' + Date.now().toString(36);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws, tag) {
    this.ws = ws; this.tag = tag; this.id = 0; this.pending = new Map();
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

async function launch(port, profile) {
  const proc = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--no-sandbox', '--ignore-gpu-blocklist',
    '--use-angle=d3d11', '--hide-scrollbars', '--mute-audio', '--window-size=1280,900', 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stderr.on('data', () => { });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/json/version`)).ok) return proc; } catch (_) { }
    await sleep(200);
  }
  throw new Error('Chrome 启动超时');
}

async function newPage(port, tag) {
  const r = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
  const t = await r.json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  return new CDP(ws, tag);
}

const READY = `(() => {
  const chip = document.getElementById('fpsChip');
  const splash = document.getElementById('splash');
  return !!(chip && chip.textContent && chip.textContent !== '-- FPS' && (!splash || splash.classList.contains('hide') || splash.parentNode === null));
})()`;

const checks = [];
const errors = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, detail });
  if (!pass) errors.push(name + (detail ? ': ' + detail : ''));
}

async function boot(port, profile, name) {
  const proc = await launch(port, profile);
  const cdp = await newPage(port, name);
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Log.enable');
  cdp.ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      errors.push(name + ' exception: ' + String(m.params.exceptionDetails?.text || '').slice(0, 160));
    }
  });
  const ev = async (expr) => {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 900, deviceScaleFactor: 1, mobile: false, screenWidth: 900, screenHeight: 900 });
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.setItem('chan_guide_v1','1'); } catch (e) {}`
  });
  await cdp.send('Page.navigate', { url: BASE + '?baseline=1&mp=' + ROOM });
  let ready = false;
  for (let i = 0; i < 120; i++) {
    await sleep(250);
    try { if (await ev(READY)) { ready = true; break; } } catch (_) { }
  }
  return { proc, cdp, ev, ready };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chan-mp-'));
const A = await boot(9461, path.join(tmp, 'a'), 'A');
const B = await boot(9462, path.join(tmp, 'b'), 'B');
const startedAt = new Date().toISOString();

try {
  check('A 就绪', A.ready);
  check('B 就绪', B.ready);

  let roomId = '';
  for (let i = 0; i < 80; i++) {
    await sleep(300);
    const st = await A.ev('window.__clientDebug()');
    if (st.client && st.rooms > 0) {
      const list = await A.ev('window.__roomList()');
      const free = list.find((r) => r.clients === 0) || list[0];
      if (free) { roomId = free.id; break; }
    }
  }
  check('网关/房间列表就绪', !!roomId, roomId || 'no rooms');
  if (!roomId) throw new Error('no room to join');
  await A.ev('window.__joinFresh(' + JSON.stringify(roomId) + '); true');
  await sleep(2600);
  await B.ev('window.__joinFresh(' + JSON.stringify(roomId) + '); true');

  let aPeers = 0, bPeers = 0;
  for (let i = 0; i < 60; i++) {
    await sleep(300);
    aPeers = await A.ev('window.__mpDebug().peers');
    bPeers = await B.ev('window.__mpDebug().peers');
    if (aPeers >= 1 && bPeers >= 1) break;
  }
  const ac = await A.ev('window.__clientDebug()');
  const bc = await B.ev('window.__clientDebug()');
  check('互相发现', aPeers >= 1 && bPeers >= 1,
    'A=' + aPeers + ' B=' + bPeers + ' ' + JSON.stringify({ ac, bc }));

  /* 位置同步：A 分步走到放大后的厅内远端（避开服务端反瞬移），B 应看到近似位置 */
  const aId = await A.ev('window.__mpDebug().myId');
  const bPeer = () => B.ev('(window.__mpDebug().list.find((q) => q.id === ' + JSON.stringify(aId) + ') || null)');
  let serverPos = null;
  for (let i = 0; i < 20; i++) {
    await sleep(200);
    serverPos = await bPeer();
    if (serverPos && typeof serverPos.tx === 'number') break;
  }
  if (serverPos && typeof serverPos.tx === 'number') {
    await A.ev('window.__poseDebug.place(' + serverPos.tx + ',' + serverPos.tz + '); true');
    await sleep(400);
  }
  const p0 = await A.ev('window.__actorDebug().player');
  const steps = 40;
  for (let i = 1; i <= steps; i++) {
    const x = p0.x + 1.5 * i / steps;
    const z = p0.z + 0.4 * i / steps;
    await A.ev('window.__poseDebug.place(' + x.toFixed(2) + ',' + z.toFixed(2) + '); true');
    await sleep(120);
  }
  let bView = null;
  const aPos = await A.ev('window.__actorDebug()');
  const aMp = await A.ev('window.__mpDebug()');
  const bAll = await B.ev('window.__mpDebug()');
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    bView = await bPeer();
    if (bView && Math.abs(bView.tx - aPos.player.x) < .5 && Math.abs(bView.tz - aPos.player.z) < .5) break;
  }
  check('位置同步（相对位移 +1.5/+0.4）', !!bView &&
    Math.abs(bView.tx - aPos.player.x) < .9 && Math.abs(bView.tz - aPos.player.z) < .9,
    (bView ? `tx=${bView.tx} tz=${bView.tz}` : 'no peer') +
    ' A=' + JSON.stringify(aPos.player) + ' Apeers=' + aMp.peers + ' Bpeers=' + bAll.peers);
  const areaNow = await A.ev('window.__mpDebug().area');
  check('区域同步与发起端一致', !!bView && bView.area === areaNow, (bView && bView.area) + ' vs ' + areaNow);

  /* 上香礼：站起 → 面向佛像 → 三鞠躬 → 走到香炉 → 插香（远端应依次看到 bow 与 incense） */
  await A.ev('window.__poseDebug.incense(); true');
  let sawBow = false, sawBowLocal = false, incView = null, seqStart = Date.now();
  for (let i = 0; i < 90; i++) {
    await sleep(200);
    incView = await bPeer();
    const aAct = await A.ev('window.__actorDebug().act');
    if (aAct === 'bow') sawBowLocal = true;
    if (incView && incView.act === 'bow') sawBow = true;
    if (incView && incView.act === 'incense') break;
  }
  check('上香礼：本地三鞠躬', sawBowLocal);
  check('上香礼：远端看到鞠躬', sawBow, 'act=' + (incView && incView.act));
  check('上香礼：远端看到插香', !!incView && incView.act === 'incense',
    (incView && incView.act) + ' 用时 ' + Math.round((Date.now() - seqStart) / 1000) + 's');
  check('远端香道具可见', !!incView && incView.incense === true, incView && String(incView.incense));

  /* 等上香礼收势结束再测盘坐 */
  for (let i = 0; i < 30; i++) {
    await sleep(200);
    const rite = await A.ev('window.__actorDebug().rite');
    if (!rite) break;
  }
  await sleep(400);

  /* 盘坐：远端应切到盘坐姿态（交叠腿） */
  await A.ev('window.__poseDebug.sit(); true');
  let sitView = null;
  for (let i = 0; i < 30; i++) {
    await sleep(250);
    sitView = await bPeer();
    if (sitView && sitView.act === 'sit' && sitView.seated === true && sitView.sitT > .55) break;
  }
  check('动作同步：盘坐', !!sitView && sitView.act === 'sit', sitView && sitView.act);
  check('远端盘坐姿态', !!sitView && sitView.sitT > .55 && sitView.seated === true,
    sitView && `sitT=${sitView.sitT} seated=${sitView.seated}`);

  /* 念珠/合掌：远端念珠可见 */
  await A.ev('window.__poseDebug.stand(); window.__poseDebug.beads(); true');
  let beadView = null;
  for (let i = 0; i < 30; i++) {
    await sleep(200);
    beadView = await bPeer();
    if (beadView && (beadView.act === 'beads' || beadView.act === 'clasp')) break;
  }
  check('动作同步：念珠', !!beadView && (beadView.act === 'beads' || beadView.act === 'clasp'), beadView && beadView.act);
  check('远端念珠可见', !!beadView && beadView.mala === true, beadView && String(beadView.mala));

  /* 敲木鱼 */
  await A.ev('window.__poseDebug.knock(); true');
  let knockView = null;
  for (let i = 0; i < 20; i++) {
    await sleep(120);
    knockView = await bPeer();
    if (knockView && knockView.act === 'knock') break;
  }
  check('动作同步：木鱼', !!knockView && knockView.act === 'knock', knockView && knockView.act);

  /* 跨场景：A 去塔院，B 不应再渲染 A */
  await A.ev('window.__poseDebug.stand(); window.__switchArea("pagoda"); true');
  for (let i = 0; i < 40; i++) {
    await sleep(150);
    if (await A.ev('window.__mpDebug().area') === 'pagoda') break;
  }
  await sleep(1200);
  let xView = null;
  for (let i = 0; i < 20; i++) {
    await sleep(200);
    xView = await bPeer();
    if (xView && xView.area === 'pagoda') break;
  }
  check('跨场景不串位', !xView || (xView.area === 'pagoda' && xView.visible === false),
    xView ? `area=${xView.area} visible=${xView.visible}` : 'peer 已从快照移除');
} catch (e) {
  errors.push('exception: ' + e.message);
} finally {
  const report = { room: ROOM, startedAt, checks, errors, ok: errors.length === 0 };
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  A.proc.kill(); B.proc.kill();
  console.log(JSON.stringify(report.checks, null, 2));
  console.log(report.ok ? 'multiplayer sync OK' : 'multiplayer sync FAILED');
  process.exit(report.ok ? 0 : 1);
}
