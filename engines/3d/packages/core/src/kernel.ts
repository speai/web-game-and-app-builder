// Kernel3D 契约：纯数据、纯函数、不可变、确定性。
// 规则与 docs/01-总体计划.md §4.4 一致；任何改动都要单独发版并写进 docs/09-AI交接手册.md。

export type Vec3 = readonly [number, number, number];

export interface KernelEvent3D {
  /** spawn | move | hit | collect | jump | land | merge | score | combo | target | levelclear | gameover | invalid | fx */
  type: string;
  /** 实体 id（可选） */
  id?: string;
  /** 演出定位用的世界坐标（纯数值，不参与规则） */
  at?: Vec3;
  data?: Record<string, number | string | boolean>;
}

export interface StepResult3D<S, E extends KernelEvent3D = KernelEvent3D> {
  state: S;
  events: readonly E[];
}

export interface Kernel3D<S, C, E extends KernelEvent3D = KernelEvent3D, Config = unknown> {
  readonly id: string;
  readonly version: string;
  readonly mode: 'turn-based' | 'real-time';
  /** 仅 real-time：固定步长，默认 60 */
  readonly tickRate?: 30 | 60;

  createInitialState(seed: number, config: Config): S;
  dispatch(state: S, command: C): StepResult3D<S, E>;
  /** 仅 real-time；dtMs 恒为 1000 / tickRate */
  tick?(state: S, dtMs: number): StepResult3D<S, E>;
  isTerminal(state: S): boolean;
  score(state: S): number;
  checksum(state: S): string;
}