/* RoomDO —— 单殿权威房间（Cloudflare Durable Object）
 * ---------------------------------------------------------------------
 * · WebSocket 直连，JSON 协议与页面 do-transport.js 对齐
 * · 100 人/殿；手机 160ms / 9.5m / 12 人，桌面 100ms / 13.5m / 24 人
 * · 服务端限速 + 位移限幅，防瞬移；兴趣过滤只下发视野内玩家
 * · 房间有活跃 WebSocket 时用 100ms 定时器广播快照（无连接即停）
 * · 占用人数通过 RegistryDO 汇总，供房间列表 / 排队使用
 */
import { json, num, safeText, clampInt } from './util.js';

const ACTS = new Set(['idle', 'walk', 'bow', 'sit', 'knock', 'clasp', 'incense', 'beads', 'chant', 'bell', 'sutra', 'tea', 'circle']);
const ACT_CODE = { idle: 0, walk: 1, bow: 2, sit: 3, knock: 4, clasp: 5, incense: 6, beads: 7, chant: 8, bell: 9, sutra: 10, tea: 11, circle: 12 };
const AREA_IDS = ['hall', 'zen', 'court', 'out', 'pagoda'];
const AREA_BOUNDS = {
  hall: { x0: -8.1, x1: 8.1, z0: -7.4, z1: 7.4 },
  zen: { x0: -7.3, x1: 7.3, z0: -7.3, z1: 7.3 },
  court: { x0: -10.5, x1: 10.5, z0: -10.5, z1: 10.5 },
  out: { x0: -23.3, x1: 23.3, z0: -17.7, z1: 28.0 },
  pagoda: { x0: -11.5, x1: 11.5, z0: -11.5, z1: 11.5 }
};
const AREA_RADIUS = { hall: 15, zen: 12, court: 22, out: 32, pagoda: 21 };
const HALL_SCALE = 1.45;
const SPAWNS = [
  { x: -3.9, z: 3.4 }, { x: 3.9, z: 3.4 }, { x: -4.5, z: .5 }, { x: 4.5, z: .5 },
  { x: -3.2, z: -.5 }, { x: 3.2, z: -.5 }, { x: -.9, z: 2.6 }, { x: .9, z: 2.6 },
  { x: -2.4, z: 4.2 }, { x: 2.4, z: 4.2 }
].map((s) => ({ x: s.x * HALL_SCALE, z: s.z * HALL_SCALE }));

export class RoomDO {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.players = new Map();
    this.sockets = new Set();
    this.seq = 0;
    this.spawnIdx = 0;
    this.timer = null;
    this.roomId = '';
    this.label = '佛堂';
    this.max = Number(env.ROOM_CAPACITY || 100);
  }

  registry(path, body) {
    const stub = this.env.REGISTRY.get(this.env.REGISTRY.idFromName('global'));
    return stub.fetch('https://registry' + path, body == null ? undefined : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  }

  startLoop() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      try { this.tick(); } catch (_) { }
    }, 100);
  }

  stopLoop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/stats') {
      return json({
        roomId: this.roomId, players: this.players.size, sockets: this.sockets.size,
        max: this.max, label: this.label
      });
    }
    if (url.pathname === '/seed' && request.method === 'POST') {
      const b = await request.json().catch(() => ({}));
      this.roomId = safeText(b.id, 40) || this.roomId;
      this.label = safeText(b.name, 10) || this.label;
      return json({ ok: true });
    }
    if ((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') {
      return json({ ok: false, error: 'websocket required' }, 426);
    }

    this.roomId = decodeURIComponent(url.pathname.split('/').pop() || 'room');
    const q = url.searchParams;
    // 房间名从 Registry 懒加载；welcome 等它完成后再发，避免显示成「佛堂」
    if (!this.labelPromise) {
      this.labelPromise = this.registry('/rooms')
        .then((r) => r.json())
        .then((d) => {
          const found = (d.rooms || []).find((r) => r.id === this.roomId);
          if (found && found.name) this.label = found.name;
          if (found && found.max) this.max = found.max;
        })
        .catch(() => { });
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();

    if (this.players.size >= this.max) {
      try { server.send(JSON.stringify({ t: 'room:full', d: { roomId: this.roomId } })); } catch (_) { }
      try { server.close(1013, 'room full'); } catch (_) { }
      return new Response(null, { status: 101, webSocket: client });
    }

    const id = crypto.randomUUID();
    const spawn = SPAWNS[this.spawnIdx++ % SPAWNS.length];
    const p = {
      id,
      ws: server,
      name: safeText(q.get('name'), 8) || '同修',
      look: clampInt(q.get('look'), 0, 2, 0),
      device: q.get('device') === 'mobile' ? 'mobile' : 'desktop',
      sid: safeText(q.get('sid'), 40),
      x: spawn.x, z: spawn.z, yaw: 0, area: 'hall',
      act: 'idle', moving: 0, actHold: '', actUntil: 0, actAt: 0,
      lastMsg: 0, lastSnap: 0, lastEmpty: 0, stepAt: 0,
      ready: false
    };
    this.players.set(id, p);
    this.sockets.add(server);
    this.startLoop();
    this.registry('/sync', { id: this.roomId, clients: this.players.size }).catch(() => { });
    this.broadcast('peer:add', { id, name: p.name, look: p.look }, id);

    server.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ''); } catch (_) { return; }
      if (!msg || typeof msg.t !== 'string') return;
      this.onMessage(p, msg.t, msg.d);
    });
    server.addEventListener('close', () => this.onClose(p));
    server.addEventListener('error', () => this.onClose(p));

    return new Response(null, { status: 101, webSocket: client });
  }

  onClose(p) {
    if (!this.players.has(p.id)) return;
    this.players.delete(p.id);
    this.sockets.delete(p.ws);
    this.broadcast('peer:remove', { id: p.id });
    this.registry('/sync', { id: this.roomId, clients: this.players.size }).catch(() => { });
    if (this.players.size === 0) {
      this.stopLoop();
      this.spawnIdx = 0;
    }
  }

  send(p, type, data) {
    try {
      if (p.ws.readyState === 1) p.ws.send(JSON.stringify({ t: type, d: data }));
    } catch (_) { }
  }

  broadcast(type, data, exceptId) {
    for (const p of this.players.values()) {
      if (p.id === exceptId) continue;
      this.send(p, type, data);
    }
  }

  onMessage(p, type, data) {
    if (type === 'ready') {
      p.ready = true;
      const sendWelcome = () => {
        this.send(p, 'welcome', {
          id: p.id, roomId: this.roomId, name: this.label, max: this.max,
          spawn: { x: p.x, z: p.z }, device: p.device
        });
        this.send(p, 'roster', [...this.players.values()].map((q) => ({ id: q.id, name: q.name, look: q.look })));
      };
      if (this.labelPromise) this.labelPromise.then(sendWelcome).catch(sendWelcome);
      else sendWelcome();
      return;
    }
    if (type === 'ping') { this.send(p, 'pong', data); return; }
    if (type === 'state') { this.onState(p, data); return; }
    if (type === 'clasp') { this.onClasp(p, data); return; }
  }

  onState(p, msg) {
    const now = Date.now();
    if (now - p.lastMsg < 40) return; // ≤25Hz
    p.lastMsg = now;

    const area = AREA_IDS.includes(msg && msg.ar) ? msg.ar : p.area;
    const changed = area !== p.area;
    if (changed) p.area = area;
    const b = AREA_BOUNDS[area] || AREA_BOUNDS.hall;
    const nx = num(msg && msg.x, b.x0, b.x1, p.x);
    const nz = num(msg && msg.z, b.z0, b.z1, p.z);
    const dtSec = Math.max(0.016, Math.min(2, (now - (p.stepAt || now - 50)) / 1000));
    const maxStep = 0.25 + dtSec * 3.2;
    if (changed || Math.hypot(nx - p.x, nz - p.z) <= maxStep) { p.x = nx; p.z = nz; }
    p.stepAt = now;

    p.yaw = num(msg && msg.yaw, -Math.PI * 4, Math.PI * 4, p.yaw);
    p.moving = msg && msg.m ? 1 : 0;

    if (msg && msg.lk != null) {
      const lk = clampInt(msg.lk, 0, 2, p.look);
      if (lk !== p.look) {
        p.look = lk;
        this.broadcast('peer:look', { id: p.id, look: lk }, p.id);
      }
    }

    const act = ACTS.has(msg && msg.a) ? msg.a : 'idle';
    if (act !== p.act) {
      p.act = act;
      p.actAt = now;
      if (act === 'knock' || act === 'bell') {
        for (const q of this.players.values()) {
          if (q.id === p.id || q.area !== p.area) continue;
          if (Math.hypot(q.x - p.x, q.z - p.z) > 6.5) continue;
          this.send(q, 'peer:act', { id: p.id, act });
        }
      }
      if (act === 'clasp') { p.actHold = 'clasp'; p.actUntil = now + 1300; }
      else if (act === 'incense') { p.actHold = 'incense'; p.actUntil = now + 1600; }
      else if (act === 'knock') { p.actHold = 'knock'; p.actUntil = now + 520; }
      else if (act === 'beads') { p.actHold = 'beads'; p.actUntil = now + 640; }
      else { p.actHold = ''; p.actUntil = 0; }
    }
  }

  onClasp(p, msg) {
    if (!msg || typeof msg.target !== 'string') return;
    const target = msg.target.slice(0, 64);
    if (!target || target === p.id) return;
    p.actHold = 'clasp';
    p.actUntil = Date.now() + 1300;
    const tc = this.players.get(target);
    if (tc) this.send(tc, 'clasped', { from: p.id, fromName: p.name });
  }

  tick() {
    const now = Date.now();
    if (this.players.size === 0) { this.stopLoop(); return; }
    for (const p of this.players.values()) {
      const mobile = p.device === 'mobile';
      const interval = mobile ? 160 : 100;
      if (now - p.lastSnap < interval) continue;

      const radius = AREA_RADIUS[p.area] || 15;
      const cap = mobile ? 16 : 32;
      const near = [];
      for (const q of this.players.values()) {
        if (q.id === p.id) continue;
        if (q.area !== p.area) continue;
        const dx = q.x - p.x, dz = q.z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > radius * radius) continue;
        const act = (now < q.actUntil && q.actHold) ? q.actHold : q.act;
        near.push({
          d: d2,
          e: [q.id, Math.round(q.x * 100) / 100, Math.round(q.z * 100) / 100,
            Math.round(q.yaw * 100) / 100, ACT_CODE[act] || 0, q.moving, AREA_IDS.indexOf(q.area),
            Math.min(60000, Math.max(0, now - (q.actAt || now)))]
        });
      }
      near.sort((a, b) => a.d - b.d);
      if (near.length > cap) near.length = cap;
      if (near.length === 0 && now - p.lastEmpty < 1200) continue;
      p.lastSnap = now;
      p.lastEmpty = near.length === 0 ? now : 0;
      this.send(p, 'snap', { t: ++this.seq, n: near.length, p: near.map((x) => x.e) });
    }
  }
}

