// 高空跳台（hop-platform · Sky Hopper）确定性 60Hz 平台跳跃内核。
// 纯状态机：不依赖 DOM / 时钟 / Math.random / 存储 / 网络；日期键、种子由 app 层传入。
// 同一 seed + 同一串输入 ⇒ 恒等状态（每日挑战、自动托管、确定性重放与单测都依赖这一点）。
// 关卡来自 @games3d/level 的 ASCII 关卡包（平台 / 弹簧 / 移动平台 / 星星 / 终点），
// 无尽与每日由本内核按确定性 RNG 逐行程序化生成。

import { fnv1a32, nextInt, type RngState } from '@games3d/core';
import { dSin } from '@games3d/math3d';
import {
  PLATFORM_CELL,
  PLATFORM_DOUBLE_V,
  PLATFORM_GRAVITY,
  PLATFORM_GOAL_R,
  PLATFORM_JUMP_V,
  PLATFORM_LEVEL_PACK,
  PLATFORM_LEVEL_WIDTH,
  PLATFORM_MOVE_SPEED,
  PLATFORM_ROW_H,
  PLATFORM_SPRING_V,
  parsePlatformLevel,
  platformColX,
  platformRowY,
  type PlatformDef,
  type PlatformLevelSource,
  type PlatformWorld,
} from '@games3d/level';

export { PLATFORM_SPRING_V as HOP_SPRING_V } from '@games3d/level';
export const HOP_KERNEL_VERSION = '0.12.0';
export const HOP_STEP_MS = 1000 / 60;
export const HOP_PLAYER_R = 0.32;
export const HOP_COYOTE_MS = 90;
export const HOP_BUFFER_MS = 110;
export const HOP_WORLD_HALF = 10.1;
export const HOP_MAX_FALL_V = 26;
export const HOP_LEVEL_TIME_FLOOR_MS = 60_000;
export const HOP_DAILY_MS = 60_000;
export const HOP_ENDLESS_LIVES = 3;
export const HOP_ENDLESS_STARS_EVERY = 2;
export const HOP_ROW_WORLD_SPAN = 9;
export const HOP_FALL_DEPTH = 8.5;
export const HOP_PLATFORM_PAD = 0.26;
export const HOP_STAR_RX = 0.62;
export const HOP_STAR_RY = 0.68;
export const HOP_GOAL_RX = 0.72;
export const HOP_GOAL_RY = 0.78;

export type HopMode = 'level' | 'endless' | 'daily';
export type HopEndReason = 'clear' | 'fall' | 'timeout' | 'lives' | null;
export type HopAnim = 'idle' | 'jump' | 'fall' | 'land';

export interface HopInput {
  left: boolean;
  right: boolean;
  jump: boolean;
}

export const HOP_IDLE_INPUT: Readonly<HopInput> = Object.freeze({ left: false, right: false, jump: false });

export type HopEvent =
  | { type: 'levelStart'; mode: HopMode; levelIndex: number; world: PlatformWorld }
  | { type: 'jump'; x: number; y: number; double: boolean }
  | { type: 'land'; x: number; y: number; impact: number; platformId: string }
  | { type: 'spring'; x: number; y: number; platformId: string }
  | { type: 'star'; x: number; y: number; index: number; total: number }
  | { type: 'goal'; x: number; y: number }
  | { type: 'fall'; x: number; y: number; livesLeft: number }
  | { type: 'respawn'; x: number; y: number; livesLeft: number }
  | { type: 'finish'; reason: Exclude<HopEndReason, null>; score: number; rating: number; levelIndex: number };

export interface HopPlatform extends PlatformDef {
  baseX: number;
  vx: number;
}

export interface HopStar {
  id: string;
  col: number;
  row: number;
  x: number;
  y: number;
  collected: boolean;
}

export interface HopGoal {
  col: number;
  row: number;
  x: number;
  y: number;
}

export interface HopPlayer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  groundId: string;
  coyoteMs: number;
  jumpBufferMs: number;
  jumpsLeft: number;
  facing: -1 | 1;
  anim: HopAnim;
  landMs: number;
}

export interface HopState {
  version: string;
  seed: number;
  rng: RngState;
  mode: HopMode;
  phase: 'idle' | 'playing' | 'ended';
  endReason: HopEndReason;
  levelIndex: number;
  levelId: string;
  world: PlatformWorld;
  elapsedMs: number;
  accMs: number;
  tick: number;
  timeLimitMs: number;
  timeLeftMs: number;
  parMs: number;
  player: HopPlayer;
  platforms: HopPlatform[];
  stars: HopStar[];
  goal: HopGoal | null;
  lives: number;
  maxLives: number;
  score: number;
  collectedStars: number;
  totalStars: number;
  maxRow: number;
  maxHeightM: number;
  highestY: number;
  startTopY: number;
  checkpointPlatformId: string;
  rating: number;
  clearTimeMs: number;
  allowDoubleJump: boolean;
  doubleJumpOption: boolean;
  movingEnabled: boolean;
  endless: { generatedRow: number; prevCenterCol: number };
  stats: { jumps: number; doubleJumps: number; springs: number; falls: number; stars: number; landings: number };
  events: HopEvent[];
  prevJump: boolean;
  checksum: number;
  autoTargetId: string;
  autoAnchorRow: number;
}

export interface StartHopOptions {
  mode?: HopMode;
  levelIndex?: number;
  levelSource?: PlatformLevelSource;
  seed?: number;
  dateKey?: string;
  lives?: number;
  allowDoubleJump?: boolean;
  movingEnabled?: boolean;
}

export function localDateKey(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function hopDailySeed(dateKey: string): number {
  const h = fnv1a32(`hop-daily:${dateKey}`);
  return (h >>> 0) || 1;
}

export function createHopState(seed = 1): HopState {
  return {
    version: HOP_KERNEL_VERSION,
    seed: (seed >>> 0) || 1,
    rng: (seed >>> 0) || 1,
    mode: 'level',
    phase: 'idle',
    endReason: null,
    levelIndex: 0,
    levelId: '',
    world: 0,
    elapsedMs: 0,
    accMs: 0,
    tick: 0,
    timeLimitMs: 0,
    timeLeftMs: 0,
    parMs: 30_000,
    player: {
      x: 0,
      y: HOP_PLAYER_R,
      vx: 0,
      vy: 0,
      grounded: false,
      groundId: '',
      coyoteMs: 0,
      jumpBufferMs: 0,
      jumpsLeft: 0,
      facing: 1,
      anim: 'idle',
      landMs: 0,
    },
    platforms: [],
    stars: [],
    goal: null,
    lives: HOP_ENDLESS_LIVES,
    maxLives: HOP_ENDLESS_LIVES,
    score: 0,
    collectedStars: 0,
    totalStars: 0,
    maxRow: 0,
    maxHeightM: 0,
    highestY: HOP_PLAYER_R,
    startTopY: 0,
    checkpointPlatformId: '',
    rating: 0,
    clearTimeMs: 0,
    allowDoubleJump: true,
    doubleJumpOption: true,
    movingEnabled: true,
    endless: { generatedRow: 0, prevCenterCol: 6 },
    stats: { jumps: 0, doubleJumps: 0, springs: 0, falls: 0, stars: 0, landings: 0 },
    events: [],
    prevJump: false,
    checksum: 0,
    autoTargetId: '',
    autoAnchorRow: 0,
  };
}

function clonePlatform(p: PlatformDef): HopPlatform {
  const moving = p.kind === 'moving';
  return { ...p, baseX: p.x, vx: 0, amp: moving ? p.amp : 0 };
}

function movingX(p: HopPlatform, timeSec: number): number {
  return p.baseX + dSin(timeSec * p.omega + p.phase) * p.amp;
}

/** 程序化生成无尽 / 每日爬塔的下一行（确定性：只读 state.rng 与 state.endless.prevCenterCol）。 */
function appendEndlessRow(state: HopState): void {
  const row = state.endless.generatedRow + 1;
  const stepPick = nextInt(state.rng, 5);
  state.rng = stepPick.state;
  const delta = stepPick.value - 2; // -2..2 格
  let centerCol = Math.max(2, Math.min(PLATFORM_LEVEL_WIDTH - 3, state.endless.prevCenterCol + delta));
  if (centerCol === state.endless.prevCenterCol) centerCol = Math.max(2, Math.min(PLATFORM_LEVEL_WIDTH - 3, centerCol + (delta >= 0 ? 1 : -1)));
  const isSpring = row >= 5 && row % 6 === 0;
  const isMoving = !isSpring && state.movingEnabled && row >= 4 && row % 4 === 0;
  const width = isSpring ? 1 : isMoving ? 2 : row % 5 === 0 ? 3 : 2;
  centerCol = Math.max(Math.ceil(width / 2), Math.min(PLATFORM_LEVEL_WIDTH - 1 - Math.ceil(width / 2), centerCol));
  const col = centerCol - Math.floor(width / 2);
  const centerX = platformColX(centerCol, PLATFORM_LEVEL_WIDTH);
  const kind = isSpring ? 'spring' : isMoving ? 'moving' : 'solid';
  const id = `e-${row}`;
  const pf: HopPlatform = {
    id,
    kind,
    x: centerX,
    baseX: centerX,
    vx: 0,
    y: platformRowY(row),
    w: width * PLATFORM_CELL,
    row,
    col,
    amp: isMoving ? 2.0 : 0,
    omega: isMoving ? 1.05 + (row % 3) * 0.16 : 0,
    phase: isMoving ? (row % 7) * 1.7 : 0,
  };
  state.platforms.push(pf);
  if (row % HOP_ENDLESS_STARS_EVERY === 0 && row >= 2) {
    state.stars.push({ id: `estar-${row}`, col: centerCol, row, x: centerX, y: platformRowY(row) + 0.85, collected: false });
    state.totalStars += 1;
  }
  state.endless.generatedRow = row;
  state.endless.prevCenterCol = centerCol;
}

function ensureEndlessRows(state: HopState, uptoRow: number): void {
  const cap = Math.min(600, uptoRow);
  while (state.endless.generatedRow < cap) appendEndlessRow(state);
}

export function startHopPlatform(state: HopState, opts: StartHopOptions = {}): HopState {
  // 保留同一个对象引用，彻底重置全部字段
  const fresh = createHopState(opts.seed ?? state.seed ?? 1);
  Object.assign(state, fresh);
  const mode: HopMode = opts.mode ?? 'level';
  state.mode = mode;
  state.doubleJumpOption = opts.allowDoubleJump !== false;
  state.allowDoubleJump = state.doubleJumpOption;
  state.movingEnabled = opts.movingEnabled !== false;
  state.phase = 'playing';
  state.endReason = null;
  state.events = [];
  state.prevJump = false;
  state.accMs = 0;
  state.tick = 0;
  state.autoTargetId = '';
  state.autoAnchorRow = 0;

  if (mode === 'level') {
    const idx = Math.max(0, Math.min(PLATFORM_LEVEL_PACK.length - 1, opts.levelIndex ?? 0));
    const src = opts.levelSource ?? PLATFORM_LEVEL_PACK[idx]!;
    const parsed = parsePlatformLevel(src);
    state.levelIndex = idx;
    state.levelId = parsed.id;
    state.world = parsed.world;
    state.parMs = parsed.parMs;
    state.timeLimitMs = Math.max(HOP_LEVEL_TIME_FLOOR_MS, parsed.parMs * 3);
    state.timeLeftMs = state.timeLimitMs;
    state.platforms = parsed.platforms.map(clonePlatform);
    state.stars = parsed.stars.map((s) => ({ ...s, collected: false }));
    state.totalStars = state.stars.length;
    state.goal = { ...parsed.goal };
    state.lives = 1;
    state.maxLives = 1;
    const startPf = state.platforms.find((p) => p.id === parsed.start.platformId)!;
    state.startTopY = startPf.y;
    state.checkpointPlatformId = startPf.id;
    state.player.x = parsed.start.x;
    state.player.y = startPf.y + HOP_PLAYER_R + 0.01;
    state.player.grounded = true;
    state.player.groundId = startPf.id;
    state.player.coyoteMs = HOP_COYOTE_MS;
    state.player.jumpsLeft = state.allowDoubleJump ? 1 : 0;
    state.maxRow = startPf.row;
    state.maxHeightM = 0;
    state.highestY = state.player.y;
    state.seed = (opts.seed ?? 1) >>> 0 || 1;
  } else {
    const dateKey = opts.dateKey ?? '2026-01-01';
    state.seed = mode === 'daily' ? hopDailySeed(dateKey) : (opts.seed ?? 1) >>> 0 || 1;
    state.rng = state.seed;
    state.levelIndex = 0;
    state.levelId = mode === 'daily' ? `daily-${dateKey}` : `endless-${state.seed}`;
    state.world = 0;
    state.parMs = mode === 'daily' ? HOP_DAILY_MS : 0;
    state.timeLimitMs = mode === 'daily' ? HOP_DAILY_MS : -1;
    state.timeLeftMs = mode === 'daily' ? HOP_DAILY_MS : -1;
    state.lives = Math.max(1, opts.lives ?? HOP_ENDLESS_LIVES);
    state.maxLives = state.lives;
    state.goal = null;
    state.endless = { generatedRow: 0, prevCenterCol: 6 };
    const startPf: HopPlatform = {
      id: 'e-0',
      kind: 'solid',
      x: platformColX(6, PLATFORM_LEVEL_WIDTH),
      baseX: platformColX(6, PLATFORM_LEVEL_WIDTH),
      vx: 0,
      y: platformRowY(0),
      w: 3 * PLATFORM_CELL,
      row: 0,
      col: 5,
      amp: 0,
      omega: 0,
      phase: 0,
    };
    state.platforms = [startPf];
    state.stars = [];
    state.totalStars = 0;
    state.startTopY = 0;
    state.checkpointPlatformId = startPf.id;
    state.player.x = 0;
    state.player.y = HOP_PLAYER_R + 0.01;
    state.player.grounded = true;
    state.player.groundId = startPf.id;
    state.player.coyoteMs = HOP_COYOTE_MS;
    state.player.jumpsLeft = state.allowDoubleJump ? 1 : 0;
    state.maxRow = 0;
    state.maxHeightM = 0;
    state.highestY = state.player.y;
    ensureEndlessRows(state, 16);
  }
  state.checksum = fnv1a32(`${state.seed}|${state.mode}|${state.levelIndex}`);
  state.events.push({ type: 'levelStart', mode: state.mode, levelIndex: state.levelIndex, world: state.world });
  return state;
}

export function drainHopEvents(state: HopState): HopEvent[] {
  if (state.events.length === 0) return [];
  const out = state.events;
  state.events = [];
  return out;
}

function findPlatform(state: HopState, id: string): HopPlatform | undefined {
  return state.platforms.find((p) => p.id === id);
}

function setAnim(state: HopState): void {
  const p = state.player;
  if (p.grounded) p.anim = p.landMs > 0 ? 'land' : 'idle';
  else p.anim = p.vy > 0 ? 'jump' : 'fall';
}

function updateScore(state: HopState): void {
  if (state.mode === 'level') return;
  state.score = state.maxRow * 20 + state.stats.stars * 50;
  state.maxHeightM = Math.max(0, state.maxRow * PLATFORM_ROW_H);
}

function finish(state: HopState, reason: Exclude<HopEndReason, null>): void {
  if (state.phase === 'ended') return;
  state.phase = 'ended';
  state.endReason = reason;
  if (reason === 'clear') {
    const allStars = state.totalStars > 0 && state.collectedStars >= state.totalStars;
    const inPar = state.elapsedMs <= state.parMs;
    const rating = 1 + (allStars ? 1 : 0) + (inPar ? 1 : 0);
    state.rating = rating;
    state.clearTimeMs = state.elapsedMs;
    const timeBonus = Math.max(0, Math.round((state.parMs - state.elapsedMs) / 1000)) * 30;
    state.score = 1000 + state.collectedStars * 250 + timeBonus + rating * 100;
    state.events.push({ type: 'goal', x: state.goal?.x ?? state.player.x, y: state.goal?.y ?? state.player.y });
  } else if (reason === 'fall' || reason === 'timeout') {
    if (state.mode === 'level') {
      state.rating = 0;
      state.score = state.collectedStars * 50;
    } else {
      updateScore(state);
    }
  }
  state.events.push({ type: 'finish', reason, score: state.score, rating: state.rating, levelIndex: state.levelIndex });
}

function respawn(state: HopState): void {
  let pf = findPlatform(state, state.checkpointPlatformId);
  if (!pf || pf.kind === 'spring') {
    pf = [...state.platforms].reverse().find((p) => p.kind !== 'spring' && p.y <= state.player.y + 0.1) ?? state.platforms[0];
  }
  if (!pf) return;
  state.checkpointPlatformId = pf.id;
  state.player.x = pf.x;
  state.player.y = pf.y + HOP_PLAYER_R + 0.02;
  state.player.vx = 0;
  state.player.vy = 0;
  state.player.grounded = true;
  state.player.groundId = pf.id;
  state.player.coyoteMs = HOP_COYOTE_MS;
  state.player.jumpBufferMs = 0;
  state.player.jumpsLeft = state.allowDoubleJump ? 1 : 0;
  state.player.landMs = 0;
  state.autoTargetId = '';
  state.events.push({ type: 'respawn', x: state.player.x, y: state.player.y, livesLeft: state.lives });
}

function tick(state: HopState, input: HopInput): void {
  const dt = HOP_STEP_MS / 1000;
  state.elapsedMs += HOP_STEP_MS;
  state.tick += 1;
  if (state.timeLimitMs > 0) {
    state.timeLeftMs = Math.max(0, state.timeLimitMs - state.elapsedMs);
    if (state.timeLeftMs <= 0) {
      finish(state, 'timeout');
      return;
    }
  }
  const p = state.player;
  const tSec = state.elapsedMs / 1000;

  // 1) 移动平台位置与速度（解析式，确定性）
  for (const pf of state.platforms) {
    if (pf.kind !== 'moving') continue;
    const nx = movingX(pf, tSec);
    pf.vx = (nx - pf.x) / dt;
    pf.x = nx;
  }

  // 2) 计时器与跳跃缓冲
  if (input.jump && !state.prevJump) p.jumpBufferMs = HOP_BUFFER_MS;
  state.prevJump = input.jump;
  p.coyoteMs = Math.max(0, p.coyoteMs - HOP_STEP_MS);
  p.jumpBufferMs = Math.max(0, p.jumpBufferMs - HOP_STEP_MS);
  p.landMs = Math.max(0, p.landMs - HOP_STEP_MS);

  // 3) 站立支撑检查（移动平台带人；走出边缘进入土狼时间）
  if (p.grounded) {
    let support = p.groundId ? findPlatform(state, p.groundId) : undefined;
    if (!support || Math.abs(support.y - (p.y - HOP_PLAYER_R)) > 0.05 || Math.abs(p.x - support.x) > support.w / 2 + HOP_PLAYER_R * 0.7) {
      support = state.platforms.find(
        (pf) => pf.kind !== 'moving' && Math.abs(pf.y - (p.y - HOP_PLAYER_R)) < 0.04 && Math.abs(p.x - pf.x) <= pf.w / 2 + HOP_PLAYER_R * 0.7,
      );
    }
    if (support) {
      p.groundId = support.id;
      if (support.kind === 'moving') p.x += support.vx * dt;
      p.y = support.y + HOP_PLAYER_R;
    } else {
      p.grounded = false;
      p.groundId = '';
      p.coyoteMs = HOP_COYOTE_MS;
    }
  }

  // 4) 水平输入
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const targetVx = dir * PLATFORM_MOVE_SPEED;
  const accel = p.grounded ? (dir !== 0 ? 52 : 64) : 36;
  if (p.vx < targetVx) p.vx = Math.min(targetVx, p.vx + accel * dt);
  else if (p.vx > targetVx) p.vx = Math.max(targetVx, p.vx - accel * dt);
  if (dir !== 0) p.facing = dir > 0 ? 1 : -1;

  // 5) 起跳 / 土狼时间 / 二段跳
  if (p.jumpBufferMs > 0) {
    let jumped = false;
    let vJump = PLATFORM_JUMP_V;
    let isDouble = false;
    if (p.grounded || p.coyoteMs > 0) {
      jumped = true;
    } else if (p.jumpsLeft > 0 && state.allowDoubleJump) {
      jumped = true;
      p.jumpsLeft -= 1;
      vJump = PLATFORM_DOUBLE_V;
      isDouble = true;
      state.stats.doubleJumps += 1;
    }
    if (jumped) {
      p.vy = vJump;
      p.grounded = false;
      p.groundId = '';
      p.coyoteMs = 0;
      p.jumpBufferMs = 0;
      p.landMs = 0;
      p.anim = 'jump';
      state.stats.jumps += 1;
      state.events.push({ type: 'jump', x: p.x, y: p.y, double: isDouble });
    }
  }

  // 6) 重力（仅在空中生效；松开跳跃键提前收力 = 可变跳高）与限速
  if (!p.grounded) {
    const gMult = !input.jump && p.vy > 0 ? 2.0 : 1.0;
    p.vy -= PLATFORM_GRAVITY * gMult * dt;
    if (p.vy < -HOP_MAX_FALL_V) p.vy = -HOP_MAX_FALL_V;
  } else {
    p.vy = 0;
  }

  // 7) 积分
  const prevX = p.x;
  const prevY = p.y;
  let newX = p.x + p.vx * dt;
  if (newX > HOP_WORLD_HALF) {
    newX = HOP_WORLD_HALF;
    p.vx = 0;
  } else if (newX < -HOP_WORLD_HALF) {
    newX = -HOP_WORLD_HALF;
    p.vx = 0;
  }
  let newY = p.y + p.vy * dt;

  // 8) 单向平台落脚判定（仅下落时；从上方穿过顶面）
  if (!p.grounded && p.vy <= 0) {
    const prevBottom = prevY - HOP_PLAYER_R;
    const newBottom = newY - HOP_PLAYER_R;
    let hit: HopPlatform | null = null;
    for (const pf of state.platforms) {
      if (newBottom > pf.y + 0.001 || prevBottom < pf.y - 0.08) continue;
      if (Math.abs(newX - pf.x) > pf.w / 2 + HOP_PLATFORM_PAD) continue;
      if (!hit || pf.y > hit.y) hit = pf;
    }
    if (hit) {
      const impact = Math.max(0, -p.vy);
      newY = hit.y + HOP_PLAYER_R;
      p.y = newY;
      p.x = newX;
      p.vy = 0;
      p.grounded = true;
      p.groundId = hit.id;
      p.jumpsLeft = state.allowDoubleJump ? 1 : 0;
      p.coyoteMs = HOP_COYOTE_MS;
      p.landMs = 150;
      state.stats.landings += 1;
      state.events.push({ type: 'land', x: newX, y: hit.y, impact, platformId: hit.id });
      if (hit.kind === 'spring') {
        p.vy = PLATFORM_SPRING_V;
        p.grounded = false;
        p.groundId = '';
        p.coyoteMs = 0;
        p.landMs = 0;
        p.anim = 'jump';
        state.stats.springs += 1;
        state.autoTargetId = '';
        state.autoAnchorRow = hit.row;
        // 弹簧弹起瞬间屏蔽「缓冲跳」：避免同一拍输入被误判为二段跳把弹簧初速覆盖掉
        p.jumpBufferMs = 0;
        state.prevJump = true;
        state.events.push({ type: 'spring', x: newX, y: hit.y, platformId: hit.id });
      } else {
        state.checkpointPlatformId = hit.id;
        if (hit.row > state.maxRow) {
          state.maxRow = hit.row;
          if (state.mode !== 'level') {
            const w = (Math.floor(hit.row / HOP_ROW_WORLD_SPAN) % 3) as PlatformWorld;
            state.world = w;
            updateScore(state);
          }
        }
      }
    } else {
      p.x = newX;
      p.y = newY;
    }
  } else {
    p.x = newX;
    p.y = newY;
  }
  void prevX;
  setAnim(state);

  // 9) 星星采集
  for (let i = 0; i < state.stars.length; i += 1) {
    const s = state.stars[i]!;
    if (s.collected) continue;
    if (Math.abs(p.x - s.x) <= HOP_STAR_RX && Math.abs(p.y - s.y) <= HOP_STAR_RY) {
      s.collected = true;
      state.collectedStars += 1;
      state.stats.stars += 1;
      state.events.push({ type: 'star', x: s.x, y: s.y, index: i, total: state.totalStars });
      if (state.mode !== 'level') updateScore(state);
    }
  }

  // 10) 终点触碰（关卡模式）
  if (state.mode === 'level' && state.goal) {
    if (Math.abs(p.x - state.goal.x) <= HOP_GOAL_RX && Math.abs(p.y - state.goal.y) <= HOP_GOAL_RY) {
      finish(state, 'clear');
      return;
    }
  }

  // 11) 最高点、镜头参考与动态计分
  if (p.y > state.highestY) state.highestY = p.y;
  if (state.mode !== 'level') {
    state.maxHeightM = Math.max(state.maxHeightM, Math.max(0, state.highestY - HOP_PLAYER_R));
    ensureEndlessRows(state, Math.ceil(state.highestY / PLATFORM_ROW_H) + 14);
  }

  // 12) 坠落判定
  const fallLine = state.mode === 'level' ? Math.min(-2.5, state.highestY - HOP_FALL_DEPTH) : state.highestY - HOP_FALL_DEPTH;
  if (p.y < fallLine) {
    state.stats.falls += 1;
    state.events.push({ type: 'fall', x: p.x, y: p.y, livesLeft: state.mode === 'level' ? 0 : Math.max(0, state.lives - 1) });
    if (state.mode === 'level') {
      finish(state, 'fall');
      return;
    }
    state.lives -= 1;
    if (state.lives <= 0) {
      finish(state, 'lives');
      return;
    }
    respawn(state);
  }

  // 13) 确定性校验和（每 6 tick 一次，覆盖位置与随机数状态）
  if (state.tick % 6 === 0) {
    const key = `${state.tick}|${p.x.toFixed(3)}|${p.y.toFixed(3)}|${p.vx.toFixed(3)}|${p.vy.toFixed(3)}|${state.collectedStars}|${state.maxRow}|${state.rng}`;
    state.checksum = fnv1a32(key, state.checksum);
  }
}

/** 推进内核（固定 60Hz 累加器）。返回同一个 state 引用。 */
export function stepHopPlatform(state: HopState, dtMs: number, input: HopInput = HOP_IDLE_INPUT): HopState {
  if (state.phase !== 'playing') return state;
  const clamped = Math.max(0, Math.min(200, dtMs));
  state.accMs += clamped;
  while (state.accMs + 1e-6 >= HOP_STEP_MS) {
    state.accMs -= HOP_STEP_MS;
    tick(state, input);
    if (state.phase !== 'playing') {
      state.accMs = 0;
      break;
    }
  }
  return state;
}

/**
 * 自动托管输入（确定性、纯读 state + 仅写 autoTargetId/autoAnchorRow）：
 * 朝当前目标平台中心移动；站稳即起跳；下落够不到目标时补二段跳；弹簧弹起后自动锁定更高一层平台。
 */
export function hopAutoInput(state: HopState): HopInput {
  if (state.phase !== 'playing') return { left: false, right: false, jump: false };
  const p = state.player;
  const feet = p.y - HOP_PLAYER_R;
  let target: HopPlatform | null = null;
  let goalMode = false;

  if (p.grounded) {
    const cur = findPlatform(state, p.groundId);
    const curRow = cur ? cur.row : Math.max(0, Math.floor((feet + 0.08) / PLATFORM_ROW_H));
    let best: HopPlatform | null = null;
    for (const pf of state.platforms) {
      if (pf.row <= curRow) continue;
      if (pf.y <= feet + 0.25) continue;
      if (!best || pf.row < best.row || (pf.row === best.row && Math.abs(pf.x - p.x) < Math.abs(best.x - p.x))) best = pf;
    }
    if (best) {
      state.autoTargetId = best.id;
      target = best;
    } else {
      state.autoTargetId = state.goal ? '__goal' : '__air';
      goalMode = state.autoTargetId === '__goal';
    }
  } else if (state.autoTargetId === '' || state.autoTargetId === undefined) {
    // 弹簧弹起 / 重生后：锁定比弹簧所在行更高、离当前 x 最近的最低一行
    let best: HopPlatform | null = null;
    for (const pf of state.platforms) {
      if (pf.row <= state.autoAnchorRow) continue;
      if (pf.y <= feet + 0.25) continue;
      if (!best || pf.row < best.row || (pf.row === best.row && Math.abs(pf.x - p.x) < Math.abs(best.x - p.x))) best = pf;
    }
    if (best) {
      state.autoTargetId = best.id;
      target = best;
    } else {
      state.autoTargetId = state.goal ? '__goal' : '__air';
      goalMode = state.autoTargetId === '__goal';
    }
  } else if (state.autoTargetId === '__goal') {
    goalMode = true;
  } else {
    const pf = findPlatform(state, state.autoTargetId);
    if (pf) target = pf;
    else {
      state.autoTargetId = state.goal ? '__goal' : '';
      goalMode = state.autoTargetId === '__goal';
    }
  }

  let targetX: number;
  let targetY: number;
  if (goalMode && state.goal) {
    targetX = state.goal.x;
    targetY = state.goal.y;
  } else if (target) {
    targetX = target.kind === 'moving' ? target.x + target.vx * 0.2 : target.x;
    targetY = target.y;
  } else {
    targetX = p.x;
    targetY = feet + 1;
  }

  const dx = targetX - p.x;
  let left = dx < -0.14;
  let right = dx > 0.14;
  let jump = false;
  if (p.grounded) {
    // 移动平台在射程外时原地等它摆回来（避免跳空坠落）
    if (target && target.kind === 'moving') {
      const gapToEdge = (x: number) => Math.abs(x - p.x) - target!.w / 2 - HOP_PLATFORM_PAD;
      if (gapToEdge(target.x) > 2.0) {
        let soon = false;
        const t0 = state.elapsedMs / 1000;
        const periodMs = Math.min(6500, Math.ceil(((Math.PI * 2) / target.omega) * 1000));
        for (let ms = 0; ms <= periodMs; ms += 40) {
          const tx = target.baseX + dSin((t0 + ms / 1000) * target.omega + target.phase) * target.amp;
          if (gapToEdge(tx) <= 2.0) {
            soon = true;
            break;
          }
        }
        if (soon) return { left: false, right: false, jump: false };
      }
    }
    // 目标较远（> 3m）时先沿当前平台走到最靠近目标的边缘再起跳，避免浪费水平航程
    if (target && target.kind !== 'moving' && Math.abs(dx) > 3.0) {
      const cur = findPlatform(state, p.groundId);
      if (cur) {
        const lo = cur.x - cur.w / 2 + 0.12;
        const hi = cur.x + cur.w / 2 - 0.12;
        const edgeX = Math.max(lo, Math.min(hi, targetX));
        const dxEdge = edgeX - p.x;
        if (Math.abs(dxEdge) > 0.12) {
          return { left: dxEdge < -0.12, right: dxEdge > 0.12, jump: false };
        }
      }
    }
    // 目标平台 / 终点比脚下高即起跳
    jump = targetY > feet + 0.15 || goalMode;
  } else if (p.vy > 0) {
    // 上升段：始终按住跳跃键吃满跳高（避免提前松键触发可变跳高收力）
    jump = true;
  } else {
    // 下落段：已经落到目标顶面以下、且水平上仍在追目标时，交替 key 触发一次 air jump 补救
    const short = !!target && target.kind !== 'moving' && feet < targetY - 0.28 && Math.abs(dx) < 5.0;
    const gapFall = !!target && target.kind === 'moving' && feet < targetY - 0.35 && Math.abs(dx) < 2.6;
    if (p.jumpsLeft > 0 && (short || gapFall)) jump = !state.prevJump;
    else jump = false;
  }
  return { left, right, jump };
}

/** 投影用：当前平台/星星/终点坐标都来自内核，场景层不自行推算。 */
export function hopCameraAnchor(state: HopState): number {
  return state.highestY;
}

/** 关卡星级说明（HUD / 结算用）。 */
export function hopStarsCollected(state: HopState): number {
  return state.collectedStars;
}