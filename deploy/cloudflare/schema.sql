-- =====================================================================
-- 禅意佛堂 · Cloudflare D1 结构
-- 执行：wrangler d1 execute chan_temple --file=./schema.sql --remote
-- 说明：
--   · 热数据（房间/在线/排队）由 Durable Objects 内存 + storage 承载
--   · D1 只存可分析的冷数据，写入均通过 ctx.waitUntil 异步批量
--   · 建议按 90 天保留 events / metrics
-- =====================================================================

PRAGMA foreign_keys = ON;

-- 匿名会话：停留时长、交互次数、在线状态
CREATE TABLE IF NOT EXISTS sessions (
  sid           TEXT PRIMARY KEY,
  first_seen    INTEGER NOT NULL,
  last_seen     INTEGER NOT NULL,
  device        TEXT,
  interactions  INTEGER NOT NULL DEFAULT 0,
  dwell_ms      INTEGER NOT NULL DEFAULT 0,
  exit          INTEGER NOT NULL DEFAULT 0,
  country       TEXT,
  colo          TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_last ON sessions(last_seen);
CREATE INDEX IF NOT EXISTS idx_sessions_device ON sessions(device);

-- 产品埋点明细
CREATE TABLE IF NOT EXISTS events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ts         INTEGER NOT NULL,
  sid        TEXT,
  name       TEXT NOT NULL,
  props      TEXT,
  device     TEXT,
  room_id    TEXT,
  country    TEXT,
  colo       TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts);
CREATE INDEX IF NOT EXISTS idx_events_name_ts ON events(name, ts);
CREATE INDEX IF NOT EXISTS idx_events_sid ON events(sid);

-- 性能上报（每会话约 20s 一条）
CREATE TABLE IF NOT EXISTS metrics (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ts         INTEGER NOT NULL,
  sid        TEXT,
  device     TEXT,
  webgl      INTEGER,
  quality    TEXT,
  load_ms    INTEGER,
  fps        INTEGER,
  fps_min    INTEGER,
  crash      INTEGER NOT NULL DEFAULT 0,
  online     INTEGER NOT NULL DEFAULT 0,
  errors     TEXT,
  country    TEXT,
  colo       TEXT
);
CREATE INDEX IF NOT EXISTS idx_metrics_ts ON metrics(ts);
CREATE INDEX IF NOT EXISTS idx_metrics_sid ON metrics(sid);
CREATE INDEX IF NOT EXISTS idx_metrics_device_ts ON metrics(device, ts);

-- 日汇总（定时任务写入，供运营看板快速查询）
CREATE TABLE IF NOT EXISTS daily_stats (
  day             TEXT PRIMARY KEY,
  sessions        INTEGER NOT NULL DEFAULT 0,
  online_peak     INTEGER NOT NULL DEFAULT 0,
  interactions    INTEGER NOT NULL DEFAULT 0,
  avg_dwell_ms    INTEGER NOT NULL DEFAULT 0,
  updated_at      INTEGER NOT NULL
);

-- 房间目录快照（可选，便于运营分析；权威数据在 RegistryDO）
CREATE TABLE IF NOT EXISTS rooms (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  room_key    TEXT,
  max_players INTEGER NOT NULL DEFAULT 100,
  created_at  INTEGER NOT NULL,
  status      TEXT NOT NULL DEFAULT 'active'
);
