#!/usr/bin/env node
// whack3d 原创资产：Blender 程序化建模（含 6 个带骨骼动画的 Q 版角色）→ .blend → GLB（走 scripts/assets-blender.mjs）。
// 用法：node scripts/whack3d-blender.mjs [--only a,b] [--skip-build] [--skip-export]

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const blender = process.env.BLENDER_BIN ?? 'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe';
const buildScript = join(root, 'assets-src', 'whack3d', 'blender', 'build_assets.py');
const blendDir = join(root, 'assets-src', 'whack3d', 'blender');
const modelDir = join(root, 'apps', 'whack3d', 'public', 'assets', 'models');

const NAMES = [
  'char-mole',
  'char-sprout',
  'char-bun',
  'char-pepper',
  'char-bolt',
  'char-spark',
  'hole',
  'hammer',
  'bomb',
  'item-freeze',
  'item-double',
  'item-hammer',
  'env-garden',
  'env-kitchen',
  'env-workshop',
];

const argv = process.argv.slice(2);
let only = [];
let skipBuild = false;
let skipExport = false;
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === '--only') only = String(argv[++i] ?? '').split(',').filter(Boolean);
  else if (argv[i] === '--skip-build') skipBuild = true;
  else if (argv[i] === '--skip-export') skipExport = true;
  else throw new Error(`unknown argument: ${argv[i]}`);
}
const targets = only.length ? only : NAMES;

mkdirSync(blendDir, { recursive: true });
mkdirSync(modelDir, { recursive: true });

const summary = { ok: true, blender, models: [] };

if (!skipBuild) {
  const buildArgs = [buildScript, '--', '--out-dir', blendDir];
  if (only.length) buildArgs.push('--only', targets.join(','));
  console.log(`[whack-blender] building ${targets.length} .blend via Blender ...`);
  const res = spawnSync(blender, ['-b', '--factory-startup', '--python', ...buildArgs], {
    encoding: 'utf8',
    timeout: 600000,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.status !== 0) {
    console.error(res.stderr?.slice(-4000));
    console.error(res.stdout?.slice(-3000));
    throw new Error(`Blender build failed with code ${res.status}`);
  }
  const line = (res.stdout ?? '').split(/\r?\n/).find((l) => l.startsWith('[whack-blender] '));
  if (!line) throw new Error('Blender build produced no summary line');
  const parsed = JSON.parse(line.slice('[whack-blender] '.length));
  console.log(`[whack-blender] built: ${parsed.built.map((b) => `${b.name}(${b.bytes}B)`).join(', ')}`);
}

if (!skipExport) {
  for (const name of targets) {
    const blend = join(blendDir, `${name}.blend`);
    if (!existsSync(blend)) throw new Error(`missing .blend: ${blend}`);
    const out = join(modelDir, `${name}.glb`);
    const statsOut = join(blendDir, `${name}.stats.json`);
    const res = spawnSync(
      process.execPath,
      [join(root, 'scripts', 'assets-blender.mjs'), '--in', blend, '--out', out, '--stats-out', statsOut],
      { encoding: 'utf8', timeout: 300000, maxBuffer: 32 * 1024 * 1024 },
    );
    if (res.status !== 0) {
      console.error(res.stderr?.slice(-2000));
      throw new Error(`export failed for ${name}`);
    }
    let summaryLine = null;
    for (const l of (res.stdout ?? '').split(/\r?\n/)) {
      if (l.trim().startsWith('{')) {
        try {
          summaryLine = JSON.parse(l.trim());
        } catch {
          /* ignore */
        }
      }
    }
    const stats = existsSync(statsOut) ? JSON.parse(readFileSync(statsOut, 'utf8')) : null;
    const bytes = statSync(out).size;
    // 解析 GLB 头部，登记骨骼 / 动画信息（角色资产需要）
    let glbInfo = null;
    try {
      const buf = readFileSync(out);
      const jsonLen = buf.readUInt32LE(12);
      const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
      glbInfo = {
        animations: (json.animations ?? []).map((a) => a.name).sort(),
        joints: (json.skins ?? []).map((s) => s.joints.length),
      };
    } catch {
      glbInfo = null;
    }
    summary.models.push({
      name,
      glb: `apps/whack3d/public/assets/models/${name}.glb`,
      bytes,
      triangles: stats?.totalTriangles ?? null,
      vertices: stats?.totalVertices ?? null,
      objects: stats?.objectCount ?? null,
      materials: stats?.materials ?? [],
      animations: glbInfo?.animations ?? [],
      joints: glbInfo?.joints ?? [],
      exportMs: summaryLine?.wallMs ?? null,
    });
    console.log(`[whack-blender] ${name}: ${bytes} B, tris=${stats?.totalTriangles ?? '?'}, objects=${stats?.objectCount ?? '?'}, anim=[${(glbInfo?.animations ?? []).join(',')}], joints=[${(glbInfo?.joints ?? []).join(',')}]`);
  }
  if (!only.length) {
    writeFileSync(join(blendDir, 'build-stats.json'), JSON.stringify({ ...summary, builtAt: new Date().toISOString() }, null, 2) + '\n', 'utf8');
  }
}
console.log(`[whack-blender] done models=${summary.models.length} totalBytes=${summary.models.reduce((a, m) => a + m.bytes, 0)}`);