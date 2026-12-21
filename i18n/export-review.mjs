#!/usr/bin/env node
/* 四语审校导出：生成可直接发给母语审校的 CSV + 可疑条目清单。
 * 用法：node i18n/export-review.mjs
 * 产物：i18n/review/<lang>-review.csv、i18n/review/summary.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const data = JSON.parse(fs.readFileSync(path.join(HERE, 'translations.json'), 'utf8'));
const strings = data.strings || {};
const langs = ['en', 'ja', 'ko'];
const OUT = path.join(HERE, 'review');
fs.mkdirSync(OUT, { recursive: true });

const csvCell = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';

const summary = {
  generatedAt: new Date().toISOString(),
  totalStrings: Object.keys(strings).length,
  languages: {},
  suspicious: {}
};

for (const lang of langs) {
  const rows = [['key', 'zh', lang, 'status'].map(csvCell).join(',')];
  const suspicious = [];
  for (const [key, entry] of Object.entries(strings)) {
    const zh = entry.zh || '';
    const target = entry[lang] == null ? '' : String(entry[lang]);
    let status = 'ok';
    if (!target.trim() && zh.trim()) status = 'missing';
    else if (lang === 'en' && target === zh) status = 'identical-zh';
    else if (lang !== 'ja' && /[\u4e00-\u9fff]/.test(target) && /[\u4e00-\u9fff]/.test(zh)) status = 'contains-cjk';
    if (status !== 'ok') suspicious.push({ key, status, zh, target });
    rows.push([key, zh, target, status].map(csvCell).join(','));
  }
  const file = path.join(OUT, lang + '-review.csv');
  fs.writeFileSync(file, '\ufeff' + rows.join('\r\n') + '\r\n');
  summary.languages[lang] = { strings: rows.length - 1, suspicious: suspicious.length, file: path.relative(ROOT, file) };
  summary.suspicious[lang] = suspicious;
  console.log(lang, rows.length - 1, 'strings,', suspicious.length, 'suspect ->', file);
}

fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
console.log('wrote', path.join(OUT, 'summary.json'));
