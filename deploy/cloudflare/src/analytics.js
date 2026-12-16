/* AnalyticsDO —— 性能与产品埋点聚合（全局单例，按日分片可选）
 * ---------------------------------------------------------------------
 * · /metric  ：页面 PERF 上报（加载 / FPS / 崩溃 / 设备）
 * · /track   ：产品埋点批量上报（在线、停留、交互、转化）
 * · /summary ：P50/P95、崩溃率、设备分布、在线、交互与停留
 * · 原始明细由 Worker 异步写 D1，DO 只保留内存聚合 + 周期性持久化
 */
import { json, readJson, num, percentile, safeText } from './util.js';

// DO storage 单值有大小限制，样本只保留最近 500 条（约 1–2 小时）
const MAX_SAMPLES = 500;
const MAX_SESSIONS = 3000;
const SESSION_TTL = 30 * 60 * 1000;

export class AnalyticsDO {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.samples = [];
    this.sessions = new Map();
    this.events = new Map();
    this.dirty = false;
    this.ctx.blockConcurrencyWhile(async () => {
      const saved = await this.ctx.storage.get('analytics');
      if (saved && Array.isArray(saved.samples)) {
        this.samples = saved.samples;
        this.sessions = new Map(saved.sessions || []);
        this.events = new Map(saved.events || []);
      }
    });
  }

  session(sid) {
    sid = safeText(sid, 48) || 'anon';
    let s = this.sessions.get(sid);
    if (!s) {
      s = { sid, first: Date.now(), last: Date.now(), dwell: 0, interactions: 0, events: 0, device: '', crash: 0, online: 0 };
      this.sessions.set(sid, s);
      if (this.sessions.size > MAX_SESSIONS * 1.5) {
        const keep = [...this.sessions.entries()].sort((a, b) => a[1].last - b[1].last).slice(-MAX_SESSIONS);
        this.sessions = new Map(keep);
      }
    }
    s.last = Date.now();
    return s;
  }

  persistSoon() {
    this.dirty = true;
    if (this.alarmScheduled) return;
    this.alarmScheduled = true;
    this.ctx.storage.setAlarm(Date.now() + 15000).catch(() => { });
  }

  async alarm() {
    this.alarmScheduled = false;
    if (!this.dirty) return;
    this.dirty = false;
    const cutoff = Date.now() - SESSION_TTL;
    for (const [k, s] of this.sessions) if (s.last < cutoff) this.sessions.delete(k);
    // 超出上限时按最后活跃时间保留
    const entries = [...this.sessions.entries()].sort((a, b) => a[1].last - b[1].last).slice(-MAX_SESSIONS);
    this.sessions = new Map(entries);
    await this.ctx.storage.put('analytics', {
      samples: this.samples.slice(-MAX_SAMPLES),
      sessions: entries,
      events: [...this.events.entries()].slice(-200)
    });
  }

  summary() {
    const fps = this.samples.map((s) => s.fps).filter((v) => v > 0);
    const load = this.samples.map((s) => s.load).filter((v) => v > 0);
    const byDevice = {};
    let crashes = 0;
    const recent = Date.now() - 120000;
    let online = 0;
    let interactions = 0;
    let dwellSum = 0, dwellN = 0;
    for (const s of this.sessions.values()) {
      byDevice[s.device || 'unknown'] = (byDevice[s.device || 'unknown'] | 0) + 1;
      if (s.crash) crashes++;
      if (s.last >= recent) online++;
      interactions += s.interactions | 0;
      if (s.dwell > 0) { dwellSum += s.dwell; dwellN++; }
    }
    return {
      sessions: this.sessions.size,
      crashRate: this.sessions.size ? crashes / this.sessions.size : 0,
      fpsP50: percentile(fps, 50),
      fpsP95: percentile(fps, 95),
      loadP50: percentile(load, 50),
      loadP95: percentile(load, 95),
      byDevice,
      online,
      interactions,
      avgDwell: dwellN ? Math.round(dwellSum / dwellN) : 0,
      topEvents: [...this.events.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12),
      updatedAt: Date.now()
    };
  }

  async fetch(request) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/metric' && request.method === 'POST') {
        const m = await readJson(request);
        const sid = safeText(m.sid, 48) || 'anon';
        const s = this.session(sid);
        s.device = safeText(m.device, 12) || s.device;
        s.crash = m.crash ? 1 : s.crash;
        s.online = m.online ? 1 : 0;
        this.samples.push({
          ts: Date.now(), sid,
          device: s.device, webgl: num(m.webgl, 1, 2, 2), quality: safeText(m.quality, 8),
          load: num(m.load, 0, 120000, 0), fps: num(m.fps, 0, 240, 0),
          fpsMin: num(m.fpsMin, 0, 240, 0), crash: m.crash ? 1 : 0
        });
        if (this.samples.length > MAX_SAMPLES) this.samples.splice(0, this.samples.length - MAX_SAMPLES);
        this.persistSoon();
        return json({ ok: true });
      }
      if (url.pathname === '/track' && request.method === 'POST') {
        const t = await readJson(request, 64 * 1024);
        const s = this.session(t.sid);
        s.device = safeText(t.device, 12) || s.device;
        s.interactions += num(t.interactions, 0, 100000, 0);
        s.dwell = Math.max(s.dwell, num(t.dwell, 0, 86400000, 0));
        s.online = t.exit ? 0 : 1;
        const list = Array.isArray(t.events) ? t.events.slice(0, 50) : [];
        for (const ev of list) {
          const name = safeText(ev && ev.name, 40);
          if (!name) continue;
          s.events++;
          this.events.set(name, (this.events.get(name) | 0) + 1);
        }
        this.persistSoon();
        return json({ ok: true });
      }
      if (url.pathname === '/summary') return json(this.summary());
      if (url.pathname === '/flush') { await this.alarm(); return json({ ok: true }); }
      return json({ ok: false, error: 'not found' }, 404);
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e).slice(0, 120) }, 400);
    }
  }
}
