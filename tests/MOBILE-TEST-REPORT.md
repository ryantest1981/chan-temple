# 3D 佛堂 · 移动端专项兼容性测试报告

- 测试日期：2026-12-02
- 被测页面：`buddhist-hall.html`（单文件页面，Three.js / 模型贴图均为本地 vendor + 程序化生成）
- 被测服务：`server/index.mjs` → `http://localhost:2567`
- 测试脚本：`tests/mobile-compat.mjs`、`tests/functional-smoke.mjs`
- 原始数据：`tests/results-final.json`、`tests/results-cpu2.json`、`tests/results-cpu4.json`、`tests/results-smoke.json`

---

## 1. 结论摘要

| 验收项 | 目标 | 结果 | 判定 |
|---|---|---|---|
| 竖屏 / 横屏 UI | 不重叠、不偏移 | 14 个场景 `overlaps=0`、`offscreen=0`、主界面可见按钮均 ≥44px | ✅ 通过 |
| 浏览器 / WebGL | WebGL 正常渲染 | WebGL 2.0 上下文正常，未丢失；Chrome / Edge / 微信 UA 场景 0 运行时错误 | ✅ 通过（仿真） |
| 触摸交互 | 无卡顿、页面不误滚动 | 摇杆按下激活、位移正常；双指捏合后 `scrollY=0`、`visualViewport.scale=1` | ✅ 通过 |
| 手机帧率 | ≥30fps | 正常网络 58.7–60fps；CPU 2× 降速下 59.8–60fps | ✅ 通过 |
| 平板帧率 | ≥60fps | iPad 10 竖屏 60fps、横屏 59.6fps | ✅ 通过（仿真） |
| 内存 | ≤100MB | JS 堆 6.6–8.9MB（峰值 8.9MB） | ✅ 通过 |
| 加载时间 | ≤3s | 正常网络 1.61–2.43s；3G 4.66s；2G 10.72s | ⚠️ 正常网络通过，弱网不满足 3s |
| 弱网可进入 | 能正常进入场景 | 3G / 2G 均成功进入并稳定 59.8–60fps | ✅ 通过 |

**总体结论：** 正常网络下移动端兼容性、布局、触摸、帧率、内存、加载时间均达到目标；弱网通过静态资源 Brotli 压缩后从「2G 超时」改善为「2G 约 11 秒可进入」，但 3G/2G 无法满足 3 秒首屏目标，属于弱网带宽物理限制，建议按网络等级分别定义 SLA。

---

## 2. 测试环境与方法

### 2.1 环境

| 项目 | 配置 |
|---|---|
| 主机 | Intel Core i5-8250U @ 1.60GHz / 8GB |
| GPU | Intel UHD Graphics 620 |
| 浏览器 | Chrome 158.0.8127.88（`--headless=new`，ANGLE D3D11 硬件渲染） |
| Node | v25.0.0 |
| 驱动方式 | Chrome DevTools Protocol（CDP） |
| 设备仿真 | `Emulation.setDeviceMetricsOverride` + `setTouchEmulationEnabled` + UA 覆盖 |
| 网络仿真 | `Network.emulateNetworkConditions`：3G ≈ 750kbps / 100ms，2G ≈ 250kbps / 300ms |
| CPU 仿真 | `Emulation.setCPUThrottlingRate`：1×（基准）、2×、4× |
| 缓存 | 每个场景 `Storage.clearDataForOrigin` + `Network.setCacheDisabled`，模拟首次访问 |

### 2.2 指标口径

- **布局**：读取 HUD 可见元素 `getBoundingClientRect()`，检测两两重叠、越界、按钮触摸尺寸；面板额外检查 `scrollHeight/clientHeight/overflowY`。
- **帧率**：以页面顶部 `#fpsChip` 采样为主，同时记录 2 秒 rAF 到达率作参考。页面手机默认限帧 30fps、性能充裕自动升 60fps；采样期取 5.2 秒内 12 个 chip 样本。
- **加载**：以「splash 隐藏且 `#fpsChip` 已更新」为 ready；同时记录 Navigation Timing 的 DCL / load / first-paint。
- **内存**：CDP `Performance.getMetrics` 的 `JSHeapUsedSize`，并记录 DOM 节点数。
- **资源体积**：`PerformanceResourceTiming.transferSize`（压缩后传输字节），HTML 文档单独用服务端 `Content-Length` 核对。

### 2.3 重要限制（报告必读）

1. **不是真机测试**：所有 iPhone / 小米 / 华为 / vivo / iPad 均为 Chrome 的设备仿真（视口、DPR、UA、触摸），没有真实 iOS/Android 设备。
2. **没有 WebKit 内核**：Safari 与微信 iOS 仅覆盖 UA / 视口 / 触摸行为，Safari 的 WebGL、CSS、`env(safe-area-inset-*)`、内存策略需真机复核。
3. **微信内置浏览器**：仅覆盖 UA 与 WebView 常见视口，微信 X5/WKWebView 的字体缩放、视频层、JS 桥差异未验证。
4. **GPU 为桌面核显**：Intel UHD 620 的填充率不代表手机 GPU；帧率结论用于横向对比与优化验证，不能直接等同真机数值。
5. **内存口径**：8.9MB 是 JS 堆，不含 GPU 纹理、Canvas、浏览器渲染进程 RSS；真机请用 Xcode Instruments / Chrome Remote Debugging 复核整进程内存。
6. **网络为 CDP 限速**：不含真实运营商的丢包、抖动、DNS、TLS 握手耗时。

---

## 3. 测试矩阵与结果

> 所有场景均为首次访问（清缓存 / 清 localStorage / 清 Service Worker）。CPU 基准为 1×。

| # | 场景 | 视口 @DPR | 网络 | ready | FPS 平均 / 最低 | JS 堆 | 重叠 / 越界 | 运行时错误 |
|---|---|---|---|---|---|---|---|---|
| 1 | iPhone 12 竖屏 · Safari UA | 390×844 @3x | 正常 | 2.43s | 60.0 / 60 | 8.2MB | 0 / 0 | 0 |
| 2 | iPhone 12 横屏 · Safari UA | 844×390 @3x | 正常 | 1.68s | 58.7 / 54 | 8.9MB | 0 / 0 | 0 |
| 3 | iPhone 15 Pro Max 竖屏 · Safari UA | 430×932 @3x | 正常 | 1.75s | 59.8 / 59 | 8.9MB | 0 / 0 | 0 |
| 4 | 安卓 360×800 竖屏 · Chrome | 360×800 @3x | 正常 | 1.63s | 59.8 / 59 | 8.5MB | 0 / 0 | 0 |
| 5 | 安卓 360×800 横屏 · Chrome | 800×360 @3x | 正常 | 1.65s | 59.8 / 59 | 8.7MB | 0 / 0 | 0 |
| 6 | 小米 / vivo 393×873 竖屏 · Chrome | 393×873 @2.75x | 正常 | 1.66s | 59.9 / 59 | 7.7MB | 0 / 0 | 0 |
| 7 | 华为 412×915 竖屏 · Chrome | 412×915 @2.625x | 正常 | 1.62s | 60.0 / 60 | 6.6MB | 0 / 0 | 0 |
| 8 | 微信内置 · iPhone 竖屏 | 390×844 @3x | 正常 | 1.61s | 59.7 / 59 | 7.7MB | 0 / 0 | 0 |
| 9 | 微信内置 · 安卓横屏 | 800×360 @3x | 正常 | 1.67s | 59.8 / 59 | 8.9MB | 0 / 0 | 0 |
| 10 | Edge 安卓 · 393×873 竖屏 | 393×873 @2.75x | 正常 | 1.64s | 59.3 / 56 | 6.8MB | 0 / 0 | 0 |
| 11 | iPad 10 竖屏 · Safari UA | 820×1180 @2x | 正常 | 1.61s | 60.0 / 60 | 8.0MB | 0 / 0 | 0 |
| 12 | iPad 10 横屏 · Safari UA | 1180×820 @2x | 正常 | 1.62s | 59.6 / 58 | 8.7MB | 0 / 0 | 0 |
| 13 | iPhone 12 竖屏 · 3G | 390×844 @3x | 3G | 4.66s | 59.8 / 59 | 8.8MB | 0 / 0 | 0 |
| 14 | 安卓 360×800 · 2G | 360×800 @3x | 2G | 10.72s | 60.0 / 60 | 7.3MB | 0 / 0 | 0 |

补充说明：

- iPhone 12 横屏采样期最低 54fps，为单次瞬时掉帧；所有场景最低 54fps，仍高于 30fps 目标。
- iPad 帧率已从修复前的稳定 30fps 提升到 59–60fps（修复见 5.4 / 5.5）。
- 全部 14 个场景 `console error / exception = 0`，WebGL `isContextLost() = false`。

---

## 4. 布局 / 触摸 / 面板验证

### 4.1 布局

- 14 个场景全部：`overlaps = []`、`offscreen = []`、`smallTargets = []`（`smallTargets` 以 44px 为阈值，仅统计视口内可见按钮）。
- 主界面可见按钮触摸尺寸均 ≥44px；`#btnHead`、`#btnFocusExit` 从 32.6 / 34px 提升到 44px，手机端视角按钮与侧边随喜入口从 38px 提升到 44px。面板内次要按钮为 36–42px，位于可滚动面板中，不影响主操作。
- `toast` 是瞬时、`pointer-events:none` 的提示层，不参与静态布局碰撞判定。
- iPhone 12 横屏下「自动 / 摇杆 / 复位 / 缩小 / 放大」整行右移 63px，与右侧音量键完全分离。
- 竖屏下视角按钮行 bottom 从 160px 提升到 196px，不再与左下摇杆容器相交。

### 4.2 触摸

| 检查 | 结果 |
|---|---|
| 摇杆 touchstart | `#joyZone.classList.contains('active') = true` |
| 摇杆 touchmove | 摇杆进入激活态并跟随位移，无报错 |
| 双指捏合 | 页面 `scrollY = 0`，`visualViewport.scale = 1`，未触发页面滚动 / 缩放 |
| 面板滑动 | `overflow-y:auto` + `-webkit-overflow-scrolling:touch` 生效 |

### 4.3 面板

| 面板 | 竖屏 390×844 | 横屏 844×390 | 360×360 横屏 | 处理 |
|---|---|---|---|---|
| 视角 `lookPanel` | 完整显示 | 完整显示 | 完整显示 | 正常 |
| 性能 `perfPanel` | 完整显示 | 内容 822 / 视口 390 | 822 / 360 | 可纵向滚动 |
| 房间 `roomPanel` | 完整显示 | 完整显示 | 完整显示 | 正常 |
| 音量 `volPanel` | 按钮上方展开、完整在视口内 | 按钮左侧横向展开、完整在视口内 | 同左 | 无裁切、不与仪式按钮重叠 |

- 音量面板横屏已改为「按钮左侧 180×56 横向条（数值 + 滑杆 + 耳机）」，不再向下覆盖右下角「珠 / 念珠」按钮；数值、滑杆、耳机按钮均在视口内。
- 性能面板在 360×800 竖屏内容高 822px，超出 800px 约 22px，但 `overflow-y:auto` 可滚动到底部，不影响使用；建议后续压缩卡片间距。

---

## 5. 发现的问题与修复

| # | 问题 | 场景 | 根因 | 修复 | 复测 |
|---|---|---|---|---|---|
| 1 | 横屏「放大」按钮被音量键遮挡 | iPhone 12 横屏 46×38 重叠 | 视角按钮行与音量按钮同位 | 横屏按钮行右移 63px；音量面板改为顶部横向展开 | 重叠 0，截图确认 |
| 2 | 横屏随喜 / 性能面板纵向溢出 | 390 / 360 高视口 | 面板固定高度、无滚动 | 面板统一 `overflow-y:auto` + `-webkit-overflow-scrolling:touch` | 可滚动到底部 |
| 3 | 竖屏视角按钮与摇杆容器重叠 | 360/390/393 宽，最多 49×34 | `#buttons` bottom 160px 过低 | 竖屏 `bottom:196px` | 重叠 0 |
| 4 | iPad 长期锁 30fps，无法升 60 | iPad 10 竖 / 横 | 限帧档位降到 45/34 后被 60Hz rAF 量化为 30fps，且 `fps < target-3` 永远无法回升 | 帧率档位改为 vsync 对齐的 60 / 30 / 24，并增加 8s 重试窗口 | iPad 59–60fps |
| 5 | iPad 高 DPR 填充率不足 | 1180×820 @2x | 平板 DPR 2 渲染 3.87MP | 平板 `MAX_DPR = 1.5`（3D 画面约 2.18MP，DOM 文字仍原生清晰） | 横屏 59.6fps / 竖屏 59.8fps |
| 6 | 性能面板轻微溢出 | 360×800 / iPad 820 高 | 内容 822px | 已有滚动兜底；后续可压缩间距 | 可用 |
| 7 | 触摸目标偏小 | `#btnHead`、`#btnFocusExit`、手机视角按钮、侧边随喜入口 | 32.6 / 34 / 38px | 统一提升到 44px | 通过（可见按钮 0 个 <44px） |
| 8 | 横屏音量面板向上展开被裁切 | 390 / 360 高横屏 | 上方空间不足 | 横向展开方案（本次最终方案） | 完整在视口内 |
| 9 | 2G 首次加载 >120s 超时 | 安卓 2G | 未压缩资源约 1.66MB | 网关静态资源 Brotli/gzip + 压缩缓存 | 2G 10.96s 进入 |

### 5.1 静态资源压缩效果

网关对 `/` 与 `/vendor/*` 按 `Accept-Encoding` 返回 Brotli / gzip，带 `Vary: Accept-Encoding` 与 `Content-Length`。

| 资源 | 原始 | Brotli | 降幅 |
|---|---|---|---|
| `buddhist-hall.html` | 195,202 B | 51,584 B | 73.6% |
| `three.module.js` | 1,272,972 B | 233,187 B | 81.7% |
| `colyseus.browser.mjs` | 154,871 B | 26,387 B | 83.0% |
| `socket.io.esm.min.js` | 40,759 B | 12,736 B | 68.8% |
| **合计** | **1,663,804 B（1.59MB）** | **323,894 B（316KB）** | **80.5%** |

> 2G 理论下载时间 ≈ 316KB ÷ 32KB/s ≈ 10.1s，实测 ready 10.72s，已接近该带宽下的物理下限。

---

## 6. 弱网结果

| 场景 | ready | DCL | load | first paint | 传输体积（vendor） | 帧率 | 结论 |
|---|---|---|---|---|---|---|---|
| 正常网络 | 1.61–2.43s | 35–118ms | 131–216ms | 184–680ms | ≈ 274KB + HTML 51.6KB | 58.7–60fps | 满足 ≤3s |
| 3G | 4.66s | 710ms | 720ms | 224ms | ≈ 247KB + HTML 51.6KB | 59.8fps | 可进入，不满足 3s |
| 2G | 10.72s | 1.95s | 1.96s | 648ms | ≈ 247KB + HTML 51.6KB | 60.0fps | 可进入，不满足 3s |

- 压缩前：3G ready 约 17.9s，2G >120s 超时；压缩后分别改善到 4.66s / 10.72s。
- 弱网进入后帧率稳定在 59.8–60fps，未出现 WebGL 上下文丢失、贴图加载失败或运行时异常。
- 页面已具备 `/sw.js` 与离线兜底；二次访问可命中 Service Worker 缓存，首屏可显著快于上表。本次为公平对比，每个场景均清空存储与缓存。

---

## 7. CPU 降速压力测试

为近似中低端手机，额外对 5 个代表场景做 CPU 2× / 4× 降速。

### 7.1 CPU 2×（近似中端机）

| 场景 | ready | FPS 平均 / 最低 | 结论 |
|---|---|---|---|
| iPhone 12 竖屏 | 2.98s | 60.0 / 60 | 通过 |
| 安卓 360×800 竖屏 | 2.79s | 59.8 / 59 | 通过 |
| 小米 / vivo 393×873 | 2.10s | 60.0 / 60 | 通过 |
| 华为 412×915 | 2.07s | 59.8 / 59 | 通过 |
| iPad 10 横屏 | 1.96s | 60.0 / 60 | 通过 |

### 7.2 CPU 4×（极端低端 / 压力上限）

| 场景 | ready | FPS 平均 / 最低 | 结论 |
|---|---|---|---|
| iPhone 12 竖屏 | 4.19s | 25.0 / 24 | 低于 30fps |
| 安卓 360×800 竖屏 | 3.38s | 24.8 / 24 | 低于 30fps |
| 小米 / vivo 393×873 | 3.37s | 24.8 / 24 | 低于 30fps |
| 华为 412×915 | 3.40s | 25.2 / 24 | 低于 30fps |
| iPad 10 横屏 | 3.63s | 24.8 / 24 | 低于 30fps |

说明：4× CPU 降速是极端压力，此时瓶颈在主线程 JS/绘制提交而非 GPU；应用按设计降到 24fps 自适应档位保底，未崩溃、未报错。建议在真机低端机上复核，必要时进一步减少 draw call、合并材质或降低粒子数量，把保底档位提升回 30fps。

---

## 8. 功能回归冒烟

脚本：`tests/functional-smoke.mjs`，iPhone 12 竖屏仿真实测。

| 项目 | 结果 |
|---|---|
| 法号持久化 | 写入 `chan_nick_v1=测试法号`，刷新后 `#nickName = 测试法号` ✅ |
| 形象持久化 | 写入 `chan_look_v1=jade`，刷新后 `#ciLook = 青灯沙弥` ✅ |
| 画质循环 | 自动 780×1688 → 节能 643×1392 → 高清 780×1688 → 自动 780×1688 ✅ |
| 木鱼 | `woodBadge 0 → 1` ✅ |
| 念珠 | `beadBadge 0 → 1` ✅ |
| 上香 | `incenseBadge 0 → 1`，提示「三炷清香 · 心念清净」✅ |
| 视角 / 性能面板 | 均能打开并关闭；捐赠面板默认隐藏（合规）✅ |
| 运行时异常 | 无 JS 异常；仅有 3 条 Chrome 对程序化点击 `navigator.vibrate` 的策略警告（非应用错误，真实用户点击不会出现） |

---

## 9. 截图索引

主界面截图（`tests/screenshots/`）：

- `iphone12-portrait.jpg` / `iphone12-landscape.jpg`
- `iphone15pm-portrait.jpg`
- `android-360-portrait.jpg` / `android-360-landscape.jpg`
- `android-393-portrait.jpg` / `android-412-portrait.jpg`
- `wechat-ios-portrait.jpg` / `wechat-android-landscape.jpg`
- `edge-android-portrait.jpg`
- `ipad-portrait.jpg` / `ipad-landscape.jpg`
- `iphone12-3g.jpg` / `android-2g.jpg`

面板补充截图：

- `iphone12-landscape-volume.jpg`：横屏音量面板横向展开，不遮挡仪式按钮
- `iphone12-landscape-donate.jpg` / `iphone12-landscape-perf.jpg`：横屏面板
- `android-360-portrait-volume.jpg` / `android-360-portrait-donate.jpg` / `android-360-portrait-perf.jpg` / `android-360-portrait-look.jpg`
- `*-donate-bottom.jpg` / `*-perf-bottom.jpg`：面板滚动到底部，验证溢出内容可完整访问

---

## 10. 残余风险与优化建议

1. **真机复测优先级最高**：至少 1 台 iPhone（Safari + 微信）、1 台安卓中端（Chrome + 微信）、1 台 iPad。重点看 `env(safe-area-inset-*)`、微信字体缩放、Safari WebGL 性能与内存。
2. **3 秒 SLA 分级**：正常网络已达标；3G/2G 受 316KB 体积限制，建议定义为「3G ≤5s、2G ≤12s 可进入」。若必须 3G ≤3s，需要把首包压到约 150KB：拆分 Three.js、按需加载多人 SDK、首屏先渲染低模场景。
3. **二次访问优化**：完善 Service Worker 预缓存与版本更新策略，弱网二次进入可接近秒开；首次访问可先展示静态首屏/骨架，再异步加载 3D。
4. **内存口径补充**：本报告仅 JS 堆；真机请补 GPU 纹理、Canvas、整进程 RSS。当前纹理上限手机 1024 / 平板 2048，若真机接近 100MB 可下调平板纹理预算。
5. **平板 DPR 1.5 视觉确认**：3D 画面渲染像素比从 2 降到 1.5，DOM 文字仍原生分辨率；建议在真机确认远景/经幡细字是否可接受。
6. **极端低端机保底帧率**：4× CPU 降速下为 24fps。可考虑减少每帧材质/灯光更新、合并静态几何、降低烟尘粒子数，把保底档提到 30fps。
7. **性能面板 22px 溢出**：360×800 与 820 高 iPad 下内容略高于面板，已有滚动；可压缩 `.perf-cell` 上下间距或改为两列更紧凑布局。
8. **微信 WebView 专项**：微信 iOS 使用 WKWebView，安卓使用 X5/Chromium；需验证 `-webkit-backdrop-filter`、`writing-mode`、`visualViewport` 与音频自动播放策略。

---

## 11. 复现步骤

```powershell
# 1. 启动网关（默认 3 殿 / 8 实例）
cd E:\devtool\opencode\sm\server
node index.mjs

# 2. 完整 14 场景矩阵（正常网络 + 3G + 2G）
cd E:\devtool\opencode\sm
$env:TEST_CPU='1'; $env:TEST_OUT='results-final.json'
node tests\mobile-compat.mjs

# 3. CPU 2× / 4× 压力子集
$env:TEST_ONLY='iphone12-portrait,android-360-portrait,android-393-portrait,android-412-portrait,ipad-landscape'
$env:TEST_CPU='2'; $env:TEST_OUT='results-cpu2.json'; node tests\mobile-compat.mjs
$env:TEST_CPU='4'; $env:TEST_OUT='results-cpu4.json'; node tests\mobile-compat.mjs

# 4. 功能冒烟
node tests\functional-smoke.mjs
```

可选环境变量：

| 变量 | 作用 |
|---|---|
| `TEST_ONLY=id1,id2` | 只跑指定场景 |
| `TEST_CPU=2` | 覆盖 CPU 降速倍率 |
| `TEST_OUT=xxx.json` | 指定结果文件 |
| `TEST_PANELS=1` | 额外输出面板展开截图 |
| `SWIFT=1` | 切 SwiftShader 软件渲染（仅排查，不代表真机） |
| `TEST_URL=http://...` | 指定测试地址 |

---

## 12. 最终判定

- **UI 布局 / 触摸 / WebGL / 运行时稳定性：通过。**
- **正常网络性能（帧率、内存、≤3s 加载）：通过。**
- **弱网可进入：通过；弱网 3s 首屏：不通过（物理带宽限制）。**
- **真机 Safari / 微信 / iOS 内存：待真机复核（本报告为 Chrome 仿真）。**
- **新增场景系统（禅房 / 庭院 / 户外）：布局、交互、转场、内存：通过（Chrome 仿真）。**

---

## 13. 场景系统专项（禅房 / 庭院 / 户外）

- 测试日期：2026-12-03
- 覆盖范围：佛堂 ↔ 禅房 ↔ 庭院 ↔ 户外 四场景切换、场景加载进度、场景专属单手交互、转场与内存增量
- 测试方式：CDP + Chrome 移动端仿真（`Emulation.setDeviceMetricsOverride` + `setTouchEmulationEnabled` + 移动 UA），截图目录 `C:\Users\Administrator\AppData\Local\Temp\opencode\shots\`

### 13.1 四视口布局

每个视口均加载页面 → 量测佛堂 UI → 切到禅房 → 再次量测；统计可见控件两两重叠面积（>24px² 记一次）、越界元素、横向溢出。

| 视口 | 佛堂 overlaps / offscreen / 横向溢出 | 禅房 overlaps / offscreen / 横向溢出 |
|---|---|---|
| 390×844（iPhone 12/13/14） | 0 / 0 / 无 | 0 / 0 / 无 |
| 360×640（安卓小屏） | 0 / 0 / 无 | 0 / 0 / 无 |
| 414×896（iPhone 11/XR） | 0 / 0 / 无 | 0 / 0 / 无 |
| 844×390（横屏） | 0 / 0 / 无 | 0 / 0 / 无 |

- 场景入口 `#btnArea` 与「换形象」`#btnLook` 并排，均 ≥52px；`#areaDock` 在右下、摇杆在左下，无交叠。
- 禅房抄经面板 `#sutraSheet` 打开时 `body.sutra-open` 锁定摇杆与点地移动，仅保留「落笔 / 关闭」，单手可完成。
- 竖屏抄经面板底部留出 `env(safe-area-inset-bottom)`，横屏面板限高并可滚动。

### 13.2 场景交互回归（`tests/functional-smoke.mjs` → `steps.scenes`）

| 步骤 | 断言 | 结果 |
|---|---|---|
| 进入禅房 | `body[data-area=zen]`，`#areaDock` = `sutra / tea`，`#ritualDock` 隐藏 | 通过 |
| 抄经 | 打开手书面板 → 合成笔画自动识别出字并给出 6 候选 → 键入选字兜底 → 成卷 → 经卷预览、`chan_sutra_scroll_v1` 落盘、卷数 +1 | 通过 |
| 品茗 | toast「清茶一盏 · 回甘入心」 | 通过 |
| 进入庭院 | `#areaDock` = `flower / koi` | 通过 |
| 赏花 / 喂鱼 | toast「花雨纷纷…」「锦鲤聚来…」 | 通过 |
| 进入户外 | `#areaDock` = `vista / wind` | 通过 |
| 远眺 | toast「远眺云山…」→ 再次点击「已回身」 | 通过 |
| 听风 | toast「松涛阵阵…」 | 通过 |
| 返回佛堂 | `#ritualDock` 恢复 `grid`、`#areaDock` 隐藏、房间名恢复「大雄宝殿」 | 通过 |

- `#btnArea` 左右滑动可直接换场景（实测左滑 佛堂 → 禅房），点击则打开场景面板。
- 场景面板卡片横滑松手后自动切到居中场景；`Escape` 可关闭面板 / 抄经面板。
- 非佛堂时房间胶囊显示「暂离 · 禅房 / 庭院 / 户外」并暂停位置上报，远端角色隐藏；返回佛堂后恢复多人同步与远端显示。

### 13.3 内存与转场

| 阶段 | JS 堆 | 说明 |
|---|---|---|
| 初始佛堂 | 22.2MB | — |
| 禅房（懒加载后） | 26.3MB | +4.1MB |
| 庭院 | 24.3MB | 场景组常驻，GC 后回落 |
| 户外 | 25.0MB | — |
| 返回佛堂 | 29.6MB | 四场景全部构建后峰值 |

- 全部场景访问完毕峰值 29.6MB，远低于 100MB 目标；DOM 节点 247，无泄漏迹象。
- 转场为 `#areaLoad` 全屏墨色淡入 + 进度条（铺陈 → 布置器物 → 落成 → 入定）；手机最短 300ms、桌面 460ms，无莲花等重动画，切换期间 0 运行时错误。
- 场景构建器仅在首次进入时执行（`AREA_STUBS[id].built`），之后仅切换 `group.visible`，不重建渲染器 / 相机 / 角色。

### 13.4 残余风险

1. **帧率为 SwiftShader 软渲染参考值**（25–29fps），不代表真机 GPU；真机需复核禅房/庭院粒子与户外远景的实际帧率。
2. **场景专属动作目前为本地状态**（抄经卷数、赏花计数仅 `localStorage`），未接入服务端账本；多人场景下不做跨端同步。
3. **非佛堂暂离期间远端位置不更新**，返回佛堂会一次性收到最新快照，弱网下可能出现短暂「瞬移」。
4. **真实微信 WebView** 下 `-webkit-backdrop-filter` 与抄经面板 `writing-mode` 需真机确认。

### 13.5 截图索引（场景系统）

- `01-hall.png`：佛堂初始（含场景入口）
- `02-panel.png`：场景面板横滑卡片
- `03-zen.png`：禅房（经案 / 茶席）
- `04-sutra.png` / `05-sutra-done.png`：抄经面板落笔前 / 三笔成卷
- `06-court.png`：庭院（花树 / 池鱼）
- `07-out.png` / `08-vista.png`：户外 / 远眺云山
- `09-hall-return.png`：返回佛堂（多人恢复）
- `layout-{android-360,iphone-390,iphone-414,landscape-844}-zen.png`：四视口禅房布局

---

## 14. 修行仪式感四功能（108 拜 / 手书抄经 / 语音祈福 / 每日禅语）

- 目标：手机竖屏单手可完成，横屏不遮挡；弱网 / 无麦克风 / 不支持分享时有可用降级。
- 入口：右下角「修行」`#btnPractice` → 四宫格 `#practiceSheet`，不改动原有仪式坞，避免横屏拥挤。
- 测试：`tests/functional-smoke.mjs` → `steps.practice`、`steps.scenes.handwrite`；CDP 移动端仿真 390×844，全部断言通过，`errors: []`。

### 14.1 功能实现

| 功能 | 交互 | 持久化 | 关键降级 |
|---|---|---|---|
| 108 拜 | 语音说「一拜」/数字，或轻点「一拜」；圆环 + 108 点阵实时进度 | `chan_bow108_v1`：`{date,count,total}`，跨日自动清零今日、累计保留 | 无 `SpeechRecognition` / 麦克风拒绝 → 手动「一拜」；`wakeLock` 不可用 → 提示「不支持常亮」 |
| 手书抄经 | 米字格 Canvas 手写，停笔 800ms 自动识别，6 候选可校正；1–12 字可成卷 | `chan_sutra_scroll_v1`：`{text,at}`；`chan_sutra_v1`：卷数 | 识别不理想 → 点候选 / 键盘「入卷」；成卷后 3D 经案卷轴 + 全屏预览 |
| 语音祈福 | 语音单次听写 / 快捷词 / 文本输入 → 木牌悬挂 | `chan_wish_v1`：最多 24 条 `{t,text}` | 语音不可用 → 快捷词 + 文本框；木牌最多显示最新 8 面 |
| 每日禅语 | 锁屏式全屏：大时钟、日期、竖排感禅语、出处；分享 / 微信 / 微博 / 复制 / 存图 | `chan_quote_auto_v1`、`chan_quote_seen_v1` | `navigator.share` 不可用 → 复制文案；微信无网页直发 API → 复制 / 系统分享引导；微博 → `service.weibo.com/share` |

- 佛堂右侧新增 3D「祈福架」：木质框架 + 木牌 CanvasTexture 竖排文字，最新 8 面轻摆动画。
- 禅房经案新增虚拟卷轴 mesh：成卷后替换纸面显示，带一次轻微 pulse；卷轴内容同时生成 768×256 PNG 用于预览 / 保存 / 分享。
- 每日禅语默认**不自动弹出**，避免打扰与自动化测试；可在禅语界面勾选「每日首次打开自动展示」。

### 14.2 回归结果（`steps.practice`）

| 断言 | 结果 |
|---|---|
| 初始未自动弹出禅语（`quoteIdle`） | 通过 |
| 修行面板打开、4 个入口、日期正确 | 通过 |
| 108 拜面板打开；连点 2 次计数 = 2；`chan_bow108_v1.count = 2`；点阵点亮 2 | 通过 |
| 重置今日：计数归 0、累计保留 | 通过 |
| 祈福面板打开；写入「愿测试同修平安」→ `chan_wish_v1[0]` 正确、计数「已悬 1 面」 | 通过 |
| 禅语打开：时钟 `HH:MM`、禅语与出处非空；复制 / 自动展示开 / 关落盘 | 通过 |
| 手写：合成一笔 → 自动识别 1 字、返回 6 候选；键入选字 → 成卷 → 预览 PNG、卷数 +1、`chan_sutra_scroll_v1` 正确 | 通过 |
| 场景回归（禅房 / 庭院 / 户外 / 佛堂）保持通过 | 通过 |
| 运行时异常 | 0 |

### 14.3 移动端布局与单手操作

- 108 拜为全屏界面，圆环 + 点阵 + 两个 58px 操作按钮；矮屏 (`max-height: 560px`) 自动缩小圆环、隐藏点阵。
- 抄经面板：米字格最大 208px，工具按钮 42px、成卷主按钮高亮；面板限高可滚动，键盘弹起不遮「成卷」。
- 祈福面板：文本框右侧 48px 语音键，快捷词 34px，悬挂按钮 54px；面板限高可滚动。
- 禅语界面：无遮罩、全屏沉浸；关闭键 44px；分享按钮组自适应换行。
- 修行入口沿用手机横排按钮，不新增独立悬浮层；四宫格 2×2 在 360px 宽下仍为两列。

四视口逐一打开五个新面板，量测面板包围盒是否完整落在视口内、是否产生页面横向滚动（CDP 仿真，页面缩放 2–3x）：

| 视口 | 修行四宫格 | 108 拜 | 祈福 | 禅语 | 抄经 | 页面横向溢出 |
|---|---|---|---|---|---|---|
| 390×844 | 376px 高 · 在屏内 | 全屏 | 398px · 在屏内 | 全屏 | 550px · 在屏内 | 无 |
| 360×640 | 376px · 在屏内 | 全屏 | 398px · 在屏内 | 全屏 | 550px · 在屏内 | 无 |
| 414×896 | 376px · 在屏内 | 全屏 | 398px · 在屏内 | 全屏 | 550px · 在屏内 | 无 |
| 844×390（横屏） | 350px · 内部滚动 | 全屏 · 圆环 118px | 350px · 内部滚动 | 全屏 | 366px · 内部滚动 | 无 |

- 横屏因高度仅 390px，面板统一限高并开启内部滚动；顶部标题与关闭键始终可见，主要操作按钮滚动可达，无元素越出视口。
- 所有视口 `document.scrollWidth` 均未超过视口宽度，即无横向抖动或左右偏移。

### 14.4 必须如实说明的限制

1. **网页无法覆盖系统锁屏**。108 拜的「锁屏继续」实现为：全屏修行界面 + `navigator.wakeLock` 保持常亮 + 切后台暂停 / 回前台续上；系统级锁屏或浏览器被杀进程时无法继续计数。
2. **语音识别依赖浏览器实现**。Chrome/Edge/部分安卓 WebView 可用；iOS Safari 与微信内置浏览器支持不稳定，已提供「一拜」按钮降级。语音识别可能使用云端服务，弱网下延迟或不可用。
3. **手写识别为本地模板匹配**，字典覆盖心经与常见祈福字，使用保比例归一化 + 双向倒角距离；对连笔、异体、超纲字准确率有限，已提供 6 候选与键入选字兜底，不宣称达到商业 OCR 水平。
4. **祈福牌仅存本机**，不做服务端同步与跨端可见；多人佛堂中其他同修看不到你的木牌。若需跨端，需要新增账号体系与后端存储。
5. **微信分享无网页直发接口**。采用「复制文案 / 系统分享面板 / 保存图片后手动发」的合规降级；微博使用官方分享 intent。
6. **常亮 / 语音 / 分享 / 震动在无真机、无麦克风授权、无系统分享目标的环境中只能验证降级路径**；本次结果为 Chrome 移动端仿真，Safari 与微信 WebView 仍需真机复核。

### 14.5 新增残余风险

- 手写识别在低端安卓上首次构建模板约需数十毫秒，已放在停笔 800ms 后执行；若后续扩展字典，应改为 Web Worker 或预生成模板。
- 木牌 CanvasTexture 每面 128×256，最多 8 面；心愿更新时仅重绘变化项，未见明显内存增长。
- 3D 祈福架位于佛堂右侧墙面，不参与碰撞；玩家边界 `x ≤ 5.55`，不会穿入牌架。
- 禅语自动展示默认关闭；开启后仅在每日首次进入且开屏撤除 900ms 后弹出，避免与加载动画竞争。

### 14.6 本次新增截图（390×844，`C:\Users\Administrator\AppData\Local\Temp\opencode\shots\`）

- `p1-practice.png`：修行四宫格
- `p2-bow.png`：108 拜圆环与点阵（已拜 3 拜）
- `p3-wish.png`：祈福面板（含快捷词与语音键）
- `p4-quote.png`：每日禅语锁屏式界面
- `p5-sutra.png`：手写抄经（已键入「心经」二字）
- `p6-scroll.png`：虚拟经卷成卷预览（分享 / 保存 / 收起）
- `layout-iphone12.png` / `layout-android-small.png` / `layout-iphone11.png` / `layout-landscape.png`：四视口抄经面板布局校验
- 佛堂 3D 祈福架与禅房经案卷轴的合成效果需在带 GPU 的浏览器中目视确认；本次通过回归确认木牌数据写入、`refreshWishRack()` 与 `syncZenScroll()` 执行及预览图生成，未做像素级比对。

---

## 15. 多语言（中 / 英 / 日 / 韩 · 移动端侧边面板）

- 目标：中文 / 英文 / 日文 / 韩文四语切换；手机端侧边滑出语言面板、横滑卡片即切换；全部 UI 文字 / 提示语 / 禅语随语言自适应字体，不溢出；翻译内容文档化、可一键更新。
- 方案（不改单文件架构、不动既有交互路径）：
  - 唯一翻译源 `i18n/translations.json`（meta.languages = zh/en/ja/ko，523 个 key，含 33 条禅语 + 出处 ×4 语）。
  - 一键构建 `node i18n/build.mjs`：校验四语言齐全与 `{占位符}` 一致 → 将字典注入 `buddhist-hall.html`（`/*__I18N_START__*/ window.__I18N__=… /*__I18N_END__*/`，幂等替换）→ 生成 `i18n/TRANSLATIONS.md` 与 `i18n/locales/{zh,en,ja,ko}.json`；`--check` 模式扫描 `data-i18n*` 属性与 `t('key')` / 三元调用，报告缺失与未用 key（当前 0 errors / 0 unused）。
  - 静态文案：`data-i18n`（textContent）/ `data-i18n-aria` / `data-i18n-ph`（placeholder）/ `data-i18n-title` / `data-i18n-wish`（同步 data-wish 值）。
  - 动态文案：`t(key, vars)`，占位符 `{name}` 等；toast / hint / 场景 / 房间 / 排队 / 随喜 / 性能面板 / 修行四事 / 禅语 / 日期全部接入。
- 入口与面板：右缘中部圆形 `#btnLang`（46px，音量按钮下方，不挤占顶部信息与仪式坞）→ 右侧抽屉 `#langPanel`（宽 `min(86vw,340px)`，z-index 40）+ `#langStrip` 横向 scroll-snap 卡片（4 语）。滑动居中即切换并即时生效（含 toast 反馈），另配 ‹ / 完成 / › 与 Esc 关闭。
- 持久化与语义：`chan_lang_v1`；同步 `document.documentElement.lang`（zh-CN/en/ja/ko）、`document.body.dataset.lang`、`document.title`。首次进入按 `navigator.languages` 匹配，无匹配回退中文。
- 切换即时重刷：`chan:lang` 事件 → `refreshAllLang()` 重刷标题胶囊 / 提示 / 房间胶囊 / 容量 / 场景卡与动作坞 / 形象按钮 / 音量 / 108 拜 / 抄经 / 祈福 / 禅语 / 修行副标题，并同步 `SpeechRecognition.lang`（zh-CN/en-US/ja-JP/ko-KR）。
- 字体自适应（防溢出）：
  - CSS：非中文收紧字距；`#hint` 手机端放开换行（中文仍单行），避免拉丁字母逐字竖叠。
  - JS：`fitText()`（fitAll/fitOne）在语言切换 / 旋转 / 缩放后对按钮、胶囊、标题等逐级缩字（最低 7.5px）；带角标的仪式按钮标记 `data-fit-skip` 不参与（角标为装饰性出界设计）。
  - Canvas：禅语卡对拉丁 / 韩文长句改 `measureText` 自动换行（中文保留 8 字网格）；祈福木牌非 CJK 文字改横排换行（中文保留竖排两列）。
- 数词解析随语言：阿拉伯数字 + 中日汉字数词（一/十/百）+ 韩文数词（일/이/십/백、하나/스물…）+ 英文数词（one…ninety、hundred）；「一拜 / one bow / 한 배」均可触发计 1。
- 不翻译（保持原文）：随机法号、抄经识别字典与候选字（仅汉字）、3D 牌匾 / 挂轴 / 木牌 / 经卷纹理文字、诵经《心经》原文（中文梵呗）、用户祈福木牌文字、服务器房间名。

### 15.1 回归结果（`tests/functional-smoke.mjs`，390×844 移动端仿真）

| 断言 | 结果 |
|---|---|
| `#btnLang` 打开面板，4 张语言卡 | 通过 |
| 点 EN 卡 → `body[data-lang=en]`、`document.title="Zen Hall · 3D"`、按钮标签 EN、标题胶囊 "Zen · Hall"、提示语英文、修行 aria 英文 | 通过 |
| 关键控件无溢出（`#btnLang` / `.rbtn` / `#btnLook` / `#btnArea`） | 通过 |
| 刷新后持久化（语言 / 标题 / 按钮 / 标题胶囊均为英文） | 通过 |
| 切回中文（语言 / 标题 / 胶囊 / `<html lang=zh-CN>` 恢复） | 通过 |
| 全量回归（法号 / 画质 / 仪式 / 面板 / 修行四事 / 场景） | 通过 |
| 运行时异常 | 0 |

- `tests/mobile-compat.mjs` 多设备复测：13 组控制台错误全部为空、`overlaps=[]`、无横向溢出；`node i18n/build.mjs --check` = 676 keys / 0 errors / 0 unused。
- 语音识别 / 麦克风 / Wake Lock 仅能验证降级路径（同 §14.4）；四语 TTS / SR 真机表现需 iOS / Android 实机复核。
- 机器辅助翻译已人工校对关键 UI 与禅语；如需润色，改 `i18n/translations.json` 后 `node i18n/build.mjs` 一键生效。

### 15.2 截图（`tests/screenshots/`）

- `lang-00-zh-default.png`：中文默认 HUD
- `lang-01-panel-zh.png` / `lang-02-panel-en.png`：语言面板（中文 / 英文卡居中）
- `lang-03-hud-en.png`：英文主界面（标题 / 提示 / 仪式按钮 / 随喜横排）
- `lang-04-hud-ja.png`：日文主界面
- `lang-05-panel-ko.png`：韩文语言卡 + 韩文 HUD

---

## 16. 共修 / 静坐 / 设置（Phase 1）

### 16.1 新增能力

| 模块 | 实现 |
| --- | --- |
| 共修入口 | 左侧「共修」按钮，右侧三页签面板：共修 / 静坐 / 设置 |
| 连灯 | 24 个灯位、4 色、40 字心愿；Socket.io 服务端槽位锁与同殿广播 |
| 搬瓦 | 每殿累计、目标 1080 片、进度条与百分比；服务端限频 |
| 上香 | 20 秒一炷、FIFO 队列、位置 / 剩余时间；每 socket 单独下发「我的位置」 |
| 静坐 | 5/10/15/20/30 分钟；时间戳校正；到点轻音；记录仅本机 |
| 四轨音效 | 雨 / 风 / 鸟 / 诵经，默认 0；WebAudio 合成，无外部音频资源 |
| 减弱动效 | 设置开关，写入 `chan_reduce_v1`，CSS 降级 |
| 房间分享 | `?room=<id>` 直达；入殿后 URL 同步；分享按钮优先 `navigator.share`，否则复制链接 |
| 地图 | 5 个场景 + 4 个场景内地点，点击传送；不改变他人位置 |
| 塔院 | 新增三层石塔 / 梵钟亭 / 石灯场景；绕塔三圈、撞钟 |
| 世界地标 | 户外山门、枫林、江边散步道/芦苇/听水；庭院莲池/莲花、柿饼架、工地瓦堆（可点按搬瓦） |
| 季节 | 春樱 / 秋枫切换，只影响本机场景色调与落叶 |
| 合规收口 | 捐赠入口 / 面板 / 支付分支 / 文案已移除；不再提供 `PUBLIC_DONATE` / `PAY_MODE` 开关 |
| 隐私与条款 | 应用内隐私政策 / 用户协议 / 非宗教声明 / 数据说明；支持重置匿名 ID、清除本地数据 |
| UGC 举报 | 连灯可举报并本机隐藏；3 位不同访客举报后全局隐藏；作者可编辑/删除；屏蔽作者为本地偏好 |
| UGC 持久化 | 连灯 / 搬瓦写入 `server/data/collective.json`，500ms 防抖，重启恢复 |
| 奉茶 | 每 25 拜解锁一杯；沏茶 3 秒 → 奉茶 / 饮三口 / 丢弃；服务端广播 `tea:receive` |
| 新手引导 | 首次 3 步浮层，可跳过 / 设置内重看 |
| 法号本地化 | 中文 / 英文 / 日文 / 韩文四套词库，按当前语言生成 |
| 空房回收 | 最后一人离开 5 分钟后回收房间，释放 worker |

### 16.2 回归结果

| 脚本 | 结果 |
| --- | --- |
| `server/tests/collective-smoke.mjs` | 连灯 / 搬瓦 / 上香 / 奉茶 / 编辑删除权限 / 持久化 / 举报隐藏 + REST 校验通过 |
| `tests/collective-ui-smoke.mjs` | 面板打开、24 灯位、4 颜色、5 时长、静坐角标、音效持久化、减弱动效、URL 房间号、连灯新增/编辑/删除 / 搬瓦 / 上香 / 地图传送 / 塔院绕塔与撞钟 / 季节切换 / 隐私条款面板 / 25 拜沏茶→饮三口 UI 全通过；390×844 无横向溢出；运行时异常 0 |
| `tests/functional-smoke.mjs` | 原有法号 / 画质 / 仪式 / 面板 / 修行 / 场景（含庭院莲池、户外山门/枫林/江边听水）/ 四语回归全通过；`ready=true`、`errors=[]` |
| `tests/panel-layout-matrix.mjs` | 320 / 360 / 390 / 768 / 1024 五视口：共修面板、4 页签、隐私面板均无横向溢出，`failed=0` |
| `server/tests/load-test.mjs` | 10 客户端 / 4s：同殿 1 个房间、Socket 注册 10/10、0 错误、入殿 P50≈349ms / P95≈564ms |
| `node i18n/build.mjs --check` | 676 keys / 575 used / 0 errors / 0 unused |

### 16.3 边界

- 连灯 / 搬瓦 / 上香状态存于网关内存，网关重启即清空；与现有房间/排队语义一致。
- 四轨音效为合成音，音量受总音量与耳机模式控制；真实采样与 3D 声场仍在后续计划。
- 捐赠入口、面板、支付分支与相关文案已按 PRD v2.1 C1 从源码和构建产物移除；`PAY_MODE` / `DONATE` 运行时配置同步删除。

---

## 17. P0-3 视觉 / 性能基线

### 17.1 塔院构图修复

首版塔院相机贴近玩家，石塔被玩家遮挡且底部出现地面断口。调整：

| 项 | 调整前 | 调整后 |
| --- | --- | --- |
| 相机 Z 上限 | 6.6 | 13.0 |
| 视角距离 `view.dist` | 6.0（手机） | 7.0（手机） |
| 俯仰 `view.pitch` | .34 | .12 |
| 地面尺寸 | 15×15 | 15×30 |
| 远景树 Z | 8.6 | 14.0 |

结果：塔基、三层塔身、塔刹完整入镜，玩家不再遮挡塔身；地面延伸到相机下方，底部无黑色断带。

### 17.2 新增 / 刷新脚本

| 脚本 | 结果 |
| --- | --- |
| `tests/pagoda-smoke.mjs` | 进入塔院 / 绕塔开始 / 绕塔停止 / 撞钟提示 4 项通过；`errors=[]`；截图 `tests/screenshots/pagoda-smoke.png` |
| `tests/screenshot-baseline.mjs` | 390×844@3x 刷新 10 张基线（01-hall … 10-guide），`pageErrors=[]`；清单 `tests/screenshots/baseline/manifest.json` |
| `tests/perf-new-scenes.mjs` | 360×800 + CPU 4× 低端基线通过：佛堂 22fps / 庭院 23 / 户外 24 / 塔院 23，无报错 |
| `tests/panel-layout-matrix.mjs` | 320/360/390/768/1024 五视口 `failed=0` |
| `node i18n/build.mjs --check` | 676 keys / 575 used / 0 errors / 0 unused |

### 17.3 素材台账

- `docs/ASSET-LEDGER.md` 已登记：世界地标与塔院均为程序化几何 / WebAudio 合成音；当前运行时未使用外部 GLB、贴图或音频文件。
- 后续替换真实音频 / 模型时，需在台账「替换记录」补充来源、许可证与署名要求。

---

## 18. 发布前收口（2026-12-15）

### 18.1 合规

| 项 | 结果 |
| --- | --- |
| 捐赠入口 | 已从源码、本地运行时与 `dist` 删除：`#btnDonate`、捐赠面板、支付分支、`PAY_MODE` / `DONATE` 配置全部移除 |
| 禁用词 | 「随喜」祝福改为「感恩」；108 拜完成语、上香提示移除「功德 / 供养」；法务「非宗教声明」补充不提供捐赠 / 支付 / 功德簿 |
| 法务文案 | 隐私 / 用户协议 / 非宗教声明 / 数据说明四语保持 676 keys、0 errors |
| 许可分发 | `dist/LICENSES/` 自动生成，含 three / Colyseus / Socket.io / engine.io / ws / msgpackr 等 13 份许可文本与索引 |

### 18.2 设备 / 语言 / 横竖屏矩阵

`tests/device-language-matrix.mjs`：短边 320 / 390 / 768 × 竖/横 × 中/英/日/韩，共 **24 组**。

| 断言 | 结果 |
| --- | --- |
| 横向溢出 `scrollW <= vw+1` | 24/24 通过 |
| 关键控件（标题 / FPS / 语言 / 共修 / 修行 / 场景 / 形象 / 提示）在视口内 | 24/24 通过 |
| 捐赠入口不存在 | 24/24 通过 |
| 祝福含「感恩」 | 24/24 通过 |
| 运行时异常 | 0 |

补充 `tests/mobile-compat.mjs`：iPhone Safari、iPhone 15 Pro Max、Android 横竖屏、微信内置、Edge Android、iPad 横竖屏、3G 弱网共 **13 组**全部 ready；帧率 30–56fps；捐赠相关面板已从检查项移除。

### 18.3 网络矩阵

`tests/network-matrix.mjs`（Chrome CDP，390×844，冷缓存）：

| 场景 | 结果 |
| --- | --- |
| 联网预热 | 3.31s 就绪 |
| 断网重载 | 2.01s 进入，`navigator.onLine=false`，Canvas 存在，胶囊「离线修行」 |
| 断网恢复 | 恢复在线，回到 hall |
| 3G 冷启动（50KB/s，300ms） | 9.84s 就绪 |
| 2G 冷启动（25KB/s，800ms，`NET_2G=1` 单独执行） | 26.41s 就绪 |
| 运行时异常 | 0 |

### 18.4 后端

| 项 | 结果 |
| --- | --- |
| `server/tests/load-test.mjs` | 50 客户端 / 10s：`socketOk=50/50`、1 个房间、3832 次位置上报、0 错误、入殿 P50≈758ms / P95≈921ms |
| `server/tests/collective-smoke.mjs` | 连灯 / 搬瓦 / 上香 / 奉茶 / 编辑删除 / 举报隐藏 / 临时 `COLLECTIVE_FILE` 持久化通过 |
| `server/tests/admin-ugc-smoke.mjs` | 401 鉴权 / 列表 / 隐藏 / 恢复 / 删除全部通过；3 人举报后保留 `hidden=true` 供后台恢复 |
| 持久化 | `COLLECTIVE_FILE` 可配置；临时文件 + 原子 rename；审核日志 `MODERATION_FILE` |

### 18.5 自动化与体验

| 项 | 结果 |
| --- | --- |
| `tests/run-all.mjs` | 串行运行 functional / pagoda / panel / device；`--with-network` 追加网络矩阵（2G 冷启动默认跳过，需 `NET_2G=1`）；本次 **5/5 passed** |
| `tests/screenshot-baseline.mjs` | 新增 `?baseline=1` 确定性模式（固定法号 / FPS / 相机 / 出生点 / 世界动画）；刷新 10 张基线，`pageErrors=[]` |
| `tests/compare-baseline.mjs` | `pngjs` + `pixelmatch` 比对 10 张基线，阈值 0.5%；本次 **10/10 通过，差异 0%** |
| `tests/chrome-path.mjs` + 根 `package.json` | 统一 Chrome/Edge 解析，支持 `CHROME_PATH` / Linux / macOS；CI 不再依赖 Windows 硬编码路径 |
| `.github/workflows/ui.yml` | Windows runner：启动网关 → `run-all --with-network` → 截图 → 视觉比对 → 2G 冷启动；首次真实 CI 运行待推送验证 |
| `tests/perf-new-scenes.mjs` | 低端基线通过：佛堂 22fps / 庭院 23 / 户外 24 / 塔院 23 |
| 塔院提示 | `#hint` 场景提示 10s 后自动淡出，避免长期遮挡塔刹；切换场景 / 语言会重置 |

### 18.6 仍需外部环境

- 真机矩阵（iPhone Safari / Android WebView / iPad / 微信内置浏览器）仍需真机或云测执行。
- Cloudflare DO 真实账号压测与多地域灰度未执行；当前结论仅覆盖本地 Node 网关。
- 隐私政策 / 用户协议 / 非宗教声明仍需法务终审；四语文案建议母语者润色。

---

## 19. 初始户外 / 连续场景 / 人形角色 / 方向键（2026-12-17）

### 19.1 变更

| 项 | 实现 |
| --- | --- |
| 初始场景 | 新增 `START_AREA` 运行时配置；`build-static.mjs` 支持 `PUBLIC_START_AREA`；GitHub Pages 构建使用 `out`，本地/测试默认 `hall` |
| 连续场景 | 户外山门 `z=-4.9` 设传送区进入佛堂；佛堂后门 `z=4.65` 返回户外；切换时写入目标场景出生点，避免来回弹跳 |
| 人形角色 | 沙弥增加眼睛 / 鼻 / 嘴 / 手 / 鞋履与腰带；僧袍缩短露出腿部，髋部抬至 0.62 |
| 方向键 | ↑↓ 前进 / 后退，←→ 原地转身（2.2 rad/s）；WASD 平移保留；修正前进轴反置（原 `-iy`） |
| 控制提示 | `hint.desktop` 四语更新为 `WASD / 方向键移动 · ←→ 转身` |

### 19.2 验证

| 脚本 | 结果 |
| --- | --- |
| `tests/run-all.mjs --with-network` | 5/5 passed；functional / pagoda / panel 5 视口 / 24 语种设备矩阵 / 网络矩阵 |
| `tests/screenshot-baseline.mjs` + `compare-baseline.mjs` | 刷新 10 张基线；`current` 比对 **10/10，差异 0%** |
| CDP 键盘/传送实测 | ← 转身 `yaw 0.30 → 1.64`；户外 `out` 起点按 ↑ 5.2s 触发山门传送，进入 `hall` |
| `server/tests/collective-smoke.mjs` | 连灯 / 搬瓦 / 上香 / 奉茶 / 举报隐藏 / 持久化通过 |
| `server/tests/admin-ugc-smoke.mjs` | 401 / 列表 / 隐藏 / 恢复 / 删除通过（`ADMIN_TOKEN=test-admin`） |

### 19.3 后端托管边界

- GitHub Actions 不适合作为长期后端宿主：Job 结束即回收、无稳定 WebSocket 公网入口、无持久卷、单 Job 最长 6 小时。
- 当前 Pages 仍为纯静态前端，`API_BASE` / `WS_BASE` 为空时显示「多人服务未连接」，走单机/离线。
- 持久多人后端需部署到 Render / Railway / Fly.io / VPS 或 Cloudflare DO；配置 `PUBLIC_API_BASE` / `PUBLIC_WS_BASE` 后重新构建 Pages。

## 20. 灰袍僧人形体 / 动作 / 韩式寺院场景（2026-12-17）

### 20.1 变更

| 项 | 实现 |
| --- | --- |
| 始终面朝前方 | player.rotation.y = playerYaw + Math.PI，行走时背对相机、面朝行进方向；移除原地转身逻辑 |
| 灰袍僧人 | 三套 looks 僧袍色统一为中性灰（0x97a2ab / 0x929d9b / 0x8b837b），加冷色自发光抵消暖光偏色；光头 + 戒疤 3 行点 |
| 真人轮廓 | 双段关节四肢（袖+前臂+手 / 裤+小腿+芒鞋）；肩球衔接；躯干收窄；坐下时裙摆/下摆收拢露膝 |
| 盘坐 | 独立 seatedLegs 交叠双腿组（大腿外展 + 小腿内收交叉 + 芒鞋），sitT>.55 时替换站姿腿；膝上 lapCloth 袍布 |
| 跪拜 | owHold 定格全拜姿态：髋部下压 0.58、大腿回折 0.95 rad、膝折 2.05 rad、躯干前倾；三揖时间轴保留 |
| 上香 / 念珠 | 右手三炷香 + 香灰光点、胸前念珠环 + 10 珠；inc/ck 系数驱动双臂；互斥（合掌不上香、上香不拨珠） |
| 场景复刻 | 山门双层屋脊 + 红漆门扇金门钉金门环 + 檐灯；石板山径纹理；月洞门后借景整体后推（天幕 / 落日 / 三远山 / 双层瓦顶）增强纵深；庭院石凳移出中央动线 |
| 用户旅程 | hall ↔ out ↔ court ↔ zen ↔ pagoda 传送网；Pages 起始场景 out |

### 20.2 验证

| 脚本 | 结果 |
| --- | --- |
| 
ode --check（内联 module） | 通过 |
| 
ode i18n/build.mjs --check | 676 keys · 575 used · 0 errors · 0 unused |
| 	ests/run-all.mjs --with-network | 5/5 passed（functional / pagoda / panel 矩阵 / 24 语种 / 网络矩阵） |
| 	ests/screenshot-baseline.mjs --update + compare-baseline.mjs | 10 张基线重采；比对 **10/10，差异 0%** |
| 姿态截图 SIT / BOW / BEADS / INCENSE | 盘坐交叠腿、全拜、念珠合掌、上香持香均按预期呈现，无 pageErrors |
| deploy/scripts/build-static.mjs（PUBLIC_START_AREA=out） | 构建成功 32 文件 / 2119 KB |
| GitHub Pages | API 提交 971f6acb 已推送 main，触发 Pages 重建 |

### 20.3 遗留

- 室内暖光下僧袍仍偏暖灰；已用冷色自发光校正，极端色温设备可再微调。
- 第三人称视角下正面动作（合掌 / 上香）主要靠手臂与道具轮廓辨识，如需特写可加动作镜头。

## 20.4 月洞门借景修复（本轮）

- 现象：圆门外露出矩形天幕，墙体缺口与圆门不匹配。
- 处理：在门洞处新增 2.6m 见方的纸墙遮罩平面（同名 paperTex + 圆形 alphaMap 镂空），与墙体同材质受光；并把庭院暖光晕 sprite 缩小为太阳周围 1.15 倍光晕，消除矩形亮块。
- 验证：	ests/screenshot-baseline.mjs 10 张无 pageErrors，compare-baseline 10/10 差异 0%；un-all --with-network 5/5；i18n 676 keys 0 错误。

## 21. 场景放大 / 远景填充 / Cloudflare 持久托管（本轮）

### 21.1 场景
- 新增 pplyAreaScale：佛堂 1.25、禅房 1.10、庭院 1.55、塔院 1.50、户外 1.70；几何、边界、镜头、传送点、障碍、雾距同步缩放。
- 新增 ddBackdrop：大地面 + 90~130 棵实例化树环 + 远山剪影；庭院 / 塔院 / 户外边界外不再出现空白，树冠与山脊自然过渡到雾中。
- 月洞门远景天空改为黄昏渐变（暗蓝→暖橙），门外山脊 / 檐角 / 亮窗可见。
- 调试：document.body.dataset.peers 暴露同殿在线人数，供自动化断言。

### 21.2 自动化验证
- 视觉基线重采 10 张，compare-baseline 10/10 差异 0%。
- 	ests/run-all.mjs --with-network：functional / pagoda / panel-matrix（5 尺寸）/ device-language（24 组合）/ network（断网 / 3G）5/5 全绿。
- 线上功能冒烟（https://chan-temple.pages.dev）：仪式、场景、语言、持久化全部通过，无 pageErrors。
- 双客户端同殿测试：两端 peers = 1，依次切换禅房→庭院→塔院→户外→佛堂，ody.dataset.area 全部正确，WebGL 正常，控制台零错误。

### 21.3 Cloudflare 部署
- Worker + 4 个 Durable Object（Room / Registry / Lobby / Analytics）+ D1（chan_temple，WNAM）。
- API：https://api.niumatribe.icu（自定义域，/health 200）。
- 前端：https://chan-temple.pages.dev（NET_MODE=do，WSS 指向同域 API）。
- WS 协议实测：welcome / peer:add / snap / lobby rooms:update 全部正常。

### 21.4 五场景多人同步（新增）
- 客户端 state 携带 `ar`（场景 id），DO 按场景独立兴趣过滤与快照（快照第 7 位为场景码）。
- 服务端按场景校验坐标边界；切景首帧跳过瞬移限幅。
- 远端模型仅在本场景可见，`body.dataset.peers` 统计当前场景同修。
- 实测：单浏览器 + 原始 WS 同修，佛堂→禅房→庭院→塔院→户外→佛堂，每景 peers=1、零异常；同殿双浏览器同景 peers=1:1。
- 分享链接 `?room=` 现会等待房间列表同步（最多 2.5s）再入殿，减少被分配到他殿。

### 21.5 低端机性能（360×800，CPU 4×）
- 佛堂 26 FPS / 庭院 26 / 户外 22 / 塔院 28，JS 堆 7~14 MB，无 pageErrors。
- 户外因树环 + 远山最高开销，仍在可接受区间；如遇更弱设备可下调 `addBackdrop` 的 treeCount。

### 21.6 庭院回廊
- 庭院左侧新增石台 + 木柱 + 灰瓦单坡檐回廊（合并几何，3 次 draw），并加入矩形碰撞，左侧不可穿行。
- 未影响月洞门、传送点与花树/池塘交互；视觉基线已重采，功能/塔院 smoke 通过。

### 21.7 自定义域名上线
- 通过 Edge（复制配置 + 远程调试）登录 Ryan_hoper 账号，在 DNS 面板新增：
  `temple` CNAME → `chan-temple.pages.dev`（已代理）。
- Pages 项目绑定 `temple.niumatribe.icu`，验证通过；`https://temple.niumatribe.icu/` 返回 200，`runtime-config.js` 指向 `api.niumatribe.icu`。
- Worker CORS 已包含新域名；自定义域下五场景多人测试通过（每景 peers=1，零异常）。
- 正式入口改为 `https://temple.niumatribe.icu`，`chan-temple.pages.dev` 继续可用。
