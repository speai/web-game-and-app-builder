import { describe, expect, it } from 'vitest';
import {
  GameLoop3D,
  ReplayRecorder,
  hashState,
  runReplay3D,
  type Kernel3D,
  type KernelEvent3D,
  type ReplayLog3D,
} from '../src/index';

interface TurnState {
  readonly count: number;
  readonly done: boolean;
}
type TurnCommand = { type: 'add'; n: number } | { type: 'finish' };

const turnKernel: Kernel3D<TurnState, TurnCommand, KernelEvent3D> = {
  id: 'test-turn',
  version: '1.1.0',
  mode: 'turn-based',
  createInitialState: () => ({ count: 0, done: false }),
  dispatch: (state, command) =>
    command.type === 'add'
      ? { state: { ...state, count: state.count + command.n }, events: [{ type: 'add', data: { n: command.n } }] }
      : { state: { ...state, done: true }, events: [{ type: 'finish' }] },
  isTerminal: (state) => state.done,
  score: (state) => state.count,
  checksum: (state) => hashState(state),
};

interface RtState {
  readonly n: number;
  readonly over: boolean;
}
type RtCommand = { type: 'add'; by: number } | { type: 'end' };

const rtKernel: Kernel3D<RtState, RtCommand, KernelEvent3D> = {
  id: 'test-rt',
  version: '2.0.0',
  mode: 'real-time',
  tickRate: 60,
  createInitialState: () => ({ n: 0, over: false }),
  dispatch: (state, command) => {
    if (command.type === 'end') return { state: { ...state, over: true }, events: [{ type: 'end' }] };
    return { state: { ...state, n: state.n + command.by }, events: [{ type: 'add', data: { by: command.by } }] };
  },
  tick: (state, dtMs) => ({ state: { ...state, n: state.n + 1 }, events: [{ type: 'tick', data: { dt: dtMs } }] }),
  isTerminal: (state) => state.over,
  score: (state) => state.n,
  checksum: (state) => hashState(state),
};

describe('runReplay3D', () => {
  it('turn-based replay matches the live dispatch sequence', () => {
    const log: ReplayLog3D<TurnCommand> = {
      v: 1,
      kernelId: 'test-turn',
      kernelVersion: '1.1.0',
      seed: 1,
      config: null,
      tickRate: 60,
      inputs: [
        [0, [{ type: 'add', n: 2 }, { type: 'add', n: 3 }]],
        [2, [{ type: 'add', n: 4 }]],
        [3, [{ type: 'finish' }]],
      ],
    };
    const replay = runReplay3D(log, turnKernel);
    expect(replay.state).toEqual({ count: 9, done: true });
    expect(replay.terminal).toBe(true);
    expect(replay.ticks).toBe(4);
    expect(replay.events.map((e) => e.type)).toEqual(['add', 'add', 'add', 'finish']);

    const loop = new GameLoop3D(turnKernel, { seed: 1, config: undefined });
    loop.dispatch({ type: 'add', n: 2 });
    loop.dispatch({ type: 'add', n: 3 });
    loop.advance(1000 / 60);
    loop.advance(1000 / 60);
    loop.dispatch({ type: 'add', n: 4 });
    loop.advance(1000 / 60);
    loop.dispatch({ type: 'finish' });
    expect(loop.state).toEqual(replay.state);
    expect(turnKernel.checksum(loop.state)).toBe(replay.checksum);
  });

  it('real-time replay applies commands before the tick of the same index', () => {
    const log: ReplayLog3D<RtCommand> = {
      v: 1,
      kernelId: 'test-rt',
      kernelVersion: '2.0.0',
      seed: 3,
      config: null,
      tickRate: 60,
      inputs: [[2, [{ type: 'add', by: 10 }]]],
    };
    const replay = runReplay3D(log, rtKernel);
    // tick0 +1, tick1 +1, tick2: +10 then tick +1 → 13
    expect(replay.state.n).toBe(13);
    expect(replay.ticks).toBe(3);
    expect(replay.events.map((e) => e.type)).toEqual(['tick', 'tick', 'add', 'tick']);
    expect(replay.checksum).toBe(hashState(replay.state));

    const loop = new GameLoop3D(rtKernel, { seed: 3, config: undefined });
    loop.advance((1000 / 60) * 2);
    loop.dispatch({ type: 'add', by: 10 });
    loop.advance(1000 / 60);
    expect(loop.state).toEqual(replay.state);
    expect(rtKernel.checksum(loop.state)).toBe(replay.checksum);
  });

  it('empty inputs replay to the initial state with zero ticks', () => {
    const log: ReplayLog3D<TurnCommand> = {
      v: 1,
      kernelId: 'test-turn',
      kernelVersion: '1.1.0',
      seed: 1,
      config: null,
      tickRate: 60,
      inputs: [],
    };
    const replay = runReplay3D(log, turnKernel);
    expect(replay.state).toEqual({ count: 0, done: false });
    expect(replay.ticks).toBe(0);
    expect(replay.terminal).toBe(false);
  });

  it('stops processing inputs after reaching terminal', () => {
    const log: ReplayLog3D<TurnCommand> = {
      v: 1,
      kernelId: 'test-turn',
      kernelVersion: '1.1.0',
      seed: 1,
      config: null,
      tickRate: 60,
      inputs: [
        [0, [{ type: 'finish' }]],
        [2, [{ type: 'add', n: 100 }]],
      ],
    };
    const replay = runReplay3D(log, turnKernel);
    expect(replay.state).toEqual({ count: 0, done: true });
    expect(replay.ticks).toBe(1);
    expect(replay.events.map((e) => e.type)).toEqual(['finish']);
  });

  it('rejects mismatched kernel identity, version and tickRate', () => {
    const base: ReplayLog3D<TurnCommand> = {
      v: 1,
      kernelId: 'test-turn',
      kernelVersion: '1.1.0',
      seed: 1,
      config: null,
      tickRate: 60,
      inputs: [],
    };
    expect(() => runReplay3D({ ...base, kernelId: 'other' }, turnKernel)).toThrow(/kernelId/);
    expect(() => runReplay3D({ ...base, kernelVersion: '0.12.0' }, turnKernel)).toThrow(/kernelVersion/);
    expect(() => runReplay3D({ ...base, v: 2 as unknown as 1 }, turnKernel)).toThrow(/version/);
    const rtLog: ReplayLog3D<RtCommand> = { ...base, kernelId: 'test-rt', kernelVersion: '2.0.0', tickRate: 30, inputs: [] };
    expect(() => runReplay3D(rtLog, rtKernel)).toThrow(/tickRate/);
  });

  it('rejects malformed inputs: unsorted, negative, non-integer tick, exceeding maxTicks', () => {
    const base: ReplayLog3D<TurnCommand> = {
      v: 1,
      kernelId: 'test-turn',
      kernelVersion: '1.1.0',
      seed: 1,
      config: null,
      tickRate: 60,
      inputs: [],
    };
    const add: TurnCommand = { type: 'add', n: 1 };
    expect(() => runReplay3D({ ...base, inputs: [[2, [add]], [1, [add]]] }, turnKernel)).toThrow(/sorted/);
    expect(() => runReplay3D({ ...base, inputs: [[-1, [add]]] }, turnKernel)).toThrow(/invalid replay tick/);
    expect(() => runReplay3D({ ...base, inputs: [[1.5, [add]]] }, turnKernel)).toThrow(/invalid replay tick/);
    expect(() => runReplay3D({ ...base, inputs: [[10, [add]]] }, turnKernel, { maxTicks: 5 })).toThrow(/maxTicks/);
    expect(() => runReplay3D(base, turnKernel, { maxTicks: 0 })).toThrow(RangeError);
  });
});

describe('ReplayRecorder', () => {
  const meta = { kernelId: 'test-turn', kernelVersion: '1.1.0', seed: 9, config: null, tickRate: 60 as const };

  it('skips empty command batches, merges same-tick commands and copies output', () => {
    const rec = new ReplayRecorder<TurnCommand>(meta);
    rec.record(0, []);
    rec.record(0, [{ type: 'add', n: 1 }]);
    rec.record(0, [{ type: 'add', n: 2 }]);
    rec.record(2, [{ type: 'add', n: 3 }]);
    rec.record(2, []);
    expect(rec.recordedEntries).toBe(2);
    const log = rec.toLog();
    expect(log).toEqual({
      v: 1,
      ...meta,
      inputs: [
        [0, [{ type: 'add', n: 1 }, { type: 'add', n: 2 }]],
        [2, [{ type: 'add', n: 3 }]],
      ],
    });
    log.inputs[0]?.[1].push({ type: 'add', n: 999 });
    expect(rec.toLog().inputs[0]?.[1]).toHaveLength(2);
  });

  it('rejects non-integer, negative or decreasing ticks', () => {
    const rec = new ReplayRecorder<TurnCommand>(meta);
    expect(() => rec.record(-1, [{ type: 'add', n: 1 }])).toThrow(RangeError);
    expect(() => rec.record(1.5, [{ type: 'add', n: 1 }])).toThrow(RangeError);
    rec.record(2, [{ type: 'add', n: 1 }]);
    expect(() => rec.record(1, [{ type: 'add', n: 1 }])).toThrow(/non-decreasing/);
  });

  it('recorded log replays to the same checksum as the live loop', () => {
    const loop = new GameLoop3D(turnKernel, { seed: meta.seed, config: undefined });
    const rec = new ReplayRecorder<TurnCommand>(meta);
    const tickMs = 1000 / 60;
    for (let tick = 0; tick < 5; tick += 1) {
      const command: TurnCommand = tick === 4 ? { type: 'finish' } : { type: 'add', n: tick + 1 };
      const cmds = tick === 1 ? [] : [command];
      for (const c of cmds) loop.dispatch(c);
      rec.record(tick, cmds);
      loop.advance(tickMs);
    }
    const replay = runReplay3D(rec.toLog(), turnKernel);
    expect(replay.checksum).toBe(turnKernel.checksum(loop.state));
    expect(replay.state).toEqual(loop.state);
    expect(replay.terminal).toBe(true);
  });
});