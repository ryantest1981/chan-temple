import fs from 'node:fs';

const candidates = [
  process.env.CHROME_PATH,
  process.env.GOOGLE_CHROME_BIN,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].filter(Boolean);

export function getChrome() {
  const found = candidates.find((p) => {
    try { return fs.existsSync(p); } catch (_) { return false; }
  });
  if (!found) {
    throw new Error('未找到 Chrome/Edge，请设置 CHROME_PATH 指向浏览器可执行文件');
  }
  return found;
}

export const CHROME = getChrome();
