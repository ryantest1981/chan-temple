#!/usr/bin/env node
/* =====================================================================
   i18n/build.mjs —— 多语言一键构建 / 校验
   ---------------------------------------------------------------------
   用法：
     node i18n/build.mjs          # 校验 + 注入 buddhist-hall.html + 生成文档与 locales
     node i18n/build.mjs --check  # 只校验（CI）：缺 key / 占位符不一致 / 未用 key
   ---------------------------------------------------------------------
   · 唯一翻译源：i18n/translations.json（meta.languages = zh/en/ja/ko）
   · 注入：把整包字典写入 &lt;script&gt;MARK_START window.__I18N__={…} MARK_END &lt;/script&gt;
   · 产出：i18n/TRANSLATIONS.md（人类可读对照表，可一键更新）、i18n/locales/*.json
   · --check 扫描 HTML 中的 data-i18n* 属性与 t('key') 调用，报告缺失 / 未用 key
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DICT = path.join(root, 'i18n', 'translations.json');
const HTML = path.join(root, 'buddhist-hall.html');
const MARK_START = '/*__I18N_START__*/';
const MARK_END = '/*__I18N_END__*/';
const CHECK_ONLY = process.argv.includes('--check');

const read = (p) => fs.readFileSync(p, 'utf8');
const data = JSON.parse(read(DICT));
const langs = data.meta.languages || ['zh'];
const fallback = data.meta.fallback || 'zh';
const dynamicPrefixes = data.meta.dynamicPrefixes || [];
const strings = data.strings || {};
const errors = [], warns = [];

/* ---------- 1. 校验字典 ---------- */
const phSet = (s) => [...new Set([...String(s || '').matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join(',');
for (const [key, val] of Object.entries(strings)) {
  for (const l of langs) {
    if (typeof val[l] !== 'string' || !val[l].length && l === fallback) errors.push(`${key}: 缺少 ${l} 文案`);
  }
  const base = phSet(val[fallback]);
  for (const l of langs) {
    if (phSet(val[l]) !== base) errors.push(`${key}: 占位符不一致 ${l}（${phSet(val[l]) || '∅'} ≠ ${base || '∅'}）`);
  }
}
if (!langs.includes(fallback)) errors.push(`meta.fallback "${fallback}" 不在 meta.languages 中`);

/* ---------- 2. 扫描 HTML 使用情况 ---------- */
const html = read(HTML);
const used = new Set();
for (const m of html.matchAll(/data-i18n(?:-aria|-ph|-wish|-title)?="([^"]+)"/g)) used.add(m[1]);
for (const m of html.matchAll(/\bt\(\s*'([^']+)'/g)) used.add(m[1]);
for (const m of html.matchAll(/\bt\(\s*"([^"]+)"/g)) used.add(m[1]);
// 三元 / 拼接调用：任何与字典 key 完全一致的字符串字面量视为已使用
for (const m of html.matchAll(/'([a-z][\w-]*(?:\.[\w-]+)+)'/gi)) if (strings[m[1]]) used.add(m[1]);
const coveredByPrefix = (k) => dynamicPrefixes.some((p) => k.startsWith(p));
for (const k of used) if (!strings[k] && !coveredByPrefix(k)) errors.push(`HTML 使用了不存在的 key：${k}`);
if (CHECK_ONLY) {
  for (const k of Object.keys(strings)) {
    if (!used.has(k) && !coveredByPrefix(k)) warns.push(`未使用的 key：${k}`);
  }
}

/* ---------- 3. --check：输出并退出 ---------- */
if (CHECK_ONLY) {
  for (const e of errors) console.error('[i18n:ERROR]', e);
  for (const w of warns) console.warn('[i18n:warn]', w);
  console.log(`i18n check: ${Object.keys(strings).length} keys · ${used.size} used · ${errors.length} errors · ${warns.length} unused`);
  process.exit(errors.length ? 1 : 0);
}
if (errors.length) {
  for (const e of errors) console.error('[i18n:ERROR]', e);
  console.error('i18n build aborted.');
  process.exit(1);
}

/* ---------- 4. 注入 HTML ---------- */
const payload = JSON.stringify(data).replace(/<\//g, '<\\/');
const inject = `${MARK_START}window.__I18N__=${payload};${MARK_END}`;
let out = html;
if (out.includes(MARK_START) && out.includes(MARK_END)) {
  const a = out.indexOf(MARK_START);
  const b = out.indexOf(MARK_END) + MARK_END.length;
  out = out.slice(0, a) + inject + out.slice(b);
  console.log('i18n: 已更新既有注入块');
} else {
  const anchor = '<script type="module">';
  const i = out.indexOf(anchor);
  if (i < 0) { console.error('i18n: 未找到 <script type="module">，注入中止'); process.exit(1); }
  out = out.slice(0, i) + `<script>${inject}</script>\n` + out.slice(i);
  console.log('i18n: 已插入注入块（module script 之前）');
}
fs.writeFileSync(HTML, out);

/* ---------- 5. 生成 locales/*.json ---------- */
const locDir = path.join(root, 'i18n', 'locales');
fs.mkdirSync(locDir, { recursive: true });
for (const l of langs) {
  const flat = {};
  for (const [k, v] of Object.entries(strings)) flat[k] = v[l];
  fs.writeFileSync(path.join(locDir, l + '.json'), JSON.stringify(flat, null, 1) + '\n');
}
console.log('i18n: 已生成 i18n/locales/[' + langs.join(',') + '].json');

/* ---------- 6. 生成 TRANSLATIONS.md ---------- */
const groups = new Map();
for (const k of Object.keys(strings)) {
  const g = k.split('.')[0];
  if (!groups.has(g)) groups.set(g, []);
  groups.get(g).push(k);
}
let md = `# 多语言翻译文档（TRANSLATIONS）

> **一键更新**：编辑 \`i18n/translations.json\` → 运行 \`node i18n/build.mjs\`
> 自动完成：校验（四语言齐全 / {占位符} 一致）→ 注入 \`buddhist-hall.html\` → 重新生成本文档与 \`i18n/locales/*.json\`。
>
> - 支持语言：${langs.join(' / ')}（缺省回退：${fallback}）
> - 当前版本：v${data.meta.version} · 共 ${Object.keys(strings).length} 条
> - 静态文案：HTML 元素加 \`data-i18n="key"\`（另有 \`data-i18n-aria\` / \`data-i18n-ph\` / \`data-i18n-title\` / \`data-i18n-wish\`）
> - 动态文案：JS 里 \`t('key', { 变量 })\`，文案中用 \`{变量}\` 占位
>
> ## 不翻译的内容
> ${data.meta.notTranslated}

## 目录

${[...groups.keys()].map((g) => `- ${g}（${groups.get(g).length}）`).join('\n')}

`;
for (const [g, keys] of groups) {
  md += `\n## ${g}\n\n| key | ${langs.join(' | ')} |\n|---|${langs.map(() => '---').join('|')}|\n`;
  for (const k of keys) {
    const v = strings[k];
    md += `| \`${k}\` | ${langs.map((l) => String(v[l] ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')).join(' | ')} |\n`;
  }
}
fs.writeFileSync(path.join(root, 'i18n', 'TRANSLATIONS.md'), md);
console.log(`i18n: 已生成 i18n/TRANSLATIONS.md（${Object.keys(strings).length} 条 / ${groups.size} 组）`);
