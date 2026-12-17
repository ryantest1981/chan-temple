# 禅意佛堂 · 多人同步服务

基于 **Colyseus**（权威房间 / 位置·动作同步）与 **Socket.io**（房间列表 / 虚拟祝福 / 建殿）的多人功能，单端口 `2567` 同时托管：

| 路径 | 用途 |
| --- | --- |
| `/` | 佛堂页面（`../buddhist-hall.html`） |
| `/vendor/*` | 本地托管的 Three.js / Colyseus / Socket.io 客户端（CDN 不可达时自持） |
| `/matchmake/*` | Colyseus 房间匹配（HTTP） |
| `/socket.io/*` | Socket.io（房间列表推送、祝福） |
| `/sw.js` | Service Worker（缓存页面与 Three.js，断网可进基础场景） |
| `/health` | 健康检查 `{ok, rooms, online, instances, queued, limit}` |
| `/api/capacity` | 当前在线 / 席位上限 / 殿数 / 实例数 / 队列长度 |
| `/api/instances` | 实例池列表（含最近 RTT） |
| `/inst/:id/ping` | 指定实例的真实 RTT 探测（经网关回源） |
| `/api/metrics` | 移动端性能上报（POST） |
| `/api/metrics/summary` | 匿名聚合后的性能汇总（P50 / P95 / 崩溃率） |

## 启动

```bash
cd server
npm install
npm run build:client   # 重新打包浏览器版 colyseus.client（首次已生成 vendor/colyseus.browser.mjs）
npm start              # http://localhost:2567
```

页面打开即自动连接并进入人数最少的佛堂；顶部胶囊显示「殿名 · n/100」。

## 实例池与自动扩容（最多 100 殿）

网关（`index.mjs`）只负责静态页、Socket.io、排队、指标与 `matchmake` / WebSocket 代理，真正的 Colyseus 房间跑在独立 worker（`worker.mjs`）里：

- **上限**：`MAX_ROOMS=100` 殿、`MAX_WORKERS=8` 实例、每实例 `ROOMS_PER_WORKER=16` 殿；worker 端口 `2700 + id`。
- **扩容**：在线人数超过 `SCALE_ONLINE`（默认 55）或殿数超过 `SCALE_ROOMS`（默认 14）时拉起新 worker；新殿平均落到最空的实例。
- **缩容**：仅回收空闲且启动超过 45s 的实例，并带安全阈值（回收后仍够承载当前在线与殿数），避免刚回收又扩容的抖动。
- **低延迟选点**：客户端先拉 `/api/instances`，并发探测 `/inst/:id/ping`，选 RTT 最低的实例；入殿时优先该实例下有空位的房间，并在 `matchmake` 请求带 `x-chan-instance` 头，网关据此把请求代理到对应 worker（`roomIndex` 查归属）。
- **容错**：`/api/instances` 或探测失败时自动退回房间列表选人最少的一殿；只有单实例时行为与旧版一致。

可调环境变量：`MAX_ROOMS`、`MAX_WORKERS`、`ROOMS_PER_WORKER`、`SCALE_ONLINE`、`SCALE_ROOMS`、`QUEUE_AT`。

## 热门时段排队

- 当在线人数达到 `QUEUE_AT`（默认 `MAX_ROOMS * 100 = 10000`）时，新连接进入队列而不是被拒绝；也支持在满员殿尝试进入时转入排队。
- 服务端下发 `queue:update`（位置 / 总人数 / ETA），ETA 按最近 180s 的放行速率估算；客户端手机端全屏展示排队位置与预计等待。
- 票据 `token` 存于 `localStorage`（`chan_queue_v1`），断线 / 切后台保留 5 分钟，回到前台用 `queue:resume` 续排；放行时 `queue:ready` 直接带 `roomId` 入殿。
- 放行优先复用已有空位殿，否则在实例池内新建殿（仍受 100 殿上限约束）。
- 用户主动「离开队列」后进入 `optOut` 状态，不再自动重排；可在房间面板手动选殿或「＋ 新建佛堂」恢复。

## 性能监控（移动端优先）

- 页面按匿名会话 `sid`（`chan_sid_v1`）上报：设备类型、WebGL 版本、画质、加载耗时、当前 / 最低帧率、在线状态、未捕获异常。
- 崩溃口径只统计未捕获 JS 异常与 `unhandledrejection`，资源加载失败不计入。
- 上报时机：首帧完成、每 20s、`pagehide` / 切后台（`sendBeacon`）、手动「立即上报」。
- 网关按 `sid` 在内存聚合，每 15s 落盘 `server/metrics.json`；`/api/metrics/summary` 返回会话数、崩溃率、帧率与加载耗时 P50 / P95、设备分布。
- 页面点击顶部 FPS 胶囊打开「性能监控」面板，可看本机指标、全站汇总与最近异常。

## 捐赠 / 支付

- 按 PRD v2.1 C1，捐赠入口、捐赠面板、支付分支与相关文案已从源码和构建产物移除。
- 运行时配置不再输出 `PAY_MODE` / `DONATE`；如需恢复，必须另行经过产品与合规评审，不建议在现有分支直接回滚。

## 房间与同步设计

- **多房间**：启动时预置 大雄宝殿 / 观音殿 / 藏经阁，客户端可在面板「＋ 新建佛堂」（上限 12 殿），**每殿 `maxClients = 100`**（`TempleRoom.mjs` 中 `MAX_PLAYERS`）。
- **兴趣过滤（仅同步视野内）**：服务端按每个客户端的设备下发快照——
  - 手机：160ms / 半径 9.5m / 最多 12 人；附近无人时降到 1.2s 一跳；
  - 桌面：100ms / 半径 13.5m / 最多 24 人；
  - 快照为紧凑数组 `[id, x, z, yaw, act, moving]`，坐标保留 2 位小数。
- **防瞬移**：状态上报 ≤25Hz，单次位移按距上次的时间动态限幅（约 3.2m/s + 0.25m 余量）。
- **客户端进一步裁剪**：超出兴趣半径 +1m 即隐藏，2.6s 无快照淡出、5.2s 销毁；同屏最多 14（手机）/ 30（桌面）个远端同修。

## 弱社交（无聊天框）

- **点击他人 → 合掌致意**：Colyseus `clasp` 点对点送达目标（`clasped`），双方播放合掌动画，提示「合掌致意 · 法号」。
- **长按他人 → 虚拟祝福**：底部选单（平安 / 吉祥 / 清净 / 感恩），经 Socket.io `bless` 按殿频道广播，目标端弹漂浮字 + 提示；每端限频 1.2s。

## 生产后端选型（Node vs Cloudflare DO）

| 方案 | 适用 | 现状 | 建议 |
| --- | --- | --- | --- |
| Node 网关 + Colyseus | 单区域/国内部署、100 殿 × 100 人 | 功能完整，已有 worker 池、排队、指标、压测脚本 | **短期生产主路径** |
| Cloudflare DO | 全球边缘、就近接入 | 参考实现 + `do-transport.js` 协议 shim | 需真实账号压测后再灰度 |

- 不要长期双写：先冻结 Node 为生产路径，DO 仅作灰度实验；协议变更必须同步两套。
- 本地压测：`cd server && CLIENTS=50 DURATION=10000 npm run test:load`（默认 20 人/8s）。
- 压测输出包含入殿 P50/P95、Socket 注册成功率、位置上报数、错误数；错误率 >2% 或注册不全即失败。
- 10 人/4s 本机基线：入殿 P50 ≈350ms、P95 ≈560ms、0 错误、同殿 1 个房间。
- 50 人/10s 本机基线：`socketOk=50/50`、同殿 1 个房间、位置上报 3832 次、0 错误、入殿 P50≈758ms / P95≈921ms。
- 生产多网关部署时，`COLLECTIVE_FILE` 指向共享卷；当前落盘为临时文件 + 原子 rename，避免进程中断写出半截 JSON。若要多写实例，需改为 Redis/数据库单写队列。

## 共修（连灯 / 搬瓦 / 上香）

服务端按殿维护三类集体状态，经 Socket.io `room:<id>` 频道同步；REST 仅用于调试与验收。

| 能力 | Socket.io 事件 | 说明 |
| --- | --- | --- |
| 连灯 | `collective:get`、`lantern:add`、`lantern:edit`、`lantern:delete`、`lantern:report`、`lantern:update` | 24 个灯位、4 种颜色、40 字心愿；作者可改/删；3 位不同访客举报后隐藏 |
| 搬瓦 | `tile:add`、`tile:update` | 每殿累计，目标 1080 片；服务端限频 900ms |
| 上香 | `incense:join`、`incense:leave`、`incense:update` | 每炷 20 秒，FIFO 队列；每秒结算并向同殿每个 socket 单独下发「我在第几位」 |
| 奉茶 | `tea:give`、`tea:receive` | 25 拜换一杯，递给最近同修；服务端限频 3s，广播给同殿 |
| 审核后台 | `GET /api/admin/ugc?room=<id>`、`POST /api/admin/ugc/<id>/(hide|restore|delete)` | 需 `ADMIN_TOKEN`；支持查看举报数、隐藏、恢复、删除，操作写入 `MODERATION_FILE` |
| 调试 | `GET /api/collective?room=<id>` | 返回连灯 / 搬瓦 / 上香当前状态（不含个人 token） |

- 客户端在「共修」面板中接入：连灯 24 格、搬瓦进度条、上香排队位置与 ETA。
- 事件均校验 `socket.rooms` 是否已加入对应殿，并对心愿 / 法号做长度与控制字符过滤。
- 连灯 / 搬瓦写入 `COLLECTIVE_FILE`（默认 `server/data/collective.json`，500ms 防抖落盘，重启恢复；原子 rename 防半截文件）；上香队列为瞬时状态不落盘。
- 连灯作者凭匿名 `authorId` 可编辑 / 删除自己的灯；举报 3 位不同访客后全局隐藏；屏蔽作者为客户端本地偏好。
- 3 人举报后条目保留为 `hidden=true`，作者/管理员可恢复；后台删除才真正释放灯位。
- 审核日志默认写入 `server/data/moderation.jsonl`，可用 `MODERATION_FILE` 指向持久卷；验收脚本 `server/tests/admin-ugc-smoke.mjs`。
- 空殿在最后一人离开 5 分钟后自动 `disconnect()` 回收，避免长期占用 worker；有人重新进入会取消回收定时器。
- 验收脚本：`server/tests/collective-smoke.mjs`（Socket.io + REST + 编辑/删除/持久化/举报）。

## 移动端性能

- 远端同修自动低模：8 段圆台 / 无披肩 / Lambert 材质 / 无阴影（桌面 14 段 + 披肩 + Standard）；
- 名签 Canvas Sprite 共享纹理，手机端 9m 外隐藏；
- 页面在后台（rAF 节流）时补发一次状态，保持最后位置可见；
- 官方页面的场景优化（`buddhist-hall.html`）：
  - **合批**：墙体 / 墙裙 / 梁 / 门框窗棂 / 桌腿 / 香支 / 烛台 / 蒲团金饰 / 灯笼全部按材质合并，灯笼约 32 次绘制降到 5 次；
  - **实例化**：四柱 + 柱础、20 颗念珠使用 `InstancedMesh`（念珠 20 → 1 次绘制）；
  - **纹理预算**：手机 ≤1024px、平板/桌面 ≤2048px，且不超过 GPU 上限；`loadWebpTex()` 支持 WebP 优先加载并降采样；
  - **帧率上限**：手机默认 30fps，性能充裕自动升 60，吃紧降至 24；平板/桌面 60fps；仍保留分辨率自适应；
  - **光影**：手机 / 平板自动关闭阴影与实体灯笼点光，仅保留环境光 + 半球光 + 平行光；
  - **几何细分**：手机端灯笼、蒲团、念珠、烛台等圆段数减半。

## 离线与兼容

- **Service Worker**：首次在线访问后缓存 `/` 与 `/vendor/three.module.js`；断网重载仍可进入基础场景（多人自动降级为单机）。
- **离线修行记录**：无房间时木鱼 / 念珠 / 上香 / 诵经次数写入 `localStorage`（键 `chan_offline_v1`），联网入殿后经 Socket.io `offline:sync` 按殿广播并清零；其他同修会收到「完成了离线修行」提示。
- **加载反馈**：弱网显示分阶段进度条，超过 3s 提示「网络较慢」；首帧完成后显示实际加载耗时。
- **浏览器兼容**：优先 WebGL2，自动回退 WebGL1（关闭阴影 / 降低像素比 / 简化粒子）；适配 iOS Safari 与安卓 Chrome，`img.decode()`、`navigator.deviceMemory` 等能力均做了缺省兜底。
- 入口页在 `file://` 下跳过多人，但仍可完整单机巡礼。

## 断线与降级

- Colyseus 断开：2.6s 后自动重入原殿（房间已满则自动换殿）；
- Socket.io / Colyseus 库加载失败：提示「多人服务未连接 · 单机巡礼」，胶囊置灰显示「单机巡礼」，单机功能完整可用；
- 服务端晚于页面启动：每 15s 自动重试连接，网络恢复（`online` 事件）时立即重试。
