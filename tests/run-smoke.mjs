import { spawn } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const TEST_URL = process.env.TEST_URL || 'http://127.0.0.1:2567/';
const files = ['functional-smoke.mjs', 'pagoda-smoke.mjs', 'panel-layout-matrix.mjs'];

for (const file of files) {
  console.log('\n=== ' + file + ' ===');
  const code = await new Promise((resolve) => {
    const p = spawn(process.execPath, [path.join(ROOT, 'tests', file)], {
      cwd: ROOT, env: { ...process.env, TEST_URL }, stdio: 'inherit'
    });
    p.on('exit', (c) => resolve(c || 0));
    p.on('error', () => resolve(1));
  });
  if (code !== 0) process.exit(code);
}
process.exit(0);
