/* =====================================================================
   禅意佛堂 · Colyseus 工作进程（实例池中的一个实例）
   ---------------------------------------------------------------------
   · 只承载 Colyseus 房间匹配与 WebSocket，不处理静态资源 / Socket.io
   · 通过 IPC 向网关上报房间统计；网关按房间归属代理 HTTP / WS
   · 由 index.mjs 自动扩缩容（启动 / 回收）
   ===================================================================== */
import http from 'node:http';
import pkg from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { TempleRoom, MAX_PLAYERS } from './TempleRoom.mjs';

const ID = Number(process.env.WORKER_ID || 0);
const PORT = Number(process.env.WORKER_PORT || (2700 + ID));

const httpServer = http.createServer((req, res) => {
  if (req.url === '/health' || req.url === '/ping') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, id: ID, pid: process.pid, uptime: Math.round(process.uptime()) }));
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('not found');
});
/* 传入 server：ws 自动接管 upgrade，并启用 Colyseus 心跳回收移动端断网连接 */
const transport = new WebSocketTransport({ server: httpServer });

const gameServer = new pkg.Server({ transport, greet: false });
gameServer.define('temple', TempleRoom);

await gameServer.listen(PORT);
if (process.send) process.send({ type: 'hello', id: ID, port: PORT, pid: process.pid });

let lastHash = '';
async function reportStats() {
  try {
    const list = await pkg.matchMaker.query({ name: 'temple' });
    const rooms = list.map((r) => ({
      id: r.roomId,
      name: (r.metadata && r.metadata.name) || '佛堂',
      key: (r.metadata && r.metadata.key) || '',
      clients: r.clients || 0,
      max: r.maxClients || MAX_PLAYERS
    }));
    const hash = JSON.stringify(rooms);
    if (hash === lastHash) return;
    lastHash = hash;
    if (process.send) {
      process.send({
        type: 'stats', id: ID, rooms,
        online: rooms.reduce((s, r) => s + r.clients, 0), at: Date.now()
      });
    }
  } catch (_) { }
}
await reportStats();
setInterval(reportStats, 1000);

/* 网关请求建房（队列放行 / 玩家新建佛堂） */
const pending = new Map();
process.on('message', async (m) => {
  if (!m || typeof m !== 'object') return;
  if (m.type === 'create') {
    try {
      const name = String(m.options?.name || '佛堂').slice(0, 10);
      const key = String(m.options?.key || ('c' + Date.now().toString(36))).slice(0, 24);
      const room = await pkg.matchMaker.createRoom('temple', { name, key });
      process.send && process.send({ type: 'created', reqId: m.reqId, ok: true, id: room.roomId, name, key });
      lastHash = ''; // 强制下一轮上报
      reportStats();
    } catch (e) {
      process.send && process.send({ type: 'created', reqId: m.reqId, ok: false, err: String(e && e.message || e).slice(0, 120) });
    }
  } else if (m.type === 'shutdown') {
    try { await gameServer.gracefullyShutdown(false); } catch (_) { }
    process.exit(0);
  }
});

process.on('uncaughtException', (e) => console.error('[worker ' + ID + '] uncaught:', e && (e.stack || e.message || e)));
process.on('unhandledRejection', (e) => console.error('[worker ' + ID + '] unhandledRejection:', e && (e.stack || e.message || e)));
process.on('SIGINT', async () => {
  try { await gameServer.gracefullyShutdown(false); } catch (_) { }
  process.exit(0);
});
process.on('SIGTERM', () => process.exit(0));
