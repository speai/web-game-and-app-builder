// kernel-sokoban3d 公共类型与常量：纯数据、无 DOM / 无依赖（只有常量表）。
// 棋盘约定：rows[0] 是房间最北（屏幕上方）一行；cell = row * width + col；
// 方向 0 上(N) / 1 右(E) / 2 下(S) / 3 左(W)，与 DIR_DELTA 的 [dx, dy] 一一对应。

export type Dir = 0 | 1 | 2 | 3;
export const DIR_DELTA: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
export const DIR_CHARS = 'URDL' as const;
export const CHAR_DIR: Readonly<Record<string, Dir>> = { U: 0, R: 1, D: 2, L: 3 };
export const OPPOSITE: readonly Dir[] = [2, 3, 0, 1];

export type SokobanMode = 'level' | 'daily' | 'moves';
export type SokobanPhase = 'playing' | 'won' | 'failed';
export type SokobanEndReason = 'solved' | 'moves' | null;

/** 可解性证明：bfs-moves = 按步数 BFS 穷举证明 + 最优解；bfs-push-canonical = 按推动次数 BFS（玩家可达区规范形）证明 + 一条可行解。 */
export interface SokobanProof {
  method: 'bfs-moves' | 'bfs-push-canonical';
  states: number;
  verified: true;
}

/** 棋盘定义：24 关静态关卡包与每日一关共用同一结构。 */
export interface SokobanBoardDef {
  id: string;
  name: string;
  nameEn: string;
  /** 主题章节：0 炉火木屋 / 1 苔石庭院 / 2 极光冰屋 */
  chapter: number;
  rows: readonly string[];
  /** 标准步数：本包内等于 optimal 序列长度（可达成，且 bfs-moves 时为理论最少步数） */
  par: number;
  /** 最优（或已证明可行的）移动序列，字符 U/R/D/L */
  optimal: string;
  pushes: number;
  proof: SokobanProof;
  /** 关卡模式 0..23；每日一关为 -1 */
  levelIndex?: number;
  dayKey?: string;
  daily?: boolean;
}

export interface SokobanUndo {
  dir: Dir;
  /** -1 = 纯行走；>=0 = 推动了该 id 的箱子 */
  boxId: number;
  boxFrom: number;
  boxTo: number;
  /** 移动前的玩家位置 */
  player: number;
}

export type SokobanEvent =
  | { type: 'move'; dir: Dir; from: number; to: number; boxId: number; boxFrom: number; boxTo: number }
  | { type: 'blocked'; dir: Dir; reason: 'wall' | 'boxBlocked' | 'ended' }
  | { type: 'place'; boxId: number; cell: number; on: boolean }
  | { type: 'undo'; dir: Dir; boxId: number; playerTo: number; boxTo: number }
  | { type: 'reset' }
  | { type: 'hint'; dir: Dir; steps: number; method: 'push' | 'moves' }
  | { type: 'won'; moves: number; pushes: number; par: number; score: number; rating: number }
  | { type: 'failed'; reason: 'moves'; moves: number; budget: number };

export interface SokobanState {
  mode: SokobanMode;
  levelIndex: number;
  dayKey: string;
  id: string;
  name: string;
  nameEn: string;
  chapter: number;
  width: number;
  height: number;
  /** 1 = 墙（含房间外圈）；长度 width*height */
  walls: number[];
  goals: number[];
  goalMask: number[];
  boxes: number[];
  boxOnGoal: boolean[];
  /** 玩家所在格 */
  player: number;
  facing: Dir;
  moves: number;
  pushes: number;
  undos: number;
  undoStack: SokobanUndo[];
  par: number;
  /** 0 = 不限步（关卡 / 每日）；>0 = 限步挑战步数预算 */
  budget: number;
  phase: SokobanPhase;
  reason: SokobanEndReason;
  boxesOnGoal: number;
  score: number;
  rating: number;
  timeMs: number;
  hintsUsed: number;
  resets: number;
  /** 已证明的最优（或可行）序列，供调试与统计使用 */
  optimal: string;
  proof: SokobanProof;
  initialBoxes: number[];
  initialPlayer: number;
  events: SokobanEvent[];
}

export interface MoveResult {
  ok: boolean;
  pushed?: boolean;
  won?: boolean;
  failed?: boolean;
  reason?: 'wall' | 'boxBlocked' | 'ended';
}

export interface ParsedBoard {
  width: number;
  height: number;
  walls: number[];
  goals: number[];
  goalMask: number[];
  boxes: number[];
  player: number;
}