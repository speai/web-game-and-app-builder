import { dAtan2, dCos, dSin } from '@games3d/math3d';

// bowling 内核（保龄球道 · Strike Lane）：确定性固定步长 10 瓶保龄球玩法。
// 纯状态机：不依赖 DOM / 时钟 / Math.random / 存储 / 网络；日期键与随机种子由 app 层传入，
// 同一 seed + 同一串投球输入 ⇒ 恒等状态（每日挑战、suggestThrow 自动托管、单测都依赖这一点）。
// 长度单位统一毫米（mm），速度 mm/s，时间 ms，球道坐标：+X 向右，-Z 朝球瓶（犯规线 z=0，头瓶 z=-18290）。

export const BOWLING_KERNEL_VERSION = '0.18.0';

export type BowlingMode = 'classic' | 'timed' | 'daily';
export type BowlingEndReason = 'time' | 'done' | 'quit' | null;
export type BowlingHookKey = 'low' | 'std' | 'high';
export type BowlingSpeedKey = 'relaxed' | 'std' | 'fast';
export type BowlingGuideKey = 'full' | 'short' | 'off';
export type BowlingLane = 0 | 1 | 2;

export interface BowlingRules {
  timedSeconds: number;
  hook: BowlingHookKey;
  speed: BowlingSpeedKey;
  guide: BowlingGuideKey;
}

// ---------------------------------------------------------------------------
// 世界常量（mm；场景层 ÷1000 换成米）
// ---------------------------------------------------------------------------

export const BOWLING_LANES = 3;
export const BOWLING_STEP_MS = 16; // 62.5Hz 固定步长：整数 ms，保证跨平台确定性
export const BOWLING_PIN_COUNT = 10;
export const BOWLING_LANE_HALF = 533; // 球道半宽（标准 41.5 in）
export const BOWLING_GUTTER_X = 583; // 落沟后的球心 x
export const BOWLING_BALL_RADIUS = 108; // 球半径（8.5 in 直径）
export const BOWLING_PIN_RADIUS = 60; // 瓶最大半径
export const BOWLING_BALL_PIN_DIST = 168;
export const BOWLING_PIN_PIN_DIST = 122;
export const BOWLING_PIN_DOWN_MM = 260;
export const BOWLING_FOUL_Z = 0;
export const BOWLING_HEAD_PIN_Z = -18290; // 犯规线到头瓶 60 ft
export const BOWLING_DECK_END_Z = -19360;
export const BOWLING_MIN_SPEED = 6600; // mm/s（power = 0）
export const BOWLING_MAX_SPEED = 10200; // mm/s（power = 1）
export const BOWLING_MAX_YAW = 0.05; // 弧度（约 2.9°）
export const BOWLING_MAX_SPIN = 1000;
export const BOWLING_HOOK_ACC = 250; // mm/s²（满旋转、标准钩球强度）
export const BOWLING_GUIDE_POINTS = 18;
export const BOWLING_TIMED_MS_DEFAULT = 60_000;
export const BOWLING_TIMED_CHOICES = [45, 60, 90] as const;
export const BOWLING_DEFAULT_RULES: BowlingRules = { timedSeconds: 60, hook: 'std', speed: 'std', guide: 'full' };

export const HOOK_MULT: Readonly<Record<BowlingHookKey, number>> = { low: 0.65, std: 1, high: 1.35 };
export const SPEED_MULT: Readonly<Record<BowlingSpeedKey, number>> = { relaxed: 0.94, std: 1, fast: 1.06 };
export const GUIDE_FRACTION: Readonly<Record<BowlingGuideKey, number>> = { full: 1, short: 0.45, off: 0 };

export const BOWLING_STAR_THRESHOLDS: Readonly<Record<BowlingMode, readonly [number, number, number]>> = Object.freeze({
  classic: [90, 150, 210] as const,
  timed: [90, 170, 270] as const,
  daily: [100, 170, 240] as const,
});

export const BOWLING_STRIKE_COMBO = [3, 5] as const;

export interface PinLayout {
  id: number;
  x: number;
  z: number;
}

/** 标准 10 瓶三角摆位（行距 264mm，同排间距 305mm；id 1 = 头瓶）。 */
export const BOWLING_PIN_LAYOUT: readonly PinLayout[] = Object.freeze(
  (() => {
    const out: PinLayout[] = [];
    let id = 1;
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col <= row; col += 1) {
        out.push({
          id,
          x: Math.round((col - row / 2) * 305),
          z: Math.round(BOWLING_HEAD_PIN_Z - row * 264),
        });
        id += 1;
      }
    }
    return out;
  })(),
);

export interface BowlingPin extends PinLayout {
  homeX: number;
  homeZ: number;
  vx: number;
  vz: number;
  moving: boolean;
  down: boolean;
}

export interface BowlingBall {
  x: number;
  z: number;
  vx: number;
  vz: number;
  spin: number;
  phase: 'ready' | 'rolling' | 'done';
  inGutter: boolean;
  rollMs: number;
  speed0: number;
}

export interface BowlingEvent {
  type: 'start' | 'throw' | 'hit' | 'roll' | 'frame' | 'end';
  pins: number;
  strike: boolean;
  spare: boolean;
  gutter: boolean;
  frame: number;
  ballInFrame: number;
  points: number;
  multiplier: number;
  combo: number;
  reason: '' | 'time' | 'done' | 'quit';
  x: number;
  z: number;
  pinId: number;
}

export interface BowlingState {
  phase: 'idle' | 'playing' | 'ended';
  mode: BowlingMode;
  dateKey: string;
  seed: number;
  rng: number;
  rules: BowlingRules;
  accMs: number;
  elapsedMs: number;
  timeLeftMs: number;
  timeLimitMs: number;
  frame: number;
  ballInFrame: number;
  /** 本次投球开始时已倒下的瓶数（用于算本球击倒） */
  downBeforeRoll: number;
  rolls: number[];
  frameScores: number[];
  score: number;
  strikeRun: number;
  bestStrikeRun: number;
  strikes: number;
  spares: number;
  gutterBalls: number;
  ballsThrown: number;
  pins: BowlingPin[];
  ball: BowlingBall;
  settleMs: number;
  aimYaw: number;
  aimPower: number;
  aimSpin: number;
  lastRoll: { pins: number; strike: boolean; spare: boolean; gutter: boolean; points: number; multiplier: number; frame: number };
  events: BowlingEvent[];
  endReason: BowlingEndReason;
}

// ---------------------------------------------------------------------------
// 日期键 / 种子 / 随机
// ---------------------------------------------------------------------------

export function localDateKey(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function dailySeed(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i += 1) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

function nextRand(state: BowlingState): number {
  // 32 位 LCG（数值 ≤ 2^31，乘法落回有符号整数仍精确可复现）
  state.rng = (Math.imul(state.rng, 1664525) + 1013904223) >>> 0;
  return state.rng;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function modeDurationMs(mode: BowlingMode, rules: BowlingRules): number {
  if (mode !== 'timed') return 0;
  const s = (BOWLING_TIMED_CHOICES as readonly number[]).includes(rules.timedSeconds) ? rules.timedSeconds : 60;
  return s * 1000;
}

export function bowlingStars(mode: BowlingMode, score: number): number {
  const th = BOWLING_STAR_THRESHOLDS[mode];
  if (score >= th[2]) return 3;
  if (score >= th[1]) return 2;
  if (score >= th[0]) return 1;
  return 0;
}

export function nextStarGap(mode: BowlingMode, score: number): number | null {
  const th = BOWLING_STAR_THRESHOLDS[mode];
  for (const t of th) if (score < t) return t - score;
  return null;
}

export function comboMultiplier(strikeRun: number): number {
  if (strikeRun >= BOWLING_STRIKE_COMBO[1]) return 3;
  if (strikeRun >= BOWLING_STRIKE_COMBO[0]) return 2;
  return 1;
}

// ---------------------------------------------------------------------------
// 标准 10 局计分
// ---------------------------------------------------------------------------

export function frameScoresFromRolls(rolls: readonly number[]): number[] {
  const out: number[] = [];
  let i = 0;
  let total = 0;
  for (let f = 0; f < 10; f += 1) {
    const a = rolls[i];
    if (a === undefined) {
      out.push(0);
      continue;
    }
    if (a === 10) {
      const b = rolls[i + 1];
      const c = rolls[i + 2];
      if (b === undefined || c === undefined) {
        out.push(0);
        i += 1;
        continue;
      }
      total += 10 + b + c;
      out.push(total);
      i += 1;
    } else {
      const b = rolls[i + 1];
      if (b === undefined) {
        out.push(0);
        break;
      }
      if (a + b === 10) {
        const c = rolls[i + 2];
        if (c === undefined) {
          out.push(0);
          i += 2;
          continue;
        }
        total += 10 + c;
        out.push(total);
        i += 2;
      } else {
        total += a + b;
        out.push(total);
        i += 2;
      }
    }
  }
  return out;
}

export function scoreRolls(rolls: readonly number[]): number {
  let total = 0;
  let i = 0;
  for (let f = 0; f < 10; f += 1) {
    const a = rolls[i];
    if (a === undefined) break;
    if (a === 10) {
      const b = rolls[i + 1];
      const c = rolls[i + 2];
      if (b === undefined || c === undefined) break;
      total += 10 + b + c;
      i += 1;
    } else {
      const b = rolls[i + 1];
      if (b === undefined) break;
      if (a + b === 10) {
        const c = rolls[i + 2];
        if (c === undefined) break;
        total += 10 + c;
        i += 2;
      } else {
        total += a + b;
        i += 2;
      }
    }
  }
  return total;
}

// ---------------------------------------------------------------------------
// 状态构造与开始
// ---------------------------------------------------------------------------

function freshPin(p: PinLayout): BowlingPin {
  return { ...p, homeX: p.x, homeZ: p.z, vx: 0, vz: 0, moving: false, down: false };
}

function freshBall(): BowlingBall {
  return { x: 0, z: BOWLING_FOUL_Z + 120, vx: 0, vz: 0, spin: 0, phase: 'ready', inGutter: false, rollMs: 0, speed0: 0 };
}

function emptyRoll() {
  return { pins: 0, strike: false, spare: false, gutter: false, points: 0, multiplier: 1, frame: 0 };
}

export function createBowlingState(seed = 1): BowlingState {
  return {
    phase: 'idle',
    mode: 'classic',
    dateKey: '',
    seed: (seed >>> 0) || 1,
    rng: (seed >>> 0) || 1,
    rules: { ...BOWLING_DEFAULT_RULES },
    accMs: 0,
    elapsedMs: 0,
    timeLeftMs: 0,
    timeLimitMs: 0,
    frame: 0,
    ballInFrame: 0,
    downBeforeRoll: 0,
    rolls: [],
    frameScores: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    score: 0,
    strikeRun: 0,
    bestStrikeRun: 0,
    strikes: 0,
    spares: 0,
    gutterBalls: 0,
    ballsThrown: 0,
    pins: BOWLING_PIN_LAYOUT.map(freshPin),
    ball: freshBall(),
    settleMs: 0,
    aimYaw: 0,
    aimPower: 0.56,
    aimSpin: 0,
    lastRoll: emptyRoll(),
    events: [],
    endReason: null,
  };
}

export interface StartBowlingOptions {
  mode: BowlingMode;
  dateKey?: string;
  seed?: number;
  rules?: Partial<BowlingRules>;
}

function resetPins(state: BowlingState): void {
  state.pins = BOWLING_PIN_LAYOUT.map(freshPin);
}

function standingCount(state: BowlingState): number {
  let n = 0;
  for (const p of state.pins) if (!p.down) n += 1;
  return n;
}

function pushEvent(state: BowlingState, ev: Partial<BowlingEvent> & { type: BowlingEvent['type'] }): void {
  state.events.push({
    type: ev.type,
    pins: ev.pins ?? 0,
    strike: ev.strike ?? false,
    spare: ev.spare ?? false,
    gutter: ev.gutter ?? false,
    frame: ev.frame ?? state.frame,
    ballInFrame: ev.ballInFrame ?? state.ballInFrame,
    points: ev.points ?? 0,
    multiplier: ev.multiplier ?? 1,
    combo: ev.combo ?? state.strikeRun,
    reason: ev.reason ?? '',
    x: ev.x ?? 0,
    z: ev.z ?? 0,
    pinId: ev.pinId ?? 0,
  });
}

export function startBowling(state: BowlingState, opts: StartBowlingOptions): BowlingState {
  state.mode = opts.mode;
  state.dateKey = opts.dateKey ?? '';
  state.rules = { ...BOWLING_DEFAULT_RULES, ...(opts.rules ?? {}) };
  const baseSeed = opts.seed ?? (opts.mode === 'daily' && opts.dateKey ? dailySeed(opts.dateKey) : state.seed || 1);
  state.seed = (baseSeed >>> 0) || 1;
  state.rng = state.seed;
  state.phase = 'playing';
  state.accMs = 0;
  state.elapsedMs = 0;
  state.timeLimitMs = modeDurationMs(opts.mode, state.rules);
  state.timeLeftMs = state.timeLimitMs;
  state.frame = 0;
  state.ballInFrame = 0;
  state.downBeforeRoll = 0;
  state.rolls = [];
  state.frameScores = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  state.score = 0;
  state.strikeRun = 0;
  state.bestStrikeRun = 0;
  state.strikes = 0;
  state.spares = 0;
  state.gutterBalls = 0;
  state.ballsThrown = 0;
  state.pins = BOWLING_PIN_LAYOUT.map(freshPin);
  state.ball = freshBall();
  state.settleMs = 0;
  state.aimYaw = 0;
  state.aimPower = 0.56;
  state.aimSpin = 0;
  state.lastRoll = emptyRoll();
  state.events = [];
  state.endReason = null;
  pushEvent(state, { type: 'start', frame: 0 });
  return state;
}

export function setAim(state: BowlingState, yaw: number, power: number, spin = 0): void {
  state.aimYaw = clamp(yaw, -BOWLING_MAX_YAW, BOWLING_MAX_YAW);
  state.aimPower = clamp(power, 0, 1);
  state.aimSpin = clamp(spin, -BOWLING_MAX_SPIN, BOWLING_MAX_SPIN);
}

export function clearAim(state: BowlingState): void {
  state.aimYaw = 0;
  state.aimPower = 0.56;
  state.aimSpin = 0;
}

// ---------------------------------------------------------------------------
// 投球
// ---------------------------------------------------------------------------

function launchSpeed(state: BowlingState, power: number): number {
  const p = clamp(power, 0, 1);
  const v = BOWLING_MIN_SPEED + p * (BOWLING_MAX_SPEED - BOWLING_MIN_SPEED);
  return Math.round(v * (SPEED_MULT[state.rules.speed] ?? 1));
}

export function throwBall(state: BowlingState, yaw: number, power: number, spin = 0): boolean {
  if (state.phase !== 'playing' || state.ball.phase !== 'ready') return false;
  const y = clamp(yaw, -BOWLING_MAX_YAW, BOWLING_MAX_YAW);
  const v0 = launchSpeed(state, power);
  state.ball.x = 0;
  state.ball.z = BOWLING_FOUL_Z + 120;
  state.ball.vx = Math.round(v0 * dSin(y));
  state.ball.vz = -Math.round(v0 * dCos(y));
  state.ball.spin = Math.round(clamp(spin, -BOWLING_MAX_SPIN, BOWLING_MAX_SPIN));
  state.ball.speed0 = v0;
  state.ball.phase = 'rolling';
  state.ball.inGutter = false;
  state.ball.rollMs = 0;
  state.settleMs = 0;
  state.accMs = 0;
  state.downBeforeRoll = 10 - standingCount(state);
  state.ballsThrown += 1;
  state.aimYaw = y;
  state.aimPower = clamp(power, 0, 1);
  state.aimSpin = state.ball.spin;
  pushEvent(state, { type: 'throw', frame: state.frame, ballInFrame: state.ballInFrame, x: 0, z: state.ball.z });
  return true;
}

/** 钩球横向加速度（mm/s²）；速度越慢钩得越多，出手前 250ms 先滑后钩。 */
function hookAccel(state: BowlingState, ball: BowlingBall): number {
  if (ball.spin === 0 || ball.inGutter) return 0;
  const hookMul = HOOK_MULT[state.rules.hook] ?? 1;
  const speedFactor = 1 + (8200 - ball.speed0) / 14000;
  const ramp = clamp((ball.rollMs - 250) / 1100, 0, 1);
  const amount = (ball.spin / BOWLING_MAX_SPIN) * BOWLING_HOOK_ACC * hookMul * speedFactor * (0.15 + 0.85 * ramp);
  return Math.round(amount);
}

function knockPin(state: BowlingState, pin: BowlingPin, nx: number, nz: number, imp: number, scatter: number): void {
  const speed = Math.max(1300, Math.round(imp * 0.86) + 700);
  // 切向扰动：决定球瓶倒向与连锁路径的细微差异（受 seed 控制）
  const tx = -nz;
  const tz = nx;
  pin.vx = Math.round(nx * speed + tx * scatter);
  pin.vz = Math.round(nz * speed + tz * scatter);
  pin.moving = true;
  pushEvent(state, { type: 'hit', pinId: pin.id, x: Math.round(pin.x), z: Math.round(pin.z), frame: state.frame });
}

function scatterOf(state: BowlingState, spread: number): number {
  const r = nextRand(state) % 2001; // 0..2000
  return Math.round(((r - 1000) / 1000) * spread);
}

function integratePins(state: BowlingState, dt: number): void {
  const pins = state.pins;
  // 1) 位置与摩擦
  for (const p of pins) {
    if (p.down || !p.moving) continue;
    p.x += Math.round((p.vx * dt) / 1000);
    p.z += Math.round((p.vz * dt) / 1000);
    p.vx = Math.round((p.vx * 94) / 100);
    p.vz = Math.round((p.vz * 94) / 100);
    const disp = Math.hypot(p.x - p.homeX, p.z - p.homeZ);
    if (disp >= BOWLING_PIN_DOWN_MM || Math.abs(p.x) > 820 || p.z < -19750 || p.z > -17200) {
      p.down = true;
      p.moving = false;
      p.vx = 0;
      p.vz = 0;
    } else if (Math.abs(p.vx) + Math.abs(p.vz) < 90) {
      p.vx = 0;
      p.vz = 0;
      p.moving = false;
    }
  }
  // 2) 运动瓶撞静止瓶（2 轮足够处理 10 瓶连锁）
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 0; i < pins.length; i += 1) {
      const a = pins[i]!;
      if (a.down || !a.moving) continue;
      for (let j = 0; j < pins.length; j += 1) {
        if (i === j) continue;
        const b = pins[j]!;
        if (b.down || b.moving) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > BOWLING_PIN_PIN_DIST * BOWLING_PIN_PIN_DIST || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const nz = dz / d;
        const along = a.vx * nx + a.vz * nz;
        if (along <= 120) continue;
        knockPin(state, b, nx, nz, along * 0.92, scatterOf(state, 180));
        a.vx = Math.round((a.vx - nx * along * 0.38) * 0.95);
        a.vz = Math.round((a.vz - nz * along * 0.38) * 0.95);
      }
    }
  }
}

function gatherPinHits(state: BowlingState): number[] {
  const hits: number[] = [];
  const ball = state.ball;
  const pins = state.pins;
  for (const p of pins) {
    if (p.down || p.moving) continue;
    const dx = p.x - ball.x;
    const dz = p.z - ball.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > BOWLING_BALL_PIN_DIST * BOWLING_BALL_PIN_DIST) continue;
    const d = Math.max(1, Math.sqrt(d2));
    const nx = dx / d;
    const nz = dz / d;
    const impact = Math.max(1800, ball.vx * nx + ball.vz * nz);
    knockPin(state, p, nx, nz, impact, scatterOf(state, 180));
    // 球受撞击略微偏转并减速
    ball.vx = Math.round(ball.vx * 0.86 - nx * 180);
    ball.vz = Math.round(ball.vz * 0.93);
    hits.push(p.id);
  }
  return hits;
}

function resolveRoll(state: BowlingState): void {
  const ball = state.ball;
  const totalDown = 10 - standingCount(state);
  const pinsDown = Math.max(0, totalDown - state.downBeforeRoll);
  const gutter = ball.inGutter && pinsDown === 0;
  const frame = state.frame;
  const bInFrame = state.ballInFrame;
  const mode = state.mode;

  let nextFrame = frame;
  let nextBall = bInFrame;
  let strike = false;
  let spare = false;
  let points = 0;
  let multiplier = 1;
  let frameEnds = false;

  if (mode === 'timed') {
    const standingBefore = 10 - state.downBeforeRoll;
    strike = pinsDown === standingBefore && standingBefore === 10;
    spare = !strike && bInFrame === 1 && totalDown >= 10;
    if (strike) {
      state.strikeRun += 1;
      if (state.strikeRun > state.bestStrikeRun) state.bestStrikeRun = state.strikeRun;
    } else {
      state.strikeRun = 0;
    }
    multiplier = comboMultiplier(state.strikeRun);
    points = pinsDown + (strike ? 10 : spare ? 5 : 0);
    state.score += points * multiplier;
    state.rolls.push(pinsDown);
    if (strike || bInFrame === 1) {
      frameEnds = true;
      state.frameScores[Math.min(9, frame % 10)] = points * multiplier;
      nextBall = 0;
      nextFrame = frame + 1;
    } else {
      nextBall = 1;
    }
  } else {
    // classic / daily：标准 10 局
    strike = bInFrame === 0 && pinsDown === 10;
    spare = !strike && pinsDown > 0 && totalDown === 10;
    state.rolls.push(Math.max(0, Math.min(10, pinsDown)));
    if (strike) {
      state.strikes += 1;
      state.strikeRun += 1;
      if (state.strikeRun > state.bestStrikeRun) state.bestStrikeRun = state.strikeRun;
    } else {
      state.strikeRun = 0;
      if (spare) state.spares += 1;
    }
    points = pinsDown;

    if (frame < 9) {
      if (bInFrame === 0 && !strike) {
        nextBall = 1;
      } else {
        frameEnds = true;
        nextBall = 0;
        nextFrame = frame + 1;
      }
    } else {
      // 第 10 局：最多 3 球；首球全中或两球补中后重置瓶位
      const tenthRolls = bInFrame + 1;
      const r0 = state.rolls[state.rolls.length - tenthRolls];
      const r1 = tenthRolls >= 2 ? state.rolls[state.rolls.length - 1] : undefined;
      if (tenthRolls === 1) {
        nextBall = 1;
        if (strike) resetPins(state);
      } else if (tenthRolls === 2) {
        const firstStrike = r0 === 10;
        if (firstStrike) {
          nextBall = 2;
          if (r1 === 10) resetPins(state);
        } else if (spare) {
          nextBall = 2;
          resetPins(state);
        } else {
          frameEnds = true;
          nextFrame = 10;
        }
      } else {
        frameEnds = true;
        nextFrame = 10;
      }
    }
    state.frameScores = frameScoresFromRolls(state.rolls);
    state.score = scoreRolls(state.rolls);
  }

  if (gutter) state.gutterBalls += 1;
  state.lastRoll = { pins: pinsDown, strike, spare, gutter, points, multiplier, frame };

  pushEvent(state, {
    type: 'roll',
    pins: pinsDown,
    strike,
    spare,
    gutter,
    frame,
    ballInFrame: bInFrame,
    points,
    multiplier,
    combo: state.strikeRun,
    x: Math.round(ball.x),
    z: Math.round(ball.z),
  });

  // 球复位
  state.ball = freshBall();
  state.settleMs = 0;
  state.accMs = 0;
  state.downBeforeRoll = 0;

  if (frameEnds) {
    if (nextFrame >= 10 && mode !== 'timed') {
      state.frame = 10;
      pushEvent(state, { type: 'frame', frame: 10 });
      finishBowling(state, 'done');
      return;
    }
    if (mode === 'timed' || nextFrame < 10) {
      resetPins(state);
      state.frame = nextFrame;
      state.ballInFrame = 0;
      pushEvent(state, { type: 'frame', frame: nextFrame });
    }
  } else {
    state.frame = nextFrame;
    state.ballInFrame = nextBall;
  }
}

export function finishBowling(state: BowlingState, reason: Exclude<BowlingEndReason, null> = 'done'): void {
  if (state.phase === 'ended') return;
  state.phase = 'ended';
  state.endReason = reason;
  state.ball.vx = 0;
  state.ball.vz = 0;
  state.ball.phase = 'done';
  pushEvent(state, { type: 'end', reason, frame: state.frame, points: state.score });
}

/** 推进一个固定步长（16ms）。 */
function stepFixed(state: BowlingState): void {
  if (state.phase !== 'playing') return;
  const dt = BOWLING_STEP_MS;
  state.elapsedMs += dt;
  if (state.timeLimitMs > 0) {
    state.timeLeftMs = Math.max(0, state.timeLeftMs - dt);
    if (state.timeLeftMs <= 0) {
      finishBowling(state, 'time');
      return;
    }
  }
  const ball = state.ball;
  if (ball.phase === 'rolling') {
    ball.rollMs += dt;
    const ax = hookAccel(state, ball);
    // 钩球只作用横向速度，并保持速率近似守恒（轻微摩擦）
    ball.vx += Math.round((ax * dt) / 1000);
    ball.vx = Math.round((ball.vx * 998) / 1000);
    ball.vz = Math.round((ball.vz * 998) / 1000);
    ball.x += Math.round((ball.vx * dt) / 1000);
    ball.z += Math.round((ball.vz * dt) / 1000);

    const edge = BOWLING_LANE_HALF - BOWLING_BALL_RADIUS + 10;
    if (!ball.inGutter && Math.abs(ball.x) > edge) {
      ball.inGutter = true;
      ball.x = Math.sign(ball.x) * BOWLING_GUTTER_X;
      ball.vx = 0;
      ball.spin = 0;
    }
    if (!ball.inGutter && ball.z < -17750 && ball.z > -19500) gatherPinHits(state);
    integratePins(state, dt);
    if (ball.z <= BOWLING_DECK_END_Z) {
      ball.phase = 'done';
      ball.vx = 0;
      ball.vz = 0;
      state.settleMs = 0;
    }
  } else if (ball.phase === 'done') {
    integratePins(state, dt);
    state.settleMs += dt;
    let anyMoving = false;
    for (const p of state.pins) if (p.moving && !p.down) anyMoving = true;
    if (!anyMoving || state.settleMs >= 1500) resolveRoll(state);
  }
}

export function stepBowling(state: BowlingState, dtMs: number): void {
  if (state.phase !== 'playing') return;
  state.accMs += Math.max(0, dtMs);
  let guard = 0;
  while (state.accMs >= BOWLING_STEP_MS && state.phase === 'playing' && guard < 240) {
    state.accMs -= BOWLING_STEP_MS;
    stepFixed(state);
    guard += 1;
  }
}

export function drainBowlingEvents(state: BowlingState): BowlingEvent[] {
  const out = state.events;
  state.events = [];
  return out;
}

// ---------------------------------------------------------------------------
// 引导线 / 落点预测 / 自动建议
// ---------------------------------------------------------------------------

export interface BowlingGuidePoint {
  x: number; // mm
  z: number; // mm
}

/** 用与内核一致的固定步长模拟球路，返回最多 count 个引导点（mm）。 */
export function previewGuide(state: BowlingState, yaw: number, power: number, spin: number, count = BOWLING_GUIDE_POINTS): BowlingGuidePoint[] {
  const frac = GUIDE_FRACTION[state.rules.guide] ?? 1;
  if (frac <= 0 || count <= 0) return [];
  const y = clamp(yaw, -BOWLING_MAX_YAW, BOWLING_MAX_YAW);
  const v0 = launchSpeed(state, power);
  const full: BowlingGuidePoint[] = [];
  {
    const bb: BowlingBall = {
      x: 0,
      z: BOWLING_FOUL_Z + 120,
      vx: Math.round(v0 * dSin(y)),
      vz: -Math.round(v0 * dCos(y)),
      spin: Math.round(clamp(spin, -BOWLING_MAX_SPIN, BOWLING_MAX_SPIN)),
      phase: 'rolling',
      inGutter: false,
      rollMs: 0,
      speed0: v0,
    };
    const stop = BOWLING_FOUL_Z + 120 + (BOWLING_DECK_END_Z + 120 - (BOWLING_FOUL_Z + 120)) * frac;
    let g = 0;
    while (bb.z > stop && g < 400) {
      g += 1;
      bb.rollMs += BOWLING_STEP_MS;
      const ax = hookAccel(state, bb);
      bb.vx += Math.round((ax * BOWLING_STEP_MS) / 1000);
      bb.vx = Math.round((bb.vx * 998) / 1000);
      bb.vz = Math.round((bb.vz * 998) / 1000);
      bb.x += Math.round((bb.vx * BOWLING_STEP_MS) / 1000);
      bb.z += Math.round((bb.vz * BOWLING_STEP_MS) / 1000);
      if (Math.abs(bb.x) > BOWLING_LANE_HALF - BOWLING_BALL_RADIUS + 10) {
        bb.x = Math.sign(bb.x) * BOWLING_GUTTER_X;
        bb.vx = 0;
        bb.spin = 0;
      }
      full.push({ x: bb.x, z: bb.z });
    }
  }
  if (full.length === 0) return [{ x: 0, z: BOWLING_FOUL_Z + 120 }];
  const out: BowlingGuidePoint[] = [];
  for (let i = 1; i <= count; i += 1) {
    const idx = Math.min(full.length - 1, Math.round((i / count) * (full.length - 1)));
    out.push({ x: full[idx]!.x, z: full[idx]!.z });
  }
  return out;
}

export interface ThrowSolution {
  yaw: number;
  power: number;
  spin: number;
  pins: number;
}

function cloneState(state: BowlingState): BowlingState {
  return {
    ...state,
    rules: { ...state.rules },
    rolls: [...state.rolls],
    frameScores: [...state.frameScores],
    pins: state.pins.map((p) => ({ ...p })),
    ball: { ...state.ball },
    lastRoll: { ...state.lastRoll },
    events: [],
  };
}

function drainQuiet(state: BowlingState): void {
  state.events = [];
}

/** 自动托管 / 演示建议：在候选球路里做确定性试投，选击倒瓶数最多的一球。 */
export function suggestThrow(state: BowlingState): ThrowSolution | null {
  if (state.phase !== 'playing' || state.ball.phase !== 'ready') return null;
  const standing = state.pins.filter((p) => !p.down);
  if (standing.length === 0) return null;
  const pinsBefore = standing.length;
  const candidates: Array<[number, number, number]> = [];
  // 第一球：右口袋 / 左口袋 / 正中；后续按剩余瓶中心微调
  if (pinsBefore === 10) {
    // 右口袋细扫（0.002 步长 × 力度 0.04–0.05 档 × 7 档旋转）：能稳定找到 8/9/10 瓶的首选球路
    for (let y = 0.010; y <= 0.0241; y += 0.002) {
      for (const sp of [-1000, -900, -800, -700, -600, -400, 0]) {
        for (const pw of [0.56, 0.62, 0.68, 0.72, 0.76]) candidates.push([y, pw, sp]);
      }
    }
    for (let y = -0.032; y <= -0.0099; y += 0.002) {
      for (const sp of [1000, 900, 800, 600]) {
        for (const pw of [0.6, 0.66, 0.72]) candidates.push([y, pw, sp]);
      }
    }
  } else {
    // 补中 / 后续球：以每枚站立瓶的实际落点为基准，向两侧各扫 4 档偏角再叠加旋转与力度。
    // （旧版只按剩余瓶质心 ±0.012 粗扫：8 瓶残局剩 5/9 号瓶时所有候选都打空，补中必吞 0 瓶。）
    const baseYaws: number[] = [];
    for (const p of standing) {
      const distToPin = Math.max(3000, BOWLING_FOUL_Z + 120 - p.z);
      baseYaws.push(dAtan2(p.x, distToPin));
    }
    const yaws: number[] = [];
    const seenYaw = new Set<number>();
    for (const base of baseYaws) {
      for (const dy of [-0.008, -0.006, -0.004, -0.002, 0, 0.002, 0.004, 0.006, 0.008]) {
        const y = Math.round((base + dy) * 10000) / 10000;
        if (Math.abs(y) > BOWLING_MAX_YAW || seenYaw.has(y)) continue;
        seenYaw.add(y);
        yaws.push(y);
      }
    }
    const seenCand = new Set<string>();
    for (const yaw of yaws) {
      for (const sp of [-800, -400, 0, 400, 800]) {
        for (const pw of [0.56, 0.64, 0.72]) {
          const key = `${yaw}|${pw}|${sp}`;
          if (seenCand.has(key)) continue;
          seenCand.add(key);
          candidates.push([yaw, pw, sp]);
        }
      }
    }
  }
  let best: ThrowSolution | null = null;
  for (const [yaw, power, spin] of candidates) {
    const sim = cloneState(state);
    sim.ball = freshBall();
    // 局部模拟使用同一物理与碰撞，但屏掉事件与结束结算
    if (!throwBall(sim, clamp(yaw, -BOWLING_MAX_YAW, BOWLING_MAX_YAW), power, spin)) continue;
    // 该球倒瓶数直接取本次结算写入的 rolls 末项：resolveRoll 在「一局结束」时会把球瓶复位成 10 瓶，
    // 旧实现用 10 - standingCount(sim) 会把补中 / 第 10 局所有命中都误判成 0 瓶（补中必吞 0 瓶的根因）。
    const rollsBefore = sim.rolls.length;
    let guard = 0;
    while (sim.phase === 'playing' && sim.ball.phase !== 'ready' && sim.rolls.length === rollsBefore && guard < 600) {
      guard += 1;
      stepFixed(sim);
    }
    const rolled = sim.rolls.length > rollsBefore;
    const pins = rolled ? Math.max(0, Math.min(pinsBefore, sim.rolls[rollsBefore] ?? 0)) : 0;
    const settled = rolled || sim.ball.phase === 'ready' || sim.phase === 'ended';
    const score = pins + (settled ? 0 : -100);
    if (!best || score > best.pins) best = { yaw, power, spin, pins: settled ? pins : score };
  }
  drainQuiet(state);
  if (!best) return null;
  return { yaw: best.yaw, power: best.power, spin: best.spin, pins: best.pins };
}


