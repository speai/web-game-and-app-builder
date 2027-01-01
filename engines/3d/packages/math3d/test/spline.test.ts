import { describe, expect, it } from 'vitest';
import { resampleSpline, sampleCatmullRom, samplePolyline, sampleSpline, type Vec3 } from '../src/index';

const line: readonly Vec3[] = [
  [0, 0, 0],
  [1, 0, 0],
  [2, 0, 0],
  [3, 0, 0],
];

const square: readonly Vec3[] = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 0, 1],
  [0, 0, 1],
];

describe('spline sampling', () => {
  it('polyline samples endpoints and midpoints linearly', () => {
    expect(samplePolyline([[0, 0, 0], [10, 0, 0]], 0)).toEqual([0, 0, 0]);
    expect(samplePolyline([[0, 0, 0], [10, 0, 0]], 1)).toEqual([10, 0, 0]);
    expect(samplePolyline([[0, 0, 0], [10, 0, 0]], 0.5)).toEqual([5, 0, 0]);
    expect(samplePolyline([[0, 0, 0], [10, 0, 0], [10, 10, 0]], 0.75)).toEqual([10, 5, 0]);
    expect(samplePolyline([[7, 8, 9]], 0.3)).toEqual([7, 8, 9]);
    expect(() => samplePolyline([], 0)).toThrow(RangeError);
  });

  it('clamps t outside [0, 1]', () => {
    expect(samplePolyline(line, -5)).toEqual([0, 0, 0]);
    expect(samplePolyline(line, 5)).toEqual([3, 0, 0]);
    expect(sampleCatmullRom(line, 5)).toEqual([3, 0, 0]);
  });

  it('open Catmull-Rom passes through every control point at equal parameter steps', () => {
    expect(sampleCatmullRom(line, 0)).toEqual([0, 0, 0]);
    const p1 = sampleCatmullRom(line, 1 / 3);
    expect(p1[0]).toBeCloseTo(1, 12);
    const p2 = sampleCatmullRom(line, 2 / 3);
    expect(p2[0]).toBeCloseTo(2, 12);
    const p3 = sampleCatmullRom(line, 1);
    expect(p3).toEqual([3, 0, 0]);
  });

  it('Catmull-Rom over evenly spaced collinear points stays on the line and is linear on interior segments', () => {
    // 两端端点复制会让首尾两段参数化变慢，但曲线仍严格落在直线上且单调
    let prevX = -1;
    for (let i = 0; i <= 60; i += 1) {
      const t = i / 60;
      const p = sampleCatmullRom(line, t);
      expect(p[1]).toBeCloseTo(0, 12);
      expect(p[2]).toBeCloseTo(0, 12);
      expect(p[0]).toBeGreaterThanOrEqual(0);
      expect(p[0]).toBeLessThanOrEqual(3);
      expect(p[0]).toBeGreaterThan(prevX);
      prevX = p[0];
    }
    for (const t of [0.4, 0.5, 0.6]) {
      expect(sampleCatmullRom(line, t)[0]).toBeCloseTo(3 * t, 12);
    }
  });

  it('two-point open spline degrades to linear interpolation', () => {
    const p = sampleCatmullRom([[0, 0, 0], [4, 0, 0]], 0.25);
    expect(p[0]).toBeCloseTo(1, 12);
  });

  it('closed Catmull-Rom loops back to the start and passes through control points', () => {
    const start = sampleCatmullRom(square, 0, true);
    const end = sampleCatmullRom(square, 1, true);
    expect(start).toEqual([0, 0, 0]);
    expect(end[0]).toBeCloseTo(0, 12);
    expect(end[1]).toBeCloseTo(0, 12);
    expect(end[2]).toBeCloseTo(0, 12);
    const atQuarter = sampleCatmullRom(square, 0.25, true);
    expect(atQuarter[0]).toBeCloseTo(1, 12);
    expect(atQuarter[2]).toBeCloseTo(0, 12);
  });

  it('sampleSpline dispatches by kind and resampleSpline returns evenly parameterised points', () => {
    expect(sampleSpline(line, 0.5, { kind: 'polyline' })[0]).toBeCloseTo(1.5, 12);
    expect(sampleSpline(line, 0.5)[0]).toBeCloseTo(1.5, 12);
    const pts = resampleSpline(square, 9, { closed: true });
    expect(pts).toHaveLength(9);
    expect(pts[0]).toEqual([0, 0, 0]);
    const last = pts[8] as Vec3;
    expect(last[0]).toBeCloseTo(0, 12);
    expect(last[2]).toBeCloseTo(0, 12);
    expect(resampleSpline(square, 1)).toHaveLength(1);
    expect(() => resampleSpline(square, 0)).toThrow(RangeError);
    expect(() => resampleSpline(square, 2.5)).toThrow(RangeError);
  });
});