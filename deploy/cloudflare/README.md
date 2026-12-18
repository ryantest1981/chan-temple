# Cloudflare Durable Objects 后端设计与部署

> 目标：把现有 Node/Colyseus 网关的「房间列表、入殿匹配、位置同步、祝福、排队、指标」迁移到 Cloudflare 边缘，移动端就近接入。  
> 结论：**Durable Objects 不能原样运行 Colyseus/Node 依赖**。本项目采用「DO 原生 JSON 协议 + 浏览器端兼容 shim」的方案，页面业务代码无需重写；过渡期可继续用 Node 网关（`NET_MODE=colyseus`）。

---

## 1. 架构总览

```
移动端（Vercel/Netlify 静态页 + PWA）
  │  HTTPS / WSS
  ├── /api/*                 → Cloudflare Worker（本目录）
  │      ├── 鉴权 / CORS / 限流 / 参数校验
  │      └── 指标 / 埋点 → AnalyticsDO + D1（异步）
  ├── /ws/lobby              → LobbyDO（单例，可哈希分片）
  │      └── 房间列表、建殿、祝福、离线修行、排队
  └── /ws/room/:roomId       → RoomDO（每殿一个 DO）
         └── 玩家位置 / 动作 / 合掌 / 兴趣快照

RegistryDO（全局单例）  ← 房间目录 + 在线人数/席位
AnalyticsDO（全局单例） ← 性能/埋点聚合，定时落 D1
```

### 为什么每殿一个 DO

- DO 是单线程、强一致的「有状态单点」，天然适合权威房间；
- 每个 DO 独立扩容，单殿 100 人不会拖垮其他殿；
- WebSocket 直连 DO，省掉 Node 网关的 WS 代理与实例池；
- 房间 ID 即 DO 名称（`idFromName(roomId)`），路由零查表。

### 为什么还需要 RegistryDO / LobbyDO

- 房间列表与在线人数是跨殿聚合数据，必须有一个一致性入口；
- 排队是全局资源，放在 LobbyDO；
- 祝福 / 离线修行按 `roomId` 广播，LobbyDO 只做频道转发，不参与房间帧同步。

---

## 2. Durable Object 清单

| 类 | 实例 ID | 职责 | 存储 | 关键接口 |
| --- | --- | --- | --- | --- |
| `RoomDO` | `roomId` | 单殿权威同步 | 内存 + 可选 storage | `GET /stats`、WS `/ws/room/:id` |
| `RegistryDO` | `global` | 房间目录 / 在线 / 席位 | `storage('rooms')` | `/rooms` `/capacity` `/join` `/leave` `/sync` `/create` `/ensure` |
| `LobbyDO` | `global` | 列表推送 / 祝福 / 排队 | `storage('queue')` | WS `/ws/lobby` |
| `AnalyticsDO` | `global` | 指标与埋点聚合 | `storage('analytics')` | `/metric` `/track` `/summary` `/flush` |

---

## 3. WebSocket 协议

### 3.1 房间 `/ws/room/:roomId`

连接参数：`name`、`look`（0–2）、`device`（mobile/desktop）、`sid`、`inst`、`v`。

客户端 → 服务端：

```json
{"t":"ready"}
{"t":"state","d":{"x":1.2,"z":3.4,"yaw":0.5,"m":1,"a":"walk","lk":0}}
{"t":"clasp","d":{"target":"<session-uuid>"}}
{"t":"ping","d":1730000000000}
```

服务端 → 客户端：

```json
{"t":"welcome","d":{"id":"...","roomId":"hall-main","name":"大雄宝殿","max":100,"spawn":{"x":-3.9,"z":3.4},"device":"mobile"}}
{"t":"roster","d":[{"id":"...","name":"同修","look":0}]}
{"t":"snap","d":{"t":12,"n":2,"p":[["id",1.2,3.4,0.5,1,1]]}}
{"t":"peer:add","d":{"id":"...","name":"同修","look":0}}
{"t":"peer:remove","d":{"id":"..."}}
{"t":"peer:look","d":{"id":"...","look":2}}
{"t":"clasped","d":{"from":"...","fromName":"同修"}}
{"t":"pong","d":1730000000000}
{"t":"room:full","d":{"roomId":"..."}}
```

同步策略与 Node 版一致：

- 手机 160ms / 半径 9.5m / 最多 12 人；桌面 100ms / 13.5m / 24 人；
- 上报限速 ≤25Hz，服务端按时间差限幅（≤3.2m/s + 0.25m 余量）；
- 附近无人时快照降到 1.2s 一跳；
- 客户端仍做二级裁剪（超出半径 +1m 隐藏）。

### 3.2 社交 `/ws/lobby`

客户端 → 服务端：`enter` / `bless` / `room:create` / `room:pick` / `queue:join` / `queue:leave` / `queue:resume` / `offline:sync`。  
服务端 → 客户端：`hello` / `rooms:update` / `capacity:update` / `bless` / `offline:sync` / `queue:update` / `queue:ready` / `ack`。

`emit(event, payload, ack)` 的 ack 通过 `{t:'ack', id, d}` 回传；浏览器端 `do-transport.js` 已实现。

---

## 4. 移动端低延迟分配

1. Worker 读取 `request.cf.continent`，映射 DO `locationHint`：
   - 亚洲 `AS → apac`，欧洲 `EU → eeur`，北美 `NA → wnam`，南美 `SA → sam`，非洲 `AF → afr`，大洋洲 `OC → oc`。
2. `RoomDO` 创建时带 `locationHint`，让状态落在大致最近的数据中心。
3. 客户端启动时请求 `/api/instances` 并探测 `/inst/:id/ping`，选择 RTT 最低节点；DO 版本返回当前 `colo`，仍保留原有探测逻辑。
4. 前端 `WS_BASE` 指向 `api.example.com`，Cloudflare Anycast 自动接入最近边缘；**中国大陆建议叠加 Cloudflare China Network 或国内 CDN/多活**（需备案与商务开通）。
5. 不要跨大洲强行固定 DO 位置：DO 一旦创建，位置不会自动迁移；以「用户主要来源 + 合规」决定主区域。

> 注意：LobbyDO 是全局单例，全球用户都会访问同一位置。若用户遍布多洲，按 `hash(sid) % N` 分片，每个分片独立维护房间列表；或在各区域部署独立 Registry/Lobby，再用 D1 做离线汇总。

---

## 5. 容量与成本估算

| 指标 | 参考值 |
| --- | --- |
| 单殿上限 | 100 人（`ROOM_CAPACITY`） |
| 单 DO 快照频率 | 手机 6.25Hz / 桌面 10Hz |
| 100 人满殿消息量 | 约 600–1000 条/s（含兴趣过滤后显著更低） |
| 单 DO 建议舒适区 | 30–60 人；100 人为上限压测值 |
| 房间数 | `MAX_ROOMS=100`（可调） |
| Lobby 连接 | 单例建议 ≤5k；超过后按 sid 分片 |
| D1 写入 | 指标每会话 20s 一条；埋点批量 ≤50 条/次 |

成本主要由三部分组成：Worker 请求、DO 持续时间/请求、D1 行数与读写。按 1 万日活、人均 8 分钟、峰值 500 在线估算，月成本通常在几十到几百美元量级，需用真实流量在 Cloudflare 控制台复核。

**优化顺序**：

1. 快照频率按设备分档（已实现）；
2. 兴趣半径裁剪（已实现）；
3. 无人时暂停定时器（已实现）；
4. 大于 60 人的房间降低远端动作广播频率；
5. Lobby 列表 3s 推送改为「有变化才推」；
6. 指标批量落 D1，避免每帧写库。

---

## 6. 与现有 Colyseus 网关的迁移路径

### 阶段 A（1–3 天）：前端先上 Vercel/Netlify，后端仍用 Node

- `NET_MODE=colyseus`；
- `API_BASE=https://gateway.example.com`，`WS_BASE=wss://gateway.example.com`；
- Node 网关部署到支持长连接的容器平台（Fly.io / Render / Railway / 阿里云 ECS / Cloudflare Containers）；
- 静态页与 API 分离域名，网关已支持 `/api/*` CORS 与 Brotli；
- 优点：零协议改造，先拿到 HTTPS、PWA、缓存、埋点收益。

### 阶段 B（1–2 周）：DO 灰度

- 部署本目录 Worker + DO；
- 前端 `NET_MODE=do`，通过 `do-transport.js` 走新协议；
- 用 5%–10% 流量灰度（按 `sid` 哈希或独立域名）；
- 对比指标：连接成功率、P95 延迟、断线率、帧率、崩溃率；
- 保留 Node 网关作为回滚路径。

### 阶段 C：全量 + 下线实例池

- 全量切 DO；
- 下线 Node worker 池与 `/matchmake` 代理；
- 保留 `/api/metrics` 历史数据迁移（D1 导入）。

### 协议差异对照

| 能力 | Colyseus 版 | DO 版 |
| --- | --- | --- |
| 房间状态 | Schema patch | 自定义紧凑快照 |
| 匹配 | `/matchmake/joinById` | DO `idFromName` 直接路由 |
| 社交 | Socket.io | LobbyDO JSON |
| 断线重连 | Colyseus 自动 | `do-transport.js` 指数退避 + 重发 `ready` |
| 水平扩容 | 实例池 + 网关代理 | 每殿独立 DO，自动分布 |
| 观测 | `metrics.json` | AnalyticsDO + D1 + Workers Logs |

---

## 7. 部署步骤

```bash
cd deploy/cloudflare
npm install

# 1. 创建 D1
npx wrangler d1 create chan_temple
# 把 database_id 填入 wrangler.toml

# 2. 初始化表
npx wrangler d1 execute chan_temple --file=./schema.sql --remote

# 3. 配置密钥（按需）
npx wrangler secret put ADMIN_TOKEN

# 4. 本地联调
npx wrangler dev --persist

# 5. 发布
npx wrangler deploy
```

发布后自检：

```bash
curl https://api.example.com/health
curl https://api.example.com/api/capacity
curl https://api.example.com/api/rooms
curl https://api.example.com/api/instances
```

前端构建：

```bash
PUBLIC_API_BASE=https://api.example.com \
PUBLIC_WS_BASE=wss://api.example.com \
PUBLIC_NET_MODE=do \
node deploy/scripts/build-static.mjs
```

---

## 8. 安全与合规

- **CORS 白名单**：`ALLOWED_ORIGINS` 不要用 `*`。
- **输入校验**：所有文本 `safeText` 截断并过滤控制字符；坐标/动作白名单。
- **限流**：Worker 侧建议加 Cloudflare Rate Limiting（`/api/track` 120 次/分钟/IP）。
- **密钥**：只用 `wrangler secret`，不要写进 `wrangler.toml` 或前端。
- **日志**：不要把完整手机号/openid 写入日志；`wrangler tail` 仅排障时短时开启。
- **合规**：中国大陆运营需 ICP 备案、隐私政策与未成年人保护；本版本不提供捐赠 / 支付。

---

## 9. 已知限制

1. `RoomDO` 当前用 `setInterval` 广播快照，未启用 WebSocket Hibernation；房间无人时会自动停表。若追求极致成本，可改为「收到 state 才广播 + 低频 alarm」。
2. DO 位置创建后不迁移；跨境用户延迟取决于最近边缘与 DO 主区域。
3. LobbyDO 单例在超大在线量下会成为热点，需分片。
4. D1 是异步分析库，不参与实时房间状态；不要用 D1 做在线人数强一致判断。
5. 本版本不提供支付；原 `OrdersDO` / 支付回调实现已移除。

---

## 10. 当前线上实例（2026-12-17）

- Worker / API：https://api.niumatribe.icu （workers.dev: https://chan-temple-api.haiyaproxy.workers.dev）
- 前端（Pages）：https://chan-temple.pages.dev
- D1：chan_temple（database_id 833bd27a-2926-41db-a855-fd21fbf7deb6，region WNAM）
- 已配置 ALLOWED_ORIGINS：chan-temple.pages.dev / ryantest1981.github.io / localhost:5173
- 自检：curl https://api.niumatribe.icu/health /api/capacity /api/rooms
- 前端重发：PUBLIC_START_AREA=out PUBLIC_API_BASE=https://api.niumatribe.icu PUBLIC_WS_BASE=wss://api.niumatribe.icu PUBLIC_NET_MODE=do node deploy/scripts/build-static.mjs，然后 wrangler pages deploy dist --project-name chan-temple --branch main

- 自定义域名（2026-12-18）：https://temple.niumatribe.icu（DNS: temple CNAME → chan-temple.pages.dev，已代理；Pages 已验证）
