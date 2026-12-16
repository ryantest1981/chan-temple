/* LobbyDO —— 房间列表 / 虚拟祝福 / 建殿 / 排队（全局单例）
 * ---------------------------------------------------------------------
 * · WebSocket /ws/lobby，二进制无关的 JSON 文本协议
 * · 兼容页面 Socket.io 调用形态：emit(event, payload, ack) / on(event)
 * · 每 3s 从 RegistryDO 拉取房间与容量，广播 rooms:update / capacity:update
 * · 排队状态持久化到 DO storage，断线后可用 token 恢复
 * · 祝福 / 离线修行按 roomId 广播，客户端自行按 targetId 过滤
 */
import { json, safeText, randomId } from './util.js';

const BLESS = new Set(['平安', '吉祥', '清净', '随喜']);

export class LobbyDO {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.sockets = new Map(); // ws -> meta
    this.queue = [];          // [{ token, sid, name, at }]
    this.rooms = [];
    this.capacity = { online: 0, limit: 0, full: false, rooms: 0 };
    this.timer = null;
    this.ctx.blockConcurrencyWhile(async () => {
      const saved = await this.ctx.storage.get('queue');
      if (Array.isArray(saved)) this.queue = saved;
    });
  }

  registry(path, body) {
    const stub = this.env.REGISTRY.get(this.env.REGISTRY.idFromName('global'));
    return stub.fetch('https://registry' + path, body == null ? undefined : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  }

  async load() {
    try {
      const res = await this.registry('/rooms');
      const data = await res.json();
      this.rooms = Array.isArray(data.rooms) ? data.rooms : [];
      this.capacity = data.capacity || this.capacity;
    } catch (_) { }
  }

  startLoop() {
    if (this.timer) return;
    this.timer = setInterval(async () => {
      try {
        await this.load();
        this.broadcast('rooms:update', this.rooms);
        this.broadcast('capacity:update', this.capacity);
        this.processQueue();
        this.broadcastQueue();
      } catch (_) { }
    }, 3000);
  }

  stopLoop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  async persistQueue() {
    await this.ctx.storage.put('queue', this.queue);
  }

  async fetch(request) {
    if ((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') {
      return json({ ok: false, error: 'websocket required' }, 426);
    }
    await this.load();
    const url = new URL(request.url);
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    server.accept();

    const id = crypto.randomUUID();
    const meta = {
      id,
      sid: safeText(url.searchParams.get('sid'), 40),
      roomId: '',
      name: safeText(url.searchParams.get('name'), 8) || '同修'
    };
    this.sockets.set(server, meta);
    this.startLoop();

    server.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ''); } catch (_) { return; }
      if (!msg || typeof msg.t !== 'string') return;
      this.onMessage(server, meta, msg.t, msg.d, msg.id);
    });
    server.addEventListener('close', () => this.onClose(server));
    server.addEventListener('error', () => this.onClose(server));

    this.send(server, 'hello', { id });
    this.send(server, 'rooms:update', this.rooms);
    this.send(server, 'capacity:update', this.capacity);
    return new Response(null, { status: 101, webSocket: client });
  }

  onClose(ws) {
    const meta = this.sockets.get(ws);
    if (!meta) return;
    this.sockets.delete(ws);
    if (this.sockets.size === 0) this.stopLoop();
  }

  send(ws, type, data) {
    try { if (ws.readyState === 1) ws.send(JSON.stringify({ t: type, d: data })); } catch (_) { }
  }

  ack(ws, id, data) {
    if (id == null) return;
    try { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'ack', id, d: data })); } catch (_) { }
  }

  broadcast(type, data, filter) {
    for (const [ws, meta] of this.sockets) {
      if (filter && !filter(meta)) continue;
      this.send(ws, type, data);
    }
  }

  broadcastQueue() {
    const total = this.queue.length;
    const limit = this.capacity.limit | 0;
    const online = this.capacity.online | 0;
    const full = !!this.capacity.full;
    for (const [ws, meta] of this.sockets) {
      const idx = this.queue.findIndex((q) => q.sid === meta.sid && meta.sid);
      if (idx < 0) continue;
      this.send(ws, 'queue:update', {
        token: this.queue[idx].token,
        position: idx + 1, total,
        eta: Math.max(3, (idx + 1) * 12),
        online, limit, full
      });
    }
  }

  queueInfo(token, sid) {
    const idx = this.queue.findIndex((q) => (token && q.token === token) || (!token && sid && q.sid === sid));
    return { idx, item: idx >= 0 ? this.queue[idx] : null };
  }

  processQueue() {
    if (!this.queue.length) return;
    let guard = 0;
    while (this.queue.length && guard++ < 50) {
      const room = [...this.rooms].filter((r) => r.clients < r.max).sort((a, b) => a.clients - b.clients)[0];
      if (!room) break;
      if ((this.capacity.online | 0) >= (this.capacity.limit | 0)) break;
      const item = this.queue.shift();
      let target = null;
      for (const [ws, meta] of this.sockets) {
        if (meta.sid && meta.sid === item.sid) { target = ws; break; }
      }
      if (target) {
        this.send(target, 'queue:ready', { roomId: room.id, inst: 0, token: item.token });
      }
      // 记录虚拟占用，避免同一轮把所有人放进同一殿（真实人数由 RoomDO 校准）
      room.clients = (room.clients | 0) + 1;
    }
    this.persistQueue().catch(() => { });
  }

  onMessage(ws, meta, type, data, ackId) {
    const d = data || {};
    if (type === 'enter') {
      meta.roomId = safeText(d.roomId, 40);
      const room = this.rooms.find((r) => r.id === meta.roomId);
      if (room) meta.name = safeText(d.name, 8) || meta.name;
      return;
    }
    if (type === 'bless') {
      const roomId = safeText(d.roomId, 40);
      const targetId = safeText(d.targetId, 64);
      const label = safeText(d.label, 4);
      if (!roomId || !targetId || !BLESS.has(label) || meta.roomId !== roomId) {
        this.ack(ws, ackId, { ok: false, err: 'invalid' });
        return;
      }
      this.broadcast('bless', {
        targetId, label,
        from: safeText(d.from, 8) || meta.name || '同修',
        ts: Date.now()
      }, (m) => m.roomId === roomId);
      this.ack(ws, ackId, { ok: true });
      return;
    }
    if (type === 'room:pick') {
      const room = [...this.rooms].filter((r) => r.clients < r.max).sort((a, b) => a.clients - b.clients)[0];
      if (!room) this.ack(ws, ackId, { ok: false, full: true });
      else this.ack(ws, ackId, { ok: true, id: room.id, inst: 0 });
      return;
    }
    if (type === 'room:create') {
      this.registry('/create', { name: '新建佛堂' }).then(async (res) => {
        const out = await res.json();
        if (out.ok) {
          await this.load();
          this.broadcast('rooms:update', this.rooms);
          this.ack(ws, ackId, Object.assign({ ok: true, inst: 0 }, out.room));
        } else {
          this.ack(ws, ackId, { ok: false, err: 'full' });
        }
      }).catch(() => this.ack(ws, ackId, { ok: false }));
      return;
    }
    if (type === 'queue:join' || type === 'queue:resume') {
      const sid = safeText(d.sid, 40) || meta.sid;
      const token = safeText(d.token, 48) || ('q' + randomId(''));
      const found = this.queueInfo(token, sid);
      if (found.idx < 0) {
        this.queue.push({ token, sid, name: safeText(d.name, 8), at: Date.now() });
      }
      const info = this.queueInfo(token, sid);
      const room = [...this.rooms].filter((r) => r.clients < r.max).sort((a, b) => a.clients - b.clients)[0];
      const immediate = !this.capacity.full && !!room;
      this.ack(ws, ackId, {
        ok: true, token, ready: immediate,
        position: info.idx + 1, total: this.queue.length,
        eta: Math.max(3, (info.idx + 1) * 12)
      });
      if (immediate) {
        // 立即放行时从队列移除，避免重复占位
        this.queue = this.queue.filter((q) => q.token !== token);
        this.persistQueue().catch(() => { });
      } else {
        this.persistQueue().catch(() => { });
        this.broadcastQueue();
      }
      return;
    }
    if (type === 'queue:leave') {
      const token = safeText(d.token, 48);
      this.queue = this.queue.filter((q) => q.token !== token);
      this.persistQueue().catch(() => { });
      this.ack(ws, ackId, { ok: true });
      return;
    }
    if (type === 'offline:sync') {
      const roomId = safeText(d.roomId, 40) || meta.roomId;
      if (!roomId) return;
      this.broadcast('offline:sync', {
        sid: meta.sid || safeText(d.sid, 40),
        from: meta.name || '同修',
        knock: Number(d.knock) || 0,
        beads: Number(d.beads) || 0,
        incense: Number(d.incense) || 0,
        chant: Number(d.chant) || 0
      }, (m) => m.roomId === roomId);
      return;
    }
  }
}
