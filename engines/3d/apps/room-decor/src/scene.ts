// room-decor 3D 场景：房间壳（壁纸 / 地板贴图 + 法线）、37 件家具 GLB（Palette 换色 / Glow 昼夜自发光 / Art 油画贴图 / 灯具点光源）、
// 昼夜双氛围（窗光 + 尘埃 + 夜晚 Bloom）、OrbitCam 轨道相机（拖拽惯性 / 捏合缩放 / 自适应取景）、射线拾取、待放置幽灵与槽位网格、选中光圈、拍照。
// 直接挂在共享渲染底座 @games3d/render 的 Stage3D 上（ACES + GTAO + Bloom + TiltShift + SMAA）。

import {
  AdditiveBlending,
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFSoftShadowMap,
  Plane,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  Raycaster,
  RingGeometry,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  type Intersection,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';
import type { LoadedGlb, Stage3D } from '@games3d/render';
import {
  FLOORINGS,
  PAINTING_TEXTURE,
  ROOM_ITEM_MAP,
  WALLPAPERS,
  footprintOf,
  type ItemDef,
  type RoomState,
  type TimeOfDay,
} from '@games3d/kernel-room-decor';
import {
  FLOOR_TEXTURES,
  SHELL_ID,
  WALLPAPER_TEXTURES,
  artTextureUrl,
  assetUrl,
  modelUrl,
  type QualitySetting,
} from './options.js';

export interface PickResult {
  uid: number | null;
  floor: { x: number; z: number } | null;
  wall: { x: number; tier: number } | null;
}
export interface GhostState {
  itemId: string;
  rot: number;
  color: number;
}
export interface LayoutReport {
  vw: number;
  vh: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  fits: boolean;
  clipped: string[];
}
export interface SceneStats {
  stats: Record<string, unknown>;
  calls: number;
  triangles: number;
  textures: number;
  geometries: number;
  postfx: boolean;
  quality: string;
  dpr: number;
  dayMix: number;
  items: number;
  lights: number;
  ghost: string | null;
  selected: number | null;
  cam: { az: number; el: number; dist: number; zoom: number; fov: number };
}

const WALL_Z = -2.5;
const WALL_TIER_Y = [1.45, 2.25] as const;
const WALL_MOUNT_Z = -2.5 + 0.085;
const WALL_PICK_Z = -2.5;
const ROOM_MIN_X = -3;
const ROOM_MIN_Z = -2.5;
const GRID_W = 6;
const GRID_D = 5;
/** 房间可见包围盒 8 角点（含近端地面与墙角）——取景二分与 fit 门禁共用 */
const ROOM_BBOX_CORNERS: readonly [number, number, number][] = [
  [-3.2, 0, 2.7],
  [3.2, 0, 2.7],
  [3.2, 3.05, -2.65],
  [-3.2, 3.05, -2.65],
  [-3.2, 0, -2.65],
  [3.2, 0, -2.65],
  [-3.2, 3.05, 2.7],
  [3.2, 3.05, 2.7],
];
const tmpV = new Vector3();

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}
function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

interface ItemVisual {
  uid: number;
  itemId: string;
  def: ItemDef;
  root: Group;
  box: Box3;
  bornAt: number;
  spin: { from: number; to: number; at: number };
  wash: { from: Color; to: Color; at: number } | null;
}

export class RoomScene {
  readonly stage: Stage3D;
  readonly camera: PerspectiveCamera;
  private readonly renderer: WebGLRenderer;
  private readonly loader = new TextureLoader();
  private readonly assets: Map<string, LoadedGlb>;
  private readonly textures = new Map<string, Texture>();
  private readonly disposables: { dispose(): void }[] = [];

  private readonly shell = new Group();
  private readonly itemLayer = new Group();
  private readonly fxLayer = new Group();
  private readonly visuals = new Map<number, ItemVisual>();
  private readonly itemMatCache = new Map<string, MeshStandardMaterial | MeshBasicMaterial>();
  private readonly glowMats: MeshStandardMaterial[] = [];
  private readonly lampByUid = new Map<number, { light: PointLight; def: ItemDef }>();

  // 房间壳动态材质
  private wallBackMat: MeshStandardMaterial | null = null;
  private wallLeftMat: MeshStandardMaterial | null = null;
  private floorMat: MeshStandardMaterial | null = null;
  private glassMat: MeshBasicMaterial | null = null;
  private haloMat: MeshBasicMaterial | null = null;
  private backdropMat: MeshStandardMaterial | null = null;
  private wallTexCache = new Map<string, { map: Texture; normal: Texture }>();

  // 光照混合
  private dayMix = 1;
  private dayTarget = 1;
  private wallpaper = 0;
  private flooring = 0;
  private time: TimeOfDay = 'day';
  private lampGlowScale = 1;

  // 待放置幽灵 / 槽位网格 / 选中
  private ghostRoot: Group | null = null;
  private ghostKey = '';
  private ghostCell: { kind: 'floor'; x: number; z: number } | { kind: 'wall'; x: number; tier: number } | null = null;
  private ghostValid = false;
  private readonly slotLines: Group;
  private readonly ghostMarker: Mesh;
  private readonly ghostMarkerMat: MeshBasicMaterial;
  private readonly selectRing: Mesh;
  private readonly selectRingMat: MeshBasicMaterial;
  private readonly selectEdges: LineSegments;
  private selectedUid: number | null = null;

  // 尘埃
  private dust: Points | null = null;
  private dustBase: Float32Array | null = null;
  private dustMat: PointsMaterial | null = null;

  // 相机（OrbitCam）
  private camAz = -0.16;
  private camEl = 0.62;
  private camDist = 10;
  private camZoom = 1;
  private tAz = -0.16;
  private tEl = 0.62;
  private tZoom = 1;
  private velAz = 0;
  private velEl = 0;
  private dragging = false;
  private interactMode: 'menu' | 'play' = 'menu';
  private readonly target = new Vector3(0, 1.1, 0.2);
  private readonly tTarget = new Vector3(0, 1.1, 0.2);
  private fitDist = 10;
  private viewW = 390;
  private viewH = 844;
  private viewShift = 0.075;
  private photoTilt = false;
  private timeSec = 0;
  private reducedMotion = false;
  readonly ready: boolean;

  constructor(opts: {
    stage: Stage3D;
    assets: Map<string, LoadedGlb>;
    wallpaper: number;
    flooring: number;
    time: TimeOfDay;
    width: number;
    height: number;
    reducedMotion?: boolean;
  }) {
    this.stage = opts.stage;
    this.camera = opts.stage.camera as PerspectiveCamera;
    this.renderer = opts.stage.renderer;
    this.assets = opts.assets;
    this.reducedMotion = Boolean(opts.reducedMotion);
    this.wallpaper = clamp(opts.wallpaper, 0, WALLPAPERS.length - 1);
    this.flooring = clamp(opts.flooring, 0, FLOORINGS.length - 1);
    this.time = opts.time;
    this.dayMix = this.dayTarget = this.time === 'day' ? 1 : 0;

    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;

    this.shell.name = 'shell';
    this.itemLayer.name = 'items';
    this.fxLayer.name = 'fx';
    this.stage.scene.add(this.shell, this.itemLayer, this.fxLayer);

    this.slotLines = this.buildSlotGrid();
    this.slotLines.visible = false;
    this.fxLayer.add(this.slotLines);

    this.ghostMarkerMat = new MeshBasicMaterial({ color: 0x7fe0a0, transparent: true, opacity: 0.42, depthWrite: false, side: DoubleSide });
    this.ghostMarker = new Mesh(new PlaneGeometry(1, 1), this.ghostMarkerMat);
    this.ghostMarker.rotation.x = -Math.PI / 2;
    this.ghostMarker.position.y = 0.02;
    this.ghostMarker.visible = false;
    this.ghostMarker.renderOrder = 3;
    this.fxLayer.add(this.ghostMarker);

    this.selectRingMat = new MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
    this.selectRing = new Mesh(new RingGeometry(0.46, 0.5, 40), this.selectRingMat);
    this.selectRing.rotation.x = -Math.PI / 2;
    this.selectRing.position.y = 0.012;
    this.selectRing.visible = false;
    this.selectRing.renderOrder = 2;
    this.fxLayer.add(this.selectRing);

    const edgeGeo = new EdgesGeometry(new BoxGeometry(1, 1, 1));
    this.disposables.push(edgeGeo);
    this.selectEdges = new LineSegments(edgeGeo, new LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, depthTest: false }));
    this.selectEdges.visible = false;
    this.selectEdges.renderOrder = 4;
    this.fxLayer.add(this.selectEdges);

    this.buildShell();
    this.buildBackdrop();
    this.buildDust();

    // 相机初始
    this.viewW = opts.width;
    this.viewH = opts.height;
    const port = this.viewH >= this.viewW;
    this.camAz = this.tAz = port ? -0.1 : -0.2;
    this.camEl = this.tEl = port ? 0.7 : 0.44;
    this.camDist = this.fitDist = this.computeFitDist();
    this.applyCamera(1);
    this.applyAtmosphere(1);
    this.ready = true;
  }

  // -------------------------------------------------------------------------
  // 贴图 & 房间壳
  // -------------------------------------------------------------------------

  private loadTexture(url: string, srgb: boolean, repeatX = 1, repeatY = 1, anisotropy = 4): Texture {
    const key = `${url}|${repeatX.toFixed(2)}x${repeatY.toFixed(2)}|${srgb ? 's' : 'n'}`;
    const hit = this.textures.get(key);
    if (hit) return hit;
    const baseKey = `${url}|${srgb ? 's' : 'n'}`;
    let tex = this.textures.get(baseKey);
    if (!tex) {
      tex = this.loader.load(assetUrl(url));
      tex.colorSpace = srgb ? SRGBColorSpace : '';
      tex.wrapS = tex.wrapT = 1000; // RepeatWrapping
      tex.anisotropy = anisotropy;
      tex.needsUpdate = true;
      this.textures.set(baseKey, tex);
      this.disposables.push(tex);
    }
    if (repeatX === 1 && repeatY === 1) return tex;
    const clone = tex.clone();
    clone.wrapS = clone.wrapT = tex.wrapS;
    clone.repeat.set(repeatX, repeatY);
    clone.needsUpdate = true;
    this.textures.set(key, clone);
    this.disposables.push(clone);
    return clone;
  }

  private getAniso(): number {
    try {
      return Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    } catch {
      return 4;
    }
  }

  private makeWallTextures(index: number, repeatX: number, repeatY: number): { map: Texture; normal: Texture } {
    const w = WALLPAPER_TEXTURES[clamp(index, 0, WALLPAPER_TEXTURES.length - 1)]!;
    const a = this.getAniso();
    return {
      map: this.loadTexture(w.base, true, repeatX, repeatY, a),
      normal: this.loadTexture(w.normal, false, repeatX, repeatY, a),
    };
  }

  private buildShell(): void {
    const glb = this.assets.get(SHELL_ID);
    if (!glb) throw new Error('room-shell GLB missing');
    const root = glb.scene.clone(true);
    root.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const m = (Array.isArray(obj.material) ? obj.material[0] : obj.material) as MeshStandardMaterial;
      const name = m?.name ?? '';
      if (name === 'RoomFloor') {
        obj.material = this.floorMat = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.58, metalness: 0.02, envMapIntensity: 0.4 });
      } else if (name === 'RoomBackWall') {
        obj.material = this.wallBackMat = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0, envMapIntensity: 0.28 });
      } else if (name === 'RoomLeftWall') {
        obj.material = this.wallLeftMat = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0, envMapIntensity: 0.28 });
      } else if (name === 'WindowGlass') {
        obj.castShadow = false;
        obj.material = this.glassMat = new MeshBasicMaterial({ color: 0xfff0d0, fog: false });
      } else if (name === 'WindowHalo') {
        obj.castShadow = false;
        obj.receiveShadow = false;
        obj.material = this.haloMat = new MeshBasicMaterial({ color: 0xffe4b6, transparent: true, opacity: 0.85, fog: false, side: DoubleSide });
      } else if (name === 'Curtain') {
        obj.material = new MeshStandardMaterial({ color: 0xf4ecd9, roughness: 0.94, metalness: 0 });
      } else if (name === 'RoomTrim') {
        obj.material = new MeshStandardMaterial({ color: 0xf6efe2, roughness: 0.5, metalness: 0.02 });
      } else if (name === 'Metal') {
        obj.material = new MeshStandardMaterial({ color: 0xc9a24b, roughness: 0.28, metalness: 0.85, envMapIntensity: 1.0 });
      }
      if (obj.material instanceof MeshStandardMaterial) this.disposables.push(obj.material);
    });
    this.shell.add(root);
    this.applySurfaceTextures();
  }

  private buildBackdrop(): void {
    const geo = new PlaneGeometry(64, 48);
    this.disposables.push(geo);
    this.backdropMat = new MeshStandardMaterial({ color: 0xd8c4a6, roughness: 1, metalness: 0 });
    this.disposables.push(this.backdropMat);
    const floor = new Mesh(geo, this.backdropMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -0.225, 0.3);
    floor.receiveShadow = true;
    floor.name = 'backdrop';
    this.shell.add(floor);
  }

  private applySurfaceTextures(): void {
    if (this.wallBackMat) {
      const t = this.makeWallTextures(this.wallpaper, 3.2, 1.7);
      this.wallBackMat.map = t.map;
      this.wallBackMat.normalMap = t.normal;
      this.wallBackMat.normalScale.set(0.55, 0.55);
      this.wallBackMat.needsUpdate = true;
    }
    if (this.wallLeftMat) {
      const t = this.makeWallTextures(this.wallpaper, 2.7, 1.7);
      this.wallLeftMat.map = t.map;
      this.wallLeftMat.normalMap = t.normal;
      this.wallLeftMat.normalScale.set(0.55, 0.55);
      this.wallLeftMat.needsUpdate = true;
    }
    if (this.floorMat) {
      const f = FLOOR_TEXTURES[clamp(this.flooring, 0, FLOOR_TEXTURES.length - 1)]!;
      const a = this.getAniso();
      this.floorMat.map = this.loadTexture(f.base, true, 2.2, 2.0, a);
      this.floorMat.normalMap = this.loadTexture(f.normal, false, 2.2, 2.0, a);
      this.floorMat.normalScale.set(0.5, 0.5);
      this.floorMat.needsUpdate = true;
    }
  }

  private buildDust(): void {
    const count = 70;
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = -2.9 + Math.random() * 5.6;
      pos[i * 3 + 1] = 0.35 + Math.random() * 2.5;
      pos[i * 3 + 2] = -2.2 + Math.random() * 4.4;
      seed[i * 3] = Math.random() * Math.PI * 2;
      seed[i * 3 + 1] = 0.4 + Math.random() * 0.8;
      seed[i * 3 + 2] = Math.random() * Math.PI * 2;
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    this.dustBase = seed;
    // 圆形柔光粒子贴图（程序化 canvas）
    const cv = document.createElement('canvas');
    cv.width = cv.height = 32;
    const ctx = cv.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, 'rgba(255,240,210,1)');
      g.addColorStop(0.45, 'rgba(255,226,180,0.55)');
      g.addColorStop(1, 'rgba(255,220,170,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 32);
    }
    const sprite = new CanvasTexture(cv);
    sprite.colorSpace = SRGBColorSpace;
    this.disposables.push(sprite, geo);
    this.dustMat = new PointsMaterial({ map: sprite, size: 0.055, transparent: true, opacity: 0.5, depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true });
    this.disposables.push(this.dustMat);
    this.dust = new Points(geo, this.dustMat);
    this.dust.frustumCulled = false;
    this.dust.renderOrder = 1;
    this.fxLayer.add(this.dust);
  }

  // -------------------------------------------------------------------------
  // 家具实例
  // -------------------------------------------------------------------------

  private materialFor(itemId: string, source: MeshStandardMaterial, colorHex: string | undefined): MeshStandardMaterial | MeshBasicMaterial {
    const name = source.name ?? '';
    const key = `${itemId}|${name}|${colorHex ?? ''}`;
    const cached = this.itemMatCache.get(key);
    if (cached) return cached;
    let out: MeshStandardMaterial;
    if (name === 'Art') {
      const url = artTextureUrl(itemId);
      const map = url ? this.loadTexture(url, true, 1, 1, Math.max(4, this.getAniso())) : null;
      out = new MeshStandardMaterial({ name, map: map ?? undefined, color: 0xffffff, roughness: 0.6, metalness: 0, envMapIntensity: 0.25, emissive: new Color(0x3a2a18), emissiveIntensity: 0.18, emissiveMap: map ?? undefined });
    } else if (name === 'Glow') {
      const base = (source.color ?? new Color(0xffdca0)).clone();
      out = new MeshStandardMaterial({ name, color: base, roughness: 0.45, metalness: 0, emissive: new Color(0xffb45e), emissiveIntensity: 0.35 });
      this.glowMats.push(out);
    } else if (name === 'Palette') {
      const col = new Color(colorHex ?? '#e8d5b5');
      out = new MeshStandardMaterial({ name, color: col, roughness: 0.74, metalness: 0.02, envMapIntensity: 0.35 });
    } else if (name === 'Metal' || name === 'MetalDark') {
      out = new MeshStandardMaterial({ name, color: name === 'Metal' ? 0xd0a64c : 0x3f3a36, roughness: 0.28, metalness: 0.86, envMapIntensity: 1.05 });
    } else if (name === 'Leaf' || name === 'LeafLight') {
      out = new MeshStandardMaterial({ name, color: (source.color ?? new Color(name === 'Leaf' ? 0x5d8c55 : 0x86b06e)).clone(), roughness: 0.62, metalness: 0, envMapIntensity: 0.3 });
    } else if (name === 'MirrorGlass') {
      out = new MeshStandardMaterial({ name, color: 0xdce9f2, roughness: 0.06, metalness: 1, envMapIntensity: 1.5 });
    } else if (name === 'ScreenDark') {
      out = new MeshStandardMaterial({ name, color: 0x0f1a26, roughness: 0.18, metalness: 0.2, emissive: new Color(0x23425e), emissiveIntensity: 0.25 });
    } else if (name === 'Fabric') {
      out = new MeshStandardMaterial({ name, color: (source.color ?? new Color(0xf4ecdf)).clone(), roughness: 0.88, metalness: 0 });
    } else {
      const anyOut = source.clone();
      if (name === 'Wood' || name === 'WoodDark') anyOut.roughness = 0.58;
      if (typeof anyOut.envMapIntensity === 'number') anyOut.envMapIntensity = 0.35;
      this.itemMatCache.set(key, anyOut);
      this.disposables.push(anyOut);
      return anyOut;
    }
    this.itemMatCache.set(key, out);
    this.disposables.push(out);
    return out;
  }

  private buildItemRoot(itemId: string, color: number): Group | null {
    const def = ROOM_ITEM_MAP[itemId];
    const glb = this.assets.get(itemId);
    if (!def || !glb) return null;
    const hex = def.palette[color % def.palette.length] ?? def.palette[0];
    const root = glb.scene.clone(true);
    root.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const src = (Array.isArray(obj.material) ? obj.material[0] : obj.material) as MeshStandardMaterial;
      // 仅对每件的 Palette 用当前色（其余材质按 itemId 缓存共享）
      const useHex = src?.name === 'Palette' ? hex : undefined;
      const mat = this.materialFor(itemId, src, useHex);
      obj.material = mat;
    });
    return root;
  }

  private itemTransform(def: ItemDef, x: number, z: number, rot: number, tier?: number): { px: number; py: number; pz: number; ry: number } {
    if (def.slot === 'wall') {
      const t = def.tier ?? tier ?? 0;
      return { px: ROOM_MIN_X + x + def.w / 2, py: WALL_TIER_Y[clamp(t, 0, 1)] ?? 2.25, pz: WALL_MOUNT_Z, ry: 0 };
    }
    const fp = footprintOf(def, rot);
    return { px: ROOM_MIN_X + x + fp.w / 2, py: 0, pz: ROOM_MIN_Z + z + fp.d / 2, ry: (-rot * Math.PI) / 2 };
  }

  /** 把内核房间状态同步成 3D 实例（新增弹入 / 移动平滑 / 换色渐变 / 删除回收 / 灯光与选中态更新） */
  sync(state: RoomState): void {
    const now = performance.now();
    const seen = new Set<number>();
    for (const p of state.items) {
      seen.add(p.uid);
      const def = ROOM_ITEM_MAP[p.itemId];
      if (!def) continue;
      const tr = this.itemTransform(def, p.x, p.z, p.rot);
      const existing = this.visuals.get(p.uid);
      if (!existing) {
        const root = this.buildItemRoot(p.itemId, p.color);
        if (!root) continue;
        root.position.set(tr.px, tr.py, tr.pz);
        root.rotation.y = tr.ry;
        root.userData.uid = p.uid;
        root.userData.itemId = p.itemId;
        if (this.reducedMotion) root.scale.setScalar(1);
        else root.scale.setScalar(0.01);
        this.itemLayer.add(root);
        const box = new Box3().setFromObject(root);
        this.visuals.set(p.uid, { uid: p.uid, itemId: p.itemId, def, root, box, bornAt: now, spin: { from: tr.ry, to: tr.ry, at: 0 }, wash: null });
        if (def.light) this.ensureLamp(p.uid, def, root.position);
      } else {
        // 位置变化（移动）
        if (Math.abs(existing.root.position.x - tr.px) > 0.002 || Math.abs(existing.root.position.z - tr.pz) > 0.002 || Math.abs(existing.root.position.y - tr.py) > 0.002) {
          existing.root.position.set(tr.px, tr.py, tr.pz);
          existing.spin.from = existing.root.rotation.y;
          existing.spin.to = tr.ry;
          existing.spin.at = 0;
        } else if (Math.abs(tr.ry - existing.root.rotation.y) > 0.01 && existing.spin.to !== tr.ry) {
          existing.spin.from = existing.root.rotation.y;
          existing.spin.to = tr.ry;
          existing.spin.at = 0.0001;
        }
        // 换色
        const hex = def.palette[p.color % def.palette.length] ?? def.palette[0];
        if (existing.root.userData.colorHex !== hex) {
          existing.root.traverse((obj) => {
            if (obj instanceof Mesh) {
              const src = (Array.isArray(obj.material) ? obj.material[0] : obj.material) as MeshStandardMaterial;
              if (src?.name === 'Palette') obj.material = this.materialFor(p.itemId, src, hex);
            }
          });
          existing.root.userData.colorHex = hex;
        }
        // 灯光位置（理论上灯不移动位置除非拖动；移动时刷新）
        const lamp = this.lampByUid.get(p.uid);
        if (lamp) this.placeLamp(lamp.light, def, existing.root.position);
      }
    }
    // 删除
    for (const [uid, v] of [...this.visuals]) {
      if (seen.has(uid)) continue;
      this.itemLayer.remove(v.root);
      this.visuals.delete(uid);
      const lamp = this.lampByUid.get(uid);
      if (lamp) {
        this.fxLayer.remove(lamp.light);
        lamp.light.dispose();
        this.lampByUid.delete(uid);
      }
      if (this.selectedUid === uid) this.selectedUid = null;
    }
    // 选中态
    if (this.selectedUid && !this.visuals.has(this.selectedUid)) this.selectedUid = null;
    this.refreshSelectionVisual();
    // 墙面 / 地面贴图
    if (state.wallpaper !== this.wallpaper || state.flooring !== this.flooring) {
      this.wallpaper = state.wallpaper;
      this.flooring = state.flooring;
      this.applySurfaceTextures();
    }
    if (state.time !== this.time) this.time = state.time;
    this.dayTarget = state.time === 'day' ? 1 : 0;
  }

  private ensureLamp(uid: number, def: ItemDef, at: Vector3): void {
    if (!def.light) return;
    let entry = this.lampByUid.get(uid);
    if (!entry) {
      const light = new PointLight(new Color(def.light.color), 1, 5.2, 2);
      light.castShadow = false;
      this.fxLayer.add(light);
      entry = { light, def };
      this.lampByUid.set(uid, entry);
    }
    this.placeLamp(entry.light, def, at);
  }

  private placeLamp(light: PointLight, def: ItemDef, at: Vector3): void {
    if (!def.light) return;
    const zOff = def.slot === 'wall' ? 0.4 : 0;
    light.position.set(at.x, def.light.height, at.z + zOff);
  }

  /** 把某件家具重新着色（供 UX 即时反馈，状态还会走 sync） */
  setSelected(uid: number | null): void {
    this.selectedUid = uid !== null && this.visuals.has(uid) ? uid : null;
    this.refreshSelectionVisual();
  }

  private refreshSelectionVisual(): void {
    const v = this.selectedUid !== null ? this.visuals.get(this.selectedUid) : null;
    if (!v) {
      this.selectRing.visible = false;
      this.selectEdges.visible = false;
      return;
    }
    v.root.updateWorldMatrix(true, true);
    v.box.setFromObject(v.root);
    const size = v.box.getSize(new Vector3());
    const center = v.box.getCenter(new Vector3());
    if (v.def.slot === 'wall') {
      this.selectRing.visible = false;
    } else {
      const maxR = Math.max(size.x, size.z) * 0.56 + 0.16;
      this.selectRing.visible = true;
      this.selectRing.position.set(center.x, 0.014, center.z);
      this.selectRing.scale.set(maxR, maxR * (size.z / Math.max(0.01, size.x)) ** 0.2, 1);
    }
    this.selectEdges.visible = true;
    this.selectEdges.scale.set(size.x + 0.08, size.y + 0.08, size.z + 0.08);
    this.selectEdges.position.copy(center);
    const mat = this.selectEdges.material as LineBasicMaterial;
    mat.opacity = 0.75;
  }

  // -------------------------------------------------------------------------
  // 待放置幽灵 / 槽位网格
  // -------------------------------------------------------------------------

  setPlacing(ghost: GhostState | null): void {
    if (!ghost) {
      if (this.ghostRoot) this.ghostRoot.visible = false;
      this.ghostKey = '';
      this.ghostCell = null;
      this.ghostMarker.visible = false;
      this.slotLines.visible = false;
      return;
    }
    const key = `${ghost.itemId}|${ghost.rot}|${ghost.color}`;
    if (key !== this.ghostKey) {
      if (this.ghostRoot) this.fxLayer.remove(this.ghostRoot);
      this.ghostRoot = this.makeGhost(ghost);
      this.ghostKey = key;
      if (this.ghostRoot) this.fxLayer.add(this.ghostRoot);
    }
    this.slotLines.visible = true;
    if (this.ghostRoot) this.ghostRoot.visible = Boolean(this.ghostCell);
  }

  private makeGhost(ghost: GhostState): Group | null {
    const root = this.buildItemRoot(ghost.itemId, ghost.color);
    if (!root) return null;
    root.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      obj.castShadow = false;
      obj.receiveShadow = false;
      const src = (Array.isArray(obj.material) ? obj.material[0] : obj.material) as MeshStandardMaterial;
      const mat = src.clone() as MeshStandardMaterial;
      mat.name = `Ghost|${src.name}`;
      mat.transparent = true;
      mat.opacity = 0.58;
      mat.depthWrite = false;
      if (mat.emissive) {
        mat.emissive = new Color(0xffd9a0);
        mat.emissiveIntensity = 0.12;
      }
      obj.material = mat;
      obj.renderOrder = 5;
    });
    return root;
  }

  /** 放置预览吸附到某格；valid 控制绿/红标记与幽灵色调 */
  setPlacingCell(cell: { kind: 'floor'; x: number; z: number } | { kind: 'wall'; x: number; tier: number } | null, valid: boolean, ghost: GhostState | null): void {
    this.ghostCell = cell;
    if (!ghost || !cell) {
      if (this.ghostRoot) this.ghostRoot.visible = false;
      this.ghostMarker.visible = false;
      return;
    }
    const def = ROOM_ITEM_MAP[ghost.itemId];
    if (!def || !this.ghostRoot) return;
    const color = valid ? 0x7fe0a0 : 0xff7d6b;
    this.ghostMarkerMat.color.setHex(color);
    this.ghostRoot.visible = true;
    this.ghostRoot.traverse((obj) => {
      if (obj instanceof Mesh) {
        const m = obj.material as MeshStandardMaterial;
        if (m.name?.startsWith('Ghost|')) {
          if (m.emissive) m.emissive.setHex(valid ? 0xffd9a0 : 0xff5a48);
        }
      }
    });
    if (cell.kind === 'floor') {
      const tr = this.itemTransform(def, cell.x, cell.z, ghost.rot);
      this.ghostRoot.position.set(tr.px, 0.02, tr.pz);
      this.ghostRoot.rotation.y = tr.ry;
      const fp = footprintOf(def, ghost.rot);
      this.ghostMarker.rotation.set(-Math.PI / 2, 0, 0);
      this.ghostMarker.scale.set(fp.w - 0.06, fp.d - 0.06, 1);
      this.ghostMarker.position.set(ROOM_MIN_X + cell.x + fp.w / 2, def.slot === 'rug' ? 0.012 : 0.02, ROOM_MIN_Z + cell.z + fp.d / 2);
      this.ghostMarker.visible = true;
    } else {
      const t = clamp(cell.tier, 0, 1);
      const tr = this.itemTransform(def, cell.x, 0, 0, t);
      this.ghostRoot.position.set(tr.px, tr.py, tr.pz + 0.05);
      this.ghostRoot.rotation.y = 0;
      this.ghostMarker.rotation.set(0, 0, 0);
      this.ghostMarker.scale.set(def.w - 0.12, 0.94, 1);
      this.ghostMarker.position.set(ROOM_MIN_X + cell.x + def.w / 2, WALL_TIER_Y[t] ?? 2.25, WALL_Z + 0.04);
      this.ghostMarker.visible = true;
    }
  }

  private buildSlotGrid(): Group {
    const g = new Group();
    const floorPts: number[] = [];
    for (let i = 0; i <= GRID_W; i += 1) {
      floorPts.push(ROOM_MIN_X + i, 0.015, ROOM_MIN_Z, ROOM_MIN_X + i, 0.015, ROOM_MIN_Z + GRID_D);
    }
    for (let j = 0; j <= GRID_D; j += 1) {
      floorPts.push(ROOM_MIN_X, 0.015, ROOM_MIN_Z + j, ROOM_MIN_X + GRID_W, 0.015, ROOM_MIN_Z + j);
    }
    const fg = new BufferGeometry();
    fg.setAttribute('position', new BufferAttribute(new Float32Array(floorPts), 3));
    const fl = new LineSegments(fg, new LineBasicMaterial({ color: 0xfff1d8, transparent: true, opacity: 0.34, depthWrite: false }));
    fl.renderOrder = 1;
    g.add(fl);

    const wallPts: number[] = [];
    for (let i = 0; i <= GRID_W; i += 1) {
      wallPts.push(ROOM_MIN_X + i, WALL_TIER_Y[0] - 0.42, WALL_Z + 0.02, ROOM_MIN_X + i, WALL_TIER_Y[1] + 0.42, WALL_Z + 0.02);
    }
    for (const y of [WALL_TIER_Y[0] - 0.42, (WALL_TIER_Y[0] + WALL_TIER_Y[1]) / 2, WALL_TIER_Y[1] + 0.42]) {
      wallPts.push(ROOM_MIN_X, y, WALL_Z + 0.02, ROOM_MIN_X + GRID_W, y, WALL_Z + 0.02);
    }
    const wg = new BufferGeometry();
    wg.setAttribute('position', new BufferAttribute(new Float32Array(wallPts), 3));
    const wl = new LineSegments(wg, new LineBasicMaterial({ color: 0xfff1d8, transparent: true, opacity: 0.26, depthWrite: false }));
    g.add(wl);
    this.disposables.push(fg, wg, (fl.material as LineBasicMaterial), (wl.material as LineBasicMaterial));
    return g;
  }

  // -------------------------------------------------------------------------
  // 拾取
  // -------------------------------------------------------------------------

  pickAt(clientX: number, clientY: number, deltaFromCanvas?: { left: number; top: number }): PickResult | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const left = deltaFromCanvas?.left ?? rect.left;
    const top = deltaFromCanvas?.top ?? rect.top;
    const nx = ((clientX - left) / rect.width) * 2 - 1;
    const ny = -((clientY - top) / rect.height) * 2 + 1;
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) return null;
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(nx, ny), this.camera);

    // 地面格
    const floorPlane = new Plane(new Vector3(0, 1, 0), 0);
    const hitF = new Vector3();
    const floorHit = ray.ray.intersectPlane(floorPlane, hitF);
    let floor: { x: number; z: number } | null = null;
    if (floorHit) {
      const x = Math.floor(hitF.x - ROOM_MIN_X);
      const z = Math.floor(hitF.z - ROOM_MIN_Z);
      if (x >= 0 && x < GRID_W && z >= 0 && z < GRID_D) floor = { x, z };
    }

    // 后墙格
    const wallPlane = new Plane(new Vector3(0, 0, 1), -WALL_PICK_Z);
    const hitW = new Vector3();
    const wallHit = ray.ray.intersectPlane(wallPlane, hitW);
    let wall: { x: number; tier: number } | null = null;
    if (wallHit) {
      const x = Math.floor(hitW.x - ROOM_MIN_X);
      const y = hitW.y;
      if (x >= 0 && x < GRID_W && y >= 0.55 && y <= 2.95) {
        wall = { x, tier: y >= (WALL_TIER_Y[0] + WALL_TIER_Y[1]) / 2 ? 1 : 0 };
      }
    }

    // 已放置家具（取最近命中）
    const roots: Object3D[] = [];
    for (const v of this.visuals.values()) roots.push(v.root);
    let uid: number | null = null;
    if (roots.length > 0) {
      const hits: Intersection<Object3D>[] = ray.intersectObjects(roots, true);
      for (const h of hits) {
        let cur: Object3D | null = h.object;
        while (cur && cur.userData.uid === undefined) cur = cur.parent;
        if (cur && typeof cur.userData.uid === 'number') {
          uid = cur.userData.uid;
          break;
        }
      }
    }
    return { uid, floor, wall };
  }

  // -------------------------------------------------------------------------
  // 相机 & 视口
  // -------------------------------------------------------------------------

  setInteractMode(mode: 'menu' | 'play'): void {
    if (this.interactMode === mode) return;
    this.interactMode = mode;
    const port = this.viewH >= this.viewW;
    if (mode === 'menu') {
      this.tEl = port ? 0.64 : 0.42;
      this.tAz = port ? -0.14 : -0.22;
      this.tTarget.set(0, port ? 0.95 : 1.15, 0.15);
    } else {
      this.tEl = port ? 0.78 : 0.46;
      this.tAz = port ? -0.08 : -0.18;
      this.tTarget.set(0, port ? 0.72 : 1.1, 0.1);
    }
    this.tZoom = 1;
  }

  resize(width: number, height: number): void {
    this.viewW = Math.max(1, width);
    this.viewH = Math.max(1, height);
    const port = this.viewH >= this.viewW;
    if (this.interactMode === 'menu') {
      this.tEl = port ? 0.64 : 0.42;
      this.tTarget.set(0, port ? 0.95 : 1.15, 0.15);
    } else {
      this.tEl = port ? 0.78 : 0.46;
      this.tTarget.set(0, port ? 0.72 : 1.1, 0.1);
    }
    this.fitDist = this.computeFitDist();
    this.applyViewOffset();
    this.applyCamera(0);
  }

  private computeFitDist(): number {
    const w = this.viewW;
    const h = this.viewH;
    const aspect = w / h;
    const portrait = h >= w;
    const shortLandscape = !portrait && h <= 520;
    const play = this.interactMode === 'play';
    const fovDeg = portrait ? 38 : aspect < 1.25 ? 40 : 34;
    const tanV = Math.tan((fovDeg * Math.PI) / 360);
    const tanH = tanV * aspect;
    if (!play) {
      // 菜单观赏：房间退到画面上半区（底部留给模式面板）；矮竖屏再退远一点、品牌与房间互不遮挡
      const halfW = 3.55;
      const halfH = 2.25;
      const dV = halfH / tanV;
      const dH = halfW / tanH;
      const band = portrait ? 0.7 : 0.86;
      const base = (Math.max(dV, dH) * (portrait ? 1.12 : 1.06)) / band;
      return portrait && h < 640 ? base * 1.16 : base;
    }
    // 装修模式：以「可见房间包围盒的投影」二分求相机距离，保证整间房落在顶栏与底托盘之间
    // 且尽量铺满可用宽度（不同宽高比 / 不同 fov 都精确贴合，不再靠猜 halfW）。
    this.applyViewOffset();
    const topPx = portrait ? 198 : shortLandscape ? 56 : 124;
    const bottomPx = portrait ? 146 : shortLandscape ? 114 : 146;
    const marginX = Math.max(6, w * 0.018);
    const minTop = Math.max(12, topPx - 10);
    const maxBottom = h - Math.max(12, bottomPx - 10);
    const az = this.tAz;
    const el = this.tEl;
    let lo = 2.5;
    let hi = 60;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      const r = this.rectAtDistance(mid, az, el);
      const ok = r.left >= marginX && r.right <= w - marginX && r.top >= minTop && r.bottom <= maxBottom;
      if (ok) hi = mid;
      else lo = mid;
    }
    return hi; // placeholder replaced below
  }

  /** 以给定距离/方位/俯仰摆放相机，并返回房间包围盒角点的屏幕投影范围 */
  private rectAtDistance(d: number, az: number, el: number): { left: number; right: number; top: number; bottom: number } {
    const ce = Math.cos(el);
    const t = this.tTarget;
    this.camera.position.set(t.x + Math.sin(az) * ce * d, t.y + Math.sin(el) * d, t.z + Math.cos(az) * ce * d);
    this.camera.lookAt(t);
    this.camera.updateMatrixWorld(true);
    const w = this.viewW;
    const h = this.viewH;
    const rect = { left: w, right: 0, top: h, bottom: 0 };
    for (const p of ROOM_BBOX_CORNERS) {
      const v = tmpV.set(p[0], p[1], p[2]).project(this.camera);
      const x = ((v.x + 1) / 2) * w;
      const y = ((1 - v.y) / 2) * h;
      rect.left = Math.min(rect.left, x);
      rect.right = Math.max(rect.right, x);
      rect.top = Math.min(rect.top, y);
      rect.bottom = Math.max(rect.bottom, y);
    }
    return rect;
  }

  private applyViewOffset(): void {
    const w = this.viewW;
    const h = this.viewH;
    const portrait = h >= w;
    const fovDeg = portrait ? 38 : w / h < 1.25 ? 40 : 34;
    this.camera.fov = fovDeg;
    const shift = Math.round(h * this.viewShift);
    this.camera.setViewOffset(w, h, 0, shift, w, h);
    this.camera.updateProjectionMatrix();
  }

  setViewShift(v: number): void {
    this.viewShift = clamp(v, -0.14, 0.2);
    this.applyViewOffset();
  }

  setPhotoTilt(on: boolean): void {
    this.photoTilt = on;
    try {
      this.stage.setTiltShift(on, { focus: 0.55, band: 0.22, strength: 0.75 });
    } catch {
      /* ignore */
    }
  }

  getWallpaper(): number {
    return this.wallpaper;
  }

  setOrbit(az: number, el: number, zoom: number): void {
    this.tAz = this.camAz = az;
    this.tEl = this.camEl = el;
    this.tZoom = this.camZoom = zoom;
    this.velAz = 0;
    this.velEl = 0;
    this.applyCamera(1);
  }

  /** 预加载当前壁纸 / 地板贴图（HTTP 预热，启动进度条用） */
  async warmSurfaces(): Promise<void> {
    const w = WALLPAPER_TEXTURES[clamp(this.wallpaper, 0, WALLPAPER_TEXTURES.length - 1)]!;
    const f = FLOOR_TEXTURES[clamp(this.flooring, 0, FLOOR_TEXTURES.length - 1)]!;
    const urls = [w.base, w.normal, f.base, f.normal];
    await Promise.all(
      urls.map(
        (u) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => resolve();
            img.onerror = () => resolve();
            img.src = assetUrl(u);
          }),
      ),
    );
  }

  private applyCamera(_: number): void {
    const d = this.fitDist * this.camZoom;
    const ce = Math.cos(this.camEl);
    this.camera.position.set(
      this.target.x + Math.sin(this.camAz) * ce * d,
      this.target.y + Math.sin(this.camEl) * d,
      this.target.z + Math.cos(this.camAz) * ce * d,
    );
    this.camera.lookAt(this.target);
  }

  /** 用户拖拽旋转（dx/dy 为 CSS 像素） */
  orbitBy(dx: number, dy: number): void {
    const k = 0.0062;
    this.tAz = clamp(this.tAz - dx * k, -0.95, 0.65);
    this.tEl = clamp(this.tEl + dy * k * 0.8, 0.22, 1.12);
    this.velAz = -dx * k;
    this.velEl = dy * k * 0.8;
    this.dragging = true;
  }

  endOrbit(): void {
    this.dragging = false;
  }

  zoomBy(factor: number): void {
    this.tZoom = clamp(this.tZoom * factor, 0.72, 1.38);
  }

  resetView(): void {
    const port = this.viewH >= this.viewW;
    this.tAz = port ? (this.interactMode === 'play' ? -0.08 : -0.14) : -0.2;
    this.tEl = this.interactMode === 'play' ? (port ? 0.78 : 0.46) : port ? 0.64 : 0.42;
    this.tZoom = 1;
  }

  getZoom(): number {
    return this.tZoom;
  }

  // -------------------------------------------------------------------------
  // 昼夜氛围
  // -------------------------------------------------------------------------

  private applyAtmosphere(k: number): void {
    const t = clamp(k, 0, 1); // 1 = 白天 0 = 夜晚
    this.stage.setAtmosphere({
      background: new Color(0x141c2e).lerp(new Color(0xe6d4bc), t).getHex(),
      fogColor: new Color(0x18223a).lerp(new Color(0xe6d4bc), t).getHex(),
      fogDensity: lerp(0.016, 0.006, t),
      exposure: lerp(0.96, 1.08, t),
      environmentIntensity: lerp(0.2, 0.72, t),
      hemi: {
        sky: new Color(0x34466e).lerp(new Color(0xfff0d8), t).getHex(),
        ground: new Color(0x1a2238).lerp(new Color(0xa98764), t).getHex(),
        intensity: lerp(0.55, 1.0, t),
      },
      key: {
        color: new Color(0x9db7ff).lerp(new Color(0xffe0b0), t).getHex(),
        intensity: lerp(0.55, 2.55, t),
        position: [lerp(-4.5, -5.5, t), lerp(5.5, 7.5, t), lerp(1.5, 4.2, t)],
      },
      rim: {
        color: new Color(0xffb070).lerp(new Color(0xcfdff5), t).getHex(),
        intensity: lerp(0.32, 0.55, t),
        position: [4.5, 3.6, 5.5],
      },
      bloom: {
        strength: lerp(0.32, 0.16, t),
        radius: lerp(0.5, 0.4, t),
        threshold: lerp(0.8, 0.87, t),
      },
    });
    if (this.backdropMat) this.backdropMat.color.setHex(new Color(0x141b2c).lerp(new Color(0xd9c5a8), t).getHex());
    if (this.glassMat) this.glassMat.color.copy(new Color(0x21365c).lerp(new Color(0xfff0cf), t));
    if (this.haloMat) {
      this.haloMat.color.copy(new Color(0x2b4470).lerp(new Color(0xffe4b6), t));
      this.haloMat.opacity = lerp(0.45, 0.86, t);
    }
    if (this.dustMat) this.dustMat.opacity = lerp(0.12, 0.55, t);
    const glow = lerp(1.6, 0.3, t);
    for (const m of this.glowMats) m.emissiveIntensity = glow;
    for (const { light, def } of this.lampByUid.values()) {
      if (!def.light) continue;
      light.intensity = def.light.intensity * lerp(1, 0.16, t) * 2.7 * this.lampGlowScale;
    }
    const keyLight = this.stage.lights.key;
    keyLight.shadow.camera.left = -4.6;
    keyLight.shadow.camera.right = 4.6;
    keyLight.shadow.camera.top = 4.6;
    keyLight.shadow.camera.bottom = -4.6;
    keyLight.shadow.camera.updateProjectionMatrix();
    keyLight.shadow.bias = -0.0006;
    keyLight.shadow.normalBias = 0.03;
  }

  // -------------------------------------------------------------------------
  // 帧更新与渲染
  // -------------------------------------------------------------------------

  update(dtMs: number): void {
    const dt = Math.min(0.05, Math.max(0, dtMs / 1000));
    this.timeSec += dt;
    const now = performance.now();

    // 相机惯性 / 阻尼
    if (!this.dragging) {
      this.velAz *= 0.92;
      this.velEl *= 0.92;
      if (Math.abs(this.velAz) > 0.0002) this.tAz = clamp(this.tAz + this.velAz, -0.95, 0.65);
      if (Math.abs(this.velEl) > 0.0002) this.tEl = clamp(this.tEl + this.velEl, 0.22, 1.12);
    }
    const damp = this.reducedMotion ? 1 : 1 - Math.exp(-dt * 9);
    this.camAz = lerp(this.camAz, this.tAz, damp);
    this.camEl = lerp(this.camEl, this.tEl, damp);
    this.camZoom = lerp(this.camZoom, this.tZoom, damp);
    this.target.lerp(this.tTarget, damp);
    this.applyCamera(dt);

    // 昼夜过渡
    if (Math.abs(this.dayMix - this.dayTarget) > 0.001) {
      this.dayMix = lerp(this.dayMix, this.dayTarget, this.reducedMotion ? 1 : 1 - Math.exp(-dt * 3.4));
      if (Math.abs(this.dayMix - this.dayTarget) < 0.004) this.dayMix = this.dayTarget;
      this.applyAtmosphere(this.dayMix);
    }
    // 烛火微闪（夜晚）
    if (this.dayMix < 0.9) {
      this.lampGlowScale = 1 + Math.sin(this.timeSec * 5.3) * 0.035 + Math.sin(this.timeSec * 11.7) * 0.02;
      for (const { light, def } of this.lampByUid.values()) {
        if (def.light) light.intensity = def.light.intensity * lerp(1, 0.16, this.dayMix) * 2.7 * this.lampGlowScale;
      }
    }

    // 家具动画：弹入 / 旋转补间
    for (const v of this.visuals.values()) {
      const age = (now - v.bornAt) / 1000;
      if (age < 0.42 && !this.reducedMotion) {
        const t = age / 0.42;
        // 轻微回弹
        const s = t < 0.7 ? easeOutCubic(t / 0.7) * 1.06 : 1.06 - 0.06 * easeOutCubic((t - 0.7) / 0.3);
        v.root.scale.setScalar(Math.max(0.01, s));
      } else if (v.root.scale.x !== 1) {
        v.root.scale.setScalar(1);
      }
      if (v.spin.at >= 0 && v.spin.at < 0.3) {
        v.spin.at += dt;
        const t = clamp(v.spin.at / 0.26, 0, 1);
        v.root.rotation.y = lerp(v.spin.from, v.spin.to, this.reducedMotion ? 1 : easeOutCubic(t));
        if (t >= 1) v.root.rotation.y = v.spin.to;
      } else if (v.spin.at >= 0.3) {
        v.root.rotation.y = v.spin.to;
        v.spin.at = -1;
      }
    }

    // 选中光圈脉动
    if (this.selectRing.visible) {
      const pulse = 0.62 + Math.sin(this.timeSec * 3.2) * 0.2;
      this.selectRingMat.opacity = pulse;
      this.selectRing.rotation.z += dt * 0.35;
    }
    if (this.selectEdges.visible) {
      (this.selectEdges.material as LineBasicMaterial).opacity = 0.55 + Math.sin(this.timeSec * 3.2) * 0.25;
    }
    // 幽灵呼吸
    if (this.ghostMarker.visible) {
      this.ghostMarkerMat.opacity = 0.32 + Math.sin(this.timeSec * 4.6) * 0.1;
    }
    // 尘埃缓慢漂浮
    if (this.dust && this.dustBase) {
      const attr = this.dust.geometry.getAttribute('position') as BufferAttribute;
      const arr = attr.array as Float32Array;
      const n = attr.count;
      const sp = this.reducedMotion ? 0.25 : 1;
      for (let i = 0; i < n; i += 1) {
        const ph = this.dustBase[i * 3]!;
        const spd = this.dustBase[i * 3 + 1]!;
        arr[i * 3] = arr[i * 3]! + Math.sin(this.timeSec * 0.35 * spd + ph) * 0.0016 * sp;
        arr[i * 3 + 1] = arr[i * 3 + 1]! + Math.sin(this.timeSec * 0.42 * spd + this.dustBase[i * 3 + 2]!) * 0.0013 * sp;
        if (arr[i * 3 + 1]! > 2.95) arr[i * 3 + 1] = 0.3;
      }
      attr.needsUpdate = true;
    }
  }

  render(dtMs: number): void {
    this.stage.render(dtMs);
  }

  /** 拍照：同步渲染当前帧并导出 PNG dataURL（不依赖 preserveDrawingBuffer 常开）。 */
  capturePhoto(): string {
    this.stage.render(16);
    try {
      return this.renderer.domElement.toDataURL('image/png');
    } catch {
      return '';
    }
  }

  /**
   * 房间包围盒在屏幕上的投影报告。
   * strict=true（装修模式）要求整间房（含近端地面角点）都落在视口内，供多视口 fit 门禁用；
   * strict=false（主菜单）房间是满幅背景，不做裁切门禁，仅回传投影范围。
   */
  layoutReport(strict = true): LayoutReport {
    const w = this.viewW;
    const h = this.viewH;
    const rect = { left: w, right: 0, top: h, bottom: 0 };
    for (const p of ROOM_BBOX_CORNERS) {
      const v = new Vector3(p[0], p[1], p[2]).project(this.camera);
      const x = ((v.x + 1) / 2) * w;
      const y = ((1 - v.y) / 2) * h;
      rect.left = Math.min(rect.left, x);
      rect.right = Math.max(rect.right, x);
      rect.top = Math.min(rect.top, y);
      rect.bottom = Math.max(rect.bottom, y);
    }
    const clipped: string[] = [];
    if (strict) {
      if (rect.left < -2) clipped.push('left');
      if (rect.right > w + 2) clipped.push('right');
      if (rect.top < 24) clipped.push('top');
      if (rect.bottom > h - 24) clipped.push('bottom');
    }
    return { vw: w, vh: h, left: Math.round(rect.left), right: Math.round(rect.right), top: Math.round(rect.top), bottom: Math.round(rect.bottom), fits: clipped.length === 0, clipped };
  }

  getStats(): SceneStats {
    const s = this.stage.getStats();
    return {
      stats: s as unknown as Record<string, unknown>,
      calls: s.calls,
      triangles: s.triangles,
      textures: s.textures,
      geometries: s.geometries,
      postfx: s.postfx,
      quality: s.quality,
      dpr: s.dpr,
      dayMix: Math.round(this.dayMix * 100) / 100,
      items: this.visuals.size,
      lights: this.lampByUid.size,
      ghost: this.ghostKey ? this.ghostKey.split('|')[0] ?? null : null,
      selected: this.selectedUid,
      cam: { az: Math.round(this.camAz * 100) / 100, el: Math.round(this.camEl * 100) / 100, dist: Math.round(this.fitDist * this.camZoom * 100) / 100, zoom: Math.round(this.tZoom * 100) / 100, fov: Math.round(this.camera.fov) },
    };
  }

  dispose(): void {
    this.stage.scene.remove(this.shell, this.itemLayer, this.fxLayer);
    for (const { light } of this.lampByUid.values()) light.dispose();
    this.lampByUid.clear();
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        /* ignore */
      }
    }
    this.textures.clear();
    this.itemMatCache.clear();
  }
}

export function modelUrls(): string[] {
  return [...new Set([modelUrl(SHELL_ID), ...Object.keys(ROOM_ITEM_MAP).map((id) => modelUrl(id))])];
}

export function qualityToStage(q: QualitySetting): QualitySetting {
  return q;
}

export { WALLPAPERS, FLOORINGS, PAINTING_TEXTURE };