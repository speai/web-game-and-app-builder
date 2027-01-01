import { describe, expect, it } from 'vitest';
import { EventBus } from '../src/index';

interface TestEvents {
  score: number;
  message: string;
  flag: undefined;
}

describe('EventBus', () => {
  it('delivers typed payloads to subscribers and supports unsubscribe', () => {
    const bus = new EventBus<TestEvents>();
    const scores: number[] = [];
    const off = bus.on('score', (n) => scores.push(n));
    bus.emit('score', 10);
    bus.emit('score', 20);
    off();
    bus.emit('score', 30);
    expect(scores).toEqual([10, 20]);
    expect(bus.listenerCount('score')).toBe(0);
  });

  it('once fires a single time', () => {
    const bus = new EventBus<TestEvents>();
    const seen: string[] = [];
    bus.once('message', (m) => seen.push(m));
    bus.emit('message', 'a');
    bus.emit('message', 'b');
    expect(seen).toEqual(['a']);
    expect(bus.listenerCount()).toBe(0);
  });

  it('unsubscribing during emit does not skip remaining listeners', () => {
    const bus = new EventBus<TestEvents>();
    const calls: string[] = [];
    const offA = bus.on('flag', () => {
      calls.push('a');
      offA();
    });
    bus.on('flag', () => calls.push('b'));
    bus.emit('flag', undefined);
    bus.emit('flag', undefined);
    expect(calls).toEqual(['a', 'b', 'b']);
  });

  it('adding a listener during emit does not fire it in the same emit', () => {
    const bus = new EventBus<TestEvents>();
    const calls: string[] = [];
    bus.on('score', () => {
      calls.push('first');
      bus.on('score', () => calls.push('late'));
    });
    bus.emit('score', 1);
    expect(calls).toEqual(['first']);
    bus.emit('score', 2);
    expect(calls).toEqual(['first', 'first', 'late']);
  });

  it('off removes only the given handler; clear removes all; listenerCount works', () => {
    const bus = new EventBus<TestEvents>();
    const a = (n: number): void => {
      void n;
    };
    const b = (n: number): void => {
      void n;
    };
    bus.on('score', a);
    bus.on('score', b);
    bus.on('message', (m) => {
      void m;
    });
    expect(bus.listenerCount()).toBe(3);
    bus.off('score', a);
    expect(bus.listenerCount('score')).toBe(1);
    bus.off('score', a);
    expect(bus.listenerCount('score')).toBe(1);
    bus.clear();
    expect(bus.listenerCount()).toBe(0);
    bus.emit('score', 1);
  });

  it('once unsubscriber cancels before firing', () => {
    const bus = new EventBus<TestEvents>();
    let called = 0;
    const off = bus.once('score', () => {
      called += 1;
    });
    off();
    bus.emit('score', 1);
    expect(called).toBe(0);
    expect(bus.listenerCount('score')).toBe(0);
  });
});