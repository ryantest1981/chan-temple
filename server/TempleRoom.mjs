/* =====================================================================
   TempleRoom —— 佛堂房间（Colyseus 权威房间）
   ---------------------------------------------------------------------
   · 每殿上限 100 人；状态以「快照 + 兴趣半径」按客户端频率下发，
     只同步视野内玩家，移动端 160ms / 9.5m / 12 人，桌面 100ms / 13.5m / 24 人
   · 动作：idle / walk / bow / sit / knock / clasp(合掌) / incense(上香)
   ===================================================================== */
import colyseusPkg from 'colyseus';
import { Schema, defineTypes } from '@colyseus/schema';
const { Room } = colyseusPkg;

export const MAX_PLAYERS = 100;
const ACTS = ['idle', 'walk', 'bow', 'sit', 'knock', 'clasp', 'incense', 'beads', 'chant', 'bell', 'sutra', 'tea', 'circle'];
const ACT_CODE = { idle: 0, walk: 1, bow: 2, sit: 3, knock: 4, clasp: 5, incense: 6, beads: 7, chant: 8, bell: 9, sutra: 10, tea: 11, circle: 12 };
const AREA_IDS = ['hall', 'zen', 'court', 'out', 'pagoda'];
const AREA_CODE = { hall: 0, zen: 1, court: 2, out: 3, pagoda: 4 };
// 场景放大后的兴趣半径（米）：与客户端 AREA_SCALE 对应
const AREA_RADIUS = { hall: 15, zen: 12, court: 22, out: 32, pagoda: 21 };
const HALL_SCALE = 1.45;
const SPAWNS = [
  { x: -3.9, z: 3.4 }, { x: 3.9, z: 3.4 }, { x: -4.5, z: .5 }, { x: 4.5, z: .5 },
  { x: -3.2, z: -.5 }, { x: 3.2, z: -.5 }, { x: -.9, z: 2.6 }, { x: .9, z: 2.6 },
  { x: -2.4, z: 4.2 }, { x: 2.4, z: 4.2 }
].map((s) => ({ x: s.x * HALL_SCALE, z: s.z * HALL_SCALE }));

class TempleState extends Schema { }
defineTypes(TempleState, {
  roomName: 'string',
  roomKey: 'string',
  occupancy: 'number',
  maxPlayers: 'number'
});

function safeText(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f<>"'`\\]/g, '').slice(0, max).trim();
}
function num(v, min, max, dft) {
  const n = typeof v === 'number' ? v : parseFloat(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dft;
}

export class TempleRoom extends Room {
  onCreate(options) {
    this.maxClients = MAX_PLAYERS;
    this.autoDispose = false; // 空殿保留，供房间列表与切换
    this.emptyTimer = null;   // 空殿 5 分钟后回收，避免长期占用 worker
    this.setPatchRate(250); // 状态(占用人数)低频广播；玩家同步走自定义快照
    this.roomLabel = safeText(options?.name, 10) || '佛堂';
    this.roomKey = safeText(options?.key, 24) || 'room';
    this.players = new Map();   // sessionId -> player
    this.seq = 0;
    this.spawnIdx = 0;

    const st = new TempleState();
    st.roomName = this.roomLabel;
    st.roomKey = this.roomKey;
    st.maxPlayers = MAX_PLAYERS;
    st.occupancy = 0;
    this.setState(st);
    this.setMetadata({ name: this.roomLabel, key: this.roomKey, max: MAX_PLAYERS });

    this.onMessage('ready', (client) => this.sendWelcome(client)); // 客户端注册好监听后再领欢迎包
    this.onMessage('state', (client, msg) => this.onStateMsg(client, msg));
    this.onMessage('clasp', (client, msg) => this.onClasp(client, msg));
    this.onMessage('ping', (client, t) => client.send('pong', t));
    this.setSimulationInterval(() => this.broadcastSnapshots(), 60);
  }

  onJoin(client, options) {
    if (this.emptyTimer) {
      try { this.clock.clearTimeout(this.emptyTimer); } catch (_) { }
      this.emptyTimer = null;
    }
    const spawn = SPAWNS[this.spawnIdx++ % SPAWNS.length];
    const p = {
      id: client.sessionId,
      name: safeText(options?.name, 8) || '同修',
      look: Math.min(2, Math.max(0, (options?.look | 0) || 0)),
      device: options?.device === 'mobile' ? 'mobile' : 'desktop',
      x: num(spawn.x, -30, 30, 0), z: num(spawn.z, -30, 30, 2), yaw: 0, area: 'hall',
      act: 'idle', moving: 0, actHold: '', actUntil: 0, actAt: 0,
      lastMsg: 0, lastSnap: 0, lastEmpty: 0, stepAt: 0
    };
    this.players.set(p.id, p);
    this.state.occupancy = this.players.size;
    this.setMetadata({ name: this.roomLabel, key: this.roomKey, max: MAX_PLAYERS });

    for (const c of this.clients) {
      if (c !== client) c.send('peer:add', { id: p.id, name: p.name, look: p.look });
    }
    console.log(`[room 「${this.roomLabel}」] ${p.name} 进入 (${this.players.size}/${MAX_PLAYERS})`);
  }

  /* 客户端注册好监听后调用 → 下发欢迎信息与在场名单 */
  sendWelcome(client) {
    const p = this.players.get(client.sessionId);
    if (!p) return;
    client.send('welcome', {
      id: p.id, roomId: this.roomId, name: this.roomLabel, max: MAX_PLAYERS,
      spawn: { x: p.x, z: p.z }, device: p.device
    });
    client.send('roster', [...this.players.values()].map((q) => ({ id: q.id, name: q.name, look: q.look })));
  }

  onLeave(client) {
    const p = this.players.get(client.sessionId);
    if (!p) return;
    this.players.delete(p.id);
    this.broadcast('peer:remove', { id: p.id });
    this.state.occupancy = this.players.size;
    console.log(`[room 「${this.roomLabel}」] ${p.name} 离开 (${this.players.size}/${MAX_PLAYERS})`);
    if (this.players.size === 0 && !this.emptyTimer) {
      this.emptyTimer = this.clock.setTimeout(() => {
        this.emptyTimer = null;
        if (this.players.size !== 0) return;
        console.log(`[room] 空殿 5 分钟，回收 ${this.roomId} 「${this.roomLabel}」`);
        try { this.disconnect(); } catch (_) { }
      }, 5 * 60 * 1000);
    }
  }

  onDispose() {
    if (this.emptyTimer) {
      try { this.clock.clearTimeout(this.emptyTimer); } catch (_) { }
      this.emptyTimer = null;
    }
    console.log(`[room] 已解散 ${this.roomId} 「${this.roomLabel}」`);
  }

  /* 玩家上报：位置 / 朝向 / 动作（≤25Hz，防瞬移） */
  onStateMsg(client, msg) {
    const p = this.players.get(client.sessionId);
    if (!p) return;
    const now = Date.now();
    if (now - p.lastMsg < 40) return;
    p.lastMsg = now;

    const nx = num(msg?.x, -30, 30, p.x), nz = num(msg?.z, -30, 30, p.z);
    const dtSec = Math.max(0.016, Math.min(2, (now - (p.stepAt || now - 50)) / 1000));
    const maxStep = .25 + dtSec * 3.2; // 允许短暂补帧，杜绝瞬移
    if (Math.hypot(nx - p.x, nz - p.z) <= maxStep) { p.x = nx; p.z = nz; }
    p.stepAt = now;

    p.yaw = num(msg?.yaw, -Math.PI * 4, Math.PI * 4, p.yaw);
    p.moving = msg?.m ? 1 : 0;

    if (msg?.lk != null) { // 形象切换广播
      const lk = Math.min(2, Math.max(0, msg.lk | 0));
      if (lk !== p.look) {
        p.look = lk;
        for (const c of this.clients) c.send('peer:look', { id: p.id, look: lk });
      }
    }

    if (typeof msg?.ar === 'string' && AREA_CODE[msg.ar] != null) p.area = msg.ar;
    const act = ACTS.includes(msg?.a) ? msg.a : 'idle';
    if (act !== p.act) {
      p.act = act;
      p.actAt = now;
      if (act === 'knock' || act === 'bell') {
        for (const q of this.players.values()) {
          if (q.id === p.id || q.area !== p.area) continue;
          if (Math.hypot(q.x - p.x, q.z - p.z) > 6.5) continue;
          const qc = this.clients.find((c) => c.sessionId === q.id);
          if (qc) qc.send('peer:act', { id: p.id, act });
        }
      }
      if (act === 'clasp') { p.actHold = 'clasp'; p.actUntil = now + 1300; }
      else if (act === 'incense') { p.actHold = 'incense'; p.actUntil = now + 1600; }
      else if (act === 'knock') { p.actHold = 'knock'; p.actUntil = now + 520; }
      else if (act === 'beads') { p.actHold = 'beads'; p.actUntil = now + 640; }
      else if (act === 'chant') { p.actHold = ''; p.actUntil = 0; }
      else { p.actHold = ''; p.actUntil = 0; }
    }
  }

  /* 合掌致意：点对点送达目标，发起者动作由快照同步 */
  onClasp(client, msg) {
    const p = this.players.get(client.sessionId);
    if (!p || typeof msg?.target !== 'string') return;
    const target = msg.target.slice(0, 64);
    if (!target || target === p.id) return;
    p.actHold = 'clasp';
    p.actUntil = Date.now() + 1300;
    const tc = this.clients.find((c) => c.sessionId === target);
    if (tc) tc.send('clasped', { from: p.id, fromName: p.name });
  }

  /* 兴趣快照：只发视野内玩家，按设备限频限流 */
  broadcastSnapshots() {
    const now = Date.now();
    for (const client of this.clients) {
      const p = this.players.get(client.sessionId);
      if (!p) continue;
      const mobile = p.device === 'mobile';
      const interval = mobile ? 160 : 100;
      if (now - p.lastSnap < interval) continue;

      const radius = AREA_RADIUS[p.area] || 15;
      const cap = mobile ? 16 : 32;
      const near = [];
      for (const q of this.players.values()) {
        if (q.id === p.id) continue;
        const dx = q.x - p.x, dz = q.z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > radius * radius) continue;
        const act = (now < q.actUntil && q.actHold) ? q.actHold : q.act;
        near.push({
          d: d2,
          e: [q.id,
            Math.round(q.x * 100) / 100, Math.round(q.z * 100) / 100,
            Math.round(q.yaw * 100) / 100, ACT_CODE[act] || 0, q.moving, AREA_CODE[q.area] || 0,
            Math.min(60000, Math.max(0, now - (q.actAt || now)))]
        });
      }
      near.sort((a, b) => a.d - b.d);
      if (near.length > cap) near.length = cap;
      if (near.length === 0 && now - p.lastEmpty < 1200) continue; // 附近无人时限频
      p.lastSnap = now;
      p.lastEmpty = near.length === 0 ? now : 0;
      client.send('snap', { t: ++this.seq, n: near.length, p: near.map((x) => x.e) });
    }
  }
}
