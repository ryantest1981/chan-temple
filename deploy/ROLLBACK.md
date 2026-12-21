# 回滚手册（ROLLBACK）

> 目标：PRD A7 —— 从发现问题到恢复旧版 ≤ 5 分钟，且回滚后冒烟通过。
> 版本标识：`dist/build-manifest.json` 的 `version`（同时写入 `runtime-config.js` 与 `sw.js` 的缓存键）。

## 1. 判定「需要回滚」

满足任一即回滚，不排查：

- `/health` 连续 3 次失败或返回非 200。
- 崩溃率 `GET /api/metrics/summary` 的 `crashRate > 0.01`。
- 首屏白屏/无法进入（功能冒烟失败）。
- 支付/捐赠入口出现（合规红线，立即回滚）。

## 2. 回滚操作（按平台）

### Vercel

1. 打开 Project → Deployments。
2. 选中上一个已知良好 deployment → `Promote to Production`。
3. 等待 `Ready`（通常 <60s），执行第 4 节验证。

### Netlify

1. Deploys → 选中上一个良好 deploy → `Publish deploy`。
2. 执行第 4 节验证。

### Cloudflare Pages / 静态托管

1. 将上一版本产物目录整体替换线上目录（或切换 `current` 指向）。
2. 确认 `build-manifest.json` 的 `version` 已变回旧版本。
3. 执行第 4 节验证。

### Node 网关（服务端）

1. `git checkout <上一个 tag/commit>`（或部署上一版镜像）。
2. 重启进程；`GET /health` 返回 200 且 `instances` 有就绪实例。
3. 执行第 4 节验证。

> 前后端可独立回滚：静态层回滚不需要重启网关；网关回滚不影响已缓存的静态资源（`sw.js` 版本键变化会自动刷新）。

## 3. Service Worker 缓存

- `sw.js` 内含 `__BUILD_VERSION__`，构造成具体版本号；缓存名带版本，旧的自动清理。
- 回滚后 `sw.js` 版本随之变回旧值，客户端下次访问会重新安装旧缓存，无需手动清缓存。
- 若用户仍见新版本：强制刷新（或在发布时对 `index.html` 设 `Cache-Control: no-cache`，当前 `_headers` 已配置）。

## 4. 回滚后验证（必须全绿）

```powershell
# 1) 健康检查
Invoke-RestMethod http://127.0.0.1:2567/health

# 2) 版本一致性
(Invoke-RestMethod http://127.0.0.1:2567/build-manifest.json).version

# 3) 功能冒烟（需先启动网关）
$env:TEST_URL='http://127.0.0.1:2567/'
node tests/functional-smoke.mjs
node tests/golden-check.mjs
```

- 线上用浏览器手动走一遍：进入 → 切场景 → 连灯 → 静坐 → 语言切换。
- 记录实际 `version`、耗时、验证人。

## 5. 本地演练（可自动化，无需平台账号）

```powershell
node tests/rollback-drill.mjs
```

脚本行为：

1. 用 `deploy/scripts/build-static.mjs` 构建版本 A，校验 `build-manifest.json` 全部文件哈希。
2. 存为回滚快照 `releases/A`。
3. 构建版本 B 覆盖发布目录（模拟坏版本上线）。
4. 执行回滚：快照还原发布目录，重算哈希。
5. 起临时静态服务，校验：`servedManifestVersion`、HTML 可启动、`runtime-config.js` 与 `sw.js` 版本一致。
6. 记录「回滚耗时」并断言 ≤ 300000ms。

产物：`tests/results-rollback.json`（含各步耗时与 checks）。

最近一次本地演练（2026-12-20）：**154 ms**，checks 全 true。

## 6. 演练记录模板

| 日期 | 环境 | 触发原因 | 回滚版本 | 耗时 | 冒烟结果 | 记录人 |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-20 | 本地静态演练 | 演练 | rollback-a-* | 154 ms | 通过 | DevEco Code |
| 2026-12-21 | GitHub Pages | 演练 | 旧 Pages 运行重跑 | 9 s / 73 s | 通过（旧→新校验） | DevEco Code |

> staging 演练需在真实平台执行后补充一行，并保留平台操作截图。


## 7. 云端演练（GitHub Pages，2026-12-21）

GitHub Pages 的部署是「工作流产物 + 不可变部署」，回滚 = 重跑旧版本的工作流（等价于重新 promote 旧构建）。

```bash
# 1) 列出 Pages 部署运行
gh run list --repo <owner>/<repo> --workflow pages.yml --limit 5

# 2) 回滚：重跑上一个成功版本（例：旧运行 50257117008）
gh run rerun 50257117008 --repo <owner>/<repo>

# 3) 前滚：重跑最新版本工作流
gh run rerun 50721967270 --repo <owner>/<repo>
```

实测（2026-12-21，main 分支）：

| 动作 | 耗时 | 校验 |
| --- | --- | --- |
| 旧版本重新部署（回滚） | 约 9 s 生效 | 页面不含新版标记（`生效日期`）→ 已回到旧版 |
| 最新版本重新部署（前滚恢复） | 约 73 s（含构建） | 页面含 `生效日期` → 恢复新版 |

结论：云端回滚 ≤5 分钟可满足；前端 Service Worker 若已缓存旧资源，回滚后建议用户刷新一次（SW 版本号随构建变化，会自动更新）。

> 注意：`github-pages` 环境只允许 `main` 分支部署；非 main 分支的工作流会被环境规则拒绝（`Branch ... is not allowed to deploy`）。
