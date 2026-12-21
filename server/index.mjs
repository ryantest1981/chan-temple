/* =====================================================================
   禅意佛堂 · 多人网关（实例池 / 排队 / 监控）
   ---------------------------------------------------------------------
   · 网关：静态托管 / Socket.io / 房间列表 / 祝福 / 排队 / 指标
   · 实例池：Colyseus 运行在独立 worker 进程（worker.mjs），按人数与房间数
     自动扩容，最多 MAX_WORKERS 个实例、全局 MAX_ROOMS=100 间房
   · 代理：/matchmake/* 与 WebSocket 按房间归属转发到对应 worker
   · 移动端低延迟：/api/instances + /inst/:id/ping 探测，房间创建 / 选房
     时优先分配到最快实例（请求头 x-chan-instance）
   · 排队：容量满时进入全局队列，Socket.io 推送位置 / 预估等待；断线保留
     排队票据，可在后台挂机
   · 监控：POST /api/metrics 汇总帧率 / 加载 / 崩溃 / 错误，GET 摘要
   ===================================================================== */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Server as IOServer } from 'socket.io';
import { MAX_PLAYERS } from './TempleRoom.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 2567);

const MAX_ROOMS = Math.min(100, Math.max(1, Number(process.env.MAX_ROOMS || 100)));
const MAX_WORKERS = Math.min(12, Math.max(1, Number(process.env.MAX_WORKERS || 8)));
const ROOMS_PER_WORKER = Math.max(1, Number(process.env.ROOMS_PER_WORKER || 16));
const WORKER_PORT_BASE = Number(process.env.WORKER_PORT_BASE || 2700);
const SCALE_ONLINE = Math.max(1, Number(process.env.SCALE_ONLINE || 55));
const SCALE_ROOMS = Math.max(1, Number(process.env.SCALE_ROOMS || 14));
const QUEUE_AT = Math.max(0, Number(process.env.QUEUE_AT || MAX_ROOMS * MAX_PLAYERS));

const BLESS = new Set(['平安', '吉祥', '清净', '感恩']);
const NAME_POOL = ['药师殿', '地藏殿', '华严殿', '禅茶室', '伽蓝殿', '祖师殿'];
const VENDOR = {
  '/vendor/three.module.js': path.join(__dirname, 'node_modules/three/build/three.module.js'),
  '/vendor/colyseus.browser.mjs': path.join(__dirname, 'vendor/colyseus.browser.mjs'),
  '/vendor/colyseus.js': path.join(__dirname, 'node_modules/colyseus.js/dist/colyseus.js'),
  '/vendor/socket.io.esm.min.js': path.join(__dirname, 'node_modules/socket.io-client/dist/socket.io.esm.min.js'),
  '/vendor/socket.io.min.js': path.join(__dirname, 'node_modules/socket.io-client/dist/socket.io.min.js')
};
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.map': 'application/json',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};
/* 本地开发同样提供 PWA 资产，避免 404 / 安装提示缺失 */
const PWA_ASSETS = {
  '/manifest.webmanifest': path.join(ROOT, 'deploy/frontend/manifest.webmanifest'),
  '/do-transport.js': path.join(ROOT, 'deploy/frontend/do-transport.js'),
  '/icons/icon-192.png': path.join(ROOT, 'deploy/frontend/icons/icon-192.png'),
  '/icons/icon-512.png': path.join(ROOT, 'deploy/frontend/icons/icon-512.png'),
  '/icons/icon-180.png': path.join(ROOT, 'deploy/frontend/icons/icon-180.png'),
  '/icons/icon-maskable-512.png': path.join(ROOT, 'deploy/frontend/icons/icon-maskable-512.png')
};

/* 静态资源压缩：HTML / JS 在弱网下体积可降 60%–75%（首次请求后缓存压缩结果） */
const ASSET_CACHE = new Map();
function assetCache(file) {
  let st;
  try { st = fs.statSync(file); } catch (_) { return null; }
  const key = file + '|' + st.mtimeMs + '|' + st.size;
  if (ASSET_CACHE.has(key)) return ASSET_CACHE.get(key);
  let raw;
  try { raw = fs.readFileSync(file); } catch (_) { return null; }
  const item = { raw, br: null, gz: null };
  if (raw.length > 1024) {
    try { item.br = zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }); } catch (_) { }
    try { item.gz = zlib.gzipSync(raw, { level: 6 }); } catch (_) { }
  }
  ASSET_CACHE.set(key, item);
  if (ASSET_CACHE.size > 30) ASSET_CACHE.delete(ASSET_CACHE.keys().next().value);
  return item;
}
function sendAsset(req, res, file, type, cacheControl) {
  const item = assetCache(file);
  if (!item) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('not found'); }
  const accept = String(req.headers['accept-encoding'] || '');
  let body = item.raw, enc = null;
  if (item.br && /\bbr\b/.test(accept)) { body = item.br; enc = 'br'; }
  else if (item.gz && /\bgzip\b/.test(accept)) { body = item.gz; enc = 'gzip'; }
  const headers = {
    'Content-Type': type,
    'Cache-Control': cacheControl,
    'Vary': 'Accept-Encoding',
    'Content-Length': body.length
  };
  if (enc) headers['Content-Encoding'] = enc;
  res.writeHead(200, headers);
  res.end(body);
}
function safeText(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f<>"'`\\]/g, '').slice(0, max).trim();
}
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function readBody(req, max = 32768) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', (c) => {
      n += c.length;
      if (n > max) { reject(new Error('too large')); try { req.destroy(); } catch (_) { } return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/* ---------- 离线缓存 Service Worker（页面 + Three.js 引擎） ---------- */
const SW_JS = `/* 禅意佛堂 Service Worker：断网仍可进入基础场景 */
const CACHE = 'chan-temple-v2';
const CORE = ['/', '/vendor/three.module.js'];
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(CORE.map((u) => c.add(u).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/socket.io/') || url.pathname.startsWith('/matchmake/')) return;
  e.respondWith((async () => {
    if (req.mode === 'navigate') {
      try {
        const res = await fetch(req);
        if (res && res.ok) { const c = await caches.open(CACHE); c.put('/', res.clone()); }
        return res;
      } catch (_) {
        return (await caches.match('/')) || new Response('离线', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    }
    const hit = await caches.match(req);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && res.ok && url.pathname.startsWith('/vendor/')) {
        const c = await caches.open(CACHE); c.put(req, res.clone());
      }
      return res;
    } catch (_) {
      return new Response('离线', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
`;

/* ---------- 运维指标（按匿名会话去重，落盘便于迭代） ---------- */
const METRICS_FILE = path.resolve(process.env.METRICS_FILE || path.join(__dirname, 'metrics.json'));
const metricSessions = new Map(); // sid -> latest report
let metricDirty = false;
try {
  const raw = JSON.parse(fs.readFileSync(METRICS_FILE, 'utf8'));
  for (const [k, v] of Object.entries(raw || {})) {
    if (v && typeof v === 'object') metricSessions.set(String(k).slice(0, 48), v);
  }
} catch (_) { }
function saveMetrics() {
  if (!metricDirty) return;
  metricDirty = false;
  try {
    const obj = {};
    let n = 0;
    for (const [k, v] of metricSessions) { obj[k] = v; if (++n >= 4000) break; }
    fs.writeFileSync(METRICS_FILE, JSON.stringify(obj));
  } catch (_) { }
}
setInterval(saveMetrics, Math.max(200, Number(process.env.METRICS_SAVE_MS || 15000)));
function recordMetric(p) {
  const sid = safeText(p.sid, 40);
  if (!sid) return;
  const prev = metricSessions.get(sid) || {};
  const fps = Number(p.fps);
  const load = Number(p.load);
  const rec = {
    d: p.device === 'mobile' ? 'mobile' : (p.device === 'tablet' ? 'tablet' : 'desktop'),
    gl: p.webgl === 1 ? 1 : 2,
    q: Number(p.quality === 'low' ? 0 : 1),
    load: Number.isFinite(load) ? Math.max(0, Math.min(60000, Math.round(load))) : (prev.load || 0),
    fps: Number.isFinite(fps) ? Math.max(0, Math.min(240, Math.round(fps))) : (prev.fps || 0),
    fpsMin: Number.isFinite(Number(p.fpsMin)) ? Math.max(0, Math.min(240, Math.round(Number(p.fpsMin)))) : (prev.fpsMin || 0),
    crash: (p.crash ? 1 : 0) || prev.crash || 0,
    err: Array.isArray(p.errors) ? p.errors.slice(0, 3).map((e) => safeText(String(e), 80)) : (prev.err || []),
    online: p.online ? 1 : 0,
    ts: Date.now()
  };
  metricSessions.set(sid, rec);
  metricDirty = true;
}
function metricSummary() {
  const list = [...metricSessions.values()];
  const n = list.length || 1;
  const fps = list.map((r) => r.fps).filter((x) => x > 0).sort((a, b) => a - b);
  const load = list.map((r) => r.load).filter((x) => x > 0).sort((a, b) => a - b);
  const pick = (arr, q) => (arr.length ? arr[Math.min(arr.length - 1, Math.floor(arr.length * q))] : 0);
  const byDevice = { mobile: 0, tablet: 0, desktop: 0 };
  const errors = new Map();
  let crashes = 0;
  for (const r of list) {
    byDevice[r.d] = (byDevice[r.d] || 0) + 1;
    if (r.crash) crashes++;
    for (const e of r.err || []) errors.set(e, (errors.get(e) || 0) + 1);
  }
  return {
    sessions: list.length,
    crashes,
    crashRate: +(crashes / n).toFixed(4),
    fpsAvg: fps.length ? +(fps.reduce((a, b) => a + b, 0) / fps.length).toFixed(1) : 0,
    fpsP50: pick(fps, .5), fpsP95: pick(fps, .95),
    loadAvg: load.length ? Math.round(load.reduce((a, b) => a + b, 0) / load.length) : 0,
    loadP50: pick(load, .5), loadP95: pick(load, .95),
    byDevice,
    topErrors: [...errors.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([msg, count]) => ({ msg, count })),
    updatedAt: Date.now()
  };
}
/* Prometheus 文本暴露（仅聚合值，不含任何个人数据） */
function metricsProm() {
  const s = metricSummary();
  const lines = [];
  const g = (name, help, value) => {
    lines.push('# HELP ' + name + ' ' + help, '# TYPE ' + name + ' gauge', name + ' ' + value);
  };
  g('chan_up', 'Gateway process is serving requests', 1);
  g('chan_online_current', 'Connected clients', onlineTotal());
  g('chan_rooms_current', 'Active rooms', roomsCache.length);
  g('chan_rooms_max', 'Configured maximum rooms', MAX_ROOMS);
  g('chan_queue_length', 'Clients waiting in queue', queueOrder.length);
  g('chan_workers_ready', 'Ready worker instances', readyWorkers().length);
  g('chan_metrics_sessions', 'Anonymous sessions with metrics', s.sessions);
  g('chan_crash_rate', 'Crash rate over reported sessions', s.crashRate);
  g('chan_fps_avg', 'Average reported FPS', s.fpsAvg);
  g('chan_fps_p50', 'Reported FPS p50', s.fpsP50);
  g('chan_fps_p95', 'Reported FPS p95', s.fpsP95);
  g('chan_load_p50_ms', 'First load p50 in ms', s.loadP50);
  g('chan_load_p95_ms', 'First load p95 in ms', s.loadP95);
  lines.push('# HELP chan_sessions_by_device Sessions by device class', '# TYPE chan_sessions_by_device gauge');
  for (const k of ['mobile', 'tablet', 'desktop']) {
    lines.push('chan_sessions_by_device{device="' + k + '"} ' + (s.byDevice[k] || 0));
  }
  return lines.join('\n') + '\n';
}

/* ---------- 实例池 ---------- */
const workers = new Map();     // id -> worker
const roomIndex = new Map();   // roomId -> workerId
const recentRooms = new Map(); // 刚创建、统计尚未上报的房间
let nextWorkerId = 0;
function allocWorkerId() {
  for (let id = 0; id < 64; id++) if (!workers.has(id)) return id;
  return nextWorkerId++;
}
let scaling = false;
let shuttingDown = false;
let createSeq = 0;
const pendingCreates = new Map(); // reqId -> {resolve, timer}

function spawnWorker(id) {
  return new Promise((resolve) => {
    const port = WORKER_PORT_BASE + id;
    let settled = false;
    let proc;
    try {
      proc = fork(path.join(__dirname, 'worker.mjs'), [], {
        env: { ...process.env, WORKER_ID: String(id), WORKER_PORT: String(port) },
        stdio: ['ignore', 'inherit', 'inherit', 'ipc']
      });
    } catch (e) {
      console.error('[pool] fork 失败:', e && e.message);
      return resolve(null);
    }
    const w = {
      id, port, proc, ready: false, draining: false, rooms: [], online: 0,
      spawnAt: Date.now(), lastStats: 0, rtt: 0
    };
    workers.set(id, w);
    const done = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ok ? w : null);
    };
    const timer = setTimeout(() => done(false), 12000);
    proc.on('message', (m) => onWorkerMsg(w, m, done));
    proc.on('error', (e) => { console.error(`[pool] worker ${id} 错误:`, e && e.message); });
    proc.on('exit', (code) => {
      console.warn(`[pool] worker ${id} 退出 code=${code}`);
      workers.delete(id);
      for (const [rid, wid] of roomIndex) if (wid === id) roomIndex.delete(rid);
      for (const [reqId, p] of pendingCreates) {
        if (p.wid === id) { clearTimeout(p.timer); pendingCreates.delete(reqId); p.resolve({ ok: false, err: 'worker-exit' }); }
      }
      done(false);
      if (!shuttingDown) scheduleMaintenance();
    });
    console.log(`[pool] 启动实例 #${id}（端口 ${port}）`);
  });
}

function onWorkerMsg(w, m, done) {
  if (!m || typeof m !== 'object') return;
  if (m.type === 'hello') {
    w.ready = true;
    if (done) done(true);
    console.log(`[pool] 实例 #${w.id} 就绪`);
    scheduleMaintenance();
    return;
  }
  if (m.type === 'stats') {
    w.lastStats = Date.now();
    w.online = m.online || 0;
    const ids = new Set();
    w.rooms = (Array.isArray(m.rooms) ? m.rooms : []).map((r) => ({
      id: String(r.id), name: safeText(r.name, 12) || '佛堂', key: safeText(r.key, 24),
      clients: Math.max(0, Number(r.clients) || 0), max: Math.max(1, Number(r.max) || MAX_PLAYERS),
      inst: w.id
    }));
    for (const r of w.rooms) { ids.add(r.id); roomIndex.set(r.id, w.id); }
    for (const [rid, wid] of roomIndex) if (wid === w.id && !ids.has(rid)) roomIndex.delete(rid);
    scheduleRefresh();
    return;
  }
  if (m.type === 'created') {
    const p = pendingCreates.get(m.reqId);
    if (!p) return;
    clearTimeout(p.timer);
    pendingCreates.delete(m.reqId);
    p.resolve(m);
  }
}

function createRoomOn(w, options) {
  return new Promise((resolve) => {
    if (!w || !w.proc || !w.proc.connected) return resolve({ ok: false, err: 'no-worker' });
    const reqId = 'r' + (++createSeq);
    const timer = setTimeout(() => {
      pendingCreates.delete(reqId);
      resolve({ ok: false, err: 'timeout' });
    }, 6000);
    pendingCreates.set(reqId, { resolve, timer, wid: w.id });
    try { w.proc.send({ type: 'create', reqId, options }); }
    catch (_) { clearTimeout(timer); pendingCreates.delete(reqId); resolve({ ok: false, err: 'ipc' }); }
  });
}

function readyWorkers() {
  return [...workers.values()].filter((w) => w.ready && !w.draining);
}
function onlineTotal() {
  return [...workers.values()].reduce((s, w) => s + (w.online || 0), 0);
}
function pickWorker(preferInst) {
  const list = readyWorkers().filter((w) => w.rooms.length < ROOMS_PER_WORKER);
  if (!list.length) return null;
  if (preferInst != null) {
    const p = list.find((w) => String(w.id) === String(preferInst));
    if (p) return p;
  }
  return list.sort((a, b) => a.rooms.length - b.rooms.length ||
    a.online - b.online || (a.rtt || 99) - (b.rtt || 99))[0];
}

/* ---------- 房间视图 / 容量 / 队列 ---------- */
let roomsCache = [];
let refreshTimer = null;
function buildRooms() {
  const now = Date.now();
  const out = new Map();
  for (const w of workers.values()) {
    for (const r of w.rooms) { out.set(r.id, { ...r, inst: w.id }); roomIndex.set(r.id, w.id); }
  }
  for (const [id, rec] of recentRooms) {
    if (now - rec.at > 6000) { recentRooms.delete(id); continue; }
    if (!out.has(id)) out.set(id, { ...rec.room });
  }
  return [...out.values()].sort((a, b) => b.clients - a.clients || a.name.localeCompare(b.name, 'zh'));
}
function freeSlots(r) {
  const res = reservations.get(r.id);
  const extra = res && res.until > Date.now() ? res.count : 0;
  return Math.max(0, r.max - r.clients - extra);
}
const reservations = new Map(); // roomId -> {count, until}
function reserveSeat(roomId) {
  const cur = reservations.get(roomId) || { count: 0, until: 0 };
  cur.count += 1;
  cur.until = Date.now() + 20000;
  reservations.set(roomId, cur);
}
function pickFreeRoom(preferInst) {
  const now = Date.now();
  for (const [id, r] of reservations) if (r.until < now) reservations.delete(id);
  let list = roomsCache.filter((r) => freeSlots(r) > 0);
  if (preferInst != null) {
    const p = list.filter((r) => String(r.inst) === String(preferInst));
    if (p.length) list = p;
  }
  return list.sort((a, b) => freeSlots(b) - freeSlots(a) || a.clients - b.clients)[0] || null;
}
function isFull() {
  if (QUEUE_AT > 0 && onlineTotal() >= QUEUE_AT) return true;
  if (roomsCache.length >= MAX_ROOMS && !roomsCache.some((r) => freeSlots(r) > 0)) return true;
  return false;
}
function nextRoomName(base) {
  const b = base || NAME_POOL[roomsCache.length % NAME_POOL.length];
  if (!roomsCache.some((r) => r.name === b)) return b;
  let i = 2;
  while (roomsCache.some((r) => r.name === b + '·' + i)) i++;
  return b + '·' + i;
}

/* ---------- 排队 ---------- */
const tickets = new Map(); // token -> ticket
let queueOrder = [];       // token[]
let pumping = false;
const admissions = [];
function estimateEta(position) {
  if (position <= 0) return 0;
  const now = Date.now();
  while (admissions.length && now - admissions[0] > 180000) admissions.shift();
  const per = admissions.length ? Math.max(2, 180000 / admissions.length) : 8;
  return Math.min(3600, Math.max(1, Math.round((position * per) / 1000)));
}
function queuePayload(t) {
  const pos = queueOrder.indexOf(t.token) + 1;
  return {
    token: t.token, position: pos, total: queueOrder.length,
    eta: estimateEta(pos), online: onlineTotal(), limit: QUEUE_AT,
    full: isFull(), instances: readyWorkers().length
  };
}
function sendQueueState(sock, t) {
  if (!sock || !t || !tickets.has(t.token)) return;
  sock.emit('queue:update', queuePayload(t));
}
function broadcastQueue() {
  for (const t of tickets.values()) {
    const sock = io.sockets.sockets.get(t.socketId);
    if (sock) sendQueueState(sock, t);
  }
}
function pruneTickets() {
  const now = Date.now();
  queueOrder = queueOrder.filter((token) => {
    const t = tickets.get(token);
    if (!t) return false;
    if (t.readyRoom) return false;
    const sock = io.sockets.sockets.get(t.socketId);
    if (!sock && now - (t.detachedAt || now) > 300000) { tickets.delete(token); return false; }
    return true;
  });
  for (const [token, t] of tickets) {
    if (!queueOrder.includes(token) && !t.readyRoom) tickets.delete(token);
  }
}
async function ensureWorker(force) {
  const ready = readyWorkers();
  const totalRooms = roomsCache.length;
  if (workers.size >= MAX_WORKERS || totalRooms >= MAX_ROOMS) return null;
  if (!force && ready.length) {
    const need = onlineTotal() > ready.length * SCALE_ONLINE || totalRooms > ready.length * SCALE_ROOMS;
    if (!need) return null;
  }
  if (scaling) return null;
  scaling = true;
  try {
    const w = await spawnWorker(allocWorkerId());
    return w;
  } finally {
    scaling = false;
  }
}
async function pumpQueue() {
  if (pumping) return;
  pumping = true;
  try {
    let i = 0;
    while (i < queueOrder.length) {
      if (isFull()) break;
      const token = queueOrder[i];
      const t = tickets.get(token);
      if (!t) { queueOrder.splice(i, 1); continue; }
      const sock = io.sockets.sockets.get(t.socketId);
      if (!sock) { i++; continue; } // 离线保留位置，先服务后面在线同修
      let room = pickFreeRoom(t.prefer);
      if (!room && roomsCache.length < MAX_ROOMS) {
        if (!pickWorker(t.prefer)) await ensureWorker(true);
        const created = await createRoom({ key: 'q' + Date.now().toString(36), name: nextRoomName() }, t.prefer);
        if (created) room = created;
      }
      if (!room) break;
      reserveSeat(room.id);
      queueOrder.splice(i, 1);
      tickets.delete(token);
      admissions.push(Date.now());
      if (admissions.length > 400) admissions.shift();
      sock.emit('queue:ready', {
        token, roomId: room.id, name: room.name,
        online: onlineTotal(), instances: readyWorkers().length
      });
    }
  } finally {
    pumping = false;
    if (queueOrder.length) setTimeout(pumpQueue, 1200); // 容量变化后继续放行
  }
}
function enqueue(socket, msg) {
  const token = safeText(msg && msg.token, 32) ||
    ('q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
  let t = tickets.get(token);
  if (!t) {
    t = {
      token, socketId: socket.id,
      name: safeText(msg && msg.name, 8) || '同修',
      device: msg && msg.device === 'mobile' ? 'mobile' : 'desktop',
      prefer: (msg && msg.inst != null) ? String(msg.inst).slice(0, 12) : null,
      at: Date.now(), detachedAt: 0, readyRoom: null
    };
    tickets.set(token, t);
    queueOrder.push(token);
  } else {
    t.socketId = socket.id;
    t.detachedAt = 0;
    t.name = safeText(msg && msg.name, 8) || t.name;
  }
  socket.data.queueToken = token;
  sendQueueState(socket, t);
  pumpQueue();
  return t;
}
function leaveQueue(token) {
  if (!token) return;
  const t = tickets.get(token);
  if (t) t.readyRoom = 'left';
  tickets.delete(token);
  queueOrder = queueOrder.filter((x) => x !== token);
  broadcastQueue();
}

/* ---------- 自动扩缩容 / 定期维护 ---------- */
function scheduleMaintenance() {
  setTimeout(async () => {
    if (shuttingDown) return;
    pruneTickets();
    await ensureWorker(false);
    // 缩容：仅回收空闲实例，且回收后不能立刻触发再次扩容
    const ready = readyWorkers();
    if (ready.length > 1) {
      const totalRooms = roomsCache.length;
      const online = onlineTotal();
      const left = ready.length - 1;
      for (const w of ready) {
        if (workers.size <= 1) break;
        if (totalRooms > left * SCALE_ROOMS || online > left * SCALE_ONLINE) break;
        if (w.rooms.length === 0 && Date.now() - w.spawnAt > 45000) {
          w.draining = true;
          console.log(`[pool] 回收空闲实例 #${w.id}`);
          try { w.proc.send({ type: 'shutdown' }); } catch (_) { }
          setTimeout(() => { if (workers.has(w.id)) { try { w.proc.kill(); } catch (_) { } } }, 5000);
          break;
        }
      }
    }
    await pumpQueue();
  }, 50);
}
let lastRoomsSig = '';
function refreshRooms() {
  roomsCache = buildRooms();
  const sig = JSON.stringify(roomsCache.map((r) => [r.id, r.clients, r.inst]));
  if (sig !== lastRoomsSig) {
    lastRoomsSig = sig;
    io.emit('rooms:update', roomsCache);
  }
  emitCapacity();
}
function scheduleRefresh() {
  if (refreshTimer) return;
  refreshTimer = setTimeout(() => { refreshTimer = null; refreshRooms(); }, 180);
}
function emitCapacity() {
  io.emit('capacity:update', {
    online: onlineTotal(), limit: QUEUE_AT, full: isFull(),
    queued: queueOrder.length, rooms: roomsCache.length, maxRooms: MAX_ROOMS,
    instances: readyWorkers().length, maxWorkers: MAX_WORKERS
  });
}
async function createRoom(options, preferInst) {
  let w = pickWorker(preferInst);
  if (!w) { await ensureWorker(true); w = pickWorker(preferInst); }
  if (!w) return null;
  const res = await createRoomOn(w, options);
  if (!res || !res.ok) return null;
  const room = {
    id: res.id, name: res.name || options.name, key: res.key || options.key,
    clients: 0, max: MAX_PLAYERS, inst: w.id
  };
  recentRooms.set(room.id, { room, at: Date.now() });
  roomIndex.set(room.id, w.id);
  scheduleRefresh();
  return room;
}

/* ---------- 静态服务 / 网关 HTTP ---------- */
const httpServer = http.createServer((req, res) => {
  try {
    const url = decodeURIComponent((req.url || '/').split('?')[0]);
    if (url === '/socket.io' || url.startsWith('/socket.io/')) return; // Socket.io 自行处理
    if (url.startsWith('/matchmake/')) return proxyMatchmake(req, res);
    // 前后端分离部署：/api 与 /inst 允许跨域（默认 *，可用 CORS_ORIGINS 收紧）
    if (url.startsWith('/api/') || url.startsWith('/inst/')) {
      const origin = req.headers.origin || '';
      const allow = String(process.env.CORS_ORIGINS || '*').split(',').map((s) => s.trim()).filter(Boolean);
      const ok = allow.includes('*') || allow.includes(origin);
      if (ok) res.setHeader('Access-Control-Allow-Origin', allow.includes('*') ? '*' : origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Max-Age', '86400');
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    }
    if (url === '/health') {
      return json(res, 200, {
        ok: true, rooms: roomsCache.length, online: onlineTotal(),
        instances: readyWorkers().map((w) => ({ id: w.id, port: w.port, rooms: w.rooms.length, online: w.online, rtt: w.rtt })),
        queued: queueOrder.length, limit: QUEUE_AT, maxRooms: MAX_ROOMS, maxWorkers: MAX_WORKERS
      });
    }
    if (url === '/api/capacity') {
      return json(res, 200, {
        online: onlineTotal(), limit: QUEUE_AT, full: isFull(), queued: queueOrder.length,
        rooms: roomsCache.length, maxRooms: MAX_ROOMS, instances: readyWorkers().length,
        eta: estimateEta(queueOrder.length + 1)
      });
    }
    if (url === '/api/instances') {
      return json(res, 200, readyWorkers().map((w) => ({
        id: String(w.id), rooms: w.rooms.length, online: w.online, rtt: w.rtt
      })));
    }
    if (url === '/api/collective') {
      const q = new URL(req.url, 'http://localhost').searchParams;
      const roomId = safeText(q.get('room'), 64) || 'lobby';
      return json(res, 200, collectivePayload(roomId));
    }
    if (url === '/metrics') {
      res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(metricsProm());
    }
    if (url === '/admin' || url === '/admin/' || url === '/admin/ugc.html' || url === '/admin/metrics.html') {
      const adminFile = url === '/admin/metrics.html' ? 'metrics.html' : 'ugc.html';
      const adminPage = path.join(__dirname, '..', 'deploy', 'admin', adminFile);
      if (!fs.existsSync(adminPage)) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
        'Referrer-Policy': 'no-referrer'
      });
      return res.end(fs.readFileSync(adminPage));
    }
    if (url.startsWith('/api/admin/ugc')) return handleAdminUgc(req, res, url);
    const mPing = url.match(/^\/inst\/([^/]+)\/ping$/);
    if (mPing) return pingInstance(mPing[1], res);
    if (url === '/api/metrics/summary') return json(res, 200, metricSummary());
    if (url === '/api/track' && req.method === 'POST') {
      return readBody(req).then(() => json(res, 200, { ok: true })).catch(() => json(res, 413, { ok: false }));
    }
    if (url === '/api/metrics' && req.method === 'POST') {
      return readBody(req).then((buf) => {
        try { recordMetric(JSON.parse(buf.toString('utf8') || '{}')); } catch (_) { }
        json(res, 200, { ok: true });
      }).catch(() => json(res, 413, { ok: false }));
    }
    if (url === '/sw.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
      return res.end(SW_JS);
    }
    if (url === '/runtime-config.js') {
      // 本地同源默认配置；生产由构建脚本写入 dist/runtime-config.js
      const cfg = {
        API_BASE: process.env.PUBLIC_API_BASE || '',
        WS_BASE: process.env.PUBLIC_WS_BASE || '',
        ASSET_BASE: process.env.PUBLIC_ASSET_BASE || '',
        NET_MODE: process.env.PUBLIC_NET_MODE || 'colyseus',
        START_AREA: process.env.PUBLIC_START_AREA || 'hall',
        ANALYTICS: process.env.PUBLIC_ANALYTICS !== '0',
        BUILD_VERSION: process.env.BUILD_VERSION || 'local'
      };
      res.writeHead(200, {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Cache-Control': 'no-cache',
        'Access-Control-Allow-Origin': '*'
      });
      return res.end('window.__CHAN_CONFIG__ = ' + JSON.stringify(cfg) + ';\n');
    }
    if (url.startsWith('/vendor/')) {
      const file = VENDOR[url];
      if (!file || !fs.existsSync(file)) { res.writeHead(404); return res.end('not found'); }
      return sendAsset(req, res, file, 'text/javascript; charset=utf-8', 'public, max-age=86400');
    }
    if (PWA_ASSETS[url]) {
      const file = PWA_ASSETS[url];
      if (!fs.existsSync(file)) { res.writeHead(404); return res.end('not found'); }
      return sendAsset(req, res, file, MIME[path.extname(file)] || 'application/octet-stream', 'no-cache');
    }
    const rel = url === '/' ? 'buddhist-hall.html' : url.slice(1);
    const file = path.resolve(ROOT, rel);
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
    const type = MIME[path.extname(file)] || 'application/octet-stream';
    return sendAsset(req, res, file, type, 'no-cache');
  } catch (_) { try { res.writeHead(500); res.end(); } catch (_) { } }
});

/* ---------- 代理：matchmake HTTP / Colyseus WebSocket ---------- */
function proxyTargetForJoin(req, url) {
  const m = url.match(/^\/matchmake\/joinById\/([^/?]+)/);
  if (m) {
    const rid = decodeURIComponent(m[1]);
    const wid = roomIndex.get(rid);
    if (wid != null && workers.has(wid)) return workers.get(wid);
  }
  const prefer = req.headers['x-chan-instance'];
  return pickWorker(prefer) || readyWorkers()[0] || null;
}
function proxyMatchmake(req, res) {
  const w = proxyTargetForJoin(req, (req.url || '').split('?')[0]);
  if (!w) return json(res, 503, { error: 'no_instance' });
  readBody(req, 65536).then((buf) => {
    const headers = { ...req.headers, host: '127.0.0.1:' + w.port };
    if (buf.length) headers['content-length'] = String(buf.length);
    const preq = http.request({
      host: '127.0.0.1', port: w.port, path: req.url, method: req.method, headers
    }, (pres) => {
      res.writeHead(pres.statusCode || 502, pres.headers);
      pres.pipe(res);
    });
    preq.on('error', () => { try { json(res, 502, { error: 'worker_unreachable' }); } catch (_) { } });
    preq.end(buf);
  }).catch(() => json(res, 413, { error: 'payload' }));
}
function pingInstance(id, res) {
  const w = workers.get(Number(id));
  if (!w || !w.ready) return json(res, 404, { ok: false });
  const t0 = process.hrtime.bigint();
  const preq = http.get({ host: '127.0.0.1', port: w.port, path: '/health', timeout: 1200 }, (pres) => {
    pres.resume();
    const rtt = Number(process.hrtime.bigint() - t0) / 1e6;
    w.rtt = Math.round(rtt * 10) / 10;
    json(res, 200, { ok: true, id: String(w.id), rtt: w.rtt });
  });
  preq.on('timeout', () => { preq.destroy(); json(res, 504, { ok: false }); });
  preq.on('error', () => { try { json(res, 502, { ok: false }); } catch (_) { } });
}
function proxyUpgrade(req, socket, head) {
  const m = (req.url || '').match(/^\/([^/?]+)\/([^/?]+)/);
  const rid = m ? decodeURIComponent(m[2]) : '';
  const wid = roomIndex.get(rid);
  const w = wid != null ? workers.get(wid) : null;
  if (!w) { try { socket.destroy(); } catch (_) { } return; }
  const headers = { ...req.headers, host: '127.0.0.1:' + w.port };
  const preq = http.request({
    host: '127.0.0.1', port: w.port, path: req.url, method: 'GET', headers
  });
  preq.on('upgrade', (pres, psocket, phead) => {
    let text = 'HTTP/1.1 101 Switching Protocols\r\n';
    const rh = pres.rawHeaders || [];
    for (let i = 0; i < rh.length; i += 2) text += rh[i] + ': ' + rh[i + 1] + '\r\n';
    text += '\r\n';
    try {
      socket.write(text);
      if (phead && phead.length) socket.write(phead);
      if (head && head.length) psocket.write(head);
      psocket.pipe(socket);
      socket.pipe(psocket);
      psocket.on('error', () => { try { socket.destroy(); } catch (_) { } });
      socket.on('error', () => { try { psocket.destroy(); } catch (_) { } });
      psocket.on('close', () => { try { socket.destroy(); } catch (_) { } });
      socket.on('close', () => { try { psocket.destroy(); } catch (_) { } });
    } catch (_) { try { socket.destroy(); } catch (_) { } }
  });
  preq.on('response', (pres) => {
    try {
      socket.write(`HTTP/1.1 ${pres.statusCode} ${pres.statusMessage || ''}\r\n\r\n`);
      socket.destroy();
    } catch (_) { }
  });
  preq.on('error', () => { try { socket.destroy(); } catch (_) { } });
  preq.end();
}
httpServer.on('upgrade', (req, socket, head) => {
  if (req.url && req.url.startsWith('/socket.io/')) return; // Socket.io 自己处理
  proxyUpgrade(req, socket, head);
});

/* ---------- 共修：连灯 / 搬瓦 / 上香（服务端权威，按殿隔离） ---------- */
const LANTERN_SLOTS = 24;
const LANTERN_COLORS = ['jin', 'zhu', 'qing', 'bai'];
const TILE_GOAL = 1080;
const INCENSE_HOLD_MS = 20000;
const COLLECTIVE = {
  lanterns: new Map(), // roomId -> { slots: Map<slot, item>, seq }
  tiles: new Map(),    // roomId -> count
  incense: new Map()   // roomId -> { queue: [], current: null }
};
const COLLECTIVE_FILE = path.resolve(process.env.COLLECTIVE_FILE || path.join(__dirname, 'data', 'collective.json'));
let collectiveDirty = false;
let collectiveSaveTimer = null;
function loadCollective() {
  try {
    const raw = JSON.parse(fs.readFileSync(COLLECTIVE_FILE, 'utf8'));
    for (const [roomId, items] of Object.entries(raw.lanterns || {})) {
      const r = { slots: new Map(), seq: 0 };
      for (const it of items) {
        if (!it || !Number.isInteger(it.slot)) continue;
        const item = {
          id: it.id | 0, slot: it.slot, color: it.color, wish: it.wish,
          author: it.author, authorId: it.authorId || '', ts: it.ts || Date.now(),
          hidden: it.hidden === true,
          reporters: new Set(Array.isArray(it.reporters) ? it.reporters : [])
        };
        r.slots.set(item.slot, item);
        r.seq = Math.max(r.seq, item.id);
      }
      if (r.slots.size) COLLECTIVE.lanterns.set(String(roomId), r);
    }
    for (const [roomId, count] of Object.entries(raw.tiles || {})) {
      COLLECTIVE.tiles.set(String(roomId), Math.max(0, count | 0));
    }
    console.log('[collective] loaded', COLLECTIVE.lanterns.size, 'lantern rooms,', COLLECTIVE.tiles.size, 'tile rooms');
  } catch (_) { }
}
function saveCollective() {
  if (!collectiveDirty) return;
  collectiveDirty = false;
  try {
    const out = { lanterns: {}, tiles: {} };
    for (const [roomId, r] of COLLECTIVE.lanterns) {
      const items = [...r.slots.values()].map((it) => ({
        id: it.id, slot: it.slot, color: it.color, wish: it.wish,
        author: it.author, authorId: it.authorId || '', ts: it.ts,
        hidden: it.hidden === true,
        reporters: [...(it.reporters || [])]
      }));
      if (items.length) out.lanterns[roomId] = items;
    }
    for (const [roomId, count] of COLLECTIVE.tiles) if (count > 0) out.tiles[roomId] = count;
    fs.mkdirSync(path.dirname(COLLECTIVE_FILE), { recursive: true });
    const tmp = COLLECTIVE_FILE + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(out));
    fs.renameSync(tmp, COLLECTIVE_FILE);
  } catch (_) { }
}
function markCollectiveDirty() {
  collectiveDirty = true;
  if (collectiveSaveTimer) return;
  collectiveSaveTimer = setTimeout(() => {
    collectiveSaveTimer = null;
    saveCollective();
  }, 500);
}
loadCollective();

function lanternRoom(roomId) {
  let r = COLLECTIVE.lanterns.get(roomId);
  if (!r) { r = { slots: new Map(), seq: 0 }; COLLECTIVE.lanterns.set(roomId, r); }
  return r;
}
function lanternState(roomId) {
  const r = lanternRoom(roomId);
  const items = [...r.slots.values()]
    .filter((x) => !x.hidden)
    .sort((a, b) => a.slot - b.slot)
    .map((x) => ({
      id: x.id, slot: x.slot, color: x.color, wish: x.wish,
      author: x.author, authorId: x.authorId || '', ts: x.ts
    }));
  return { roomId, slots: LANTERN_SLOTS, colors: [...LANTERN_COLORS], items, total: items.length };
}
const MODERATION_FILE = path.resolve(process.env.MODERATION_FILE || path.join(__dirname, 'data', 'moderation.jsonl'));
function adminAuthorized(req) {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return false;
  const auth = String(req.headers.authorization || '');
  return auth === 'Bearer ' + token;
}
function logModeration(entry) {
  try {
    fs.mkdirSync(path.dirname(MODERATION_FILE), { recursive: true });
    fs.appendFileSync(MODERATION_FILE, JSON.stringify({ ts: Date.now(), ...entry }) + '\n');
  } catch (_) { }
}
function adminUgcPayload(roomId) {
  const r = lanternRoom(roomId);
  const items = [...r.slots.values()].map((x) => ({
    id: x.id, slot: x.slot, color: x.color, wish: x.wish,
    author: x.author, authorId: x.authorId || '', ts: x.ts,
    hidden: x.hidden === true, reports: (x.reporters || new Set()).size
  })).sort((a, b) => a.slot - b.slot);
  return { roomId, items, tiles: tileState(roomId) };
}
async function handleAdminUgc(req, res, url) {
  if (!adminAuthorized(req)) return json(res, 401, { ok: false, error: 'unauthorized' });
  if (req.method === 'GET' && url === '/api/admin/ugc') {
    const q = new URL(req.url, 'http://localhost').searchParams;
    return json(res, 200, adminUgcPayload(safeText(q.get('room'), 64) || 'lobby'));
  }
  const m = url.match(/^\/api\/admin\/ugc\/(\d+)\/(hide|restore|delete)$/);
  if (!m || req.method !== 'POST') return json(res, 404, { ok: false, error: 'not found' });
  const itemId = Number(m[1]);
  const action = m[2];
  let body = {};
  try { body = JSON.parse((await readBody(req)).toString('utf8') || '{}'); } catch (_) { }
  const roomId = safeText(body.roomId || body.room, 64) || 'lobby';
  const reason = safeText(body.reason, 120) || '';
  const r = lanternRoom(roomId);
  let found = null;
  for (const it of r.slots.values()) if (it.id === itemId) { found = it; break; }
  if (!found) return json(res, 404, { ok: false, error: 'gone' });
  if (action === 'delete') r.slots.delete(found.slot);
  else found.hidden = action === 'hide';
  markCollectiveDirty();
  const state = lanternState(roomId);
  io.to('room:' + roomId).emit('lantern:update', state);
  logModeration({ actor: 'admin', roomId, itemId, action, reason });
  return json(res, 200, { ok: true, state, admin: adminUgcPayload(roomId) });
}

function tileState(roomId) {
  const count = COLLECTIVE.tiles.get(roomId) || 0;
  return {
    roomId, count, goal: TILE_GOAL,
    percent: Math.min(100, Math.round(count / TILE_GOAL * 1000) / 10)
  };
}
function incenseRoom(roomId) {
  let r = COLLECTIVE.incense.get(roomId);
  if (!r) { r = { queue: [], current: null, seq: 0 }; COLLECTIVE.incense.set(roomId, r); }
  return r;
}
function incenseSettle(roomId, now = Date.now()) {
  const r = incenseRoom(roomId);
  let changed = false;
  while (r.current && now >= r.current.until) {
    r.current = null; changed = true;
    if (r.queue.length) {
      const next = r.queue.shift();
      r.current = { ...next, until: now + INCENSE_HOLD_MS };
      changed = true;
    }
  }
  return changed;
}
function incenseState(roomId, sid) {
  const r = incenseRoom(roomId);
  incenseSettle(roomId);
  const now = Date.now();
  const current = r.current ? {
    name: r.current.name,
    remain: Math.max(0, Math.ceil((r.current.until - now) / 1000))
  } : null;
  const queue = r.queue.map((q, i) => ({
    name: q.name,
    wait: Math.max(0, (current ? current.remain : 0) + i * 20)
  }));
  let mine = null;
  if (sid) {
    if (r.current && r.current.sid === sid) {
      mine = { name: r.current.name, position: 1, wait: 0, token: r.current.token };
    } else {
      const idx = r.queue.findIndex((q) => q.sid === sid);
      if (idx >= 0) {
        mine = {
          name: r.queue[idx].name, position: idx + 2,
          wait: (current ? current.remain : 0) + idx * 20, token: r.queue[idx].token
        };
      }
    }
  }
  return {
    roomId, hold: Math.round(INCENSE_HOLD_MS / 1000),
    size: (current ? 1 : 0) + queue.length, current, queue, mine
  };
}
function collectivePayload(roomId, sid) {
  const incense = incenseState(roomId, sid);
  delete incense.mine;
  return { lantern: lanternState(roomId), tile: tileState(roomId), incense };
}
function broadcastIncense(roomId) {
  // 队列状态含「我在第几位」，按 socket 单独下发，避免把 token 广播给同殿
  const ids = io.sockets.adapter.rooms.get('room:' + roomId);
  if (!ids) return;
  for (const id of ids) {
    const sock = io.sockets.sockets.get(id);
    if (sock) sock.emit('incense:update', incenseState(roomId, id));
  }
}
function incenseRemove(roomId, sid) {
  const r = COLLECTIVE.incense.get(roomId);
  if (!r) return false;
  let changed = false;
  if (r.current && r.current.sid === sid) {
    r.current = null; changed = true;
    incenseSettle(roomId);
  }
  const before = r.queue.length;
  r.queue = r.queue.filter((q) => q.sid !== sid);
  if (r.queue.length !== before) changed = true;
  return changed;
}
function collectiveRoomOf(socket, msg) {
  const roomId = typeof msg?.roomId === 'string' ? msg.roomId.slice(0, 64) : (socket.data.collectiveRoom || '');
  if (!roomId || !socket.rooms.has('room:' + roomId)) return '';
  return roomId;
}

/* 上香队列：每秒结算并广播（仅对有人的队列生效） */
setInterval(() => {
  for (const [roomId, r] of [...COLLECTIVE.incense]) {
    if (!r.current && !r.queue.length) { COLLECTIVE.incense.delete(roomId); continue; }
    incenseSettle(roomId);
    broadcastIncense(roomId);
  }
}, 1000);

/* ---------- Socket.io：房间列表 / 祝福 / 建殿 / 排队 ---------- */
const io = new IOServer(httpServer, { transports: ['websocket', 'polling'], cors: { origin: '*' } });

io.on('connection', (socket) => {
  socket.data.lastBless = 0;
  socket.data.lastLantern = 0;
  socket.data.lastTile = 0;
  socket.data.lastIncense = 0;
  socket.data.lastTea = 0;
  socket.data.lastReport = 0;
  socket.emit('rooms:update', roomsCache);
  socket.emit('capacity:update', {
    online: onlineTotal(), limit: QUEUE_AT, full: isFull(),
    queued: queueOrder.length, rooms: roomsCache.length, maxRooms: MAX_ROOMS,
    instances: readyWorkers().length, maxWorkers: MAX_WORKERS
  });

  socket.on('enter', (msg) => {
    const roomId = typeof msg?.roomId === 'string' ? msg.roomId.slice(0, 64) : '';
    if (!roomId) return;
    const prev = socket.data.collectiveRoom;
    if (prev && prev !== roomId && incenseRemove(prev, socket.id)) broadcastIncense(prev);
    for (const ch of socket.rooms) if (ch.startsWith('room:')) socket.leave(ch);
    socket.join('room:' + roomId);
    socket.data.collectiveRoom = roomId;
    socket.emit('lantern:update', lanternState(roomId));
    socket.emit('tile:update', tileState(roomId));
    socket.emit('incense:update', incenseState(roomId, socket.id));
  });

  socket.on('bless', (msg, ack) => {
    const now = Date.now();
    if (now - socket.data.lastBless < 1200) { ack && ack({ ok: false, err: 'rate' }); return; }
    socket.data.lastBless = now;
    const roomId = typeof msg?.roomId === 'string' ? msg.roomId.slice(0, 64) : '';
    const targetId = typeof msg?.targetId === 'string' ? msg.targetId.slice(0, 64) : '';
    const label = BLESS.has(msg?.kind) ? msg.kind : '';
    if (!roomId || !targetId || !label || !socket.rooms.has('room:' + roomId)) {
      ack && ack({ ok: false, err: 'bad' });
      return;
    }
    io.to('room:' + roomId).emit('bless', {
      targetId, label, from: safeText(msg.from, 8) || '同修', ts: now
    });
    ack && ack({ ok: true });
  });

  socket.on('offline:sync', (msg) => {
    const roomId = typeof msg?.roomId === 'string' ? msg.roomId.slice(0, 64) : '';
    if (!roomId || !socket.rooms.has('room:' + roomId)) return;
    const n = (v) => Math.max(0, Math.min(99999, Math.floor(Number(v) || 0)));
    const knock = n(msg?.knock), beads = n(msg?.beads);
    const incense = n(msg?.incense), chant = n(msg?.chant);
    if (knock + beads + incense + chant <= 0) return;
    io.to('room:' + roomId).emit('offline:sync', {
      sid: socket.id, from: safeText(msg?.name, 8) || '同修',
      knock, beads, incense, chant, ts: Date.now()
    });
  });

  /* ---- 共修：连灯 / 搬瓦 / 上香 ---- */
  socket.on('collective:get', (msg, ack) => {
    const roomId = collectiveRoomOf(socket, msg);
    if (!roomId) { ack && ack({ ok: false, err: 'room' }); return; }
    const payload = collectivePayload(roomId);
    socket.emit('lantern:update', payload.lantern);
    socket.emit('tile:update', payload.tile);
    socket.emit('incense:update', incenseState(roomId, socket.id));
    ack && ack({ ok: true, ...payload });
  });

  socket.on('lantern:add', (msg, ack) => {
    const roomId = collectiveRoomOf(socket, msg);
    if (!roomId) { ack && ack({ ok: false, err: 'room' }); return; }
    const now = Date.now();
    if (now - socket.data.lastLantern < 2500) { ack && ack({ ok: false, err: 'rate' }); return; }
    const slot = Number(msg?.slot);
    if (!Number.isInteger(slot) || slot < 0 || slot >= LANTERN_SLOTS) {
      ack && ack({ ok: false, err: 'slot' }); return;
    }
    const color = LANTERN_COLORS.includes(msg?.color) ? msg.color : 'jin';
    const wish = safeText(msg?.wish, 40);
    if (!wish) { ack && ack({ ok: false, err: 'wish' }); return; }
    const r = lanternRoom(roomId);
    if (r.slots.has(slot)) {
      ack && ack({ ok: false, err: 'taken', state: lanternState(roomId) }); return;
    }
    socket.data.lastLantern = now;
    const item = {
      id: ++r.seq, slot, color, wish,
      author: safeText(msg?.from, 16) || '同修',
      authorId: safeText(msg?.authorId, 32) || '',
      ts: now, reporters: new Set(), hidden: false
    };
    r.slots.set(slot, item);
    markCollectiveDirty();
    const state = lanternState(roomId);
    io.to('room:' + roomId).emit('lantern:update', state);
    ack && ack({ ok: true, item, state });
  });

  socket.on('lantern:edit', (msg, ack) => {
    const roomId = collectiveRoomOf(socket, msg);
    const itemId = Number(msg?.itemId);
    const authorId = safeText(msg?.authorId, 32);
    if (!roomId || !Number.isInteger(itemId) || !authorId) { ack && ack({ ok: false, err: 'bad' }); return; }
    const now = Date.now();
    if (now - socket.data.lastLantern < 1500) { ack && ack({ ok: false, err: 'rate' }); return; }
    socket.data.lastLantern = now;
    const r = lanternRoom(roomId);
    let found = null;
    for (const it of r.slots.values()) if (it.id === itemId) { found = it; break; }
    if (!found) { ack && ack({ ok: false, err: 'gone' }); return; }
    if (!found.authorId || found.authorId !== authorId) { ack && ack({ ok: false, err: 'forbidden' }); return; }
    const wish = safeText(msg?.wish, 40);
    if (!wish) { ack && ack({ ok: false, err: 'wish' }); return; }
    found.wish = wish;
    if (LANTERN_COLORS.includes(msg?.color)) found.color = msg.color;
    markCollectiveDirty();
    const state = lanternState(roomId);
    io.to('room:' + roomId).emit('lantern:update', state);
    ack && ack({ ok: true, state });
  });

  socket.on('lantern:delete', (msg, ack) => {
    const roomId = collectiveRoomOf(socket, msg);
    const itemId = Number(msg?.itemId);
    const authorId = safeText(msg?.authorId, 32);
    if (!roomId || !Number.isInteger(itemId) || !authorId) { ack && ack({ ok: false, err: 'bad' }); return; }
    const r = lanternRoom(roomId);
    let found = null;
    for (const it of r.slots.values()) if (it.id === itemId) { found = it; break; }
    if (!found) { ack && ack({ ok: false, err: 'gone' }); return; }
    if (!found.authorId || found.authorId !== authorId) { ack && ack({ ok: false, err: 'forbidden' }); return; }
    r.slots.delete(found.slot);
    markCollectiveDirty();
    const state = lanternState(roomId);
    io.to('room:' + roomId).emit('lantern:update', state);
    ack && ack({ ok: true, state });
  });

  socket.on('lantern:report', (msg, ack) => {
    const roomId = collectiveRoomOf(socket, msg);
    const itemId = Number(msg?.itemId);
    if (!roomId || !Number.isInteger(itemId)) { ack && ack({ ok: false, err: 'bad' }); return; }
    const now = Date.now();
    if (now - socket.data.lastReport < 1200) { ack && ack({ ok: false, err: 'rate' }); return; }
    socket.data.lastReport = now;
    const r = lanternRoom(roomId);
    let found = null;
    for (const it of r.slots.values()) if (it.id === itemId) { found = it; break; }
    if (!found) { ack && ack({ ok: false, err: 'gone' }); return; }
    if (!found.reporters) found.reporters = new Set();
    if (found.reporters.has(socket.id)) {
      ack && ack({ ok: true, hidden: false, state: lanternState(roomId) });
      return;
    }
    found.reporters.add(socket.id);
    const hidden = found.reporters.size >= 3;
    if (hidden) found.hidden = true;
    markCollectiveDirty();
    const state = lanternState(roomId);
    io.to('room:' + roomId).emit('lantern:update', state);
    ack && ack({ ok: true, hidden, state });
  });

  socket.on('tile:add', (msg, ack) => {
    const roomId = collectiveRoomOf(socket, msg);
    if (!roomId) { ack && ack({ ok: false, err: 'room' }); return; }
    const now = Date.now();
    if (now - socket.data.lastTile < 900) { ack && ack({ ok: false, err: 'rate' }); return; }
    socket.data.lastTile = now;
    const prev = COLLECTIVE.tiles.get(roomId) || 0;
    const next = Math.min(TILE_GOAL, prev + 1);
    COLLECTIVE.tiles.set(roomId, next);
    markCollectiveDirty();
    const state = tileState(roomId);
    io.to('room:' + roomId).emit('tile:update', state);
    ack && ack({ ok: true, state });
  });

  socket.on('incense:join', (msg, ack) => {
    const roomId = collectiveRoomOf(socket, msg);
    if (!roomId) { ack && ack({ ok: false, err: 'room' }); return; }
    const now = Date.now();
    if (now - socket.data.lastIncense < 1500) { ack && ack({ ok: false, err: 'rate' }); return; }
    socket.data.lastIncense = now;
    const r = incenseRoom(roomId);
    incenseSettle(roomId);
    if ((r.current && r.current.sid === socket.id) || r.queue.some((q) => q.sid === socket.id)) {
      ack && ack({ ok: true, state: incenseState(roomId, socket.id) });
      return;
    }
    const item = {
      sid: socket.id,
      name: safeText(msg?.from, 16) || '同修',
      token: Math.random().toString(36).slice(2, 10),
      joinedAt: now
    };
    if (!r.current && !r.queue.length) r.current = { ...item, until: now + INCENSE_HOLD_MS };
    else r.queue.push(item);
    broadcastIncense(roomId);
    ack && ack({ ok: true, state: incenseState(roomId, socket.id) });
  });

  socket.on('incense:leave', (msg, ack) => {
    const roomId = collectiveRoomOf(socket, msg);
    if (!roomId) { ack && ack({ ok: false, err: 'room' }); return; }
    const changed = incenseRemove(roomId, socket.id);
    if (changed) broadcastIncense(roomId);
    ack && ack({ ok: true, changed, state: incenseState(roomId, socket.id) });
  });

  socket.on('tea:give', (msg, ack) => {
    const roomId = collectiveRoomOf(socket, msg);
    const targetId = safeText(msg?.targetId, 64);
    if (!roomId || !targetId) { ack && ack({ ok: false, err: 'bad' }); return; }
    const now = Date.now();
    if (now - socket.data.lastTea < 3000) { ack && ack({ ok: false, err: 'rate' }); return; }
    socket.data.lastTea = now;
    io.to('room:' + roomId).emit('tea:receive', {
      targetId, from: safeText(msg?.from, 16) || '同修', ts: now
    });
    ack && ack({ ok: true });
  });

  socket.on('room:pick', async (msg, ack) => {
    try {
      if (isFull()) { ack && ack({ ok: false, full: true }); return; }
      let room = pickFreeRoom(msg?.inst);
      if (!room && roomsCache.length < MAX_ROOMS) {
        room = await createRoom({
          key: 'p' + Date.now().toString(36),
          name: nextRoomName()
        }, msg?.inst);
      }
      if (!room) { ack && ack({ ok: false, full: true }); return; }
      reserveSeat(room.id);
      ack && ack({ ok: true, id: room.id, name: room.name, inst: room.inst });
    } catch (_) { ack && ack({ ok: false, err: 'pick' }); }
  });

  socket.on('room:create', async (msg, ack) => {
    try {
      if (roomsCache.length >= MAX_ROOMS) { ack && ack({ ok: false, err: 'full' }); return; }
      const name = nextRoomName(safeText(msg?.name, 8) || NAME_POOL[roomsCache.length % NAME_POOL.length]);
      const room = await createRoom({ key: 'c' + Date.now().toString(36), name }, msg?.inst);
      if (!room) { ack && ack({ ok: false, err: 'create' }); return; }
      ack && ack({ ok: true, id: room.id, name: room.name, inst: room.inst });
    } catch (_) { ack && ack({ ok: false, err: 'create' }); }
  });

  socket.on('queue:join', (msg, ack) => {
    if (!isFull()) {
      ack && ack({ ok: true, ready: true });
      socket.emit('queue:ready', { immediate: true, online: onlineTotal() });
      return;
    }
    const t = enqueue(socket, msg);
    ack && ack({ ok: true, waiting: true, token: t.token });
  });
  socket.on('queue:resume', (msg, ack) => {
    const token = safeText(msg?.token, 32);
    if (!token) { ack && ack({ ok: false, err: 'token' }); return; }
    if (!isFull() && !tickets.has(token)) {
      ack && ack({ ok: true, ready: true });
      socket.emit('queue:ready', { immediate: true, online: onlineTotal() });
      return;
    }
    const t = tickets.get(token) || enqueue(socket, { ...msg, token });
    ack && ack({ ok: true, waiting: true, token: t.token });
  });
  socket.on('queue:leave', (msg) => {
    leaveQueue(socket.data.queueToken || safeText(msg?.token, 32));
    socket.data.queueToken = null;
  });

  socket.on('rooms:refresh', async (_m, ack) => { refreshRooms(); ack && ack({ ok: true }); });

  socket.on('disconnect', () => {
    const token = socket.data.queueToken;
    const t = token && tickets.get(token);
    if (t) t.detachedAt = Date.now();
    const roomId = socket.data.collectiveRoom;
    if (roomId && incenseRemove(roomId, socket.id)) broadcastIncense(roomId);
  });
});

/* ---------- 启动 ---------- */
await new Promise((resolve) => httpServer.listen(PORT, resolve));
console.log(`[gateway] 禅意佛堂网关已启动 → http://localhost:${PORT}（最多 ${MAX_ROOMS} 殿 / ${MAX_WORKERS} 实例）`);

await ensureWorker(true);
const w0 = readyWorkers()[0];
for (const seed of [
  { key: 'main', name: '大雄宝殿' },
  { key: 'guanyin', name: '观音殿' },
  { key: 'sutra', name: '藏经阁' }
]) {
  if (!w0) break;
  const res = await createRoomOn(w0, seed);
  if (res && res.ok) {
    recentRooms.set(res.id, {
      room: { id: res.id, name: res.name, key: res.key, clients: 0, max: MAX_PLAYERS, inst: w0.id },
      at: Date.now()
    });
    roomIndex.set(res.id, w0.id);
  }
}
for (const w of workers.values()) for (const r of w.rooms) roomIndex.set(r.id, w.id);
refreshRooms();
setInterval(() => {
  if (!shuttingDown) { pruneTickets(); refreshRooms(); }
}, 2500);
setInterval(() => { if (!shuttingDown) scheduleMaintenance(); }, 5000);
setInterval(broadcastQueue, 1000);
setInterval(async () => { // 实例 RTT（供移动端选择低延迟节点）
  for (const w of readyWorkers()) {
    const t0 = Date.now();
    try {
      await new Promise((resolve, reject) => {
        const r = http.get({ host: '127.0.0.1', port: w.port, path: '/health', timeout: 800 }, (res2) => {
          res2.resume(); res2.on('end', resolve);
        });
        r.on('timeout', () => { r.destroy(); reject(new Error('timeout')); });
        r.on('error', reject);
      });
      w.rtt = Date.now() - t0;
    } catch (_) { w.rtt = Math.max(w.rtt, 99); }
  }
}, 6000);

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  saveMetrics();
  collectiveDirty = true;
  saveCollective();
  try { io.close(); } catch (_) { }
  for (const w of workers.values()) { try { w.proc.send({ type: 'shutdown' }); } catch (_) { } }
  try { httpServer.close(); } catch (_) { }
  setTimeout(() => {
    for (const w of workers.values()) { try { w.proc.kill(); } catch (_) { } }
    process.exit(0);
  }, 1200);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('uncaughtException', (e) => console.error('[gateway] uncaught:', e && (e.stack || e.message || e)));
process.on('unhandledRejection', (e) => console.error('[gateway] unhandledRejection:', e && (e.stack || e.message || e)));

