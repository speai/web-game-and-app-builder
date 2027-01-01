// hoops 内核（投篮机 · Hoop Shot）：确定性 60Hz 投篮玩法。
// 纯状态机：不依赖 DOM / 时钟 / Math.random / 存储 / 网络；日期键与随机种子由 app 层传入，
// 同一 seed + 同一串输入 ⇒ 恒等状态（每日挑战、suggestShot 自动托管、单测都依赖这一点）。
// 抛体积分与篮筐/篮板/地面碰撞来自 @games3d/ballistics；篮筐水平摆动只用 @games3d/math3d 的 dSin。

import { dSin } from '@games3d/math3d';
import {
  guideArc,
  launchVelocity,
  stepShotBall,
  type BallBody,
  type GuideArc,
  type ShotWorld,
} from '@games3d/ballistics';

export const HOOPS_KERNEL_VERSION = '0.12.0';

export type HoopsMode = 'classic' | 'streak' | 'daily';
export type HoopsEndReason = 'time' | 'lives' | null;
export type HoopsBallPhase = 'ready' | 'flying' | 'dead';
export type HoopsCourt = 0 | 1 | 2;
export type HoopsSpotKind = 'near' | 'far';

// ---------------------------------------------------------------------------
// 世界常量（three 坐标系：+X 向右、+Y 向上、-Z 朝篮筐；单位近似米）
// 场景与验收脚本都直接读这些常量，保证画面、物理与探针始终一致。
// ---------------------------------------------------------------------------

export const HOOPS_COURTS = 3;
export const HOOPS_GRAVITY = -12.0;
export const HOOPS_STEP_MS = 1000 / 60;
export const HOOPS_BALL_RADIUS = 0.17;
export const HOOPS_RIM_RADIUS = 0.48;
export const HOOPS_RIM_TUBE = 0.04;
export const HOOPS_RIM_Y = 3.05;
export const HOOPS_RIM_Z = -6.0;
export const HOOPS_BOARD_Z = -6.62;
export const HOOPS_BOARD_HALF_W = 0.95;
export const HOOPS_BOARD_BOTTOM_Y = 2.86;
export const HOOPS_BOARD_TOP_Y = 4.08;
export const HOOPS_FLOOR_Y = 0;
export const HOOPS_RELEASE_Y = 1.55;
export const HOOPS_NEAR_Z = 0.6;
export const HOOPS_FAR_Z = 2.2;
export const HOOPS_NEAR_X = 1.1;
export const HOOPS_FAR_X = 1.55;
export const HOOPS_MIN_SPEED = 5.2;
export const HOOPS_MAX_SPEED = 12.8;
/** 偏航角上限（弧度） */
export const HOOPS_MAX_YAW = 0.55;

/** 经典 60 秒 / 连中挑战 90 秒 3 条命 / 每日挑战 45 秒。 */
export const HOOPS_CLASSIC_MS = 60_000;
export const HOOPS_STREAK_MS = 90_000;
export const HOOPS_DAILY_MS = 45_000;
export const HOOPS_STREAK_LIVES = 3;

/** 场地切换节奏：经典 20s 一块（正好 3 块），每日 15s 一块（正好 3 块），连中挑战 20s 循环。 */
export const HOOPS_COURT_SPAN_CLASSIC_MS = 20_000;
export const HOOPS_COURT_SPAN_DAILY_MS = 15_000;
export const HOOPS_COURT_SPAN_STREAK_MS = 20_000;

/** 每第 5 球为金球（得分 ×2）。 */
export const HOOPS_GOLDEN_EVERY = 5;

/** 动态篮筐：从第 3 球起开始左右摆动，出手越多摆幅越大（上限 1.15m）。 */
export const HOOPS_MOTION_START_SHOT = 3;
export const HOOPS_MOTION_STEP = 0.16;
export const HOOPS_MOTION_AMP_MAX = 1.15;
export const HOOPS_MOTION_OMEGA = 1.05;

/** 连击倍率：连中 ≥3 球 ×2，≥5 球 ×3。 */
export const HOOPS_COMBO_TIERS: readonly { combo: number; multiplier: number }[] = Object.freeze([
  { combo: 3, multiplier: 2 },
  { combo: 5, multiplier: 3 },
]);

/** 三星阈值：[1 星, 2 星, 3 星]。 */
export const HOOPS_STAR_THRESHOLDS: Readonly<Record<HoopsMode, readonly [number, number, number]>> = Object.freeze({
  classic: [60, 140, 240] as const,
  streak: [70, 160, 280] as const,
  daily: [40, 95, 170] as const,
});

export interface HoopsEvent {
  type: 'start' | 'shoot' | 'score' | 'miss' | 'court' | 'end';
  /** 本次事件带来的分数（仅 score 事件 > 0） */
  points: number;
  swish: boolean;
  bank: boolean;
  three: boolean;
  golden: boolean;
  combo: number;
  multiplier: number;
  /** miss 原因：'floor' | 'out' | 'time'；其余为空串 */
  reason: '' | 'floor' | 'out' | 'time' | 'lives';
  court: number;
  x: number;
  y: number;
  z: number;
}

export interface HoopsBall extends BallBody {
  phase: HoopsBallPhase;
  /** 本次飞行时长（ms）；落地 / 得分后不再累加 */
  flightMs: number;
  /** dead 阶段剩余等待（ms），归零后准备下一球或结束 */
  respawnMs: number;
  /** 本球已判定得分 */
  scored: boolean;
}

export interface HoopsState {
  phase: 'idle' | 'playing' | 'ended';
  mode: HoopsMode;
  dateKey: string;
  seed: number;
  rng: number;
  /** 动态篮筐开关（来自选项；关闭后篮筐固定在中线） */
  moving: boolean;
  motionPhase: number;
  /** 金球频率（每第 N 球为金球；0 = 不出金球） */
  goldenEvery: number;
  /** 场馆切换节奏（ms）；默认按模式（20s / 15s / 20s），自定义时长时 = 时长 / 3 */
  courtSpanMs: number;
  /** 固定步长累加器（保证不同帧率下步进次数一致） */
  accMs: number;
  elapsedMs: number;
  timeLeftMs: number;
  timeLimitMs: number;
  score: number;
  combo: number;
  bestCombo: number;
  lives: number;
  maxLives: number;
  shots: number;
  hits: number;
  swishes: number;
  threes: number;
  goldenHits: number;
  bankShots: number;
  misses: number;
  court: HoopsCourt;
  spotKind: HoopsSpotKind;
  spotX: number;
  spotZ: number;
  spotPoints: number;
  golden: boolean;
  aimYaw: number;
  aimPower: number;
  aiming: boolean;
  /** 当前时刻篮筐中心的 X（每步更新，供场景移动篮筐与辅助线） */
  hoopX: number;
  ball: HoopsBall;
  /** 时间到但球还在飞 / 落地中：等本球结算完再结束（压哨球有效） */
  endPending: boolean;
  endReason: HoopsEndReason;
  events: HoopsEvent[];
}

// ---------------------------------------------------------------------------
// 纯工具
// ---------------------------------------------------------------------------

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function nextRng(state: HoopsState): number {
  state.rng = (state.rng + 0x6d2b79f5) >>> 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 本地日期键 YYYY-MM-DD；必须显式传入 Date（内核不读时钟）。 */
export function localDateKey(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 由日期键得到每日挑战的确定性种子（FNV-1a 32 位）。 */
export function dailySeed(dateKey: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < dateKey.length; i += 1) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) || 1;
}

export function modeDurationMs(mode: HoopsMode): number {
  if (mode === 'classic') return HOOPS_CLASSIC_MS;
  if (mode === 'daily') return HOOPS_DAILY_MS;
  return HOOPS_STREAK_MS;
}

export function courtSpanMs(mode: HoopsMode, overrideMs?: number): number {
  if (overrideMs !== undefined && Number.isFinite(overrideMs) && overrideMs > 0) return Math.max(1000, Math.round(overrideMs));
  if (mode === 'classic') return HOOPS_COURT_SPAN_CLASSIC_MS;
  if (mode === 'daily') return HOOPS_COURT_SPAN_DAILY_MS;
  return HOOPS_COURT_SPAN_STREAK_MS;
}

export function courtForElapsed(mode: HoopsMode, elapsedMs: number, spanOverrideMs?: number): HoopsCourt {
  const idx = Math.floor(Math.max(0, elapsedMs - 1e-6) / courtSpanMs(mode, spanOverrideMs));
  return Math.min(HOOPS_COURTS - 1, Math.max(0, idx)) as HoopsCourt;
}

/** 出手次数为 shots 时的篮筐摆幅：第 3 球（shots=2）起 0.16m，逐球 +0.16，上限 1.15m。 */
export function motionAmpForShots(shots: number, moving = true): number {
  if (!moving) return 0;
  const stepsUp = shots - (HOOPS_MOTION_START_SHOT - 2);
  return Math.min(HOOPS_MOTION_AMP_MAX, Math.max(0, stepsUp * HOOPS_MOTION_STEP));
}

export function hoopXAt(mode: HoopsMode, shots: number, moving: boolean, motionPhase: number, elapsedMs: number): number {
  void mode;
  const amp = motionAmpForShots(shots, moving);
  if (amp <= 0) return 0;
  return round3(amp * dSin(HOOPS_MOTION_OMEGA * (elapsedMs / 1000) + motionPhase));
}

export function comboMultiplier(combo: number): number {
  let m = 1;
  for (const tier of HOOPS_COMBO_TIERS) if (combo >= tier.combo) m = tier.multiplier;
  return m;
}

/** 星级阈值（按对局时长等比缩放；默认时长与原阈值一致）。 */
export function hoopsStarThresholds(mode: HoopsMode, durationMs?: number): readonly [number, number, number] {
  const base = HOOPS_STAR_THRESHOLDS[mode];
  if (durationMs === undefined || !Number.isFinite(durationMs) || durationMs <= 0) return base;
  const k = durationMs / modeDurationMs(mode);
  if (k === 1) return base;
  return [Math.max(1, Math.round(base[0] * k)), Math.max(1, Math.round(base[1] * k)), Math.max(1, Math.round(base[2] * k))];
}

export function hoopsStars(mode: HoopsMode, score: number, durationMs?: number): number {
  const t = hoopsStarThresholds(mode, durationMs);
  if (score >= t[2]) return 3;
  if (score >= t[1]) return 2;
  if (score >= t[0]) return 1;
  return 0;
}

function worldFor(hoopX: number): ShotWorld {
  return {
    gravity: HOOPS_GRAVITY,
    ballRadius: HOOPS_BALL_RADIUS,
    rimRadius: HOOPS_RIM_RADIUS,
    rimTube: HOOPS_RIM_TUBE,
    hoopX,
    hoopY: HOOPS_RIM_Y,
    hoopZ: HOOPS_RIM_Z,
    boardZ: HOOPS_BOARD_Z,
    boardHalfWidth: HOOPS_BOARD_HALF_W,
    boardBottomY: HOOPS_BOARD_BOTTOM_Y,
    boardTopY: HOOPS_BOARD_TOP_Y,
    floorY: HOOPS_FLOOR_Y,
    floorRestitution: 0.56,
    rimRestitution: 0.52,
    boardRestitution: 0.55,
  };
}

function emptyBall(): HoopsBall {
  return {
    x: 0,
    y: HOOPS_RELEASE_Y,
    z: HOOPS_NEAR_Z,
    vx: 0,
    vy: 0,
    vz: 0,
    touchedRim: false,
    touchedBoard: false,
    phase: 'ready',
    flightMs: 0,
    respawnMs: 0,
    scored: false,
  };
}

function eventBase(state: HoopsState): Omit<HoopsEvent, 'type'> {
  return {
    points: 0,
    swish: false,
    bank: false,
    three: false,
    golden: false,
    combo: state.combo,
    multiplier: 1,
    reason: '',
    court: state.court,
    x: state.ball.x,
    y: state.ball.y,
    z: state.ball.z,
  };
}

// ---------------------------------------------------------------------------
// 状态机
// ---------------------------------------------------------------------------

export function createHoopsState(seed = 1): HoopsState {
  return {
    phase: 'idle',
    mode: 'classic',
    dateKey: '',
    seed: (seed >>> 0) || 1,
    rng: ((seed >>> 0) || 1) >>> 0,
    moving: true,
    motionPhase: 0,
    goldenEvery: HOOPS_GOLDEN_EVERY,
    courtSpanMs: HOOPS_COURT_SPAN_CLASSIC_MS,
    accMs: 0,
    elapsedMs: 0,
    timeLeftMs: HOOPS_CLASSIC_MS,
    timeLimitMs: HOOPS_CLASSIC_MS,
    score: 0,
    combo: 0,
    bestCombo: 0,
    lives: 0,
    maxLives: 0,
    shots: 0,
    hits: 0,
    swishes: 0,
    threes: 0,
    goldenHits: 0,
    bankShots: 0,
    misses: 0,
    court: 0,
    spotKind: 'near',
    spotX: 0,
    spotZ: HOOPS_NEAR_Z,
    spotPoints: 2,
    golden: false,
    aimYaw: 0,
    aimPower: 0.6,
    aiming: false,
    hoopX: 0,
    ball: emptyBall(),
    endPending: false,
    endReason: null,
    events: [],
  };
}

export interface StartHoopsOptions {
  mode: HoopsMode;
  dateKey?: string;
  seed?: number;
  moving?: boolean;
  /** 自定义对局时长（ms，15–180 秒；缺省按模式默认）；提供后场馆按三等分切场 */
  durationMs?: number;
  /** 连中挑战命数（1–9；缺省 3） */
  lives?: number;
  /** 每第 N 球为金球（0 = 关闭；缺省 5） */
  goldenEvery?: number;
  /** 场馆切换节奏（ms，5–60 秒；缺省按模式） */
  courtSpanMs?: number;
}

/** 开始一局。seed 必须由调用方给出（classic / streak）；daily 缺省由 dateKey 推导。 */
export function startHoops(state: HoopsState, opts: StartHoopsOptions): HoopsState {
  const mode = opts.mode;
  const dateKey = opts.dateKey ?? '';
  const seed = opts.seed !== undefined ? (opts.seed >>> 0) || 1 : opts.mode === 'daily' ? dailySeed(dateKey) : state.seed;
  const hasDuration = opts.durationMs !== undefined && Number.isFinite(opts.durationMs);
  const duration = hasDuration ? clamp(Math.round(opts.durationMs as number), 15_000, 180_000) : modeDurationMs(mode);
  const hasLives = opts.lives !== undefined && Number.isFinite(opts.lives);
  const hasGolden = opts.goldenEvery !== undefined && Number.isFinite(opts.goldenEvery);
  const hasSpan = opts.courtSpanMs !== undefined && Number.isFinite(opts.courtSpanMs);
  state.phase = 'playing';
  state.mode = mode;
  state.dateKey = dateKey;
  state.seed = seed;
  state.rng = seed;
  state.moving = opts.moving !== false;
  state.motionPhase = mode === 'daily' ? ((seed % 6283) / 1000) : 0;
  state.accMs = 0;
  state.elapsedMs = 0;
  state.timeLimitMs = duration;
  state.timeLeftMs = state.timeLimitMs;
  state.score = 0;
  state.combo = 0;
  state.bestCombo = 0;
  state.goldenEvery = hasGolden ? clamp(Math.round(opts.goldenEvery as number), 0, 20) : HOOPS_GOLDEN_EVERY;
  state.courtSpanMs = hasSpan ? clamp(Math.round(opts.courtSpanMs as number), 5_000, 60_000) : hasDuration ? Math.round(duration / 3) : courtSpanMs(mode);
  state.maxLives = mode === 'streak' ? (hasLives ? clamp(Math.round(opts.lives as number), 1, 9) : HOOPS_STREAK_LIVES) : 0;
  state.lives = state.maxLives;
  state.shots = 0;
  state.hits = 0;
  state.swishes = 0;
  state.threes = 0;
  state.goldenHits = 0;
  state.bankShots = 0;
  state.misses = 0;
  state.court = 0;
  state.spotKind = 'near';
  state.spotX = 0;
  state.spotZ = HOOPS_NEAR_Z;
  state.spotPoints = 2;
  state.golden = false;
  state.aimYaw = 0;
  state.aimPower = 0.6;
  state.aiming = false;
  state.hoopX = 0;
  state.ball = emptyBall();
  state.endPending = false;
  state.endReason = null;
  state.events = [];
  state.events.push({ ...eventBase(state), type: 'start' });
  return state;
}

/** 更新瞄准（拖拽中每帧调用）；不改计时。 */
export function setAim(state: HoopsState, yaw: number, power: number): void {
  state.aimYaw = round3(clamp(yaw, -HOOPS_MAX_YAW, HOOPS_MAX_YAW));
  state.aimPower = round3(clamp(power, 0, 1));
  state.aiming = true;
}

export function clearAim(state: HoopsState): void {
  state.aiming = false;
}

/**
 * 出手：只允许在 playing 且球处于 ready 时调用。返回是否成功出手。
 * 偏航与力度会被钳制；出手速度由 @games3d/ballistics 计算后冻结进 ball。
 */
export function shoot(state: HoopsState, yaw: number, power: number): boolean {
  if (state.phase !== 'playing' || state.ball.phase !== 'ready') return false;
  const y = clamp(yaw, -HOOPS_MAX_YAW, HOOPS_MAX_YAW);
  const p = clamp(power, 0, 1);
  const v = launchVelocity(y, p, HOOPS_MIN_SPEED, HOOPS_MAX_SPEED);
  const b = state.ball;
  b.x = state.spotX;
  b.y = HOOPS_RELEASE_Y;
  b.z = state.spotZ;
  b.vx = v.vx;
  b.vy = v.vy;
  b.vz = v.vz;
  b.touchedRim = false;
  b.touchedBoard = false;
  b.scored = false;
  b.phase = 'flying';
  b.flightMs = 0;
  b.respawnMs = 0;
  state.shots += 1;
  state.aimYaw = round3(y);
  state.aimPower = round3(p);
  state.aiming = false;
  state.hoopX = hoopXAt(state.mode, state.shots, state.moving, state.motionPhase, state.elapsedMs);
  state.events.push({
    ...eventBase(state),
    type: 'shoot',
    golden: state.golden,
    three: state.spotKind === 'far',
    x: b.x,
    y: b.y,
    z: b.z,
  });
  return true;
}

function pickNextSpot(state: HoopsState): void {
  // 奇偶交替：偶数次出手在近距（2 分）、奇数次在远距（3 分）；x 由确定性随机数决定
  const far = state.shots % 2 === 1;
  const r = nextRng(state);
  if (far) {
    state.spotKind = 'far';
    state.spotX = round3((r * 2 - 1) * HOOPS_FAR_X);
    state.spotZ = HOOPS_FAR_Z;
    state.spotPoints = 3;
  } else {
    state.spotKind = 'near';
    state.spotX = round3((r * 2 - 1) * HOOPS_NEAR_X);
    state.spotZ = HOOPS_NEAR_Z;
    state.spotPoints = 2;
  }
  state.golden = state.goldenEvery > 0 && (state.shots + 1) % state.goldenEvery === 0;
  const b = state.ball;
  b.x = state.spotX;
  b.y = HOOPS_RELEASE_Y;
  b.z = state.spotZ;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  b.touchedRim = false;
  b.touchedBoard = false;
  b.scored = false;
  b.phase = 'ready';
  b.flightMs = 0;
  b.respawnMs = 0;
}

function endHoops(state: HoopsState, reason: Exclude<HoopsEndReason, null>): void {
  if (state.phase === 'ended') return;
  state.phase = 'ended';
  state.endReason = reason;
  state.aiming = false;
  state.events.push({ ...eventBase(state), type: 'end', reason });
}

/** 强制结束（验收 / 超时兜底）；已经结束则无操作。 */
export function finishHoops(state: HoopsState, reason: Exclude<HoopsEndReason, null> = 'time'): void {
  endHoops(state, reason);
}

function resolveScore(state: HoopsState, swish: boolean, bank: boolean): void {
  state.combo += 1;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  state.hits += 1;
  if (swish) state.swishes += 1;
  if (bank) state.bankShots += 1;
  if (state.spotKind === 'far') state.threes += 1;
  if (state.golden) state.goldenHits += 1;
  const mult = comboMultiplier(state.combo);
  const bonus = (swish ? 1 : 0) + (bank ? 1 : 0);
  const points = (state.spotPoints + bonus) * mult * (state.golden ? 2 : 1);
  state.score += points;
  state.ball.scored = true;
  state.ball.phase = 'dead';
  state.ball.respawnMs = HOOPS_SCORE_HOLD_MS;
  state.events.push({
    ...eventBase(state),
    type: 'score',
    points,
    swish,
    bank,
    three: state.spotKind === 'far',
    golden: state.golden,
    combo: state.combo,
    multiplier: mult,
  });
}

function resolveMiss(state: HoopsState, reason: 'floor' | 'out' | 'time'): void {
  state.combo = 0;
  state.misses += 1;
  if (state.mode === 'streak') state.lives = Math.max(0, state.lives - 1);
  const b = state.ball;
  b.phase = 'dead';
  b.respawnMs = HOOPS_MISS_HOLD_MS;
  state.events.push({
    ...eventBase(state),
    type: 'miss',
    reason,
    three: state.spotKind === 'far',
    golden: state.golden,
    combo: 0,
    multiplier: 1,
  });
}

const HOOPS_SCORE_HOLD_MS = 700;
const HOOPS_MISS_HOLD_MS = 440;
const HOOPS_FLIGHT_TIMEOUT_MS = 3600;
const HOOPS_SUB_DT = HOOPS_STEP_MS / 1000;

function afterBallDead(state: HoopsState): void {
  const livesOut = state.mode === 'streak' && state.lives <= 0;
  if (livesOut) {
    endHoops(state, 'lives');
    return;
  }
  if (state.endPending || state.timeLeftMs <= 0) {
    endHoops(state, 'time');
    return;
  }
  pickNextSpot(state);
}

function subStep(state: HoopsState): void {
  const stepMs = HOOPS_STEP_MS;

  // 1) 时间推进与场地切换
  state.elapsedMs += stepMs;
  state.timeLeftMs = Math.max(0, state.timeLimitMs - state.elapsedMs);
  const c = courtForElapsed(state.mode, state.elapsedMs, state.courtSpanMs);
  if (c !== state.court) {
    state.court = c;
    state.events.push({ ...eventBase(state), type: 'court' });
  }

  // 2) 动态篮筐位置（按当前出手数与已用时间）
  state.hoopX = hoopXAt(state.mode, state.shots, state.moving, state.motionPhase, state.elapsedMs);

  // 3) 球的物理与结算
  const b = state.ball;
  if (b.phase === 'flying') {
    b.flightMs += stepMs;
    const res = stepShotBall(b, worldFor(state.hoopX), HOOPS_SUB_DT);
    if (res.scored) {
      resolveScore(state, res.swish, res.bank);
    } else if (res.out) {
      resolveMiss(state, 'out');
    } else if (res.floorHit) {
      resolveMiss(state, 'floor');
    } else if (b.flightMs >= HOOPS_FLIGHT_TIMEOUT_MS) {
      resolveMiss(state, 'time');
    }
  } else if (b.phase === 'dead') {
    // 已经进球 / 失误：继续只跑物理，让球自然下落弹地（不再触发任何判定）
    stepShotBall(b, worldFor(state.hoopX), HOOPS_SUB_DT);
    b.respawnMs -= stepMs;
    if (b.respawnMs <= 0) afterBallDead(state);
  }

  if (state.phase !== 'playing') return;

  // 4) 时间到：球在手里直接结束；球在飞 / 落地中则等本球结算（压哨有效）
  if (state.timeLeftMs <= 0 && !state.endPending) {
    state.endPending = true;
    if (b.phase === 'ready') endHoops(state, 'time');
  }
}

/**
 * 推进固定步长（16.67ms）：多余时间存入 accMs，保证与帧率无关的确定性。
 * dtMs 会先钳制到 [0, 250]；一帧最多追 15 步，防卡顿雪崩。
 */
export function stepHoops(state: HoopsState, dtMs: number): void {
  if (state.phase !== 'playing') return;
  state.accMs += clamp(dtMs, 0, 250);
  let guard = 0;
  while (state.accMs >= HOOPS_STEP_MS - 1e-9 && state.phase === 'playing' && guard < 15) {
    state.accMs -= HOOPS_STEP_MS;
    guard += 1;
    subStep(state);
  }
  if (state.phase !== 'playing') state.accMs = 0;
}

export function drainHoopsEvents(state: HoopsState): HoopsEvent[] {
  const out = state.events;
  state.events = [];
  return out;
}

// ---------------------------------------------------------------------------
// 瞄准辅助 / 自动托管求解
// ---------------------------------------------------------------------------

/** 拖拽中的理想抛物线采样（12 颗引导点 + 篮筐平面交点）；不改变状态。 */
export function previewGuide(state: HoopsState, yaw: number, power: number, count = 12): GuideArc {
  const origin = { x: state.spotX, y: HOOPS_RELEASE_Y, z: state.spotZ };
  const v = launchVelocity(clamp(yaw, -HOOPS_MAX_YAW, HOOPS_MAX_YAW), clamp(power, 0, 1), HOOPS_MIN_SPEED, HOOPS_MAX_SPEED);
  return guideArc(origin, v, { gravity: HOOPS_GRAVITY, planeY: HOOPS_RIM_Y, count });
}

/** 0 = 不进，1 = 进（擦筐/打板），2 = 空心。按当前剩余场地环境用与真实飞行相同的积分预测。 */
function simulateCandidate(state: HoopsState, yaw: number, power: number): 0 | 1 | 2 {
  const shotsAfter = state.shots + 1;
  const amp = motionAmpForShots(shotsAfter, state.moving);
  const v = launchVelocity(yaw, power, HOOPS_MIN_SPEED, HOOPS_MAX_SPEED);
  const ball: BallBody = {
    x: state.spotX,
    y: HOOPS_RELEASE_Y,
    z: state.spotZ,
    vx: v.vx,
    vy: v.vy,
    vz: v.vz,
    touchedRim: false,
    touchedBoard: false,
  };
  let tMs = 0;
  for (let i = 0; i < 240; i += 1) {
    tMs += HOOPS_STEP_MS;
    const absMs = state.elapsedMs + state.accMs + tMs;
    const hx = amp > 0 ? round3(amp * dSin(HOOPS_MOTION_OMEGA * (absMs / 1000) + state.motionPhase)) : 0;
    const res = stepShotBall(ball, worldFor(hx), HOOPS_SUB_DT);
    if (res.scored) return res.swish ? 2 : 1;
    if (res.out || res.floorHit) return 0;
  }
  return 0;
}

export interface ShotSolution {
  yaw: number;
  power: number;
  swish: boolean;
}

/**
 * 求解一记能进的球（自动托管 / 冒烟 / 每日回放用）：优先空心，其次擦筐 / 打板。
 * 与真实飞行共用同一套步进与篮筐运动，所以在动态篮筐下同样成立；无解返回 null。
 */
export function suggestShot(state: HoopsState): ShotSolution | null {
  if (state.phase !== 'playing' || state.ball.phase !== 'ready') return null;
  let fallback: ShotSolution | null = null;
  let bestMiss: ShotSolution | null = null;
  for (let pi = 0; pi <= 44; pi += 1) {
    const power = 0.16 + (pi / 44) * 0.84;
    for (let yi = -18; yi <= 18; yi += 1) {
      const yaw = yi * 0.03;
      const r = simulateCandidate(state, yaw, power);
      if (r === 2) return { yaw, power, swish: true };
      if (r === 1 && !fallback) fallback = { yaw, power, swish: false };
    }
  }
  return fallback ?? bestMiss;
}