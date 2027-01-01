#!/usr/bin/env node
// hidden3d 原创资产：Blender 程序化建模（39 个 GLB：三场景房间壳 / 6 件共享家具 / 30 件找物摆件）→ .blend → GLB（走 scripts/assets-blender.mjs）。
// 用法：node scripts/hidden3d-blender.mjs [--only kart,palm] [--skip-build] [--skip-export]

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const blender = process.env.BLENDER_BIN ?? 'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe';
const buildScript = join(root, 'assets-src', 'hidden3d', 'blender', 'build_assets.py');
const blendDir = join(root, 'assets-src', 'hidden3d', 'blender');
const modelDir = join(root, 'apps', 'hidden3d', 'public', 'assets', 'models');

const NAMES = [
  'attic-shell', 'toys-shell', 'sub-shell', 'shelf', 'rug', 'chest', 'floor-lamp', 'cushion', 'crate', 'spellbook', 'crystal-ball', 'owl', 'potion', 'candle', 'key', 'pocket-watch', 'mushroom', 'teapot', 'wand', 'teddy', 'robot', 'rocket', 'blocks', 'drum', 'top', 'train', 'kite', 'ball', 'dino', 'dive-helmet', 'shell', 'starfish', 'pearl', 'anchor', 'compass', 'message-bottle', 'octopus', 'seahorse', 'bubble-lamp',
];

const argv = process.argv.slice(2);
let only = [];
let skipBuild = false;
let skipExport = false;
let statsOnly = false;
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === '--only') only = String(argv[++i] ?? '').split(',').filter(Boolean);
  else if (argv[i] === '--skip-build') skipBuild = true;
  else if (argv[i] === '--skip-export') skipExport = true;
  else if (argv[i] === '--stats-only') statsOnly = true;
  else throw new Error(`unknown argument: ${argv[i]}`);
}
const targets = only.length ? only : NAMES;
mkdirSync(blendDir, { recursive: true });
mkdirSync(modelDir, { recursive: true });
const statsPath = join(blendDir, 'build-stats.json');
// 局部重建（--only）时与已有汇总合并，避免把上一次的 22 件清单覆盖成只剩本次几件
const previous = new Map();
if (existsSync(statsPath)) {
  try {
    for (const m of JSON.parse(readFileSync(statsPath, 'utf8')).models ?? []) previous.set(m.name, m);
  } catch { /* 旧文件损坏则忽略 */ }
}
const summary = { ok: true, blender, models: [] };

function inspectModel(name) {
  const out = join(modelDir, `${name}.glb`);
  if (!existsSync(out)) throw new Error(`missing GLB: ${out}`);
  const statsOut = join(blendDir, `${name}.stats.json`);
  const stats = existsSync(statsOut) ? JSON.parse(readFileSync(statsOut, 'utf8')) : null;
  const bytes = statSync(out).size;
  let glbInfo = null;
  try {
    const buf = readFileSync(out);
    const jsonLen = buf.readUInt32LE(12);
    const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
    glbInfo = { nodes: (json.nodes ?? []).map((n) => n.name).filter(Boolean), meshes: (json.meshes ?? []).length, materials: (json.materials ?? []).length };
  } catch { glbInfo = null; }
  return { name, bytes, triangles: stats?.totalTriangles ?? stats?.triangles ?? null, nodes: glbInfo?.nodes ?? [], materials: glbInfo?.materials ?? 0 };
}

if (statsOnly) {
  for (const name of targets) {
    const m = inspectModel(name);
    previous.set(name, m);
    console.log(`[hidden3d-blender] stats ${name}: ${m.bytes} B tris=${m.triangles ?? '?'} mats=${m.materials ?? '?'}`);
  }
  summary.models = [...NAMES.map((n) => previous.get(n)).filter(Boolean)];
  writeFileSync(statsPath, JSON.stringify(summary, null, 2) + '\n');
  console.log(`[hidden3d-blender] stats-only summary: ${summary.models.length} models`);
  process.exit(0);
}

if (!skipBuild) {
  const buildArgs = [buildScript, '--', '--out-dir', blendDir];
  if (only.length) buildArgs.push('--only', targets.join(','));
  console.log(`[hidden3d-blender] building ${targets.length} .blend via Blender ...`);
  const res = spawnSync(blender, ['-b', '--factory-startup', '--python', ...buildArgs], { encoding: 'utf8', timeout: 900000, maxBuffer: 64 * 1024 * 1024 });
  const combined = `${res.stdout ?? ''}\n${res.stderr ?? ''}`;
  if (res.status !== 0 || /Traceback \(most recent call last\)/.test(combined)) {
    console.error(combined.slice(-5000));
    throw new Error(`Blender build failed with code ${res.status}`);
  }
  const line = (res.stdout ?? '').split(/\r?\n/).find((l) => l.startsWith('[hidden3d-blender] {') && l.includes('"built"'));
  if (!line) throw new Error('Blender build produced no summary line');
  const parsed = JSON.parse(line.slice('[hidden3d-blender] '.length));
  console.log(`[hidden3d-blender] built: ${parsed.built.map((b) => `${b.name}(${b.tris}t)`).join(', ')}`);
}

if (!skipExport) {
  for (const name of targets) {
    const blend = join(blendDir, `${name}.blend`);
    if (!existsSync(blend)) throw new Error(`missing .blend: ${blend}`);
    const out = join(modelDir, `${name}.glb`);
    const statsOut = join(blendDir, `${name}.stats.json`);
    const res = spawnSync(process.execPath, [join(root, 'scripts', 'assets-blender.mjs'), '--in', blend, '--out', out, '--stats-out', statsOut], { encoding: 'utf8', timeout: 300000, maxBuffer: 32 * 1024 * 1024 });
    if (res.status !== 0) {
      console.error(res.stderr?.slice(-3000));
      throw new Error(`export failed for ${name}`);
    }
    const sample = inspectModel(name);
    summary.models.push(sample);
    console.log(`[hidden3d-blender] ${name}: ${sample.bytes} B tris=${sample.triangles ?? '?'} mats=${sample.materials ?? '?'}`);
  }
  for (const m of summary.models) previous.set(m.name, m);
  summary.models = [...NAMES.map((n) => previous.get(n)).filter(Boolean)];
  const totalBytes = summary.models.reduce((a, m) => a + m.bytes, 0);
  const totalTris = summary.models.reduce((a, m) => a + (m.triangles ?? 0), 0);
  console.log(`[hidden3d-blender] total ${summary.models.length} models ${totalBytes} B (${(totalBytes / 1048576).toFixed(2)} MB) tris=${totalTris}`);
  writeFileSync(statsPath, JSON.stringify(summary, null, 2) + '\n');
}