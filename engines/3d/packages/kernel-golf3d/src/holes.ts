// golf3d（迷你高尔夫 · Mini Golf 3D）18 洞关卡数据（花园 6 / 海岛 6 / 太空 6）。
// 坐标：x 向右、z 向南（相机后方）；发球台在南（+z），球洞在北（-z）；所有矩形以中心 + 宽高定义。
// 每洞均由单元测试验证：内置 solution（auto）可真实物理模拟完成并低于/等于标准杆。

export const GOLF_WORLDS = ['garden', 'island', 'space'] as const;
export type GolfWorld = (typeof GOLF_WORLDS)[number];

export interface Rect {
  x: number;
  z: number;
  w: number;
  d: number;
}
export interface Circle {
  x: number;
  z: number;
  r: number;
}
export interface Vec2 {
  x: number;
  z: number;
}
export interface Slope extends Rect {
  /** 坡道在滚球时施加的加速度（单位/秒²） */
  ax: number;
  az: number;
}
export interface Boost extends Rect {
  bx: number;
  bz: number;
}
export interface Mover extends Rect {
  axis: 'x' | 'z';
  amp: number;
  period: number;
  phase: number;
}
export interface Windmill {
  x: number;
  z: number;
  blades: number;
  len: number;
  width: number;
  period: number;
  dir: 1 | -1;
  phase: number;
}
export interface GolfShot {
  angle: number;
  power: number;
}
export interface GolfHoleLayout {
  id: string;
  index: number;
  world: GolfWorld;
  name: string;
  nameEn: string;
  par: number;
  width: number;
  height: number;
  tee: Vec2;
  hole: Vec2;
  holeRadius: number;
  wind: Vec2;
  walls: Rect[];
  slopes: Slope[];
  sands: Rect[];
  waters: Rect[];
  boosts: Boost[];
  bumpers: Circle[];
  movers: Mover[];
  windmills: Windmill[];
}
export interface GolfHoleSpec extends GolfHoleLayout {
  solution: GolfShot[];
}

const r = (x: number, z: number, w: number, d: number): Rect => ({ x, z, w, d });
const slope = (x: number, z: number, w: number, d: number, ax: number, az: number): Slope => ({ x, z, w, d, ax, az });
const boost = (x: number, z: number, w: number, d: number, bx: number, bz: number): Boost => ({ x, z, w, d, bx, bz });
const bump = (x: number, z: number, r0: number): Circle => ({ x, z, r: r0 });
const zero: Vec2 = { x: 0, z: 0 };

type LayoutInput = Omit<GolfHoleLayout, 'walls' | 'slopes' | 'sands' | 'waters' | 'boosts' | 'bumpers' | 'movers' | 'windmills' | 'holeRadius' | 'wind' | 'id' | 'index' | 'world'> &
  Partial<Pick<GolfHoleLayout, 'walls' | 'slopes' | 'sands' | 'waters' | 'boosts' | 'bumpers' | 'movers' | 'windmills' | 'holeRadius' | 'wind'>>;

const hole = (id: string, index: number, world: GolfWorld, input: LayoutInput): GolfHoleLayout => ({
  id,
  index,
  world,
  name: input.name,
  nameEn: input.nameEn,
  par: input.par,
  width: input.width,
  height: input.height,
  tee: input.tee,
  hole: input.hole,
  holeRadius: input.holeRadius ?? 0.115,
  wind: input.wind ?? zero,
  walls: input.walls ?? [],
  slopes: input.slopes ?? [],
  sands: input.sands ?? [],
  waters: input.waters ?? [],
  boosts: input.boosts ?? [],
  bumpers: input.bumpers ?? [],
  movers: input.movers ?? [],
  windmills: input.windmills ?? [],
});

export const HOLE_LAYOUTS: readonly GolfHoleLayout[] = [
  // ---------------------------------------------------------------- 花园世界（garden 1–6）
  hole('garden-1', 0, 'garden', {
    name: '初试推杆', nameEn: 'First Putt', par: 2, width: 4.2, height: 5.8,
    tee: { x: 0, z: 2.2 }, hole: { x: 0, z: -2.2 },
  }),
  hole('garden-2', 1, 'garden', {
    name: '花园门柱', nameEn: 'Gate Posts', par: 2, width: 4.4, height: 5.8,
    tee: { x: 0, z: 2.2 }, hole: { x: 0, z: -2.2 },
    walls: [r(-0.62, 0.1, 0.42, 1.0), r(0.62, 0.1, 0.42, 1.0)],
  }),
  hole('garden-3', 2, 'garden', {
    name: '花坛弯道', nameEn: 'Flowerbed Bend', par: 3, width: 4.6, height: 6.0,
    tee: { x: -1.3, z: 2.2 }, hole: { x: 1.3, z: -2.2 },
    walls: [r(0.55, 0.3, 3.3, 0.3)],
  }),
  hole('garden-4', 3, 'garden', {
    name: '旋转风车', nameEn: 'Spinning Windmill', par: 3, width: 4.4, height: 6.0,
    tee: { x: 0, z: 2.3 }, hole: { x: 0, z: -2.3 },
    windmills: [{ x: 0, z: 0, blades: 2, len: 1.4, width: 0.16, period: 4.0, dir: 1, phase: 0 }],
  }),
  hole('garden-5', 4, 'garden', {
    name: 'S 形花径', nameEn: 'Garden S-Path', par: 3, width: 4.8, height: 6.2,
    tee: { x: -1.4, z: 2.2 }, hole: { x: 1.4, z: -2.2 },
    walls: [r(0.55, 1.0, 3.1, 0.28), r(-0.55, -1.0, 3.1, 0.28)],
  }),
  hole('garden-6', 5, 'garden', {
    name: '温室双坡', nameEn: 'Greenhouse Slopes', par: 3, width: 4.4, height: 6.0,
    tee: { x: 0, z: 2.3 }, hole: { x: -0.9, z: -2.3 },
    walls: [r(0.85, 0.2, 0.34, 1.8)],
    slopes: [slope(-0.4, 0.9, 2.0, 2.0, 1.5, 0)],
  }),

  // ---------------------------------------------------------------- 海岛世界（island 7–12）
  hole('island-1', 6, 'island', {
    name: '海滩直线', nameEn: 'Beach Straight', par: 2, width: 4.2, height: 5.8,
    tee: { x: 0, z: 2.2 }, hole: { x: 0, z: -2.2 },
    sands: [r(-1.1, 0.2, 0.9, 1.8), r(1.1, 0.2, 0.9, 1.8)],
    wind: { x: 0.45, z: 0 },
  }),
  hole('island-2', 7, 'island', {
    name: '礁石绕行', nameEn: 'Reef Detour', par: 3, width: 4.6, height: 6.2,
    tee: { x: -1.4, z: 2.3 }, hole: { x: 1.3, z: -2.3 },
    walls: [r(0.15, 0.3, 1.1, 1.5)],
    waters: [r(1.35, 1.6, 1.4, 1.1), r(-1.25, -1.5, 1.3, 1.1)],
  }),
  hole('island-3', 8, 'island', {
    name: '栈桥双沙', nameEn: 'Plank Bridge', par: 3, width: 4.6, height: 6.4,
    tee: { x: 0, z: 2.4 }, hole: { x: 0, z: -2.5 },
    waters: [r(-1.55, 0.1, 1.7, 1.1), r(1.55, 0.1, 1.7, 1.1)],
    sands: [r(-1.25, -1.5, 1.2, 1.0), r(1.25, -1.5, 1.2, 1.0)],
  }),
  hole('island-4', 9, 'island', {
    name: '椰林风车', nameEn: 'Palm Windmill', par: 3, width: 4.6, height: 6.2,
    tee: { x: 0, z: 2.3 }, hole: { x: 0, z: -2.3 },
    windmills: [{ x: 0, z: 0.2, blades: 2, len: 1.35, width: 0.16, period: 4.4, dir: -1, phase: 0.5 }],
    waters: [r(-1.75, 1.8, 1.1, 0.85), r(1.75, -1.9, 1.1, 0.85)],
  }),
  hole('island-5', 10, 'island', {
    name: '环礁弯道', nameEn: 'Atoll Turn', par: 4, width: 4.8, height: 6.4,
    tee: { x: -1.5, z: 2.4 }, hole: { x: 1.4, z: -2.4 },
    walls: [r(0.5, 0.35, 3.3, 0.28)],
    waters: [r(-1.15, -1.4, 1.2, 0.9)],
  }),
  hole('island-6', 11, 'island', {
    name: '火山岩坡', nameEn: 'Volcano Slopes', par: 3, width: 4.4, height: 6.0,
    tee: { x: 0, z: 2.3 }, hole: { x: 0, z: -2.3 },
    slopes: [slope(0, 1.0, 3.6, 2.0, 1.25, 0), slope(0, -1.0, 3.6, 1.8, -1.25, 0)],
  }),

  // ---------------------------------------------------------------- 太空世界（space 13–18）
  hole('space-1', 12, 'space', {
    name: '星港直线', nameEn: 'Starport Line', par: 2, width: 4.2, height: 6.0,
    tee: { x: 0, z: 2.25 }, hole: { x: 0, z: -2.3 },
    boosts: [boost(0, 0.5, 1.1, 1.1, 0, -2.8)],
  }),
  hole('space-2', 13, 'space', {
    name: '移动光墙', nameEn: 'Moving Light Wall', par: 3, width: 4.4, height: 6.2,
    tee: { x: 0, z: 2.3 }, hole: { x: 0, z: -2.3 },
    movers: [{ x: 0, z: 0.1, w: 2.0, d: 0.26, axis: 'x', amp: 0.65, period: 3.0, phase: 0 }],
  }),
  hole('space-3', 14, 'space', {
    name: '轨道弹珠', nameEn: 'Orbital Bumpers', par: 3, width: 4.6, height: 6.2,
    tee: { x: -1.2, z: 2.3 }, hole: { x: 1.2, z: -2.3 },
    bumpers: [bump(0.1, 0.5, 0.36), bump(-0.75, -0.6, 0.28), bump(0.8, -1.0, 0.26)],
  }),
  hole('space-4', 15, 'space', {
    name: '虫洞加速带', nameEn: 'Wormhole Boost', par: 3, width: 4.6, height: 6.4,
    tee: { x: 0, z: 2.4 }, hole: { x: 0, z: -2.5 },
    walls: [r(0.95, 0.2, 2.2, 0.3)],
    boosts: [boost(-1.0, 0.6, 0.85, 2.4, 0, -3.0)],
  }),
  hole('space-5', 16, 'space', {
    name: '双子星风车', nameEn: 'Twin Star Windmill', par: 4, width: 4.8, height: 6.4,
    tee: { x: 0, z: 2.4 }, hole: { x: -0.6, z: -2.5 },
    walls: [r(-1.1, 0.3, 0.28, 1.9)],
    windmills: [{ x: 0.8, z: 0.4, blades: 2, len: 1.3, width: 0.15, period: 3.8, dir: 1, phase: 0 }],
  }),
  hole('space-6', 17, 'space', {
    name: '终极引力井', nameEn: 'Gravity Well Finale', par: 4, width: 4.8, height: 6.6,
    tee: { x: 0, z: 2.5 }, hole: { x: 0, z: -2.6 },
    walls: [r(0.5, 1.05, 3.0, 0.28), r(-0.5, -0.95, 3.0, 0.28)],
    bumpers: [bump(0, 0, 0.3)],
    boosts: [boost(-1.4, 0, 0.7, 0.9, 0, -1.6)],
  }),
];