import { describe, expect, it } from 'vitest';
import { HALF_PI, PI, TAU, dAtan2, dCos, dSin, reduceAngle } from '../src/index';

describe('deterministic trig', () => {
  it('special angles are accurate', () => {
    expect(dSin(0)).toBe(0);
    expect(dCos(0)).toBe(1);
    expect(dSin(HALF_PI)).toBeCloseTo(1, 12);
    expect(dCos(HALF_PI)).toBeCloseTo(0, 12);
    expect(dSin(PI)).toBeCloseTo(0, 12);
    expect(dCos(PI)).toBeCloseTo(-1, 12);
    expect(dSin(TAU)).toBeCloseTo(0, 12);
    expect(dCos(TAU)).toBeCloseTo(1, 12);
    expect(dSin(Math.PI / 6)).toBeCloseTo(0.5, 12);
    expect(dCos(Math.PI / 3)).toBeCloseTo(0.5, 12);
  });

  it('reduceAngle maps into (-π, π]', () => {
    expect(reduceAngle(0)).toBe(0);
    expect(reduceAngle(PI)).toBe(PI);
    expect(reduceAngle(-PI)).toBe(PI);
    expect(reduceAngle(3 * PI)).toBe(PI);
    expect(reduceAngle(TAU + 0.5)).toBeCloseTo(0.5, 12);
    expect(Number.isNaN(reduceAngle(Infinity))).toBe(true);
  });

  it('is odd for sin and even for cos', () => {
    for (const x of [0.3, 1.1, 2.7, 5.5, -4.2]) {
      expect(dSin(-x)).toBeCloseTo(-dSin(x), 12);
      expect(dCos(-x)).toBeCloseTo(dCos(x), 12);
    }
  });

  it('matches Math.sin/Math.cos within 1e-12 over [-20, 20]', () => {
    let maxErrSin = 0;
    let maxErrCos = 0;
    for (let i = 0; i <= 2000; i += 1) {
      const x = -20 + i * 0.02;
      maxErrSin = Math.max(maxErrSin, Math.abs(dSin(x) - Math.sin(x)));
      maxErrCos = Math.max(maxErrCos, Math.abs(dCos(x) - Math.cos(x)));
    }
    expect(maxErrSin).toBeLessThan(1e-12);
    expect(maxErrCos).toBeLessThan(1e-12);
  });

  it('matches Math.sin/Math.cos within 1e-11 for larger angles up to 1000 rad', () => {
    let maxErrSin = 0;
    let maxErrCos = 0;
    for (let i = 0; i <= 1000; i += 1) {
      const x = -1000 + i * 2.001;
      maxErrSin = Math.max(maxErrSin, Math.abs(dSin(x) - Math.sin(x)));
      maxErrCos = Math.max(maxErrCos, Math.abs(dCos(x) - Math.cos(x)));
    }
    expect(maxErrSin).toBeLessThan(1e-11);
    expect(maxErrCos).toBeLessThan(1e-11);
  });

  it('returns NaN for non-finite inputs', () => {
    expect(Number.isNaN(dSin(Number.NaN))).toBe(true);
    expect(Number.isNaN(dSin(Infinity))).toBe(true);
    expect(Number.isNaN(dCos(-Infinity))).toBe(true);
    expect(Number.isNaN(dAtan2(Number.NaN, 1))).toBe(true);
  });

  it('dAtan2 handles axis and diagonal special cases', () => {
    expect(dAtan2(0, 0)).toBe(0);
    expect(dAtan2(1, 0)).toBeCloseTo(HALF_PI, 12);
    expect(dAtan2(-1, 0)).toBeCloseTo(-HALF_PI, 12);
    expect(dAtan2(0, 1)).toBe(0);
    expect(dAtan2(0, -1)).toBeCloseTo(PI, 12);
    expect(dAtan2(1, 1)).toBeCloseTo(Math.PI / 4, 12);
    expect(dAtan2(-1, -1)).toBeCloseTo(-3 * Math.PI / 4, 12);
    expect(dAtan2(1, -1)).toBeCloseTo(3 * Math.PI / 4, 12);
    expect(dAtan2(-1, 1)).toBeCloseTo(-Math.PI / 4, 12);
  });

  it('dAtan2 matches Math.atan2 within 1e-12 over a grid', () => {
    let maxErr = 0;
    for (let ix = -100; ix <= 100; ix += 1) {
      const x = ix * 0.137 - 3.1;
      for (let iy = -100; iy <= 100; iy += 1) {
        const y = iy * 0.211 + 0.7;
        if (Math.abs(x) < 1e-12 || Math.abs(y) < 1e-12) continue;
        maxErr = Math.max(maxErr, Math.abs(dAtan2(y, x) - Math.atan2(y, x)));
      }
    }
    expect(maxErr).toBeLessThan(1e-12);
  });

  it('dAtan2 handles extreme ratios without NaN', () => {
    expect(dAtan2(1, 1e-300)).toBeCloseTo(HALF_PI, 12);
    expect(dAtan2(-1, 1e-300)).toBeCloseTo(-HALF_PI, 12);
    expect(dAtan2(1e-300, -1)).toBeCloseTo(PI, 12);
    expect(dAtan2(1e300, -1e-300)).toBeCloseTo(HALF_PI, 12);
  });
});