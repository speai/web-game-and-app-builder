// 立体推箱（sokoban3d）3D 场景层：三主题微缩房间（炉火木屋 / 苔石庭院 / 极光冰屋）的底座 + 地板与墙块实例批 + 木箱 / 金角木箱 / 目标垫 / 箭头实例批 + 主角小推（代码动画）+ 陈设道具 + 粒子 / 震动。
// 只依赖 @games3d/render 的导出；玩法状态全部来自 @games3d/kernel-sokoban3d。

import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType, type Mesh, type MeshStandardMaterial, type Object3D, type PointsMaterial } from 'three';
import {
  CameraShake,
  FxLayer3D,
  InstancedSceneBatch,
  createSkyDome,
  createTexturedPlane,
  isNarrowAspect,
  type LoadedGlb,
  type SkyColors,
  type SkyDome,
  type Stage3D,
  type TexturedPlaneHandle,
  type Vec3Tuple,
} from '@games3d/render';
import { DIR_DELTA, type Dir, type SokobanEvent, type SokobanState } from '@games3d/kernel-sokoban3d';

export type SokobanAssetMap = Readonly<Record<string, LoadedGlb>>;

interface ThemeLook {
  bg: number;
  fog: number;
  fogDensity: number;
  key: number;
  keyIntensity: number;
  keyPos: Vec3Tuple;
  rim: number;
  rimIntensity: number;
  rimPos: Vec3Tuple;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  envIntensity: number;
  exposure: number;
  bloomStrength: number;
  accent: number;
  dust: number;
  sky: SkyColors;
}

/** 三主题色彩脚本（与 assets-src/sokoban3d/art-bible.md 的 SOKOBAN_LOOKS 一致）。 */
export const SOKOBAN_LOOKS: readonly ThemeLook[] = [
  {
    // 0 炉火木屋 Hearth Cabin：暖橙炉火 + 深胡桃木
    bg: 0x221510,
    fog: 0x3a2618,
    fogDensity: 0.0032,
    key: 0xffd7a0,
    keyIntensity: 1.62,
    keyPos: [4.4, 7.6, 4.8],
    rim: 0xff9648,
    rimIntensity: 0.82,
    rimPos: [-4.2, 3.6, -5.0],
    hemiSky: 0xffe4c2,
    hemiGround: 0x4a2f1c,
    hemiIntensity: 0.44,
    envIntensity: 0.46,
    exposure: 1.06,
    bloomStrength: 0.12,
    accent: 0xffc36a,
    dust: 0xffe4b8,
    sky: { top: 0x1a0f0a, horizon: 0x5a3720, bottom: 0x160d08, sun: 0xffb060, sunDir: [0.35, 0.4, -0.85], glowStrength: 0.9, stars: 0.12, clouds: 0.22, cloudColor: 0xffb070 },
  },
  {
    // 1 苔石庭院 Mossy Courtyard：明亮晨光 + 苔绿石墙
    bg: 0x9cc4b1,
    fog: 0xcfe6d8,
    fogDensity: 0.0026,
    key: 0xfff4d8,
    keyIntensity: 1.5,
    keyPos: [4.8, 8.4, 4.2],
    rim: 0x8fd0a0,
    rimIntensity: 0.62,
    rimPos: [-4.0, 4.2, -5.2],
    hemiSky: 0xeef9f0,
    hemiGround: 0x4d6b46,
    hemiIntensity: 0.46,
    envIntensity: 0.42,
    exposure: 1.0,
    bloomStrength: 0.08,
    accent: 0xffe08a,
    dust: 0xf4ffe8,
    sky: { top: 0x8fc6e8, horizon: 0xf2f7dc, bottom: 0x9cc4a2, sun: 0xfff6d0, sunDir: [0.3, 0.62, -0.72], glowStrength: 0.85, clouds: 0.58, cloudColor: 0xfffaf0 },
  },
  {
    // 2 极光冰屋 Aurora Igloo：极夜深蓝 + 青绿极光
    bg: 0x071120,
    fog: 0x0f2440,
    fogDensity: 0.003,
    key: 0xdcedff,
    keyIntensity: 1.08,
    keyPos: [3.6, 8.0, 5.2],
    rim: 0x4be0c8,
    rimIntensity: 0.82,
    rimPos: [-4.4, 3.4, -4.8],
    hemiSky: 0xbfe6ff,
    hemiGround: 0x234068,
    hemiIntensity: 0.4,
    envIntensity: 0.36,
    exposure: 0.95,
    bloomStrength: 0.1,
    accent: 0x7ff0ff,
    dust: 0xe4f6ff,
    sky: { top: 0x050b1c, horizon: 0x1c4a6e, bottom: 0x060e1e, sun: 0x4be0c8, sunDir: [-0.35, 0.42, -0.84], glowStrength: 1.15, stars: 0.95, clouds: 0.28, cloudColor: 0x4be0c8 },
  },
];

const CHAPTER_KEYS = ['cabin', 'garden', 'igloo'] as const;
/** 地板 / 墙块 GLB 的资源后缀（第三章模型名用 ice 而不是 igloo） */
const TILE_KEYS = ['cabin', 'garden', 'ice'] as const;

export interface CellPoint {
  x: number;
  y: number;
  z: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function dirYaw(d: number): number {
  // 模型正面朝 three +Z：S=0 → 0；R=1 → +90°；U=2 → 180°；L=3 → -90°
  return d === 0 ? Math.PI : d === 1 ? Math.PI / 2 : d === 2 ? 0 : -Math.PI / 2;
}

function shortAngle(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

interface CrateVis {
  x: number;
  z: number;
  /** 采样延迟（ms）：被推动的箱子等主角先贴上去再滑出 */
  delay: number;
}

interface HeroAnim {
  x: number;
  z: number;
  yaw: number;
  hop: number;
  hopDur: number;
  hopDist: number;
  pushing: number;
  celebrate: number;
  sad: number;
}

const FLOOR_CAP = 100;
const WALL_CAP = 100;
const PLINTH_CAP = 180;
const CRATE_CAP = 14;
const GOAL_CAP = 14;
const ARROW_CAP = 10;
const MARGIN = 1.45;
const HERO_STEP_MS = 120;

/** 冰屋地砖 / 墙块在 GLB 里带 0.14~0.16 的灰底自发光 + 纯白雪帽，叠加场景光后整片爆白。
 *  加载后把这两块的自发光关掉、雪帽略压暗，让冰蓝砖面与墙块的层次显出来。 */
function tuneIceTile(root: Object3D): void {
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const raw of mats) {
      const m = raw as MeshStandardMaterial;
      if (!m || !m.name) continue;
      if (m.name === 'WallIce' || m.name === 'FloorIce') {
        m.emissive.setRGB(0, 0, 0);
        m.emissiveIntensity = 0;
        m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, 0.4);
        m.color.multiplyScalar(0.8);
        m.needsUpdate = true;
      } else if (m.name === 'WallIceSnow') {
        m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, 0.35);
        m.color.multiplyScalar(0.8);
        m.needsUpdate = true;
      } else if (m.name === 'WallIceDeep') {
        m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, 0.5);
        m.needsUpdate = true;
      }
    }
  });
}

export class SokobanScene {
  private readonly stage: Stage3D;
  private readonly sky: SkyDome;
  private readonly fx: FxLayer3D;
  private readonly shake = new CameraShake();
  private readonly assets: SokobanAssetMap;

  private readonly floorBatches: InstancedSceneBatch[];
  private readonly wallBatches: InstancedSceneBatch[];
  private readonly plinthBatch: InstancedSceneBatch;
  private readonly crateBatch: InstancedSceneBatch;
  private readonly crateGoldBatch: InstancedSceneBatch;
  private readonly goalBatch: InstancedSceneBatch;
  private readonly arrowBatch: InstancedSceneBatch;
  private readonly heroNode: Object3D;
  /** 每主题陈设节点：键 → 节点（克隆件，共享几何 / 贴图） */
  private readonly deco: Record<string, Object3D[]>;
  /** 0.17.0 画质 2.0：三主题延伸地面（现有主题贴图平铺，替代纯色空底） */
  private grounds: TexturedPlaneHandle[] = [];

  private themeIndex = -1;
  private boardKey = '';
  private width = 0;
  private height = 0;
  private menuMode = false;
  private qualityKey = '';
  private disposed = false;
  private clockMs = 0;

  private hero: HeroAnim = { x: 0, z: 0, yaw: 0, hop: 0, hopDur: HERO_STEP_MS, hopDist: 0, pushing: 0, celebrate: 0, sad: 0 };
  private crates: CrateVis[] = [];
  private prevPlayer = -1;
  private prevBoxes: number[] = [];
  private prevMoves = -1;
  private prevUndos = 0;
  private prevResets = 0;
  private prevPhase = '';
  private hintArrows: { row: number; col: number; dir: number }[] = [];
  private hintUntil = 0;

  private viewW = 390;
  private viewH = 844;
  private aspect = 0.462;
  private narrow = true;
  private fov = 30;
  private elev = (55 * Math.PI) / 180;
  private camDir: [number, number, number] = [0, 0.82, 0.57];
  private camTarget: [number, number, number] = [0, 0.15, 0.85];
  private fitDistance = 16;

  constructor(stage: Stage3D, assets: SokobanAssetMap) {
    this.stage = stage;
    this.assets = assets;
    this.fx = new FxLayer3D(320);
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

    this.sky = createSkyDome(SOKOBAN_LOOKS[0].sky);
    stage.track(this.sky.mesh);
    stage.scene.add(this.sky.mesh);

    const addBatch = (tpl: Object3D, cap: number, name: string): InstancedSceneBatch => {
      const b = new InstancedSceneBatch(tpl, cap, name);
      for (const mesh of b.meshes) {
        stage.track(mesh);
        stage.scene.add(mesh);
      }
      return b;
    };

    tuneIceTile(assets['wall-ice'].scene);
    tuneIceTile(assets['floor-ice'].scene);
    this.floorBatches = TILE_KEYS.map((k) => addBatch(assets[`floor-${k}`].scene, FLOOR_CAP, `Floor-${k}`));
    this.wallBatches = TILE_KEYS.map((k) => addBatch(assets[`wall-${k}`].scene, WALL_CAP, `Wall-${k}`));
    this.plinthBatch = addBatch(assets.plinth.scene, PLINTH_CAP, 'Plinth');
    this.crateBatch = addBatch(assets.crate.scene, CRATE_CAP, 'Crate');
    this.crateGoldBatch = addBatch(assets['crate-gold'].scene, CRATE_CAP, 'CrateGold');
    this.goalBatch = addBatch(assets['goal-pad'].scene, GOAL_CAP, 'GoalPad');
    this.arrowBatch = addBatch(assets['arrow-tile'].scene, ARROW_CAP, 'ArrowTile');

    // 每主题陈设（克隆节点共享几何 / 材质）
    this.heroNode = assets.hero.scene;
    this.heroNode.visible = false;
    stage.track(this.heroNode);
    stage.scene.add(this.heroNode);

    const decoDefs: [string, string][] = [
      ['cabin', 'fireplace'],
      ['cabin', 'bookshelf'],
      ['cabin', 'armchair'],
      ['cabin', 'lantern'],
      ['cabin', 'rug'],
      ['garden', 'fountain'],
      ['garden', 'bench'],
      ['garden', 'lantern-post'],
      ['garden', 'planter'],
      ['igloo', 'igloo-dome'],
      ['igloo', 'ice-crystal'],
      ['igloo', 'snow-pile'],
      ['igloo', 'ice-lantern'],
    ];
    const deco: Record<string, Object3D[]> = { cabin: [], garden: [], igloo: [] };
    for (const [theme, id] of decoDefs) {
      const clones: Object3D[] = [];
      // lantern-post / planter / ice-crystal / snow-pile / ice-lantern 在布局中各放多件
      const copies = id === 'lantern-post' ? 2 : id === 'planter' ? 3 : id === 'ice-crystal' ? 3 : id === 'snow-pile' ? 2 : id === 'ice-lantern' ? 2 : 1;
      for (let c = 0; c < copies; c += 1) {
        const src = assets[id].scene;
        const node = src.clone(true);
        node.visible = false;
        stage.track(node);
        stage.scene.add(node);
        clones.push(node);
      }
      deco[theme].push(...clones);
    }
    this.deco = deco;

    stage.scene.add(this.fx.points);
    stage.track(this.fx.points);

    this.setTheme(0);
    this.setViewport(390, 844, false);
    this.applyQuality();
  }

  // ------------------------------------------------------------------ 基础状态
  onQualityChanged(): void {
    this.applyQuality();
  }

  private applyQuality(): void {
    const q = this.stage.qualityPreset.key;
    if (q === this.qualityKey) return;
    this.qualityKey = q;
    this.fx.setMaxParticles(q === 'ultra' ? 320 : q === 'high' ? 220 : 110);
  }

  setMenuMode(on: boolean): void {
    if (this.menuMode === on) return;
    this.menuMode = on;
    this.fitView();
  }

  setViewport(w: number, h: number, menu = false): void {
    this.viewW = Math.max(1, w);
    this.viewH = Math.max(1, h);
    this.aspect = this.viewW / this.viewH;
    this.narrow = isNarrowAspect(this.aspect);
    this.menuMode = menu;
    this.fitView();
    this.applyCamera(0, true, false);
  }

  reset(): void {
    this.boardKey = '';
    this.prevPlayer = -1;
    this.prevBoxes = [];
    this.prevMoves = -1;
    this.prevUndos = 0;
    this.prevResets = 0;
    this.prevPhase = '';
    this.hintArrows = [];
    this.hintUntil = 0;
    this.hero = { x: 0, z: 0, yaw: 0, hop: 0, hopDur: HERO_STEP_MS, hopDist: 0, pushing: 0, celebrate: 0, sad: 0 };
    this.crates = [];
    this.plinthBatch.commit(0);
    for (const b of this.floorBatches) b.commit(0);
    for (const b of this.wallBatches) b.commit(0);
    this.crateBatch.commit(0);
    this.crateGoldBatch.commit(0);
    this.goalBatch.commit(0);
    this.arrowBatch.commit(0);
    this.heroNode.visible = false;
  }

  private setTheme(chapter: number): void {
    const idx = clamp(Math.floor(chapter), 0, 2);
    if (idx === this.themeIndex) return;
    this.themeIndex = idx;
    const key = CHAPTER_KEYS[idx];
    for (const k of CHAPTER_KEYS) {
      for (const n of this.deco[k]) n.visible = k === key;
    }
    const look = SOKOBAN_LOOKS[idx];
    for (let i = 0; i < this.grounds.length; i += 1) this.grounds[i]!.mesh.visible = i === idx;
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

  /**
   * 0.17.0 画质 2.0：挂载三主题延伸地面（大尺寸平铺贴图平面，位于场景台座底部之下）。
   * 需在资产与共享贴图加载完成后、首帧前 await 调用。
   */
  async initBackdrop(): Promise<void> {
    const scene = this.stage.scene;
    // 0.17.1 画质 2.1：三主题按颗粒大小分别设置 repeat——石板 / 冰砖加密到 15 并降饱和，木地板 12 减轻重复竖缝
    const specs = [
      {
        url: './assets/textures/tex-sokoban3d-wood-planks.jpg',
        normalUrl: './assets/textures/tex-sokoban3d-wood-planks-normal.jpg',
        color: 0xb9a184,
        repeat: 12,
      },
      {
        url: './assets/textures/tex-sokoban3d-stone-cobble.jpg',
        normalUrl: './assets/textures/tex-sokoban3d-stone-cobble-normal.jpg',
        color: 0xaabca4,
        repeat: 15,
      },
      {
        url: './assets/textures/tex-sokoban3d-ice-slab.jpg',
        normalUrl: './assets/textures/tex-sokoban3d-ice-slab-normal.jpg',
        color: 0xa2c0db,
        repeat: 15,
      },
    ];
    const planes = await Promise.all(
      specs.map(({ repeat, ...spec }, i) =>
        createTexturedPlane({
          ...spec,
          name: `SokobanGround-${i}`,
          width: 96,
          height: 96,
          repeatX: repeat,
          repeatY: repeat,
          roughness: 0.92,
          metalness: 0,
          normalScale: 0.9,
          position: [0, -0.38, 0],
        }),
      ),
    );
    this.grounds = planes;
    const idx = clamp(this.themeIndex < 0 ? 0 : this.themeIndex, 0, 2);
    for (let i = 0; i < planes.length; i += 1) {
      const p = planes[i]!;
      p.mesh.visible = i === idx;
      scene.add(p.mesh as unknown as Object3D);
    }
  }

  // ------------------------------------------------------------------ 坐标与布局
  cellX(col: number): number {
    return col - (this.width - 1) / 2;
  }

  cellZ(row: number): number {
    return row - (this.height - 1) / 2;
  }

  cellPoint(row: number, col: number, lift = 0): CellPoint {
    return { x: this.cellX(col), y: lift, z: this.cellZ(row) };
  }

  private buildBoard(state: SokobanState): void {
    this.width = state.width;
    this.height = state.height;
    const W = state.width;
    const H = state.height;
    const halfW = W / 2;
    const halfH = H / 2;
    const theme = this.themeIndex;
    const key = CHAPTER_KEYS[theme] ?? 'cabin';

    // 底座台座：与地板同格点（cellX/cellZ）向外铺 R=2 格，四角切 1 格做倒角
    let pCount = 0;
    const R = 2;
    for (let j = -R; j <= H - 1 + R; j += 1) {
      for (let i = -R; i <= W - 1 + R; i += 1) {
        if (i >= 0 && i < W && j >= 0 && j < H) continue;
        const outerX = i <= -R || i >= W - 1 + R;
        const outerZ = j <= -R || j >= H - 1 + R;
        const offX = i < 0 || i >= W;
        const offZ = j < 0 || j >= H;
        if (offX && offZ && outerX && outerZ) continue;
        if (pCount >= PLINTH_CAP) break;
        this.plinthBatch.setInstancePose(pCount, this.cellX(i), 0, this.cellZ(j), 0, 0, 1);
        pCount += 1;
      }
    }
    this.plinthBatch.commit(pCount);

    // 地板 / 墙块
    const floorB = this.floorBatches[theme];
    const wallB = this.wallBatches[theme];
    let f = 0;
    let w = 0;
    for (let r = 0; r < H; r += 1) {
      for (let c = 0; c < W; c += 1) {
        const isWall = state.walls[r * W + c] === 1;
        const x = this.cellX(c);
        const z = this.cellZ(r);
        if (isWall) {
          if (w < WALL_CAP) {
            // 外圈墙略高一点？保持统一 1.0 比例，仅底部加一层薄基座感由 plinth 提供
            wallB.setInstancePose(w, x, 0, z, 0, 0, 1);
            w += 1;
          }
        } else if (f < FLOOR_CAP) {
          floorB.setInstancePose(f, x, 0, z, 0, 0, 1);
          f += 1;
        }
      }
    }
    floorB.commit(f);
    wallB.commit(w);

    // 陈设布局（相对棋盘半宽 / 半高）
    const d = this.deco;
    const place = (n: Object3D | undefined, x: number, z: number, rotY = 0, scale = 1, y = 0): void => {
      if (!n) return;
      n.position.set(x, y, z);
      n.rotation.set(0, rotY, 0);
      n.scale.setScalar(scale);
    };
    if (key === 'cabin') {
      const [fireplace, bookshelf, armchair, lantern, rug] = d.cabin;
      place(fireplace, 0, -halfH - 0.78, 0, 0.94);
      place(bookshelf, -halfW - 0.95, -halfH + 0.35, 0.72, 1);
      place(armchair, halfW + 0.92, -halfH + 0.55, -0.82, 0.92);
      place(lantern, halfW - 0.95, -halfH - 1.32, 0, 1);
      place(rug, halfW + 1.0, 0.1, Math.PI / 2, 0.8, 0.014);
    } else if (key === 'garden') {
      const [fountain, bench, postA, postB, planterA, planterB, planterC] = d.garden;
      place(fountain, 0.35, -halfH - 1.05, 0, 0.86);
      place(bench, -halfW - 1.05, 0.0, Math.PI / 2, 0.95);
      place(postA, -halfW - 0.45, -halfH - 1.5, 0, 1);
      place(postB, halfW + 0.45, halfH + 1.5, 0, 1);
      place(planterA, halfW + 1.0, -halfH + 0.35, -Math.PI / 2, 0.92);
      place(planterB, halfW + 1.0, 0.55, -Math.PI / 2, 0.92);
      place(planterC, -halfW - 1.0, halfH - 0.4, Math.PI / 2, 0.92);
    } else {
      const [dome, cryA, cryB, cryC, snowA, snowB, lanA, lanB] = d.igloo;
      place(dome, 0, -halfH - 1.0, 0, 0.66);
      place(cryA, -halfW - 0.95, -halfH + 0.45, 0.3, 0.9);
      place(cryB, halfW + 0.95, -halfH + 0.4, -0.5, 0.75);
      place(cryC, -halfW - 0.85, halfH - 0.5, 1.1, 0.66);
      place(snowA, halfW + 0.9, halfH - 0.45, 0.4, 0.85);
      place(snowB, -halfW - 1.1, 0.2, -0.3, 0.72);
      place(lanA, halfW - 0.9, -halfH - 1.32, 0, 1);
      place(lanB, -halfW + 0.85, -halfH - 1.32, 0, 1);
    }
    this.fitView();
  }

  // ------------------------------------------------------------------ 相机取景
  private fitView(): void {
    const narrow = this.narrow;
    const fovDeg = narrow ? 30 : 31;
    const elevDeg = narrow ? (this.menuMode ? 52 : 55) : this.menuMode ? 45 : 48;
    const tanV = Math.tan((fovDeg * Math.PI) / 360);
    const elev = (elevDeg * Math.PI) / 180;
    const dir: [number, number, number] = [0, Math.sin(elev), Math.cos(elev)];
    const up: [number, number, number] = [0, Math.cos(elev), -Math.sin(elev)];
    const T: [number, number, number] = narrow ? [0, 0.1, 0.35] : [0, 0.1, -0.5];
    const xLim = narrow ? 0.95 : 0.93;
    const yLim = narrow ? 0.66 : 0.76;
    const boxX = Math.max(4.2, this.width / 2 + 1.55);
    const boxZ = Math.max(4.2, this.height / 2 + 1.55);
    const ys = [0, 1.85];
    let best = 140;
    for (let dist = 6; dist <= 140; dist += 0.25) {
      let ok = true;
      for (const bx of [-boxX, boxX]) {
        for (const bz of [-boxZ, boxZ]) {
          for (const by of ys) {
            const vx = bx - T[0];
            const vy = by - T[1] - dist * dir[1];
            const vz = bz - T[2] - dist * dir[2];
            const zc = -(vy * dir[1] + vz * dir[2]);
            if (zc <= 0.2) {
              ok = false;
              break;
            }
            const yc = vy * up[1] + vz * up[2];
            if (Math.abs(vx / (zc * tanV * this.aspect)) > xLim || Math.abs(yc / (zc * tanV)) > yLim) {
              ok = false;
              break;
            }
          }
          if (!ok) break;
        }
        if (!ok) break;
      }
      if (ok) {
        best = dist;
        break;
      }
    }
    this.fov = fovDeg;
    this.elev = elev;
    this.camDir = dir;
    this.camTarget = T;
    this.fitDistance = best;
    this.stage.setBaseFov(fovDeg);
  }

  private applyCamera(dtMs: number, snap = false, reducedMotion = false): void {
    const cam = this.stage.camera;
    const [tx, ty, tz] = this.camTarget;
    const [dx, dy, dz] = this.camDir;
    const d = this.fitDistance * (this.menuMode ? 1.035 : 1.0);
    const swayX = this.menuMode ? Math.sin(this.clockMs * 0.00032) * 0.5 : Math.sin(this.clockMs * 0.00018) * 0.05;
    cam.position.set(tx + swayX + dx * d, ty + dy * d, tz + dz * d);
    cam.lookAt(tx + swayX * 0.55, ty, tz);
    cam.fov = this.fov;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    void snap;
    const [sx, sy, sz] = this.shake.update(dtMs, reducedMotion);
    if (sx || sy || sz) {
      cam.position.x += sx;
      cam.position.y += sy;
      cam.position.z += sz;
      cam.updateMatrixWorld();
    }
  }

  // ------------------------------------------------------------------ 提示箭头
  showHintArrows(arrows: { row: number; col: number; dir: number }[], durationMs = 2800): void {
    this.hintArrows = arrows.slice(0, ARROW_CAP).map((a) => ({ ...a }));
    this.hintUntil = this.clockMs + durationMs;
  }

  clearHint(): void {
    this.hintArrows = [];
    this.hintUntil = 0;
  }

  // ------------------------------------------------------------------ 事件触发粒子
  onEvents(events: readonly SokobanEvent[], state: SokobanState, reducedMotion = false): void {
    const look = SOKOBAN_LOOKS[clamp(this.themeIndex, 0, 2)];
    const dust = look.dust;
    const accent = look.accent;
    for (const ev of events) {
      if (ev.type === 'move') {
        const fx0 = this.cellX(ev.from % this.width);
        const fz0 = this.cellZ(Math.floor(ev.from / this.width));
        const tx = this.cellX(ev.to % this.width);
        const tz = this.cellZ(Math.floor(ev.to / this.width));
        this.fx.emit({ position: [fx0, 0.06, fz0], count: 4, color: dust, speed: 0.9, spread: 1, lifeMs: 260, gravity: -0.4, size: 0.55 });
        if (ev.boxId >= 0) {
          const bx = this.cellX(ev.boxTo % this.width);
          const bz = this.cellZ(Math.floor(ev.boxTo / this.width));
          this.fx.emit({ position: [tx, 0.3, tz], count: 5, color: dust, speed: 1.1, spread: 1, lifeMs: 300, gravity: -0.6, size: 0.6 });
          this.fx.emit({ position: [bx, 0.16, bz], count: 8, color: dust, speed: 1.6, spread: 1, lifeMs: 380, gravity: -0.8, size: 0.75 });
          this.shake.add(0.035, reducedMotion);
        }
      } else if (ev.type === 'place') {
        const x = this.cellX(ev.cell % this.width);
        const z = this.cellZ(Math.floor(ev.cell / this.width));
        if (ev.on) {
          this.fx.emit({ position: [x, 0.25, z], count: 18, color: accent, speed: 2.3, spread: 1, lifeMs: 620, gravity: 0.7, size: 1.0 });
          this.fx.emit({ position: [x, 0.3, z], count: 10, color: 0xffffff, speed: 1.7, spread: 1, lifeMs: 480, gravity: 0.2, size: 0.85 });
          this.shake.add(0.06, reducedMotion);
        } else {
          this.fx.emit({ position: [x, 0.3, z], count: 8, color: dust, speed: 1.3, spread: 1, lifeMs: 360, gravity: -0.7, size: 0.7 });
        }
      } else if (ev.type === 'blocked') {
        const px = this.cellX(state.player % this.width);
        const pz = this.cellZ(Math.floor(state.player / this.width));
        const [ddx, ddz] = DIR_DELTA[ev.dir];
        this.fx.emit({ position: [px + ddx * 0.35, 0.35, pz + ddz * 0.35], count: 5, color: 0xd88c7a, speed: 1.2, spread: 1, lifeMs: 280, gravity: -0.8, size: 0.6 });
      } else if (ev.type === 'hint') {
        const px = this.cellX(state.player % this.width);
        const pz = this.cellZ(Math.floor(state.player / this.width));
        this.fx.emit({ position: [px, 0.25, pz], count: 14, color: accent, speed: 1.9, spread: 1, lifeMs: 560, gravity: 0.5, size: 0.95 });
      } else if (ev.type === 'undo' || ev.type === 'reset') {
        const px = this.cellX(state.player % this.width);
        const pz = this.cellZ(Math.floor(state.player / this.width));
        this.fx.emit({ position: [px, 0.3, pz], count: 10, color: 0xbfe8ff, speed: 1.5, spread: 1, lifeMs: 420, gravity: 0.2, size: 0.8 });
      } else if (ev.type === 'won') {
        const px = this.cellX(state.player % this.width);
        const pz = this.cellZ(Math.floor(state.player / this.width));
        this.fx.emit({ position: [px, 0.9, pz], count: 46, color: accent, speed: 3.6, spread: 1, lifeMs: 900, gravity: 1.2, size: 1.3 });
        this.fx.emit({ position: [px, 0.9, pz], count: 26, color: 0xffffff, speed: 2.6, spread: 1, lifeMs: 800, gravity: 0.6, size: 1.05 });
        for (let b = 0; b < state.boxes.length; b += 1) {
          const bx = this.cellX(state.boxes[b] % this.width);
          const bz = this.cellZ(Math.floor(state.boxes[b] / this.width));
          this.fx.emit({ position: [bx, 0.7, bz], count: 12, color: accent, speed: 2.4, spread: 1, lifeMs: 760, gravity: 0.9, size: 1.0 });
        }
        this.shake.add(0.16, reducedMotion);
      } else if (ev.type === 'failed') {
        const px = this.cellX(state.player % this.width);
        const pz = this.cellZ(Math.floor(state.player / this.width));
        this.fx.emit({ position: [px, 0.5, pz], count: 20, color: 0xe0605a, speed: 2.0, spread: 1, lifeMs: 700, gravity: -0.4, size: 1.0 });
        this.shake.add(0.12, reducedMotion);
      }
    }
  }

  // ------------------------------------------------------------------ 每帧同步
  sync(state: SokobanState | null, dtMs: number, opts: { reducedMotion?: boolean } = {}): void {
    const dt = clamp(dtMs, 0, 100);
    this.clockMs += dt;
    const reducedMotion = opts.reducedMotion === true;
    if (state) {
      this.setTheme(state.chapter);
      const key = `${state.id}|${state.width}x${state.height}|${this.themeIndex}|${state.walls.join('')}`;
      if (this.boardKey !== key) {
        this.boardKey = key;
        this.buildBoard(state);
        this.snapToState(state);
      }
      this.updateBoard(state, dt, reducedMotion);
    } else {
      // 无状态：主菜单空房间演示
      this.heroNode.visible = false;
    }
    this.applyCamera(dt, false, reducedMotion);
  }

  private snapToState(state: SokobanState): void {
    const W = state.width;
    this.crates = state.boxes.map((cell) => ({ x: this.cellX(cell % W), z: this.cellZ(Math.floor(cell / W)), delay: 0 }));
    this.hero.x = this.cellX(state.player % W);
    this.hero.z = this.cellZ(Math.floor(state.player / W));
    this.hero.yaw = dirYaw(state.facing);
    this.hero.hop = 0;
    this.hero.pushing = 0;
    this.hero.celebrate = 0;
    this.hero.sad = 0;
    this.prevPlayer = state.player;
    this.prevBoxes = state.boxes.slice();
    this.prevMoves = state.moves;
    this.prevUndos = state.undos;
    this.prevResets = state.resets;
    this.prevPhase = state.phase;
  }

  private updateBoard(state: SokobanState, dt: number, reducedMotion: boolean): void {
    const W = state.width;
    const H = state.height;
    const look = SOKOBAN_LOOKS[clamp(this.themeIndex, 0, 2)];

    // 回溯 / 重置 / 新局：直接吸附
    const snap =
      state.moves < this.prevMoves ||
      state.undos !== this.prevUndos ||
      state.resets !== this.prevResets ||
      state.boxes.length !== this.crates.length ||
      state.boxes.some((c, i) => Math.abs(c % W - this.prevBoxes[i] % W) > 1 || Math.abs(Math.floor(c / W) - Math.floor(this.prevBoxes[i] / W)) > 1);

    const playerMoved = state.player !== this.prevPlayer && state.phase === 'playing' && state.moves === this.prevMoves + 1;
    const pushedBoxId = playerMoved ? this.lastPushedBoxId(state) : -1;

    if (snap) {
      this.snapToState(state);
    } else {
      if (playerMoved) {
        this.hero.hop = 0.0001;
        this.hero.hopDur = HERO_STEP_MS;
        this.hero.pushing = pushedBoxId >= 0 ? 1 : 0;
      }
      this.hero.yaw += shortAngle(this.hero.yaw, dirYaw(state.facing)) * Math.min(1, dt / 55);
      if (pushedBoxId >= 0 && this.crates[pushedBoxId]) this.crates[pushedBoxId].delay = 34;
    }

    // 箱子朝向目标位置缓动
    for (let i = 0; i < state.boxes.length; i += 1) {
      const c = this.crates[i];
      if (!c) continue;
      const tx = this.cellX(state.boxes[i] % W);
      const tz = this.cellZ(Math.floor(state.boxes[i] / W));
      if (c.delay > 0) {
        c.delay = Math.max(0, c.delay - dt);
      } else if (snap) {
        c.x = tx;
        c.z = tz;
      } else {
        const k = 1 - Math.exp(-dt / 38);
        c.x += (tx - c.x) * k;
        c.z += (tz - c.z) * k;
        if (Math.abs(tx - c.x) < 0.0015 && Math.abs(tz - c.z) < 0.0015) {
          c.x = tx;
          c.z = tz;
        }
      }
    }

    // 主角动画
    const hx = this.cellX(state.player % W);
    const hz = this.cellZ(Math.floor(state.player / W));
    if (state.phase === 'playing') {
      const k = 1 - Math.exp(-dt / 30);
      this.hero.x += (hx - this.hero.x) * k;
      this.hero.z += (hz - this.hero.z) * k;
      if (Math.abs(hx - this.hero.x) < 0.001 && Math.abs(hz - this.hero.z) < 0.001) {
        this.hero.x = hx;
        this.hero.z = hz;
      }
      if (state.moves === 0 || snap) {
        this.hero.x = hx;
        this.hero.z = hz;
      }
      if (this.hero.hop > 0) {
        this.hero.hop += dt;
        if (this.hero.hop >= this.hero.hopDur) this.hero.hop = 0;
      }
      this.hero.pushing = Math.max(0, this.hero.pushing - dt / 240);
      this.hero.celebrate = 0;
      this.hero.sad = 0;
    } else if (state.phase === 'won') {
      this.hero.x = hx;
      this.hero.z = hz;
      this.hero.celebrate += dt;
      this.hero.pushing = 0;
      this.hero.sad = 0;
    } else if (state.phase === 'failed') {
      this.hero.x = hx;
      this.hero.z = hz;
      this.hero.sad = Math.min(1, this.hero.sad + dt / 300);
      this.hero.pushing = 0;
    }

    // 主角度数：移动弹跳 / 推动前倾 / 通关转圈跳跃 / 失败低头
    const hopT = this.hero.hop > 0 ? this.hero.hop / this.hero.hopDur : 0;
    const hopY = !reducedMotion && this.hero.hop > 0 ? Math.sin(hopT * Math.PI) * 0.14 : 0;
    const idleBob = reducedMotion ? 0 : Math.sin(this.clockMs * 0.0028) * 0.014;
    const cel = reducedMotion ? 0 : this.hero.celebrate;
    const celHop = cel > 0 ? Math.abs(Math.sin(cel * 0.008)) * 0.32 * Math.max(0, 1 - cel / 2600) : 0;
    const spin = cel > 0 ? Math.min(1, cel / 520) * Math.PI * 2 : 0;
    const pushLean = this.hero.pushing * 0.24;
    const sadTilt = this.hero.sad * 0.2;
    const node = this.heroNode;
    node.visible = true;
    node.position.set(this.hero.x, hopY + celHop + idleBob, this.hero.z);
    node.rotation.set(pushLean + sadTilt, this.hero.yaw + spin, 0);
    const squash = hopY > 0.02 ? 1 + Math.sin(hopT * Math.PI) * 0.035 : 1;
    node.scale.set(1, squash, 1);

    // 目标垫 + 箱子 + 箭头
    let gCount = 0;
    let cCount = 0;
    let goldCount = 0;
    const pulse = reducedMotion ? 1 : 1 + Math.sin(this.clockMs * 0.0042) * 0.045;
    for (let i = 0; i < state.goals.length; i += 1) {
      const cell = state.goals[i];
      const gx = this.cellX(cell % W);
      const gz = this.cellZ(Math.floor(cell / W));
      const occupied = state.boxes.some((b) => b === cell);
      if (gCount < GOAL_CAP) {
        this.goalBatch.setInstancePose(gCount, gx, 0.012, gz, 0, this.clockMs * 0.0006 + i, occupied ? 1.0 : pulse);
        gCount += 1;
      }
    }
    this.goalBatch.commit(gCount);

    for (let i = 0; i < state.boxes.length; i += 1) {
      const c = this.crates[i];
      if (!c) continue;
      const on = state.boxOnGoal[i] === true;
      const settle = 1 + (on && !reducedMotion ? Math.sin(this.clockMs * 0.004 + i * 1.7) * 0.012 : 0);
      if (on) {
        if (goldCount < CRATE_CAP) {
          this.crateGoldBatch.setInstancePose(goldCount, c.x, 0, c.z, 0, 0, settle);
          goldCount += 1;
        }
      } else if (cCount < CRATE_CAP) {
        this.crateBatch.setInstancePose(cCount, c.x, 0, c.z, 0, 0, 1);
        cCount += 1;
      }
    }
    this.crateBatch.commit(cCount);
    this.crateGoldBatch.commit(goldCount);

    // 提示箭头
    let aCount = 0;
    if (this.hintArrows.length > 0 && this.clockMs <= this.hintUntil) {
      const life = (this.hintUntil - this.clockMs) / 1000;
      const fade = clamp(life / 0.5, 0, 1);
      const ap = reducedMotion ? 1 : 1 + Math.sin(this.clockMs * 0.0075) * 0.1;
      for (const a of this.hintArrows) {
        if (aCount >= ARROW_CAP) break;
        if (a.row < 0 || a.col < 0 || a.row >= H || a.col >= W) continue;
        const x = this.cellX(a.col);
        const z = this.cellZ(a.row);
        this.arrowBatch.setInstancePose(aCount, x, 0.06, z, 0, dirYaw(a.dir), ap * fade);
        aCount += 1;
      }
    }
    this.arrowBatch.commit(aCount);
    void look;

    this.fx.update(dt);

    // 帧末记账
    this.prevPlayer = state.player;
    this.prevBoxes = state.boxes.slice();
    this.prevMoves = state.moves;
    this.prevUndos = state.undos;
    this.prevResets = state.resets;
    this.prevPhase = state.phase;
  }

  private lastPushedBoxId(state: SokobanState): number {
    const dx = DIR_DELTA[state.facing][0];
    const dz = DIR_DELTA[state.facing][1];
    const pr = Math.floor(state.player / state.width);
    const pc = state.player % state.width;
    const tr = pr + dz;
    const tc = pc + dx;
    if (tr < 0 || tc < 0 || tr >= state.height || tc >= state.width) return -1;
    const from = tr * state.width + tc;
    for (let i = 0; i < state.boxes.length; i += 1) {
      if (this.prevBoxes[i] === from && state.boxes[i] !== from) return i;
    }
    return -1;
  }

  // ------------------------------------------------------------------ 投影与自检
  projectCell(row: number, col: number, lift = 0.3): { x: number; y: number; visible: boolean } {
    const p = this.stage.projectToView(this.cellX(col), lift, this.cellZ(row));
    return { x: p.x, y: p.y, visible: p.visible };
  }

  projectWorld(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const p = this.stage.projectToView(x, y, z);
    return { x: p.x, y: p.y, visible: p.visible };
  }

  frameReport(): { ok: boolean; safe: { x: number; y: number; width: number; height: number }; narrow: boolean; theme: number } {
    const bx = Math.max(1.2, this.width / 2 + 1.15);
    const bz = Math.max(1.2, this.height / 2 + 1.15);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let visible = true;
    for (const x of [-bx, bx]) {
      for (const z of [-bz, bz]) {
        for (const y of [0.05, 1.3]) {
          const p = this.stage.projectToView(x, y, z);
          if (!p.visible) visible = false;
          minX = Math.min(minX, p.x);
          maxX = Math.max(maxX, p.x);
          minY = Math.min(minY, p.y);
          maxY = Math.max(maxY, p.y);
        }
      }
    }
    const width = maxX - minX;
    const height = maxY - minY;
    const inside = visible && minX >= -1 && maxX <= this.viewW + 1 && minY >= -1 && maxY <= this.viewH + 1;
    const relW = width / this.viewW;
    const relH = height / this.viewH;
    const big = this.narrow ? relW >= 0.62 : relH >= 0.5 || relW >= 0.62;
    const safe = { x: Math.round(Math.max(0, minX)), y: Math.round(Math.max(0, minY)), width: Math.round(width), height: Math.round(height) };
    return { ok: inside && big, safe, narrow: this.narrow, theme: this.themeIndex, };
  }

  info(): {
    theme: number;
    calls: number;
    triangles: number;
    narrow: boolean;
    fov: number;
    elevationDeg: number;
    distance: number;
    width: number;
    height: number;
    boxes: number;
    menu: boolean;
  } {
    const st = this.stage.getStats();
    return {
      theme: this.themeIndex,
      calls: st.calls,
      triangles: st.triangles,
      narrow: this.narrow,
      fov: Math.round(this.fov * 10) / 10,
      elevationDeg: Math.round((this.elev * 180) / Math.PI),
      distance: Math.round(this.fitDistance * 10) / 10,
      width: this.width,
      height: this.height,
      boxes: this.crates.length,
      menu: this.menuMode,
    };
  }

  getStats(): { calls: number; triangles: number } {
    const st = this.stage.getStats();
    return { calls: st.calls, triangles: st.triangles };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.sky.dispose();
    for (const b of this.floorBatches) b.dispose();
    for (const b of this.wallBatches) b.dispose();
    this.plinthBatch.dispose();
    this.crateBatch.dispose();
    this.crateGoldBatch.dispose();
    this.goalBatch.dispose();
    this.arrowBatch.dispose();
    for (const g of this.grounds) g.dispose();
    this.grounds = [];
    this.fx.dispose();
  }
}