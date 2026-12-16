#!/usr/bin/env node
/* 串行跑完整前端回归；需要先启动网关并设置 TEST_URL。
 * 用法：TEST_URL=http://127.0.0.1:2644/ node tests/run-all.mjs
 *      TEST_URL=... node tests/run-all.mjs --with-network
 *      TEST_URL=... node tests/run-all.mjs --with-network --with-baseline
 */
import { spawn } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const TEST_URL = process.env.TEST_URL || 'http://127.0.0.1:2567/';
const withBaseline = process.argv.includes('--with-baseline');
const withNetwork = process.argv.includes('--with-network') || process.env.RUN_NETWORK === '1';
const tests = [
  'functional-smoke.mjs',
  'pagoda-smoke.mjs',
  'panel-layout-matrix.mjs',
  'device-language-matrix.mjs',
  ...(withNetwork ? ['network-matrix.mjs'] : []),
  ...(withBaseline ? ['screenshot-baseline.mjs', 'perf-new-scenes.mjs'] : [])
];

function run(file) {
  return new Promise((resolve) => {
    console.log('\n=== ' + file + ' ===');
    const p = spawn(process.execPath, [path.join(ROOT, 'tests', file)], {
      cwd: ROOT,
      env: { ...process.env, TEST_URL },
      stdio: 'inherit'
    });
    p.on('exit', (code) => resolve(code || 0));
    p.on('error', () => resolve(1));
  });
}

let failed = 0;
for (const file of tests) {
  const code = await run(file);
  if (code !== 0) failed++;
}
console.log('\nrun-all: ' + (tests.length - failed) + '/' + tests.length + ' passed');
process.exit(failed ? 1 : 0);
