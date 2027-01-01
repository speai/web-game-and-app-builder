// kernel-sokoban3d：立体推箱（Box Push 3D）纯逻辑内核。
// 负责：棋盘解析 → 状态机（移动 / 推箱 / 撤销 / 重置 / 限步失败 / 计时）→ 评分星级 → 提示（BFS 求解）→ 死局检测；
// 并重导出 24 关静态关卡包（levels.ts）、每日一关确定生成（daily.ts）、BFS 求解器（solver.ts）与逆向拉动生成器（generator.ts）。
// 不依赖 DOM / three.js；状态全部是 JSON 友好结构，便于调试钩子克隆与单测。

import {
  CHAR_DIR,
  DIR_DELTA,
  OPPOSITE,
  type Dir,
  type MoveResult,
  type ParsedBoard,
  type SokobanBoardDef,
  type SokobanEvent,
  type SokobanMode,
  type SokobanState,
} from './types.js';
import { parseRows } from './board.js';
import { solveHint, type SolveBoard } from './solver.js';

export * from './types.js';
export { parseRows, rowsFromBoard, buildNeighbors, reachableRegion } from './board.js';
export { solveBoard, solveHint, expandPushes, walkPath } from './solver.js';
export type { SolveBoard, SolveOptions, SolveResult } from './solver.js';
export { reversePullGenerate, mulberry32, hash32 } from './generator.js';
export type { PuzzleSpec } from './generator.js';
export { SOKOBAN_LEVELS, SOKOBAN_LEVEL_COUNT, SOKOBAN_CHAPTERS, chapterOfLevel } from './levels.js';
export { generateDailyBoard, dailyKeyFor, clearDailyCache } from './daily.js';

/** 三星门槛：步数 ≤ par → 3 星；≤ par + max(2, ceil(par*0.3)) → 2 星；其余通关 → 1 星。 */
export function rateSolution(par: number, moves: number, minimal = false): { rating: 1 | 2 | 3; score: number } {
  const p = Math.max(1, Math.round(par));
  const m = Math.max(0, Math.round(moves));
  const slack = Math.max(2, Math.ceil(p * 0.3));
  const rating: 1 | 2 | 3 = m <= p ? 3 : minimal ? 2 : m <= p + slack ? 2 : 1;
  const eff = Math.min(1, p / Math.max(p, m));
  const score = 300 + Math.round(700 * eff);
  return { rating, score };
}

/** 限步挑战步数预算 = par + max(3, ceil(par*0.25)) + extraSlack（不低于 par+1），extraSlack 可为负（严苛）。 */
export function budgetFor(par: number, extraSlack = 0): number {
  const p = Math.max(1, Math.round(par));
  const base = p + Math.max(3, Math.ceil(p * 0.25)) + Math.round(extraSlack);
  return Math.max(p + 1, base);
}

export interface CreateSokobanOptions {
  mode?: SokobanMode;
  budget?: number;
  levelIndex?: number;
}

export function createSokoban(def: SokobanBoardDef, opts: CreateSokobanOptions = {}): SokobanState {
  const parsed: ParsedBoard = parseRows(def.rows);
  const boxOnGoal = parsed.boxes.map((b) => parsed.goalMask[b] === 1);
  const boxesOnGoal = boxOnGoal.filter(Boolean).length;
  const state: SokobanState = {
    mode: opts.mode ?? 'level',
    levelIndex: opts.levelIndex ?? def.levelIndex ?? -1,
    dayKey: def.dayKey ?? '',
    id: def.id,
    name: def.name,
    nameEn: def.nameEn,
    chapter: def.chapter,
    width: parsed.width,
    height: parsed.height,
    walls: parsed.walls,
    goals: parsed.goals,
    goalMask: parsed.goalMask,
    boxes: [...parsed.boxes],
    boxOnGoal,
    player: parsed.player,
    facing: 2,
    moves: 0,
    pushes: 0,
    undos: 0,
    undoStack: [],
    par: Math.max(1, Math.round(def.par)),
    budget: Math.max(0, Math.round(opts.budget ?? 0)),
    phase: 'playing',
    reason: null,
    boxesOnGoal,
    score: 0,
    rating: 0,
    timeMs: 0,
    hintsUsed: 0,
    resets: 0,
    optimal: def.optimal ?? '',
    proof: def.proof ?? { method: 'bfs-moves', states: 0, verified: true },
    initialBoxes: [...parsed.boxes],
    initialPlayer: parsed.player,
    events: [],
  };
  if (boxesOnGoal === parsed.boxes.length) {
    const r = rateSolution(state.par, 0, state.mode === 'moves');
    state.phase = 'won';
    state.reason = 'solved';
    state.score = r.score;
    state.rating = r.rating;
  }
  return state;
}

function refreshGoals(state: SokobanState): void {
  let count = 0;
  for (let i = 0; i < state.boxes.length; i += 1) {
    const on = state.goalMask[state.boxes[i] as number] === 1;
    state.boxOnGoal[i] = on;
    if (on) count += 1;
  }
  state.boxesOnGoal = count;
}

export function tryMove(state: SokobanState, dir: Dir): MoveResult {
  if (state.phase !== 'playing') {
    state.events.push({ type: 'blocked', dir, reason: 'ended' });
    return { ok: false, reason: 'ended' };
  }
  const w = state.width;
  const [dx, dy] = DIR_DELTA[dir] as readonly [number, number];
  const player = state.player;
  const nx = (player % w) + dx;
  const ny = Math.floor(player / w) + dy;
  const ncell = ny * w + nx;
  state.facing = dir;
  if (nx < 0 || ny < 0 || nx >= w || ny >= state.height || state.walls[ncell] === 1) {
    state.events.push({ type: 'blocked', dir, reason: 'wall' });
    return { ok: false, reason: 'wall' };
  }
  const boxId = state.boxes.indexOf(ncell);
  let boxTo = -1;
  if (boxId >= 0) {
    const bx = nx + dx;
    const by = ny + dy;
    const bcell = by * w + bx;
    if (bx < 0 || by < 0 || bx >= w || by >= state.height || state.walls[bcell] === 1 || state.boxes.includes(bcell)) {
      state.events.push({ type: 'blocked', dir, reason: 'boxBlocked' });
      return { ok: false, reason: 'boxBlocked' };
    }
    const wasGoal = state.boxOnGoal[boxId] === true;
    const nowGoal = state.goalMask[bcell] === 1;
    state.boxes[boxId] = bcell;
    boxTo = bcell;
    state.pushes += 1;
    if (wasGoal !== nowGoal) {
      state.boxOnGoal[boxId] = nowGoal;
      state.boxesOnGoal += nowGoal ? 1 : -1;
      state.events.push({ type: 'place', boxId, cell: bcell, on: nowGoal });
    }
  }
  state.player = ncell;
  state.moves += 1;
  state.undoStack.push({ dir, boxId, boxFrom: ncell, boxTo, player });
  state.events.push({ type: 'move', dir, from: player, to: ncell, boxId, boxFrom: ncell, boxTo });

  if (state.boxesOnGoal === state.boxes.length) {
    state.phase = 'won';
    state.reason = 'solved';
    const r = rateSolution(state.par, state.moves, state.mode === 'moves');
    state.score = r.score;
    state.rating = r.rating;
    state.events.push({ type: 'won', moves: state.moves, pushes: state.pushes, par: state.par, score: r.score, rating: r.rating });
    return { ok: true, pushed: boxId >= 0, won: true };
  }
  if (state.budget > 0 && state.moves >= state.budget) {
    state.phase = 'failed';
    state.reason = 'moves';
    state.events.push({ type: 'failed', reason: 'moves', moves: state.moves, budget: state.budget });
    return { ok: true, pushed: boxId >= 0, failed: true };
  }
  return { ok: true, pushed: boxId >= 0 };
}

export function canUndo(state: SokobanState): boolean {
  return state.phase !== 'won' && state.undoStack.length > 0;
}

export function undoSokoban(state: SokobanState): boolean {
  if (state.phase === 'won') return false;
  const u = state.undoStack.pop();
  if (!u) return false;
  state.player = u.player;
  state.moves = Math.max(0, state.moves - 1);
  if (u.boxId >= 0) {
    const before = state.boxOnGoal[u.boxId] === true;
    state.boxes[u.boxId] = u.boxFrom;
    state.pushes = Math.max(0, state.pushes - 1);
    const after = state.goalMask[u.boxFrom] === 1;
    if (before !== after) {
      state.boxOnGoal[u.boxId] = after;
      state.boxesOnGoal += after ? 1 : -1;
      state.events.push({ type: 'place', boxId: u.boxId, cell: u.boxFrom, on: after });
    }
  }
  state.undos += 1;
  state.facing = OPPOSITE[u.dir] as Dir;
  if (state.phase === 'failed') {
    state.phase = 'playing';
    state.reason = null;
  }
  state.events.push({ type: 'undo', dir: u.dir, boxId: u.boxId, playerTo: u.player, boxTo: u.boxFrom });
  return true;
}

export function resetSokoban(state: SokobanState): void {
  state.boxes = [...state.initialBoxes];
  state.player = state.initialPlayer;
  state.facing = 2;
  state.moves = 0;
  state.pushes = 0;
  state.undoStack = [];
  state.phase = 'playing';
  state.reason = null;
  state.score = 0;
  state.rating = 0;
  state.timeMs = 0;
  state.resets += 1;
  refreshGoals(state);
  state.events.push({ type: 'reset' });
}

export function tickSokoban(state: SokobanState, dtMs: number): void {
  if (state.phase !== 'playing') return;
  const dt = Math.max(0, Math.min(100, dtMs));
  state.timeMs += dt;
}

export function drainSokobanEvents(state: SokobanState): SokobanEvent[] {
  if (state.events.length === 0) return [];
  const out = state.events;
  state.events = [];
  return out;
}

export function stateToBoard(state: Pick<SokobanState, 'width' | 'height' | 'walls' | 'goalMask' | 'boxes' | 'player'>): SolveBoard {
  return {
    width: state.width,
    height: state.height,
    walls: state.walls,
    goalMask: state.goalMask,
    boxes: [...state.boxes],
    player: state.player,
  };
}

/** 取下一步提示（不改棋盘，只记 hintsUsed 并入队一条 hint 事件）。无解返回 null。 */
export function hintSokoban(state: SokobanState, opts: { maxStates?: number; maxMs?: number; now?: () => number } = {}): { dir: Dir; sequence: string; steps: number; method: 'push' | 'moves' } | null {
  if (state.phase !== 'playing') return null;
  const res = solveHint(stateToBoard(state), opts);
  if (!res) return null;
  state.hintsUsed += 1;
  state.events.push({ type: 'hint', dir: res.dir, steps: res.steps, method: res.method });
  return res;
}

/** 轻量死局检测（只做必然死局）：未归位箱子被顶进非目标墙角，或贴墙且该行 / 列没有任何目标点。 */
export function isDeadlocked(state: Pick<SokobanState, 'width' | 'height' | 'walls' | 'goalMask' | 'boxes'>): boolean {
  const w = state.width;
  const h = state.height;
  const isWall = (x: number, y: number): boolean => x < 0 || y < 0 || x >= w || y >= h || state.walls[y * w + x] === 1;
  for (const b of state.boxes) {
    if (state.goalMask[b] === 1) continue;
    const x = b % w;
    const y = Math.floor(b / w);
    const up = isWall(x, y - 1);
    const down = isWall(x, y + 1);
    const left = isWall(x - 1, y);
    const right = isWall(x + 1, y);
    if ((up || down) && (left || right)) return true;
    if (up || down) {
      let anyGoal = false;
      for (let xx = 0; xx < w; xx += 1) if (state.goalMask[y * w + xx] === 1) anyGoal = true;
      if (!anyGoal) return true;
    }
    if (left || right) {
      let anyGoal = false;
      for (let yy = 0; yy < h; yy += 1) if (state.goalMask[yy * w + x] === 1) anyGoal = true;
      if (!anyGoal) return true;
    }
  }
  return false;
}

export function dirFromChar(ch: string): Dir | null {
  const d = CHAR_DIR[ch];
  return d === undefined ? null : d;
}