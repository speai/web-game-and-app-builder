// 地鼠三洞（whack3d）3D 场景层：3×3 九洞 + 6 个骨骼动画 Q 版角色 + 三主题场景台 + 锤子挥击 + 粒子 / 镜头震动 / 动态灯光。
// 只依赖 @games3d/render（不直接 import three）；玩法状态全部来自 @games3d/kernel-whack3d。

import {
  CameraShake,
  CharacterAnimator,
  FxLayer3D,
  cloneSkinned,
  createGlowPlane,
  createPickPlate,
  createPitDisc,
  createSkyDome,
  createTexturedPlane,
  pickFromScreen,
  setGlowColor,
  setGlowOpacity,
  type LoadedGlb,
  type RigConfig,
  type SkyColors,
  type SkyDome,
  type Stage3D,
  type TexturedPlaneHandle,
  type TexturedPlaneOptions,
} from '@games3d/render';
import {
  WHACK_HIT_ANIM_MS,
  WHACK_HOLE_LAYOUT,
  WHACK_HOLES,
  holePose,
  type WhackEvent,
  type WhackHoleKind,
  type WhackState,
  type WhackTheme,
} from '@games3d/kernel-whack3d';

export interface WhackAssets {
  chars: LoadedGlb[];
  hole: LoadedGlb;
  hammer: LoadedGlb;
  bomb: LoadedGlb;
  items: { freeze: LoadedGlb; double: LoadedGlb; hammer: LoadedGlb };
  envs: LoadedGlb[];
}

type Obj3D = LoadedGlb['scene'];

// ---------------------------------------------------------------------------
// 三主题氛围（与 assets-src/whack3d/art-bible.md 一致）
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
    sunDir: [number, number, number];
    stars?: number;
    clouds?: number;
    cloudColor?: number;
  };
}

const THEME_LOOKS: readonly ThemeLook[] = [
  {
    // 0 花园：金色午后
    bg: 0x23401f,
    fog: 0x4d7c4c,
    fogDensity: 0.0058,
    key: 0xffe0a6,
    keyIntensity: 1.34,
    keyPos: [-5.5, 10.0, 6.0],
    rim: 0x9fe0a2,
    rimIntensity: 0.6,
    rimPos: [6.5, 5.0, -7.0],
    hemiSky: 0xdcf2d2,
    hemiGround: 0x1e3624,
    hemiIntensity: 0.42,
    envIntensity: 0.34,
    exposure: 0.95,
    bloomStrength: 0.12,
    glow: 0xffd27a,
    sky: { top: 0x2f6dab, horizon: 0xffd596, bottom: 0x213c24, sun: 0xfff0c2, sunDir: [-0.42, 0.26, -0.86], clouds: 0.55, cloudColor: 0xfff1cf },
  },
  {
    // 1 厨房：暖橙傍晚
    bg: 0x281712,
    fog: 0x5a3122,
    fogDensity: 0.0068,
    key: 0xffd29a,
    keyIntensity: 1.32,
    keyPos: [5.5, 9.5, 5.5],
    rim: 0x8fd9ff,
    rimIntensity: 0.62,
    rimPos: [-6.0, 5.5, -7.0],
    hemiSky: 0xffe4c8,
    hemiGround: 0x26160f,
    hemiIntensity: 0.4,
    envIntensity: 0.32,
    exposure: 0.97,
    bloomStrength: 0.14,
    glow: 0xffb04d,
    sky: { top: 0x2b2244, horizon: 0xff9b5c, bottom: 0x1a100d, sun: 0xffc680, sunDir: [0.36, 0.2, -0.9], stars: 0.18, clouds: 0.42, cloudColor: 0xffc08e },
  },
  {
    // 2 工坊：蓝调黄昏 + 暖灯
    bg: 0x10162a,
    fog: 0x1f2a4c,
    fogDensity: 0.0068,
    key: 0xffcb82,
    keyIntensity: 1.3,
    keyPos: [-4.5, 10.0, 4.5],
    rim: 0x86acff,
    rimIntensity: 0.78,
    rimPos: [6.0, 5.5, -7.5],
    hemiSky: 0xc0d2ff,
    hemiGround: 0x10172a,
    hemiIntensity: 0.42,
    envIntensity: 0.38,
    exposure: 0.99,
    bloomStrength: 0.18,
    glow: 0xffc46b,
    sky: { top: 0x0b1438, horizon: 0x46529e, bottom: 0x070b1a, sun: 0xffd7a0, sunDir: [-0.3, 0.17, -0.92], stars: 0.72, clouds: 0.28, cloudColor: 0x8ea3e6 },
  },
];

const CAMERA_PITCH = 1.0;
const CAMERA_FOV = 36;
/**
 * 洞位在场景里的展开系数。Blender 场景台（7.9 宽 + 四角花丛/灶台/工具箱/台钳）就是按内核 3×3 洞位
 * （±2.35、间距 2.35）设计的：洞口金环在这个间距下刚好与四角装饰轻轻相贴，放大就会压到装饰，因此保持 1。
 */
const HOLE_SPREAD = 1;
const CHAR_SCALE = 1.12;
const CHAR_BASE_Y = -1.62;
const CHAR_RISE = 1.7;
const HAMMER_MS = 330;
const BLOOM_RADIUS = 0.32;
const BLOOM_THRESHOLD = 0.9;

const KIND_GLOW: Record<WhackHoleKind, number> = {
  none: 0x000000,
  mole: 0xffd27a,
  golden: 0xffe066,
  bomb: 0xff5a36,
  freeze: 0x7fdcff,
  double: 0xffd166,
  hammer: 0xffa63d,
};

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

interface CharSlot {
  root: Obj3D;
  anim: CharacterAnimator;
  animState: 'pop' | 'idle' | 'hit' | '';
}

interface HoleEntity {
  index: number;
  hx: number;
  hz: number;
  group: Obj3D;
  glow: ReturnType<typeof createGlowPlane>;
  chars: CharSlot[];
  shownChar: number;
  animChar: number;
  animState: 'pop' | 'idle' | 'hit' | '';
  bomb: Obj3D;
  items: Record<'freeze' | 'double' | 'hammer', Obj3D>;
  shownItem: 'freeze' | 'double' | 'hammer' | '';
  lastStrikeSeq: number;
  hammerMs: number;
  hammerSide: number;
  hitFlash: number;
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
  holes: number;
  theme: WhackTheme;
  themeMix: number;
  shownChars: number;
  shownBombs: number;
  shownItems: number;
  hammerVisible: boolean;
  skinnedMeshes: number;
  bones: number;
  clipNames: string[];
  ambient: { freeze: boolean; double: boolean; hammer: boolean; pulse: number };
  distance: number;
}

export class WhackScene {
  private readonly stage: Stage3D;
  private readonly assets: WhackAssets;
  private readonly envs: Obj3D[] = [];
  private readonly holes: HoleEntity[] = [];
  private readonly holeRoots: Obj3D[] = [];
  private readonly rootToIndex = new Map<Obj3D, number>();
  private readonly hammerObj: Obj3D;
  private readonly sky: SkyDome;
  private readonly fx: FxLayer3D;
  private readonly shake: CameraShake;
  private readonly fxCap: number;
  /** 0.17.0 画质 2.0：三主题延伸地面（用现有 1024² 主题贴图平铺，替换纯色空底） */
  private grounds: TexturedPlaneHandle[] = [];

  private viewW = 390;
  private viewH = 844;
  private menuMode = true;
  private menuTime = 0;
  private fitDistance = 18;
  private rig: RigConfig = { kind: 'orbit', pitch: CAMERA_PITCH, fov: CAMERA_FOV, damping: 6 };
  private themeTarget: WhackTheme = 0;
  private themeShown: WhackTheme = 0;
  private themeMix = 1;
  private pulse = 0;
  private ambient = { freeze: false, double: false, hammer: false };
  private qualityKey = '';
  private lastAtmoKey = '';
  private hammerVisible = false;
  private shownChars = 0;
  private shownBombs = 0;
  private shownItems = 0;
  private disposed = false;

  constructor(stage: Stage3D, assets: WhackAssets) {
    this.stage = stage;
    this.assets = assets;
    this.fxCap = 360;
    // 资产资源登记一次（克隆体共享同一份 geometry / texture）
    for (const c of assets.chars) stage.track(c.scene);
    stage.track(assets.hole.scene);
    stage.track(assets.hammer.scene);
    stage.track(assets.bomb.scene);
    stage.track(assets.items.freeze.scene);
    stage.track(assets.items.double.scene);
    stage.track(assets.items.hammer.scene);
    for (const e of assets.envs) stage.track(e.scene);
    this.tuneMaterials();

    const scene = stage.scene as unknown as Obj3D;
    const look0 = THEME_LOOKS[0]!;

    this.sky = createSkyDome(this.skyColorsOf(look0), 150);
    this.sky.mesh.name = 'WhackSkyDome';
    scene.add(stage.track(this.sky.mesh));

    // 三套场景台：克隆一次，切换主题只做可见性
    for (let i = 0; i < 3; i += 1) {
      const src = assets.envs[i] ?? assets.envs[0]!;
      const env = src.scene.clone(true);
      env.name = `WhackEnv-${i}`;
      env.visible = i === 0;
      scene.add(env);
      this.envs.push(env as unknown as Obj3D);
    }

    // 九个洞 + 每洞 6 个骨骼角色克隆 / 炸弹 / 三种道具 / 光池 / 点击拾取板
    const mkGroup = (name: string): Obj3D => {
      const g = assets.hole.scene.clone(false);
      g.name = name;
      g.position.set(0, 0, 0);
      g.rotation.set(0, 0, 0);
      g.scale.set(1, 1, 1);
      scene.add(g);
      return g as unknown as Obj3D;
    };

    for (let i = 0; i < WHACK_HOLES; i += 1) {
      const pos = WHACK_HOLE_LAYOUT[i]!;
      const hx = pos.x * HOLE_SPREAD;
      const hz = pos.z * HOLE_SPREAD;
      const group = mkGroup(`WhackHole-${i}`);
      group.position.set(hx, 0, hz);

      const rim = assets.hole.scene.clone(true);
      rim.name = `WhackHoleMesh-${i}`;
      group.add(rim);

      // 洞口黑影盘：盖住台面、让洞看起来是真洞，并遮住角色未冒头的下半身
      const pit = createPitDisc(0.63);
      pit.name = `WhackPit-${i}`;
      pit.position.set(0, 0.022, 0);
      group.add(stage.track(pit));

      // 洞口光池（加法混合）
      const glow = createGlowPlane({ color: look0.glow, width: 3.05, depth: 3.05, opacity: 0 });
      glow.position.set(0, 0.025, 0);
      group.add(stage.track(glow));

      const plate = createPickPlate(1.08);
      plate.position.set(0, 0.52, 0);
      group.add(plate);
      stage.track(plate);

      const chars: CharSlot[] = [];
      for (let c = 0; c < assets.chars.length; c += 1) {
        const src = assets.chars[c]!;
        const root = cloneSkinned(src.scene);
        root.name = `WhackChar-${i}-${c}`;
        root.scale.setScalar(CHAR_SCALE);
        root.position.set(0, CHAR_BASE_Y, 0);
        root.visible = false;
        root.traverse((o) => {
          const anyO = o as unknown as { isMesh?: boolean; frustumCulled?: boolean };
          if (anyO.isMesh) {
            anyO.frustumCulled = false; // 骨骼动画包围盒会滞后，避免角色在洞口边缘被误裁剪
          }
        });
        group.add(root);
        const anim = new CharacterAnimator(root, src.animations);
        chars.push({ root: root as unknown as Obj3D, anim, animState: '' });
      }

      const bomb = assets.bomb.scene.clone(true);
      bomb.name = `WhackBomb-${i}`;
      bomb.scale.setScalar(1.04);
      bomb.position.set(0, -1.55, 0);
      bomb.visible = false;
      group.add(bomb);

      const items = {} as Record<'freeze' | 'double' | 'hammer', Obj3D>;
      (['freeze', 'double', 'hammer'] as const).forEach((key) => {
        const it = assets.items[key].scene.clone(true);
        it.name = `WhackItem-${key}-${i}`;
        it.scale.setScalar(1.08);
        it.position.set(0, -1.15, 0);
        it.visible = false;
        group.add(it);
        items[key] = it as unknown as Obj3D;
      });

      this.holes.push({
        index: i,
        hx,
        hz,
        group,
        glow,
        chars,
        shownChar: -1,
        animChar: -1,
        animState: '',
        bomb: bomb as unknown as Obj3D,
        items,
        shownItem: '',
        lastStrikeSeq: 0,
        hammerMs: -1,
        hammerSide: 1,
        hitFlash: 0,
      });
      this.holeRoots.push(group);
      this.rootToIndex.set(group, i);
    }

    // 玩家的锤子（一次只挥一把，敲哪个洞就飞到哪个洞上方）
    const hammer = assets.hammer.scene.clone(true);
    hammer.name = 'WhackHammer';
    hammer.visible = false;
    scene.add(hammer);
    this.hammerObj = hammer as unknown as Obj3D;

    // 粒子与镜头震动
    this.fx = new FxLayer3D(this.fxCap);
    this.fx.points.name = 'WhackFx';
    scene.add(stage.track(this.fx.points));
    this.shake = new CameraShake();

    this.applyThemeInstant(0);
  }

  private tuneMaterials(): void {
    const tune: Record<string, { color?: number; emissive?: number; env?: number }> = {
      EyeShine: { emissive: 1.0 },
      GlowBlue: { emissive: 1.4 },
      GlowAmber: { emissive: 1.6 },
      BombGlow: { emissive: 1.8 },
      IceCore: { emissive: 1.25 },
      IceRing: { emissive: 0.85 },
      PickupGold: { emissive: 1.35 },
      ItemGold: { emissive: 1.0 },
      GoldHammerHalo: { emissive: 1.2 },
      ShopGlow: { emissive: 1.5 },
      // 奶白栅栏/白花压一档亮度，避免高光在 Bloom 下泛成一片白晕
      GardenWood: { color: 0.84 },
      GardenLeaf: { color: 0.92 },
      FlowerWhite: { color: 0.92 },
      HammerBand: { color: 0.94 },
      terracotta: { color: 0.95 },
    };
    const visit = (root: Obj3D): void => {
      root.traverse((o) => {
        const mesh = o as unknown as { isMesh?: boolean; material?: unknown };
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const raw of mats) {
          const m = raw as unknown as { name?: string; color?: { multiplyScalar?: (k: number) => void }; emissiveIntensity?: number; envMapIntensity?: number };
          if (!m || !m.name) continue;
          const t = tune[m.name];
          if (!t) continue;
          if (t.color !== undefined && m.color?.multiplyScalar) m.color.multiplyScalar(t.color);
          if (t.emissive !== undefined && typeof m.emissiveIntensity === 'number') m.emissiveIntensity = t.emissive;
          if (t.env !== undefined && typeof m.envMapIntensity === 'number') m.envMapIntensity = t.env;
        }
      });
    };
    for (const glb of [...this.assets.chars, this.assets.hole, this.assets.hammer, this.assets.bomb, this.assets.items.freeze, this.assets.items.double, this.assets.items.hammer, ...this.assets.envs]) {
      visit(glb.scene as unknown as Obj3D);
    }
  }

  // -------------------------------------------------------------------------
  // 主题切换与动态灯光
  // -------------------------------------------------------------------------

  private skyColorsOf(look: ThemeLook): SkyColors {
    return {
      top: look.sky.top,
      horizon: look.sky.horizon,
      bottom: look.sky.bottom,
      sun: look.sky.sun,
      sunDir: look.sky.sunDir,
      glowStrength: 1,
      stars: look.sky.stars ?? 0,
      clouds: look.sky.clouds ?? 0,
      cloudColor: look.sky.cloudColor ?? 0xffffff,
    };
  }

  /**
   * 0.17.0 画质 2.0：启动完成后挂载三主题延伸地面（大尺寸平铺贴图平面，位于场景台底部之下）。
   * 需要在 assets 加载完成后、首帧前 await 调用；失败时由调用方按启动失败处理。
   */
  async initBackdrop(): Promise<void> {
    const scene = this.stage.scene as unknown as Obj3D;
    // 0.17.1 画质 2.1：厨房砖原 4×4 橙心白砖在 repeat 8 下颗粒过大，单独加密到 15 并压暖压暗；草地 / 木桌保持 8
    const specs: Array<Pick<TexturedPlaneOptions, 'url' | 'normalUrl' | 'color' | 'repeatX' | 'repeatY'>> = [
      {
        url: './assets/textures/tex-garden-meadow.jpg',
        normalUrl: './assets/textures/tex-garden-meadow-normal.jpg',
        color: 0xb9caae,
        repeatX: 8,
        repeatY: 8,
      },
      {
        // 0.17.1：改用程序化无缝暖色棋盘格瓷砖（8×8 奶油白/陶土红 + 细勾缝），比旧橙心圆砖更克制、更像厨房地面
        url: './assets/textures/tex-kitchen-floor.jpg',
        normalUrl: './assets/textures/tex-kitchen-floor-normal.jpg',
        color: 0xf2e6d6,
        repeatX: 10,
        repeatY: 10,
      },
      {
        url: './assets/textures/tex-workshop-wood.jpg',
        normalUrl: './assets/textures/tex-workshop-wood-normal.jpg',
        color: 0xaeb8d2,
        repeatX: 8,
        repeatY: 8,
      },
    ];
    const planes = await Promise.all(
      specs.map((spec, i) =>
        createTexturedPlane({
          ...spec,
          name: `WhackGround-${i}`,
          width: 96,
          height: 96,
          roughness: 0.94,
          metalness: 0,
          normalScale: 0.9,
          position: [0, -1.07, 0],
        }),
      ),
    );
    this.grounds = planes;
    for (const p of planes) {
      p.mesh.visible = false;
      scene.add(p.mesh as unknown as Obj3D);
    }
    this.applyLook(this.mixLook(this.themeMix), true);
  }

  private applyThemeInstant(theme: WhackTheme): void {
    this.themeTarget = theme;
    this.themeShown = theme;
    this.themeMix = 1;
    this.applyLook(THEME_LOOKS[theme]!, true);
  }

  setTheme(theme: WhackTheme, instant = false): void {
    if (instant) {
      this.applyThemeInstant(theme);
      return;
    }
    if (theme === this.themeTarget) return;
    // 正常情况下两次切换之间过渡早已完成（themeMix=1），此时起点就是当前目标主题；
    // 只有极少数中途再切时才从当前显示侧起步。
    if (this.themeMix >= 1) this.themeShown = this.themeTarget;
    else if (this.themeMix >= 0.35) this.themeShown = this.themeTarget;
    this.themeTarget = theme;
    this.themeMix = 0;
  }

  private mixLook(mix: number): ThemeLook {
    const a = THEME_LOOKS[this.themeShown]!;
    const b = THEME_LOOKS[this.themeTarget]!;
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
      glow: lerpColorHex(a.glow, b.glow, mix),
      sky: {
        top: lerpColorHex(a.sky.top, b.sky.top, mix),
        horizon: lerpColorHex(a.sky.horizon, b.sky.horizon, mix),
        bottom: lerpColorHex(a.sky.bottom, b.sky.bottom, mix),
        sun: lerpColorHex(a.sky.sun, b.sky.sun, mix),
        sunDir: lerp3(a.sky.sunDir, b.sky.sunDir, mix),
        stars: lerp(a.sky.stars ?? 0, b.sky.stars ?? 0, mix),
        clouds: lerp(a.sky.clouds ?? 0, b.sky.clouds ?? 0, mix),
        cloudColor: lerpColorHex(a.sky.cloudColor ?? 0xffffff, b.sky.cloudColor ?? 0xffffff, mix),
      },
    };
  }

  /** 动态灯光：主光 / 轮廓光 / 曝光 / Bloom 随主题过渡、道具状态与命中脉冲实时变化。 */
  private applyLook(look: ThemeLook, force = false): void {
    let keyColor = look.key;
    let keyIntensity = look.keyIntensity;
    let rimColor = look.rim;
    let rimIntensity = look.rimIntensity;
    let hemiSky = look.hemiSky;
    let hemiIntensity = look.hemiIntensity;
    let exposure = look.exposure;
    let bloomStrength = look.bloomStrength;

    if (this.ambient.freeze) {
      rimColor = lerpColorHex(rimColor, 0x9fe8ff, 0.85);
      hemiSky = lerpColorHex(hemiSky, 0xc6f0ff, 0.6);
      rimIntensity += 0.22;
      bloomStrength += 0.025;
      exposure -= 0.02;
    }
    if (this.ambient.double) {
      keyColor = lerpColorHex(keyColor, 0xffe066, 0.55);
      keyIntensity += 0.08;
      bloomStrength += 0.03;
    }
    if (this.ambient.hammer) {
      keyColor = lerpColorHex(keyColor, 0xffb04d, 0.5);
      keyIntensity += 0.12;
      rimIntensity += 0.1;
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
    // 场景台与延伸地面随主题切换可见性（过渡过半时切换）
    const activeTheme = this.themeMix >= 0.5 ? this.themeTarget : this.themeShown;
    for (let i = 0; i < this.envs.length; i += 1) this.envs[i]!.visible = i === activeTheme;
    for (let i = 0; i < this.grounds.length; i += 1) this.grounds[i]!.mesh.visible = i === activeTheme;
  }

  onQualityChanged(): void {
    this.qualityKey = this.stage.qualityPreset.key;
    const cap = this.qualityKey === 'ultra' ? 360 : this.qualityKey === 'high' ? 240 : 120;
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
    this.ambient = { freeze: false, double: false, hammer: false };
    this.fx.update(0);
    for (const e of this.holes) {
      for (const c of e.chars) {
        c.root.visible = false;
        c.animState = '';
        c.anim.stopAll();
      }
      e.shownChar = -1;
      e.animChar = -1;
      e.animState = '';
      e.bomb.visible = false;
      for (const k of ['freeze', 'double', 'hammer'] as const) e.items[k].visible = false;
      e.shownItem = '';
      e.lastStrikeSeq = 0;
      e.hammerMs = -1;
      setGlowOpacity(e.glow, 0);
    }
    this.hammerVisible = false;
    this.hammerObj.visible = false;
    this.shownChars = 0;
    this.shownBombs = 0;
    this.shownItems = 0;
  }

  // -------------------------------------------------------------------------
  // 相机拟合：3×3 场景台 + 后排场景装饰的投影包围点迭代求机位距离
  // -------------------------------------------------------------------------

  private fitProjectionPoints(): Array<[number, number, number]> {
    const pts: Array<[number, number, number]> = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        // 台面 7.9 宽；竖屏按台面内圈拟合（±3.98），让 3×3 洞阵尽量占满屏宽
        pts.push([sx * 3.98, -0.6, sz * 3.98]);
        pts.push([sx * 3.98, 0.35, sz * 3.98]);
      }
    }
    // 后排装饰（栅栏 / 背板 / 齿轮塔 / 工具箱）最高与最宽处
    for (const sx of [-1, 1]) {
      pts.push([sx * 3.95, 1.42, -3.7]);
      pts.push([sx * 2.4, 1.62, -3.72]);
      pts.push([sx * 3.3, 2.05, -3.1]);
    }
    return pts;
  }

  private fitCamera(): void {
    const box = this.stage.box;
    const pts = this.fitProjectionPoints();
    const padX = Math.min(9, box.width * 0.024);
    const padTop = Math.min(88, box.height * 0.115);
    const padBottom = Math.min(64, box.height * 0.085);
    const tw = Math.max(40, box.width - padX * 2);
    const th = Math.max(40, box.height - padTop - padBottom);
    const cx = box.x + padX + tw / 2;
    const cy = box.y + padTop + th / 2;
    const halfW = tw / 2;
    const halfH = th / 2;
    let dist = clampNum(this.fitDistance || 18, 5, 120);
    for (let iter = 0; iter < 26; iter += 1) {
      this.rig = { kind: 'orbit', pitch: CAMERA_PITCH, yaw: 0, fov: CAMERA_FOV, damping: 6, distance: dist };
      this.stage.setRig(this.rig);
      this.stage.updateCamera({ position: [0, 0, 0], yaw: 0, pitch: 0 }, 0);
      let need = 1;
      for (const [x, y, z] of pts) {
        const p = this.stage.projectToView(x, y, z);
        need = Math.max(need, Math.abs(p.x - cx) / halfW, Math.abs(p.y - cy) / halfH);
      }
      if (Math.abs(need - 1) < 0.003) break;
      dist = clampNum(dist * clampNum(need, 0.45, 2.2), 4, 140);
    }
    this.fitDistance = dist;
    this.rig = { kind: 'orbit', pitch: CAMERA_PITCH, yaw: 0, fov: CAMERA_FOV, damping: 6, distance: dist };
    this.stage.setRig(this.rig);
    this.stage.updateCamera({ position: [0, 0, 0], yaw: 0, pitch: 0 }, 0);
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
  // 拾取与投影
  // -------------------------------------------------------------------------

  /** 屏幕坐标 → 洞号（射线拾取点击板 / 洞口 / 角色）。 */
  pickHoleAt(clientX: number, clientY: number): number | null {
    const hit = pickFromScreen(this.stage, clientX, clientY, this.holeRoots);
    if (!hit) return null;
    return this.rootToIndex.get(hit.root as unknown as Obj3D) ?? null;
  }

  /** 洞的中心屏幕投影（CSS 像素）——DOM 投影 HUD / 验收探针用。 */
  projectHole(index: number, height = 1.0): { x: number; y: number; visible: boolean } {
    const pos = WHACK_HOLE_LAYOUT[index] ?? WHACK_HOLE_LAYOUT[0]!;
    const p = this.stage.projectToView(pos.x * HOLE_SPREAD, height, pos.z * HOLE_SPREAD);
    return { x: p.x, y: p.y, visible: p.visible && p.ndcZ >= -1 && p.ndcZ <= 1 };
  }

  /** 某个洞当前可见角色的头顶投影（角色的“飘字”DOM 气泡跟着它）。 */
  projectHoleTop(index: number, rise = 1): { x: number; y: number; visible: boolean } {
    const pos = WHACK_HOLE_LAYOUT[index] ?? WHACK_HOLE_LAYOUT[0]!;
    const y = CHAR_BASE_Y + CHAR_RISE * rise + 1.62 * CHAR_SCALE;
    const p = this.stage.projectToView(pos.x * HOLE_SPREAD, y, pos.z * HOLE_SPREAD);
    return { x: p.x, y: p.y, visible: p.visible && p.ndcZ >= -1 && p.ndcZ <= 1 };
  }

  // -------------------------------------------------------------------------
  // 事件 → 粒子 / 脉冲 / 灯光
  // -------------------------------------------------------------------------

  onEvent(ev: WhackEvent): void {
    const raw = ev.hole >= 0 ? WHACK_HOLE_LAYOUT[ev.hole] ?? { x: 0, z: 0 } : { x: 0, z: 0 };
    const pos = { x: raw.x * HOLE_SPREAD, z: raw.z * HOLE_SPREAD };
    const y = 0.62;
    switch (ev.type) {
      case 'hit':
        this.fx.emit({ position: [pos.x, y, pos.z], count: 16, color: 0xffe08a, speed: 2.6, spread: 0.95, lifeMs: 480, gravity: -3.4, size: 0.12 });
        this.fx.emit({ position: [pos.x, y, pos.z], count: 8, color: 0xfff6d8, speed: 1.4, spread: 0.7, lifeMs: 320, gravity: -1.4, size: 0.09 });
        this.pulse = Math.min(0.55, this.pulse + 0.2);
        this.shake.add(0.045, false);
        break;
      case 'golden':
        this.fx.emit({ position: [pos.x, y, pos.z], count: 34, color: 0xffd84a, speed: 3.4, spread: 1.0, lifeMs: 760, gravity: -2.6, size: 0.14 });
        this.fx.emit({ position: [pos.x, y + 0.2, pos.z], count: 16, color: 0xfff3c0, speed: 2.0, spread: 0.85, lifeMs: 560, gravity: -1.4, size: 0.1 });
        this.pulse = Math.min(0.65, this.pulse + 0.4);
        this.shake.add(0.08, false);
        break;
      case 'bomb':
        this.fx.emit({ position: [pos.x, y, pos.z], count: 44, color: 0xff6a3a, speed: 4.2, spread: 1.0, lifeMs: 700, gravity: -4.2, size: 0.16 });
        this.fx.emit({ position: [pos.x, y, pos.z], count: 18, color: 0x3a3340, speed: 2.2, spread: 1.0, lifeMs: 900, gravity: 0.6, size: 0.2 });
        this.pulse = Math.min(0.7, this.pulse + 0.45);
        this.shake.add(0.2, false);
        break;
      case 'miss':
        this.fx.emit({ position: [pos.x, 0.3, pos.z], count: 6, color: 0xcfc8d8, speed: 1.1, spread: 0.8, lifeMs: 260, gravity: -1.6, size: 0.07 });
        this.shake.add(0.025, false);
        break;
      case 'escape':
        this.fx.emit({ position: [pos.x, 0.35, pos.z], count: 10, color: 0xb8a8c8, speed: 1.4, spread: 0.9, lifeMs: 380, gravity: 1.2, size: 0.09 });
        break;
      case 'freeze':
        this.fx.emit({ position: [pos.x, y, pos.z], count: 36, color: 0x9fe8ff, speed: 3.0, spread: 1.0, lifeMs: 820, gravity: -1.2, size: 0.13 });
        this.pulse = Math.min(0.5, this.pulse + 0.25);
        break;
      case 'double':
      case 'hammer':
        this.fx.emit({ position: [pos.x, y, pos.z], count: 30, color: ev.type === 'double' ? 0xffe066 : 0xffa63d, speed: 3.1, spread: 1.0, lifeMs: 720, gravity: -2.0, size: 0.13 });
        this.pulse = Math.min(0.55, this.pulse + 0.3);
        break;
      case 'item':
        this.shake.add(0.05, false);
        break;
      default:
        break;
    }
  }

  // -------------------------------------------------------------------------
  // 每帧同步
  // -------------------------------------------------------------------------

  sync(state: WhackState, dt: number, opts: SyncOptions = {}): void {
    if (this.disposed) return;
    const reduced = opts.reducedMotion === true;
    const tSec = state.elapsedMs / 1000;

    // 主题过渡
    if (this.themeMix < 1) {
      this.themeMix = Math.min(1, this.themeMix + dt * 1.4);
      this.applyLook(this.mixLook(this.themeMix), this.themeMix >= 1);
    }
    // 动态灯光状态
    const amb = { freeze: state.freezeMs > 0, double: state.doubleMs > 0, hammer: state.hammerMs > 0 };
    if (amb.freeze !== this.ambient.freeze || amb.double !== this.ambient.double || amb.hammer !== this.ambient.hammer) {
      this.ambient = amb;
      this.applyLook(this.mixLook(this.themeMix), true);
    }
    if (this.pulse > 0.001) {
      this.pulse = Math.max(0, this.pulse - dt * 2.6);
      this.applyLook(this.mixLook(this.themeMix));
    }
    if (state.phase === 'ended' && this.pulse > 0.001) this.pulse = Math.max(0, this.pulse - dt * 2.6);

    let shownChars = 0;
    let shownBombs = 0;
    let shownItems = 0;

    for (let i = 0; i < WHACK_HOLES; i += 1) {
      const h = state.holes[i]!;
      const e = this.holes[i]!;
      const pose = holePose(h);

      // 敲击 → 挥锤（内核 strikeSeq 变化即触发，无论命中还是落空）
      if (h.strikeSeq !== e.lastStrikeSeq) {
        e.lastStrikeSeq = h.strikeSeq;
        e.hammerMs = 0;
        e.hammerSide = -e.hammerSide;
        e.animState = '';
      }
      if (h.lastStrike === 'hit') e.hitFlash = Math.min(1, e.hitFlash + 0.6);
      e.hitFlash = Math.max(0, e.hitFlash - dt * 3.4);

      // ---- 角色 ----
      const isChar = (h.kind === 'mole' || h.kind === 'golden') && pose.visible;
      let activeSlot: CharSlot | null = null;
      if (isChar) {
        const slot = e.chars[h.char] ?? null;
        if (slot) {
          activeSlot = slot;
          if (e.shownChar !== h.char) {
            for (const c of e.chars) {
              if (c !== slot) {
                c.root.visible = false;
                c.animState = '';
              }
            }
            e.shownChar = h.char;
            e.animChar = h.char;
            e.animState = '';
            e.chars[h.char]!.animState = '';
          }
          slot.root.visible = true;
          const want = h.hitMs >= 0 ? 'hit' : h.ageMs < 470 ? 'pop' : 'idle';
          if (slot.animState !== want) {
            slot.animState = want;
            if (want === 'hit') slot.anim.play('hit', { loop: false, clamp: true, fadeMs: 40 });
            else if (want === 'pop') slot.anim.play('pop', { loop: false, clamp: true, fadeMs: 40 });
            else slot.anim.play('idle', { loop: true, fadeMs: 220 });
          }
          slot.anim.update(dt * 1000);
          // 金角色整体泛金、命中后下沉并被弹飞；普通角色按 holePose 冒头
          const baseY = CHAR_BASE_Y + pose.rise * CHAR_RISE;
          const hitT = h.hitMs >= 0 ? Math.min(1, h.hitMs / WHACK_HIT_ANIM_MS) : 0;
          slot.root.position.set(0, baseY + (h.hitMs >= 0 ? -hitT * 0.55 : 0), 0);
          if (!reduced) {
            slot.root.rotation.y = h.hitMs >= 0 ? hitT * 0.9 * (i % 2 === 0 ? 1 : -1) : Math.sin(tSec * 1.7 + i) * 0.05;
          } else {
            slot.root.rotation.y = 0;
          }
          const pop = h.hitMs >= 0 ? 1 + Math.sin(Math.min(1, h.hitMs / 180) * Math.PI) * 0.12 : 1;
          const goldenScale = h.kind === 'golden' ? 1.08 : 1;
          slot.root.scale.setScalar(CHAR_SCALE * pop * goldenScale * (1 + (pose.rise > 1 ? (pose.rise - 1) * 0.25 : 0)));
          shownChars += 1;
        }
      }
      if (!isChar && e.shownChar >= 0) {
        for (const c of e.chars) {
          c.root.visible = false;
          c.animState = '';
        }
        e.shownChar = -1;
        e.animChar = -1;
        e.animState = '';
      }
      // 被敲中后到动画结束前（kind 仍存在但 holePose 不可见边缘）保持可见由上面 isChar 处理
      if (activeSlot && activeSlot.root.visible && shownChars > 0 && h.hitMs >= 0) {
        // 命中下沉足够深后停用
        if (h.hitMs > WHACK_HIT_ANIM_MS - 60) activeSlot.root.visible = false;
      }

      // ---- 炸弹 ----
      if (h.kind === 'bomb' && pose.visible) {
        e.bomb.visible = true;
        const hitT = h.hitMs >= 0 ? Math.min(1, h.hitMs / WHACK_HIT_ANIM_MS) : 0;
        e.bomb.position.set(0, -1.55 + pose.rise * 1.62 - hitT * 0.5, 0);
        e.bomb.rotation.z = reduced ? 0 : pose.recoil * 0.16 * (Math.floor(h.ageMs / 180) % 2 === 0 ? 1 : -1);
        e.bomb.scale.setScalar(1.04 * (h.hitMs >= 0 ? 1 + Math.sin(hitT * Math.PI) * 0.28 : 1));
        shownBombs += 1;
      } else if (e.bomb.visible) {
        e.bomb.visible = false;
      }

      // ---- 道具 ----
      let itemKind: 'freeze' | 'double' | 'hammer' | '' = h.kind === 'freeze' || h.kind === 'double' || h.kind === 'hammer' ? h.kind : '';
      if (itemKind && !pose.visible) itemKind = '';
      if (e.shownItem && e.shownItem !== itemKind) {
        e.items[e.shownItem].visible = false;
        e.shownItem = '';
      }
      if (itemKind) {
        const it = e.items[itemKind];
        it.visible = true;
        e.shownItem = itemKind;
        const bob = reduced ? 0 : Math.sin(tSec * 3.1 + i * 0.8) * 0.07;
        const hitT = h.hitMs >= 0 ? Math.min(1, h.hitMs / WHACK_HIT_ANIM_MS) : 0;
        it.position.set(0, -1.2 + pose.rise * 1.48 + 0.12 + bob + hitT * 0.9, 0);
        it.rotation.y = reduced ? 0 : tSec * 1.6 + i * 0.5;
        it.scale.setScalar(1.08 * (1 + hitT * 0.5));
        if (hitT > 0.6) it.visible = false;
        shownItems += 1;
      }

      // ---- 洞口光池 ----
      const glowOn = pose.visible && h.kind !== 'none';
      if (glowOn) {
        setGlowColor(e.glow, h.kind === 'golden' ? 0xffe066 : KIND_GLOW[h.kind]);
        setGlowOpacity(e.glow, clampNum(0.34 * pose.rise + e.hitFlash * 0.3, 0, 0.8));
      } else {
        setGlowOpacity(e.glow, 0);
      }
    }

    // ---- 锤子挥击 ----
    let hammerVisible = false;
    let swinging: HoleEntity | null = null;
    for (const e of this.holes) {
      if (e.hammerMs >= 0) {
        if (!swinging || e.hammerMs < swinging.hammerMs) swinging = e;
      }
    }
    for (const e of this.holes) {
      if (e.hammerMs >= 0) {
        e.hammerMs += dt * 1000;
        if (e.hammerMs >= HAMMER_MS) e.hammerMs = -1;
      }
    }
    if (swinging && swinging.hammerMs >= 0) {
      const t = clampNum(swinging.hammerMs / HAMMER_MS, 0, 1);
      const side = swinging.hammerSide;
      // 锤柄绕握点（洞旁 0.86 处）在画面平面内抡动：
      // 0→0.32 举起后仰蓄力（负角），0.32→0.58 加速砸下（正角，锤头落在角色头顶），0.58→1 回弹。
      let swing: number;
      if (t < 0.32) swing = lerp(-0.36, -0.6, t / 0.32);
      else if (t < 0.58) {
        const k = (t - 0.32) / 0.26;
        swing = lerp(-0.6, 0.72, k * k);
      } else {
        const k = (t - 0.58) / 0.42;
        swing = lerp(0.72, -0.36, 1 - (1 - k) * (1 - k));
      }
      const hx = swinging.hx;
      const hz = swinging.hz;
      const strikeK = t > 0.32 && t < 0.66 ? Math.sin(((t - 0.32) / 0.34) * Math.PI) : 0;
      this.hammerObj.visible = true;
      this.hammerObj.scale.setScalar(1.06 + strikeK * 0.06);
      this.hammerObj.position.set(hx + side * 0.86, 0.42 - strikeK * 0.06, hz + 0.08);
      this.hammerObj.rotation.set(0, 0, side * swing);
      hammerVisible = true;
      // 命中瞬间（t≈0.58）在洞口补一圈小火花
      if (t - dt * (1000 / HAMMER_MS) < 0.58 && t >= 0.58) {
        this.fx.emit({ position: [hx, 0.25, hz], count: 8, color: 0xfff1cf, speed: 2.0, spread: 0.9, lifeMs: 240, gravity: -2.0, size: 0.08 });
        this.shake.add(0.05, false);
      }
    } else if (this.hammerObj.visible) {
      this.hammerObj.visible = false;
    }
    this.hammerVisible = hammerVisible;

    // ---- 相机 ----
    let yaw = 0;
    if (this.menuMode) {
      this.menuTime += dt;
      yaw = Math.sin(this.menuTime * 0.26) * 0.12;
    }
    this.stage.updateCamera({ position: [0, 0, 0], yaw, pitch: 0 }, dt * 1000);
    const [sx, sy, sz] = this.shake.update(dt * 1000, reduced);
    if (sx !== 0 || sy !== 0 || sz !== 0) {
      this.stage.camera.position.x += sx;
      this.stage.camera.position.y += sy;
      this.stage.camera.position.z += sz;
    }

    this.fx.update(dt * 1000);
    this.shownChars = shownChars;
    this.shownBombs = shownBombs;
    this.shownItems = shownItems;
  }

  /** 调试 / 探针：场景规模与骨骼动画状态。 */
  info(): SceneInfo {
    let skinned = 0;
    let bones = 0;
    let clips: string[] = [];
    for (const c of this.assets.chars) {
      c.scene.traverse((o) => {
        const anyO = o as unknown as { isSkinnedMesh?: boolean; isBone?: boolean };
        if (anyO.isSkinnedMesh) skinned += 1;
        if (anyO.isBone) bones += 1;
      });
      if (clips.length === 0) {
        // 骨骼动画 clip 在 LoadedGlb.animations 上（GLTFLoader 结果对象上的 animations 为空）
        for (const list of [c.animations, (c.scene as unknown as { animations?: { name: string }[] }).animations]) {
          if (list && list.length > 0) {
            clips = list.map((a) => a.name).sort();
            break;
          }
        }
      }
    }
    return {
      holes: this.holes.length,
      theme: this.themeTarget,
      themeMix: this.themeMix,
      shownChars: this.shownChars,
      shownBombs: this.shownBombs,
      shownItems: this.shownItems,
      hammerVisible: this.hammerVisible,
      skinnedMeshes: skinned,
      bones,
      clipNames: clips,
      ambient: { ...this.ambient, pulse: this.pulse },
      distance: this.fitDistance,
    };
  }

  /** 当前某个洞角色动画名（用于验收：pop → idle → hit）。 */
  charAnimOf(index: number, charId: number): string {
    return this.holes[index]?.chars[charId]?.anim.current ?? '';
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const e of this.holes) {
      for (const c of e.chars) c.anim.dispose();
    }
    this.sky.dispose();
    for (const g of this.grounds) g.dispose();
    this.grounds = [];
    this.fx.dispose();
    // 其余几何 / 材质 / 贴图由 stage.tracked 在 stage.dispose() 统一释放
  }
}