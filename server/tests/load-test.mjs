/* 本地负载压测：Colyseus 入殿 + 位置上报 + Socket.io 房间注册
 *
 * 用法：
 *   cd server
 *   CLIENTS=50 DURATION=10000 npm run test:load
 *
 * 环境变量：
 *   TEST_URL   网关地址，默认 http://127.0.0.1:2567
 *   CLIENTS    并发客户端数，默认 20
 *   DURATION   压测时长 ms，默认 8000
 *   SEND_HZ    位置上报频率，默认 8
 */
import { Client } from 'colyseus.js';
import { io } from 'socket.io-client';

const BASE = process.env.TEST_URL || 'http://127.0.0.1:2567';
const WS_BASE = BASE.replace(/^http/, 'ws');
const N = Math.max(1, Number(process.env.CLIENTS || 20));
const DURATION = Math.max(1000, Number(process.env.DURATION || 8000));
const SEND_HZ = Math.max(1, Number(process.env.SEND_HZ || 8));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function quantile(arr, q) {
  if (!arr.length) return 0;
  const a = [...arr].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(a.length * q))];
}

async function runClient(i) {
  const out = { joinMs: 0, sends: 0, errors: 0, roomId: '', socketOk: false };
  let room = null;
  let sock = null;
  try {
    const client = new Client(WS_BASE);
    const t0 = performance.now();
    room = await client.joinOrCreate('temple', {
      name: '压测' + i,
      look: i % 3,
      device: i % 3 === 0 ? 'mobile' : 'desktop'
    });
    out.joinMs = Math.round(performance.now() - t0);
    out.roomId = room.roomId;
    // 注册消息类型，避免 colyseus.js 打 “onMessage() not registered” 噪声
    for (const type of ['welcome', 'roster', 'snap', 'peer:add', 'peer:remove', 'peer:look', 'clasped', 'pong']) {
      room.onMessage(type, () => { });
    }

    sock = io(BASE, { transports: ['websocket'], timeout: 8000 });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('socket timeout')), 8000);
      sock.on('connect', () => { clearTimeout(timer); resolve(); });
      sock.on('connect_error', (e) => { clearTimeout(timer); reject(e); });
    });
    sock.emit('enter', { roomId: room.roomId });
    out.socketOk = true;

    const start = performance.now();
    const timer = setInterval(() => {
      try {
        const t = (performance.now() - start) / 1000;
        room.send('state', {
          x: Math.round((Math.sin(t + i) * 2) * 100) / 100,
          z: Math.round((Math.cos(t * .7 + i) * 2) * 100) / 100,
          yaw: Math.round(Math.sin(t) * 100) / 100,
          m: 1,
          a: 'walk'
        });
        out.sends++;
      } catch (_) { out.errors++; }
    }, Math.max(40, Math.round(1000 / SEND_HZ)));

    await sleep(DURATION);
    clearInterval(timer);
  } catch (e) {
    out.errors++;
  } finally {
    try { if (sock) sock.disconnect(); } catch (_) { }
    try { if (room) room.leave(); } catch (_) { }
  }
  return out;
}

const t0 = performance.now();
const results = await Promise.all(Array.from({ length: N }, (_, i) => runClient(i)));
const elapsed = Math.round(performance.now() - t0);
const joins = results.map((r) => r.joinMs).filter((n) => n > 0);
const errors = results.reduce((s, r) => s + r.errors, 0);
const sends = results.reduce((s, r) => s + r.sends, 0);
const rooms = new Set(results.map((r) => r.roomId).filter(Boolean));
const socketOk = results.filter((r) => r.socketOk).length;

const summary = {
  clients: N,
  durationMs: DURATION,
  elapsedMs: elapsed,
  socketOk,
  rooms: rooms.size,
  sends,
  errors,
  joinP50: quantile(joins, .5),
  joinP95: quantile(joins, .95),
  joinMax: joins.length ? Math.max(...joins) : 0
};
console.log(JSON.stringify(summary, null, 2));

if (errors > Math.max(1, Math.floor(N * .02))) {
  console.error('load test failed: too many errors');
  process.exit(1);
}
if (socketOk < N) {
  console.error('load test failed: socket registration incomplete');
  process.exit(1);
}
console.log('load test OK');
