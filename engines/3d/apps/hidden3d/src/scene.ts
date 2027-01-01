// hidden3d 3D 场景（找物房间）：三场景微缩剖面房间（魔法阁楼 / 玩具店 / 海底舱）。
// 构成：Blender 房间壳（墙体/地板由 ComfyUI 1024² 贴图 + 法线贴图覆盖）+ 共享家具（书架×2 / 地毯 / 宝箱 / 落地灯 / 靠垫 / 木箱）
//      + 每场景 10 类找物 × 2–4 个副本（共 32–34 实例，userData.itemId 射线拾取）+ 逐场景三点光源 + 尘埃粒子 + 金色找到标记/提示光柱。
// 相机为自制 Orbit/近景平移相机（对标 room-decor）：按隐藏包围盒对当前视口 HUD 留白二分求 fitDist；
// 拖拽环视、双指/滚轮缩放、放大镜（<0.92 倍率时拖拽改为近景平移）。点击短按（位移 <8px 且 <400ms）触发 onPick。

import {
  AdditiveBlending,
  Box3,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  PerspectiveCamera,
  PointLight,
  Raycaster,
  RepeatWrapping,
  RingGeometry,
  TextureLoader,
  Vector2,
  Vector3,
  type Material,
  type Object3D,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { FxLayer3D, type LoadedGlb, type Stage3D } from '@games3d/render';
import type { SceneId } from '@games3d/kernel-hidden3d';
import { SCENE_ITEMS, SHELL_IDS, assetUrl, floorTextureUrl, wallNormalUrl, wallTextureUrl } from './options.js';

export type SceneView = 'menu' | 'play' | 'result';

export interface SceneTargetLike {
  id: string;
  found: boolean;
}

export interface PickHit {
  itemId: string;
  x: number;
  y: number;
  point: [number, number, number];
}

export interface SceneDebugStats {
  theme: SceneId;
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

interface SceneLook {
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
  gold: number;
  points: { color: number; intensity: number; distance: number; pos: [number, number, number] }[];
}

const LOOKS: Record<SceneId, SceneLook> = {
  attic: {
    bg: 0x090b1c,
    fog: 0x121736,
    fogDensity: 0.014,
    exposure: 1.08,
    hemiSky: 0xbfd6ff,
    hemiGround: 0x2c2138,
    hemiInt: 0.62,
    keyColor: 0xc2d8ff,
    keyInt: 2.05,
    keyPos: [-3.4, 6.8, 6.4],
    rimColor: 0xffae62,
    rimInt: 1.05,
    rimPos: [3.8, 3.4, -1.2],
    bloom: { strength: 0.3, radius: 0.55, threshold: 0.86 },
    accent: 0xffc35e,
    accentHex: '#ffc35e',
    gold: 0xffe08a,
    points: [
      { color: 0xffc078, intensity: 10.5, distance: 7.5, pos: [2.35, 2.35, -1.55] },
      { color: 0x9fc8ff, intensity: 11.5, distance: 8.0, pos: [0, 3.0, -2.15] },
      { color: 0xffe2b8, intensity: 5.5, distance: 9.5, pos: [0, 3.6, 1.6] },
    ],
  },
  toys: {
    bg: 0x1a110d,
    fog: 0x241812,
    fogDensity: 0.013,
    exposure: 1.06,
    hemiSky: 0xffe6c6,
    hemiGround: 0x3d2a22,
    hemiInt: 0.64,
    keyColor: 0xffdba8,
    keyInt: 2.05,
    keyPos: [2.6, 6.8, 6.5],
    rimColor: 0xff8058,
    rimInt: 0.95,
    rimPos: [-3.8, 3.3, -1.2],
    bloom: { strength: 0.28, radius: 0.54, threshold: 0.86 },
    accent: 0xffb347,
    accentHex: '#ffb347',
    gold: 0xffe08a,
    points: [
      { color: 0xffc98a, intensity: 11.5, distance: 8.0, pos: [0, 2.75, -2.1] },
      { color: 0xffd2a4, intensity: 9.0, distance: 7.0, pos: [-2.35, 2.2, -1.5] },
      { color: 0xffe6cc, intensity: 5.5, distance: 9.5, pos: [0, 3.6, 1.6] },
    ],
  },
  sub: {
    bg: 0x03101f,
    fog: 0x071e33,
    fogDensity: 0.015,
    exposure: 1.08,
    hemiSky: 0x9fdcff,
    hemiGround: 0x0c2238,
    hemiInt: 0.58,
    keyColor: 0x9fe0ff,
    keyInt: 2.0,
    keyPos: [-2.6, 6.8, 6.0],
    rimColor: 0xffb76a,
    rimInt: 0.95,
    rimPos: [3.8, 3.1, -1.2],
    bloom: { strength: 0.3, radius: 0.56, threshold: 0.85 },
    accent: 0x5fe0ff,
    accentHex: '#5fe0ff',
    gold: 0xffe08a,
    points: [
      { color: 0x54dcff, intensity: 13.0, distance: 8.5, pos: [0, 2.85, -2.05] },
      { color: 0x7fe9ff, intensity: 8.5, distance: 7.0, pos: [2.3, 2.25, -1.5] },
      { color: 0xffe1b0, intensity: 5.0, distance: 9.5, pos: [0, 3.6, 1.6] },
    ],
  },
};

/** [id, x, y, z, scale, ry] */
type Placement = readonly [string, number, number, number, number?, number?];

interface SceneLayout {
  furniture: readonly Placement[];
  items: readonly Placement[];
  rug: readonly [number, number];
}

const SHELF_A: readonly [number, number] = [-2.5, -2.42];
const SHELF_B: readonly [number, number] = [2.5, -2.42];
const SHELF_Z = -2.3;
const BOARD_Y = [0.18, 0.9, 1.62, 2.34] as const;
const SLOT_DX = [-0.38, 0.38] as const;

function shelfSlots(shelfX: number, rows: readonly (readonly [string, string])[]): Placement[] {
  const out: Placement[] = [];
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r]!;
    for (let c = 0; c < 2; c += 1) {
      out.push([row[c]!, shelfX + SLOT_DX[c]!, BOARD_Y[r]!, SHELF_Z, 0.7, (r * 0.5 + c * 0.7) % 1 - 0.5]);
    }
  }
  return out;
}

const SHARED_FURNITURE_BACK: readonly Placement[] = [
  ['shelf', SHELF_A[0], 0, SHELF_A[1], 1, Math.PI],
  ['shelf', SHELF_B[0], 0, SHELF_B[1], 1, Math.PI],
];

const LAYOUTS: Record<SceneId, SceneLayout> = {
  attic: {
    rug: [0.12, 0.45],
    furniture: [
      ...SHARED_FURNITURE_BACK,
      ['floor-lamp', 3.22, 0, -2.16, 0.95, 0],
      ['chest', 3.0, 0, -0.95, 0.95, -0.3],
      ['crate', -3.05, 0, -0.55, 1.0, 0.25],
      ['crate', -2.95, 0, 1.95, 0.85, -0.2],
      ['rug', 0.12, 0.004, 0.45, 1, 0],
      ['cushion', -1.45, 0, 1.6, 1.0, 0.4],
      ['cushion', 1.72, 0, 1.72, 1.0, -0.5],
    ],
    items: [
      ...shelfSlots(SHELF_A[0], [['spellbook', 'potion'], ['teapot', 'crystal-ball'], ['owl', 'candle'], ['wand', 'pocket-watch']]),
      ...shelfSlots(SHELF_B[0], [['mushroom', 'key'], ['spellbook', 'owl'], ['potion', 'crystal-ball'], ['teapot', 'candle']]),
      ['crystal-ball', 0.42, 0, 0.34, 0.95],
      ['key', -0.28, 0, 0.82, 1.0, 0.5],
      ['wand', 0.92, 0, 0.92, 0.95, -0.45],
      ['mushroom', -0.82, 0, 0.42, 0.95],
      ['pocket-watch', 0.18, 0, 1.16, 0.9],
      ['teapot', -0.5, 0, 1.22, 0.9],
      ['owl', 1.52, 0, 0.28, 0.92],
      ['spellbook', 1.55, 0, 1.05, 1.0, 0.4],
      ['potion', 2.45, 0, 0.62, 1.0],
      ['candle', 2.72, 0, 1.38, 1.0],
      ['potion', -2.25, 0, 1.72, 1.0],
      ['wand', -1.85, 0, 2.08, 0.95, 0.5],
      ['candle', -2.9, 0, 1.3, 1.0],
      ['pocket-watch', -1.05, 0, 1.98, 0.85],
      ['mushroom', 2.92, 0, 2.02, 0.9],
      ['owl', 2.28, 0, 2.12, 0.88],
      ['crystal-ball', 2.88, 0, -0.22, 0.9],
      ['key', 3.2, 0, 0.16, 0.9, 0.9],
    ],
  },
  toys: {
    rug: [0, 0.45],
    furniture: [
      ...SHARED_FURNITURE_BACK,
      ['floor-lamp', -3.2, 0, -2.16, 0.95, 0],
      ['chest', -3.02, 0, -0.95, 0.95, 0.3],
      ['crate', 3.05, 0, -0.72, 1.0, -0.25],
      ['crate', 3.0, 0, 1.82, 0.85, 0.2],
      ['rug', 0, 0.004, 0.45, 1, 0],
      ['cushion', 1.55, 0, 1.62, 0.95, -0.4],
      ['cushion', -1.58, 0, 1.7, 0.95, 0.5],
    ],
    items: [
      ...shelfSlots(SHELF_A[0], [['blocks', 'top'], ['drum', 'ball'], ['teddy', 'robot'], ['rocket', 'train']]),
      ...shelfSlots(SHELF_B[0], [['ball', 'blocks'], ['dino', 'top'], ['robot', 'drum'], ['kite', 'teddy']]),
      ['robot', 0.32, 0, 0.32, 0.95, 0.3],
      ['ball', -0.55, 0, 0.56, 1.0],
      ['dino', 0.86, 0, 0.72, 0.92, -0.5],
      ['blocks', -0.14, 0, 1.04, 1.0, 0.2],
      ['drum', 0.46, 0, 1.24, 1.0],
      ['top', -1.04, 0, 0.34, 0.95],
      ['train', 1.32, 0, 0.18, 0.95, 0.35],
      ['rocket', 1.46, 0, 0.96, 0.9, -0.2],
      ['kite', 2.08, 0, 1.36, 0.9, -0.3],
      ['teddy', -1.76, 0, 0.9, 0.95, 0.4],
      ['robot', -2.35, 0, 1.56, 0.95, -0.2],
      ['blocks', -0.76, 0, 1.96, 1.0, -0.3],
      ['top', 0.24, 0, 2.02, 0.95],
      ['ball', 1.06, 0, 2.06, 1.0],
      ['rocket', -3.0, 0, 1.42, 0.85, 0.2],
      ['drum', 2.94, 0, 2.08, 0.95],
      ['top', -2.62, 0, 0.2, 0.85],
      ['blocks', 2.9, 0, 0.2, 0.9, 0.4],
    ],
  },
  sub: {
    rug: [0.05, 0.45],
    furniture: [
      ...SHARED_FURNITURE_BACK,
      ['floor-lamp', 3.24, 0, -2.18, 0.95, 0],
      ['chest', 3.0, 0, -0.95, 0.95, -0.3],
      ['crate', -3.02, 0, -0.55, 1.0, 0.25],
      ['crate', -2.95, 0, 1.98, 0.85, -0.2],
      ['rug', 0.05, 0.004, 0.45, 1, 0],
      ['cushion', 2.02, 0, 2.18, 0.95, -0.4],
      ['cushion', -1.96, 0, 0.18, 0.95, 0.6],
    ],
    items: [
      ...shelfSlots(SHELF_A[0], [['dive-helmet', 'shell'], ['octopus', 'compass'], ['seahorse', 'pearl'], ['anchor', 'starfish']]),
      ...shelfSlots(SHELF_B[0], [['starfish', 'message-bottle'], ['anchor', 'shell'], ['dive-helmet', 'bubble-lamp'], ['compass', 'pearl']]),
      ['octopus', 0.26, 0, 0.4, 0.95, 0.2],
      ['seahorse', -0.5, 0, 0.6, 0.95, -0.2],
      ['starfish', 0.9, 0, 0.66, 1.0],
      ['shell', -0.9, 0, 0.2, 1.0],
      ['message-bottle', 0.2, 0, 1.06, 0.95, 0.5],
      ['compass', 0.76, 0, 1.2, 0.95],
      ['pearl', -0.36, 0, 1.34, 0.9],
      ['bubble-lamp', 1.36, 0, 0.2, 1.0],
      ['dive-helmet', 1.4, 0, 1.02, 0.85, 0.2],
      ['anchor', 2.06, 0, 1.46, 0.9, -0.2],
      ['shell', 2.72, 0, 1.92, 1.0, 0.3],
      ['starfish', -1.32, 0, 1.02, 0.85],
      ['pearl', 2.96, 0, 0.56, 0.9],
      ['message-bottle', -2.6, 0, 1.56, 0.95, 0.9],
      ['compass', -2.96, 0, 0.92, 0.95, 0.3],
      ['octopus', -1.36, 0, 1.86, 0.95],
      ['seahorse', 0.66, 0, 2.02, 0.95],
      ['bubble-lamp', -0.56, 0, 2.04, 0.95],
    ],
  },
};

const ROOM_CORNERS: [number, number, number][] = [];
for (const x of [-3.58, 3.58]) for (const y of [0.02, 4.42]) for (const z of [-2.92, 2.7]) ROOM_CORNERS.push([x, y, z]);

const ZOOM_MIN = 0.55;
const ZOOM_MAX = 1.4;
const MAG_ZOOM = 0.58;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

interface Instance {
  root: Group;
  itemId: string | null;
  baseX: number;
  baseY: number;
  baseZ: number;
  baseScale: number;
  baseRy: number;
  topY: number;
  half: number;
  bounce: number;
  onShelf: boolean;
  phase: number;
}

interface RingFx {
  mesh: Mesh;
  mat: MeshBasicMaterial;
  age: number;
  dur: number;
  grow: number;
  from: number;
}

interface Marker {
  mesh: Mesh;
  baseY: number;
  phase: number;
}

interface PointerRec {
  x: number;
  y: number;
  sx: number;
  sy: number;
  t: number;
}

export class HiddenScene {
  onPick: ((hit: PickHit | null, clientX: number, clientY: number) => void) | null = null;

  private readonly stage: Stage3D;
  private readonly renderer: WebGLRenderer;
  private readonly camera: PerspectiveCamera;
  private readonly world = new Group();
  private readonly shellRoot = new Group();
  private readonly furnitureRoot = new Group();
  private readonly itemRoot = new Group();
  private readonly markerRoot = new Group();
  private readonly ringRoot = new Group();
  private readonly fx: FxLayer3D;
  private readonly assets: Map<string, LoadedGlb>;
  private readonly textures = new Map<string, Texture>();
  private readonly sceneTextures: Texture[] = [];
  private readonly sceneMats: Material[] = [];
  private readonly fxMats: Material[] = [];
  private pointLights: PointLight[] = [];
  private instances: Instance[] = [];
  private byItem = new Map<string, Instance[]>();
  private readonly markers = new Map<string, Marker>();
  private readonly ringGeo = new RingGeometry(0.78, 1.0, 40);
  private readonly markerGeo = new OctahedronGeometry(0.085, 0);
  private rings: RingFx[] = [];
  private readonly sourceBox = new Map<string, Box3>();

  private hintId: string | null = null;
  private hintT = 0;
  private hintDur = 0;
  private hintBeam: Mesh | null = null;
  private hintBeamMat: MeshBasicMaterial | null = null;
  private hintRing: Mesh | null = null;
  private hintRingMat: MeshBasicMaterial | null = null;

  private sceneId: SceneId = 'attic';
  private sceneToken = 0;
  private view: SceneView = 'menu';
  private reducedMotion = false;
  private width: number;
  private height: number;
  private time = 0;
  private dustAcc = 0;

  // 相机状态
  private fitDist = 13;
  private az = 0;
  private el = 0.42;
  private zoom = 1;
  private tAz = 0;
  private tEl = 0.42;
  private tZoom = 1;
  private tx = 0;
  private ty = 1.72;
  private ttx = 0;
  private tty = 1.72;
  private magnifier = false;
  private shake = 0;
  private readonly baseTargetY = 1.72;

  // 指针
  private readonly pointers = new Map<number, PointerRec>();
  private pinchDist = 0;
  private dragging = false;
  private readonly raycaster = new Raycaster();
  private readonly tmpV = new Vector3();
  private readonly disposed = false;

  constructor(opts: {
    stage: Stage3D;
    assets: Map<string, LoadedGlb>;
    width: number;
    height: number;
    reducedMotion?: boolean;
  }) {
    this.stage = opts.stage;
    this.renderer = opts.stage.renderer;
    this.camera = opts.stage.camera as PerspectiveCamera;
    this.assets = opts.assets;
    this.width = Math.max(1, opts.width);
    this.height = Math.max(1, opts.height);
    this.reducedMotion = opts.reducedMotion ?? false;
    this.world.name = 'hidden3d-world';
    this.shellRoot.name = 'hd-shell';
    this.furnitureRoot.name = 'hd-furniture';
    this.itemRoot.name = 'hd-items';
    this.markerRoot.name = 'hd-markers';
    this.ringRoot.name = 'hd-rings';
    this.world.add(this.shellRoot, this.furnitureRoot, this.itemRoot, this.markerRoot, this.ringRoot);
    this.stage.scene.add(this.world);
    this.fx = new FxLayer3D(360);
    this.fx.points.name = 'hidden3d-fx';
    this.world.add(this.fx.points);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });

    this.applyAtmosphere(LOOKS[this.sceneId]);
    this.applyViewOffset();
    this.fitDist = this.computeFit();
    this.applyCameraNow();
  }

  setReducedMotion(v: boolean): void {
    this.reducedMotion = v;
  }

  // ------------------------------------------------------------------------- 贴图 / 场景构建

  private async loadTexture(url: string, srgb = true): Promise<Texture | null> {
    const cached = this.textures.get(url);
    if (cached) return cached;
    try {
      const tex = await new TextureLoader().loadAsync(assetUrl(url));
      tex.wrapS = RepeatWrapping;
      tex.wrapT = RepeatWrapping;
      tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      if (srgb) tex.colorSpace = 'srgb';
      tex.needsUpdate = true;
      this.textures.set(url, tex);
      return tex;
    } catch {
      return null;
    }
  }

  private tiled(tex: Texture, rx: number, ry: number): Texture {
    const t = tex.clone();
    t.wrapS = RepeatWrapping;
    t.wrapT = RepeatWrapping;
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    this.sceneTextures.push(t);
    return t;
  }

  private clearScene(): void {
    for (const g of [this.shellRoot, this.furnitureRoot, this.itemRoot]) {
      while (g.children.length > 0) g.remove(g.children[0]!);
    }
    for (const l of this.pointLights) {
      this.world.remove(l);
      l.dispose();
    }
    this.pointLights = [];
    for (const t of this.sceneTextures.splice(0)) t.dispose();
    for (const m of this.sceneMats.splice(0)) m.dispose();
    this.clearFeedback();
    this.instances = [];
    this.byItem = new Map();
  }

  private clearFeedback(): void {
    for (const m of this.markers.values()) this.markerRoot.remove(m.mesh);
    this.markers.clear();
    for (const r of this.rings) this.ringRoot.remove(r.mesh);
    this.rings = [];
    if (this.hintBeam) this.hintRootHide();
    this.hintId = null;
    this.hintT = 0;
  }

  private hintRootHide(): void {
    if (this.hintBeam) this.hintBeam.visible = false;
    if (this.hintRing) this.hintRing.visible = false;
  }

  private sourceGeometryBox(id: string, glb: LoadedGlb): Box3 {
    const cached = this.sourceBox.get(id);
    if (cached) return cached;
    const box = new Box3().setFromObject(glb.scene);
    this.sourceBox.set(id, box);
    return box;
  }

  private cloneModel(id: string, opts: { cast: boolean; receive: boolean }): Group | null {
    const glb = this.assets.get(id);
    if (!glb) return null;
    const root = glb.scene.clone(true) as Group;
    root.traverse((o) => {
      if (o instanceof Mesh) {
        o.castShadow = opts.cast;
        o.receiveShadow = opts.receive;
      }
    });
    return root;
  }

  /** 切换到指定场景（加载墙体/地板贴图并重建壳、家具、物品与灯光）。 */
  async setScene(scene: SceneId, force = false): Promise<void> {
    if (!force && scene === this.sceneId && this.instances.length > 0) return;
    const token = ++this.sceneToken;
    this.sceneId = scene;
    const look = LOOKS[scene];
    this.applyAtmosphere(look);
    const [wall, wallN, floor] = await Promise.all([
      this.loadTexture(wallTextureUrl(scene)),
      this.loadTexture(wallNormalUrl(scene), false),
      this.loadTexture(floorTextureUrl(scene)),
    ]);
    if (this.disposed || token !== this.sceneToken) return;
    this.clearScene();
    this.buildLights(look);
    this.buildShell(scene, wall, wallN, floor);
    const layout = LAYOUTS[scene];
    for (const p of layout.furniture) this.addFurniture(p);
    for (const p of layout.items) this.addItem(p, layout.rug);
    this.applyCameraNow();
  }

  private applyAtmosphere(look: SceneLook): void {
    this.stage.setAtmosphere({
      background: look.bg,
      fogColor: look.fog,
      fogDensity: look.fogDensity,
      exposure: look.exposure,
      hemi: { sky: look.hemiSky, ground: look.hemiGround, intensity: look.hemiInt },
      key: { color: look.keyColor, intensity: look.keyInt, position: look.keyPos },
      rim: { color: look.rimColor, intensity: look.rimInt, position: look.rimPos },
      bloom: look.bloom,
    });
  }

  private buildLights(look: SceneLook): void {
    for (const def of look.points) {
      const l = new PointLight(def.color, def.intensity, def.distance, 2);
      l.position.set(def.pos[0], def.pos[1], def.pos[2]);
      l.castShadow = false;
      this.world.add(l);
      this.pointLights.push(l);
    }
  }

  private buildShell(scene: SceneId, wall: Texture | null, wallN: Texture | null, floor: Texture | null): void {
    const root = this.cloneModel(SHELL_IDS[scene], { cast: false, receive: true });
    if (!root) return;
    const wallBackMat = new MeshStandardMaterial({
      name: 'hd-wall-back',
      color: 0xf2f2f2,
      roughness: 0.86,
      metalness: 0.02,
      map: wall ? this.tiled(wall, 4, 2) : null,
      normalMap: wallN ? this.tiled(wallN, 4, 2) : null,
      envMapIntensity: 0.45,
    });
    const wallSideMat = new MeshStandardMaterial({
      name: 'hd-wall-side',
      color: 0xe9e9ee,
      roughness: 0.88,
      metalness: 0.02,
      map: wall ? this.tiled(wall, 2, 2) : null,
      normalMap: wallN ? this.tiled(wallN, 2, 2) : null,
      envMapIntensity: 0.4,
    });
    const floorMat = new MeshStandardMaterial({
      name: 'hd-floor',
      color: 0xffffff,
      roughness: 0.7,
      metalness: 0.06,
      map: floor ? this.tiled(floor, 4, 3) : null,
      envMapIntensity: 0.55,
    });
    wallBackMat.normalScale?.set(0.85, 0.85);
    wallSideMat.normalScale?.set(0.85, 0.85);
    this.sceneMats.push(wallBackMat, wallSideMat, floorMat);
    root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const n = o.name;
      if (n === 'BackWall') o.material = wallBackMat;
      else if (n === 'SideWallL' || n === 'SideWallR') o.material = wallSideMat;
      else if (n === 'FloorBase' || /^Plank\d/.test(n) || /^FloorStripe\d/.test(n) || /^FloorPlate\d/.test(n)) o.material = floorMat;
    });
    this.shellRoot.add(root);
  }

  private addFurniture(p: Placement): void {
    const [id, x, y, z, scale = 1, ry = 0] = p;
    const root = this.cloneModel(id, { cast: true, receive: true });
    if (!root) return;
    root.position.set(x, y, z);
    root.scale.setScalar(scale);
    root.rotation.y = ry;
    root.userData.furnitureId = id;
    this.furnitureRoot.add(root);
  }

  private addItem(p: Placement, rug: readonly [number, number]): void {
    const [id, x, y0, z, scale0 = 1, ry = 0] = p;
    const glb = this.assets.get(id);
    if (!glb) return;
    const root = this.cloneModel(id, { cast: true, receive: true });
    if (!root) return;
    const box = this.sourceGeometryBox(id, glb);
    const srcH = Math.max(0.05, box.max.y - box.min.y);
    const srcW = Math.max(0.05, box.max.x - box.min.x);
    const onShelf = y0 > 0.1;
    let scale = scale0;
    if (onShelf) scale = Math.min(scale, 0.6 / srcH, 0.92 / srcW);
    else scale = Math.min(scale, 1.15 / srcH);
    // 地毯椭圆内自动抬高到毯面
    let y = y0;
    if (!onShelf && y0 < 0.02) {
      const dx = (x - rug[0]) / 1.34;
      const dz = (z - rug[1]) / 1.34;
      if (dx * dx + dz * dz < 1) y = 0.05;
    }
    const baseY = y - box.min.y * scale;
    root.position.set(x, baseY, z);
    root.scale.setScalar(scale);
    root.rotation.y = ry;
    root.userData.itemId = id;
    root.traverse((o) => {
      o.userData.itemId = id;
    });
    this.itemRoot.add(root);
    const worldTop = baseY + box.max.y * scale;
    const inst: Instance = {
      root,
      itemId: id,
      baseX: x,
      baseY,
      baseZ: z,
      baseScale: scale,
      baseRy: ry,
      topY: worldTop,
      half: Math.max(0.18, Math.min(0.42, (srcW * scale) * 0.5)),
      bounce: 0,
      onShelf,
      phase: (x * 1.7 + z * 2.3 + id.length) % (Math.PI * 2),
    };
    this.instances.push(inst);
    const list = this.byItem.get(id) ?? [];
    list.push(inst);
    this.byItem.set(id, list);
  }

  // ------------------------------------------------------------------------- 反馈（找到 / 提示 / 误点）

  /** 找到反馈：弹跳 + 金色粒子爆发 + 扩散光环 + 首个实例头顶常亮金色八角星标记。 */
  markFound(itemId: string, animate = true): void {
    const list = this.byItem.get(itemId) ?? [];
    if (list.length === 0) return;
    const look = LOOKS[this.sceneId];
    const first = list[0]!;
    if (!this.markers.has(itemId)) {
      const mat = new MeshBasicMaterial({ color: look.gold, transparent: true, opacity: 0.95 });
      const mesh = new Mesh(this.markerGeo, mat);
      const my = first.topY + 0.28;
      mesh.position.set(first.baseX, my, first.baseZ);
      mesh.name = `hd-marker-${itemId}`;
      this.markerRoot.add(mesh);
      this.markers.set(itemId, { mesh, baseY: my, phase: this.time * 2.4 });
      this.fxMats.push(mat);
    }
    for (const inst of list) {
      if (animate) inst.bounce = 1;
      if (animate && !this.reducedMotion) {
        this.fx.emit({
          position: [inst.baseX, inst.topY - 0.08, inst.baseZ],
          count: 22,
          color: look.gold,
          speed: 2.6,
          spread: 0.75,
          lifeMs: 640,
          gravity: -3.6,
          size: 0.16,
        });
        this.fx.emit({
          position: [inst.baseX, inst.topY, inst.baseZ],
          count: 8,
          color: 0xfff4c8,
          speed: 3.4,
          spread: 0.9,
          lifeMs: 480,
          gravity: -2.4,
          size: 0.2,
        });
        this.spawnRing(inst.baseX, inst.topY + 0.02, inst.baseZ, 0.16);
      }
    }
  }

  private spawnRing(x: number, y: number, z: number, from: number): void {
    const mat = new MeshBasicMaterial({
      color: LOOKS[this.sceneId].gold,
      transparent: true,
      opacity: 0.9,
      side: 2,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const mesh = new Mesh(this.ringGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(Math.max(0.05, from));
    this.ringRoot.add(mesh);
    this.rings.push({ mesh, mat, age: 0, dur: 0.62, grow: 1.35, from: Math.max(0.05, from) });
  }

  /** 显示提示：在首个实例处点亮脉冲金环 + 垂直光柱（持续 seconds，超时自隐）。 */
  setHint(itemId: string | null, seconds = 3): void {
    if (!itemId) {
      this.hintId = null;
      this.hintT = 0;
      this.hintRootHide();
      return;
    }
    const list = this.byItem.get(itemId) ?? [];
    if (list.length === 0) return;
    const inst = list[0]!;
    if (!this.hintBeam) {
      const geo = new CylinderGeometry(0.09, 0.16, 2.7, 16, 1, true);
      this.hintBeamMat = new MeshBasicMaterial({
        color: LOOKS[this.sceneId].gold,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        blending: AdditiveBlending,
        side: 2,
      });
      this.fxMats.push(this.hintBeamMat);
      this.hintBeam = new Mesh(geo, this.hintBeamMat);
      this.hintBeam.name = 'hd-hint-beam';
      this.world.add(this.hintBeam);
    }
    if (!this.hintRing) {
      const geo = new RingGeometry(0.82, 1.0, 44);
      this.hintRingMat = new MeshBasicMaterial({
        color: LOOKS[this.sceneId].gold,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: AdditiveBlending,
        side: 2,
      });
      this.fxMats.push(this.hintRingMat);
      this.hintRing = new Mesh(geo, this.hintRingMat);
      this.hintRing.name = 'hd-hint-ring';
      this.world.add(this.hintRing);
    }
    const y = inst.topY + 0.04;
    this.hintBeam.position.set(inst.baseX, y + 1.35, inst.baseZ);
    this.hintBeam.visible = true;
    (this.hintBeam.material as MeshBasicMaterial).color.setHex(LOOKS[this.sceneId].gold);
    this.hintRing.position.set(inst.baseX, y, inst.baseZ);
    this.hintRing.visible = true;
    (this.hintRing.material as MeshBasicMaterial).color.setHex(LOOKS[this.sceneId].gold);
    this.hintId = itemId;
    this.hintDur = Math.max(0.2, seconds);
    this.hintT = this.hintDur;
  }

  hintItem(): string | null {
    return this.hintId;
  }

  /** 误点反馈：镜头轻震 + 红橙粒子。 */
  wrongFeedback(x: number, y: number): void {
    this.shake = this.reducedMotion ? 0 : 1;
    const hit = this.pickAt(x, y);
    const pos: [number, number, number] = hit ? hit.point : [0, 0.9, 0.4];
    if (!this.reducedMotion) {
      this.fx.emit({ position: pos, count: 10, color: 0xff6b5a, speed: 1.8, spread: 0.7, lifeMs: 400, gravity: -3.2, size: 0.13 });
    }
  }

  setTargets(targets: readonly SceneTargetLike[] | null): void {
    // 清除旧标记
    for (const m of this.markers.values()) this.markerRoot.remove(m.mesh);
    this.markers.clear();
    if (!targets) return;
    for (const t of targets) {
      if (t.found) this.markFound(t.id, false);
    }
  }

  // ------------------------------------------------------------------------- 拾取 / 投影

  pickAt(clientX: number, clientY: number): PickHit | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) return null;
    this.camera.updateMatrixWorld(true);
    this.raycaster.setFromCamera(new Vector2(nx, ny), this.camera);
    const hits = this.raycaster.intersectObjects(this.itemRoot.children, true);
    for (const h of hits) {
      let cur: Object3D | null = h.object;
      while (cur && typeof cur.userData.itemId !== 'string') cur = cur.parent;
      if (cur && typeof cur.userData.itemId === 'string') {
        return {
          itemId: cur.userData.itemId,
          x: clientX,
          y: clientY,
          point: [h.point.x, h.point.y, h.point.z],
        };
      }
    }
    return null;
  }

  /** 物品锚点屏幕坐标（标记上方，供飘字）。 */
  projectItem(itemId: string): { x: number; y: number; visible: boolean } | null {
    const inst = (this.byItem.get(itemId) ?? [])[0];
    if (!inst) return null;
    this.camera.updateMatrixWorld(true);
    this.tmpV.set(inst.baseX, inst.topY + 0.2, inst.baseZ).project(this.camera);
    return {
      x: (this.tmpV.x * 0.5 + 0.5) * this.width,
      y: (-this.tmpV.y * 0.5 + 0.5) * this.height,
      visible: this.tmpV.z < 1,
    };
  }

  projectWorld(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    this.camera.updateMatrixWorld(true);
    this.tmpV.set(x, y, z).project(this.camera);
    return { x: (this.tmpV.x * 0.5 + 0.5) * this.width, y: (-this.tmpV.y * 0.5 + 0.5) * this.height, visible: this.tmpV.z < 1 };
  }

  // ------------------------------------------------------------------------- 相机 / 视口

  setView(view: SceneView): void {
    const mode = view === 'menu' ? 'menu' : 'play';
    const prev = this.view === 'menu' ? 'menu' : 'play';
    this.view = view;
    if (mode !== prev) {
      this.applyViewOffset();
      this.fitDist = this.computeFit();
      if (mode === 'menu') {
        this.ttx = 0;
        this.tty = this.baseTargetY;
      }
    }
  }

  onResize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.applyViewOffset();
    this.fitDist = this.computeFit();
    this.applyCameraNow();
  }

  private applyViewOffset(): void {
    const w = this.width;
    const h = this.height;
    const portrait = h >= w;
    const aspect = w / h;
    this.camera.fov = portrait ? 40 : aspect < 1.25 ? 42 : 36;
    let shiftX = 0;
    let shiftY = 0;
    const menu = this.view === 'menu';
    if (menu) {
      if (portrait) shiftY = h * 0.075;
      else {
        shiftX = w * 0.115;
        shiftY = h * 0.01;
      }
    }
    this.camera.setViewOffset(w, h, Math.round(shiftX), Math.round(shiftY), w, h);
    this.camera.updateProjectionMatrix();
  }

  private fitPads(mode: 'menu' | 'play'): { top: number; bottom: number; left: number; right: number } {
    const w = this.width;
    const h = this.height;
    const portrait = h >= w;
    const short = !portrait && h <= 520;
    if (mode === 'menu') {
      if (portrait) return { top: Math.round(h * 0.17), bottom: Math.round(h * 0.47), left: 10, right: 10 };
      return { top: 48, bottom: 44, left: Math.max(10, w * 0.02), right: Math.round(w * 0.41) };
    }
    if (portrait) return { top: 156, bottom: Math.round(Math.min(270, Math.max(210, h * 0.27))), left: 10, right: 10 };
    return { top: short ? 58 : 70, bottom: short ? 106 : 122, left: Math.max(10, w * 0.025), right: Math.max(10, w * 0.025) };
  }

  private rectAtDistance(d: number, az: number, el: number): { left: number; right: number; top: number; bottom: number } {
    const ce = Math.cos(el);
    this.camera.position.set(this.tx + Math.sin(az) * ce * d, this.ty + Math.sin(el) * d, Math.cos(az) * ce * d);
    this.camera.lookAt(this.tx, this.ty, 0);
    this.camera.updateMatrixWorld(true);
    const w = this.width;
    const h = this.height;
    const rect = { left: w, right: 0, top: h, bottom: 0 };
    for (const p of ROOM_CORNERS) {
      const v = this.tmpV.set(p[0], p[1], p[2]).project(this.camera);
      const x = ((v.x + 1) / 2) * w;
      const y = ((1 - v.y) / 2) * h;
      rect.left = Math.min(rect.left, x);
      rect.right = Math.max(rect.right, x);
      rect.top = Math.min(rect.top, y);
      rect.bottom = Math.max(rect.bottom, y);
    }
    return rect;
  }

  private computeFit(): number {
    const w = this.width;
    const h = this.height;
    const mode = this.view === 'menu' ? 'menu' : 'play';
    const pads = this.fitPads(mode);
    const marginX = Math.max(8, w * 0.015);
    const minLeft = pads.left + marginX - 2;
    const maxRight = w - pads.right - marginX + 2;
    const minTop = Math.max(10, pads.top - 6);
    const maxBottom = h - Math.max(10, pads.bottom - 6);
    const az = this.tAz;
    const el = this.tEl;
    let lo = 3;
    let hi = 70;
    for (let i = 0; i < 26; i += 1) {
      const mid = (lo + hi) * 0.5;
      const r = this.rectAtDistance(mid, az, el);
      const ok = r.left >= minLeft && r.right <= maxRight && r.top >= minTop && r.bottom <= maxBottom;
      if (ok) hi = mid;
      else lo = mid;
    }
    return hi;
  }

  private applyCameraNow(): void {
    const d = this.fitDist * this.zoom;
    const ce = Math.cos(this.el);
    const sx = this.shake > 0 ? Math.sin(this.time * 71) * 0.06 * this.shake : 0;
    const sy = this.shake > 0 ? Math.cos(this.time * 59) * 0.045 * this.shake : 0;
    this.camera.position.set(this.tx + Math.sin(this.az) * ce * d + sx, this.ty + Math.sin(this.el) * d + sy, Math.cos(this.az) * ce * d);
    this.camera.lookAt(this.tx, this.ty, 0);
    this.camera.updateMatrixWorld(true);
  }

  resetView(): void {
    this.tAz = 0;
    this.tEl = this.view === 'menu' ? 0.4 : 0.44;
    this.tZoom = this.magnifier ? MAG_ZOOM : 1;
    this.ttx = 0;
    this.tty = this.baseTargetY;
  }

  setMagnifier(on: boolean): void {
    this.magnifier = on;
    this.tZoom = on ? MAG_ZOOM : 1;
    if (!on) {
      this.ttx = 0;
      this.tty = this.baseTargetY;
    }
  }

  isMagnifier(): boolean {
    return this.magnifier;
  }

  getViewState(): { az: number; el: number; zoom: number; fitDist: number; tx: number; ty: number } {
    return {
      az: Math.round(this.tAz * 1000) / 1000,
      el: Math.round(this.tEl * 1000) / 1000,
      zoom: Math.round(this.tZoom * 1000) / 1000,
      fitDist: Math.round(this.fitDist * 100) / 100,
      tx: Math.round(this.ttx * 100) / 100,
      ty: Math.round(this.tty * 100) / 100,
    };
  }

  // ------------------------------------------------------------------------- 指针交互

  private onPointerDown = (e: PointerEvent): void => {
    if (this.disposed) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() });
    this.dragging = false;
    if (this.pointers.size === 2) this.pinchDist = this.currentPinchDist();
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  private currentPinchDist(): number {
    const arr = [...this.pointers.values()];
    if (arr.length < 2) return 0;
    return Math.hypot(arr[0]!.x - arr[1]!.x, arr[0]!.y - arr[1]!.y);
  }

  private onPointerMove = (e: PointerEvent): void => {
    const rec = this.pointers.get(e.pointerId);
    if (!rec) return;
    const dx = e.clientX - rec.x;
    const dy = e.clientY - rec.y;
    rec.x = e.clientX;
    rec.y = e.clientY;
    if (this.pointers.size >= 2) {
      const d = this.currentPinchDist();
      if (this.pinchDist > 0 && d > 0) {
        this.tZoom = clamp(this.tZoom * (this.pinchDist / d), ZOOM_MIN, ZOOM_MAX);
        if (this.tZoom >= 0.94) {
          this.ttx = 0;
          this.tty = this.baseTargetY;
        }
      }
      this.pinchDist = d;
      this.dragging = true;
      return;
    }
    const moved = Math.hypot(e.clientX - rec.sx, e.clientY - rec.sy);
    if (moved < 7) return;
    this.dragging = true;
    if (this.tZoom < 0.94) {
      // 近景平移（放大镜 / 双指放大后）
      const k = 0.0065 * this.fitDist * this.tZoom;
      this.ttx = clamp(this.ttx - dx * k, -2.7, 2.7);
      this.tty = clamp(this.tty + dy * k * 0.9, 0.35, 3.4);
    } else {
      this.tAz = clamp(this.tAz - dx * 0.0052, -0.62, 0.62);
      this.tEl = clamp(this.tEl + dy * 0.0038, 0.2, 0.78);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    const rec = this.pointers.get(e.pointerId);
    if (!rec) return;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinchDist = 0;
    const dt = performance.now() - rec.t;
    const moved = Math.hypot(e.clientX - rec.sx, e.clientY - rec.sy);
    if (this.pointers.size === 0) this.dragging = false;
    if (e.type === 'pointercancel') return;
    if (this.pointers.size === 0 && moved < 8 && dt < 420) {
      const hit = this.pickAt(e.clientX, e.clientY);
      this.onPick?.(hit, e.clientX, e.clientY);
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const f = e.deltaY > 0 ? 1.09 : 0.92;
    this.tZoom = clamp(this.tZoom * f, ZOOM_MIN, ZOOM_MAX);
    if (this.tZoom >= 0.94) {
      this.ttx = 0;
      this.tty = this.baseTargetY;
    }
  };

  // ------------------------------------------------------------------------- 帧更新

  update(dt: number, view: SceneView, time: number): void {
    this.time = time;
    if (this.view !== view) this.setView(view);
    const step = Math.min(0.05, Math.max(0, dt));
    // 相机平滑
    const k = this.reducedMotion ? 1 : 1 - Math.exp(-step * 13);
    this.az += (this.tAz - this.az) * k;
    this.el += (this.tEl - this.el) * k;
    this.zoom += (this.tZoom - this.zoom) * k;
    this.tx += (this.ttx - this.tx) * k;
    this.ty += (this.tty - this.ty) * k;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - step * 4.2);
    const menuSway = this.view === 'menu' && !this.reducedMotion ? Math.sin(time * 0.22) * 0.075 : 0;
    const savedAz = this.az;
    this.az = savedAz + menuSway;
    this.applyCameraNow();
    this.az = savedAz;

    // 物品弹跳
    for (const inst of this.instances) {
      if (inst.bounce > 0) {
        inst.bounce = Math.max(0, inst.bounce - step * 2.8);
        const t = 1 - inst.bounce;
        const hop = Math.sin(Math.min(1, t * 1.15) * Math.PI) * (inst.onShelf ? 0.1 : 0.16);
        const s = inst.baseScale * (1 + Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.12);
        inst.root.position.y = inst.baseY + hop;
        inst.root.scale.setScalar(s);
        if (inst.bounce === 0) {
          inst.root.position.y = inst.baseY;
          inst.root.scale.setScalar(inst.baseScale);
        }
      }
    }

    // 找到标记旋转浮动（面向镜头自转的八角星）
    const camQ = this.camera.quaternion;
    for (const m of this.markers.values()) {
      const bob = this.reducedMotion ? 0 : Math.sin(time * 2.6 + m.phase) * 0.05;
      m.mesh.position.y = m.baseY + bob;
      m.mesh.quaternion.copy(camQ);
      m.mesh.rotateY(time * 1.6 + m.phase);
    }

    // 扩散光环
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i]!;
      r.age += step;
      const p = Math.min(1, r.age / r.dur);
      const e = 1 - (1 - p) * (1 - p);
      const s = r.from + (r.grow - r.from) * e;
      r.mesh.scale.setScalar(s);
      r.mesh.quaternion.copy(camQ);
      r.mat.opacity = 0.9 * (1 - p);
      if (p >= 1) {
        this.ringRoot.remove(r.mesh);
        r.mat.dispose();
        this.rings.splice(i, 1);
      }
    }

    // 提示光柱 / 光环
    if (this.hintId && this.hintT > 0) {
      this.hintT = Math.max(0, this.hintT - step);
      const pulse = 0.72 + 0.28 * Math.sin(time * 6.2);
      const fade = Math.min(1, this.hintT / 0.35);
      if (this.hintBeamMat) this.hintBeamMat.opacity = 0.34 * pulse * fade;
      if (this.hintBeam) this.hintBeam.rotation.y = time * 0.8;
      if (this.hintRing) {
        this.hintRing.quaternion.copy(camQ);
        const s = 0.55 + 0.18 * Math.sin(time * 5.2);
        this.hintRing.scale.setScalar(s);
      }
      if (this.hintRingMat) this.hintRingMat.opacity = 0.86 * fade;
      if (this.hintT <= 0) {
        this.hintId = null;
        this.hintRootHide();
      }
    }

    // 点光呼吸
    const look = LOOKS[this.sceneId];
    for (let i = 0; i < this.pointLights.length; i += 1) {
      const base = look.points[i]?.intensity ?? 8;
      const fl = this.reducedMotion ? 1 : 1 + 0.06 * Math.sin(time * (3.1 + i * 0.9) + i * 1.7) + 0.03 * Math.sin(time * 7.7 + i);
      this.pointLights[i]!.intensity = base * fl * (this.hintId ? 1.04 : 1);
    }

    // 尘埃粒子
    if (!this.reducedMotion && this.stage.quality !== 'smooth') {
      this.dustAcc += step;
      const interval = this.stage.quality === 'ultra' ? 0.26 : 0.48;
      if (this.dustAcc >= interval) {
        this.dustAcc = 0;
        const a = (time * 1.31) % (Math.PI * 2);
        const accent = this.sceneId === 'sub' ? 0x8fe8ff : look.accent;
        this.fx.emit({
          position: [-2.6 + Math.cos(a) * 4.4, 0.3 + ((time * 0.37) % 1) * 2.4, -1.6 + Math.sin(a * 1.7) * 2.6],
          count: 1,
          color: accent,
          speed: 0.16,
          spread: 0.5,
          lifeMs: 4200,
          gravity: 0.08,
          size: 0.065,
        });
      }
    }
    this.fx.update(dt * 1000);
  }

  // ------------------------------------------------------------------------- 调试

  debugStats(): SceneDebugStats {
    const st = this.stage.getStats();
    const cam = this.camera.position;
    return {
      theme: this.sceneId,
      calls: st.calls,
      triangles: st.triangles,
      textures: st.textures,
      geometries: st.geometries,
      props: this.instances.length + this.furnitureRoot.children.length + this.shellRoot.children.length,
      lights: 3 + this.pointLights.length,
      quality: st.quality,
      dpr: st.dpr,
      postfx: st.postfx,
      cam: [Math.round(cam.x * 100) / 100, Math.round(cam.y * 100) / 100, Math.round(cam.z * 100) / 100],
    };
  }

  debugWorld(): Record<string, unknown> {
    const counts: Record<string, number> = {};
    for (const inst of this.instances) if (inst.itemId) counts[inst.itemId] = (counts[inst.itemId] ?? 0) + 1;
    const allTargetsPresent = SCENE_ITEMS[this.sceneId].every((id) => (counts[id] ?? 0) >= 2);
    const first = this.instances[0];
    const firstProj = first ? this.projectWorld(first.baseX, first.topY, first.baseZ) : null;
    return {
      scene: this.sceneId,
      view: this.view,
      instances: this.instances.length,
      furniture: this.furnitureRoot.children.length,
      itemCounts: counts,
      allTargetsPresent,
      missing: SCENE_ITEMS[this.sceneId].filter((id) => (counts[id] ?? 0) < 2),
      markers: [...this.markers.keys()],
      hintId: this.hintId,
      hintT: Math.round(this.hintT * 100) / 100,
      magnifier: this.magnifier,
      orbit: this.getViewState(),
      rings: this.rings.length,
      firstAnchor: firstProj ? { x: Math.round(firstProj.x), y: Math.round(firstProj.y), visible: firstProj.visible } : null,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    (this as unknown as { disposed: boolean }).disposed = true;
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerUp);
    canvas.removeEventListener('wheel', this.onWheel);
    this.sceneToken += 1;
    try {
      this.stage.scene.remove(this.world);
    } catch {
      /* ignore */
    }
    this.clearScene();
    this.clearFeedback();
    if (this.hintBeam) {
      this.world.remove(this.hintBeam);
      this.hintBeam.geometry.dispose();
      this.hintBeam = null;
    }
    if (this.hintRing) {
      this.world.remove(this.hintRing);
      this.hintRing.geometry.dispose();
      this.hintRing = null;
    }
    for (const m of this.fxMats.splice(0)) m.dispose();
    this.ringGeo.dispose();
    this.markerGeo.dispose();
    for (const t of this.textures.values()) {
      try {
        t.dispose();
      } catch {
        /* ignore */
      }
    }
    this.textures.clear();
    this.fx.dispose();
  }
}