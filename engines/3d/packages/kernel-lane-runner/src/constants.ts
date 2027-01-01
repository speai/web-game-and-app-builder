// lane-runner 数值常量与模式 / 难度参数表（全部集中在这里，内核与单测共用）。

import type {
  LaneIndex,
  LaneRunnerConfig,
  LaneRunnerDifficulty,
  LaneRunnerMode,
  ObstacleKind,
  ResolvedLaneRunnerConfig,
} from './types.js';

export const KERNEL_ID = 'lane-runner';
export const KERNEL_VERSION = '0.12.0';
export const TICK_RATE = 60;
export const TICK_MS = 1000 / 60;

/** 三条车道的世界 X 坐标（米）：左 / 中 / 右；车道宽 2.2m */
export const LANE_X: readonly [number, number, number] = [-2.2, 0, 2.2];
export const LANE_COUNT = 3;
export const START_LANE: LaneIndex = 1;

export const GRAVITY = 27;
/** 起跳初速：顶点 ≈ 1.57m，滞空 ≈ 0.68s */
export const JUMP_VELOCITY = 9.2;
export const SLIDE_MS = 560;
export const SLIDE_FASTFALL_VY = -16;
/** 跳跃越过矮栏所需的最低脚底高度（米） */
export const HURDLE_CLEAR_Y = 0.68;
/** 角色前后碰撞半长（米） */
export const PLAYER_HALF_LENGTH = 0.55;

export const SURGE_MS = 4200;
export const SURGE_SPEED_MUL = 1.26;
export const MAGNET_MS = 8000;
export const MAGNET_REACH = 4.2;
export const COIN_TIME_BONUS_MS = 180;
export const MAX_SHIELD = 2;

export const SPAWN_AHEAD = 78;
export const FIRST_OBSTACLE_AT = 56;
export const FIRST_POWER_AT = 140;
export const POWER_INTERVAL = 185;
export const MIN_GAP_M = 10.5;

export const COIN_SCORE = 10;
export const DODGE_SCORE = 10;
export const NEAR_MISS_SCORE = 15;
export const SMASH_SCORE = 30;
export const COMBO_STEP = 8;
export const MAX_MULTIPLIER = 5;
/** 距离分 = floor(dist * 0.5) */
export const DIST_SCORE_RATE = 0.5;

/** 疾风槽充能：金币 +3.5% / 擦身 +5% / 跳跃滑铲通过 +2% / 磁铁吸币不计额外（仍算金币） */
export const SURGE_COIN = 0.035;
export const SURGE_DODGE = 0.02;
export const SURGE_NEAR_MISS = 0.05;

export const DIFFICULTY_PARAMS: Record<LaneRunnerDifficulty, { speedMul: number; gapMul: number }> = {
  relaxed: { speedMul: 0.9, gapMul: 1.22 },
  standard: { speedMul: 1.0, gapMul: 1.0 },
  intense: { speedMul: 1.12, gapMul: 0.84 },
};

export const MODE_PARAMS: Record<
  LaneRunnerMode,
  { baseSpeed: number; accel: number; maxSpeed: number; themeLen: number; rampSeconds: number; rushSeconds: number }
> = {
  endless: { baseSpeed: 16.5, accel: 0.24, maxSpeed: 38, themeLen: 420, rampSeconds: 80, rushSeconds: 0 },
  daily: { baseSpeed: 17.5, accel: 0.26, maxSpeed: 38, themeLen: 320, rampSeconds: 75, rushSeconds: 0 },
  'time-rush': { baseSpeed: 20, accel: 0.42, maxSpeed: 40, themeLen: 260, rampSeconds: 50, rushSeconds: 60 },
};

export const OBSTACLE_KINDS: readonly ObstacleKind[] = ['block', 'hurdle', 'beam'];

export function resolveConfig(config: LaneRunnerConfig = {}): ResolvedLaneRunnerConfig {
  const mode: LaneRunnerMode = config.mode ?? 'endless';
  const rushSecondsRaw = config.rushSeconds ?? MODE_PARAMS[mode].rushSeconds;
  const rushSeconds = Number.isFinite(rushSecondsRaw) && rushSecondsRaw > 0 ? Math.min(600, Math.round(rushSecondsRaw)) : 60;
  return {
    mode,
    difficulty: config.difficulty ?? 'standard',
    startTheme: config.startTheme ?? 0,
    powerUps: config.powerUps ?? true,
    nearMiss: config.nearMiss ?? true,
    rushSeconds,
    assistShield: config.assistShield ?? false,
    dailyKey: config.dailyKey ?? '',
  };
}

export function laneToX(lane: LaneIndex): number {
  return LANE_X[lane];
}