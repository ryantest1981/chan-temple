# L2 资源分片决策（首屏画像）

> 数据来源：`node tests/first-load-size.mjs`（读取 `dist/`，附 gzip/brotli 实测）
> 最近测量：2026-12-20 · dist 版本见 `tests/results-first-load.json`

## 1. 关键路径体积

| 文件 | 原始 | gzip | brotli |
| --- | --- | --- | --- |
| index.html | 601.6 KB | 170.5 KB | 132.2 KB |
| vendor/three.module.js | 1243.1 KB | 250.9 KB | 196.2 KB |
| vendor/colyseus.browser.mjs | 151.2 KB | 26.5 KB | 22.7 KB |
| vendor/socket.io.esm.min.js | 39.8 KB | 12.6 KB | 11.4 KB |
| sw.js + runtime-config.js + manifest | 5.4 KB | 2.3 KB | 1.9 KB |
| **合计（首屏关键路径）** | **2041.1 KB** | **462.7 KB** | **364.3 KB** |

可选（首屏外）：`vendor/socket.io.min.js`、`vendor/colyseus.js`、图标等，原始合计约 115 KB。

## 2. 结论：暂不做场景拆分，先按门槛监控

理由：

1. 关键路径 brotli 后 364 KB，平台默认 brotli + `vendor/*` 7 天缓存后，首屏主要成本只有 `index.html`（132 KB br）与 Three.js（196 KB br）。
2. 现有 `network-matrix.mjs` 已在 3G/离线场景回归；若 3G 首屏仍 < 3s，拆分收益有限。
3. 场景构建（`buildZen/buildCourt/buildOut/buildPagoda`）与多人/UI 强耦合，拆分需要改造构建产物与 `ensureArea`，属 3–5 人日风险项，应放在发布链路稳定之后。

## 3. 弱网实测（network-matrix）

| 场景 | 配置 | 首屏就绪 | 结果 |
| --- | --- | --- | --- |
| 联网预热 | 无节流 | 4.6s（软件渲染 CI 环境） | 通过 |
| 3G 冷启动 | RTT 800ms · 25KB/s（极端弱网，低于真实 3G） | 10.9s | 通过（阈值 240s） |
| 离线进入 | offline | 通过 | 保留本地场景与仪式 |

> 25KB/s 约为 0.2Mbps，真实 3G（1–2Mbps）估算首屏约 2.5–4s；当前关键路径 br 364KB 仍属可接受区间。

## 4. 触发拆分的量化门槛

满足任一即启动 L2 分片：

- `NET_3G=1 node tests/network-matrix.mjs` 首屏 > 3.0s（连续 3 次）。
- `tests/results-first-load.json` 关键路径 br 合计 > 500 KB。
- 真机矩阵中低端 Android 首屏 > 4s。

## 5. 若启动，最小改造方案（保持多人/UI 不动）

1. 把 `buildZen / buildCourt / buildOut / buildPagoda` 从 `buddhist-hall.html` 抽为 `scenes/zen.js` 等 ES module，导出 `build(scene, M, helpers)`。
2. `ensureArea` 改为 `await import('./scenes/' + id + '.js')`，加载时显示场景级 loading（复用现有转场墨幕）。
3. 首屏 chunk 只保留 `hall`；`sw.js` 预缓存列表加入 `scenes/*.js`，版本键沿用 `BUILD_VERSION`。
4. 构建脚本 `build-static.mjs` 增加 `scenes/` 拷贝与 manifest 登记；`first-load-size.mjs` 的 CRITICAL 列表移除场景体积。
5. 验收：首屏 br 关键路径下降 ≥30%，`golden-check` 十张全绿，`functional-smoke` 无错误。

## 6. 已完成的相关优化

- `vendor/*` 长缓存、`index.html`/`sw.js` no-cache（`_headers`、`netlify.toml`、`vercel.json`）。
- 渲染层：阴影/浮尘/香雾按 `QUALITY` 降级；DPR 上限与自适应降分辨率。
- 服务端：快照 100–160ms、兴趣半径多边形剔除、满员分流与排队。
