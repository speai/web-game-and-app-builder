// 回放：记录「tick 边界上的命令」，用同一个内核重放并比对终局 checksum（同种子 = 同结果）。

import type { Kernel3D, KernelEvent3D } from './kernel';

export interface ReplayLog3D<C = unknown> {
  v: 1;
  kernelId: string;
  kernelVersion: string;
  seed: number;
  config: unknown;
  tickRate: 30 | 60;
  /** 按 tick 升序的 (tick, 命令数组) */
  inputs: Array<[tick: number, commands: C[]]>;
}

export interface ReplayMeta<C = unknown> {
  kernelId: string;
  kernelVersion: string;
  seed: number;
  config: unknown;
  tickRate: 30 | 60;
}

export interface ReplayResult<S, E> {
  state: S;
  ticks: number;
  events: readonly E[];
  checksum: string;
  terminal: boolean;
}

export interface ReplayOptions {
  /** 默认 36000（60Hz 下 10 分钟） */
  maxTicks?: number;
}

/**
 * 重放语义：tick 从 0 开始；每个 tick 先按顺序 dispatch 该 tick 记录的命令，
 * 若未终局且内核为 real-time 则调用 tick(state, 1000 / tickRate)。
 */
export function runReplay3D<S, C, E extends KernelEvent3D = KernelEvent3D, Config = unknown>(
  log: ReplayLog3D<C>,
  kernel: Kernel3D<S, C, E, Config>,
  options: ReplayOptions = {},
): ReplayResult<S, E> {
  if (log.v !== 1) throw new Error(`unsupported replay version: ${String(log.v)}`);
  if (!Array.isArray(log.inputs)) throw new Error('replay inputs must be an array');
  if (log.kernelId !== kernel.id) {
    throw new Error(`kernelId mismatch: replay=${log.kernelId} kernel=${kernel.id}`);
  }
  if (log.kernelVersion !== kernel.version) {
    throw new Error(`kernelVersion mismatch: replay=${log.kernelVersion} kernel=${kernel.version}`);
  }
  if (log.tickRate !== 30 && log.tickRate !== 60) throw new Error(`invalid replay tickRate: ${String(log.tickRate)}`);
  if (kernel.mode === 'real-time' && (kernel.tickRate ?? 60) !== log.tickRate) {
    throw new Error(`tickRate mismatch: replay=${log.tickRate} kernel=${kernel.tickRate ?? 60}`);
  }
  const maxTicks = options.maxTicks ?? 36000;
  if (!Number.isInteger(maxTicks) || maxTicks <= 0) throw new RangeError('maxTicks must be a positive integer');

  const inputsByTick = new Map<number, C[]>();
  let lastTick = -1;
  for (const entry of log.inputs) {
    if (!Array.isArray(entry) || entry.length !== 2) throw new Error('invalid replay input entry');
    const tick = entry[0];
    const commands = entry[1];
    if (!Number.isInteger(tick) || tick < 0) throw new Error(`invalid replay tick: ${String(tick)}`);
    if (!Array.isArray(commands)) throw new Error('replay commands must be an array');
    if (tick < lastTick) throw new Error('replay inputs must be sorted by tick ascending');
    lastTick = tick;
    let bucket = inputsByTick.get(tick);
    if (!bucket) {
      bucket = [];
      inputsByTick.set(tick, bucket);
    }
    for (const command of commands) bucket.push(command);
  }
  if (lastTick + 1 > maxTicks) {
    throw new Error(`replay needs ${lastTick + 1} ticks, which exceeds maxTicks (${maxTicks})`);
  }

  let state = kernel.createInitialState(log.seed, log.config as Config);
  const events: E[] = [];
  const dtMs = 1000 / log.tickRate;
  const totalTicks = lastTick + 1;
  let processed = 0;
  for (let tick = 0; tick < totalTicks; tick += 1) {
    const cmds = inputsByTick.get(tick);
    if (cmds) {
      for (const command of cmds) {
        const r = kernel.dispatch(state, command);
        state = r.state;
        for (const event of r.events) events.push(event);
        if (kernel.isTerminal(state)) break;
      }
    }
    if (kernel.isTerminal(state)) {
      processed = tick + 1;
      break;
    }
    if (kernel.mode === 'real-time' && kernel.tick) {
      const r = kernel.tick(state, dtMs);
      state = r.state;
      for (const event of r.events) events.push(event);
    }
    processed = tick + 1;
  }
  return {
    state,
    ticks: processed,
    events,
    checksum: kernel.checksum(state),
    terminal: kernel.isTerminal(state),
  };
}

/** 回放录制器：只记录非空命令；同一 tick 合并；tick 必须单调不减 */
export class ReplayRecorder<C = unknown> {
  private readonly meta: ReplayMeta<C>;
  private readonly inputs: Array<[number, C[]]> = [];
  private lastTick = -1;

  constructor(meta: ReplayMeta<C>) {
    if (meta.tickRate !== 30 && meta.tickRate !== 60) throw new RangeError('tickRate must be 30 or 60');
    this.meta = { kernelId: meta.kernelId, kernelVersion: meta.kernelVersion, seed: meta.seed, config: meta.config, tickRate: meta.tickRate };
  }

  record(tick: number, commands: readonly C[]): void {
    if (!Number.isInteger(tick) || tick < 0) throw new RangeError('tick must be a non-negative integer');
    if (tick < this.lastTick) throw new Error('tick must be non-decreasing');
    if (commands.length === 0) return;
    this.lastTick = tick;
    const last = this.inputs[this.inputs.length - 1];
    if (last && last[0] === tick) {
      for (const command of commands) last[1].push(command);
    } else {
      this.inputs.push([tick, [...commands]]);
    }
  }

  get recordedEntries(): number {
    return this.inputs.length;
  }

  toLog(): ReplayLog3D<C> {
    return {
      v: 1,
      kernelId: this.meta.kernelId,
      kernelVersion: this.meta.kernelVersion,
      seed: this.meta.seed,
      config: this.meta.config,
      tickRate: this.meta.tickRate,
      inputs: this.inputs.map(([tick, commands]) => [tick, [...commands]] as [number, C[]]),
    };
  }
}