# 剩余工作建议解决方案

> 版本：2026-12-20
> 前提：C1 捐赠 / 支付已彻底移除；Node + Colyseus 暂定为生产主路径，Cloudflare DO 仅作实验。
> 原则：一次只推进一项；每项都必须有验收脚本/清单、文档更新和 dist 回归。
> 进度（2026-12-20）：CI（含 golden/ops/a11y job）、UGC 审核后台、回滚演练、DATA-MAP、可观测性 /metrics、无障碍自动化审计、L2 首屏画像、零依赖看板、减弱动效跟随系统、审校导出包、设备检查表、legal 版本行均已完成；剩余项依赖真机/法务/云账号或母语审校。

## 0. 推进顺序

1. **发布阻断（P0）**：真机矩阵 → 法务终审 → CI + 视觉差异 → 回滚演练 → UGC 审核后台。
2. **质量收口（P1）**：无障碍 → 可观测性 → L2 资源分片 → 四语母语审校。
3. **可选（P2）**：Cloudflare DO 真实账号压测 → 真实音频 / GLB 资产。

建议不要同时改 L2 分片和 CI；先让发布链路稳定，再动大结构。

---

## 1. 真机矩阵

> 状态：检查表模板已完成（`tests/DEVICE-MATRIX-CHECKLIST.md`，含 7 台设备、结果 JSON 约定、失败处理）；真机执行待设备或云测账号。现有自动化结论均为 Chrome/CDP 仿真。

### 目标
把现有 Chrome/CDP 仿真结论替换为真机结论，覆盖 PRD §9.1。

### 方案
- **云测优先**：BrowserStack / 华为云测，至少：
  - iPhone 12/13/14 Safari（竖/横）
  - iPhone SE 375×667
  - Android 中端 Chrome + 微信 WebView（360×640、393×873）
  - iPad 10 / iPad Pro（竖/横）
- **本机补充**：
  - Android：`chrome://inspect` 远程调试，记录 FPS、JS 堆、GPU。
  - iOS：Safari Web Inspector，检查 `env(safe-area-inset-*)`、音频解锁、侧滑返回。
- 建立 `tests/DEVICE-MATRIX-CHECKLIST.md`，每台设备记录：
  - 首屏时间、FPS、JS 堆、WebGL 版本
  - 安全区、横竖屏切换、双指缩放、摇杆/点击移动
  - 音频解锁、震动降级、分享、Wake Lock
  - 截图：主界面、共修面板、塔院、隐私面板

### 交付物
- `tests/DEVICE-MATRIX-CHECKLIST.md`
- `tests/results-device-real/*.json` + 截图
- `tests/MOBILE-TEST-REPORT.md` 新增「真机矩阵」章节

### 验收
- PRD §9.1 全部设备通过；无关键按钮遮挡、无横向溢出。
- iPhone Safari / 微信 iOS 无音频/手势阻断。
- 低端 Android 稳定 ≥25fps；记录实测值。

### 依赖 / 工时
- 需要真机或云测账号；1–2 人日 + 设备租用。

---

## 2. 法务终审

> 状态：`docs/DATA-MAP.md` 已完成；legal 面板已加「版本 v1.0 · 生效日期 2026-12-20」（四语键 `legal.meta`）；等待法务书面确认该日期与文案。

### 目标
让隐私政策、用户协议、非宗教声明、数据说明可对外发布。

### 方案
- 输出 `docs/DATA-MAP.md`：
  - 匿名 `sid`、法号、形象、位置、UGC、埋点、静坐/功课本地数据
  - 存储位置（localStorage / `collective.json` / metrics.json）
  - 保留期、删除/重置路径
- 法务逐条核对 PRD C1–C5：
  - 无捐赠/支付/功德簿
  - 非宗教定位
  - 素材许可
  - 隐私最小化
  - 未成年人保护
- 隐私政策增加版本号与生效日期；应用内保留「重置匿名 ID / 清除本地数据」。
- UGC 增加举报、屏蔽、删除的运营说明。

### 交付物
- `docs/DATA-MAP.md`
- 法务签字的合规检查表
- 更新后的 legal 面板文案（四语）

### 验收
- 法务书面通过；禁用词扫描无阻断项。
- 隐私政策与实际数据流一致。

### 依赖 / 工时
- 外部法务 3–5 个工作日；内部准备 0.5 人日。

---

## 3. CI + 视觉差异

> 状态：**已在 GitHub Actions 实测通过**（2026-12-21）：smoke/device/network/ops/a11y 通过，golden/visual 因 Linux 软件渲染与本地基线不同为提示性失败；2026-12-20 新增 `ops` / `golden` / `a11y` 三个 job；GitHub Actions 首次推送后需确认 runner Chrome 与基线渲染一致。

### 目标
让每次提交自动跑回归，并阻止视觉回归。

### 方案
1. 根目录 `package.json`（仅测试依赖）：`pngjs`、`pixelmatch`、`axe-core`；scripts：`test:ui`、`test:visual`、`test:golden`、`test:a11y`、`test:admin`、`test:metrics`、`test:rollback`、`test:size`。
2. `tests/chrome-path.mjs`：支持 `CHROME_PATH`；Linux 用 `google-chrome` / `chromium`，Windows 用现有 Chrome/Edge 路径。
3. `.github/workflows/ui.yml`：
   - `npm ci` + `npm ci --prefix server`
   - `tests/ci-run-test.ps1` 启动网关并等待 `/health`
   - smoke / device / network / visual / ops / golden / a11y 七个 job
   - 上传 `tests/results*.json`、截图、失败日志
4. 视觉比对：
   - `tests/compare-baseline.mjs`：`pixelmatch` 阈值 0.5%，输出 diff 图。
   - `?baseline=1` 固定法号、帧率与随机数；golden-check 额外自动跳过新手引导。
   - 基线更新只允许手动 `--update`。

### 交付物
- `package.json`、`tests/chrome-path.mjs`、`tests/compare-baseline.mjs`、`.github/workflows/ui.yml`

### 验收
- PR 失败时能看到失败用例与 diff 图。
- 连续 3 次 CI 稳定通过（无端口冲突、无随机失败）。

### 工时
- 1–2 人日（本地已完成，剩余为首次推送后的稳定性观察）。

---

## 4. 回滚演练

> 状态：本地演练 128–154ms 全绿；**云端演练已完成**（GitHub Pages 重跑旧/新部署：回滚 9 s、前滚 73 s，见 `deploy/ROLLBACK.md` §7）。

### 目标
满足 PRD A7「5 分钟内可回滚」。

### 方案
- 使用 `dist/build-manifest.json` 的版本号作为唯一版本标识。
- `deploy/ROLLBACK.md`：Vercel/Netlify/Cloudflare Pages 操作步骤、SW 缓存说明、回滚后验证命令。
- `tests/rollback-drill.mjs`：构建 A → 快照 → 构建 B → 还原 A → 校验版本/哈希/可启动 → 断言 ≤5 分钟。
- 在 staging 做一次演练并记录时间线。

### 验收
- 从发现问题到恢复旧版 ≤5 分钟；回滚后冒烟通过。

### 工时
- 0.5–1 人日（本地已完成，staging 0.5 人日）。

---

## 5. UGC 审核后台

> 状态：API + 运营页 `deploy/admin/ugc.html`（网关 `/admin/ugc.html`）+ `tests/admin-ugc-smoke.mjs` 14 项全绿，含举报自动隐藏、恢复、删除与日志留痕。

### 目标
让连灯举报不只自动隐藏，还能人工审核、恢复、删除、留痕。

### 方案
- 服务端（`ADMIN_TOKEN` 保护）：
  - `GET /api/admin/ugc?room=&status=reported|hidden`
  - `POST /api/admin/ugc/:id/hide|restore|delete`
- 审核日志写入 `server/data/moderation.jsonl`（追加写）：时间、动作、对象、原因；不记录 token 原文。
- 保留现有 3 位不同访客自动隐藏规则；后台可覆盖。
- 运营页：令牌输入、房间切换、列表（举报数/状态）、隐藏/恢复/删除、操作日志提示。

### 验收
- 举报 → 列表可见 → 隐藏/恢复/删除 → 同殿广播同步。
- 所有操作有日志；无 token 返回 401。

### 工时
- 2–3 人日（已完成，可继续补权限分级与分页）。

---

## 6. 无障碍审计

> 状态：`tests/a11y-audit.mjs` 已覆盖 7 个界面状态（axe-core WCAG 2.0/2.1/2.2 AA + 键盘 Tab/Esc），当前 0 违规；`docs/A11Y-REPORT.md` 自动生成。已支持系统 `prefers-reduced-motion`（未手动设置时自动减弱动效，审计内断言 `body.reduce-motion`）。VoiceOver/TalkBack 人工项待执行。

### 目标
覆盖 PRD C6 与 WCAG 2.2 AA 的关键项。

### 方案
- 自动：`tests/a11y-audit.mjs` 注入 axe-core，检查对比度、表单标签、aria、按钮名称、目标尺寸。
- 键盘：Tab 焦点序列、Esc 关闭面板（已实现 more/legal/guide 关闭）。
- 手动：iOS VoiceOver、Android TalkBack 朗读主流程；`prefers-reduced-motion` 实机观感。
- 输出 `docs/A11Y-REPORT.md` + `tests/results-a11y.json`。

### 验收
- 无 critical/serious axe 问题；主流程可键盘完成。
- 对比度达到 4.5:1（大字号 3:1）。

### 工时
- 1–2 人日（自动部分已完成；人工 0.5 人日）。

---

## 7. 可观测性看板

> 状态：网关已提供 Prometheus `/metrics`（在线/房间/排队/实例/崩溃率/FPS/加载分位/按设备），`tests/metrics-smoke.mjs` 全绿；新增零依赖看板 `deploy/admin/metrics.html`（网关 `/admin/metrics.html`，10s 刷新在线/排队/崩溃率/FPS/加载分位/实例/Top 错误）。云端 Worker 已上线 `/metrics`（Prometheus）；`Cloud Monitor` 工作流每 30 分钟巡检并在异常时自动建 issue（已实测）；Grafana 面板可直接抓取。

### 目标
把已有 `/api/metrics/summary`、`/health` 变成可告警的运营视图。

### 方案
- 网关 `/metrics`（Prometheus 文本）：`chan_online_current`、`chan_rooms_current`、`chan_queue_length`、`chan_workers_ready`、`chan_crash_rate`、`chan_fps_p50/p95`、`chan_load_p50/p95_ms`、`chan_sessions_by_device{device}`。
- 方案 A（低成本）：Grafana + Prometheus 抓取。
- 方案 B（无额外服务）：Cloudflare/Vercel 日志 + 每日汇总脚本。
- 告警阈值：崩溃率 >1%、P95 入殿 >2s、排队 >100、`/health` 连续失败。

### 验收
- 看板能看到在线/排队/帧率/崩溃；模拟故障能触发告警。

### 工时
- 1–2 人日 + 监控资源（端点与冒烟已完成）。

---

## 8. L2 资源分片

> 状态：`tests/first-load-size.mjs` 实测关键路径 gzip 463.0KB / brotli 364.5KB；决策见 `docs/PERF-L2-DECISION.md`——暂不拆分，触发门槛为 3G 首屏 >3s 或 br 关键路径 >500KB。

### 目标
降低首屏体积；当前 `dist/index.html` 约 602KB，Three.js 约 1.24MB。

### 方案
- 先测量：`node tests/first-load-size.mjs`（原始/gzip/brotli）+ `network-matrix.mjs`（3G/离线）。
- 达标后若仍需优化：
  - 把 `buildZen / buildCourt / buildOut / buildPagoda` 拆成独立 ES module；
  - `ensureArea` 改为动态 `import()`，按场景加载；
  - 保留大殿为首屏 chunk；
  - 构建脚本输出 `scenes/*.js` + 预加载提示。
- 注意：当前单文件强耦合，拆分要逐步进行，先拆场景构建，不动多人/UI。

### 验收
- 首屏 JS 减少 ≥30%；切换场景有独立 loading；现有回归全通过。

### 工时
- 3–5 人日（建议在 P0 之后）。

---

## 9. 四语母语审校

> 状态：审校包已生成（`node i18n/export-review.mjs` → `i18n/review/{en,ja,ko}-review.csv` + `summary.json`），术语表与流程见 `docs/I18N-GLOSSARY.md`；母语审校待外部。

### 目标
提升英/日/韩文案自然度，避免机翻痕迹。

### 方案
- 导出 `i18n/locales/*.json` 给母语审校；
- 建立术语表：法号、共修、连灯、搬瓦、上香、静坐、回向等；
- 审校后回填 `translations.json`，跑 `node i18n/build.mjs`；
- 截图复核长文案换行。

### 验收
- 四语关键 UI 无溢出；母语审校签字。

### 工时
- 外部 2–3 人日。

---

## 10. Cloudflare DO 真实账号压测（可选）

### 目标
仅当业务决定启用 DO 时执行；否则保持 Node 生产路径。

### 方案
- 部署 staging DO + D1，配置 `ALLOWED_ORIGINS`、`MAX_ROOMS`；
- 适配 DO 协议的压测客户端（现有 load-test 是 Colyseus 客户端，不能直接用）；
- 50/100 客户端，多地域探针，记录 join p50/p95、错误率、D1 延迟；
- 与 Node 网关结果对比后再决定是否灰度。

### 验收
- 50 客户端 0 错误；P95 入殿可接受；无 D1 写放大。

### 工时
- 3–5 人日 + Cloudflare 账号。

---

## 11. 真实资产（可选）

- 若替换音频/GLB：先采购或选 CC0，登记 `docs/ASSET-LEDGER.md`「替换记录」。
- 更新 legal 面板「素材与许可」，重新生成 `dist/LICENSES/`。
- 不替换也可以发布；当前程序化资产已合规。

---

## 建议的第一轮执行

1. **真机矩阵**（需要设备/云测账号）
2. **CI 稳定性观察**（首次推送后确认 3 次全绿）
3. **回滚 staging 演练**
4. **法务终审**（DATA-MAP 已就绪）
5. **VoiceOver / TalkBack 人工审计**
6. **可观测性看板接入**
7. **四语审校**
8. **L2 分片**（仅在门槛触发时）
9. **DO / 真实资产**（按业务决定）
