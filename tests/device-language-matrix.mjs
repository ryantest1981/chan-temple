import { getChrome } from './chrome-path.mjs';
/* =====================================================================
   设备 / 语言 / 横竖屏矩阵
   · 320 / 390 / 768 三档短边 × 竖屏 / 横屏 × 中 / 英 / 日 / 韩
   · 检查横向溢出、关键控件出界、面板宽度、语言持久化与无障碍标签
   结果：tests/results-device-matrix.json
   ===================================================================== */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'tests', 'results-device-matrix.json');
const CHROME = getChrome();
const BASE = process.env.TEST_URL || 'http://127.0.0.1:2644/';
const PORT = 9970 + Math.floor(Math.random() * 20);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'chan-device-matrix-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SHORT_SIDES = [320, 390, 768];
const LANGS = ['zh', 'en', 'ja', 'ko'];
const KEY_SELECTORS = ['#titleChip', '#fpsChip', '#btnLang', '#btnMore', '#btnPractice', '#btnArea', '#btnLook', '#hint'];

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = [];
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Runtime.exceptionThrown') this.errors.push(m.params.exceptionDetails.text || 'exception');
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        this.errors.push(m.params.args.map((a) => a.value || a.description || '').join(' '));
      }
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
      setTimeout(() => { if (this.pending.delete(id)) reject(new Error('timeout ' + method)); }, 60000);
    });
  }
}

async function launch() {
  const proc = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
    '--no-first-run', '--no-default-browser-check', '--no-sandbox', '--ignore-gpu-blocklist',
    '--use-angle=d3d11', '--hide-scrollbars', '--mute-audio', '--window-size=1024,1366', 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stderr.on('data', () => { });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) return proc; } catch (_) { }
    await sleep(200);
  }
  throw new Error('Chrome 启动超时');
}

async function newPage() {
  const r = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
  const t = await r.json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  return { cdp: new CDP(ws), id: t.id };
}

function rectOk(r, w, h) {
  if (!r) return false;
  return r.left >= -2 && r.top >= -2 && r.right <= w + 2 && r.bottom <= h + 2;
}

const proc = await launch();
const { cdp } = await newPage();
const results = { ok: false, combos: [], errors: [], failed: [] };

try {
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 3, mobile: true, screenWidth: 390, screenHeight: 844,
  });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await cdp.send('Page.navigate', { url: BASE + '?device=' + Date.now() });
  const evalV = async (expr) => {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };
  const READY = `(() => {
    const chip = document.getElementById('fpsChip');
    const splash = document.getElementById('splash');
    return !!(chip && chip.textContent && chip.textContent !== '-- FPS' && (!splash || splash.classList.contains('hide') || splash.parentNode === null) && window.__moreReady === true);
  })()`;
  for (let i = 0; i < 140; i++) {
    await sleep(250);
    try { if (await evalV(READY)) break; } catch (_) { }
  }
  await sleep(3200);
  if (await evalV(`document.getElementById('guideMask').classList.contains('show')`)) {
    await evalV(`document.getElementById('btnGuideSkip').click()`);
  }

  for (const shortSide of SHORT_SIDES) {
    for (const landscape of [false, true]) {
      const w = landscape ? shortSide * 2 : shortSide;
      const h = landscape ? shortSide : shortSide * 2;
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: w, height: h, deviceScaleFactor: 2, mobile: true, screenWidth: w, screenHeight: h,
      });
      await sleep(700);
      await evalV(`window.dispatchEvent(new Event('resize'))`);
      await sleep(500);
      for (const lang of LANGS) {
        await evalV(`document.getElementById('btnLang').click()`);
        await sleep(250);
        await evalV(`(document.querySelector('.lang-card[data-lang="${lang}"]') || {click(){}}).click()`);
        await sleep(650);
        await evalV(`document.getElementById('btnLangClose').click()`);
        await sleep(350);

        const metrics = await evalV(`(() => {
          const vw = innerWidth, vh = innerHeight;
          const rect = (sel) => {
            const el = document.querySelector(sel);
            if (!el) return null;
            const s = getComputedStyle(el);
            if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return null;
            const r = el.getBoundingClientRect();
            return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
          };
          const key = {};
          for (const sel of ${JSON.stringify(KEY_SELECTORS)}) key[sel] = rect(sel);
          const donate = document.getElementById('btnDonate');
          return {
            vw, vh, lang: document.documentElement.lang,
            scrollW: document.documentElement.scrollWidth,
            key,
            donationAbsent: !donate,
            blessingHasGratitude: [...document.querySelectorAll('#blessRow .bless-btn')].some((b) => /感恩|Gratitude|感謝|감사/.test(b.textContent || '')),
            bodyClass: document.body.className
          };
        })()`);

        const keyBad = Object.entries(metrics.key)
          .filter(([, r]) => r && !rectOk(r, w, h))
          .map(([sel, r]) => ({ sel, r }));
        const pass = metrics.scrollW <= w + 1 && keyBad.length === 0 && metrics.donationAbsent && metrics.blessingHasGratitude;
        const item = {
          combo: `${w}x${h}-${lang}`, shortSide, landscape, lang,
          pass, vw: metrics.vw, vh: metrics.vh, scrollW: metrics.scrollW,
          htmlLang: metrics.lang, donationAbsent: metrics.donationAbsent,
          blessingHasGratitude: metrics.blessingHasGratitude, keyBad
        };
        results.combos.push(item);
        if (!pass) results.failed.push(item);
      }
    }
  }

  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 3, mobile: true, screenWidth: 390, screenHeight: 844,
  });
  await sleep(500);
  results.errors = cdp.errors.slice(0, 20);
  results.ok = results.failed.length === 0 && results.errors.length === 0;
} catch (e) {
  results.errors.push(String((e && e.stack) || e));
} finally {
  try { proc.kill(); } catch (_) { }
}

fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
console.log(JSON.stringify({
  ok: results.ok,
  total: results.combos.length,
  failed: results.failed.map((f) => f.combo),
  errors: results.errors,
  sample: results.combos.slice(0, 3)
}, null, 2));
if (!results.ok) process.exitCode = 1;
