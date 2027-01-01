// kart-lap 3D 场景：三主题闭合赛道（程序化路面/路肩/护栏 + ComfyUI 天空/路面/法线/横幅贴图）、
// 22 件 Blender 原创 GLB 布景、4 辆可换色卡丁车（轮子独立转动 / 漂移侧滑 / 加速尾焰 / 高亮光圈）、
// 加速带箭头、起点格子线、太阳/月亮与 Bloom 氛围、追尾与主菜单环绕双机位。
// 直接挂在共享渲染底座 @games3d/render 的 Stage3D 上（ACES + SSAO + Bloom + SMAA + 影棚 HDRI IBL）。

import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  Object3D,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Raycaster,
  RepeatWrapping,
  RingGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  type Material,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';
import type { LoadedGlb, Stage3D } from '@games3d/render';
import {
  KART_TRACKS,
  getTrack,
  sampleTrack,
  type KartState,
  type KartTrackId,
  type RaceState,
  type TrackLayout,
} from '@games3d/kernel-kart-lap';
import {
  assetUrl,
  bannerTextureUrl,
  modelUrl,
  roadNormalUrl,
  roadTextureUrl,
  skyTextureUrl,
} from './options.js';

export type ScenePhase = 'menu' | 'race';

export interface SceneDebugStats {
  track: KartTrackId;
  variant: string;
  calls: number;
  triangles: number;
  textures: number;
  geometries: number;
  props: number;
  karts: number;
  lights: number;
  quality: string;
  dpr: number;
  postfx: boolean;
  cam: [number, number, number];
}

interface ThemeLook {
  variant: 'coast' | 'neon' | 'snow';
  sky: number;
  fog: number;
  fogDensity: number;
  ground: number;
  hemiSky: number;
  hemiGround: number;
  hemiInt: number;
  keyColor: number;
  keyInt: number;
  rimColor: number;
  rimInt: number;
  exposure: number;
  bloom: { strength: number; radius: number; threshold: number };
  sun: number;
  sunDir: [number, number, number];
  flame: number;
  padA: string;
  padB: string;
  wall: number;
  wallEmissive: number;
  wallEmissiveIntensity: number;
  railEmissive: number;
  railEmissiveIntensity: number;
  curbA: number;
  curbB: number;
  skyRot: number;
  skyOffsetY: number;
}

const LOOKS: Record<KartTrackId, ThemeLook> = {
  coast: {
    variant: 'coast',
    sky: 0xffc488,
    fog: 0xf3a878,
    fogDensity: 0.0022,
    ground: 0xe4bd84,
    hemiSky: 0xfff0d8,
    hemiGround: 0xa87446,
    hemiInt: 0.78,
    keyColor: 0xffe0b0,
    keyInt: 2.35,
    rimColor: 0x8ec9ff,
    rimInt: 0.8,
    exposure: 1.0,
    bloom: { strength: 0.26, radius: 0.6, threshold: 0.88 },
    sun: 0xfff0c0,
    sunDir: [-0.52, 0.17, -1],
    flame: 0xffa040,
    padA: '#ffd54a',
    padB: '#ff7a2f',
    wall: 0xf4e6cf,
    wallEmissive: 0x000000,
    wallEmissiveIntensity: 0,
    railEmissive: 0xff6b4a,
    railEmissiveIntensity: 0.25,
    curbA: 0xff6b57,
    curbB: 0xfff1dc,
    skyRot: 0.0,
    skyOffsetY: -0.28,
  },
  neon: {
    variant: 'neon',
    sky: 0x17123f,
    fog: 0x0e0c2a,
    fogDensity: 0.0024,
    ground: 0x11132b,
    hemiSky: 0x8f7bff,
    hemiGround: 0x141232,
    hemiInt: 0.62,
    keyColor: 0xcfd0ff,
    keyInt: 1.7,
    rimColor: 0xff4fd8,
    rimInt: 1.05,
    exposure: 0.98,
    bloom: { strength: 0.4, radius: 0.55, threshold: 0.86 },
    sun: 0xd9ccff,
    sunDir: [0.32, 0.3, -1],
    flame: 0x35f2ff,
    padA: '#2ef2ff',
    padB: '#ff3fd8',
    wall: 0x241f5c,
    wallEmissive: 0x3a22cc,
    wallEmissiveIntensity: 0.2,
    railEmissive: 0x2ef2ff,
    railEmissiveIntensity: 0.85,
    curbA: 0x2ef2ff,
    curbB: 0x1c1a44,
    skyRot: 0.0,
    skyOffsetY: -0.29,
  },
  snow: {
    variant: 'snow',
    sky: 0x9dc6ff,
    fog: 0xb8d6f6,
    fogDensity: 0.00135,
    ground: 0xe6f1fd,
    hemiSky: 0xe4f0ff,
    hemiGround: 0x9bb9db,
    hemiInt: 0.74,
    keyColor: 0xfff2dc,
    keyInt: 2.05,
    rimColor: 0x86ccff,
    rimInt: 1.05,
    exposure: 0.98,
    bloom: { strength: 0.22, radius: 0.58, threshold: 0.9 },
    sun: 0xfff7e6,
    sunDir: [0.36, 0.24, -1],
    flame: 0x9fe4ff,
    padA: '#9fe9ff',
    padB: '#3f8cff',
    wall: 0xdbe9f8,
    wallEmissive: 0x000000,
    wallEmissiveIntensity: 0,
    railEmissive: 0x3f8cff,
    railEmissiveIntensity: 0.35,
    curbA: 0x3f8cff,
    curbB: 0xf6fbff,
    skyRot: 0.0,
    skyOffsetY: -0.29,
  },
};

const KART_COLORS = ['#ff5a4e', '#3fa9ff', '#ffd23f', '#a06bff'];
const WHEEL_NAMES = ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'] as const;
const TRACK_FALLBACK = { coast: 0, neon: 1, snow: 2 } as Record<KartTrackId, number>;

interface WheelRef {
  node: Object3D;
  front: boolean;
}

interface KartVisual {
  id: number;
  root: Group;
  wheels: WheelRef[];
  flame: Mesh | null;
  ring: Mesh | null;
  drift: Points | null;
  yaw: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function headingOf(tx: number, tz: number): number {
  return Math.atan2(-tx, -tz);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export interface KartSceneOptions {
  stage: Stage3D;
  assets: Map<string, LoadedGlb>;
  width: number;
  height: number;
  reducedMotion: boolean;
}

export class KartScene {
  readonly stage: Stage3D;
  readonly scene: Stage3D['scene'];
  private readonly stageRef: Stage3D;
  private readonly camera: PerspectiveCamera;
  private readonly renderer: WebGLRenderer;
  private readonly assets: Map<string, LoadedGlb>;
  private readonly sceneObj: Stage3D['scene'];
  private reducedMotion: boolean;

  private trackId: KartTrackId = 'coast';
  private track: TrackLayout = getTrack('coast');
  private look: ThemeLook = LOOKS.coast;
  private token = 0;
  private worldRoot: Group | null = null;
  private matCache = new Map<string, Material>();
  private trackMats: Material[] = [];
  private geoDisposables: BufferGeometry[] = [];
  private extraTextures: Texture[] = [];
  private texCache = new Map<string, Texture>();
  private texPending = new Map<string, Promise<Texture | null>>();
  private bannerTex: Texture | null = null;
  private propCount = 0;
  private karts = new Map<number, KartVisual>();
  private ready = false;

  private keyDir = new Vector3(-0.5, 0.9, 0.42).normalize();
  private rimDir = new Vector3(0.55, 0.4, -0.6).normalize();
  private camPos = new Vector3();
  private camLook = new Vector3();
  private camInit = false;
  private fovCur = 60;
  private tmpKey = new Vector3();
  private tmpRim = new Vector3();
  private tmpV = new Vector3();

  constructor(opts: KartSceneOptions) {
    this.stageRef = opts.stage;
    this.stage = opts.stage;
    this.camera = opts.stage.camera;
    this.renderer = opts.stage.renderer;
    this.sceneObj = opts.stage.scene;
    this.scene = this.sceneObj;
    this.assets = opts.assets;
    this.reducedMotion = opts.reducedMotion;
    // Stage3D 默认相机远裁 200，天穹半径 330 / 远景布景会被裁掉 → 卡丁车开放赛道需要更远的视线
    this.camera.far = 720;
    this.camera.near = 0.3;
    this.camera.updateProjectionMatrix();

    const L = opts.stage.lights;
    L.key.castShadow = true;
    L.key.shadow.camera.left = -40;
    L.key.shadow.camera.right = 40;
    L.key.shadow.camera.top = 40;
    L.key.shadow.camera.bottom = -40;
    L.key.shadow.camera.near = 1;
    L.key.shadow.camera.far = 170;
    L.key.shadow.bias = -0.0005;
    L.key.shadow.normalBias = 0.045;
    if (this.renderer.capabilities.maxTextureSize >= 2048) L.key.shadow.mapSize.set(2048, 2048);
    L.key.shadow.camera.updateProjectionMatrix();
    this.sceneObj.add(L.key.target);
    this.sceneObj.add(L.rim.target);
  }

  isReady(): boolean {
    return this.ready;
  }

  currentTrack(): KartTrackId {
    return this.trackId;
  }

  getTrackLayout(): TrackLayout {
    return this.track;
  }

  // ------------------------------------------------------------------------- 贴图 / 轨道切换

  private loadTex(url: string, srgb: boolean, repeatX: number, repeatY: number): Promise<Texture | null> {
    const hit = this.texCache.get(url);
    if (hit) return Promise.resolve(hit);
    const pend = this.texPending.get(url);
    if (pend) return pend;
    const p = new Promise<Texture | null>((resolve) => {
      const loader = new TextureLoader();
      loader.load(
        assetUrl(url),
        (tex) => {
          tex.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
          tex.wrapS = RepeatWrapping;
          tex.wrapT = RepeatWrapping;
          tex.repeat.set(repeatX, repeatY);
          tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
          tex.needsUpdate = true;
          this.texCache.set(url, tex);
          this.texPending.delete(url);
          resolve(tex);
        },
        undefined,
        () => {
          this.texPending.delete(url);
          resolve(null);
        },
      );
    });
    this.texPending.set(url, p);
    return p;
  }

  /** 切换到指定主题赛道：加载 4 张 ComfyUI 贴图并重建整条赛道与布景；可重复调用（幂等）。 */
  async setTrack(id: KartTrackId): Promise<void> {
    if (!(KART_TRACKS as readonly string[]).includes(id)) id = 'coast';
    this.trackId = id;
    this.look = LOOKS[id];
    const token = ++this.token;
    this.ready = false;
    const [sky, road, normal, banner] = await Promise.all([
      this.loadTex(skyTextureUrl(id), true, 1, 1),
      // 路面贴图由 makeRoadTexture 合成（U 横跨路宽 / V 沿赛道 7m 一格），此处 repeat 必须为 1
      this.loadTex(roadTextureUrl(id), true, 1, 1),
      this.loadTex(roadNormalUrl(id), false, 1, 1),
      this.loadTex(bannerTextureUrl(id), true, 1, 1),
    ]);
    if (token !== this.token) return;

    this.disposeWorld();
    this.track = getTrack(id);
    this.bannerTex = banner;
    this.applyTheme(this.look);
    this.buildWorld(id, sky, road, normal, banner);
    this.ready = true;
  }

  private applyTheme(look: ThemeLook): void {
    try {
      this.stageRef.setAtmosphere({
        background: look.sky,
        fogColor: look.fog,
        fogDensity: look.fogDensity,
        exposure: look.exposure,
        environmentIntensity: look.variant === 'neon' ? 0.72 : 0.92,
        hemi: { sky: look.hemiSky, ground: look.hemiGround, intensity: look.hemiInt },
        key: { color: look.keyColor, intensity: look.keyInt, position: [-30, 46, 26] },
        rim: { color: look.rimColor, intensity: look.rimInt, position: [30, 26, -34] },
        bloom: look.bloom,
      });
    } catch {
      /* 后处理链未就绪时静默 */
    }
  }

  // ------------------------------------------------------------------------- 世界搭建

  private buildWorld(id: KartTrackId, sky: Texture | null, road: Texture | null, normal: Texture | null, banner: Texture | null): void {
    const track = this.track;
    const look = this.look;
    const root = new Group();
    root.name = `world-${id}`;
    this.worldRoot = root;
    this.sceneObj.add(root);
    this.propCount = 0;

    // 1) 天空穹顶 + 太阳/月亮（ComfyUI 全景天空：底部约 22% 是海面/地平线，offset.y 把画面地平线对齐球体赤道）
    if (sky) {
      const skyTex = sky.clone();
      this.extraTextures.push(skyTex);
      skyTex.needsUpdate = true;
      skyTex.wrapS = RepeatWrapping;
      skyTex.wrapT = RepeatWrapping;
      skyTex.repeat.set(1, 1);
      // 全景图中心（落日 / 天际线 / 雪山主峰）对齐到起点直道前进方向，发车向前看正对主景
      const s0 = track.samples[0]!;
      const phi0 = Math.atan2(s0.tz, -s0.tx);
      skyTex.offset.x = 0.5 - phi0 / (2 * Math.PI) + look.skyRot;
      skyTex.offset.y = look.skyOffsetY;
      const domeGeo = new SphereGeometry(460, 48, 24);
      const domeMat = new MeshBasicMaterial({ map: skyTex, side: BackSide, fog: false, depthWrite: false, toneMapped: true });
      const dome = new Mesh(domeGeo, domeMat);
      dome.name = 'sky-dome';
      dome.renderOrder = -10;
      root.add(dome);
      this.geoDisposables.push(domeGeo);
      this.trackMats.push(domeMat);
    }
    {
      const d = new Vector3(...look.sunDir).normalize();
      const sunGeo = new SphereGeometry(look.variant === 'neon' ? 13 : 16, 24, 16);
      const sunMat = new MeshBasicMaterial({ color: look.sun, fog: false, toneMapped: false });
      const sun = new Mesh(sunGeo, sunMat);
      sun.position.copy(d).multiplyScalar(275);
      root.add(sun);
      const haloGeo = new SphereGeometry(look.variant === 'neon' ? 26 : 30, 20, 12);
      const haloMat = new MeshBasicMaterial({ color: look.sun, transparent: true, opacity: look.variant === 'neon' ? 0.16 : 0.2, fog: false, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
      const halo = new Mesh(haloGeo, haloMat);
      halo.position.copy(sun.position);
      root.add(halo);
      this.geoDisposables.push(sunGeo, haloGeo);
      this.trackMats.push(sunMat, haloMat);
    }

    // 2) 地面（程序化主题地表贴图；coast 为沙滩岛 + 外圈海面）
    {
      const gTex = this.makeGroundTexture(id);
      this.extraTextures.push(gTex);
      const groundRadius = id === 'coast' ? 128 : 420;
      const gGeo = new CircleGeometry(groundRadius, 64);
      gGeo.rotateX(-Math.PI / 2);
      const gMat = new MeshStandardMaterial({
        color: 0xffffff,
        map: gTex,
        roughness: id === 'neon' ? 0.62 : 0.92,
        metalness: id === 'neon' ? 0.22 : 0,
        envMapIntensity: 0.35,
      });
      const ground = new Mesh(gGeo, gMat);
      // 地面压到路面下方 12cm：兼顾 16/24 位深度精度与避免 z-fighting
      ground.position.set(0, -0.12, 0);
      ground.receiveShadow = true;
      ground.name = 'ground';
      root.add(ground);
      this.geoDisposables.push(gGeo);
      this.trackMats.push(gMat);

      if (id === 'coast') {
        // 环岛海面：低粗糙度 + 环境反射 + 半透明浪线贴图
        const seaTex = this.makeSeaTexture();
        this.extraTextures.push(seaTex);
        const seaGeo = new RingGeometry(groundRadius - 3, 690, 72, 1);
        seaGeo.rotateX(-Math.PI / 2);
        const seaMat = new MeshStandardMaterial({
          color: 0xffffff,
          map: seaTex,
          roughness: 0.16,
          metalness: 0.35,
          envMapIntensity: 1.15,
          emissive: new Color(0x1b3a6b),
          emissiveIntensity: 0.25,
        });
        const sea = new Mesh(seaGeo, seaMat);
        sea.position.set(0, -0.14, 0);
        sea.name = 'ocean';
        root.add(sea);
        this.geoDisposables.push(seaGeo);
        this.trackMats.push(seaMat);
      }
    }

    // 3) 路面（ComfyUI 材质颗粒 + 程序化赛道标线合成 1024² 贴图 + ComfyUI 法线）
    {
      const geo = this.buildRoadGeo(track);
      const roadTex = this.makeRoadTexture(id, road);
      this.extraTextures.push(roadTex);
      const mat = new MeshStandardMaterial({
        color: 0xffffff,
        map: roadTex,
        side: DoubleSide,
        normalMap: normal ?? undefined,
        normalScale: normal ? new Vector2(0.55, 0.55) : undefined,
        roughness: id === 'snow' ? 0.56 : id === 'neon' ? 0.42 : 0.78,
        metalness: id === 'neon' ? 0.16 : id === 'snow' ? 0.08 : 0.03,
        envMapIntensity: id === 'neon' ? 0.7 : 0.45,
        emissive: id === 'neon' ? new Color(0x8a6bff) : new Color(0x000000),
        emissiveMap: id === 'neon' ? roadTex : null,
        emissiveIntensity: id === 'neon' ? 0.12 : 0,
      });
      const mesh = new Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.name = 'road';
      root.add(mesh);
      this.geoDisposables.push(geo);
      this.trackMats.push(mat);
    }

    // 4) 路肩（条带换色）
    {
      const hw = track.halfWidth;
      for (const side of [-1, 1] as const) {
        const geo = this.buildStripGeo(track, side * hw, side * (hw + 0.62), 0.05, look.curbA, look.curbB);
        const mat = new MeshStandardMaterial({
          color: 0xffffff,
          vertexColors: true,
          roughness: 0.55,
          metalness: 0.02,
          side: DoubleSide,
          emissive: look.variant === 'neon' ? new Color(look.curbA) : new Color(0x000000),
          emissiveIntensity: look.variant === 'neon' ? 0.55 : 0,
        });
        const mesh = new Mesh(geo, mat);
        mesh.receiveShadow = true;
        mesh.name = 'curb';
        root.add(mesh);
        this.geoDisposables.push(geo);
        this.trackMats.push(mat);
      }
    }

    // 5) 护栏（下墙 + 顶轨，霓虹主题自发光）
    {
      const hw = track.halfWidth;
      for (const side of [-1, 1] as const) {
        const lat = side * (hw + 0.7);
        const wallGeo = this.buildWallGeo(track, lat, 0, 0.6);
        const wallMat = new MeshStandardMaterial({
          color: look.wall,
          roughness: 0.6,
          metalness: look.variant === 'neon' ? 0.35 : 0.05,
          side: DoubleSide,
          emissive: new Color(look.wallEmissive),
          emissiveIntensity: look.wallEmissiveIntensity,
          envMapIntensity: 0.4,
        });
        const wall = new Mesh(wallGeo, wallMat);
        wall.castShadow = false;
        wall.receiveShadow = true;
        wall.name = 'barrier';
        root.add(wall);
        const railGeo = this.buildWallGeo(track, lat, 0.6, 0.74);
        const railMat = new MeshStandardMaterial({
          color: look.variant === 'neon' ? 0x0e1028 : look.railEmissive,
          roughness: 0.35,
          metalness: 0.4,
          side: DoubleSide,
          emissive: new Color(look.railEmissive),
          emissiveIntensity: look.railEmissiveIntensity,
        });
        const rail = new Mesh(railGeo, railMat);
        rail.name = 'barrier-rail';
        root.add(rail);
        this.geoDisposables.push(wallGeo, railGeo);
        this.trackMats.push(wallMat, railMat);
      }
    }

    // 6) 起跑格子线
    {
      const checker = this.makeCheckerTexture();
      const geo = new PlaneGeometry(1, 1);
      geo.rotateX(-Math.PI / 2);
      const mat = new MeshBasicMaterial({ map: checker, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const mesh = new Mesh(geo, mat);
      const s0 = sampleTrack(track, 0, 0);
      mesh.position.set(s0.x, 0.065, s0.z);
      mesh.rotation.y = headingOf(s0.tx, s0.tz);
      mesh.scale.set(track.halfWidth * 1.96, 1, 1.5);
      mesh.name = 'start-line';
      mesh.renderOrder = 1;
      root.add(mesh);
      this.geoDisposables.push(geo);
      this.trackMats.push(mat);
      this.extraTextures.push(checker);
    }

    // 7) 加速带（箭头贴图 + 加色发光）
    {
      const padTex = this.makePadTexture(look.padA, look.padB);
      const geo = new PlaneGeometry(1, 1);
      geo.rotateX(-Math.PI / 2);
      const mat = new MeshBasicMaterial({ map: padTex, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      for (const b of track.boosts) {
        const mesh = new Mesh(geo, mat);
        mesh.position.set(b.x, 0.075, b.z);
        mesh.rotation.y = headingOf(b.tx, b.tz);
        mesh.scale.set(b.halfWidth * 2, 1, b.length);
        mesh.name = 'boost-pad';
        mesh.renderOrder = 2;
        root.add(mesh);
      }
      this.geoDisposables.push(geo);
      this.trackMats.push(mat);
      this.extraTextures.push(padTex);
    }

    // 8) 23 视口共享的布景
    this.buildScenery(root, track, id);
  }

  private buildRoadGeo(track: TrackLayout): BufferGeometry {
    const n = track.samples.length;
    const pos = new Float32Array((n + 1) * 2 * 3);
    const uv = new Float32Array((n + 1) * 2 * 2);
    const idx: number[] = [];
    const hw = track.halfWidth;
    for (let i = 0; i <= n; i++) {
      const sm = track.samples[i % n]!;
      const s = i === n ? track.length : i * track.spacing;
      const lx = sm.x - sm.nx * hw;
      const lz = sm.z - sm.nz * hw;
      const rx = sm.x + sm.nx * hw;
      const rz = sm.z + sm.nz * hw;
      const a = i * 2 * 3;
      pos[a] = lx;
      pos[a + 1] = 0.02;
      pos[a + 2] = lz;
      pos[a + 3] = rx;
      pos[a + 4] = 0.02;
      pos[a + 5] = rz;
      const u = i * 2 * 2;
      uv[u] = 0;
      uv[u + 1] = s / 7;
      uv[u + 2] = 1;
      uv[u + 3] = s / 7;
      if (i < n) {
        const b0 = i * 2;
        idx.push(b0, b0 + 2, b0 + 1, b0 + 1, b0 + 2, b0 + 3);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('uv', new BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  private buildStripGeo(track: TrackLayout, latA: number, latB: number, y: number, colorA: number, colorB: number): BufferGeometry {
    const n = track.samples.length;
    const pos = new Float32Array((n + 1) * 2 * 3);
    const col = new Float32Array((n + 1) * 2 * 3);
    const idx: number[] = [];
    const ca = new Color(colorA);
    const cb = new Color(colorB);
    for (let i = 0; i <= n; i++) {
      const sm = track.samples[i % n]!;
      const a = i * 2 * 3;
      pos[a] = sm.x + sm.nx * latA;
      pos[a + 1] = y;
      pos[a + 2] = sm.z + sm.nz * latA;
      pos[a + 3] = sm.x + sm.nx * latB;
      pos[a + 4] = y;
      pos[a + 5] = sm.z + sm.nz * latB;
      const c = i % 4 < 2 ? ca : cb;
      for (let k = 0; k < 2; k++) {
        col[a + k * 3] = c.r;
        col[a + k * 3 + 1] = c.g;
        col[a + k * 3 + 2] = c.b;
      }
      if (i < n) {
        const b0 = i * 2;
        idx.push(b0, b0 + 2, b0 + 1, b0 + 1, b0 + 2, b0 + 3);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('color', new BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  private buildWallGeo(track: TrackLayout, lateral: number, y0: number, y1: number): BufferGeometry {
    const n = track.samples.length;
    const pos = new Float32Array((n + 1) * 2 * 3);
    const idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const sm = track.samples[i % n]!;
      const x = sm.x + sm.nx * lateral;
      const z = sm.z + sm.nz * lateral;
      const a = i * 2 * 3;
      pos[a] = x;
      pos[a + 1] = y0;
      pos[a + 2] = z;
      pos[a + 3] = x;
      pos[a + 4] = y1;
      pos[a + 5] = z;
      if (i < n) {
        const b0 = i * 2;
        idx.push(b0, b0 + 2, b0 + 1, b0 + 1, b0 + 2, b0 + 3);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  private makeCheckerTexture(): CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const g = c.getContext('2d')!;
    const cols = 16;
    const rows = 4;
    const cw = c.width / cols;
    const ch = c.height / rows;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        g.fillStyle = (r + col) % 2 === 0 ? '#f7f7f2' : '#15161c';
        g.fillRect(col * cw, r * ch, cw, ch);
      }
    }
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private makePadTexture(a: string, b: string): CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    // 两侧细边条
    const grad = g.createLinearGradient(0, 0, 0, c.height);
    grad.addColorStop(0, a);
    grad.addColorStop(1, b);
    g.fillStyle = grad;
    g.fillRect(0, 0, 10, c.height);
    g.fillRect(c.width - 10, 0, 10, c.height);
    // 三道箭头（指向画布上方 = 赛道前方）
    g.lineWidth = 20;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const y = 205 - k * 70;
      g.strokeStyle = k === 2 ? '#ffffff' : a;
      g.globalAlpha = 0.55 + k * 0.2;
      g.beginPath();
      g.moveTo(28, y + 34);
      g.lineTo(64, y);
      g.lineTo(100, y + 34);
      g.stroke();
    }
    g.globalAlpha = 1;
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  /** 赛道贴图：U 横跨路面（0=左边缘），V 沿赛道每 7m 一格。程序化沥青/积雪基底 + ComfyUI 材质颗粒 + 清晰标线与胎痕。 */
  private makeRoadTexture(id: KartTrackId, base: Texture | null): CanvasTexture {
    const cfg = {
      coast: { edges: '#4a4352', base: '#3a3746', spec: 30, tintA: 'rgba(255,168,104,0.13)', tintB: 'rgba(72,96,170,0.16)', edge: '#fff1dc', center: '#ffd27a', wear: 'rgba(12,10,18,0.30)', frost: 'rgba(255,236,214,0.10)' },
      neon: { edges: '#101234', base: '#0b0d24', spec: 26, tintA: 'rgba(60,235,255,0.16)', tintB: 'rgba(255,70,220,0.14)', edge: '#8df7ff', center: '#ff66e2', wear: 'rgba(0,0,0,0.42)', frost: 'rgba(120,140,255,0.14)' },
      snow: { edges: '#86a6cd', base: '#6f92bf', spec: 34, tintA: 'rgba(255,255,255,0.20)', tintB: 'rgba(70,110,190,0.20)', edge: '#f6fcff', center: '#d9f2ff', wear: 'rgba(52,82,132,0.34)', frost: 'rgba(255,255,255,0.22)' },
    }[id];
    const S = 1024;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const g = c.getContext('2d')!;
    const rng = mulberry32(0x51ab ^ (TRACK_FALLBACK[id] + 3) * 2654435);

    // 1) 横向渐变底色（中间略亮，两侧边缘略深，模拟弧面光照）
    const gx = g.createLinearGradient(0, 0, S, 0);
    gx.addColorStop(0, cfg.edges);
    gx.addColorStop(0.22, cfg.base);
    gx.addColorStop(0.5, cfg.base);
    gx.addColorStop(0.78, cfg.base);
    gx.addColorStop(1, cfg.edges);
    g.fillStyle = gx;
    g.fillRect(0, 0, S, S);
    // 主题色偏（落日暖调 / 霓虹冷暖 / 雪地冷调）
    const gt = g.createLinearGradient(0, 0, S, S);
    gt.addColorStop(0, cfg.tintA);
    gt.addColorStop(1, cfg.tintB);
    g.fillStyle = gt;
    g.fillRect(0, 0, S, S);

    // 2) ComfyUI 材质贴图叠颗粒（柔光混合，低透明度）
    const img = base?.image as CanvasImageSource | undefined;
    if (img) {
      g.save();
      g.globalAlpha = 0.38;
      g.globalCompositeOperation = 'soft-light';
      try {
        g.drawImage(img, 0, 0, S, S);
      } catch {
        /* 贴图尚未解码完成时跳过叠层 */
      }
      g.restore();
    }

    // 3) 细颗粒噪点 + 斑驳
    const pixels = g.getImageData(0, 0, S, S);
    const d = pixels.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (rng() - 0.5) * cfg.spec;
      d[i] = clamp(d[i]! + n, 0, 255);
      d[i + 1] = clamp(d[i + 1]! + n, 0, 255);
      d[i + 2] = clamp(d[i + 2]! + n * 1.06, 0, 255);
    }
    g.putImageData(pixels, 0, 0);
    for (let i = 0; i < 26; i++) {
      const px = rng() * S;
      const py = rng() * S;
      const r = 26 + rng() * 90;
      const gr = g.createRadialGradient(px, py, 0, px, py, r);
      gr.addColorStop(0, cfg.frost);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(px - r, py - r, r * 2, r * 2);
    }

    // 4) 轮胎行驶痕迹（两条深色磨痕带，沿 V 方向带随机抖动）
    g.save();
    g.fillStyle = cfg.wear;
    for (const lane of [0.3, 0.7]) {
      for (let k = 0; k < 5; k++) {
        const w = 26 + rng() * 46;
        const x0 = S * lane + (rng() - 0.5) * 70 - w / 2;
        g.globalAlpha = 0.16 + rng() * 0.2;
        g.beginPath();
        let x = x0;
        g.moveTo(x, 0);
        for (let y = 0; y <= S; y += 64) {
          x = x0 + (rng() - 0.5) * 22;
          g.lineTo(x, y);
        }
        for (let y = S; y >= 0; y -= 64) g.lineTo(x + w, y);
        g.closePath();
        g.fill();
      }
    }
    g.restore();

    // 5) 路缘白线 + 中央虚线（每格 7m：两段 1.9m 虚线）
    const edgeW = 20;
    g.fillStyle = cfg.edge;
    g.fillRect(26, 0, edgeW, S);
    g.fillRect(S - 26 - edgeW, 0, edgeW, S);
    g.save();
    g.globalAlpha = 0.32;
    g.fillRect(26 + edgeW, 0, 5, S);
    g.fillRect(S - 26 - edgeW - 5, 0, 5, S);
    g.restore();
    const dashW = 20;
    g.fillStyle = cfg.center;
    for (const y0 of [64, 576]) {
      g.fillRect(S / 2 - dashW / 2, y0, dashW, 250);
    }

    // 6) 路缘两侧碎石/积雪过渡带
    g.save();
    g.globalAlpha = 0.5;
    for (let y = 0; y < S; y += 3) {
      const len = 10 + rng() * 26;
      const col = id === 'snow' ? '#f4faff' : id === 'neon' ? '#2a2d6b' : '#d9b98a';
      g.fillStyle = col;
      g.fillRect(0, y, len * 0.4, 3);
      g.fillRect(S - len * 0.4, y, len * 0.4, 3);
    }
    g.restore();

    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    return tex;
  }

  /** 主题地表：沙滩 / 霓虹网格地砖 / 雪地（512² 程序化贴图，平铺铺满地面）。 */
  private makeGroundTexture(id: KartTrackId): CanvasTexture {
    const S = 512;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const g = c.getContext('2d')!;
    const rng = mulberry32(0x6b21 ^ (TRACK_FALLBACK[id] + 5) * 97);
    if (id === 'coast') {
      g.fillStyle = '#e7bf88';
      g.fillRect(0, 0, S, S);
      for (let i = 0; i < 16; i++) {
        const px = rng() * S;
        const py = rng() * S;
        const r = 40 + rng() * 120;
        const gr = g.createRadialGradient(px, py, 0, px, py, r);
        gr.addColorStop(0, rng() > 0.5 ? 'rgba(255,236,196,0.34)' : 'rgba(186,134,82,0.24)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(px - r, py - r, r * 2, r * 2);
      }
      for (let i = 0; i < 1800; i++) {
        g.fillStyle = rng() > 0.5 ? 'rgba(255,244,214,0.32)' : 'rgba(150,104,62,0.22)';
        const s = 1 + rng() * 2.4;
        g.fillRect(rng() * S, rng() * S, s, s);
      }
      g.strokeStyle = 'rgba(186,136,86,0.18)';
      g.lineWidth = 2;
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        const y = rng() * S;
        for (let x = 0; x <= S; x += 16) g.lineTo(x, y + Math.sin(x * 0.04 + i) * 7);
        g.stroke();
      }
    } else if (id === 'neon') {
      g.fillStyle = '#0a0c1e';
      g.fillRect(0, 0, S, S);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = rng() > 0.5 ? 'rgba(110,90,220,0.16)' : 'rgba(40,60,120,0.2)';
        const s = 1 + rng() * 2;
        g.fillRect(rng() * S, rng() * S, s, s);
      }
      // 64m 级广场地砖：细线 + 主格线
      g.strokeStyle = 'rgba(70,200,255,0.20)';
      g.lineWidth = 1.5;
      for (let i = 0; i <= S; i += 64) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i, S);
        g.moveTo(0, i);
        g.lineTo(S, i);
        g.stroke();
      }
      g.strokeStyle = 'rgba(150,90,255,0.42)';
      g.lineWidth = 3;
      g.strokeRect(0, 0, S, S);
      g.fillStyle = 'rgba(46,242,255,0.5)';
      for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S]] as const) g.fillRect(x - 4, y - 4, 8, 8);
    } else {
      g.fillStyle = '#eef4fb';
      g.fillRect(0, 0, S, S);
      for (let i = 0; i < 15; i++) {
        const px = rng() * S;
        const py = rng() * S;
        const r = 44 + rng() * 120;
        const gr = g.createRadialGradient(px, py, 0, px, py, r);
        gr.addColorStop(0, rng() > 0.45 ? 'rgba(190,214,248,0.34)' : 'rgba(255,255,255,0.5)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(px - r, py - r, r * 2, r * 2);
      }
      for (let i = 0; i < 2200; i++) {
        g.fillStyle = rng() > 0.35 ? 'rgba(255,255,255,0.7)' : 'rgba(160,190,230,0.3)';
        const s = 1 + rng() * 1.8;
        g.fillRect(rng() * S, rng() * S, s, s);
      }
    }
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    const rep = id === 'coast' ? 10 : 40;
    tex.repeat.set(rep, rep);
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    return tex;
  }

  /** 海岸外圈海面：日落金橙波光 + 深青底。 */
  private makeSeaTexture(): CanvasTexture {
    const S = 256;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const g = c.getContext('2d')!;
    const gr = g.createLinearGradient(0, 0, 0, S);
    gr.addColorStop(0, '#2a7495');
    gr.addColorStop(0.5, '#1f6e91');
    gr.addColorStop(1, '#2b7fa0');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
    const rng = mulberry32(0x5ea1);
    for (let i = 0; i < 260; i++) {
      const y = rng() * S;
      const x = rng() * S;
      const w = 12 + rng() * 46;
      g.strokeStyle = rng() > 0.55 ? `rgba(255,214,160,${0.12 + rng() * 0.22})` : `rgba(140,220,240,${0.1 + rng() * 0.2})`;
      g.lineWidth = 1 + rng() * 1.8;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + w / 2, y + (rng() - 0.5) * 5, x + w, y);
      g.stroke();
    }
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    tex.repeat.set(26, 26);
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }

  // ------------------------------------------------------------------------- 布景素材

  private matFor(src: Material, variant: string, useBanner: boolean, uniquePaint?: Color): Material {
    const s = src as MeshStandardMaterial;
    const name = src.name || '';
    if (uniquePaint) {
      const m = new MeshStandardMaterial({ name, color: uniquePaint, roughness: 0.3, metalness: 0.55, envMapIntensity: 1.25 });
      this.trackMats.push(m);
      return m;
    }
    const key = `${variant}|${name}|${useBanner ? 1 : 0}`;
    const hit = this.matCache.get(key);
    if (hit) return hit;
    let out: MeshStandardMaterial;
    const banner = this.bannerTex;
    const luminous = (hex: number, intensity: number, base = 0x111111): MeshStandardMaterial =>
      new MeshStandardMaterial({ name, color: base, emissive: new Color(hex), emissiveIntensity: intensity, roughness: 0.4, metalness: 0.1 });
    if ((name === 'Banner' || name === 'Board' || name === 'BannerPanel') && useBanner && banner) {
      out = new MeshStandardMaterial({
        name,
        color: 0xffffff,
        map: banner,
        emissive: new Color(0xffffff),
        emissiveMap: banner,
        emissiveIntensity: variant === 'neon' ? 0.32 : 0.16,
        roughness: 0.5,
        metalness: 0.05,
        envMapIntensity: 0.4,
      });
    } else if (name === 'Glow') {
      out = luminous(variant === 'neon' ? 0xff5ad8 : 0xffc46a, variant === 'neon' ? 1.25 : 1.4);
    } else if (name === 'GlowRed' || name === 'Beacon' || name === 'TailLight') {
      out = luminous(0xff4b3a, 1.6, 0x2a0a08);
    } else if (name === 'GlowWarm' || name === 'DoorGlow' || name === 'Lamp') {
      out = luminous(0xffb45e, 1.5, 0x2a1a0a);
    } else if (name === 'NeonCyan') {
      out = luminous(0x2ef2ff, 1.25, 0x0a1c22);
    } else if (name === 'NeonPink') {
      out = luminous(0xff3fd8, 1.25, 0x2a0a22);
    } else if (name === 'NeonPurple') {
      out = luminous(0x8e5cff, 1.15, 0x160c30);
    } else if (name === 'Window') {
      out = luminous(variant === 'snow' ? 0xffc87a : 0x7fe4ff, variant === 'snow' ? 1.1 : 0.62, 0x0f1a24);
      out.roughness = 0.2;
      out.metalness = 0.3;
    } else if (name === 'Ice') {
      out = new MeshStandardMaterial({ name, color: 0xb9e8ff, roughness: 0.08, metalness: 0.25, envMapIntensity: 1.6, emissive: new Color(0x3d8bff), emissiveIntensity: 0.32 });
    } else if (name === 'Glass') {
      out = new MeshStandardMaterial({ name, color: 0xcdeaff, transparent: true, opacity: 0.46, roughness: 0.06, metalness: 0.45, envMapIntensity: 1.3 });
    } else if (name === 'Metal') {
      out = new MeshStandardMaterial({ name, color: 0xc8ccd6, roughness: 0.27, metalness: 0.9, envMapIntensity: 1.15 });
    } else if (name === 'MetalDark') {
      out = new MeshStandardMaterial({ name, color: 0x262b38, roughness: 0.36, metalness: 0.82, envMapIntensity: 0.9 });
    } else if (name === 'Tire') {
      out = new MeshStandardMaterial({ name, color: 0x111318, roughness: 0.95, metalness: 0 });
    } else if (name === 'Leaf') {
      out = new MeshStandardMaterial({ name, color: 0x3f9a52, roughness: 0.66, metalness: 0, envMapIntensity: 0.4, side: DoubleSide });
    } else if (name === 'LeafDark') {
      out = new MeshStandardMaterial({ name, color: 0x2a7c4a, roughness: 0.7, metalness: 0, envMapIntensity: 0.38, side: DoubleSide });
    } else if (name === 'WindowWarm') {
      out = luminous(0xffc87a, 1.0, 0x1a1410);
      out.roughness = 0.25;
    } else if (name === 'TowerA') {
      out = new MeshStandardMaterial({ name, color: 0x2a2f78, roughness: 0.4, metalness: 0.35, envMapIntensity: 0.7, emissive: new Color(0x1a1050), emissiveIntensity: 0.22 });
    } else if (name === 'TowerB') {
      out = new MeshStandardMaterial({ name, color: 0x3a2a80, roughness: 0.38, metalness: 0.38, envMapIntensity: 0.7, emissive: new Color(0x2a1060), emissiveIntensity: 0.24 });
    } else if (name === 'Pine') {
      out = new MeshStandardMaterial({ name, color: 0x2c644c, roughness: 0.78, metalness: 0, envMapIntensity: 0.32, side: DoubleSide });
    } else if (name === 'Bark') {
      out = new MeshStandardMaterial({ name, color: 0x8a5a36, roughness: 0.86, metalness: 0 });
    } else if (name === 'BarkDark') {
      out = new MeshStandardMaterial({ name, color: 0x5b3c24, roughness: 0.88, metalness: 0 });
    } else if (name === 'Snow') {
      const col = variant === 'coast' ? 0xf6ead2 : variant === 'neon' ? 0x8f86d8 : 0xf2f8ff;
      out = new MeshStandardMaterial({ name, color: col, roughness: 0.72, metalness: 0, envMapIntensity: 0.55, side: DoubleSide });
    } else if (name === 'PeakSnow') {
      out =
        variant === 'coast'
          ? new MeshStandardMaterial({ name, color: 0x86d67e, roughness: 0.82, metalness: 0, envMapIntensity: 0.5, emissive: new Color(0x2f8f4a), emissiveIntensity: 0.42 })
          : variant === 'neon'
            ? new MeshStandardMaterial({ name, color: 0x8a68ee, roughness: 0.6, metalness: 0.1, envMapIntensity: 0.6, emissive: new Color(0x6a3cff), emissiveIntensity: 0.34 })
            : new MeshStandardMaterial({ name, color: 0xf7fbff, roughness: 0.6, metalness: 0, envMapIntensity: 0.5, emissive: new Color(0x2a3852), emissiveIntensity: 0.18 });
    } else if (name === 'PeakMid') {
      const col = variant === 'coast' ? 0x3f9e6c : variant === 'neon' ? 0x463c9c : 0x9fb4d6;
      const em = variant === 'coast' ? 0x1a6a48 : variant === 'neon' ? 0x1c1250 : 0x2a3a58;
      out = new MeshStandardMaterial({ name, color: col, roughness: 0.86, metalness: 0, envMapIntensity: 0.55, emissive: new Color(em), emissiveIntensity: variant === 'coast' ? 0.42 : 0.2 });
    } else if (name === 'Stone' || name === 'Shoulder' || name === 'Rock') {
      const col = variant === 'neon' ? 0x3a3a6a : variant === 'coast' ? 0x9c8f7a : 0x7b8494;
      out = new MeshStandardMaterial({ name, color: col, roughness: 0.9, metalness: 0 });
    } else if (name === 'PeakBase') {
      const col = variant === 'neon' ? 0x2e2878 : variant === 'coast' ? 0x2e8464 : 0x7e94b8;
      const em = variant === 'neon' ? 0x140e40 : variant === 'coast' ? 0x0f4f3c : 0x24324c;
      out = new MeshStandardMaterial({ name, color: col, roughness: 0.92, metalness: 0, envMapIntensity: 0.5, emissive: new Color(em), emissiveIntensity: variant === 'coast' ? 0.42 : 0.2 });
    } else if (name === 'Wood') {
      out = new MeshStandardMaterial({ name, color: 0x8a5a36, roughness: 0.72, metalness: 0 });
    } else if (name === 'Orange') {
      out = new MeshStandardMaterial({ name, color: 0xff8a2b, roughness: 0.5, metalness: 0.05 });
    } else if (name === 'Red') {
      out = new MeshStandardMaterial({ name, color: 0xe53935, roughness: 0.45, metalness: 0.05 });
    } else if (name === 'White') {
      out = new MeshStandardMaterial({ name, color: 0xf5f7fb, roughness: 0.5, metalness: 0.02 });
    } else if (name === 'Dark') {
      out = new MeshStandardMaterial({ name, color: 0x1d2230, roughness: 0.6, metalness: 0.15 });
    } else {
      const cloned = s.clone();
      if (typeof cloned.envMapIntensity === 'number') cloned.envMapIntensity = 0.55;
      this.matCache.set(key, cloned);
      this.trackMats.push(cloned);
      return cloned;
    }
    this.matCache.set(key, out);
    this.trackMats.push(out);
    return out;
  }

  private cloneModel(modelId: string, variant: string, useBanner: boolean, opts: { cast?: boolean; receive?: boolean } = {}): Group | null {
    const glb = this.assets.get(modelId);
    if (!glb) return null;
    const root = glb.scene.clone(true);
    root.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      obj.castShadow = opts.cast !== false;
      obj.receiveShadow = opts.receive === true;
      obj.frustumCulled = true;
      const m = obj.material;
      if (Array.isArray(m)) obj.material = m.map((mm) => this.matFor(mm, variant, useBanner));
      else if (m) obj.material = this.matFor(m, variant, useBanner);
    });
    return root;
  }

  private placeProp(
    root: Group,
    modelId: string,
    pos: { x: number; z: number },
    yaw: number,
    scale: number | [number, number, number],
    opts: { y?: number; banner?: boolean; cast?: boolean; receive?: boolean; rotZ?: number; rotX?: number; name?: string } = {},
  ): Group | null {
    const node = this.cloneModel(modelId, this.look.variant, opts.banner === true, { cast: opts.cast, receive: opts.receive });
    if (!node) return null;
    node.position.set(pos.x, opts.y ?? 0, pos.z);
    node.rotation.set(opts.rotX ?? 0, yaw, opts.rotZ ?? 0);
    if (Array.isArray(scale)) node.scale.set(scale[0], scale[1], scale[2]);
    else node.scale.setScalar(scale);
    node.name = opts.name ?? modelId;
    root.add(node);
    this.propCount += 1;
    return node;
  }

  private buildScenery(root: Group, track: TrackLayout, id: KartTrackId): void {
    const hw = track.halfWidth;
    const L = track.length;
    const rng = mulberry32(0x9e3779b9 ^ (TRACK_FALLBACK[id] + 1) * 7919);
    const at = (s: number, lateral: number): { x: number; z: number; tx: number; tz: number; nx: number; nz: number } => {
      const sm = sampleTrack(track, s, lateral);
      return { x: sm.x, z: sm.z, tx: sm.tx, tz: sm.tz, nx: sm.nx, nz: sm.nz };
    };
    const faceRoadYaw = (sm: { nx: number; nz: number; tx: number; tz: number }, lateral: number, back = false): number => {
      // 让模型正面（-Z）朝向赛道中心；back=true 时正面朝向逆行的来车（广告牌）
      if (back) return headingOf(-sm.tx, -sm.tz);
      const dirX = lateral > 0 ? -sm.nx : sm.nx;
      const dirZ = lateral > 0 ? -sm.nz : sm.nz;
      return headingOf(dirX, dirZ);
    };
    const add = (modelId: string, s: number, lateral: number, yaw: number, scale: number | [number, number, number], opts: Parameters<KartScene['placeProp']>[5] = {}): void => {
      const p = at(s, lateral);
      this.placeProp(root, modelId, p, yaw, scale, opts);
    };

    // 起点拱门 + 旗帜 + 看台（三主题共有）
    {
      const p = at(0, 0);
      this.placeProp(root, 'start-arch', p, headingOf(p.tx, p.tz), 1.0, { banner: true, cast: true, name: 'start-arch' });
      for (const side of [-1, 1] as const) {
        const pf = at(2.5, side * (hw + 2.2));
        this.placeProp(root, 'flag', pf, headingOf(pf.tx, pf.tz), 1.0, { cast: true });
        const pf2 = at(L - 4, side * (hw + 2.2));
        this.placeProp(root, 'flag', pf2, headingOf(pf2.tx, pf2.tz), 1.0, { cast: true });
      }
      // 看台放在起跑直道后段右侧，面向赛道
      const sgS = L - 13;
      const sgLat = hw + 6.6;
      const ps = at(sgS, sgLat);
      this.placeProp(root, 'grandstand', ps, faceRoadYaw(ps, sgLat), id === 'neon' ? [1.05, 1.05, 1.05] : [1.12, 1.12, 1.12], { cast: true, receive: true, name: 'grandstand' });
      const sgS2 = L * 0.47;
      const sgLat2 = -(hw + 6.4);
      const ps2 = at(sgS2, sgLat2);
      this.placeProp(root, 'grandstand', ps2, faceRoadYaw(ps2, sgLat2), 1.0, { cast: true, receive: true });
    }

    // 广告牌（5 块，面向来车）
    {
      const fracs = [0.1, 0.27, 0.45, 0.63, 0.81];
      fracs.forEach((f, i) => {
        const side = i % 2 === 0 ? 1 : -1;
        const lat = side * (hw + 3.4 + rng() * 0.5);
        const p = at(f * L, lat);
        this.placeProp(root, 'billboard', p, faceRoadYaw(p, lat, true), 1.05, { banner: true, cast: false, name: 'billboard' });
      });
    }

    // 弯道外侧的警示锥 + 轮胎堆
    {
      let cones = 0;
      let tires = 0;
      for (let s = 8; s < L - 6 && (cones < 12 || tires < 6); s += 5.5) {
        const sm = sampleTrack(track, s);
        const c = sm.curv;
        if (Math.abs(c) < 0.028) continue;
        const apexSide = c > 0 ? 1 : -1;
        const outerSide = -apexSide as 1 | -1;
        const lat = outerSide * (hw + 1.95);
        const p = at(s, lat);
        if (cones < 12) {
          this.placeProp(root, 'cone', p, rng() * 6.28, 1.05, { cast: true });
          cones += 1;
        }
        if (tires < 6 && Math.abs(c) > 0.05 && rng() > 0.35) {
          const p2 = at(s + 2.2, outerSide * (hw + 2.45));
          this.placeProp(root, 'tire-stack', p2, rng() * 6.28, 1.25, { y: 0.1, cast: true });
          tires += 1;
        }
      }
    }

    if (id === 'coast') {
      // 棕榈树列
      for (let s = 5, i = 0; s < L - 3; s += 13.5, i++) {
        for (const side of [-1, 1] as const) {
          if (rng() < 0.14) continue;
          const lat = side * (hw + 6.9 + rng() * 4.2);
          const p = at(s + (side > 0 ? 0 : 6.5) + rng() * 2, lat);
          this.placeProp(root, 'palm', p, rng() * 6.28, 1.3 + rng() * 0.65, { cast: true, receive: false });
        }
      }
      // 沙滩伞 + 冲浪板
      for (let i = 0; i < 8; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const s = (0.05 + i * 0.115) * L + rng() * 4;
        const lat = side * (hw + 3.6 + rng() * 1.8);
        const p = at(s, lat);
        this.placeProp(root, 'beach-umbrella', p, rng() * 6.28, 1.05 + rng() * 0.15, { cast: true });
        if (i % 2 === 0) {
          const p2 = at(s + 1.4, lat - side * 1.3);
          this.placeProp(root, 'surfboard', p2, faceRoadYaw(p2, lat - side * 1.3) + (rng() - 0.5) * 0.7, 1.5, { cast: true, rotZ: (rng() - 0.5) * 0.25 });
        }
      }
      // 灯塔 ×2
      for (const [f, side, off] of [[0.06, -1, 10.5], [0.6, 1, 12]] as const) {
        const lat = side * (hw + off);
        const p = at(f * L, lat);
        this.placeProp(root, 'lighthouse', p, faceRoadYaw(p, lat), 1.9, { cast: true, name: 'lighthouse' });
      }
      // 远景海岛山丘（青绿色调）：按环岛极坐标放置，避免贴到对侧赛道
      const far = 14;
      for (let i = 0; i < far; i++) {
        const a = (i / far) * Math.PI * 2 + (rng() - 0.5) * 0.25;
        const R = 176 + rng() * 58;
        const sc = 4.0 + rng() * 2.2;
        this.placeProp(root, 'mountain', { x: Math.cos(a) * R, z: Math.sin(a) * R }, rng() * 6.28, [sc * 1.35, sc * 0.82, sc * 1.35], { y: -1.6, cast: false });
      }
    } else if (id === 'neon') {
      // 霓虹塔楼（临街高度约 18–42m，避开路面与护栏）
      for (let s = 4, i = 0; s < L - 2; s += 17 + rng() * 5, i++) {
        for (const side of [-1, 1] as const) {
          if (rng() < 0.2) continue;
          const tall = i % 3 === 1;
          const lat = side * (hw + 7.6 + rng() * 4.2);
          const p = at(s + (side > 0 ? 0 : 8) + rng() * 2, lat);
          this.placeProp(root, tall ? 'neon-tower-b' : 'neon-tower-a', p, Math.round(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.3, tall ? 0.82 + rng() * 0.2 : 0.85 + rng() * 0.28, { cast: false, receive: false });
        }
      }
      // 路灯
      for (let s = 6, i = 0; s < L - 2; s += 11.5, i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const lat = side * (hw + 1.55);
        const p = at(s, lat);
        this.placeProp(root, 'streetlight', p, faceRoadYaw(p, lat), 1.05, { cast: true });
      }
      // 全息招牌
      for (let i = 0; i < 7; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const s = (0.08 + i * 0.13) * L;
        const lat = side * (hw + 2.75);
        const p = at(s, lat);
        this.placeProp(root, 'holo-sign', p, faceRoadYaw(p, lat, true), 1.0, { banner: true, cast: false });
      }
      // 霓虹拱门 ×3
      for (const f of [0.22, 0.5, 0.78]) {
        const p = at(f * L, 0);
        this.placeProp(root, 'neon-arch', p, headingOf(p.tx, p.tz), 1.14, { cast: false, name: 'neon-arch' });
      }
      // 远景高塔剪影
      for (let i = 0; i < 12; i++) {
        const s = (i / 12) * L;
        const sm = sampleTrack(track, s);
        const lat = (i % 2 === 0 ? 1 : -1) * (48 + rng() * 34);
        const sc = 1.1 + rng() * 1.1;
        this.placeProp(root, i % 2 === 0 ? 'neon-tower-b' : 'neon-tower-a', { x: sm.x + sm.nx * lat, z: sm.z + sm.nz * lat }, rng() * 6.28, [sc, sc * (0.8 + rng() * 0.5), sc], { cast: false });
      }
    } else {
      // 雪松林
      for (let s = 3, i = 0; s < L - 2; s += 7.5, i++) {
        for (const side of [-1, 1] as const) {
          const near = rng() < 0.35;
          const lat = side * (hw + (near ? 2.9 + rng() * 1.3 : 4.6 + rng() * 6.2));
          const p = at(s + (side > 0 ? 0 : 3.6) + rng() * 2, lat);
          const sc = near ? 1.1 + rng() * 0.6 : 1.85 + rng() * 1.6;
          this.placeProp(root, 'snow-pine', p, rng() * 6.28, sc, { cast: near || rng() < 0.4, receive: false });
        }
      }
      // 雪石
      for (let i = 0; i < 24; i++) {
        const s = rng() * L;
        const side = rng() < 0.5 ? 1 : -1;
        const lat = side * (hw + 2.4 + rng() * 5);
        const p = at(s, lat);
        this.placeProp(root, 'snow-rock', p, rng() * 6.28, 1.2 + rng() * 1.5, { cast: true, receive: true });
      }
      // 冰晶
      for (let i = 0; i < 9; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const s = (0.07 + i * 0.1) * L + rng() * 3;
        const lat = side * (hw + 2.6 + rng() * 1.4);
        const p = at(s, lat);
        this.placeProp(root, 'snow-crystal', p, rng() * 6.28, 1.6 + rng() * 0.8, { cast: true });
      }
      // 雪屋 ×2
      for (const [f, side, off] of [[0.31, -1, 10.5], [0.7, 1, 10.5]] as const) {
        const lat = side * (hw + off);
        const p = at(f * L, lat);
        this.placeProp(root, 'snow-lodge', p, faceRoadYaw(p, lat), 1.9, { cast: true, receive: true, name: 'snow-lodge' });
      }
      // 雪人 ×2
      for (const [f, side] of [[0.17, 1], [0.55, -1]] as const) {
        const lat = side * (hw + 2.9);
        const p = at(f * L, lat);
        this.placeProp(root, 'snowman', p, faceRoadYaw(p, lat), 1.4, { cast: true });
      }
      // 雪山环：按极坐标围一圈，内缘离赛道 ≥ 110m，避免山体压到路面与机位
      for (let i = 0; i < 13; i++) {
        const a = (i / 13) * Math.PI * 2 + (rng() - 0.5) * 0.22;
        const R = 205 + rng() * 85;
        const sc = 6.0 + rng() * 3.8;
        this.placeProp(root, 'mountain', { x: Math.cos(a) * R, z: Math.sin(a) * R }, rng() * 6.28, [sc, sc * (0.85 + rng() * 0.45), sc], { y: -1.2, cast: false });
      }
    }
  }

  // ------------------------------------------------------------------------- 卡丁车视觉

  private buildKartVisual(k: KartState, isPlayer: boolean): KartVisual {
    const glb = this.assets.get('kart');
    const root = new Group();
    root.name = `kart-${k.id}`;
    const wheels: WheelRef[] = [];
    const color = new Color(KART_COLORS[k.id % KART_COLORS.length]!);
    if (glb) {
      const node = glb.scene.clone(true);
      // 记录轮子节点（引用 clone 内部的节点，不经过材质遍历改名）
      node.traverse((o) => {
        if ((WHEEL_NAMES as readonly string[]).includes(o.name)) {
          wheels.push({ node: o, front: o.name === 'Wheel_FL' || o.name === 'Wheel_FR' });
        }
      });
      node.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        o.castShadow = true;
        o.receiveShadow = false;
        const m = o.material;
        const mapOne = (mm: Material): Material => {
          const nm = mm.name || '';
          if (nm === 'Paint') return this.matFor(mm, this.look.variant, false, color);
          if (nm === 'PaintAlt') {
            const alt = color.clone().offsetHSL(0, -0.08, 0.14);
            return this.matFor(mm, this.look.variant, false, alt);
          }
          return this.matFor(mm, this.look.variant, false);
        };
        if (Array.isArray(m)) o.material = m.map(mapOne);
        else if (m) o.material = mapOne(m);
      });
      root.add(node);
    }

    // 尾焰（仅玩家渲染，增强加速反馈）
    let flame: Mesh | null = null;
    if (isPlayer) {
      const fGeo = new ConeGeometry(0.17, 1.0, 10, 1, true);
      const fMat = new MeshBasicMaterial({ color: this.look.flame, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
      flame = new Mesh(fGeo, fMat);
      flame.rotation.x = Math.PI / 2;
      flame.position.set(0, 0.42, 0.98);
      flame.visible = false;
      flame.name = 'boost-flame';
      root.add(flame);
      this.geoDisposables.push(fGeo);
      this.trackMats.push(fMat);
    }

    // 玩家高亮光圈
    let ring: Mesh | null = null;
    if (isPlayer) {
      const rGeo = new RingGeometry(0.95, 1.12, 36);
      rGeo.rotateX(-Math.PI / 2);
      const rMat = new MeshBasicMaterial({ color: this.look.variant === 'neon' ? 0x2ef2ff : 0xffd54a, transparent: true, opacity: 0.58, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
      ring = new Mesh(rGeo, rMat);
      ring.position.y = 0.07;
      ring.name = 'player-ring';
      root.add(ring);
      this.geoDisposables.push(rGeo);
      this.trackMats.push(rMat);
    }

    // 漂移火花（只在漂移时显示的粒子）
    let drift: Points | null = null;
    if (isPlayer && !this.reducedMotion) {
      const n = 18;
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 0.8;
        pos[i * 3 + 1] = 0.05 + Math.random() * 0.12;
        pos[i * 3 + 2] = 0.7 + Math.random() * 0.5;
      }
      const dGeo = new BufferGeometry();
      dGeo.setAttribute('position', new BufferAttribute(pos, 3));
      const dMat = new PointsMaterial({ color: this.look.variant === 'snow' ? 0xe8f7ff : 0xffd27a, size: 0.14, transparent: true, opacity: 0.9, depthWrite: false, blending: AdditiveBlending, toneMapped: false });
      drift = new Points(dGeo, dMat);
      drift.visible = false;
      drift.name = 'drift-sparks';
      root.add(drift);
      this.geoDisposables.push(dGeo);
      this.trackMats.push(dMat);
    }

    this.sceneObj.add(root);
    const visual: KartVisual = { id: k.id, root, wheels, flame, ring, drift, yaw: 0 };
    this.karts.set(k.id, visual);
    return visual;
  }

  private clearKarts(): void {
    for (const v of this.karts.values()) {
      this.sceneObj.remove(v.root);
    }
    this.karts.clear();
  }

  // ------------------------------------------------------------------------- 每帧更新

  /** 每帧推进：卡丁车姿态与轮子/尾焰/光圈、主光与轮廓光跟车、阴影相机、菜单环绕或追尾机位。 */
  update(dt: number, race: RaceState, phase: ScenePhase, time: number): void {
    if (!this.ready) return;
    const track = this.track;
    const player = race.karts[race.playerIdx] ?? race.karts[0]!;
    const playerSample = sampleTrack(track, player.dist, player.lateral);

    for (const k of race.karts) {
      const v = this.karts.get(k.id) ?? this.buildKartVisual(k, k.id === player.id || k.isPlayer);
      this.poseKart(v, k, track, dt, k.id === player.id);
    }

    // 主光 / 轮廓光跟随玩家（阴影相机固定 ±40m 窗口跟着走）
    const px = playerSample.x;
    const pz = playerSample.z;
    const L = this.stageRef.lights;
    L.key.position.set(px + this.keyDir.x * 58, this.keyDir.y * 58, pz + this.keyDir.z * 58);
    L.key.target.position.set(px, 0, pz);
    L.key.target.updateMatrixWorld();
    L.rim.position.set(px + this.rimDir.x * 36, this.rimDir.y * 36, pz + this.rimDir.z * 36);
    L.rim.target.position.set(px, 0, pz);
    L.rim.target.updateMatrixWorld();

    // 机位
    const aspect = Math.max(0.3, this.renderer.domElement.width / Math.max(1, this.renderer.domElement.height));
    if (phase === 'menu') {
      this.updateMenuCamera(track, time, aspect, race);
    } else {
      this.updateChaseCamera(dt, track, player, playerSample, aspect);
    }

    void this.tmpV;
  }

  private poseKart(v: KartVisual, k: KartState, track: TrackLayout, dt: number, isPlayer: boolean): void {
    const sm = sampleTrack(track, k.dist, k.lateral);
    const yaw = headingOf(sm.tx, sm.tz);
    v.yaw = yaw;
    const driftYaw = k.drifting ? k.driftDir * 0.34 : 0;
    // 漂移时车身小角度侧滑、转向轻微倾斜；倒计时静止
    const steer = typeof k.steer === 'number' ? k.steer : 0;
    const lean = k.drifting ? -steer * 0.05 - k.driftDir * 0.045 : -steer * 0.05;
    const bob = k.boost > 0 ? Math.sin(performance.now() * 0.02) * 0.012 : 0;
    v.root.position.set(sm.x, 0.02 + bob, sm.z);
    v.root.rotation.set(0, yaw + driftYaw, lean);
    // 轮子旋转（前进为正：绕局部 X 负方向转），前轮随转向
    const speed = typeof k.speed === 'number' ? k.speed : 0;
    const spin = (speed * dt) / 0.25;
    for (const w of v.wheels) {
      if (w.front) w.node.rotation.y = steer * 0.42;
      w.node.rotation.x -= spin;
    }
    // 加速尾焰
    if (v.flame) {
      const boosting = k.boost > 0;
      v.flame.visible = boosting;
      if (boosting) {
        const flick = 0.85 + Math.sin(performance.now() * 0.035) * 0.2;
        v.flame.scale.set(1, 1.15 * flick, 1);
      }
    }
    // 玩家光圈脉动
    if (v.ring) {
      const pulse = 1 + Math.sin(performance.now() * 0.005) * 0.06;
      v.ring.scale.setScalar(pulse);
    }
    // 漂移火花
    if (v.drift) {
      v.drift.visible = k.drifting;
    }
    void isPlayer;
  }

  /** 主菜单英雄机位：发车格前方斜侧的低机位反打，整排卡丁车正面入镜，背景是赛道纵深与天空；随呼吸轻摆。 */
  private updateMenuCamera(track: TrackLayout, time: number, aspect: number, race: RaceState): void {
    const portrait = aspect < 0.85;
    const karts = race.karts;
    let cx = 0;
    let cz = 0;
    for (const k of karts) {
      cx += k.x;
      cz += k.z;
    }
    cx /= Math.max(1, karts.length);
    cz /= Math.max(1, karts.length);
    const anchor = sampleTrack(track, karts[0]?.dist ?? 0, 0);
    // 赛道前方单位向量（karts 朝向前进方向）
    const fx = anchor.tx;
    const fz = anchor.tz;
    const nx = anchor.nx;
    const nz = anchor.nz;
    const sway = Math.sin(time * 0.24) * 0.45;
    const bob = Math.sin(time * 0.33) * 0.07;
    const ahead = portrait ? 7.6 : 7.0;
    const side = (portrait ? -1.55 : -2.1) + sway;
    const cxCam = cx + fx * ahead + nx * side;
    const czCam = cz + fz * ahead + nz * side;
    const H = (portrait ? 1.5 : 1.35) + bob;
    this.camera.position.set(cxCam, H, czCam);
    // 目标点压到车身以下一点：卡丁车落在屏高约 40% 处（竖屏下半屏被主菜单面板遮住时车仍完整可见）
    this.tmpV.set(cx - fx * 0.6 - nx * 0.25, portrait ? -0.22 : 0.25, cz - fz * 0.6 - nz * 0.25);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.tmpV);
    // 宽屏（横屏手机 / 平板横屏 / 桌面）：主菜单面板靠左，把卡丁车阵列平移到屏幕右侧约 74% 处
    if (!portrait && aspect > 1.15) {
      this.camera.updateMatrixWorld();
      const shift = 1.65 * aspect;
      const right = this.tmpRim.setFromMatrixColumn(this.camera.matrixWorld, 0);
      this.camera.position.addScaledVector(right, -shift);
      this.tmpV.addScaledVector(right, -shift);
      this.camera.lookAt(this.tmpV);
    }
    this.setFov(portrait ? 46 : 50, 1);
    this.camPos.copy(this.camera.position);
    this.camLook.copy(this.tmpV);
    this.camInit = true;
  }

  private updateChaseCamera(dt: number, track: TrackLayout, player: KartState, sm: { x: number; z: number; tx: number; tz: number }, aspect: number): void {
    const portrait = aspect < 0.85;
    const speed = Math.abs(typeof player.speed === 'number' ? player.speed : 0);
    const ratio = clamp(speed / 19.6, 0, 1.6);
    const boosting = player.boost > 0;
    const dist = (portrait ? 7.0 : 6.15) + ratio * 0.55 + (boosting ? 0.45 : 0);
    const height = (portrait ? 3.45 : 2.8) + (boosting ? 0.1 : 0) - Math.min(1, ratio) * 0.12;
    const tx = sm.x - sm.tx * dist;
    const tz = sm.z - sm.tz * dist;
    const lookAhead = sampleTrack(track, player.dist + 5.6 + ratio * 2.4, player.lateral * 0.3);
    const wantPos = this.tmpKey.set(tx, height, tz);
    const wantLook = this.tmpV.set(lookAhead.x, 0.82, lookAhead.z);
    if (!this.camInit || this.camPos.distanceTo(wantPos) > 28) {
      this.camPos.copy(wantPos);
      this.camLook.copy(wantLook);
      this.camInit = true;
    } else {
      const kp = 1 - Math.exp(-dt * (player.boost > 0 ? 8.5 : 6.8));
      const kl = 1 - Math.exp(-dt * 10);
      this.camPos.lerp(wantPos, kp);
      this.camLook.lerp(wantLook, kl);
    }
    this.camera.position.copy(this.camPos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.camLook);
    const steer = typeof player.steer === 'number' ? player.steer : 0;
    this.camera.rotateZ(-steer * 0.02);
    const baseFov = portrait ? 64 : 60;
    const fovWant = baseFov + ratio * 3.5 + (boosting ? 5.5 : 0);
    this.setFov(fovWant, 1 - Math.exp(-dt * 5));
  }

  private setFov(target: number, k: number): void {
    this.fovCur += (target - this.fovCur) * clamp(k, 0, 1);
    if (Math.abs(this.fovCur - this.camera.fov) > 0.03) {
      this.camera.fov = this.fovCur;
      this.camera.updateProjectionMatrix();
    }
  }

  /** 菜单进入 / 切赛道 / 切播放状态时重置平滑机位，避免跨镜头拖影。 */
  resetCamera(): void {
    this.camInit = false;
  }

  onResize(w: number, h: number): void {
    void w;
    void h;
    // 相机 aspect 由 Stage3D.resize 维护；机位会在 update 里按新宽高比自适应
  }

  stats(): SceneDebugStats {
    const info = this.renderer.info;
    const st = this.stageRef.getStats();
    return {
      track: this.trackId,
      variant: this.look.variant,
      calls: info.render.calls,
      triangles: info.render.triangles,
      textures: info.memory.textures,
      geometries: info.memory.geometries,
      props: this.propCount,
      karts: this.karts.size,
      lights: 3,
      quality: st.quality,
      dpr: st.dpr,
      postfx: st.postfx,
      cam: [Number(this.camera.position.x.toFixed(2)), Number(this.camera.position.y.toFixed(2)), Number(this.camera.position.z.toFixed(2))],
    };
  }

  /** 调试：路面/地表/世界节点体检（smoke / 视觉走查用）。 */
  debugWorld(): Record<string, unknown> {
    const road = this.worldRoot?.getObjectByName('road') as Mesh | undefined;
    const g = road?.geometry as BufferGeometry | undefined;
    g?.computeBoundingBox();
    const mat = road?.material as MeshStandardMaterial | undefined;
    const img = mat?.map?.image as { width?: number; height?: number } | undefined;
    let px: number[] | null = null;
    if (img && (img as unknown as HTMLCanvasElement).getContext) {
      try {
        const cg = (img as unknown as HTMLCanvasElement).getContext('2d')!;
        px = Array.from(cg.getImageData(512, 512, 1, 1).data);
      } catch { px = null; }
    }
    const gnd = this.worldRoot?.getObjectByName('ground') as Mesh | undefined;
    const gndMat = gnd?.material as MeshStandardMaterial | undefined;
    return {
      px,
      gndY: gnd?.position.y ?? null,
      gndDepthTest: gndMat?.depthTest ?? null,
      gndDepthWrite: gndMat?.depthWrite ?? null,
      gndRenderOrder: gnd?.renderOrder ?? null,
      roadRenderOrder: road?.renderOrder ?? null,
      roadDepthTest: mat?.depthTest ?? null,
      roadDepthWrite: mat?.depthWrite ?? null,
      gndBBox: (() => { if (!gnd) return null; gnd.geometry.computeBoundingBox(); const b = gnd.geometry.boundingBox!; return [b.min.toArray().map((v) => Number(v.toFixed(2))), b.max.toArray().map((v) => Number(v.toFixed(2)))]; })(),
      hasRoad: !!road,
      visible: road?.visible ?? false,
      verts: g?.attributes.position?.count ?? 0,
      bbox: g?.boundingBox ? { min: g.boundingBox.min.toArray().map((v) => Number(v.toFixed(2))), max: g.boundingBox.max.toArray().map((v) => Number(v.toFixed(2))) } : null,
      matType: mat?.type ?? null,
      side: mat?.side ?? null,
      hasMap: !!mat?.map,
      mapSize: img ? [img.width ?? 0, img.height ?? 0] : null,
      rootChildren: this.worldRoot?.children.map((c) => c.name || c.type) ?? [],
    };
  }

  /** 调试：临时显隐地表 / 抬升路面（视觉排查用）。 */
  debugToggle(name: string, visible: boolean): void {
    const n = this.worldRoot?.getObjectByName(name);
    if (n) n.visible = visible;
  }

  debugNear(radius: number): { name: string; d: number; y: number; sc: number }[] {
    const cam = this.camera.position;
    const out: { name: string; d: number; y: number; sc: number }[] = [];
    this.worldRoot?.children.forEach((o) => {
      const d = Math.hypot(o.position.x - cam.x, o.position.z - cam.z);
      if (d <= radius) out.push({ name: o.name, d: Math.round(d * 100) / 100, y: Math.round(o.position.y * 100) / 100, sc: Math.round(o.scale.x * 100) / 100 });
    });
    return out.sort((a, b) => a.d - b.d);
  }

  debugRay(): { name: string; dist: number; py: number }[] {
    const dir = new Vector3();
    this.camera.getWorldDirection(dir);
    const rc = new Raycaster(this.camera.position.clone(), dir, this.camera.near, 200);
    const hits = rc.intersectObject(this.sceneObj, true);
    const out: { name: string; dist: number; py: number }[] = [];
    for (const h of hits) {
      if (out.length >= 6) break;
      let o: Object3D | null = h.object;
      if (!o.visible) continue;
      let n = o.name;
      while (!n && o.parent) {
        o = o.parent;
        n = o.name;
      }
      out.push({ name: n || h.object.type, dist: Math.round(h.distance * 100) / 100, py: Math.round(h.point.y * 100) / 100 });
    }
    return out;
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
  }

  // ------------------------------------------------------------------------- 清理

  private disposeWorld(): void {
    this.clearKarts();
    if (this.worldRoot) {
      this.sceneObj.remove(this.worldRoot);
      this.worldRoot = null;
    }
    for (const g of this.geoDisposables) g.dispose();
    this.geoDisposables = [];
    for (const m of this.trackMats) m.dispose();
    this.trackMats = [];
    for (const tx of this.extraTextures) tx.dispose();
    this.extraTextures = [];
    this.matCache.clear();
    this.propCount = 0;
    this.camInit = false;
  }

  dispose(): void {
    this.disposeWorld();
    for (const t of this.texCache.values()) t.dispose();
    this.texCache.clear();
    this.texPending.clear();
    this.bannerTex = null;
  }
}