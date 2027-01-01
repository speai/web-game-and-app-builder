// pool3d 场景层：Stage3D 俯视斜角精雕球房。
// 三主题球房（classic / neon / royal）+ 台球桌（多材质语义映射：台呢 / 亮漆胡桃木 / 地板 / 墙纸 / 挂画）
// + 16 颗清漆物理球（MeshPhysicalMaterial clearcoat 1.0，程序化球贴图）+ 球杆（瞄准 / 蓄力后拉）
// + 虚线瞄准辅助 + 落袋动画 + 粒子 / 镜头震动 + 自适应相机取景（竖屏长轴竖置 / 横屏横置）。

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Line,
  LineDashedMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  Object3D,
  Plane,
  PointLight,
  Quaternion,
  Raycaster,
  RepeatWrapping,
  RingGeometry,
  SRGBColorSpace,
  SphereGeometry,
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
  POCKETS,
  POOL_THEMES,
  TABLE_HALF_L,
  TABLE_HALF_W,
  aimPreview,
  ballSpeed,
  type PoolEvent,
  type PoolState,
  type ThemeId,
} from '@games3d/kernel-pool3d';
import { CameraShake, FxLayer3D, type Stage3D, type StageStats, type StylePackKey, type ThemeKey } from '@games3d/render';
import { ballTextureUrl, type GuideSetting } from './options.js';

const R = BALL_R;
const BALL_Y = R;

export interface ThemeLook {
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
  points: Array<{ color: string; intensity: number; pos: [number, number, number]; distance: number }>;
  floorGlow: number;
}

export const THEME_LOOKS: Record<ThemeId, ThemeLook> = {
  classic: {
    stageTheme: 'cream',
    stylePack: 'natural',
    background: '#120b07',
    fogColor: '#1b110b',
    fogDensity: 0.022,
    exposure: 0.96,
    environmentIntensity: 0.62,
    hemi: { sky: '#ffe7c4', ground: '#2b1a10', intensity: 0.4 },
    key: { color: '#fff0d6', intensity: 2.2, position: [-2.6, 8.5, 3.6] },
    rim: { color: '#ffc78a', intensity: 0.85, position: [4.5, 4.2, -5] },
    bloom: { strength: 0.07, radius: 0.35, threshold: 0.98 },
    accent: '#ffd166',
    accentNum: 0xffd166,
    points: [
      { color: '#ffd89a', intensity: 2.15, pos: [-0.62, 1.25, 0], distance: 7 },
      { color: '#ffd89a', intensity: 1.95, pos: [0, 1.3, 0], distance: 7 },
      { color: '#ffd89a', intensity: 2.15, pos: [0.62, 1.25, 0], distance: 7 },
    ],
    floorGlow: 0,
  },
  neon: {
    stageTheme: 'midnight',
    stylePack: 'neon',
    background: '#05060f',
    fogColor: '#0a0b1c',
    fogDensity: 0.026,
    exposure: 1.02,
    environmentIntensity: 0.55,
    hemi: { sky: '#8a78ff', ground: '#160a26', intensity: 0.44 },
    key: { color: '#d8ecff', intensity: 1.95, position: [-2.6, 8.5, 3.6] },
    rim: { color: '#ff3fd0', intensity: 1.9, position: [4.5, 4.6, -5] },
    bloom: { strength: 0.3, radius: 0.52, threshold: 0.8 },
    accent: '#18e0ff',
    accentNum: 0x18e0ff,
    points: [
      { color: '#18e0ff', intensity: 2.0, pos: [-0.62, 1.25, 0], distance: 7 },
      { color: '#ff2bd6', intensity: 1.7, pos: [0, 1.25, 0], distance: 7 },
      { color: '#18e0ff', intensity: 2.0, pos: [0.62, 1.25, 0], distance: 7 },
    ],
    floorGlow: 0.32,
  },
  royal: {
    stageTheme: 'ember',
    stylePack: 'dusk',
    background: '#120608',
    fogColor: '#1a0a0c',
    fogDensity: 0.024,
    exposure: 0.98,
    environmentIntensity: 0.68,
    hemi: { sky: '#ffe2c0', ground: '#38121a', intensity: 0.44 },
    key: { color: '#fff0d2', intensity: 2.05, position: [-2.6, 8.5, 3.6] },
    rim: { color: '#ff8f9e', intensity: 0.9, position: [4.5, 4.2, -5] },
    bloom: { strength: 0.08, radius: 0.38, threshold: 1.0 },
    accent: '#e2bc62',
    accentNum: 0xe2bc62,
    points: [
      { color: '#ffd9a0', intensity: 1.35, pos: [-0.8, 1.9, 0], distance: 7.5 },
      { color: '#ffe2b8', intensity: 1.5, pos: [0, 1.85, 0], distance: 8 },
      { color: '#ffd9a0', intensity: 1.35, pos: [0.8, 1.9, 0], distance: 7.5 },
    ],
    floorGlow: 0,
  },
};

export interface PoolAssets {
  table: Group;
  env: Record<ThemeId, Group>;
  cue: Group;
  rack: Group;
  chalk: Group;
  trophy: Group;
}

export interface FrameReport {
  ok: boolean;
  safe: { x: number; y: number; width: number; height: number };
  box: { minX: number; minY: number; maxX: number; maxY: number };
  viewport: { width: number; height: number };
}

export interface SceneInfo {
  theme: ThemeId;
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
  pocketAnims: number;
  particles: number;
  envRoots: number;
}

export interface SyncOptions {
  reducedMotion: boolean;
  menu: boolean;
  aiming: boolean;
  aimAngle: number;
  power: number;
  guideMode: GuideSetting;
  autoMode: boolean;
}

interface PocketAnim {
  id: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  t: number;
  dur: number;
}

const _v = new Vector3();
const _v2 = new Vector3();
const _plane = new Plane(new Vector3(0, 1, 0), -0.035);
const _ray = new Raycaster();
const _q = new Quaternion();
const _axis = new Vector3();
const _ndc = new Vector2();

export class PoolScene {
  private readonly stage: Stage3D;
  private readonly assets: PoolAssets;
  private theme: ThemeId = 'classic';
  private menu = true;
  private viewW = 390;
  private viewH = 844;
  private portrait = true;
  private camYaw = Math.PI / 2;
  private camPitch = 1.02;
  private camDist = 4;
  private camTarget = new Vector3(0, 0.0, 0);
  private fitOk = false;

  private readonly envRoots = {} as Record<ThemeId, Group>;
  private readonly themeRoots = {} as Record<ThemeId, Group>;
  private readonly pointLights = {} as Record<ThemeId, Group>;
  private readonly envMerged: Record<ThemeId, { merged: number; before: number }> = {} as Record<ThemeId, { merged: number; before: number }>;
  private mergedStatic = 0;
  private staticBefore = 0;

  private readonly ballMeshes: Mesh[] = [];
  private readonly ballMats: MeshPhysicalMaterial[] = [];
  private readonly textures: Texture[] = [];
  private readonly boundTextures = new Set<string>();
  private cueMesh: Group;
  private rackMesh: Group;
  private chalkMesh: Group;

  private readonly guideGroup = new Group();
  private readonly cueLine: Line;
  private readonly objLine: Line;
  private readonly ghostRing: Mesh;
  private readonly targetRing: Mesh;
  private guideVisible = false;

  private readonly fx = new FxLayer3D(320);
  private readonly shake = new CameraShake({ maxOffset: 0.045, decayPerSecond: 3.2 });
  private readonly pocketAnims: PocketAnim[] = [];
  private disposed = false;
  private time = 0;
  private lastGuideKey = '';

  constructor(stage: Stage3D, assets: PoolAssets) {
    this.stage = stage;
    this.assets = assets;
    this.fx.points.name = 'PoolFx';
    stage.scene.add(this.fx.points);

    // 环境光点光源（每主题 3 盏，仅当前主题可见）
    for (const theme of POOL_THEMES) {
      const grp = new Group();
      grp.name = `PoolPointLights-${theme}`;
      for (const p of THEME_LOOKS[theme].points) {
        const light = new PointLight(new Color(p.color), p.intensity, p.distance, 2.0);
        light.position.set(...p.pos);
        light.castShadow = false;
        grp.add(light);
      }
      grp.visible = false;
      this.pointLights[theme] = grp;
      stage.scene.add(grp);
    }

    // 三主题独立根：表 + 对应环境（按主题重映射材质）
    for (const theme of POOL_THEMES) {
      const envTemplate = assets.env[theme];
      const envClone = envTemplate.clone(true);
      envClone.name = `PoolEnv-${theme}`;
      let before = 0;
      envClone.traverse((o) => {
        const m = o as Mesh;
        if ((m as unknown as { isMesh?: boolean }).isMesh) {
          before += 1;
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
      // 吊灯 / 水晶灯等悬在台面上空的灯具会遮挡俯视相机：合批阶段直接剔除（主题点光源另行补光）
      mergeStaticByMaterial(envClone, ['Lamp', 'Chandelier', 'Ceiling']);
      const merged = envClone.children.filter((c) => (c as Mesh).isMesh).length;
      this.envMerged[theme] = { merged, before };
      this.staticBefore += before;
      this.mergedStatic += merged;
      this.envRoots[theme] = envClone;

      const tableClone = assets.table.clone(true);
      tableClone.name = `PoolTable-${theme}`;
      tableClone.traverse((o) => {
        const m = o as Mesh;
        if ((m as unknown as { isMesh?: boolean }).isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
      mergeStaticByMaterial(tableClone, []);
      const root = new Group();
      root.name = `PoolThemeRoot-${theme}`;
      root.add(envClone);
      root.add(tableClone);
      this.themeRoots[theme] = root;
      stage.scene.add(root);
    }

    // 主题材质映射（按语义名替换材质）
    void this.applyThemeMaterials();

    // 16 颗球
    const sphereGeo = new SphereGeometry(R, 40, 28);
    for (let id = 0; id < 16; id += 1) {
      const mat = new MeshPhysicalMaterial({
        name: `PoolBallMat-${id}`,
        color: id === 0 ? 0xf5f1e6 : 0xffffff,
        roughness: 0.16,
        metalness: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        envMapIntensity: 1.25,
      });
      const mesh = new Mesh(sphereGeo, mat);
      mesh.name = `PoolBall-${id}`;
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      mesh.visible = false;
      stage.scene.add(mesh);
      this.ballMeshes.push(mesh);
      this.ballMats.push(mat);
    }

    // 球杆 / 三角框 / 巧粉
    this.cueMesh = assets.cue.clone(true);
    this.cueMesh.name = 'PoolCueStick';
    this.cueMesh.traverse((o) => {
      const m = o as Mesh;
      if ((m as unknown as { isMesh?: boolean }).isMesh) {
        m.castShadow = true;
        m.receiveShadow = false;
      }
    });
    this.cueMesh.visible = false;
    stage.scene.add(this.cueMesh);

    this.rackMesh = assets.rack.clone(true);
    this.rackMesh.name = 'PoolRackDisplay';
    this.rackMesh.position.set(0.58 - 0.173, 0.001, 0);
    this.rackMesh.traverse((o) => {
      const m = o as Mesh;
      if ((m as unknown as { isMesh?: boolean }).isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    this.rackMesh.visible = false;
    stage.scene.add(this.rackMesh);

    this.chalkMesh = assets.chalk.clone(true);
    this.chalkMesh.name = 'PoolChalkProp';
    this.chalkMesh.position.set(0.24, 0.063, 0.648);
    this.chalkMesh.visible = false;
    stage.scene.add(this.chalkMesh);

    // 瞄准辅助
    this.guideGroup.name = 'PoolGuideGroup';
    this.cueLine = this.makeLine(0xfff1c9, 0.95);
    this.objLine = this.makeLine(THEME_LOOKS.classic.accentNum, 0.95);
    const ghostGeo = new RingGeometry(R * 0.72, R * 1.08, 32).rotateX(-Math.PI / 2);
    this.ghostRing = new Mesh(ghostGeo, new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
    this.ghostRing.position.y = R * 0.25;
    const targetGeo = new RingGeometry(R * 1.3, R * 1.62, 36).rotateX(-Math.PI / 2);
    this.targetRing = new Mesh(targetGeo, new MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false }));
    this.targetRing.position.y = R * 0.25;
    this.guideGroup.add(this.cueLine, this.objLine, this.ghostRing, this.targetRing);
    this.guideGroup.visible = false;
    stage.scene.add(this.guideGroup);

    stage.scene.add(this.themeRoots.classic);
    stage.scene.add(this.themeRoots.neon);
    stage.scene.add(this.themeRoots.royal);
    this.setTheme(this.theme);
    void this.applyThemeMaterials();
    void this.loadBallTextures();
  }

  private makeLine(color: number, opacity: number): Line {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(16 * 3), 3));
    const mat = new LineDashedMaterial({ color, transparent: true, opacity, dashSize: 0.075, gapSize: 0.05, depthWrite: false, toneMapped: false });
    const line = new Line(geo, mat);
    line.frustumCulled = false;
    line.visible = false;
    return line;
  }

  private themeMatCache = new Map<string, Material>();
  private themedTexturesLoaded = false;

  private async applyThemeMaterials(): Promise<void> {
    if (this.themedTexturesLoaded) return;
    this.themedTexturesLoaded = true;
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
      for (const theme of POOL_THEMES) {
        const base = `./assets/textures/tex-pool3d-${theme}`;
        const [cloth, clothN, wood, woodN, floor, floorN, wall, wallN, art] = await Promise.all([
          load(`${base}-cloth.jpg`, `${theme}-cloth`, true, 2.2, 1.1),
          load(`${base}-cloth-normal.jpg`, `${theme}-cloth-normal`, false, 2.2, 1.1),
          load(`${base}-wood.jpg`, `${theme}-wood`, true, 1.6, 0.8),
          load(`${base}-wood-normal.jpg`, `${theme}-wood-normal`, false, 1.6, 0.8),
          load(`${base}-floor.jpg`, `${theme}-floor`, true, 4, 3),
          load(`${base}-floor-normal.jpg`, `${theme}-floor-normal`, false, 4, 3),
          load(`${base}-wall.jpg`, `${theme}-wall`, true, 5, 2),
          load(`${base}-wall-normal.jpg`, `${theme}-wall-normal`, false, 5, 2),
          load(`./assets/textures/tex-pool3d-art-${theme}.jpg`, `${theme}-art`, true, 1, 1),
        ]);
        // 木质贴图 repeat 与法线保持一致（墙/地板同）
        const clothMat = new MeshPhysicalMaterial({
          name: `PoolCloth-${theme}`,
          map: cloth,
          normalMap: clothN,
          normalScale: new Vector2(0.42, 0.42),
          roughness: 0.92,
          metalness: 0,
          clearcoat: 0.04,
          clearcoatRoughness: 0.65,
        });
        const woodMat = new MeshPhysicalMaterial({
          name: `PoolWood-${theme}`,
          map: wood,
          normalMap: woodN,
          normalScale: new Vector2(0.28, 0.28),
          roughness: 0.36,
          metalness: 0.0,
          clearcoat: 0.56,
          clearcoatRoughness: 0.16,
        });
        const woodDarkMat = new MeshPhysicalMaterial({
          name: `PoolWoodDark-${theme}`,
          map: wood,
          normalMap: woodN,
          normalScale: new Vector2(0.24, 0.24),
          color: theme === 'neon' ? 0x8a94a8 : 0x9c8470,
          roughness: 0.38,
          clearcoat: 0.48,
          clearcoatRoughness: 0.18,
        });
        const floorMat = new MeshStandardMaterial({
          name: `EnvFloor-${theme}`,
          map: floor,
          normalMap: floorN,
          color: theme === 'royal' ? 0x8a8082 : theme === 'neon' ? 0x9aa0c0 : 0xb6a58c,
          normalScale: new Vector2(0.55, 0.55),
          roughness: theme === 'royal' ? 0.26 : theme === 'neon' ? 0.52 : 0.55,
          metalness: theme === 'royal' ? 0.05 : 0.0,
          emissive: new Color(0x000000),
          emissiveIntensity: 0,
        });
        if (theme === 'neon') {
          floorMat.emissiveMap = floor;
          floorMat.emissive.set(0xffffff);
          floorMat.emissiveIntensity = THEME_LOOKS.neon.floorGlow;
        }
        const wallMat = new MeshStandardMaterial({
          name: `EnvWall-${theme}`,
          map: wall,
          normalMap: wallN,
          normalScale: new Vector2(0.6, 0.6),
          roughness: 0.82,
          metalness: 0.0,
        });
        const envWoodMat = new MeshStandardMaterial({
          name: `EnvWood-${theme}`,
          map: wood,
          normalMap: woodN,
          normalScale: new Vector2(0.5, 0.5),
          roughness: 0.42,
          metalness: 0.0,
        });
        const artMat = new MeshStandardMaterial({ name: `EnvArt-${theme}`, map: art, roughness: 0.58, metalness: 0.0 });
        this.themeMatCache.set(`PoolCloth-${theme}`, clothMat);
        this.themeMatCache.set(`PoolWood-${theme}`, woodMat);
        this.themeMatCache.set(`PoolWoodDark-${theme}`, woodDarkMat);
        this.themeMatCache.set(`EnvFloor-${theme}`, floorMat);
        this.themeMatCache.set(`EnvWall-${theme}`, wallMat);
        this.themeMatCache.set(`EnvWood-${theme}`, envWoodMat);
        this.themeMatCache.set(`EnvArt1-${theme}`, artMat);
        this.themeMatCache.set(`EnvArt2-${theme}`, artMat);
        this.themeMatCache.set(`EnvArt3-${theme}`, artMat);
        this.applyMatsForTheme(theme);
      }
    } catch (err) {
      console.warn('[pool3d] theme textures failed', err);
    }
  }

  private applyMatsForTheme(theme: ThemeId): void {
    const remap = (mat: Material): Material => {
      const name = mat.name || '';
      const key = `${name}-${theme}`;
      if (name.startsWith('EnvArt')) return this.themeMatCache.get(`EnvArt1-${theme}`) ?? mat;
      if (name === 'PoolCloth' || name === 'PoolWood' || name === 'PoolWoodDark' || name === 'EnvFloor' || name === 'EnvWall' || name === 'EnvWood') {
        return this.themeMatCache.get(key) ?? mat;
      }
      return mat;
    };
    for (const root of [this.envRoots[theme], this.themeRoots[theme].children.find((c) => c.name?.startsWith('PoolTable-')) as Object3D | undefined]) {
      root?.traverse((o) => {
        const m = o as Mesh;
        if (!(m as unknown as { isMesh?: boolean }).isMesh || !m.material || Array.isArray(m.material)) return;
        const next = remap(m.material as Material);
        if (next !== m.material) m.material = next;
      });
    }
  }

  private async loadBallTextures(): Promise<void> {
    const loader = new TextureLoader();
    try {
      await Promise.all(
        Array.from({ length: 16 }, async (_, id) => {
          const url = ballTextureUrl(id);
          const res = await fetch(url);
          if (!res.ok) throw new Error(`ball texture ${url}: HTTP ${res.status}`);
          const blob = await res.blob();
          const objUrl = URL.createObjectURL(blob);
          try {
            const t = await loader.loadAsync(objUrl);
            if (this.disposed) {
              t.dispose();
              return;
            }
            t.colorSpace = SRGBColorSpace;
            t.anisotropy = 4;
            t.needsUpdate = true;
            this.textures.push(t);
            this.boundTextures.add(`ball-${id}`);
            this.ballMats[id]!.map = t;
            this.ballMats[id]!.needsUpdate = true;
          } finally {
            URL.revokeObjectURL(objUrl);
          }
        }),
      );
    } catch (err) {
      console.warn('[pool3d] ball textures failed', err);
    }
  }

  private applyVisibility(): void {
    for (const theme of POOL_THEMES) {
      this.envRoots[theme].visible = theme === this.theme;
      const table = this.themeRoots[theme].children.find((c) => c.name?.startsWith('PoolTable-'));
      if (table) table.visible = theme === this.theme;
      this.pointLights[theme].visible = theme === this.theme;
      this.applyMatsForTheme(theme);
    }
  }

  setTheme(theme: ThemeId): void {
    if (!POOL_THEMES.includes(theme)) return;
    this.theme = theme;
    const look = THEME_LOOKS[theme];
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
    (this.objLine.material as LineDashedMaterial).color.setHex(look.accentNum);
    (this.targetRing.material as MeshBasicMaterial).color.setHex(look.accentNum);
    this.applyVisibility();
  }

  onQualityChanged(): void {
    void this.fitCamera();
    for (const mat of this.ballMats) {
      mat.needsUpdate = true;
    }
  }

  setViewport(width: number, height: number, menu: boolean): void {
    this.viewW = Math.max(1, width);
    this.viewH = Math.max(1, height);
    this.menu = menu;
    this.portrait = this.viewW < this.viewH;
    this.camYaw = this.portrait ? Math.PI / 2 : 0;
    this.camPitch = menu ? (this.portrait ? 0.93 : 0.88) : this.portrait ? 1.02 : 1.0;
    void this.fitCamera();
  }

  private async fitCamera(): Promise<void> {
    const cam = this.stage.camera;
    const box = this.stage.box;
    const w = this.viewW;
    const h = this.viewH;
    const fov = 32;
    cam.fov = fov;
    cam.aspect = w / h;
    cam.setViewOffset(w, h, -(box.cx - w / 2), -(box.cy - h / 2), w, h);
    cam.updateProjectionMatrix();
    // 注意：setViewOffset 后画面中心被平移到安全区中心，NDC 0 不再等于 box 中心。
    // 必须把角点投到「容器像素」再与 box 矩形比较，否则安全区偏离屏幕中心时桌子会被缩到一半。
    const padX = box.width * (this.menu ? 0.025 : 0.03);
    const padY = box.height * (this.menu ? 0.025 : 0.04);
    const bx0 = box.x + padX;
    const bx1 = box.x + box.width - padX;
    const by0 = box.y + padY;
    const by1 = box.y + box.height - padY;
    const halfX = TABLE_HALF_L + 0.1;
    const halfZ = TABLE_HALF_W + 0.1;
    const corners: Vector3[] = [
      new Vector3(-halfX, R, -halfZ),
      new Vector3(halfX, R, -halfZ),
      new Vector3(-halfX, R, halfZ),
      new Vector3(halfX, R, halfZ),
      new Vector3(-halfX, 0.075, -halfZ),
      new Vector3(halfX, 0.075, -halfZ),
      new Vector3(-halfX, 0.075, halfZ),
      new Vector3(halfX, 0.075, halfZ),
    ];
    const place = (D: number): void => {
      const ch = Math.cos(this.camPitch);
      cam.position.set(
        this.camTarget.x + Math.sin(this.camYaw) * ch * D,
        this.camTarget.y + Math.sin(this.camPitch) * D,
        this.camTarget.z + Math.cos(this.camYaw) * ch * D,
      );
      cam.up.set(0, 1, 0);
      cam.lookAt(this.camTarget);
      cam.updateMatrixWorld();
    };
    let lo = 1.6;
    let hi = 16;
    for (let it = 0; it < 20; it += 1) {
      const mid = (lo + hi) / 2;
      place(mid);
      let ok = true;
      for (const p of corners) {
        _v.copy(p).project(cam);
        const px = ((_v.x + 1) / 2) * w;
        const py = ((1 - _v.y) / 2) * h;
        if (px < bx0 || px > bx1 || py < by0 || py > by1) {
          ok = false;
          break;
        }
      }
      if (ok) hi = mid;
      else lo = mid;
    }
    this.camDist = hi;
    this.fitOk = true;
    this.camPitchBase = this.camPitch;
    place(this.camDist);
  }

  private camPitchBase = 1.0;

  raycastTable(clientX: number, clientY: number, rect: DOMRect): { x: number; z: number } | null {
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

  handleEventFx(ev: PoolEvent): void {
    if (ev.type === 'shoot') {
      const big = ev.power > 0.85;
      this.shake.add(big ? 0.22 : 0.05 + ev.power * 0.06);
    } else if (ev.type === 'pocket') {
      this.pocketAnims.push({ id: ev.id, fromX: ev.x, fromZ: ev.z, toX: POCKETS[ev.pocket]?.x ?? ev.x, toZ: POCKETS[ev.pocket]?.z ?? ev.z, t: 0, dur: 0.36 });
      const col = ev.id === 0 ? 0xff5a6a : THEME_LOOKS[this.theme].accentNum;
      this.fx.emit({ position: [ev.x, R + 0.03, ev.z], count: ev.id === 0 ? 8 : 16, color: col, speed: 1.3, lifeMs: 520, gravity: -4.5, size: 0.11 });
      this.shake.add(ev.id === 0 ? 0.1 : 0.08);
    } else if (ev.type === 'ball-hit') {
      if (ev.speed > 0.8) this.fx.emit({ position: [ev.a === 1 ? 0 : 0, R, 0], count: 0, color: 0xffffff });
    } else if (ev.type === 'turn-end') {
      if (ev.pockets >= 3) {
        this.shake.add(0.12);
        this.fx.emit({ position: [0, 0.22, 0], count: 26, color: THEME_LOOKS[this.theme].accentNum, speed: 2.0, lifeMs: 900, gravity: -1.6, size: 0.13 });
      }
    } else if (ev.type === 'win') {
      for (const p of POCKETS) this.fx.emit({ position: [p.x * 0.7, 0.3, p.z * 0.7], count: 8, color: THEME_LOOKS[this.theme].accentNum, speed: 2.4, lifeMs: 1100, gravity: -1.4, size: 0.13 });
    }
  }

  private setLinePoints(line: Line, pts: Array<{ x: number; z: number }> | null, maxPts: number): void {
    const attr = line.geometry.getAttribute('position') as BufferAttribute;
    if (!pts || pts.length < 2) {
      line.visible = false;
      return;
    }
    const n = Math.min(pts.length, maxPts);
    for (let i = 0; i < maxPts; i += 1) {
      const p = pts[Math.min(i, n - 1)]!;
      attr.setXYZ(i, p.x, R * 0.72, p.z);
    }
    attr.needsUpdate = true;
    line.geometry.setDrawRange(0, n);
    line.computeLineDistances();
    line.visible = true;
  }

  private updateAimGuide(state: PoolState, opts: SyncOptions): void {
    const show = !opts.menu && opts.aiming && state.phase === 'aiming' && opts.guideMode !== 'off' && !opts.reducedMotion ? true : !opts.menu && opts.aiming && state.phase === 'aiming' && opts.guideMode !== 'off';
    if (!show) {
      this.guideGroup.visible = false;
      this.guideVisible = false;
      return;
    }
    const pv = aimPreview(state, opts.aimAngle, opts.power);
    const full = opts.guideMode === 'full';
    if (pv.cuePath.length >= 2) {
      this.setLinePoints(this.cueLine, full ? pv.cuePath : pv.cuePath.slice(0, 2), 8);
    } else {
      this.cueLine.visible = false;
    }
    if (full && pv.objectPath.length >= 2) this.setLinePoints(this.objLine, pv.objectPath, 4);
    else this.objLine.visible = false;
    if (pv.ghost) {
      this.ghostRing.visible = true;
      this.ghostRing.position.set(pv.ghost.x, R * 0.35, pv.ghost.z);
    } else {
      this.ghostRing.visible = false;
    }
    if (pv.targetBallId != null) {
      const tb = state.balls.find((b) => b.id === pv.targetBallId);
      if (tb && tb.active) {
        this.targetRing.visible = true;
        this.targetRing.position.set(tb.x, R * 0.35, tb.z);
      } else this.targetRing.visible = false;
    } else this.targetRing.visible = false;
    this.guideGroup.visible = this.cueLine.visible || this.objLine.visible || this.ghostRing.visible || this.targetRing.visible;
    this.guideVisible = this.guideGroup.visible;
  }

  sync(state: PoolState | null, dtSec: number, opts: SyncOptions): void {
    if (this.disposed || !state) return;
    this.time += dtSec;
    const dtMs = dtSec * 1000;
    const themeChangedKey = `${state.theme}|${opts.menu}`;
    if (themeChangedKey !== this.lastGuideKey) {
      this.lastGuideKey = themeChangedKey;
      if (state.theme !== this.theme) this.setTheme(state.theme);
    }
    // 相机轻微摆动（菜单 / 低动态偏好关闭）
    const cam = this.stage.camera;
    const swayYaw = opts.menu && !opts.reducedMotion ? Math.sin(this.time * 0.22) * 0.028 : 0;
    if (this.fitOk) {
      const pitch = this.camPitchBase + (opts.menu && !opts.reducedMotion ? Math.sin(this.time * 0.17) * 0.006 : 0);
      const ch = Math.cos(pitch);
      const D = this.camDist;
      const yaw = this.camYaw + swayYaw;
      cam.position.set(
        this.camTarget.x + Math.sin(yaw) * ch * D,
        this.camTarget.y + Math.sin(pitch) * D,
        this.camTarget.z + Math.cos(yaw) * ch * D,
      );
      cam.up.set(0, 1, 0);
      cam.lookAt(this.camTarget);
      const sh = this.shake.update(dtMs, opts.reducedMotion);
      cam.position.x += sh[0];
      cam.position.y += sh[1];
      cam.position.z += sh[2];
      cam.updateMatrixWorld();
    }

    // 球体同步
    const idleYawBase = this.portrait ? Math.PI / 2 : 0;
    let visible = 0;
    for (let id = 0; id < 16; id += 1) {
      const b = state.balls[id];
      const mesh = this.ballMeshes[id]!;
      if (!b) continue;
      const anim = this.pocketAnims.find((a) => a.id === id);
      if (anim) {
        anim.t += dtSec;
        const k = Math.min(1, anim.t / anim.dur);
        const e = k * k;
        mesh.position.set(anim.fromX + (anim.toX - anim.fromX) * e, BALL_Y - e * 0.22 - (k > 0.75 ? (k - 0.75) * 0.4 : 0), anim.fromZ + (anim.toZ - anim.fromZ) * e);
        const sc = Math.max(0.15, 1 - e * 0.75);
        mesh.scale.setScalar(sc);
        mesh.visible = true;
        visible += 1;
        if (k >= 1) {
          mesh.visible = false;
          this.pocketAnims.splice(this.pocketAnims.indexOf(anim), 1);
        }
        continue;
      }
      if (!b.active) {
        mesh.visible = false;
        continue;
      }
      const sp = ballSpeed(b);
      mesh.visible = true;
      visible += 1;
      mesh.scale.setScalar(1);
      mesh.position.set(b.x, BALL_Y, b.z);
      if (sp > 0.02) {
        // 滚动：按速度方向绕水平轴旋转
        const ang = (sp * dtSec) / R;
        _axis.set(b.vz / sp, 0, -b.vx / sp);
        _q.setFromAxisAngle(_axis, ang);
        mesh.quaternion.premultiply(_q);
      } else if (opts.menu || (opts.aiming && state.phase === 'aiming')) {
        // 静止时让号码朝向当前相机方向，增加可读性与饱满感
        const off = id === 0 ? 0 : ((id * 0.37) % 0.6) - 0.3;
        const targetYaw = idleYawBase + off;
        _q.setFromAxisAngle(_axis.set(0, 1, 0), targetYaw);
        mesh.quaternion.slerp(_q, Math.min(1, dtSec * 5));
      }
    }

    // 球杆（仅在瞄准态展示：随力度后拉）
    const cue = state.balls[0];
    const aimingNow = !opts.menu && state.phase === 'aiming' && opts.aiming && cue?.active === true;
    if (aimingNow && cue) {
      const gap = 0.024 + opts.power * 0.17;
      const dx = Math.cos(opts.aimAngle);
      const dz = Math.sin(opts.aimAngle);
      const back = 1.448 + gap;
      this.cueMesh.visible = true;
      this.cueMesh.position.set(cue.x - dx * back, 0.037, cue.z - dz * back);
      this.cueMesh.rotation.set(0, -opts.aimAngle, 0);
      // 极轻微俯仰让杆头贴近球心（视觉上皮头对准母球）
      this.cueMesh.rotation.z = 0.022;
    } else {
      this.cueMesh.visible = false;
    }

    // 三角框与巧粉只在主菜单展示
    this.rackMesh.visible = opts.menu && state.phase === 'aiming';
    this.chalkMesh.visible = opts.menu;

    // 瞄准辅助线
    this.updateAimGuide(state, opts);
    if (this.targetRing.visible && !opts.reducedMotion) {
      const s = 1 + Math.sin(this.time * 5) * 0.08;
      this.targetRing.scale.setScalar(s);
    }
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
    const halfX = TABLE_HALF_L + 0.13;
    const halfZ = TABLE_HALF_W + 0.13;
    const pts: Vector3[] = [
      new Vector3(-halfX, R, -halfZ),
      new Vector3(halfX, R, -halfZ),
      new Vector3(-halfX, R, halfZ),
      new Vector3(halfX, R, halfZ),
    ];
    const savedPos = cam.position.clone();
    const savedQuat = cam.quaternion.clone();
    // 用当前渲染相机（含摆动 / 震动）做真实投影：位置由 sync 已写好，这里直接 project
    void savedPos;
    void savedQuat;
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
      theme: this.theme,
      qualityKey: this.stage.qualityPreset.key,
      menu: this.menu,
      mergedStatic: this.mergedStatic,
      staticBefore: this.staticBefore,
      texturesBound: this.boundTextures.size,
      ballsActive: this.ballMeshes.filter((m) => m.visible).length,
      ballsVisible: this.ballMeshes.filter((m) => m.visible).length,
      fitDistance: this.camDist,
      fitOk: this.fitOk,
      cameraYaw: this.camYaw,
      cameraPitch: this.camPitchBase,
      guideVisible: this.guideVisible,
      pocketAnims: this.pocketAnims.length,
      particles: this.fx.capacity,
      envRoots: POOL_THEMES.length,
    };
  }

  stageStats(): StageStats {
    return this.stage.render(16);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const t of this.textures) t.dispose();
    for (const m of this.themeMatCache.values()) m.dispose();
    for (const m of this.ballMats) m.dispose();
  }
}

// 与 td3d 相同的静态合批（按材质分组，减少 draw call）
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
