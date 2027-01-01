#!/usr/bin/env node
// sokoban3d 24 关生成器：逆向拉动生成候选房间 → 步数 BFS 穷举证明可解并求理论最少步数 → 过滤难度带 → 回写 packages/kernel-sokoban3d/src/levels.ts。
// 用法：node scripts/sokoban3d-levels-gen.mjs [--only 3,8] [--max-states 1500000] [--max-ms 5000]
// 结果完全确定（每关尝试种子由关 id 派生），重复运行得到同一关卡包。

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRows, reversePullGenerate, hash32, solveBoard, isDeadlocked } from '../packages/kernel-sokoban3d/dist/index.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
let only = null;
let maxStates = 1_500_000;
let maxMs = 5000;
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === '--only') only = new Set(String(argv[++i] ?? '').split(',').filter(Boolean).map(Number));
  else if (argv[i] === '--max-states') maxStates = Number(argv[++i]);
  else if (argv[i] === '--max-ms') maxMs = Number(argv[++i]);
  else throw new Error(`unknown argument ${argv[i]}`);
}

/** [x, y] 为室内墙的绝对坐标（外圈墙自动生成）。 */
export const LEVEL_SPECS = [
  // ---- 第 1 章 · 炉火木屋（Hearth Cabin）6×6 → 7×6，1–3 箱 ----
  { id: 'cabin-01', name: '初试木箱', nameEn: 'First Push', width: 6, height: 6, walls: [], boxes: 1, pulls: 3, minPar: 5, maxPar: 5 },
  { id: 'cabin-02', name: '门厅转角', nameEn: 'Hallway Turn', width: 6, height: 6, walls: [[2, 2]], boxes: 1, pulls: 4, minPar: 6, maxPar: 9 },
  { id: 'cabin-03', name: '壁炉之前', nameEn: 'Before the Hearth', width: 7, height: 6, walls: [[3, 2]], boxes: 1, pulls: 4, minPar: 6, maxPar: 8 },
  { id: 'cabin-04', name: '成双入柜', nameEn: 'Twin Crates', width: 6, height: 6, walls: [], boxes: 2, pulls: 5, minPar: 7, maxPar: 12 },
  { id: 'cabin-05', name: '梁下立柱', nameEn: 'Under the Beam', width: 6, height: 6, walls: [[2, 2]], boxes: 2, pulls: 7, minPar: 10, maxPar: 18 },
  { id: 'cabin-06', name: '窄廊回旋', nameEn: 'Narrow Spin', width: 6, height: 7, walls: [[2, 2], [3, 4]], boxes: 2, pulls: 8, minPar: 12, maxPar: 22 },
  { id: 'cabin-07', name: '三箱归位', nameEn: 'Three to Place', width: 6, height: 6, walls: [[1, 1], [4, 4]], boxes: 3, pulls: 8, minPar: 14, maxPar: 26 },
  { id: 'cabin-08', name: '木屋大扫除', nameEn: 'Cabin Overhaul', width: 6, height: 7, walls: [[2, 2], [3, 4]], boxes: 3, pulls: 10, minPar: 18, maxPar: 34 },
  // ---- 第 2 章 · 苔石庭院（Mossy Courtyard）7×6 → 7×7，2–4 箱 ----
  { id: 'garden-01', name: '石板小径', nameEn: 'Stone Path', width: 7, height: 6, walls: [[3, 2]], boxes: 2, pulls: 7, minPar: 12, maxPar: 20 },
  { id: 'garden-02', name: '喷泉倒影', nameEn: 'Fountain Mirror', width: 7, height: 6, walls: [[3, 2], [3, 3]], boxes: 2, pulls: 8, minPar: 14, maxPar: 24 },
  { id: 'garden-03', name: '花圃绕行', nameEn: 'Flowerbed Detour', width: 7, height: 6, walls: [[2, 1], [4, 1], [3, 3]], boxes: 3, pulls: 8, minPar: 16, maxPar: 28 },
  { id: 'garden-04', name: '篱笆庭院', nameEn: 'Hedge Yard', width: 7, height: 6, walls: [[1, 2], [2, 2], [4, 3], [5, 3]], boxes: 3, pulls: 9, minPar: 18, maxPar: 30 },
  { id: 'garden-05', name: '石灯谜题', nameEn: 'Stone Lantern Riddle', width: 7, height: 7, walls: [[3, 2], [3, 3]], boxes: 3, pulls: 10, minPar: 18, maxPar: 34 },
  { id: 'garden-06', name: '四箱齐鸣', nameEn: 'Four Bells', width: 7, height: 7, walls: [[2, 2], [4, 4]], boxes: 4, pulls: 10, minPar: 20, maxPar: 36 },
  { id: 'garden-07', name: '苔痕回廊', nameEn: 'Mossy Loop', width: 7, height: 7, walls: [[1, 3], [2, 3], [4, 3], [5, 3]], boxes: 3, pulls: 11, minPar: 22, maxPar: 40 },
  { id: 'garden-08', name: '庭院深深', nameEn: 'Deep Courtyard', width: 7, height: 7, walls: [[2, 2], [4, 2], [3, 4]], boxes: 4, pulls: 12, minPar: 24, maxPar: 44 },
  // ---- 第 3 章 · 极光冰屋（Aurora Igloo）8×6 → 8×8，3–4 箱 ----
  { id: 'igloo-01', name: '初入冰屋', nameEn: 'Into the Igloo', width: 8, height: 6, walls: [[2, 2], [5, 3]], boxes: 3, pulls: 10, minPar: 18, maxPar: 30 },
  { id: 'igloo-02', name: '霜纹地板', nameEn: 'Frost Pattern', width: 8, height: 6, walls: [[3, 2], [4, 2], [3, 3], [4, 3]], boxes: 3, pulls: 11, minPar: 20, maxPar: 34 },
  { id: 'igloo-03', name: '冰晶迷阵', nameEn: 'Crystal Maze', width: 8, height: 6, walls: [[3, 1], [4, 1], [3, 4], [4, 4]], boxes: 3, pulls: 11, minPar: 20, maxPar: 30 },
  { id: 'igloo-04', name: '极光之窗', nameEn: 'Aurora Window', width: 8, height: 7, walls: [[2, 2], [5, 2], [3, 4], [4, 4]], boxes: 4, pulls: 11, minPar: 24, maxPar: 40 },
  { id: 'igloo-05', name: '雪堆绕路', nameEn: 'Snowdrift', width: 8, height: 7, walls: [[1, 2], [3, 3], [4, 3], [6, 4]], boxes: 4, pulls: 12, minPar: 26, maxPar: 44 },
  { id: 'igloo-06', name: '冰砖回廊', nameEn: 'Ice Block Loop', width: 8, height: 7, walls: [[2, 2], [3, 2], [5, 4], [5, 3]], boxes: 4, pulls: 14, minPar: 28, maxPar: 48 },
  { id: 'igloo-07', name: '四箱寒光', nameEn: 'Four Frostlights', width: 8, height: 7, walls: [[2, 2], [5, 3], [2, 4], [4, 4]], boxes: 4, pulls: 13, minPar: 30, maxPar: 52 },
  { id: 'igloo-08', name: '极地冰窖', nameEn: 'Polar Vault', width: 8, height: 8, walls: [[2, 2], [5, 2], [2, 5], [5, 5], [3, 4], [4, 4]], boxes: 4, pulls: 17, minPar: 34, maxPar: 60 },
];

const outPath = join(root, 'packages', 'kernel-sokoban3d', 'src', 'levels.ts');
const reportPath = join(root, 'docs', 'probes', '2026-12-28-sokoban3d-levels.json');

function chapterOf(i) {
  return i >= 16 ? 2 : i >= 8 ? 1 : 0;
}

function buildOne(spec, index) {
  const attempts = 400;
  const started = Date.now();
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const seed = (hash32(`${spec.id}:${attempt}`) + Math.imul(attempt + 1, 0x9e3779b1)) >>> 0;
    const rows = reversePullGenerate({ width: spec.width, height: spec.height, walls: spec.walls, boxes: spec.boxes, pulls: spec.pulls, seed });
    if (!rows) continue;
    let parsed;
    try {
      parsed = parseRows(rows);
    } catch {
      continue;
    }
    if (isDeadlocked(parsed)) continue;
    const t0 = Date.now();
    const solved = solveBoard(
      { width: parsed.width, height: parsed.height, walls: parsed.walls, goalMask: parsed.goalMask, boxes: parsed.boxes, player: parsed.player },
      { mode: 'moves', maxStates, maxMs },
    );
    const ms = Date.now() - t0;
    if (!solved.solvable || solved.timedOut || solved.method !== 'moves') continue;
    if (solved.optimal < spec.minPar || solved.optimal > spec.maxPar) continue;
    if (solved.pushes < Math.max(spec.boxes, Math.ceil(spec.pulls * 0.5))) continue;
    return {
      def: {
        id: spec.id,
        levelIndex: index,
        chapter: chapterOf(index),
        name: spec.name,
        nameEn: spec.nameEn,
        rows,
        par: solved.optimal,
        optimal: solved.sequence,
        pushes: solved.pushes,
        proof: { method: 'bfs-moves', states: solved.states, verified: true },
      },
      attempt,
      solveMs: ms,
      totalMs: Date.now() - started,
    };
  }
  return null;
}

let existing = null;
if (only) {
  const mod = await import('../packages/kernel-sokoban3d/dist/index.js');
  existing = mod.SOKOBAN_LEVELS;
}

const result = [];
const report = { generatedAt: new Date().toISOString(), levels: [] };
for (let i = 0; i < LEVEL_SPECS.length; i += 1) {
  const spec = LEVEL_SPECS[i];
  if (only && !only.has(i)) {
    result.push(existing?.[i]);
    continue;
  }
  const built = buildOne(spec, i);
  if (!built) {
    console.error(`[levels-gen] FAILED ${spec.id} (no seed within constraints)`);
    process.exitCode = 1;
    break;
  }
  result.push(built.def);
  report.levels.push({
    id: spec.id,
    index: i,
    chapter: built.def.chapter,
    size: `${spec.width}x${spec.height}`,
    boxes: spec.boxes,
    pulls: spec.pulls,
    par: built.def.par,
    pushes: built.def.pushes,
    states: built.def.proof.states,
    attempt: built.attempt,
    solveMs: built.solveMs,
    totalMs: built.totalMs,
  });
  console.log(
    `[levels-gen] ${String(i + 1).padStart(2, ' ')} ${spec.id.padEnd(9)} ${spec.width}x${spec.height} boxes=${spec.boxes} pulls=${spec.pulls} par=${String(built.def.par).padStart(2)} pushes=${built.def.pushes} states=${built.def.proof.states} attempt=${built.attempt} solve=${built.solveMs}ms`,
  );
}

if (process.exitCode) process.exit(1);
if (result.length !== LEVEL_SPECS.length || result.some((r) => !r)) {
  console.error('[levels-gen] incomplete level set; aborting');
  process.exit(1);
}

function tsRows(rows) {
  return `[${rows.map((r) => `'${r.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`).join(', ')}]`;
}

const lines = [];
lines.push('// 立体推箱 24 关静态关卡包（三章 × 8 关）。');
lines.push('// 本文件由 scripts/sokoban3d-levels-gen.mjs 生成并回写；每关带 BFS 可解性证明（proof）与最优移动序列（optimal），');
lines.push('// 由 scripts/sokoban3d-levels-verify.mjs 与 vitest（packages/kernel-sokoban3d/test）在门禁里复核。');
lines.push('// 重新生成：npm run build:packages 后执行 node scripts/sokoban3d-levels-gen.mjs && node scripts/sokoban3d-levels-verify.mjs');
lines.push('');
lines.push("import type { SokobanBoardDef } from './types.js';");
lines.push('');
lines.push('export interface SokobanChapter {');
lines.push('  id: 0 | 1 | 2;');
lines.push('  name: string;');
lines.push('  nameEn: string;');
lines.push('  /** 首关下标（含） */');
lines.push('  first: number;');
lines.push('  /** 关数 */');
lines.push('  count: number;');
lines.push('}');
lines.push('');
lines.push('export const SOKOBAN_CHAPTERS: readonly SokobanChapter[] = [');
lines.push("  { id: 0, name: '炉火木屋', nameEn: 'Hearth Cabin', first: 0, count: 8 },");
lines.push("  { id: 1, name: '苔石庭院', nameEn: 'Mossy Courtyard', first: 8, count: 8 },");
lines.push("  { id: 2, name: '极光冰屋', nameEn: 'Aurora Igloo', first: 16, count: 8 },");
lines.push('];');
lines.push('');
lines.push('export const SOKOBAN_LEVELS: readonly SokobanBoardDef[] = [');
for (const d of result) {
  lines.push('  {');
  lines.push(`    id: '${d.id}',`);
  lines.push(`    levelIndex: ${d.levelIndex},`);
  lines.push(`    chapter: ${d.chapter},`);
  lines.push(`    name: '${d.name}',`);
  lines.push(`    nameEn: '${d.nameEn}',`);
  lines.push(`    rows: ${tsRows(d.rows)},`);
  lines.push(`    par: ${d.par},`);
  lines.push(`    optimal: '${d.optimal}',`);
  lines.push(`    pushes: ${d.pushes},`);
  lines.push(`    proof: { method: '${d.proof.method}', states: ${d.proof.states}, verified: true },`);
  lines.push('  },');
}
lines.push('];');
lines.push('');
lines.push('export const SOKOBAN_LEVEL_COUNT = SOKOBAN_LEVELS.length;');
lines.push('');
lines.push('export function chapterOfLevel(index: number): 0 | 1 | 2 {');
lines.push('  if (index >= 16) return 2;');
lines.push('  if (index >= 8) return 1;');
lines.push('  return 0;');
lines.push('}');
lines.push('');
writeFileSync(outPath, lines.join('\n'), 'utf8');
mkdirSync(dirname(reportPath), { recursive: true });
writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(`[levels-gen] wrote ${outPath} (${result.length} levels)`);
console.log(`[levels-gen] report ${reportPath}`);