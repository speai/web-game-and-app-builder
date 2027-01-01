// cube-turn 状态机：26 个方块（位置 + 3×3 整数朝向矩阵）、12 种层转、seeded 打乱、三模式计时 / 步数、评分星级、提示序列。
// 零全局时钟：日期由调用方传 dayKey 或 Date（dailyKeyFor）。所有函数原地修改传入的 state（与其它 kernel 一致）。

import {
  CUBE_COLORS,
  CUBE_DEFAULT_LIMITS,
  CUBE_FACES,
  CUBE_MOVES,
  CUBE_SCRAMBLE_DEPTH,
  FACE_AXIS,
  MAT3_ID,
  mat3Apply,
  mat3Mul,
  moveMatrix,
  invertMove,
  parseMove,
  type CubeFace,
  type CubeFailReason,
  type CubeMode,
  type CubeMove,
  type CubePhase,
  type Mat3,
} from './types.js';

export interface CubeCubie {
  id: number;
  /** 原始位置（各分量 ∈ {-1,0,1}） */
  home: [number, number, number];
  /** 当前位置 */
  pos: [number, number, number];
  /** 朝向矩阵（行主序 3×3 整数） */
  rot: number[];
}

export interface CubeTurnState {
  cubies: CubeCubie[];
  mode: CubeMode;
  phase: CubePhase;
  failReason: CubeFailReason;
  /** 本局完整打乱序列（按执行顺序） */
  scramble: CubeMove[];
  /** 打乱阶段剩余步数；0 表示打乱完成 */
  scrambleLeft: number;
  /** 用户已走步（按时间顺序） */
  history: CubeMove[];
  /** 从当前状态出发的必胜解序列（打乱结束时生成；沿提示走时逐步弹出，乱走时前置一步撤销） */
  plan: CubeMove[];
  moves: number;
  /** 步数挑战：预算步数（0 = 不限） */
  moveLimit: number;
  movesLeft: number;
  /** 限时 / 每日：时限（毫秒，0 = 不限） */
  timeLimitMs: number;
  timeLeftMs: number;
  elapsedMs: number;
  scrambleDepth: number;
  seed: number;
  dayKey: string | null;
  score: number;
  /** 0 = 未结算 / 失败；1–3 = 星级 */
  rating: number;
}

export interface StartCubeOpts {
  mode: CubeMode;
  seed?: number;
  dayKey?: string;
  /** 仅用于推导本地日期键（dailyKeyFor）：内核零全局时钟，不传又未给 dayKey 时 dayKey 为空（由调用方保证每日模式传入） */
  now?: Date;
  timedSeconds?: number;
  moveLimit?: number;
  scrambleDepth?: number;
}

export interface MoveResult {
  ok: boolean;
  phase: CubePhase;
  solved: boolean;
}

/** 确定性 PRNG（mulberry32）。 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 本地日期键 YYYYMMDD。 */
export function dailyKeyFor(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/** 由日期键导出每日种子（FNV-1a 32 位）。 */
export function seedForDayKey(dayKey: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < dayKey.length; i += 1) {
    h ^= dayKey.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h ^ 0x9e3779b9) >>> 0;
}

/** 生成确定性打乱序列：不连续同面，随机顺 / 逆时针。 */
export function scrambleMoves(seed: number, depth: number): CubeMove[] {
  const rng = mulberry32(seed);
  const out: CubeMove[] = [];
  let last = -1;
  for (let i = 0; i < Math.max(0, Math.floor(depth)); i += 1) {
    let fi = Math.floor(rng() * 6) % 6;
    if (fi === last) fi = (fi + 1 + (Math.floor(rng() * 5) % 5)) % 6;
    last = fi;
    const face = CUBE_FACES[fi];
    out.push((rng() < 0.5 ? face : `${face}'`) as CubeMove);
  }
  return out;
}

export function createCubeState(): CubeTurnState {
  const cubies: CubeCubie[] = [];
  let id = 0;
  for (let x = -1; x <= 1; x += 1) {
    for (let y = -1; y <= 1; y += 1) {
      for (let z = -1; z <= 1; z += 1) {
        if (x === 0 && y === 0 && z === 0) continue;
        cubies.push({ id, home: [x, y, z], pos: [x, y, z], rot: [...MAT3_ID] });
        id += 1;
      }
    }
  }
  return {
    cubies,
    mode: 'timed',
    phase: 'scrambling',
    failReason: null,
    scramble: [],
    scrambleLeft: 0,
    history: [],
    plan: [],
    moves: 0,
    moveLimit: 0,
    movesLeft: 0,
    timeLimitMs: 0,
    timeLeftMs: 0,
    elapsedMs: 0,
    scrambleDepth: 0,
    seed: 1,
    dayKey: null,
    score: 0,
    rating: 0,
  };
}

/** 重置所有方块回到复原态。 */
export function resetCubies(state: CubeTurnState): void {
  for (const c of state.cubies) {
    c.pos = [c.home[0], c.home[1], c.home[2]];
    c.rot = [...MAT3_ID];
  }
}

/** 面 → 中文 / 英文按键名。 */
export const FACE_LABEL: Record<CubeFace, { zh: string; en: string }> = {
  U: { zh: '上', en: 'U' },
  D: { zh: '下', en: 'D' },
  L: { zh: '左', en: 'L' },
  R: { zh: '右', en: 'R' },
  F: { zh: '前', en: 'F' },
  B: { zh: '后', en: 'B' },
};

function applyTurn(cubies: CubeCubie[], move: CubeMove): void {
  const { face } = parseMove(move);
  const { axis, sign } = FACE_AXIS[face];
  const m = moveMatrix(move);
  for (const c of cubies) {
    if (c.pos[axis] !== sign) continue;
    const [nx, ny, nz] = mat3Apply(m, c.pos[0], c.pos[1], c.pos[2]);
    c.pos = [nx, ny, nz];
    c.rot = [...mat3Mul(m, c.rot as unknown as Mat3)];
  }
}

/** 每个方块当前可见贴纸（最多 3 张）：当前法线与颜色索引（0..5）。 */
export function cubieStickers(c: CubeCubie): { normal: [number, number, number]; color: number; homeAxis: number }[] {
  const out: { normal: [number, number, number]; color: number; homeAxis: number }[] = [];
  const rot = c.rot as unknown as Mat3;
  for (let axis = 0; axis < 3; axis += 1) {
    const h = c.home[axis] ?? 0;
    if (h === 0) continue;
    const v: [number, number, number] = [0, 0, 0];
    v[axis] = h;
    const [nx, ny, nz] = mat3Apply(rot, v[0], v[1], v[2]);
    out.push({ normal: [nx, ny, nz], color: faceOfVector(v[0], v[1], v[2]), homeAxis: axis });
  }
  return out;
}

/** 由单位法线向量得到面。 */
export function faceOfVector(x: number, y: number, z: number): number {
  if (x > 0) return 4; // R 红
  if (x < 0) return 5; // L 橙
  if (y > 0) return 0; // U 白
  if (y < 0) return 1; // D 黄
  if (z > 0) return 2; // F 绿
  return 3; // B 蓝
}

export function faceNameOfVector(x: number, y: number, z: number): CubeFace {
  if (x > 0) return 'R';
  if (x < 0) return 'L';
  if (y > 0) return 'U';
  if (y < 0) return 'D';
  if (z > 0) return 'F';
  return 'B';
}

/** 颜色复原判定：每张贴纸当前朝向的面颜色 == 它的本色（颜色由 home 决定）。 */
export function isSolved(state: CubeTurnState): boolean {
  for (const c of state.cubies) {
    const rot = c.rot as unknown as Mat3;
    for (let axis = 0; axis < 3; axis += 1) {
      const h = c.home[axis] ?? 0;
      if (h === 0) continue;
      const v: [number, number, number] = [0, 0, 0];
      v[axis] = h;
      const [nx, ny, nz] = mat3Apply(rot, v[0], v[1], v[2]);
      // 本色 = 复原状态下由 home 指向的面；当前朝向必须指向同一面
      if (faceOfVector(nx, ny, nz) !== faceOfVector(v[0], v[1], v[2])) return false;
    }
  }
  return true;
}

/** 已复原的面数（0..6），用于 HUD 「已复原 3 / 6 面」。 */
export function solvedFaceCount(state: CubeTurnState): number {
  const hits = [0, 0, 0, 0, 0, 0];
  for (const c of state.cubies) {
    for (const s of cubieStickers(c)) {
      const faceIdx = faceIndexFromNormal(s.normal[0], s.normal[1], s.normal[2]);
      if (s.color === faceIdx) hits[faceIdx] = (hits[faceIdx] ?? 0) + 1;
    }
  }
  return hits.filter((n) => n === 9).length;
}

function faceIndexFromNormal(x: number, y: number, z: number): number {
  if (y > 0) return 0;
  if (y < 0) return 1;
  if (z > 0) return 2;
  if (z < 0) return 3;
  if (x > 0) return 4;
  return 5;
}

/** 开局：复原态 → 生成打乱序列，phase = scrambling（由调用方逐步 applyCubeMove(..., 'scramble') 播动画）。 */
export function startCubeTurn(state: CubeTurnState, opts: StartCubeOpts): void {
  const mode = opts.mode;
  resetCubies(state);
  state.mode = mode;
  state.failReason = null;
  state.history = [];
  state.plan = [];
  state.moves = 0;
  state.score = 0;
  state.rating = 0;
  state.elapsedMs = 0;
  state.dayKey = null;
  if (mode === 'daily') {
    const key = opts.dayKey ?? (opts.now ? dailyKeyFor(opts.now) : '');
    state.dayKey = key;
    state.seed = opts.seed ?? seedForDayKey(key);
  } else {
    state.seed = (opts.seed ?? 0x5eed1234) >>> 0;
  }
  const depth = Math.max(4, Math.floor(opts.scrambleDepth ?? CUBE_SCRAMBLE_DEPTH[mode]));
  state.scrambleDepth = depth;
  state.scramble = scrambleMoves(state.seed, depth);
  state.scrambleLeft = state.scramble.length;
  if (mode === 'timed') {
    const sec = Math.max(10, opts.timedSeconds ?? CUBE_DEFAULT_LIMITS.timedSeconds);
    state.timeLimitMs = sec * 1000;
    state.timeLeftMs = state.timeLimitMs;
    state.moveLimit = 0;
    state.movesLeft = 0;
  } else if (mode === 'daily') {
    state.timeLimitMs = CUBE_DEFAULT_LIMITS.dailySeconds * 1000;
    state.timeLeftMs = state.timeLimitMs;
    state.moveLimit = 0;
    state.movesLeft = 0;
  } else {
    const budget = Math.max(8, Math.floor(opts.moveLimit ?? CUBE_DEFAULT_LIMITS.movesBudget));
    state.timeLimitMs = 0;
    state.timeLeftMs = 0;
    state.moveLimit = budget;
    state.movesLeft = budget;
  }
  state.phase = 'scrambling';
}

/** 结算分数与星级（仅在刚复原时调用）。 */
export function scoreSolved(state: CubeTurnState): { score: number; rating: number } {
  const depth = state.scrambleDepth;
  let rating = 1;
  let score = 1000;
  if (state.mode === 'moves') {
    if (state.moves <= depth + 6) rating = 3;
    else if (state.moves <= depth + 12) rating = 2;
    score += Math.max(0, state.movesLeft) * 45 + (rating === 3 ? 220 : rating === 2 ? 90 : 0);
  } else {
    const frac = state.timeLimitMs > 0 ? state.timeLeftMs / state.timeLimitMs : 0;
    if (frac >= 0.5) rating = 3;
    else if (frac >= 0.2) rating = 2;
    score += Math.floor(state.timeLeftMs / 1000) * 12 + Math.max(0, 50 - state.moves) * 10 + (rating === 3 ? 200 : rating === 2 ? 80 : 0);
  }
  state.rating = rating;
  state.score = Math.round(score);
  return { score: state.score, rating };
}

/**
 * 走一步。source='scramble'：只用于打乱阶段（不计步、不计时、可能触发进入 playing）；
 * source='user'：仅 playing 阶段有效。
 */
export function applyCubeMove(state: CubeTurnState, move: CubeMove, source: 'scramble' | 'user' = 'user'): MoveResult {
  if (!CUBE_MOVES.includes(move)) return { ok: false, phase: state.phase, solved: false };
  if (source === 'scramble') {
    if (state.phase !== 'scrambling' || state.scrambleLeft <= 0) return { ok: false, phase: state.phase, solved: false };
    applyTurn(state.cubies, move);
    state.scrambleLeft -= 1;
    if (state.scrambleLeft === 0) {
      state.phase = 'playing';
      state.elapsedMs = 0;
      state.timeLeftMs = state.timeLimitMs;
      state.moves = 0;
      state.movesLeft = state.moveLimit;
      state.plan = state.scramble.slice().reverse().map(invertMove);
    }
    return { ok: true, phase: state.phase, solved: false };
  }
  if (state.phase !== 'playing') return { ok: false, phase: state.phase, solved: false };
  applyTurn(state.cubies, move);
  state.moves += 1;
  state.history.push(move);
  if (state.plan[0] === move) state.plan.shift();
  else state.plan.unshift(invertMove(move));
  if (state.moveLimit > 0) state.movesLeft = Math.max(0, state.moveLimit - state.moves);
  if (isSolved(state)) {
    state.phase = 'solved';
    scoreSolved(state);
    return { ok: true, phase: state.phase, solved: true };
  }
  if (state.moveLimit > 0 && state.movesLeft <= 0) {
    state.phase = 'failed';
    state.failReason = 'moves';
    return { ok: true, phase: state.phase, solved: false };
  }
  return { ok: true, phase: state.phase, solved: false };
}

/** 推进时钟（仅 playing 阶段生效）。 */
export function stepCubeTurn(state: CubeTurnState, dtMs: number): void {
  if (state.phase !== 'playing') return;
  const dt = Math.max(0, dtMs);
  state.elapsedMs += dt;
  if (state.timeLimitMs > 0) {
    state.timeLeftMs = Math.max(0, state.timeLeftMs - dt);
    if (state.timeLeftMs <= 0) {
      state.phase = 'failed';
      state.failReason = 'timeout';
    }
  }
}

/** 强制判负（验收 / 调试：模拟超时或步数耗尽）。 */
export function forceFailCubeTurn(state: CubeTurnState, reason: 'timeout' | 'moves' = 'timeout'): void {
  if (state.phase !== 'playing') return;
  state.phase = 'failed';
  state.failReason = reason;
  if (reason === 'timeout') state.timeLeftMs = 0;
  if (reason === 'moves') state.movesLeft = 0;
}

/**
 * 从当前状态出发的一条必胜解序列（state.plan 的副本）：
 * 打乱结束时 = 逆序撤销打乱；沿提示走一步就弹出一步；乱走一步就在前面补一步「撤销该步」。
 */
export function solutionFrom(state: CubeTurnState): CubeMove[] {
  return [...state.plan];
}

/** 提示：返回下一步建议（playing 阶段），否则 null。 */
export function hintCubeTurn(state: CubeTurnState): CubeMove | null {
  if (state.phase !== 'playing') return null;
  const plan = solutionFrom(state);
  return plan.length > 0 ? (plan[0] ?? null) : null;
}

/** 六面贴纸颜色统计：faceStats[面索引][颜色索引] = 该面该色的贴纸数（每面合计 9）。 */
export function faceStats(state: CubeTurnState): number[][] {
  const stats: number[][] = Array.from({ length: 6 }, () => new Array<number>(6).fill(0));
  for (const c of state.cubies) {
    for (const s of cubieStickers(c)) {
      const f = faceIndexFromNormal(s.normal[0], s.normal[1], s.normal[2]);
      stats[f]![s.color] = (stats[f]![s.color] ?? 0) + 1;
    }
  }
  return stats;
}

export const CUBE_COLOR_HEX = CUBE_COLORS;
export type { CubeFace, CubeMode, CubeMove, CubePhase, CubeFailReason };