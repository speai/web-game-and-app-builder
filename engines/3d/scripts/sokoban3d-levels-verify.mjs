#!/usr/bin/env node
// sokoban3d 关卡包门禁：逐关复核 BFS 可解性证明（最优序列可实际走通并获胜、par === 最优步数、无开局死局），
// 并抽检 30 天每日一关的确定性 / 可解性 / 证明。输出 docs/probes/2026-12-28-sokoban3d-levels-verify.json。
// 用法：node scripts/sokoban3d-levels-verify.mjs [--days 30]

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SOKOBAN_LEVELS,
  SOKOBAN_LEVEL_COUNT,
  SOKOBAN_CHAPTERS,
  chapterOfLevel,
  parseRows,
  solveBoard,
  isDeadlocked,
  createSokoban,
  tryMove,
  dirFromChar,
  generateDailyBoard,
  dailyKeyFor,
} from '../packages/kernel-sokoban3d/dist/index.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const reportPath = join(root, 'docs', 'probes', '2026-12-28-sokoban3d-levels-verify.json');

function replay(def) {
  const st = createSokoban(def, { mode: 'level' });
  let moves = 0;
  for (const ch of def.optimal) {
    const d = dirFromChar(ch);
    if (d === null) return { ok: false, error: `bad dir char ${ch}` };
    const r = tryMove(st, d);
    if (!r.ok) return { ok: false, error: `illegal move ${ch} at #${moves}` };
    moves += 1;
  }
  return { ok: st.phase === 'won' && st.moves === def.optimal.length && moves === st.moves, state: st };
}

let failures = 0;
const fail = (msg) => {
  failures += 1;
  console.error(`[levels-verify] FAIL ${msg}`);
};

const chapters = SOKOBAN_CHAPTERS.map((c) => ({ id: c.id, name: c.name, nameEn: c.nameEn, count: 0, parMin: Infinity, parMax: 0, parSum: 0, pushesSum: 0 }));
const levelsReport = [];

if (SOKOBAN_LEVEL_COUNT !== 24 || SOKOBAN_LEVELS.length !== 24) fail(`expected 24 levels, got ${SOKOBAN_LEVEL_COUNT}/${SOKOBAN_LEVELS.length}`);

for (let i = 0; i < SOKOBAN_LEVELS.length; i += 1) {
  const def = SOKOBAN_LEVELS[i];
  const tag = `${def.id}#${i}`;
  if (def.levelIndex !== i) fail(`${tag} levelIndex=${def.levelIndex}`);
  if (def.chapter !== chapterOfLevel(i)) fail(`${tag} chapter=${def.chapter}`);
  if (def.chapter < 0 || def.chapter > 2) fail(`${tag} chapter out of range`);
  if (!def.name || !def.nameEn) fail(`${tag} missing name`);
  const parsed = parseRows(def.rows);
  const boxCount = parsed.boxes.length;
  if (parsed.goals.length !== boxCount || boxCount < 1) fail(`${tag} goals/boxes mismatch ${parsed.goals.length}/${boxCount}`);
  if (boxCount > 4) fail(`${tag} box count ${boxCount} > 4`);
  for (const b of parsed.boxes) if (parsed.goalMask[b] === 1) fail(`${tag} a box starts on a goal`);
  if (isDeadlocked(parsed)) fail(`${tag} start is deadlocked`);
  if (def.proof?.method !== 'bfs-moves' || def.proof?.verified !== true) fail(`${tag} proof method ${def.proof?.method}`);
  const solved = solveBoard(
    { width: parsed.width, height: parsed.height, walls: parsed.walls, goalMask: parsed.goalMask, boxes: parsed.boxes, player: parsed.player },
    { mode: 'moves', maxStates: 1_500_000, maxMs: 5000 },
  );
  if (!solved.solvable || solved.method !== 'moves' || solved.timedOut) fail(`${tag} re-solve failed (solvable=${solved.solvable} method=${solved.method} timedOut=${solved.timedOut})`);
  if (solved.optimal !== def.par) fail(`${tag} par=${def.par} but BFS optimal=${solved.optimal}`);
  if (def.optimal.length !== def.par) fail(`${tag} optimal sequence length ${def.optimal.length} !== par ${def.par}`);
  if (solved.sequence !== def.optimal) fail(`${tag} stored optimal differs from fresh BFS sequence`);
  if (solved.pushes !== def.pushes) fail(`${tag} pushes=${def.pushes} but BFS=${solved.pushes}`);
  if (solved.states !== def.proof.states) fail(`${tag} proof.states=${def.proof.states} but BFS=${solved.states}`);
  const rep = replay(def);
  if (!rep.ok) fail(`${tag} replay failed: ${rep.error ?? 'did not win'}`);
  const ch = chapters[def.chapter];
  if (ch) {
    ch.count += 1;
    ch.parMin = Math.min(ch.parMin, def.par);
    ch.parMax = Math.max(ch.parMax, def.par);
    ch.parSum += def.par;
    ch.pushesSum += def.pushes;
  }
  levelsReport.push({
    index: i,
    id: def.id,
    chapter: def.chapter,
    name: def.name,
    nameEn: def.nameEn,
    size: `${parsed.width}x${parsed.height}`,
    boxes: boxCount,
    par: def.par,
    pushes: def.pushes,
    states: def.proof.states,
    proof: def.proof.method,
  });
}
for (const c of chapters) if (c.count !== 8) fail(`chapter ${c.name} has ${c.count} levels (expected 8)`);

// 每日一关抽检 30 天
const daily = [];
const start = new Date(2026, 11, 28);
for (let d = 0; d < 30; d += 1) {
  const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + d);
  const key = dailyKeyFor(date);
  const a = generateDailyBoard(key);
  const rowsKey = a.rows.join('/');
  const b = generateDailyBoard(key);
  if (b.rows.join('/') !== rowsKey) fail(`daily ${key} not deterministic`);
  const parsed = parseRows(a.rows);
  const replayDaily = replay(a);
  if (!replayDaily.ok) fail(`daily ${key} optimal replay failed: ${replayDaily.error ?? 'did not win'}`);
  if (a.par !== a.optimal.length) fail(`daily ${key} par ${a.par} != optimal length ${a.optimal.length}`);
  if (a.dayKey !== key || a.daily !== true) fail(`daily ${key} metadata`);
  const solved = solveBoard(
    { width: parsed.width, height: parsed.height, walls: parsed.walls, goalMask: parsed.goalMask, boxes: parsed.boxes, player: parsed.player },
    { mode: 'moves', maxStates: 300_000, maxMs: 2500 },
  );
  if (solved.solvable && solved.method === 'moves' && solved.optimal < a.par) fail(`daily ${key} par ${a.par} not minimal (BFS ${solved.optimal})`);
  if (solved.solvable && solved.method === 'moves' && a.par !== solved.optimal) fail(`daily ${key} par ${a.par} != BFS ${solved.optimal} (should be stored as moves proof)`);
  daily.push({ dayKey: key, chapter: a.chapter, size: `${parsed.width}x${parsed.height}`, boxes: parsed.boxes.length, par: a.par, pushes: a.pushes, proof: a.proof.method, states: a.proof.states });
}

const report = {
  verifiedAt: new Date().toISOString(),
  kernel: '@games3d/kernel-sokoban3d',
  levels: levelsReport,
  chapters: chapters.map((c) => ({ ...c, parAvg: c.count ? Math.round((c.parSum / c.count) * 10) / 10 : 0 })),
  daily,
  pass: failures === 0,
  failures,
};
mkdirSync(dirname(reportPath), { recursive: true });
writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');

for (const c of report.chapters) {
  console.log(`[levels-verify] chapter ${c.id} ${c.name}: ${c.count} levels, par ${c.parMin}–${c.parMax} avg ${c.parAvg}, pushes ${c.pushesSum}`);
}
console.log(`[levels-verify] 24 campaign levels re-proven (bfs-moves) + 30 daily boards checked; failures=${failures}`);
console.log(`[levels-verify] report ${reportPath}`);
if (failures > 0) process.exit(1);