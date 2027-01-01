// kart-lap 比赛内核：街机卡丁车运动学 + 漂移蓄力小喷 + 加速带 + 3 名确定性 AI 对手 + 三模式（计时赛 / 杯赛 / 每日赛道）。
// 零时钟 / 零随机：所有时间由 app 以 dt 注入，逻辑只用固定子步长与确定性三角函数，同一输入必得同一结果。

import { dAtan2, dCos, dSin, reduceAngle } from '@games3d/math3d';
import {
  KART_TRACKS,
  TRACK_MAP,
  TRACKS,
  getTrack,
  maxCurvatureAhead,
  sampleTrack,
  type BoostPad,
  type KartTrackId,
  type TrackLayout,
} from './tracks.js';

export const KART_MODES = ['time', 'cup', 'daily'] as const;
export type KartMode = (typeof KART_MODES)[number];

export type RacePhase = 'countdown' | 'racing' | 'finished';

export const SUB_DT = 1 / 120;
export const COUNTDOWN_SEC = 3.0;
export const BASE_MAX_SPEED = 19.6;
export const BOOST_MAX_FACTOR = 1.42;
export const KART_RADIUS = 0.78;
export const DEFAULT_LAPS = 3;
export const CUP_POINTS = [10, 6, 4, 2] as const;

export interface Vec2 {
  x: number;
  z: number;
}

export interface KartInput {
  steer: number;
  throttle: number;
  brake: number;
  drift: boolean;
}

export const NEUTRAL_INPUT: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false };

export interface KartState {
  id: number;
  name: string;
  nameEn: string;
  color: string;
  isPlayer: boolean;
  skill: number;
  gridSlot: number;
  lane: number;
  wanderPhase: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steer: number;
  input: KartInput;
  drifting: boolean;
  driftDir: -1 | 0 | 1;
  driftCharge: number;
  boost: number;
  boostLevel: 0 | 1 | 2;
  padCooldown: number;
  wallCooldown: number;
  idx: number;
  s: number;
  dist: number;
  lateral: number;
  lapTimes: number[];
  lapStart: number;
  finished: boolean;
  finishTime: number;
  finishOrder: number;
  position: number;
  topSpeed: number;
  boosts: number;
  driftBoosts: number;
  wallHits: number;
  bumpCooldown: number;
}

export type RaceEvent =
  | { type: 'go' }
  | { type: 'boost'; kartId: number; level: 1 | 2; x: number; z: number }
  | { type: 'drift-start'; kartId: number }
  | { type: 'drift-boost'; kartId: number; level: 1 | 2 }
  | { type: 'wall'; kartId: number; x: number; z: number; speed: number }
  | { type: 'bump'; kartId: number; otherId: number; x: number; z: number }
  | { type: 'lap'; kartId: number; lap: number; lapTime: number }
  | { type: 'finish'; kartId: number; time: number; position: number }
  | { type: 'race-done'; result: RaceResult }
  | { type: 'cup-advance'; raceIndex: number; trackId: KartTrackId };

export interface RaceResult {
  mode: KartMode;
  trackId: KartTrackId;
  trackName: string;
  trackNameEn: string;
  won: boolean;
  position: number;
  totalKarts: number;
  laps: number;
  totalTime: number;
  bestLap: number;
  lapTimes: number[];
  score: number;
  stars: 0 | 1 | 2 | 3;
  topSpeed: number;
  boosts: number;
  driftBoosts: number;
  wallHits: number;
  quit: boolean;
  reason: 'finish' | 'quit';
  cupRound?: number;
  cupPoints?: number[];
  cupTotal?: number;
  cupDone?: boolean;
  cupRaces?: RaceResult[];
  dateKey?: string;
}

export interface RaceState {
  mode: KartMode;
  trackId: KartTrackId;
  track: TrackLayout;
  laps: number;
  phase: RacePhase;
  countdown: number;
  time: number;
  acc: number;
  karts: KartState[];
  playerIdx: number;
  finishCounter: number;
  events: RaceEvent[];
  result: RaceResult | null;
  dateKey: string;
  // 杯赛上下文
  raceIndex: number;
  tracks: KartTrackId[];
  cupPoints: number[];
  cupRaces: RaceResult[];
  seed: number;
}

export interface RaceOptions {
  mode: KartMode;
  trackId?: KartTrackId;
  laps?: number;
  dateKey?: string;
  rivals?: number;
  playerSlot?: number;
}

const RIVALS = [
  { name: '蓝鲨', nameEn: 'Bolt', color: '#3aa0ff', skill: 0.975 },
  { name: '柠檬', nameEn: 'Lemon', color: '#ffd23f', skill: 0.95 },
  { name: '薄荷', nameEn: 'Mint', color: '#35d39a', skill: 0.925 },
  { name: '赤焰', nameEn: 'Blaze', color: '#ff7a3d', skill: 0.905 },
] as const;

export const PLAYER_COLOR = '#ff5a4e';

// ---------------------------------------------------------------------------- 小工具

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function mod(v: number, m: number): number {
  const r = v % m;
  return r < 0 ? r + m : r;
}

function wrapDelta(d: number, len: number): number {
  let r = d % len;
  if (r > len / 2) r -= len;
  else if (r < -len / 2) r += len;
  return r;
}

export function fnv1a(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function dailyTrackId(dateKey: string): KartTrackId {
  return KART_TRACKS[fnv1a(`kart-lap:${dateKey}`) % KART_TRACKS.length]!;
}

export function dailyLaps(dateKey: string): number {
  return 3;
}

export function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '--:--.--';
  const total = Math.round(sec * 100);
  const cs = total % 100;
  const s = Math.floor(total / 100) % 60;
  const m = Math.floor(total / 6000);
  return `${m}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------- 建赛

function makeKart(
  track: TrackLayout,
  id: number,
  name: string,
  nameEn: string,
  color: string,
  isPlayer: boolean,
  skill: number,
  gridSlot: number,
  wanderPhase: number,
): KartState {
  const back = 5.0 + gridSlot * 3.6;
  const lateral = gridSlot % 2 === 0 ? 1.25 : -1.25;
  const s = mod(-back, track.length);
  const p = sampleTrack(track, s, lateral);
  const k: KartState = {
    id,
    name,
    nameEn,
    color,
    isPlayer,
    skill,
    gridSlot,
    lane: gridSlot % 2 === 0 ? 0.7 : -0.7,
    wanderPhase,
    x: p.x,
    z: p.z,
    yaw: dAtan2(p.tx, -p.tz),
    speed: 0,
    steer: 0,
    input: { ...NEUTRAL_INPUT },
    drifting: false,
    driftDir: 0,
    driftCharge: 0,
    boost: 0,
    boostLevel: 0,
    padCooldown: 0,
    wallCooldown: 0,
    idx: Math.floor(s / track.spacing) % track.samples.length,
    s,
    dist: -back,
    lateral,
    lapTimes: [],
    lapStart: 0,
    finished: false,
    finishTime: 0,
    finishOrder: -1,
    position: gridSlot + 1,
    topSpeed: 0,
    boosts: 0,
    driftBoosts: 0,
    wallHits: 0,
    bumpCooldown: 0,
  };
  return k;
}

function buildRace(opts: RaceOptions, cup?: { raceIndex: number; tracks: KartTrackId[]; cupPoints: number[]; cupRaces: RaceResult[] }, seed = 0): RaceState {
  const mode = opts.mode;
  const dateKey = opts.dateKey ?? '2026-01-01';
  let trackId: KartTrackId;
  if (mode === 'cup' && cup) trackId = cup.tracks[cup.raceIndex]!;
  else if (mode === 'daily') trackId = opts.trackId ?? dailyTrackId(dateKey);
  else trackId = opts.trackId ?? 'coast';
  const track = getTrack(trackId);
  const laps = Math.max(1, Math.round(opts.laps ?? (mode === 'daily' ? dailyLaps(dateKey) : mode === 'cup' ? track.laps : DEFAULT_LAPS)));
  const rivalCount = mode === 'time' ? 0 : clamp(opts.rivals ?? 3, 0, RIVALS.length);
  const total = rivalCount + 1;
  const playerSlot = clamp(opts.playerSlot ?? (mode === 'time' ? 0 : mode === 'daily' ? 1 + (fnv1a(dateKey) % 2) : 2), 0, total - 1);

  // 决定每个发车位的角色：玩家占 playerSlot，其余按顺序填对手
  const karts: KartState[] = [];
  let rv = 0;
  for (let slot = 0; slot < total; slot += 1) {
    if (slot === playerSlot) {
      karts.push(makeKart(track, 0, '你', 'You', PLAYER_COLOR, true, 1.0, slot, 0));
    } else {
      const r = RIVALS[rv % RIVALS.length]!;
      // 每日赛按 seed 微调对手顺序，杯赛固定
      const skill = clamp(r.skill + (mode === 'daily' ? ((seed + rv * 7) % 5 - 2) * 0.01 : 0), 0.86, 1.02);
      karts.push(makeKart(track, rv + 1, r.name, r.nameEn, r.color, false, skill, slot, rv * 2.1 + (seed % 7) * 0.3));
      rv += 1;
    }
  }
  const state: RaceState = {
    mode,
    trackId,
    track,
    laps,
    phase: 'countdown',
    countdown: COUNTDOWN_SEC,
    time: 0,
    acc: 0,
    karts,
    playerIdx: karts.findIndex((k) => k.isPlayer),
    finishCounter: 0,
    events: [],
    result: null,
    dateKey,
    raceIndex: cup ? cup.raceIndex : 0,
    tracks: cup ? [...cup.tracks] : mode === 'cup' ? [...KART_TRACKS] : [trackId],
    cupPoints: cup ? [...cup.cupPoints] : karts.map(() => 0),
    cupRaces: cup ? [...cup.cupRaces] : [],
    seed,
  };
  return state;
}

export function createRace(opts: RaceOptions): RaceState {
  const seed = opts.mode === 'daily' && opts.dateKey ? fnv1a(opts.dateKey) % 9973 : 0;
  return buildRace(opts, undefined, seed);
}

export function createCup(dateKey = '2026-01-01'): RaceState {
  const tracks: KartTrackId[] = [...KART_TRACKS];
  return buildRace({ mode: 'cup', trackId: tracks[0]!, playerSlot: 2 }, { raceIndex: 0, tracks, cupPoints: [0, 0, 0, 0], cupRaces: [] }, fnv1a(dateKey) % 997);
}

/** 杯赛进入下一站（仅 phase==='finished' 且还有下一站时有效）；返回新的 RaceState。 */
export function advanceCup(state: RaceState): RaceState {
  if (state.mode !== 'cup' || state.phase !== 'finished' || state.result?.quit) return state;
  if (state.raceIndex >= state.tracks.length - 1) return state;
  const nextIndex = state.raceIndex + 1;
  const next = buildRace(
    { mode: 'cup', trackId: state.tracks[nextIndex]!, playerSlot: nextIndex === 1 ? 1 : 0, laps: getTrack(state.tracks[nextIndex]!).laps },
    { raceIndex: nextIndex, tracks: state.tracks, cupPoints: state.cupPoints, cupRaces: state.cupRaces },
    state.seed,
  );
  next.events.push({ type: 'cup-advance', raceIndex: nextIndex, trackId: next.trackId });
  return next;
}

export function drainRaceEvents(state: RaceState): RaceEvent[] {
  const out = state.events;
  state.events = [];
  return out;
}

export function setPlayerInput(state: RaceState, input: Partial<KartInput>): void {
  const k = state.karts[state.playerIdx];
  if (!k) return;
  const cur = k.input;
  cur.steer = clamp(Number.isFinite(input.steer as number) ? (input.steer as number) : 0, -1, 1);
  cur.throttle = clamp(Number.isFinite(input.throttle as number) ? (input.throttle as number) : 0, 0, 1);
  cur.brake = clamp(Number.isFinite(input.brake as number) ? (input.brake as number) : 0, 0, 1);
  cur.drift = input.drift === true;
}

// ---------------------------------------------------------------------------- 投影 / 物理

function projectKart(track: TrackLayout, k: KartState): void {
  const n = track.samples.length;
  let best = k.idx;
  let bestD = Infinity;
  for (let off = -10; off <= 10; off += 1) {
    const i = (((k.idx + off) % n) + n) % n;
    const p = track.samples[i]!;
    const dx = k.x - p.x;
    const dz = k.z - p.z;
    const d = dx * dx + dz * dz;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  k.idx = best;
  const p = track.samples[best]!;
  const dx = k.x - p.x;
  const dz = k.z - p.z;
  const along = dx * p.tx + dz * p.tz;
  const lat = dx * p.nx + dz * p.nz;
  let ns = best * track.spacing + along;
  ns = mod(ns, track.length);
  const ds = wrapDelta(ns - k.s, track.length);
  k.dist += ds;
  k.s = ns;
  k.lateral = lat;
}

function stepKart(state: RaceState, k: KartState, dt: number): void {
  const track = state.track;
  const inp = k.input;
  const prevLapFloor = Math.floor(k.dist / track.length);

  if (k.finished) {
    k.speed = Math.max(0, k.speed - 14 * dt);
    k.input = { ...NEUTRAL_INPUT };
  }

  // 转向平滑
  k.steer += (inp.steer - k.steer) * Math.min(1, dt * 14);

  // 漂移
  if (!k.drifting) {
    if (inp.drift && k.speed > 8.0 && !k.finished) {
      k.drifting = true;
      k.driftDir = Math.abs(k.steer) > 0.18 ? (k.steer > 0 ? 1 : -1) : 0;
      k.driftCharge = 0;
      if (k.isPlayer) state.events.push({ type: 'drift-start', kartId: k.id });
    }
  } else {
    if (k.driftDir === 0 && Math.abs(k.steer) > 0.28) k.driftDir = k.steer > 0 ? 1 : -1;
    if (!inp.drift || k.finished) {
      const charge = k.driftCharge;
      k.drifting = false;
      k.driftDir = 0;
      k.driftCharge = 0;
      if (charge >= 0.45 && !k.finished) {
        const level: 1 | 2 = charge >= 1.25 ? 2 : 1;
        k.boost = Math.max(k.boost, level === 2 ? 1.25 : 0.8);
        k.boostLevel = level;
        k.driftBoosts += 1;
        if (k.isPlayer) state.events.push({ type: 'drift-boost', kartId: k.id, level });
      }
    }
  }

  // 速度
  const boosting = k.boost > 0;
  const maxV = BASE_MAX_SPEED * k.skill * (boosting ? BOOST_MAX_FACTOR : 1);
  if (!k.finished) {
    if (inp.brake > 0.05) {
      k.speed = Math.max(0, k.speed - (16 + 18 * inp.brake) * dt);
    } else if (inp.throttle > 0.02) {
      const accel = (boosting ? 25 : 15.5 * (0.82 + 0.18 * k.skill)) * (0.45 + 0.55 * inp.throttle);
      if (k.speed < maxV) k.speed = Math.min(maxV, k.speed + accel * dt * (1.08 - 0.72 * (k.speed / maxV)));
    } else {
      k.speed = Math.max(0, k.speed - (1.6 + 0.12 * k.speed) * dt);
    }
    if (k.speed > maxV && !boosting) k.speed = Math.max(maxV, k.speed - 9 * dt);
    if (k.drifting) k.speed = Math.max(0, k.speed - 1.1 * dt);
    if (k.speed < 0.05 && inp.throttle <= 0.02) k.speed = 0;
  }

  if (k.boost > 0) {
    k.boost = Math.max(0, k.boost - dt);
    if (k.boost === 0) k.boostLevel = 0;
  }
  if (k.padCooldown > 0) k.padCooldown = Math.max(0, k.padCooldown - dt);
  if (k.wallCooldown > 0) k.wallCooldown = Math.max(0, k.wallCooldown - dt);
  if (k.bumpCooldown > 0) k.bumpCooldown = Math.max(0, k.bumpCooldown - dt);

  // 转向 / 漂移
  if (k.speed > 0.25 && !k.finished) {
    const speedLight = clamp(k.speed / 18, 0.0, 1.0);
    let turnRate = 2.35 * (0.5 + 0.5 * Math.min(1, k.speed / 10)) * (1 - 0.16 * speedLight);
    let eff = k.steer;
    if (k.drifting) {
      const dir = k.driftDir;
      eff = dir !== 0 ? clamp(dir * 0.74 + k.steer * 0.48, -1, 1) : k.steer;
      turnRate *= 1.42;
      k.driftCharge += dt * clamp(k.speed / 16, 0.55, 1.15) * (0.62 + 0.38 * Math.abs(k.steer));
    }
    k.yaw += eff * turnRate * dt;
  }

  // 位移
  const fx = dSin(k.yaw);
  const fz = -dCos(k.yaw);
  k.x += fx * k.speed * dt;
  k.z += fz * k.speed * dt;

  // 投影 + 护栏
  projectKart(track, k);
  const limit = track.halfWidth - 0.62;
  if (Math.abs(k.lateral) > limit) {
    const side = k.lateral > 0 ? 1 : -1;
    const p = track.samples[k.idx]!;
    const over = Math.abs(k.lateral) - limit;
    k.x -= p.nx * side * over;
    k.z -= p.nz * side * over;
    k.lateral = side * limit;
    // 车身略朝向赛道切线，撞墙掉速
    const tYaw = dAtan2(p.tx, -p.tz);
    const diff = reduceAngle(tYaw - k.yaw);
    k.yaw += diff * Math.min(1, dt * 7);
    if (k.wallCooldown <= 0 && k.speed > 3) {
      const impact = k.speed;
      k.speed *= 0.8;
      k.wallHits += 1;
      k.wallCooldown = 0.4;
      state.events.push({ type: 'wall', kartId: k.id, x: k.x, z: k.z, speed: impact });
    }
  }

  // 加速带
  if (!k.finished) {
    const s = k.s;
    for (const pad of track.boosts) {
      const ds = wrapDelta(s - pad.s, track.length);
      if (Math.abs(ds) <= pad.length / 2 + 0.25 && Math.abs(k.lateral - pad.lateral) <= pad.halfWidth + 0.25 && k.padCooldown <= 0) {
        k.boost = Math.max(k.boost, 1.15);
        k.boostLevel = 1;
        k.padCooldown = 1.0;
        k.boosts += 1;
        state.events.push({ type: 'boost', kartId: k.id, level: 1, x: k.x, z: k.z });
      }
    }
  }

  // 统计 / 圈数 / 完赛
  if (k.speed > k.topSpeed) k.topSpeed = k.speed;
  if (!k.finished) {
    const lapFloor = Math.floor(k.dist / track.length);
    if (lapFloor > prevLapFloor && lapFloor >= 1) {
      const lapTime = state.time - k.lapStart;
      k.lapTimes.push(lapTime);
      k.lapStart = state.time;
      state.events.push({ type: 'lap', kartId: k.id, lap: lapFloor, lapTime });
    }
    if (k.dist >= track.length * state.laps) {
      k.finished = true;
      k.finishTime = state.time;
      k.finishOrder = state.finishCounter;
      state.finishCounter += 1;
      k.finished = true;
    }
  }
}

function collideKarts(state: RaceState, dt: number): void {
  const ks = state.karts;
  const minD = KART_RADIUS * 1.75;
  for (let i = 0; i < ks.length; i += 1) {
    const a = ks[i]!;
    if (a.finished) continue;
    for (let j = i + 1; j < ks.length; j += 1) {
      const b = ks[j]!;
      if (b.finished) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= minD * minD || d2 < 1e-8) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const nz = dz / d;
      const pen = (minD - d) * 0.5;
      a.x -= nx * pen;
      a.z -= nz * pen;
      b.x += nx * pen;
      b.z += nz * pen;
      a.speed *= 1 - 0.3 * dt;
      b.speed *= 1 - 0.3 * dt;
      if (a.bumpCooldown <= 0 || b.bumpCooldown <= 0) {
        a.bumpCooldown = 0.35;
        b.bumpCooldown = 0.35;
        state.events.push({ type: 'bump', kartId: a.id, otherId: b.id, x: (a.x + b.x) * 0.5, z: (a.z + b.z) * 0.5 });
      }
    }
  }
}

// ---------------------------------------------------------------------------- AI / 自动驾驶

function padAhead(track: TrackLayout, k: KartState): BoostPad | null {
  for (const pad of track.boosts) {
    const ds = mod(pad.s - k.s, track.length);
    if (ds > 2.5 && ds < 13 && Math.abs(pad.lateral - k.lateral) < track.halfWidth - 1.2) return pad;
  }
  return null;
}

/** 确定性 AI 驾驶输入（也供托管 / 自动驾驶与单测使用）。 */
export function aiInputFor(state: RaceState, k: KartState, opts: { auto?: boolean } = {}): KartInput {
  const track = state.track;
  if (k.finished || state.phase !== 'racing') return { ...NEUTRAL_INPUT };
  const auto = opts.auto === true;
  const look = 6.2 + k.speed * 0.36;
  const pad = padAhead(track, k);
  const wander = auto ? 0 : dSin(k.dist * 0.028 + k.wanderPhase) * 0.85;
  const lane = pad ? pad.lateral : clamp(k.lane + wander, -(track.halfWidth - 1.25), track.halfWidth - 1.25);
  const target = sampleTrack(track, k.s + look, lane);
  const dx = target.x - k.x;
  const dz = target.z - k.z;
  const desired = dAtan2(dx, -dz);
  const diff = reduceAngle(desired - k.yaw);
  let steer = clamp(diff * 2.35, -1, 1);
  // 靠近护栏时向内修正
  if (Math.abs(k.lateral) > track.halfWidth - 1.0) {
    const inward = k.lateral > 0 ? -1 : 1;
    steer = clamp(steer + inward * 0.35, -1, 1);
  }

  const cAhead = maxCurvatureAhead(track, k.s, 1.5, 3.2 + k.speed * 0.62);
  const latAccel = auto ? 23 : 21;
  let vCorner = Math.sqrt(latAccel / Math.max(cAhead, 0.004));
  const skill = auto ? 1.0 : k.skill;
  let factor = 1;
  if (!auto && !k.isPlayer) {
    const player = state.karts[state.playerIdx];
    if (player) {
      const gap = player.dist - k.dist;
      if (gap > 16) factor *= 1.055;
      else if (gap < -22) factor *= 0.945;
    }
  }
  const vTarget = Math.min(BASE_MAX_SPEED * skill * factor, vCorner * (0.94 + 0.06 * skill) * factor);
  const throttle = k.speed < vTarget ? 1 : 0;
  const brake = k.speed > vTarget + 2.2 ? 1 : 0;

  // 弯道漂移蓄力：入弯按住，出弯松开
  let drift = k.drifting;
  if (!drift) {
    if (Math.abs(steer) > 0.56 && k.speed > 13.2 && cAhead > 0.012) drift = true;
  } else if (Math.abs(steer) < 0.24 || cAhead < 0.007) {
    drift = false;
  }
  // 自动驾驶更容易触发漂移拿小喷
  if (auto && !drift && Math.abs(steer) > 0.5 && k.speed > 13) drift = true;
  return { steer, throttle, brake, drift };
}

/** 给玩家用的托管输入（用于自动演示 / 冒烟 / 单测）。 */
export function autopilotInput(state: RaceState): KartInput {
  const k = state.karts[state.playerIdx];
  if (!k) return { ...NEUTRAL_INPUT };
  return aiInputFor(state, k, { auto: true });
}

// ---------------------------------------------------------------------------- 帧步进 / 结算

export function stepRace(state: RaceState, dtSeconds: number): RaceState {
  if (state.phase === 'finished') return state;
  const dt = Number.isFinite(dtSeconds) ? Math.max(0, Math.min(dtSeconds, 0.05)) : 0;
  if (state.phase === 'countdown') {
    state.countdown = Math.max(0, state.countdown - dt);
    if (state.countdown <= 0) {
      state.phase = 'racing';
      state.time = 0;
      state.acc = 0;
      for (const k of state.karts) k.lapStart = 0;
      state.events.push({ type: 'go' });
    }
    return state;
  }
  state.acc += dt;
  let guard = 0;
  while (state.acc >= SUB_DT && guard < 12 && state.phase === 'racing') {
    state.acc -= SUB_DT;
    guard += 1;
    substep(state, SUB_DT);
  }
  if (state.phase !== 'racing') state.acc = 0;
  return state;
}

function substep(state: RaceState, dt: number): void {
  state.time += dt;
  for (const k of state.karts) {
    if (!k.isPlayer) k.input = aiInputFor(state, k);
  }
  for (const k of state.karts) stepKart(state, k, dt);
  collideKarts(state, dt);
  const player = state.karts[state.playerIdx];
  if (player?.finished) finalizeRace(state);
}

export function finishRace(state: RaceState): RaceState {
  if (state.phase === 'finished') return state;
  finalizeRace(state, true);
  return state;
}

function computePositions(state: RaceState): void {
  const order = state.karts
    .map((k, i) => ({ k, i }))
    .sort((a, b) => {
      if (a.k.finished && b.k.finished) return a.k.finishOrder - b.k.finishOrder;
      if (a.k.finished) return -1;
      if (b.k.finished) return 1;
      return b.k.dist - a.k.dist;
    });
  order.forEach((o, idx) => {
    o.k.position = idx + 1;
  });
}

function finalizeRace(state: RaceState, quit = false): void {
  computePositions(state);
  const player = state.karts[state.playerIdx]!;
  const totalKarts = state.karts.length;
  const totalTime = quit ? state.time : player.finishTime || state.time;
  let bestLap = Infinity;
  for (const t of player.lapTimes) if (t < bestLap) bestLap = t;
  if (!Number.isFinite(bestLap)) bestLap = totalTime / Math.max(1, state.laps);
  const position = quit ? totalKarts : player.position;
  const allKarts = state.karts.map((k) => ({
    id: k.id,
    name: k.name,
    nameEn: k.nameEn,
    color: k.color,
    isPlayer: k.isPlayer,
    position: k.position,
    finished: k.finished,
    time: k.finished ? k.finishTime : 0,
    bestLap: k.lapTimes.length ? Math.min(...k.lapTimes) : 0,
  }));
  void allKarts;

  let stars: 0 | 1 | 2 | 3 = 0;
  let score = 0;
  if (!quit) {
    if (state.mode === 'time') {
      const [g, s, b] = state.track.starTimes;
      stars = totalTime <= g ? 3 : totalTime <= s ? 2 : totalTime <= b ? 1 : 0;
      score = Math.max(0, 5000 - Math.round(totalTime * 28)) + Math.max(0, 1200 - Math.round(bestLap * 30)) + player.boosts * 15 + player.driftBoosts * 25;
    } else if (state.mode === 'daily') {
      stars = position === 1 ? 3 : position === 2 ? 2 : position === 3 ? 1 : 0;
      const fin = [1500, 1000, 650, 350][position - 1] ?? 200;
      score = fin + Math.max(0, 900 - Math.round(totalTime * 7)) + player.driftBoosts * 40 + player.boosts * 20;
    } else {
      // 杯赛每站四名车手按名次计分（10 / 6 / 4 / 2），按车手 id 累计
      if (!quit) {
        for (const k of state.karts) {
          const p = CUP_POINTS[k.position - 1] ?? 1;
          state.cupPoints[k.id] = (state.cupPoints[k.id] ?? 0) + p;
        }
      }
      const pts = quit ? 0 : CUP_POINTS[position - 1] ?? 1;
      score = pts * 100 + Math.max(0, 900 - Math.round(totalTime * 6)) + player.driftBoosts * 30;
      stars = position === 1 ? 3 : position === 2 ? 2 : position === 3 ? 1 : 0;
    }
  }
  const result: RaceResult = {
    mode: state.mode,
    trackId: state.trackId,
    trackName: state.track.name,
    trackNameEn: state.track.nameEn,
    won: !quit && position === 1,
    position,
    totalKarts,
    laps: state.laps,
    totalTime,
    bestLap,
    lapTimes: [...player.lapTimes],
    score,
    stars,
    topSpeed: player.topSpeed,
    boosts: player.boosts,
    driftBoosts: player.driftBoosts,
    wallHits: player.wallHits,
    quit,
    reason: quit ? 'quit' : 'finish',
    dateKey: state.mode === 'daily' ? state.dateKey : undefined,
  };
  if (state.mode === 'cup') {
    result.cupRound = state.raceIndex;
    result.cupPoints = [...state.cupPoints];
    result.cupTotal = state.cupPoints[player.id] ?? 0;
    const rounds = [...state.cupRaces, result];
    const last = state.raceIndex >= state.tracks.length - 1;
    result.cupDone = last && !quit;
    if (result.cupDone) {
      const mine = result.cupTotal;
      const bestOther = Math.max(...state.cupPoints.map((p, i) => (i === player.id ? -1 : p)));
      const champion = mine >= bestOther;
      result.stars = quit ? 0 : mine >= 26 ? 3 : mine >= 18 ? 2 : mine >= 10 ? 1 : 0;
      if (champion && result.stars === 0 && mine > 0) result.stars = 1;
      result.won = champion;
      result.score = mine * 200 + rounds.reduce((a, r) => a + r.score, 0);
      result.cupRaces = rounds.map((r) => ({ ...r, cupRaces: undefined }));
    } else if (!quit) {
      state.cupRaces.push({ ...result });
    }
  }
  state.result = result;
  state.phase = 'finished';
  for (const k of state.karts) k.speed = 0;
  state.events.push({ type: 'finish', kartId: player.id, time: totalTime, position });
  state.events.push({ type: 'race-done', result });
}

/** 便捷：创建 + 自动托管跑完整场（单测 / 平衡回归用），返回终态与状态。 */
export function simulateAutopilot(state: RaceState, maxSeconds = 400): RaceState {
  let guard = 0;
  while (state.phase !== 'finished' && guard < maxSeconds * 30) {
    guard += 1;
    if (state.phase === 'racing') setPlayerInput(state, autopilotInput(state));
    stepRace(state, 1 / 30);
  }
  return state;
}

// ---------------------------------------------------------------------------- 摘要

export interface KartSummary {
  id: number;
  name: string;
  nameEn: string;
  color: string;
  isPlayer: boolean;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  position: number;
  lap: number;
  dist: number;
  drifting: boolean;
  driftCharge: number;
  boost: number;
  boostLevel: 0 | 1 | 2;
  finished: boolean;
  finishTime: number;
  lateral: number;
}

export interface RaceSummary {
  mode: KartMode;
  trackId: KartTrackId;
  trackName: string;
  trackNameEn: string;
  phase: RacePhase;
  countdown: number;
  time: number;
  laps: number;
  lap: number;
  position: number;
  totalKarts: number;
  speed: number;
  speedKmh: number;
  boost: number;
  boosting: boolean;
  drifting: boolean;
  driftCharge: number;
  progress01: number;
  lapTimes: number[];
  bestLap: number;
  topSpeed: number;
  wallHits: number;
  boosts: number;
  driftBoosts: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  playerLateral: number;
  karts: KartSummary[];
  result: RaceResult | null;
  dateKey: string;
  raceIndex: number;
  tracks: KartTrackId[];
  cupPoints: number[];
  cupRaces: RaceResult[];
}

export function raceSummary(state: RaceState): RaceSummary {
  const track = state.track;
  const p = state.karts[state.playerIdx]!;
  const bestLap = p.lapTimes.length ? Math.min(...p.lapTimes) : 0;
  const lap = clamp(Math.floor(Math.max(0, p.dist) / track.length) + 1, 1, state.laps);
  const totalLen = track.length * state.laps;
  return {
    mode: state.mode,
    trackId: state.trackId,
    trackName: track.name,
    trackNameEn: track.nameEn,
    phase: state.phase,
    countdown: state.countdown,
    time: state.time,
    laps: state.laps,
    lap,
    position: p.position,
    totalKarts: state.karts.length,
    speed: p.speed,
    speedKmh: Math.round(p.speed * 3.6),
    boost: p.boost,
    boosting: p.boost > 0,
    drifting: p.drifting,
    driftCharge: p.driftCharge,
    progress01: clamp(p.dist / totalLen, 0, 1),
    lapTimes: [...p.lapTimes],
    bestLap,
    topSpeed: p.topSpeed,
    wallHits: p.wallHits,
    boosts: p.boosts,
    driftBoosts: p.driftBoosts,
    playerX: p.x,
    playerZ: p.z,
    playerYaw: p.yaw,
    playerLateral: p.lateral,
    karts: state.karts.map((k) => ({
      id: k.id,
      name: k.name,
      nameEn: k.nameEn,
      color: k.color,
      isPlayer: k.isPlayer,
      x: k.x,
      z: k.z,
      yaw: k.yaw,
      speed: k.speed,
      position: k.position,
      lap: clamp(Math.floor(Math.max(0, k.dist) / track.length) + 1, 1, state.laps),
      dist: k.dist,
      drifting: k.drifting,
      driftCharge: k.driftCharge,
      boost: k.boost,
      boostLevel: k.boostLevel,
      finished: k.finished,
      finishTime: k.finishTime,
      lateral: k.lateral,
    })),
    result: state.result,
    dateKey: state.dateKey,
    raceIndex: state.raceIndex,
    tracks: [...state.tracks],
    cupPoints: [...state.cupPoints],
    cupRaces: [...state.cupRaces],
  };
}

/** 当前档位下的三档星时间（供主菜单展示）。 */
export function trackStarTimes(id: KartTrackId): readonly [number, number, number] {
  return TRACK_MAP[id].starTimes;
}

export { TRACKS, KART_TRACKS, getTrack };
export type { KartTrackId, TrackLayout };