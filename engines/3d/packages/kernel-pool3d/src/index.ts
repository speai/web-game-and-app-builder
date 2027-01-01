// pool3d（台球清台 · Pool Clear 3D）纯逻辑内核：
// 2D 俯视台面物理（等质量弹性球碰撞 + 库边反弹 + 6 袋口捕获 + 滚动摩擦）、
// 15 彩球标准三角摆球（含 8 号居中 / 实色花色交错）、确定性每日摆球（本地日期种子）、
// 清台 / 限时 / 每日三模式、瞄准辅助线几何预览（幽灵球 + 目标球去向 + 一次库边反弹）、
// 自动托管求解（逐袋直球评估 + 障碍检测 + 开球 / 安全球回退）。
// 零时钟 / 零随机：所有随机来自显式种子，时间由 app 以 rAF dt 注入。

import { dAtan2, dCos, dSin } from '@games3d/math3d';

export const TABLE_HALF_L = 1.12;
export const TABLE_HALF_W = 0.56;
export const BALL_R = 0.0286;
export const MAX_SPEED = 3.7;
export const FRICTION_DECEL = 0.62;
export const STOP_SPEED = 0.055;
export const RESTITUTION_BALL = 0.94;
export const RESTITUTION_CUSHION = 0.76;
export const CUE_START = { x: -0.62, z: 0 };

export const POOL_THEMES = ['classic', 'neon', 'royal'] as const;
export type ThemeId = (typeof POOL_THEMES)[number];

export const POOL_MODES = ['clear', 'timed', 'daily'] as const;
export type PoolMode = (typeof POOL_MODES)[number];

export type PocketKind = 'corner' | 'side';

export interface PocketDef {
  index: number;
  x: number;
  z: number;
  r: number;
  kind: PocketKind;
}

export const POCKETS: readonly PocketDef[] = [
  { index: 0, x: -TABLE_HALF_L, z: -TABLE_HALF_W, r: 0.066, kind: 'corner' },
  { index: 1, x: 0, z: -TABLE_HALF_W, r: 0.06, kind: 'side' },
  { index: 2, x: TABLE_HALF_L, z: -TABLE_HALF_W, r: 0.066, kind: 'corner' },
  { index: 3, x: TABLE_HALF_L, z: TABLE_HALF_W, r: 0.066, kind: 'corner' },
  { index: 4, x: 0, z: TABLE_HALF_W, r: 0.06, kind: 'side' },
  { index: 5, x: -TABLE_HALF_L, z: TABLE_HALF_W, r: 0.066, kind: 'corner' },
];

export interface PoolBall {
  id: number; // 0 = 母球，1..15 = 目标球
  x: number;
  z: number;
  vx: number;
  vz: number;
  active: boolean; // 仍在台面
}

export interface PoolResult {
  won: boolean;
  stars: number;
  score: number;
  ballsPocketed: number;
  shotsUsed: number;
  maxShots: number;
  reason: 'cleared' | 'time' | 'shots' | 'quit';
}

export type PoolEvent =
  | { type: 'shoot'; angle: number; power: number }
  | { type: 'ball-hit'; a: number; b: number; speed: number }
  | { type: 'cushion'; id: number; speed: number }
  | { type: 'pocket'; id: number; pocket: number; x: number; z: number; speed: number; points: number }
  | { type: 'scratch'; x: number; z: number }
  | { type: 'turn-end'; pockets: number; scratch: boolean; shotsLeft: number }
  | { type: 'win'; score: number; stars: number }
  | { type: 'lose'; reason: 'shots' | 'quit' }
  | { type: 'time'; score: number; stars: number };

export interface PoolState {
  mode: PoolMode;
  theme: ThemeId;
  dateKey: string;
  seed: number;
  phase: 'aiming' | 'moving' | 'ended';
  balls: PoolBall[];
  shotCount: number;
  maxShots: number;
  shotsLeft: number;
  pocketedCount: number;
  pocketedMask: number;
  scratchCount: number;
  streak: number;
  bestStreak: number;
  score: number;
  turnPockets: number;
  scratch: boolean;
  elapsedSec: number;
  result: PoolResult | null;
  events: PoolEvent[];
}

export interface StartPoolOptions {
  dateKey?: string;
  seed?: number;
  theme?: ThemeId;
  shotLimit?: number;
}

// ---------------------------------------------------------------------------
// 确定性随机 / 日期键（纯函数，不使用 new Date()）
// ---------------------------------------------------------------------------

export function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 本地日期键 YYYY-MM-DD（必传 Date，内核零时钟）。 */
export function localDateKey(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function dailySeed(dateKey: string): number {
  return hashString(`pool3d:${dateKey}`) >>> 0;
}

/** 标准三角摆球顺序：顶点 1 号，第三排中心 8 号，底排两角一实一花。 */
export const RACK_ORDER: readonly number[] = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];

function rackPositions(seed: number, jitter: boolean): Map<number, { x: number; z: number }> {
  const rng = mulberry32(seed);
  const out = new Map<number, { x: number; z: number }>();
  const spacing = 2 * BALL_R * 1.004;
  const xStep = spacing * Math.sqrt(3) * 0.502;
  const apexX = 0.58;
  let k = 0;
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col <= row; col += 1) {
      const id = RACK_ORDER[k] ?? k + 1;
      k += 1;
      let x = apexX + row * xStep;
      let z = (col - row / 2) * spacing;
      if (jitter) {
        x += (rng() - 0.5) * 0.0022;
        z += (rng() - 0.5) * 0.0022;
      }
      out.set(id, { x, z });
    }
  }
  return out;
}

export function createPoolState(): PoolState {
  const balls: PoolBall[] = [];
  for (let id = 0; id <= 15; id += 1) balls.push({ id, x: 0, z: 0, vx: 0, vz: 0, active: id === 0 });
  return {
    mode: 'clear',
    theme: 'classic',
    dateKey: '',
    seed: 1,
    phase: 'aiming',
    balls,
    shotCount: 0,
    maxShots: 20,
    shotsLeft: 20,
    pocketedCount: 0,
    pocketedMask: 0,
    scratchCount: 0,
    streak: 0,
    bestStreak: 0,
    score: 0,
    turnPockets: 0,
    scratch: false,
    elapsedSec: 0,
    result: null,
    events: [],
  };
}

export function startPool(mode: PoolMode, opts: StartPoolOptions = {}): PoolState {
  const st = createPoolState();
  st.mode = mode;
  st.theme = opts.theme ?? 'classic';
  const limitRaw = Number.isFinite(opts.shotLimit) ? Math.round(opts.shotLimit as number) : 20;
  st.maxShots = mode === 'timed' ? 0 : Math.max(4, Math.min(60, limitRaw));
  st.shotsLeft = st.maxShots;
  const dateKey = opts.dateKey ?? '';
  st.dateKey = mode === 'daily' ? dateKey : '';
  const seed = opts.seed ?? (mode === 'daily' ? dailySeed(dateKey) : 1337);
  st.seed = seed >>> 0;
  const rng = mulberry32((st.seed ^ 0x9e3779b9) >>> 0);
  const rack = rackPositions(st.seed, mode === 'daily');
  for (const b of st.balls) {
    if (b.id === 0) {
      if (mode === 'daily') {
        b.x = CUE_START.x + (rng() - 0.5) * 0.06;
        b.z = CUE_START.z + (rng() - 0.5) * 0.14;
      } else {
        b.x = CUE_START.x;
        b.z = CUE_START.z;
      }
      b.active = true;
    } else {
      const p = rack.get(b.id);
      b.x = p?.x ?? 0.6;
      b.z = p?.z ?? 0;
      b.active = true;
    }
    b.vx = 0;
    b.vz = 0;
  }
  return st;
}

// ---------------------------------------------------------------------------
// 查询辅助
// ---------------------------------------------------------------------------

export function cueBall(st: PoolState): PoolBall {
  return st.balls[0] as PoolBall;
}

export function objectBalls(st: PoolState): PoolBall[] {
  return st.balls.filter((b) => b.id > 0);
}

export function activeObjectBalls(st: PoolState): PoolBall[] {
  return st.balls.filter((b) => b.id > 0 && b.active);
}

export function drainPoolEvents(st: PoolState): PoolEvent[] {
  const out = st.events;
  st.events = [];
  return out;
}

export function ballSpeed(b: PoolBall): number {
  return Math.hypot(b.vx, b.vz);
}

// ---------------------------------------------------------------------------
// 物理
// ---------------------------------------------------------------------------

function pocketCapture(b: PoolBall): number {
  for (const p of POCKETS) {
    const dx = b.x - p.x;
    const dz = b.z - p.z;
    if (dx * dx + dz * dz < p.r * p.r) return p.index;
  }
  return -1;
}

function pocketBall(st: PoolState, b: PoolBall, pocketIdx: number, speed: number): void {
  const p = POCKETS[pocketIdx];
  b.active = false;
  b.vx = 0;
  b.vz = 0;
  if (b.id === 0) {
    st.scratch = true;
    st.scratchCount += 1;
    st.score = Math.max(0, st.score - 50);
    st.events.push({ type: 'scratch', x: p?.x ?? b.x, z: p?.z ?? b.z });
    return;
  }
  st.turnPockets += 1;
  st.pocketedCount += 1;
  st.pocketedMask |= 1 << b.id;
  const points = 100 + 50 * (st.turnPockets - 1) + 10 * Math.min(st.streak, 5);
  st.score += points;
  st.events.push({ type: 'pocket', id: b.id, pocket: pocketIdx, x: b.x, z: b.z, speed, points });
}

function respawnCue(st: PoolState): void {
  const cue = cueBall(st);
  const candidates: Array<[number, number]> = [
    [CUE_START.x, CUE_START.z],
    [CUE_START.x, CUE_START.z + 0.07],
    [CUE_START.x, CUE_START.z - 0.07],
    [CUE_START.x, CUE_START.z + 0.14],
    [CUE_START.x, CUE_START.z - 0.14],
    [CUE_START.x - 0.08, CUE_START.z],
    [CUE_START.x + 0.1, CUE_START.z],
  ];
  let pick = candidates[0] as [number, number];
  for (const c of candidates) {
    let free = true;
    for (const o of st.balls) {
      if (o.id === 0 || !o.active) continue;
      if (Math.hypot(o.x - c[0], o.z - c[1]) < 2 * BALL_R + 0.004) {
        free = false;
        break;
      }
    }
    if (free) {
      pick = c;
      break;
    }
  }
  cue.x = pick[0];
  cue.z = pick[1];
  cue.vx = 0;
  cue.vz = 0;
  cue.active = true;
}

function substep(st: PoolState, dt: number): void {
  const balls = st.balls;
  const xLim = TABLE_HALF_L - BALL_R;
  const zLim = TABLE_HALF_W - BALL_R;

  // 1) 位移 + 摩擦减速
  for (const b of balls) {
    if (!b.active) continue;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 0) {
      const ns = Math.max(0, sp - FRICTION_DECEL * dt);
      if (ns < STOP_SPEED) {
        b.vx = 0;
        b.vz = 0;
      } else {
        const k = ns / sp;
        b.vx *= k;
        b.vz *= k;
      }
    }
  }

  // 2) 袋口捕获（在库边反弹之前，袋口区不反弹）
  for (const b of balls) {
    if (!b.active) continue;
    const idx = pocketCapture(b);
    if (idx >= 0) pocketBall(st, b, idx, ballSpeed(b));
  }

  // 3) 球-球等质量弹性碰撞（多轮分离防穿透）
  for (let iter = 0; iter < 2; iter += 1) {
    for (let i = 0; i < balls.length; i += 1) {
      const a = balls[i] as PoolBall;
      if (!a.active) continue;
      for (let j = i + 1; j < balls.length; j += 1) {
        const b = balls[j] as PoolBall;
        if (!b.active) continue;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let dist = Math.hypot(dx, dz);
        const minD = 2 * BALL_R;
        if (dist >= minD) continue;
        if (dist < 1e-9) {
          dx = 1;
          dz = 0;
          dist = 1;
        }
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minD - dist;
        a.x -= nx * overlap * 0.5;
        a.z -= nz * overlap * 0.5;
        b.x += nx * overlap * 0.5;
        b.z += nz * overlap * 0.5;
        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const vn = rvx * nx + rvz * nz;
        if (vn < 0) {
          const imp = (-(1 + RESTITUTION_BALL) * vn) / 2;
          a.vx -= imp * nx;
          a.vz -= imp * nz;
          b.vx += imp * nx;
          b.vz += imp * nz;
          if (iter === 0 && -vn > 0.16) {
            st.events.push({ type: 'ball-hit', a: a.id, b: b.id, speed: -vn });
          }
        }
      }
    }
  }

  // 4) 库边反弹
  for (const b of balls) {
    if (!b.active) continue;
    if (b.x < -xLim) {
      b.x = -xLim;
      if (b.vx < 0) {
        if (-b.vx > 0.16) st.events.push({ type: 'cushion', id: b.id, speed: -b.vx });
        b.vx = -b.vx * RESTITUTION_CUSHION;
      }
    } else if (b.x > xLim) {
      b.x = xLim;
      if (b.vx > 0) {
        if (b.vx > 0.16) st.events.push({ type: 'cushion', id: b.id, speed: b.vx });
        b.vx = -b.vx * RESTITUTION_CUSHION;
      }
    }
    if (b.z < -zLim) {
      b.z = -zLim;
      if (b.vz < 0) {
        if (-b.vz > 0.16) st.events.push({ type: 'cushion', id: b.id, speed: -b.vz });
        b.vz = -b.vz * RESTITUTION_CUSHION;
      }
    } else if (b.z > zLim) {
      b.z = zLim;
      if (b.vz > 0) {
        if (b.vz > 0.16) st.events.push({ type: 'cushion', id: b.id, speed: b.vz });
        b.vz = -b.vz * RESTITUTION_CUSHION;
      }
    }
  }
}

function anyMoving(st: PoolState): boolean {
  for (const b of st.balls) {
    if (b.active && (b.vx !== 0 || b.vz !== 0)) return true;
  }
  return false;
}

function endTurn(st: PoolState): void {
  for (const b of st.balls) {
    b.vx = 0;
    b.vz = 0;
  }
  if (st.scratch) respawnCue(st);
  if (st.turnPockets > 0) {
    st.streak += 1;
    st.bestStreak = Math.max(st.bestStreak, st.streak);
  } else {
    st.streak = 0;
  }
  st.events.push({ type: 'turn-end', pockets: st.turnPockets, scratch: st.scratch, shotsLeft: st.shotsLeft });
  st.turnPockets = 0;
  st.scratch = false;
  if (st.pocketedCount >= 15) {
    finishPool(st, 'cleared');
  } else if (st.mode !== 'timed' && st.shotsLeft <= 0) {
    finishPool(st, 'shots');
  } else {
    st.phase = 'aiming';
  }
}

export function stepPool(st: PoolState, dtSec: number): PoolEvent[] {
  const before = st.events.length;
  if (st.phase !== 'moving') return [];
  let remaining = Math.max(0, Math.min(0.1, dtSec));
  const h = 1 / 240;
  while (remaining > 1e-9 && st.phase === 'moving') {
    const d = Math.min(h, remaining);
    substep(st, d);
    remaining -= d;
    st.elapsedSec += d;
    if (!anyMoving(st)) endTurn(st);
  }
  return st.events.splice(before);
}

export function shootPool(st: PoolState, angleRad: number, power: number): boolean {
  if (st.phase !== 'aiming') return false;
  const cue = cueBall(st);
  if (!cue.active) return false;
  const p = Math.max(0.06, Math.min(1, Number.isFinite(power) ? power : 0.6));
  const a = Number.isFinite(angleRad) ? angleRad : 0;
  st.phase = 'moving';
  st.shotCount += 1;
  if (st.mode !== 'timed') st.shotsLeft = Math.max(0, st.shotsLeft - 1);
  st.turnPockets = 0;
  st.scratch = false;
  cue.vx = dCos(a) * MAX_SPEED * p;
  cue.vz = dSin(a) * MAX_SPEED * p;
  st.events.push({ type: 'shoot', angle: a, power: p });
  return true;
}

function starForClear(shotsUsed: number, maxShots: number): number {
  if (maxShots <= 0) return 1;
  const ratio = shotsUsed / maxShots;
  if (ratio <= 0.6) return 3;
  if (ratio <= 0.8) return 2;
  return 1;
}

export function finishPool(st: PoolState, reason: 'cleared' | 'shots' | 'time' | 'quit' = 'quit'): PoolResult | null {
  if (st.phase === 'ended' && st.result) return st.result;
  for (const b of st.balls) {
    b.vx = 0;
    b.vz = 0;
  }
  let won = false;
  let stars = 0;
  let finalReason: PoolResult['reason'] = 'quit';
  if (reason === 'cleared' || (st.pocketedCount >= 15 && reason !== 'time' && reason !== 'quit')) {
    won = true;
    finalReason = 'cleared';
    const bonus = st.shotsLeft * 60 + (st.scratchCount === 0 ? 150 : 0);
    st.score += bonus;
    stars = st.mode === 'timed' ? (st.pocketedCount >= 10 ? 3 : st.pocketedCount >= 6 ? 2 : 1) : starForClear(st.shotCount, st.maxShots);
  } else if (reason === 'time') {
    finalReason = 'time';
    won = st.pocketedCount >= 1;
    stars = st.pocketedCount >= 10 ? 3 : st.pocketedCount >= 6 ? 2 : st.pocketedCount >= 1 ? 1 : 0;
  } else if (reason === 'shots') {
    finalReason = 'shots';
    won = false;
    stars = 0;
  } else {
    finalReason = 'quit';
    won = false;
    stars = 0;
  }
  st.phase = 'ended';
  const result: PoolResult = {
    won,
    stars,
    score: Math.round(st.score),
    ballsPocketed: st.pocketedCount,
    shotsUsed: st.shotCount,
    maxShots: st.maxShots,
    reason: finalReason,
  };
  st.result = result;
  if (finalReason === 'time') st.events.push({ type: 'time', score: result.score, stars });
  else if (won) st.events.push({ type: 'win', score: result.score, stars });
  else st.events.push({ type: 'lose', reason: finalReason === 'quit' ? 'quit' : 'shots' });
  return result;
}

// ---------------------------------------------------------------------------
// 瞄准辅助线预览（幽灵球 + 目标球去向 + 一次库边反弹）
// ---------------------------------------------------------------------------

export interface AimPreview {
  angle: number;
  power: number;
  hit: 'ball' | 'cushion' | 'none';
  ghost: { x: number; z: number } | null;
  targetBallId: number | null;
  objectDir: number | null;
  cuePath: Array<{ x: number; z: number }>;
  objectPath: Array<{ x: number; z: number }>;
}

export function aimPreview(st: PoolState, angleRad: number, power = 0.6): AimPreview {
  const cue = cueBall(st);
  const dirX = dCos(angleRad);
  const dirZ = dSin(angleRad);
  const empty: AimPreview = { angle: angleRad, power, hit: 'none', ghost: null, targetBallId: null, objectDir: null, cuePath: [], objectPath: [] };
  if (!cue.active || st.phase === 'ended') return empty;

  // 球碰撞：圆心射线与半径 2R 的圆求交
  let bestT = Infinity;
  let bestBall: PoolBall | null = null;
  for (const b of st.balls) {
    if (b.id === 0 || !b.active) continue;
    const ox = b.x - cue.x;
    const oz = b.z - cue.z;
    const proj = ox * dirX + oz * dirZ;
    if (proj <= 0) continue;
    const perp2 = ox * ox + oz * oz - proj * proj;
    const rr = 2 * BALL_R;
    if (perp2 >= rr * rr) continue;
    const t = proj - Math.sqrt(rr * rr - perp2);
    if (t > 0 && t < bestT) {
      bestT = t;
      bestBall = b;
    }
  }

  // 库边碰撞距离
  const xLim = TABLE_HALF_L - BALL_R;
  const zLim = TABLE_HALF_W - BALL_R;
  let tx = Infinity;
  if (dirX > 1e-9) tx = (xLim - cue.x) / dirX;
  else if (dirX < -1e-9) tx = (-xLim - cue.x) / dirX;
  let tz = Infinity;
  if (dirZ > 1e-9) tz = (zLim - cue.z) / dirZ;
  else if (dirZ < -1e-9) tz = (-zLim - cue.z) / dirZ;
  const tCush = Math.min(tx, tz);

  if (bestBall && bestT < tCush) {
    const ghost = { x: cue.x + dirX * bestT, z: cue.z + dirZ * bestT };
    let ox = bestBall.x - ghost.x;
    let oz = bestBall.z - ghost.z;
    const len = Math.hypot(ox, oz) || 1;
    ox /= len;
    oz /= len;
    const objectDir = dAtan2(oz, ox);
    // 目标球去向：沿 ox,oz 到库边或袋口
    let tObj = Infinity;
    if (ox > 1e-9) tObj = Math.min(tObj, (xLim - bestBall.x) / ox);
    else if (ox < -1e-9) tObj = Math.min(tObj, (-xLim - bestBall.x) / ox);
    if (oz > 1e-9) tObj = Math.min(tObj, (zLim - bestBall.z) / oz);
    else if (oz < -1e-9) tObj = Math.min(tObj, (-zLim - bestBall.z) / oz);
    tObj = Math.max(0.01, Math.min(tObj, 3));
    let end = { x: bestBall.x + ox * tObj, z: bestBall.z + oz * tObj };
    // 若接近袋口则把终点收在袋口中心方向（视觉更自然）
    for (const p of POCKETS) {
      const dxp = p.x - bestBall.x;
      const dzp = p.z - bestBall.z;
      const along = dxp * ox + dzp * oz;
      if (along <= 0) continue;
      const perp = Math.abs(dxp * -oz + dzp * ox);
      if (perp < p.r * 0.9 && along < tObj + 0.02) {
        end = { x: p.x, z: p.z };
        break;
      }
    }
    return {
      angle: angleRad,
      power,
      hit: 'ball',
      ghost,
      targetBallId: bestBall.id,
      objectDir,
      cuePath: [{ x: cue.x, z: cue.z }, ghost],
      objectPath: [{ x: bestBall.x, z: bestBall.z }, end],
    };
  }

  if (!Number.isFinite(tCush)) {
    return { ...empty, hit: 'none', cuePath: [{ x: cue.x, z: cue.z }] };
  }
  const gx = cue.x + dirX * tCush;
  const gz = cue.z + dirZ * tCush;
  let rx = dirX;
  let rz = dirZ;
  if (Math.abs(tx - tCush) < 1e-6) rx = -rx;
  if (Math.abs(tz - tCush) < 1e-6) rz = -rz;
  // 反弹后再走一段（到另一库边或碰到球）
  let t2 = Infinity;
  if (rx > 1e-9) t2 = Math.min(t2, (xLim - gx) / rx);
  else if (rx < -1e-9) t2 = Math.min(t2, (-xLim - gx) / rx);
  if (rz > 1e-9) t2 = Math.min(t2, (zLim - gz) / rz);
  else if (rz < -1e-9) t2 = Math.min(t2, (-zLim - gz) / rz);
  t2 = Math.max(0.02, Math.min(Number.isFinite(t2) ? t2 : 0.3, 1.6));
  // 反弹段若撞到球则截至碰撞点
  let t2Ball = t2;
  let hitBallAfter: PoolBall | null = null;
  for (const b of st.balls) {
    if (b.id === 0 || !b.active) continue;
    const ox = b.x - gx;
    const oz = b.z - gz;
    const proj = ox * rx + oz * rz;
    if (proj <= 0) continue;
    const perp2 = ox * ox + oz * oz - proj * proj;
    const rr = 2 * BALL_R;
    if (perp2 >= rr * rr) continue;
    const t = proj - Math.sqrt(rr * rr - perp2);
    if (t > 0.01 && t < t2Ball) {
      t2Ball = t;
      hitBallAfter = b;
    }
  }
  const cuePath = [{ x: cue.x, z: cue.z }, { x: gx, z: gz }, { x: gx + rx * t2Ball, z: gz + rz * t2Ball }];
  if (hitBallAfter) {
    const ghost = { x: gx + rx * t2Ball, z: gz + rz * t2Ball };
    let ox = hitBallAfter.x - ghost.x;
    let oz = hitBallAfter.z - ghost.z;
    const len = Math.hypot(ox, oz) || 1;
    ox /= len;
    oz /= len;
    return {
      angle: angleRad,
      power,
      hit: 'ball',
      ghost,
      targetBallId: hitBallAfter.id,
      objectDir: dAtan2(oz, ox),
      cuePath,
      objectPath: [{ x: hitBallAfter.x, z: hitBallAfter.z }, { x: hitBallAfter.x + ox * 0.42, z: hitBallAfter.z + oz * 0.42 }],
    };
  }
  return {
    angle: angleRad,
    power,
    hit: 'cushion',
    ghost: { x: gx, z: gz },
    targetBallId: null,
    objectDir: null,
    cuePath,
    objectPath: [],
  };
}

// ---------------------------------------------------------------------------
// 自动托管 / 提示求解
// ---------------------------------------------------------------------------

export interface SuggestedShot {
  angle: number;
  power: number;
  targetBallId: number;
  pocketIndex: number;
  cut: number;
  score: number;
}

function segmentClear(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  st: PoolState,
  ignoreA: number,
  ignoreB: number,
  clearance: number,
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  if (len2 < 1e-9) return true;
  for (const b of st.balls) {
    if (!b.active || b.id === ignoreA || b.id === ignoreB) continue;
    let t = ((b.x - ax) * dx + (b.z - az) * dz) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = ax + dx * t;
    const pz = az + dz * t;
    if (Math.hypot(b.x - px, b.z - pz) < clearance) return false;
  }
  return true;
}

export function suggestShot(st: PoolState): SuggestedShot | null {
  if (st.phase !== 'aiming') return null;
  const cue = cueBall(st);
  if (!cue.active) return null;
  const objs = activeObjectBalls(st);
  if (objs.length === 0) return null;

  // 开球：直接冲向顶点球（略偏一点让球堆散开）
  if (st.shotCount === 0) {
    const apex = objs.find((b) => b.id === 1) ?? objs.reduce((a, b) => (b.x < a.x ? b : a));
    const ang = dAtan2(apex.z - cue.z, apex.x - cue.x) + (st.seed % 2 === 0 ? 0.012 : -0.012);
    return { angle: ang, power: 0.96, targetBallId: apex.id, pocketIndex: -1, cut: 1, score: 10 };
  }

  const xLim = TABLE_HALF_L - BALL_R - 0.004;
  const zLim = TABLE_HALF_W - BALL_R - 0.004;
  let best: SuggestedShot | null = null;
  const potted = st.pocketedMask;

  for (const b of objs) {
    // 轻微偏好本方高价值球 / 距离合适的目标
    for (const p of POCKETS) {
      let px = p.x - b.x;
      let pz = p.z - b.z;
      const bp = Math.hypot(px, pz);
      if (bp < 0.05) continue;
      px /= bp;
      pz /= bp;
      const gx = b.x - px * 2 * BALL_R;
      const gz = b.z - pz * 2 * BALL_R;
      if (Math.abs(gx) > xLim || Math.abs(gz) > zLim) continue;
      let cx = gx - cue.x;
      let cz = gz - cue.z;
      const cg = Math.hypot(cx, cz);
      if (cg < 0.02) continue;
      cx /= cg;
      cz /= cg;
      const cut = cx * px + cz * pz;
      if (cut < 0.3) continue;
      if (!segmentClear(cue.x, cue.z, gx, gz, st, 0, b.id, 2 * BALL_R * 0.96)) continue;
      if (!segmentClear(b.x, b.z, p.x, p.z, st, 0, b.id, 2 * BALL_R * 0.94)) continue;
      // 进球路径先经过袋口，不需要在边界停；只检查沿途球
      let sc = cut * 3.0 - cg * 0.28 - bp * 0.35 + (p.kind === 'corner' ? 0.08 : 0);
      // 避免反复打同一难球：无
      if (!(potted & (1 << b.id))) sc += 0.05;
      if (!best || sc > best.score) {
        const power = Math.max(0.32, Math.min(0.92, 0.3 + (cg + bp) * 0.15 + (1 - cut) * 0.25));
        best = { angle: dAtan2(cz, cx), power, targetBallId: b.id, pocketIndex: p.index, cut, score: sc };
      }
    }
  }
  if (best) return best;

  // 回退：打最近的可打目标球（中等力度）
  let target: PoolBall | null = null;
  let bestD = Infinity;
  for (const b of objs) {
    const d = Math.hypot(b.x - cue.x, b.z - cue.z);
    if (d < bestD && segmentClear(cue.x, cue.z, b.x, b.z, st, 0, b.id, 2 * BALL_R * 0.9)) {
      bestD = d;
      target = b;
    }
  }
  if (!target) target = objs.reduce((a, b) => (Math.hypot(b.x - cue.x, b.z - cue.z) < Math.hypot(a.x - cue.x, a.z - cue.z) ? b : a));
  const ang = dAtan2(target.z - cue.z, target.x - cue.x);
  return { angle: ang, power: 0.55, targetBallId: target.id, pocketIndex: -1, cut: 1, score: 0 };
}

/** 自动打完当前一杆（若在瞄准态先求解出杆），按固定步长推进直到停球/结束，返回本次事件。 */
export function autoStep(st: PoolState, maxSimSec = 25): PoolEvent[] {
  const out: PoolEvent[] = [];
  if (st.phase === 'ended') return out;
  if (st.phase === 'aiming') {
    const s = suggestShot(st);
    if (!s) return out;
    const beforeEv = st.events.length;
    shootPool(st, s.angle, s.power);
    out.push(...st.events.splice(beforeEv));
  }
  const dt = 1 / 120;
  let t = 0;
  while (st.phase === 'moving' && t < maxSimSec) {
    const ev = stepPool(st, dt);
    if (ev.length) out.push(...ev);
    t += dt;
  }
  if (st.phase === 'moving') {
    // 保险：极罕见卡住直接停杆
    for (const b of st.balls) {
      b.vx = 0;
      b.vz = 0;
    }
    endTurn(st);
  }
  return out;
}

/** 自动清台（测试 / 调试）：连续 autoStep 直到结束或达到最大杆数。 */
export function autoSolvePool(st: PoolState, maxShots = 80): PoolResult | null {
  let guard = 0;
  while (st.phase !== 'ended' && guard < maxShots) {
    if (st.phase === 'aiming') {
      const s = suggestShot(st);
      if (!s) break;
      shootPool(st, s.angle, s.power);
    }
    let sim = 0;
    while (st.phase === 'moving' && sim < 30) {
      stepPool(st, 1 / 120);
      sim += 1 / 120;
    }
    if (st.phase === 'moving') break;
    guard += 1;
  }
  if (st.phase !== 'ended') finishPool(st, 'quit');
  return st.result;
}

export function poolSummary(st: PoolState): Record<string, unknown> {
  const cue = cueBall(st);
  return {
    phase: st.phase,
    mode: st.mode,
    theme: st.theme,
    dateKey: st.dateKey,
    score: Math.round(st.score),
    shotCount: st.shotCount,
    maxShots: st.maxShots,
    shotsLeft: st.shotsLeft,
    pocketed: st.pocketedCount,
    ballsLeft: 15 - st.pocketedCount,
    streak: st.streak,
    bestStreak: st.bestStreak,
    scratchCount: st.scratchCount,
    cueActive: cue.active,
    cueX: cue.x,
    cueZ: cue.z,
    activeBalls: st.balls.filter((b) => b.active).length,
    result: st.result,
  };
}