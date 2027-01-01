// diorama 3D 场景（Tiny Isle · 小岛沙盘）：地形砖实例批 + 静态合批的 24 件摆件 + 昼夜/天气氛围 + 移轴景深 + 风车/水面/粒子动效。
//
// 资源与坐标约定（与 assets-src/diorama/blender/build_assets.py 对齐）：
// - 1 格 = 1.0 世界单位；格子 (col,row) 的中心 = (col - (size-1)/2, 0, row - (size-1)/2)；
// - 地形砖 1×1×0.46，顶面在 y=0、底面 y=-0.46；摆件底部在 y=0、占地半径 ≤ 0.46；
// - base-island 是 1×1×0.22 的木质底座单元，水平缩放到 (size+0.9) 后放到 y=-0.46 托住地形砖；
// - 摆件旋转以 90° 为一档（0..3）：three.js 的 rotation.y = -rot * π/2 让「正面朝南」随档位转动；
// - windmill 的叶片是独立子节点 Blades（轮毂为原点），绕本地 Z 轴旋转。

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  Group,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Points,
  PointsMaterial,
  RGBAFormat,
  RingGeometry,
  UnsignedByteType,
  Vector3,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  FxLayer3D,
  InstancedSceneBatch,
  createSkyDome,
  createTexturedPlane,
  type LoadedGlb,
  type SkyDome,
  type Stage3D,
  type TexturedPlaneHandle,
} from '@games3d/render';
import { DIORAMA_ITEM_MAP, itemDef, type DioramaEvent, type DioramaState, type Terrain, type Weather } from '@games3d/kernel-diorama';

const TERRAIN_MODEL: Record<Terrain, string> = {
  grass: 'tile-grass',
  sand: 'tile-sand',
  water: 'tile-water',
  rock: 'tile-rock',
  path: 'tile-path',
};
const TERRAIN_ORDER: Terrain[] = ['grass', 'sand', 'water', 'rock', 'path'];

const EMISSIVE_BOOST: Record<string, number> = {
  GlassWarm: 1.9,
  LampGlass: 2.4,
  LampRoom: 2.4,
  BoatLamp: 2.1,
  GlassSoft: 1.2,
};

export interface DioramaInsets {
  top: number;
  bottom: number;
}

export interface FrameReport {
  ok: boolean;
  narrow: boolean;
  viewW: number;
  viewH: number;
  safe: { x: number; y: number; width: number; height: number };
  bounds: { left: number; right: number; top: number; bottom: number };
  dist: number;
  zoom: number;
}

interface LookFrame {
  hour: number;
  bg: number;
  fog: number;
  fogDensity: number;
  key: number;
  keyI: number;
  rim: number;
  rimI: number;
  hemiSky: number;
  hemiGround: number;
  hemiI: number;
  env: number;
  exposure: number;
  bloom: number;
  skyTop: number;
  skyHorizon: number;
  skyBottom: number;
  sun: number;
  glow: number;
  night: number;
}

// 一天的关键帧（小时）：星夜 → 破晓 → 清晨 → 上午（默认 9.5）→ 正午 → 午后 → 黄昏 → 入夜 → 回到星夜
// 观感基线（docs/07 lane-runner 经验）：ACES + 泛光下「浅底 + 弱光 + 低阈值泛光」会把整屏洗白，
// 所以这里统一用「深底色 + 强主光 + 高对比 + 低强度泛光（阈值 > 1）+ 薄雾」。bloom 字段仅为强度，阈值由 resolveBloomThreshold 按昼夜/天气给出。
const LOOK_FRAMES: LookFrame[] = [
  { hour: 0, bg: 0x030912, fog: 0x081628, fogDensity: 0.0014, key: 0x8fb8ff, keyI: 0.72, rim: 0x3f88d8, rimI: 0.8, hemiSky: 0x203c68, hemiGround: 0x0c1622, hemiI: 0.28, env: 0.14, exposure: 0.92, bloom: 0.42, skyTop: 0x020a1c, skyHorizon: 0x081a34, skyBottom: 0x04101e, sun: 0xbcd6ff, glow: 0.32, night: 1 },
  { hour: 4.6, bg: 0x131832, fog: 0x2a2844, fogDensity: 0.0018, key: 0xff9a68, keyI: 1.35, rim: 0xff8868, rimI: 0.85, hemiSky: 0x8a6a8a, hemiGround: 0x242236, hemiI: 0.38, env: 0.26, exposure: 0.94, bloom: 0.18, skyTop: 0x0e1840, skyHorizon: 0xa04a40, skyBottom: 0x1c1c3a, sun: 0xff8a58, glow: 0.7, night: 0.55 },
  { hour: 6.8, bg: 0x1c557f, fog: 0x4f7f9f, fogDensity: 0.0013, key: 0xffd29a, keyI: 2.3, rim: 0xffab74, rimI: 0.75, hemiSky: 0xffdcb8, hemiGround: 0x3f5a44, hemiI: 0.52, env: 0.42, exposure: 0.97, bloom: 0.14, skyTop: 0x123a72, skyHorizon: 0xc8806a, skyBottom: 0x1e4a70, sun: 0xffc890, glow: 0.8, night: 0.1 },
  { hour: 9.5, bg: 0x0e4f7e, fog: 0x2d7fa8, fogDensity: 0.001, key: 0xfff0cc, keyI: 2.6, rim: 0x7fd0ee, rimI: 0.8, hemiSky: 0x9fd0f4, hemiGround: 0x3d6a48, hemiI: 0.56, env: 0.44, exposure: 0.96, bloom: 0.13, skyTop: 0x0a3f86, skyHorizon: 0x2a8fc2, skyBottom: 0x0d4a72, sun: 0xd8f0ff, glow: 0.55, night: 0 },
  { hour: 13, bg: 0x11588c, fog: 0x3a8fb8, fogDensity: 0.0009, key: 0xffffff, keyI: 2.68, rim: 0x8cd8f0, rimI: 0.8, hemiSky: 0xa8d8f8, hemiGround: 0x3f7050, hemiI: 0.58, env: 0.46, exposure: 0.95, bloom: 0.12, skyTop: 0x0b4690, skyHorizon: 0x3398c8, skyBottom: 0x10507a, sun: 0xe6f6ff, glow: 0.5, night: 0 },
  { hour: 16.8, bg: 0x5e3f34, fog: 0x8a5a40, fogDensity: 0.0014, key: 0xffb866, keyI: 2.4, rim: 0xff7a4a, rimI: 1.0, hemiSky: 0xffc890, hemiGround: 0x4a4030, hemiI: 0.5, env: 0.42, exposure: 0.95, bloom: 0.2, skyTop: 0x1a3e68, skyHorizon: 0xd8743c, skyBottom: 0x6a3c30, sun: 0xffa04c, glow: 0.9, night: 0.04 },
  { hour: 18.6, bg: 0x241224, fog: 0x4e2032, fogDensity: 0.002, key: 0xff7038, keyI: 1.8, rim: 0xff4068, rimI: 1.15, hemiSky: 0x9a4e68, hemiGround: 0x241c2e, hemiI: 0.46, env: 0.34, exposure: 0.92, bloom: 0.28, skyTop: 0x0e1238, skyHorizon: 0xb8422a, skyBottom: 0x32162e, sun: 0xff5a30, glow: 1.0, night: 0.42 },
  { hour: 20.5, bg: 0x050f1c, fog: 0x0a1c30, fogDensity: 0.002, key: 0x9cc4ff, keyI: 0.72, rim: 0x4a98e8, rimI: 0.8, hemiSky: 0x284878, hemiGround: 0x101c2a, hemiI: 0.3, env: 0.15, exposure: 0.93, bloom: 0.4, skyTop: 0x030c20, skyHorizon: 0x0a203c, skyBottom: 0x051524, sun: 0xc0dcff, glow: 0.36, night: 0.95 },
  { hour: 24, bg: 0x030912, fog: 0x081628, fogDensity: 0.0014, key: 0x8fb8ff, keyI: 0.72, rim: 0x3f88d8, rimI: 0.8, hemiSky: 0x203c68, hemiGround: 0x0c1622, hemiI: 0.28, env: 0.14, exposure: 0.92, bloom: 0.42, skyTop: 0x020a1c, skyHorizon: 0x081a34, skyBottom: 0x04101e, sun: 0xbcd6ff, glow: 0.32, night: 1 },
];

const COLOR_KEYS = ['bg', 'fog', 'key', 'rim', 'hemiSky', 'hemiGround', 'skyTop', 'skyHorizon', 'skyBottom', 'sun'] as const;
type ColorKey = (typeof COLOR_KEYS)[number];
const NUM_KEYS = ['fogDensity', 'keyI', 'rimI', 'hemiI', 'env', 'exposure', 'bloom', 'glow', 'night'] as const;

interface ComputedLook {
  bg: number;
  fog: number;
  fogDensity: number;
  key: number;
  keyI: number;
  rim: number;
  rimI: number;
  hemiSky: number;
  hemiGround: number;
  hemiI: number;
  env: number;
  exposure: number;
  bloom: number;
  /** 泛光阈值（线性 HDR 亮度）：白天 > 1 只让高光与夜灯泛光，避免半亮表面整体起雾 */
  bloomThreshold: number;
  skyTop: number;
  skyHorizon: number;
  skyBottom: number;
  sun: number;
  glow: number;
  night: number;
  lightsOn: number;
  sunDir: [number, number, number];
}

const _cA = new Color();
const _cB = new Color();
const _cOut = new Color();

function lerpHex(a: number, b: number, t: number): number {
  _cA.setHex(a);
  _cB.setHex(b);
  return _cOut.copy(_cA).lerp(_cB, t).getHex();
}

function lerpMixHex(a: number, b: number, t: number, dir: number): number {
  _cA.setHex(a);
  _cB.setHex(b);
  return _cOut.copy(_cA).lerp(_cB, t * dir).getHex();
}

/** 根据时刻（0..24）与天气算出完整光照 / 天空 / 雾参数；纯函数，UI 与探针都可复用 */
export function computeLook(hour: number, weather: Weather): ComputedLook {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < LOOK_FRAMES.length - 2 && LOOK_FRAMES[i + 1]!.hour <= h) i += 1;
  const a = LOOK_FRAMES[i]!;
  const b = LOOK_FRAMES[i + 1]!;
  const t = Math.max(0, Math.min(1, (h - a.hour) / (b.hour - a.hour)));
  const out: Record<string, number> = {};
  for (const k of COLOR_KEYS) out[k] = lerpHex(a[k], b[k], t);
  for (const k of NUM_KEYS) out[k] = a[k] + (b[k] - a[k]) * t;
  const night = out.night!;
  // 太阳 / 月亮轨迹：6 点东升、12 点最高、18 点西落，夜里落到地平线下
  const ang = ((h - 6) / 12) * Math.PI;
  const sx = Math.cos(ang) * 0.9;
  const sy = Math.sin(ang) * 0.95 - 0.06;
  const sz = -0.55;
  const sl = Math.hypot(sx, sy, sz) || 1;

  let lightsOn = night;
  if (weather === 'rain' || weather === 'fog') lightsOn = Math.max(night, 0.42);
  if (weather === 'snow') lightsOn = Math.max(night, 0.16);

  const dayTintRain = lerpMixHex(0x4a5f72, 0x101c2c, 0.8, night);
  const dayTintSnow = lerpMixHex(0xa9c2d6, 0x1a2a3e, 0.8, night);
  const dayTintFog = lerpMixHex(0x9fb0bc, 0x18283a, 0.8, night);
  if (weather === 'rain') {
    out.bg = lerpMixHex(out.bg!, dayTintRain, 0.62, 1);
    out.fog = lerpMixHex(out.fog!, dayTintRain, 0.72, 1);
    out.fogDensity = Math.max(out.fogDensity! * 2.4, 0.0038);
    out.exposure = out.exposure! * 0.94;
    out.keyI = out.keyI! * 0.42;
    out.rimI = out.rimI! * 0.5;
    out.hemiI = out.hemiI! * 0.82;
    out.env = out.env! * 0.8;
    out.bloom = out.bloom! * 0.72;
    out.skyTop = lerpMixHex(out.skyTop!, 0x22384c, 0.78, night ? 0.7 : 1);
    out.skyHorizon = lerpMixHex(out.skyHorizon!, 0x6e8496, 0.72, night ? 0.6 : 1);
    out.skyBottom = lerpMixHex(out.skyBottom!, 0x3f586e, 0.7, night ? 0.6 : 1);
    out.glow = out.glow! * 0.2;
  } else if (weather === 'snow') {
    out.bg = lerpMixHex(out.bg!, dayTintSnow, 0.52, 1);
    out.fog = lerpMixHex(out.fog!, dayTintSnow, 0.62, 1);
    out.fogDensity = Math.max(out.fogDensity! * 1.9, 0.003);
    out.keyI = out.keyI! * 0.72;
    out.hemiI = out.hemiI! * 1.04;
    out.bloom = out.bloom! * 0.9;
    out.skyTop = lerpMixHex(out.skyTop!, 0x4f7fa8, 0.68, night ? 0.55 : 1);
    out.skyHorizon = lerpMixHex(out.skyHorizon!, 0xc9d8e6, 0.66, night ? 0.5 : 1);
    out.skyBottom = lerpMixHex(out.skyBottom!, 0x86a4be, 0.66, night ? 0.5 : 1);
    out.glow = out.glow! * 0.4;
  } else if (weather === 'fog') {
    out.bg = lerpMixHex(out.bg!, dayTintFog, 0.82, 1);
    out.fog = lerpMixHex(out.fog!, dayTintFog, 0.86, 1);
    out.fogDensity = Math.max(out.fogDensity! * 4.6, 0.01);
    out.keyI = out.keyI! * 0.45;
    out.rimI = out.rimI! * 0.35;
    out.hemiI = out.hemiI! * 0.98;
    out.env = out.env! * 0.85;
    out.exposure = out.exposure! * 0.96;
    out.bloom = out.bloom! * 0.85;
    out.skyTop = lerpMixHex(out.skyTop!, out.fog, 0.82, 1);
    out.skyHorizon = lerpMixHex(out.skyHorizon!, out.fog, 0.88, 1);
    out.skyBottom = lerpMixHex(out.skyBottom!, out.fog, 0.84, 1);
    out.glow = out.glow! * 0.15;
  }

  // 泛光阈值：白天 1.45（只有太阳高光 / 强反光会泛光），越夜越低让窗灯 / 路灯晕开；雨雾天适当降低让灯柱柔和
  let bloomThreshold = 1.45 - night * 0.5;
  if (weather === 'rain') bloomThreshold -= 0.25;
  else if (weather === 'snow') bloomThreshold -= 0.12;
  else if (weather === 'fog') bloomThreshold -= 0.35;
  bloomThreshold = Math.max(0.85, bloomThreshold);

  return {
    bg: out.bg!,
    fog: out.fog!,
    fogDensity: out.fogDensity!,
    key: out.key!,
    keyI: out.keyI!,
    rim: out.rim!,
    rimI: out.rimI!,
    hemiSky: out.hemiSky!,
    hemiGround: out.hemiGround!,
    hemiI: out.hemiI!,
    env: out.env!,
    exposure: out.exposure!,
    bloom: out.bloom!,
    bloomThreshold,
    skyTop: out.skyTop!,
    skyHorizon: out.skyHorizon!,
    skyBottom: out.skyBottom!,
    sun: out.sun!,
    glow: out.glow!,
    night,
    lightsOn,
    sunDir: [sx / sl, sy / sl, sz / sl],
  };
}

interface WindmillBlade {
  node: Object3D;
  baseRotZ: number;
}

interface ItemMeshRecord {
  mesh: Mesh;
  geometry: BufferGeometry;
}

export class DioramaScene {
  readonly stage: Stage3D;
  readonly sky: SkyDome;
  private readonly assets: Record<string, LoadedGlb>;
  private readonly reducedMotion: boolean;

  // 地形
  private terrainKey = '';
  private readonly batches = new Map<Terrain, InstancedSceneBatch>();
  private baseNode: Object3D | null = null;

  // 摆件
  private itemsKey = '';
  private itemsGroup = new Group();
  private itemMeshes: ItemMeshRecord[] = [];
  private windmills: WindmillBlade[] = [];
  private windmillAngle = 0;
  private canonicalMats = new Map<string, Material>();
  /** 顶点色合批材质：除贴图 / 发光 / 半透明 / 清漆外的纯色材质统一烘焙成顶点色，整座岛的纯色零件只占 2 个 draw call */
  private readonly vertexMats: Record<'matte' | 'gloss', MeshStandardMaterial> = {
    matte: new MeshStandardMaterial({ name: 'BatchVC::matte', vertexColors: true, roughness: 0.8, metalness: 0.0, envMapIntensity: 0.55 }),
    gloss: new MeshStandardMaterial({ name: 'BatchVC::gloss', vertexColors: true, roughness: 0.3, metalness: 0.72, envMapIntensity: 0.9 }),
  };
  private emissiveBase = new Map<string, { mat: MeshStandardMaterial; base: number }>();

  // 交互高亮
  private hoverRing: Mesh;
  private selectRing: Mesh;
  private selectPulse = 0;

  // 粒子与天气
  private fx: FxLayer3D;
  private weatherPoints: Points;
  private weatherMat: PointsMaterial;
  private weatherPos: Float32Array;
  private weatherSeed: Float32Array;
  private weatherCount = 0;
  private weatherKind: Weather = 'clear';
  private weatherTex: DataTexture;

  // 相机
  private viewW = 390;
  private viewH = 844;
  private az = 0.62;
  private el = 0.84;
  private zoom = 1;
  private zoomTarget = 1;
  private dist = 16;
  private fitDist = 16;
  private fitKey = '';
  private insets: DioramaInsets = { top: 96, bottom: 180 };
  private photoMode = false;
  private isMenu = true;
  private readonly target = new Vector3(0, 0.12, 0);

  // 状态缓存
  private size = 9;
  private terrainArr: Terrain[] = [];
  private selectedId: number | null = null;
  private clockMs = 0;
  private lastEnvKey = '';
  private curLook: ComputedLook | null = null;
  private curHour = 9.5;
  private curWeather: Weather = 'clear';
  private curAuto = false;
  /** 0.17.0 画质 2.0：浮空沙盘下方程序化云海层（1024² 无缝 RGBA 贴图平面） */
  private cloudSea: TexturedPlaneHandle | null = null;

  constructor(stage: Stage3D, assets: Record<string, LoadedGlb>, opts: { reducedMotion?: boolean } = {}) {
    this.stage = stage;
    this.assets = assets;
    this.reducedMotion = !!opts.reducedMotion;
    stage.setBaseFov(33);

    this.sky = createSkyDome(
      { top: 0x4fa8e8, horizon: 0xd6f1f8, bottom: 0x8fd0d8, sun: 0xfffbe8, sunDir: [0.35, 0.6, -0.72], glowStrength: 0.92 },
      160,
    );
    stage.scene.add(this.sky.mesh);

    // 规范化材质：同名材质（如 Brass / GlassWarm / Plaster）在全场景共用一个实例，才能跨摆件合批
    for (const glb of Object.values(assets)) {
      glb.scene.updateMatrixWorld(true);
      glb.scene.traverse((node) => {
        const mesh = node as Mesh;
        if (!(mesh as unknown as { isMesh?: boolean }).isMesh || !mesh.material) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          const name = m.name || '';
          if (name && !this.canonicalMats.has(name)) this.canonicalMats.set(name, m);
        }
      });
    }
    for (const [name, mat] of this.canonicalMats) {
      const std = mat as MeshStandardMaterial;
      if (std.isMeshStandardMaterial && std.emissiveIntensity !== undefined) {
        this.emissiveBase.set(name, { mat: std, base: std.emissiveIntensity });
      }
    }

    stage.scene.add(this.itemsGroup);

    // 悬停格 / 选中光圈
    this.hoverRing = new Mesh(
      new RingGeometry(0.33, 0.46, 36),
      new MeshBasicMaterial({ color: 0x34d6c0, transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false }),
    );
    this.hoverRing.rotation.x = -Math.PI / 2;
    this.hoverRing.position.y = 0.035;
    this.hoverRing.visible = false;
    this.hoverRing.renderOrder = 5;
    this.hoverRing.name = 'HoverRing';
    stage.scene.add(this.hoverRing);

    this.selectRing = new Mesh(
      new RingGeometry(0.4, 0.5, 40),
      new MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }),
    );
    this.selectRing.rotation.x = -Math.PI / 2;
    this.selectRing.position.y = 0.04;
    this.selectRing.visible = false;
    this.selectRing.renderOrder = 6;
    this.selectRing.name = 'SelectRing';
    stage.scene.add(this.selectRing);

    // 粒子层（摆放 / 收回 / 主题达成）
    this.fx = new FxLayer3D(300);
    stage.scene.add(this.fx.points);
    stage.track(this.fx.points);

    // 天气粒子（雨 / 雪 / 雾中浮尘）：单 Points，一次 draw call
    const cap = 460;
    this.weatherPos = new Float32Array(cap * 3);
    this.weatherSeed = new Float32Array(cap * 4);
    for (let i = 0; i < cap; i += 1) {
      this.weatherSeed[i * 4] = Math.random();
      this.weatherSeed[i * 4 + 1] = Math.random();
      this.weatherSeed[i * 4 + 2] = Math.random();
      this.weatherSeed[i * 4 + 3] = Math.random();
      this.weatherPos[i * 3 + 1] = -999;
    }
    const wg = new BufferGeometry();
    wg.setAttribute('position', new BufferAttribute(this.weatherPos, 3));
    wg.boundingSphere = null;
    this.weatherTex = makeDotTexture(32, 0.55);
    this.weatherMat = new PointsMaterial({
      map: this.weatherTex,
      size: 0.085,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      color: 0xffffff,
      sizeAttenuation: true,
      toneMapped: false,
    });
    this.weatherPoints = new Points(wg, this.weatherMat);
    this.weatherPoints.name = 'WeatherPoints';
    this.weatherPoints.frustumCulled = false;
    this.weatherPoints.visible = false;
    stage.scene.add(this.weatherPoints);
    stage.track(this.weatherPoints);
  }

  // ------------------------------------------------------------------ 地形

  private rebuildTerrain(state: DioramaState): void {
    for (const b of this.batches.values()) {
      b.dispose();
      this.stage.scene.remove(...b.meshes);
    }
    this.batches.clear();
    if (this.baseNode) {
      this.stage.scene.remove(this.baseNode);
      this.baseNode = null;
    }
    const size = state.size;
    this.size = size;
    this.terrainArr = state.terrain;
    const half = (size - 1) / 2;
    const counters: Record<Terrain, number> = { grass: 0, sand: 0, water: 0, rock: 0, path: 0 };
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        const t = state.terrain[row * size + col] ?? 'grass';
        counters[t] += 1;
      }
    }
    const cap = size * size;
    for (const t of TERRAIN_ORDER) {
      const glb = this.assets[TERRAIN_MODEL[t]];
      if (!glb || counters[t] === 0) continue;
      const batch = new InstancedSceneBatch(glb.scene, cap, `Tile:${t}`);
      for (const mesh of batch.meshes) {
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
      }
      this.batches.set(t, batch);
      this.stage.scene.add(...batch.meshes);
    }
    const used: Record<Terrain, number> = { grass: 0, sand: 0, water: 0, rock: 0, path: 0 };
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        const t = state.terrain[row * size + col] ?? 'grass';
        const batch = this.batches.get(t);
        if (!batch) continue;
        batch.setInstance(used[t]++, col - half, 0, row - half, 0);
      }
    }
    for (const [t, batch] of this.batches) batch.commit(used[t]);
    void counters;

    // 底座：1×1×0.22 单元 → 水平拉伸到 (size+0.9)，顶面贴在砖底 y=-0.46
    const base = this.assets['base-island'];
    if (base) {
      const node = base.scene.clone(true);
      this.remapMaterials(node);
      node.position.set(0, -0.46, 0);
      node.scale.set(size + 0.9, 1, size + 0.9);
      node.traverse((n) => {
        const mesh = n as Mesh;
        if ((mesh as unknown as { isMesh?: boolean }).isMesh) {
          mesh.castShadow = false;
          mesh.receiveShadow = true;
        }
      });
      node.name = 'BaseIsland';
      this.baseNode = node;
      this.stage.scene.add(node);
    }
    this.fitKey = '';
  }

  // ------------------------------------------------------------------ 摆件合批

  private remapMaterials(root: Object3D): void {
    root.traverse((node) => {
      const mesh = node as Mesh;
      if (!(mesh as unknown as { isMesh?: boolean }).isMesh || !mesh.material) return;
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => this.canonicalMats.get(m.name) ?? m);
      } else {
        mesh.material = this.canonicalMats.get(mesh.material.name) ?? mesh.material;
      }
    });
  }

  private clearItems(): void {
    for (const rec of this.itemMeshes) {
      this.stage.scene.remove(rec.mesh);
      rec.geometry.dispose();
    }
    this.itemMeshes = [];
    for (const w of this.windmills) {
      const pivot = w.node.parent;
      if (pivot) this.stage.scene.remove(pivot);
    }
    this.windmills = [];
  }

  /** 纯色材质分类：可烘焙成顶点色的返回 matte / gloss；贴图 / 发光（夜间要提亮）/ 半透明 / 物理清漆材质返回 null（保留独立材质） */
  private vertexClass(mat: Material): 'matte' | 'gloss' | null {
    const std = mat as MeshStandardMaterial & { clearcoat?: number; isMeshPhysicalMaterial?: boolean };
    if (!std.isMeshStandardMaterial) return null;
    if (std.isMeshPhysicalMaterial && (std.clearcoat ?? 0) > 0.01) return null;
    if (std.map || std.emissiveMap || std.alphaMap) return null;
    if (std.transparent || (std.opacity ?? 1) < 0.999) return null;
    const e = std.emissive;
    if (e && (e.r + e.g + e.b) > 0.015 && (std.emissiveIntensity ?? 1) > 0.01) return null;
    const c = std.color;
    // 近黑纯色（窗缝 / 深阴影）不必单独成批，但颜色照样烘焙进顶点色
    void c;
    if ((std.metalness ?? 0) >= 0.35 || (std.roughness ?? 1) <= 0.34) return 'gloss';
    return 'matte';
  }

  private rebuildItems(state: DioramaState): void {
    this.clearItems();
    const half = (state.size - 1) / 2;
    type Bucket = { mat: Material; geoms: BufferGeometry[] };
    const buckets = new Map<string, Bucket>();
    const itemM = new Matrix4();
    const world = new Matrix4();
    const rotM = new Matrix4();

    const pushGeom = (key: string, mat: Material, geometry: BufferGeometry): void => {
      let b = buckets.get(key);
      if (!b) {
        b = { mat, geoms: [] };
        buckets.set(key, b);
      }
      b.geoms.push(geometry);
    };

    /**
     * 把一片已经变换到世界坐标的非索引几何体归入批次：
     * - 可烘焙材质 → 写入顶点色（线性 RGB），归入 vc:matte / vc:gloss 批次；
     * - 贴图 / 发光等材质 → 按规范化材质名归入 m:<name> 批次。
     */
    const route = (mat: Material, g: BufferGeometry): void => {
      const cls = this.vertexClass(mat);
      if (cls) {
        const std = mat as MeshStandardMaterial;
        const col = std.color;
        const posAttr = g.getAttribute('position');
        const n = posAttr ? posAttr.count : 0;
        const arr = new Float32Array(n * 3);
        for (let i = 0; i < n; i += 1) {
          const j = i * 3;
          arr[j] = col.r;
          arr[j + 1] = col.g;
          arr[j + 2] = col.b;
        }
        g.setAttribute('color', new BufferAttribute(arr, 3));
        g.clearGroups();
        pushGeom(`vc:${cls}`, this.vertexMats[cls], g);
        return;
      }
      const canon = this.canonicalMats.get(mat.name) ?? mat;
      g.clearGroups();
      pushGeom(`m:${(canon.name || mat.name || 'unnamed').replace(/\|/g, '_')}`, canon, g);
    };

    for (const item of state.items) {
      const glb = this.assets[item.item];
      if (!glb) continue;
      const wx = item.x - half;
      const wz = item.y - half;
      itemM.makeTranslation(wx, 0, wz).multiply(rotM.makeRotationY(-item.rot * Math.PI * 0.5));
      const root = glb.scene;
      root.updateMatrixWorld(true);

      if (item.item === 'windmill') {
        const blades = root.getObjectByName('Blades');
        if (blades) {
          const pivot = new Group();
          pivot.position.set(wx, 0, wz);
          pivot.rotation.y = -item.rot * Math.PI * 0.5;
          const clone = blades.clone(true);
          this.remapMaterials(clone);
          clone.traverse((n) => {
            const mesh = n as Mesh;
            if ((mesh as unknown as { isMesh?: boolean }).isMesh) {
              mesh.castShadow = true;
              mesh.receiveShadow = true;
            }
          });
          pivot.add(clone);
          pivot.name = `WindmillPivot:${item.id}`;
          this.stage.scene.add(pivot);
          this.windmills.push({ node: clone, baseRotZ: clone.rotation.z });
        }
      }

      root.traverse((node) => {
        const mesh = node as Mesh;
        if (!(mesh as unknown as { isMesh?: boolean }).isMesh || !mesh.geometry || !mesh.material) return;
        // 跳过 windmill 的 Blades 子树（单独克隆做旋转）
        let p: Object3D | null = node;
        let skip = false;
        while (p && p !== root) {
          if (p.name === 'Blades') {
            skip = true;
            break;
          }
          p = p.parent;
        }
        if (skip) return;
        const geo = mesh.geometry as BufferGeometry;
        world.multiplyMatrices(itemM, node.matrixWorld);
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const flat = geo.index ? geo.toNonIndexed() : geo.clone();
        if (mats.length <= 1 || geo.groups.length === 0) {
          const own = mats[0]!;
          const canon = this.canonicalMats.get(own.name) ?? own;
          flat.applyMatrix4(world);
          route(canon, flat);
          return;
        }
        for (const grp of geo.groups) {
          const own = mats[grp.materialIndex ?? 0] ?? mats[0]!;
          const sub = sliceGeometry(flat, grp.start, grp.count);
          if (!sub) continue;
          sub.applyMatrix4(world);
          route(this.canonicalMats.get(own.name) ?? own, sub);
        }
        flat.dispose();
      });
    }

    // 按材质 + 属性签名合并（mergeGeometries 要求属性一致）
    const merged = new Map<string, { mat: Material; list: BufferGeometry[] }>();
    for (const [key, bucket] of buckets) {
      for (const g of bucket.geoms) {
        const sig = attributeSignature(g);
        const mkey = `${key}|${sig}`;
        let m = merged.get(mkey);
        if (!m) {
          m = { mat: bucket.mat, list: [] };
          merged.set(mkey, m);
        }
        m.list.push(g);
      }
    }
    for (const [, entry] of merged) {
      const list = entry.list;
      const out = list.length === 1 ? list[0]! : mergeGeometries(list, false);
      if (list.length > 1 && !out) {
        // 极少见：属性不一致导致合并失败 → 逐个成 mesh，保证画面不丢
        for (const g of list) this.attachMerged(entry.mat, g);
        continue;
      }
      if (list.length > 1) for (const g of list) g.dispose();
      this.attachMerged(entry.mat, out!);
    }
  }

  private attachMerged(mat: Material, geometry: BufferGeometry): void {
    const mesh = new Mesh(geometry, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `Batch:${mat.name || 'item'}`;
    mesh.frustumCulled = false;
    this.stage.scene.add(mesh);
    this.itemMeshes.push({ mesh, geometry });
  }

  // ------------------------------------------------------------------ 环境

  private applyLook(look: ComputedLook): void {
    this.stage.setAtmosphere({
      background: look.bg,
      fogColor: look.fog,
      fogDensity: look.fogDensity,
      exposure: look.exposure,
      environmentIntensity: look.env,
      hemi: { sky: look.hemiSky, ground: look.hemiGround, intensity: look.hemiI },
      key: { color: look.key, intensity: look.keyI },
      rim: { color: look.rim, intensity: look.rimI },
      bloom: { strength: look.bloom, radius: 0.5, threshold: look.bloomThreshold },
    });
    const wet = this.curWeather === 'rain' || this.curWeather === 'fog' || this.curWeather === 'snow';
    this.sky.setColors({
      top: look.skyTop,
      horizon: look.skyHorizon,
      bottom: look.skyBottom,
      sun: look.sun,
      sunDir: look.sunDir,
      glowStrength: look.glow,
      // 0.17.0 画质 2.0：夜间星点（阴雨/雾/雪天减弱）+ 地平线云带（由太阳与地平色染成）
      stars: look.night * (wet ? 0.18 : 0.95),
      clouds: wet ? 0.74 : 0.44,
      cloudColor: lerpHex(look.sun, look.skyHorizon, 0.32),
    });
    this.sky.mesh.position.copy(this.stage.camera.position);
    // 云海层随时间 / 天气换色与透明度（白天洁白、黄昏染暖、夜晚压暗偏蓝、阴雨天更厚重）
    if (this.cloudSea) {
      const base = lerpHex(0xffffff, look.skyHorizon, 0.3);
      this.cloudSea.setColor(lerpHex(base, look.sun, 0.22));
      this.cloudSea.setOpacity(wet ? 0.86 : 0.9 - look.night * 0.16);
    }
    // 夜间发光材质提亮
    for (const [name, e] of this.emissiveBase) {
      const boost = EMISSIVE_BOOST[name] ?? 0;
      e.mat.emissiveIntensity = e.base * (1 + look.lightsOn * boost);
    }
    const water = this.emissiveBase.get('WaterTop');
    if (water) {
      const pulse = this.reducedMotion ? 0 : Math.sin(this.clockMs * 0.0016) * 0.28 + Math.sin(this.clockMs * 0.0009) * 0.12;
      water.mat.emissiveIntensity = water.base * (1 + pulse) * (1 + look.lightsOn * 0.5);
    }
  }

  /**
   * 0.17.0 画质 2.0：挂载浮空沙盘下方的云海层（程序化 1024² 无缝半透明云贴图，unlit）。
   * 需在资产与共享贴图加载完成后、首帧前 await 调用。
   */
  async initBackdrop(): Promise<void> {
    const sea = await createTexturedPlane({
      url: './assets/textures/tex-diorama-cloudsea.png',
      name: 'DioramaCloudSea',
      width: 170,
      height: 170,
      repeatX: 3,
      repeatY: 3,
      unlit: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      fog: true,
      toneMapped: true,
      color: 0xffffff,
      rotationX: -Math.PI / 2,
      position: [0, -1.55, 0],
      receiveShadow: false,
    });
    this.cloudSea = sea;
    this.stage.scene.add(sea.mesh);
    this.applyLook(this.curLook ?? computeLook(this.curHour, this.curWeather));
  }

  // ------------------------------------------------------------------ 相机

  setViewport(w: number, h: number): void {
    if (w <= 0 || h <= 0) return;
    this.viewW = w;
    this.viewH = h;
    this.fitKey = '';
  }

  setInsets(top: number, bottom: number): void {
    const t = Math.max(0, Math.round(top));
    const b = Math.max(0, Math.round(bottom));
    if (t === this.insets.top && b === this.insets.bottom) return;
    this.insets = { top: t, bottom: b };
    this.fitKey = '';
  }

  setMode(menu: boolean, photo: boolean): void {
    this.isMenu = menu;
    this.photoMode = photo;
    this.selectRing.visible = false;
    this.hoverRing.visible = false;
  }

  private safeRect(): { x: number; y: number; width: number; height: number } {
    const narrow = this.viewW < 520;
    const padX = narrow ? 10 : Math.max(20, this.viewW * 0.06);
    const padTop = this.isMenu ? Math.max(24, this.insets.top) : this.insets.top + 8;
    const padBottom = this.photoMode ? 10 : this.isMenu ? this.insets.bottom : this.insets.bottom + 8;
    return {
      x: padX,
      y: padTop,
      width: Math.max(40, this.viewW - padX * 2),
      height: Math.max(40, this.viewH - padTop - padBottom),
    };
  }

  private islandCorners(): Array<[number, number, number]> {
    const half = this.size / 2 + 0.92;
    const out: Array<[number, number, number]> = [];
    for (const x of [-half, half]) {
      for (const z of [-half, half]) {
        out.push([x, -0.62, z], [x, 1.22, z]);
      }
    }
    // 四个方向的最高摆件（灯塔 / 风车 / 树梢）也纳入包围
    out.push([0, 1.45, 0]);
    return out;
  }

  /**
   * 相机位姿：在给定距离下把「看向的中心」沿相机屏幕右/上方向平移，使小岛包围盒正对安全区中心（而非整屏中心）。
   * 竖屏 HUD 时安全区位于顶部信息条与底部托盘之间，不偏移的话小岛会偏下并挤不进安全区。
   */
  private cameraPose(dist: number, az: number, el: number): { px: number; py: number; pz: number; lx: number; ly: number; lz: number } {
    const dirX = Math.sin(az) * Math.cos(el);
    const dirY = Math.sin(el);
    const dirZ = Math.cos(az) * Math.cos(el);
    const fx = -dirX;
    const fy = -dirY;
    const fz = -dirZ;
    // right = normalize(cross(forward, worldUp))
    const rl = Math.hypot(fz, fx) || 1;
    const rx = -fz / rl;
    const rz = fx / rl;
    // up = cross(right, forward)
    const ux = -rz * fy;
    const uy = rz * fx - rx * fz;
    const uz = rx * fy;
    const cam = this.stage.camera;
    const tanHalf = Math.tan((cam.fov * Math.PI) / 360);
    const aspect = cam.aspect || this.viewW / Math.max(1, this.viewH);
    const rect = this.safeRect();
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;
    const ndcX = (cx - this.viewW / 2) / (this.viewW / 2);
    const ndcY = (cy - this.viewH / 2) / (this.viewH / 2);
    // ndcX / ndcY 是安全区中心相对整屏中心的偏移（右 / 下为正）；相机沿 right / up 正向平移会让画面内容反向移动
    const dRight = ndcX * dist * tanHalf * aspect;
    const dUp = ndcY * dist * tanHalf;
    const lx = this.target.x + rx * dRight + ux * dUp;
    const ly = this.target.y + uy * dUp;
    const lz = this.target.z + rz * dRight + uz * dUp;
    return { px: lx + dirX * dist, py: ly + dirY * dist, pz: lz + dirZ * dist, lx, ly, lz };
  }

  private boundsAt(dist: number, az: number, el: number): { left: number; right: number; top: number; bottom: number } {
    const cam = this.stage.camera;
    const pose = this.cameraPose(dist, az, el);
    const prevPos = cam.position.clone();
    const prevQ = cam.quaternion.clone();
    cam.position.set(pose.px, pose.py, pose.pz);
    cam.lookAt(pose.lx, pose.ly, pose.lz);
    cam.updateMatrixWorld(true);
    const proj = new Vector3();
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    for (const [x, y, z] of this.islandCorners()) {
      proj.set(x, y, z).project(cam);
      const sx = (proj.x * 0.5 + 0.5) * this.viewW;
      const sy = (-proj.y * 0.5 + 0.5) * this.viewH;
      left = Math.min(left, sx);
      right = Math.max(right, sx);
      top = Math.min(top, sy);
      bottom = Math.max(bottom, sy);
    }
    cam.position.copy(prevPos);
    cam.quaternion.copy(prevQ);
    cam.updateMatrixWorld(true);
    return { left, right, top, bottom };
  }

  private computeFitDist(): number {
    const rect = this.safeRect();
    const key = `${this.viewW}x${this.viewH}|${this.insets.top}|${this.insets.bottom}|${this.isMenu}|${this.photoMode}|${this.size}|${this.az.toFixed(2)}|${this.el.toFixed(2)}`;
    if (key === this.fitKey) return this.fitDist;
    // 留 4px 呼吸边距，避免贴边
    const mx = 4;
    const x0 = rect.x + mx;
    const x1 = rect.x + rect.width - mx;
    const y0 = rect.y + mx;
    const y1 = rect.y + rect.height - mx;
    let lo = 4;
    let hi = 160;
    for (let i = 0; i < 24; i += 1) {
      const mid = (lo + hi) / 2;
      const b = this.boundsAt(mid, this.az, this.el);
      const fits = b.left >= x0 && b.right <= x1 && b.top >= y0 && b.bottom <= y1;
      if (fits) hi = mid;
      else lo = mid;
    }
    this.fitDist = hi;
    this.fitKey = key;
    return hi;
  }

  private applyCamera(): void {
    const cam = this.stage.camera;
    const pose = this.cameraPose(this.dist, this.az, this.el);
    cam.position.set(pose.px, pose.py, pose.pz);
    cam.lookAt(pose.lx, pose.ly, pose.lz);
    cam.updateMatrixWorld(true);
  }

  orbitBy(dx: number, dy: number): void {
    this.az -= dx * 0.0062;
    this.el = Math.max(0.16, Math.min(1.24, this.el + dy * 0.0042));
  }

  /** 缩放倍率（1 = 恰好把整座岛装进安全区；0.62 最近 · 1.5 最远） */
  zoomBy(factor: number): void {
    this.zoomTarget = Math.max(0.62, Math.min(1.5, this.zoomTarget * factor));
  }

  resetCamera(): void {
    this.az = 0.62;
    this.el = 0.84;
    this.zoomTarget = 1;
  }

  getCameraInfo(): { az: number; el: number; dist: number; zoom: number; targetZoom: number } {
    return { az: this.az, el: this.el, dist: this.dist, zoom: this.zoom, targetZoom: this.zoomTarget };
  }

  frameReport(): FrameReport {
    const rect = this.safeRect();
    const b = this.boundsAt(this.dist, this.az, this.el);
    const eps = 1.5;
    const ok =
      b.left >= rect.x - eps &&
      b.right <= rect.x + rect.width + eps &&
      b.top >= rect.y - eps &&
      b.bottom <= rect.y + rect.height + eps;
    return {
      ok,
      narrow: this.viewW < 520,
      viewW: this.viewW,
      viewH: this.viewH,
      safe: rect,
      bounds: b,
      dist: this.dist,
      zoom: this.zoom,
    };
  }

  /** 屏幕坐标（相对 canvas 左上角的 CSS 像素）→ 格子；点在小岛外返回 null */
  pickCell(clientX: number, clientY: number, rect: { left: number; top: number; width: number; height: number }): { x: number; y: number } | null {
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const cam = this.stage.camera;
    const origin = new Vector3(nx, ny, 0.5).unproject(cam);
    const far = new Vector3(nx, ny, 1).unproject(cam);
    const dirV = far.sub(origin).normalize();
    if (Math.abs(dirV.y) < 1e-5) return null;
    const planeY = 0.02;
    const t = (planeY - origin.y) / dirV.y;
    if (t <= 0) return null;
    const wx = origin.x + dirV.x * t;
    const wz = origin.z + dirV.z * t;
    const half = (this.size - 1) / 2;
    const col = Math.round(wx + half);
    const row = Math.round(wz + half);
    if (col < 0 || row < 0 || col >= this.size || row >= this.size) return null;
    return { x: col, y: row };
  }

  /** 世界坐标 → 视口 CSS 像素（供 DOM 飘字定位） */
  projectCell(col: number, row: number, lift = 0.4): { x: number; y: number; visible: boolean } {
    const half = (this.size - 1) / 2;
    const v = new Vector3(col - half, lift, row - half).project(this.stage.camera);
    return { x: (v.x * 0.5 + 0.5) * this.viewW, y: (-v.y * 0.5 + 0.5) * this.viewH, visible: v.z > -1 && v.z < 1 };
  }

  // ------------------------------------------------------------------ 交互高亮

  setHover(cell: { x: number; y: number; valid: boolean } | null): void {
    if (!cell || this.isMenu) {
      this.hoverRing.visible = false;
      return;
    }
    const half = (this.size - 1) / 2;
    this.hoverRing.visible = true;
    this.hoverRing.position.set(cell.x - half, 0.035, cell.y - half);
    (this.hoverRing.material as MeshBasicMaterial).color.setHex(cell.valid ? 0x34d6c0 : 0xff6b5a);
  }

  setSelected(id: number | null): void {
    this.selectedId = id;
    this.selectRing.visible = false;
  }

  // ------------------------------------------------------------------ 事件特效

  emitEvents(events: readonly DioramaEvent[], state: DioramaState): void {
    if (this.reducedMotion) return;
    const half = (state.size - 1) / 2;
    for (const ev of events) {
      if (ev.type === 'place') {
        const def = DIORAMA_ITEM_MAP[ev.item];
        const col = def?.cat === 'building' ? 0xffe08a : def?.cat === 'plant' ? 0x8be08a : 0x7fe3ff;
        this.fx.emit({ position: [ev.x - half, 0.25, ev.y - half], count: 14, color: col, speed: 1.7, spread: 0.85, lifeMs: 620, gravity: -2.6, size: 0.075 });
        this.fx.emit({ position: [ev.x - half, 0.08, ev.y - half], count: 8, color: 0xfff6dc, speed: 0.9, spread: 1, lifeMs: 420, gravity: -0.9, size: 0.06 });
      } else if (ev.type === 'remove') {
        this.fx.emit({ position: [ev.x - half, 0.22, ev.y - half], count: 12, color: 0xd9d2c4, speed: 1.1, spread: 0.9, lifeMs: 480, gravity: -1.2, size: 0.07 });
      } else if (ev.type === 'rotate') {
        this.fx.emit({ position: [ev.x - half, 0.3, ev.y - half], count: 8, color: 0xffe08a, speed: 1.3, spread: 0.8, lifeMs: 420, gravity: -1.4, size: 0.06 });
      } else if (ev.type === 'themeComplete') {
        const cols = [0xff8a5c, 0xffe08a, 0x34d6c0, 0xff8fd0, 0x8ecbff];
        for (let i = 0; i < 5; i += 1) {
          const ang = (i / 5) * Math.PI * 2;
          this.fx.emit({
            position: [Math.cos(ang) * half * 0.55, 0.7 + i * 0.12, Math.sin(ang) * half * 0.55],
            count: 26,
            color: cols[i]!,
            speed: 2.6,
            spread: 1,
            lifeMs: 1400,
            gravity: -1.6,
            size: 0.085,
          });
        }
        this.fx.emit({ position: [0, 0.9, 0], count: 30, color: 0xffe9a8, speed: 3.2, spread: 1, lifeMs: 1500, gravity: -2.2, size: 0.09 });
      }
    }
  }

  emitTap(x: number, y: number, state: DioramaState, ok: boolean): void {
    if (this.reducedMotion) return;
    const half = (state.size - 1) / 2;
    this.fx.emit({
      position: [x - half, 0.2, y - half],
      count: ok ? 7 : 5,
      color: ok ? 0x9ff0ff : 0xff7a66,
      speed: 1.0,
      spread: 0.9,
      lifeMs: 380,
      gravity: -1.5,
      size: 0.06,
    });
  }

  /** 拍照模式取一张当前帧的 PNG dataURL（需在渲染后同步调用） */
  captureFrame(canvas: HTMLCanvasElement): string {
    return canvas.toDataURL('image/png');
  }

  // ------------------------------------------------------------------ 主循环

  sync(state: DioramaState | null, dtMs: number): void {
    const dt = Math.max(0, Math.min(100, dtMs));
    this.clockMs += dt;

    if (state) {
      const tKey = `${state.size}|${state.seed}|${state.terrain.join('')}`;
      if (tKey !== this.terrainKey) {
        this.terrainKey = tKey;
        this.rebuildTerrain(state);
      }
      const iKey = state.items.map((it) => `${it.id}:${it.item}:${it.x}:${it.y}:${it.rot}`).join('|');
      if (iKey !== this.itemsKey) {
        this.itemsKey = iKey;
        this.rebuildItems(state);
      }
      this.size = state.size;

      const look = computeLook(state.timeOfDay, state.weather);
      this.curLook = look;
      this.curHour = state.timeOfDay;
      this.curWeather = state.weather;
      this.curAuto = state.autoCycle;
      const envKey = `${state.timeOfDay.toFixed(2)}|${state.weather}|${Math.round(this.viewW)}x${Math.round(this.viewH)}`;
      if (envKey !== this.lastEnvKey) {
        this.lastEnvKey = envKey;
        this.applyLook(look);
      }
      this.updateWeather(state.weather, dt);
    }

    // 选中光圈
    const sel = state && this.selectedId != null ? state.items.find((it) => it.id === this.selectedId) : null;
    if (sel && !this.isMenu && !this.photoMode) {
      const half = (state!.size - 1) / 2;
      this.selectPulse += dt;
      const s = this.reducedMotion ? 1 : 1 + Math.sin(this.selectPulse * 0.006) * 0.06;
      this.selectRing.visible = true;
      this.selectRing.position.set(sel.x - half, 0.04, sel.y - half);
      this.selectRing.scale.set(s, s, 1);
      (this.selectRing.material as MeshBasicMaterial).opacity = this.reducedMotion ? 0.95 : 0.72 + Math.sin(this.selectPulse * 0.006) * 0.22;
    } else {
      this.selectRing.visible = false;
    }

    // 风车叶片
    if (!this.reducedMotion && this.windmills.length > 0) {
      this.windmillAngle += dt * 0.0011;
      for (const w of this.windmills) w.node.rotation.z = w.baseRotZ + this.windmillAngle;
    }

    // 相机：缩放平滑 + 自动适配
    const k = 1 - Math.exp(-dt / 90);
    this.zoom += (this.zoomTarget - this.zoom) * k;
    const fit = this.computeFitDist();
    this.dist = fit * this.zoom;
    this.applyCamera();
    this.sky.mesh.position.copy(this.stage.camera.position);

    this.fx.update(dt);
  }

  // ------------------------------------------------------------------ 天气粒子

  private updateWeather(weather: Weather, dt: number): void {
    const half = this.size / 2 + 0.75;
    const cap = this.weatherSeed.length / 4;
    if (weather !== this.weatherKind) {
      this.weatherKind = weather;
      if (weather === 'clear') {
        this.weatherCount = 0;
        this.weatherMat.opacity = 0;
      } else if (weather === 'rain') {
        this.weatherCount = Math.floor(cap * 0.92);
        this.weatherMat.opacity = 0.62;
        this.weatherMat.size = 0.075;
        this.weatherMat.color.setHex(0xcfe8ff);
      } else if (weather === 'snow') {
        this.weatherCount = Math.floor(cap * 0.8);
        this.weatherMat.opacity = 0.95;
        this.weatherMat.size = 0.115;
        this.weatherMat.color.setHex(0xffffff);
      } else {
        this.weatherCount = Math.floor(cap * 0.22);
        this.weatherMat.opacity = 0.36;
        this.weatherMat.size = 0.07;
        this.weatherMat.color.setHex(0xfff6e6);
      }
      const pos = this.weatherPos;
      for (let i = 0; i < cap; i += 1) {
        if (i < this.weatherCount) {
          const sx = this.weatherSeed[i * 4]!;
          const sy = this.weatherSeed[i * 4 + 1]!;
          const sz = this.weatherSeed[i * 4 + 2]!;
          pos[i * 3] = (sx * 2 - 1) * half;
          pos[i * 3 + 1] = weather === 'fog' ? 0.15 + sy * 1.9 : 0.2 + sy * 6.4;
          pos[i * 3 + 2] = (sz * 2 - 1) * half;
        } else {
          pos[i * 3 + 1] = -999;
        }
      }
      (this.weatherPoints.geometry as BufferGeometry).setAttribute('position', new BufferAttribute(pos, 3));
      this.weatherPoints.visible = this.weatherCount > 0;
    }
    if (this.weatherCount === 0 || dt <= 0) return;
    const posArr = this.weatherPos;
    const tSec = dt / 1000;
    if (weather === 'rain') {
      for (let i = 0; i < this.weatherCount; i += 1) {
        const s = this.weatherSeed[i * 4 + 3]!;
        posArr[i * 3 + 1] = posArr[i * 3 + 1]! - (6.4 + s * 2.6) * tSec;
        posArr[i * 3] = posArr[i * 3]! + 0.55 * tSec;
        if (posArr[i * 3 + 1]! < 0.02) {
          posArr[i * 3 + 1] = 6.2 + s * 1.6;
          posArr[i * 3] = (this.weatherSeed[i * 4]! * 2 - 1) * half;
          posArr[i * 3 + 2] = (this.weatherSeed[i * 4 + 2]! * 2 - 1) * half;
        }
      }
    } else if (weather === 'snow') {
      const t = this.clockMs * 0.001;
      for (let i = 0; i < this.weatherCount; i += 1) {
        const s = this.weatherSeed[i * 4 + 3]!;
        const ph = this.weatherSeed[i * 4]! * 6.28;
        posArr[i * 3 + 1] = posArr[i * 3 + 1]! - (0.7 + s * 0.75) * tSec;
        posArr[i * 3] = posArr[i * 3]! + Math.sin(t * (0.7 + s * 0.5) + ph) * 0.24 * tSec;
        posArr[i * 3 + 2] = posArr[i * 3 + 2]! + Math.cos(t * 0.5 + ph) * 0.14 * tSec;
        if (posArr[i * 3 + 1]! < 0.02) {
          posArr[i * 3 + 1] = 5.6 + s * 1.6;
          posArr[i * 3] = (this.weatherSeed[i * 4]! * 2 - 1) * half;
          posArr[i * 3 + 2] = (this.weatherSeed[i * 4 + 2]! * 2 - 1) * half;
        }
      }
    } else if (weather === 'fog') {
      const t = this.clockMs * 0.001;
      for (let i = 0; i < this.weatherCount; i += 1) {
        const ph = this.weatherSeed[i * 4]! * 6.28;
        posArr[i * 3] = posArr[i * 3]! + Math.sin(t * 0.35 + ph) * 0.09 * tSec;
        posArr[i * 3 + 1] = posArr[i * 3 + 1]! + Math.sin(t * 0.5 + ph * 1.7) * 0.045 * tSec;
      }
    }
    (this.weatherPoints.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
  }

  // ------------------------------------------------------------------ 调色 / 查询

  /** 移轴景深开关（photoMode 时自动加强，其余按选项） */
  setTiltShift(on: boolean): void {
    this.stage.setTiltShift(on, {
      focus: this.isMenu ? 0.5 : 0.55,
      band: this.photoMode ? 0.1 : 0.13,
      strength: this.photoMode ? 1.35 : 1.0,
    });
  }

  info(): Record<string, unknown> {
    return {
      size: this.size,
      terrainBatches: this.batches.size,
      itemBatches: this.itemMeshes.length,
      windmills: this.windmills.length,
      canonicalMaterials: this.canonicalMats.size,
      weather: this.curWeather,
      timeOfDay: Number(this.curHour.toFixed(2)),
      night: this.curLook ? Number(this.curLook.night.toFixed(2)) : 0,
      lightsOn: this.curLook ? Number(this.curLook.lightsOn.toFixed(2)) : 0,
      autoCycle: this.curAuto,
      camera: this.getCameraInfo(),
      weatherPoints: this.weatherCount,
    };
  }

  dispose(): void {
    this.clearItems();
    for (const b of this.batches.values()) b.dispose();
    this.batches.clear();
    this.stage.scene.remove(this.hoverRing, this.selectRing, this.weatherPoints, this.fx.points, this.sky.mesh);
    if (this.cloudSea) {
      this.stage.scene.remove(this.cloudSea.mesh);
      this.cloudSea.dispose();
      this.cloudSea = null;
    }
    this.hoverRing.geometry.dispose();
    (this.hoverRing.material as Material).dispose();
    this.selectRing.geometry.dispose();
    (this.selectRing.material as Material).dispose();
    this.weatherTex.dispose();
    this.weatherMat.dispose();
    this.sky.dispose();
  }
}

// -------------------------------------------------------------------- 工具函数

function makeDotTexture(size: number, core: number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) / 2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - c) / c;
      const dy = (y - c) / c;
      const d = Math.sqrt(dx * dx + dy * dy);
      let a = Math.max(0, 1 - d);
      a = a * a * (3 - 2 * a);
      a = Math.min(1, a * (1 + core * 2.2));
      const i = (y * size + x) * 4;
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255);
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** 从非索引几何里切一段（group 的 start/count 顶点区间）成独立几何 */
function sliceGeometry(nonIndexed: BufferGeometry, start: number, count: number): BufferGeometry | null {
  const total = nonIndexed.getAttribute('position')?.count ?? 0;
  if (!Number.isFinite(start) || !Number.isFinite(count) || count <= 0) return null;
  const s = Math.max(0, Math.min(total, start));
  const c = Math.max(0, Math.min(total - s, count));
  if (c === 0) return null;
  const out = new BufferGeometry();
  for (const [name, attr] of Object.entries(nonIndexed.attributes)) {
    const itemSize = attr.itemSize;
    const src = attr.array as ArrayLike<number>;
    const sub = new Float32Array(c * itemSize);
    for (let i = 0; i < c * itemSize; i += 1) sub[i] = src[s * itemSize + i] ?? 0;
    out.setAttribute(name, new BufferAttribute(sub, itemSize, attr.normalized));
  }
  return out;
}

function attributeSignature(geo: BufferGeometry | undefined): string {
  if (!geo) return 'empty';
  return Object.keys(geo.attributes).sort().join(',');
}

export function itemDisplayName(id: string, lang: 'zh' | 'en'): string {
  const def = itemDef(id);
  if (!def) return id;
  return lang === 'en' ? def.nameEn : def.name;
}
