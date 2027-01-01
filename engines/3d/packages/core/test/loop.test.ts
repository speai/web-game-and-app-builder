import { describe, expect, it } from 'vitest';
import {
  GameLoop3D,
  StepClock,
  hashState,
  type Kernel3D,
  type KernelEvent3D,
} from '../src/index';

describe('StepClock', () => {
  it('60Hz: accumulates fractional frames and emits whole ticks', () => {
    const clock = new StepClock({ tickRate: 60 });
    expect(clock.stepMs).toBeCloseTo(16.6666667, 6);
    expect(clock.advance(clock.stepMs).ticks).toBe(1);
    expect(clock.alpha).toBeCloseTo(0, 6);
    const half = clock.stepMs / 2;
    const r1 = clock.advance(half);
    expect(r1.ticks).toBe(0);
    expect(r1.alpha).toBeCloseTo(0.5, 6);
    const r2 = clock.advance(half);
    expect(r2.ticks).toBe(1);
    expect(r2.alpha).toBeCloseTo(0, 6);
    const r3 = clock.advance(half);
    expect(r3.ticks).toBe(0);
    expect(r3.alpha).toBeCloseTo(0.5, 6);
  });

  it('30Hz: 100ms yields 3 ticks with no remainder', () => {
    const clock = new StepClock({ tickRate: 30 });
    const r = clock.advance(100);
    expect(r.ticks).toBe(3);
    expect(r.alpha).toBeCloseTo(0, 6);
    expect(r.droppedMs).toBe(0);
  });

  it('clamps long frames and drops overflow beyond maxSubSteps', () => {
    const clock = new StepClock({ tickRate: 60, maxSubSteps: 8, maxFrameMs: 250 });
    const r = clock.advance(10000);
    expect(r.ticks).toBe(8);
    expect(r.droppedMs).toBeCloseTo(250 - 8 * clock.stepMs, 6);
    expect(r.alpha).toBeCloseTo(0, 6);
    expect(r.droppedMs).toBeGreaterThan(0);
  });

  it('zero frame is a no-op', () => {
    const clock = new StepClock({ tickRate: 60 });
    const r = clock.advance(0);
    expect(r).toEqual({ ticks: 0, alpha: 0, droppedMs: 0 });
  });

  it('reset clears the accumulator', () => {
    const clock = new StepClock({ tickRate: 60 });
    clock.advance(clock.stepMs / 2);
    expect(clock.alpha).toBeCloseTo(0.5, 6);
    clock.reset();
    expect(clock.alpha).toBe(0);
  });

  it('rejects invalid configuration and negative frames', () => {
    expect(() => new StepClock({ tickRate: 45 as unknown as 60 })).toThrow(RangeError);
    expect(() => new StepClock({ tickRate: 60, maxSubSteps: 0 })).toThrow(RangeError);
    expect(() => new StepClock({ tickRate: 60, maxFrameMs: 0 })).toThrow(RangeError);
    const clock = new StepClock({ tickRate: 60 });
    expect(() => clock.advance(-1)).toThrow(RangeError);
    expect(() => clock.advance(Number.NaN)).toThrow(RangeError);
  });
});

interface CounterState {
  readonly n: number;
  readonly moves: number;
  readonly over: boolean;
}

type CounterCommand = { type: 'step'; by: number } | { type: 'end' };
type CounterEvent = KernelEvent3D & { type: 'step' | 'end' | 'invalid' };

const counterKernel: Kernel3D<CounterState, CounterCommand, CounterEvent, { unused: true }> = {
  id: 'test-counter',
  version: '1.1.0',
  mode: 'real-time',
  tickRate: 60,
  createInitialState: () => ({ n: 0, moves: 0, over: false }),
  dispatch: (state, command) => {
    if (state.over) return { state, events: [{ type: 'invalid' }] };
    if (command.type === 'end') return { state: { ...state, over: true }, events: [{ type: 'end' }] };
    return {
      state: { ...state, n: state.n + command.by, moves: state.moves + 1 },
      events: [{ type: 'step', data: { by: command.by } }],
    };
  },
  tick: (state, dtMs) => ({
    state: { ...state, n: state.n + 1 },
    events: [{ type: 'step', data: { dt: dtMs } }],
  }),
  isTerminal: (state) => state.over,
  score: (state) => state.n,
  checksum: (state) => hashState(state),
};

describe('GameLoop3D', () => {
  it('ticks at fixed steps and aggregates events in order', () => {
    const loop = new GameLoop3D(counterKernel, { seed: 1, config: { unused: true } });
    const stepMs = 1000 / 60;
    const r = loop.advance(stepMs * 3);
    expect(r.ticks).toBe(3);
    expect(r.state.n).toBe(3);
    expect(r.events).toHaveLength(3);
    expect(r.events.map((e) => e.data?.dt)).toEqual([stepMs, stepMs, stepMs]);
    expect(r.alpha).toBeCloseTo(0, 6);
  });

  it('dispatch applies immediately and rejects commands after terminal', () => {
    const loop = new GameLoop3D(counterKernel, { seed: 1, config: { unused: true } });
    const r = loop.dispatch({ type: 'step', by: 5 });
    expect(r.state.n).toBe(5);
    expect(loop.state.moves).toBe(1);
    loop.advance(1000 / 60);
    expect(loop.state.n).toBe(6);
    loop.dispatch({ type: 'end' });
    expect(loop.isTerminal).toBe(true);
    const after = loop.dispatch({ type: 'step', by: 100 });
    expect(after.state.n).toBe(6);
    expect(after.events[0]?.type).toBe('invalid');
  });

  it('pause freezes simulation without consuming frames; resume continues', () => {
    const loop = new GameLoop3D(counterKernel, { seed: 1, config: { unused: true } });
    loop.pause();
    const paused = loop.advance(1000);
    expect(paused).toEqual({ state: loop.state, events: [], ticks: 0, alpha: 0, droppedMs: 0 });
    expect(loop.state.n).toBe(0);
    loop.resume();
    const resumed = loop.advance(1000 / 60);
    expect(resumed.ticks).toBe(1);
    expect(loop.state.n).toBe(1);
  });

  it('stops ticking once terminal', () => {
    const loop = new GameLoop3D(counterKernel, { seed: 1, config: { unused: true } });
    loop.dispatch({ type: 'end' });
    const r = loop.advance(1000);
    expect(r.ticks).toBe(0);
    expect(r.events).toEqual([]);
    expect(loop.state.n).toBe(0);
  });

  it('reset re-initialises state, clock and pause flag', () => {
    const loop = new GameLoop3D(counterKernel, { seed: 1, config: { unused: true } });
    loop.pause();
    loop.advance(1000 / 60);
    loop.reset(2, { unused: true });
    expect(loop.paused).toBe(false);
    expect(loop.state.n).toBe(0);
    expect(loop.alpha).toBe(0);
    expect(loop.advance(1000 / 60).ticks).toBe(1);
  });

  it('turn-based kernels without tick still step the clock', () => {
    const turnKernel: Kernel3D<{ done: boolean }, { type: 'noop' }, KernelEvent3D> = {
      id: 'test-turn',
      version: '1.1.0',
      mode: 'turn-based',
      createInitialState: () => ({ done: false }),
      dispatch: (state) => ({ state, events: [] }),
      isTerminal: (state) => state.done,
      score: () => 0,
      checksum: (state) => hashState(state),
    };
    const loop = new GameLoop3D(turnKernel, { seed: 0, config: undefined });
    const r = loop.advance(1000 / 60);
    expect(r.ticks).toBe(1);
    expect(r.events).toEqual([]);
    expect(loop.state.done).toBe(false);
  });
});