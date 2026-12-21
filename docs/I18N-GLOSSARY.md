# 四语术语表与审校流程（I18N GLOSSARY）

> 适用范围：`i18n/translations.json`（678 键）→ `i18n/locales/{zh,en,ja,ko}.json`
> 构建：`node i18n/build.mjs`；自检：`node i18n/build.mjs --check`（当前 678 keys / 397 used / 0 errors / 0 unused）
> 导出审校：`node i18n/export-review.mjs` → `i18n/review/{en,ja,ko}-review.csv` + `summary.json`

## 1. 核心术语（保持各语一致，不得逐句意译）

| 中文 | English | 日本語 | 한국어 | 说明 |
| --- | --- | --- | --- | --- |
| 法号 | Dharma name | 法号 | 법명 | 昵称即法号；`nick.cap` 在英文里用短词 `Name` 以省空间 |
| 共修 | Practice together | 共修 | 공수 | 面板 Tab 用 `Practice` / `共修` / `공수` |
| 连灯 | Lantern · Wish | 灯明・願い | 연등 · 소원 | 不译成 “light a lamp” 以外的宗教术语 |
| 搬瓦 | Carry tiles | 瓦運び | 기와 나르기 | 共用功德的游戏化表达，保持“共同”含义 |
| 上香 | Offer incense | お香を上げる | 향 올리기 | 动作按钮用名词 `Incense` / `お香` / `향` |
| 木鱼 | Woodfish | 木魚 | 목탁 | 英文保留 `Woodfish`（不写 wooden fish） |
| 念珠 | Beads | 数珠 | 염주 | |
| 诵经 | Chant | 読経 | 독경 | |
| 抄经 | Copy sutra | 写経 | 사경 | 手写经文功能，统一 `Handwritten Sutra` |
| 静坐 | Sitting | 静坐 | 정좌 | 计时用 `Sitting · Timer` |
| 回向 | Dedication | 回向 | 회향 | 若出现，保留佛教专名，不译作 share |
| 祈福 | Blessing · Wish | 祈願 | 기원 | |
| 同修 | Fellow practitioner | 同修 | 도반 | 称呼他人时用，不用 friend |
| 大雄宝殿 | Great Buddha Hall | 大雄宝殿 | 대웅보전 | 场景名保留专名 |
| 禅房 | Zen Room | 禅房 | 선방 | |
| 庭院 | Courtyard | 中庭 | 안뜰 | |
| 塔院 | Pagoda Court | 塔院 | 탑원 | |
| 户外 | Terrace | 屋外 | 야외 | `out` 场景；不用 outdoor |

## 2. 语言风格

- **中文**：国风诗意，主界面单条 ≤12 字；四字短语优先。
- **English**：克制、短句；标题 2–4 词；避免 “Please”, “Let's”。
- **日本語**：です・ます体；按钮用动词或名词短语，不用「〜してください」占满空间。
- **한국어**：해요体；按钮用名词/动名词，避免长定语。
- 占位符 `{n}` `{t}` `{a}` `{b}` `{c}` 原样保留，顺序可调整。
- 数字/日期使用 `date.*` 键，不写死在句子中。

## 3. 已知“故意留空”（审校时勿补）

| 键 | 语言 | 原因 |
| --- | --- | --- |
| `bless.pre` | ja | 日语句式后置，标题为「<名字>へ祝福を送る」 |
| `bless.post` | en | 英文句式前置，标题为「Send blessings to <名字>」 |
| `queue.unit` | en | 英文无“人”量词，文案直接拼接数字 |

> 其余 missing 条目由 `i18n/review/summary.json` 列出；导出脚本把与中文完全相同的英文标记为 `identical-zh`，`contains-cjk` 标记未翻译残留。

## 4. 审校流程

1. 运行 `node i18n/export-review.mjs`，把 `i18n/review/*.csv` 发给母语审校（UTF-8 BOM，Excel 直接打开）。
2. 审校只改 `target` 列；新增/删除键需先在 `translations.json` 落地。
3. 回填：把 CSV 的 `target` 写回 `i18n/translations.json` 对应语言字段（可用脚本或手工），保持 JSON 键顺序不变。
4. `node i18n/build.mjs` → `node i18n/build.mjs --check`（0 missing / 0 unused）。
5. 截图复核长文案：`node tests/panel-layout-matrix.mjs`、`node tests/device-language-matrix.mjs`（四语 × 多视口）。
6. 视觉基线若因文案换行变化：`node tests/screenshot-baseline.mjs --update`（需人工确认后执行）。

## 5. 验收

- 四语关键 UI 无溢出、无截断、无中文残留（英文/韩文）。
- `i18n/build.mjs --check` 0 errors；`dl` 占位符一致。
- 母语审校在 CSV/签字表中确认（外部，2–3 人日）。
