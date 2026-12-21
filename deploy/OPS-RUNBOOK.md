# 移动端运维指南（Runbook）

> 适用：Vercel/Netlify 静态前端 + Cloudflare Worker/Durable Objects 后端（或过渡期 Node 网关）。  
> 目标：移动端弱网、WebGL、缓存、支付、扩容问题能快速定位与恢复。

---

## 0. 快速信息

| 项 | 值 |
| --- | --- |
| 前端生产 | `https://temple.example.com`（Vercel/Netlify） |
| 后端 API | `https://api.example.com` |
| 健康检查 | `GET /health`、`GET /api/capacity` |
| 性能汇总 | `GET /api/metrics/summary` |
| Prometheus | `GET /metrics`（聚合，无 PII） |
| UGC 审核页 | `GET /admin/ugc.html`（Bearer ADMIN_TOKEN） |
| 管理统计 | `GET /api/admin/stats`（Bearer `ADMIN_TOKEN`） |
| 日志 | `wrangler tail chan-temple-api` |
| 静态构建 | `node deploy/scripts/build-static.mjs` |
| 前端发布 | `vercel deploy --prod dist` / `netlify deploy --prod --dir dist` |
| 后端发布 | `cd deploy/cloudflare && npx wrangler deploy` |

**先看三件事**：`/health` 是否 200、`/api/capacity` 在线是否异常、浏览器 Console/Network 是否有 4xx/5xx。

---

## 1. 日常巡检（每日 1 次）

- [ ] `GET /health` 返回 `ok:true`，`rooms` 数量符合预期
- [ ] `GET /api/capacity` 在线人数、席位、队列长度无异常尖刺
- [ ] `GET /api/metrics/summary`：崩溃率 <1%，FPS P50 ≥30（手机），加载 P95 <3s（正常网络）
- [ ] Cloudflare 控制台：Worker 错误率 <0.5%，P95 <300ms（API）
- [ ] D1：写入失败/队列积压为 0
- [ ] 支付：近 24h 成功率、`pending` 超 30 分钟订单数
- [ ] 前端：最新版本号与 `build-manifest.json` 一致，SW 未大面积报错
- [ ] 证书/域名到期提醒（TLS 由平台自动续期，仍建议每月确认）

---

## 2. 常见问题排查

### 2.1 页面白屏 / 一直停在加载页

1. Network 看 `index.html`、`/vendor/three.module.js`、`/runtime-config.js` 是否 200；
2. Console 看是否有 `Failed to fetch dynamically imported module`；
3. 检查 `ASSET_BASE` 是否与部署路径一致（子路径部署必须设置）；
4. 检查 CSP/安全头是否拦截 `blob:`、`wasm-unsafe-eval`（本项目不需要 WASM，但 Three.js 动态导入需要 `script-src 'self'`）；
5. 弱网下看 splash 提示是否超过 20s；必要时让用户刷新或清理 SW。

**快速恢复**：Vercel/Netlify 回滚到上一个部署；若怀疑 SW，发布新 `BUILD_VERSION` 并在 `sw.js` 的 `activate` 中清理旧缓存。

### 2.2 WebGL 不可用 / 画面黑屏

- 检查 `WEBGL_lose_context`、`renderer.getContext().isContextLost()`；
- iOS 低电量模式可能限制 WebGL，提示用户关闭低电量模式；
- 旧安卓/微信 X5 内核可能只支持 WebGL1，页面已自动降级；
- 若大面积出现，临时把默认画质降到 `low`（`QUALITY` 逻辑已按 `deviceMemory`/`hardwareConcurrency` 降级）。

### 2.3 静态资源 404（vendor / icons / manifest）

- 确认 `dist/vendor/*` 已上传（`three.module.js`、`colyseus.browser.mjs`、`socket.io.*`）；
- 确认 `dist/icons/*`、`manifest.webmanifest` 在根目录；
- 子路径部署：`PUBLIC_ASSET_BASE=/temple`，所有 `assetUrl()` 会加前缀；
- Netlify 拖拽部署会忽略 `_headers` 以外的配置，确认 `netlify.toml`/`_headers` 已在根。

### 2.4 Service Worker 缓存了旧页面

现象：发布后部分用户仍是旧 UI/旧接口域名。

处理：

1. 确认新版本 `BUILD_VERSION` 变化（构建脚本默认时间戳）；
2. 浏览器 DevTools → Application → Service Workers → Update / Unregister；
3. 服务端紧急处置：把 `sw.js` 内容改为 `self.addEventListener('install',()=>self.skipWaiting()); self.addEventListener('activate',()=>self.clients.claim());` 并发布，强制接管；
4. 不要把 HTML 设成长期缓存；当前策略是 `max-age=0, must-revalidate`。

### 2.5 WebSocket 连接失败 / 频繁断线

- Network → WS：看握手状态（101/403/502）；
- `WS_BASE` 必须是 `wss://`，且与 Worker 自定义域名一致；
- Cloudflare 需允许 WebSocket（默认允许）；检查是否被 WAF 规则拦截；
- 检查 `ALLOWED_ORIGINS` 是否包含前端域名（仅影响 HTTP API，WS 不走 CORS，但自定义鉴权可能用）；
- 移动端切后台会断线，`do-transport.js` 会指数退避重连并重发 `ready`；
- 若单殿人数满，服务端返回 `room:full` 并关闭 1013，前端应换殿/排队。

### 2.6 房间满 / 排队不前进

- `GET /api/capacity` 看 `online`、`limit`、`full`；
- `MAX_ROOMS` 是否达到上限；
- RegistryDO 的 `clients` 是否因异常断线未释放：调用 `/api/rooms` 对比 RoomDO `/stats`，必要时重启对应 DO 或加定时校准任务；
- 队列 token 存在 `localStorage('chan_queue_v1')`，用户换设备会丢失，可让用户重新排队；
- LobbyDO 单例过载时，队列处理会变慢，按 sid 分片。

### 2.7 支付

PRD v2.1 C1 已移除捐赠 / 支付入口、支付分支与 `PAY_MODE` 配置；本版本不做支付排查与退款操作。

### 2.8 CORS / 预检失败

- `ALLOWED_ORIGINS` 必须包含完整 origin（含协议、端口，不带尾斜杠）；
- 预检 `OPTIONS` 返回 204 且带 `Access-Control-Allow-Origin`；
- 不要同时配置 `credentials: include` 与 `*`；
- 支付回调不需要 CORS，不要给回调加浏览器限制。

### 2.9 D1 写入失败 / 数据缺失

- `wrangler d1 execute chan_temple --command="SELECT COUNT(*) FROM events"`；
- 检查表是否初始化（`schema.sql`）；
- 写入在 `ctx.waitUntil` 中异步执行，失败不会影响主流程；看 Worker 日志中的 D1 错误；
- 高频写入导致限流时，增大批量（当前埋点 50 条/批、指标 20s/条）。

---

## 3. 性能优化

### 前端

1. **压缩**：Vercel/Netlify 默认 Brotli/Gzip；自建 CDN 必须开启。当前 Node 网关实测 HTML 195KB→51KB、three 1.27MB→233KB。
2. **缓存**：`/vendor/*` 7 天 + `stale-while-revalidate`；`/icons/*` 1 年 immutable；HTML/SW/runtime-config 不缓存。
3. **PWA**：SW 预缓存首页与 Three.js，弱网/断网可进基础场景；不要缓存 `/api/*`。
4. **图片/纹理**：页面纹理程序化生成，无需额外优化；若后续加贴图，用 WebP + 分辨率上限（手机 1024、平板 2048）。
5. **DPR**：手机 `MAX_DPR=2`、平板 1.5；帧率不足时自动降分辨率（已有）。
6. **帧率**：手机默认 30fps，性能充裕升 60，吃紧降 24；平板/桌面目标 60。
7. **首屏**：`<link rel="preconnect">` 已指向 CDN；可把 `runtime-config.js` 内联到 HTML 以减少一次 RTT（当前保留独立文件便于切换后端）。
8. **监控**：用 `/api/metrics/summary` 的 P50/P95 与崩溃率做发布门禁。

### 后端

1. **快照频率**：手机 160ms、桌面 100ms；不要对手机提高到 100ms。
2. **兴趣过滤**：半径 9.5m/13.5m，人数上限 12/24；不要全量广播。
3. **无人停表**：RoomDO 无连接时 `clearInterval`；定期检查是否有僵尸定时器。
4. **Lobby 列表**：从 3s 固定推送改为「有变化才推」可显著降流量。
5. **D1 批量**：埋点批量写，指标异步写；不要每帧写库。
6. **Analytics 采样**：高流量时对 `metrics` 按 10% 采样，`events` 保留全量关键事件。
7. **DO 分片**：Lobby 按 `hash(sid) % N` 分片；Registry 可按区域分片后用 D1 汇总。

---

## 4. 扩容步骤

### 4.1 增加房间上限

```bash
cd deploy/cloudflare
# 修改 wrangler.toml: MAX_ROOMS = "200"
npx wrangler deploy
```

> 房间数是逻辑上限，不影响 DO 数量；每个房间仍是独立 DO。

### 4.2 提升单殿人数

- 修改 `ROOM_CAPACITY`，并同步前端 `MAX_PLAYERS`/UI 文案；
- 100 人以上必须先压测：单 DO 的 fanout 是 O(n²)，建议 >80 人时降低快照频率或分区（把一殿拆成多个「区域」DO）。

### 4.3 Lobby 分片

1. 在 Worker 中按 `sid` 哈希选择 `LOBBY.idFromName('lobby-' + shard)`；
2. 每个分片独立维护房间列表（读同一个 RegistryDO 或各自缓存）；
3. 前端 `do-transport.js` 连接 `/ws/lobby?shard=`（或 Worker 直接按 sid 路由）；
4. 祝福只在同分片内广播；跨分片祝福用 Registry/消息队列（可选）。

### 4.4 回退到 Node 网关

1. 部署 `server/` 到容器平台（Fly.io/Render/Railway/ECS），开放 2567；
2. 前端 `runtime-config.js` 改 `NET_MODE=colyseus`、`API_BASE/WS_BASE` 指向 Node 网关；
3. 发布前端（秒级生效，无需重新构建后端）；
4. 观察 30 分钟，确认 WS 连接与房间人数恢复。

### 4.5 D1 容量

- `events` / `metrics` 按 90 天分区清理：
  ```sql
  DELETE FROM events WHERE ts < (strftime('%s','now') - 90*86400) * 1000;
  DELETE FROM metrics WHERE ts < (strftime('%s','now') - 90*86400) * 1000;
  ```
- 订单/功德簿永久保留；
- 大导出用 `wrangler d1 export`，不要在 Worker 中做全表扫描。

---

## 5. 告警建议

| 告警 | 阈值 | 动作 |
| --- | --- | --- |
| Worker 5xx 比例 | >0.5% 持续 5 分钟 | 查 `wrangler tail`、回滚版本 |
| API P95 | >500ms 持续 10 分钟 | 查 DO 热点、D1 慢查询 |
| WS 异常关闭率 | >5%/5 分钟 | 查网络、Worker 限制、房间满 |
| 支付成功率 | <95%/1 小时 | 查支付平台/回调/密钥 |
| pending 订单 | >10 单超 30 分钟 | 对账、补单、联系支付平台 |
| 崩溃率 | >1%/1 小时 | 查前端异常、WebGL、机型 |
| 队列长度 | >500 持续 10 分钟 | 扩容房间/实例，检查释放逻辑 |
| D1 写入错误 | >10/5 分钟 | 查配额、表结构、批量大小 |

---

## 6. 回滚

### 前端

- **Vercel**：Deployments → 选择上一个 Ready → Promote to Production；
- **Netlify**：Deploys → 选择上一个 → Publish deploy；
- **SW 兼容**：回滚后 `BUILD_VERSION` 可能变小，浏览器会认为是旧缓存；紧急时先发布一个只做 `skipWaiting` 的 `sw.js`，再回滚页面。

### 后端

- **Worker**：`wrangler deployments list` → `wrangler rollback [deployment-id]`；
- **DO 迁移**：不要删除旧 class；新增 `[[migrations]]`，保留旧绑定至少一个版本；
- **D1**：结构变更用增量 SQL，不做破坏性 `DROP`；回滚前先导出。

---

## 7. 事故处理流程（15 分钟版）

1. **确认影响面**：全站 / 单机型 / 单区域；
2. **止损**：回滚前端；必要时关闭新用户入殿（`MAX_ROOMS=0` 或维护页）；
3. **保留证据**：`wrangler tail` 日志、浏览器 HAR、`/api/metrics/summary` 快照；
4. **定位**：按第 2 节逐项排查；
5. **恢复**：小流量验证 → 全量；
6. **复盘**：记录时间线、根因、改进项（缓存策略/告警/压测）。

---

## 8. 维护窗口

- 支付证书轮换：提前 7 天更新 Secret，双证书并行；
- DO 迁移：低峰期发布，观察 30 分钟；
- D1 清理：低峰期执行，先 `SELECT COUNT(*)` 评估；
- 前端大版本：先 5% 灰度（Vercel 支持 Skew Protection/预览域名），对比崩溃率与 P95 后再全量。

---

## 9. 命令速查

```bash
# 健康
curl -s https://api.example.com/health | jq
curl -s https://api.example.com/api/capacity | jq
curl -s https://api.example.com/api/metrics/summary | jq

# 日志
npx wrangler tail chan-temple-api --format pretty

# 部署
node deploy/scripts/build-static.mjs
vercel deploy --prod dist
cd deploy/cloudflare && npx wrangler deploy

# D1
npx wrangler d1 execute chan_temple --command="SELECT COUNT(*) FROM orders" --remote
npx wrangler d1 execute chan_temple --command="SELECT status, COUNT(*) FROM orders GROUP BY status" --remote

# 回滚 Worker
npx wrangler deployments list
npx wrangler rollback <deployment-id>

# 本地
cd server && node index.mjs          # Colyseus 过渡网关
cd deploy/cloudflare && npx wrangler dev --persist
```
