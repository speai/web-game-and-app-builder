// 密室开门（escape-room · One Room Out 3D）3D 场景层：
// 三间 Blender 原创房（room-study / room-lab / room-cabin）→ 静态按材质合批 + 热点枢轴分组（拾取 / 机关 / 抽屉 / 门扇动画）
// + 运行时 PBR 贴图绑定（1024² 基色 + 512² 法线）+ 主题灯光 / 天穹 / 尘埃粒子 / 热点光环 + 拖拽环视相机。
// 玩法状态全部来自 @games3d/kernel-escape-room；本文件只负责“把状态画出来”。

import {
  FxLayer3D,
  createSkyDome,
  type LoadedGlb,
  type SkyColors,
  type SkyDome,
  type Stage3D,
} from '@games3d/render';
import {
  AdditiveBlending,
  Box3,
  CircleGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  NoColorSpace,
  PointLight,
  Raycaster,
  SRGBColorSpace,
  TextureLoader,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
  type MeshStandardMaterial,
  type Object3D,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  hotspotDone,
  hotspotReady,
  type EscapeEvent,
  type EscapeState,
  type ThemeId,
} from '@games3d/kernel-escape-room';
import { MATERIAL_BINDINGS, THEME_TEXTURES, type ClueMode } from './options.js';

export interface EscapeAssets {
  rooms: Record<ThemeId, LoadedGlb>;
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
  bloomRadius: number;
  bloomThreshold: number;
  sky: SkyColors;
  accentFx: number;
  ringReady: number;
  ringIdle: number;
}

const LOOKS: Record<ThemeId, ThemeLook> = {
  study: {
    bg: 0x0a0d18,
    fog: 0x1a1522,
    fogDensity: 0.024,
    key: 0xffc98a,
    keyIntensity: 1.05,
    keyPos: [1.6, 2.9, 2.4],
    rim: 0x6fa8ff,
    rimIntensity: 0.75,
    rimPos: [-2.6, 2.3, -1.2],
    hemiSky: 0xffd9a8,
    hemiGround: 0x2a1a14,
    hemiIntensity: 0.42,
    envIntensity: 0.34,
    exposure: 1.06,
    bloomStrength: 0.26,
    bloomRadius: 0.4,
    bloomThreshold: 0.8,
    sky: { top: 0x040814, horizon: 0x162a4c, bottom: 0x04070f, sun: 0xd6e8ff, sunDir: [-0.32, 0.24, -0.92], glowStrength: 0.62, stars: 1.0, clouds: 0.12, cloudColor: 0x4c6c9c },
    accentFx: 0xffc46a,
    ringReady: 0xffd27a,
    ringIdle: 0x7ad9ff,
  },
  lab: {
    bg: 0x030910,
    fog: 0x05101a,
    fogDensity: 0.03,
    key: 0xbfe9ff,
    keyIntensity: 0.5,
    keyPos: [1.6, 3.0, 2.4],
    rim: 0xff5fd0,
    rimIntensity: 0.32,
    rimPos: [-2.6, 2.4, -1.0],
    hemiSky: 0x8fd0f0,
    hemiGround: 0x060c12,
    hemiIntensity: 0.2,
    envIntensity: 0.14,
    exposure: 0.94,
    bloomStrength: 0.2,
    bloomRadius: 0.36,
    bloomThreshold: 0.86,
    sky: { top: 0x02060c, horizon: 0x08223a, bottom: 0x02050a, sun: 0x43e6ff, sunDir: [0.2, 0.5, -0.84], glowStrength: 0.5, stars: 0.55, clouds: 0.06 },
    accentFx: 0x5fe8ff,
    ringReady: 0x7df2ff,
    ringIdle: 0xff8fdc,
  },
  cabin: {
    bg: 0x05101c,
    fog: 0x0a1a2a,
    fogDensity: 0.026,
    key: 0x9fd4ff,
    keyIntensity: 0.95,
    keyPos: [-1.7, 2.9, 2.2],
    rim: 0xffb066,
    rimIntensity: 0.7,
    rimPos: [2.2, 2.3, -1.2],
    hemiSky: 0x8fc7e8,
    hemiGround: 0x14202c,
    hemiIntensity: 0.42,
    envIntensity: 0.34,
    exposure: 1.05,
    bloomStrength: 0.3,
    bloomRadius: 0.4,
    bloomThreshold: 0.79,
    sky: { top: 0x02060e, horizon: 0x0e2438, bottom: 0x02050a, sun: 0xbfe0ff, sunDir: [0.35, 0.2, -0.92], glowStrength: 0.52, stars: 0.85, clouds: 0.3, cloudColor: 0x5a7ea0 },
    accentFx: 0x8fe4ff,
    ringReady: 0xffcf80,
    ringIdle: 0x74e2ff,
  },
};

const CAM_POS: [number, number, number] = [0, 1.58, 3.2];
const LOOK_LIMIT_YAW = 0.62;
const LOOK_LIMIT_PITCH = 0.3;
const PICKUP_IDS = new Set(['bookshelf', 'globe', 'microscope', 'cabinet', 'lantern', 'barrel']);
const THEMES: readonly ThemeId[] = ['study', 'lab', 'cabin'];

interface HotspotPart {
  mesh: Mesh;
  part: string;
}

interface HotspotVisual {
  id: string;
  center: Vector3;
  radius: number;
  pivot: Group;
  parts: HotspotPart[];
  takeMeshes: Mesh[];
  ring: Mesh;
  ringMat: MeshBasicMaterial;
  dot: Mesh;
  dotMat: MeshBasicMaterial;
  idx: number;
}

interface RoomRuntime {
  theme: ThemeId;
  root: Group;
  staticRoot: Group;
  hotspots: Map<string, HotspotVisual>;
  doorPivot: Group | null;
  drawer: { pivot: Group; baseZ: number } | null;
  reactorRings: Object3D[];
  reactorCore: Object3D | null;
  lanternSwing: Object3D | null;
  mergedStatic: number;
  staticBefore: number;
  hotspotCount: number;
}

export interface SyncOptions {
  reducedMotion: boolean;
  clueMode: ClueMode;
  menu?: boolean;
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
  hotspots: number;
  ringsVisible: number;
  hotspotsInView: number;
  doorOpen: number;
  switches: number;
  drawerOpen: number;
  mergedStatic: number;
  staticBefore: number;
  texturesBound: string[];
  particles: number;
  lights: boolean;
}

const ID_RE = /^HS_(.+?)__(.+)$/;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function damp(cur: number, target: number, lambda: number, dt: number): number {
  return target + (cur - target) * Math.exp(-lambda * dt);
}

export class EscapeScene {
  private readonly stage: Stage3D;
  private readonly assets: EscapeAssets;
  private readonly looks = LOOKS;
  private readonly rooms = new Map<ThemeId, RoomRuntime>();
  private readonly texCache = new Map<string, Texture>();
  private readonly boundTextures: string[] = [];
  private readonly fx: FxLayer3D;
  private readonly sky: SkyDome;
  private readonly extraA: PointLight;
  private readonly extraB: PointLight;
  private readonly ray = new Raycaster();
  private theme: ThemeId = 'study';
  private menuMode = true;
  private viewW = 390;
  private viewH = 844;
  private lookYaw = 0;
  private lookPitch = 0;
  private time = 0;
  private dustAcc = 0;
  private dustSeed = 0x1234567;
  private disposed = false;
  private lastSwitches = 0;
  private lastRings = 0;
  private lastInView = 0;
  private doorOpen = 0;
  private drawerOpen = 0;

  constructor(stage: Stage3D, assets: EscapeAssets) {
    this.stage = stage;
    this.assets = assets;
    this.fx = new FxLayer3D(360);
    this.fx.points.name = 'EscapeDust';
    this.fx.points.renderOrder = 4;
    stage.scene.add(this.fx.points);

    this.sky = createSkyDome(LOOKS.study.sky, 140);
    this.sky.mesh.name = 'EscapeSkyDome';
    stage.scene.add(stage.track(this.sky.mesh));

    this.extraA = new PointLight(0xffb45a, 0, 6.5, 1.8);
    this.extraA.name = 'EscapeExtraA';
    this.extraB = new PointLight(0x43e6ff, 0, 6.0, 1.8);
    this.extraB.name = 'EscapeExtraB';
    stage.scene.add(this.extraA, this.extraB);

    for (const theme of THEMES) {
      const rt = this.buildRoom(theme);
      this.rooms.set(theme, rt);
    }
    this.showRoom('study');
    this.applyLook('study');
  }

  // -------------------------------------------------------------------------
  // 贴图（fetch → blob → TextureLoader，兼容 file:// 单文件导出）
  // -------------------------------------------------------------------------

  private async loadTexture(url: string, srgb: boolean, anisotropy: number): Promise<Texture> {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`texture ${url}: HTTP ${res.status}`);
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    try {
      const tex = await new TextureLoader().loadAsync(objUrl);
      tex.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
      tex.name = url;
      tex.wrapS = 1000;
      tex.wrapT = 1000;
      tex.anisotropy = anisotropy;
      return tex;
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  }

  /** 预加载 3 主题 × 4 张贴图（墙/地 基色+法线）并绑定到 GLB 材质。 */
  async initBackdrop(): Promise<void> {
    for (const theme of THEMES) {
      const set = THEME_TEXTURES[theme];
      const [wallBase, wallNormal, floorBase, floorNormal] = await Promise.all([
        this.loadTexture(set.wallBase, true, 4),
        this.loadTexture(set.wallNormal, false, 4),
        this.loadTexture(set.floorBase, true, 8),
        this.loadTexture(set.floorNormal, false, 8),
      ]);
      this.texCache.set(set.wallBase, wallBase);
      this.texCache.set(set.wallNormal, wallNormal);
      this.texCache.set(set.floorBase, floorBase);
      this.texCache.set(set.floorNormal, floorNormal);
      this.bindThemeTextures(theme, wallBase, wallNormal, floorBase, floorNormal);
    }
  }

  private bindThemeTextures(theme: ThemeId, wallBase: Texture, wallNormal: Texture, floorBase: Texture, floorNormal: Texture): void {
    const rt = this.rooms.get(theme);
    if (!rt) return;
    const bind = MATERIAL_BINDINGS[theme];
    const seen = new Set<Material>();
    rt.root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || !m.material) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (seen.has(mat)) continue;
        seen.add(mat);
        const name = mat.name || '';
        const std = mat as MeshStandardMaterial;
        if (bind.wall.includes(name)) {
          std.map = wallBase;
          std.normalMap = wallNormal;
          if (std.normalScale) std.normalScale.set(0.45, 0.45);
          std.color.set(0xffffff);
          std.roughness = 0.88;
          std.metalness = 0.02;
          std.needsUpdate = true;
          this.boundTextures.push(`${theme}:${name}`);
        } else if (bind.floor.includes(name)) {
          std.map = floorBase;
          std.normalMap = floorNormal;
          if (std.normalScale) std.normalScale.set(0.5, 0.5);
          std.color.set(0xffffff);
          std.roughness = theme === 'lab' ? 0.42 : 0.62;
          std.metalness = theme === 'lab' ? 0.25 : 0.04;
          std.needsUpdate = true;
          this.boundTextures.push(`${theme}:${name}`);
        } else if (bind.rug && bind.rug.includes(name)) {
          std.roughness = 0.96;
          std.metalness = 0;
          std.needsUpdate = true;
        }
        // 实验室霓虹发光材质降档：避免整屏过曝，保留“暗场 + 点状霓虹”的质感
        if (theme === 'lab' && name.startsWith('LabGlow')) {
          const k: Record<string, number> = {
            LabGlowCyan: 0.42,
            LabGlowWhite: 0.34,
            LabGlowMagenta: 0.5,
            LabGlowGreen: 0.55,
            LabGlowAmber: 0.55,
            LabGlowRed: 0.55,
          };
          const f = k[name] ?? 0.5;
          std.emissiveIntensity = Math.max(0.05, (std.emissiveIntensity ?? 1) * f);
        } else if (theme === 'lab' && name === 'LabReactorFluid') {
          std.emissiveIntensity = (std.emissiveIntensity ?? 1) * 0.6;
        } else if (theme === 'study' && (name === 'StudyFlame' || name === 'StudyHalo' || name === 'StudyEmber')) {
          const k: Record<string, number> = { StudyFlame: 0.55, StudyHalo: 0.4, StudyEmber: 0.6 };
          std.emissiveIntensity = Math.max(0.05, (std.emissiveIntensity ?? 1) * (k[name] ?? 0.6));
        } else if (theme === 'cabin') {
          const k: Record<string, number> = { CabinGlowWarm: 0.46, CabinGlowTeal: 0.72, CabinLanternGlass: 0.2, CabinMoon: 0.82 };
          const f = k[name];
          if (f !== undefined) {
            std.emissiveIntensity = Math.max(0.05, (std.emissiveIntensity ?? 1) * f);
            if (name === 'CabinLanternGlass' && std.transparent) std.opacity = Math.min(std.opacity, 0.28);
          }
        }
      }
    });
  }

  // -------------------------------------------------------------------------
  // 房间构建：静态合批 + 热点枢轴 + 光环
  // -------------------------------------------------------------------------

  private buildRoom(theme: ThemeId): RoomRuntime {
    const room = this.assets.rooms[theme].scene.clone(true);
    room.name = `EscapeRoom:${theme}`;
    room.visible = false;
    room.updateMatrixWorld(true);
    this.stage.scene.add(room);

    const staticRoot = new Group();
    staticRoot.name = 'StaticRoot';
    staticRoot.matrixAutoUpdate = false;
    room.add(staticRoot);
    room.updateMatrixWorld(true);

    const hsByHotspot = new Map<string, HotspotPart[]>();
    const staticMeshes: Mesh[] = [];
    room.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || !m.geometry || !m.material) return;
      const match = ID_RE.exec(m.name || '');
      if (match) {
        const id = match[1]!;
        const part = match[2]!;
        const arr = hsByHotspot.get(id) ?? [];
        arr.push({ mesh: m, part });
        hsByHotspot.set(id, arr);
      } else {
        staticMeshes.push(m);
      }
    });

    const tmp = new Box3();
    const hotspots = new Map<string, HotspotVisual>();
    let doorPivot: Group | null = null;
    let doorHolderSeen = false;
    let idx = 0;

    const sortedIds = [...hsByHotspot.keys()].sort((a, b) => a.localeCompare(b));
    for (const id of sortedIds) {
      const parts = hsByHotspot.get(id)!;
      const box = new Box3();
      for (const p of parts) box.union(tmp.setFromObject(p.mesh));
      const center = box.getCenter(new Vector3());
      const size = box.getSize(new Vector3());
      const radius = Math.max(0.05, Math.min(0.22, Math.max(size.x, size.y, size.z) * 0.24));

      const ring = this.makeRing(theme, radius);
      ring.position.copy(room.worldToLocal(center.clone()));
      room.add(ring);

      if (id === 'door') {
        const leafParts = parts.filter((p) => p.part.startsWith('leaf'));
        const fxParts = parts.filter((p) => !p.part.startsWith('leaf'));
        const pivot = new Group();
        pivot.name = 'Pivot_HS_door';
        room.add(pivot);
        if (leafParts.length > 0) {
          const leafBox = new Box3();
          for (const p of leafParts) leafBox.union(tmp.setFromObject(p.mesh));
          const lc = leafBox.getCenter(new Vector3());
          const hinge = new Vector3(leafBox.min.x + 0.015, lc.y, lc.z);
          pivot.position.copy(room.worldToLocal(hinge));
          room.updateMatrixWorld(true);
          for (const p of leafParts) pivot.attach(p.mesh);
          doorPivot = pivot;
        }
        if (fxParts.length > 0 && !doorHolderSeen) {
          doorHolderSeen = true;
          const holder = new Group();
          holder.name = 'Pivot_HS_door_fx';
          room.add(holder);
          room.updateMatrixWorld(true);
          for (const p of fxParts) holder.attach(p.mesh);
        }
        hotspots.set(id, {
          id,
          center,
          radius,
          pivot,
          parts,
          takeMeshes: [],
          ring,
          ringMat: ring.material as MeshBasicMaterial,
          dot: ring.userData.dot as Mesh,
          dotMat: (ring.userData.dot as Mesh).material as MeshBasicMaterial,
          idx: idx++,
        });
        continue;
      }

      const pivot = new Group();
      pivot.name = `Pivot_HS_${id}`;
      room.add(pivot);
      pivot.position.copy(room.worldToLocal(center.clone()));
      room.updateMatrixWorld(true);
      for (const p of parts) pivot.attach(p.mesh);

      const takeMeshes: Mesh[] = [];
      if (PICKUP_IDS.has(id)) {
        for (const p of parts) {
          if (p.part.includes('take') || p.part.includes('land_') || p.part === 'glow' || p.part === 'band' || p.part === 'meridian') takeMeshes.push(p.mesh);
        }
      }
      hotspots.set(id, {
        id,
        center,
        radius,
        pivot,
        parts,
        takeMeshes,
        ring,
        ringMat: ring.material as MeshBasicMaterial,
        dot: ring.userData.dot as Mesh,
        dotMat: (ring.userData.dot as Mesh).material as MeshBasicMaterial,
        idx: idx++,
      });
    }

    // 静态网格移入 staticRoot 后按材质合批（HS 网格已在枢轴里，不参与）
    room.updateMatrixWorld(true);
    for (const m of staticMeshes) {
      if (m.parent && this.isDescendant(m, room)) staticRoot.attach(m);
    }
    staticRoot.updateMatrixWorld(true);
    const staticBefore = this.countMeshes(staticRoot);
    const mergedStatic = mergeStaticByMaterial(staticRoot, []);

    const rt: RoomRuntime = {
      theme,
      root: room,
      staticRoot,
      hotspots,
      doorPivot,
      drawer: null,
      reactorRings: [],
      reactorCore: null,
      lanternSwing: null,
      mergedStatic,
      staticBefore,
      hotspotCount: hotspots.size,
    };
    const drawerVis = hotspots.get('drawer');
    if (drawerVis) rt.drawer = { pivot: drawerVis.pivot, baseZ: drawerVis.pivot.position.z };
    room.traverse((o) => {
      if (o.name === 'Anim_ReactorRingA' || o.name === 'Anim_ReactorRingB') rt.reactorRings.push(o);
      if (o.name === 'Anim_ReactorCore') rt.reactorCore = o;
    });
    const lantern = hotspots.get('lantern');
    if (lantern) rt.lanternSwing = lantern.pivot;
    return rt;
  }

  private isDescendant(node: Object3D, ancestor: Object3D): boolean {
    let cur: Object3D | null = node.parent;
    while (cur) {
      if (cur === ancestor) return true;
      cur = cur.parent;
    }
    return false;
  }

  private countMeshes(root: Object3D): number {
    let n = 0;
    root.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh && m.geometry && m.material) n += 1;
    });
    return n;
  }

  private makeRing(theme: ThemeId, radius: number): Mesh {
    const look = this.looks[theme];
    const r = clamp(radius, 0.075, 0.2);
    const ringGeo: BufferGeometry = new TorusGeometry(r, Math.max(0.008, r * 0.14), 10, 40);
    const ringMat = new MeshBasicMaterial({
      color: look.ringReady,
      transparent: true,
      opacity: 0.9,
      blending: AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const ring = new Mesh(ringGeo, ringMat);
    ring.name = 'HotspotRing';
    ring.renderOrder = 30;
    ring.frustumCulled = false;
    const dotGeo = new CircleGeometry(r * 0.26, 20);
    const dotMat = new MeshBasicMaterial({
      color: look.ringReady,
      transparent: true,
      opacity: 0.95,
      blending: AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      side: DoubleSide,
    });
    const dot = new Mesh(dotGeo, dotMat);
    dot.name = 'HotspotDot';
    dot.renderOrder = 31;
    dot.frustumCulled = false;
    ring.add(dot);
    ring.userData.dot = dot;
    return ring;
  }

  // -------------------------------------------------------------------------
  // 主题切换 / 灯光 / 天穹
  // -------------------------------------------------------------------------

  private showRoom(theme: ThemeId): void {
    this.theme = theme;
    for (const [t, rt] of this.rooms) rt.root.visible = t === theme;
  }

  private applyLook(theme: ThemeId): void {
    const look = this.looks[theme];
    this.stage.setAtmosphere({
      background: look.bg,
      fogColor: look.fog,
      fogDensity: look.fogDensity,
      exposure: look.exposure,
      environmentIntensity: look.envIntensity,
      hemi: { sky: look.hemiSky, ground: look.hemiGround, intensity: look.hemiIntensity },
      key: { color: look.key, intensity: look.keyIntensity, position: look.keyPos },
      rim: { color: look.rim, intensity: look.rimIntensity, position: look.rimPos },
      bloom: { strength: look.bloomStrength, radius: look.bloomRadius, threshold: look.bloomThreshold },
    });
    this.sky.setColors(look.sky);
    const rt = this.rooms.get(theme);
    const center = (id: string, fallback: [number, number, number]): Vector3 => rt?.hotspots.get(id)?.center ?? new Vector3(...fallback);
    if (theme === 'study') {
      const candles = ['candle-a', 'candle-b', 'candle-c'].map((id) => center(id, [-0.6, 1.2, -0.6]));
      const avg = candles.reduce((acc, p) => acc.add(p), new Vector3()).multiplyScalar(1 / Math.max(1, candles.length));
      this.extraA.position.set(avg.x, avg.y + 0.25, avg.z + 0.15);
      this.extraA.color.set(0xffb45a);
      this.extraA.intensity = 4.2;
      this.extraA.distance = 5.2;
      const desk = center('safe', [-0.85, 1.1, -0.5]);
      this.extraB.position.set(desk.x + 0.4, desk.y + 0.5, desk.z + 0.4);
      this.extraB.color.set(0xffd9a0);
      this.extraB.intensity = 1.6;
      this.extraB.distance = 3.6;
    } else if (theme === 'lab') {
      const reactor = center('reactor', [0, 1.6, -2.9]);
      this.extraA.position.set(reactor.x, reactor.y, reactor.z + 0.9);
      this.extraA.color.set(0x43e6ff);
      this.extraA.intensity = 2.0;
      this.extraA.distance = 5.2;
      const consolePos = center('console', [1.6, 1.2, -0.3]);
      this.extraB.position.set(consolePos.x - 0.3, consolePos.y + 0.5, consolePos.z + 0.4);
      this.extraB.color.set(0xff5fd0);
      this.extraB.intensity = 0.8;
      this.extraB.distance = 3.6;
    } else {
      const lantern = center('lantern', [0, 2.1, -0.3]);
      this.extraA.position.set(lantern.x, lantern.y - 0.15, lantern.z + 0.25);
      this.extraA.color.set(0xffb45a);
      this.extraA.intensity = 2.1;
      this.extraA.distance = 5.2;
      const radio = center('radio', [0.4, 1.2, 0.1]);
      this.extraB.position.set(radio.x, radio.y + 0.4, radio.z + 0.3);
      this.extraB.color.set(0x43e6ff);
      this.extraB.intensity = 0;
      this.extraB.distance = 3.4;
    }
  }

  setTheme(theme: ThemeId): void {
    if (this.theme === theme) return;
    this.showRoom(theme);
    this.applyLook(theme);
    this.resetTransient();
  }

  private resetTransient(): void {
    this.doorOpen = 0;
    this.drawerOpen = 0;
    this.lastSwitches = 0;
    const rt = this.rooms.get(this.theme);
    if (rt) {
      if (rt.doorPivot) rt.doorPivot.rotation.set(0, 0, 0);
      if (rt.drawer) rt.drawer.pivot.position.z = rt.drawer.baseZ;
      for (const hv of rt.hotspots.values()) {
        hv.pivot.userData.anim = 0;
        hv.pivot.rotation.set(0, 0, 0);
        for (const tm of hv.takeMeshes) tm.visible = true;
      }
    }
  }

  setViewport(w: number, h: number, menuMode: boolean): void {
    this.viewW = Math.max(1, w);
    this.viewH = Math.max(1, h);
    this.menuMode = menuMode;
    this.applyCamera();
  }

  setMenuMode(menu: boolean): void {
    this.menuMode = menu;
    if (menu) this.resetTransient();
  }

  /** 环视输入：yaw ∈ [-0.4, 0.4]（右为正），pitch ∈ [-0.22, 0.22]（上为正） */
  setLook(yaw: number, pitch: number): void {
    this.lookYaw = clamp(yaw, -LOOK_LIMIT_YAW, LOOK_LIMIT_YAW);
    this.lookPitch = clamp(pitch, -LOOK_LIMIT_PITCH, LOOK_LIMIT_PITCH);
    this.applyCamera();
  }

  getLook(): { yaw: number; pitch: number } {
    return { yaw: this.lookYaw, pitch: this.lookPitch };
  }

  resetLook(): void {
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.applyCamera();
  }

  private applyCamera(): void {
    const cam = this.stage.camera;
    const aspect = this.viewW / Math.max(1, this.viewH);
    const fov = aspect < 0.8 ? 86 : aspect < 1.15 ? 74 : 60;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.position.set(CAM_POS[0], CAM_POS[1], CAM_POS[2]);
    let yaw = this.lookYaw;
    let pitch = this.lookPitch;
    if (this.menuMode) {
      yaw = Math.sin(this.time * 0.21) * 0.17;
      pitch = Math.sin(this.time * 0.16) * 0.025;
      cam.position.z = CAM_POS[2] + Math.sin(this.time * 0.13) * 0.1;
    }
    const cp = Math.cos(pitch);
    cam.lookAt(cam.position.x + Math.sin(yaw) * cp * 4, cam.position.y + Math.sin(pitch) * 4, cam.position.z - Math.cos(yaw) * cp * 4);
    cam.updateMatrixWorld(true);
  }

  // -------------------------------------------------------------------------
  // 每帧同步
  // -------------------------------------------------------------------------

  sync(state: EscapeState | null, dtSec: number, opts: SyncOptions): void {
    if (this.disposed) return;
    const dt = clamp(dtSec, 0, 0.1);
    this.time += dt;
    const theme = state && state.phase !== 'menu' ? state.theme : this.theme;
    if (theme !== this.theme) {
      this.showRoom(theme);
      this.applyLook(theme);
      this.resetTransient();
    }
    this.menuMode = !!opts.menu || !state || state.phase === 'menu';
    this.applyCamera();

    const rt = this.rooms.get(this.theme);
    const look = this.looks[this.theme];
    const playing = !!state && state.phase === 'playing' && !this.menuMode;
    if (rt) {
      // --- 机关枢轴 / 抽屉 / 拾取显隐 ---
      let solvedCount = 0;
      for (const [id, hv] of rt.hotspots) {
        if (id.startsWith('candle-') || id.startsWith('breaker-') || id.startsWith('valve-')) {
          const target = state && (state.switchSolved || state.solvedSwitches.includes(id)) ? 1 : 0;
          const cur = (hv.pivot.userData.anim as number | undefined) ?? 0;
          const next = damp(cur, target, 9, dt);
          hv.pivot.userData.anim = next;
          if (id.startsWith('candle-')) hv.pivot.rotation.z = -0.3 * next;
          else if (id.startsWith('breaker-')) hv.pivot.rotation.x = -0.58 * next;
          else hv.pivot.rotation.z = 1.25 * next;
          if (next > 0.05) solvedCount += 1;
        }
        if (rt.drawer && id === 'drawer') {
          const used = !!(state && state.used.includes('drawer'));
          this.drawerOpen = damp(this.drawerOpen, used ? 1 : 0, 8, dt);
          rt.drawer.pivot.position.z = rt.drawer.baseZ + 0.26 * this.drawerOpen;
        }
        if (hv.takeMeshes.length > 0) {
          const taken = !!(state && state.collected.includes(id));
          for (const tm of hv.takeMeshes) tm.visible = !taken;
        }
      }
      this.lastSwitches = solvedCount;

      // --- 门扇 ---
      const escaped = !!state && state.phase === 'escaped';
      this.doorOpen = damp(this.doorOpen, escaped ? 1 : 0, escaped ? 3.2 : 8, dt);
      if (rt.doorPivot) {
        const e = this.doorOpen;
        rt.doorPivot.rotation.y = 1.22 * (e * e * (3 - 2 * e));
      }

      // --- 主题待机动画 ---
      if (rt.reactorRings.length > 0) {
        const spin = opts.reducedMotion ? 0.15 : 0.55;
        for (let i = 0; i < rt.reactorRings.length; i += 1) {
          rt.reactorRings[i]!.rotation.z += dt * spin * (i === 0 ? 1 : -0.7);
        }
      }
      if (rt.lanternSwing) {
        rt.lanternSwing.rotation.z = opts.reducedMotion ? 0 : Math.sin(this.time * 1.15) * 0.04;
      }

      // --- 热点光环 ---
      let ringsVisible = 0;
      let inView = 0;
      const t = this.time;
      for (const hv of rt.hotspots.values()) {
        let visible = playing;
        let ready = false;
        if (state && playing) {
          const done = hotspotDone(state, hv.id) || state.solvedSwitches.includes(hv.id);
          ready = hotspotReady(state, hv.id);
          if (done) visible = false;
          if (!ready && (opts.clueMode === 'minimal' || opts.clueMode === 'subtle')) visible = false;
        } else {
          visible = false;
        }
        hv.ring.visible = visible;
        if (!visible) continue;
        ringsVisible += 1;
        const speed = ready ? 4.2 : 2.4;
        const pulse = 0.5 + 0.5 * Math.sin(t * speed + hv.idx * 1.7);
        const base = ready ? 1 : opts.clueMode === 'minimal' ? 0.8 : 0.58;
        const s = 1 + (opts.reducedMotion ? 0 : 0.12 * Math.sin(t * speed + hv.idx * 1.3));
        hv.ring.scale.setScalar(s);
        const col = ready ? look.ringReady : look.ringIdle;
        hv.ringMat.color.setHex(col);
        hv.dotMat.color.setHex(col);
        hv.ringMat.opacity = base * (0.55 + 0.45 * pulse);
        hv.dotMat.opacity = Math.min(1, base * (0.65 + 0.35 * pulse));
        hv.ring.quaternion.copy(this.stage.camera.quaternion);
        const p = this.stage.projectToView(hv.center.x, hv.center.y, hv.center.z);
        if (p.visible && p.x >= 0 && p.x <= this.viewW && p.y >= 0 && p.y <= this.viewH) inView += 1;
      }
      this.lastRings = ringsVisible;
      this.lastInView = inView;
    }

    // --- 点光闪烁 / 状态驱动 ---
    if (this.theme === 'study') {
      const fl = opts.reducedMotion ? 1 : 0.86 + 0.09 * Math.sin(this.time * 6.3) + 0.05 * Math.sin(this.time * 11.7);
      this.extraA.intensity = 8 * fl;
      this.extraB.intensity = 2.2 * (0.92 + 0.08 * Math.sin(this.time * 2.1));
    } else if (this.theme === 'lab') {
      const beat = opts.reducedMotion ? 1 : 0.82 + 0.18 * Math.sin(this.time * 2.6);
      this.extraA.intensity = 10 * beat;
      this.extraB.intensity = 3.4 * (0.9 + 0.1 * Math.sin(this.time * 3.4 + 1));
      if (rt?.reactorCore) {
        const s = 1 + (opts.reducedMotion ? 0 : 0.035 * Math.sin(this.time * 2.6));
        rt.reactorCore.scale.setScalar(s);
      }
    } else {
      const flick = opts.reducedMotion ? 1 : 0.88 + 0.08 * Math.sin(this.time * 5.2) + 0.04 * Math.sin(this.time * 9.1);
      this.extraA.intensity = 8.5 * flick;
      const signalOn = !!(state && state.used.includes('radio'));
      this.extraB.intensity = damp(this.extraB.intensity, signalOn ? 4.6 : 0, 4, dt);
    }

    // --- 环境尘埃 ---
    this.dustAcc += dt;
    const ambient = !opts.reducedMotion && this.stage.qualityPreset.key !== 'smooth';
    if (ambient && this.dustAcc >= 0.2) {
      this.dustAcc = 0;
      this.dustSeed = (Math.imul(this.dustSeed, 1664525) + 1013904223) >>> 0;
      const r1 = (this.dustSeed & 0xffff) / 0xffff;
      this.dustSeed = (Math.imul(this.dustSeed, 1664525) + 1013904223) >>> 0;
      const r2 = (this.dustSeed & 0xffff) / 0xffff;
      this.dustSeed = (Math.imul(this.dustSeed, 1664525) + 1013904223) >>> 0;
      const r3 = (this.dustSeed & 0xffff) / 0xffff;
      const pos: [number, number, number] = [(r1 - 0.5) * 4.8, 0.5 + r2 * 2.4, -2.4 + r3 * 4.6];
      this.fx.emit({ position: pos, count: 1, color: look.accentFx, speed: 0.1, spread: 0.9, lifeMs: 4200, gravity: -0.08, size: 0.05 });
    }
    if (dt > 0) this.fx.update(dt * 1000);
  }

  // -------------------------------------------------------------------------
  // 事件 → 粒子
  // -------------------------------------------------------------------------

  onEvent(ev: EscapeEvent): void {
    if (this.disposed) return;
    const rt = this.rooms.get(this.theme);
    const look = this.looks[this.theme];
    const center = (id: string): [number, number, number] => {
      const c = rt?.hotspots.get(id)?.center;
      return c ? [c.x, c.y, c.z] : [0, 1.4, -2.4];
    };
    const burst = (pos: [number, number, number], color: number, count: number, speed: number, lifeMs: number, gravity = -1.4): void => {
      this.fx.emit({ position: pos, count, color, speed, spread: 0.85, lifeMs, gravity, size: 0.05 });
    };
    const evId = (ev as { hotspotId?: string }).hotspotId;
    switch (ev.type) {
      case 'clue':
        if (evId) burst(center(evId), look.ringReady, 26, 1.25, 850, -0.9);
        break;
      case 'item-picked':
        if (evId) burst(center(evId), 0xffd27a, 24, 1.5, 750, -1.6);
        break;
      case 'item-used':
        if (evId) burst(center(evId), look.accentFx, 30, 1.6, 800, -1.0);
        break;
      case 'switch':
        if (evId) burst(center(evId), look.accentFx, 14, 1.1, 600, -1.0);
        break;
      case 'switch-wrong':
        if (evId) burst(center(evId), 0xff5a5a, 18, 1.3, 620, -1.4);
        break;
      case 'switch-solved':
        if (evId) burst(center(evId), look.ringReady, 54, 2.2, 1100, -0.8);
        break;
      case 'dial-open':
        if (evId) burst(center(evId), look.ringReady, 30, 1.6, 900, -0.8);
        break;
      case 'code-ok':
        if (evId) burst(center(evId), look.ringReady, 62, 2.3, 1200, -0.7);
        break;
      case 'door-locked':
        if (evId) burst(center(evId), 0xff8a6a, 10, 0.8, 500, -1.6);
        break;
      case 'room-cleared':
      case 'escaped': {
        const door = center('door');
        burst([door[0], Math.min(2.4, door[1]), door[2] + 0.3], 0xffd994, 110, 2.7, 1600, -0.4);
        burst([door[0], Math.min(2.2, door[1]), door[2] + 0.5], 0xfff3d6, 40, 1.2, 1800, 0.2);
        break;
      }
      case 'hint':
        if (evId) burst(center(evId), look.ringIdle, 12, 0.9, 900, -0.4);
        break;
      default:
        break;
    }
  }

  // -------------------------------------------------------------------------
  // 质量 / 投影 / 拾取 / 报告
  // -------------------------------------------------------------------------

  onQualityChanged(): void {
    const key = this.stage.qualityPreset.key;
    const max = key === 'ultra' ? 360 : key === 'high' ? 200 : 96;
    this.fx.setMaxParticles(max);
  }

  projectHotspot(id: string): { x: number; y: number; visible: boolean } {
    const rt = this.rooms.get(this.theme);
    const hv = rt?.hotspots.get(id);
    if (!hv) return { x: -1, y: -1, visible: false };
    const p = this.stage.projectToView(hv.center.x, hv.center.y, hv.center.z);
    const vis = p.visible && p.x >= 0 && p.x <= this.viewW && p.y >= 0 && p.y <= this.viewH;
    return { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, visible: vis };
  }

  hotspotScreens(): { id: string; x: number; y: number; visible: boolean }[] {
    const rt = this.rooms.get(this.theme);
    if (!rt) return [];
    const out: { id: string; x: number; y: number; visible: boolean }[] = [];
    for (const id of rt.hotspots.keys()) out.push({ id, ...this.projectHotspot(id) });
    return out;
  }

  /** 射线拾取：clientX/clientY 为相对 stage 视图（CSS 像素）；返回命中的热点 id。 */
  pickHotspot(x: number, y: number): string | null {
    const rt = this.rooms.get(this.theme);
    if (!rt) return null;
    const list: Mesh[] = [];
    for (const hv of rt.hotspots.values()) {
      for (const p of hv.parts) {
        let hidden = false;
        let cur: Object3D | null = p.mesh;
        while (cur) {
          if (!cur.visible) {
            hidden = true;
            break;
          }
          cur = cur.parent;
        }
        if (!hidden) list.push(p.mesh);
      }
    }
    if (list.length === 0) return null;
    const cam = this.stage.camera;
    const ndc = new Vector3((x / this.viewW) * 2 - 1, -(y / this.viewH) * 2 + 1, 0.5).unproject(cam);
    const dir = ndc.sub(cam.position).normalize();
    this.ray.near = 0.05;
    this.ray.far = 14;
    this.ray.set(cam.position, dir);
    const hits = this.ray.intersectObjects(list, false);
    if (hits.length === 0) return null;
    let cur: Object3D | null = hits[0]!.object;
    while (cur) {
      const m = ID_RE.exec(cur.name || '');
      if (m) return m[1]!;
      cur = cur.parent;
    }
    return null;
  }

  frameReport(): FrameReport {
    const width = this.viewW;
    const height = this.viewH;
    const box = this.stage.box;
    const safe = { x: box.x, y: box.y, width: box.width, height: box.height };
    const pts: [number, number, number][] = [
      [-2.6, 0.15, -3.0],
      [2.6, 0.15, -3.0],
      [-2.6, 3.25, -3.0],
      [2.6, 3.25, -3.0],
      [-2.6, 0.15, 0.6],
      [2.6, 0.15, 0.6],
    ];
    const wasMenu = this.menuMode;
    // 主菜单呼吸镜头只做装饰轻摆；取景体检按静止机位计算，避免呼吸相位影响报告
    if (wasMenu) {
      this.menuMode = false;
      this.applyCamera();
    }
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
    if (wasMenu) {
      this.menuMode = true;
      this.applyCamera();
    }
    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const ok =
      Number.isFinite(minX) &&
      minX <= halfW * 0.95 &&
      maxX >= width - halfW * 0.95 &&
      minY <= halfH * 0.95 &&
      maxY >= height - halfH * 0.95 &&
      centerX > width * 0.3 &&
      centerX < width * 0.7 &&
      centerY > height * 0.25 &&
      centerY < height * 0.8;
    return { ok, safe, box: { minX, minY, maxX, maxY }, viewport: { width, height } };
  }

  info(): SceneInfo {
    return {
      theme: this.theme,
      qualityKey: this.stage.qualityPreset.key,
      menuMode: this.menuMode,
      hotspots: this.rooms.get(this.theme)?.hotspotCount ?? 0,
      ringsVisible: this.lastRings,
      hotspotsInView: this.lastInView,
      doorOpen: Math.round(this.doorOpen * 1000) / 1000,
      switches: this.lastSwitches,
      drawerOpen: Math.round(this.drawerOpen * 1000) / 1000,
      mergedStatic: this.rooms.get(this.theme)?.mergedStatic ?? 0,
      staticBefore: this.rooms.get(this.theme)?.staticBefore ?? 0,
      texturesBound: [...this.boundTextures],
      particles: this.fx.activeCount,
      lights: true,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.fx.dispose();
    this.sky.dispose();
    this.stage.scene.remove(this.extraA, this.extraB);
    for (const t of this.texCache.values()) t.dispose();
    this.texCache.clear();
    const ringGeos = new Set<BufferGeometry>();
    const ringMats = new Set<Material>();
    for (const rt of this.rooms.values()) {
      for (const hv of rt.hotspots.values()) {
        ringGeos.add(hv.ring.geometry);
        ringMats.add(hv.ringMat);
        ringMats.add(hv.dotMat);
        ringGeos.add(hv.dot.geometry);
      }
      this.stage.scene.remove(rt.root);
    }
    for (const g of ringGeos) g.dispose();
    for (const m of ringMats) m.dispose();
    this.rooms.clear();
  }
}

// 静态合批：把静态 GLB 节点按材质合并为单 Mesh（保留原材质实例与外观），把每间房 300+ 个静态 Mesh 压到 ~20 次 draw call。
// 热点网格（HS_ 前缀）已被移入各自枢轴，不在 staticRoot 中，因此不会被合批。
function mergeStaticByMaterial(root: Object3D, skipPrefixes: readonly string[]): number {
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const meshes: Mesh[] = [];
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || !m.geometry || !m.material || Array.isArray(m.material)) return;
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

  // 合并（需要 uv 缺失兜底时用 three 的 Float32BufferAttribute）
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
  // 静态合批结果相对 staticRoot 原点，平移回原世界坐标（staticRoot 在房间原点，无需变换）
  return meshes.length - merged.length;
}