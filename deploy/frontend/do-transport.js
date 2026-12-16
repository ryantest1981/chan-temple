/* =====================================================================
   禅意佛堂 · Cloudflare Durable Objects 传输层（浏览器端）
   ---------------------------------------------------------------------
   目标：不引入 Colyseus/Socket.io 运行时，复用页面现有的
   `MP.client.joinById()` / `room.onMessage()` / `room.send()` /
   `MP.socket.on()/emit()` 调用形态，把流量切到 DO 原生 JSON 协议。

   协议（WebSocket，JSON 文本帧）：
     客户端 → 服务端  { t: 'ready' }
                      { t: 'state', d: { x, z, yaw, m, a, lk? } }
                      { t: 'clasp', d: { target } }
                      { t: 'ping',  d: 123 }
     服务端 → 客户端  { t: 'welcome', d: { id, roomId, name, max, spawn, device } }
                      { t: 'roster',  d: [{ id, name, look }] }
                      { t: 'snap',    d: { t, n, p: [[id,x,z,yaw,act,moving]] } }
                      { t: 'peer:add' | 'peer:remove' | 'peer:look' | 'clasped', d: {...} }
                      { t: 'pong',    d: 123 }

   社交协议：
     客户端 → { t: 'enter'|'bless'|'room:create'|'room:pick'|'queue:join'|
                    'queue:leave'|'queue:resume'|'offline:sync', d: {...}, id?: ackId }
     服务端 → { t: 'rooms:update'|'capacity:update'|'bless'|'offline:sync'|
                    'queue:update'|'queue:ready', d: ... }
              { t: 'ack', id: ackId, d: ... }
   ===================================================================== */

const DEFAULT_CFG = {
  API_BASE: '', WS_BASE: '', ASSET_BASE: '', NET_MODE: 'do',
  ANALYTICS: true, BUILD_VERSION: 'dev'
};
const CFG = Object.assign({}, DEFAULT_CFG, (typeof window !== 'undefined' && window.__CHAN_CONFIG__) || {});

function wsBaseUrl() {
  const raw = String(CFG.WS_BASE || '').trim();
  const base = raw || location.origin;
  try {
    const u = new URL(base, location.href);
    if (u.protocol === 'https:') u.protocol = 'wss:';
    if (u.protocol === 'http:') u.protocol = 'ws:';
    return u;
  } catch (_) {
    return new URL(location.origin.replace(/^http/, 'ws'));
  }
}
function wsUrl(path, query) {
  const u = wsBaseUrl();
  const prefix = u.pathname && u.pathname !== '/' ? u.pathname.replace(/\/+$/, '') : '';
  u.pathname = prefix + path;
  u.search = '';
  if (query) {
    const q = new URLSearchParams();
    Object.keys(query).forEach((k) => {
      if (query[k] != null && query[k] !== '') q.set(k, String(query[k]));
    });
    u.search = q.toString();
  }
  return u.toString();
}
function sid() {
  try {
    return localStorage.getItem('chan_sid_v1') || '';
  } catch (_) { return ''; }
}
function safeParse(raw) {
  try { return JSON.parse(raw); } catch (_) { return null; }
}

/* ---------------- 房间：Colyseus Room 兼容子集 ---------------- */
class DORoom {
  constructor(roomId, options) {
    this.roomId = String(roomId);
    this.options = options || {};
    this.sessionId = '';
    this.state = {};
    this._handlers = new Map();
    this._leaveHandlers = [];
    this._ws = null;
    this._closed = false;
    this._retry = 0;
    this._queue = [];
    this._welcomed = false;
    this._connect();
  }

  _connect() {
    if (this._closed) return;
    const url = wsUrl('/ws/room/' + encodeURIComponent(this.roomId), {
      name: this.options.name, look: this.options.look, device: this.options.device,
      sid: sid(), inst: this.options.inst, v: CFG.BUILD_VERSION
    });
    let ws;
    try { ws = new WebSocket(url); } catch (_) { this._scheduleReconnect(); return; }
    this._ws = ws;

    ws.onopen = () => {
      this._retry = 0;
      this._flush();
      // 首次 ready 由页面在注册完 onMessage 后发送；重连时自动补发
      if (this._welcomed) this.send('ready');
    };
    ws.onmessage = (ev) => {
      const msg = safeParse(ev.data);
      if (!msg || !msg.t) return;
      if (msg.t === 'welcome') {
        this._welcomed = true;
        this.sessionId = (msg.d && msg.d.id) || this.sessionId;
        this.state = Object.assign({}, this.state, msg.d || {});
      }
      this._dispatch(msg.t, msg.d);
    };
    ws.onerror = () => { /* onclose 统一处理 */ };
    ws.onclose = (ev) => {
      this._ws = null;
      if (this._closed) { this._emitLeave(1000); return; }
      if (ev && (ev.code === 1000 || ev.code === 1013)) {
        // 1013 = 房间已满，交给页面换殿/排队，不做无限重连
        this._closed = true;
        this._emitLeave(ev.code);
        return;
      }
      this._scheduleReconnect(ev && ev.code);
    };
  }

  _scheduleReconnect(code) {
    if (this._closed) return;
    if (this._retry >= 6) {
      this._closed = true;
      this._emitLeave(code || 1006);
      return;
    }
    const delay = Math.min(8000, 800 * Math.pow(1.7, this._retry++));
    setTimeout(() => this._connect(), delay + Math.random() * 300);
  }

  _flush() {
    if (!this._ws || this._ws.readyState !== 1) return;
    const q = this._queue.splice(0, this._queue.length);
    for (const item of q) {
      try { this._ws.send(item); } catch (_) { this._queue.push(item); break; }
    }
  }

  _dispatch(type, data) {
    const list = this._handlers.get(type);
    if (list) for (const fn of list) { try { fn(data); } catch (_) { } }
  }

  _emitLeave(code) {
    const list = this._leaveHandlers.splice(0, this._leaveHandlers.length);
    for (const fn of list) { try { fn(code); } catch (_) { } }
  }

  onMessage(type, fn) {
    if (typeof fn !== 'function') return this;
    const key = String(type);
    if (!this._handlers.has(key)) this._handlers.set(key, []);
    this._handlers.get(key).push(fn);
    return this;
  }

  send(type, payload) {
    const frame = JSON.stringify({ t: String(type), d: payload == null ? null : payload });
    if (this._ws && this._ws.readyState === 1) {
      try { this._ws.send(frame); return true; } catch (_) { }
    }
    if (this._queue.length < 100) this._queue.push(frame);
    return false;
  }

  leave(consent) {
    this._closed = true;
    try { if (this._ws) this._ws.close(1000, consent === false ? 'leave' : 'done'); } catch (_) { }
    this._ws = null;
  }

  onLeave(fn) {
    if (typeof fn === 'function') this._leaveHandlers.push(fn);
    return this;
  }
}

/* ---------------- 社交：Socket.io 兼容子集 ---------------- */
class DOSocial {
  constructor(origin, opts) {
    this.origin = origin;
    this.opts = opts || {};
    this.id = '';
    this.connected = false;
    this._handlers = new Map();
    this._acks = new Map();
    this._ackSeq = 0;
    this._ws = null;
    this._closed = false;
    this._retry = 0;
    this._connect();
  }

  _connect() {
    if (this._closed) return;
    const url = wsUrl('/ws/lobby', { sid: sid(), v: CFG.BUILD_VERSION });
    let ws;
    try { ws = new WebSocket(url); } catch (_) { this._scheduleReconnect(); return; }
    this._ws = ws;
    ws.onopen = () => {
      this._retry = 0;
      this.connected = true;
      this._emit('connect');
    };
    ws.onmessage = (ev) => {
      const msg = safeParse(ev.data);
      if (!msg || !msg.t) return;
      if (msg.t === 'hello') {
        this.id = (msg.d && msg.d.id) || this.id;
        return;
      }
      if (msg.t === 'ack') {
        const cb = this._acks.get(msg.id);
        if (cb) { this._acks.delete(msg.id); try { cb(msg.d); } catch (_) { } }
        return;
      }
      this._emit(msg.t, msg.d);
    };
    ws.onerror = () => { };
    ws.onclose = () => {
      this._ws = null;
      const was = this.connected;
      this.connected = false;
      if (was) this._emit('disconnect', 'transport close');
      if (this._closed) return;
      this._scheduleReconnect();
    };
  }

  _scheduleReconnect() {
    if (this._closed) return;
    if (this._retry >= 8) { this._emit('connect_error', new Error('lobby unavailable')); return; }
    const delay = Math.min(10000, 700 * Math.pow(1.6, this._retry++));
    setTimeout(() => this._connect(), delay + Math.random() * 250);
  }

  _emit(type, data) {
    const list = this._handlers.get(type);
    if (list) for (const fn of list) { try { fn(data); } catch (_) { } }
  }

  on(type, fn) {
    if (typeof fn !== 'function') return this;
    const key = String(type);
    if (!this._handlers.has(key)) this._handlers.set(key, []);
    this._handlers.get(key).push(fn);
    return this;
  }

  emit(type, payload, ack) {
    const id = ack ? 'a' + (++this._ackSeq) : undefined;
    if (id) this._acks.set(id, ack);
    const frame = JSON.stringify({ t: String(type), d: payload == null ? null : payload, id });
    if (this._ws && this._ws.readyState === 1) {
      try { this._ws.send(frame); return true; } catch (_) { }
    }
    return false;
  }

  disconnect() {
    this._closed = true;
    try { if (this._ws) this._ws.close(1000, 'done'); } catch (_) { }
    this._ws = null;
  }
}

/* ---------------- 对外接口（与 Colyseus / Socket.io 对齐） ---------------- */
export class Client {
  constructor(endpoint, options) {
    this.endpoint = endpoint;
    this.options = options || {};
    this.http = { headers: Object.assign({}, (options && options.headers) || {}) };
  }
  joinById(roomId, options) {
    const merged = Object.assign({}, this.options, options || {}, {
      inst: this.http && this.http.headers ? this.http.headers['x-chan-instance'] : undefined
    });
    return Promise.resolve(new DORoom(roomId, merged));
  }
  join(roomName, options) {
    // DO 模式房间由服务端预置，join 与 joinById 等价（roomName 作为 id）
    return this.joinById(roomName, options);
  }
  create(roomName, options) {
    return this.joinById(roomName, options);
  }
}

export function social(origin, opts) {
  return new DOSocial(origin, opts);
}

export default { Client, social };
