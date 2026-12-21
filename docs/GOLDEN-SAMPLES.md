# 黄金样例清单（Golden Samples）

> 用途：每一项改造任务完成后，用同一套「黄金样例」验证「画面没退化、性能没爆、功能没断」。
> 工具：`tests/golden-check.mjs`（MCP：Chrome headless + CDP 仿真 390×844@3x）。

## 一、黄金样例的三层定义

| 层 | 内容 | 判定标准 |
| --- | --- | --- |
| L1 画面 | 五个场景各 2 个固定机位截图，存 `tests/golden/<area>-<i>.png` | 平均像素差 ≤ 0.045，变化像素占比 ≤ 14%（容忍落叶/云/水面动画） |
| L2 预算 | `renderer.info`：drawcall / triangles / geometries / textures | calls ≤ 420，triangles ≤ 950k，geometries ≤ 900，textures ≤ 220；环比增长 ≤ 25% |
| L3 语义 | 场景切换成功、canvas 存在、玩家坐标合法、相机距离 2.5–9.5、无运行时异常 | 全部通过 |

固定机位（世界坐标 `[x, z, yaw]`）：

| 场景 | 机位 0（正面） | 机位 1（侧向） |
| --- | --- | --- |
| hall 大雄宝殿 | `[0, 2.2, 0]` | `[0, 2.2, 1.0]` |
| zen 禅房 | `[0, 2.2, 0]` | `[0, 2.2, 1.0]` |
| court 庭院 | `[0, 5.0, 0]` | `[0, 5.0, 1.1]` |
| out 户外 | `[0, 11.6, 0]` | `[0, 11.6, 1.15]` |
| pagoda 塔院 | `[0, 5.0, 0]` | `[0, 5.0, 1.1]` |

## 二、运行方式

```powershell
# 1) 启动本地网关（改过 html 必须重启）
$env:PORT='2752'; $env:WORKER_PORT_BASE='3752'; node index.mjs        # workdir: server

# 2) 建立 / 刷新黄金基线（只在该任务「确认合格」后执行）
$env:TEST_URL='http://127.0.0.1:2752/'; node tests/golden-check.mjs --update

# 3) 日常校验（任一任务完成后）
$env:TEST_URL='http://127.0.0.1:2752/'; node tests/golden-check.mjs
$env:TEST_URL='http://127.0.0.1:2752/'; node tests/golden-check.mjs --area out   # 单场景

# 4) 失败时保存实际截图到 tests/golden-actual/，与 golden/ 目视比对
$env:GOLDEN_SAVE_ACTUAL='1'; node tests/golden-check.mjs --area out
```

结果文件：`tests/results-golden.json`（failures / budgets / 每张图 mean+ratio）。

附加检查（与黄金样例并行）：

```powershell
node i18n/build.mjs --check      # 678 keys / 0 errors
node tests/functional-smoke.mjs  # 功能回归
node tests/screenshot-baseline.mjs; node tests/compare-baseline.mjs   # 旧 10 张基线
```

## 三、任务清单与对应黄金样例

| 任务 | 范围 | 金样例重点（L1 机位） | 额外断言 |
| --- | --- | --- | --- |
| G-01 户外外院主轴 | 长石径 / 跨溪石桥 / 东西回廊 / 南牌坊 / 钟鼓楼 / 东西配殿 | out-0、out-1：灯笼夹道对称、牌坊与回廊不穿模 | 路径 `picks` 可点击（river/vista） |
| G-02 户外塔林与放生池 | 五座石塔、井台、放生池、竹林、锦鲤 | out-1（侧视）：池岸石圈闭合、竹林不压路 | 池塘 obs 半径覆盖水面 |
| G-03 户外边界与碰撞 | bounds/cam/spawn/fog、obs 覆盖 | out-0：出生点在牌坊内、看不到场景外 | 玩家不可越过回廊 rect |
| G-04 佛堂扩地与建筑 | hall 地面/墙/柱/梁、佛像台座 | hall-0、hall-1 | 蒲团/供桌 pickable 命中 |
| G-05 佛堂光轴与浮尘 | 天窗光柱、浮尘粒子 | hall-0 | 光柱不遮挡 UI |
| G-06 禅房空间与陈设 | zen 佛龛供桌/两列禅凳/经行步道/屏风灯笼 | zen-0、zen-1 | 抄经/品茗按钮可用 |
| G-07 庭院园林 | court 花树/月洞门/池/锦鲤 | court-0、court-1 | 赏花/喂鱼可用 |
| G-08 塔院 | pagoda 三层石塔/石栏/幡旗/香炉/梵钟/绕塔道 | pagoda-0、pagoda-1 | 绕塔 walkRadius 生效 |
| G-09 自然与光照统一 | 五场景日光色温/雾/阴影一致性 | 全部 10 张 | 阴影相机覆盖场景（无硬边切断） |
| G-10 角色动作 | 行走朝向、盘坐/上香/跪拜/念珠 | out-0（静止回正） | `__poseDebug` 动作调用无异常 |
| G-11 多人同步与 UI | 工具胶囊/队伍条/聊天 | 全部 10 张 | 无布局溢出（panel-layout-matrix） |
| G-12 音频与动效 | 风铃/溪水/木鱼、落叶/云 | out-0、court-0 | 动画帧间画面差 ≤ 阈值 |
| G-13 后端与合规 | DO/D1、无捐赠入口 | — | network-matrix 通过、PRD C1 |

## 四、基线登记（2026-12 当前）

| 场景 | calls | triangles | geometries | textures |
| --- | --- | --- | --- | --- |
| hall | 188 | 24229 | 143 | 7 |
| zen | 101 | 5812 | 211 | 10 |
| court | 196 | 19018 | 384 | 13 |
| out | 251 | 67931 | 656 | 20 |
| pagoda | 91 | 9242 | 756 | 20 |

> 改造完成、目视确认合格后执行 `--update` 刷新上表与截图基线。

## 五、失败处理流程

1. 读 `results-golden.json` 的 `failures`，定位是 L1 画面、L2 预算还是 L3 语义。
2. L2/L3 → 直接修代码（预算超限优先合并几何/复用材质）。
3. L1 → 用 `GOLDEN_SAVE_ACTUAL=1` 保存实际图，与 `tests/golden/` 基线目视比对：
   - 若是「预期内的改造变化」→ 修复残余瑕疵后 `--update`；
   - 若是「退化」→ 修复至通过，不更新基线。
4. 同一任务连续 3 次不通过，停止并上报差异点与假设。
