#!/usr/bin/env node
// 把 Blender 渲染的影棚 HDRI（assets-src/shared/env/studio-2.hdr）嵌入 @games3d/render 的 TS 模块：
//   packages/render/src/env/studio-hdri.ts（base64 常量 + 元信息），避免 Vite 资产路径 / 单文件导出 / SW 预缓存三处额外接线。
// 用法：node scripts/hdri-embed.mjs [--check]
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcRel = 'assets-src/shared/env/studio-2.hdr';
const outRel = 'packages/render/src/env/studio-hdri.ts';
const srcAbs = join(root, srcRel);
const outAbs = join(root, outRel);
const check = process.argv.includes('--check');

if (!existsSync(srcAbs)) {
  console.error(`[hdri-embed] missing ${srcRel}; run tools/blender/render_hdri.py first`);
  process.exit(1);
}
const data = readFileSync(srcAbs);
const sha = createHash('sha256').update(data).digest('hex');
const statsAbs = join(root, 'docs/probes/2026-12-29-hdri-blender.json');
let meta = { width: 512, height: 256, renderWidth: 1024, renderHeight: 512, samples: 64, renderMs: 0, device: 'unknown' };
if (existsSync(statsAbs)) {
  try {
    const s = JSON.parse(readFileSync(statsAbs, 'utf8'));
    meta = {
      width: s.outWidth ?? 512,
      height: s.outHeight ?? 256,
      renderWidth: s.renderWidth ?? 1024,
      renderHeight: s.renderHeight ?? 512,
      samples: s.samples ?? 64,
      renderMs: s.renderMs ?? 0,
      device: s.device ?? 'unknown',
    };
  } catch {
    /* keep defaults */
  }
}
const ts = `// 由 scripts/hdri-embed.mjs 生成，勿手改。
// 源：${srcRel}（${data.length} B，sha256=${sha}）
// 生成：tools/blender/render_hdri.py · Blender ${meta.renderWidth}×${meta.renderHeight} → ${meta.width}×${meta.height} · ${meta.samples} spp · ${meta.device} · ${meta.renderMs} ms
// 许可：CC0-1.0（程序化原创，无第三方素材）
export const STUDIO_HDRI_META = {
  name: 'studio-2',
  width: ${meta.width},
  height: ${meta.height},
  bytes: ${data.length},
  sha256: '${sha}',
  source: '${srcRel}',
  license: 'CC0-1.0',
  generator: 'tools/blender/render_hdri.py',
} as const;

export const STUDIO_HDRI_BASE64 =
  '${data.toString('base64')}';
`;
if (check) {
  if (!existsSync(outAbs)) {
    console.error(`[hdri-embed] missing ${outRel}`);
    process.exit(1);
  }
  const cur = readFileSync(outAbs, 'utf8');
  if (cur !== ts) {
    console.error(`[hdri-embed] ${outRel} is stale; run node scripts/hdri-embed.mjs`);
    process.exit(1);
  }
  console.log(`[hdri-embed] OK ${outRel} (${data.length} B, sha256 ${sha.slice(0, 12)}…)`);
} else {
  mkdirSync(dirname(outAbs), { recursive: true });
  writeFileSync(outAbs, ts);
  console.log(`[hdri-embed] wrote ${outRel} (${data.length} B → ${ts.length} chars, sha256 ${sha.slice(0, 12)}…)`);
}