import { describe, expect, it } from 'vitest';
import { Tweens, easeInQuad, easeOutBack, easeOutCubic, linear } from '../src/index';

describe('easing', () => {
  it('all easings hit 0 at 0 and 1 at 1, and clamp outside [0, 1]', () => {
    for (const fn of [linear, easeInQuad, easeOutCubic, easeOutBack]) {
      expect(fn(0)).toBeCloseTo(0, 9);
      expect(fn(1)).toBeCloseTo(1, 9);
      expect(fn(-2)).toBe(fn(0));
      expect(fn(3)).toBe(fn(1));
    }
  });

  it('easeOutBack overshoots slightly before settling', () => {
    const mid = easeOutBack(0.7);
    expect(mid).toBeGreaterThan(1);
    expect(easeOutBack(1)).toBeCloseTo(1, 9);
  });

  it('easeOutCubic is monotonically increasing', () => {
    let prev = -1;
    for (let i = 0; i <= 20; i += 1) {
      const v = easeOutCubic(i / 20);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });
});

describe('Tweens', () => {
  it('interpolates linearly with explicit easing', () => {
    const tweens = new Tweens();
    const seen: number[] = [];
    const handle = tweens.add({ from: 0, to: 100, durationMs: 100, easing: linear, onUpdate: (v) => seen.push(v) });
    expect(handle.value).toBe(0);
    tweens.update(50);
    expect(handle.value).toBeCloseTo(50, 9);
    tweens.update(50);
    expect(handle.value).toBeCloseTo(100, 9);
    expect(handle.done).toBe(true);
    expect(seen).toEqual([50, 100]);
    expect(tweens.activeCount).toBe(0);
  });

  it('defaults to easeOutCubic', () => {
    const tweens = new Tweens();
    const handle = tweens.add({ from: 10, to: 20, durationMs: 100 });
    tweens.update(50);
    expect(handle.value).toBeCloseTo(10 + 10 * easeOutCubic(0.5), 9);
  });

  it('honours delay before starting', () => {
    const tweens = new Tweens();
    const handle = tweens.add({ from: 0, to: 10, durationMs: 100, delayMs: 50, easing: linear });
    tweens.update(30);
    expect(handle.value).toBe(0);
    tweens.update(20);
    expect(handle.value).toBe(0);
    tweens.update(50);
    expect(handle.value).toBeCloseTo(5, 9);
    expect(handle.done).toBe(false);
    tweens.update(50);
    expect(handle.value).toBeCloseTo(10, 9);
    expect(handle.done).toBe(true);
  });

  it('calls onComplete exactly once even across split updates', () => {
    const tweens = new Tweens();
    let completed = 0;
    let updates = 0;
    tweens.add({
      from: 0,
      to: 1,
      durationMs: 100,
      easing: linear,
      onUpdate: () => {
        updates += 1;
      },
      onComplete: () => {
        completed += 1;
      },
    });
    tweens.update(100);
    tweens.update(100);
    tweens.update(100);
    expect(completed).toBe(1);
    expect(updates).toBe(1);
  });

  it('cancel stops updates and removes the tween', () => {
    const tweens = new Tweens();
    let completed = 0;
    const handle = tweens.add({
      from: 0,
      to: 10,
      durationMs: 100,
      onComplete: () => {
        completed += 1;
      },
    });
    tweens.update(10);
    handle.cancel();
    expect(handle.done).toBe(true);
    tweens.update(1000);
    expect(completed).toBe(0);
    expect(tweens.activeCount).toBe(0);
  });

  it('supports chaining a new tween from onComplete', () => {
    const tweens = new Tweens();
    const log: string[] = [];
    tweens.add({
      from: 0,
      to: 1,
      durationMs: 100,
      onComplete: () => {
        log.push('first');
        tweens.add({
          from: 1,
          to: 2,
          durationMs: 100,
          easing: linear,
          onUpdate: (v) => log.push(`second:${v}`),
          onComplete: () => log.push('second-done'),
        });
      },
    });
    tweens.update(100);
    expect(tweens.activeCount).toBe(1);
    tweens.update(100);
    expect(log).toEqual(['first', 'second:2', 'second-done']);
    expect(tweens.activeCount).toBe(0);
  });

  it('zero-duration tween completes on the next update', () => {
    const tweens = new Tweens();
    let done = false;
    const handle = tweens.add({
      from: 5,
      to: 9,
      durationMs: 0,
      onComplete: () => {
        done = true;
      },
    });
    expect(handle.done).toBe(false);
    tweens.update(0);
    expect(done).toBe(true);
    expect(handle.value).toBe(9);
  });

  it('clear cancels everything and handle ids are unique', () => {
    const tweens = new Tweens();
    const h1 = tweens.add({ from: 0, to: 1, durationMs: 10 });
    const h2 = tweens.add({ from: 0, to: 1, durationMs: 10 });
    expect(h2.id).toBeGreaterThan(h1.id);
    tweens.clear();
    expect(tweens.activeCount).toBe(0);
    expect(h1.done).toBe(true);
  });

  it('rejects invalid options and negative dt', () => {
    const tweens = new Tweens();
    expect(() => tweens.add({ from: 0, to: 1, durationMs: -1 })).toThrow(RangeError);
    expect(() => tweens.add({ from: 0, to: 1, durationMs: 10, delayMs: -5 })).toThrow(RangeError);
    expect(() => tweens.add({ from: Number.NaN, to: 1, durationMs: 10 })).toThrow(RangeError);
    expect(() => tweens.update(-1)).toThrow(RangeError);
  });
});