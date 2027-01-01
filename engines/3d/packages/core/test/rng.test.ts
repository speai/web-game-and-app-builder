import { describe, expect, it } from 'vitest';
import {
  nextFloat,
  nextInt,
  nextRange,
  nextUint32,
  normalizeSeed,
  pick,
  shuffle,
  type RngState,
} from '../src/index';

function takeFloats(state: RngState, n: number): number[] {
  const out: number[] = [];
  let s = state;
  for (let i = 0; i < n; i += 1) {
    const step = nextFloat(s);
    s = step.state;
    out.push(step.value);
  }
  return out;
}

describe('rng (mulberry32)', () => {
  it('normalizeSeed maps numbers to deterministic uint32', () => {
    expect(normalizeSeed(-1)).toBe(4294967295);
    expect(normalizeSeed(42.9)).toBe(42);
    expect(normalizeSeed(Number.NaN)).toBe(0);
    expect(normalizeSeed(Infinity)).toBe(0);
    expect(normalizeSeed(4294967296)).toBe(0);
  });

  it('nextUint32 returns uint32 values and advances state', () => {
    const a = nextUint32(123);
    expect(Number.isInteger(a.value)).toBe(true);
    expect(a.value).toBeGreaterThanOrEqual(0);
    expect(a.value).toBeLessThan(4294967296);
    expect(a.state).not.toBe(123);
    const b = nextUint32(a.state);
    expect(b.state).not.toBe(a.state);
  });

  it('nextFloat is deterministic per seed and differs across seeds', () => {
    expect(takeFloats(1, 8)).toEqual(takeFloats(1, 8));
    expect(takeFloats(1, 8)).not.toEqual(takeFloats(2, 8));
  });

  it('nextFloat stays in [0, 1) and is not trivially constant', () => {
    const values = takeFloats(42, 500);
    for (const v of values) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(new Set(values).size).toBe(500);
  });

  it('nextInt is deterministic and stays in [0, maxExclusive)', () => {
    for (const max of [1, 2, 3, 5, 7, 10, 100, 1000, 4294967296]) {
      let s = 777;
      const first: number[] = [];
      for (let i = 0; i < 50; i += 1) {
        const r = nextInt(s, max);
        expect(Number.isInteger(r.value)).toBe(true);
        expect(r.value).toBeGreaterThanOrEqual(0);
        expect(r.value).toBeLessThan(max);
        s = r.state;
        first.push(r.value);
      }
      let s2 = 777;
      const second: number[] = [];
      for (let i = 0; i < 50; i += 1) {
        const r = nextInt(s2, max);
        s2 = r.state;
        second.push(r.value);
      }
      expect(second).toEqual(first);
    }
  });

  it('nextInt(…, 1) always returns 0', () => {
    let s = 99;
    for (let i = 0; i < 20; i += 1) {
      const r = nextInt(s, 1);
      expect(r.value).toBe(0);
      s = r.state;
    }
  });

  it('nextInt is roughly uniform (no obvious bias)', () => {
    const buckets = new Array<number>(6).fill(0);
    let s = 20261227;
    for (let i = 0; i < 6000; i += 1) {
      const r = nextInt(s, 6);
      s = r.state;
      buckets[r.value] = (buckets[r.value] as number) + 1;
    }
    for (const count of buckets) {
      expect(count).toBeGreaterThan(800);
      expect(count).toBeLessThan(1200);
    }
  });

  it('nextInt rejects invalid bounds', () => {
    expect(() => nextInt(1, 0)).toThrow(RangeError);
    expect(() => nextInt(1, -3)).toThrow(RangeError);
    expect(() => nextInt(1, 1.5)).toThrow(RangeError);
    expect(() => nextInt(1, 4294967297)).toThrow(RangeError);
    expect(() => nextInt(1, Number.NaN)).toThrow(RangeError);
  });

  it('nextRange maps into [min, max)', () => {
    let s = 5;
    for (let i = 0; i < 100; i += 1) {
      const r = nextRange(s, -2, 3);
      expect(r.value).toBeGreaterThanOrEqual(-2);
      expect(r.value).toBeLessThan(3);
      s = r.state;
    }
  });

  it('pick is deterministic and rejects empty arrays', () => {
    const items = ['a', 'b', 'c', 'd'] as const;
    const r1 = pick(11, items);
    const r2 = pick(11, items);
    expect(r1).toEqual(r2);
    expect(items).toContain(r1.value);
    expect(() => pick(1, [])).toThrow(RangeError);
  });

  it('shuffle returns a deterministic permutation without mutating input', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const snapshot = [...input];
    const a = shuffle(7, input);
    const b = shuffle(7, input);
    expect(input).toEqual(snapshot);
    expect(a.items).toEqual(b.items);
    expect(a.state).toBe(b.state);
    expect([...a.items].sort((x, y) => x - y)).toEqual(snapshot);
    expect(a.items).not.toEqual(snapshot);
  });
});