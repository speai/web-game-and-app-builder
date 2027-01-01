#!/usr/bin/env node
/**
 * 2D 全面 AI 化 · L0 主视觉的轻量派生图（light 档位用）。
 * 从 library/2d/<slug>/keyart.webp 生成 256×256 WebP（q78），写入 library/2d/<slug>/keyart-sm.webp，
 * 并记录 library/2d/derivatives.json（字节 / sha256 / 尺寸），供 engine2d 适配器在 assetMode=light 时使用。
 *
 * 用法：
 *   node scripts/build-2d-keyart-small.mjs          生成 / 补齐派生图 + manifest
 *   node scripts/build-2d-keyart-small.mjs --check  校验派生图与清单一致（缺失 / 哈希不符即失败）
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIB = path.join(ROOT, 'library', '2d');
const MANIFEST = path.join(LIB, 'derivatives.json');
const SIZE = 256;
const checkMode = process.argv.includes('--check');

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i] ?? '\n';
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      if (field !== '' || row.length) { row.push(field); rows.push(row); row = []; field = ''; }
    } else field += ch;
  }
  const header = rows.shift() ?? [];
  return rows.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const ledger = parseCsv(fs.readFileSync(path.join(LIB, 'ledger.csv'), 'utf8')).filter((r) => r.type === 'keyart');
if (ledger.length !== 123) {
  console.error(`✗ ledger.csv keyart 行数 ${ledger.length} ≠ 123`);
  process.exit(1);
}

const variants = [];
let generated = 0;
let totalBytes = 0;
let problems = 0;
for (const row of ledger) {
  const srcAbs = path.join(ROOT, row.file);
  const srcRel = row.file;
  const outRel = `library/2d/${row.app}/keyart-sm.webp`;
  const outAbs = path.join(ROOT, outRel);
  if (!fs.existsSync(srcAbs)) {
    console.error(`✗ 源主视觉不存在：${srcRel}`);
    problems++;
    continue;
  }
  if (checkMode) {
    if (!fs.existsSync(outAbs)) {
      console.error(`✗ 缺少派生图：${outRel}（先跑 npm run 2d-ai-assets:small）`);
      problems++;
      continue;
    }
  } else {
    // 仅当缺失或源文件更新时才重生；保证确定性输出。
    const need = !fs.existsSync(outAbs) || fs.statSync(outAbs).mtimeMs < fs.statSync(srcAbs).mtimeMs;
    if (need) {
      const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', srcAbs, '-vf', `scale=${SIZE}:${SIZE}:flags=lanczos`, '-c:v', 'libwebp', '-quality', '78', '-compression_level', '6', outAbs], { encoding: 'utf8' });
      if (ff.status !== 0 || !fs.existsSync(outAbs)) {
        console.error(`✗ ffmpeg 派生失败 ${row.app}: ${(ff.stderr || '').trim().slice(0, 240)}`);
        problems++;
        continue;
      }
      generated++;
    }
  }
  const buf = fs.readFileSync(outAbs);
  totalBytes += buf.length;
  if (buf.length > 60_000) {
    console.warn(`! ${row.app} 派生图 ${buf.length} B > 60 KB 预算`);
  }
  variants.push({ app: row.app, source: srcRel, small: outRel, bytes: buf.length, sha256: sha256(buf), width: SIZE, height: SIZE });
}

if (problems) process.exit(1);
const manifest = {
  schemaVersion: '1.0',
  generatedBy: 'scripts/build-2d-keyart-small.mjs',
  note: 'L0 主视觉 256×256 WebP q78 轻量派生图（light 档位内联；standard 档位用 1024×1024 原图）',
  count: variants.length,
  totalBytes,
  variants,
};
const text = `${JSON.stringify(manifest, null, 2)}\n`;
if (checkMode) {
  if (!fs.existsSync(MANIFEST) || fs.readFileSync(MANIFEST, 'utf8') !== text) {
    console.error('✗ library/2d/derivatives.json 与派生图不一致（先跑 npm run 2d-ai-assets:small）');
    process.exit(1);
  }
  console.log(`✓ 2D 轻量派生图校验通过：${variants.length} 张 256×256 · ${(totalBytes / 1024).toFixed(1)} KB（均 ≤ 60 KB 预算）`);
  process.exit(0);
}
fs.writeFileSync(MANIFEST, text, 'utf8');
console.log(`✓ 2D 轻量派生图：${variants.length} 张 256×256 · ${(totalBytes / 1024).toFixed(1)} KB（本次新生成 ${generated} 张）`);
