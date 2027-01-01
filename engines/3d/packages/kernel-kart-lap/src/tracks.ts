// kart-lap（迷你卡丁 · Kart Lap）三主题赛道几何：
// 闭合 Catmull-Rom 样条 → 等弧长采样中心线（点 / 切线 / 右法线 / 曲率）→ 加速带位置。
// 纯确定性数学（dSin / dCos / dAtan2），不使用任何 DOM / 时钟 / 随机。

import { TAU, dAtan2, reduceAngle, sampleCatmullRom, type Vec3 } from '@games3d/math3d';

export const KART_TRACKS = ['coast', 'neon', 'snow'] as const;
export type KartTrackId = (typeof KART_TRACKS)[number];

export interface TrackControlPoint {
  x: number;
  z: number;
}

export interface BoostPadSpec {
  /** 沿赛道的归一化位置 0..1 */
  frac: number;
  /** 相对中心线的横向偏移（米，正 = 右侧） */
  lateral: number;
  /** 沿赛道长度（米） */
  length: number;
  /** 横向半宽（米） */
  halfWidth: number;
}

export interface BoostPad {
  s: number;
  lateral: number;
  length: number;
  halfWidth: number;
  x: number;
  z: number;
  tx: number;
  tz: number;
}

export interface TrackSample {
  x: number;
  z: number;
  s: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  /** 有符号曲率（1/m，正 = 向右转） */
  curv: number;
}

export interface TrackSpec {
  id: KartTrackId;
  index: number;
  name: string;
  nameEn: string;
  subtitle: string;
  subtitleEn: string;
  laps: number;
  halfWidth: number;
  /** 三档星级用时阈值（秒） */
  starTimes: readonly [number, number, number];
  difficulty: 1 | 2 | 3;
  points: readonly TrackControlPoint[];
  boosts: readonly BoostPadSpec[];
}

export interface TrackLayout {
  id: KartTrackId;
  index: number;
  name: string;
  nameEn: string;
  subtitle: string;
  subtitleEn: string;
  laps: number;
  halfWidth: number;
  starTimes: readonly [number, number, number];
  difficulty: 1 | 2 | 3;
  spacing: number;
  length: number;
  samples: TrackSample[];
  boosts: BoostPad[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

const SPACING = 1.5;

export const TRACK_SPECS: readonly TrackSpec[] = [
  {
    id: 'coast',
    index: 0,
    name: '金湾海岸',
    nameEn: 'Golden Coast',
    subtitle: '椰林、灯塔与落日海湾的快速环道',
    subtitleEn: 'A fast seaside loop of palms, lighthouse and sunset bay',
    laps: 3,
    halfWidth: 3.8,
    starTimes: [50, 58, 68],
    difficulty: 1,
    points: [
      { x: 0, z: -38 },
      { x: 30, z: -36 },
      { x: 54, z: -18 },
      { x: 58, z: 10 },
      { x: 46, z: 36 },
      { x: 18, z: 46 },
      { x: -8, z: 40 },
      { x: -18, z: 26 },
      { x: -40, z: 28 },
      { x: -58, z: 14 },
      { x: -60, z: -12 },
      { x: -42, z: -30 },
      { x: -18, z: -42 },
    ],
    boosts: [
      { frac: 0.2, lateral: 0.9, length: 3.2, halfWidth: 1.25 },
      { frac: 0.52, lateral: -0.9, length: 3.2, halfWidth: 1.25 },
      { frac: 0.8, lateral: 0.2, length: 3.2, halfWidth: 1.25 },
    ],
  },
  {
    id: 'neon',
    index: 1,
    name: '霓虹都市',
    nameEn: 'Neon City',
    subtitle: '霓虹灯牌与立体天桥下的技术型街道赛道',
    subtitleEn: 'A technical downtown circuit under neon signs and overpasses',
    laps: 3,
    halfWidth: 3.5,
    starTimes: [73, 81, 93],
    difficulty: 3,
    points: [
      { x: 0, z: -36 },
      { x: 26, z: -36 },
      { x: 42, z: -22 },
      { x: 36, z: -6 },
      { x: 16, z: -2 },
      { x: 14, z: 14 },
      { x: 32, z: 20 },
      { x: 52, z: 30 },
      { x: 46, z: 48 },
      { x: 20, z: 52 },
      { x: 2, z: 38 },
      { x: -14, z: 50 },
      { x: -36, z: 52 },
      { x: -54, z: 34 },
      { x: -48, z: 14 },
      { x: -28, z: 8 },
      { x: -38, z: -10 },
      { x: -52, z: -24 },
      { x: -34, z: -38 },
      { x: -14, z: -44 },
    ],
    boosts: [
      { frac: 0.14, lateral: 0.0, length: 3.0, halfWidth: 1.2 },
      { frac: 0.44, lateral: -0.8, length: 3.0, halfWidth: 1.2 },
      { frac: 0.7, lateral: 0.8, length: 3.0, halfWidth: 1.2 },
      { frac: 0.9, lateral: 0.0, length: 3.0, halfWidth: 1.2 },
    ],
  },
  {
    id: 'snow',
    index: 2,
    name: '雪山回环',
    nameEn: 'Frost Peak',
    subtitle: '松林、雪坡与连续 S 弯的高原回环',
    subtitleEn: 'A highland loop of pines, snowbanks and flowing S-bends',
    laps: 3,
    halfWidth: 3.6,
    starTimes: [61, 69, 81],
    difficulty: 2,
    points: [
      { x: 0, z: -44 },
      { x: 28, z: -42 },
      { x: 50, z: -28 },
      { x: 64, z: -6 },
      { x: 54, z: 14 },
      { x: 32, z: 18 },
      { x: 18, z: 34 },
      { x: 28, z: 50 },
      { x: 10, z: 58 },
      { x: -12, z: 50 },
      { x: -18, z: 30 },
      { x: -38, z: 22 },
      { x: -58, z: 28 },
      { x: -68, z: 6 },
      { x: -58, z: -18 },
      { x: -40, z: -32 },
      { x: -20, z: -40 },
    ],
    boosts: [
      { frac: 0.18, lateral: -0.8, length: 3.1, halfWidth: 1.2 },
      { frac: 0.46, lateral: 0.8, length: 3.1, halfWidth: 1.2 },
      { frac: 0.74, lateral: -0.4, length: 3.1, halfWidth: 1.2 },
    ],
  },
];

function resampleClosed(points: readonly TrackControlPoint[], spacing: number): TrackSample[] {
  const ctrl: Vec3[] = points.map((p) => [p.x, 0, p.z]);
  const n = ctrl.length;
  const rawN = n * 48;
  const raw: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < rawN; i += 1) {
    const v = sampleCatmullRom(ctrl, i / rawN, true);
    raw.push({ x: v[0], z: v[2] });
  }
  const cum: number[] = [0];
  for (let i = 1; i <= rawN; i += 1) {
    const a = raw[i - 1]!;
    const b = raw[i % rawN]!;
    cum.push(cum[i - 1]! + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const total = cum[rawN]!;
  const count = Math.max(24, Math.round(total / spacing));
  const step = total / count;
  const samples: TrackSample[] = [];
  let cursor = 0;
  for (let i = 0; i < count; i += 1) {
    const target = i * step;
    while (cursor < rawN - 1 && cum[cursor + 1]! < target) cursor += 1;
    const segLen = cum[cursor + 1]! - cum[cursor]!;
    const t = segLen > 1e-9 ? (target - cum[cursor]!) / segLen : 0;
    const a = raw[cursor]!;
    const b = raw[(cursor + 1) % rawN]!;
    samples.push({
      x: a.x + (b.x - a.x) * t,
      z: a.z + (b.z - a.z) * t,
      s: target,
      tx: 0,
      tz: 0,
      nx: 0,
      nz: 0,
      curv: 0,
    });
  }
  // 中心差分切线 + 右法线 + 有符号曲率
  for (let i = 0; i < count; i += 1) {
    const prev = samples[(i - 1 + count) % count]!;
    const next = samples[(i + 1) % count]!;
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    const sm = samples[i]!;
    sm.tx = tx;
    sm.tz = tz;
    // 右手方向（面向切线时）：yaw=0 → T=(0,-1) → N=(1,0)
    sm.nx = -tz;
    sm.nz = tx;
  }
  for (let i = 0; i < count; i += 1) {
    const a = samples[(i - 1 + count) % count]!;
    const b = samples[(i + 1) % count]!;
    const cross = a.tx * b.tz - a.tz * b.tx;
    const dot = a.tx * b.tx + a.tz * b.tz;
    const dAng = dAtan2(cross, dot);
    samples[i]!.curv = dAng / (2 * step);
  }
  return samples;
}

function layoutFromSpec(spec: TrackSpec): TrackLayout {
  const samples = resampleClosed(spec.points, SPACING);
  const length = samples.length * SPACING;
  const boosts: BoostPad[] = spec.boosts.map((b) => {
    const frac = ((b.frac % 1) + 1) % 1;
    const idx = Math.round(frac * samples.length) % samples.length;
    const p = samples[idx]!;
    const s = idx * SPACING;
    return {
      s,
      lateral: b.lateral,
      length: b.length,
      halfWidth: b.halfWidth,
      x: p.x + p.nx * b.lateral,
      z: p.z + p.nz * b.lateral,
      tx: p.tx,
      tz: p.tz,
    };
  });
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of samples) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  return {
    id: spec.id,
    index: spec.index,
    name: spec.name,
    nameEn: spec.nameEn,
    subtitle: spec.subtitle,
    subtitleEn: spec.subtitleEn,
    laps: spec.laps,
    halfWidth: spec.halfWidth,
    starTimes: spec.starTimes,
    difficulty: spec.difficulty,
    spacing: SPACING,
    length,
    samples,
    boosts,
    bounds: { minX, maxX, minZ, maxZ },
  };
}

function sampleTrackRaw(samples: readonly TrackSample[], length: number, spacing: number, sIn: number): TrackSample {
  const n = samples.length;
  const s = ((sIn % length) + length) % length;
  const f = s / spacing;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const t = f - Math.floor(f);
  const a = samples[i0]!;
  const b = samples[i1]!;
  const tx = a.tx + (b.tx - a.tx) * t;
  const tz = a.tz + (b.tz - a.tz) * t;
  const tl = Math.hypot(tx, tz) || 1;
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    s,
    tx: tx / tl,
    tz: tz / tl,
    nx: -(tz / tl),
    nz: tx / tl,
    curv: a.curv + (b.curv - a.curv) * t,
  };
}

const BUILT: Record<KartTrackId, TrackLayout> = {
  coast: layoutFromSpec(TRACK_SPECS[0]!),
  neon: layoutFromSpec(TRACK_SPECS[1]!),
  snow: layoutFromSpec(TRACK_SPECS[2]!),
};

export const TRACKS: readonly TrackLayout[] = [BUILT.coast, BUILT.neon, BUILT.snow];
export const TRACK_MAP: Record<KartTrackId, TrackLayout> = BUILT;

export function getTrack(id: KartTrackId): TrackLayout {
  const t = TRACK_MAP[id];
  if (!t) throw new RangeError(`unknown kart track: ${id}`);
  return t;
}

/** 按弧长 s（米，可任意实数）采样中心线。 */
export function sampleTrack(track: TrackLayout, sIn: number, lateral = 0): TrackSample {
  const p = sampleTrackRaw(track.samples, track.length, track.spacing, sIn);
  return {
    ...p,
    x: p.x + p.nx * lateral,
    z: p.z + p.nz * lateral,
  };
}

/** 沿赛道前方 [fromM, toM] 之间的最大绝对曲率（用于 AI 弯前减速）。 */
export function maxCurvatureAhead(track: TrackLayout, s: number, fromM: number, toM: number): number {
  const steps = Math.max(1, Math.ceil((toM - fromM) / track.spacing));
  let worst = 0;
  for (let i = 0; i <= steps; i += 1) {
    const ss = s + fromM + ((toM - fromM) * i) / steps;
    const c = Math.abs(sampleTrack(track, ss).curv);
    if (c > worst) worst = c;
  }
  return worst;
}

export function trackLength(track: TrackLayout): number {
  return track.length;
}

export function trackAngleOf(tx: number, tz: number): number {
  return dAtan2(tx, -tz);
}

export { TAU, reduceAngle };