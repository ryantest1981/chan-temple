/* RegistryDO —— 佛堂目录 / 在线人数 / 席位（全局单例）
 * 存储：Durable Object SQLite-backed storage（key = rooms）
 * 接口（内部 RPC，均返回 JSON）：
 *   GET  /rooms            房间列表（前端 rooms:update 数据源）
 *   GET  /capacity         在线 / 上限 / 是否满员
 *   POST /join  {id}       占用一个席位（满员返回 ok:false）
 *   POST /leave {id}       释放席位
 *   POST /sync  {id, clients} 以房间真实人数校准
 *   POST /create {name}    新建佛堂（受 MAX_ROOMS 限制）
 *   POST /ensure           初始化默认三殿
 */
import { json, readJson, safeText, randomId } from './util.js';

const DEFAULT_ROOMS = [
  { id: 'hall-main', name: '大雄宝殿', key: 'main', max: 100, clients: 0, inst: 0 },
  { id: 'hall-guanyin', name: '观音殿', key: 'guanyin', max: 100, clients: 0, inst: 0 },
  { id: 'hall-sutra', name: '藏经阁', key: 'sutra', max: 100, clients: 0, inst: 0 }
];

export class RegistryDO {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.rooms = [];
    this.ctx.blockConcurrencyWhile(async () => {
      const saved = await this.ctx.storage.get('rooms');
      this.rooms = Array.isArray(saved) && saved.length ? saved : DEFAULT_ROOMS.map((r) => ({ ...r }));
      if (!Array.isArray(saved) || !saved.length) await this.persist();
    });
  }

  async persist() {
    await this.ctx.storage.put('rooms', this.rooms);
  }

  capacity() {
    const online = this.rooms.reduce((s, r) => s + (r.clients | 0), 0);
    const limit = this.rooms.reduce((s, r) => s + (r.max | 0), 0);
    return {
      online, limit,
      full: online >= limit,
      rooms: this.rooms.length,
      maxRooms: Number(this.env.MAX_ROOMS || 100),
      updatedAt: Date.now()
    };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const p = url.pathname;
    try {
      if (p === '/rooms' && request.method === 'GET') {
        return json({ rooms: this.rooms, capacity: this.capacity() });
      }
      if (p === '/capacity') return json(this.capacity());
      if (p === '/ensure') {
        if (!this.rooms.length) {
          this.rooms = DEFAULT_ROOMS.map((r) => ({ ...r }));
          await this.persist();
        }
        return json({ ok: true, rooms: this.rooms.length });
      }
      if (p === '/join' && request.method === 'POST') {
        const { id } = await readJson(request);
        const room = this.rooms.find((r) => r.id === id);
        if (!room) return json({ ok: false, error: 'room not found' }, 404);
        if (room.clients >= room.max) return json({ ok: false, full: true, error: 'room full' }, 409);
        room.clients++;
        room.updatedAt = Date.now();
        await this.persist();
        return json({ ok: true, room });
      }
      if (p === '/leave' && request.method === 'POST') {
        const { id } = await readJson(request);
        const room = this.rooms.find((r) => r.id === id);
        if (room) {
          room.clients = Math.max(0, room.clients - 1);
          room.updatedAt = Date.now();
          await this.persist();
        }
        return json({ ok: true });
      }
      if (p === '/sync' && request.method === 'POST') {
        const { id, clients } = await readJson(request);
        const room = this.rooms.find((r) => r.id === id);
        if (room) {
          room.clients = Math.max(0, Math.min(room.max, Number(clients) || 0));
          room.updatedAt = Date.now();
          await this.persist();
        }
        return json({ ok: true });
      }
      if (p === '/create' && request.method === 'POST') {
        const { name } = await readJson(request);
        const maxRooms = Number(this.env.MAX_ROOMS || 100);
        if (this.rooms.length >= maxRooms) return json({ ok: false, error: '达到建殿上限' }, 429);
        const label = safeText(name, 10) || '新建佛堂';
        const room = {
          id: 'r-' + randomId(''),
          name: label, key: 'custom', max: 100, clients: 0, inst: 0,
          createdAt: Date.now(), updatedAt: Date.now()
        };
        this.rooms.push(room);
        await this.persist();
        return json({ ok: true, room });
      }
      return json({ ok: false, error: 'not found' }, 404);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e).slice(0, 120) }, 400);
    }
  }
}
