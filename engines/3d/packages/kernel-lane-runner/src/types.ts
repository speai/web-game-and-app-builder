// kernel-lane-runner 纯数据类型：全部可 JSON 序列化（便于回放 / 存档 / 单测冻结）。

import type { KernelEvent3D, Vec3 } from '@games3d/core';

export type LaneRunnerMode = 'endless' | 'daily' | 'time-rush';
export type LaneRunnerDifficulty = 'relaxed' | 'standard' | 'intense';
export type LaneIndex = 0 | 1 | 2;
export type ObstacleKind = 'block' | 'hurdle' | 'beam';
export type PowerUpKind = 'shield' | 'magnet';
export type ThemeIndex = 0 | 1 | 2;

export type LaneRunnerEventType =
  | 'lane'
  | 'jump'
  | 'land'
  | 'slide'
  | 'slide-end'
  | 'coin'
  | 'dodge'
  | 'near-miss'
  | 'smash'
  | 'shield-gain'
  | 'shield-break'
  | 'magnet-start'
  | 'magnet-end'
  | 'surge-start'
  | 'surge-end'
  | 'theme'
  | 'combo-milestone'
  | 'hit'
  | 'time-warning'
  | 'gameover';

export interface LaneRunnerEvent extends KernelEvent3D {
  type: LaneRunnerEventType;
  at?: Vec3;
  data?: Record<string, number | string | boolean>;
}

export interface LaneRunnerConfig {
  mode?: LaneRunnerMode;
  difficulty?: LaneRunnerDifficulty;
  /** 起始主题：0 霓虹城 / 1 赤岩峡谷 / 2 极光雪原 */
  startTheme?: ThemeIndex;
  /** 是否出现护盾 / 磁铁道具（默认 true） */
  powerUps?: boolean;
  /** 是否启用擦身（Near Miss）判定（默认 true） */
  nearMiss?: boolean;
  /** 计时冲刺模式的时长（秒，默认 60） */
  rushSeconds?: number;
  /** 开局自带 1 层护盾（辅助模式） */
  assistShield?: boolean;
  /** 每日挑战日期键（YYYY-MM-DD，仅展示 / 记录用；随机性完全由 seed 决定） */
  dailyKey?: string;
}

export interface ResolvedLaneRunnerConfig {
  mode: LaneRunnerMode;
  difficulty: LaneRunnerDifficulty;
  startTheme: ThemeIndex;
  powerUps: boolean;
  nearMiss: boolean;
  rushSeconds: number;
  assistShield: boolean;
  dailyKey: string;
}

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  lane: LaneIndex;
  /** 绝对赛道位置（米）：到达 at 时与角色所在平面相交 */
  at: number;
  /** 已处理（通过 / 擦身 / 撞碎 / 命中），避免重复结算 */
  resolved: boolean;
}

export interface CoinItem {
  id: number;
  lane: LaneIndex;
  at: number;
  /** 离地高度（米）：0 = 地面金币；跳跃弧线上最高 1.45 */
  y: number;
}

export interface PowerItem {
  id: number;
  kind: PowerUpKind;
  lane: LaneIndex;
  at: number;
}

export interface SpawnerState {
  nextObstacleAt: number;
  /** -1 表示本局不刷道具（powerUps=false） */
  nextPowerAt: number;
  nextId: number;
  /** 上一次使用的障碍图案（0..4），-1 表示还没出过 */
  lastPattern: number;
  /** 上一次「整排门」（必须跳 / 必须滑）的位置，用于避免连续门 */
  lastGateAt: number;
  powerCount: number;
}

export interface LaneRunnerState {
  /** 解析后的配置（内核 tick 只拿得到 state，所以把配置随状态携带；创建后不再修改） */
  config: ResolvedLaneRunnerConfig;
  tick: number;
  elapsedMs: number;
  /** 已跑距离（米） */
  dist: number;
  /** 当前速度（米/秒），已含难度 / 疾风倍率 */
  speed: number;
  lane: LaneIndex;
  /** 离地高度（米） */
  y: number;
  vy: number;
  grounded: boolean;
  sliding: boolean;
  slideMs: number;
  /** 空中下滑 → 落地自动滑铲 */
  slideQueued: boolean;
  /** 破盾后的短暂无敌（毫秒） */
  invulnMs: number;
  /** 护盾层数 0..2 */
  shield: number;
  magnetMs: number;
  /** 疾风槽 0..1（满 1 自动触发疾风冲刺） */
  surge: number;
  surgeMs: number;
  combo: number;
  bestCombo: number;
  /** 动作分（不含距离分；总分用 score(state)） */
  score: number;
  coins: number;
  nearMisses: number;
  dodges: number;
  dashes: number;
  theme: ThemeIndex;
  /** 计时冲刺剩余毫秒；其它模式恒为 -1 */
  timeLeftMs: number;
  over: boolean;
  endReason: '' | 'hit' | 'time';
  rng: number;
  spawner: SpawnerState;
  obstacles: Obstacle[];
  coinItems: CoinItem[];
  powerItems: PowerItem[];
}

export type LaneRunnerCommand =
  | { type: 'lane-left' }
  | { type: 'lane-right' }
  | { type: 'jump' }
  | { type: 'slide' }
  | { type: 'surge' };

export type LaneRunnerStepResult = {
  state: LaneRunnerState;
  events: readonly LaneRunnerEvent[];
};