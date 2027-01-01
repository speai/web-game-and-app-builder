import { describe, expect, it } from 'vitest';
import {
  aabbContainsPoint,
  aabbExpand,
  aabbFromCenterSize,
  aabbMerge,
  aabbOverlap,
  rayAabb,
  raySphere,
  sphereAabb,
  sphereSphere,
  type Aabb,
} from '../src/index';

const unitBox: Aabb = { min: [-1, -1, -1], max: [1, 1, 1] };

describe('aabb / sphere / ray', () => {
  it('aabbFromCenterSize builds min/max symmetrically', () => {
    expect(aabbFromCenterSize([1, 2, 3], [2, 4, 6])).toEqual({ min: [0, 0, 0], max: [2, 4, 6] });
  });

  it('aabbOverlap detects overlap and touching, rejects gaps', () => {
    const a: Aabb = { min: [0, 0, 0], max: [2, 2, 2] };
    const b: Aabb = { min: [2, 0, 0], max: [4, 2, 2] };
    const c: Aabb = { min: [2.001, 0, 0], max: [4, 2, 2] };
    expect(aabbOverlap(a, b)).toBe(true);
    expect(aabbOverlap(a, c)).toBe(false);
    expect(aabbOverlap(a, unitBox)).toBe(true);
  });

  it('aabbContainsPoint / expand / merge', () => {
    expect(aabbContainsPoint(unitBox, [0, 0, 0])).toBe(true);
    expect(aabbContainsPoint(unitBox, [1, 1, 1])).toBe(true);
    expect(aabbContainsPoint(unitBox, [1.01, 0, 0])).toBe(false);
    expect(aabbExpand(unitBox, 0.5)).toEqual({ min: [-1.5, -1.5, -1.5], max: [1.5, 1.5, 1.5] });
    const merged = aabbMerge(
      { min: [0, 0, 0], max: [1, 1, 1] },
      { min: [-2, 0.5, 0], max: [0.5, 3, 2] },
    );
    expect(merged).toEqual({ min: [-2, 0, 0], max: [1, 3, 2] });
  });

  it('sphereSphere includes touching spheres', () => {
    expect(sphereSphere({ center: [0, 0, 0], radius: 1 }, { center: [2, 0, 0], radius: 1 })).toBe(true);
    expect(sphereSphere({ center: [0, 0, 0], radius: 1 }, { center: [2.01, 0, 0], radius: 1 })).toBe(false);
    expect(sphereSphere({ center: [0, 0, 0], radius: 1 }, { center: [0.5, 0, 0], radius: 0.5 })).toBe(true);
  });

  it('sphereAabb checks closest point including corners', () => {
    expect(sphereAabb({ center: [1.7, 1.7, 1.7], radius: 1 }, unitBox)).toBe(false);
    expect(sphereAabb({ center: [1.7, 1.7, 1.7], radius: 1.3 }, unitBox)).toBe(true);
    expect(sphereAabb({ center: [0, 0, 0], radius: 0.1 }, unitBox)).toBe(true);
    expect(sphereAabb({ center: [3, 0, 0], radius: 0.5 }, unitBox)).toBe(false);
  });

  it('rayAabb hits, misses, detects inside origin and respects maxT', () => {
    const hit = rayAabb({ origin: [-5, 0, 0], dir: [1, 0, 0] }, unitBox);
    expect(hit.hit).toBe(true);
    expect(hit.t).toBeCloseTo(4, 12);
    const miss = rayAabb({ origin: [0, 2, 0], dir: [1, 0, 0] }, unitBox);
    expect(miss.hit).toBe(false);
    const inside = rayAabb({ origin: [0, 0, 0], dir: [0, 0, 1] }, unitBox);
    expect(inside).toEqual({ hit: true, t: 0 });
    const tooShort = rayAabb({ origin: [-5, 0, 0], dir: [1, 0, 0] }, unitBox, 3);
    expect(tooShort.hit).toBe(false);
    const behind = rayAabb({ origin: [-5, 0, 0], dir: [-1, 0, 0] }, unitBox);
    expect(behind.hit).toBe(false);
  });

  it('raySphere hits front surface, misses, detects inside origin, respects maxT and zero dir', () => {
    const s = { center: [0, 0, 0] as const, radius: 1 };
    const hit = raySphere({ origin: [-5, 0, 0], dir: [1, 0, 0] }, s);
    expect(hit.hit).toBe(true);
    expect(hit.t).toBeCloseTo(4, 12);
    expect(raySphere({ origin: [-5, 2, 0], dir: [1, 0, 0] }, s).hit).toBe(false);
    expect(raySphere({ origin: [0.2, 0, 0], dir: [1, 0, 0] }, s)).toEqual({ hit: true, t: 0 });
    expect(raySphere({ origin: [-5, 0, 0], dir: [1, 0, 0] }, s, 3).hit).toBe(false);
    expect(raySphere({ origin: [-5, 0, 0], dir: [0, 0, 0] }, s).hit).toBe(false);
  });
});