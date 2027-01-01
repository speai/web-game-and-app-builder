// idle-mine3d 3D 场景：三主题地下矿洞微缩景。
// 构成：ComfyUI 洞窟壁画背景墙 + 1024² 岩壁 PBR 地面（法线）+ 主题矿脉（点击脉冲/粒子）+ 巨型水晶簇/金堆/石笋地标
//      + 3m 矿轨 ×3 与循环矿车（四轮独立转动）+ Q 版矿工（右臂挥镐）+ 木支架 / 升降笼 / 矿灯 / 火把 / 木箱 / 木桶 / 梯子 / 路牌 / 止挡 / 岩石 布景
//      + 主题灯光（key/rim/hemi + 矿脉点光 + 矿灯暖光 + Bloom）与 FxLayer3D 粒子。
// 直接挂在共享渲染底座 Stage3D 上（ACES + SSAO + Bloom + SMAA + 影棚 HDRI IBL）。

import {
  AdditiveBlending,
  CircleGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  RepeatWrapping,
  RingGeometry,
  TextureLoader,
  Vector3,
  type Material,
  type Object3D,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { FxLayer3D, type LoadedGlb, type Stage3D } from '@games3d/render';
import type { MineTheme } from '@games3d/kernel-idle-mine3d';
import { assetUrl, caveTextureUrl, modelUrl, wallNormalUrl, wallTextureUrl } from './options.js';

export type SceneView = 'menu' | 'play' | 'result';

export interface SceneState {
  theme: MineTheme;
  depth: number;
  layerPct: number;
  mode: string;
}

export interface SceneDebugStats {
  theme: MineTheme;
  calls: number;
  triangles: number;
  textures: number;
  geometries: number;
  props: number;
  lights: number;
  quality: string;
  dpr: number;
  postfx: boolean;
  cam: [number, number, number];
}

interface ThemeLook {
  bg: number;
  fog: number;
  fogDensity: number;
  exposure: number;
  hemiSky: number;
  hemiGround: number;
  hemiInt: number;
  keyColor: number;
  keyInt: number;
  keyPos: [number, number, number];
  rimColor: number;
  rimInt: number;
  rimPos: [number, number, number];
  bloom: { strength: number; radius: number; threshold: number };
  accent: number;
  accentHex: string;
  veinLight: number;
  floorTint: number;
  backdropTint: number;
}

const LOOKS: Record<MineTheme, ThemeLook> = {
  crystal: {
    bg: 0x060a1c,
    fog: 0x0a1434,
    fogDensity: 0.024,
    exposure: 1.0,
    hemiSky: 0xa9dcff,
    hemiGround: 0x1c1c48,
    hemiInt: 0.58,
    keyColor: 0x9fd8ff,
    keyInt: 1.7,
    keyPos: [-4.5, 8.5, 6.5],
    rimColor: 0xb675ff,
    rimInt: 1.05,
    rimPos: [5.5, 4.5, -4.0],
    bloom: { strength: 0.24, radius: 0.55, threshold: 0.88 },
    accent: 0x58e6ff,
    accentHex: '#58e6ff',
    veinLight: 3.4,
    floorTint: 0x565a7c,
    backdropTint: 0xbfc6ee,
  },
  gold: {
    bg: 0x180d06,
    fog: 0x2c170a,
    fogDensity: 0.022,
    exposure: 1.0,
    hemiSky: 0xffe0b0,
    hemiGround: 0x40240f,
    hemiInt: 0.6,
    keyColor: 0xffd08a,
    keyInt: 1.85,
    keyPos: [4.5, 8.5, 5.5],
    rimColor: 0xff7a2f,
    rimInt: 0.95,
    rimPos: [-5.5, 4.5, -3.5],
    bloom: { strength: 0.26, radius: 0.54, threshold: 0.9 },
    accent: 0xffc23d,
    accentHex: '#ffc23d',
    veinLight: 4.2,
    floorTint: 0x735a42,
    backdropTint: 0xd8c2a8,
  },
  lava: {
    bg: 0x140606,
    fog: 0x260b08,
    fogDensity: 0.026,
    exposure: 0.98,
    hemiSky: 0xffa27a,
    hemiGround: 0x2c0c0a,
    hemiInt: 0.5,
    keyColor: 0xff8a4a,
    keyInt: 1.7,
    keyPos: [-3.5, 7.5, 6.0],
    rimColor: 0xffd166,
    rimInt: 1.0,
    rimPos: [4.5, 3.5, -3.0],
    bloom: { strength: 0.3, radius: 0.6, threshold: 0.88 },
    accent: 0xff6a3d,
    accentHex: '#ff6a3d',
    veinLight: 5,
    floorTint: 0x5e4a45,
    backdropTint: 0xd4b4a4,
  },
};

const VEIN_POS: [number, number, number] = [0.62, 0.04, 0.62];
const TRACK_X = -2.3;
const CART_PATH_START = -4.2;
const CART_PATH_LEN = 6.4;
const VEIN_GLB: Record<MineTheme, string> = {
  crystal: 'ore-vein-crystal',
  gold: 'ore-vein-gold',
  lava: 'ore-vein-lava',
};

interface GlowMat {
  mat: MeshStandardMaterial;
  base: number;
}

export class MineScene {
  private readonly stage: Stage3D;
  private readonly renderer: WebGLRenderer;
  private readonly world = new Group();
  private readonly veinRoot = new Group();
  private readonly veinGroups = new Map<MineTheme, Group>();
  private readonly veinMats = new Map<MineTheme, GlowMat[]>();
  private readonly landmarks = new Map<MineTheme, Group>();
  private readonly backdrop: Mesh;
  private readonly backdropMat: MeshBasicMaterial;
  private readonly floor: Mesh;
  private readonly floorMat: MeshStandardMaterial;
  private readonly decalRing: Mesh;
  private readonly decalMat: MeshBasicMaterial;
  private readonly veinLight: PointLight;
  private readonly warmLight: PointLight;
  private readonly fx: FxLayer3D;
  private readonly cart: Group | null;
  private readonly cartWheels: Object3D[] = [];
  private readonly miner: Group | null;
  private readonly minerArmR: Object3D | null;
  private readonly flames: Object3D[] = [];
  private readonly textures = new Map<string, Texture>();
  private readonly disposables: Material[] = [];
  private readonly veinWorld = new Vector3(VEIN_POS[0], 1.15, VEIN_POS[2]);

  private theme: MineTheme = 'crystal';
  private themeApplied = false;
  private view: SceneView = 'menu';
  private reducedMotion = false;
  private width: number;
  private height: number;
  private time = 0;
  private themeMix = 1;
  private prevLook: ThemeLook = LOOKS.crystal;
  private curLook: ThemeLook = LOOKS.crystal;
  private tapPulse = 0;
  private strike = 0;
  private depth = 1;
  private layerPct = 0;
  private cartT = 0;
  private dustAcc = 0;
  private ready = false;
  private callbacks: { onThemeProgress?: (t: number) => void } = {};

  constructor(opts: { stage: Stage3D; assets: Map<string, LoadedGlb>; width: number; height: number; reducedMotion?: boolean }) {
    this.stage = opts.stage;
    this.renderer = opts.stage.renderer;
    this.width = opts.width;
    this.height = opts.height;
    this.reducedMotion = opts.reducedMotion === true;
    const assets = opts.assets;
    const capEmissive = (root: Group, max: number): void => {
      const seen = new Set<Material>();
      root.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          const sm = m as MeshStandardMaterial;
          if (!sm || seen.has(sm)) continue;
          seen.add(sm);
          if (sm.emissive && sm.emissiveIntensity > max) sm.emissiveIntensity = max;
        }
      });
    };

    const clone = (id: string): Group | null => {
      const a = assets.get(id);
      if (!a) return null;
      const g = a.scene.clone(true);
      g.name = `glb-${id}`;
      capEmissive(g, /crystal/.test(id) ? 0.82 : 1.2);
      return g;
    };

    this.stage.scene.add(this.world);
    this.world.name = 'idle-mine3d-world';

    // ---- 背景墙（ComfyUI 洞窟壁画）与地面（ComfyUI 岩壁 PBR）----
    this.backdropMat = new MeshBasicMaterial({ color: 0xffffff, fog: false, depthWrite: false });
    this.disposables.push(this.backdropMat);
    this.backdrop = new Mesh(new PlaneGeometry(34, 13.5), this.backdropMat);
    this.backdrop.position.set(0, 4.9, -8.6);
    this.backdrop.name = 'cave-backdrop';
    this.world.add(this.backdrop);

    this.floorMat = new MeshStandardMaterial({ color: 0x8f93b8, roughness: 0.9, metalness: 0.08 });
    this.disposables.push(this.floorMat);
    this.floor = new Mesh(new PlaneGeometry(30, 20), this.floorMat);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.set(0, 0, 0.6);
    this.floor.receiveShadow = true;
    this.floor.name = 'mine-floor';
    this.world.add(this.floor);

    // ---- 矿脉核心 ----
    this.veinRoot.position.set(VEIN_POS[0], VEIN_POS[1], VEIN_POS[2]);
    this.veinRoot.name = 'vein-root';
    this.world.add(this.veinRoot);
    for (const th of ['crystal', 'gold', 'lava'] as MineTheme[]) {
      const g = clone(VEIN_GLB[th]);
      const holder = new Group();
      holder.name = `vein-${th}`;
      if (g) {
        g.scale.setScalar(1.12);
        g.traverse((o) => {
          if ((o as Mesh).isMesh) o.castShadow = true;
        });
        holder.add(g);
      }
      holder.visible = th === this.theme;
      this.veinRoot.add(holder);
      this.veinGroups.set(th, holder);
      const glows: GlowMat[] = [];
      const seen = new Set<Material>();
      holder.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          const sm = m as MeshStandardMaterial;
          if (!sm || seen.has(sm)) continue;
          seen.add(sm);
          if (sm.emissive && sm.emissiveIntensity > 0.2) glows.push({ mat: sm, base: sm.emissiveIntensity });
        }
      });
      this.veinMats.set(th, glows);
    }

    // 矿脉下的发光环 + 暗色基座
    const baseDiscMat = new MeshStandardMaterial({ color: 0x14141d, roughness: 0.85, metalness: 0.2 });
    this.disposables.push(baseDiscMat);
    const baseDisc = new Mesh(new CircleGeometry(1.75, 40), baseDiscMat);
    baseDisc.rotation.x = -Math.PI / 2;
    baseDisc.position.set(VEIN_POS[0], 0.03, VEIN_POS[2]);
    this.world.add(baseDisc);
    this.decalMat = new MeshBasicMaterial({ color: 0x58e6ff, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
    this.disposables.push(this.decalMat);
    this.decalRing = new Mesh(new RingGeometry(1.25, 1.62, 48), this.decalMat);
    this.decalRing.rotation.x = -Math.PI / 2;
    this.decalRing.position.set(VEIN_POS[0], 0.045, VEIN_POS[2]);
    this.world.add(this.decalRing);

    // ---- 主题地标 ----
    const showLandmark = (th: MineTheme, ids: string[], pos: [number, number, number], scale: number, rotY: number) => {
      const g = new Group();
      g.name = `landmark-${th}`;
      g.position.set(pos[0], pos[1], pos[2]);
      g.rotation.y = rotY;
      for (const id of ids) {
        const m = clone(id);
        if (!m) continue;
        if (id === 'stalagmite' || id === 'rock-b' || id === 'gold-pile') {
          const sub = clone(id);
          m.scale.setScalar(1);
          if (sub) {
            sub.scale.setScalar(0.72);
            sub.position.set(1.15, 0, 0.35);
            sub.rotation.y = 1.3;
            g.add(sub);
          }
        }
        m.scale.setScalar(scale);
        m.traverse((o) => { if ((o as Mesh).isMesh) o.castShadow = true; });
        g.add(m);
      }
      g.visible = th === this.theme;
      this.world.add(g);
      this.landmarks.set(th, g);
    };
    showLandmark('crystal', ['crystal-cluster'], [-2.1, 0, -2.0], 1.12, 0.5);
    showLandmark('gold', ['gold-pile'], [-1.75, 0, -1.6], 1.15, 0.4);
    showLandmark('lava', ['stalagmite'], [-1.95, 0, -1.9], 1.3, 0.3);

    // ---- 矿轨 + 矿车 ----
    const track = new Group();
    track.name = 'mine-track';
    track.position.set(TRACK_X, 0.01, 0);
    track.rotation.y = 0.05;
    for (const z of [1.9, -1.1, -4.1]) {
      const seg = clone('rail-segment');
      if (!seg) continue;
      seg.position.set(0, 0, z);
      seg.traverse((o) => { if ((o as Mesh).isMesh) o.receiveShadow = true; });
      track.add(seg);
    }
    const stop = clone('track-stop');
    if (stop) {
      stop.position.set(-0.15, 0, 3.42);
      stop.rotation.y = Math.PI + 0.04;
      stop.scale.setScalar(0.86);
      track.add(stop);
    }
    this.world.add(track);

    this.cart = clone('mine-cart');
    if (this.cart) {
      this.cart.name = 'mine-cart-instance';
      this.cart.scale.setScalar(0.92);
      this.cart.rotation.y = 0.05;
      this.world.add(this.cart);
      for (const n of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) {
        const w = this.cart.getObjectByName(n);
        if (w) this.cartWheels.push(w);
      }
    }

    // ---- 矿工（右臂挥镐）----
    this.miner = clone('miner');
    if (this.miner) {
      this.miner.name = 'miner-instance';
      this.miner.position.set(2.18, 0, 0.62);
      this.miner.rotation.y = -0.62;
      this.miner.scale.setScalar(1.16);
      this.miner.traverse((o) => { if ((o as Mesh).isMesh) o.castShadow = true; });
      this.world.add(this.miner);
    }
    this.minerArmR = this.miner?.getObjectByName('Arm_R') ?? null;

    // ---- 布景 ----
    const place = (
      id: string,
      pos: [number, number, number],
      scale: number,
      rotY = 0,
      extra?: { rotX?: number; rotZ?: number; cast?: boolean },
    ): Group | null => {
      const g = clone(id);
      if (!g) return null;
      g.position.set(pos[0], pos[1], pos[2]);
      g.rotation.set(extra?.rotX ?? 0, rotY, extra?.rotZ ?? 0);
      g.scale.setScalar(scale);
      if (extra?.cast !== false) g.traverse((o) => { if ((o as Mesh).isMesh) o.castShadow = true; });
      this.world.add(g);
      return g;
    };
    place('support-frame', [-3.85, 0, -2.6], 1.2, 0.28);
    place('lift', [3.65, 0, -2.9], 0.9, -0.52);
    place('cave-post', [-0.95, 0, -2.05], 1.05, 0.15);
    const crate = place('crate', [-1.18, 0, 1.92], 0.82, 0.42);
    place('lantern', [-1.18, crate ? 0.8 : 0, 1.92], 0.85, 0.5, { cast: false });
    place('lantern', [1.85, 0, 1.85], 0.9, -0.4, { cast: false });
    place('barrel', [-3.25, 0, 1.25], 0.86, 0.2);
    place('barrel', [-3.95, 0, 0.72], 0.74, 0.9);
    place('ladder', [2.85, 0, -2.2], 1.05, -0.35, { rotX: 0.16 });
    place('signpost', [3.15, 0, 1.62], 0.88, -0.3);
    place('rock-a', [2.95, 0, 0.95], 0.62, 0.8);
    place('rock-b', [-4.35, 0, 0.35], 0.8, 0.2);
    place('stalagmite', [4.5, 0, -1.3], 1.15, 0.4);
    place('stalagmite', [-4.7, 0, -1.7], 1.0, 1.7);
    place('torch', [-3.35, 0, -1.15], 0.9, 0.5, { cast: false });
    place('pickaxe', [-0.62, 0.66, 1.62], 0.9, 0.5, { rotX: -0.35, rotZ: 0.25 });

    // 收集火焰对象用于跳动
    this.world.traverse((o) => {
      if (o.name.startsWith('Flame') || o.name === 'Ember') this.flames.push(o);
    });

    // ---- 灯光 ----
    this.veinLight = new PointLight(0x58e6ff, 8, 13, 2);
    this.veinLight.position.set(VEIN_POS[0], 1.6, VEIN_POS[2] + 0.4);
    this.world.add(this.veinLight);
    this.warmLight = new PointLight(0xffb45e, 2.4, 9, 2);
    this.warmLight.position.set(-0.9, 1.5, 1.6);
    this.world.add(this.warmLight);

    // ---- 粒子层 ----
    this.fx = new FxLayer3D(360);
    this.fx.points.name = 'idle-mine-fx';
    this.world.add(this.fx.points);

    // ---- 雾与背景 ----
    this.applyAtmosphere(LOOKS[this.theme], 1);
    this.applyRig();
    this.ready = true;
  }

  isReady(): boolean {
    return this.ready;
  }

  currentTheme(): MineTheme {
    return this.theme;
  }

  setReducedMotion(v: boolean): void {
    this.reducedMotion = v;
  }

  private applyRig(): void {
    const aspect = this.width / Math.max(1, this.height);
    let distance: number;
    let fov: number;
    let pitch: number;
    let yaw: number;
    let target: [number, number, number];
    if (aspect < 0.72) {
      distance = 12.9;
      fov = 52;
      pitch = 0.36;
      yaw = 0.22;
      target = [0.2, 1.55, 0.1];
    } else if (aspect < 1.15) {
      distance = 11.6;
      fov = 46;
      pitch = 0.38;
      yaw = 0.34;
      target = [0.1, 1.35, 0.2];
    } else {
      distance = 11.2;
      fov = 40;
      pitch = 0.4;
      yaw = 0.42;
      target = [0.0, 1.25, 0.15];
    }
    const damp = this.reducedMotion ? 0 : 3.2;
    this.stage.setRig({ kind: 'orbit', distance, pitch, yaw, fov, damping: damp });
    this._target = target;
  }

  private _target: [number, number, number] = [0.1, 1.35, 0.2];

  onResize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.applyRig();
  }

  private async loadTexture(url: string, srgb = true): Promise<Texture | null> {
    const key = url;
    const cached = this.textures.get(key);
    if (cached) return cached;
    try {
      const tex = await new TextureLoader().loadAsync(assetUrl(url));
      tex.wrapS = RepeatWrapping;
      tex.wrapT = RepeatWrapping;
      tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      if (srgb) tex.colorSpace = 'srgb';
      tex.needsUpdate = true;
      this.textures.set(key, tex);
      return tex;
    } catch {
      return null;
    }
  }

  /** 切换主题贴图（洞窟壁画 / 岩壁基色 + 法线）。 */
  async preloadTheme(theme: MineTheme): Promise<void> {
    await Promise.all([
      this.loadTexture(caveTextureUrl(theme)),
      this.loadTexture(wallTextureUrl(theme)),
      this.loadTexture(wallNormalUrl(theme), false),
    ]);
  }

  async setTheme(theme: MineTheme, instant = false): Promise<void> {
    if (this.themeApplied && theme === this.theme && this.curLook === LOOKS[theme]) return;
    const prev = this.theme;
    this.theme = theme;
    this.themeApplied = true;
    await this.preloadTheme(theme);
    const cave = this.textures.get(caveTextureUrl(theme)) ?? null;
    const wall = this.textures.get(wallTextureUrl(theme)) ?? null;
    const normal = this.textures.get(wallNormalUrl(theme)) ?? null;
    const look = LOOKS[theme];
    this.backdropMat.map = cave;
    this.backdropMat.color.setHex(look.backdropTint);
    this.backdropMat.needsUpdate = true;
    this.floorMat.map = wall;
    this.floorMat.normalMap = normal;
    this.floorMat.color.setHex(look.floorTint);
    if (wall) {
      wall.repeat.set(4, 3);
      wall.needsUpdate = true;
    }
    if (normal) {
      normal.repeat.set(4, 3);
      normal.needsUpdate = true;
    }
    this.floorMat.normalScale?.set(0.95, 0.95);
    this.floorMat.needsUpdate = true;

    for (const [th, g] of this.veinGroups) g.visible = th === theme;
    for (const [th, g] of this.landmarks) g.visible = th === theme;
    this.decalMat.color.setHex(look.accent);
    this.veinLight.color.setHex(look.accent);
    if (instant || prev === theme) {
      this.curLook = look;
      this.prevLook = look;
      this.themeMix = 1;
      this.applyAtmosphere(look, 1);
    } else {
      this.prevLook = this.curLook;
      this.curLook = look;
      this.themeMix = 0;
    }
  }

  private applyAtmosphere(look: ThemeLook, t: number): void {
    const lerpHex = (a: number, b: number): number => {
      const ca = new Color(a);
      const cb = new Color(b);
      return ca.lerp(cb, t).getHex();
    };
    const from = this.prevLook;
    const to = look;
    const bloom = {
      strength: from.bloom.strength + (to.bloom.strength - from.bloom.strength) * t,
      radius: from.bloom.radius + (to.bloom.radius - from.bloom.radius) * t,
      threshold: from.bloom.threshold + (to.bloom.threshold - from.bloom.threshold) * t,
    };
    this.stage.setAtmosphere({
      background: lerpHex(from.bg, to.bg),
      fogColor: lerpHex(from.fog, to.fog),
      fogDensity: from.fogDensity + (to.fogDensity - from.fogDensity) * t,
      exposure: from.exposure + (to.exposure - from.exposure) * t,
      hemi: {
        sky: lerpHex(from.hemiSky, to.hemiSky),
        ground: lerpHex(from.hemiGround, to.hemiGround),
        intensity: from.hemiInt + (to.hemiInt - from.hemiInt) * t,
      },
      key: {
        color: lerpHex(from.keyColor, to.keyColor),
        intensity: from.keyInt + (to.keyInt - from.keyInt) * t,
        position: to.keyPos,
      },
      rim: {
        color: lerpHex(from.rimColor, to.rimColor),
        intensity: from.rimInt + (to.rimInt - from.rimInt) * t,
        position: to.rimPos,
      },
      bloom,
    });
    this.decalMat.color.setHex(lerpHex(from.accent, to.accent));
    this.veinLight.color.setHex(lerpHex(from.accent, to.accent));
  }

  /** 点击反馈：矿脉回弹 + 主题色粒子 + 朝向镜头的小火花。 */
  tapBurst(crit: boolean): void {
    this.tapPulse = Math.min(1.5, this.tapPulse + (crit ? 1.25 : 0.75));
    if (this.reducedMotion) return;
    const look = this.curLook;
    const wx = VEIN_POS[0];
    const wz = VEIN_POS[2];
    this.fx.emit({
      position: [wx, 1.0, wz],
      count: crit ? 26 : 12,
      color: look.accent,
      speed: crit ? 4.2 : 2.6,
      spread: 0.9,
      lifeMs: crit ? 620 : 460,
      gravity: -5.2,
      size: crit ? 0.22 : 0.16,
    });
    if (crit) {
      this.fx.emit({
        position: [wx, 1.15, wz],
        count: 10,
        color: look.accentHex === '#ffc23d' ? 0xfff2c2 : 0xffe08a,
        speed: 5.4,
        spread: 1,
        lifeMs: 540,
        gravity: -3.6,
        size: 0.24,
      });
    }
  }

  minerStrike(): void {
    this.strike = 1;
  }

  /** 把矿脉世界坐标投影为屏幕像素（供飘字定位）。 */
  projectVein(): { x: number; y: number; visible: boolean } {
    const p = this.stage.projectToView(this.veinWorld.x, this.veinWorld.y, this.veinWorld.z);
    return { x: p.x, y: p.y, visible: p.visible };
  }

  update(dt: number, state: SceneState, view: SceneView, time: number): void {
    this.time = time;
    this.view = view;
    this.depth = state.depth;
    this.layerPct = state.layerPct;
    const k = Math.min(1, dt * 4.5);
    this.tapPulse = Math.max(0, this.tapPulse - dt * 3.6);
    this.strike = Math.max(0, this.strike - dt * 3.2);

    // 主题过渡
    if (this.themeMix < 1) {
      this.themeMix = Math.min(1, this.themeMix + dt * 1.8);
      this.applyAtmosphere(this.curLook, this.themeMix);
      this.callbacks.onThemeProgress?.(this.themeMix);
    }

    // 矿脉回弹 + 发光脉冲
    const pulse = this.tapPulse + 0.08 * Math.sin(time * 2.1);
    const s = 1 + pulse * 0.07;
    this.veinRoot.scale.set(s, 1 + pulse * 0.09, s);
    this.veinRoot.rotation.y = Math.sin(time * 0.35) * 0.05 + (this.view === 'menu' ? time * 0.08 * (this.reducedMotion ? 0 : 1) : 0);
    const glows = this.veinMats.get(this.theme) ?? [];
    const glowMul = 1 + this.tapPulse * 0.45 + 0.07 * Math.sin(time * 2.6);
    for (const g of glows) g.mat.emissiveIntensity = g.base * glowMul;
    this.veinLight.intensity = this.curLook.veinLight * (1 + this.tapPulse * 0.5) * (0.92 + 0.08 * Math.sin(time * 3.1));
    this.warmLight.intensity = 2.4 * (0.86 + 0.1 * Math.sin(time * 7.3) + 0.06 * Math.sin(time * 11.7));
    const ringS = 1 + this.tapPulse * 0.22 + 0.02 * Math.sin(time * 2.2);
    this.decalRing.scale.set(ringS, ringS, 1);
    this.decalMat.opacity = 0.14 + this.tapPulse * 0.24 + 0.03 * Math.sin(time * 2.4);

    // 矿车循环
    if (this.cart) {
      const speed = this.view === 'menu' ? 0.9 : 1.25 + Math.min(0.6, this.depth * 0.02);
      this.cartT = (this.cartT + dt * speed) % CART_PATH_LEN;
      const z = CART_PATH_START + this.cartT;
      const fadeIn = Math.min(1, this.cartT / 0.8);
      const fadeOut = Math.min(1, (CART_PATH_LEN - this.cartT) / 0.8);
      const vis = Math.max(0, Math.min(fadeIn, fadeOut));
      this.cart.position.set(TRACK_X + 0.03, 0.03 + Math.sin(this.cartT * 3.0) * 0.015, z);
      this.cart.visible = vis > 0.08;
      this.cart.scale.setScalar(0.92 * (0.6 + 0.4 * vis));
      for (const w of this.cartWheels) w.rotation.x -= dt * speed * 2.6;
    }

    // 矿工挥镐
    if (this.minerArmR) {
      const idle = Math.sin(time * 2.2) * 0.08 - 0.12;
      const swing = this.strike > 0 ? Math.sin((1 - this.strike) * Math.PI) * 1.35 : 0;
      this.minerArmR.rotation.x = idle - swing * 0.9;
      this.minerArmR.rotation.z = -swing * 0.15;
    }
    if (this.miner) {
      this.miner.position.y = Math.sin(time * 2.2) * 0.012;
    }

    // 火把 / 灯柱火焰微跳
    if (!this.reducedMotion) {
      for (let i = 0; i < this.flames.length; i += 1) {
        const f = this.flames[i]!;
        const base = f.userData.baseScale ?? (f.userData.baseScale = f.scale.clone());
        const k2 = 1 + Math.sin(time * 9 + i * 1.7) * 0.07 + Math.sin(time * 13.7 + i) * 0.04;
        f.scale.set(base.x * k2, base.y * (1 + (k2 - 1) * 1.6), base.z * k2);
      }
    }

    // 环境浮尘粒子（Ultra / High 才发，低频）
    const quality = this.stage.quality;
    if (!this.reducedMotion && quality !== 'smooth') {
      this.dustAcc += dt;
      const interval = quality === 'ultra' ? 0.28 : 0.5;
      if (this.dustAcc >= interval) {
        this.dustAcc = 0;
        const a = (time * 1.37) % (Math.PI * 2);
        this.fx.emit({
          position: [-2.8 + Math.cos(a) * 4.2, 0.2, -1.6 + Math.sin(a * 1.7) * 2.4],
          count: 1,
          color: this.curLook.accent,
          speed: 0.22,
          spread: 0.6,
          lifeMs: 4200,
          gravity: 0.12,
          size: 0.07,
        });
      }
    }
    this.fx.update(dt * 1000);

    // 相机机位（菜单慢速摆动；游玩固定）
    const aspect = this.width / Math.max(1, this.height);
    const menuSway = this.view === 'menu' && !this.reducedMotion ? Math.sin(time * 0.24) * 0.085 : 0;
    const baseYaw = aspect < 0.72 ? 0.22 : aspect < 1.15 ? 0.32 : 0.42;
    const rig = this.stage.currentRig;
    this.stage.updateCamera(
      {
        position: [this._target[0], this._target[1], this._target[2]],
        yaw: baseYaw + menuSway,
        pitch: rig.pitch ?? 0.38,
      },
      dt * 1000,
    );
  }

  debugStats(): SceneDebugStats {
    const st = this.stage.getStats();
    const cam = this.stage.camera.position;
    return {
      theme: this.theme,
      calls: st.calls,
      triangles: st.triangles,
      textures: st.textures,
      geometries: st.geometries,
      props: this.world.children.length,
      lights: 2 + 3,
      quality: st.quality,
      dpr: st.dpr,
      postfx: st.postfx,
      cam: [Math.round(cam.x * 100) / 100, Math.round(cam.y * 100) / 100, Math.round(cam.z * 100) / 100],
    };
  }

  debugWorld(): Record<string, unknown> {
    const p = this.projectVein();
    return {
      theme: this.theme,
      view: this.view,
      veinGroups: [...this.veinGroups.keys()],
      visibleVeins: [...this.veinGroups.entries()].filter(([, g]) => g.visible).map(([k]) => k),
      models: this.world.children.map((c) => c.name).filter(Boolean),
      veinProjected: { x: Math.round(p.x), y: Math.round(p.y), visible: p.visible },
      cart: this.cart ? { x: this.cart.position.x, z: this.cart.position.z, visible: this.cart.visible } : null,
      miner: this.miner ? { x: this.miner.position.x, z: this.miner.position.z, hasArm: !!this.minerArmR } : null,
      depth: this.depth,
      layerPct: this.layerPct,
    };
  }

  dispose(): void {
    try {
      this.stage.scene.remove(this.world);
    } catch {
      /* ignore */
    }
    this.fx.dispose();
    for (const t of this.textures.values()) {
      try {
        t.dispose();
      } catch {
        /* ignore */
      }
    }
    this.textures.clear();
    for (const m of this.disposables) {
      try {
        m.dispose();
      } catch {
        /* ignore */
      }
    }
    void modelUrl;
  }
}