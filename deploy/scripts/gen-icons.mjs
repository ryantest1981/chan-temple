#!/usr/bin/env node
/* =====================================================================
   生成 PWA 图标（纯 Node，无第三方依赖）
   ---------------------------------------------------------------------
   输出：icon-192.png / icon-512.png / icon-maskable-512.png / icon-180.png
   图案：深棕底 + 金色佛堂剪影（屋顶 / 殿身 / 拱门 / 背光）
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '..', 'frontend', 'icons'));
fs.mkdirSync(OUT, { recursive: true });

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function mix(a, b, t) { return a + (b - a) * t; }
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

// 场景坐标：0..1
function insideTemple(u, v, maskable) {
  const s = maskable ? 0.78 : 1; // maskable 缩小主体，留安全区
  const x = (u - 0.5) / s + 0.5;
  const y = (v - 0.5) / s + 0.5;
  if (x < 0.06 || x > 0.94 || y < 0.12 || y > 0.86) return 0;

  // 殿身（深金）
  if (y >= 0.46 && y <= 0.74 && Math.abs(x - 0.5) <= 0.19) {
    const door = (y > 0.56 && y < 0.74 && Math.abs(x - 0.5) < 0.062) ||
      (y > 0.51 && y < 0.60 && Math.hypot(x - 0.5, y - 0.56) < 0.062);
    if (!door) return 3;
  }
  // 台基
  if (y >= 0.74 && y <= 0.785 && Math.abs(x - 0.5) <= 0.27) return 3;

  // 屋顶（两层，中金）：顶点在上，屋檐在下
  const roof1 = (y >= 0.22 && y <= 0.43 && Math.abs(x - 0.5) <= (y - 0.22) * 1.18);
  const roof2 = (y >= 0.41 && y <= 0.47 && Math.abs(x - 0.5) <= 0.30 - (y - 0.41) * 0.9);
  if (roof1 || roof2) return 2;

  // 背光圆环（浅金）
  const dh = Math.hypot(x - 0.5, y - 0.31);
  if (dh >= 0.235 && dh <= 0.265) return 1;
  return 0;
}

function render(size, maskable) {
  const SS = 3;
  const out = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (px + (sx + 0.5) / SS) / size;
          const v = (py + (sy + 0.5) / SS) / size;
          // 背景径向渐变
          const d = Math.hypot(u - 0.5, v - 0.42);
          const t = clamp01(d * 1.35);
          let cr = mix(58, 20, t), cg = mix(36, 12, t), cb = mix(16, 6, t);
          if (maskable) {
            // 全出血背景，避免桌面图标出现白角
            const edge = Math.min(u, 1 - u, v, 1 - v);
            const e = clamp01(edge / 0.06);
            cr = mix(14, cr, e); cg = mix(9, cg, e); cb = mix(4, cb, e);
          } else {
            // 圆角
            const rx = Math.abs(u - 0.5), ry = Math.abs(v - 0.5);
            const k = 0.5 - 0.14;
            if (rx > k && ry > k && Math.hypot(rx - k, ry - k) > 0.14) { cr = 0; cg = 0; cb = 0; a += 0; continue; }
          }
          const tone = insideTemple(u, v, maskable);
          if (tone) {
            const yy = clamp01((v - 0.2) / 0.6);
            if (tone === 1) { cr = mix(255, 236, yy); cg = mix(224, 184, yy); cb = mix(154, 104, yy); }
            else if (tone === 2) { cr = mix(230, 176, yy); cg = mix(178, 122, yy); cb = mix(92, 56, yy); }
            else { cr = mix(206, 150, yy); cg = mix(150, 96, yy); cb = mix(72, 42, yy); }
          }
          r += cr; g += cg; b += cb; a += 255;
        }
      }
      const n = SS * SS;
      const o = (py * size + px) * 4;
      out[o] = Math.round(r / n);
      out[o + 1] = Math.round(g / n);
      out[o + 2] = Math.round(b / n);
      out[o + 3] = Math.round(a / n);
    }
  }
  return encodePNG(size, size, out);
}

const jobs = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true],
  ['icon-180.png', 180, false]
];
for (const [name, size, maskable] of jobs) {
  const buf = render(size, maskable);
  fs.writeFileSync(path.join(OUT, name), buf);
  console.log('icon:', name, size + 'x' + size, buf.length + 'B');
}
