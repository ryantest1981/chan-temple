# 素材与许可台账（ASSET LEDGER）

> 版本：2026-12-15  
> 适用范围：`buddhist-hall.html`、`server/`、`deploy/`、`dist/`  
> 原则：**自制 / CC0 / CC-BY / 已购买商用授权** 才可入库；禁止影视游戏提取资源、来源不明 AI 素材、未授权商用字体。

## 1. 项目内素材

| 类别 | 内容 | 来源 | 许可 | 凭证 / 说明 |
| --- | --- | --- | --- | --- |
| 3D 几何 | 佛堂、禅房、庭院、户外、塔院、山门、石塔、梵钟、石灯、供桌、佛像、蒲团等 | 本项目程序化生成（Three.js BufferGeometry / Box / Cone / Sphere / Torus / Lathe 等） | 本项目原创 | 无外部模型文件 |
| 贴图 | 木纹、石纹、纸纹、草纹、光晕、云、落叶、花瓣、匾额、经卷、祈福牌 | Canvas 2D 程序化绘制 | 本项目原创 | 运行期生成，无外部图片 |
| 音效 | 木鱼、念珠、上香清音、梵钟、雨/风/鸟/诵经环境音、水声 | WebAudio 合成（噪声 + 振荡器 + 滤波 + 包络） | 本项目原创 | 无外部音频文件 |
| 字体 | 系统字体（PingFang SC / Microsoft YaHei / Songti SC / 系统 sans-serif） | 操作系统提供 | 随系统许可 | 未打包第三方字体 |
| UI 图标 | 按钮汉字、符号、CSS 图形 | 本项目 / Unicode | 本项目原创 / Unicode 通用 | 未使用图标库 |
| 文案 | 四语 UI、禅语、法号、提示语 | 本项目撰写；机器辅助翻译 + 人工校对关键 UI | 本项目原创 | 需持续母语润色 |
| 用户 UGC | 连灯心愿、瓦片记录、祈福文字 | 用户输入 | 用户所有 | 仅同殿可见；支持举报/屏蔽 |

## 2. 第三方代码依赖

| 依赖 | 版本 | 用途 | 许可 | 链接 |
| --- | --- | --- | --- | --- |
| three.js | 0.160.0 | 3D 渲染 | MIT | https://github.com/mrdoob/three.js |
| colyseus | 0.15.57 | 权威房间 / 状态同步 | MIT | https://github.com/colyseus/colyseus |
| colyseus.js | 0.15.28 | 浏览器端房间客户端 | MIT | https://github.com/colyseus/colyseus |
| socket.io | 4.8.4 | 房间列表 / 祝福 / 排队 / 共修 | MIT | https://github.com/socketio/socket.io |
| socket.io-client | 4.8.4 | 浏览器端 Socket.io | MIT | https://github.com/socketio/socket.io |
| esbuild | 0.28.x | 构建 colyseus 浏览器包 | MIT | https://github.com/evanw/esbuild |
| Node.js | 22+ | 网关运行时 | MIT | https://nodejs.org |

> 依赖许可文本随包分发：`node deploy/scripts/build-static.mjs` 会生成 `dist/LICENSES/`，包含 three、Colyseus、Socket.io 及其运行时依赖的 LICENSE 文本与索引 `LICENSES/README.md`。Node.js 运行时由部署环境提供，不随静态包分发。

## 3. 明确未使用

- 未使用影视、游戏、扫描模型、博物馆模型或来源不明的 AI 生成素材。
- 未使用第三方商用字体。
- 未使用第三方音乐/诵经录音。
- 未使用 CAFE25 / Melon / 설강화 / GS25 等品牌素材或商标。

## 4. 后续替换记录（待填）

| 日期 | 资源 | 来源 | 许可 | 凭证路径 | 替换位置 |
| --- | --- | --- | --- | --- | --- |
| — | 真实木鱼/钟/诵经采样 | 待采购或 CC0 | 待定 | — | `buddhist-hall.html` WebAudio 段 |
| — | GLB 佛像/沙弥/建筑 | 待自制或购买 | 待定 | — | 场景构建函数 |
| — | 背景音乐 | 待授权 | 待定 | — | 音频混音器 |

## 5. 上线检查

- [ ] 所有新增外部素材已登记来源、许可、作者、取得日期、凭证路径。
- [ ] 无影视/游戏提取资源、无未授权字体/音乐。
- [x] 第三方依赖许可文本已随部署包分发（`dist/LICENSES/`，构建脚本自动生成）。
- [ ] 用户 UGC 有举报/屏蔽/删除路径。
- [ ] 本台账与 `legal` 面板中的「素材与许可」文案一致。
