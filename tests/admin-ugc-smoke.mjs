#!/usr/bin/env node
/* UGC 审核后台端到端冒烟：
 * 1) 独立网关（临时 COLLECTIVE_FILE / MODERATION_FILE，ADMIN_TOKEN=test-admin）
 * 2) 无令牌 401；运营页可访问；/metrics 可访问
 * 3) 连灯 → 3 人举报自动隐藏 → 后台列表可见
 * 4) hide / restore / delete 全链路 + 审核日志
 * 5) 删除后 /api/collective 不再返回该灯
 *
 * 用法：node tests/admin-ugc-smoke.mjs
 * 产物：tests/results-admin-ugc.json
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..');
const requireFromServer = createRequire(path.join(ROOT, 'server', 'package.json'));
const { io } = requireFromServer('socket.io-client');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ADMIN_TOKEN = 'test-admin';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chan-admin-'));
const COLLECTIVE_FILE = path.join(TMP, 'collective.json');
const MODERATION_FILE = path.join(TMP, 'moderation.jsonl');

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const p = srv.address().port;
      srv.close(() => resolve(p));
    });
  });
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const sock = io(url, { transports: ['websocket'], reconnection: false, timeout: 8000 });
    const timer = setTimeout(() => reject(new Error('socket connect timeout')), 9000);
    sock.on('connect', () => { clearTimeout(timer); resolve(sock); });
    sock.on('connect_error', (e) => { clearTimeout(timer); reject(e); });
  });
}

function emitAck(sock, event, payload) {
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => { if (!done) { done = true; resolve({ ok: false, err: 'timeout' }); } }, 8000);
    sock.emit(event, payload, (res) => { if (done) return; done = true; clearTimeout(timer); resolve(res || {}); });
  });
}

async function httpJson(url, opts = {}) {
  const res = await fetch(url, opts);
  let body = {};
  try { body = await res.json(); } catch (_) { }
  return { status: res.status, body };
}

const result = {
  startedAt: new Date().toISOString(),
  checks: {},
  errors: []
};
const sockets = [];
let gateway = null;
let ok = true;
const check = (name, cond, extra) => {
  result.checks[name] = cond ? true : { pass: false, extra: extra === undefined ? null : extra };
  if (!cond) { ok = false; result.errors.push(name + (extra === undefined ? '' : ': ' + JSON.stringify(extra))); }
};

try {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  gateway = spawn(process.execPath, [path.join(ROOT, 'server', 'index.mjs')], {
    cwd: path.join(ROOT, 'server'),
    env: {
      ...process.env,
      PORT: String(port),
      WORKER_PORT_BASE: String(port + 500),
      ADMIN_TOKEN,
      COLLECTIVE_FILE,
      MODERATION_FILE
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let gwOut = '';
  gateway.stdout.on('data', (d) => { gwOut += d; });
  gateway.stderr.on('data', (d) => { gwOut += d; });

  let ready = false;
  for (let i = 0; i < 80; i++) {
    try {
      const h = await httpJson(base + '/health');
      if (h.status === 200 && h.body.ok) { ready = true; break; }
    } catch (_) { }
    await sleep(250);
  }
  if (!ready) throw new Error('gateway not ready: ' + gwOut.slice(-800));

  /* ---- 1. 无令牌与静态页 ---- */
  const noAuth = await httpJson(base + '/api/admin/ugc?room=lobby');
  check('admin_requires_token', noAuth.status === 401, noAuth.status);

  const page = await fetch(base + '/admin/ugc.html');
  const pageHtml = await page.text();
  check('admin_page_served', page.status === 200 && pageHtml.includes('连灯审核'), page.status);

  const metrics = await fetch(base + '/metrics');
  const metricsText = await metrics.text();
  check('metrics_exposed', metrics.status === 200 && /chan_up 1/.test(metricsText) && /chan_online_current \d+/.test(metricsText));
  check('metrics_no_pii', !metricsText.includes('wish') && !metricsText.includes('author'));

  /* ---- 2. 连灯 + 3 人举报 ---- */
  const auth = { headers: { Authorization: 'Bearer ' + ADMIN_TOKEN, 'Content-Type': 'application/json' } };
  const author = await connect(base);
  sockets.push(author);
  author.emit('enter', { roomId: 'lobby' });
  await sleep(250);
  const added = await emitAck(author, 'lantern:add', { roomId: 'lobby', slot: 5, color: 'jin', wish: '审核冒烟心愿', from: '测试者', authorId: 'sid-author-1' });
  check('lantern_added', added.ok === true && added.item && added.item.id > 0, added.err);
  const itemId = added.item && added.item.id;

  const reporters = [];
  for (let i = 0; i < 3; i++) {
    const s = await connect(base);
    sockets.push(s);
    s.emit('enter', { roomId: 'lobby' });
    await sleep(150);
    const r = await emitAck(s, 'lantern:report', { roomId: 'lobby', itemId });
    reporters.push(r);
    await sleep(60);
  }
  check('auto_hidden_after_3_reports', reporters[2] && reporters[2].hidden === true, reporters.map((r) => r.hidden));

  const list1 = await httpJson(base + '/api/admin/ugc?room=lobby', auth);
  const it1 = (list1.body.items || []).find((x) => x.id === itemId);
  check('admin_list_shows_hidden', !!it1 && it1.hidden === true && it1.reports >= 3, it1);

  /* ---- 3. 恢复 / 隐藏 / 删除 ---- */
  const restored = await httpJson(base + `/api/admin/ugc/${itemId}/restore`, { ...auth, method: 'POST', body: JSON.stringify({ roomId: 'lobby', reason: '误报恢复' }) });
  const itRestored = (restored.body.admin && restored.body.admin.items || []).find((x) => x.id === itemId);
  check('restore_ok', restored.status === 200 && !!itRestored && itRestored.hidden === false, restored.status);

  const hidden = await httpJson(base + `/api/admin/ugc/${itemId}/hide`, { ...auth, method: 'POST', body: JSON.stringify({ roomId: 'lobby', reason: '人工隐藏' }) });
  const itHidden = (hidden.body.admin && hidden.body.admin.items || []).find((x) => x.id === itemId);
  check('hide_ok', hidden.status === 200 && !!itHidden && itHidden.hidden === true, hidden.status);

  const collectiveBefore = await httpJson(base + '/api/collective?room=lobby');
  const visibleBefore = (collectiveBefore.body.lantern && collectiveBefore.body.lantern.items || []).some((x) => x.id === itemId);
  check('hidden_not_public', visibleBefore === false);

  const del = await httpJson(base + `/api/admin/ugc/${itemId}/delete`, { ...auth, method: 'POST', body: JSON.stringify({ roomId: 'lobby', reason: '冒烟删除' }) });
  const gone = !((del.body.admin && del.body.admin.items) || []).some((x) => x.id === itemId);
  check('delete_ok', del.status === 200 && gone, del.status);

  const collectiveAfter = await httpJson(base + '/api/collective?room=lobby');
  const stillThere = (collectiveAfter.body.lantern && collectiveAfter.body.lantern.items || []).some((x) => x.id === itemId);
  check('deleted_not_public', stillThere === false);

  /* ---- 4. 审核日志 ---- */
  await sleep(400);
  const logRaw = fs.existsSync(MODERATION_FILE) ? fs.readFileSync(MODERATION_FILE, 'utf8') : '';
  const logLines = logRaw.trim() ? logRaw.trim().split('\n').map((l) => JSON.parse(l)) : [];
  const actions = logLines.filter((l) => l.itemId === itemId).map((l) => l.action);
  check('moderation_logged', ['hide', 'restore', 'delete'].every((a) => actions.includes(a)), actions);
  check('moderation_no_token', !logRaw.includes(ADMIN_TOKEN));
} catch (e) {
  ok = false;
  result.errors.push(String(e && e.message || e));
} finally {
  for (const s of sockets) { try { s.close(); } catch (_) { } }
  if (gateway) {
    try { gateway.kill('SIGTERM'); } catch (_) { }
    await sleep(800);
    try { gateway.kill(); } catch (_) { }
  }
  fs.rmSync(TMP, { recursive: true, force: true });
  result.ok = ok;
  result.finishedAt = new Date().toISOString();
  const out = path.join(ROOT, 'tests', 'results-admin-ugc.json');
  fs.writeFileSync(out, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = ok ? 0 : 1;
}
