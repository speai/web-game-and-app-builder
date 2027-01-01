import { describe, expect, it } from 'vitest';
import { ZERO, v3, vec3, type Vec3 } from '../src/index';

describe('vec3', () => {
  const a: Vec3 = [1, 2, 3];
  const b: Vec3 = [4, -5, 6];

  it('add / sub / scale / negate / addScaled', () => {
    expect(v3.add(a, b)).toEqual([5, -3, 9]);
    expect(v3.sub(b, a)).toEqual([3, -7, 3]);
    expect(v3.scale(a, 2)).toEqual([2, 4, 6]);
    expect(v3.negate(a)).toEqual([-1, -2, -3]);
    expect(v3.addScaled(a, b, 0.5)).toEqual([3, -0.5, 6]);
  });

  it('does not mutate inputs (readonly tuples)', () => {
    const p = vec3(1, 1, 1);
    v3.add(p, p);
    v3.normalize(p);
    expect(p).toEqual([1, 1, 1]);
  });

  it('dot product', () => {
    expect(v3.dot(a, b)).toBe(1 * 4 + 2 * -5 + 3 * 6);
    expect(v3.dot([1, 0, 0], [0, 1, 0])).toBe(0);
  });

  it('cross product follows the right-hand rule and is anticommutative', () => {
    expect(v3.cross([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]);
    expect(v3.cross([0, 1, 0], [0, 0, 1])).toEqual([1, 0, 0]);
    expect(v3.cross(a, b)).toEqual(v3.negate(v3.cross(b, a)));
    expect(v3.cross(a, a)).toEqual([0, 0, 0]);
  });

  it('length / lengthSq / distance / distanceSq', () => {
    expect(v3.lengthSq([3, 4, 0])).toBe(25);
    expect(v3.length([3, 4, 0])).toBe(5);
    expect(v3.distance([0, 0, 0], [0, 0, 3])).toBe(3);
    expect(v3.distanceSq([1, 1, 1], [1, 1, -1])).toBe(4);
  });

  it('normalize returns a unit vector and maps zero to ZERO without NaN', () => {
    const n = v3.normalize([0, 3, 4]);
    expect(n[0]).toBeCloseTo(0, 12);
    expect(n[1]).toBeCloseTo(0.6, 12);
    expect(n[2]).toBeCloseTo(0.8, 12);
    expect(v3.length(n)).toBeCloseTo(1, 12);
    expect(v3.normalize(ZERO)).toEqual(ZERO);
  });

  it('lerp hits endpoints and midpoint', () => {
    expect(v3.lerp([0, 0, 0], [10, 20, 30], 0)).toEqual([0, 0, 0]);
    expect(v3.lerp([0, 0, 0], [10, 20, 30], 1)).toEqual([10, 20, 30]);
    expect(v3.lerp([0, 0, 0], [10, 20, 30], 0.5)).toEqual([5, 10, 15]);
  });

  it('component-wise min / max', () => {
    expect(v3.min(a, b)).toEqual([1, -5, 3]);
    expect(v3.max(a, b)).toEqual([4, 2, 6]);
  });

  it('clampLength truncates only when longer than max', () => {
    const short = v3.clampLength([1, 0, 0], 2);
    expect(short).toEqual([1, 0, 0]);
    const long = v3.clampLength([0, 10, 0], 2);
    expect(long).toEqual([0, 2, 0]);
    expect(v3.clampLength(ZERO, 1)).toEqual(ZERO);
  });

  it('approxEqual respects epsilon', () => {
    expect(v3.approxEqual([1, 2, 3], [1 + 1e-9, 2, 3])).toBe(true);
    expect(v3.approxEqual([1, 2, 3], [1.01, 2, 3])).toBe(false);
    expect(v3.approxEqual([1, 2, 3], [1.01, 2, 3], 0.1)).toBe(true);
  });
});