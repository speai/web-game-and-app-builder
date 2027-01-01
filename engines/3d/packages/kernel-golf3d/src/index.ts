// golf3d（迷你高尔夫 · Mini Golf 3D）纯逻辑内核：
// 2D 俯视迷你高尔夫物理（滚动摩擦 + 风 + 坡道 / 沙坑 / 水池 / 加速带 + 弹力柱 + 移动光墙 + 旋转风车 + 洞口捕获），
// 18 洞三世界关卡（花园 / 海岛 / 太空，每洞 2–4 标准杆）、三模式（18 洞巡回 / 每日一洞 / 一杆挑战 9 洞）、
// 真实物理轨迹预览（aimPreview）与自动提示 / 托管求解（suggestShot）。
// 零时钟 / 零随机：时间由 app 以 rAF dt 注入，机关只在滚球时按物理时间运动（瞄准时冻结，保证公平与确定）。

import { PI, TAU, dAtan2, dCos, dSin } from '@games3d/math3d';
import { HOLE_LAYOUTS, type Boost, type Circle, type GolfHoleSpec, type GolfHoleLayout, type GolfShot, type GolfWorld, type Mover, type Rect, type Vec2, type Windmill } from './holes.js';
import { HOLE_SOLUTIONS } from './solutions.js';

export * from './holes.js';

export const BALL_R = 0.055;
export const HOLE_RADIUS = 0.115;
export const MAX_SHOT_SPEED = 7.2;
export const ROLL_DECEL = 1.15;
export const ROLL_DRAG = 0.42;
export const SAND_DECEL = 6.0;
export const SAND_DRAG = 2.4;
export const STOP_SPEED = 0.055;
export const SAND_STOP_SPEED = 0.16;
export const SUB_DT = 1 / 240;
export const WALL_REST = 0.86;
export const MAX_SHOT_TIME = 25;
export const MAX_EXTRA_STROKES = 4;
export const MIN_POWER = 0.08;

export const GOLF_MODES = ['tour', 'daily', 'ace'] as const;
export type GolfMode = (typeof GOLF_MODES)[number];
export type GolfPhase = 'aiming' | 'rolling' | 'holed' | 'ended';

export interface BallState {
  x: number;
  z: number;
  vx: number;
  vz: number;
}

export interface HoleResult {
  holeId: string;
  index: number;
  world: GolfWorld;
  strokes: number;
  par: number;
  toPar: number;
  score: number;
  holed: boolean;
  ace: boolean;
  pickedUp: boolean;
}

export type GolfEvent =
  | { type: 'shot'; angle: number; power: number }
  | { type: 'wall'; x: number; z: number; speed: number }
  | { type: 'bumper'; x: number; z: number }
  | { type: 'windmill'; x: number; z: number }
  | { type: 'mover'; x: number; z: number }
  | { type: 'sand' }
  | { type: 'water'; x: number; z: number }
  | { type: 'boost' }
  | { type: 'cup'; x: number; z: number; ace: boolean }
  | { type: 'stopped'; x: number; z: number }
  | { type: 'holed'; holeId: string; strokes: number; par: number; score: number; holed: boolean; ace: boolean; pickedUp: boolean }
  | { type: 'advance'; holeIndex: number; holeId: string }
  | { type: 'done'; result: GolfResult };

export interface GolfResult {
  mode: GolfMode;
  won: boolean;
  completed: boolean;
  quit: boolean;
  reason: 'complete' | 'ace-run' | 'quit';
  stars: 0 | 1 | 2 | 3;
  score: number;
  totalStrokes: number;
  par: number;
  toPar: number;
  holesPlayed: number;
  holesTotal: number;
  aces: number;
  birdies: number;
  bestAceStreak: number;
  dateKey: string;
  holeResults: HoleResult[];
}

export interface GolfState {
  mode: GolfMode;
  holes: string[];
  holeIndex: number;
  hole: GolfHoleSpec;
  ball: BallState;
  aimAngle: number;
  power: number;
  strokes: number;
  totalStrokes: number;
  penalties: number;
  holeResults: HoleResult[];
  score: number;
  parPlayed: number;
  aces: number;
  birdies: number;
  aceStreak: number;
  bestAceStreak: number;
  time: number;
  phase: GolfPhase;
  holeDone: HoleResult | null;
  result: GolfResult | null;
  dateKey: string;
  shotStart: Vec2;
  events: GolfEvent[];
  inSand: boolean;
  acc: number;
  shotsFired: number;
  lastShot: GolfShot | null;
  pickedUpCurrent: boolean;
  boostAnnounced: boolean;
  shotTime: number;
}

export interface ShotPreview {
  angle: number;
  power: number;
  path: Vec2[];
  holed: boolean;
  water: boolean;
  restAt: Vec2;
  restDist: number;
  bounces: number;
  time: number;
  holedInOne: boolean;
}

export interface ShotSuggestion {
  angle: number;
  power: number;
  predictedHoled: boolean;
  restDist: number;
  candidates: number;
}

// ---------------------------------------------------------------------------- 工具

export function dirFromAngle(angle: number): Vec2 {
  return { x: dSin(angle), z: -dCos(angle) };
}

export function angleBetween(from: Vec2, to: Vec2): number {
  return dAtan2(to.x - from.x, -(to.z - from.z));
}

export function inRect(x: number, z: number, rc: Rect): boolean {
  return Math.abs(x - rc.x) <= rc.w / 2 && Math.abs(z - rc.z) <= rc.d / 2;
}

export function holeMaxStrokes(hole: GolfHoleSpec): number {
  return hole.par + MAX_EXTRA_STROKES;
}

export function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function dailyHoleIndex(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i += 1) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const n = HOLE_LAYOUTS.length;
  return ((h >>> 0) % n + n) % n;
}

export const HOLES: readonly GolfHoleSpec[] = HOLE_LAYOUTS.map((layout: GolfHoleLayout) => ({
  ...layout,
  solution: HOLE_SOLUTIONS[layout.id] ?? [],
}));

const HOLE_MAP = new Map<string, GolfHoleSpec>(HOLES.map((h) => [h.id, h]));

export function getHole(id: string): GolfHoleSpec {
  const h = HOLE_MAP.get(id);
  if (!h) throw new RangeError(`unknown golf hole: ${id}`);
  return h;
}

/** 一杆挑战 9 洞：三世界交替的 9 个可一杆进洞球道。 */
export const ACE_HOLE_IDS: readonly string[] = [
  'garden-1', 'garden-2', 'garden-4',
  'island-1', 'island-3', 'island-4',
  'space-1', 'space-2', 'space-3',
];

export const WORLD_PAR: Record<GolfWorld, number> = HOLES.reduce(
  (acc, h) => {
    acc[h.world] += h.par;
    return acc;
  },
  { garden: 0, island: 0, space: 0 } as Record<GolfWorld, number>,
);

export const COURSE_PAR = HOLES.reduce((a, h) => a + h.par, 0);

export function holesForMode(mode: GolfMode, dateKey: string): string[] {
  if (mode === 'tour') return HOLES.map((h) => h.id);
  if (mode === 'ace') return [...ACE_HOLE_IDS];
  return [HOLES[dailyHoleIndex(dateKey)]!.id];
}

// ---------------------------------------------------------------------------- 状态

export function createGolfState(mode: GolfMode, opts?: { dateKey?: string; holes?: string[] }): GolfState {
  const dateKey = opts?.dateKey ?? '2026-01-01';
  const wanted = opts?.holes && opts.holes.length > 0 ? [...opts.holes] : holesForMode(mode, dateKey);
  for (const id of wanted) getHole(id);
  const first = getHole(wanted[0]!);
  const state: GolfState = {
    mode,
    holes: wanted,
    holeIndex: 0,
    hole: first,
    ball: { x: first.tee.x, z: first.tee.z, vx: 0, vz: 0 },
    aimAngle: 0,
    power: 0.55,
    strokes: 0,
    totalStrokes: 0,
    penalties: 0,
    holeResults: [],
    score: 0,
    parPlayed: 0,
    aces: 0,
    birdies: 0,
    aceStreak: 0,
    bestAceStreak: 0,
    time: 0,
    phase: 'aiming',
    holeDone: null,
    result: null,
    dateKey,
    shotStart: { x: first.tee.x, z: first.tee.z },
    events: [],
    inSand: false,
    acc: 0,
    shotsFired: 0,
    lastShot: null,
    pickedUpCurrent: false,
    boostAnnounced: false,
    shotTime: 0,
  };
  beginHole(state, 0);
  return state;
}

function beginHole(state: GolfState, index: number): void {
  const hole = getHole(state.holes[index]!);
  state.holeIndex = index;
  state.hole = hole;
  state.ball = { x: hole.tee.x, z: hole.tee.z, vx: 0, vz: 0 };
  state.aimAngle = angleBetween(hole.tee, hole.hole);
  state.power = 0.55;
  state.strokes = 0;
  state.time = 0;
  state.phase = 'aiming';
  state.holeDone = null;
  state.inSand = false;
  state.acc = 0;
  state.shotStart = { x: hole.tee.x, z: hole.tee.z };
  state.pickedUpCurrent = false;
  state.boostAnnounced = false;
  state.shotTime = 0;
}

export function drainGolfEvents(state: GolfState): GolfEvent[] {
  const out = state.events;
  state.events = [];
  return out;
}

/** 进入下一洞（仅在当前洞已进洞 / 已放弃、phase==='holed' 时有效）。 */
export function advanceGolf(state: GolfState): GolfState {
  if (state.phase !== 'holed') return state;
  const next = state.holeIndex + 1;
  if (next >= state.holes.length) {
    finishState(state, state.mode === 'ace' ? 'ace-run' : 'complete');
    return state;
  }
  beginHole(state, next);
  state.events.push({ type: 'advance', holeIndex: next, holeId: state.hole.id });
  return state;
}

export function shootGolf(state: GolfState, angle?: number, power?: number): GolfState {
  if (state.phase !== 'aiming') return state;
  const a = typeof angle === 'number' && Number.isFinite(angle) ? angle : state.aimAngle;
  const rawP = typeof power === 'number' && Number.isFinite(power) ? power : state.power;
  const p = Math.max(MIN_POWER, Math.min(1, rawP));
  state.aimAngle = a;
  state.power = p;
  state.strokes += 1;
  state.totalStrokes += 1;
  state.shotsFired += 1;
  state.shotStart = { x: state.ball.x, z: state.ball.z };
  const dir = dirFromAngle(a);
  state.ball.vx = dir.x * p * MAX_SHOT_SPEED;
  state.ball.vz = dir.z * p * MAX_SHOT_SPEED;
  state.phase = 'rolling';
  state.acc = 0;
  state.inSand = false;
  state.pickedUpCurrent = false;
  state.boostAnnounced = false;
  state.shotTime = 0;
  state.lastShot = { angle: a, power: p };
  state.events.push({ type: 'shot', angle: a, power: p });
  return state;
}

export function stepGolf(state: GolfState, dtSeconds: number): GolfState {
  if (state.phase !== 'rolling') return state;
  const dt = Number.isFinite(dtSeconds) ? Math.max(0, Math.min(dtSeconds, 0.05)) : 0;
  state.acc += dt;
  let guard = 0;
  while (state.phase === 'rolling' && state.acc >= SUB_DT && guard < 64) {
    state.acc -= SUB_DT;
    guard += 1;
    physicsSubStep(state);
  }
  if (state.phase !== 'rolling') state.acc = 0;
  return state;
}

export function finishGolf(state: GolfState): GolfState {
  if (state.phase === 'ended') return state;
  finishState(state, 'quit');
  return state;
}

export function golfSummary(state: GolfState) {
  const h = state.hole;
  return {
    phase: state.phase,
    mode: state.mode,
    holeIndex: state.holeIndex,
    holeNumber: state.holeIndex + 1,
    holesTotal: state.holes.length,
    holesCompleted: state.holeResults.length,
    holeId: h.id,
    holeName: h.name,
    holeNameEn: h.nameEn,
    world: h.world,
    par: h.par,
    strokes: state.strokes,
    maxStrokes: holeMaxStrokes(h),
    totalStrokes: state.totalStrokes,
    toPar: state.totalStrokes - state.parPlayed,
    score: state.score,
    aces: state.aces,
    birdies: state.birdies,
    aceStreak: state.aceStreak,
    ballX: state.ball.x,
    ballZ: state.ball.z,
    ballSpeed: Math.hypot(state.ball.vx, state.ball.vz),
    aimAngle: state.aimAngle,
    power: state.power,
    time: state.time,
    wind: h.wind,
    holeDone: state.holeDone,
    result: state.result,
    dateKey: state.dateKey,
    canShoot: state.phase === 'aiming' && state.strokes < holeMaxStrokes(h),
    pickedUp: state.pickedUpCurrent,
  };
}

export type GolfSummary = ReturnType<typeof golfSummary>;

// ---------------------------------------------------------------------------- 结算

function finishState(state: GolfState, reason: 'complete' | 'ace-run' | 'quit'): void {
  const results = state.holeResults.slice();
  const holesPlayed = results.length;
  const holesTotal = state.holes.length;
  const totalStrokes = results.reduce((a, r) => a + r.strokes, 0);
  const par = results.reduce((a, r) => a + r.par, 0);
  const toPar = totalStrokes - par;
  const quit = reason === 'quit';
  const allPlayed = holesPlayed === holesTotal;
  let won = false;
  let stars: 0 | 1 | 2 | 3 = 0;
  if (state.mode === 'tour') {
    won = reason === 'complete' && allPlayed;
    if (won) stars = toPar <= -5 ? 3 : toPar <= 1 ? 2 : 1;
  } else if (state.mode === 'daily') {
    const hr = results[0];
    won = !quit && !!hr && hr.holed;
    if (won && hr) stars = hr.strokes <= hr.par - 1 ? 3 : hr.strokes === hr.par ? 2 : 1;
  } else {
    won = !quit && state.aces >= 1;
    stars = quit ? 0 : state.aces >= 5 ? 3 : state.aces >= 3 ? 2 : state.aces >= 1 ? 1 : 0;
  }
  const result: GolfResult = {
    mode: state.mode,
    won,
    completed: reason !== 'quit' && allPlayed,
    quit,
    reason,
    stars,
    score: state.score,
    totalStrokes,
    par,
    toPar,
    holesPlayed,
    holesTotal,
    aces: state.aces,
    birdies: state.birdies,
    bestAceStreak: state.bestAceStreak,
    dateKey: state.dateKey,
    holeResults: results,
  };
  state.result = result;
  state.phase = 'ended';
  state.ball.vx = 0;
  state.ball.vz = 0;
  state.events.push({ type: 'done', result });
}

function completeHole(state: GolfState, holed: boolean, pickedUp: boolean): void {
  const h = state.hole;
  const par = h.par;
  const strokes = state.strokes;
  const ace = holed && strokes === 1;
  let score = 0;
  if (holed) {
    const diff = par - strokes;
    score = diff >= 2 ? 500 : diff === 1 ? 300 : diff === 0 ? 200 : diff === -1 ? 100 : 40;
    if (ace) score += 150;
  }
  const res: HoleResult = {
    holeId: h.id,
    index: state.holeIndex,
    world: h.world,
    strokes,
    par,
    toPar: strokes - par,
    score,
    holed,
    ace,
    pickedUp: !holed && pickedUp,
  };
  state.holeResults.push(res);
  state.score += score;
  state.parPlayed += par;
  if (ace) {
    state.aces += 1;
    state.aceStreak += 1;
    if (state.aceStreak > state.bestAceStreak) state.bestAceStreak = state.aceStreak;
  } else if (state.mode === 'ace') {
    state.aceStreak = 0;
  }
  if (holed && strokes <= par - 1) state.birdies += 1;
  state.holeDone = res;
  state.ball.vx = 0;
  state.ball.vz = 0;
  state.phase = 'holed';
  state.events.push({ type: 'holed', holeId: h.id, strokes, par, score, holed, ace, pickedUp: res.pickedUp });
  if (state.holeIndex >= state.holes.length - 1) finishState(state, state.mode === 'ace' ? 'ace-run' : 'complete');
}

// ---------------------------------------------------------------------------- 物理

function collideRect(b: BallState, rc: Rect, rest: number, blockVx = 0, blockVz = 0): { hit: boolean; vn: number } {
  const minX = rc.x - rc.w / 2;
  const maxX = rc.x + rc.w / 2;
  const minZ = rc.z - rc.d / 2;
  const maxZ = rc.z + rc.d / 2;
  const cx = Math.max(minX, Math.min(maxX, b.x));
  const cz = Math.max(minZ, Math.min(maxZ, b.z));
  const dx = b.x - cx;
  const dz = b.z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= BALL_R * BALL_R) return { hit: false, vn: 0 };
  let nx: number;
  let nz: number;
  let pen: number;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    nx = dx / d;
    nz = dz / d;
    pen = BALL_R - d;
  } else {
    const l = b.x - minX;
    const rr = maxX - b.x;
    const t = b.z - minZ;
    const bb = maxZ - b.z;
    const m = Math.min(l, rr, t, bb);
    if (m === l) {
      nx = -1;
      nz = 0;
      pen = l + BALL_R;
    } else if (m === rr) {
      nx = 1;
      nz = 0;
      pen = rr + BALL_R;
    } else if (m === t) {
      nx = 0;
      nz = -1;
      pen = t + BALL_R;
    } else {
      nx = 0;
      nz = 1;
      pen = bb + BALL_R;
    }
  }
  b.x += nx * pen;
  b.z += nz * pen;
  const rvx = b.vx - blockVx;
  const rvz = b.vz - blockVz;
  const vn = rvx * nx + rvz * nz;
  if (vn < 0) {
    const j = -(1 + rest) * vn;
    b.vx = rvx + j * nx + blockVx;
    b.vz = rvz + j * nz + blockVz;
    return { hit: true, vn: -vn };
  }
  return { hit: false, vn: 0 };
}

function collideCircle(b: BallState, c: Circle, rest: number, capSpeed: number): { hit: boolean; vn: number } {
  const dx = b.x - c.x;
  const dz = b.z - c.z;
  const minD = BALL_R + c.r;
  const d2 = dx * dx + dz * dz;
  if (d2 >= minD * minD) return { hit: false, vn: 0 };
  let d = Math.sqrt(d2);
  let nx: number;
  let nz: number;
  if (d < 1e-6) {
    nx = 0;
    nz = 1;
  } else {
    nx = dx / d;
    nz = dz / d;
  }
  b.x = c.x + nx * minD;
  b.z = c.z + nz * minD;
  const vn = b.vx * nx + b.vz * nz;
  if (vn < 0) {
    const j = -(1 + rest) * vn;
    b.vx += j * nx;
    b.vz += j * nz;
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > capSpeed) {
      const f = capSpeed / sp;
      b.vx *= f;
      b.vz *= f;
    }
    return { hit: true, vn: -vn };
  }
  return { hit: false, vn: 0 };
}

function moverAt(m: Mover, time: number): { x: number; z: number; vx: number; vz: number } {
  const w = TAU / m.period;
  const ph = w * time + m.phase;
  const off = m.amp * dSin(ph);
  const vel = m.amp * w * dCos(ph);
  return {
    x: m.x + (m.axis === 'x' ? off : 0),
    z: m.z + (m.axis === 'z' ? off : 0),
    vx: m.axis === 'x' ? vel : 0,
    vz: m.axis === 'z' ? vel : 0,
  };
}

function collideWindmill(state: GolfState, bm: Windmill): boolean {
  const b = state.ball;
  // 中心立柱
  const hub = collideCircle(b, { x: bm.x, z: bm.z, r: 0.17 }, 0.86, MAX_SHOT_SPEED * 1.02);
  let hit = hub.hit;
  const omega = (bm.dir * TAU) / bm.period;
  const base = bm.phase + omega * state.time;
  for (let j = 0; j < bm.blades; j += 1) {
    const ang = base + (j * TAU) / bm.blades;
    const dx = dCos(ang);
    const dz = dSin(ang);
    const rx = b.x - bm.x;
    const rz = b.z - bm.z;
    let t = rx * dx + rz * dz;
    t = Math.max(0, Math.min(bm.len, t));
    const cx = bm.x + dx * t;
    const cz = bm.z + dz * t;
    let nx = b.x - cx;
    let nz = b.z - cz;
    let dist = Math.hypot(nx, nz);
    const rad = BALL_R + bm.width / 2;
    if (dist >= rad) continue;
    if (dist < 1e-6) {
      nx = -dz;
      nz = dx;
      dist = 1;
    }
    nx /= dist;
    nz /= dist;
    b.x = cx + nx * rad;
    b.z = cz + nz * rad;
    const svx = omega * -(cz - bm.z);
    const svz = omega * (cx - bm.x);
    const rvx = b.vx - svx;
    const rvz = b.vz - svz;
    const vn = rvx * nx + rvz * nz;
    if (vn < 0) {
      const j = -(1 + 0.92) * vn;
      b.vx = rvx + j * nx + svx;
      b.vz = rvz + j * nz + svz;
      const sp = Math.hypot(b.vx, b.vz);
      if (sp > MAX_SHOT_SPEED * 1.05) {
        const f = (MAX_SHOT_SPEED * 1.05) / sp;
        b.vx *= f;
        b.vz *= f;
      }
      hit = true;
    }
  }
  return hit;
}

function physicsSubStep(state: GolfState): void {
  const h = state.hole;
  const b = state.ball;
  const dt = SUB_DT;
  state.time += dt;
  state.shotTime += dt;

  // ---- 1) 受力：风 / 坡道 / 加速带（坡道与风只作用于已滚动的球） ----
  const sp0 = Math.hypot(b.vx, b.vz);
  let ax = 0;
  let az = 0;
  if (sp0 > 0.18) {
    ax += h.wind.x;
    az += h.wind.z;
    for (const s of h.slopes) {
      if (inRect(b.x, b.z, s)) {
        ax += s.ax;
        az += s.az;
      }
    }
  }
  let inBoost = false;
  for (const bt of h.boosts as Boost[]) {
    if (inRect(b.x, b.z, bt)) {
      ax += bt.bx;
      az += bt.bz;
      inBoost = true;
    }
  }
  if (inBoost && !state.boostAnnounced) {
    state.boostAnnounced = true;
    state.events.push({ type: 'boost' });
  }
  let inSand = false;
  for (const sd of h.sands) {
    if (inRect(b.x, b.z, sd)) {
      inSand = true;
      break;
    }
  }
  if (inSand && !state.inSand) state.events.push({ type: 'sand' });
  state.inSand = inSand;
  b.vx += ax * dt;
  b.vz += az * dt;

  const decel = inSand ? SAND_DECEL : ROLL_DECEL;
  const drag = inSand ? SAND_DRAG : ROLL_DRAG;
  const sp1 = Math.hypot(b.vx, b.vz);
  if (sp1 > 0) {
    const factor = Math.max(0, 1 - (decel / Math.max(sp1, 0.25) + drag) * dt);
    b.vx *= factor;
    b.vz *= factor;
  }

  // ---- 2) 推进 ----
  b.x += b.vx * dt;
  b.z += b.vz * dt;

  // ---- 3) 碰撞：四周围栏 ----
  const hw = h.width / 2 - BALL_R;
  const hh = h.height / 2 - BALL_R;
  if (b.x < -hw) {
    b.x = -hw;
    if (b.vx < 0) {
      const imp = -b.vx;
      b.vx = -b.vx * WALL_REST;
      if (imp > 0.35) state.events.push({ type: 'wall', x: b.x, z: b.z, speed: imp });
    }
  } else if (b.x > hw) {
    b.x = hw;
    if (b.vx > 0) {
      const imp = b.vx;
      b.vx = -b.vx * WALL_REST;
      if (imp > 0.35) state.events.push({ type: 'wall', x: b.x, z: b.z, speed: imp });
    }
  }
  if (b.z < -hh) {
    b.z = -hh;
    if (b.vz < 0) {
      const imp = -b.vz;
      b.vz = -b.vz * WALL_REST;
      if (imp > 0.35) state.events.push({ type: 'wall', x: b.x, z: b.z, speed: imp });
    }
  } else if (b.z > hh) {
    b.z = hh;
    if (b.vz > 0) {
      const imp = b.vz;
      b.vz = -b.vz * WALL_REST;
      if (imp > 0.35) state.events.push({ type: 'wall', x: b.x, z: b.z, speed: imp });
    }
  }

  // ---- 4) 碰撞：内部围栏 ----
  for (const w of h.walls) {
    const res = collideRect(b, w, WALL_REST);
    if (res.hit && res.vn > 0.35) state.events.push({ type: 'wall', x: w.x, z: w.z, speed: res.vn });
  }

  // ---- 5) 碰撞：移动光墙 ----
  for (const m of h.movers) {
    const cur = moverAt(m, state.time);
    const res = collideRect(b, { x: cur.x, z: cur.z, w: m.w, d: m.d }, 0.88, cur.vx, cur.vz);
    if (res.hit) state.events.push({ type: 'mover', x: cur.x, z: cur.z });
  }

  // ---- 6) 碰撞：风车叶片 + 中心立柱 ----
  for (const wm of h.windmills) {
    if (collideWindmill(state, wm)) state.events.push({ type: 'windmill', x: wm.x, z: wm.z });
  }

  // ---- 7) 碰撞：弹力柱 ----
  for (const bm of h.bumpers) {
    const res = collideCircle(b, bm, 1.12, MAX_SHOT_SPEED * 1.02);
    if (res.hit) state.events.push({ type: 'bumper', x: bm.x, z: bm.z });
  }

  // ---- 8) 洞口捕获 / 慢球磁吸 ----
  const hdx = h.hole.x - b.x;
  const hdz = h.hole.z - b.z;
  const hd = Math.hypot(hdx, hdz);
  const hr = h.holeRadius;
  const spNow = Math.hypot(b.vx, b.vz);
  if (hd < hr * 0.8) {
    state.events.push({ type: 'cup', x: h.hole.x, z: h.hole.z, ace: state.strokes === 1 });
    completeHole(state, true, false);
    return;
  }
  if (hd > 0 && hd < hr * 1.3 && spNow < 2.5) {
    b.vx += (hdx / hd) * 10 * dt;
    b.vz += (hdz / hd) * 10 * dt;
  }

  // ---- 9) 水池 ----
  for (const wt of h.waters) {
    if (!inRect(b.x, b.z, wt)) continue;
    state.events.push({ type: 'water', x: wt.x, z: wt.z });
    if (state.mode === 'ace') {
      completeHole(state, false, false);
      return;
    }
    state.strokes = Math.min(holeMaxStrokes(h), state.strokes + 1);
    state.totalStrokes += 1;
    state.penalties += 1;
    b.x = state.shotStart.x;
    b.z = state.shotStart.z;
    b.vx = 0;
    b.vz = 0;
    if (state.strokes >= holeMaxStrokes(h)) {
      state.pickedUpCurrent = true;
      completeHole(state, false, true);
      return;
    }
    state.phase = 'aiming';
    state.acc = 0;
    state.inSand = false;
    return;
  }

  // ---- 10) 停止 / 超时 ----
  const sp2 = Math.hypot(b.vx, b.vz);
  const stopAt = inSand ? SAND_STOP_SPEED : STOP_SPEED;
  if (sp2 < stopAt || state.shotTime > MAX_SHOT_TIME) {
    b.vx = 0;
    b.vz = 0;
    state.events.push({ type: 'stopped', x: b.x, z: b.z });
    if (state.mode === 'ace') {
      completeHole(state, false, false);
      return;
    }
    if (state.strokes >= holeMaxStrokes(h)) {
      state.pickedUpCurrent = true;
      completeHole(state, false, true);
      return;
    }
    state.phase = 'aiming';
    state.inSand = false;
    state.acc = 0;
  }
}

// ---------------------------------------------------------------------------- 预览与求解

function cloneForShot(state: GolfState, angle: number, power: number): GolfState {
  return {
    ...state,
    ball: { x: state.ball.x, z: state.ball.z, vx: 0, vz: 0 },
    holeResults: state.holeResults.slice(),
    events: [],
    holeDone: null,
    result: null,
    phase: 'rolling',
    strokes: state.strokes + 1,
    totalStrokes: state.totalStrokes + 1,
    acc: 0,
    inSand: false,
    boostAnnounced: false,
    shotTime: 0,
    pickedUpCurrent: false,
    lastShot: { angle, power },
  };
}

function simulateShot(state: GolfState, angle: number, power: number, opts?: { collectPath?: boolean; maxTime?: number }): { sim: GolfState; path: Vec2[]; bounces: number; holed: boolean; water: boolean; wallHits: number } {
  const collect = opts?.collectPath === true;
  const p = Math.max(MIN_POWER, Math.min(1, power));
  const sim = cloneForShot(state, angle, p);
  const dir = dirFromAngle(angle);
  sim.ball.vx = dir.x * p * MAX_SHOT_SPEED;
  sim.ball.vz = dir.z * p * MAX_SHOT_SPEED;
  sim.events.push({ type: 'shot', angle, power: p });
  const path: Vec2[] = collect ? [{ x: sim.ball.x, z: sim.ball.z }] : [];
  const maxTime = opts?.maxTime ?? 8;
  let bounces = 0;
  let wallHits = 0;
  let steps = 0;
  let lastX = sim.ball.x;
  let lastZ = sim.ball.z;
  const tEnd = state.time + maxTime;
  while (sim.phase === 'rolling' && sim.time < tEnd && steps < 2400) {
    steps += 1;
    physicsSubStep(sim);
    if (collect && steps % 4 === 0) {
      const dx = sim.ball.x - lastX;
      const dz = sim.ball.z - lastZ;
      if (dx * dx + dz * dz > 0.0009) {
        path.push({ x: sim.ball.x, z: sim.ball.z });
        lastX = sim.ball.x;
        lastZ = sim.ball.z;
      }
    }
    if (sim.phase !== 'rolling') break;
  }
  for (const e of sim.events) {
    if (e.type === 'wall' || e.type === 'mover' || e.type === 'bumper' || e.type === 'windmill') bounces += 1;
    if (e.type === 'wall' || e.type === 'mover') wallHits += 1;
  }
  if (collect && path.length < 600) path.push({ x: sim.ball.x, z: sim.ball.z });
  const holed = sim.holeDone?.holed === true;
  const water = sim.events.some((e) => e.type === 'water');
  return { sim, path, bounces, holed, water, wallHits };
}

/** 真实物理预测：从当前瞄准角 / 力度模拟一杆，返回轨迹折线、是否进洞 / 落水 / 停点。 */
export function previewShotGolf(state: GolfState, angle?: number, power?: number): ShotPreview {
  const a = typeof angle === 'number' && Number.isFinite(angle) ? angle : state.aimAngle;
  const rawP = typeof power === 'number' && Number.isFinite(power) ? power : state.power;
  const p = Math.max(MIN_POWER, Math.min(1, rawP));
  const { sim, path, bounces, holed, water } = simulateShot(state, a, p, { collectPath: true, maxTime: 9 });
  const restAt = { x: sim.ball.x, z: sim.ball.z };
  const restDist = Math.hypot(sim.hole.hole.x - restAt.x, sim.hole.hole.z - restAt.z);
  return {
    angle: a,
    power: p,
    path,
    holed,
    water,
    restAt,
    restDist,
    bounces,
    time: sim.time,
    holedInOne: holed && state.strokes === 0,
  };
}

/** 给出恰好滚到距离 d 的力度估算（自由滚动模型，用于候选采样）。 */
export function powerForDistance(d: number): number {
  const target = Math.max(0.1, d);
  let lo = MIN_POWER;
  let hi = 1;
  for (let i = 0; i < 18; i += 1) {
    const mid = (lo + hi) / 2;
    const v0 = mid * MAX_SHOT_SPEED;
    const dist = v0 / ROLL_DRAG - (ROLL_DECEL / (ROLL_DRAG * ROLL_DRAG)) * Math.log(1 + (ROLL_DRAG * v0) / ROLL_DECEL);
    if (dist < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const SOLVE_OFFSETS = [0, 0.035, -0.035, 0.08, -0.08, 0.14, -0.14, 0.24, -0.24, 0.38, -0.38, 0.58, -0.58, 0.9, -0.9, 1.35, -1.35, PI];

/** 提示 / 托管求解：发球台且存在参考解法时直接返回解法首杆；否则真实物理采样搜索最佳一杆。 */
export function suggestShot(state: GolfState): ShotSuggestion | null {
  if (state.phase !== 'aiming') return null;
  const h = state.hole;
  if (state.strokes === 0 && state.time === 0 && h.solution.length > 0) {
    const s = h.solution[0]!;
    const { holed, sim } = simulateShot(state, s.angle, s.power, { collectPath: false, maxTime: 9 });
    const restDist = Math.hypot(h.hole.x - sim.ball.x, h.hole.z - sim.ball.z);
    return { angle: s.angle, power: s.power, predictedHoled: holed, restDist, candidates: 1 };
  }
  const b = state.ball;
  const dist = Math.hypot(h.hole.x - b.x, h.hole.z - b.z);
  const a0 = angleBetween(b, h.hole);
  const pEst = powerForDistance(dist);
  const rawPowers = [pEst - 0.12, pEst - 0.06, pEst, pEst + 0.06, pEst + 0.12, 0.35, 0.5, 0.68, 0.85, 1.0];
  const powers: number[] = [];
  for (const p of rawPowers) {
    const c = Math.round(Math.max(0.15, Math.min(1, p)) * 100) / 100;
    if (!powers.includes(c)) powers.push(c);
  }
  let best: ShotSuggestion | null = null;
  let bestScore = -Infinity;
  let count = 0;
  for (const off of SOLVE_OFFSETS) {
    const angle = a0 + off;
    for (const power of powers) {
      count += 1;
      const { sim, holed, water, wallHits } = simulateShot(state, angle, power, { collectPath: false, maxTime: 8 });
      const restDist = Math.hypot(h.hole.x - sim.ball.x, h.hole.z - sim.ball.z);
      let sc: number;
      if (holed) sc = 1_000_000 - power * 400 - Math.abs(off) * 800;
      else if (water) sc = -100_000 - restDist;
      else sc = -restDist - Math.abs(off) * 0.05 - wallHits * 0.02 + (restDist < 0.5 ? 2 : 0);
      if (sc > bestScore) {
        bestScore = sc;
        best = { angle, power, predictedHoled: holed, restDist, candidates: count };
      }
    }
  }
  if (best) best.candidates = count;
  return best;
}