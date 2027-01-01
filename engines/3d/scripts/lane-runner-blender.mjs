#!/usr/bin/env node
// lane-runner 原创资产：Blender 程序化建模 → .blend → GLB（走 tools/blender/export.py）。
// 用法：node scripts/lane-runner-blender.mjs [--only a,b] [--skip-build] [--skip-export]

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const blender = process.env.BLENDER_BIN ?? 'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe';
const buildScript = join(root, 'assets-src', 'lane-runner', 'blender', 'build_assets.py');
const blendDir = join(root, 'assets-src', 'lane-runner', 'blender');
const modelDir = join(root, 'apps', 'lane-runner', 'public', 'assets', 'models');

const NAMES = [
  'char-runner',
  'obstacle-block',
  'obstacle-hurdle',
  'obstacle-beam',
  'pickup-coin',
  'pickup-shield',
  'pickup-magnet',
  'env-city',
  'env-canyon',
  'env-snow',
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
  console.log(`[lane-blender] building ${targets.length} .blend via Blender ...`);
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
  const line = (res.stdout ?? '').split(/\r?\n/).find((l) => l.startsWith('[lane-blender] '));
  if (!line) throw new Error('Blender build produced no summary line');
  const parsed = JSON.parse(line.slice('[lane-blender] '.length));
  console.log(`[lane-blender] built: ${parsed.built.map((b) => `${b.name}(${b.bytes}B)`).join(', ')}`);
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
    summary.models.push({
      name,
      glb: `apps/lane-runner/public/assets/models/${name}.glb`,
      bytes,
      triangles: stats?.totalTriangles ?? null,
      vertices: stats?.totalVertices ?? null,
      objects: stats?.objectCount ?? null,
      materials: stats?.materials ?? [],
      exportMs: summaryLine?.wallMs ?? null,
    });
    console.log(`[lane-blender] ${name}: ${bytes} B, tris=${stats?.totalTriangles ?? '?'}, objects=${stats?.objectCount ?? '?'}`);
  }
  if (!only.length) {
    writeFileSync(join(blendDir, 'build-stats.json'), JSON.stringify({ ...summary, builtAt: new Date().toISOString() }, null, 2) + '\n', 'utf8');
  }
}
console.log(`[lane-blender] done models=${summary.models.length} totalBytes=${summary.models.reduce((a, m) => a + m.bytes, 0)}`);