# 云端测试指南（2026-12-21）

## 1. 入口

| 用途 | 地址 |
| --- | --- |
| 前端（GitHub Pages） | https://ryantest1981.github.io/chan-temple/ |
| 自定义域名（若已解析） | https://temple.niumatribe.icu/ |
| 多人网关（Cloudflare DO） | https://api.niumatribe.icu |
| 健康检查 | https://api.niumatribe.icu/health |
| 指标汇总 | https://api.niumatribe.icu/api/metrics/summary |
| Prometheus | https://api.niumatribe.icu/metrics |
| 运行看板（Pages） | https://ryantest1981.github.io/chan-temple/admin/metrics.html |
| UGC 运营页（Pages，写操作需令牌） | https://ryantest1981.github.io/chan-temple/admin/ugc.html |
| Actions / 部署 | https://github.com/ryantest1981/chan-temple/actions |

## 2. 云端已具备

- 前端最新构建（含减弱动效跟随系统、legal v1.0 版本行、679 条四语文案）。
- 网关 `/metrics`（Prometheus 文本）、`/api/metrics/summary`、`/api/capacity`、`/api/rooms`。
- GitHub Actions：`UI Regression`（smoke/device/network/visual/golden/ops/a11y）、`Deploy GitHub Pages`、`Build Static Artifact`、`Cloud Monitor`（每 30 分钟）。
- 云端回滚演练已完成（`deploy/ROLLBACK.md` §7：回滚 9 s、前滚 73 s）。
- Cloud Monitor 已实测：能抓取 `/metrics`，异常自动建 issue（含样本量门槛，<10 会话只查可达性与容量）。
- 韩语一处残留（`quote.9` 中英混排）已修正，`i18n check` 679 键 0 错误。

## 3. 快速自测清单（5 分钟）

1. 打开前端 → 应直接进入户外场景（`PUBLIC_START_AREA=out`），无白屏。
2. 顶部胶囊显示在线人数；若网关不可达，应显示离线并可继续修行。
3. 进大殿 → 角色盘坐、绕塔、上香/木鱼/念珠/诵经可用。
4. 连灯/搬瓦面板可打开；心愿仅同房间可见。
5. 设置 → 系统开启「减弱动效」后重开页面，过渡动画应明显减弱。
6. 隐私与条款：底部显示「版本 v1.0 · 生效日期 2026-12-20」。
7. 切换英/日/韩，长文案不溢出、无中文残留（英文界面）。
8. 打开 `/admin/metrics.html`：应显示在线/房间/崩溃率/FPS/加载分位。
9. 手机 Safari/Chrome：安全区、横竖屏、单击移动、双指缩放。

## 4. 已知限制

- Pages 只托管静态前端；UGC 隐藏/恢复/删除接口在 Node 网关实现，Pages 上的运营页只能只读列表（写操作返回 404/401）。生产若启用需部署 `server/` 并配置 `ADMIN_TOKEN`。
- CI 的 `golden`/`visual` 在 Linux 软件渲染下与 Windows 本地基线不同，属**提示性**失败（工作流不阻断）。
- Service Worker 缓存：发版后首次访问可能仍用旧资源，刷新一次即更新（版本号随构建变化）。

## 5. 云端回滚

见 `deploy/ROLLBACK.md` §7：`gh run rerun <旧 Pages 运行>` 回滚，`gh run rerun <新运行>` 前滚；实测 9 s / 73 s。

## 6. 仍未覆盖（需人或账号）

- 真机矩阵：`tests/DEVICE-MATRIX-CHECKLIST.md`（云测账号 + 1 台安卓真机测微信）。
- VoiceOver/TalkBack：需 iPhone（VoiceOver）与 Android（TalkBack）真机；PC 只能测键盘/NVDA。
- 母语审校：`i18n/review/*.csv` 需译审回填；已用免费机器翻译做可疑项抽检并修正韩语残留，但机器翻译不等于母语审校。
- 法务签字：`docs/LEGAL-REVIEW-PACKAGE.md` 待确认。
- Grafana 面板：可直接抓取 `/metrics`，无需改代码。
