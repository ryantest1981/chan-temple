/* UGC 审核后台冒烟：鉴权 / 列表 / 隐藏 / 恢复 / 删除 */
import { io } from 'socket.io-client';

const BASE = process.env.TEST_URL || 'http://127.0.0.1:2674';
const TOKEN = process.env.ADMIN_TOKEN || 'test-admin';
const room = 'admin-' + Date.now().toString(36);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const headers = { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' };

const socket = io(BASE, { transports: ['websocket'], timeout: 8000 });
await new Promise((resolve, reject) => {
  socket.on('connect', resolve);
  socket.on('connect_error', reject);
});
socket.emit('enter', { roomId: room });
await wait(250);
const item = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('lantern add timeout')), 8000);
  socket.emit('lantern:add', { roomId: room, slot: 2, color: 'jin', wish: '审核测试', from: '测试', authorId: 'admin-u1' }, (res) => {
    clearTimeout(timer); resolve(res);
  });
});
assert(item && item.ok, 'lantern add failed');
const id = item.item.id;

const unauth = await fetch(`${BASE}/api/admin/ugc?room=${encodeURIComponent(room)}`);
assert(unauth.status === 401, 'unauthorized should be 401');

const list = await (await fetch(`${BASE}/api/admin/ugc?room=${encodeURIComponent(room)}`, { headers })).json();
assert(list.items && list.items.some((x) => x.id === id), 'admin list missing item');

const hide = await (await fetch(`${BASE}/api/admin/ugc/${id}/hide`, { method: 'POST', headers, body: JSON.stringify({ roomId: room, reason: 'smoke' }) })).json();
assert(hide.ok && hide.admin.items.find((x) => x.id === id).hidden === true, 'hide failed');

const restore = await (await fetch(`${BASE}/api/admin/ugc/${id}/restore`, { method: 'POST', headers, body: JSON.stringify({ roomId: room }) })).json();
assert(restore.ok && restore.admin.items.find((x) => x.id === id).hidden === false, 'restore failed');

const del = await (await fetch(`${BASE}/api/admin/ugc/${id}/delete`, { method: 'POST', headers, body: JSON.stringify({ roomId: room }) })).json();
assert(del.ok && !del.admin.items.some((x) => x.id === id), 'delete failed');

console.log(JSON.stringify({ ok: true, room, id, items: del.admin.items.length }, null, 2));
socket.disconnect();
