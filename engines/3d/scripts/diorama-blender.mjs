#!/usr/bin/env node
// diorama 原创资产：Blender 程序化建模（30 个 GLB：地形 6 + 建筑 8 + 植被 8 + 装饰 8）→ .blend → GLB（走 scripts/assets-blender.mjs）。
// 用法：node scripts/diorama-blender.mjs [--only a,b] [--skip-build] [--skip-export]

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const blender = process.env.BLENDER_BIN ?? 'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe';
const buildScript = join(root, 'assets-src', 'diorama', 'blender', 'build_assets.py');
const blendDir = join(root, 'assets-src', 'diorama', 'blender');
const modelDir = join(root, 'apps', 'diorama', 'public', 'assets', 'models');

const NAMES = ['base-island', 'tile-grass', 'tile-sand', 'tile-water', 'tile-rock', 'tile-path', 'house-cottage', 'house-cabin', 'windmill', 'lighthouse', 'tower-stone', 'chapel', 'cafe', 'barn', 'tree-pine', 'tree-oak', 'tree-sakura', 'tree-palm', 'tree-birch', 'bush', 'flowers', 'reeds', 'dock', 'boat', 'rock-s', 'rock-l', 'fence', 'bench', 'lamp', 'well'];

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
  // 每个模型独立一个 Blender 进程：build_assets.py 每个模型从空场景开始，避免多模型同进程状态残留。
  const builtAll = [];
  for (const target of targets) {
    console.log(`[diorama-blender] building ${target}.blend via Blender ...`);
    const res = spawnSync(blender, ['-b', '--factory-startup', '--python', buildScript, '--', '--out-dir', blendDir, '--only', target], {
      encoding: 'utf8',
      timeout: 180000,
      maxBuffer: 64 * 1024 * 1024,
    });
    const outText = `${res.stdout ?? ''}\n${res.stderr ?? ''}`;
    const line = outText.split(/\r?\n/).reverse().find((l) => l.startsWith('[dio-blender] {'));
    if (res.status !== 0 || !line) {
      console.error(outText.slice(-2500));
      throw new Error(`Blender build failed for ${target} (code ${res.status})`);
    }
    const parsed = JSON.parse(line.slice('[dio-blender] '.length));
    builtAll.push(...parsed.built);
  }
  console.log(`[diorama-blender] built: ${builtAll.map((b) => `${b.name}(${b.bytes}B)`).join(', ')}`);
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
      { encoding: 'utf8', timeout: 300000, maxBuffer: 32 * 1024 * 1024, env: { ...process.env, G3D_EXPORT_IMAGE_FORMAT: 'NONE' } },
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
    // 解析 GLB 头部，登记节点名（Net / Wheel 等供 app 驱动的子对象）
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
      glb: `apps/diorama/public/assets/models/${name}.glb`,
      bytes,
      triangles: stats?.totalTriangles ?? null,
      vertices: stats?.totalVertices ?? null,
      objects: stats?.objectCount ?? null,
      materials: stats?.materials ?? [],
      nodes: glbInfo?.nodes ?? [],
      exportMs: summaryLine?.wallMs ?? null,
    });
    console.log(`[diorama-blender] ${name}: ${bytes} B, tris=${stats?.totalTriangles ?? '?'}, objects=${stats?.objectCount ?? '?'}, nodes=[${(glbInfo?.nodes ?? []).slice(0, 8).join(',')}]`);
  }
  if (!only.length) {
    writeFileSync(join(blendDir, 'build-stats.json'), JSON.stringify({ ...summary, builtAt: new Date().toISOString() }, null, 2) + '\n', 'utf8');
  }
}
console.log(`[diorama-blender] done models=${summary.models.length} totalBytes=${summary.models.reduce((a, m) => a + m.bytes, 0)}`);