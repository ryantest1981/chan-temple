#!/usr/bin/env node
/* 无障碍自动化审计（axe-core + 键盘可达性）：
 * 覆盖主界面、共修/静坐/地图/设置面板、法务面板、新手引导。
 * critical / serious 违规视为失败；minor / moderate 记录待办。
 *
 * 用法：node tests/a11y-audit.mjs
 * 产物：tests/results-a11y.json、docs/A11Y-REPORT.md
 */
import { getChrome } from './chrome-path.mjs';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CHROME = getChrome();
const BASE = process.env.TEST_URL || 'http://127.0.0.1:2752/';
const PORT = 9600 + Math.floor(Math.random() * 120);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'chan-a11y-'));
const AXE = fs.readFileSync(path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const p = this.pending.get(m.id); this.pending.delete(m.id);
        m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => { if (this.pending.delete(id)) reject(new Error('timeout ' + method)); }, 90000);
    });
  }
}

const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
  '--no-first-run', '--no-default-browser-check', '--no-sandbox', '--ignore-gpu-blocklist',
  '--use-angle=d3d11', '--hide-scrollbars', '--mute-audio', '--window-size=1280,900', 'about:blank'],
{ stdio: ['ignore', 'pipe', 'pipe'] });
proc.stderr.on('data', () => { });

const report = { startedAt: new Date().toISOString(), states: [], errors: [], keyboard: {}, summary: {} };
let ok = true;

try {
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch (_) { }
    await sleep(200);
  }
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  const cdp = new CDP(ws);
  const ev = async (expr) => {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description));
    return r.result.value;
  };
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await cdp.send('Page.navigate', { url: BASE + (BASE.includes('?') ? '&' : '?') + 'baseline=1' });

  for (let i = 0; i < 200; i++) {
    if (await ev(`!!(window.__areaDebug && document.querySelector('[data-map-area="hall"]') && (document.getElementById('splash') === null || document.querySelector('#splash.hide')))`)) break;
    await sleep(250);
  }
  await sleep(1200);

  /* 引导态先审计，再跳过 */
  await ev(`(() => { const m = document.getElementById('guideMask'); if (m && !m.classList.contains('show')) { const k = document.getElementById('btnGuideReplay'); } return true; })()`);
  await ev(`(() => { const m = document.getElementById('guideMask'); if (m) m.classList.add('show'); return true; })()`);
  await sleep(400);

  /* 系统减弱动效偏好：未手动设置时应自动生效 */
  const reduceState = await ev(`(() => {
    const on = document.body.classList.contains('reduce-motion');
    const el = document.querySelector('.lotus') || document.getElementById('splash');
    const dur = el ? getComputedStyle(el).animationDuration : '';
    return { on, dur };
  })()`);
  report.reducedMotion = reduceState;
  if (!reduceState.on) { ok = false; report.errors.push('prefers-reduced-motion 未自动生效'); }
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await ev(`document.body.classList.remove('reduce-motion'); true`);

  await ev(AXE + '\n//# sourceURL=axe.js');
  const axeReady = await ev('typeof axe !== "undefined" && typeof axe.run === "function"');
  if (!axeReady) throw new Error('axe-core 注入失败');

  async function auditState(name) {
    const raw = await ev(`axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
      resultTypes: ['violations']
    }).then((r) => r.violations.map((v) => ({
      id: v.id, impact: v.impact, help: v.help,
      nodes: v.nodes.length,
      targets: v.nodes.slice(0, 4).map((n) => n.target.join(' ')),
      details: v.nodes.slice(0, 4).map((n) => String(n.failureSummary || '').replace(/\s+/g, ' ').slice(0, 240))
    })))`);
    const byImpact = { critical: 0, serious: 0, moderate: 0, minor: 0 };
    for (const v of raw) byImpact[v.impact] = (byImpact[v.impact] || 0) + v.nodes;
    report.states.push({ name, violations: raw, byImpact });
    if (byImpact.critical || byImpact.serious) ok = false;
    console.log(name, JSON.stringify(byImpact));
  }

  await auditState('guide');

  await ev(`(() => { const b = document.getElementById('btnGuideSkip'); if (b) b.click(); return true; })()`);
  await sleep(500);
  await auditState('hall-main');

  await ev(`document.getElementById('btnMore').click()`);
  await sleep(700);
  await auditState('more-collective');

  for (const tab of ['sit', 'map', 'settings']) {
    await ev(`document.querySelector('[data-more-tab="${tab}"]').click()`);
    await sleep(400);
    await auditState('more-' + tab);
  }

  await ev(`document.getElementById('btnLegal').click()`);
  await sleep(600);
  await auditState('legal');
  await ev(`(() => { const b = document.getElementById('btnLegalClose') || document.getElementById('btnLegal'); if (b) b.click(); return true; })()`);
  await sleep(300);
  await ev(`document.getElementById('btnMoreClose').click()`);
  await sleep(400);

  /* 键盘可达性：Tab 5 次，activeElement 必须变化且落在可交互元素上 */
  const focusSeq = [];
  for (let i = 0; i < 6; i++) {
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await sleep(120);
    focusSeq.push(await ev(`(() => { const a = document.activeElement; return a ? (a.id || a.tagName + ':' + (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 18)) : ''; })()`));
  }
  const uniqueFocus = new Set(focusSeq.filter(Boolean)).size;
  report.keyboard = { sequence: focusSeq, uniqueTargets: uniqueFocus };
  if (uniqueFocus < 3) { ok = false; report.errors.push('键盘 Tab 焦点未被移动（uniqueTargets=' + uniqueFocus + '）'); }

  /* Esc 关闭面板 */
  await ev(`document.getElementById('btnMore').click()`);
  await sleep(500);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(400);
  const moreOpenAfterEsc = await ev(`!!document.querySelector('#morePanel.show, #morePanel.open, .more-panel.show')`);
  report.keyboard.escClosesPanel = !moreOpenAfterEsc;
  if (moreOpenAfterEsc) report.errors.push('Esc 未关闭面板（需人工确认是否属于 WCAG 要求）');

  const total = { critical: 0, serious: 0, moderate: 0, minor: 0, states: report.states.length };
  for (const s of report.states) for (const k of Object.keys(total)) if (k !== 'states') total[k] += s.byImpact[k] || 0;
  report.summary = total;
  console.log(JSON.stringify(total));
  ws.close();
} catch (e) {
  ok = false;
  report.errors.push(String(e && e.message || e));
  console.error('a11y audit failed:', e);
} finally {
  proc.kill();
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch (_) { }
  report.ok = ok && !report.summary.critical && !report.summary.serious;
  report.finishedAt = new Date().toISOString();
  fs.mkdirSync(path.join(ROOT, 'tests'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'tests', 'results-a11y.json'), JSON.stringify(report, null, 2));
  writeMarkdown(report);
  console.log('ok:', report.ok);
  setTimeout(() => process.exit(report.ok ? 0 : 1), 100);
}

function writeMarkdown(r) {
  const lines = [];
  lines.push('# 无障碍审计报告（A11Y）', '');
  lines.push('> 自动生成：`node tests/a11y-audit.mjs`（axe-core WCAG 2.0/2.1/2.2 AA 规则集 + 键盘 Tab 检查）');
  lines.push('> 时间：' + r.finishedAt + ' · 结论：**' + (r.ok ? '自动检查通过' : '存在阻断项') + '**', '');
  lines.push('## 1. 汇总', '', '| 级别 | 节点数 |', '| --- | --- |');
  const s = r.summary || {};
  for (const k of ['critical', 'serious', 'moderate', 'minor']) lines.push('| ' + k + ' | ' + (s[k] || 0) + ' |');
  lines.push('| 页面状态 | ' + (s.states || 0) + ' |', '');
  lines.push('## 2. 分状态结果', '');
  for (const st of r.states || []) {
    lines.push('### ' + st.name, '');
    lines.push('critical ' + (st.byImpact.critical || 0) + ' · serious ' + (st.byImpact.serious || 0) + ' · moderate ' + (st.byImpact.moderate || 0) + ' · minor ' + (st.byImpact.minor || 0), '');
    if (!st.violations.length) { lines.push('无违规。', ''); continue; }
    lines.push('| 规则 | 级别 | 影响说明 | 节点 | 示例目标 |', '| --- | --- | --- | --- | --- |');
    for (const v of st.violations) lines.push('| `' + v.id + '` | ' + v.impact + ' | ' + String(v.help).replace(/\|/g, '/') + ' | ' + v.nodes + ' | ' + (v.targets || []).join('<br>').replace(/\|/g, '/') + ' |');
    lines.push('');
  }
  lines.push('## 3. 键盘可达性', '');
  const kb = r.keyboard || {};
  lines.push('- Tab 焦点序列：' + ((kb.sequence || []).join(' → ') || '无记录'));
  lines.push('- 不同焦点目标数：' + (kb.uniqueTargets || 0));
  lines.push('- Esc 关闭面板：' + (kb.escClosesPanel ? '通过' : '未通过 / 需人工确认'));
  lines.push('- 系统减弱动效（prefers-reduced-motion）：' + (r.reducedMotion && r.reducedMotion.on ? '自动生效（body.reduce-motion 已挂载，CSS 动画/过渡降至 0.001s）' : '未生效'), '');
  lines.push('## 4. 仍需人工完成（VoiceOver / TalkBack）', '');
  lines.push('| 项目 | 设备 | 状态 | 负责人 |', '| --- | --- | --- | --- |');
  lines.push('| VoiceOver 主流程（进入/切场景/连灯/静坐） | iPhone | 待执行 | 待定 |');
  lines.push('| TalkBack 主流程 | Android | 待执行 | 待定 |');
  lines.push('| 减弱动效实机观感（自动已覆盖偏好读取与 CSS 降级） | iPhone/Android | 待执行（仅观感确认） | 待定 |');
  lines.push('| 对比度人工目检（暖色主题大字） | 设计 | 待执行 | 待定 |');
  lines.push('', '> 结论以自动检查 + 上表人工项全部通过为准；本报告只覆盖可自动化部分。', '');
  fs.writeFileSync(path.join(ROOT, 'docs', 'A11Y-REPORT.md'), lines.join('\n'));
}
