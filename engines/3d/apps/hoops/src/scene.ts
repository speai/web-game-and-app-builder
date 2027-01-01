// 投篮机（hoops）3D 场景层：三连场环境（街头 / 游乐园 / 海滩）+ 动态篮筐（`Net` 网兜脉冲）+ 篮球 + 目标光环 + 12 枚抛物线引导光点 + 粒子 / 镜头震动 / 动态灯光。
// 只依赖 @games3d/render（不直接 import three）；玩法状态全部来自 @games3d/kernel-hoops，抛体预测来自 @games3d/ballistics。

import {
  CameraShake,
  FxLayer3D,
  createSkyDome,
  createTexturedPlane,
  type LoadedGlb,
  type RigConfig,
  type SkyColors,
  type SkyDome,
  type Stage3D,
  type TexturedPlaneHandle,
} from '@games3d/render';
import type { GuideArc } from '@games3d/ballistics';
import {
  HOOPS_BALL_RADIUS,
  HOOPS_BOARD_HALF_W,
  HOOPS_BOARD_TOP_Y,
  HOOPS_COURTS,
  HOOPS_NEAR_X,
  HOOPS_NEAR_Z,
  HOOPS_RELEASE_Y,
  HOOPS_RIM_RADIUS,
  HOOPS_RIM_Y,
  HOOPS_RIM_Z,
  HOOPS_FAR_X,
  HOOPS_FAR_Z,
  HOOPS_MOTION_AMP_MAX,
  type HoopsCourt,
  type HoopsEvent,
  type HoopsState,
} from '@games3d/kernel-hoops';

export interface HoopsAssets {
  ball: LoadedGlb;
  hoop: LoadedGlb;
  ring: LoadedGlb;
  dot: LoadedGlb;
  envs: LoadedGlb[];
}

type Obj3D = LoadedGlb['scene'];

// ---------------------------------------------------------------------------
// 三场景氛围（assets-src/hoops/art-bible.md §7 COURT_LOOKS）
// ---------------------------------------------------------------------------

interface CourtLook {
  bg: number;
  fog: number;
  fogDensity: number;
  key: number;
  keyIntensity: number;
  keyPos: [number, number, number];
  rim: number;
  rimIntensity: number;
  rimPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  envIntensity: number;
  exposure: number;
  bloomStrength: number;
  sky: {
    top: number;
    horizon: number;
    bottom: number;
    sun: number;
    sunDir: [number, number, number];
    stars?: number;
    clouds?: number;
    cloudColor?: number;
    glowStrength?: number;
  };
}

const COURT_LOOKS: readonly CourtLook[] = [
  {
    // 0 街头球场：夜场霓虹暖光
    bg: 0x131a2e,
    fog: 0x1c2748,
    fogDensity: 0.007,
    key: 0xffd39a,
    keyIntensity: 1.5,
    keyPos: [-5, 9, 5],
    rim: 0x5cd0ff,
    rimIntensity: 0.8,
    rimPos: [6, 5.5, -7],
    hemiSky: 0x93a9e8,
    hemiGround: 0x1c2238,
    hemiIntensity: 0.44,
    envIntensity: 0.36,
    exposure: 1.0,
    bloomStrength: 0.2,
    sky: { top: 0x070d24, horizon: 0x3a3f86, bottom: 0x0a0e1e, sun: 0xffb060, sunDir: [-0.35, 0.2, -0.9], glowStrength: 0.28, stars: 0.82, clouds: 0.3, cloudColor: 0x6d7bd0 },
  },
  {
    // 1 游乐园嘉年华：莓紫暮色 + 蜜金灯串
    bg: 0x2a1e3e,
    fog: 0x54306a,
    fogDensity: 0.006,
    key: 0xffd9a8,
    keyIntensity: 1.45,
    keyPos: [4, 9, 6],
    rim: 0xff8ad0,
    rimIntensity: 0.75,
    rimPos: [-6, 5.5, -7],
    hemiSky: 0xffd0e8,
    hemiGround: 0x2c1838,
    hemiIntensity: 0.46,
    envIntensity: 0.36,
    exposure: 1.02,
    bloomStrength: 0.22,
    sky: { top: 0x1a1238, horizon: 0xff8a6a, bottom: 0x170f22, sun: 0xffd27a, sunDir: [0.34, 0.2, -0.9], glowStrength: 0.5, stars: 0.4, clouds: 0.52, cloudColor: 0xffa892 },
  },
  {
    // 2 海滩黄昏：落日熔金
    bg: 0x3a2638,
    fog: 0x8a4a56,
    fogDensity: 0.0058,
    key: 0xffb570,
    keyIntensity: 1.55,
    keyPos: [-6, 8, 4],
    rim: 0x7fd8ff,
    rimIntensity: 0.7,
    rimPos: [6, 5.0, -7],
    hemiSky: 0xffe0c0,
    hemiGround: 0x5a3826,
    hemiIntensity: 0.46,
    envIntensity: 0.38,
    exposure: 1.04,
    bloomStrength: 0.24,
    sky: { top: 0x2b3a78, horizon: 0xff9d5c, bottom: 0x2a1b2c, sun: 0xfff0b0, sunDir: [-0.52, 0.12, -0.85], glowStrength: 0.85, stars: 0.2, clouds: 0.64, cloudColor: 0xffc68c },
  },
];

const BLOOM_RADIUS = 0.32;
const BLOOM_THRESHOLD = 0.9;
const GUIDE_DOTS = 12;
const CAMERA_FOV = 46;
const CAMERA_ELEV = 0.16;
const CAMERA_TARGET_Y = 2.35;
const CAMERA_TARGET_Z = -2.2;
const COURT_FADE_SECONDS = 1.25;
const NET_KICK_DECAY = 2.2;
const BALL_SPIN_PER_M = 1 / HOOPS_BALL_RADIUS;
const WHEEL_OMEGA = 0.22;

const GOLD_TARGET_RING = 0xffd04d;
const GOLD_TARGET_GLOW = 0xfff6c2;
const GOLD_BALL_EMISSIVE = 0xff9d2e;

function clampNum(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpColorHex(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  return (Math.round(lerp(ar, br, t)) << 16) | (Math.round(lerp(ag, bg, t)) << 8) | Math.round(lerp(ab, bb, t));
}

function lerp3(a: readonly [number, number, number], b: readonly [number, number, number], t: number): [number, number, number] {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

interface MatLike {
  name?: string;
  emissive?: { setHex?: (h: number) => void; getHex?: () => number };
  emissiveIntensity?: number;
}

interface MeshLike {
  isMesh?: boolean;
  material?: unknown;
  geometry?: unknown;
}

interface GeomLike {
  computeBoundingBox?: () => void;
  boundingBox?: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } } | null;
  translate?: (x: number, y: number, z: number) => void;
}

interface TintSlot {
  mat: MatLike;
  hex: number;
  intensity: number;
}

function findByName(root: Obj3D, name: string): Obj3D | null {
  let found: Obj3D | null = null;
  root.traverse((o) => {
    if (!found && (o as unknown as { name?: string }).name === name) found = o as unknown as Obj3D;
  });
  return found;
}

function eachMaterial(root: Obj3D, cb: (m: MatLike) => void): void {
  root.traverse((o) => {
    const mesh = o as unknown as MeshLike;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const raw of mats) if (raw) cb(raw as MatLike);
  });
}

function collectTints(root: Obj3D, names: readonly string[]): TintSlot[] {
  const out: TintSlot[] = [];
  const seen = new Set<MatLike>();
  eachMaterial(root, (m) => {
    if (!m.name || !names.includes(m.name) || seen.has(m)) return;
    seen.add(m);
    out.push({ mat: m, hex: m.emissive?.getHex?.() ?? 0, intensity: typeof m.emissiveIntensity === 'number' ? m.emissiveIntensity : 1 });
  });
  return out;
}

function applyTint(slots: TintSlot[], hex: number | null, intensityScale = 1): void {
  for (const s of slots) {
    s.mat.emissive?.setHex?.(hex ?? s.hex);
    if (typeof s.mat.emissiveIntensity === 'number') s.mat.emissiveIntensity = s.intensity * (hex === null ? 1 : intensityScale);
  }
}

export interface FrameReport {
  ok: boolean;
  safe: { x: number; y: number; width: number; height: number };
  box: { minX: number; minY: number; maxX: number; maxY: number };
  viewport: { width: number; height: number };
  distance: number;
}

export interface SyncOptions {
  reducedMotion?: boolean;
}

export interface SceneInfo {
  court: HoopsCourt;
  courtTarget: HoopsCourt;
  courtMix: number;
  hoopX: number;
  ballPhase: string;
  guideDots: number;
  netKick: number;
  wheelSpin: number;
  pulse: number;
  golden: boolean;
  envsVisible: number;
  distance: number;
  aiming: boolean;
  qualityKey: string;
}

export class HoopsScene {
  private readonly stage: Stage3D;
  private readonly assets: HoopsAssets;
  private readonly envs: Obj3D[] = [];
  private readonly hoopObj: Obj3D;
  private readonly net: Obj3D | null;
  private readonly netBase = { x: 0, y: 0, z: 0 };
  private readonly wheel: Obj3D;
  private readonly ballObj: Obj3D;
  private readonly ringObj: Obj3D;
  private readonly dotObjs: Obj3D[] = [];
  private readonly ballTints: TintSlot[];
  private readonly ringTints: TintSlot[];
  private readonly sky: SkyDome;
  private readonly fx: FxLayer3D;
  private readonly shake: CameraShake;
  private readonly fxCap: number;
  /** 0.17.0 画质 2.0：三场地延伸地面（现有主题贴图平铺，替代纯色空底） */
  private grounds: TexturedPlaneHandle[] = [];

  private viewW = 390;
  private viewH = 844;
  private menuMode = true;
  private menuTime = 0;
  private fitDistance = 12;
  private rig: RigConfig = { kind: 'follow', damping: 0 };
  private courtShown: HoopsCourt = 0;
  private courtTarget: HoopsCourt = 0;
  private courtMix = 1;
  private pulse = 0;
  private golden = false;
  private aiming = false;
  private netKick = 0;
  private netKickMax = 1;
  private wheelSpin = 0;
  private guide: GuideArc | null = null;
  private guideShown = 0;
  private trailMs = 0;
  private lastBallPhase = '';
  private qualityKey = '';
  private lastAtmoKey = '';
  private disposed = false;

  constructor(stage: Stage3D, assets: HoopsAssets) {
    this.stage = stage;
    this.assets = assets;
    this.fxCap = 420;
    // 资产资源登记一次（克隆体共享同一份 geometry / texture）
    stage.track(assets.ball.scene);
    stage.track(assets.hoop.scene);
    stage.track(assets.ring.scene);
    stage.track(assets.dot.scene);
    for (const e of assets.envs) stage.track(e.scene);
    this.tuneMaterials();

    const scene = stage.scene as unknown as Obj3D;
    const look0 = COURT_LOOKS[0]!;

    this.sky = createSkyDome(this.skyColorsOf(look0), 150);
    this.sky.mesh.name = 'HoopsSkyDome';
    scene.add(stage.track(this.sky.mesh));

    // 三套场景：克隆一次，切换场地只做可见性
    for (let i = 0; i < HOOPS_COURTS; i += 1) {
      const src = assets.envs[i] ?? assets.envs[0]!;
      const env = src.scene.clone(true);
      env.name = `HoopsEnv-${i}`;
      env.visible = i === 0;
      scene.add(env);
      this.envs.push(env as unknown as Obj3D);
    }

    // 游乐园摩天轮：绕轮毂自转（pivot = hub Empty）
    const wheel = findByName(this.envs[1]!, 'Wheel');
    this.wheel = wheel ?? (this.envs[1]! as unknown as Obj3D);

    // 篮筐总成：position.x 跟随内核 hoopX；Net 网兜以包围盒中心为轴做入筐脉冲
    const hoop = assets.hoop.scene.clone(true);
    hoop.name = 'HoopsHoop';
    scene.add(hoop);
    this.hoopObj = hoop as unknown as Obj3D;
    const net = findByName(this.hoopObj, 'Net');
    this.net = net;
    if (net) {
      const g = (net as unknown as { geometry?: GeomLike }).geometry;
      if (g && g.computeBoundingBox && g.translate) {
        g.computeBoundingBox();
        const bb = g.boundingBox;
        if (bb) {
          const cx = (bb.min.x + bb.max.x) / 2;
          const cy = (bb.min.y + bb.max.y) / 2;
          const cz = (bb.min.z + bb.max.z) / 2;
          g.translate(-cx, -cy, -cz);
          const p = net.position;
          net.position.set(p.x + cx, p.y + cy, p.z + cz);
        }
      }
      this.netBase.x = net.position.x;
      this.netBase.y = net.position.y;
      this.netBase.z = net.position.z;
    }

    // 篮球
    const ball = assets.ball.scene.clone(true);
    ball.name = 'HoopsBall';
    ball.position.set(0, HOOPS_RELEASE_Y, HOOPS_NEAR_Z);
    scene.add(ball);
    this.ballObj = ball as unknown as Obj3D;
    this.ballTints = collectTints(this.ballObj, ['BallLeather']);

    // 投篮点光环
    const ring = assets.ring.scene.clone(true);
    ring.name = 'HoopsTargetRing';
    ring.position.set(0, 0.03, HOOPS_NEAR_Z);
    scene.add(ring);
    this.ringObj = ring as unknown as Obj3D;
    this.ringTints = collectTints(this.ringObj, ['TargetRing', 'TargetGlow']);

    // 12 枚引导光点（克隆体，瞄准时沿 previewGuide 抛物线显示）
    for (let i = 0; i < GUIDE_DOTS; i += 1) {
      const dot = assets.dot.scene.clone(true);
      dot.name = `HoopsGuideDot-${i}`;
      dot.visible = false;
      scene.add(dot);
      stage.track(dot);
      this.dotObjs.push(dot as unknown as Obj3D);
    }

    // 粒子与镜头震动
    this.fx = new FxLayer3D(this.fxCap);
    this.fx.points.name = 'HoopsFx';
    scene.add(stage.track(this.fx.points));
    this.shake = new CameraShake();

    this.applyCourtInstant(0);
  }

  private tuneMaterials(): void {
    // 反光过强的白框 / 白网 / 亚克力压一档高光（避免 Bloom 下泛白），实拍矩阵由 blownPct 兜底
    const tune: Record<string, { color?: number; emissive?: number }> = {
      BoardFrame: { color: 0.9, emissive: 0.18 },
      NetCord: { color: 0.96, emissive: 0.26 },
      BoardAcrylic: { color: 0.94 },
      CreamWhite: { color: 0.94 },
      SailWhite: { color: 0.92 },
      SteelBlue: { color: 0.95 },
    };
    const visit = (root: Obj3D): void => {
      root.traverse((o) => {
        const mesh = o as unknown as { isMesh?: boolean; material?: unknown };
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const raw of mats) {
          const m = raw as unknown as {
            name?: string;
            color?: { multiplyScalar?: (k: number) => void; setHex?: (h: number) => void };
            emissive?: { setHex?: (h: number) => void };
            emissiveIntensity?: number;
          };
          if (!m || !m.name) continue;
          if (m.name === 'GuideGlow') {
            // 引导光点统一改为冰青色：暖色球场 / 白色篮板上都清晰可辨，且一眼区分「预测轨迹」与实体场景
            m.color?.setHex?.(0x8fefff);
            m.emissive?.setHex?.(0x3fd2ff);
            if (typeof m.emissiveIntensity === 'number') m.emissiveIntensity = 2.2;
            continue;
          }
          const t = tune[m.name];
          if (!t) continue;
          if (t.color !== undefined && m.color?.multiplyScalar) m.color.multiplyScalar(t.color);
          if (t.emissive !== undefined && typeof m.emissiveIntensity === 'number') m.emissiveIntensity = t.emissive;
        }
      });
    };
    for (const glb of [this.assets.ball, this.assets.hoop, this.assets.ring, this.assets.dot, ...this.assets.envs]) {
      visit(glb.scene as unknown as Obj3D);
    }
  }

  // -------------------------------------------------------------------------
  // 场地切换与动态灯光
  // -------------------------------------------------------------------------

  private skyColorsOf(look: CourtLook): SkyColors {
    return {
      top: look.sky.top,
      horizon: look.sky.horizon,
      bottom: look.sky.bottom,
      sun: look.sky.sun,
      sunDir: look.sky.sunDir,
      glowStrength: look.sky.glowStrength ?? 1,
      stars: look.sky.stars ?? 0,
      clouds: look.sky.clouds ?? 0,
      cloudColor: look.sky.cloudColor ?? 0xffffff,
    };
  }

  /**
   * 0.17.0 画质 2.0：挂载三场地延伸地面（大尺寸平铺贴图平面，位于球场地板之下）。
   * 需在资产加载完成后、首帧前 await 调用。
   */
  async initBackdrop(): Promise<void> {
    const scene = this.stage.scene as unknown as Obj3D;
    const specs = [
      {
        url: './assets/textures/tex-hoops-street-asphalt.jpg',
        normalUrl: './assets/textures/tex-hoops-street-asphalt-normal.jpg',
        color: 0xb9bed0,
      },
      {
        url: './assets/textures/tex-hoops-park-confetti.jpg',
        normalUrl: './assets/textures/tex-hoops-park-confetti-normal.jpg',
        color: 0xc4b4c8,
      },
      {
        url: './assets/textures/tex-hoops-beach-boardwalk.jpg',
        normalUrl: './assets/textures/tex-hoops-beach-boardwalk-normal.jpg',
        color: 0xd2b898,
      },
    ];
    const planes = await Promise.all(
      specs.map((spec, i) =>
        createTexturedPlane({
          ...spec,
          name: `HoopsGround-${i}`,
          width: 150,
          height: 150,
          repeatX: 16,
          repeatY: 16,
          roughness: 0.92,
          metalness: 0,
          normalScale: 0.85,
          position: [0, -0.06, -6],
        }),
      ),
    );
    this.grounds = planes;
    const idx = this.courtShown;
    for (let i = 0; i < planes.length; i += 1) {
      planes[i]!.mesh.visible = i === idx;
      scene.add(planes[i]!.mesh as unknown as Obj3D);
    }
  }

  private applyCourtInstant(court: HoopsCourt): void {
    this.courtTarget = court;
    this.courtShown = court;
    this.courtMix = 1;
    this.applyLook(COURT_LOOKS[court]!, true);
  }

  /** 视觉场地切换（立即或平滑过渡）；玩法上的 court 由 sync 跟随内核 state.court。 */
  setCourt(court: HoopsCourt, instant = false): void {
    const c = (clampNum(court, 0, HOOPS_COURTS - 1) | 0) as HoopsCourt;
    if (instant) {
      this.applyCourtInstant(c);
      return;
    }
    if (c === this.courtTarget) return;
    if (this.courtMix >= 0.35) this.courtShown = this.courtTarget;
    this.courtTarget = c;
    this.courtMix = 0;
  }

  private mixLook(mix: number): CourtLook {
    const a = COURT_LOOKS[this.courtShown]!;
    const b = COURT_LOOKS[this.courtTarget]!;
    return {
      bg: lerpColorHex(a.bg, b.bg, mix),
      fog: lerpColorHex(a.fog, b.fog, mix),
      fogDensity: lerp(a.fogDensity, b.fogDensity, mix),
      key: lerpColorHex(a.key, b.key, mix),
      keyIntensity: lerp(a.keyIntensity, b.keyIntensity, mix),
      keyPos: lerp3(a.keyPos, b.keyPos, mix),
      rim: lerpColorHex(a.rim, b.rim, mix),
      rimIntensity: lerp(a.rimIntensity, b.rimIntensity, mix),
      rimPos: lerp3(a.rimPos, b.rimPos, mix),
      hemiSky: lerpColorHex(a.hemiSky, b.hemiSky, mix),
      hemiGround: lerpColorHex(a.hemiGround, b.hemiGround, mix),
      hemiIntensity: lerp(a.hemiIntensity, b.hemiIntensity, mix),
      envIntensity: lerp(a.envIntensity, b.envIntensity, mix),
      exposure: lerp(a.exposure, b.exposure, mix),
      bloomStrength: lerp(a.bloomStrength, b.bloomStrength, mix),
      sky: {
        top: lerpColorHex(a.sky.top, b.sky.top, mix),
        horizon: lerpColorHex(a.sky.horizon, b.sky.horizon, mix),
        bottom: lerpColorHex(a.sky.bottom, b.sky.bottom, mix),
        sun: lerpColorHex(a.sky.sun, b.sky.sun, mix),
        sunDir: lerp3(a.sky.sunDir, b.sky.sunDir, mix),
        stars: lerp(a.sky.stars ?? 0, b.sky.stars ?? 0, mix),
        clouds: lerp(a.sky.clouds ?? 0, b.sky.clouds ?? 0, mix),
        cloudColor: lerpColorHex(a.sky.cloudColor ?? 0xffffff, b.sky.cloudColor ?? 0xffffff, mix),
        glowStrength: lerp(a.sky.glowStrength ?? 1, b.sky.glowStrength ?? 1, mix),
      },
    };
  }

  /** 动态灯光：主光 / 轮廓光 / 曝光 / Bloom 随场地过渡、金球状态与入筐脉冲实时变化。 */
  private applyLook(look: CourtLook, force = false): void {
    let keyColor = look.key;
    let keyIntensity = look.keyIntensity;
    let rimColor = look.rim;
    let rimIntensity = look.rimIntensity;
    let hemiSky = look.hemiSky;
    let hemiIntensity = look.hemiIntensity;
    let exposure = look.exposure;
    let bloomStrength = look.bloomStrength;

    if (this.golden) {
      keyColor = lerpColorHex(keyColor, 0xffd166, 0.5);
      keyIntensity += 0.08;
      bloomStrength += 0.03;
    }
    if (this.aiming) {
      rimIntensity += 0.1;
      bloomStrength += 0.02;
    }
    if (this.pulse > 0.001) {
      keyIntensity += this.pulse * 0.5;
      exposure += this.pulse * 0.05;
      bloomStrength += this.pulse * 0.12;
    }

    const atmoKey = [
      look.bg,
      look.fog,
      look.fogDensity.toFixed(4),
      keyColor,
      keyIntensity.toFixed(3),
      rimColor,
      rimIntensity.toFixed(3),
      hemiSky,
      hemiIntensity.toFixed(3),
      look.envIntensity.toFixed(3),
      exposure.toFixed(3),
      bloomStrength.toFixed(3),
    ].join('|');
    if (!force && atmoKey === this.lastAtmoKey) return;
    this.lastAtmoKey = atmoKey;

    this.stage.setAtmosphere({
      background: look.bg,
      fogColor: look.fog,
      fogDensity: look.fogDensity,
      exposure,
      environmentIntensity: look.envIntensity,
      hemi: { sky: hemiSky, ground: look.hemiGround, intensity: hemiIntensity },
      key: { color: keyColor, intensity: keyIntensity, position: look.keyPos },
      rim: { color: rimColor, intensity: rimIntensity, position: look.rimPos },
      bloom: { strength: bloomStrength, radius: BLOOM_RADIUS, threshold: BLOOM_THRESHOLD },
    });
    this.sky.setColors({ ...this.skyColorsOf(look), sunDir: look.sky.sunDir });
    for (let i = 0; i < this.envs.length; i += 1) {
      this.envs[i]!.visible = this.courtMix >= 0.5 ? i === this.courtTarget : i === this.courtShown;
    }
    const groundShown = this.courtMix >= 0.5 ? this.courtTarget : this.courtShown;
    for (let i = 0; i < this.grounds.length; i += 1) this.grounds[i]!.mesh.visible = i === groundShown;
  }

  onQualityChanged(): void {
    this.qualityKey = this.stage.qualityPreset.key;
    const cap = this.qualityKey === 'ultra' ? 420 : this.qualityKey === 'high' ? 280 : 140;
    this.fx.setMaxParticles(cap);
  }

  setViewport(w: number, h: number, menu = false): void {
    this.viewW = Math.max(1, w);
    this.viewH = Math.max(1, h);
    this.menuMode = menu;
    this.fitCamera();
  }

  setMenuMode(on: boolean): void {
    this.menuMode = on;
    if (on) this.menuTime = 0;
  }

  reset(): void {
    this.pulse = 0;
    this.golden = false;
    this.aiming = false;
    this.netKick = 0;
    this.guide = null;
    this.guideShown = 0;
    this.trailMs = 0;
    this.lastBallPhase = '';
    this.fx.update(0);
    for (const d of this.dotObjs) d.visible = false;
    this.ballObj.position.set(0, HOOPS_RELEASE_Y, HOOPS_NEAR_Z);
    this.ballObj.visible = true;
    this.hoopObj.position.x = 0;
    this.ringObj.position.set(0, 0.03, HOOPS_NEAR_Z);
    applyTint(this.ballTints, null);
    applyTint(this.ringTints, null);
    if (this.net) {
      this.net.position.set(this.netBase.x, this.netBase.y, this.netBase.z);
      this.net.rotation.set(0, 0, 0);
      this.net.scale.set(1, 1, 1);
    }
  }

  // -------------------------------------------------------------------------
  // 相机拟合：篮筐全宽（含 ±1.15m 动态摆幅）+ 抛物线顶点 + 近 / 远出手点与地面光环
  // -------------------------------------------------------------------------

  private fitProjectionPoints(): Array<[number, number, number]> {
    const pts: Array<[number, number, number]> = [];
    const reach = HOOPS_BOARD_HALF_W + HOOPS_MOTION_AMP_MAX;
    const rimReach = HOOPS_RIM_RADIUS + HOOPS_MOTION_AMP_MAX + 0.12;
    // 篮板全宽 / 上沿 / 下沿（含最大摆幅）
    for (const sx of [-1, 1]) {
      pts.push([sx * reach, HOOPS_BOARD_TOP_Y + 0.06, HOOPS_RIM_Z - 0.62]);
      pts.push([sx * reach, 2.68, HOOPS_RIM_Z - 0.62]);
      pts.push([sx * rimReach, HOOPS_RIM_Y, HOOPS_RIM_Z]);
    }
    // 高抛弧线顶点区
    pts.push([0, 6.55, -3.3]);
    pts.push([-1.2, 5.7, -1.2], [1.2, 5.7, -1.2]);
    // 近距出手点（2 分位）与落点
    pts.push([-HOOPS_NEAR_X, HOOPS_RELEASE_Y, HOOPS_NEAR_Z], [HOOPS_NEAR_X, HOOPS_RELEASE_Y, HOOPS_NEAR_Z]);
    pts.push([-(HOOPS_NEAR_X + 0.25), 0, HOOPS_NEAR_Z + 0.25], [HOOPS_NEAR_X + 0.25, 0, HOOPS_NEAR_Z + 0.25]);
    // 远距出手点（3 分位）与地面光环
    pts.push([-HOOPS_FAR_X, HOOPS_RELEASE_Y, HOOPS_FAR_Z], [HOOPS_FAR_X, HOOPS_RELEASE_Y, HOOPS_FAR_Z]);
    pts.push([-(HOOPS_FAR_X + 0.45), 0, HOOPS_FAR_Z + 0.35], [HOOPS_FAR_X + 0.45, 0, HOOPS_FAR_Z + 0.35]);
    return pts;
  }

  private fitCamera(): void {
    const box = this.stage.box;
    const pts = this.fitProjectionPoints();
    const padX = Math.min(10, box.width * 0.026);
    const padTop = Math.min(96, box.height * 0.12);
    const padBottom = Math.min(74, box.height * 0.092);
    const tw = Math.max(40, box.width - padX * 2);
    const th = Math.max(40, box.height - padTop - padBottom);
    const cx = box.x + padX + tw / 2;
    const cy = box.y + padTop + th / 2;
    const halfW = tw / 2;
    const halfH = th / 2;
    let dist = clampNum(this.fitDistance || 12, 4, 80);
    for (let iter = 0; iter < 30; iter += 1) {
      this.applyRig(dist);
      let need = 1;
      for (const [x, y, z] of pts) {
        const p = this.stage.projectToView(x, y, z);
        need = Math.max(need, Math.abs(p.x - cx) / halfW, Math.abs(p.y - cy) / halfH);
      }
      if (Math.abs(need - 1) < 0.0025) break;
      dist = clampNum(dist * clampNum(need, 0.45, 2.2), 4, 90);
    }
    this.fitDistance = dist;
    this.applyRig(dist);
  }

  private applyRig(dist: number): void {
    const camY = CAMERA_TARGET_Y + Math.sin(CAMERA_ELEV) * dist;
    const camZ = CAMERA_TARGET_Z + Math.cos(CAMERA_ELEV) * dist;
    this.rig = {
      kind: 'follow',
      offset: [0, camY, camZ],
      lookAhead: -CAMERA_TARGET_Z,
      height: CAMERA_TARGET_Y,
      fov: CAMERA_FOV,
      damping: 0,
    };
    this.stage.setRig(this.rig);
    this.stage.updateCamera({ position: [0, 0, 0] }, 0);
  }

  frameReport(): FrameReport {
    const box = this.stage.box;
    const pts = this.fitProjectionPoints();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y, z] of pts) {
      const p = this.stage.projectToView(x, y, z);
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    const safe = { x: box.x, y: box.y, width: box.width, height: box.height };
    const ok = minX >= safe.x - 0.5 && minY >= safe.y - 0.5 && maxX <= safe.x + safe.width + 0.5 && maxY <= safe.y + safe.height + 0.5;
    return { ok, safe, box: { minX, minY, maxX, maxY }, viewport: { width: this.viewW, height: this.viewH }, distance: this.fitDistance };
  }

  // -------------------------------------------------------------------------
  // 投影（飘字 / 验收探针）
  // -------------------------------------------------------------------------

  projectWorld(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const p = this.stage.projectToView(x, y, z);
    return { x: p.x, y: p.y, visible: p.visible && p.ndcZ >= -1 && p.ndcZ <= 1 };
  }

  projectHoop(): { x: number; y: number; visible: boolean } {
    return this.projectWorld(this.hoopObj.position.x, HOOPS_RIM_Y + 0.55, HOOPS_RIM_Z + 0.15);
  }

  projectBall(): { x: number; y: number; visible: boolean } {
    return this.projectWorld(this.ballObj.position.x, this.ballObj.position.y, this.ballObj.position.z);
  }

  projectSpot(): { x: number; y: number; visible: boolean } {
    return this.projectWorld(this.ringObj.position.x, 0.25, this.ringObj.position.z);
  }

  /** 调试 / 场景规模。 */
  info(): SceneInfo {
    let envsVisible = 0;
    for (const e of this.envs) if (e.visible) envsVisible += 1;
    return {
      court: this.courtShown,
      courtTarget: this.courtTarget,
      courtMix: this.courtMix,
      hoopX: this.hoopObj.position.x,
      ballPhase: this.lastBallPhase || 'ready',
      guideDots: this.guideShown,
      netKick: this.netKick,
      wheelSpin: this.wheelSpin,
      pulse: this.pulse,
      golden: this.golden,
      envsVisible,
      distance: this.fitDistance,
      aiming: this.aiming,
      qualityKey: this.qualityKey,
    };
  }

  // -------------------------------------------------------------------------
  // 事件 → 粒子 / 网兜脉冲 / 灯光
  // -------------------------------------------------------------------------

  onEvent(ev: HoopsEvent): void {
    switch (ev.type) {
      case 'shoot':
        this.fx.emit({ position: [ev.x, ev.y - 0.05, ev.z], count: 6, color: 0xffe2b0, speed: 1.2, spread: 0.5, lifeMs: 300, gravity: -1.0, size: 0.07 });
        this.shake.add(0.02, false);
        break;
      case 'score': {
        const k = ev.swish ? 1.35 : 0.9;
        this.netKick = Math.max(this.netKick, k);
        this.netKickMax = Math.max(0.8, this.netKick);
        const cx = clampNum(ev.x, -HOOPS_MOTION_AMP_MAX, HOOPS_MOTION_AMP_MAX);
        const amber = ev.golden ? 0xffd84a : 0xffb347;
        const spark = ev.swish ? 34 : 20;
        this.fx.emit({ position: [cx, HOOPS_RIM_Y - 0.1, HOOPS_RIM_Z], count: spark, color: amber, speed: 3.0, spread: 1.0, lifeMs: 680, gravity: -3.6, size: 0.12 });
        this.fx.emit({ position: [cx, HOOPS_RIM_Y + 0.05, HOOPS_RIM_Z], count: ev.swish ? 18 : 10, color: 0xfff3d0, speed: 1.8, spread: 0.9, lifeMs: 480, gravity: -1.2, size: 0.09 });
        if (ev.golden) {
          this.fx.emit({ position: [cx, HOOPS_RIM_Y + 0.15, HOOPS_RIM_Z], count: 26, color: 0xffd84a, speed: 3.8, spread: 1.0, lifeMs: 860, gravity: -2.4, size: 0.14 });
        }
        this.pulse = Math.min(0.75, this.pulse + (ev.swish ? 0.42 : 0.3) + (ev.golden ? 0.12 : 0));
        this.shake.add(ev.swish ? 0.085 : 0.055, false);
        break;
      }
      case 'miss': {
        const px = clampNum(ev.x, -4, 4);
        const py = ev.reason === 'floor' ? 0.12 : clampNum(ev.y, 0.2, 6);
        const pz = clampNum(ev.z, -7, 4);
        this.fx.emit({ position: [px, py, pz], count: 9, color: 0xc8c2d8, speed: 1.3, spread: 0.9, lifeMs: 360, gravity: -1.8, size: 0.08 });
        this.shake.add(0.02, false);
        break;
      }
      default:
        break;
    }
  }

  // -------------------------------------------------------------------------
  // 引导抛物线
  // -------------------------------------------------------------------------

  setGuide(arc: GuideArc | null): void {
    this.guide = arc;
  }

  guideCount(): number {
    return this.guideShown;
  }

  // -------------------------------------------------------------------------
  // 每帧同步
  // -------------------------------------------------------------------------

  sync(state: HoopsState, dt: number, opts: SyncOptions = {}): void {
    if (this.disposed) return;
    const reduced = opts.reducedMotion === true;
    const tSec = state.elapsedMs / 1000;

    // 场地跟随内核 court
    if (state.court !== this.courtTarget) this.setCourt(state.court);

    // 场地过渡
    if (this.courtMix < 1) {
      this.courtMix = Math.min(1, this.courtMix + dt / COURT_FADE_SECONDS);
      this.applyLook(this.mixLook(this.courtMix), this.courtMix >= 1);
    }

    // 动态灯光状态
    const golden = state.golden && state.phase === 'playing';
    const aiming = state.aiming && state.phase === 'playing';
    if (golden !== this.golden || aiming !== this.aiming) {
      this.golden = golden;
      this.aiming = aiming;
      this.applyLook(this.mixLook(this.courtMix), true);
    }
    if (this.pulse > 0.001) {
      this.pulse = Math.max(0, this.pulse - dt * 2.4);
      this.applyLook(this.mixLook(this.courtMix));
    }

    // 篮筐：动态位置 + 网兜脉冲
    this.hoopObj.position.x = state.hoopX;
    this.netKick = Math.max(0, this.netKick - dt * NET_KICK_DECAY);
    if (this.net) {
      const k = this.netKick;
      const wobble = reduced ? 0 : Math.sin(k * Math.PI * 3.0) * k;
      this.net.rotation.set(0, wobble * 0.42, 0);
      const sy = 1 + Math.sin(k * Math.PI) * 0.13;
      const sxz = 1 + k * 0.08 - wobble * 0.03;
      this.net.scale.set(sxz, sy, sxz);
      this.net.position.set(this.netBase.x, this.netBase.y - k * 0.045, this.netBase.z);
    }

    // 摩天轮自转（暂停 dt=0 时冻结）
    this.wheelSpin += dt * WHEEL_OMEGA;
    this.wheel.rotation.z = this.wheelSpin;

    // 投篮点光环
    this.ringObj.position.set(state.spotX, 0.03, state.spotZ);
    if (!reduced) this.ringObj.rotation.y = tSec * (golden ? 1.7 : 0.65);
    const ringPulse = 1 + (reduced ? 0 : Math.sin(tSec * 3.2) * 0.035) + (aiming ? 0.06 : 0);
    this.ringObj.scale.set(ringPulse, 1, ringPulse);

    // 金球染色（环 / 球分别按材质名写 emissive）
    if (this.ringTints.length > 0) {
      for (const s of this.ringTints) {
        if (golden) {
          s.mat.emissive?.setHex?.(s.mat.name === 'TargetGlow' ? GOLD_TARGET_GLOW : GOLD_TARGET_RING);
          if (typeof s.mat.emissiveIntensity === 'number') s.mat.emissiveIntensity = s.intensity * 1.15;
        } else {
          s.mat.emissive?.setHex?.(s.hex);
          if (typeof s.mat.emissiveIntensity === 'number') s.mat.emissiveIntensity = s.intensity;
        }
      }
    }
    for (const s of this.ballTints) {
      if (golden) {
        s.mat.emissive?.setHex?.(GOLD_BALL_EMISSIVE);
        if (typeof s.mat.emissiveIntensity === 'number') s.mat.emissiveIntensity = 0.5 + (reduced ? 0 : Math.sin(tSec * 7) * 0.12);
      } else {
        s.mat.emissive?.setHex?.(s.hex);
        if (typeof s.mat.emissiveIntensity === 'number') s.mat.emissiveIntensity = s.intensity;
      }
    }

    // 篮球：ready 悬浮在出手点；flying / dead 完全跟随内核物理坐标
    const b = state.ball;
    const ball = this.ballObj;
    if (b.phase === 'ready') {
      const bob = reduced ? 0 : Math.sin(tSec * 2.4) * 0.035;
      const quiet = state.phase === 'idle' || state.phase === 'ended';
      const settle = !quiet && state.phase === 'playing' ? 1 + (reduced ? 0 : Math.sin(tSec * 6.5) * 0.015) : 1;
      ball.position.set(state.spotX, HOOPS_RELEASE_Y + bob + (quiet ? 0.04 : 0), state.spotZ);
      ball.scale.set(settle, 1 / settle, settle);
      if (!reduced) ball.rotation.y = tSec * 0.9;
      this.trailMs = 0;
    } else {
      ball.scale.set(1, 1, 1);
      ball.position.set(b.x, b.y, b.z);
      // 自转：滚动角速度 ∝ 水平速度 / 半径（绕两轴近似，避免直接依赖 three 四元数）
      const ang = dt * BALL_SPIN_PER_M;
      if (!reduced && dt > 0) {
        ball.rotation.x -= b.vz * ang;
        ball.rotation.z += b.vx * ang;
      }
      // 飞行拖尾粒子
      if (b.phase === 'flying' && !reduced) {
        this.trailMs += dt * 1000;
        const step = golden ? 34 : 52;
        if (this.trailMs >= step && b.flightMs < 2000) {
          this.trailMs = 0;
          this.fx.emit({
            position: [b.x, b.y, b.z],
            count: golden ? 3 : 2,
            color: golden ? 0xffd84a : 0xffb866,
            speed: 0.5,
            spread: 0.35,
            lifeMs: 420,
            gravity: -0.6,
            size: golden ? 0.085 : 0.06,
          });
        }
      } else {
        this.trailMs = 0;
      }
      if (b.phase === 'flying' && this.lastBallPhase === 'ready' && dt > 0) {
        // 出手瞬间手部尘光
        this.fx.emit({ position: [state.spotX, HOOPS_RELEASE_Y + 0.1, state.spotZ], count: 8, color: 0xffe2b0, speed: 1.6, spread: 0.7, lifeMs: 320, gravity: -1.4, size: 0.075 });
      }
    }
    this.lastBallPhase = b.phase;

    // 引导抛物线
    let shownDots = 0;
    const pts = this.guide ? this.guide.points : null;
    if (pts && state.phase === 'playing') {
      const n = Math.min(GUIDE_DOTS, pts.length);
      for (let i = 0; i < GUIDE_DOTS; i += 1) {
        const dot = this.dotObjs[i]!;
        if (i < n) {
          const p = pts[i]!;
          dot.visible = true;
          dot.position.set(p.x, p.y, p.z);
          const scale = 1.3 - (i / GUIDE_DOTS) * 0.5 + (reduced ? 0 : Math.sin(tSec * 8 - i * 0.6) * 0.08);
          dot.scale.setScalar(scale);
          dot.rotation.y = tSec * 2.0 + i;
          shownDots += 1;
        } else {
          dot.visible = false;
        }
      }
    } else if (this.guideShown > 0 || pts === null) {
      for (const dot of this.dotObjs) dot.visible = false;
    }
    this.guideShown = shownDots;

    // 相机：主菜单缓慢呼吸式横移；对局中固定追身机位 + 入筐震动
    this.stage.updateCamera({ position: [0, 0, 0] }, dt * 1000);
    if (this.menuMode && dt > 0) {
      this.menuTime += dt;
      const sway = reduced ? 0 : Math.sin(this.menuTime * 0.3) * 0.32;
      const hover = reduced ? 0 : Math.sin(this.menuTime * 0.23) * 0.06;
      this.stage.camera.position.x += sway;
      this.stage.camera.position.y += hover;
    }
    const [sx, sy, sz] = this.shake.update(dt * 1000, reduced);
    if (sx !== 0 || sy !== 0 || sz !== 0) {
      this.stage.camera.position.x += sx;
      this.stage.camera.position.y += sy;
      this.stage.camera.position.z += sz;
    }

    this.fx.update(dt * 1000);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.sky.dispose();
    for (const g of this.grounds) g.dispose();
    this.grounds = [];
    this.fx.dispose();
    // 其余几何 / 材质 / 贴图由 stage.tracked 在 stage.dispose() 统一释放
  }
}