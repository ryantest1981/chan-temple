/* 共修接口冒烟：连灯 / 搬瓦 / 上香 / 奉茶 / 编辑删除 / 举报（Socket.io + REST） */
import fs from 'node:fs';
import { io } from 'socket.io-client';

const BASE = process.env.TEST_URL || 'http://127.0.0.1:2599';
const room = 'smoke-' + Date.now().toString(36);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

const socket = io(BASE, { transports: ['websocket'], timeout: 8000 });
const ackOn = (s, event, payload) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('timeout ' + event)), 8000);
  s.emit(event, payload, (res) => { clearTimeout(timer); resolve(res); });
});
const ack = (event, payload) => ackOn(socket, event, payload);
async function getJSON(url) {
  let last = null;
  for (let i = 0; i < 8; i++) {
    try {
      const res = await fetch(url);
      const text = await res.text();
      if (text) return JSON.parse(text);
      last = new Error('empty response ' + res.status);
    } catch (e) { last = e; }
    await wait(400);
  }
  throw last || new Error('getJSON failed');
}

try {
  await new Promise((resolve, reject) => {
    socket.on('connect', resolve);
    socket.on('connect_error', reject);
  });
  socket.emit('enter', { roomId: room });
  await wait(250);

  const l1 = await ack('lantern:add', { roomId: room, slot: 2, color: 'zhu', wish: '愿测试平安', from: '测试', authorId: 'u1' });
  assert(l1 && l1.ok, 'lantern add failed: ' + JSON.stringify(l1));
  assert(l1.state && l1.state.total === 1, 'lantern total != 1');

  await wait(2700);
  const dup = await ack('lantern:add', { roomId: room, slot: 2, color: 'jin', wish: '重复', from: '测试', authorId: 'u1' });
  assert(dup && dup.ok === false && dup.err === 'taken', 'lantern duplicate not rejected: ' + JSON.stringify(dup));

  const l2 = await ack('lantern:add', { roomId: room, slot: 3, color: 'jin', wish: '愿测试顺利', from: '测试', authorId: 'u1' });
  assert(l2 && l2.ok && l2.state.total === 2, 'second lantern add failed');
  await wait(1700);
  const editBad = await ack('lantern:edit', { roomId: room, itemId: l2.item.id, wish: '被改', color: 'bai', authorId: 'u2' });
  assert(editBad && editBad.ok === false && editBad.err === 'forbidden', 'edit by other author not rejected');
  await wait(1700);
  const editOk = await ack('lantern:edit', { roomId: room, itemId: l2.item.id, wish: '愿测试顺利更新', color: 'qing', authorId: 'u1' });
  assert(editOk && editOk.ok, 'edit by author failed');
  const delBad = await ack('lantern:delete', { roomId: room, itemId: l2.item.id, authorId: 'u2' });
  assert(delBad && delBad.ok === false && delBad.err === 'forbidden', 'delete by other author not rejected');
  const delOk = await ack('lantern:delete', { roomId: room, itemId: l2.item.id, authorId: 'u1' });
  assert(delOk && delOk.ok && delOk.state.total === 1, 'delete by author failed');
  await wait(800);
  const persisted = fs.readFileSync(process.env.COLLECTIVE_FILE || new URL('../data/collective.json', import.meta.url), 'utf8');
  assert(persisted.includes(room), 'collective persistence missing room');

  const t1 = await ack('tile:add', { roomId: room });
  assert(t1 && t1.ok && t1.state.count === 1, 'tile add failed: ' + JSON.stringify(t1));

  const i1 = await ack('incense:join', { roomId: room, from: '测试' });
  assert(i1 && i1.ok && i1.state && i1.state.mine, 'incense join failed: ' + JSON.stringify(i1));

  let teaReceived = null;
  socket.on('tea:receive', (m) => { teaReceived = m; });
  const tea = await ack('tea:give', { roomId: room, targetId: 'peer-x', from: '测试' });
  assert(tea && tea.ok, 'tea give failed: ' + JSON.stringify(tea));
  await wait(200);
  assert(teaReceived && teaReceived.targetId === 'peer-x', 'tea receive missing');

  await wait(1200);
  const rest = await getJSON(BASE + '/api/collective?room=' + encodeURIComponent(room));
  assert(rest.lantern.total === 1, 'REST lantern != 1');
  assert(rest.tile.count === 1, 'REST tile != 1');
  assert(rest.incense.size === 1, 'REST incense size != 1');

  /* 3 个不同访客举报后隐藏（同一访客不能单人隐藏） */
  const reporters = [];
  for (let i = 0; i < 3; i++) {
    const s = io(BASE, { transports: ['websocket'], timeout: 8000 });
    await new Promise((resolve, reject) => {
      s.on('connect', resolve);
      s.on('connect_error', reject);
    });
    s.emit('enter', { roomId: room });
    const rep = await ackOn(s, 'lantern:report', { roomId: room, itemId: l1.item.id });
    assert(rep && rep.ok, 'lantern report failed: ' + JSON.stringify(rep));
    reporters.push(s);
  }
  reporters.forEach((s) => s.disconnect());
  await wait(300);
  const after = await getJSON(BASE + '/api/collective?room=' + encodeURIComponent(room));
  assert(after.lantern.total === 0, 'reported lantern still visible');

  console.log('collective smoke OK', {
    room, lantern: rest.lantern.total, tile: rest.tile.count,
    incense: rest.incense.size, tea: tea.ok, reportHidden: after.lantern.total === 0
  });
} finally {
  socket.disconnect();
}
