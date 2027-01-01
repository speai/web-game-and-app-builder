// 方块转面（cube-turn）3D 场景层：主题展台（金 / 木 / 水晶）+ 26 个倒角方块 + 54 张贴纸 + 转层动画 + 提示光环 + 粒子。
// 只依赖 @games3d/render（three 由 render 依赖提供）；玩法状态全部来自 @games3d/kernel-cube-turn。

import {
  Color,
  DataTexture,
  Group,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PointsMaterial,
  Quaternion,
  Raycaster,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  TextureLoader,
  UnsignedByteType,
  Vector2,
  Vector3,
  type Object3D,
  type Texture,
} from 'three';
import {
  CameraShake,
  FxLayer3D,
  createSkyDome,
  isNarrowAspect,
  type LoadedGlb,
  type SkyColors,
  type SkyDome,
  type Stage3D,
} from '@games3d/render';
import {
  COLOR_OF_FACE,
  CUBE_COLORS,
  FACE_AXIS,
  mat3Apply,
  parseMove,
  type CubeCubie,
  type CubeFace,
  type CubeMove,
  type CubeTurnState,
} from '@games3d/kernel-cube-turn';
import type { CubeThemeId } from './options.js';

type Obj = LoadedGlb['scene'];

export interface CubeTurnAssets {
  cubie: LoadedGlb;
  sticker: LoadedGlb;
  plinths: [LoadedGlb, LoadedGlb, LoadedGlb];
  ornaments: { gold: LoadedGlb; wood: LoadedGlb; crystalA: LoadedGlb; crystalB: LoadedGlb };
  ring: LoadedGlb;
  /** 贴纸底纹贴图 URL：由 main.ts 走 fetch（单文件导出时命中内联 fetch shim）后转 blob URL 传入 */
  stickerUrl: string;
  /** 贴纸法线贴图 URL（0.15.0 画质攻坚：512² 切线空间微起伏，可选） */
  stickerNormalUrl?: string;
}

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
  accent: number;
  glow: number;
  sky: SkyColors;
}

/** 三主题光照量纲（与 art-bible.md 一致）。 */
export const CUBE_THEME_LOOKS: Record<CubeThemeId, ThemeLook> = {
  gold: {
    bg: 0x14122e,
    fog: 0x1c1940,
    fogDensity: 0.016,
    key: 0xffe2a8,
    keyIntensity: 2.6,
    keyPos: [-5, 12, 8],
    rim: 0xffa24e,
    rimIntensity: 0.9,
    rimPos: [8, 6, -6],
    hemiSky: 0x9a8cff,
    hemiGround: 0x2c1e12,
    hemiIntensity: 0.55,
    envIntensity: 0.55,
    exposure: 1.04,
    bloomStrength: 0.24,
    accent: 0xffd070,
    glow: 0xffc55a,
    sky: { top: 0x080a24, horizon: 0x3c2c78, bottom: 0x141032, sun: 0xffdc94, sunDir: [0.32, 0.46, -0.82], stars: 0.7, clouds: 0.38, cloudColor: 0x8a74d8 },
  },
  wood: {
    bg: 0x151226,
    fog: 0x221a2e,
    fogDensity: 0.016,
    key: 0xffd9a0,
    keyIntensity: 2.45,
    keyPos: [6, 12, 8],
    rim: 0xff9a5c,
    rimIntensity: 0.82,
    rimPos: [-8, 6, -6],
    hemiSky: 0xb59cff,
    hemiGround: 0x2c1c10,
    hemiIntensity: 0.55,
    envIntensity: 0.5,
    exposure: 1.03,
    bloomStrength: 0.2,
    accent: 0xffb066,
    glow: 0xffa25a,
    sky: { top: 0x0b0b22, horizon: 0x4a2f5e, bottom: 0x18112a, sun: 0xffd7a0, sunDir: [-0.3, 0.44, -0.84], stars: 0.55, clouds: 0.42, cloudColor: 0xffa678 },
  },
  crystal: {
    bg: 0x0c1430,
    fog: 0x132246,
    fogDensity: 0.016,
    key: 0xd6f2ff,
    keyIntensity: 2.05,
    keyPos: [-5, 12, 8],
    rim: 0x5f9cff,
    rimIntensity: 0.95,
    rimPos: [8, 6, -6],
    hemiSky: 0x8fc4ff,
    hemiGround: 0x10203c,
    hemiIntensity: 0.42,
    envIntensity: 0.46,
    exposure: 0.98,
    bloomStrength: 0.2,
    accent: 0x8fd8ff,
    glow: 0x7fd0ff,
    sky: { top: 0x050b22, horizon: 0x22408a, bottom: 0x0b1430, sun: 0xd6f0ff, sunDir: [0.3, 0.48, -0.82], stars: 0.72, clouds: 0.44, cloudColor: 0x9ec8ff },
  },
};

const THEME_ORDER: readonly CubeThemeId[] = ['gold', 'wood', 'crystal'];
const PI = Math.PI;
const PITCH = 1.0;
const CUBE_Y = 2.56;
const CUBE_Y0: [number, number, number] = [0, CUBE_Y, 0];
const STICKER_OFF = 0.487;
const FACE_TURN_MS = 170;
const SCRAMBLE_TURN_MS = 104;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
const wrapPi = (a: number): number => {
  let x = a;
  while (x > PI) x -= PI * 2;
  while (x < -PI) x += PI * 2;
  return x;
};

/** 面名 → 单位外法线。 */
export function faceNormal(face: CubeFace): [number, number, number] {
  const { axis, sign } = FACE_AXIS[face];
  const n: [number, number, number] = [0, 0, 0];
  n[axis] = sign;
  return n;
}

/** 方块原始位置 → 它外露的 1–3 个贴纸面。 */
export function homeFaces(home: readonly [number, number, number]): CubeFace[] {
  const out: CubeFace[] = [];
  if (home[0] === 1) out.push('R');
  if (home[0] === -1) out.push('L');
  if (home[1] === 1) out.push('U');
  if (home[1] === -1) out.push('D');
  if (home[2] === 1) out.push('F');
  if (home[2] === -1) out.push('B');
  return out;
}

function quatFacing(n: readonly [number, number, number]): Quaternion {
  return new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(n[0], n[1], n[2]));
}
function quatFromRot(rot: readonly number[]): Quaternion {
  const m = new Matrix4().set(rot[0] ?? 1, rot[1] ?? 0, rot[2] ?? 0, 0, rot[3] ?? 0, rot[4] ?? 1, rot[5] ?? 0, 0, rot[6] ?? 0, rot[7] ?? 0, rot[8] ?? 1, 0, 0, 0, 0, 1);
  return new Quaternion().setFromRotationMatrix(m);
}
function vecFacing(n: readonly [number, number, number]): Vector3 {
  return new Vector3(n[0], n[1], n[2]);
}

interface PendingAnim {
  move: CubeMove;
  before: CubeCubie[];
  after: CubeCubie[];
  dur: number;
}

interface LiveAnim {
  axis: 0 | 1 | 2;
  angle: number;
  pivot: Group;
  cubies: Group[];
  t: number;
  dur: number;
  after: CubeCubie[];
}

interface StickerRef {
  mesh: Mesh;
  cubieId: number;
  home: [number, number, number];
  homeFace: CubeFace;
}

export interface CubeSceneInfo {
  theme: CubeThemeId;
  calls: number;
  triangles: number;
  narrow: boolean;
  fov: number;
  elevationDeg: number;
  azDeg: number;
  distance: number;
  zoom: number;
  cubies: number;
  stickers: number;
  animating: boolean;
  hintFace: CubeFace | null;
  menu: boolean;
  insets: { top: number; right: number; bottom: number; left: number };
  viewW: number;
  viewH: number;
}

/** 主界面 DOM 实测让位（px，相对视口左上角）：HUD 底边 / Dock 顶边 / 主菜单主体左缘 / 菜单标题底边 / 菜单首张卡片顶边。0 表示未测量（用内置回退值）。 */
export interface SceneChrome {
  hudBottom: number;
  dockTop: number;
  menuLeft: number;
  menuHeroBottom: number;
  menuCardsTop: number;
}

export class CubeTurnScene {
  private readonly stage: Stage3D;
  private readonly sky: SkyDome;
  private readonly fx: FxLayer3D;
  private readonly shake = new CameraShake();
  private readonly plinthNodes: Obj[];
  private readonly ornamentNodes: Record<CubeThemeId, Obj[]>;
  private readonly cubeRoot: Group;
  private readonly cubieGroups = new Map<number, Group>();
  private readonly stickerRefs: StickerRef[] = [];
  private readonly stickerMeshes: Mesh[] = [];
  private readonly cubieMat: MeshPhysicalMaterial;
  private readonly stickerMats: MeshStandardMaterial[];
  private readonly ring: Obj;
  private readonly raycaster = new Raycaster();

  private theme: CubeThemeId = 'gold';
  private themeSet = false;
  private menuMode = false;
  private qualityKey = '';
  private disposed = false;
  private clockMs = 0;
  private dustTimer = 0;

  private viewW = 390;
  private viewH = 844;
  private aspect = 0.462;
  private narrow = true;
  private insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private chrome: SceneChrome = { hudBottom: 0, dockTop: 0, menuLeft: 0, menuHeroBottom: 0, menuCardsTop: 0 };
  private band = { x0: 10, x1: 380, y0: 100, y1: 400 };
  private fov = 30;
  private fitDistance = 14;
  private viewOx = 0;
  private viewOy = 0;
  private az = 0.68;
  private el = 0.5;
  private zoom = 1;

  private queue: PendingAnim[] = [];
  private anim: LiveAnim | null = null;
  private hint: { face: CubeFace; prime: boolean; until: number } | null = null;
  private celebrateT = -1;
  private burstTimer = 0;

  constructor(stage: Stage3D, assets: CubeTurnAssets) {
    this.stage = stage;
    this.fx = new FxLayer3D(360);
    const sprite = new Uint8Array(32 * 32 * 4);
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        const dx = ((x + 0.5) / 32) * 2 - 1;
        const dy = ((y + 0.5) / 32) * 2 - 1;
        const r = Math.min(1, Math.hypot(dx, dy));
        const t = 1 - r;
        const a = Math.round(t * t * (3 - 2 * t) * 235);
        const o = (y * 32 + x) * 4;
        sprite[o] = 255;
        sprite[o + 1] = 255;
        sprite[o + 2] = 255;
        sprite[o + 3] = a;
      }
    }
    const spriteTex = new DataTexture(sprite, 32, 32, RGBAFormat, UnsignedByteType);
    spriteTex.magFilter = LinearFilter;
    spriteTex.minFilter = LinearFilter;
    spriteTex.needsUpdate = true;
    stage.trackTexture(spriteTex);
    (this.fx.points.material as PointsMaterial).map = spriteTex;
    (this.fx.points.material as PointsMaterial).needsUpdate = true;
    this.sky = createSkyDome(CUBE_THEME_LOOKS.gold.sky);
    stage.track(this.sky.mesh);
    stage.scene.add(this.sky.mesh);
    stage.scene.add(this.fx.points);
    stage.track(this.fx.points);

    // 三座主题展台（同一位置，按主题切可见性）
    this.plinthNodes = assets.plinths.map((p, i) => {
      const node = p.scene;
      node.visible = i === 0;
      stage.track(node);
      stage.scene.add(node);
      return node;
    });

    // 主题角饰：金=小王冠、木=小树苗、水晶=水晶簇（前 + 后）
    const crown = assets.ornaments.gold.scene;
    crown.position.set(0, 0.535, 1.86);
    crown.scale.setScalar(0.92);
    const sprout = assets.ornaments.wood.scene;
    sprout.position.set(0, 0.56, 1.86);
    sprout.scale.setScalar(0.82);
    const crystalA = assets.ornaments.crystalA.scene;
    crystalA.position.set(0, 0.54, 1.86);
    crystalA.scale.setScalar(0.64);
    const crystalB = assets.ornaments.crystalB.scene;
    crystalB.position.set(0, 0.54, -1.88);
    crystalB.rotation.y = 0.7;
    crystalB.scale.setScalar(0.72);
    this.ornamentNodes = { gold: [crown], wood: [sprout], crystal: [crystalA, crystalB] };
    for (const nodes of Object.values(this.ornamentNodes)) {
      for (const n of nodes) {
        n.visible = false;
        stage.track(n);
        stage.scene.add(n);
      }
    }

    // 方块材质（随主题改参数） + 贴纸材质（六色共享，乘白模斜纹贴图）
    this.cubieMat = new MeshPhysicalMaterial({ color: 0xf0c05a, metalness: 0.92, roughness: 0.24, clearcoat: 0.25, clearcoatRoughness: 0.2, emissive: 0x2a1a00, emissiveIntensity: 0.25, envMapIntensity: 1.15 });
    const stickerTex = new TextureLoader().load(assets.stickerUrl || './assets/textures/tex-cube-sticker.jpg');
    stickerTex.colorSpace = SRGBColorSpace;
    stickerTex.wrapS = stickerTex.wrapT = RepeatWrapping;
    let stickerNormal: Texture | null = null;
    if (assets.stickerNormalUrl) {
      stickerNormal = new TextureLoader().load(assets.stickerNormalUrl);
      stickerNormal.wrapS = stickerNormal.wrapT = RepeatWrapping;
      // 法线贴图是线性数据（默认 NoColorSpace），只需微表面细节倍率略收一点，避免压过贴纸主色
      stickerNormal.anisotropy = 4;
    }
    this.stickerMats = CUBE_COLORS.map(
      (hex, i) =>
        new MeshStandardMaterial({
          map: stickerTex,
          normalMap: stickerNormal ?? undefined,
          normalScale: stickerNormal ? new Vector2(0.85, 0.85) : undefined,
          color: new Color(hex),
          roughness: 0.42,
          metalness: 0.06,
          emissive: new Color(hex),
          emissiveIntensity: 0.12,
          envMapIntensity: 0.85,
          name: `StickerMat${i}`,
        }),
    );

    this.cubeRoot = new Group();
    this.cubeRoot.name = 'CubeRoot';
    this.cubeRoot.position.set(0, CUBE_Y, 0);
    stage.track(this.cubeRoot);
    stage.scene.add(this.cubeRoot);

    // 26 个方块：与内核 createCubeState 的枚举顺序与 id 完全一致——x 最慢、z 最快，中心块 (0,0,0) 跳过且不占 id
    // （所以 (0,0,1) 的 F 面中心块在内核里是 id=13；不能直接用 (x+1)·9+(y+1)·3+(z+1) 公式）
    let id = 0;
    for (let hx = -1; hx <= 1; hx += 1) {
      for (let hy = -1; hy <= 1; hy += 1) {
        for (let hz = -1; hz <= 1; hz += 1) {
          if (hx === 0 && hy === 0 && hz === 0) continue;
          const home: [number, number, number] = [hx, hy, hz];
      const group = new Group();
      group.name = `Cubie${id}`;
      const body = assets.cubie.scene.clone(true) as Obj;
      body.traverse((o: Object3D) => {
        const m = o as Mesh;
        if (m.isMesh) {
          m.material = this.cubieMat;
          m.castShadow = false;
        }
      });
      group.add(body);
      for (const face of homeFaces(home)) {
        const n = faceNormal(face);
        const sObj = assets.sticker.scene.clone(true) as Obj;
        let sMesh: Mesh | null = null;
        sObj.traverse((o: Object3D) => {
          const m = o as Mesh;
          if (m.isMesh && !sMesh) {
            m.material = this.stickerMats[COLOR_OF_FACE[face]]!;
            sMesh = m;
          }
        });
        sObj.position.copy(vecFacing(n).multiplyScalar(STICKER_OFF));
        sObj.quaternion.copy(quatFacing(n));
        group.add(sObj);
        if (sMesh) {
          const mesh = sMesh as Mesh;
          mesh.userData.face = face;
          mesh.userData.home = home;
          mesh.userData.normal = n;
          this.stickerMeshes.push(mesh);
          this.stickerRefs.push({ mesh, cubieId: id, home, homeFace: face });
        }
      }
      group.position.set(hx * PITCH, hy * PITCH, hz * PITCH);
      this.cubeRoot.add(group);
      this.cubieGroups.set(id, group);
      id += 1;
        }
      }
    }

    // 提示光环（贴在提示面上脉冲 + 按方向旋转）
    this.ring = assets.ring.scene.clone(true) as Obj;
    this.ring.visible = false;
    this.ring.position.set(0, 0, 0);
    this.cubeRoot.add(this.ring);

    this.setTheme('gold');
    this.setViewport(390, 844, false);
    this.applyQuality();
  }

  onQualityChanged(): void {
    this.applyQuality();
  }

  private applyQuality(): void {
    const q = this.stage.qualityPreset.key;
    if (q === this.qualityKey) return;
    this.qualityKey = q;
    this.fx.setMaxParticles(q === 'ultra' ? 360 : q === 'high' ? 240 : 120);
  }

  setTheme(theme: CubeThemeId): void {
    const idx = Math.max(0, THEME_ORDER.indexOf(theme));
    const id = THEME_ORDER[idx] ?? 'gold';
    if (this.themeSet && this.theme === id) return;
    this.themeSet = true;
    this.theme = id;
    this.plinthNodes.forEach((n, i) => {
      n.visible = i === idx;
    });
    for (const [key, nodes] of Object.entries(this.ornamentNodes)) {
      for (const n of nodes) n.visible = key === id;
    }
    const look = CUBE_THEME_LOOKS[id];
    if (id === 'gold') {
      this.cubieMat.color.set(0xf0c05a);
      this.cubieMat.metalness = 0.92;
      this.cubieMat.roughness = 0.24;
      this.cubieMat.clearcoat = 0.25;
      this.cubieMat.clearcoatRoughness = 0.2;
      this.cubieMat.emissive.set(0x2a1a00);
      this.cubieMat.emissiveIntensity = 0.22;
      this.cubieMat.envMapIntensity = 1.2;
    } else if (id === 'wood') {
      this.cubieMat.color.set(0xc08a56);
      this.cubieMat.metalness = 0.0;
      this.cubieMat.roughness = 0.5;
      this.cubieMat.clearcoat = 0.55;
      this.cubieMat.clearcoatRoughness = 0.32;
      this.cubieMat.emissive.set(0x1c0e05);
      this.cubieMat.emissiveIntensity = 0.12;
      this.cubieMat.envMapIntensity = 0.9;
    } else {
      this.cubieMat.color.set(0x7db4e6);
      this.cubieMat.metalness = 0.22;
      this.cubieMat.roughness = 0.17;
      this.cubieMat.clearcoat = 0.7;
      this.cubieMat.clearcoatRoughness = 0.08;
      this.cubieMat.emissive.set(0x1f4e86);
      this.cubieMat.emissiveIntensity = 0.22;
      this.cubieMat.envMapIntensity = 0.9;
    }
    this.cubieMat.needsUpdate = true;
    this.sky.setColors(look.sky);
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
  }

  themeId(): CubeThemeId {
    return this.theme;
  }

  setMenuMode(on: boolean): void {
    if (this.menuMode === on) return;
    this.menuMode = on;
    if (!on) {
      // 退出主菜单：复位到玩家可用的缩放区间（主菜单里不动用户 az/el）
      this.zoom = clamp(this.zoom, 0.8, 1.3);
    }
    this.fitView();
    this.applyCamera(0, true);
  }

  /**
   * 视口 / 安全区 / 主界面 DOM 让位 → 重算取景。
   * chrome 各字段为视口 CSS 像素（见 SceneChrome），缺省或 0 时按机型方向回退到内置估值。
   */
  setViewport(
    w: number,
    h: number,
    menu = false,
    insets: { top: number; right: number; bottom: number; left: number } = { top: 0, right: 0, bottom: 0, left: 0 },
    chrome?: Partial<SceneChrome>,
  ): void {
    this.viewW = Math.max(1, w);
    this.viewH = Math.max(1, h);
    this.aspect = this.viewW / this.viewH;
    this.narrow = isNarrowAspect(this.aspect);
    this.menuMode = menu;
    this.insets = insets;
    const portrait = this.viewH >= this.viewW;
    const src = chrome ?? {};
    const num = (v: number | undefined, fb: number, positive = true): number => (typeof v === 'number' && Number.isFinite(v) && (positive ? v > 0 : true) ? v : fb);
    const fbHud = insets.top + (portrait ? 116 : 54);
    const fbDock = this.viewH - insets.bottom - (portrait ? 142 : 62);
    this.chrome = {
      hudBottom: num(src.hudBottom, fbHud),
      dockTop: num(src.dockTop, fbDock) >= this.viewH ? fbDock : num(src.dockTop, fbDock),
      menuLeft: num(src.menuLeft, this.viewW),
      menuHeroBottom: num(src.menuHeroBottom, insets.top + 104),
      menuCardsTop: num(src.menuCardsTop, this.viewH * 0.522),
    };
    this.fitView();
    this.applyCamera(0, true);
  }

  // ------------------------------------------------------------------ 轨道相机（OrbitCam）
  orbitBy(dxPx: number, dyPx: number): void {
    if (this.menuMode) return;
    this.az = wrapPi(this.az - dxPx * 0.0088);
    this.el = clamp(this.el + dyPx * 0.0075, 0.14, 1.22);
    this.fitView(); // 轨道角变化后按新视角重新取景，保证任意角度都不压 HUD / Dock
  }

  zoomBy(factor: number): void {
    if (this.menuMode) return;
    this.zoom = clamp(this.zoom * factor, 0.8, 1.3);
  }

  resetOrbit(): void {
    this.az = 0.68;
    this.el = 0.5;
    this.zoom = 1;
    if (!this.menuMode) this.fitView();
  }

  private effectiveView(): { az: number; el: number } {
    if (this.menuMode) {
      // 主菜单慢摆：az 0.68 ± 0.38（约 ±22°）、el 0.48 ± 0.07。
      // 摆幅上限按「最窄时刻的剪影 ≥ 0.88 × 并集拟合宽」反推（> frameReport 的 0.84 占满门槛），
      // 否则摆到正对镜头时剪影收窄到 0.75，会周期性掉出 vfit 门槛。fitView 的采样范围必须与此一致。
      return { az: 0.68 + Math.sin(this.clockMs * 0.00026) * 0.38, el: 0.48 + Math.sin(this.clockMs * 0.00017) * 0.07 };
    }
    return { az: this.az, el: this.el };
  }

  /** 相机基向量：dir（目标→相机）、forward、right、up。 */
  private camBasis(az: number, el: number): { dir: Vector3; forward: Vector3; right: Vector3; up: Vector3 } {
    const dir = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const forward = dir.clone().multiplyScalar(-1);
    const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize();
    const up = new Vector3().crossVectors(right, forward).normalize();
    return { dir, forward, right, up };
  }

  private framePoints(menu = false): [number, number, number][] {
    const pts: [number, number, number][] = [];
    if (!menu) {
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * PI * 2;
        for (const y of [0.02, 0.56]) pts.push([Math.cos(a) * 2.74, y, Math.sin(a) * 2.74]);
      }
      for (const sx of [-1.53, 1.53]) for (const sy of [-1.53, 1.53]) for (const sz of [-1.53, 1.53]) pts.push([sx, CUBE_Y + sy, sz]);
    } else {
      // 主菜单：只框魔方本体（展台允许被底部卡片半遮，视觉上魔方立在卡片上沿之后）
      for (const sx of [-1.62, 1.62]) for (const sy of [-1.62, 1.62]) for (const sz of [-1.62, 1.62]) pts.push([sx, CUBE_Y + sy, sz]);
    }
    return pts;
  }

/**
   * 取景：把 framePoints 的投影包围盒最大化放入「可用展示带」（像素矩形 band）——
   * 游玩态让开实测的 HUD 底边与 Dock 顶边；主菜单竖屏位于标题与首张卡片之间（允许底座轻压卡片上沿）、
   * 横屏位于菜单主体左侧空白栏；主菜单对相机摆动（az ±0.38 / el ±0.07）取多角度最严。
   * 镜头始终看向魔方中心，用离轴视图偏移（camera.setViewOffset）把画面平移到展示带中心，不改轨道枢轴。
   */
  private fitView(): void {
    const W = this.viewW;
    const H = this.viewH;
    const portrait = H >= W;
    const menu = this.menuMode;
    this.fov = this.narrow ? 30 : 32;
    let band: { x0: number; x1: number; y0: number; y1: number };
    const samples: Array<{ az: number; el: number }> = [];
    if (menu) {
      if (portrait) {
        const y0 = clamp(this.chrome.menuHeroBottom + 8, this.insets.top + 8, H * 0.4);
        const y1 = Math.min(H - this.insets.bottom - 8, Math.max(y0 + 90, this.chrome.menuCardsTop + 18));
        band = { x0: 10, x1: W - 10, y0, y1 };
        // 主菜单相机摆动：az = 0.68 ± 0.38、el = 0.48 ± 0.07（与 effectiveView 一致）
        for (const az of [0.3, 0.49, 0.68, 0.87, 1.06]) for (const el of [0.41, 0.48, 0.55]) samples.push({ az, el });
      } else {
        const x1 = Math.max(150, Math.min(this.chrome.menuLeft - 12, W * 0.36));
        band = { x0: 10, x1, y0: this.insets.top + 8, y1: H - this.insets.bottom - 8 };
        for (let k = -4; k <= 4; k += 1) for (const el of [0.41, 0.48, 0.55]) samples.push({ az: 0.68 + (k / 4) * 0.38, el });
      }
    } else {
      const y0 = this.chrome.hudBottom + 8;
      const y1 = this.chrome.dockTop - 6;
      band = { x0: 10, x1: W - 10, y0: Math.min(y0, H * 0.4), y1: Math.max(y1, H * 0.6) };
      samples.push({ az: this.az, el: this.el });
    }
    // 展示带退化保护（极端高度 / 未测量到 chrome 时仍保留可用窗口）
    if (band.y1 - band.y0 < 64) {
      const c = clamp((band.y0 + band.y1) / 2, 20, H - 20);
      band.y0 = c - 32;
      band.y1 = c + 32;
    }
    if (band.x1 - band.x0 < 80) {
      const c = (band.x0 + band.x1) / 2;
      band.x0 = Math.max(0, c - 40);
      band.x1 = Math.min(W, c + 40);
    }
    // 展示带中心（最终包围盒并集中心应落在这里）
    const cxT = clamp((band.x0 + band.x1) / 2, 0, W);
    const cyT = clamp((band.y0 + band.y1) / 2, 0, H);
    const bw = band.x1 - band.x0;
    const bh = band.y1 - band.y0;
    const pts = this.framePoints(menu);
    // 迭代：拟合窗口（等尺寸）跟随并集包围盒在主点居中坐标系里的自然中心 c0 —— 直到包围盒恰好填满带的一维
    let c0x = W / 2;
    let c0y = H / 2;
    let need = 4;
    for (let iter = 0; iter < 6; iter += 1) {
      const fitBand = { x0: c0x - bw / 2, x1: c0x + bw / 2, y0: c0y - bh / 2, y1: c0y + bh / 2 };
      need = 4;
      for (const s of samples) {
        const d = this.minDistAt(s.az, s.el, pts, fitBand);
        if (d > need) need = d;
      }
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const s of samples) {
        const b = this.centeredBoxAt(s.az, s.el, pts, need);
        if (b.minX < minX) minX = b.minX;
        if (b.maxX > maxX) maxX = b.maxX;
        if (b.minY < minY) minY = b.minY;
        if (b.maxY > maxY) maxY = b.maxY;
      }
      const nx = (minX + maxX) / 2;
      const ny = (minY + maxY) / 2;
      const moved = Math.hypot(nx - c0x, ny - c0y);
      c0x = nx;
      c0y = ny;
      if (moved < 0.4) break;
    }
    this.fitDistance = need;
    // 离轴视图偏移：把主点居中坐标整体平移 (viewOx, viewOy) 像素，使包围盒中心从 c0 落到展示带中心
    this.viewOx = clamp(c0x - cxT, -W * 0.6, W * 0.6);
    this.viewOy = clamp(c0y - cyT, -H * 0.6, H * 0.6);
    this.band = band;
    this.stage.setBaseFov(this.fov);
  }

  /** 主点居中投影下的像素包围盒：相机位于「魔方中心 + dir·d」，返回相对主点的屏幕像素坐标（未加离轴偏移）。 */
  private centeredBoxAt(az: number, el: number, pts: [number, number, number][], d: number): { minX: number; maxX: number; minY: number; maxY: number; visible: boolean } {
    const W = this.viewW;
    const H = this.viewH;
    const { dir, forward, right, up } = this.camBasis(az, el);
    const tanV = Math.tan((this.fov * PI) / 360);
    const cx = CUBE_Y0[0] + dir.x * d;
    const cy = CUBE_Y0[1] + dir.y * d;
    const cz = CUBE_Y0[2] + dir.z * d;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let visible = true;
    for (const p of pts) {
      const vx = p[0] - cx;
      const vy = p[1] - cy;
      const vz = p[2] - cz;
      const depth = vx * forward.x + vy * forward.y + vz * forward.z;
      if (depth < 0.25) {
        visible = false;
        continue;
      }
      const xn = (vx * right.x + vy * right.y + vz * right.z) / (depth * tanV * this.aspect);
      const yn = (vx * up.x + vy * up.y + vz * up.z) / (depth * tanV);
      const sx = (xn * 0.5 + 0.5) * W;
      const sy = (0.5 - yn * 0.5) * H;
      if (sx < minX) minX = sx;
      if (sx > maxX) maxX = sx;
      if (sy < minY) minY = sy;
      if (sy > maxY) maxY = sy;
    }
    return { minX, maxX, minY, maxY, visible };
  }

  /** 二分求满足「全部点落在拟合窗口内」的最小相机距离。 */
  private minDistAt(az: number, el: number, pts: [number, number, number][], band: { x0: number; x1: number; y0: number; y1: number }): number {
    const eps = 0.6;
    const fits = (d: number): boolean => {
      const b = this.centeredBoxAt(az, el, pts, d);
      return b.visible && b.minX >= band.x0 - eps && b.maxX <= band.x1 + eps && b.minY >= band.y0 - eps && b.maxY <= band.y1 + eps;
    };
    let lo = 4;
    let hi = 90;
    if (fits(lo)) return lo;
    if (!fits(hi)) return hi;
    for (let i = 0; i < 18; i += 1) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) hi = mid;
      else lo = mid;
    }
    return hi;
  }

  private applyCamera(_dtMs: number, snap = false): void {
    const cam = this.stage.camera;
    const { az, el } = this.effectiveView();
    const { dir } = this.camBasis(az, el);
    const d = this.fitDistance * (this.menuMode ? 1 : this.zoom);
    const T = CUBE_Y0;
    cam.position.set(T[0] + dir.x * d, T[1] + dir.y * d, T[2] + dir.z * d);
    cam.lookAt(T[0], T[1], T[2]);
    if (cam.fov !== this.fov) cam.fov = this.fov;
    // 离轴视图偏移（镜头移轴）：不改视线 / 枢轴，只把画面平移到展示带中心
    if (Math.abs(this.viewOx) > 0.05 || Math.abs(this.viewOy) > 0.05) {
      cam.setViewOffset(this.viewW, this.viewH, this.viewOx, this.viewOy, this.viewW, this.viewH);
    } else if (cam.view && cam.view.enabled) {
      cam.clearViewOffset();
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    void snap;
  }

  // ------------------------------------------------------------------ 方块变换 / 转层动画
  private applyCubies(cubies: readonly CubeCubie[]): void {
    for (const c of cubies) {
      const g = this.cubieGroups.get(c.id);
      if (!g) continue;
      if (g.parent !== this.cubeRoot) continue; // 正在 pivot 上的方块由动画接管
      g.position.set(c.pos[0] * PITCH, c.pos[1] * PITCH, c.pos[2] * PITCH);
      g.quaternion.copy(quatFromRot(c.rot));
    }
    // 更新每张贴纸当前所在的面（用于 raycast 点击 → 面）
    for (const ref of this.stickerRefs) {
      const c = cubies.find((k) => k.id === ref.cubieId);
      if (!c) continue;
      // 用贴纸「初始面法线」（单位轴向量）随方块旋转，得到它当前所在面；不能用方块 home 坐标（角块为 (±1,±1,±1)）
      const hn = faceNormal(ref.homeFace);
      const n = mat3Apply(c.rot as unknown as [number, number, number, number, number, number, number, number, number], hn[0], hn[1], hn[2]);
      const cur = faceNormalOf(n[0], n[1], n[2]);
      if (cur) ref.mesh.userData.face = cur;
    }
  }

  /** 把一次层转加入动画队列；动画完成时把 after 位置写回场景。 */
  animateMove(move: CubeMove, before: readonly CubeCubie[], after: readonly CubeCubie[], opts: { reducedMotion?: boolean; scramble?: boolean } = {}): void {
    const dur = opts.reducedMotion ? 40 : opts.scramble ? SCRAMBLE_TURN_MS : FACE_TURN_MS;
    this.queue.push({ move, before: before.map((c) => ({ id: c.id, home: [...c.home] as [number, number, number], pos: [...c.pos] as [number, number, number], rot: [...c.rot] })), after: after.map((c) => ({ id: c.id, home: [...c.home] as [number, number, number], pos: [...c.pos] as [number, number, number], rot: [...c.rot] })), dur });
    if (!this.anim) this.startNext();
  }

  isAnimating(): boolean {
    return this.anim !== null;
  }

  /** 立即结束所有排队 / 进行中的转层动画并同步到给定方块状态（重开、退出菜单、验收快进时用）。 */
  skipAnimations(cubies: readonly CubeCubie[]): void {
    this.queue = [];
    if (this.anim) {
      const a = this.anim;
      a.pivot.rotation.set(0, 0, 0);
      for (const g of a.cubies) {
        this.cubeRoot.add(g);
        g.position.set(0, 0, 0);
        g.quaternion.identity();
      }
      a.pivot.removeFromParent();
      this.anim = null;
    }
    this.applyCubies(cubies);
  }

  private startNext(): void {
    const next = this.queue.shift();
    if (!next) {
      this.anim = null;
      return;
    }
    const { face, prime } = parseMove(next.move);
    const { axis, sign } = FACE_AXIS[face];
    const angle = (prime ? 1 : -1) * sign * (PI / 2);
    const pivot = new Group();
    this.cubeRoot.add(pivot);
    const moved: Group[] = [];
    for (const c of next.before) {
      if (c.pos[axis] !== sign) continue;
      const g = this.cubieGroups.get(c.id);
      if (!g) continue;
      g.updateMatrixWorld(true);
      pivot.attach(g);
      moved.push(g);
    }
    this.anim = { axis, angle, pivot, cubies: moved, t: 0, dur: next.dur, after: next.after };
  }

  private stepAnim(dtMs: number): void {
    const a = this.anim;
    if (!a) return;
    a.t += dtMs;
    const k = clamp(a.t / a.dur, 0, 1);
    const angle = a.angle * easeOutCubic(k);
    a.pivot.rotation.set(a.axis === 0 ? angle : 0, a.axis === 1 ? angle : 0, a.axis === 2 ? angle : 0);
    if (k < 1) return;
    // 收尾：把方块从 pivot 摘回 cubeRoot，写回 after 变换
    a.pivot.rotation.set(0, 0, 0);
    for (const g of a.cubies) {
      this.cubeRoot.add(g);
      g.position.set(0, 0, 0);
      g.quaternion.identity();
    }
    a.pivot.removeFromParent();
    this.anim = null;
    this.applyCubies(a.after);
    this.puff();
    if (this.queue.length > 0) this.startNext();
  }

  /** 转层落定的小星屑。 */
  private puff(): void {
    const look = CUBE_THEME_LOOKS[this.theme];
    this.fx.emit({ position: [0, CUBE_Y, 0], count: 4, color: look.accent, speed: 1.3, spread: 1, lifeMs: 380, gravity: 0.3, size: 0.78 });
  }

  /** 复原成功：方块弹跳 + 彩色礼花。 */
  celebrate(reducedMotion: boolean): void {
    if (reducedMotion) return;
    this.celebrateT = 0;
    this.burstTimer = 0;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * PI * 2;
      const hex = Number((CUBE_COLORS[i % 6] ?? '#ffffff').replace('#', '0x'));
      this.fx.emit({ position: [Math.cos(a) * 1.4, CUBE_Y + 1.0, Math.sin(a) * 1.4], count: 16, color: hex, speed: 4.6, spread: 1, lifeMs: 900, gravity: -2.2, size: 1.5 });
    }
  }

  // ------------------------------------------------------------------ 提示光环
  showHint(move: CubeMove, durationMs = 3200): void {
    const { face, prime } = parseMove(move);
    this.hint = { face, prime, until: this.clockMs + durationMs };
  }

  clearHint(): void {
    this.hint = null;
    this.ring.visible = false;
  }

  /** 当前有效的提示面（给 HUD 横幅用）。 */
  hintFace(): CubeFace | null {
    return this.hint && this.clockMs <= this.hint.until ? this.hint.face : null;
  }

  hintMove(): CubeMove | null {
    if (!this.hint) return null;
    return `${this.hint.face}${this.hint.prime ? "'" : ''}` as CubeMove;
  }

  private updateRing(): void {
    const h = this.hint;
    if (!h || this.clockMs > h.until) {
      if (h) this.clearHint();
      return;
    }
    const n = faceNormal(h.face);
    this.ring.visible = true;
    this.ring.position.copy(vecFacing(n).multiplyScalar(2.02));
    const pulse = 1 + 0.09 * Math.sin(this.clockMs * 0.009);
    this.ring.scale.setScalar(pulse);
    const qFace = quatFacing(n);
    const spin = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), this.clockMs * 0.0034 * (h.prime ? -1 : 1));
    this.ring.quaternion.copy(qFace).multiply(spin);
  }

  // ------------------------------------------------------------------ 每帧同步
  sync(state: CubeTurnState, dtMs: number, opts: { reducedMotion?: boolean } = {}): void {
    if (this.disposed) return;
    const step = dtMs > 0 ? dtMs : 16.7;
    this.clockMs += step;
    this.fx.update(step);
    if (this.anim) this.stepAnim(step);
    else this.applyCubies(state.cubies);

    // 环境星屑：主题色微粒缓慢上浮
    this.dustTimer -= step;
    if (this.dustTimer <= 0 && !opts.reducedMotion) {
      this.dustTimer = 520;
      const look = CUBE_THEME_LOOKS[this.theme];
      const a = (this.clockMs * 0.0011) % (PI * 2);
      this.fx.emit({ position: [Math.cos(a) * 2.55, 0.6 + ((this.clockMs * 0.0007) % 1) * 3.6, Math.sin(a) * 2.55], count: 1, color: look.accent, speed: 0.22, spread: 1, lifeMs: 1900, gravity: 0.1, size: 0.62 });
    }

    // 复原庆祝：方块弹跳
    if (this.celebrateT >= 0) {
      this.celebrateT += step;
      this.burstTimer -= step;
      const t = this.celebrateT;
      const bounce = Math.abs(Math.sin(t * 0.0062)) * 0.3 * Math.exp(-t * 0.0011);
      this.cubeRoot.position.y = CUBE_Y + bounce;
      if (this.burstTimer <= 0 && t < 1500) {
        this.burstTimer = 260;
        const hex = Number((CUBE_COLORS[Math.floor(t / 260) % 6] ?? '#ffffff').replace('#', '0x'));
        this.fx.emit({ position: [0, CUBE_Y + 2.2, 0], count: 18, color: hex, speed: 4.0, spread: 1, lifeMs: 1000, gravity: -1.8, size: 1.5 });
      }
      if (t > 2400) {
        this.celebrateT = -1;
        this.cubeRoot.position.y = CUBE_Y;
      }
    }

    this.updateRing();
    this.applyCamera(step);
  }

  stopCelebrate(): void {
    this.celebrateT = -1;
    this.cubeRoot.position.y = CUBE_Y;
  }

  // ------------------------------------------------------------------ 查询 / 探针
  /** 屏幕坐标（相对 canvas/视口左上角）→ 贴纸所在的面。 */
  pickFaceAt(px: number, py: number): CubeFace | null {
    const ndc = new Vector2((px / this.viewW) * 2 - 1, -(py / this.viewH) * 2 + 1);
    this.cubeRoot.updateMatrixWorld(true);
    this.raycaster.setFromCamera(ndc, this.stage.camera);
    const hits = this.raycaster.intersectObjects(this.stickerMeshes, false);
    for (const h of hits) {
      const f = (h.object.userData as { face?: CubeFace }).face;
      if (f) return f;
    }
    return null;
  }

  /** 给验收脚本用：某个面中心的屏幕坐标（视口像素）。 */
  projectFace(face: CubeFace): { x: number; y: number; visible: boolean } {
    const n = faceNormal(face);
    // 面中心贴纸的实际世界位置：中心块在 ±PITCH，贴纸再向外偏 STICKER_OFF
    const r = PITCH + STICKER_OFF + 0.02;
    const p = this.stage.projectToView(n[0] * r, CUBE_Y + n[1] * r, n[2] * r);
    return { x: p.x, y: p.y, visible: p.visible };
  }

  projectWorld(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const p = this.stage.projectToView(x, y, z);
    return { x: p.x, y: p.y, visible: p.visible };
  }

  frameReport(): { ok: boolean; safe: { x: number; y: number; width: number; height: number }; narrow: boolean; theme: CubeThemeId; fill: number; band: { x0: number; x1: number; y0: number; y1: number } } {
    const cam = this.stage.camera;
    cam.updateMatrixWorld(true);
    const tanV = Math.tan((cam.fov * PI) / 360);
    const v = new Matrix4().copy(cam.matrixWorldInverse);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let visible = true;
    for (const p of this.framePoints(this.menuMode)) {
      const e = new Vector3(p[0], p[1], p[2]).applyMatrix4(v);
      if (e.z >= -0.2) {
        visible = false;
        continue;
      }
      const depth = -e.z;
      const xn = e.x / (depth * tanV * this.aspect);
      const yn = e.y / (depth * tanV);
      // 注意：这里允许 |xn| / |yn| 超出 ±1（离轴视图偏移会把画面整体平移到展示带），只要求点在相机前方
      // 与 applyCamera 的离轴视图偏移一致：画面整体平移 (−viewOx, −viewOy) 像素
      const sx = (xn * 0.5 + 0.5) * this.viewW - this.viewOx;
      const sy = (0.5 - yn * 0.5) * this.viewH - this.viewOy;
      minX = Math.min(minX, sx);
      maxX = Math.max(maxX, sx);
      minY = Math.min(minY, sy);
      maxY = Math.max(maxY, sy);
    }
    const width = maxX - minX;
    const height = maxY - minY;
    const inside = visible && minX >= -1 && maxX <= this.viewW + 1 && minY >= -1 && maxY <= this.viewH + 1;
    // 占据度：当前实际投影包围盒相对「取景展示带」（与 HUD / Dock / 菜单互不遮挡的区域）在至少一个维度上的填充比
    const bw = Math.max(1, this.band.x1 - this.band.x0);
    const bh = Math.max(1, this.band.y1 - this.band.y0);
    const fill = Math.max(width / bw, height / bh);
    // 超出展示带的最大像素数（负值表示带内留白方向；仅用于诊断，不参与 ok 判定，避免主菜单摆动 / 用户缩放误报）
    const safe = { x: Math.round(Math.max(0, minX)), y: Math.round(Math.max(0, minY)), width: Math.round(width), height: Math.round(height) };
    return { ok: inside && fill >= 0.84, safe, narrow: this.narrow, theme: this.theme, fill: Math.round(fill * 100) / 100, band: { ...this.band } };
  }

  info(): CubeSceneInfo {
    const st = this.stage.getStats();
    const { az, el } = this.effectiveView();
    return {
      theme: this.theme,
      calls: st.calls,
      triangles: st.triangles,
      narrow: this.narrow,
      fov: Math.round(this.fov * 10) / 10,
      elevationDeg: Math.round((el * 180) / PI),
      azDeg: Math.round((az * 180) / PI),
      distance: Math.round(this.fitDistance * 10) / 10,
      zoom: Math.round(this.zoom * 100) / 100,
      cubies: this.cubieGroups.size,
      stickers: this.stickerMeshes.length,
      animating: this.anim !== null,
      hintFace: this.hint?.face ?? null,
      menu: this.menuMode,
      insets: this.insets,
      viewW: this.viewW,
      viewH: this.viewH,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.sky.dispose();
    this.fx.dispose();
  }
}

function faceNormalOf(x: number, y: number, z: number): CubeFace | null {
  if (x > 0.5) return 'R';
  if (x < -0.5) return 'L';
  if (y > 0.5) return 'U';
  if (y < -0.5) return 'D';
  if (z > 0.5) return 'F';
  if (z < -0.5) return 'B';
  return null;
}