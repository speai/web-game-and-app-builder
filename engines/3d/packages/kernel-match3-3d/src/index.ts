// 立体三消（match3-3d · Cube Match / 宝石工坊）确定性 60Hz 益智内核。
// 纯状态机：不依赖 DOM / 时钟 / Math.random / 存储 / 网络；种子由 app 层传入。
// 7×7 棋盘、6 种宝石；四连生成行/列火箭、L/T 生成炸弹、五连生成彩虹；支持连锁、死局重排、提示与三模式。

import { fnv1a32, nextInt, type RngState } from '@games3d/core';

export const MATCH3_KERNEL_VERSION = '0.12.0';
export const MATCH3_STEP_MS = 1000 / 60;
export const MATCH3_SIZE = 7;
export const MATCH3_CELLS = MATCH3_SIZE * MATCH3_SIZE;
export const MATCH3_TYPES = 6;
export const MATCH3_LEVEL_COUNT = 24;
export const MATCH3_CHAPTERS = 3;
export const MATCH3_TIMED_MS = 90_000;
export const MATCH3_ENDLESS_START_MOVES = 25;
export const MATCH3_ENDLESS_BONUS_MOVES = 8;
export const MATCH3_ENDLESS_STEP = 1800;
export const MATCH3_MAX_CHAIN = 24;
export const MATCH3_BASE_POINTS = 60;

export type Match3Mode = 'level' | 'timed' | 'endless';
export type Match3EndReason = 'clear' | 'moves' | 'timeout' | null;
export type GemSpecial = 'none' | 'row' | 'col' | 'bomb' | 'rainbow';
export type GemType = 0 | 1 | 2 | 3 | 4 | 5;

export interface Cell {
  id: number;
  type: GemType;
  special: GemSpecial;
}

export interface Coord {
  row: number;
  col: number;
}

export interface Match3LevelDef {
  id: string;
  chapter: 0 | 1 | 2;
  index: number;
  moves: number;
  target: number;
  seed: number;
  nameZh: string;
  nameEn: string;
}

export interface Match3EventBase {
  seq: number;
}

export type Match3Event = Match3EventBase &
  (
    | { type: 'start'; mode: Match3Mode; levelIndex: number; chapter: number }
    | { type: 'swap'; a: Coord; b: Coord }
    | { type: 'swapBack'; a: Coord; b: Coord }
    | { type: 'clear'; cells: { row: number; col: number; type: GemType; special: GemSpecial; id: number }[]; chain: number; points: number; combo: number }
    | { type: 'special'; kind: Exclude<GemSpecial, 'none'>; row: number; col: number; cells: Coord[] }
    | { type: 'specialCreate'; kind: GemSpecial; row: number; col: number; gemType: GemType }
    | { type: 'fall'; moves: { id: number; type: GemType; special: GemSpecial; col: number; fromRow: number; toRow: number }[] }
    | { type: 'shuffle' }
    | { type: 'turnEnd'; movesLeft: number; chainMax: number; gain: number; score: number }
    | { type: 'endlessUp'; stage: number; bonusMoves: number }
    | { type: 'finish'; reason: Exclude<Match3EndReason, null>; score: number; rating: number; levelIndex: number; stage: number }
  );

export interface Match3Stats {
  moves: number;
  invalid: number;
  matches: number;
  specialsCreated: number;
  specialsUsed: number;
  maxChain: number;
  shuffled: number;
}

export interface Match3State {
  version: string;
  seed: number;
  rng: RngState;
  nextId: number;
  mode: Match3Mode;
  phase: 'idle' | 'playing' | 'ended';
  endReason: Match3EndReason;
  levelIndex: number;
  chapter: number;
  elapsedMs: number;
  accMs: number;
  tick: number;
  timeLimitMs: number;
  timeLeftMs: number;
  movesLeft: number;
  movesTotal: number;
  target: number;
  score: number;
  bestChain: number;
  board: (Cell | null)[];
  selected: Coord | null;
  combo: number;
  lastGain: number;
  stage: number;
  endlessTarget: number;
  movesBonus: number;
  rating: number;
  finishes: boolean;
  stats: Match3Stats;
  events: Match3Event[];
  seq: number;
  checksum: number;
  hint: { a: Coord; b: Coord } | null;
}

export interface StartMatch3Options {
  mode?: Match3Mode;
  levelIndex?: number;
  seed?: number;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** 24 关：3 章 × 8 关；每关的种子、步数、目标分与名称都是固定常量（可确定性重放）。 */
export const MATCH3_LEVELS: readonly Match3LevelDef[] = Array.from({ length: MATCH3_LEVEL_COUNT }, (_, i) => {
  const chapter = Math.floor(i / 8) as 0 | 1 | 2;
  const inCh = i % 8;
  const zhWorld = ['糖果庭院', '冰霜工坊', '星夜甜品台'][chapter]!;
  const enWorld = ['Candy Courtyard', 'Frost Atelier', 'Starlight Patisserie'][chapter]!;
  return {
    id: `${chapter + 1}-${inCh + 1}`,
    chapter,
    index: i,
    moves: 20 + (inCh % 3) * 2,
    target: 1500 + i * 220,
    seed: (0x3d0000 + (i + 1) * 7919) >>> 0,
    nameZh: `${zhWorld} · ${inCh + 1}`,
    nameEn: `${enWorld} · ${inCh + 1}`,
  };
});

export function match3Level(index: number): Match3LevelDef {
  const n = clampInt(Math.round(index), 0, MATCH3_LEVEL_COUNT - 1);
  return MATCH3_LEVELS[n]!;
}

export function match3ChapterOfLevel(index: number): 0 | 1 | 2 {
  return match3Level(index).chapter;
}

function clampInt(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function randInt(state: Match3State, maxExclusive: number): number {
  const step = nextInt(state.rng, maxExclusive);
  state.rng = step.state;
  return step.value;
}

function idxOf(row: number, col: number): number {
  return row * MATCH3_SIZE + col;
}

function inBoard(row: number, col: number): boolean {
  return row >= 0 && row < MATCH3_SIZE && col >= 0 && col < MATCH3_SIZE;
}

function cellAt(board: (Cell | null)[], row: number, col: number): Cell | null {
  if (!inBoard(row, col)) return null;
  return board[idxOf(row, col)] ?? null;
}

function newCell(state: Match3State, type: GemType, special: GemSpecial = 'none'): Cell {
  const cell: Cell = { id: state.nextId, type, special };
  state.nextId += 1;
  return cell;
}

function randomGemType(state: Match3State, avoid: GemType[] = []): GemType {
  if (avoid.length === 0) return randInt(state, MATCH3_TYPES) as GemType;
  let t = randInt(state, MATCH3_TYPES) as GemType;
  for (let i = 0; i < 8 && avoid.includes(t); i += 1) t = randInt(state, MATCH3_TYPES) as GemType;
  return t;
}

function cloneBoard(board: (Cell | null)[]): (Cell | null)[] {
  return board.map((c) => (c ? { ...c } : null));
}

export function boardIndex(row: number, col: number): number {
  return idxOf(row, col);
}

export function createMatch3State(seed = 1): Match3State {
  return {
    version: MATCH3_KERNEL_VERSION,
    seed: (seed >>> 0) || 1,
    rng: (seed >>> 0) || 1,
    nextId: 1,
    mode: 'level',
    phase: 'idle',
    endReason: null,
    levelIndex: 0,
    chapter: 0,
    elapsedMs: 0,
    accMs: 0,
    tick: 0,
    timeLimitMs: 0,
    timeLeftMs: 0,
    movesLeft: 0,
    movesTotal: 0,
    target: 0,
    score: 0,
    bestChain: 0,
    board: new Array<Cell | null>(MATCH3_CELLS).fill(null),
    selected: null,
    combo: 0,
    lastGain: 0,
    stage: 1,
    endlessTarget: MATCH3_ENDLESS_STEP,
    movesBonus: 0,
    rating: 0,
    finishes: false,
    stats: { moves: 0, invalid: 0, matches: 0, specialsCreated: 0, specialsUsed: 0, maxChain: 0, shuffled: 0 },
    events: [],
    seq: 0,
    checksum: fnv1a32(`match3|${seed}`),
    hint: null,
  };
}

/** 事件输入：对联合类型逐成员 Omit `seq`（普通 Omit 不会分发到联合分支）。 */
type Match3EventInput = Match3Event extends infer E ? (E extends Match3Event ? Omit<E, 'seq'> : never) : never;

function emit(state: Match3State, ev: Match3EventInput): void {
  state.events.push({ ...ev, seq: state.seq } as Match3Event);
  state.seq += 1;
}

export function drainMatch3Events(state: Match3State): Match3Event[] {
  const out = state.events;
  state.events = [];
  return out;
}

/** 找出当前棋盘上所有横向 / 纵向 ≥3 连的 runs。 */
export function findRuns(board: (Cell | null)[]): { dir: 'h' | 'v'; cells: Coord[]; type: GemType }[] {
  const runs: { dir: 'h' | 'v'; cells: Coord[]; type: GemType }[] = [];
  for (let row = 0; row < MATCH3_SIZE; row += 1) {
    let start = 0;
    while (start < MATCH3_SIZE) {
      const first = cellAt(board, row, start);
      if (!first) {
        start += 1;
        continue;
      }
      let end = start + 1;
      while (end < MATCH3_SIZE) {
        const c = cellAt(board, row, end);
        if (!c || c.type !== first.type) break;
        end += 1;
      }
      if (end - start >= 3) {
        const cells: Coord[] = [];
        for (let c = start; c < end; c += 1) cells.push({ row, col: c });
        runs.push({ dir: 'h', cells, type: first.type });
      }
      start = end;
    }
  }
  for (let col = 0; col < MATCH3_SIZE; col += 1) {
    let start = 0;
    while (start < MATCH3_SIZE) {
      const first = cellAt(board, start, col);
      if (!first) {
        start += 1;
        continue;
      }
      let end = start + 1;
      while (end < MATCH3_SIZE) {
        const c = cellAt(board, end, col);
        if (!c || c.type !== first.type) break;
        end += 1;
      }
      if (end - start >= 3) {
        const cells: Coord[] = [];
        for (let r = start; r < end; r += 1) cells.push({ row: r, col });
        runs.push({ dir: 'v', cells, type: first.type });
      }
      start = end;
    }
  }
  return runs;
}

/** 棋盘上是否有任一可行交换（含彩虹与普通三连）。 */
export function hasPossibleMove(board: (Cell | null)[]): boolean {
  return findHint(board) !== null;
}

/** 找第一个可行交换：先看彩虹，再看普通交换。 */
export function findHint(board: (Cell | null)[]): { a: Coord; b: Coord } | null {
  for (let row = 0; row < MATCH3_SIZE; row += 1) {
    for (let col = 0; col < MATCH3_SIZE; col += 1) {
      const a = cellAt(board, row, col);
      if (!a) continue;
      for (const [dr, dc] of [[0, 1], [1, 0]] as const) {
        const r2 = row + dr;
        const c2 = col + dc;
        if (!inBoard(r2, c2)) continue;
        const b = cellAt(board, r2, c2);
        if (!b) continue;
        if (a.special === 'rainbow' || b.special === 'rainbow') return { a: { row, col }, b: { row: r2, col: c2 } };
      }
    }
  }
  for (let row = 0; row < MATCH3_SIZE; row += 1) {
    for (let col = 0; col < MATCH3_SIZE; col += 1) {
      for (const [dr, dc] of [[0, 1], [1, 0]] as const) {
        const r2 = row + dr;
        const c2 = col + dc;
        if (!inBoard(r2, c2)) continue;
        const copy = cloneBoard(board);
        const tmp = copy[idxOf(row, col)];
        copy[idxOf(row, col)] = copy[idxOf(r2, c2)] ?? null;
        copy[idxOf(r2, c2)] = tmp ?? null;
        if (findRuns(copy).length > 0) return { a: { row, col }, b: { row: r2, col: c2 } };
      }
    }
  }
  return null;
}

/** 统计某颜色在棋盘上的所有坐标。 */
function cellsOfType(board: (Cell | null)[], type: GemType): Coord[] {
  const out: Coord[] = [];
  for (let r = 0; r < MATCH3_SIZE; r += 1) {
    for (let c = 0; c < MATCH3_SIZE; c += 1) {
      if (cellAt(board, r, c)?.type === type) out.push({ row: r, col: c });
    }
  }
  return out;
}

function mostCommonType(board: (Cell | null)[]): GemType {
  const counts = new Array<number>(MATCH3_TYPES).fill(0);
  for (const cell of board) if (cell) counts[cell.type] = (counts[cell.type] ?? 0) + 1;
  let best: GemType = 0;
  let bestCount = -1;
  for (let t = 0; t < MATCH3_TYPES; t += 1) {
    if ((counts[t] ?? 0) > bestCount) {
      bestCount = counts[t] ?? 0;
      best = t as GemType;
    }
  }
  return best;
}

/** 填充棋盘：无初始三连，且至少有一个可行交换。 */
function fillBoardFresh(state: Match3State): void {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const board: (Cell | null)[] = new Array<Cell | null>(MATCH3_CELLS).fill(null);
    for (let row = 0; row < MATCH3_SIZE; row += 1) {
      for (let col = 0; col < MATCH3_SIZE; col += 1) {
        const avoid: GemType[] = [];
        const l1 = cellAt(board, row, col - 1);
        const l2 = cellAt(board, row, col - 2);
        if (l1 && l2 && l1.type === l2.type) avoid.push(l1.type);
        const u1 = cellAt(board, row - 1, col);
        const u2 = cellAt(board, row - 2, col);
        if (u1 && u2 && u1.type === u2.type) avoid.push(u1.type);
        board[idxOf(row, col)] = newCell(state, randomGemType(state, avoid), 'none');
      }
    }
    if (findRuns(board).length === 0 && hasPossibleMove(board)) {
      state.board = board;
      return;
    }
  }
  // 极端兜底：按固定公式铺色，再洗一次
  const board: (Cell | null)[] = new Array<Cell | null>(MATCH3_CELLS).fill(null);
  for (let i = 0; i < MATCH3_CELLS; i += 1) board[i] = newCell(state, ((i % 2) + Math.floor(i / MATCH3_SIZE) % 3) as GemType, 'none');
  state.board = board;
  shuffleBoard(state);
}

/** 只重排颜色（保留特殊块位置），保证无三连且有可行步。 */
function shuffleBoard(state: Match3State): void {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const board: (Cell | null)[] = state.board.map((c) => (c ? { ...c } : null));
    for (let row = 0; row < MATCH3_SIZE; row += 1) {
      for (let col = 0; col < MATCH3_SIZE; col += 1) {
        const cell = board[idxOf(row, col)];
        if (!cell || cell.special !== 'none') continue;
        const avoid: GemType[] = [];
        const l1 = cellAt(board, row, col - 1);
        const l2 = cellAt(board, row, col - 2);
        if (l1 && l2 && l1.special === 'none' && l1.type === l2.type) avoid.push(l1.type);
        const u1 = cellAt(board, row - 1, col);
        const u2 = cellAt(board, row - 2, col);
        if (u1 && u2 && u1.special === 'none' && u1.type === u2.type) avoid.push(u1.type);
        // 只对普通格避免三连；特殊格保持原色，仍跑最终校验
        cell.type = randomGemType(state, avoid);
      }
    }
    if (findRuns(board).length === 0 && hasPossibleMove(board)) {
      state.board = board;
      state.stats.shuffled += 1;
      state.hint = null;
      emit(state, { type: 'shuffle' });
      return;
    }
  }
  // 兜底：整盘重置（特殊块一并清除），保证可玩
  state.board = new Array<Cell | null>(MATCH3_CELLS).fill(null);
  fillBoardFresh(state);
  state.stats.shuffled += 1;
  state.hint = null;
  emit(state, { type: 'shuffle' });
}

export function startMatch3(state: Match3State, opts: StartMatch3Options = {}): Match3State {
  const mode: Match3Mode = opts.mode ?? 'level';
  state.mode = mode;
  state.events = [];
  state.phase = 'playing';
  state.endReason = null;
  state.elapsedMs = 0;
  state.accMs = 0;
  state.tick = 0;
  state.score = 0;
  state.bestChain = 0;
  state.selected = null;
  state.combo = 0;
  state.lastGain = 0;
  state.rating = 0;
  state.finishes = false;
  state.nextId = 1;
  state.stats = { moves: 0, invalid: 0, matches: 0, specialsCreated: 0, specialsUsed: 0, maxChain: 0, shuffled: 0 };
  state.hint = null;
  if (mode === 'level') {
    const def = match3Level(opts.levelIndex ?? 0);
    state.levelIndex = def.index;
    state.chapter = def.chapter;
    state.seed = ((opts.seed ?? def.seed) >>> 0) || 1;
    state.rng = state.seed;
    state.movesLeft = def.moves;
    state.movesTotal = def.moves;
    state.target = def.target;
    state.timeLimitMs = 0;
    state.timeLeftMs = 0;
    state.stage = 1;
    state.endlessTarget = 0;
    state.movesBonus = 0;
  } else if (mode === 'timed') {
    state.levelIndex = 0;
    state.chapter = 0;
    state.seed = ((opts.seed ?? 0x7a3e11) >>> 0) || 1;
    state.rng = state.seed;
    state.movesLeft = -1;
    state.movesTotal = -1;
    state.target = 3000;
    state.timeLimitMs = MATCH3_TIMED_MS;
    state.timeLeftMs = MATCH3_TIMED_MS;
    state.stage = 1;
    state.endlessTarget = 0;
    state.movesBonus = 0;
  } else {
    state.levelIndex = 0;
    state.chapter = 0;
    state.seed = ((opts.seed ?? 0x51f00d) >>> 0) || 1;
    state.rng = state.seed;
    state.movesLeft = MATCH3_ENDLESS_START_MOVES;
    state.movesTotal = MATCH3_ENDLESS_START_MOVES;
    state.target = 0;
    state.timeLimitMs = 0;
    state.timeLeftMs = 0;
    state.stage = 1;
    state.endlessTarget = MATCH3_ENDLESS_STEP;
    state.movesBonus = 0;
  }
  fillBoardFresh(state);
  state.checksum = fnv1a32(`${state.seed}|${state.mode}|${state.levelIndex}`);
  emit(state, { type: 'start', mode, levelIndex: state.levelIndex, chapter: state.chapter });
  return state;
}

function finish(state: Match3State, reason: Exclude<Match3EndReason, null>): void {
  if (state.phase === 'ended') return;
  state.phase = 'ended';
  state.endReason = reason;
  state.selected = null;
  state.hint = null;
  let rating = 0;
  if (state.mode === 'level') {
    if (reason === 'clear') {
      const ratio = state.movesTotal > 0 ? state.movesLeft / state.movesTotal : 0;
      rating = ratio >= 0.4 ? 3 : ratio >= 0.15 ? 2 : 1;
    }
  } else if (state.mode === 'timed') {
    rating = state.score >= 6000 ? 3 : state.score >= 3000 ? 2 : state.score > 0 ? 1 : 0;
  } else {
    rating = state.stage >= 5 ? 3 : state.stage >= 3 ? 2 : state.stage >= 2 ? 1 : 0;
  }
  state.rating = rating;
  emit(state, { type: 'finish', reason, score: state.score, rating, levelIndex: state.levelIndex, stage: state.stage });
}

export function forceFinishMatch3(state: Match3State, reason: Exclude<Match3EndReason, null> = 'moves'): void {
  if (state.phase === 'playing') finish(state, reason);
}

export interface SwapResult {
  ok: boolean;
  invalid?: boolean;
  cleared?: number;
  chain?: number;
  gain?: number;
}

interface ClearPlan {
  cells: Map<number, { row: number; col: number }>;
  create: Map<number, { kind: GemSpecial; type: GemType }>;
  specialsUsed: { kind: Exclude<GemSpecial, 'none'>; row: number; col: number; cells: Coord[] }[];
}

/** 收集被触发的特殊块效果（BFS，防循环）。 */
function expandSpecials(board: (Cell | null)[], seeds: Coord[]): ClearPlan {
  const plan: ClearPlan = { cells: new Map(), create: new Map(), specialsUsed: [] };
  const queue: Coord[] = [...seeds];
  const visited = new Set<number>();
  const addCell = (row: number, col: number): void => {
    if (!inBoard(row, col)) return;
    const i = idxOf(row, col);
    const cell = board[i];
    if (!cell) return;
    if (!plan.cells.has(i)) {
      plan.cells.set(i, { row, col });
      if (cell.special !== 'none' && !visited.has(i)) queue.push({ row, col });
    }
  };
  // 初始种子自身也加入（特殊块被交换激活时不一定是三连的一部分）
  for (const s of seeds) {
    if (!inBoard(s.row, s.col)) continue;
    const cell = cellAt(board, s.row, s.col);
    if (!cell) continue;
    if (!plan.cells.has(idxOf(s.row, s.col))) {
      // 特殊块自身延迟到处理时再加入清屏；普通种子立即加入
      if (cell.special === 'none') addCell(s.row, s.col);
      else queue.push(s);
    }
  }
  let guard = 0;
  while (queue.length > 0 && guard < 400) {
    guard += 1;
    const pos = queue.shift()!;
    const i = idxOf(pos.row, pos.col);
    if (visited.has(i)) continue;
    const cell = board[i];
    if (!cell) continue;
    visited.add(i);
    if (cell.special === 'none') {
      addCell(pos.row, pos.col);
      continue;
    }
    const affected: Coord[] = [];
    if (cell.special === 'row') {
      for (let c = 0; c < MATCH3_SIZE; c += 1) affected.push({ row: pos.row, col: c });
    } else if (cell.special === 'col') {
      for (let r = 0; r < MATCH3_SIZE; r += 1) affected.push({ row: r, col: pos.col });
    } else if (cell.special === 'bomb') {
      for (let dr = -1; dr <= 1; dr += 1) for (let dc = -1; dc <= 1; dc += 1) if (inBoard(pos.row + dr, pos.col + dc)) affected.push({ row: pos.row + dr, col: pos.col + dc });
    } else if (cell.special === 'rainbow') {
      const t = mostCommonType(board);
      for (const c of cellsOfType(board, t)) affected.push(c);
      affected.push({ row: pos.row, col: pos.col });
    }
    plan.specialsUsed.push({ kind: cell.special, row: pos.row, col: pos.col, cells: affected });
    // 特殊块自身必须被清掉
    plan.cells.set(i, { row: pos.row, col: pos.col });
    for (const a of affected) {
      if (a.row === pos.row && a.col === pos.col) continue;
      const ci = idxOf(a.row, a.col);
      const cc = board[ci];
      if (!cc) continue;
      if (cc.special !== 'none') {
        if (!visited.has(ci)) queue.push(a);
      } else if (!plan.cells.has(ci)) {
        plan.cells.set(ci, a);
      }
    }
  }
  return plan;
}

/** 单步消除结算；返回是否发生了消除，以及本步总分。 */
function resolveOneWave(state: Match3State, chain: number, swapFootprint: Coord[], firstSwap: { a: Coord; b: Coord } | null): { cleared: number; points: number; specialsUsed: Match3State['stats']['specialsUsed'] } {
  const board = state.board;
  const runs = findRuns(board);
  const hasSpecialTrigger = swapFootprint.some((p) => {
    const c = cellAt(board, p.row, p.col);
    return c !== null && c.special !== 'none';
  });
  if (runs.length === 0 && !hasSpecialTrigger) return { cleared: 0, points: 0, specialsUsed: 0 };

  // 先合并所有 run 的格子，并确定特殊块生成位置
  const matched = new Map<number, Coord>();
  for (const run of runs) for (const c of run.cells) matched.set(idxOf(c.row, c.col), c);

  const create: { pos: Coord; kind: GemSpecial; type: GemType; priority: number }[] = [];
  // L/T 检测：某格同时属于横向 run 与纵向 run
  const hCells = new Set<number>();
  const vCells = new Set<number>();
  for (const run of runs) for (const c of run.cells) (run.dir === 'h' ? hCells : vCells).add(idxOf(c.row, c.col));
  const corners: Coord[] = [];
  for (const i of hCells) if (vCells.has(i)) corners.push({ row: Math.floor(i / MATCH3_SIZE), col: i % MATCH3_SIZE });

  const choosePivot = (cells: Coord[]): Coord => {
    for (const p of swapFootprint) if (cells.some((c) => c.row === p.row && c.col === p.col)) return p;
    if (firstSwap) for (const p of [firstSwap.b, firstSwap.a]) if (cells.some((c) => c.row === p.row && c.col === p.col)) return p;
    return cells[Math.floor(cells.length / 2)] ?? cells[0]!;
  };

  for (const corner of corners) {
    const type = cellAt(board, corner.row, corner.col)?.type ?? 0;
    // 炸弹优先级高于四连线消
    const existing = create.find((c) => c.pos.row === corner.row && c.pos.col === corner.col);
    if (existing) {
      existing.kind = 'bomb';
      existing.priority = 3;
    } else {
      create.push({ pos: corner, kind: 'bomb', type, priority: 3 });
    }
  }
  for (const run of runs) {
    let kind: GemSpecial | null = null;
    if (run.cells.length >= 5) kind = 'rainbow';
    else if (run.cells.length === 4) kind = run.dir === 'h' ? 'row' : 'col';
    if (!kind) continue;
    const pivot = choosePivot(run.cells);
    const existing = create.find((c) => c.pos.row === pivot.row && c.pos.col === pivot.col);
    if (existing) {
      if (kind === 'rainbow') {
        existing.kind = 'rainbow';
        existing.priority = 4;
      }
    } else {
      create.push({ pos: pivot, kind, type: run.type, priority: kind === 'rainbow' ? 4 : 2 });
    }
  }
  // 同一格只保留优先级最高的特殊块
  const createMap = new Map<number, { pos: Coord; kind: GemSpecial; type: GemType }>();
  for (const c of create) {
    const key = idxOf(c.pos.row, c.pos.col);
    const prev = createMap.get(key);
    if (!prev || (c.kind === 'rainbow' ? 4 : c.kind === 'bomb' ? 3 : 2) > (prev.kind === 'rainbow' ? 4 : prev.kind === 'bomb' ? 3 : 2)) createMap.set(key, { pos: c.pos, kind: c.kind, type: c.type });
  }

  // 需要被消除的种子 = 所有匹配格 + 被交换的特殊块
  const seeds: Coord[] = [...matched.values(), ...swapFootprint];
  const plan = expandSpecials(board, seeds);
  // 计划中要生成特殊块的格子若被特殊效果清除，则取消生成（除特殊块自身位置被交换激活的情况）
  for (const key of [...plan.cells.keys()]) {
    if (createMap.has(key)) {
      const c = board[key];
      if (c && c.special === 'none') plan.cells.delete(key);
    }
  }

  const clearList: { row: number; col: number; type: GemType; special: GemSpecial; id: number }[] = [];
  for (const [key, pos] of plan.cells) {
    const c = board[key];
    if (!c) continue;
    clearList.push({ row: pos.row, col: pos.col, type: c.type, special: c.special, id: c.id });
  }
  // 特殊块使用事件
  let specialsUsedNow = 0;
  for (const used of plan.specialsUsed) {
    if (used.cells.length === 0) continue;
    specialsUsedNow += 1;
    emit(state, { type: 'special', kind: used.kind, row: used.row, col: used.col, cells: used.cells.map((p) => ({ row: p.row, col: p.col })) });
  }
  // 生成的新特殊块
  for (const [key, info] of createMap) {
    const c = board[key];
    if (!c) continue;
    c.special = info.kind;
    state.stats.specialsCreated += 1;
    emit(state, { type: 'specialCreate', kind: info.kind, row: info.pos.row, col: info.pos.col, gemType: info.type });
  }

  if (clearList.length === 0) return { cleared: 0, points: 0, specialsUsed: 0 };

  // 计分
  const combo = state.combo;
  const points = clearList.length * MATCH3_BASE_POINTS * chain + (specialsUsedNow > 0 ? 120 * specialsUsedNow : 0);
  state.stats.matches += 1;
  state.stats.specialsUsed += specialsUsedNow;
  state.score += points;
  state.lastGain = points;
  state.bestChain = Math.max(state.bestChain, chain);
  state.stats.maxChain = Math.max(state.stats.maxChain, chain);
  emit(state, { type: 'clear', cells: clearList, chain, points, combo });

  // 清空格子
  for (const c of clearList) board[idxOf(c.row, c.col)] = null;
  // 生成特殊块（清除计划里已排除它们，但保险起见写回）
  for (const [key, info] of createMap) {
    const existing = board[key];
    if (existing) {
      existing.special = info.kind;
    } else {
      board[key] = newCell(state, info.type, info.kind);
    }
  }

  // 重力：列内向下压实 + 顶部补新宝石
  const falls: { id: number; type: GemType; special: GemSpecial; col: number; fromRow: number; toRow: number }[] = [];
  for (let col = 0; col < MATCH3_SIZE; col += 1) {
    let write = MATCH3_SIZE - 1;
    for (let row = MATCH3_SIZE - 1; row >= 0; row -= 1) {
      const cell = board[idxOf(row, col)];
      if (!cell) continue;
      if (row !== write) {
        board[idxOf(write, col)] = cell;
        board[idxOf(row, col)] = null;
        falls.push({ id: cell.id, type: cell.type, special: cell.special, col, fromRow: row, toRow: write });
      }
      write -= 1;
    }
    let spawnCount = 0;
    for (let row = write; row >= 0; row -= 1) spawnCount += 1;
    for (let row = write; row >= 0; row -= 1) {
      const cell = newCell(state, randomGemType(state), 'none');
      board[idxOf(row, col)] = cell;
      falls.push({ id: cell.id, type: cell.type, special: cell.special, col, fromRow: row - spawnCount - 1, toRow: row });
    }
  }
  emit(state, { type: 'fall', moves: falls });
  return { cleared: clearList.length, points, specialsUsed: specialsUsedNow };
}

/** 交换相邻两格；无效交换会换回且不消耗步数。返回结算摘要。 */
export function swapMatch3(state: Match3State, r1: number, c1: number, r2: number, c2: number): SwapResult {
  if (state.phase !== 'playing') return { ok: false };
  if (!inBoard(r1, c1) || !inBoard(r2, c2)) return { ok: false };
  const dist = Math.abs(r1 - r2) + Math.abs(c1 - c2);
  if (dist !== 1) return { ok: false };
  if (state.mode !== 'timed' && state.movesLeft <= 0) return { ok: false };
  const i1 = idxOf(r1, c1);
  const i2 = idxOf(r2, c2);
  const a = state.board[i1];
  const b = state.board[i2];
  if (!a || !b) return { ok: false };
  state.board[i1] = b;
  state.board[i2] = a;
  emit(state, { type: 'swap', a: { row: r1, col: c1 }, b: { row: r2, col: c2 } });

  const swapFootprint: Coord[] = [
    { row: r1, col: c1 },
    { row: r2, col: c2 },
  ];
  const hasSpecial = a.special !== 'none' || b.special !== 'none';
  const runs = findRuns(state.board);
  if (runs.length === 0 && !hasSpecial) {
    state.board[i1] = a;
    state.board[i2] = b;
    state.stats.invalid += 1;
    state.combo = 0;
    emit(state, { type: 'swapBack', a: { row: r1, col: c1 }, b: { row: r2, col: c2 } });
    return { ok: false, invalid: true };
  }

  // 有效交换：消耗一步
  if (state.mode !== 'timed') state.movesLeft -= 1;
  state.stats.moves += 1;
  state.selected = null;
  state.hint = null;

  let chain = 1;
  let totalCleared = 0;
  let totalGain = 0;
  // 彩虹与任意普通块交换：直接清掉该颜色全部宝石（expandSpecials 的 rainbow 会清最常见色，这里显式指定交换对象颜色）
  if (a.special === 'rainbow' || b.special === 'rainbow') {
    const rb = a.special === 'rainbow' ? a : b;
    const other = a.special === 'rainbow' ? b : a;
    const rbPos = a.special === 'rainbow' ? { row: r1, col: c1 } : { row: r2, col: c2 };
    const targets: Coord[] = cellsOfType(state.board, other.type);
    targets.push(rbPos);
    const clearCells = new Map<number, Coord>();
    for (const t of targets) clearCells.set(idxOf(t.row, t.col), t);
    const list: { row: number; col: number; type: GemType; special: GemSpecial; id: number }[] = [];
    for (const [k, pos] of clearCells) {
      const c = state.board[k];
      if (c) list.push({ row: pos.row, col: pos.col, type: c.type, special: c.special, id: c.id });
    }
    const points = list.length * MATCH3_BASE_POINTS * chain + 120;
    state.score += points;
    state.lastGain = points;
    state.stats.matches += 1;
    state.stats.specialsUsed += 1;
    emit(state, { type: 'special', kind: 'rainbow', row: rbPos.row, col: rbPos.col, cells: targets });
    emit(state, { type: 'clear', cells: list, chain, points, combo: state.combo });
    for (const c of list) state.board[idxOf(c.row, c.col)] = null;
    totalCleared += list.length;
    totalGain += points;
    // 下落 + 补新
    const falls: { id: number; type: GemType; special: GemSpecial; col: number; fromRow: number; toRow: number }[] = [];
    for (let col = 0; col < MATCH3_SIZE; col += 1) {
      let write = MATCH3_SIZE - 1;
      for (let row = MATCH3_SIZE - 1; row >= 0; row -= 1) {
        const cell = state.board[idxOf(row, col)];
        if (!cell) continue;
        if (row !== write) {
          state.board[idxOf(write, col)] = cell;
          state.board[idxOf(row, col)] = null;
          falls.push({ id: cell.id, type: cell.type, special: cell.special, col, fromRow: row, toRow: write });
        }
        write -= 1;
      }
      const spawnCount = Math.max(0, write + 1);
      for (let row = write; row >= 0; row -= 1) {
        const cell = newCell(state, randomGemType(state), 'none');
        state.board[idxOf(row, col)] = cell;
        falls.push({ id: cell.id, type: cell.type, special: cell.special, col, fromRow: row - spawnCount - 1, toRow: row });
      }
    }
    emit(state, { type: 'fall', moves: falls });
    chain += 1;
  }

  // 连锁循环（每轮先把当前盘面的三连与交换触发的特殊块结算掉）
  for (let guard = 0; guard < MATCH3_MAX_CHAIN && chain <= MATCH3_MAX_CHAIN; guard += 1) {
    const footprint = chain === 1 ? swapFootprint : [];
    const res = resolveOneWave(state, chain, footprint, chain === 1 ? { a: { row: r1, col: c1 }, b: { row: r2, col: c2 } } : null);
    if (res.cleared === 0 && res.specialsUsed === 0) break;
    totalCleared += res.cleared;
    totalGain += res.points;
    // 如果这一轮只触发了特殊块自身（必有清除），继续看下一轮
    if (res.cleared === 0) break;
    chain += 1;
  }
  state.combo = Math.min(state.combo + 1, 9);
  emit(state, { type: 'turnEnd', movesLeft: state.movesLeft, chainMax: chain - 1, gain: totalGain, score: state.score });

  // 无尽模式：每达到目标升一阶并奖励步数
  if (state.mode === 'endless') {
    while (state.score >= state.endlessTarget) {
      state.stage += 1;
      state.movesLeft += MATCH3_ENDLESS_BONUS_MOVES;
      state.movesBonus += MATCH3_ENDLESS_BONUS_MOVES;
      state.endlessTarget += MATCH3_ENDLESS_STEP + state.stage * 600;
      emit(state, { type: 'endlessUp', stage: state.stage, bonusMoves: MATCH3_ENDLESS_BONUS_MOVES });
    }
  }

  // 结束判定
  if (state.mode === 'level') {
    if (state.score >= state.target) {
      finish(state, 'clear');
      return { ok: true, cleared: totalCleared, chain: chain - 1, gain: totalGain };
    }
    if (state.movesLeft <= 0) {
      finish(state, 'moves');
      return { ok: true, cleared: totalCleared, chain: chain - 1, gain: totalGain };
    }
  } else if (state.mode === 'endless' && state.movesLeft <= 0) {
    finish(state, 'moves');
    return { ok: true, cleared: totalCleared, chain: chain - 1, gain: totalGain };
  }

  // 死局检测与重排
  ensurePlayable(state);
  state.hint = findHint(state.board);
  return { ok: true, cleared: totalCleared, chain: chain - 1, gain: totalGain };
}

/** 限时模式倒计时；其他模式无操作。返回是否因超时结束。 */
export function stepMatch3(state: Match3State, dtMs: number): boolean {
  if (state.phase !== 'playing') return false;
  const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, 250) : 0;
  state.elapsedMs += dt;
  if (state.mode !== 'timed') return false;
  state.timeLeftMs = Math.max(0, state.timeLeftMs - dt);
  if (state.timeLeftMs <= 0) {
    finish(state, 'timeout');
    return true;
  }
  return false;
}

/** 若当前棋盘无可行交换则重排；返回是否发生了重排。 */
export function ensurePlayable(state: Match3State): boolean {
  if (hasPossibleMove(state.board)) return false;
  shuffleBoard(state);
  return true;
}

/** 取提示（缓存）。 */
export function hintMatch3(state: Match3State): { a: Coord; b: Coord } | null {
  if (state.phase !== 'playing') return null;
  if (!state.hint) state.hint = findHint(state.board);
  return state.hint;
}

/** 自动托管：返回提示交换并执行（供冒烟测试与演示使用）。 */
export function autoSwapMatch3(state: Match3State): SwapResult {
  const hint = hintMatch3(state);
  if (!hint) return { ok: false };
  return swapMatch3(state, hint.a.row, hint.a.col, hint.b.row, hint.b.col);
}

export function snapshotChecksum(state: Match3State): number {
  let key = `${state.mode}|${state.levelIndex}|${state.movesLeft}|${state.score}|${state.stage}`;
  for (let i = 0; i < MATCH3_CELLS; i += 1) {
    const c = state.board[i];
    key += `|${c ? `${c.type}${c.special}:${c.id}` : 'x'}`;
  }
  return fnv1a32(key);
}