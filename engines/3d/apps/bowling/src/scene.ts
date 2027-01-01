// 保龄球道（bowling · Strike Lane 3D）3D 场景层：
// 整条 60ft 球道 + 回球机 / 记分屏 / 卡座（lane.glb）+ 三套球馆环境（env-neon / env-wood / env-space）+ 动态木纹贴图切换
// + 10 瓶倒瓶动画（旋转倒向 + 位移跟随内核）+ 滚动球 + 瞄准箭头 + 18 枚引导光点 + 粒子 / 镜头震动 / 脉冲灯光。
// 只依赖 @games3d/render 与 three 基础加载器；位置 / 姿态全部来自 @games3d/kernel-bowling（mm → m）。

import {
  CameraShake,
  FxLayer3D,
  createSkyDome,
  type LoadedGlb,
  type RigConfig,
  type SkyColors,
  type SkyDome,
  type Stage3D,
} from '@games3d/render';
import { Float32BufferAttribute, Matrix4, Mesh, RepeatWrapping, SRGBColorSpace, TextureLoader, type BufferGeometry, type Material, type Mesh as MeshType, type Texture } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BOWLING_BALL_RADIUS,
  BOWLING_FOUL_Z,
  BOWLING_HEAD_PIN_Z,
  BOWLING_PIN_COUNT,
  type BowlingGuidePoint,
  type BowlingEvent,
  type BowlingState,
} from '@games3d/kernel-bowling';
import { laneNormalUrl, laneTextureUrl, type ThemeId } from './options.js';

export interface BowlingAssets {
  ball: LoadedGlb;
  pin: LoadedGlb;
  guideDot: LoadedGlb;
  aimArrow: LoadedGlb;
  lane: LoadedGlb;
  envs: LoadedGlb[];
}

type Obj3D = LoadedGlb['scene'];

// ---------------------------------------------------------------------------
// 三球馆氛围（assets-src/bowling/art-bible.md §2）
// ---------------------------------------------------------------------------

interface LaneLook {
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

const THEME_ORDER: readonly ThemeId[] = ['neon', 'wood', 'space'];

const LOOKS: Record<ThemeId, LaneLook> = {
  neon: {
    bg: 0x0b0824,
    fog: 0x151038,
    fogDensity: 0.0062,
    key: 0xff8fc4,
    keyIntensity: 1.62,
    keyPos: [2.4, 5.6, -3.2],
    rim: 0x38e8ff,
    rimIntensity: 1.18,
    rimPos: [-3.2, 4.8, -9.5],
    hemiSky: 0x9a8cff,
    hemiGround: 0x160f2e,
    hemiIntensity: 0.5,
    envIntensity: 0.42,
    exposure: 1.04,
    bloomStrength: 0.24,
    sky: { top: 0x06041a, horizon: 0x38125f, bottom: 0x0a0620, sun: 0xff5fa2, sunDir: [0.22, 0.34, -0.91], glowStrength: 0.62, stars: 0.78, clouds: 0.16, cloudColor: 0x7b4dff },
  },
  wood: {
    bg: 0x2a1a14,
    fog: 0x3a261d,
    fogDensity: 0.0056,
    key: 0xffd9a0,
    keyIntensity: 1.66,
    keyPos: [3.2, 5.2, 2.6],
    rim: 0xff9b54,
    rimIntensity: 0.88,
    rimPos: [-3.4, 4.2, -11.0],
    hemiSky: 0xffe4c4,
    hemiGround: 0x2e1c14,
    hemiIntensity: 0.52,
    envIntensity: 0.44,
    exposure: 1.06,
    bloomStrength: 0.18,
    sky: { top: 0x1a0f0b, horizon: 0x6a3c24, bottom: 0x1a0f0a, sun: 0xffc27a, sunDir: [-0.35, 0.24, -0.9], glowStrength: 0.42, stars: 0.0, clouds: 0.2, cloudColor: 0xd9a070 },
  },
  space: {
    bg: 0x07051a,
    fog: 0x0d0a2c,
    fogDensity: 0.0058,
    key: 0x8f7bff,
    keyIntensity: 1.58,
    keyPos: [0.0, 6.0, -6.0],
    rim: 0x48f0d0,
    rimIntensity: 1.22,
    rimPos: [-3.4, 4.6, -9.0],
    hemiSky: 0x7f78e8,
    hemiGround: 0x0a0720,
    hemiIntensity: 0.48,
    envIntensity: 0.46,
    exposure: 1.0,
    bloomStrength: 0.26,
    sky: { top: 0x030214, horizon: 0x1c1452, bottom: 0x05031a, sun: 0x8f7bff, sunDir: [0.1, 0.46, -0.88], glowStrength: 0.72, stars: 1.0, clouds: 0.26, cloudColor: 0xa48cff },
  },
};

export const THEME_FX_COLOR: Record<ThemeId, number> = { neon: 0xff86d8, wood: 0xffd08a, space: 0x9fd8ff };

const BLOOM_RADIUS = 0.32;
const BLOOM_THRESHOLD = 0.9;
const GUIDE_DOTS = 24;
const CAMERA_FOV = 46;
const TARGET_BASE_Y = 0.62;
const TARGET_BASE_Z = -5.4;
const PIN_FALL_SECONDS = 0.34;
const BALL_RADIUS_M = BOWLING_BALL_RADIUS / 1000;
const READY_X = 0;
const READY_Z = BOWLING_FOUL_Z / 1000 + 0.12;
const HEAD_PIN_Z_M = BOWLING_HEAD_PIN_Z / 1000;
const LANE_TEX_REPEAT_Y = 2.2;

function clampNum(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

interface MatLike {
  name?: string;
  map?: Texture | null;
  normalMap?: Texture | null;
  normalScale?: { set?: (x: number, y: number) => void };
  emissive?: { setHex?: (h: number) => void; getHex?: () => number };
  emissiveIntensity?: number;
  color?: { setHex?: (h: number) => void; getHex?: () => number; multiplyScalar?: (k: number) => void };
  roughness?: number;
  metalness?: number;
  needsUpdate?: boolean;
}

interface MeshLike {
  isMesh?: boolean;
  material?: unknown;
  name?: string;
}

interface PinVisual {
  obj: Obj3D;
  fall: number;
  dirX: number;
  dirZ: number;
  wasDown: boolean;
  resetPop: number;
  prevX: number;
  prevZ: number;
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
  aiming?: boolean;
  power?: number;
}

export interface SceneInfo {
  theme: ThemeId;
  envsVisible: number;
  pinsStanding: number;
  pinsDown: number;
  ballPhase: string;
  guideDots: number;
  aiming: boolean;
  pulse: number;
  distance: number;
  qualityKey: string;
  laneTexture: string;
  pinFallen: number;
}

function eachMaterial(root: Obj3D, cb: (m: MatLike) => void): void {
  root.traverse((o) => {
    const mesh = o as unknown as MeshLike;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const raw of mats) if (raw) cb(raw as MatLike);
  });
}

export class BowlingScene {
  private readonly stage: Stage3D;
  private readonly assets: BowlingAssets;
  private readonly laneObj: Obj3D;
  private readonly envs: Obj3D[] = [];
  private readonly ballObj: Obj3D;
  private readonly arrowObj: Obj3D;
  private readonly pinObjs: PinVisual[] = [];
  private readonly dotObjs: Obj3D[] = [];
  private readonly sky: SkyDome;
  private readonly fx: FxLayer3D;
  private readonly shake: CameraShake;
  private readonly fxCap: number;
  private readonly laneMat: MatLike | null = null;
  private readonly laneTextures = new Map<ThemeId, { map: Texture; normal: Texture }>();
  private laneTextureKey = '';

  private viewW = 390;
  private viewH = 844;
  private menuMode = true;
  private menuTime = 0;
  private fitDistance = 18;
  private fitShiftY = 0;
  private camElev = 0.5;
  private rig: RigConfig = { kind: 'follow', damping: 0 };
  private theme: ThemeId = 'neon';
  private pulse = 0;
  private aiming = false;
  private power = 0.56;
  private guide: readonly BowlingGuidePoint[] | null = null;
  private guideShown = 0;
  private lastBallPhase = '';
  private ballRespawn = 0;
  private ballRollDist = 0;
  private prevBallX = 0;
  private prevBallZ = READY_Z;
  private trailMs = 0;
  private qualityKey = '';
  private lastAtmoKey = '';
  private disposed = false;

  constructor(stage: Stage3D, assets: BowlingAssets) {
    this.stage = stage;
    this.assets = assets;
    this.fxCap = 420;
    stage.track(assets.ball.scene);
    stage.track(assets.pin.scene);
    stage.track(assets.guideDot.scene);
    stage.track(assets.aimArrow.scene);
    stage.track(assets.lane.scene);
    for (const e of assets.envs) stage.track(e.scene);
    this.tuneMaterials();

    const scene = stage.scene as unknown as Obj3D;

    this.sky = createSkyDome(this.skyColorsOf(LOOKS.neon), 150);
    this.sky.mesh.name = 'BowlingSkyDome';
    scene.add(stage.track(this.sky.mesh));

    // 球道总成（唯一，共享材质；贴图按主题替换）
    const lane = assets.lane.scene.clone(true);
    lane.name = 'BowlingLane';
    // 顶部桁架在追身俯视机位下会横穿球道遮挡球瓶与引导线：隐藏之，保留两侧陈设与灯带
    lane.traverse((o) => {
      const name = (o as unknown as { name?: string }).name ?? '';
      if (name.startsWith('Truss')) (o as unknown as { visible: boolean }).visible = false;
    });
    // 静态合批：lane.glb 原为 48 个可见 Mesh（逐件 draw call），按材质合并后只占 16 次调用（画质零变化，0.18.0 性能预算收口）
    mergeStaticByMaterial(lane, ['Truss']);
    scene.add(lane);
    this.laneObj = lane as unknown as Obj3D;
    let laneMat: MatLike | null = null;
    eachMaterial(this.laneObj, (m) => {
      if (!laneMat && m.name === 'LaneSurface') laneMat = m;
    });
    this.laneMat = laneMat;

    // 三套球馆环境：克隆后只切可见性
    for (let i = 0; i < THEME_ORDER.length; i += 1) {
      const src = assets.envs[i] ?? assets.envs[0]!;
      const env = src.scene.clone(true);
      env.name = `BowlingEnv-${THEME_ORDER[i]}`;
      env.visible = i === 0;
      if (THEME_ORDER[i] === 'wood') {
        // 木馆顶棚横梁（pergola）在俯视机位同样会横切球道，隐藏后保留橡木墙板 / 吊灯 / 卡座 / 球架
        env.traverse((o) => {
          const name = (o as unknown as { name?: string }).name ?? '';
          if (name.startsWith('Beam')) (o as unknown as { visible: boolean }).visible = false;
        });
      }
      // 静态合批：三套球馆环境（72 / 152 / 110 个 Mesh）按材质合并为 6 / 10 / 9 次调用；同一材质实例保留，主题切换与换贴图逻辑不变
      mergeStaticByMaterial(env, THEME_ORDER[i] === 'wood' ? ['Beam'] : []);
      scene.add(env);
      this.envs.push(env as unknown as Obj3D);
    }

    // 球
    const ball = assets.ball.scene.clone(true);
    ball.name = 'BowlingBall';
    ball.position.set(READY_X, BALL_RADIUS_M, READY_Z);
    scene.add(ball);
    this.ballObj = ball as unknown as Obj3D;

    // 瞄准箭头（指向 three -Z；旋转 -yaw 对准方向）
    const arrow = assets.aimArrow.scene.clone(true);
    arrow.name = 'BowlingAimArrow';
    arrow.visible = false;
    arrow.position.set(READY_X, 0.03, READY_Z - 0.52);
    scene.add(arrow);
    this.arrowObj = arrow as unknown as Obj3D;

    // 10 个球瓶（按 BOWLING_PIN_LAYOUT 顺序，id 1..10）
    const pinSrc = assets.pin.scene;
    for (let i = 0; i < BOWLING_PIN_COUNT; i += 1) {
      const pin = pinSrc.clone(true);
      pin.name = `BowlingPin-${i + 1}`;
      pin.position.set(0, 0, HEAD_PIN_Z_M);
      scene.add(pin);
      this.pinObjs.push({ obj: pin as unknown as Obj3D, fall: 0, dirX: 0, dirZ: 1, wasDown: false, resetPop: 0, prevX: 0, prevZ: HEAD_PIN_Z_M });
    }

    // 引导光点
    for (let i = 0; i < GUIDE_DOTS; i += 1) {
      const dot = assets.guideDot.scene.clone(true);
      dot.name = `BowlingGuideDot-${i}`;
      dot.visible = false;
      scene.add(dot);
      this.dotObjs.push(dot as unknown as Obj3D);
    }

    this.fx = new FxLayer3D(this.fxCap);
    this.fx.points.name = 'BowlingFx';
    scene.add(stage.track(this.fx.points));
    this.shake = new CameraShake();

    // 初始主题
    this.applyThemeInstant('neon');
  }

  private tuneMaterials(): void {
    const tune: Record<string, { colorMul?: number; emissive?: number; emissiveHex?: number; roughness?: number }> = {
      GuideGlow: { emissiveHex: 0x59d8ff, emissive: 2.6 },
      AimCyan: { emissive: 3.0 },
    };
    const visit = (root: Obj3D): void => {
      eachMaterial(root, (m) => {
        if (!m.name) return;
        if (m.name === 'GuideGlow') {
          m.color?.setHex?.(0xbff6ff);
          m.emissive?.setHex?.(0x59d8ff);
          if (typeof m.emissiveIntensity === 'number') m.emissiveIntensity = 2.6;
          return;
        }
        const t = tune[m.name];
        if (!t) return;
        if (t.colorMul !== undefined && m.color?.multiplyScalar) m.color.multiplyScalar(t.colorMul);
        if (t.emissiveHex !== undefined) m.emissive?.setHex?.(t.emissiveHex);
        if (t.emissive !== undefined && typeof m.emissiveIntensity === 'number') m.emissiveIntensity = t.emissive;
        if (t.roughness !== undefined && typeof m.roughness === 'number') m.roughness = t.roughness;
      });
    };
    for (const glb of [this.assets.ball, this.assets.pin, this.assets.guideDot, this.assets.aimArrow, this.assets.lane, ...this.assets.envs]) {
      visit(glb.scene as unknown as Obj3D);
    }
  }

  /** 0.18.0：按主题加载球道基色 + 法线贴图（1024² / 512²，CC0 原创程序化）。首帧前 await。 */
  async initBackdrop(): Promise<void> {
    const loader = new TextureLoader();
    // 单文件 file:// 下 <img> 直连相对路径会被 CORS 拦截（TextureLoader 走 Image，不经 fetch shim）：
    // 统一先 fetch → blob URL 再解码，PWA / 单文件 / 原生壳同一路径（0.18.0 单文件 verify 实测修复）。
    const loadTex = async (url: string): Promise<Texture> => {
      let src = url;
      let blobUrl: string | null = null;
      try {
        const res = await fetch(url);
        if (res.ok) {
          blobUrl = URL.createObjectURL(await res.blob());
          src = blobUrl;
        }
      } catch {
        /* 回退直连 URL（http/https 同源场景可用） */
      }
      try {
        return await loader.loadAsync(src);
      } finally {
        if (blobUrl) URL.revokeObjectURL(blobUrl);
      }
    };
    await Promise.all(
      THEME_ORDER.map(async (theme) => {
        const [map, normal] = await Promise.all([loadTex(laneTextureUrl(theme)), loadTex(laneNormalUrl(theme))]);
        map.colorSpace = SRGBColorSpace;
        map.wrapS = map.wrapT = RepeatWrapping;
        map.repeat.set(1, LANE_TEX_REPEAT_Y);
        map.offset.set(0, 0);
        map.anisotropy = 4;
        map.needsUpdate = true;
        normal.wrapS = normal.wrapT = RepeatWrapping;
        normal.repeat.set(1, LANE_TEX_REPEAT_Y);
        normal.offset.set(0, 0);
        normal.anisotropy = 4;
        normal.needsUpdate = true;
        this.laneTextures.set(theme, { map, normal });
      }),
    );
    this.applyLaneTexture(this.theme);
  }

  private applyLaneTexture(theme: ThemeId): void {
    const tex = this.laneTextures.get(theme);
    if (!tex || !this.laneMat) return;
    const m = this.laneMat;
    m.map = tex.map;
    m.normalMap = tex.normal;
    m.normalScale?.set?.(0.55, 0.55);
    if (typeof m.roughness === 'number') m.roughness = theme === 'wood' ? 0.24 : 0.2;
    if (typeof m.metalness === 'number') m.metalness = theme === 'space' ? 0.14 : 0.05;
    m.needsUpdate = true;
    this.laneTextureKey = `tex-bowling-lane-${theme}.jpg`;
  }

  // -------------------------------------------------------------------------
  // 主题切换
  // -------------------------------------------------------------------------

  private skyColorsOf(look: LaneLook): SkyColors {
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

  private applyThemeInstant(theme: ThemeId): void {
    this.theme = theme;
    this.applyLaneTexture(theme);
    this.applyLook(LOOKS[theme], true);
  }

  setTheme(theme: ThemeId): void {
    if (theme === this.theme && this.lastAtmoKey) return;
    this.applyThemeInstant(theme);
  }

  getTheme(): ThemeId {
    return this.theme;
  }

  private applyLook(look: LaneLook, force = false): void {
    let keyIntensity = look.keyIntensity;
    let rimIntensity = look.rimIntensity;
    let exposure = look.exposure;
    let bloomStrength = look.bloomStrength;
    if (this.aiming) {
      rimIntensity += 0.08;
      bloomStrength += 0.02;
    }
    if (this.pulse > 0.001) {
      keyIntensity += this.pulse * 0.55;
      exposure += this.pulse * 0.055;
      bloomStrength += this.pulse * 0.12;
    }
    const atmoKey = [
      look.bg,
      look.fog,
      look.fogDensity.toFixed(4),
      look.key,
      keyIntensity.toFixed(3),
      look.rim,
      rimIntensity.toFixed(3),
      look.hemiSky,
      look.hemiIntensity.toFixed(3),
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
      hemi: { sky: look.hemiSky, ground: look.hemiGround, intensity: look.hemiIntensity },
      key: { color: look.key, intensity: keyIntensity, position: look.keyPos },
      rim: { color: look.rim, intensity: rimIntensity, position: look.rimPos },
      bloom: { strength: bloomStrength, radius: BLOOM_RADIUS, threshold: BLOOM_THRESHOLD },
    });
    this.sky.setColors(this.skyColorsOf(look));
    const idx = THEME_ORDER.indexOf(this.theme);
    for (let i = 0; i < this.envs.length; i += 1) this.envs[i]!.visible = i === idx;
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
    this.aiming = false;
    this.guide = null;
    this.guideShown = 0;
    this.trailMs = 0;
    this.lastBallPhase = 'ready';
    this.ballRespawn = 1;
    this.ballRollDist = 0;
    this.prevBallX = READY_X;
    this.prevBallZ = READY_Z;
    this.fx.update(0);
    for (const d of this.dotObjs) d.visible = false;
    this.arrowObj.visible = false;
    this.ballObj.position.set(READY_X, BALL_RADIUS_M, READY_Z);
    this.ballObj.rotation.set(0, 0, 0);
    this.ballObj.visible = true;
    for (const p of this.pinObjs) {
      p.fall = 0;
      p.wasDown = false;
      p.resetPop = 0;
      p.obj.rotation.set(0, 0, 0);
      p.obj.scale.setScalar(1);
    }
  }

  // -------------------------------------------------------------------------
  // 相机拟合（竖屏 LaneCam：完整球道 + 球瓶群位于画面上部；横屏拉宽收侧陈设）
  // -------------------------------------------------------------------------

  private isPortrait(): boolean {
    return this.viewW / Math.max(1, this.viewH) < 0.86;
  }

  private fitProjectionPoints(): Array<[number, number, number]> {
    const pts: Array<[number, number, number]> = [
      [-0.52, 0.0, 1.15],
      [0.52, 0.0, 1.15],
      [-0.72, 0.0, 0.35],
      [0.72, 0.0, 0.35],
      [-0.8, 0.0, -19.75],
      [0.8, 0.0, -19.75],
      [-0.42, 0.78, -19.2],
      [0.42, 0.78, -19.2],
      [0.0, 1.55, -20.15],
    ];
    // 横屏 / 平板与竖屏共用同一组球道 / 球瓶 / 挡板采点：保证球道占满可用中段，不因两侧高墙或座椅把镜头推远
    return pts;
  }

  private fitCamera(): void {
    const box = this.stage.box;
    const pts = this.fitProjectionPoints();
    const portrait = this.isPortrait();
    this.camElev = portrait ? 0.42 : 0.34;
    const padX = Math.min(14, box.width * 0.03);
    // 竖屏给顶部 HUD 与底部旋转三键留安全区；横屏矮视口收紧上下留白，让球道占满中段
    const padTop = portrait ? Math.min(96, box.height * 0.125) : Math.min(72, box.height * 0.18);
    const padBottom = portrait ? Math.min(92, box.height * 0.12) : Math.min(78, box.height * 0.2);
    const tw = Math.max(40, box.width - padX * 2);
    const th = Math.max(40, box.height - padTop - padBottom);
    const cx = box.x + padX + tw / 2;
    const cy = box.y + padTop + th / 2;
    const halfW = tw / 2;
    const halfH = th / 2;
    let dist = clampNum(this.fitDistance || 18, 6, 90);
    let shiftY = clampNum(this.fitShiftY, -4, 6);
    const tanHalf = Math.tan(((CAMERA_FOV / 2) * Math.PI) / 180);
    for (let iter = 0; iter < 48; iter += 1) {
      this.applyRig(dist, shiftY);
      let need = 0.1;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const [x, y, z] of pts) {
        const p = this.stage.projectToView(x, y, z);
        need = Math.max(need, Math.abs(p.x - cx) / halfW, Math.abs(p.y - cy) / halfH);
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
      const errY = (minY + maxY) / 2 - cy;
      const errX = (minX + maxX) / 2 - cx;
      const worldPerPx = (2 * dist * tanHalf) / Math.max(1, box.height);
      if (Math.abs(need - 1) < 0.002 && Math.abs(errY) < 0.7 && Math.abs(errX) < 0.7) break;
      dist = clampNum(dist * clampNum(need, 0.55, 2.0), 6, 120);
      shiftY = clampNum(shiftY - errY * worldPerPx, -4, 6);
    }
    this.fitDistance = dist;
    this.fitShiftY = shiftY;
    this.applyRig(dist, shiftY);
  }

  private applyRig(dist: number, shiftY: number): void {
    const targetY = TARGET_BASE_Y + shiftY;
    const camY = targetY + Math.sin(this.camElev) * dist;
    const camZ = TARGET_BASE_Z + Math.cos(this.camElev) * dist;
    this.rig = {
      kind: 'follow',
      offset: [0, camY, camZ],
      lookAhead: -TARGET_BASE_Z,
      height: targetY,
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

  projectBall(): { x: number; y: number; visible: boolean } {
    const p = this.ballObj.position;
    return this.projectWorld(p.x, p.y, p.z);
  }

  projectHeadPin(): { x: number; y: number; visible: boolean } {
    const head = this.pinObjs[0];
    if (head) return this.projectWorld(head.obj.position.x, 0.38, head.obj.position.z);
    return this.projectWorld(0, 0.38, HEAD_PIN_Z_M);
  }

  projectPin(index: number): { x: number; y: number; visible: boolean } {
    const pin = this.pinObjs[Math.max(0, Math.min(BOWLING_PIN_COUNT - 1, index))]!;
    return this.projectWorld(pin.obj.position.x, 0.3, pin.obj.position.z);
  }

  projectFoul(): { x: number; y: number; visible: boolean } {
    return this.projectWorld(0, 0.05, 0);
  }

  info(): SceneInfo {
    let envsVisible = 0;
    for (const e of this.envs) if (e.visible) envsVisible += 1;
    let pinsDown = 0;
    let pinFallen = 0;
    for (const p of this.pinObjs) {
      if (p.wasDown) pinsDown += 1;
      if (p.fall > 0.85) pinFallen += 1;
    }
    return {
      theme: this.theme,
      envsVisible,
      pinsStanding: BOWLING_PIN_COUNT - pinsDown,
      pinsDown,
      ballPhase: this.lastBallPhase || 'ready',
      guideDots: this.guideShown,
      aiming: this.aiming,
      pulse: this.pulse,
      distance: this.fitDistance,
      qualityKey: this.qualityKey,
      laneTexture: this.laneTextureKey,
      pinFallen,
    };
  }

  // -------------------------------------------------------------------------
  // 事件 → 粒子 / 脉冲 / 镜头震动
  // -------------------------------------------------------------------------

  onEvent(ev: BowlingEvent): void {
    const accent = THEME_FX_COLOR[this.theme];
    switch (ev.type) {
      case 'throw':
        this.fx.emit({ position: [0, 0.035, READY_Z], count: 8, color: 0xffe6c4, speed: 1.1, spread: 0.5, lifeMs: 320, gravity: -1.2, size: 0.05 });
        this.shake.add(0.012, false);
        break;
      case 'hit': {
        const px = clampNum(ev.x / 1000, -1.1, 1.1);
        const pz = clampNum(ev.z / 1000, -19.9, -17.6);
        this.fx.emit({ position: [px, 0.26, pz], count: 9, color: 0xfff1d0, speed: 1.9, spread: 0.7, lifeMs: 420, gravity: -3.0, size: 0.045 });
        this.fx.emit({ position: [px, 0.22, pz], count: 4, color: accent, speed: 1.4, spread: 0.6, lifeMs: 360, gravity: -2.2, size: 0.04 });
        this.shake.add(0.022, false);
        break;
      }
      case 'roll': {
        const px = clampNum(ev.x / 1000, -1.2, 1.2);
        const pz = clampNum(ev.z / 1000, -19.9, -17.4);
        if (ev.strike) {
          this.pulse = Math.min(0.95, this.pulse + 0.72);
          this.shake.add(0.095, false);
          this.fx.emit({ position: [0, 0.36, HEAD_PIN_Z_M - 0.35], count: 44, color: 0xffd86b, speed: 3.3, spread: 1.1, lifeMs: 900, gravity: -2.4, size: 0.065 });
          this.fx.emit({ position: [0, 0.3, HEAD_PIN_Z_M - 0.2], count: 22, color: 0xfff4d6, speed: 2.2, spread: 0.9, lifeMs: 640, gravity: -1.8, size: 0.055 });
        } else if (ev.spare) {
          this.pulse = Math.min(0.75, this.pulse + 0.36);
          this.shake.add(0.05, false);
          this.fx.emit({ position: [px, 0.3, pz], count: 24, color: accent, speed: 2.4, spread: 0.9, lifeMs: 680, gravity: -2.2, size: 0.055 });
        } else if (ev.gutter) {
          this.fx.emit({ position: [px, 0.08, pz], count: 8, color: 0x9aa4c4, speed: 0.9, spread: 0.5, lifeMs: 360, gravity: -1.4, size: 0.045 });
          this.shake.add(0.015, false);
        } else if (ev.pins > 0) {
          this.pulse = Math.min(0.5, this.pulse + 0.12 + ev.pins * 0.02);
          this.shake.add(0.03, false);
        }
        break;
      }
      default:
        break;
    }
  }

  // -------------------------------------------------------------------------
  // 引导线
  // -------------------------------------------------------------------------

  setGuide(points: readonly BowlingGuidePoint[] | null): void {
    this.guide = points;
  }

  guideCount(): number {
    return this.guideShown;
  }

  // -------------------------------------------------------------------------
  // 球瓶布局 / 倒瓶动画
  // -------------------------------------------------------------------------

  private updatePins(state: BowlingState, dt: number, reduced: boolean): void {
    for (let i = 0; i < BOWLING_PIN_COUNT; i += 1) {
      const vis = this.pinObjs[i]!;
      const kp = state.pins[i]!;
      const obj = vis.obj;
      const px = kp.x / 1000;
      const pz = kp.z / 1000;
      if (kp.down) {
        if (!vis.wasDown) {
          // 刚倒下：按运动方向 / 离开瓶位的方向决定倒向
          let dX = kp.vx;
          let dZ = kp.vz;
          if (dX === 0 && dZ === 0) {
            dX = px - kp.homeX / 1000;
            dZ = pz - kp.homeZ / 1000;
          }
          const dLen = Math.hypot(dX, dZ);
          if (dLen > 1e-5) {
            vis.dirX = dX / dLen;
            vis.dirZ = dZ / dLen;
          } else {
            vis.dirX = 0;
            vis.dirZ = 1;
          }
          vis.wasDown = true;
          vis.fall = reduced ? 1 : Math.max(0.05, Math.min(0.5, vis.fall));
        }
        vis.fall = reduced ? 1 : Math.min(1, vis.fall + dt / PIN_FALL_SECONDS);
        const e = 1 - Math.pow(1 - vis.fall, 2.4);
        const angle = e * 1.49;
        obj.position.set(px, 0.012 * e, pz);
        obj.rotation.order = 'YXZ';
        obj.rotation.y = Math.atan2(vis.dirX, vis.dirZ);
        obj.rotation.x = angle;
        obj.rotation.z = 0;
        // 倒下后沿地面再滑一点（由内核位移驱动），不额外做动画
        vis.resetPop = 0;
        obj.scale.setScalar(1);
      } else {
        // 未倒：位置跟随内核；被撞位移但未倒时按位移方向倾斜，回位后自动站直
        if (vis.wasDown) {
          // 重新摆瓶（新一局 / 第 10 局重置 / 新轮）
          vis.wasDown = false;
          vis.fall = 0;
          vis.resetPop = reduced ? 0 : 0.28;
        }
        const hx = kp.homeX / 1000;
        const hz = kp.homeZ / 1000;
        const dispX = px - hx;
        const dispZ = pz - hz;
        const disp = Math.hypot(dispX, dispZ);
        const tilt = disp > 0.004 ? Math.min(0.34, (disp / 0.26) * 0.34) : 0;
        obj.rotation.order = 'YXZ';
        if (tilt > 0.002 && !reduced) {
          obj.rotation.y = Math.atan2(dispX, dispZ);
          obj.rotation.x = tilt;
        } else {
          obj.rotation.x = 0;
          obj.rotation.y = 0;
        }
        obj.rotation.z = 0;
        obj.position.set(px, 0, pz);
        if (vis.resetPop > 0) {
          vis.resetPop = Math.max(0, vis.resetPop - dt);
          const k = 1 - vis.resetPop / 0.28;
          const s = 0.82 + 0.18 * (1 - Math.pow(1 - k, 3));
          obj.scale.setScalar(s);
        } else {
          obj.scale.setScalar(1);
        }
      }
      vis.prevX = px;
      vis.prevZ = pz;
    }
  }

  // -------------------------------------------------------------------------
  // 每帧同步
  // -------------------------------------------------------------------------

  sync(state: BowlingState, dt: number, opts: SyncOptions = {}): void {
    if (this.disposed) return;
    const reduced = opts.reducedMotion === true;
    const tSec = state.elapsedMs / 1000;

    // 瞄准 / 蓄力状态
    const aimingNow = opts.aiming === true && state.phase === 'playing' && state.ball.phase === 'ready';
    const powerNow = clampNum(opts.power ?? state.aimPower ?? 0.56, 0, 1);
    if (aimingNow !== this.aiming) {
      this.aiming = aimingNow;
      this.applyLook(LOOKS[this.theme]);
    }
    this.power = powerNow;
    if (this.pulse > 0.001) {
      this.pulse = Math.max(0, this.pulse - dt * 2.1);
      this.applyLook(LOOKS[this.theme]);
    }

    // 球
    const b = state.ball;
    const ball = this.ballObj;
    if (b.phase === 'ready') {
      const resting = state.phase === 'playing';
      const bob = !resting && !reduced ? Math.sin(tSec * 1.8) * 0.012 : 0;
      const charge = resting && aimingNow ? 1 + (reduced ? 0 : Math.sin(tSec * 7.5) * 0.012) + powerNow * 0.03 : 1;
      ball.position.set(READY_X, BALL_RADIUS_M + bob, READY_Z);
      ball.scale.set(1 / Math.sqrt(charge), charge, 1 / Math.sqrt(charge));
      if (resting && aimingNow && !reduced) ball.rotation.y = Math.sin(tSec * 5.0) * 0.12;
      else if (!resting && !reduced) ball.rotation.y = tSec * 0.5;
      this.prevBallX = READY_X;
      this.prevBallZ = READY_Z;
      this.ballRollDist = 0;
      this.trailMs = 0;
      if (this.lastBallPhase === 'rolling' || this.lastBallPhase === 'done') {
        this.ballRespawn = reduced ? 0 : 0.2;
      }
    } else {
      ball.scale.setScalar(1);
      const bx = b.x / 1000;
      const bz = b.z / 1000;
      const by = b.inGutter ? 0.052 : BALL_RADIUS_M;
      ball.position.set(bx, b.phase === 'done' ? Math.max(0.02, by - 0.03) : by, bz);
      if (dt > 0) {
        const mdx = bx - this.prevBallX;
        const mdz = bz - this.prevBallZ;
        this.prevBallX = bx;
        this.prevBallZ = bz;
        const dist = Math.hypot(mdx, mdz);
        this.ballRollDist += dist;
        if (!reduced) {
          ball.rotation.x -= mdz / BALL_RADIUS_M;
          ball.rotation.z -= mdx / BALL_RADIUS_M;
        }
        // 滚球拖尾微尘
        if (b.phase === 'rolling' && !reduced) {
          this.trailMs += dt * 1000;
          if (this.trailMs >= 46) {
            this.trailMs = 0;
            this.fx.emit({
              position: [bx, b.inGutter ? 0.045 : 0.03, bz],
              count: 1,
              color: THEME_FX_COLOR[this.theme],
              speed: 0.25,
              spread: 0.3,
              lifeMs: 340,
              gravity: 0.2,
              size: 0.035,
            });
          }
        }
      }
      if (this.lastBallPhase === 'ready' && dt > 0) {
        this.fx.emit({ position: [0, 0.05, READY_Z], count: 5, color: 0xffe6c4, speed: 1.0, spread: 0.5, lifeMs: 300, gravity: -1.0, size: 0.045 });
      }
    }
    if (this.ballRespawn > 0) {
      this.ballRespawn = Math.max(0, this.ballRespawn - dt);
      const k = 1 - this.ballRespawn / 0.2;
      const s = 0.72 + 0.28 * (1 - Math.pow(1 - k, 3));
      if (b.phase === 'ready') ball.scale.multiplyScalar(s);
    }
    this.lastBallPhase = b.phase;

    // 球瓶
    this.updatePins(state, dt, reduced);

    // 瞄准箭头
    if (aimingNow) {
      this.arrowObj.visible = true;
      const yaw = clampNum(state.aimYaw, -0.05, 0.05);
      this.arrowObj.rotation.y = -yaw;
      const len = 0.85 + powerNow * 0.85;
      this.arrowObj.scale.set(1, 1, len);
      this.arrowObj.position.set(Math.sin(yaw) * 0.5, 0.03, READY_Z - 0.42 - powerNow * 0.12);
    } else {
      this.arrowObj.visible = false;
    }

    // 引导光点
    let shownDots = 0;
    const pts = this.guide;
    if (pts && pts.length > 0 && state.phase === 'playing' && state.ball.phase === 'ready') {
      const n = Math.min(GUIDE_DOTS, pts.length);
      for (let i = 0; i < GUIDE_DOTS; i += 1) {
        const dot = this.dotObjs[i]!;
        if (i < n) {
          const p = pts[Math.floor((i * pts.length) / n)] ?? pts[pts.length - 1]!;
          dot.visible = true;
          dot.position.set(clampNum(p.x / 1000, -0.75, 0.75), 0.032, p.z / 1000);
          const k = i / Math.max(1, GUIDE_DOTS - 1);
          const sc = 1.25 - k * 0.45 + (reduced ? 0 : Math.sin(tSec * 8 - i * 0.55) * 0.07);
          dot.scale.setScalar(sc);
          if (!reduced) dot.rotation.y = tSec * 2.0 + i * 0.4;
          shownDots += 1;
        } else {
          dot.visible = false;
        }
      }
    } else if (pts && state.ball.phase === 'rolling') {
      // 球已出手：引导点快速收灭
      for (const dot of this.dotObjs) dot.visible = false;
    } else if (pts === null || pts.length === 0) {
      for (const dot of this.dotObjs) if (dot.visible) dot.visible = false;
    }
    this.guideShown = shownDots;

    // 相机：LaneCam 慢摆 + 震动
    this.stage.updateCamera({ position: [0, 0, 0] }, dt * 1000);
    if (this.menuMode && dt > 0) {
      this.menuTime += dt;
      const sway = reduced ? 0 : Math.sin(this.menuTime * 0.32) * 0.09;
      const hover = reduced ? 0 : Math.sin(this.menuTime * 0.24) * 0.03;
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
    for (const tex of this.laneTextures.values()) {
      tex.map.dispose();
      tex.normal.dispose();
    }
    this.laneTextures.clear();
    this.fx.dispose();
  }
}

// 静态合批：把一份静态 GLB 克隆按材质合并为单 Mesh（保留原材质实例，不改变外观 / 贴图 / 灯光），
// 把 lane 48→16、env-neon 72→6、env-wood 143→10、env-space 110→9 次 draw call 压回预算内。
// skipPrefixes 命名的节点（Truss / Beam）不参与合并，等于在合批结果中剔除。
function mergeStaticByMaterial(root: Obj3D, skipPrefixes: readonly string[]): number {
  root.updateMatrixWorld(true);
  const invRoot = new Matrix4().copy(root.matrixWorld).invert();
  const meshes: MeshType[] = [];
  root.traverse((o) => {
    const m = o as unknown as MeshType;
    if (!m.isMesh || !m.geometry || !m.material || Array.isArray(m.material)) return;
    const name = (o as unknown as { name?: string }).name ?? '';
    if (skipPrefixes.some((p) => name.startsWith(p))) return;
    meshes.push(m);
  });
  if (meshes.length === 0) return 0;

  interface Group { mat: Material; geos: BufferGeometry[]; cast: boolean; receive: boolean }
  const groups = new Map<Material, Group>();
  const staged: BufferGeometry[] = [];
  for (const m of meshes) {
    const mat = m.material as Material;
    const rel = new Matrix4().multiplyMatrices(invRoot, m.matrixWorld);
    let geo = m.geometry.clone();
    geo.applyMatrix4(rel);
    if (geo.index) {
      const flat = geo.toNonIndexed();
      geo.dispose();
      geo = flat;
    }
    for (const key of Object.keys(geo.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') geo.deleteAttribute(key);
    }
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    if (!geo.getAttribute('uv')) {
      const count = geo.getAttribute('position').count;
      geo.setAttribute('uv', new Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
    staged.push(geo);
    let g = groups.get(mat);
    if (!g) {
      g = { mat, geos: [], cast: false, receive: false };
      groups.set(mat, g);
    }
    g.geos.push(geo);
    g.cast = g.cast || m.castShadow;
    g.receive = g.receive || m.receiveShadow;
  }

  const merged: Mesh[] = [];
  let ok = true;
  for (const g of groups.values()) {
    const geo = mergeGeometries(g.geos, false);
    if (!geo) {
      ok = false;
      break;
    }
    const mesh = new Mesh(geo, g.mat);
    mesh.name = `Merged:${g.mat.name || 'material'}`;
    mesh.castShadow = g.cast;
    mesh.receiveShadow = g.receive;
    merged.push(mesh);
  }
  for (const geo of staged) geo.dispose();
  if (!ok) {
    for (const mesh of merged) mesh.geometry.dispose();
    return 0;
  }
  root.clear();
  for (const mesh of merged) root.add(mesh as unknown as Obj3D);
  return meshes.length - merged.length;
}