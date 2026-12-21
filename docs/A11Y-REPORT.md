# 无障碍审计报告（A11Y）

> 自动生成：`node tests/a11y-audit.mjs`（axe-core WCAG 2.0/2.1/2.2 AA 规则集 + 键盘 Tab 检查）
> 时间：2026-12-21T04:55:26.380Z · 结论：**自动检查通过**

## 1. 汇总

| 级别 | 节点数 |
| --- | --- |
| critical | 0 |
| serious | 0 |
| moderate | 0 |
| minor | 0 |
| 页面状态 | 7 |

## 2. 分状态结果

### guide

critical 0 · serious 0 · moderate 0 · minor 0

无违规。

### hall-main

critical 0 · serious 0 · moderate 0 · minor 0

无违规。

### more-collective

critical 0 · serious 0 · moderate 0 · minor 0

无违规。

### more-sit

critical 0 · serious 0 · moderate 0 · minor 0

无违规。

### more-map

critical 0 · serious 0 · moderate 0 · minor 0

无违规。

### more-settings

critical 0 · serious 0 · moderate 0 · minor 0

无违规。

### legal

critical 0 · serious 0 · moderate 0 · minor 0

无违规。

## 3. 键盘可达性

- Tab 焦点序列：btnBack → btnArea → roomChip → btnMute → btnSet → nickCopy
- 不同焦点目标数：6
- Esc 关闭面板：通过
- 系统减弱动效（prefers-reduced-motion）：自动生效（body.reduce-motion 已挂载，CSS 动画/过渡降至 0.001s）

## 4. 仍需人工完成（VoiceOver / TalkBack）

| 项目 | 设备 | 状态 | 负责人 |
| --- | --- | --- | --- |
| VoiceOver 主流程（进入/切场景/连灯/静坐） | iPhone | 待执行 | 待定 |
| TalkBack 主流程 | Android | 待执行 | 待定 |
| 减弱动效实机观感（自动已覆盖偏好读取与 CSS 降级） | iPhone/Android | 待执行（仅观感确认） | 待定 |
| 对比度人工目检（暖色主题大字） | 设计 | 待执行 | 待定 |

> 结论以自动检查 + 上表人工项全部通过为准；本报告只覆盖可自动化部分。
