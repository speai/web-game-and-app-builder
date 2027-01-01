// 生成冒烟页 PWA manifest 引用的 3 个 PNG 图标（tools/smoke/render/public/icons/），零依赖 Node zlib。
// 设计：深蓝底 + 青色发光轨道环 + 暖橙星点（与 0.2.0 默认 midnight/neon 主题一致）；maskable 版保持中央 80% 安全区。

import { crc32, deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const outDir = path.join(root, 'tools', 'smoke', 'render', 'public', 'icons');
mkdirSync(outDir, { recursive: true });

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])) >>> 0, 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function renderIcon(size, maskable) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  // maskable：内容缩进到中央 80% 安全区；普通图标轨道环稍大
  const scale = maskable ? 0.78 : 1.0;
  const ringR = size * 0.27 * scale;
  const ringW = size * 0.045 * scale;
  const ballX = cx + Math.cos(-0.62) * ringR;
  const ballY = cy + Math.sin(-0.62) * ringR;
  const ballR = size * 0.075 * scale;
  const cornerR = maskable ? 0 : size * 0.22;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.hypot(dx, dy);
      // 背景：径向渐变 深海军蓝 → 近黑
      const bgT = smoothstep(0, size * 0.72, d);
      let r = 13 * (1 - bgT) + 5 * bgT;
      let g = 24 * (1 - bgT) + 9 * bgT;
      let b = 54 * (1 - bgT) + 22 * bgT;
      // 环境光晕（青色）
      const glow = Math.exp(-((d - ringR) ** 2) / (2 * (size * 0.11) ** 2)) * 0.55;
      r += 30 * glow;
      g += 160 * glow;
      b += 205 * glow;
      // 轨道环
      const ring = 1 - smoothstep(ringW * 0.55, ringW, Math.abs(d - ringR));
      r = r * (1 - ring) + 56 * ring;
      g = g * (1 - ring) + 232 * ring;
      b = b * (1 - ring) + 255 * ring;
      // 暖橙星点
      const bd = Math.hypot(x - ballX, y - ballY);
      const ball = 1 - smoothstep(ballR * 0.75, ballR, bd);
      r = r * (1 - ball) + 255 * ball;
      g = g * (1 - ball) + 154 * ball;
      b = b * (1 - ball) + 61 * ball;
      // 第二颗小星
      const sx = cx + Math.cos(2.35) * ringR * 0.92;
      const sy = cy + Math.sin(2.35) * ringR * 0.92;
      const sball = 1 - smoothstep(size * 0.02, size * 0.04, Math.hypot(x - sx, y - sy));
      r = r * (1 - sball) + 255 * sball;
      g = g * (1 - sball) + 224 * sball;
      b = b * (1 - sball) + 140 * sball;
      let alpha = 255;
      if (cornerR > 0) {
        // 圆角矩形 alpha（普通图标）
        const qx = Math.max(Math.abs(dx) - (size / 2 - cornerR), 0);
        const qy = Math.max(Math.abs(dy) - (size / 2 - cornerR), 0);
        const cornerDist = Math.hypot(qx, qy);
        alpha = Math.round(255 * (1 - smoothstep(cornerR - 1.5, cornerR + 0.5, cornerDist)));
      }
      const i = (y * size + x) * 4;
      rgba[i] = Math.round(clamp01(r / 255) * 255);
      rgba[i + 1] = Math.round(clamp01(g / 255) * 255);
      rgba[i + 2] = Math.round(clamp01(b / 255) * 255);
      rgba[i + 3] = alpha;
    }
  }
  return encodePng(size, size, rgba);
}

const targets = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true],
];
for (const [name, size, maskable] of targets) {
  const png = renderIcon(size, maskable);
  writeFileSync(path.join(outDir, name), png);
  console.log(`[smoke-icons] ${name} ${size}x${size} ${png.byteLength}B`);
}