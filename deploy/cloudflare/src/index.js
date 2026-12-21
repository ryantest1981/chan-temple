/* =====================================================================
   禅意佛堂 · Cloudflare Worker 入口（API + WebSocket + 支付回调）
   ---------------------------------------------------------------------
   路由：
     GET  /health                     健康检查
     GET  /api/config                 边缘节点 / 区域 / 房间摘要
     GET  /api/instances              客户端 RTT 探测列表
     GET  /inst/:id/ping              边缘探测
     GET  /api/capacity               在线 / 席位 / 队列
     GET  /api/rooms                  房间列表
     POST /api/metrics                性能上报
     GET  /api/metrics/summary        性能汇总
     POST /api/track                  产品埋点（批量）
     WS   /ws/room/:id                殿内实时同步 → RoomDO
     WS   /ws/lobby                   房间列表 / 祝福 / 排队 → LobbyDO
   ===================================================================== */
import { json, corsHeaders, handleOptions, readJson, safeText, clampInt, pickRoomHint, randomId } from './util.js';

export { RoomDO } from './room.js';
export { RegistryDO } from './registry.js';
export { LobbyDO } from './lobby.js';
export { AnalyticsDO } from './analytics.js';

function registry(env) {
  return env.REGISTRY.get(env.REGISTRY.idFromName('global'));
}
function analytics(env) {
  return env.ANALYTICS.get(env.ANALYTICS.idFromName('global'));
}
function lobby(env) {
  return env.LOBBY.get(env.LOBBY.idFromName('global'));
}
function room(env, id, cf) {
  return env.ROOMS.get(env.ROOMS.idFromName(id), { locationHint: pickRoomHint(cf) });
}
let registryEnsured = false;
async function ensureRegistry(env) {
  if (registryEnsured) return;
  try {
    await registry(env).fetch('https://registry/ensure');
    registryEnsured = true;
  } catch (_) { }
}
async function registryJson(env, path) {
  await ensureRegistry(env);
  const res = await registry(env).fetch('https://registry' + path);
  return res.json();
}

async function writeMetricD1(env, ctx, request, m) {
  if (!env.DB) return;
  const cf = request.cf || {};
  ctx.waitUntil(env.DB.prepare(
    'INSERT INTO metrics (ts, sid, device, webgl, quality, load_ms, fps, fps_min, crash, online, errors, country, colo) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(
    Date.now(), safeText(m.sid, 48), safeText(m.device, 12), clampInt(m.webgl, 1, 2, 2),
    safeText(m.quality, 8), clampInt(m.load, 0, 120000, 0), clampInt(m.fps, 0, 240, 0),
    clampInt(m.fpsMin, 0, 240, 0), m.crash ? 1 : 0, m.online ? 1 : 0,
    JSON.stringify(Array.isArray(m.errors) ? m.errors.slice(0, 3) : []).slice(0, 500),
    cf.country || '', cf.colo || ''
  ).run().catch(() => { }));
}

async function writeTrackD1(env, ctx, request, t) {
  if (!env.DB) return;
  const cf = request.cf || {};
  const sid = safeText(t.sid, 48);
  const events = Array.isArray(t.events) ? t.events.slice(0, 50) : [];
  const stmts = events.map((ev) => env.DB.prepare(
    'INSERT INTO events (ts, sid, name, props, device, room_id, country, colo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(
    Number(ev && ev.ts) || Date.now(), sid,
    safeText(ev && ev.name, 40) || 'unknown',
    JSON.stringify(ev && ev.props || {}).slice(0, 1000),
    safeText(t.device, 12), safeText(t.room, 40), cf.country || '', cf.colo || ''
  ));
  const dwell = clampInt(t.dwell, 0, 86400000, 0);
  const interaction = clampInt(t.interactions, 0, 100000, 0);
  stmts.push(env.DB.prepare(
    'INSERT INTO sessions (sid, first_seen, last_seen, device, interactions, dwell_ms, exit, country, colo) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ' +
    'ON CONFLICT(sid) DO UPDATE SET last_seen = excluded.last_seen, device = excluded.device, ' +
    'interactions = sessions.interactions + excluded.interactions, ' +
    'dwell_ms = MAX(sessions.dwell_ms, excluded.dwell_ms), exit = excluded.exit'
  ).bind(sid, Date.now(), Date.now(), safeText(t.device, 12), interaction, dwell, t.exit ? 1 : 0, cf.country || '', cf.colo || ''));
  if (stmts.length) ctx.waitUntil(env.DB.batch(stmts).catch(() => { }));
}

async function handleApi(request, env, ctx, url) {
  const p = url.pathname;

  if (p === '/health') {
    const cap = await registryJson(env, '/capacity').catch(() => ({}));
    return json({ ok: true, service: 'chan-temple-do', online: cap.online || 0, rooms: cap.rooms || 0, version: env.BUILD_VERSION || 'dev' });
  }

  if (p === '/api/config') {
    const cf = request.cf || {};
    return json({
      ok: true,
      colo: cf.colo || '', country: cf.country || '', continent: cf.continent || '',
      hint: pickRoomHint(cf), serverTime: Date.now(),
      features: { do: true, analytics: true }
    });
  }

  if (p === '/api/instances') {
    const cf = request.cf || {};
    return json([{ id: cf.colo || 'auto', region: cf.continent || 'AS', colo: cf.colo || '', rtt: 0 }]);
  }

  if (p.startsWith('/inst/') && p.endsWith('/ping')) {
    const id = p.split('/')[2] || '';
    return json({ ok: true, id, t: Date.now(), colo: (request.cf && request.cf.colo) || '' });
  }

  if (p === '/api/capacity') {
    const cap = await registryJson(env, '/capacity');
    return json(cap);
  }

  if (p === '/api/rooms') {
    const data = await registryJson(env, '/rooms');
    return json(Array.isArray(data.rooms) ? data.rooms.map((r) => ({
      id: r.id, name: r.name, key: r.key, clients: r.clients, max: r.max, inst: r.inst || 0
    })) : []);
  }

  if (p === '/api/metrics' && request.method === 'POST') {
    const m = await readJson(request);
    const a = analytics(env);
    const res = await a.fetch('https://analytics/metric', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m)
    });
    writeMetricD1(env, ctx, request, m);
    return new Response(res.body, { status: res.status, headers: res.headers });
  }

  if (p === '/api/track' && request.method === 'POST') {
    const t = await readJson(request, 64 * 1024);
    const a = analytics(env);
    const res = await a.fetch('https://analytics/track', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(t)
    });
    writeTrackD1(env, ctx, request, t);
    return new Response(res.body, { status: res.status, headers: res.headers });
  }

  if (p === '/api/metrics/summary') {
    const [res, cap] = await Promise.all([
      analytics(env).fetch('https://analytics/summary'),
      registryJson(env, '/capacity').catch(() => ({}))
    ]);
    const s = await res.json();
    s.online = cap.online || 0;
    s.limit = cap.limit || 0;
    s.rooms = cap.rooms || 0;
    return json(s);
  }

  if (p === '/metrics') {
    const [res, cap] = await Promise.all([
      analytics(env).fetch('https://analytics/summary'),
      registryJson(env, '/capacity').catch(() => ({}))
    ]);
    const s = await res.json();
    const dev = s.byDevice || {};
    const lines = [
      '# HELP chan_online_current 当前在线人数',
      '# TYPE chan_online_current gauge',
      'chan_online_current ' + (cap.online || 0),
      '# HELP chan_rooms_current 当前房间数',
      '# TYPE chan_rooms_current gauge',
      'chan_rooms_current ' + (cap.rooms || 0),
      '# HELP chan_rooms_max 房间上限',
      '# TYPE chan_rooms_max gauge',
      'chan_rooms_max ' + (cap.maxRooms || 0),
      '# HELP chan_capacity_limit 席位上限',
      '# TYPE chan_capacity_limit gauge',
      'chan_capacity_limit ' + (cap.limit || 0),
      '# HELP chan_sessions_total 会话数',
      '# TYPE chan_sessions_total gauge',
      'chan_sessions_total ' + (s.sessions || 0),
      '# HELP chan_crash_rate 崩溃率',
      '# TYPE chan_crash_rate gauge',
      'chan_crash_rate ' + (s.crashRate || 0),
      '# HELP chan_fps_p50 帧率 P50',
      '# TYPE chan_fps_p50 gauge',
      'chan_fps_p50 ' + (s.fpsP50 || 0),
      '# HELP chan_fps_p95 帧率 P95',
      '# TYPE chan_fps_p95 gauge',
      'chan_fps_p95 ' + (s.fpsP95 || 0),
      '# HELP chan_load_p50_ms 首屏 P50（毫秒）',
      '# TYPE chan_load_p50_ms gauge',
      'chan_load_p50_ms ' + (s.loadP50 || 0),
      '# HELP chan_load_p95_ms 首屏 P95（毫秒）',
      '# TYPE chan_load_p95_ms gauge',
      'chan_load_p95_ms ' + (s.loadP95 || 0),
      '# HELP chan_sessions_by_device 按设备会话数',
      '# TYPE chan_sessions_by_device gauge',
      'chan_sessions_by_device{device="mobile"} ' + (dev.mobile || 0),
      'chan_sessions_by_device{device="tablet"} ' + (dev.tablet || 0),
      'chan_sessions_by_device{device="desktop"} ' + (dev.desktop || 0),
      ''
    ];
    return new Response(lines.join('\n'), {
      headers: { 'content-type': 'text/plain; version=0.0.4; charset=utf-8', 'cache-control': 'no-store' }
    });
  }

  if (p === '/api/admin/stats' && request.method === 'GET') {
    if (!env.ADMIN_TOKEN || request.headers.get('Authorization') !== 'Bearer ' + env.ADMIN_TOKEN) {
      return json({ ok: false, error: 'unauthorized' }, 401);
    }
    const [summary, cap] = await Promise.all([
      analytics(env).fetch('https://analytics/summary').then((r) => r.json()),
      registryJson(env, '/capacity')
    ]);
    return json({ ok: true, summary, capacity: cap });
  }

  return json({ ok: false, error: 'not found' }, 404);
}

async function dailyRollup(env) {
  if (!env.DB) return;
  const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const s = await env.DB.prepare(
    'SELECT COUNT(*) AS sessions, COALESCE(SUM(interactions),0) AS interactions, ' +
    'COALESCE(AVG(dwell_ms),0) AS avg_dwell FROM sessions ' +
    "WHERE date(last_seen/1000,'unixepoch') = ?"
  ).bind(day).first();
  const d = await env.DB.prepare(
    "SELECT COALESCE(SUM(amount_cents),0) AS cents FROM donations WHERE date(paid_at/1000,'unixepoch') = ?"
  ).bind(day).first();
  await env.DB.prepare(
    'INSERT INTO daily_stats (day, sessions, online_peak, interactions, avg_dwell_ms, donations_cents, updated_at) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?) ' +
    'ON CONFLICT(day) DO UPDATE SET sessions = excluded.sessions, interactions = excluded.interactions, ' +
    'avg_dwell_ms = excluded.avg_dwell_ms, donations_cents = excluded.donations_cents, updated_at = excluded.updated_at'
  ).bind(
    day, (s && s.sessions) | 0, 0, (s && s.interactions) | 0,
    Math.round((s && s.avg_dwell) || 0), (d && d.cents) | 0, Date.now()
  ).run();
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      try { await analytics(env).fetch('https://analytics/flush'); } catch (_) { }
      try { await dailyRollup(env); } catch (_) { }
    })());
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const p = url.pathname;

    // WebSocket 路由（不套 CORS 头）
    if (p.startsWith('/ws/room/')) {
      const id = safeText(decodeURIComponent(p.slice('/ws/room/'.length)), 40);
      if (!id) return new Response('bad room', { status: 400 });
      return room(env, id, request.cf).fetch(request);
    }
    if (p === '/ws/lobby') {
      return lobby(env).fetch(request);
    }

    const preflight = handleOptions(request, env);
    if (preflight) return preflight;

    const cors = corsHeaders(request, env);
    let res;
    try {
      res = await handleApi(request, env, ctx, url);
    } catch (e) {
      res = json({ ok: false, error: String((e && e.message) || e).slice(0, 160) }, 500);
    }
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(cors)) headers.set(k, v);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    return new Response(res.body, { status: res.status, headers });
  }
};
