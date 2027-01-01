// 样条采样：折线（线性）与 Catmull-Rom（过控制点），用于轨道 / 相机路径 / 车道曲线。

import { lerp, type Vec3 } from './vec3';

export type SplineKind = 'polyline' | 'catmull-rom';

export interface SplineOptions {
  /** 默认 catmull-rom */
  kind?: SplineKind;
  closed?: boolean;
}

function clampT(t: number): number {
  if (!Number.isFinite(t)) return t > 0 ? 1 : 0;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

/** 沿折线等参数采样（每段等分参数，不等弧长） */
export function samplePolyline(points: readonly Vec3[], t: number): Vec3 {
  const n = points.length;
  if (n === 0) throw new RangeError('samplePolyline needs at least one point');
  const first = points[0] as Vec3;
  if (n === 1) return first;
  const x = clampT(t) * (n - 1);
  const i = Math.min(Math.floor(x), n - 2);
  return lerp(points[i] as Vec3, points[i + 1] as Vec3, x - i);
}

/** Catmull-Rom（张力 0.5）采样；open 时两端用端点复制，closed 时首尾相接 */
export function sampleCatmullRom(points: readonly Vec3[], t: number, closed = false): Vec3 {
  const n = points.length;
  if (n === 0) throw new RangeError('sampleCatmullRom needs at least one point');
  const first = points[0] as Vec3;
  if (n === 1) return first;
  if (n === 2 && !closed) return lerp(points[0] as Vec3, points[1] as Vec3, clampT(t));
  const u = clampT(t);
  const segments = closed ? n : n - 1;
  const scaled = u * segments;
  const seg = Math.min(Math.floor(scaled), segments - 1);
  const s = scaled - seg;
  const at = (index: number): Vec3 => {
    if (closed) {
      const m = ((index % n) + n) % n;
      return points[m] as Vec3;
    }
    const i = index < 0 ? 0 : index > n - 1 ? n - 1 : index;
    return points[i] as Vec3;
  };
  const p0 = at(seg - 1);
  const p1 = at(seg);
  const p2 = at(seg + 1);
  const p3 = at(seg + 2);
  const s2 = s * s;
  const s3 = s2 * s;
  const axis = (k: 0 | 1 | 2): number => {
    const a = p0[k];
    const b = p1[k];
    const c = p2[k];
    const d = p3[k];
    return 0.5 * (2 * b + (-a + c) * s + (2 * a - 5 * b + 4 * c - d) * s2 + (-a + 3 * b - 3 * c + d) * s3);
  };
  return [axis(0), axis(1), axis(2)];
}

export function sampleSpline(points: readonly Vec3[], t: number, options: SplineOptions = {}): Vec3 {
  if ((options.kind ?? 'catmull-rom') === 'polyline') return samplePolyline(points, t);
  return sampleCatmullRom(points, t, options.closed ?? false);
}

/** 等参数重采样为 count 个点（含两端；closed 时首尾重合） */
export function resampleSpline(points: readonly Vec3[], count: number, options: SplineOptions = {}): Vec3[] {
  if (!Number.isInteger(count) || count < 1) throw new RangeError('count must be a positive integer');
  const out: Vec3[] = [];
  if (count === 1) {
    out.push(sampleSpline(points, 0, options));
    return out;
  }
  for (let i = 0; i < count; i += 1) {
    out.push(sampleSpline(points, i / (count - 1), options));
  }
  return out;
}