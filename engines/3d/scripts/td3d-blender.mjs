#!/usr/bin/env node
// td3d 原创资产：Blender 程序化建模（3 间房 GLB：room-study / room-lab / room-cabin）→ .blend → GLB（走 scripts/assets-blender.mjs）。
// 用法：node scripts/td3d-blender.mjs [--only room-study,room-lab] [--skip-build] [--skip-export]

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const blender = process.env.BLENDER_BIN ?? 'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe';
const buildScript = join(root, 'assets-src', 'td3d', 'blender', 'build_assets.py');
const blendDir = join(root, 'assets-src', 'td3d', 'blender');
const modelDir = join(root, 'apps', 'td3d', 'public', 'assets', 'models');

const NAMES = ['env-grass','env-snow','env-lava','tower-arrow','tower-cannon','tower-frost','tower-tesla','tower-flame','enemy-slime','enemy-runner','enemy-brute','enemy-shield','enemy-wisp','enemy-splitter','enemy-shaman','enemy-titan'];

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
  console.log(`[td3d-blender] building ${targets.length} .blend via Blender ...`);
  const res = spawnSync(blender, ['-b', '--factory-startup', '--python', ...buildArgs], {
    encoding: 'utf8',
    timeout: 900000,
    maxBuffer: 64 * 1024 * 1024,
  });
  const combined = `${res.stdout ?? ''}\n${res.stderr ?? ''}`;
  if (res.status !== 0 || /Traceback \(most recent call last\)/.test(combined)) {
    console.error(combined.slice(-5000));
    throw new Error(`Blender build failed with code ${res.status}`);
  }
  const line = (res.stdout ?? '').split(/\r?\n/).find((l) => l.startsWith('[td3d-blender] {') && l.includes('"built"'));
  if (!line) throw new Error('Blender build produced no summary line');
  const parsed = JSON.parse(line.slice('[td3d-blender] '.length));
  console.log(`[td3d-blender] built: ${parsed.built.map((b) => `${b.name}(${b.bytes}B)`).join(', ')}`);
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
      console.error(res.stderr?.slice(-3000));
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
    let glbInfo = null;
    try {
      const buf = readFileSync(out);
      const jsonLen = buf.readUInt32LE(12);
      const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
      glbInfo = {
        nodes: (json.nodes ?? []).map((n) => n.name).filter(Boolean),
        meshes: (json.meshes ?? []).length,
        materials: (json.materials ?? []).length,
      };
    } catch {
      glbInfo = null;
    }
    summary.models.push({
      name,
      glb: `apps/td3d/public/assets/models/${name}.glb`,
      bytes,
      triangles: stats?.totalTriangles ?? null,
      vertices: stats?.totalVertices ?? null,
      objects: stats?.objectCount ?? null,
      materials: stats?.materials ?? [],
      nodes: glbInfo?.nodes ?? [],
      hotspots: (glbInfo?.nodes ?? []).filter((n) => n.startsWith('HS_')).map((n) => n.split('__')[0]),
      exportMs: summaryLine?.wallMs ?? null,
    });
    const hsIds = [...new Set(summary.models[summary.models.length - 1].hotspots)];
    console.log(`[td3d-blender] ${name}: ${bytes} B, tris=${stats?.totalTriangles ?? '?'}, objects=${stats?.objectCount ?? '?'}, materials=${stats?.materials?.length ?? '?'}, hotspots=[${hsIds.join(',')}]`);
  }
  if (!only.length) {
    writeFileSync(join(blendDir, 'build-stats.json'), JSON.stringify({ ...summary, builtAt: new Date().toISOString() }, null, 2) + '\n', 'utf8');
  }
}
console.log(`[td3d-blender] done models=${summary.models.length} totalBytes=${summary.models.reduce((a, m) => a + m.bytes, 0)}`);
