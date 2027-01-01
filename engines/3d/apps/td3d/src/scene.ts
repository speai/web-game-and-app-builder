// td3d 场景层：Stage3D 斜俯视微缩浮岛沙盘。
// 三主题浮岛环境（Blender GLB 按材质合批）、13×9 地面 + 流场路径地砖（ComfyUI 基色 + 派生法线）、
// 5 塔（base/head 分组合并后 InstancedSceneBatch，TdHead 朝最近敌人旋转 + 开火后坐）、
// 8 怪（各自合并模板后 InstancedSceneBatch 容量 48，逐实例朝向 / 浮动 / 受击闪白 / 减速与灼烧着色）、
// 投影物 + 冲击环 + FxLayer3D 粒子、天穹与主题灯光 / 雾 / Bloom。

import {
  AdditiveBlending,
  BoxGeometry,
  CircleGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  RepeatWrapping,
  RingGeometry,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  CameraShake,
  createSkyDome,
  FxLayer3D,
  InstancedSceneBatch,
  type SkyColors,
  type SkyDome,
  type Stage3D,
  type StageStats,
} from '@games3d/render';
import {
  COLS,
  ROWS,
  TOWER_TYPES,
  ENEMY_TYPES,
  cellToWorld,
  getActivePath,
  towerAtCell,
  towerStats,
  worldToCell,
  type EnemyType,
  type EnemyState,
  type ThemeId,
  type TdEvent,
  type TdState,
  type TowerType,
} from '@games3d/kernel-td3d';

// ---------------------------------------------------------------------------
// 主题外观
// ---------------------------------------------------------------------------

export interface ThemeLook {
  sky: SkyColors;
  background: string;
  fogColor: string;
  fogDensity: number;
  exposure: number;
  environmentIntensity: number;
  hemi: { sky: string; ground: string; intensity: number };
  key: { color: string; intensity: number; position: [number, number, number] };
  rim: { color: string; intensity: number; position: [number, number, number] };
  bloom: { strength: number; radius: number; threshold: number };
  stageTheme: 'cream' | 'ember';
  accent: string;
}

export const THEME_LOOKS: Record<ThemeId, ThemeLook> = {
  grass: {
    sky: { top: '#1d84e0', horizon: '#aee7ff', bottom: '#63c4ba', sun: '#fff2c0', sunDir: [-0.45, 0.5, -0.55], clouds: 0.62, cloudColor: '#ffffff', glowStrength: 1.15 },
    background: '#79c7e6',
    fogColor: '#a9dcf2',
    fogDensity: 0.0042,
    exposure: 1.0,
    environmentIntensity: 0.78,
    hemi: { sky: '#dff4ff', ground: '#2e6b3a', intensity: 0.42 },
    key: { color: '#fff0cf', intensity: 3.15, position: [-6, 12, 6] },
    rim: { color: '#63efbe', intensity: 1.35, position: [7, 5, -7] },
    bloom: { strength: 0.34, radius: 0.52, threshold: 0.86 },
    stageTheme: 'cream',
    accent: '#43e6a0',
  },
  snow: {
    sky: { top: '#2a5fae', horizon: '#a9d4ff', bottom: '#dceeff', sun: '#f2fbff', sunDir: [-0.4, 0.42, -0.6], clouds: 0.35, cloudColor: '#f4faff', stars: 0.15, glowStrength: 1.1 },
    background: '#8cc4ee',
    fogColor: '#c0dcf5',
    fogDensity: 0.0055,
    exposure: 1.06,
    environmentIntensity: 0.95,
    hemi: { sky: '#f2f8ff', ground: '#5873a6', intensity: 0.58 },
    key: { color: '#eef6ff', intensity: 3.0, position: [-5, 11, 7] },
    rim: { color: '#5cc2ff', intensity: 1.6, position: [6, 5, -7] },
    bloom: { strength: 0.44, radius: 0.58, threshold: 0.82 },
    stageTheme: 'cream',
    accent: '#7fd6ff',
  },
  lava: {
    sky: { top: '#1b0f1e', horizon: '#7a2418', bottom: '#2a0d0c', sun: '#ff7a2a', sunDir: [-0.32, 0.26, -0.7], stars: 0.35, glowStrength: 1.5 },
    background: '#3a120d',
    fogColor: '#57201a',
    fogDensity: 0.0065,
    exposure: 1.32,
    environmentIntensity: 0.92,
    hemi: { sky: '#ffb27c', ground: '#5a2018', intensity: 0.72 },
    key: { color: '#ffbe78', intensity: 3.6, position: [-5, 10, 6] },
    rim: { color: '#ff5426', intensity: 2.3, position: [6, 6, -7] },
    bloom: { strength: 0.58, radius: 0.6, threshold: 0.74 },
    stageTheme: 'ember',
    accent: '#ff8a3a',
  },
};

const TOWER_FX_COLOR: Record<TowerType, number> = {
  arrow: 0xfff0b0,
  cannon: 0xffb060,
  frost: 0x8fe4ff,
  tesla: 0x8fe9ff,
  flame: 0xff7a2a,
};

const ENEMY_BURST_COLOR: Record<EnemyType, number> = {
  slime: 0x58e06a,
  runner: 0x7f8cff,
  brute: 0xa9a08a,
  shield: 0x9fc0ff,
  wisp: 0x7fe8ff,
  splitter: 0xc07aff,
  shaman: 0x6ff0b0,
  titan: 0xff6a2a,
};

const TOWER_HEAD_PIVOT: Record<TowerType, number> = { arrow: 1.06, cannon: 0.58, frost: 0.86, tesla: 1.02, flame: 0.9 };
const TOWER_TOP_Y: Record<TowerType, number> = { arrow: 1.22, cannon: 0.72, frost: 1.0, tesla: 1.25, flame: 1.05 };

export interface TdAssets {
  env: Record<ThemeId, Group>;
  towers: Record<TowerType, Group>;
  enemies: Record<EnemyType, Group>;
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
  menuMode: boolean;
  towers: number;
  enemies: number;
  pathTiles: number;
  pads: number;
  mergedStatic: number;
  staticBefore: number;
  texturesBound: number;
  particles: number;
  fitDistance: number;
  fitOk: boolean;
}

interface Tracer {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  t0: number;
  dur: number;
  width: number;
  color: number;
  bolt: boolean;
}

interface PulseRing {
  x: number;
  y: number;
  z: number;
  r0: number;
  r1: number;
  t0: number;
  dur: number;
  color: number;
}

interface TowerRig {
  type: TowerType;
  base: InstancedSceneBatch;
  head: InstancedSceneBatch;
  pivotY: number;
  range1: number;
}

const Z_AXIS = new Vector3(0, 0, 1);
const _v = new Vector3();
const _q = new Quaternion();
const _m = new Matrix4();
const _o = new Object3D();
const _col = new Color();

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function dampAngle(cur: number, target: number, lambda: number, dt: number): number {
  let diff = target - cur;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return cur + diff * (1 - Math.exp(-lambda * dt));
}

export class TdScene {
  private readonly stage: Stage3D;
  private readonly sky: SkyDome;
  private readonly fx: FxLayer3D;
  private readonly shake = new CameraShake({ maxOffset: 0.2, decayPerSecond: 6.5 });
  private readonly envRoots: Record<ThemeId, Group>;
  private readonly envMerged: Record<ThemeId, { merged: number; before: number }>;
  private readonly grounds = new Map<ThemeId, Mesh>();
  private readonly pathMeshes = new Map<ThemeId, InstancedMesh>();
  private readonly pathMats = new Map<ThemeId, MeshStandardMaterial>();
  private readonly pathCells = new Map<ThemeId, number[]>();
  private readonly pathVersion = new Map<ThemeId, number>();
  private readonly towerRigs = new Map<TowerType, TowerRig>();
  private readonly enemyBatches = new Map<EnemyType, InstancedSceneBatch>();
  private readonly towerGroup = new Group();
  private readonly padMesh: InstancedMesh;
  private readonly padMat: MeshBasicMaterial;
  private readonly rangeGroup = new Group();
  private readonly rangeRing: Mesh;
  private readonly rangeDisc: Mesh;
  private readonly tracerMesh: InstancedMesh;
  private readonly tracerMat: MeshBasicMaterial;
  private readonly ringMesh: InstancedMesh;
  private readonly ringMat: MeshBasicMaterial;
  private readonly textures: Texture[] = [];
  private readonly boundTextures = new Set<string>();
  private readonly tracers: Tracer[] = [];
  private readonly rings: PulseRing[] = [];
  private readonly flashUntil = new Map<number, number>();
  private readonly headAngles = new Map<number, number>();

  private theme: ThemeId = 'grass';
  private menuMode = true;
  private viewW = 390;
  private viewH = 844;
  private fitDistance = 16;
  private fitOk = false;
  private animMs = 0;
  private lastState: TdState | null = null;
  private selectedTowerId: number | null = null;
  private selectedType: TowerType | null = null;
  private selectedTowerPos: { x: number; z: number; range: number } | null = null;
  private padCount = 0;
  private disposed = false;

  // 相机基座
  private readonly camTarget = new Vector3(0, 0.1, 0.55);
  private readonly camPos = new Vector3();
  private readonly baseYaw = (17 * Math.PI) / 180;
  private readonly basePitch = (52 * Math.PI) / 180;

  constructor(stage: Stage3D, assets: TdAssets) {
    this.stage = stage;
    this.sky = createSkyDome(THEME_LOOKS.grass.sky, 150);
    this.sky.mesh.name = 'TdSkyDome';
    stage.scene.add(this.sky.mesh);
    this.fx = new FxLayer3D(420);
    this.fx.points.name = 'TdFx';
    stage.scene.add(this.fx.points);

    for (const t of ENEMY_TYPES) {
      const b = new InstancedSceneBatch(assets.enemies[t], 48, `TdEnemy-${t}`);
      for (const m of b.meshes) {
        m.castShadow = false;
        m.receiveShadow = false;
        m.instanceColor = null;
        stage.scene.add(m);
      }
      this.enemyBatches.set(t, b);
    }

    stage.scene.add(this.towerGroup);
    this.envRoots = {} as Record<ThemeId, Group>;
    this.envMerged = {} as Record<ThemeId, { merged: number; before: number }>;
    for (const theme of Object.keys(assets.env) as ThemeId[]) {
      const root = assets.env[theme];
      root.name = `TdEnv-${theme}`;
      let before = 0;
      root.traverse((o) => {
        const m = o as Mesh;
        if ((m as unknown as { isMesh?: boolean }).isMesh) {
          before += 1;
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
      mergeStaticByMaterial(root, []);
      const merged = root.children.filter((c) => (c as Mesh).isMesh).length;
      this.envMerged[theme] = { merged, before };
      this.envRoots[theme] = root;
      stage.scene.add(root);
    }

    // 地面与路径贴图（12 张：3 主题 × 地面/路径 × 基色/法线）
    // 用 fetch → blob → TextureLoader（兼容 file:// 单文件导出，file:// 直连图片会被 CORS 拦截）
    for (const theme of Object.keys(THEME_LOOKS) as ThemeId[]) {
      const groundGeo = new PlaneGeometry(COLS, ROWS).rotateX(-Math.PI / 2);
      const groundMat = new MeshStandardMaterial({
        name: `TdGround-${theme}`,
        normalScale: new Vector2(0.9, 0.9),
        roughness: 0.86,
        metalness: 0.0,
      });
      const ground = new Mesh(groundGeo, groundMat);
      ground.name = `TdGround-${theme}`;
      ground.position.y = 0;
      ground.receiveShadow = true;
      ground.visible = theme === this.theme;
      stage.scene.add(ground);
      this.grounds.set(theme, ground);

      const pathMat = new MeshStandardMaterial({
        name: `TdPath-${theme}`,
        normalScale: new Vector2(0.85, 0.85),
        roughness: 0.8,
        metalness: 0.02,
      });
      const tileGeo = new PlaneGeometry(0.985, 0.985).rotateX(-Math.PI / 2);
      const inst = new InstancedMesh(tileGeo, pathMat, COLS * ROWS);
      inst.name = `TdPath-${theme}`;
      inst.count = 0;
      inst.visible = false;
      inst.receiveShadow = true;
      inst.frustumCulled = false;
      inst.instanceMatrix.setUsage(DynamicDrawUsage);
      stage.scene.add(inst);
      this.pathMats.set(theme, pathMat);
      this.pathMeshes.set(theme, inst);

      void this.makeThemeTextures(theme)
        .then((tex) => {
          if (this.disposed) return;
          groundMat.map = tex.groundBase;
          groundMat.normalMap = tex.groundNormal;
          groundMat.needsUpdate = true;
          pathMat.map = tex.pathBase;
          pathMat.normalMap = tex.pathNormal;
          pathMat.needsUpdate = true;
        })
        .catch((err) => {
          console.warn('[td3d] theme textures failed', theme, err);
        });
    }

    // 5 塔：base / TdHead 分离合并 → 两个 Instanced 批次
    for (const type of TOWER_TYPES) {
      const rig = this.buildTowerRig(type, assets.towers[type]);
      this.towerRigs.set(type, rig);
    }

    // 可建格提示 pad
    const padGeo = new RingGeometry(0.3, 0.42, 28).rotateX(-Math.PI / 2);
    this.padMat = new MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false });
    this.padMesh = new InstancedMesh(padGeo, this.padMat, COLS * ROWS);
    this.padMesh.name = 'TdBuildPads';
    this.padMesh.count = 0;
    this.padMesh.visible = false;
    this.padMesh.frustumCulled = false;
    this.padMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    stage.scene.add(this.padMesh);

    // 选中塔射程环
    const ringGeo = new RingGeometry(0.955, 1.0, 64).rotateX(-Math.PI / 2);
    const ringMat = new MeshBasicMaterial({ color: 0xbff2ff, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, side: DoubleSide });
    this.rangeRing = new Mesh(ringGeo, ringMat);
    const discMat = new MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.1, depthWrite: false, toneMapped: false, side: DoubleSide });
    this.rangeDisc = new Mesh(new CircleGeometry(0.955, 48).rotateX(-Math.PI / 2), discMat);
    this.rangeGroup.add(this.rangeDisc, this.rangeRing);
    this.rangeGroup.visible = false;
    this.rangeGroup.position.y = 0.035;
    stage.scene.add(this.rangeGroup);

    // 投影 / 闪电实例
    this.tracerMat = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, blending: AdditiveBlending, toneMapped: false });
    this.tracerMesh = new InstancedMesh(new BoxGeometry(1, 1, 1), this.tracerMat, 64);
    this.tracerMesh.name = 'TdTracers';
    this.tracerMesh.count = 0;
    this.tracerMesh.visible = false;
    this.tracerMesh.frustumCulled = false;
    this.tracerMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    stage.scene.add(this.tracerMesh);

    // 冲击环
    this.ringMat = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, side: DoubleSide, toneMapped: false });
    const rgeo = new RingGeometry(0.82, 1.0, 40).rotateX(-Math.PI / 2);
    this.ringMesh = new InstancedMesh(rgeo, this.ringMat, 16);
    this.ringMesh.name = 'TdPulseRings';
    this.ringMesh.count = 0;
    this.ringMesh.visible = false;
    this.ringMesh.frustumCulled = false;
    this.ringMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    stage.scene.add(this.ringMesh);

    this.applyTheme(this.theme, true);
    this.fitCamera();
  }

  private async makeThemeTextures(
    theme: ThemeId,
  ): Promise<{ groundBase: Texture; groundNormal: Texture; pathBase: Texture; pathNormal: Texture }> {
    const base = './assets/textures/tex-td3d-';
    const loader = new TextureLoader();
    const load = async (suffix: string, srgb: boolean, repX: number, repY: number): Promise<Texture> => {
      const url = `${base}${theme}-${suffix}.jpg`;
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
        t.anisotropy = 4;
        t.needsUpdate = true;
        this.textures.push(t);
        this.boundTextures.add(`${theme}-${suffix}`);
        return t;
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    };
    const [groundBase, groundNormal, pathBase, pathNormal] = await Promise.all([
      load('ground', true, 3, 2),
      load('ground-normal', false, 3, 2),
      load('path', true, 1, 1),
      load('path-normal', false, 1, 1),
    ]);
    return { groundBase, groundNormal, pathBase, pathNormal };
  }

  private buildTowerRig(type: TowerType, src: Group): TowerRig {
    src.updateMatrixWorld(true);
    const headNode = src.getObjectByName('TdHead');
    const headWorld = new Matrix4();
    let pivotY = TOWER_HEAD_PIVOT[type];
    if (headNode) {
      headWorld.copy(headNode.matrixWorld);
      pivotY = new Vector3().setFromMatrixPosition(headWorld).y;
    }
    const invHead = headWorld.clone().invert();
    const baseRoot = new Group();
    const headRoot = new Group();
    const inHead = (mesh: Object3D): boolean => {
      if (!headNode) return false;
      let cur: Object3D | null = mesh;
      while (cur) {
        if (cur === headNode) return true;
        cur = cur.parent;
      }
      return false;
    };
    src.traverse((o) => {
      const m = o as Mesh;
      if (!(m as unknown as { isMesh?: boolean }).isMesh || !m.geometry || !m.material) return;
      const mat = Array.isArray(m.material) ? m.material[0] : m.material;
      const geo = m.geometry.clone();
      if (headNode && inHead(m)) {
        geo.applyMatrix4(_m.multiplyMatrices(invHead, m.matrixWorld));
        const mm = new Mesh(geo, mat);
        mm.name = m.name;
        headRoot.add(mm);
      } else {
        geo.applyMatrix4(m.matrixWorld);
        const mm = new Mesh(geo, mat);
        mm.name = m.name;
        baseRoot.add(mm);
      }
    });
    mergeStaticByMaterial(baseRoot, []);
    mergeStaticByMaterial(headRoot, []);
    const base = new InstancedSceneBatch(baseRoot, 24, `TdTowerBase-${type}`);
    const head = new InstancedSceneBatch(headRoot, 24, `TdTowerHead-${type}`);
    for (const m of [...base.meshes, ...head.meshes]) {
      m.castShadow = true;
      m.receiveShadow = true;
      this.towerGroup.add(m);
    }
    return { type, base, head, pivotY, range1: towerStats(type, 1).range };
  }

  // -------------------------------------------------------------------------
  // 主题 / 相机
  // -------------------------------------------------------------------------

  setTheme(theme: ThemeId): void {
    if (theme === this.theme) return;
    this.applyTheme(theme, false);
  }

  private applyTheme(theme: ThemeId, initial: boolean): void {
    const look = THEME_LOOKS[theme];
    this.theme = theme;
    this.sky.setColors(look.sky);
    this.stage.setLook(look.stageTheme, 'natural');
    this.stage.setBaseFov(36);
    this.stage.camera.fov = 36;
    this.stage.camera.updateProjectionMatrix();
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
    for (const t of Object.keys(this.envRoots) as ThemeId[]) this.envRoots[t].visible = t === theme;
    for (const [t, g] of this.grounds) g.visible = t === theme;
    for (const [t, p] of this.pathMeshes) p.visible = t === theme && p.count > 0;
    this.pathVersion.delete(theme);
    if (!initial) {
      // 主题切换后环境光 IBL 可能重建 → 重新合焦
      this.fitCamera();
    }
  }

  setViewport(w: number, h: number, menuMode: boolean): void {
    this.viewW = Math.max(1, w);
    this.viewH = Math.max(1, h);
    this.menuMode = menuMode;
    this.fitCamera();
  }

  setMenuMode(menu: boolean): void {
    this.menuMode = menu;
  }

  private cameraDir(yaw: number, pitch: number): Vector3 {
    const cp = Math.cos(pitch);
    return new Vector3(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp);
  }

  /** 在给定距离放置相机并投影网格包围盒，返回是否全部落入安全视口 */
  private testFit(dist: number, yaw: number, pitch: number, margin: number): { ok: boolean; minX: number; minY: number; maxX: number; maxY: number } {
    const cam = this.stage.camera;
    const dir = this.cameraDir(yaw, pitch);
    this.camPos.copy(this.camTarget).addScaledVector(dir, dist);
    cam.position.copy(this.camPos);
    cam.lookAt(this.camTarget);
    cam.updateMatrixWorld(true);
    const box = this.stage.box;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const x of [-6.95, 6.95]) {
      for (const z of [-4.95, 4.95]) {
        for (const y of [0, 1.35]) {
          _v.set(x, y, z).project(cam);
          const px = (_v.x * 0.5 + 0.5) * this.viewW;
          const py = (-_v.y * 0.5 + 0.5) * this.viewH;
          minX = Math.min(minX, px);
          minY = Math.min(minY, py);
          maxX = Math.max(maxX, px);
          maxY = Math.max(maxY, py);
        }
      }
    }
    const ok = minX >= box.x + margin && maxX <= box.x + box.width - margin && minY >= box.y + margin && maxY <= box.y + box.height - margin;
    return { ok, minX, minY, maxX, maxY };
  }

  /** 二分求最小相机距离，使整个浮岛网格落入安全视口（HUD / 商店栏之外） */
  private fitCamera(): void {
    const cam = this.stage.camera;
    cam.aspect = this.viewW / this.viewH;
    cam.fov = 36;
    cam.updateProjectionMatrix();
    let lo = 5;
    let hi = 110;
    const margin = 5;
    for (let i = 0; i < 18; i += 1) {
      const mid = (lo + hi) / 2;
      const r = this.testFit(mid, this.baseYaw, this.basePitch, margin);
      if (r.ok) hi = mid;
      else lo = mid;
    }
    this.fitDistance = hi;
    const r = this.testFit(hi, this.baseYaw, this.basePitch, margin);
    this.fitOk = r.ok;
    this.applyCamera(0, 0, 0);
  }

  private applyCamera(shakeX: number, shakeY: number, shakeZ: number): void {
    const cam = this.stage.camera;
    let yaw = this.baseYaw;
    let pitch = this.basePitch;
    let dist = this.fitDistance;
    if (this.menuMode) {
      const t = this.animMs / 1000;
      yaw += Math.sin(t * 0.18) * 0.2;
      pitch += Math.sin(t * 0.13 + 0.6) * 0.03;
      dist *= 0.965;
    }
    const dir = this.cameraDir(yaw, pitch);
    this.camPos.copy(this.camTarget).addScaledVector(dir, dist);
    cam.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z + shakeZ);
    cam.lookAt(this.camTarget);
    cam.updateMatrixWorld(true);
  }

  frameReport(): FrameReport {
    const box = this.stage.box;
    const safe = { x: box.x, y: box.y, width: box.width, height: box.height };
    const wasMenu = this.menuMode;
    this.menuMode = false;
    const r = this.testFit(this.fitDistance, this.baseYaw, this.basePitch, 0);
    this.menuMode = wasMenu;
    const centerX = (r.minX + r.maxX) / 2;
    const centerY = (r.minY + r.maxY) / 2;
    const inside =
      r.minX >= box.x - 2 && r.maxX <= box.x + box.width + 2 && r.minY >= box.y - 2 && r.maxY <= box.y + box.height + 2;
    const ok =
      this.fitOk &&
      inside &&
      centerX > this.viewW * 0.3 &&
      centerX < this.viewW * 0.7 &&
      centerY > this.viewH * 0.25 &&
      centerY < this.viewH * 0.8;
    this.applyCamera(0, 0, 0);
    return { ok, safe, box: { minX: r.minX, minY: r.minY, maxX: r.maxX, maxY: r.maxY }, viewport: { width: this.viewW, height: this.viewH } };
  }

  /** 屏幕坐标 → 网格（射线与 y=0 平面求交）；落在网格外返回 null */
  pickCell(xCss: number, yCss: number): { col: number; row: number } | null {
    const ndc = new Vector2((xCss / this.viewW) * 2 - 1, -(yCss / this.viewH) * 2 + 1);
    const ray = new Raycaster();
    this.stage.camera.updateMatrixWorld(true);
    ray.setFromCamera(ndc, this.stage.camera);
    const { origin, direction } = ray.ray;
    if (Math.abs(direction.y) < 1e-5) return null;
    const t = -origin.y / direction.y;
    if (t <= 0) return null;
    const wx = origin.x + direction.x * t;
    const wz = origin.z + direction.z * t;
    if (wx < -COLS / 2 - 0.15 || wx > COLS / 2 + 0.15 || wz < -ROWS / 2 - 0.15 || wz > ROWS / 2 + 0.15) return null;
    const c = worldToCell(wx, wz);
    if (c.col < 0 || c.col >= COLS || c.row < 0 || c.row >= ROWS) return null;
    return c;
  }

  /** 世界坐标投影到 CSS 像素（血条 / 调试用） */
  worldToView(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const p = this.stage.projectToView(x, y, z);
    return { x: p.x, y: p.y, visible: p.visible };
  }

  // -------------------------------------------------------------------------
  // 选择 / 状态同步
  // -------------------------------------------------------------------------

  setSelection(selectedType: TowerType | null, selectedTowerId: number | null): void {
    this.selectedType = selectedType;
    this.selectedTowerId = selectedTowerId;
  }

  reset(): void {
    this.flashUntil.clear();
    this.headAngles.clear();
    this.tracers.length = 0;
    this.rings.length = 0;
    this.tracerMesh.count = 0;
    this.tracerMesh.visible = false;
    this.ringMesh.count = 0;
    this.ringMesh.visible = false;
    this.rangeGroup.visible = false;
    this.padMesh.count = 0;
    this.padMesh.visible = false;
    this.padCount = 0;
  }

  private refreshPath(theme: ThemeId, state: TdState): void {
    const ver = state.pathVersion;
    const cached = this.pathVersion.get(theme);
    if (cached === ver && this.pathCells.has(theme)) {
      return;
    }
    const cells = getActivePath(state);
    this.pathCells.set(theme, cells);
    this.pathVersion.set(theme, ver);
    const inst = this.pathMeshes.get(theme);
    if (!inst) return;
    const n = Math.min(cells.length, COLS * ROWS);
    for (let i = 0; i < n; i += 1) {
      const cell = cells[i]!;
      const col = cell % COLS;
      const row = Math.floor(cell / COLS);
      const w = cellToWorld(col, row);
      const rot = ((col * 7 + row * 3) % 4) * (Math.PI / 2);
      _o.position.set(w.x, 0.014, w.z);
      _o.rotation.set(0, rot, 0);
      _o.scale.set(1, 1, 1);
      _o.updateMatrix();
      inst.setMatrixAt(i, _o.matrix);
    }
    inst.count = n;
    inst.visible = theme === this.theme && n > 0;
    inst.instanceMatrix.needsUpdate = true;
  }

  private refreshPads(state: TdState): void {
    const type = this.selectedType;
    if (!type || state.phase !== 'playing') {
      this.padCount = 0;
      this.padMesh.count = 0;
      this.padMesh.visible = false;
      return;
    }
    const path = new Set<number>(getActivePath(state));
    let n = 0;
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const cell = r * COLS + c;
        const ch = state.map.grid[r]?.[c] ?? '#';
        if (ch !== '.') continue;
        if (path.has(cell) || state.blocked[cell] === 1) continue;
        if (towerAtCell(state, cell)) continue;
        const w = cellToWorld(c, r);
        _o.position.set(w.x, 0.03, w.z);
        _o.rotation.set(0, 0, 0);
        _o.scale.set(1, 1, 1);
        _o.updateMatrix();
        this.padMesh.setMatrixAt(n, _o.matrix);
        n += 1;
      }
    }
    this.padCount = n;
    this.padMesh.count = n;
    this.padMesh.visible = n > 0;
    this.padMesh.instanceMatrix.needsUpdate = true;
  }

  sync(state: TdState | null, dtSec: number, opts: { reducedMotion: boolean; menu: boolean }): void {
    if (this.disposed) return;
    const dtMs = Math.min(100, Math.max(0, dtSec * 1000));
    this.animMs += dtMs;
    this.lastState = state;
    this.menuMode = opts.menu;
    this.fx.update(dtMs);
    this.updateTracers();
    this.updateRings();

    if (state) {
      const theme = state.theme;
      if (theme !== this.theme) this.setTheme(theme);
      this.refreshPath(theme, state);
      this.refreshPads(state);
      this.syncTowers(state, dtSec, opts.reducedMotion);
      this.syncEnemies(state);
      this.syncRange(state);
    } else {
      for (const rig of this.towerRigs.values()) {
        rig.base.commit(0);
        rig.head.commit(0);
      }
      for (const b of this.enemyBatches.values()) b.commit(0);
      this.padMesh.count = 0;
      this.padMesh.visible = false;
      this.rangeGroup.visible = false;
    }
    if (this.padMesh.visible) {
      this.padMat.opacity = 0.45 + 0.2 * Math.sin(this.animMs * 0.006);
    }

    const sh = opts.reducedMotion ? ([0, 0, 0] as [number, number, number]) : this.shake.update(dtMs, false);
    this.applyCamera(sh[0], sh[1], sh[2]);
  }

  private syncTowers(state: TdState, dtSec: number, reducedMotion: boolean): void {
    const counts: Record<TowerType, number> = { arrow: 0, cannon: 0, frost: 0, tesla: 0, flame: 0 };
    for (const tw of state.towers) {
      const rig = this.towerRigs.get(tw.type);
      if (!rig) continue;
      const idx = counts[tw.type];
      if (idx >= 24) continue;
      counts[tw.type] = idx + 1;
      const lvlScale = 1.14 + (tw.level - 1) * 0.08;
      rig.base.setInstancePose(idx, tw.x, 0, tw.z, 0, 0, lvlScale);

      // 索敌：射程内最近的敌人
      const stats = towerStats(tw.type, tw.level);
      let target: EnemyState | null = null;
      let bestD = (stats.range + 0.25) * (stats.range + 0.25);
      for (const en of state.enemies) {
        if (!en.alive) continue;
        const dx = en.x - tw.x;
        const dz = en.z - tw.z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= bestD) {
          bestD = d2;
          target = en;
        }
      }
      let angle = this.headAngles.get(tw.id) ?? 0;
      if (target) {
        const want = Math.atan2(target.x - tw.x, target.z - tw.z);
        angle = dampAngle(angle, want, 14, dtSec);
      } else if (!reducedMotion && (tw.type === 'tesla' || tw.type === 'frost')) {
        angle += dtSec * (tw.type === 'tesla' ? 1.1 : 0.35);
      } else if (!reducedMotion && tw.type === 'flame') {
        angle += dtSec * 0.5;
      }
      this.headAngles.set(tw.id, angle);

      // 开火后坐：沿开火瞬间做 200ms 缩放脉冲
      let recoil = 0;
      if (tw.lastShotAtMs > 0 && state.timeMs >= tw.lastShotAtMs && state.timeMs - tw.lastShotAtMs < 200) {
        const k = (state.timeMs - tw.lastShotAtMs) / 200;
        recoil = Math.sin(k * Math.PI) * 0.075;
      }
      const hs = lvlScale * (1 - recoil);
      rig.head.setInstancePose(idx, tw.x, rig.pivotY, tw.z, 0, angle, hs);
    }
    for (const type of TOWER_TYPES) {
      const rig = this.towerRigs.get(type)!;
      const n = counts[type];
      rig.base.commit(n);
      rig.head.commit(n);
    }
  }

  private syncEnemies(state: TdState): void {
    const counts: Record<EnemyType, number> = { slime: 0, runner: 0, brute: 0, shield: 0, wisp: 0, splitter: 0, shaman: 0, titan: 0 };
    const now = this.animMs;
    const usingColor: EnemyType[] = [];
    for (const en of state.enemies) {
      if (!en.alive) continue;
      const idx = counts[en.type];
      if (idx >= 48) continue;
      counts[en.type] = idx + 1;
      const batch = this.enemyBatches.get(en.type);
      if (!batch) continue;
      const age = Math.max(0, state.timeMs - en.spawnedAtMs);
      const spawnK = clamp(age / 240, 0, 1);
      const ease = 1 - (1 - spawnK) * (1 - spawnK);
      const scale = en.scale * 1.28 * (0.35 + 0.65 * ease);
      const rotY = Math.atan2(en.dirX, en.dirZ);
      const phase = en.id * 1.7;
      let y = 0;
      let rotX = -0.06;
      if (en.type === 'wisp' || en.flying) {
        y = 0.62 + Math.sin(state.timeMs * 0.005 + phase) * 0.09;
        rotX = Math.sin(state.timeMs * 0.004 + phase) * 0.06;
      } else {
        y = Math.abs(Math.sin(state.timeMs * 0.011 + phase)) * 0.045 * en.scale;
        rotX = -0.07 + Math.sin(state.timeMs * 0.011 + phase) * 0.04;
      }
      batch.setInstancePose(idx, en.x, y, en.z, rotX, rotY, scale);

      // 实例着色：受击闪白 / 减速偏蓝 / 灼烧偏橙
      const flash = (this.flashUntil.get(en.id) ?? 0) > now;
      const slowed = en.slowMs > 0;
      const burning = en.burnMs > 0;
      if (flash) _col.setRGB(2.2, 2.2, 2.2);
      else if (burning) _col.setRGB(1.35, 0.82, 0.55);
      else if (slowed) _col.setRGB(0.68, 0.9, 1.35);
      else _col.setRGB(1, 1, 1);
      for (const m of batch.meshes) m.setColorAt(idx, _col);
      usingColor.push(en.type);
    }
    for (const type of ENEMY_TYPES) {
      const batch = this.enemyBatches.get(type)!;
      batch.commit(counts[type]);
      if (usingColor.includes(type)) {
        for (const m of batch.meshes) {
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
      }
    }
    // 清理过期闪白（防 map 无限增长）
    if (this.flashUntil.size > 64) {
      for (const [id, until] of this.flashUntil) if (until <= now) this.flashUntil.delete(id);
    }
  }

  private syncRange(state: TdState): void {
    this.selectedTowerPos = null;
    if (this.selectedTowerId != null) {
      const tw = state.towers.find((t) => t.id === this.selectedTowerId);
      if (tw) {
        const stats = towerStats(tw.type, tw.level);
        this.selectedTowerPos = { x: tw.x, z: tw.z, range: stats.range };
        this.rangeGroup.visible = true;
        this.rangeGroup.position.set(tw.x, 0.035, tw.z);
        this.rangeGroup.scale.set(stats.range, 1, stats.range);
      } else {
        this.rangeGroup.visible = false;
      }
    } else {
      this.rangeGroup.visible = false;
    }
  }

  // -------------------------------------------------------------------------
  // 特效
  // -------------------------------------------------------------------------

  private addTracer(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, dur: number, width: number, color: number, bolt = false): void {
    if (this.tracers.length >= 64) this.tracers.shift();
    this.tracers.push({ x0, y0, z0, x1, y1, z1, t0: this.animMs, dur, width, color, bolt });
  }

  private addRing(x: number, y: number, z: number, r0: number, r1: number, dur: number, color: number): void {
    if (this.rings.length >= 16) this.rings.shift();
    this.rings.push({ x, y, z, r0, r1, t0: this.animMs, dur, color });
  }

  private updateTracers(): void {
    const now = this.animMs;
    let n = 0;
    for (const tr of this.tracers) {
      const age = now - tr.t0;
      if (age < 0 || age >= tr.dur) continue;
      const k = age / tr.dur;
      let ax = tr.x0;
      let ay = tr.y0;
      let az = tr.z0;
      const bx = tr.x1;
      const by = tr.y1;
      const bz = tr.z1;
      if (!tr.bolt) {
        // 投射物：头部前进，拖尾长度 45%
        const head = Math.min(1, k * 1.9);
        const tail = Math.max(0, head - 0.5);
        ax = tr.x0 + (bx - tr.x0) * tail;
        ay = tr.y0 + (by - tr.y0) * tail;
        az = tr.z0 + (bz - tr.z0) * tail;
        _v.set(bx - tr.x0, by - tr.y0, bz - tr.z0).multiplyScalar(head).add(new Vector3(tr.x0, tr.y0, tr.z0));
        _o.position.set((ax + _v.x) / 2, (ay + _v.y) / 2, (az + _v.z) / 2);
        _v.set(_v.x - ax, _v.y - ay, _v.z - az);
      } else {
        _o.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
        _v.set(bx - ax, by - ay, bz - az);
      }
      const len = _v.length();
      if (len < 1e-4) continue;
      _v.multiplyScalar(1 / len);
      _q.setFromUnitVectors(Z_AXIS, _v);
      _o.quaternion.copy(_q);
      _o.scale.set(tr.width, tr.width, len);
      _o.updateMatrix();
      this.tracerMesh.setMatrixAt(n, _o.matrix);
      _col.setHex(tr.color);
      this.tracerMesh.setColorAt(n, _col);
      n += 1;
    }
    // 删除过期
    for (let i = this.tracers.length - 1; i >= 0; i -= 1) {
      const tr = this.tracers[i]!;
      if (now - tr.t0 >= tr.dur) this.tracers.splice(i, 1);
    }
    this.tracerMesh.count = n;
    this.tracerMesh.visible = n > 0;
    if (n > 0) {
      this.tracerMesh.instanceMatrix.needsUpdate = true;
      if (this.tracerMesh.instanceColor) this.tracerMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateRings(): void {
    const now = this.animMs;
    let n = 0;
    for (const r of this.rings) {
      const age = now - r.t0;
      if (age < 0 || age >= r.dur) continue;
      const k = age / r.dur;
      const radius = r.r0 + (r.r1 - r.r0) * (1 - (1 - k) * (1 - k));
      _o.position.set(r.x, r.y, r.z);
      _o.quaternion.identity();
      _o.scale.set(radius, 1, radius);
      _o.updateMatrix();
      this.ringMesh.setMatrixAt(n, _o.matrix);
      _col.setHex(r.color);
      this.ringMesh.setColorAt(n, _col);
      n += 1;
    }
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      if (now - this.rings[i]!.t0 >= this.rings[i]!.dur) this.rings.splice(i, 1);
    }
    this.ringMesh.count = n;
    this.ringMesh.visible = n > 0;
    if (n > 0) {
      this.ringMesh.instanceMatrix.needsUpdate = true;
      if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
    }
  }

  onEvent(ev: TdEvent): void {
    if (this.disposed) return;
    switch (ev.type) {
      case 'tower-fire': {
        const topY = TOWER_TOP_Y[ev.tower];
        const color = TOWER_FX_COLOR[ev.tower];
        if (ev.fx === 'orb') {
          for (const h of ev.hits) this.addTracer(ev.x, topY, ev.z, h.x, 0.42, h.z, 120, 0.055, color, false);
        } else if (ev.fx === 'pulse') {
          for (const h of ev.hits) {
            this.addTracer(ev.x, topY, ev.z, h.x, 0.35, h.z, 190, 0.16, color, false);
          }
          if (ev.tower === 'cannon') {
            const h0 = ev.hits[0];
            if (h0) {
              this.addRing(h0.x, 0.06, h0.z, 0.25, 1.25, 320, 0xffb060);
              this.fx.emit({ position: [h0.x, 0.3, h0.z], count: 12, color: 0xffb060, speed: 3.0, lifeMs: 420, gravity: -8, size: 0.17 });
              this.shake.add(0.1, false);
            }
          } else {
            const h0 = ev.hits[0];
            if (h0) {
              this.addRing(h0.x, 0.06, h0.z, 0.3, 1.35, 480, 0x9fe8ff);
              this.fx.emit({ position: [h0.x, 0.4, h0.z], count: 7, color: 0xbff2ff, speed: 2.0, lifeMs: 520, gravity: -3, size: 0.15 });
            }
          }
        } else if (ev.fx === 'chain') {
          const pts: Array<{ x: number; z: number }> = [{ x: ev.x, z: ev.z }, ...ev.hits.map((h) => ({ x: h.x, z: h.z }))];
          for (let i = 0; i < pts.length - 1; i += 1) {
            const a = pts[i]!;
            const b = pts[i + 1]!;
            const y0 = i === 0 ? topY : 0.5;
            this.addTracer(a.x, y0, a.z, b.x, 0.5, b.z, 150, 0.06, 0x8fe9ff, true);
            // 折线抖动：第二段偏移中点
            const mx = (a.x + b.x) / 2 + (Math.sin(this.animMs * 0.07 + i) * 0.28);
            const mz = (a.z + b.z) / 2 + (Math.cos(this.animMs * 0.05 + i) * 0.28);
            this.addTracer(a.x, y0, a.z, mx, 0.62, mz, 120, 0.04, 0xbff6ff, true);
            this.addTracer(mx, 0.62, mz, b.x, 0.5, b.z, 120, 0.04, 0xbff6ff, true);
          }
          for (const h of ev.hits) this.fx.emit({ position: [h.x, 0.5, h.z], count: 3, color: 0x9fe9ff, speed: 2.4, lifeMs: 280, gravity: -4, size: 0.13 });
        } else {
          for (const h of ev.hits) {
            this.addTracer(ev.x, topY, ev.z, h.x, 0.4, h.z, 110, 0.085, 0xff8a3a, false);
            this.fx.emit({ position: [h.x, 0.36, h.z], count: 3, color: 0xff7a2a, speed: 1.5, lifeMs: 360, gravity: -2, size: 0.16 });
          }
        }
        break;
      }
      case 'enemy-hit': {
        this.flashUntil.set(ev.enemyId, this.animMs + 90);
        if (!ev.killed) {
          this.fx.emit({ position: [ev.x, 0.46, ev.z], count: 2, color: 0xffffff, speed: 1.6, lifeMs: 200, gravity: -4, size: 0.11 });
        }
        break;
      }
      case 'enemy-die': {
        const col = ENEMY_BURST_COLOR[ev.enemy];
        this.fx.emit({ position: [ev.x, 0.42, ev.z], count: ev.enemy === 'titan' ? 26 : 11, color: col, speed: ev.enemy === 'titan' ? 4.8 : 3.4, lifeMs: 520, gravity: -8, size: ev.enemy === 'titan' ? 0.24 : 0.17 });
        this.addRing(ev.x, 0.06, ev.z, 0.15, ev.enemy === 'titan' ? 2.2 : 0.8, 360, col);
        if (ev.enemy === 'titan' || ev.enemy === 'brute') this.shake.add(ev.enemy === 'titan' ? 0.4 : 0.14, false);
        this.flashUntil.delete(ev.enemyId);
        break;
      }
      case 'enemy-leak': {
        this.shake.add(0.36, false);
        this.fx.emit({ position: [6.0, 0.9, 4.0], count: 16, color: 0xff4060, speed: 4.2, lifeMs: 600, gravity: -7, size: 0.2 });
        this.addRing(6.0, 0.06, 4.0, 0.3, 1.9, 420, 0xff4a5a);
        break;
      }
      case 'enemy-heal': {
        for (const tid of ev.targets) {
          const en = this.lastState?.enemies.find((e) => e.id === tid);
          if (en) this.fx.emit({ position: [en.x, 0.5, en.z], count: 4, color: 0x6ff0b0, speed: 1.8, lifeMs: 520, gravity: 1.2, size: 0.15 });
        }
        this.addRing(ev.x, 0.05, ev.z, 0.3, ev.radius, 480, 0x6ff0b0);
        break;
      }
      case 'wave-start': {
        this.shake.add(ev.boss ? 0.4 : 0.1, false);
        if (ev.boss) this.fx.emit({ position: [-6.0, 1.0, -4.0], count: 24, color: 0xff5a2a, speed: 4.0, lifeMs: 700, gravity: -4, size: 0.22 });
        break;
      }
      case 'tower-build': {
        this.addRing(ev.x, 0.06, ev.z, 0.2, 0.95, 380, 0x9dffd0);
        this.fx.emit({ position: [ev.x, 0.3, ev.z], count: 10, color: 0xd8ffe8, speed: 2.4, lifeMs: 460, gravity: -5, size: 0.15 });
        break;
      }
      case 'tower-upgrade': {
        this.addRing(ev.x, 0.06, ev.z, 0.25, 1.15, 460, 0xffe07a);
        this.fx.emit({ position: [ev.x, 0.6, ev.z], count: 14, color: 0xffe07a, speed: 2.8, lifeMs: 600, gravity: -3, size: 0.16 });
        break;
      }
      case 'tower-sell': {
        this.fx.emit({ position: [ev.x, 0.4, ev.z], count: 10, color: 0xffd28a, speed: 2.2, lifeMs: 420, gravity: -5, size: 0.14 });
        break;
      }
      case 'victory': {
        for (const [dx, col] of [[0, 0xffe07a], [-1.6, 0x7fe8ff], [1.6, 0xff8ad8]] as Array<[number, number]>) {
          this.fx.emit({ position: [6.0 + dx * 0.5, 1.2, 4.0], count: 26, color: col, speed: 5.0, lifeMs: 950, gravity: -5, size: 0.22 });
        }
        this.addRing(6.0, 0.06, 4.0, 0.4, 3.0, 800, 0xffe07a);
        this.shake.add(0.2, false);
        break;
      }
      case 'defeat': {
        this.shake.add(0.5, false);
        this.fx.emit({ position: [6.0, 1.0, 4.0], count: 30, color: 0xff4a4a, speed: 4.6, lifeMs: 900, gravity: -6, size: 0.24 });
        this.addRing(6.0, 0.06, 4.0, 0.4, 3.2, 760, 0xff4a4a);
        break;
      }
      default:
        break;
    }
  }

  /** 供调试：选中塔 / pad 数量 */
  selectionInfo(): { selectedType: TowerType | null; selectedTowerId: number | null; pads: number; rangeVisible: boolean; range: number | null } {
    return {
      selectedType: this.selectedType,
      selectedTowerId: this.selectedTowerId,
      pads: this.padCount,
      rangeVisible: this.rangeGroup.visible,
      range: this.selectedTowerPos?.range ?? null,
    };
  }

  onQualityChanged(): void {
    this.fitCamera();
  }

  stageStats(): StageStats {
    return this.stage.getStats();
  }

  info(): SceneInfo {
    const em = this.envMerged[this.theme] ?? { merged: 0, before: 0 };
    return {
      theme: this.theme,
      qualityKey: this.stage.qualityPreset.key,
      menuMode: this.menuMode,
      towers: this.lastState?.towers.length ?? 0,
      enemies: this.lastState?.enemies.length ?? 0,
      pathTiles: this.pathCells.get(this.theme)?.length ?? 0,
      pads: this.padCount,
      mergedStatic: em.merged,
      staticBefore: em.before,
      texturesBound: this.boundTextures.size,
      particles: this.fx.activeCount,
      fitDistance: Math.round(this.fitDistance * 100) / 100,
      fitOk: this.fitOk,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.fx.dispose();
    this.sky.dispose();
    for (const t of this.textures) t.dispose();
    this.textures.length = 0;
    for (const rig of this.towerRigs.values()) {
      rig.base.dispose();
      rig.head.dispose();
    }
    for (const b of this.enemyBatches.values()) b.dispose();
    this.padMesh.dispose();
    this.tracerMesh.dispose();
    this.ringMesh.dispose();
    this.stage.scene.remove(this.fx.points, this.sky.mesh, this.towerGroup, this.padMesh, this.rangeGroup, this.tracerMesh, this.ringMesh);
  }
}

// ---------------------------------------------------------------------------
// 静态合批（同 escape-room：把 GLB 每个材质合并为单 Mesh，保留原材质）
// ---------------------------------------------------------------------------

function mergeStaticByMaterial(root: Object3D, skipPrefixes: readonly string[]): number {
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const meshes: Mesh[] = [];
  root.traverse((o) => {
    const m = o as Mesh;
    if (!(m as unknown as { isMesh?: boolean }).isMesh || !m.geometry || !m.material || Array.isArray(m.material)) return;
    const name = m.name || '';
    if (skipPrefixes.some((p) => name.startsWith(p))) return;
    meshes.push(m);
  });
  if (meshes.length === 0) return 0;

  interface GroupEntry {
    mat: Material;
    geos: BufferGeometry[];
    cast: boolean;
    receive: boolean;
  }
  const groups = new Map<Material, GroupEntry>();
  const staged: BufferGeometry[] = [];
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
    let geo: BufferGeometry | null = null;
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

