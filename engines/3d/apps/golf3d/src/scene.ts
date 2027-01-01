// golf3d 场景层：Stage3D 斜俯视精雕迷你高尔夫球场。
// 三世界（garden / island / space）× 18 洞动态搭建（球道 / 围栏 / 角柱 / 风车 / 移动光墙 / 弹力柱 / 加速带 / 沙坑 / 水池 / 球洞旗）
// + 10 个共享 GLB（球 / 推杆 / 奖杯 / 机关件）+ 三个世界环境与 25 张本地贴图（2K 以内 PBR 基色 + 法线 + 高尔夫球凹坑法线）
// + 真实物理预测球路辅助线 / 方向箭头 / 落点环 + 粒子 / 镜头震动 / FollowCam + 自适应相机取景。

import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  Group,
  Line,
  LineBasicMaterial,
  LineDashedMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  Object3D,
  Plane,
  PlaneGeometry,
  PointLight,
  Quaternion,
  Raycaster,
  RepeatWrapping,
  RingGeometry,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  type BufferGeometry as BufGeo,
  type Material,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BALL_R,
  GOLF_WORLDS,
  previewShotGolf,
  type GolfEvent,
  type GolfHoleSpec,
  type GolfState,
  type GolfWorld,
  type Mover,
  type Windmill,
} from '@games3d/kernel-golf3d';
import { CameraShake, FxLayer3D, type Stage3D, type StageStats, type StylePackKey, type ThemeKey } from '@games3d/render';
import { ballNormalUrl } from './options.js';
import type { GuideSetting } from './options.js';

const TAU = Math.PI * 2;
const T = 0.16; // 围栏基准厚度（rail.glb 深 0.16）
const BALL_Y = BALL_R;

export interface WorldLook {
  stageTheme: ThemeKey;
  stylePack: StylePackKey;
  background: string;
  fogColor: string;
  fogDensity: number;
  exposure: number;
  environmentIntensity: number;
  hemi: { sky: string; ground: string; intensity: number };
  key: { color: string; intensity: number; position: [number, number, number] };
  rim: { color: string; intensity: number; position: [number, number, number] };
  bloom: { strength: number; radius: number; threshold: number };
  accent: string;
  accentNum: number;
  glowNum: number;
  waterColor: number;
  points: Array<{ color: string; intensity: number; pos: [number, number, number]; distance: number }>;
}

export const WORLD_LOOKS: Record<GolfWorld, WorldLook> = {
  garden: {
    stageTheme: 'mint',
    stylePack: 'natural',
    background: '#bfe3f0',
    fogColor: '#d4ecf4',
    fogDensity: 0.01,
    exposure: 0.98,
    environmentIntensity: 0.62,
    hemi: { sky: '#e8f7ff', ground: '#5f7a4a', intensity: 0.5 },
    key: { color: '#fff2d8', intensity: 2.2, position: [5, 11, 6] },
    rim: { color: '#ffe3ad', intensity: 0.78, position: [-6, 5, -7] },
    bloom: { strength: 0.08, radius: 0.38, threshold: 0.96 },
    accent: '#ffd166',
    accentNum: 0xffd166,
    glowNum: 0xffc866,
    waterColor: 0x2f9fd8,
    points: [
      { color: '#fff0cc', intensity: 0.8, pos: [-1.6, 2.7, 1.6], distance: 9 },
      { color: '#ffe9b8', intensity: 0.7, pos: [1.6, 2.4, -1.6], distance: 9 },
    ],
  },
  island: {
    stageTheme: 'cream',
    stylePack: 'natural',
    background: '#7fd8e8',
    fogColor: '#a8eef2',
    fogDensity: 0.011,
    exposure: 0.96,
    environmentIntensity: 0.58,
    hemi: { sky: '#dff8ff', ground: '#c2a878', intensity: 0.46 },
    key: { color: '#fff6e2', intensity: 2.1, position: [4, 12, 5] },
    rim: { color: '#8ff0ff', intensity: 0.72, position: [-6, 5, -7] },
    bloom: { strength: 0.07, radius: 0.36, threshold: 0.97 },
    accent: '#2fd6c9',
    accentNum: 0x2fd6c9,
    glowNum: 0xffab52,
    waterColor: 0x18b6c4,
    points: [
      { color: '#fff2d2', intensity: 0.75, pos: [-1.6, 2.7, 1.6], distance: 9 },
      { color: '#9ff6ff', intensity: 0.65, pos: [1.8, 2.3, -1.6], distance: 9 },
    ],
  },
  space: {
    stageTheme: 'midnight',
    stylePack: 'neon',
    background: '#050716',
    fogColor: '#0a0f2c',
    fogDensity: 0.02,
    exposure: 1.1,
    environmentIntensity: 0.8,
    hemi: { sky: '#7d86ff', ground: '#150a2a', intensity: 0.65 },
    key: { color: '#d6e6ff', intensity: 2.4, position: [5, 10, 5] },
    rim: { color: '#ff4fd8', intensity: 2.1, position: [-5, 5, -6] },
    bloom: { strength: 0.52, radius: 0.55, threshold: 0.78 },
    accent: '#4be3ff',
    accentNum: 0x4be3ff,
    glowNum: 0x56e6ff,
    waterColor: 0x7b4dff,
    points: [
      { color: '#4be3ff', intensity: 1.5, pos: [-1.6, 2.4, 1.4], distance: 9 },
      { color: '#ff4fd8', intensity: 1.3, pos: [1.6, 2.2, -1.4], distance: 9 },
    ],
  },
};

export interface GolfSceneAssets {
  models: Record<string, Group>;
}

export interface FrameReport {
  ok: boolean;
  safe: { x: number; y: number; width: number; height: number };
  box: { minX: number; minY: number; maxX: number; maxY: number };
  viewport: { width: number; height: number };
}

export interface SceneInfo {
  world: GolfWorld;
  theme: GolfWorld;
  holeId: string;
  qualityKey: string;
  menu: boolean;
  mergedStatic: number;
  staticBefore: number;
  texturesBound: number;
  ballsActive: number;
  ballsVisible: number;
  fitDistance: number;
  fitOk: boolean;
  cameraYaw: number;
  cameraPitch: number;
  guideVisible: boolean;
  particles: number;
  envRoots: number;
  holeObjects: number;
  movableProps: number;
  waterPlanes: number;
  sandPlanes: number;
  rebuiltHoles: number;
}

export interface SyncOptions {
  reducedMotion: boolean;
  menu: boolean;
  aiming: boolean;
  aimAngle: number;
  power: number;
  guideMode: GuideSetting;
}

interface WorldMats {
  fairway: MeshPhysicalMaterial;
  rail: MeshPhysicalMaterial;
  ground: MeshStandardMaterial;
  sand: MeshStandardMaterial;
  glow: MeshStandardMaterial;
  water: MeshPhysicalMaterial;
  waterN: Texture;
}

interface WindmillAnim {
  rotor: Group;
  spec: Windmill;
}

interface MoverAnim {
  mesh: Group;
  spec: Mover;
}

const _v = new Vector3();
const _v2 = new Vector3();
const _plane = new Plane(new Vector3(0, 1, 0), 0);
const _ray = new Raycaster();
const _q = new Quaternion();
const _axis = new Vector3();
const _ndc = new Vector2();

export class GolfScene {
  private readonly stage: Stage3D;
  private readonly assets: GolfSceneAssets;
  private world: GolfWorld = 'garden';
  private hole: GolfHoleSpec | null = null;
  private menu = true;
  private viewW = 390;
  private viewH = 844;
  private portrait = true;
  private camYaw = 0;
  private camPitch = 0.95;
  private camDist = 8;
  private camTarget = new Vector3(0, 0.05, 0);
  private camTargetBase = new Vector3(0, 0.05, 0);
  private followX = 0;
  private followZ = 0;
  private fitOk = false;
  private fitError = 0;

  private readonly envRoots = {} as Record<GolfWorld, Group>;
  private readonly pointLights = {} as Record<GolfWorld, Group>;
  private readonly worldMats = {} as Record<GolfWorld, WorldMats>;
  private readonly textures: Texture[] = [];
  private readonly boundTextures = new Set<string>();
  private mergedStatic = 0;
  private staticBefore = 0;
  private envMatsReady = false;

  private readonly holeRoot = new Group();
  private holeObjects = 0;
  private readonly ownedGeos: BufGeo[] = [];
  private windmillAnims: WindmillAnim[] = [];
  private moverAnims: MoverAnim[] = [];
  private flags: Object3D[] = [];
  private waterUni: WorldMats[] = [];
  private cupRing: Mesh | null = null;
  private teeRing: Mesh | null = null;
  private rebuiltHoles = 0;

  private ballGroup: Group;
  private ballMat: MeshPhysicalMaterial;
  private putterMesh: Group;

  private readonly guideGroup = new Group();
  private readonly aimLine: Line;
  private readonly aimHead: Mesh;
  private readonly pathLine: Line;
  private readonly endRing: Mesh;
  private guideVisible = false;
  private readonly manualGeos: BufGeo[] = [];

  private readonly fx = new FxLayer3D(360);
  private readonly shake = new CameraShake({ maxOffset: 0.05, decayPerSecond: 3.2 });
  private disposed = false;
  private time = 0;
  private trailAcc = 0;
  private arrowTex: CanvasTexture | null = null;

  readonly ready: Promise<void>;

  constructor(stage: Stage3D, assets: GolfSceneAssets) {
    this.stage = stage;
    this.assets = assets;
    this.fx.points.name = 'GolfFx';
    stage.scene.add(this.fx.points);

    // 每世界点光源（仅当前世界可见）
    for (const w of GOLF_WORLDS) {
      const grp = new Group();
      grp.name = `GolfPointLights-${w}`;
      for (const p of WORLD_LOOKS[w].points) {
        const light = new PointLight(new Color(p.color), p.intensity, p.distance, 2.0);
        light.position.set(...p.pos);
        grp.add(light);
      }
      grp.visible = false;
      this.pointLights[w] = grp;
      stage.scene.add(grp);
    }

    // 三世界环境根（不可见世界不参与渲染）
    for (const w of GOLF_WORLDS) {
      const envClone = assets.models[`env-${w}`]!.clone(true);
      envClone.name = `GolfEnv-${w}`;
      let before = 0;
      envClone.traverse((o) => {
        const m = o as Mesh;
        if ((m as unknown as { isMesh?: boolean }).isMesh) {
          before += 1;
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
      mergeStaticByMaterial(envClone, []);
      const merged = envClone.children.filter((c) => (c as Mesh).isMesh).length;
      this.staticBefore += before;
      this.mergedStatic += merged;
      const root = new Group();
      root.name = `GolfWorldRoot-${w}`;
      root.add(envClone);
      root.visible = false;
      this.envRoots[w] = root;
      stage.scene.add(root);
    }

    // 球洞动态根
    this.holeRoot.name = 'GolfHoleRoot';
    stage.scene.add(this.holeRoot);

    // 球（共享高模，替换为带凹坑法线的清漆材质）
    this.ballMat = new MeshPhysicalMaterial({
      name: 'GolfBallLive',
      color: 0xffffff,
      roughness: 0.26,
      metalness: 0.0,
      clearcoat: 0.6,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.15,
    });
    this.ballGroup = assets.models.ball!.clone(true);
    this.ballGroup.name = 'GolfBallLive';
    this.ballGroup.traverse((o) => {
      const m = o as Mesh;
      if ((m as unknown as { isMesh?: boolean }).isMesh) {
        m.material = this.ballMat;
        m.castShadow = true;
        m.receiveShadow = false;
      }
    });
    stage.scene.add(this.ballGroup);

    // 推杆
    this.putterMesh = assets.models.putter!.clone(true);
    this.putterMesh.name = 'GolfPutter';
    this.putterMesh.traverse((o) => {
      const m = o as Mesh;
      if ((m as unknown as { isMesh?: boolean }).isMesh) {
        m.castShadow = true;
        m.receiveShadow = false;
      }
    });
    this.putterMesh.visible = false;
    stage.scene.add(this.putterMesh);

    // 瞄准辅助：方向箭头（实线 + 箭头）、真实物理预测球路（虚线）、落点 / 球洞环
    this.guideGroup.name = 'GolfGuideGroup';
    this.aimLine = new Line(this.makeGeo(2), new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false }));
    this.aimLine.frustumCulled = false;
    const headGeo = new ConeGeometry(0.055, 0.15, 14);
    headGeo.rotateZ(-Math.PI / 2);
    this.manualGeos.push(headGeo);
    this.aimHead = new Mesh(headGeo, new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
    this.pathLine = new Line(
      this.makeGeo(96),
      new LineDashedMaterial({ color: WORLD_LOOKS.garden.accentNum, transparent: true, opacity: 0.95, dashSize: 0.09, gapSize: 0.06, depthWrite: false, toneMapped: false }),
    );
    this.pathLine.frustumCulled = false;
    const endGeo = new RingGeometry(0.065, 0.098, 32).rotateX(-Math.PI / 2);
    this.manualGeos.push(endGeo);
    this.endRing = new Mesh(endGeo, new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
    this.guideGroup.add(this.aimLine, this.aimHead, this.pathLine, this.endRing);
    this.guideGroup.visible = false;
    stage.scene.add(this.guideGroup);

    this.setWorld(this.world);
    this.ready = this.loadWorldTextures();
    void this.ready;
  }

  // ------------------------------------------------------------------ 材质 / 贴图

  private async loadWorldTextures(): Promise<void> {
    const loader = new TextureLoader();
    const load = async (url: string, key: string, srgb: boolean, repX: number, repY: number): Promise<Texture> => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`texture ${url}: HTTP ${res.status}`);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      try {
        const t = await loader.loadAsync(objUrl);
        if (this.disposed) t.dispose();
        t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
        t.wrapS = RepeatWrapping;
        t.wrapT = RepeatWrapping;
        t.repeat.set(repX, repY);
        t.anisotropy = 8;
        t.needsUpdate = true;
        this.textures.push(t);
        this.boundTextures.add(key);
        return t;
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    };
    try {
      for (const w of GOLF_WORLDS) {
        const base = `./assets/textures/tex-golf3d-${w}`;
        const [fairway, fairwayN, rail, railN, ground, groundN, sand, sandN] = await Promise.all([
          load(`${base}-fairway.jpg`, `${w}-fairway`, true, 1.5, 2.0),
          load(`${base}-fairway-normal.jpg`, `${w}-fairway-normal`, false, 1.5, 2.0),
          load(`${base}-rail.jpg`, `${w}-rail`, true, 1, 1),
          load(`${base}-rail-normal.jpg`, `${w}-rail-normal`, false, 1, 1),
          load(`${base}-ground.jpg`, `${w}-ground`, true, 9, 9),
          load(`${base}-ground-normal.jpg`, `${w}-ground-normal`, false, 9, 9),
          load(`${base}-sand.jpg`, `${w}-sand`, true, 1, 1),
          load(`${base}-sand-normal.jpg`, `${w}-sand-normal`, false, 1, 1),
        ]);
        const sleek = w === 'space';
        const fairwayMat = new MeshPhysicalMaterial({
          name: `GolfFairway-${w}`,
          map: fairway,
          normalMap: fairwayN,
          normalScale: new Vector2(sleek ? 0.35 : 0.6, sleek ? 0.35 : 0.6),
          roughness: sleek ? 0.52 : w === 'island' ? 0.82 : 0.88,
          metalness: 0.0,
          clearcoat: sleek ? 0.4 : 0.06,
          clearcoatRoughness: sleek ? 0.22 : 0.6,
        });
        const railMat = new MeshPhysicalMaterial({
          name: `GolfRail-${w}`,
          map: rail,
          normalMap: railN,
          normalScale: new Vector2(0.42, 0.42),
          roughness: 0.4,
          metalness: w === 'space' ? 0.35 : 0.0,
          clearcoat: 0.5,
          clearcoatRoughness: 0.18,
        });
        const groundMat = new MeshStandardMaterial({
          name: `GolfGround-${w}`,
          map: ground,
          normalMap: groundN,
          normalScale: new Vector2(0.6, 0.6),
          roughness: 0.86,
          metalness: 0.0,
        });
        const sandMat = new MeshStandardMaterial({
          name: `GolfSand-${w}`,
          map: sand,
          normalMap: sandN,
          normalScale: new Vector2(0.5, 0.5),
          roughness: 0.95,
          metalness: 0.0,
        });
        const glowCol = new Color(WORLD_LOOKS[w].glowNum);
        const glowMat = new MeshStandardMaterial({
          name: `GolfGlow-${w}`,
          color: glowCol,
          emissive: glowCol,
          emissiveIntensity: 2.2,
          roughness: 0.35,
          metalness: 0.0,
        });
        const waterN = sandN.clone();
        waterN.repeat.set(1, 1);
        waterN.needsUpdate = true;
        this.textures.push(waterN);
        const waterMat = new MeshPhysicalMaterial({
          name: `GolfWater-${w}`,
          color: WORLD_LOOKS[w].waterColor,
          normalMap: waterN,
          normalScale: new Vector2(0.45, 0.45),
          roughness: 0.1,
          metalness: 0.1,
          clearcoat: 0.8,
          clearcoatRoughness: 0.08,
          transparent: true,
          opacity: 0.92,
          envMapIntensity: 0.6,
        });
        this.worldMats[w] = { fairway: fairwayMat, rail: railMat, ground: groundMat, sand: sandMat, glow: glowMat, water: waterMat, waterN };
        // 环境地面圆盘（球道底座之下，延伸至远景）
        const discGeo = new PlaneGeometry(44, 44);
        const uv = discGeo.getAttribute('uv') as BufferAttribute;
        // 地面贴图已在材质上重复 9×9；圆盘保持 0..1，靠材质 repeat 平铺
        void uv;
        discGeo.rotateX(-Math.PI / 2);
        const disc = new Mesh(discGeo, groundMat);
        disc.name = `GolfGroundDisc-${w}`;
        disc.position.y = -0.42;
        disc.receiveShadow = true;
        this.envRoots[w].add(disc);
      }
      // 高尔夫球凹坑法线
      try {
        const bn = await load(ballNormalUrl(), 'ball-normal', false, 1, 1);
        this.ballMat.normalMap = bn;
        this.ballMat.normalScale.set(1.15, 1.15);
        this.ballMat.needsUpdate = true;
      } catch (err) {
        console.warn('[golf3d] ball normal failed', err);
      }
      this.envMatsReady = true;
      for (const w of GOLF_WORLDS) {
        this.remapMaterials(this.envRoots[w], w);
        this.remapMaterials(this.envRoots[w].children[0] ?? this.envRoots[w], w);
      }
      // 环境根经过合批后的网格挂在 envClone（children[0]）里
      for (const w of GOLF_WORLDS) this.remapMaterials(this.envRoots[w], w);
      if (this.hole) this.rebuildHole();
    } catch (err) {
      console.warn('[golf3d] world textures failed', err);
    }
  }

  private remapMaterial(mat: Material, mats: WorldMats): Material {
    const name = mat.name || '';
    switch (name) {
      case 'GolfFairway':
        return mats.fairway;
      case 'GolfRail':
      case 'GolfRailCap':
        return mats.rail;
      case 'GolfGround':
        return mats.ground;
      case 'GolfGlow':
        return mats.glow;
      default:
        return mat;
    }
  }

  private remapMaterials(root: Object3D, world: GolfWorld): void {
    const mats = this.worldMats[world];
    if (!mats) return;
    root.traverse((o) => {
      const m = o as Mesh;
      if (!(m as unknown as { isMesh?: boolean }).isMesh || !m.material || Array.isArray(m.material)) return;
      const next = this.remapMaterial(m.material as Material, mats);
      if (next !== m.material) m.material = next;
    });
  }

  // ------------------------------------------------------------------ 世界 / 球洞搭建

  setWorld(world: GolfWorld): void {
    if (!GOLF_WORLDS.includes(world)) return;
    const changed = world !== this.world;
    this.world = world;
    const look = WORLD_LOOKS[world];
    this.stage.setLook(look.stageTheme, look.stylePack);
    this.stage.setAtmosphere({
      background: look.background,
      fogColor: look.fogColor,
      fogDensity: look.fogDensity,
      exposure: look.exposure,
      environmentIntensity: look.environmentIntensity,
      hemi: look.hemi,
      key: look.key,
      rim: look.rim,
      bloom: look.bloom,
    });
    for (const w of GOLF_WORLDS) {
      this.envRoots[w].visible = w === world;
      this.pointLights[w].visible = w === world;
    }
    (this.pathLine.material as LineDashedMaterial).color.setHex(look.accentNum);
    (this.endRing.material as MeshBasicMaterial).color.setHex(look.accentNum);
    if (changed) {
      for (const t of this.textures) t.needsUpdate = true;
    }
  }

  setHole(hole: GolfHoleSpec, world: GolfWorld): void {
    if (world !== this.world) this.setWorld(world);
    const same = this.hole !== null && this.hole.id === hole.id;
    this.hole = hole;
    if (!same) {
      this.rebuildHole();
      void this.fitCamera();
    }
  }

  private spawn(id: string, cast = true, receive = true): Group {
    const g = this.assets.models[id]!.clone(true);
    g.traverse((o) => {
      const m = o as Mesh;
      if ((m as unknown as { isMesh?: boolean }).isMesh) {
        m.castShadow = cast;
        m.receiveShadow = receive;
      }
    });
    return g;
  }

  private clearHole(): void {
    for (const c of [...this.holeRoot.children]) this.holeRoot.remove(c);
    for (const g of this.ownedGeos) g.dispose();
    this.ownedGeos.length = 0;
    this.windmillAnims = [];
    this.moverAnims = [];
    this.flags = [];
    this.waterUni = [];
    this.cupRing = null;
    this.teeRing = null;
    this.holeObjects = 0;
  }

  private rebuildHole(): void {
    const hole = this.hole;
    if (!hole) return;
    this.clearHole();
    const w = hole.width;
    const d = hole.height;
    const root = this.holeRoot;
    const push = (o: Object3D): void => {
      root.add(o);
      this.holeObjects += 1;
    };

    // 球道绿台（green.glb 基准 4.4×6.0）
    const green = this.spawn('green');
    green.name = 'GolfGreen';
    green.scale.set(w / 4.4, 1, d / 6.0);

    // 围栏：外圈 4 段（内侧面正好贴在物理边界 ±w/2、±d/2）+ 角柱
    const addRail = (x: number, z: number, rw: number, rd: number): void => {
      const rail = this.spawn('rail');
      if (rw >= rd) {
        rail.scale.set(rw, 1, rd / T);
      } else {
        rail.rotation.y = Math.PI / 2;
        rail.scale.set(rd, 1, rw / T);
      }
      rail.position.set(x, 0, z);
      push(rail);
    };
    const addPost = (x: number, z: number, s = 0.82): void => {
      const post = this.spawn('corner');
      post.scale.set(s, 1, s);
      post.position.set(x, 0, z);
      push(post);
    };
    const ox = w / 2 + T / 2;
    const oz = d / 2 + T / 2;
    addRail(0, -oz, w + 2 * T, T);
    addRail(0, oz, w + 2 * T, T);
    addRail(-ox, 0, T, d);
    addRail(ox, 0, T, d);
    addPost(-ox, -oz, 0.86);
    addPost(ox, -oz, 0.86);
    addPost(-ox, oz, 0.86);
    addPost(ox, oz, 0.86);

    // 内墙（物理矩形障碍）+ 两端立柱
    for (const rl of hole.walls) {
      addRail(rl.x, rl.z, rl.w, rl.d);
      if (rl.w >= rl.d) {
        addPost(rl.x - rl.w / 2, rl.z, 0.78);
        addPost(rl.x + rl.w / 2, rl.z, 0.78);
      } else {
        addPost(rl.x, rl.z - rl.d / 2, 0.78);
        addPost(rl.x, rl.z + rl.d / 2, 0.78);
      }
    }

    // 沙坑（贴地沙面，UV 按尺寸缩放）
    for (const rc of hole.sands) {
      const geo = new PlaneGeometry(rc.w, rc.d);
      geo.rotateX(-Math.PI / 2);
      const uv = geo.getAttribute('uv') as BufferAttribute;
      for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * rc.w * 0.95, uv.getY(i) * rc.d * 0.95);
      this.ownedGeos.push(geo);
      const mesh = new Mesh(geo, this.worldMats[this.world]?.sand ?? (this.assets.models.green!.children.find((c) => (c as Mesh).isMesh) as Mesh).material!);
      mesh.name = `GolfSand-${rc.x}-${rc.z}`;
      mesh.position.set(rc.x, 0.012, rc.z);
      mesh.receiveShadow = true;
      push(mesh);
    }

    // 水池（半透明清漆水面 + 流动法线）
    for (const rc of hole.waters) {
      const geo = new PlaneGeometry(rc.w, rc.d);
      geo.rotateX(-Math.PI / 2);
      const uv = geo.getAttribute('uv') as BufferAttribute;
      for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * rc.w * 0.9, uv.getY(i) * rc.d * 0.9);
      this.ownedGeos.push(geo);
      const wm = this.worldMats[this.world];
      const mesh = new Mesh(geo, wm ? wm.water : new MeshStandardMaterial({ color: 0x2a8fd0, roughness: 0.2 }));
      mesh.name = `GolfWater-${rc.x}-${rc.z}`;
      mesh.position.set(rc.x, 0.016, rc.z);
      mesh.receiveShadow = true;
      push(mesh);
      if (wm) this.waterUni.push(wm);
    }

    // 坡度提示（半透明箭头贴花）
    if (hole.slopes.length > 0) {
      if (!this.arrowTex) this.arrowTex = makeArrowTexture();
      const mats = this.worldMats[this.world];
      for (const sl of hole.slopes) {
        const geo = new PlaneGeometry(Math.min(sl.w * 0.66, 1.1), Math.min(sl.d * 0.66, 1.1));
        geo.rotateX(-Math.PI / 2);
        const uv = geo.getAttribute('uv') as BufferAttribute;
        for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(sl.w / 0.55)), uv.getY(i) * Math.max(1, Math.round(sl.d / 0.55)));
        this.ownedGeos.push(geo);
        const mat = new MeshBasicMaterial({
          map: this.arrowTex,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
          color: WORLD_LOOKS[this.world].accentNum,
          toneMapped: false,
        });
        const mesh = new Mesh(geo, mat);
        mesh.name = 'GolfSlopeMark';
        mesh.position.set(sl.x, 0.02, sl.z);
        mesh.rotation.y = Math.atan2(-sl.ax, -sl.az);
        push(mesh);
        void mats;
      }
    }

    // 加速带（boost.glb 箭头指向 -z）
    for (const bs of hole.boosts) {
      const m = this.spawn('boost', false, true);
      m.name = 'GolfBoostPad';
      m.scale.set(bs.w, 1, bs.d);
      const bl = Math.hypot(bs.bx, bs.bz) || 1;
      m.rotation.y = Math.atan2(-bs.bx / bl, -bs.bz / bl);
      m.position.set(bs.x, 0.013, bs.z);
      push(m);
    }

    // 弹力柱（bumper.glb 基准半径 0.30）
    for (const bp of hole.bumpers) {
      const m = this.spawn('bumper');
      m.name = 'GolfBumper';
      m.scale.setScalar(bp.r / 0.3);
      m.position.set(bp.x, 0, bp.z);
      push(m);
    }

    // 风车（Rotor 节点抽出后绕 y 旋转，与内核叶片公式严格一致）
    for (const bm of hole.windmills) {
      const holder = new Group();
      holder.name = 'GolfWindmill';
      holder.position.set(bm.x, 0, bm.z);
      const wm = this.spawn('windmill');
      const rotor = new Group();
      rotor.name = 'GolfRotorLive';
      for (const nm of ['WindmillRotor', 'RotorStripeA', 'RotorStripeB']) {
        const node = wm.getObjectByName(nm);
        if (node) rotor.add(node);
      }
      rotor.scale.set(bm.len, 1, bm.width);
      wm.add(rotor);
      holder.add(wm);
      push(holder);
      this.windmillAnims.push({ rotor, spec: bm });
    }

    // 移动光墙（mover.glb 1.0×0.26×0.26）
    for (const mv of hole.movers) {
      const m = this.spawn('mover', false, true);
      m.name = 'GolfMover';
      m.scale.set(mv.w, 1, mv.d / 0.26);
      m.position.set(mv.x, 0, mv.z);
      push(m);
      this.moverAnims.push({ mesh: m, spec: mv });
    }

    // 球洞旗
    const cup = this.spawn('cup-flag');
    cup.name = 'GolfCupFlag';
    cup.position.set(hole.hole.x, 0.002, hole.hole.z);
    push(cup);
    const cloth = cup.getObjectByName('FlagCloth');
    if (cloth) this.flags.push(cloth);

    // 球洞高亮环（当前世界强调色）
    const cupGeo = new RingGeometry(hole.holeRadius + 0.015, hole.holeRadius + 0.05, 48).rotateX(-Math.PI / 2);
    this.ownedGeos.push(cupGeo);
    this.cupRing = new Mesh(
      cupGeo,
      new MeshBasicMaterial({ color: WORLD_LOOKS[this.world].accentNum, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false }),
    );
    this.cupRing.name = 'GolfCupRing';
    this.cupRing.position.set(hole.hole.x, 0.024, hole.hole.z);
    root.add(this.cupRing);

    // 发球台标记环
    const teeGeo = new RingGeometry(0.075, 0.1, 36).rotateX(-Math.PI / 2);
    this.ownedGeos.push(teeGeo);
    this.teeRing = new Mesh(
      teeGeo,
      new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false }),
    );
    this.teeRing.name = 'GolfTeeRing';
    this.teeRing.position.set(hole.tee.x, 0.022, hole.tee.z);
    root.add(this.teeRing);

    root.add(green);
    if (this.envMatsReady) this.remapMaterials(root, this.world);
    else {
      // 贴图未就绪时也先做一次权威映射（若已加载当前世界材质则替换，否则保持 GLB 自带材质）
      if (this.worldMats[this.world]) this.remapMaterials(root, this.world);
    }
    this.rebuiltHoles += 1;
  }

  // ------------------------------------------------------------------ 相机 / 视口

  onQualityChanged(): void {
    void this.fitCamera();
  }

  setViewport(width: number, height: number, menu: boolean): void {
    this.viewW = Math.max(1, width);
    this.viewH = Math.max(1, height);
    this.menu = menu;
    this.portrait = this.viewW < this.viewH;
    this.camYaw = 0;
    this.camPitch = menu ? (this.portrait ? 0.88 : 0.78) : this.portrait ? 0.97 : 0.9;
    void this.fitCamera();
  }

  private async fitCamera(): Promise<void> {
    const cam = this.stage.camera;
    const box = this.stage.box;
    const w = this.viewW;
    const h = this.viewH;
    const hole = this.hole;
    cam.fov = 34;
    cam.aspect = w / h;
    cam.setViewOffset(w, h, -(box.cx - w / 2), -(box.cy - h / 2), w, h);
    cam.updateProjectionMatrix();
    const padX = box.width * (this.menu ? 0.02 : 0.03);
    const padY = box.height * (this.menu ? 0.02 : 0.035);
    const bx0 = box.x + padX;
    const bx1 = box.x + box.width - padX;
    const by0 = box.y + padY;
    const by1 = box.y + box.height - padY;
    const halfW = (hole ? hole.width : 4.4) / 2 + 0.42;
    const halfD = (hole ? hole.height : 6.0) / 2 + 0.42;
    const corners: Vector3[] = [
      new Vector3(-halfW, 0, -halfD),
      new Vector3(halfW, 0, -halfD),
      new Vector3(-halfW, 0, halfD),
      new Vector3(halfW, 0, halfD),
      new Vector3(-halfW, 0.42, -halfD),
      new Vector3(halfW, 0.42, -halfD),
      new Vector3(-halfW, 0.42, halfD),
      new Vector3(halfW, 0.42, halfD),
    ];
    this.camTargetBase.set(0, 0.05, 0.05);
    this.camTarget.copy(this.camTargetBase);
    // 主菜单展示相机会做缓慢摆动（yaw ±0.045 / pitch ±0.008 rad），取景必须把摆幅极值一起算进去，
    // 否则某个摆动相位会把球道角落推出安全框（实测 744×1133 主菜单会偶发 vfit=fail）。
    const swayList: Array<[number, number]> = this.menu
      ? [[0, 0], [-0.045, 0], [0.045, 0], [0, -0.008], [0, 0.008], [-0.045, -0.008], [0.045, -0.008], [-0.045, 0.008], [0.045, 0.008]]
      : [[0, 0]];
    const place = (D: number, swayYaw = 0, swayPitch = 0): void => {
      const pitch = this.camPitch + swayPitch;
      const ch = Math.cos(pitch);
      const yaw = this.camYaw + swayYaw;
      cam.position.set(
        this.camTarget.x + Math.sin(yaw) * ch * D,
        this.camTarget.y + Math.sin(pitch) * D,
        this.camTarget.z + Math.cos(yaw) * ch * D,
      );
      cam.up.set(0, 1, 0);
      cam.lookAt(this.camTarget);
      cam.updateMatrixWorld();
    };
    let lo = 2.5;
    let hi = 26;
    for (let it = 0; it < 22; it += 1) {
      const mid = (lo + hi) / 2;
      let ok = true;
      outer: for (const [sy, sp] of swayList) {
        place(mid, sy, sp);
        for (const p of corners) {
          _v.copy(p).project(cam);
          const px = ((_v.x + 1) / 2) * w;
          const py = ((1 - _v.y) / 2) * h;
          if (px < bx0 || px > bx1 || py < by0 || py > by1) {
            ok = false;
            break outer;
          }
        }
      }
      if (ok) hi = mid;
      else lo = mid;
    }
    this.camDist = hi;
    this.fitOk = true;
    this.fitError = 0;
    place(this.camDist, 0, 0);
    void box;
  }

  raycastGround(clientX: number, clientY: number, rect: DOMRect): { x: number; z: number } | null {
    _ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    _ray.setFromCamera(_ndc, this.stage.camera);
    const hit = _ray.ray.intersectPlane(_plane, _v2);
    if (!hit) return null;
    return { x: hit.x, z: hit.z };
  }

  worldToView(x: number, y: number, z: number): { x: number; y: number } {
    const p = this.stage.projectToView(x, y, z);
    return { x: p.x, y: p.y };
  }

  // ------------------------------------------------------------------ 事件特效

  handleEventFx(ev: GolfEvent): void {
    const look = WORLD_LOOKS[this.world];
    const acc = look.accentNum;
    switch (ev.type) {
      case 'shot': {
        this.shake.add(0.03 + ev.power * 0.05);
        this.fx.emit({ position: [ev.angle >= -99 ? this.ballGroup.position.x : 0, BALL_Y * 0.6, this.ballGroup.position.z], count: 6, color: 0xfff4d6, speed: 0.5, lifeMs: 320, gravity: -1.2, size: 0.07 });
        break;
      }
      case 'wall':
      case 'mover': {
        if (ev.type === 'wall') this.shake.add(Math.min(0.1, 0.03 + ev.speed * 0.03));
        else this.shake.add(0.05);
        this.fx.emit({ position: [ev.x, 0.08, ev.z], count: 5, color: look.accentNum, speed: 0.9, lifeMs: 360, gravity: -2.4, size: 0.07 });
        break;
      }
      case 'windmill': {
        this.shake.add(0.06);
        this.fx.emit({ position: [ev.x, 0.12, ev.z], count: 8, color: 0xfff1c9, speed: 1.2, lifeMs: 420, gravity: -2.2, size: 0.08 });
        break;
      }
      case 'bumper': {
        this.shake.add(0.08);
        this.fx.emit({ position: [ev.x, 0.14, ev.z], count: 16, color: acc, speed: 1.7, lifeMs: 560, gravity: -2.6, size: 0.09 });
        break;
      }
      case 'sand': {
        this.fx.emit({ position: [this.ballGroup.position.x, 0.04, this.ballGroup.position.z], count: 10, color: 0xf1dca6, speed: 0.55, lifeMs: 520, gravity: -1.6, size: 0.075 });
        break;
      }
      case 'water': {
        this.shake.add(0.07);
        this.fx.emit({ position: [ev.x, 0.06, ev.z], count: 26, color: 0xa8ecff, speed: 1.9, lifeMs: 760, gravity: -5.2, size: 0.1 });
        this.fx.emit({ position: [ev.x, 0.05, ev.z], count: 10, color: 0xffffff, speed: 1.1, lifeMs: 520, gravity: -3.5, size: 0.075 });
        break;
      }
      case 'boost': {
        this.fx.emit({ position: [this.ballGroup.position.x, 0.05, this.ballGroup.position.z], count: 14, color: look.glowNum, speed: 1.4, lifeMs: 480, gravity: -1.0, size: 0.085 });
        break;
      }
      case 'cup': {
        this.shake.add(0.04);
        this.fx.emit({ position: [ev.x, 0.08, ev.z], count: 14, color: ev.ace ? 0xffe27a : acc, speed: 1.5, lifeMs: 620, gravity: -2.2, size: 0.09 });
        break;
      }
      case 'holed': {
        if (ev.holed && this.hole) {
          const x = this.hole.hole.x;
          const z = this.hole.hole.z;
          this.shake.add(ev.ace ? 0.16 : 0.1);
          const n = ev.ace ? 46 : 26;
          this.fx.emit({ position: [x, 0.12, z], count: n, color: acc, speed: ev.ace ? 2.7 : 2.0, lifeMs: ev.ace ? 1200 : 880, gravity: -2.2, size: 0.12 });
          this.fx.emit({ position: [x, 0.12, z], count: Math.round(n * 0.5), color: 0xffe27a, speed: ev.ace ? 2.2 : 1.6, lifeMs: ev.ace ? 1100 : 820, gravity: -1.8, size: 0.1 });
        }
        break;
      }
      default:
        break;
    }
  }

  // ------------------------------------------------------------------ 瞄准辅助

  private makeGeo(n: number): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
    this.manualGeos.push(g);
    return g;
  }

  private setLine(line: Line, pts: Array<{ x: number; z: number }>, maxPts: number, y: number): void {
    const attr = line.geometry.getAttribute('position') as BufferAttribute;
    const n = Math.min(pts.length, maxPts);
    if (n < 2) {
      line.visible = false;
      return;
    }
    // 等距抽样，保留首尾与轨迹形状
    const stride = Math.max(1, Math.ceil((pts.length - 1) / (maxPts - 1)));
    let k = 0;
    for (let i = 0; i < pts.length && k < maxPts; i += stride) {
      const p = pts[i]!;
      attr.setXYZ(k, p.x, y, p.z);
      k += 1;
    }
    const last = pts[pts.length - 1]!;
    if (k < maxPts && (pts.length - 1) % stride !== 0) {
      attr.setXYZ(k, last.x, y, last.z);
      k += 1;
    }
    attr.needsUpdate = true;
    line.geometry.setDrawRange(0, k);
    if (line.material instanceof LineDashedMaterial) line.computeLineDistances();
    line.visible = true;
  }

  private updateAimGuide(state: GolfState, opts: SyncOptions): void {
    const show = !opts.menu && opts.aiming && state.phase === 'aiming' && opts.guideMode !== 'off';
    if (!show) {
      this.guideGroup.visible = false;
      this.guideVisible = false;
      return;
    }
    const bx = state.ball.x;
    const bz = state.ball.z;
    const dx = Math.sin(opts.aimAngle);
    const dz = -Math.cos(opts.aimAngle);
    const len = 0.5 + opts.power * 0.62;
    const attr = this.aimLine.geometry.getAttribute('position') as BufferAttribute;
    attr.setXYZ(0, bx + dx * 0.13, 0.03, bz + dz * 0.13);
    attr.setXYZ(1, bx + dx * len, 0.03, bz + dz * len);
    attr.needsUpdate = true;
    this.aimLine.geometry.setDrawRange(0, 2);
    this.aimLine.visible = true;
    this.aimHead.position.set(bx + dx * (len + 0.075), 0.034, bz + dz * (len + 0.075));
    this.aimHead.rotation.y = Math.PI / 2 - opts.aimAngle;
    this.aimHead.visible = true;

    let pv: ReturnType<typeof previewShotGolf> | null = null;
    try {
      pv = previewShotGolf(state, opts.aimAngle, opts.power);
    } catch {
      pv = null;
    }
    const full = opts.guideMode === 'full';
    if (pv && pv.path.length >= 2) {
      let pts = pv.path;
      if (!full) {
        const cut = Math.max(3, Math.floor(pts.length * 0.36));
        pts = pts.slice(0, cut);
      }
      this.setLine(this.pathLine, pts, 96, 0.028);
      if (full) {
        const end = pts[pts.length - 1]!;
        this.endRing.visible = true;
        this.endRing.position.set(end.x, 0.03, end.z);
        (this.endRing.material as MeshBasicMaterial).color.setHex(pv.holed ? 0xffe27a : WORLD_LOOKS[this.world].accentNum);
      } else {
        this.endRing.visible = false;
      }
    } else {
      this.pathLine.visible = false;
      this.endRing.visible = false;
    }
    this.guideGroup.visible = true;
    this.guideVisible = true;
  }

  // ------------------------------------------------------------------ 每帧同步

  sync(state: GolfState | null, dtSec: number, opts: SyncOptions): void {
    if (this.disposed || !state) return;
    this.time += dtSec;
    const dtMs = dtSec * 1000;
    const look = WORLD_LOOKS[this.world];
    const rolling = state.phase === 'rolling';
    const simTime = opts.menu ? this.time : state.time;

    // FollowCam：滚动时轻微跟随球，回到瞄准时平滑归中
    const tgtX = !opts.menu && rolling ? Math.max(-0.45, Math.min(0.45, state.ball.x * 0.22)) : 0;
    const tgtZ = !opts.menu && rolling ? Math.max(-0.35, Math.min(0.35, state.ball.z * 0.18)) : 0;
    const k = Math.min(1, dtSec * 3.2);
    this.followX += (tgtX - this.followX) * k;
    this.followZ += (tgtZ - this.followZ) * k;

    const cam = this.stage.camera;
    if (this.fitOk && this.hole) {
      const swayYaw = opts.menu && !opts.reducedMotion ? Math.sin(this.time * 0.2) * 0.045 : 0;
      const swayPitch = opts.menu && !opts.reducedMotion ? Math.sin(this.time * 0.16) * 0.008 : 0;
      const pitch = this.camPitch + swayPitch;
      const ch = Math.cos(pitch);
      const D = this.camDist;
      const yaw = this.camYaw + swayYaw;
      const tx = this.camTargetBase.x + this.followX;
      const tz = this.camTargetBase.z + this.followZ;
      cam.position.set(tx + Math.sin(yaw) * ch * D, this.camTargetBase.y + Math.sin(pitch) * D, tz + Math.cos(yaw) * ch * D);
      cam.up.set(0, 1, 0);
      cam.lookAt(tx, this.camTargetBase.y, tz);
      const sh = this.shake.update(dtMs, opts.reducedMotion);
      cam.position.x += sh[0];
      cam.position.y += sh[1];
      cam.position.z += sh[2];
      cam.updateMatrixWorld();
    }

    // 机关动画（与内核物理同一时刻基准：滚动时用 state.time，瞄准时冻结，菜单用展示时钟）
    if (this.hole) {
      for (const wa of this.windmillAnims) {
        const bm = wa.spec;
        wa.rotor.rotation.y = -(bm.phase + (bm.dir * TAU * simTime) / bm.period);
      }
      for (const ma of this.moverAnims) {
        const mv = ma.spec;
        const ph = (TAU * simTime) / mv.period + mv.phase;
        const off = Math.sin(ph) * mv.amp;
        ma.mesh.position.set(mv.x + (mv.axis === 'x' ? off : 0), 0, mv.z + (mv.axis === 'z' ? off : 0));
      }
      for (const fl of this.flags) fl.rotation.y = opts.reducedMotion ? 0 : Math.sin(this.time * 2.6) * 0.22;
    }
    // 水面流动
    for (const wm of this.waterUni) {
      wm.waterN.offset.x = (this.time * 0.035) % 1;
      wm.waterN.offset.y = (this.time * 0.022) % 1;
    }
    if (this.cupRing) {
      const s = opts.reducedMotion ? 1 : 1 + Math.sin(this.time * 3.4) * 0.07;
      this.cupRing.scale.set(s, 1, s);
      (this.cupRing.material as MeshBasicMaterial).opacity = rolling ? 0.35 : 0.62;
    }
    if (this.teeRing) {
      const s = opts.reducedMotion ? 1 : 1 + Math.sin(this.time * 2.6 + 1.2) * 0.06;
      this.teeRing.scale.set(s, 1, s);
      this.teeRing.visible = state.strokes === 0 && state.phase === 'aiming';
    }

    // 球位置 / 滚动
    const b = state.ball;
    const bx = b.x;
    const bz = b.z;
    const showBallY = state.phase === 'holed' && !opts.menu ? BALL_Y * 0.55 : BALL_Y;
    this.ballGroup.position.set(bx, showBallY, bz);
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 0.02 && rolling) {
      const ang = (sp * dtSec) / BALL_R;
      _axis.set(b.vz / sp, 0, -b.vx / sp);
      _q.setFromAxisAngle(_axis, ang);
      this.ballGroup.quaternion.premultiply(_q);
      // 高速拖尾微光
      if (!opts.reducedMotion && sp > 1.0) {
        this.trailAcc += dtSec;
        if (this.trailAcc > 0.045) {
          this.trailAcc = 0;
          this.fx.emit({ position: [bx, BALL_Y * 0.8, bz], count: 1, color: look.accentNum, speed: 0.12, lifeMs: 380, gravity: -0.4, size: 0.05 });
        }
      }
    } else if (!rolling) {
      this.trailAcc = 0;
    }

    // 推杆：仅瞄准态，随力度后拉
    const aimingNow = !opts.menu && state.phase === 'aiming' && opts.aiming;
    if (aimingNow) {
      const gap = 0.1 + opts.power * 0.24;
      const dx = Math.sin(opts.aimAngle);
      const dz = -Math.cos(opts.aimAngle);
      this.putterMesh.visible = true;
      this.putterMesh.position.set(bx - dx * gap, 0, bz - dz * gap);
      this.putterMesh.rotation.set(0, -opts.aimAngle, 0);
    } else {
      this.putterMesh.visible = false;
    }

    this.updateAimGuide(state, opts);
    this.fx.update(dtMs);
  }

  frameReport(): FrameReport {
    const box = this.stage.box;
    const cam = this.stage.camera;
    cam.updateMatrixWorld(true);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const hole = this.hole;
    const halfW = (hole ? hole.width : 4.4) / 2 + 0.42;
    const halfD = (hole ? hole.height : 6.0) / 2 + 0.42;
    const pts: Vector3[] = [
      new Vector3(-halfW, 0, -halfD),
      new Vector3(halfW, 0, -halfD),
      new Vector3(-halfW, 0, halfD),
      new Vector3(halfW, 0, halfD),
    ];
    for (const p of pts) {
      _v.copy(p).project(cam);
      const px = ((_v.x + 1) / 2) * this.viewW;
      const py = ((1 - _v.y) / 2) * this.viewH;
      minX = Math.min(minX, px);
      minY = Math.min(minY, py);
      maxX = Math.max(maxX, px);
      maxY = Math.max(maxY, py);
    }
    const ok = minX >= box.x - 2 && maxX <= box.x + box.width + 2 && minY >= box.y - 2 && maxY <= box.y + box.height + 2;
    return {
      ok,
      safe: { x: box.x, y: box.y, width: box.width, height: box.height },
      box: { minX, minY, maxX, maxY },
      viewport: { width: this.viewW, height: this.viewH },
    };
  }

  info(): SceneInfo {
    return {
      world: this.world,
      theme: this.world,
      holeId: this.hole?.id ?? '',
      qualityKey: this.stage.qualityPreset.key,
      menu: this.menu,
      mergedStatic: this.mergedStatic,
      staticBefore: this.staticBefore,
      texturesBound: this.boundTextures.size,
      ballsActive: 1,
      ballsVisible: 1,
      fitDistance: this.camDist,
      fitOk: this.fitOk,
      cameraYaw: this.camYaw,
      cameraPitch: this.camPitch,
      guideVisible: this.guideVisible,
      particles: this.fx.capacity,
      envRoots: GOLF_WORLDS.length,
      holeObjects: this.holeObjects,
      movableProps: this.windmillAnims.length + this.moverAnims.length,
      waterPlanes: this.waterUni.length,
      sandPlanes: this.hole ? this.hole.sands.length : 0,
      rebuiltHoles: this.rebuiltHoles,
    };
  }

  stageStats(): StageStats {
    return this.stage.render(16);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const t of this.textures) t.dispose();
    for (const w of GOLF_WORLDS) {
      const m = this.worldMats[w];
      if (m) {
        m.fairway.dispose();
        m.rail.dispose();
        m.ground.dispose();
        m.sand.dispose();
        m.glow.dispose();
        m.water.dispose();
      }
    }
    this.ballMat.dispose();
    for (const g of this.ownedGeos) g.dispose();
    for (const g of this.manualGeos) g.dispose();
    this.arrowTex?.dispose();
  }
}

function makeArrowTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(64, 12);
  ctx.lineTo(104, 62);
  ctx.lineTo(78, 62);
  ctx.lineTo(78, 116);
  ctx.lineTo(50, 116);
  ctx.lineTo(50, 62);
  ctx.lineTo(24, 62);
  ctx.closePath();
  ctx.fill();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

// 静态合批（按材质分组，减少 draw call；与 td3d / pool3d 同一实现）
function mergeStaticByMaterial(root: Object3D, skipPrefixes: readonly string[]): number {
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const meshes: Mesh[] = [];
  root.traverse((o) => {
    const m = o as Mesh;
    if (!(m as unknown as { isMesh?: boolean }).isMesh || !m.geometry || !m.material || Array.isArray(m.material)) return;
    const name = (o as { name?: string }).name ?? '';
    if (skipPrefixes.some((p) => name.startsWith(p))) return;
    meshes.push(m);
  });
  if (meshes.length === 0) return 0;
  interface GroupEntry {
    mat: Material;
    geos: BufGeo[];
    cast: boolean;
    receive: boolean;
  }
  const groups = new Map<Material, GroupEntry>();
  const staged: BufGeo[] = [];
  for (const m of meshes) {
    const mat = m.material as Material;
    const rel = invRoot.clone().multiply(m.matrixWorld);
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
      geo.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2), 2));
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
    let geo: BufGeo | null = null;
    try {
      geo = mergeGeometries(g.geos, false);
    } catch {
      geo = null;
    }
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
  for (const mesh of merged) root.add(mesh);
  return meshes.length - merged.length;
}