# 禅意佛堂 · 移动端适配上线部署方案

> 版本：2026-12-15  
> 适用范围：`buddhist-hall.html`（单文件 3D 佛堂）+ `server/`（Colyseus/Socket.io 过渡网关）+ 本目录新增的 Vercel/Netlify 静态托管与 Cloudflare Durable Objects 后端。  
> 关联文档：[移动端测试报告](../tests/MOBILE-TEST-REPORT.md)、[运维指南](./OPS-RUNBOOK.md)、[DO 设计](./cloudflare/README.md)。

---

## 0. 结论摘要

| 目标 | 方案 | 状态 |
| --- | --- | --- |
| 前端 Vercel/Netlify + HTTPS | 静态 `dist/` + 平台自动 TLS | 已提供构建脚本与配置 |
| 移动端缓存 | HTML/SW 不缓存，vendor 7 天 + SWR，icons 1 年 immutable | 已提供 `vercel.json` / `netlify.toml` / `_headers` |
| PWA 离线 | manifest + SW 预缓存 + 离线回退 | 已提供 manifest/SW/图标 |
| 后端 Cloudflare DO | 每殿一个 RoomDO + Registry/Lobby/Analytics/Orders DO | 已提供参考实现 |
| 边缘加速 / 移动端低延迟 | Anycast + `locationHint` + 客户端 RTT 探测 | 已实现 |
| 微信/支付宝一键支付 | H5/JSAPI + WAP 下单 + 回调验签 + 幂等 | 已提供代码与接入文档；需商户资质 |
| 埋点 | 在线人数、停留时长、交互次数、房间转化 | 前端 + AnalyticsDO + D1 已接入 |
| 运维指南 | 排查 / 优化 / 扩容 / 告警 / 回滚 | 见 `OPS-RUNBOOK.md` |

**重要边界**：

1. PRD v2.1 C1 已移除捐赠 / 支付；本方案不再包含支付商户资质、回调域名或 `PAY_MODE`。
2. Durable Objects 不能直接运行现有 Colyseus/Node 代码。本方案提供 DO 原生协议与浏览器 shim；**过渡期可继续用 Node 网关**（`NET_MODE=colyseus`），分阶段迁移。
3. DO 代码为可部署的参考实现，尚未在真实 Cloudflare 账号与真机上完成全链路压测；上线前必须按第 10 节验收。
4. 测试报告中的性能数据来自桌面 Chrome + CDP 设备仿真，不等于真机；上线前需补 iPhone/安卓/微信真机回归。

---

## 1. 现状与测试基线

已完成的移动端测试（14 场景，详见 `tests/MOBILE-TEST-REPORT.md`）：

| 指标 | 结果 |
| --- | --- |
| 正常网络首屏 ready | 1.61–2.43s |
| 3G ready | 4.66s |
| 2G ready（Brotli 后） | 10.72s |
| 手机 FPS | 58.7–60 |
| iPad 竖/横 | 60 / 59.6 |
| JS 堆 | 6.6–8.9MB |
| 运行时错误 | 0 |
| 布局重叠/出屏 | 14 场景均为 0 |
| 小触摸目标（<44px） | 0 |
| 双指缩放误触页面 | 0（`scrollY=0`，`visualScale=1`） |

已修复：横屏音量面板遮挡、随喜/性能面板溢出、竖屏视角按钮与摇杆重叠、iPad 30fps 锁、触摸目标偏小、2G 超时（静态资源 Brotli 后 1.66MB→324KB，-80.5%）。

**上线基线**：保持上述指标不退化；新增的部署改造不得引入运行时错误或破坏离线模式。

---

## 2. 目标架构

```
┌──────────────────────────────┐
│ 移动端 / 桌面浏览器           │
│  - 3D 佛堂（单文件 + module） │
│  - PWA（manifest + SW）       │
│  - runtime-config.js          │
└──────────────┬───────────────┘
               │ HTTPS / WSS
     ┌─────────┴──────────┐
     │                    │
┌────▼─────────┐   ┌──────▼─────────────────────────────┐
│ Vercel/Netlify│   │ Cloudflare Worker（api.example.com）│
│ 静态 dist/    │   │  /api/*  /ws/*  /inst/*             │
│ - index.html  │   │  CORS / 校验 / 限流 / 支付回调       │
│ - vendor/*    │   └──────┬───────────────┬─────────────┘
│ - sw.js       │          │               │
│ - icons/*     │   ┌──────▼──────┐  ┌─────▼──────┐
└───────────────┘   │ LobbyDO     │  │ RoomDO     │ 每殿一个
                    │ 列表/祝福/排队│  │ 位置/动作/合掌│
                    └──────┬──────┘  └─────┬──────┘
                           │               │
                    ┌──────▼──────┐  ┌─────▼──────┐
                    │ RegistryDO  │  │ AnalyticsDO│
                    │ 房间/在线/席位│  │ 指标/埋点   │
                    └──────┬──────┘  └─────┬──────┘
                           │               │
                    ┌──────▼───────────────▼──────┐
                    │ D1（orders/events/metrics） │
                    └─────────────────────────────┘
```

### 域名规划

| 域名 | 用途 | 证书 |
| --- | --- | --- |
| `temple.example.com` | 前端静态页 / PWA | Vercel/Netlify 自动 |
| `api.example.com` | Worker API + WebSocket | Cloudflare 自动 |
| `cdn.example.com`（可选） | 静态资源 CDN / 国内加速 | 自动 |

`runtime-config.js` 负责把前端指向 API/WS；换后端域名不需要重新构建页面。

---

## 3. 交付物清单

```
deploy/
├─ DEPLOYMENT-PLAN.md              # 本文件
├─ OPS-RUNBOOK.md                  # 运维指南
├─ frontend/
│  ├─ vercel.json                  # Vercel 缓存/安全头
│  ├─ netlify.toml                 # Netlify 缓存/安全头
│  ├─ _headers / _redirects        # 通用静态托管头
│  ├─ runtime-config.example.js    # 运行时配置示例
│  ├─ manifest.webmanifest         # PWA 清单
│  ├─ sw.js                        # 生产 Service Worker
│  ├─ do-transport.js              # DO 协议 shim（Colyseus/Socket.io 兼容）
│  └─ icons/                       # 192/512/maskable/180 图标
├─ scripts/
│  ├─ build-static.mjs             # 构建 dist/
│  └─ gen-icons.mjs                # 生成 PWA 图标
├─ cloudflare/
│  ├─ README.md                    # DO 设计/迁移/容量
│  ├─ wrangler.toml                # Worker/DO/D1/定时任务
│  ├─ schema.sql                   # D1 表结构
│  ├─ package.json
│  └─ src/
│     ├─ index.js                  # Worker 入口/路由
│     ├─ room.js                   # RoomDO
│     ├─ registry.js               # RegistryDO
│     ├─ lobby.js                  # LobbyDO
│     ├─ analytics.js              # AnalyticsDO
│     └─ util.js                   # JSON/CORS/WebCrypto
```

同时修改：

- `buddhist-hall.html`：注入 `runtime-config.js`；`API_BASE`/`WS_BASE`/`ASSET_BASE`；DO 模式加载 `do-transport.js`；埋点 `TRACK`；manifest/图标；SW 路径。
- `server/index.mjs`：新增 `/runtime-config.js`、`/api/track`、PWA 资产、`/api/*` 与 `/inst/*` CORS。

---

## 4. 环境变量与配置

### 前端构建（Vercel/Netlify）

| 变量 | 示例 | 说明 |
| --- | --- | --- |
| `PUBLIC_API_BASE` | `https://api.example.com` | Worker HTTP 基址 |
| `PUBLIC_WS_BASE` | `wss://api.example.com` | WebSocket 基址；留空由 API 推导 |
| `PUBLIC_ASSET_BASE` | `""` / `/temple` | 子路径或 CDN 前缀 |
| `PUBLIC_NET_MODE` | `colyseus` / `do` | 过渡期用 `colyseus`，灰度后切 `do` |
| `PUBLIC_ANALYTICS` | `1` / `0` | 埋点开关 |
| `BUILD_VERSION` | `20261202-1` | SW 缓存键；每次发布必须变化 |

构建：

```bash
PUBLIC_API_BASE=https://api.example.com \
PUBLIC_WS_BASE=wss://api.example.com \
PUBLIC_NET_MODE=do \
BUILD_VERSION=20261202-1 \
node deploy/scripts/build-static.mjs
```

### 后端（Cloudflare）

`wrangler.toml` 中 `ALLOWED_ORIGINS`、`MAX_ROOMS`、`ROOM_CAPACITY` 按环境修改。

---

## 5. 分阶段上线

### Phase 0：准备（0.5 天）

- [ ] 域名：前端 `temple.example.com`、后端 `api.example.com`，完成 DNS/证书；
- [ ] 若中国大陆访问：确认备案、CDN/China Network 方案；
- [ ] 创建 Cloudflare 账号、D1、Worker；
- [ ] 准备微信/支付宝商户资料（可后置）。

### Phase 1：前端先上（1 天）

1. `node deploy/scripts/build-static.mjs`；
2. 部署 `dist/` 到 Vercel/Netlify；
3. 后端仍用 Node 网关：`PUBLIC_NET_MODE=colyseus`，`API_BASE/WS_BASE` 指向网关；
4. 验证 HTTPS、PWA 安装、离线进入、缓存头；
5. 用测试报告矩阵抽测 iPhone/安卓/微信。

**收益**：先拿到 HTTPS、PWA、缓存、埋点、支付 demo，风险最低。

### Phase 2：DO 灰度（1–2 周）

1. 部署 Worker + DO + D1（`cloudflare/README.md` 第 7 节）；
2. 前端 `PUBLIC_NET_MODE=do`，部署到预览域名；
3. 5%–10% 流量灰度（按 `sid` 哈希或独立域名）；
4. 对比：连接成功率、P95 延迟、断线率、房间人数、帧率、崩溃率；
5. 保留 Node 网关作为回滚路径。

### Phase 3：支付上线（已取消）

PRD v2.1 C1 明确移除捐赠 / 支付；本阶段不再执行，相关 Secrets 与回调域名不配置。

### Phase 4：全量 + 清理

1. DO 全量；
2. 下线 Node worker 池与 `/matchmake` 代理；
3. 归档旧指标数据到 D1；
4. 更新运维手册与值班表。

---

## 6. 缓存与 PWA 策略

| 资源 | 策略 | 原因 |
| --- | --- | --- |
| `/`、`/index.html` | `max-age=0, must-revalidate` | 发布即生效 |
| `/sw.js` | `no-cache, no-store` | 及时更新 SW |
| `/runtime-config.js` | `no-cache` | 切换后端域名立即生效 |
| `/vendor/*` | `max-age=604800, stale-while-revalidate=86400` | 体积大、版本稳定 |
| `/icons/*` | `max-age=31536000, immutable` | 内容不变 |
| `/do-transport.js` | `max-age=3600, SWR` | 可独立更新 |
| `/api/*`、`/ws/*`、`/inst/*` | 不缓存 | 实时/敏感 |
| 跨域 CDN | 浏览器默认 | 不经过 SW |

SW 行为：

- 导航：network-first，3.5s 超时回退缓存；
- `runtime-config.js`：network-first，1.5s 超时；
- 静态资源：stale-while-revalidate；
- 首次安装预缓存首页、Three.js、Colyseus、Socket.io、图标；
- 新版本 `skipWaiting` + `clients.claim`，旧缓存自动清理。

---

## 7. 后端 DO 设计要点

完整说明见 `cloudflare/README.md`。

- **RoomDO**：每殿一个 DO，WS 直连；手机 160ms/9.5m/12 人，桌面 100ms/13.5m/24 人；服务端限速 + 位移限幅；无人停表。
- **RegistryDO**：房间目录、在线人数、席位、建殿上限；`join/leave/sync` 维护计数。
- **LobbyDO**：房间列表 3s 推送、祝福、离线修行、排队；队列持久化，断线可 `queue:resume`。
- **AnalyticsDO**：性能/埋点聚合，P50/P95、崩溃率、设备分布、在线、交互、停留；15s 持久化。
- **D1**：`sessions`、`events`、`metrics`、`daily_stats`、`rooms`；异步批量写。

低延迟：`request.cf.continent → locationHint`，客户端 `/api/instances` + `/inst/:id/ping` 选 RTT 最低节点。

---

## 8. 支付接入（已取消）

PRD v2.1 C1 明确移除捐赠 / 支付；本方案不再包含订单、回调、对账或退款流程。

---

## 9. 埋点指标定义

| 指标 | 来源 | 计算 |
| --- | --- | --- |
| 在线人数 | Lobby/Registry + TRACK | WS 连接数 / 最近 2 分钟活跃会话 |
| 停留时长 | TRACK `dwell` | 会话开始到 pagehide/visibilitychange |
| 交互次数 | TRACK `interactions` | `pointerdown` 250ms 节流，按会话累计 |
| 房间转化 | `room_join` / `session_start` | 入殿会话 / 总会话 |
| 支付转化 | `donate_open` → `donate_submit` → `donate_paid` | 漏斗 |
| 性能 | PERF | 加载、FPS、最低 FPS、崩溃、设备、WebGL |
| 崩溃率 | PERF `crash` | 崩溃会话 / 总会话 |

查询：

```bash
curl -s https://api.example.com/api/metrics/summary | jq
npx wrangler d1 execute chan_temple --command="SELECT name, COUNT(*) FROM events GROUP BY name ORDER BY 2 DESC LIMIT 10" --remote
```

隐私：`sid` 为匿名随机 ID，不上传昵称/位置原文；`props` 过滤控制字符并截断；日志不记录 openid/密钥。

---

## 10. 验收标准

### 功能

- [ ] iOS Safari / 微信、Android Chrome / 微信 / Edge 可正常进入场景；
- [ ] 竖横屏 UI 不重叠、不偏移；按钮 ≥44px；
- [ ] 行走/鞠躬/落座、WASD/滚轮/拖拽、双指缩放旋转、画质循环、昵称/形象持久化、长按详情、多人位置/动作/合掌/祝福/多殿、离线模式均正常；
- [ ] PWA 可安装，断网重载可进基础场景；
- [ ] 支付 demo 正常；live 以 1 分钱订单验证下单/回调/轮询/功德簿。

### 性能（以测试报告为基线）

- [ ] 手机 ≥30fps（目标 55–60），平板 ≥60fps；
- [ ] 内存 ≤100MB（JS 堆 ≤20MB 为佳）；
- [ ] 正常网络首屏 ≤3s；3G ≤6s；2G 可进入（允许 >10s，有进度提示）；
- [ ] 运行时 0 未捕获异常；
- [ ] 布局重叠/出屏/小触摸目标均为 0。

### 弱网与稳定性

- [ ] 2G/3G 下可进入场景，断线自动重连；
- [ ] 切后台/回前台状态保持；
- [ ] SW 更新不白屏，旧缓存可清理；
- [ ] 房间满时正确排队/换殿。

### 安全与合规

- [ ] 全站 HTTPS/HSTS（平台默认）；
- [ ] CORS 白名单，不用 `*`（生产）；
- [ ] 支付回调验签、金额校验、幂等；
- [ ] 密钥只在 Secrets，不在仓库/前端；
- [ ] 隐私政策、未成年人保护、退款规则、ICP（中国大陆）。

---

## 11. 回滚

| 层 | 操作 |
| --- | --- |
| 前端 | Vercel Promote 上一个部署 / Netlify Publish 上一个 deploy |
| 配置 | 修改 `runtime-config.js` 的 `NET_MODE`/`API_BASE`，发布即生效 |
| 后端 | `wrangler rollback <deployment-id>` |
| SW | 发布 `skipWaiting` 版 `sw.js`，再回滚页面 |

详见 `OPS-RUNBOOK.md` 第 6 节。

---

## 12. 风险与限制

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 无真实商户资质 | 无法 live 支付 | 保持 demo；先完成 demo → 资质 → live |
| DO 未真机压测 | 高并发可能抖动 | 灰度 5%–10%；100 人压测；保留 Node 回滚 |
| 中国大陆访问 Cloudflare 全球网络延迟高 | 首屏/WS 慢 | China Network/国内 CDN；或 Node 网关部署在国内 |
| LobbyDO 单例热点 | 大在线量排队慢 | 按 sid 分片；有变化才推 |
| DO 位置不迁移 | 跨境用户延迟 | 按主要用户区域创建；多区域部署 |
| 微信平台证书轮换 | 回调验签失败 | 自动拉取 `/v3/certificates`，双证书并行 |
| SW 缓存旧版本 | 发布不生效 | 版本号 + no-cache + skipWaiting；紧急 kill switch |
| 测试为仿真非真机 | 指标偏差 | 上线前真机矩阵复测 |

---

## 13. 成本估算（量级）

以 1 万日活、人均 8 分钟、峰值 500 在线、100 殿估算：

- Vercel/Netlify：免费–$20/月（静态 + 带宽）；
- Cloudflare Workers Paid：$5/月起 + 请求/DO 时长；
- DO：按 GB-s 与请求计费，峰值 500 在线约几十–几百美元/月；
- D1：按行读写，埋点采样后通常 <$10/月；
- 支付通道费：微信/支付宝按商户费率（通常 0.6% 左右，以合同为准）。

> 用 Cloudflare 控制台的 Usage 与真实流量复核；不要用本文数字做财务承诺。

---

## 14. 上线检查清单（可直接打印）

**发布前**

- [ ] `node deploy/scripts/build-static.mjs` 成功，`dist/build-manifest.json` 版本正确
- [ ] `dist/vendor/*`、`icons/*`、`manifest.webmanifest`、`sw.js` 齐全
- [ ] `runtime-config.js` 的 API/WS/PAY 模式正确
- [ ] Vercel/Netlify 环境变量与构建命令正确
- [ ] `ALLOWED_ORIGINS` 包含前端域名
- [ ] D1 `schema.sql` 已执行
- [ ] 支付 Secrets 已配置（如 live）
- [ ] `/health`、`/api/capacity`、`/api/rooms` 200
- [ ] 真机抽测：iPhone Safari、微信、Android Chrome、微信

**发布后 30 分钟**

- [ ] 前端 200，无 404，SW 安装成功
- [ ] WS 连接成功，房间人数正常
- [ ] 崩溃率 <1%，FPS P50 ≥30
- [ ] 支付下单/回调/轮询正常（如 live）
- [ ] D1 有 sessions/events 写入
- [ ] 无 CORS/证书/混合内容报错

**发布后 24 小时**

- [ ] 崩溃率、P95、断线率、支付成功率达标
- [ ] 无异常排队/房间泄漏
- [ ] 成本在预期范围
- [ ] 完成复盘与监控告警配置
