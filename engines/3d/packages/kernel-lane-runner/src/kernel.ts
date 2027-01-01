// kernel-lane-runner 主逻辑：纯函数、不可变、确定性、60Hz 固定步长。
// 不读时钟 / 不取随机数 / 不碰 DOM / 不用 Math 三角函数（合规门禁 D 段约束）。

import { canonicalStringify, fnv1a32, type Kernel3D, type StepResult3D } from '@games3d/core';
import {
  COMBO_STEP,
  COIN_SCORE,
  COIN_TIME_BONUS_MS,
  DIFFICULTY_PARAMS,
  DODGE_SCORE,
  FIRST_OBSTACLE_AT,
  FIRST_POWER_AT,
  GRAVITY,
  HURDLE_CLEAR_Y,
  JUMP_VELOCITY,
  KERNEL_ID,
  KERNEL_VERSION,
  LANE_COUNT,
  LANE_X,
  MAGNET_MS,
  MAGNET_REACH,
  MAX_MULTIPLIER,
  MAX_SHIELD,
  MODE_PARAMS,
  NEAR_MISS_SCORE,
  PLAYER_HALF_LENGTH,
  SLIDE_FASTFALL_VY,
  SLIDE_MS,
  SMASH_SCORE,
  START_LANE,
  SURGE_COIN,
  SURGE_DODGE,
  SURGE_MS,
  SURGE_NEAR_MISS,
  SURGE_SPEED_MUL,
  TICK_MS,
  TICK_RATE,
  laneToX,
  resolveConfig,
} from './constants.js';
import { spawnAhead } from './spawner.js';
import type {
  LaneIndex,
  LaneRunnerCommand,
  LaneRunnerConfig,
  LaneRunnerEvent,
  LaneRunnerState,
  ResolvedLaneRunnerConfig,
  ThemeIndex,
} from './types.js';

function cloneState(state: LaneRunnerState): LaneRunnerState {
  return {
    ...state,
    spawner: { ...state.spawner },
    obstacles: state.obstacles.map((o) => ({ ...o })),
    coinItems: state.coinItems.map((c) => ({ ...c })),
    powerItems: state.powerItems.map((p) => ({ ...p })),
  };
}

/** 连击倍率：x1 起步，每 8 连击 +1，最高 x5 */
export function multiplier(state: LaneRunnerState): number {
  return 1 + Math.min(MAX_MULTIPLIER - 1, Math.floor(state.combo / COMBO_STEP));
}

/** 总分 = 动作分 + floor(距离 * 0.5) */
export function totalScore(state: LaneRunnerState): number {
  return state.score + Math.floor(state.dist * 0.5);
}

export function checksumOf(state: LaneRunnerState): string {
  return fnv1a32(canonicalStringify(state, { digits: 3 })).toString(16).padStart(8, '0');
}

export function createInitialState(seed: number, config: LaneRunnerConfig = {}): LaneRunnerState {
  const cfg: ResolvedLaneRunnerConfig = resolveConfig(config);
  const mode = MODE_PARAMS[cfg.mode];
  const diff = DIFFICULTY_PARAMS[cfg.difficulty];
  const initialSpeed = mode.baseSpeed * diff.speedMul;
  return {
    config: cfg,
    tick: 0,
    elapsedMs: 0,
    dist: 0,
    speed: initialSpeed,
    lane: START_LANE,
    y: 0,
    vy: 0,
    grounded: true,
    sliding: false,
    slideMs: 0,
    slideQueued: false,
    invulnMs: 0,
    shield: cfg.assistShield ? 1 : 0,
    magnetMs: 0,
    surge: 0,
    surgeMs: 0,
    combo: 0,
    bestCombo: 0,
    score: 0,
    coins: 0,
    nearMisses: 0,
    dodges: 0,
    dashes: 0,
    theme: cfg.startTheme,
    timeLeftMs: cfg.mode === 'time-rush' ? cfg.rushSeconds * 1000 : -1,
    over: false,
    endReason: '',
    rng: (seed >>> 0) || 1,
    spawner: {
      nextObstacleAt: FIRST_OBSTACLE_AT,
      nextPowerAt: cfg.powerUps ? FIRST_POWER_AT : -1,
      nextId: 1,
      lastPattern: -1,
      lastGateAt: -1000,
      powerCount: 0,
    },
    obstacles: [],
    coinItems: [],
    powerItems: [],
  };
}

function bumpCombo(s: LaneRunnerState): void {
  s.combo += 1;
  if (s.combo > s.bestCombo) s.bestCombo = s.combo;
}

function maybeMilestone(s: LaneRunnerState, events: LaneRunnerEvent[]): void {
  if (s.combo > 0 && s.combo % COMBO_STEP === 0) {
    events.push({ type: 'combo-milestone', data: { combo: s.combo, multiplier: multiplier(s) } });
  }
}

function maybeSurge(s: LaneRunnerState, events: LaneRunnerEvent[]): void {
  if (s.surge >= 1 && s.surgeMs <= 0) {
    s.surge = 0;
    s.surgeMs = SURGE_MS;
    s.dashes += 1;
    events.push({ type: 'surge-start', data: { dashes: s.dashes, ms: SURGE_MS } });
  }
}

function pushEvent(events: LaneRunnerEvent[], type: LaneRunnerEvent['type'], at: readonly [number, number, number] | undefined, data?: Record<string, number | string | boolean>): void {
  const ev: LaneRunnerEvent = { type };
  if (at) ev.at = at;
  if (data) ev.data = data;
  events.push(ev);
}

export function dispatchCommand(state: LaneRunnerState, command: LaneRunnerCommand): StepResult3D<LaneRunnerState, LaneRunnerEvent> {
  const events: LaneRunnerEvent[] = [];
  if (state.over) return { state, events };
  const s = cloneState(state);
  switch (command.type) {
    case 'lane-left':
    case 'lane-right': {
      const dir = command.type === 'lane-left' ? -1 : 1;
      const target = Math.max(0, Math.min(LANE_COUNT - 1, s.lane + dir)) as LaneIndex;
      if (target !== s.lane) {
        s.lane = target;
        pushEvent(events, 'lane', [laneToX(target), 0, 0], { lane: target });
      }
      break;
    }
    case 'jump': {
      if (s.grounded) {
        s.grounded = false;
        s.vy = JUMP_VELOCITY;
        s.sliding = false;
        s.slideMs = 0;
        s.slideQueued = false;
        pushEvent(events, 'jump', [laneToX(s.lane), 0, 0], { lane: s.lane });
      }
      break;
    }
    case 'slide': {
      if (s.grounded) {
        if (!s.sliding) {
          s.sliding = true;
          s.slideMs = SLIDE_MS;
          pushEvent(events, 'slide', [laneToX(s.lane), 0, 0], { lane: s.lane, queued: false });
        } else {
          s.slideMs = SLIDE_MS;
        }
      } else {
        s.slideQueued = true;
        if (s.vy > SLIDE_FASTFALL_VY) s.vy = SLIDE_FASTFALL_VY;
      }
      break;
    }
    case 'surge': {
      if (s.surge >= 1 && s.surgeMs <= 0) maybeSurge(s, events);
      break;
    }
    default:
      break;
  }
  return { state: s, events };
}

export function tickState(state: LaneRunnerState, dtMs: number = TICK_MS): StepResult3D<LaneRunnerState, LaneRunnerEvent> {
  const events: LaneRunnerEvent[] = [];
  if (state.over) return { state, events };
  const s = cloneState(state);
  const cfg = s.config;
  const mode = MODE_PARAMS[cfg.mode];
  const diff = DIFFICULTY_PARAMS[cfg.difficulty];
  const dt = dtMs / 1000;

  s.tick += 1;
  s.elapsedMs += dtMs;

  // 1. 滑铲计时
  if (s.sliding) {
    s.slideMs -= dtMs;
    if (s.slideMs <= 0) {
      s.sliding = false;
      s.slideMs = 0;
      pushEvent(events, 'slide-end', undefined, { lane: s.lane });
    }
  }

  // 2. 竖直运动：重力 / 落地 / 落地后自动滑铲
  if (!s.grounded) {
    s.vy -= GRAVITY * dt;
    s.y += s.vy * dt;
    if (s.y <= 0) {
      s.y = 0;
      s.vy = 0;
      s.grounded = true;
      pushEvent(events, 'land', [laneToX(s.lane), 0, 0], { lane: s.lane });
      if (s.slideQueued) {
        s.slideQueued = false;
        s.sliding = true;
        s.slideMs = SLIDE_MS;
        pushEvent(events, 'slide', [laneToX(s.lane), 0, 0], { lane: s.lane, queued: true });
      }
    }
  }

  // 3. 计时器：无敌 / 磁铁 / 疾风
  if (s.invulnMs > 0) s.invulnMs = Math.max(0, s.invulnMs - dtMs);
  if (s.magnetMs > 0) {
    s.magnetMs -= dtMs;
    if (s.magnetMs <= 0) {
      s.magnetMs = 0;
      pushEvent(events, 'magnet-end', undefined, {});
    }
  }
  if (s.surgeMs > 0) {
    s.surgeMs -= dtMs;
    if (s.surgeMs <= 0) {
      s.surgeMs = 0;
      pushEvent(events, 'surge-end', undefined, {});
    }
  }

  // 4. 速度与前进
  const ramp = Math.min(mode.maxSpeed, mode.baseSpeed + (s.elapsedMs / 1000) * mode.accel) * diff.speedMul;
  s.speed = ramp * (s.surgeMs > 0 ? SURGE_SPEED_MUL : 1);
  s.dist += s.speed * dt;

  // 5. 主题随距离推进（循环 0 → 1 → 2）
  const theme = ((cfg.startTheme + Math.floor(s.dist / mode.themeLen)) % 3) as ThemeIndex;
  if (theme !== s.theme) {
    s.theme = theme;
    pushEvent(events, 'theme', undefined, { theme });
  }

  // 6. 生成前方障碍 / 金币 / 道具
  spawnAhead(s, cfg);

  // 7. 障碍判定（擦身 / 跳跃滑铲通过 / 撞碎 / 护盾 / 致命）
  for (const ob of s.obstacles) {
    if (ob.resolved) continue;
    if (ob.lane !== s.lane) {
      if (ob.at <= s.dist) {
        ob.resolved = true;
        if (cfg.nearMiss && s.surgeMs <= 0 && Math.abs(ob.lane - s.lane) === 1) {
          const gained = NEAR_MISS_SCORE * multiplier(s);
          s.score += gained;
          s.nearMisses += 1;
          bumpCombo(s);
          s.surge = Math.min(1, s.surge + SURGE_NEAR_MISS);
          pushEvent(events, 'near-miss', [laneToX(ob.lane), 1.0, 0], {
            lane: ob.lane,
            kind: ob.kind,
            score: gained,
            combo: s.combo,
            multiplier: multiplier(s),
          });
          maybeMilestone(s, events);
          maybeSurge(s, events);
        }
      }
      continue;
    }
    // 同车道：还没进入判定窗口
    if (ob.at > s.dist + PLAYER_HALF_LENGTH) continue;
    if (ob.at < s.dist - PLAYER_HALF_LENGTH) {
      ob.resolved = true;
      continue;
    }
    if (s.invulnMs > 0) {
      ob.resolved = true;
      continue;
    }
    if (s.surgeMs > 0) {
      ob.resolved = true;
      const gained = SMASH_SCORE * multiplier(s) * 2;
      s.score += gained;
      pushEvent(events, 'smash', [laneToX(ob.lane), ob.kind === 'beam' ? 1.6 : 0.9, 0], {
        lane: ob.lane,
        kind: ob.kind,
        score: gained,
      });
      continue;
    }
    const cleared = (ob.kind === 'hurdle' && s.y >= HURDLE_CLEAR_Y) || (ob.kind === 'beam' && s.sliding);
    if (cleared) {
      ob.resolved = true;
      const gained = DODGE_SCORE * multiplier(s);
      s.score += gained;
      s.dodges += 1;
      bumpCombo(s);
      s.surge = Math.min(1, s.surge + SURGE_DODGE);
      pushEvent(events, 'dodge', [laneToX(ob.lane), ob.kind === 'beam' ? 1.2 : 0.7, 0], {
        lane: ob.lane,
        kind: ob.kind,
        score: gained,
        combo: s.combo,
        multiplier: multiplier(s),
      });
      maybeMilestone(s, events);
      maybeSurge(s, events);
      continue;
    }
    if (s.shield > 0) {
      s.shield -= 1;
      s.invulnMs = 1400;
      s.combo = 0;
      ob.resolved = true;
      pushEvent(events, 'shield-break', [laneToX(s.lane), 1.0, 0], { lane: s.lane, shield: s.shield, kind: ob.kind });
      continue;
    }
    // 致命命中
    ob.resolved = true;
    s.over = true;
    s.endReason = 'hit';
    s.combo = 0;
    pushEvent(events, 'hit', [laneToX(s.lane), 1.0, 0], { lane: s.lane, kind: ob.kind });
    pushEvent(events, 'gameover', undefined, { reason: 'hit', score: totalScore(s) });
    break;
  }

  if (!s.over) {
    // 8. 金币（磁铁 / 疾风时无视车道与高度，前向吸附半径 MAGNET_REACH）
    const magnetic = s.magnetMs > 0 || s.surgeMs > 0;
    const reachAhead = magnetic ? MAGNET_REACH : 0.7;
    const keptCoins: LaneRunnerState['coinItems'] = [];
    for (const c of s.coinItems) {
      if (c.at < s.dist - 1.6) continue;
      if (c.at > s.dist + reachAhead) {
        keptCoins.push(c);
        continue;
      }
      const sameLane = c.lane === s.lane;
      const heightOk = magnetic || c.y <= 0.01 || s.y >= c.y - 0.8;
      if (!(magnetic || sameLane) || !heightOk) {
        keptCoins.push(c);
        continue;
      }
      const gained = COIN_SCORE * multiplier(s) * (s.surgeMs > 0 ? 2 : 1);
      s.coins += 1;
      s.score += gained;
      bumpCombo(s);
      s.surge = Math.min(1, s.surge + SURGE_COIN);
      if (cfg.mode === 'time-rush' && s.timeLeftMs > 0) {
        s.timeLeftMs = Math.min(cfg.rushSeconds * 1000, s.timeLeftMs + COIN_TIME_BONUS_MS);
      }
      pushEvent(events, 'coin', [laneToX(c.lane), 0.95 + c.y, 0], {
        lane: c.lane,
        score: gained,
        combo: s.combo,
        multiplier: multiplier(s),
        pulled: magnetic && !sameLane,
        y: c.y,
      });
      maybeMilestone(s, events);
      maybeSurge(s, events);
    }
    s.coinItems = keptCoins;

    // 9. 道具：护盾 / 磁铁
    const keptPowers: LaneRunnerState['powerItems'] = [];
    for (const p of s.powerItems) {
      if (p.at < s.dist - 2.0) continue;
      if (p.at > s.dist + 0.8 || p.lane !== s.lane) {
        keptPowers.push(p);
        continue;
      }
      s.surge = Math.min(1, s.surge + 0.08);
      if (p.kind === 'shield') {
        s.shield = Math.min(MAX_SHIELD, s.shield + 1);
        pushEvent(events, 'shield-gain', [laneToX(p.lane), 1.0, 0], { lane: p.lane, shield: s.shield });
      } else {
        s.magnetMs = MAGNET_MS;
        pushEvent(events, 'magnet-start', [laneToX(p.lane), 1.0, 0], { lane: p.lane, ms: MAGNET_MS });
      }
      maybeSurge(s, events);
    }
    s.powerItems = keptPowers;

    // 10. 计时冲刺倒计时
    if (cfg.mode === 'time-rush') {
      const prev = s.timeLeftMs;
      s.timeLeftMs = Math.max(0, s.timeLeftMs - dtMs);
      if (prev > 10000 && s.timeLeftMs <= 10000) pushEvent(events, 'time-warning', undefined, { ms: s.timeLeftMs });
      if (s.timeLeftMs <= 0) {
        s.over = true;
        s.endReason = 'time';
        pushEvent(events, 'gameover', undefined, { reason: 'time', score: totalScore(s) });
      }
    }
  }

  // 11. 清理已经远离的障碍
  if (s.obstacles.length > 0 && s.obstacles[0] !== undefined && s.obstacles[0].at < s.dist - 14) {
    s.obstacles = s.obstacles.filter((o) => o.at >= s.dist - 14);
  }
  return { state: s, events };
}

export const laneRunnerKernel: Kernel3D<LaneRunnerState, LaneRunnerCommand, LaneRunnerEvent, LaneRunnerConfig> = {
  id: KERNEL_ID,
  version: KERNEL_VERSION,
  mode: 'real-time',
  tickRate: TICK_RATE,
  createInitialState,
  dispatch: dispatchCommand,
  tick: tickState,
  isTerminal: (state) => state.over,
  score: totalScore,
  checksum: checksumOf,
};

export { LANE_X };