# 真机矩阵检查表（DEVICE-MATRIX-CHECKLIST）

> 目标：PRD §9.1 —— 用真机结论替换 Chrome/CDP 仿真结论。
> 使用方式：每台设备复制一行到「结果登记」，逐项填写；全部通过后把截图与 JSON 放到 `tests/results-device-real/`。
> 关联：`tests/MOBILE-TEST-REPORT.md`、`docs/GOLDEN-SAMPLES.md`、`tests/network-matrix.mjs`

## 1. 设备覆盖

| # | 设备 | 系统 | 浏览器 | 视口 | 必测 |
| --- | --- | --- | --- | --- | --- |
| D1 | iPhone 12/13/14 | iOS 16+ | Safari | 390×844 | 竖/横 |
| D2 | iPhone SE | iOS 15+ | Safari | 375×667 | 竖 |
| D3 | Android 中端 | Android 12+ | Chrome | 360×640 | 竖/横 |
| D4 | Android 中端 | Android 12+ | 微信 WebView | 393×873 | 竖 |
| D5 | iPad 10 | iPadOS 16+ | Safari | 820×1180 | 竖/横 |
| D6 | iPad Pro | iPadOS 16+ | Safari | 1024×1366 | 横 |
| D7 | 低端 Android（可选） | Android 10+ | Chrome | 360×800 | 竖，≥25fps |

## 2. 每台设备检查项

### 2.1 性能与启动

- [ ] 首屏时间（冷启动，禁缓存）：____ s（目标 <3s / 弱网 <6s）
- [ ] FPS（静止 / 绕塔 / 多人）：____ / ____ / ____（低端 ≥25，中端 ≥30）
- [ ] JS 堆峰值：____ MB（目标 <180MB）
- [ ] WebGL 版本：WebGL2 / WebGL1（记录降级是否触发）
- [ ] 场景切换耗时：大殿→禅房 ____ ms、→庭院 ____ ms、→塔院 ____ ms、→户外 ____ ms

### 2.2 布局与安全区

- [ ] 刘海/挖孔不遮挡顶部胶囊、法号卡、静坐角标
- [ ] 底部手势条不遮挡仪式坞与右下按钮
- [ ] 竖/横屏切换后不重载场景、位置保留、300ms 内完成重排
- [ ] 面板（共修/静坐/地图/设置/法务）无横向滚动、无文字截断
- [ ] 320px 宽度（如 SE 分屏）四语文案不溢出

### 2.3 交互

- [ ] 单击地面移动（到达平滑减速）
- [ ] 摇杆移动（8 向），点击移动与摇杆切换即时生效
- [ ] 单指拖动环顾；双指缩放/旋转互不冲突；不触发页面缩放
- [ ] 按钮 300ms 防连点；边缘手势不误触
- [ ] 长按角色/同修出详情；Esc/侧滑关闭面板（Android 返回键）

### 2.4 音频 / 反馈

- [ ] 首次触摸后音频解锁（iOS 静音开关行为记录）
- [ ] 四轨混音（雨/风/鸟/诵经）与总音量记忆
- [ ] 木鱼/念珠震动反馈（iOS 无震动时静默降级）
- [ ] 切后台再回前台，静坐计时正确、音频恢复

### 2.5 网络 / 分享 / 离线

- [ ] 弱网（3G）首屏可进入，有进度与提示
- [ ] 断网进入离线模式（保留移动/仪式/音效）
- [ ] 断网恢复后静默重连，房间人数正确
- [ ] 分享链接只含房间号（无个人信息）
- [ ] Wake Lock：静坐中屏幕不熄灭（支持的设备）

### 2.6 无障碍（与自动审计互补）

- [ ] VoiceOver / TalkBack 能朗读：法号卡、设置、共修、法务
- [ ] 系统「减弱动效」开启后：过渡/呼吸动画明显减弱
- [ ] 200% 系统字号下关键按钮文字不截断

## 3. 结果登记

| 设备 | 日期 | 首屏 | FPS | WebGL | 安全区 | 横竖屏 | 音频 | 弱网/离线 | 无障碍 | 结论 | 截图路径 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D1 iPhone 14 Safari | | | | | | | | | | 待测 | |
| D2 iPhone SE Safari | | | | | | | | | | 待测 | |
| D3 Android Chrome | | | | | | | | | | 待测 | |
| D4 微信 WebView | | | | | | | | | | 待测 | |
| D5 iPad 10 | | | | | | | | | | 待测 | |
| D6 iPad Pro | | | | | | | | | | 待测 | |
| D7 低端 Android | | | | | | | | | | 待测 | |

## 4. 结果文件约定

```
tests/results-device-real/
  D1-iphone14-portrait.json
  D1-iphone14-landscape.json
  ...
  screenshots/D1-hall.png / D1-court.png / D1-pagoda.png / D1-legal.png
```

JSON 最少字段：

```json
{
  "device": "iPhone 14",
  "os": "iOS 17.2",
  "browser": "Safari",
  "viewport": "390x844",
  "firstPaintMs": 0,
  "fps": { "idle": 0, "walk": 0, "crowd": 0 },
  "heapMB": 0,
  "webgl": 2,
  "safeArea": true,
  "orientation": true,
  "audioUnlock": true,
  "offline": true,
  "a11y": "VoiceOver 通过",
  "errors": []
}
```

## 5. 失败处理

1. 记录设备 + 复现步骤 + 截图/录屏 + 控制台日志。
2. 归类：布局 / 手势 / 音频 / 网络 / 性能 / 无障碍。
3. 能在仿真复现的，先补自动化测试（`panel-layout-matrix`、`device-language-matrix`、`network-matrix`、`a11y-audit`）。
4. 修复后回归：`golden-check` + 对应自动化 + 该真机复测。
