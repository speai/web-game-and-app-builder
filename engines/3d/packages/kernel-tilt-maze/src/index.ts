// @games3d/kernel-tilt-maze — 「倾斜迷宫 Tilt Maze」确定性内核：倾斜滚球物理 + 机关 + 三模式 + 回放。
// 零依赖（只依赖 core / physics3d / level），不碰 DOM / 时钟 / 随机 / 三角函数；固定 60Hz 步进，同一命令序列逐位可复现。

import { hashState } from '@games3d/core';
import {
  integrateBall2D,
  resolveBodyAabb2D,
  sphereAabb2D,
  type Body2D,
} from '@games3d/physics3d';
import {
  BASE_CLEAR_SCORE,
  STAR_PICKUP_SCORE,
  TILE,
  generateDailyLevel,
  parseLevel,
  starsForCollected,
  timeBonusScore,
  type Cell,
  type LevelSource,
  type LevelTheme,
  type ParsedLevel,
  type ResolvedMover,
} from '@games3d/level';
import { CAMPAIGN_LEVEL_SOURCES } from './levels.js';

export const TILT_KERNEL_VERSION = '0.12.0';
export const TILT_TICK_HZ = 60;
export const TILT_TICK_MS = 1000 / TILT_TICK_HZ;

/** 球半径（世界单位：1 = 1 格） */
export const BALL_RADIUS = 0.32;
/** 满倾斜时的加速度 (格/s²) */
export const TILT_ACCEL = 30;
/** 速度上限 (格/s) */
export const TILT_MAX_SPEED = 8;
/** 线性阻力 (1/s) */
export const TILT_LINEAR_DRAG = 1.6;
/** 撞墙恢复系数 */
export const WALL_RESTITUTION = 0.42;
/** 撞移动挡板恢复系数 */
export const MOVER_RESTITUTION = 0.5;
/** 撞墙切向速度保留比例 */
export const WALL_TANGENT_RETAIN = 0.985;
/** 传送带附加加速度 (格/s²) */
export const CONVEYOR_ACCEL = 15;
/** 倾斜量量化分母：命令与回放都用 1/32 整数格 */
export const TILT_QUANT = 32;
/** 翻板周期中「桥面闭合（可通行）」所占比例；其余时间为空洞 */
export const FLIPPER_BRIDGE_FRACTION = 0.55;
/** 星星拾取半径（球心到星心 XZ 距离） */
export const STAR_PICKUP_RADIUS = 0.42;
/** 限时挑战：初始时间 / 每过一关加时 / 每次落坑扣时 / 时间上限 */
export const TIME_ATTACK_BASE_MS = 45_000;
export const TIME_ATTACK_LEVEL_BONUS_MS = 6_000;
export const TIME_ATTACK_FALL_PENALTY_MS = 4_000;
export const TIME_ATTACK_CAP_MS = 60_000;
/** 移动挡板几何：沿运动轴的半厚、垂直轴的半宽 */
export const MOVER_HALF_THICK = 0.18;
export const MOVER_HALF_WIDTH = 0.38;

export type TiltMazeMode = 'campaign' | 'time-attack' | 'daily';
export type TiltMazePhase = 'playing' | 'won' | 'lost' | 'cleared';
export type TiltEndReason = '' | 'goal' | 'pit' | 'timeup' | 'all-clear';

export interface TiltMazeConfig {
  mode: TiltMazeMode;
  /** campaign / time-attack 的起始关卡（0 起） */
  levelIndex: number;
  /** daily 的日期键 YYYY-MM-DD（其它模式传 ''） */
  dateKey: string;
  /** 倾斜力度倍率（0.5–2；缺省 1） */
  tiltPower: number;
  /** 限时挑战初始时间（ms，15–120 秒；缺省 45 秒） */
  timeBaseMs: number;
  /** 限时挑战过关加时（ms，0–30 秒；缺省 6 秒） */
  timeBonusMs: number;
  /** 限时挑战时间上限（ms；缺省 timeBaseMs + 15 秒，且不小于 timeBaseMs + timeBonusMs） */
  timeCapMs: number;
}

export interface TiltMazeState {
  kernel: string;
  mode: TiltMazeMode;
  levelIndex: number;
  dateKey: string;
  /** 当前关卡（不可变引用；不参与状态哈希） */
  level: ParsedLevel;
  /** 倾斜力度倍率（Studio 玩法参数） */
  tiltPower: number;
  /** 限时挑战参数（与配置一致；advance 加时用） */
  timeBaseMs: number;
  timeBonusMs: number;
  timeCapMs: number;
  ball: { x: number; z: number; vx: number; vz: number };
  tilt: { x: number; z: number };
  /** 已收集星星位掩码 */
  collected: number;
  phase: TiltMazePhase;
  endReason: TiltEndReason;
  /** 本关已走 tick 数 */
  tick: number;
  /** 整轮已走 tick 数（限时模式计时用） */
  runTicks: number;
  /** 限时模式剩余毫秒（非限时模式为 -1） */
  timeLeftMs: number;
  /** 累计得分（含本关已拾取的星星分与通关分） */
  score: number;
  /** 已通关次数（限时模式 = 本局过几关；战役 = 累计过关数） */
  levelsCleared: number;
  /** 落坑次数（战役/每日：本关次数；限时：整局次数） */
  falls: number;
  /** 上一 tick 翻板是否为空洞态（用于发 toggle 事件） */
  flipperWasHole: boolean;
}

export type TiltMazeEventType =
  | 'star'
  | 'bounce'
  | 'mover-hit'
  | 'fall'
  | 'goal'
  | 'flipper-toggle'
  | 'time-up'
  | 'level-clear';

export interface TiltMazeEvent {
  type: TiltMazeEventType;
  tick: number;
  x?: number;
  z?: number;
  index?: number;
  value?: number;
  /** 落坑重生（限时模式）时为 1 */
  respawn?: number;
}

export interface TiltMazeCommand {
  type: 'tilt';
  x: number;
  z: number;
}

export interface StepResult {
  state: TiltMazeState;
  events: TiltMazeEvent[];
}

// ---------------------------------------------------------------------------
// 关卡库
// ---------------------------------------------------------------------------

const campaignCache: ParsedLevel[] = [];

function campaignLevelAt(index: number): ParsedLevel {
  const i = ((index % CAMPAIGN_LEVEL_SOURCES.length) + CAMPAIGN_LEVEL_SOURCES.length) % CAMPAIGN_LEVEL_SOURCES.length;
  let lv = campaignCache[i];
  if (!lv) {
    lv = parseLevel(CAMPAIGN_LEVEL_SOURCES[i]!, { requireSolvable: true });
    campaignCache[i] = lv;
  }
  return lv;
}

const dailyCache = new Map<string, ParsedLevel>();

export function getDailyLevel(dateKey: string): ParsedLevel {
  let lv = dailyCache.get(dateKey);
  if (!lv) {
    lv = parseLevel(generateDailyLevel(dateKey), { requireSolvable: true });
    dailyCache.set(dateKey, lv);
  }
  return lv;
}

export const CAMPAIGN_LEVEL_COUNT = CAMPAIGN_LEVEL_SOURCES.length;
export const CAMPAIGN_LEVEL_META: ReadonlyArray<{ id: string; nameZh: string; nameEn: string; theme: LevelTheme; parMs: number }> =
  CAMPAIGN_LEVEL_SOURCES.map((s) => ({ id: s.id, nameZh: s.nameZh, nameEn: s.nameEn, theme: s.theme, parMs: s.parMs ?? 30_000 }));

export function campaignLevel(index: number): ParsedLevel {
  return campaignLevelAt(index);
}

export function resolveLevel(mode: TiltMazeMode, levelIndex: number, dateKey: string): ParsedLevel {
  if (mode === 'daily') return getDailyLevel(dateKey);
  return campaignLevelAt(levelIndex);
}

export function createTiltMaze(config: Partial<TiltMazeConfig> & { mode: TiltMazeMode }): TiltMazeState {
  const mode = config.mode;
  const dateKey = mode === 'daily' ? String(config.dateKey ?? '1970-01-01') : '';
  const maxIndex = CAMPAIGN_LEVEL_COUNT - 1;
  let levelIndex = Number.isFinite(config.levelIndex) ? Math.trunc(config.levelIndex as number) : 0;
  levelIndex = levelIndex < 0 ? 0 : levelIndex > maxIndex ? maxIndex : levelIndex;
  if (mode === 'daily') levelIndex = 0;
  const level = resolveLevel(mode, levelIndex, dateKey);
  const tiltPower = config.tiltPower !== undefined && Number.isFinite(config.tiltPower) ? Math.max(0.5, Math.min(2, config.tiltPower)) : 1;
  const timeBaseMs = config.timeBaseMs !== undefined && Number.isFinite(config.timeBaseMs) ? Math.max(15_000, Math.min(120_000, Math.round(config.timeBaseMs))) : TIME_ATTACK_BASE_MS;
  const timeBonusMs = config.timeBonusMs !== undefined && Number.isFinite(config.timeBonusMs) ? Math.max(0, Math.min(30_000, Math.round(config.timeBonusMs))) : TIME_ATTACK_LEVEL_BONUS_MS;
  const capFloor = Math.max(timeBaseMs + 15_000, timeBaseMs + timeBonusMs);
  const timeCapMs = config.timeCapMs !== undefined && Number.isFinite(config.timeCapMs) ? Math.max(capFloor, Math.min(180_000, Math.round(config.timeCapMs))) : Math.min(180_000, capFloor);
  const timeLeftMs = mode === 'time-attack' ? timeBaseMs : -1;
  return {
    kernel: TILT_KERNEL_VERSION,
    mode,
    levelIndex,
    dateKey,
    level,
    tiltPower,
    timeBaseMs,
    timeBonusMs,
    timeCapMs,
    ball: { x: level.start.col, z: level.start.row, vx: 0, vz: 0 },
    tilt: { x: 0, z: 0 },
    collected: 0,
    phase: 'playing',
    endReason: '',
    tick: 0,
    runTicks: 0,
    timeLeftMs,
    score: 0,
    levelsCleared: 0,
    falls: 0,
    flipperWasHole: isFlipperHole(level, 0),
  };
}

// ---------------------------------------------------------------------------
// 倾斜与机关几何
// ---------------------------------------------------------------------------

export function quantizeTilt(v: number): number {
  if (!Number.isFinite(v)) return 0;
  const c = v < -1 ? -1 : v > 1 ? 1 : v;
  const q = Math.round(c * TILT_QUANT) / TILT_QUANT;
  return Object.is(q, -0) ? 0 : q;
}

/** 规范化倾斜向量：分量量化到 1/32 并 clamp 到 [-1,1]，总长度不超过 1 */
export function normalizeTilt(x: number, z: number): { x: number; z: number } {
  let qx = quantizeTilt(x);
  let qz = quantizeTilt(z);
  const len2 = qx * qx + qz * qz;
  if (len2 > 1) {
    const k = (1 / Math.sqrt(len2)) * (1 - 1 / (TILT_QUANT * 2));
    qx = quantizeTilt(qx * k);
    qz = quantizeTilt(qz * k);
    // 量化向上取整可能让总长又略超 1：逐步下调分量，保证 |tilt| <= 1（确定性循环）
    const step = 1 / TILT_QUANT;
    for (let guard = 0; guard < 4 * TILT_QUANT && qx * qx + qz * qz > 1; guard += 1) {
      if (Math.abs(qx) >= Math.abs(qz)) qx = quantizeTilt(qx - Math.sign(qx) * step);
      else qz = quantizeTilt(qz - Math.sign(qz) * step);
    }
  }
  return { x: qx, z: qz };
}

export function makeTiltCommand(x: number, z: number): TiltMazeCommand {
  const t = normalizeTilt(x, z);
  return { type: 'tilt', x: t.x, z: t.z };
}

/** 翻板此刻是否为空洞（不可通行）：phase ∈ [0, FLIPPER_BRIDGE_FRACTION) 时是桥，其余是洞 */
export function isFlipperHole(level: ParsedLevel, ms: number): boolean {
  if (level.flippers.length === 0) return false;
  const period = level.flipperPeriodMs;
  const u = (((ms + level.flipperPhaseMs) % period) + period) % period / period;
  return u >= FLIPPER_BRIDGE_FRACTION;
}

/** 翻板处于桥面（可通行）状态的剩余毫秒数：用于 UI 提示与「等桥」玩法；-1 表示当前是空洞 */
export function flipperBridgeRemainMs(level: ParsedLevel, ms: number): number {
  if (level.flippers.length === 0) return -1;
  const period = level.flipperPeriodMs;
  const u = ((((ms + level.flipperPhaseMs) % period) + period) % period) / period;
  if (u >= FLIPPER_BRIDGE_FRACTION) return -1;
  return (FLIPPER_BRIDGE_FRACTION - u) * period;
}

export interface MoverPose {
  cx: number;
  cz: number;
  svx: number;
  svz: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** 三角波往返：u∈[0,1) → s∈[0,1]；半程后折返。 */
export function moverPose(m: ResolvedMover, ms: number): MoverPose {
  const period = m.periodMs;
  const raw = (((ms + m.phaseMs) % period) + period) % period;
  const u = raw / period;
  const tri = 1 - Math.abs(2 * u - 1);
  const dirSign = u < 0.5 ? 1 : -1;
  const speed = (2 * m.range * 1000) / period * dirSign; // 格/s
  if (m.axis === 'x') {
    const cx = m.col + m.range * tri;
    const cz = m.row;
    return {
      cx,
      cz,
      svx: speed,
      svz: 0,
      minX: cx - MOVER_HALF_THICK,
      maxX: cx + MOVER_HALF_THICK,
      minZ: cz - MOVER_HALF_WIDTH,
      maxZ: cz + MOVER_HALF_WIDTH,
    };
  }
  const cx = m.col;
  const cz = m.row + m.range * tri;
  return {
    cx,
    cz,
    svx: 0,
    svz: speed,
    minX: cx - MOVER_HALF_WIDTH,
    maxX: cx + MOVER_HALF_WIDTH,
    minZ: cz - MOVER_HALF_THICK,
    maxZ: cz + MOVER_HALF_THICK,
  };
}

/** 本关已进行毫秒数 */
export function elapsedMs(state: TiltMazeState): number {
  return (state.tick * 1000) / TILT_TICK_HZ;
}

export function popCount(n: number): number {
  let c = 0;
  let v = n >>> 0;
  while (v) {
    v &= v - 1;
    c += 1;
  }
  return c;
}

export function collectedCount(state: TiltMazeState): number {
  return popCount(state.collected);
}

/** 当前关卡若此刻通关能拿到的评星（1..3） */
export function potentialStars(state: TiltMazeState): 1 | 2 | 3 {
  return starsForCollected(collectedCount(state));
}

// ---------------------------------------------------------------------------
// 步进
// ---------------------------------------------------------------------------

function tileAt(level: ParsedLevel, col: number, row: number): string {
  if (row < 0 || col < 0 || row >= level.height || col >= level.width) return TILE.wall;
  return level.tiles[row]![col]!;
}

/**
 * 推进 1 tick（1/60 s）：先应用本 tick 的倾斜命令（最后一条生效），再积分与碰撞、判定机关/星星/终点/时间。
 * 非 playing 状态原样返回（无事件）。纯函数：不改入参。
 */
export function stepTiltMaze(state: TiltMazeState, commands: readonly TiltMazeCommand[] = []): StepResult {
  const events: TiltMazeEvent[] = [];
  if (state.phase !== 'playing') return { state, events };
  const level = state.level;
  const tick = state.tick;
  const ms = (tick * 1000) / TILT_TICK_HZ;
  const dt = 1 / TILT_TICK_HZ;
  const timeAttack = state.mode === 'time-attack';

  let tilt = state.tilt;
  for (const cmd of commands) {
    if (cmd && cmd.type === 'tilt') tilt = normalizeTilt(cmd.x, cmd.z);
  }

  // ---- 限时模式：先扣时，时间耗尽直接失败 ----
  let timeLeft = state.timeLeftMs;
  if (timeAttack) {
    timeLeft -= 1000 * dt;
    if (timeLeft <= 0) {
      events.push({ type: 'time-up', tick });
      return {
        state: { ...state, tilt, tick: tick + 1, runTicks: state.runTicks + 1, timeLeftMs: 0, phase: 'lost', endReason: 'timeup' },
        events,
      };
    }
  }

  // ---- 积分 + 传送带 ----
  const body: Body2D = { x: state.ball.x, z: state.ball.z, vx: state.ball.vx, vz: state.ball.vz, r: BALL_RADIUS };
  let ax = tilt.x * TILT_ACCEL * state.tiltPower;
  let az = tilt.z * TILT_ACCEL * state.tiltPower;
  {
    const c0 = Math.round(body.x);
    const r0 = Math.round(body.z);
    const ch = tileAt(level, c0, r0);
    if (ch === TILE.convRight) ax += CONVEYOR_ACCEL;
    else if (ch === TILE.convLeft) ax -= CONVEYOR_ACCEL;
    else if (ch === TILE.convUp) az -= CONVEYOR_ACCEL;
    else if (ch === TILE.convDown) az += CONVEYOR_ACCEL;
  }
  integrateBall2D(body, ax, az, dt, { maxSpeed: TILT_MAX_SPEED, linearDrag: TILT_LINEAR_DRAG });

  // ---- 墙碰撞（逐墙最近点；网格规模 ≤ 13×11，直接全量遍历） ----
  for (const w of level.walls) {
    const c = sphereAabb2D(body.x, body.z, body.r, w.col - 0.5, w.col + 0.5, w.row - 0.5, w.row + 0.5);
    if (!c.hit) continue;
    const impact = -(body.vx * c.nx + body.vz * c.nz);
    resolveBodyAabb2D(body, w.col - 0.5, w.col + 0.5, w.row - 0.5, w.row + 0.5, {
      restitution: WALL_RESTITUTION,
      tangentRetain: WALL_TANGENT_RETAIN,
    });
    if (impact > 1.0) events.push({ type: 'bounce', tick, x: w.col, z: w.row, value: Math.round(impact * 100) / 100 });
  }

  // ---- 移动挡板碰撞 ----
  for (const m of level.movers) {
    const pose = moverPose(m, ms);
    const c = sphereAabb2D(body.x, body.z, body.r, pose.minX, pose.maxX, pose.minZ, pose.maxZ);
    if (!c.hit) continue;
    const impact = -((body.vx - pose.svx) * c.nx + (body.vz - pose.svz) * c.nz);
    resolveBodyAabb2D(body, pose.minX, pose.maxX, pose.minZ, pose.maxZ, {
      restitution: MOVER_RESTITUTION,
      svx: pose.svx,
      svz: pose.svz,
    });
    if (impact > 0.6) events.push({ type: 'mover-hit', tick, x: pose.cx, z: pose.cz, value: Math.round(impact * 100) / 100 });
  }

  // ---- 格子判定（用步进后的时间评估翻板相位） ----
  const nextTick = tick + 1;
  const msAfter = (nextTick * 1000) / TILT_TICK_HZ;
  const col = Math.round(body.x);
  const row = Math.round(body.z);
  const ch = tileAt(level, col, row);
  const holeNow = isFlipperHole(level, msAfter);
  const nextBase = {
    tilt,
    tick: nextTick,
    runTicks: state.runTicks + 1,
    flipperWasHole: holeNow,
  };

  if (level.flippers.length > 0 && holeNow !== state.flipperWasHole) {
    events.push({ type: 'flipper-toggle', tick: nextTick, value: holeNow ? 1 : 0 });
  }

  const fallen = ch === TILE.pit || (ch === TILE.flipper && holeNow);
  if (fallen) {
    events.push({ type: 'fall', tick: nextTick, x: body.x, z: body.z, index: -1 });
    if (timeAttack) {
      // 限时模式：扣时重生，不终止本局
      timeLeft -= TIME_ATTACK_FALL_PENALTY_MS;
      if (timeLeft <= 0) {
        events.push({ type: 'time-up', tick: nextTick });
        return {
          state: {
            ...state,
            ...nextBase,
            timeLeftMs: 0,
            falls: state.falls + 1,
            phase: 'lost',
            endReason: 'timeup',
          },
          events,
        };
      }
      return {
        state: {
          ...state,
          ...nextBase,
          timeLeftMs: timeLeft,
          falls: state.falls + 1,
          ball: { x: level.start.col, z: level.start.row, vx: 0, vz: 0 },
        },
        events,
      };
    }
    return {
      state: {
        ...state,
        ...nextBase,
        falls: state.falls + 1,
        ball: { x: body.x, z: body.z, vx: 0, vz: 0 },
        phase: 'lost',
        endReason: 'pit',
      },
      events,
    };
  }

  // ---- 星星拾取 ----
  let collected = state.collected;
  let score = state.score;
  for (let i = 0; i < level.stars.length; i += 1) {
    const s = level.stars[i]!;
    if (collected & (1 << i)) continue;
    const dx = body.x - s.col;
    const dz = body.z - s.row;
    if (dx * dx + dz * dz <= STAR_PICKUP_RADIUS * STAR_PICKUP_RADIUS) {
      collected |= 1 << i;
      score += STAR_PICKUP_SCORE;
      events.push({ type: 'star', tick: nextTick, x: s.col, z: s.row, index: i });
    }
  }

  // ---- 终点 ----
  if (ch === TILE.goal) {
    const count = popCount(collected);
    const stars = starsForCollected(count);
    const bonus = timeBonusScore(level.parMs, msAfter);
    score += BASE_CLEAR_SCORE + bonus;
    events.push({ type: 'goal', tick: nextTick, index: stars, value: bonus, x: level.goal.col, z: level.goal.row });
    events.push({ type: 'level-clear', tick: nextTick, index: stars, value: bonus });
    return {
      state: {
        ...state,
        ...nextBase,
        ball: { x: body.x, z: body.z, vx: body.vx, vz: body.vz },
        collected,
        score,
        timeLeftMs: timeAttack ? timeLeft : -1,
        phase: 'won',
        endReason: 'goal',
        levelsCleared: state.levelsCleared + 1,
      },
      events,
    };
  }

  return {
    state: {
      ...state,
      ...nextBase,
      ball: { x: body.x, z: body.z, vx: body.vx, vz: body.vz },
      collected,
      score,
      timeLeftMs: timeAttack ? timeLeft : -1,
    },
    events,
  };
}

/**
 * 过关后进入下一关：
 * - campaign：下一关；已是最后一关则返回 phase='cleared'（endReason='all-clear'）
 * - time-attack：循环下一关并把剩余时间 +6s（上限 60s）
 * - daily：无下一关，原样返回
 */
export function advanceTiltMaze(state: TiltMazeState): TiltMazeState {
  if (state.phase !== 'won' || state.endReason !== 'goal') return state;
  if (state.mode === 'daily') return state;
  const nextIndex = state.levelIndex + 1;
  if (state.mode === 'campaign' && nextIndex >= CAMPAIGN_LEVEL_COUNT) {
    return { ...state, phase: 'cleared', endReason: 'all-clear' };
  }
  const wrapped = ((nextIndex % CAMPAIGN_LEVEL_COUNT) + CAMPAIGN_LEVEL_COUNT) % CAMPAIGN_LEVEL_COUNT;
  const level = campaignLevelAt(wrapped);
  const timeLeftMs =
    state.mode === 'time-attack' ? Math.min(state.timeLeftMs + state.timeBonusMs, state.timeCapMs) : -1;
  return {
    ...state,
    levelIndex: wrapped,
    level,
    ball: { x: level.start.col, z: level.start.row, vx: 0, vz: 0 },
    tilt: { x: 0, z: 0 },
    collected: 0,
    phase: 'playing',
    endReason: '',
    tick: 0,
    timeLeftMs,
    flipperWasHole: isFlipperHole(level, 0),
  };
}

/** 重试本关（战役 / 每日 落坑后）：分数回退到本关开始时的基数、球回起点、计时清零 */
export function retryTiltMaze(state: TiltMazeState, scoreBase: number): TiltMazeState {
  const level = state.level;
  if (state.mode === 'time-attack') {
    return {
      ...state,
      ball: { x: level.start.col, z: level.start.row, vx: 0, vz: 0 },
      tilt: { x: 0, z: 0 },
      tick: 0,
      phase: 'playing',
      endReason: '',
      flipperWasHole: isFlipperHole(level, 0),
    };
  }
  return {
    ...state,
    ball: { x: level.start.col, z: level.start.row, vx: 0, vz: 0 },
    tilt: { x: 0, z: 0 },
    collected: 0,
    tick: 0,
    score: scoreBase,
    phase: 'playing',
    endReason: '',
    flipperWasHole: isFlipperHole(level, 0),
  };
}

// ---------------------------------------------------------------------------
// 回放（确定性验证）
// ---------------------------------------------------------------------------

export interface TiltReplayCommand {
  /** 生效 tick（即执行 step 时 state.tick 的值） */
  t: number;
  /** 量化整数（-32..32） */
  ix: number;
  iz: number;
}

export interface TiltReplay {
  v: number;
  mode: TiltMazeMode;
  levelIndex: number;
  dateKey: string;
  ticks: number;
  cmds: TiltReplayCommand[];
  hash: string;
}

/** 状态哈希：只覆盖可变的确定性字段（不含 level 对象） */
export function tiltStateHash(state: TiltMazeState): string {
  return hashState({
    mode: state.mode,
    levelIndex: state.levelIndex,
    dateKey: state.dateKey,
    levelId: state.level.id,
    ball: state.ball,
    tilt: state.tilt,
    collected: state.collected,
    phase: state.phase,
    endReason: state.endReason,
    tick: state.tick,
    runTicks: state.runTicks,
    timeLeftMs: state.timeLeftMs,
    score: state.score,
    levelsCleared: state.levelsCleared,
    falls: state.falls,
  });
}

export function encodeTiltReplay(state: TiltMazeState, cmds: readonly TiltReplayCommand[]): string {
  const replay: TiltReplay = {
    v: 1,
    mode: state.mode,
    levelIndex: state.levelIndex,
    dateKey: state.dateKey,
    ticks: state.tick,
    cmds: cmds.slice(),
    hash: tiltStateHash(state),
  };
  return JSON.stringify(replay);
}

export function decodeTiltReplay(json: string): TiltReplay | null {
  try {
    const raw = JSON.parse(json) as Partial<TiltReplay>;
    if (!raw || raw.v !== 1) return null;
    if (raw.mode !== 'campaign' && raw.mode !== 'time-attack' && raw.mode !== 'daily') return null;
    if (!Number.isInteger(raw.ticks) || (raw.ticks as number) < 0 || (raw.ticks as number) > 60 * 60 * 30) return null;
    if (!Array.isArray(raw.cmds)) return null;
    const cmds: TiltReplayCommand[] = [];
    for (const c of raw.cmds) {
      if (!c || !Number.isInteger(c.t) || !Number.isInteger(c.ix) || !Number.isInteger(c.iz)) return null;
      if (Math.abs(c.ix) > TILT_QUANT || Math.abs(c.iz) > TILT_QUANT) return null;
      cmds.push({ t: c.t, ix: c.ix, iz: c.iz });
    }
    cmds.sort((a, b) => a.t - b.t);
    return {
      v: 1,
      mode: raw.mode,
      levelIndex: Number.isInteger(raw.levelIndex) ? (raw.levelIndex as number) : 0,
      dateKey: typeof raw.dateKey === 'string' ? raw.dateKey : '',
      ticks: raw.ticks as number,
      cmds,
      hash: typeof raw.hash === 'string' ? raw.hash : '',
    };
  } catch {
    return null;
  }
}

/** 重放单关记录：从零状态跑 ticks 步，在每个 tick 注入记录中的倾斜命令（同 tick 最后一条生效）。 */
export function runTiltReplay(replay: TiltReplay): TiltMazeState {
  let state = createTiltMaze({ mode: replay.mode, levelIndex: replay.levelIndex, dateKey: replay.dateKey });
  let ci = 0;
  const cmds = replay.cmds;
  for (let i = 0; i < replay.ticks; i += 1) {
    if (state.tick >= replay.ticks) break;
    let command: TiltMazeCommand | null = null;
    while (ci < cmds.length && cmds[ci]!.t <= state.tick) {
      const c = cmds[ci]!;
      if (c.t === state.tick) command = { type: 'tilt', x: c.ix / TILT_QUANT, z: c.iz / TILT_QUANT };
      ci += 1;
    }
    state = stepTiltMaze(state, command ? [command] : []).state;
  }
  return state;
}

export function verifyTiltReplay(json: string): { ok: boolean; reason?: string; state?: TiltMazeState } {
  const replay = decodeTiltReplay(json);
  if (!replay) return { ok: false, reason: 'decode-failed' };
  const state = runTiltReplay(replay);
  const hash = tiltStateHash(state);
  if (replay.hash && hash !== replay.hash) return { ok: false, reason: `hash-mismatch ${hash} != ${replay.hash}`, state };
  return { ok: true, state };
}

// ---------------------------------------------------------------------------
// 辅助查询
// ---------------------------------------------------------------------------

/** 关卡内各类可通行格子（给渲染层摆 tile 用）：wall / floor / pit / conveyor / flipper 分开列 */
export function levelCellList(level: ParsedLevel): {
  walls: Cell[];
  floors: Cell[];
  pits: Cell[];
  conveyors: Array<Cell & { dx: number; dz: number }>;
  flippers: Cell[];
  stars: Cell[];
  start: Cell;
  goal: Cell;
} {
  const floors: Cell[] = [];
  for (let r = 0; r < level.height; r += 1) {
    for (let c = 0; c < level.width; c += 1) {
      const ch = level.tiles[r]![c]!;
      if (ch === TILE.wall || ch === TILE.pit) continue;
      if (ch === TILE.flipper) continue;
      if (ch === TILE.convRight || ch === TILE.convLeft || ch === TILE.convUp || ch === TILE.convDown) continue;
      floors.push({ col: c, row: r });
    }
  }
  return {
    walls: level.walls.slice(),
    floors,
    pits: level.pits.slice(),
    conveyors: level.conveyors.slice(),
    flippers: level.flippers.slice(),
    stars: level.stars.slice(),
    start: level.start,
    goal: level.goal,
  };
}

/** 关卡在某一时刻的全部机关位姿（渲染同步用） */
export function levelMoverPoses(level: ParsedLevel, ms: number): MoverPose[] {
  return level.movers.map((m) => moverPose(m, ms));
}

export type { LevelSource, ParsedLevel, LevelTheme };