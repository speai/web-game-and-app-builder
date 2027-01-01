import { describe, expect, it } from 'vitest';
import { fbm2D, fbm3D, valueNoise2D, valueNoise3D } from '../src/index';

describe('seeded value noise / fBm', () => {
  it('is deterministic per seed and varies across seeds', () => {
    expect(valueNoise2D(1.234, 5.678, 7)).toBe(valueNoise2D(1.234, 5.678, 7));
    expect(valueNoise2D(1.234, 5.678, 7)).not.toBe(valueNoise2D(1.234, 5.678, 8));
    expect(valueNoise3D(1.234, 5.678, 9.1, 7)).toBe(valueNoise3D(1.234, 5.678, 9.1, 7));
    expect(valueNoise3D(1.234, 5.678, 9.1, 7)).not.toBe(valueNoise3D(1.234, 5.678, 9.1, 8));
  });

  it('stays within [-1, 1]', () => {
    for (let i = 0; i < 400; i += 1) {
      const x = i * 0.371 - 50;
      const y = i * -0.193 + 20;
      const z = i * 0.077;
      const n2 = valueNoise2D(x, y, 3);
      const n3 = valueNoise3D(x, y, z, 3);
      expect(n2).toBeGreaterThanOrEqual(-1);
      expect(n2).toBeLessThanOrEqual(1);
      expect(n3).toBeGreaterThanOrEqual(-1);
      expect(n3).toBeLessThanOrEqual(1);
    }
  });

  it('is continuous across lattice cell boundaries', () => {
    const eps = 1e-4;
    const left = valueNoise2D(2 - eps, 3.3, 1);
    const right = valueNoise2D(2 + eps, 3.3, 1);
    expect(Math.abs(right - left)).toBeLessThan(1e-2);
    const left3 = valueNoise3D(1.5, 2 - eps, 3.5, 1);
    const right3 = valueNoise3D(1.5, 2 + eps, 3.5, 1);
    expect(Math.abs(right3 - left3)).toBeLessThan(1e-2);
  });

  it('fbm2D / fbm3D stay in [-1, 1], are deterministic and validate octaves', () => {
    for (let i = 0; i < 200; i += 1) {
      const x = i * 0.113;
      const y = i * 0.071;
      const z = i * 0.053;
      const f2 = fbm2D(x, y, { seed: 11, octaves: 5 });
      expect(f2).toBe(fbm2D(x, y, { seed: 11, octaves: 5 }));
      expect(f2).toBeGreaterThanOrEqual(-1);
      expect(f2).toBeLessThanOrEqual(1);
      const f3 = fbm3D(x, y, z, { seed: 11, octaves: 4 });
      expect(f3).toBe(fbm3D(x, y, z, { seed: 11, octaves: 4 }));
      expect(f3).toBeGreaterThanOrEqual(-1);
      expect(f3).toBeLessThanOrEqual(1);
    }
    expect(() => fbm2D(0, 0, { octaves: 0 })).toThrow(RangeError);
    expect(() => fbm3D(0, 0, 0, { octaves: 1.5 })).toThrow(RangeError);
  });
});