// 固定步长时钟 + 无头游戏循环。内核只按固定步长推进；渲染帧率与逻辑帧率解耦。

import type { Kernel3D, KernelEvent3D } from './kernel';

export interface StepClockOptions {
  tickRate: 30 | 60;
  /** 单帧最多追的模拟步数（默认 8） */
  maxSubSteps?: number;
  /** 单帧最大计入时长 ms，超出部分丢弃（默认 250） */
  maxFrameMs?: number;
}

export interface AdvanceResult {
  ticks: number;
  alpha: number;
  droppedMs: number;
}

export class StepClock {
  readonly tickRate: 30 | 60;
  readonly stepMs: number;
  readonly maxSubSteps: number;
  readonly maxFrameMs: number;
  private accumulator = 0;

  constructor(options: StepClockOptions) {
    if (options.tickRate !== 30 && options.tickRate !== 60) {
      throw new RangeError('tickRate must be 30 or 60');
    }
    const maxSubSteps = options.maxSubSteps ?? 8;
    const maxFrameMs = options.maxFrameMs ?? 250;
    if (!Number.isInteger(maxSubSteps) || maxSubSteps < 1) {
      throw new RangeError('maxSubSteps must be a positive integer');
    }
    if (!Number.isFinite(maxFrameMs) || maxFrameMs <= 0) {
      throw new RangeError('maxFrameMs must be a finite number > 0');
    }
    this.tickRate = options.tickRate;
    this.stepMs = 1000 / options.tickRate;
    this.maxSubSteps = maxSubSteps;
    this.maxFrameMs = maxFrameMs;
  }

  advance(frameMs: number): AdvanceResult {
    if (!Number.isFinite(frameMs) || frameMs < 0) {
      throw new RangeError('frameMs must be a finite number >= 0');
    }
    // 1e-9 ms 容差：抵消 1000/30、1000/60 这类无限小数在减法里的边界舍入（如 3 × 100/3 ms 被算成 2 步）
    const EPS = 1e-9;
    const clamped = Math.min(frameMs, this.maxFrameMs);
    this.accumulator += clamped;
    let ticks = 0;
    while (this.accumulator + EPS >= this.stepMs && ticks < this.maxSubSteps) {
      this.accumulator -= this.stepMs;
      if (this.accumulator < 0) this.accumulator = 0;
      ticks += 1;
    }
    let droppedMs = 0;
    if (this.accumulator + EPS >= this.stepMs) {
      const droppedSteps = Math.floor((this.accumulator + EPS) / this.stepMs);
      droppedMs = droppedSteps * this.stepMs;
      this.accumulator -= droppedMs;
      if (this.accumulator < 0) this.accumulator = 0;
    }
    return { ticks, alpha: this.accumulator / this.stepMs, droppedMs };
  }

  reset(): void {
    this.accumulator = 0;
  }

  get alpha(): number {
    return this.accumulator / this.stepMs;
  }
}

export interface GameLoopInit<Config> {
  seed: number;
  config: Config;
  /** 默认取 kernel.tickRate ?? 60 */
  tickRate?: 30 | 60;
  maxSubSteps?: number;
  maxFrameMs?: number;
}

export interface GameLoopAdvance<S, E extends KernelEvent3D = KernelEvent3D> {
  state: S;
  events: readonly E[];
  ticks: number;
  alpha: number;
  droppedMs: number;
}

/** 无头游戏循环：持有当前状态与时钟，输入 dispatch 立即生效（下一帧渲染可见） */
export class GameLoop3D<S, C, E extends KernelEvent3D = KernelEvent3D, Config = unknown> {
  readonly kernel: Kernel3D<S, C, E, Config>;
  private readonly clock: StepClock;
  private current: S;
  private pausedFlag = false;

  constructor(kernel: Kernel3D<S, C, E, Config>, init: GameLoopInit<Config>) {
    this.kernel = kernel;
    this.clock = new StepClock({
      tickRate: init.tickRate ?? kernel.tickRate ?? 60,
      ...(init.maxSubSteps !== undefined ? { maxSubSteps: init.maxSubSteps } : {}),
      ...(init.maxFrameMs !== undefined ? { maxFrameMs: init.maxFrameMs } : {}),
    });
    this.current = kernel.createInitialState(init.seed, init.config);
  }

  get state(): S {
    return this.current;
  }

  get paused(): boolean {
    return this.pausedFlag;
  }

  get alpha(): number {
    return this.clock.alpha;
  }

  get isTerminal(): boolean {
    return this.kernel.isTerminal(this.current);
  }

  dispatch(command: C): { state: S; events: readonly E[] } {
    const result = this.kernel.dispatch(this.current, command);
    this.current = result.state;
    return result;
  }

  advance(frameMs: number): GameLoopAdvance<S, E> {
    if (!Number.isFinite(frameMs) || frameMs < 0) {
      throw new RangeError('frameMs must be a finite number >= 0');
    }
    if (this.pausedFlag || this.kernel.isTerminal(this.current)) {
      return { state: this.current, events: [], ticks: 0, alpha: 0, droppedMs: 0 };
    }
    const { ticks, alpha, droppedMs } = this.clock.advance(frameMs);
    const events: E[] = [];
    const dtMs = this.clock.stepMs;
    const tickFn = this.kernel.tick;
    if (tickFn) {
      for (let i = 0; i < ticks; i += 1) {
        if (this.kernel.isTerminal(this.current)) break;
        const result = tickFn.call(this.kernel, this.current, dtMs);
        this.current = result.state;
        for (const event of result.events) events.push(event);
      }
    }
    return { state: this.current, events, ticks, alpha, droppedMs };
  }

  pause(): void {
    this.pausedFlag = true;
  }

  resume(): void {
    this.pausedFlag = false;
  }

  reset(seed: number, config: Config): void {
    this.clock.reset();
    this.pausedFlag = false;
    this.current = this.kernel.createInitialState(seed, config);
  }
}