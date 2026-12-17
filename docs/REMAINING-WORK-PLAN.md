# 剩余工作建议解决方案

> 版本：2026-12-15  
> 前提：C1 捐赠 / 支付已彻底移除；Node + Colyseus 暂定为生产主路径，Cloudflare DO 仅作实验。  
> 原则：一次只推进一项；每项都必须有验收脚本/清单、文档更新和 dist 回归。  
> 进度：**CI + 视觉差异已完成本地实现与验证**，下一项建议真机矩阵或 UGC 审核后台。

## 0. 推进顺序

1. **发布阻断（P0）**：真机矩阵 → 法务终审 → CI + 视觉差异 → 回滚演练 → UGC 审核后台。
2. **质量收口（P1）**：无障碍 → 可观测性 → L2 资源分片 → 四语母语审校。
3. **可选（P2）**：Cloudflare DO 真实账号压测 → 真实音频 / GLB 资产。

建议不要同时改 L2 分片和 CI；先让发布链路稳定，再动大结构。

---

## 1. 真机矩阵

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

> 状态：代码与本地验证已完成（2026-12-15）；GitHub Actions 首次推送后需确认 runner Chrome 与基线渲染一致。

### 目标
让每次提交自动跑回归，并阻止视觉回归。

### 方案
1. 新增根目录 `package.json`（仅测试依赖）：
   - `pngjs`、`pixelmatch`
   - scripts：`test:ui`、`test:visual`、`test:network`
2. 抽取 `tests/chrome-path.mjs`：
   - 支持 `CHROME_PATH`；Linux 用 `google-chrome` / `chromium`，Windows 用现有 Chrome/Edge 路径。
   - 所有测试脚本改为引用该模块，解决 CI 硬编码 Windows 路径。
3. `.github/workflows/ci.yml`：
   - `npm ci --prefix server`
   - 启动 `node server/index.mjs`（固定端口，等 `/health`）
   - `node tests/run-all.mjs --with-network`
   - 单独 job：`NET_2G=1 node tests/network-matrix.mjs`
   - 上传 `tests/results*.json`、截图、失败日志
4. 视觉比对：
   - `tests/compare-baseline.mjs`：读取 `baseline/` 与 `current/`，`pixelmatch` 阈值 0.5%，输出 diff 图。
   - 增加 `?baseline=1` 测试模式：固定法号、隐藏 FPS/随机 toast，避免动态内容误报。
   - 基线更新只允许手动 `--update`。

### 交付物
- `package.json`
- `tests/chrome-path.mjs`
- `tests/compare-baseline.mjs`
- `.github/workflows/ci.yml`

### 验收
- PR 失败时能看到失败用例与 diff 图。
- 连续 3 次 CI 稳定通过（无端口冲突、无随机失败）。

### 工时
- 1–2 人日。

---

## 4. 回滚演练

### 目标
满足 PRD A7「5 分钟内可回滚」。

### 方案
- 使用 `dist/build-manifest.json` 的版本号作为唯一版本标识。
- 补 `deploy/ROLLBACK.md`：
  - Vercel：Promote 上一个 deployment；Netlify：Publish 上一个 deploy。
  - 静态资源版本与 SW 缓存键同步；发布 `skipWaiting` 版本。
  - 回滚后跑 `/health` + `tests/functional-smoke.mjs`。
- 在 staging 做一次演练并记录时间线。

### 验收
- 从发现问题到恢复旧版 ≤5 分钟；回滚后冒烟通过。

### 工时
- 0.5–1 人日。

---

## 5. UGC 审核后台

> 状态：已完成最小后台 API（鉴权 / 列表 / 隐藏 / 恢复 / 删除 / JSONL 日志）；运营 UI 可后续补。

### 目标
让连灯举报不只自动隐藏，还能人工审核、恢复、删除、留痕。

### 方案
- 服务端新增（`ADMIN_TOKEN` 保护）：
  - `GET /api/admin/ugc?room=&status=reported|hidden`
  - `POST /api/admin/ugc/:id/hide`
  - `POST /api/admin/ugc/:id/restore`
  - `POST /api/admin/ugc/:id/delete`
- 审核日志写入 `server/data/moderation.json`（原子写）：
  - 时间、管理员 token 指纹、动作、对象、原因
- 保留现有 3 位不同访客自动隐藏规则；后台可覆盖。
- 最小运营页：`deploy/admin/ugc.html`（token 输入 + 列表），或先提供 curl/脚本。

### 验收
- 举报 → 列表可见 → 隐藏/恢复/删除 → 同殿广播同步。
- 所有操作有日志；无 token 返回 401。

### 工时
- 2–3 人日。

---

## 6. 无障碍审计

### 目标
覆盖 PRD C6 与 WCAG 2.2 AA 的关键项。

### 方案
- 自动：`axe-core` 注入 CDP/Playwright，检查：
  - 颜色对比度、表单标签、aria、焦点顺序、按钮名称。
- 手动：
  - iOS VoiceOver、Android TalkBack 朗读主流程。
  - 键盘 Tab 顺序、Esc 关闭面板、焦点返回。
  - `prefers-reduced-motion` 与「减弱动效」一致。
- 输出 `tests/A11Y-REPORT.md` + 问题清单。

### 验收
- 无 critical/serious axe 问题；主流程可键盘完成。
- 对比度达到 4.5:1（大字号 3:1）。

### 工时
- 1–2 人日。

---

## 7. 可观测性看板

### 目标
把已有 `/api/metrics/summary`、`/health` 变成可告警的运营视图。

### 方案
- 网关新增 `/metrics`（Prometheus 文本）：
  - online、rooms、queue length、join p50/p95、crash rate、load p50/p95。
- 方案 A（低成本）：Grafana + Prometheus 抓取。
- 方案 B（无额外服务）：Cloudflare/Vercel 日志 + 每日汇总脚本。
- 告警阈值：
  - 崩溃率 >1%、P95 入殿 >2s、排队 >100、`/health` 连续失败。

### 验收
- 看板能看到在线/排队/帧率/崩溃；模拟故障能触发告警。

### 工时
- 1–2 人日 + 监控资源。

---

## 8. L2 资源分片

### 目标
降低首屏体积；当前 `dist/index.html` 约 532KB，Three.js 约 1.27MB。

### 方案
- 先测量：4G / 3G 首屏、缓存命中、场景切换耗时。
- 若首屏仍 >3s，再做：
  - 把 `buildZen / buildCourt / buildOut / buildPagoda` 拆成独立 ES module；
  - `ensureArea` 改为动态 `import()`，按场景加载；
  - 保留大殿为首屏 chunk；
  - 构建脚本输出 `areas/*.js` + 预加载提示。
- 注意：当前单文件强耦合，拆分要逐步进行，先拆场景构建，不动多人/UI。

### 验收
- 首屏 JS 减少 ≥30%；切换场景有独立 loading；现有回归全通过。

### 工时
- 3–5 人日（建议在 P0 之后）。

---

## 9. 四语母语审校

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

按以下顺序逐一开任务：

1. **真机矩阵**（需要设备/云测账号）
2. **CI + 视觉差异**（代码内可完成，建议先做）
3. **回滚演练**
4. **UGC 审核后台**
5. **法务终审**（并行准备 DATA-MAP）
6. **无障碍审计**
7. **可观测性**
8. **L2 分片**
9. **四语审校**
10. **DO / 真实资产**（按业务决定）

如果只能先做一件，建议先做 **CI + 视觉差异**：它能把后续每一项的回归成本降下来。
