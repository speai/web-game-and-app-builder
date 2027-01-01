// 倾斜迷宫（tilt-maze）3D 场景层：棋盘实例化批渲染 / 玻璃弹珠滚动 / 星星 / 翻板 / 传送带 / 移动挡板 / 三主题基座 / 粒子与镜头震动。
// 只依赖 @games3d/render（不直接 import three）；玩法状态全部来自 @games3d/kernel-tilt-maze。

import {
  CameraShake,
  FxLayer3D,
  InstancedSceneBatch,
  createBlobShadow,
  createGlowPlane,
  createSkyDome,
  createTexturedPlane,
  setGlowColor,
  type LoadedGlb,
  type RigConfig,
  type SkyColors,
  type SkyDome,
  type Stage3D,
  type TexturedPlaneHandle,
} from '@games3d/render';
import {
  BALL_RADIUS,
  elapsedMs,
  isFlipperHole,
  levelCellList,
  levelMoverPoses,
  type LevelTheme,
  type ParsedLevel,
  type TiltMazeEvent,
  type TiltMazeState,
} from '@games3d/kernel-tilt-maze';

export interface TiltAssets {
  floor: LoadedGlb;
  wall: LoadedGlb;
  pit: LoadedGlb;
  flipper: LoadedGlb;
  conveyor: LoadedGlb;
  goal: LoadedGlb;
  star: LoadedGlb;
  ball: LoadedGlb;
  mover: LoadedGlb;
  env: [LoadedGlb, LoadedGlb, LoadedGlb];
}

// ---------------------------------------------------------------------------
// 三主题氛围（与 assets-src/tilt-maze/art-bible.md §7 一致）
// ---------------------------------------------------------------------------

interface ThemeLook {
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
  glow: number;
  sky: {
    top: number;
    horizon: number;
    bottom: number;
    sun: number;
    stars?: number;
    clouds?: number;
    cloudColor?: number;
  };
}

const THEME_LOOKS: readonly ThemeLook[] = [
  {
    bg: 0x123b34,
    fog: 0x1d5448,
    fogDensity: 0.009,
    key: 0xffe3b0,
    keyIntensity: 1.42,
    keyPos: [-5.5, 9.5, 5.5],
    rim: 0x8fe3c8,
    rimIntensity: 0.8,
    rimPos: [6.5, 5.0, -7.5],
    hemiSky: 0xd9f5e6,
    hemiGround: 0x173a30,
    hemiIntensity: 0.4,
    envIntensity: 0.4,
    exposure: 0.98,
    bloomStrength: 0.3,
    glow: 0xffd27a,
    sky: { top: 0x0c2b2a, horizon: 0xf0b166, bottom: 0x081b18, sun: 0xffd38a, stars: 0.16, clouds: 0.46, cloudColor: 0xffe2b0 },
  },
  {
    bg: 0x241d18,
    fog: 0x3a2a1c,
    fogDensity: 0.01,
    key: 0xffd9a0,
    keyIntensity: 1.42,
    keyPos: [5.5, 9.0, 5.0],
    rim: 0xffb86b,
    rimIntensity: 0.78,
    rimPos: [-6.0, 5.5, -7.0],
    hemiSky: 0xf3e0c8,
    hemiGround: 0x241a12,
    hemiIntensity: 0.38,
    envIntensity: 0.4,
    exposure: 0.98,
    bloomStrength: 0.32,
    glow: 0xffb04d,
    sky: { top: 0x1b1410, horizon: 0xc7783a, bottom: 0x120d0a, sun: 0xffb05a, stars: 0.26, clouds: 0.36, cloudColor: 0xffb878 },
  },
  {
    bg: 0x0b1230,
    fog: 0x141d46,
    fogDensity: 0.009,
    key: 0xdfe6ff,
    keyIntensity: 1.38,
    keyPos: [-4.5, 10.0, 4.5],
    rim: 0x8fb4ff,
    rimIntensity: 0.9,
    rimPos: [6.0, 5.5, -7.5],
    hemiSky: 0xcdd9ff,
    hemiGround: 0x0e1430,
    hemiIntensity: 0.4,
    envIntensity: 0.44,
    exposure: 1.0,
    bloomStrength: 0.34,
    glow: 0x9fc4ff,
    sky: { top: 0x060a22, horizon: 0x3b4b9a, bottom: 0x050818, sun: 0xbfd0ff, stars: 0.92, clouds: 0.3, cloudColor: 0x9eb3ff },
  },
];

const SKY_SUN_DIR: readonly [number, number, number] = [-0.42, 0.2, -0.88];
const CAMERA_PITCH = 0.93;
const CAMERA_FOV = 38;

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
  const r = Math.round(lerp(ar, br, t));
  const g = Math.round(lerp(ag, bg, t));
  const bl = Math.round(lerp(ab, bb, t));
  return (r << 16) | (g << 8) | bl;
}

type Obj3D = LoadedGlb['scene'];

interface StarVis {
  obj: Obj3D;
  x: number;
  z: number;
  phase: number;
  pickT: number;
}

interface FlipperVis {
  obj: Obj3D;
  x: number;
  z: number;
  angle: number;
}

interface MoverVis {
  obj: Obj3D;
  moverIndex: number;
}

interface EnvVis {
  obj: Obj3D;
  theme: LevelTheme;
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

export class TiltScene {
  private readonly stage: Stage3D;
  private readonly assets: TiltAssets;
  private readonly root: Obj3D;
  private readonly boardGroup: Obj3D;
  private readonly envGroup: Obj3D;
  private readonly ballObj: Obj3D;
  private readonly blob: ReturnType<typeof createBlobShadow>;
  private readonly ballGlow: ReturnType<typeof createGlowPlane>;
  private readonly sky: SkyDome;
  private readonly fx: FxLayer3D;
  private readonly shake: CameraShake;

  private floorBatch: InstancedSceneBatch | null = null;
  private wallBatch: InstancedSceneBatch | null = null;
  private pitBatch: InstancedSceneBatch | null = null;
  private convBatch: InstancedSceneBatch | null = null;
  private goalObj: Obj3D | null = null;
  private stars: StarVis[] = [];
  private flippers: FlipperVis[] = [];
  private movers: MoverVis[] = [];
  private envs: EnvVis[] = [];
  /** 0.17.0 画质 2.0：三主题下层大地景（纹理平面，替代棋盘漂浮空底） */
  private grounds: TexturedPlaneHandle[] = [];

  private level: ParsedLevel | null = null;
  private cx = 0;
  private cz = 0;
  private viewW = 390;
  private viewH = 844;
  private menuMode = true;
  private fitDistance = 24;
  private rig: RigConfig = { kind: 'orbit', pitch: CAMERA_PITCH, fov: CAMERA_FOV, damping: 5.5 };
  private themeTarget: LevelTheme = 0;
  private themeShown: LevelTheme = 0;
  private themeMix = 1;
  private menuTime = 0;
  private goalPulse = 0;
  private qualityKey = '';
  private disposed = false;

  constructor(stage: Stage3D, assets: TiltAssets) {
    this.stage = stage;
    this.assets = assets;
    // 资产几何 / 材质统一登记到 stage.tracked：整个生命周期内只登记一次，关卡重建只复用不重复登记
    for (const glb of [assets.floor, assets.wall, assets.pit, assets.flipper, assets.conveyor, assets.goal, assets.star, assets.ball, assets.mover, ...assets.env]) {
      stage.track(glb.scene);
    }
    this.tuneMaterials(assets);

    const scene = stage.scene;
    this.root = scene as unknown as Obj3D;

    // 天穹
    const look0 = THEME_LOOKS[0]!;
    this.sky = createSkyDome(this.skyColorsOf(look0), 140);
    this.sky.mesh.name = 'TiltSkyDome';
    scene.add(stage.track(this.sky.mesh));

    // 当前关卡棋盘容器 + 主题基座容器
    const mkGroup = (name: string): Obj3D => {
      const g = assets.ball.scene.clone(false);
      g.name = name;
      g.position.set(0, 0, 0);
      g.rotation.set(0, 0, 0);
      g.scale.set(1, 1, 1);
      scene.add(g);
      return g;
    };
    this.boardGroup = mkGroup('TiltBoard');
    this.envGroup = mkGroup('TiltEnv');

    // 三套主题基座：克隆一次，切换主题只做可见性 / 缩放
    for (let i = 0; i < 3; i += 1) {
      const glb = assets.env[i]!;
      const env = glb.scene.clone(true);
      env.name = `TiltEnv-${i}`;
      env.traverse((o) => {
        const m = o as unknown as { isMesh?: boolean; castShadow?: boolean; receiveShadow?: boolean };
        if (m.isMesh) {
          m.castShadow = false;
          m.receiveShadow = true;
        }
      });
      env.visible = i === 0;
      this.envGroup.add(env);
      this.envs.push({ obj: env as unknown as Obj3D, theme: i as LevelTheme });
    }

    // 弹珠
    this.ballObj = assets.ball.scene.clone(true);
    this.ballObj.name = 'TiltBall';
    this.ballObj.traverse((o) => {
      const m = o as unknown as { isMesh?: boolean; castShadow?: boolean; receiveShadow?: boolean };
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = false;
      }
    });
    this.ballObj.visible = false;
    scene.add(this.ballObj);

    // 接触阴影 + 弹珠光池
    this.blob = createBlobShadow({ width: 1.05, depth: 1.05, opacity: 0.55 });
    this.blob.visible = false;
    scene.add(stage.track(this.blob));
    this.ballGlow = createGlowPlane({ color: look0.glow, width: 2.4, depth: 2.4, opacity: 0.3 });
    this.ballGlow.visible = false;
    scene.add(stage.track(this.ballGlow));

    // 粒子层与镜头震动
    this.fx = new FxLayer3D(260);
    this.fx.points.name = 'TiltFx';
    scene.add(stage.track(this.fx.points));
    this.shake = new CameraShake();

    this.applyThemeInstant(0);
    this.rig = { ...this.rig, distance: 14 };
    stage.setRig(this.rig);
  }

  /**
   * 材质曝光校正（只执行一次，直接改 GLB 加载出的材质实例）：
   * - 浅色大理石基座贴图（ComfyUI 生成的浅色底）乘一个色阶，避免在强主光下反白抢戏；
   * - 顶面浅色压顶 / 浅金内嵌略压暗，让墨绿石板成为主色；
   * - 发光材质按比例收一点 emissiveIntensity，保证 Bloom 只勾边不糊屏。
   */
  private tuneMaterials(assets: TiltAssets): void {
    const tune: Record<string, { color?: number; emissive?: number; env?: number }> = {
      GardenPedestalTex: { color: 0.4, env: 0.7 },
      MachinePedestalTex: { color: 0.62, env: 0.85 },
      CelestialPedestalTex: { color: 0.92, env: 0.9 },
      WallCap: { color: 0.78 },
      FloorInlay: { color: 0.72 },
      AccentGold: { env: 0.9 },
      GoalGlow: { emissive: 0.6 },
      StarGold: { emissive: 0.8 },
      GardenGlow: { emissive: 0.5 },
      MachineGlow: { emissive: 0.56 },
      CelestialSpark: { emissive: 0.56 },
      PitHazard: { emissive: 0.7 },
      MoverGlow: { emissive: 0.62 },
      FlipperGlow: { emissive: 0.72 },
      ConvArrow: { emissive: 0.75 },
      CrystalBlue: { emissive: 0.8 },
      CelestialRing: { emissive: 0.85 },
    };
    type MatLike = { name?: string; color?: { multiplyScalar(s: number): unknown }; emissiveIntensity?: number; envMapIntensity?: number };
    const seen = new Set<unknown>();
    const apply = (mat: unknown): void => {
      if (!mat || seen.has(mat)) return;
      seen.add(mat);
      const m = mat as MatLike;
      const rule = m.name ? tune[m.name] : undefined;
      if (!rule) return;
      if (rule.color !== undefined && m.color) m.color.multiplyScalar(rule.color);
      if (rule.emissive !== undefined && typeof m.emissiveIntensity === 'number') m.emissiveIntensity *= rule.emissive;
      if (rule.env !== undefined && typeof m.envMapIntensity === 'number') m.envMapIntensity *= rule.env;
    };
    for (const glb of [assets.floor, assets.wall, assets.pit, assets.flipper, assets.conveyor, assets.goal, assets.star, assets.ball, assets.mover, ...assets.env]) {
      glb.scene.traverse((o) => {
        const mesh = o as unknown as { material?: unknown | unknown[] };
        if (Array.isArray(mesh.material)) for (const m of mesh.material) apply(m);
        else if (mesh.material) apply(mesh.material);
      });
    }
  }

  private skyColorsOf(look: ThemeLook): SkyColors {
    return {
      top: look.sky.top,
      horizon: look.sky.horizon,
      bottom: look.sky.bottom,
      sun: look.sky.sun,
      sunDir: SKY_SUN_DIR,
      sunSharpness: 900,
      glowStrength: 0.75,
      stars: look.sky.stars ?? 0,
      clouds: look.sky.clouds ?? 0,
      cloudColor: look.sky.cloudColor ?? 0xffffff,
    };
  }

  /**
   * 0.17.0 画质 2.0：挂载三主题下层大地景（棋盘岛台之下的大尺寸平铺贴图平面）。
   * 需在资产加载完成后、首帧前 await 调用。
   */
  async initBackdrop(): Promise<void> {
    const scene = this.stage.scene as unknown as Obj3D;
    // 0.17.1 画质 2.1：按主题区分 repeat——黄铜板是单块铆钉罗盘大板，铺 1 次居中当“机芯底盘”，不再风车平铺；苔石加密到 16 增加微纹理
    const specs = [
      {
        url: './assets/textures/tex-garden-stone.jpg',
        normalUrl: './assets/textures/tex-garden-stone-normal.jpg',
        color: 0x86a391,
        repeat: 16,
        roughness: 0.9,
        metalness: 0.04,
        normalScale: 1.15,
      },
      {
        // 0.17.1：改用程序化无缝黄铜甲板贴图（4×4 倒角铜板 + 铆钉 + 低对比车削纹），避免旧单块铜板平铺成风车
        url: './assets/textures/tex-machine-floor.jpg',
        normalUrl: './assets/textures/tex-machine-floor-normal.jpg',
        color: 0xf0dfc2,
        repeat: 8,
        roughness: 0.5,
        metalness: 0.62,
        normalScale: 0.95,
      },
      {
        url: './assets/textures/tex-celestial-marble.jpg',
        normalUrl: './assets/textures/tex-celestial-marble-normal.jpg',
        color: 0x9aa8d8,
        repeat: 10,
        roughness: 0.72,
        metalness: 0.18,
        normalScale: 1.1,
      },
    ];
    const planes = await Promise.all(
      specs.map(({ repeat, ...spec }, i) =>
        createTexturedPlane({
          ...spec,
          name: `TiltGround-${i}`,
          width: 140,
          height: 140,
          repeatX: repeat,
          repeatY: repeat,
          receiveShadow: false,
          position: [0, -2.35, 0],
        }),
      ),
    );
    this.grounds = planes;
    const idx = this.themeTarget;
    for (let i = 0; i < planes.length; i += 1) {
      planes[i]!.mesh.visible = i === idx;
      scene.add(planes[i]!.mesh as unknown as Obj3D);
    }
  }

  private applyThemeInstant(theme: LevelTheme): void {
    const look = THEME_LOOKS[theme]!;
    this.themeTarget = theme;
    this.themeShown = theme;
    this.themeMix = 1;
    this.stage.setAtmosphere({
      background: look.bg,
      fogColor: look.fog,
      fogDensity: look.fogDensity,
      exposure: look.exposure,
      environmentIntensity: look.envIntensity,
      hemi: { sky: look.hemiSky, ground: look.hemiGround, intensity: look.hemiIntensity },
      key: { color: look.key, intensity: look.keyIntensity, position: look.keyPos },
      rim: { color: look.rim, intensity: look.rimIntensity, position: look.rimPos },
      bloom: { strength: look.bloomStrength },
    });
    this.sky.setColors(this.skyColorsOf(look));
    for (const ev of this.envs) ev.obj.visible = ev.theme === theme;
    for (let i = 0; i < this.grounds.length; i += 1) this.grounds[i]!.mesh.visible = i === theme;
    setGlowColor(this.ballGlow as unknown as Parameters<typeof setGlowColor>[0], look.glow);
  }

  /** 立即切主题（关卡切换 / 重新开始） */
  snapTheme(theme: LevelTheme): void {
    this.applyThemeInstant(theme);
  }

  /** 走过渡动画切主题（主题章切换时用；在 sync 中 lerp） */
  setTheme(theme: LevelTheme): void {
    if (theme === this.themeTarget) return;
    this.themeTarget = theme;
    this.themeMix = 0;
  }

  private applyThemeMix(dt: number): void {
    if (this.themeMix >= 1) return;
    this.themeMix = Math.min(1, this.themeMix + dt * 1.15);
    const t = this.themeMix;
    const k = t * t * (3 - 2 * t);
    const from = THEME_LOOKS[this.themeShown]!;
    const to = THEME_LOOKS[this.themeTarget]!;
    this.stage.setAtmosphere({
      background: lerpColorHex(from.bg, to.bg, k),
      fogColor: lerpColorHex(from.fog, to.fog, k),
      fogDensity: lerp(from.fogDensity, to.fogDensity, k),
      exposure: lerp(from.exposure, to.exposure, k),
      environmentIntensity: lerp(from.envIntensity, to.envIntensity, k),
      hemi: {
        sky: lerpColorHex(from.hemiSky, to.hemiSky, k),
        ground: lerpColorHex(from.hemiGround, to.hemiGround, k),
        intensity: lerp(from.hemiIntensity, to.hemiIntensity, k),
      },
      key: {
        color: lerpColorHex(from.key, to.key, k),
        intensity: lerp(from.keyIntensity, to.keyIntensity, k),
        position: [lerp(from.keyPos[0], to.keyPos[0], k), lerp(from.keyPos[1], to.keyPos[1], k), lerp(from.keyPos[2], to.keyPos[2], k)],
      },
      rim: {
        color: lerpColorHex(from.rim, to.rim, k),
        intensity: lerp(from.rimIntensity, to.rimIntensity, k),
        position: [lerp(from.rimPos[0], to.rimPos[0], k), lerp(from.rimPos[1], to.rimPos[1], k), lerp(from.rimPos[2], to.rimPos[2], k)],
      },
      bloom: { strength: lerp(from.bloomStrength, to.bloomStrength, k) },
    });
    this.sky.setColors({
      top: lerpColorHex(from.sky.top, to.sky.top, k),
      horizon: lerpColorHex(from.sky.horizon, to.sky.horizon, k),
      bottom: lerpColorHex(from.sky.bottom, to.sky.bottom, k),
      sun: lerpColorHex(from.sky.sun, to.sky.sun, k),
      sunDir: SKY_SUN_DIR,
      sunSharpness: 900,
      glowStrength: 0.75,
      stars: lerp(from.sky.stars ?? 0, to.sky.stars ?? 0, k),
      clouds: lerp(from.sky.clouds ?? 0, to.sky.clouds ?? 0, k),
      cloudColor: lerpColorHex(from.sky.cloudColor ?? 0xffffff, to.sky.cloudColor ?? 0xffffff, k),
    });
    setGlowColor(this.ballGlow as unknown as Parameters<typeof setGlowColor>[0], lerpColorHex(from.glow, to.glow, k));
    if (t >= 0.5 && this.themeShown !== this.themeTarget) {
      this.themeShown = this.themeTarget;
      for (const ev of this.envs) ev.obj.visible = ev.theme === this.themeShown;
      for (let i = 0; i < this.grounds.length; i += 1) this.grounds[i]!.mesh.visible = i === this.themeShown;
    }
    if (t >= 1) this.themeShown = this.themeTarget;
  }

  // -------------------------------------------------------------------------
  // 关卡装配
  // -------------------------------------------------------------------------

  private disposeBatches(): void {
    for (const b of [this.floorBatch, this.wallBatch, this.pitBatch, this.convBatch]) {
      if (!b) continue;
      for (const m of b.meshes) {
        this.root.remove(m);
      }
      b.dispose();
    }
    this.floorBatch = null;
    this.wallBatch = null;
    this.pitBatch = null;
    this.convBatch = null;
  }

  private clearBoard(): void {
    this.disposeBatches();
    for (const s of this.stars) this.boardGroup.remove(s.obj);
    for (const f of this.flippers) this.boardGroup.remove(f.obj);
    for (const m of this.movers) this.boardGroup.remove(m.obj);
    if (this.goalObj) this.boardGroup.remove(this.goalObj);
    this.stars = [];
    this.flippers = [];
    this.movers = [];
    this.goalObj = null;
  }

  private addBatch(template: LoadedGlb, capacity: number, name: string, castShadow: boolean): InstancedSceneBatch {
    const batch = new InstancedSceneBatch(template.scene, capacity, name);
    for (const mesh of batch.meshes) {
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }
    return batch;
  }

  private clonePart(glb: LoadedGlb, name: string, x: number, z: number, rotY = 0): Obj3D {
    const obj = glb.scene.clone(true);
    obj.name = name;
    obj.position.set(x, 0, z);
    obj.rotation.set(0, rotY, 0);
    obj.traverse((o) => {
      const m = o as unknown as { isMesh?: boolean; castShadow?: boolean; receiveShadow?: boolean };
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    return obj;
  }

  /** 装配一关的棋盘：地砖 / 墙 / 坑 / 传送带走 InstancedSceneBatch，星 / 翻板 / 挡板 / 终点走克隆对象 */
  setLevel(level: ParsedLevel): void {
    this.clearBoard();
    this.level = level;
    const w = level.width;
    const h = level.height;
    this.cx = (w - 1) / 2;
    this.cz = (h - 1) / 2;
    const cells = levelCellList(level);
    const totalCells = w * h;

    // 1) 地砖：覆盖每一格（墙底不需要，但避免缝隙好看统一铺满非墙格；坑位铺暗底以免露空）
    const floorCells: Array<{ col: number; row: number }> = [];
    for (let r = 0; r < h; r += 1) {
      for (let c = 0; c < w; c += 1) {
        const ch = level.tiles[r]?.[c] ?? '#';
        if (ch !== '#') floorCells.push({ col: c, row: r });
      }
    }
    this.floorBatch = this.addBatch(this.assets.floor, Math.max(1, totalCells), 'Floor', false);
    for (let i = 0; i < floorCells.length; i += 1) {
      const c = floorCells[i]!;
      this.floorBatch.setInstance(i, c.col, 0, c.row, 0);
    }
    this.floorBatch.commit(floorCells.length);

    // 2) 墙体
    this.wallBatch = this.addBatch(this.assets.wall, Math.max(1, cells.walls.length), 'Wall', true);
    for (let i = 0; i < cells.walls.length; i += 1) {
      const c = cells.walls[i]!;
      this.wallBatch.setInstance(i, c.col, 0, c.row, 0);
    }
    this.wallBatch.commit(cells.walls.length);

    // 3) 深坑
    this.pitBatch = this.addBatch(this.assets.pit, Math.max(1, cells.pits.length), 'Pit', false);
    for (let i = 0; i < cells.pits.length; i += 1) {
      const c = cells.pits[i]!;
      this.pitBatch.setInstance(i, c.col, 0, c.row, 0);
    }
    this.pitBatch.commit(cells.pits.length);

    // 4) 传送带（箭头默认指向 +X；rotY: +X→0, -X→π, +Z→-π/2, -Z→+π/2）
    this.convBatch = this.addBatch(this.assets.conveyor, Math.max(1, cells.conveyors.length), 'Conveyor', false);
    for (let i = 0; i < cells.conveyors.length; i += 1) {
      const c = cells.conveyors[i]!;
      let rot = 0;
      if (c.dx < 0) rot = Math.PI;
      else if (c.dz > 0) rot = -Math.PI / 2;
      else if (c.dz < 0) rot = Math.PI / 2;
      this.convBatch.setInstance(i, c.col, 0, c.row, rot);
    }
    this.convBatch.commit(cells.conveyors.length);

    // 5) 终点
    this.goalObj = this.clonePart(this.assets.goal, 'Goal', level.goal.col, level.goal.row);
    this.boardGroup.add(this.goalObj);

    // 6) 星星
    for (let i = 0; i < level.stars.length; i += 1) {
      const s = level.stars[i]!;
      const obj = this.assets.star.scene.clone(true);
      obj.name = `Star-${i}`;
      obj.position.set(s.col, 0.52, s.row);
      obj.traverse((o) => {
        const m = o as unknown as { isMesh?: boolean; castShadow?: boolean };
        if (m.isMesh) m.castShadow = false;
      });
      this.boardGroup.add(obj);
      this.stars.push({ obj: obj as unknown as Obj3D, x: s.col, z: s.row, phase: i * 1.37, pickT: 0 });
    }

    // 7) 翻板（独立对象：绕 X 轴翻转成洞）
    for (let i = 0; i < level.flippers.length; i += 1) {
      const f = level.flippers[i]!;
      const obj = this.clonePart(this.assets.flipper, `Flipper-${i}`, f.col, f.row);
      this.boardGroup.add(obj);
      this.flippers.push({ obj, x: f.col, z: f.row, angle: 0 });
    }

    // 8) 移动挡板（axis x → 模型默认朝向；axis z → rotY=90°）
    for (let i = 0; i < level.movers.length; i += 1) {
      const m = level.movers[i]!;
      const rot = m.axis === 'z' ? Math.PI / 2 : 0;
      const obj = this.clonePart(this.assets.mover, `Mover-${i}`, m.col, m.row, rot);
      this.boardGroup.add(obj);
      this.movers.push({ obj, moverIndex: i });
    }

    // 9) 主题基座尺寸对齐棋盘中心
    const envScale = 0.86 + 0.14 * ((Math.max(w, h) - 9) / 2);
    this.envGroup.position.set(this.cx, 0, this.cz);
    this.envGroup.scale.set(envScale, 1, envScale);
    this.snapTheme(level.theme);

    this.ballObj.visible = false;
    this.blob.visible = false;
    this.ballGlow.visible = false;
    this.fx.update(0);
    this.fitCamera();
  }

  /** 菜单模式（主菜单吸引演示）：镜头轻微环绕 + 隐藏弹珠阴影等由 attract 状态驱动 */
  setMenuMode(on: boolean): void {
    this.menuMode = on;
    if (on) this.menuTime = 0;
  }

  reset(): void {
    this.fx.update(0);
  }

  onQualityChanged(): void {
    this.qualityKey = this.stage.qualityPreset.key;
  }

  setViewport(w: number, h: number, menu = false): void {
    this.viewW = Math.max(1, w);
    this.viewH = Math.max(1, h);
    this.menuMode = menu;
    if (this.level) this.fitCamera();
  }

  // -------------------------------------------------------------------------
  // 相机拟合：按棋盘包围盒 8 角投影迭代求机位距离，保证整盘（含基座边缘）落在安全区内
  // -------------------------------------------------------------------------

  private fitProjectionPoints(): Array<[number, number, number]> {
    const w = this.level?.width ?? 9;
    const h = this.level?.height ?? 9;
    // 含基座玉盘外沿（env 模型半径 ≈7.4 × 缩放 0.86 ≈ 6.4，半格 4.5 → 外扩 2.0）
    const ex = w / 2 + 2.0;
    const ez = h / 2 + 2.0;
    const pts: Array<[number, number, number]> = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        for (const y of [-0.62, 0.92]) {
          pts.push([this.cx + sx * ex, y, this.cz + sz * ez]);
        }
      }
    }
    return pts;
  }

  private fitCamera(): void {
    const box = this.stage.box;
    const pts = this.fitProjectionPoints();
    // 顶部给 HUD 留空、底部给摇杆留空；左右仍按安全区收边
    const padX = Math.min(22, box.width * 0.04);
    const padTop = Math.min(98, box.height * 0.125);
    const padBottom = Math.min(54, box.height * 0.07);
    const tw = Math.max(40, box.width - padX * 2);
    const th = Math.max(40, box.height - padTop - padBottom);
    const cx = box.x + padX + tw / 2;
    const cy = box.y + padTop + th / 2;
    const halfW = tw / 2;
    const halfH = th / 2;
    let dist = clampNum(this.fitDistance || 24, 6, 140);
    for (let iter = 0; iter < 24; iter += 1) {
      this.rig = { kind: 'orbit', pitch: CAMERA_PITCH, yaw: 0, fov: CAMERA_FOV, damping: 5.5, distance: dist };
      this.stage.setRig(this.rig);
      this.stage.updateCamera({ position: [this.cx, 0, this.cz], yaw: 0, pitch: 0 }, 0);
      let need = 1;
      for (const [x, y, z] of pts) {
        const p = this.stage.projectToView(x, y, z);
        need = Math.max(need, Math.abs(p.x - cx) / halfW, Math.abs(p.y - cy) / halfH);
      }
      if (Math.abs(need - 1) < 0.003) break;
      dist = clampNum(dist * clampNum(need, 0.45, 2.2), 4, 150);
    }
    this.fitDistance = dist;
    this.rig = { kind: 'orbit', pitch: CAMERA_PITCH, yaw: 0, fov: CAMERA_FOV, damping: 5.5, distance: dist };
    this.stage.setRig(this.rig);
    this.stage.updateCamera({ position: [this.cx, 0, this.cz], yaw: 0, pitch: 0 }, 0);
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
  // 事件 → 粒子 / 震动
  // -------------------------------------------------------------------------

  onEvent(ev: TiltMazeEvent): void {
    const x = ev.x ?? this.cx;
    const z = ev.z ?? this.cz;
    switch (ev.type) {
      case 'star':
        this.fx.emit({ position: [x, 0.55, z], count: 26, color: 0xffd166, speed: 3.1, spread: 0.95, lifeMs: 620, gravity: -3.2, size: 0.11 });
        this.fx.emit({ position: [x, 0.55, z], count: 8, color: 0xfff3c4, speed: 1.5, spread: 0.6, lifeMs: 420, gravity: -1.2, size: 0.08 });
        this.shake.add(0.05, false);
        break;
      case 'bounce':
        this.fx.emit({ position: [x, 0.1, z], count: 6, color: 0xe6f4ec, speed: 1.2, spread: 0.85, lifeMs: 300, gravity: -2.5, size: 0.055 });
        this.shake.add(0.045, false);
        break;
      case 'mover-hit':
        this.fx.emit({ position: [x, 0.35, z], count: 22, color: 0xffa14d, speed: 3.8, spread: 1.0, lifeMs: 480, gravity: -4.5, size: 0.1 });
        this.shake.add(0.16, false);
        break;
      case 'fall':
        this.fx.emit({ position: [x, 0.05, z], count: 22, color: 0xff5c4d, speed: 2.2, spread: 0.8, lifeMs: 560, gravity: 2.5, size: 0.12 });
        this.shake.add(0.22, false);
        break;
      case 'goal':
        this.fx.emit({ position: [x, 0.5, z], count: 64, color: 0xffd166, speed: 4.4, spread: 1.0, lifeMs: 950, gravity: -2.4, size: 0.14 });
        this.fx.emit({ position: [x, 0.5, z], count: 26, color: 0xfff1c9, speed: 2.6, spread: 0.8, lifeMs: 700, gravity: -1.5, size: 0.1 });
        this.shake.add(0.12, false);
        break;
      case 'flipper-toggle':
        this.fx.emit({ position: [x, 0.12, z], count: 10, color: 0xffd166, speed: 1.7, spread: 0.9, lifeMs: 360, gravity: -2.0, size: 0.08 });
        break;
      default:
        break;
    }
  }

  // -------------------------------------------------------------------------
  // 每帧同步
  // -------------------------------------------------------------------------

  sync(state: TiltMazeState, dt: number, opts: SyncOptions = {}): void {
    if (this.disposed) return;
    const reduced = opts.reducedMotion === true;
    const ms = elapsedMs(state);
    const tSec = ms / 1000;
    const level = this.level;
    const cx = this.cx;
    const cz = this.cz;

    // 主题过渡
    this.applyThemeMix(dt);

    // 弹珠
    const ball = state.ball;
    this.ballObj.visible = true;
    this.blob.visible = true;
    this.ballGlow.visible = true;
    this.ballObj.position.set(ball.x, BALL_RADIUS + 0.012, ball.z);
    this.blob.position.set(ball.x, 0.045, ball.z);
    this.ballGlow.position.set(ball.x, 0.018, ball.z);
    // 滚动：ω = (vz/R, 0, −vx/R)
    const speed = Math.hypot(ball.vx, ball.vz);
    if (speed > 0.02 && dt > 0) {
      const q = this.ballObj.quaternion;
      const axis = this.ballObj.position.clone().set(ball.vz, 0, -ball.vx);
      if (axis.lengthSq() > 1e-8) {
        axis.normalize();
        const dq = q.clone().setFromAxisAngle(axis, (speed * dt) / BALL_RADIUS);
        q.premultiply(dq);
      }
    }

    // 星星
    const collected = state.collected;
    for (let i = 0; i < this.stars.length; i += 1) {
      const s = this.stars[i]!;
      const got = (collected & (1 << i)) !== 0;
      if (!got) {
        s.pickT = 0;
        s.obj.visible = true;
        const spin = tSec * 2.2 + s.phase;
        s.obj.rotation.y = spin;
        s.obj.rotation.z = reduced ? 0 : Math.sin(tSec * 1.8 + s.phase) * 0.12;
        s.obj.position.y = 0.52 + Math.sin(tSec * 2.4 + s.phase) * (reduced ? 0.02 : 0.07);
        s.obj.scale.setScalar(1);
      } else {
        // 拾取飞出：0.28s 内放大并上浮消失
        s.pickT = Math.min(1, s.pickT + dt * 3.6);
        if (s.pickT >= 1) {
          s.obj.visible = false;
        } else {
          s.obj.visible = true;
          s.obj.position.y = 0.52 + s.pickT * 0.7;
          s.obj.scale.setScalar(1 + s.pickT * 0.9);
          s.obj.rotation.y += dt * 12;
        }
      }
    }

    // 翻板（相位与内核严格一致）
    if (level) {
      const hole = isFlipperHole(level, ms);
      for (const f of this.flippers) {
        const target = hole ? -1.18 : 0;
        const k = dt > 0 ? Math.min(1, dt * 13) : 1;
        f.angle += (target - f.angle) * k;
        f.obj.rotation.x = f.angle;
        f.obj.position.y = hole ? -0.02 * Math.min(1, Math.abs(f.angle)) : 0;
      }
      // 移动挡板位置（核内三角波）
      const poses = levelMoverPoses(level, ms);
      for (const mv of this.movers) {
        const pose = poses[mv.moverIndex];
        if (pose) mv.obj.position.set(pose.cx, 0, pose.cz);
      }
    }

    // 终点呼吸 + 缓慢旋转
    if (this.goalObj) {
      this.goalPulse = tSec * 2.6;
      const sc = reduced ? 1 : 1 + Math.sin(this.goalPulse) * 0.035;
      this.goalObj.scale.set(sc, 1, sc);
      this.goalObj.rotation.y = reduced ? 0 : tSec * 0.7;
    }

    // 相机：看向棋盘中心并向弹珠轻微偏移（保持 +X 向右、+Z 向下的严格屏幕映射）
    const followK = state.phase === 'playing' ? 0.12 : 0.04;
    const tx = cx + (ball.x - cx) * followK;
    const tz = cz + (ball.z - cz) * followK;
    let yaw = 0;
    if (this.menuMode) {
      this.menuTime += dt;
      yaw = Math.sin(this.menuTime * 0.24) * 0.14;
    }
    this.stage.updateCamera({ position: [tx, 0, tz], yaw, pitch: 0 }, dt * 1000);
    const [sx, sy, sz] = this.shake.update(dt * 1000, reduced);
    if (sx !== 0 || sy !== 0 || sz !== 0) {
      this.stage.camera.position.x += sx;
      this.stage.camera.position.y += sy;
      this.stage.camera.position.z += sz;
    }

    this.fx.update(dt * 1000);
  }

  /** 调试 / 探针：球、星、翻板、挡板的屏幕投影（CSS 像素） */
  projectPoint(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const p = this.stage.projectToView(x, y, z);
    return { x: p.x, y: p.y, visible: p.visible && p.ndcZ >= -1 && p.ndcZ <= 1 };
  }

  boardMetrics(): { cx: number; cz: number; width: number; height: number; distance: number; stars: number; flippers: number; movers: number } {
    return {
      cx: this.cx,
      cz: this.cz,
      width: this.level?.width ?? 0,
      height: this.level?.height ?? 0,
      distance: this.fitDistance,
      stars: this.stars.length,
      flippers: this.flippers.length,
      movers: this.movers.length,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearBoard();
    this.sky.dispose();
    for (const g of this.grounds) g.dispose();
    this.grounds = [];
    this.fx.dispose();
    // 其余几何 / 材质 / 贴图由 stage.tracked 在 stage.dispose() 统一释放
  }
}
