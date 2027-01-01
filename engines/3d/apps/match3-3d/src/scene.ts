// 宝石三消（match3-3d）3D 场景层：三章甜品世界（糖果庭院 / 冰霜工坊 / 星夜甜品台）的托盘 + 环境远景 + 7×7 平铺宝石实例批 + 金环提示 + 粒子 / 震动。
// 只依赖 @games3d/render；玩法状态全部来自 @games3d/kernel-match3-3d。
// 49 颗宝石用 7 个 InstancedSceneBatch（6 色 + 彩虹）绘制：每型 3 个 primitive = 21 次 draw call，而不是 49 × 3 = 147 次。

import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType, type PointsMaterial } from 'three';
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
} from '@games3d/render';
import {
  MATCH3_SIZE,
  type Coord,
  type GemSpecial,
  type GemType,
  type Match3Event,
  type Match3State,
} from '@games3d/kernel-match3-3d';

export interface Match3Assets {
  /** 0..5 = 红 / 橙 / 黄 / 绿 / 蓝 / 紫 */
  gems: LoadedGlb[];
  rainbow: LoadedGlb;
  ring: LoadedGlb;
  trays: [LoadedGlb, LoadedGlb, LoadedGlb];
  envs: [LoadedGlb, LoadedGlb, LoadedGlb];
  jar: LoadedGlb;
}

type Obj = LoadedGlb['scene'];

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
  sky: SkyColors;
}

export const MATCH3_LOOKS: readonly ThemeLook[] = [
  {
    // 0 糖果庭院 Candy Courtyard：明亮粉奶油 + 暖阳（0.16.0 加深天空与阴影对比，避免棋盘/宝石发白发平）
    bg: 0xffc4dc,
    fog: 0xffd6e8,
    fogDensity: 0.0022,
    key: 0xfff2de,
    keyIntensity: 1.25,
    keyPos: [-6, 15, 10],
    rim: 0xff8fbc,
    rimIntensity: 0.85,
    rimPos: [8, 7, 2],
    hemiSky: 0xffe8f4,
    hemiGround: 0xff9cc0,
    hemiIntensity: 0.3,
    envIntensity: 0.26,
    exposure: 0.95,
    bloomStrength: 0.07,
    sky: { top: 0xff6fa8, horizon: 0xffe2d2, bottom: 0xffc2dc, sun: 0xfff5c4, sunDir: [-0.35, 0.5, -0.8], stars: 0.06, clouds: 0.5, cloudColor: 0xfff3f7 },
  },
  {
    // 1 冰霜工坊 Frost Workshop：通透冰蓝 + 冷白高光
    bg: 0xcfeaff,
    fog: 0xe8f5ff,
    fogDensity: 0.002,
    key: 0xf4faff,
    keyIntensity: 1.38,
    keyPos: [5, 16, 9],
    rim: 0x7fd8ff,
    rimIntensity: 0.8,
    rimPos: [-8, 7, 2],
    hemiSky: 0xecf8ff,
    hemiGround: 0x9cc8ec,
    hemiIntensity: 0.4,
    envIntensity: 0.32,
    exposure: 0.98,
    bloomStrength: 0.09,
    sky: { top: 0x66b3ff, horizon: 0xdff2ff, bottom: 0xf2fbff, sun: 0xffffff, sunDir: [0.3, 0.55, -0.78], stars: 0.08, clouds: 0.52, cloudColor: 0xffffff },
  },
  {
    // 2 星夜甜品台 Starlit Dessert Bar：深靛夜空 + 暖金灯串
    bg: 0x150f36,
    fog: 0x231a58,
    fogDensity: 0.0022,
    key: 0xe4dcff,
    keyIntensity: 1.3,
    keyPos: [-5, 15, 9],
    rim: 0xffb85e,
    rimIntensity: 0.9,
    rimPos: [8, 7, 2],
    hemiSky: 0x9ea6ff,
    hemiGround: 0x2c2362,
    hemiIntensity: 0.5,
    envIntensity: 0.34,
    exposure: 1.02,
    bloomStrength: 0.2,
    sky: { top: 0x070a26, horizon: 0x3b2a90, bottom: 0x110e2e, sun: 0xffe3a6, sunDir: [0.4, 0.4, -0.82], stars: 0.92, clouds: 0.34, cloudColor: 0x8d7fe8 },
  },
];

const CELL = 1.2;
const GEM_Y = 0.255;
const GEM_SCALE = 1.14;
const HALF = (MATCH3_SIZE - 1) / 2;
const PI = Math.PI;
const TILT_X = -PI / 2;
export const GEM_COLORS: readonly number[] = [0xff3355, 0xff9a2e, 0xffe04a, 0x2fe07a, 0x4a9bff, 0xb56bff, 0xffffff];

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = clamp(t, 0, 1);
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const smooth = (t: number): number => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

export const cellX = (col: number): number => (col - HALF) * CELL;
export const cellZ = (row: number): number => (row - HALF) * CELL;

interface CellVis {
  id: number;
  type: GemType;
  special: GemSpecial;
  anim: 'none' | 'swap' | 'fall' | 'spawn' | 'reject';
  t: number;
  dur: number;
  fromR: number;
  fromC: number;
}

interface PopFx {
  type: number;
  x: number;
  y: number;
  z: number;
  age: number;
  dur: number;
  rot: number;
}

const POP_CAP = 10;
const RING_CAP = 72;

export class Match3Scene {
  private readonly stage: Stage3D;
  private readonly sky: SkyDome;
  private readonly fx: FxLayer3D;
  private readonly shake = new CameraShake();
  private readonly trayNodes: Obj[];
  private readonly envNodes: Obj[];
  private readonly jarNode: Obj;
  /** 0..5 六色，6 = 彩虹 */
  private readonly gemBatches: InstancedSceneBatch[];
  private readonly popBatches: InstancedSceneBatch[];
  private readonly ringBatch: InstancedSceneBatch;

  private readonly cells: (CellVis | null)[] = new Array(MATCH3_SIZE * MATCH3_SIZE).fill(null);
  private readonly lastPos = new Map<number, Coord>();
  private readonly fallFrom = new Map<number, number>();
  private readonly pops: PopFx[] = [];
  /** 0.17.0 画质 2.0：三章延伸台面（现有主题贴图平铺，替换纯色背景空底） */
  private grounds: TexturedPlaneHandle[] = [];

  private selected: Coord | null = null;
  private hintPair: { a: Coord; b: Coord; until: number } | null = null;
  private clockMs = 0;
  private themeIndex = -1;
  private menuMode = false;
  private qualityKey = '';
  private disposed = false;

  private viewW = 390;
  private viewH = 844;
  private aspect = 0.462;
  private narrow = true;
  private fov = 30;
  private elev = (60 * PI) / 180;
  private camDir: [number, number, number] = [0, 0.866, 0.5];
  private camTarget: [number, number, number] = [0, 0.25, 0.95];
  private fitDistance = 40;

  constructor(stage: Stage3D, assets: Match3Assets) {
    this.stage = stage;
    this.fx = new FxLayer3D(320);
    // 柔和圆形光点贴图：把 PointsMaterial 的硬边方块换成径向衰减的星屑光斑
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
    this.sky = createSkyDome(MATCH3_LOOKS[0].sky);
    stage.track(this.sky.mesh);
    stage.scene.add(this.sky.mesh);

    // 三套托盘 + 三套远景（按章节切换可见性；共用几何 / 贴图）
    this.trayNodes = assets.trays.map((t, i) => {
      const node = t.scene;
      node.visible = i === 0;
      stage.track(node);
      stage.scene.add(node);
      return node;
    });
    this.envNodes = assets.envs.map((e, i) => {
      const node = e.scene;
      node.visible = i === 0;
      stage.track(node);
      stage.scene.add(node);
      return node;
    });
    this.jarNode = assets.jar.scene;
    this.jarNode.visible = false;
    this.jarNode.position.set(6.05, 0.05, 0.6);
    this.jarNode.scale.set(1.05, 1.05, 1.05);
    stage.track(this.jarNode);
    stage.scene.add(this.jarNode);

    // 宝石实例批：每型 3 个 primitive；容量 49 + 冗余
    this.gemBatches = [];
    for (let t = 0; t < 7; t += 1) {
      const tpl = t === 6 ? assets.rainbow.scene : assets.gems[t].scene;
      const batch = new InstancedSceneBatch(tpl, 49, `Gems${t}`);
      for (const mesh of batch.meshes) {
        stage.track(mesh);
        stage.scene.add(mesh);
      }
      this.gemBatches.push(batch);
    }
    this.popBatches = [];
    for (let t = 0; t < 7; t += 1) {
      const tpl = t === 6 ? assets.rainbow.scene : assets.gems[t].scene;
      const batch = new InstancedSceneBatch(tpl, POP_CAP, `Pop${t}`);
      for (const mesh of batch.meshes) {
        stage.track(mesh);
        stage.scene.add(mesh);
      }
      this.popBatches.push(batch);
    }
    this.ringBatch = new InstancedSceneBatch(assets.ring.scene, RING_CAP, 'Ring');
    for (const mesh of this.ringBatch.meshes) {
      stage.track(mesh);
      stage.scene.add(mesh);
    }

    stage.scene.add(this.fx.points);
    stage.track(this.fx.points);

    this.setTheme(0);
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
    this.fx.setMaxParticles(q === 'ultra' ? 320 : q === 'high' ? 220 : 110);
  }

  setMenuMode(on: boolean): void {
    if (this.menuMode === on) return;
    this.menuMode = on;
    this.jarNode.visible = on;
    this.fitView();
  }

  setViewport(w: number, h: number, menu = false): void {
    this.viewW = Math.max(1, w);
    this.viewH = Math.max(1, h);
    this.aspect = this.viewW / this.viewH;
    this.narrow = isNarrowAspect(this.aspect);
    this.menuMode = menu;
    this.fitView();
    this.applyCamera(0, true);
  }

  /** 清空棋盘可视状态（开新局 / 回主菜单时调用）。 */
  reset(): void {
    for (let i = 0; i < this.cells.length; i += 1) this.cells[i] = null;
    this.lastPos.clear();
    this.fallFrom.clear();
    this.pops.length = 0;
    this.selected = null;
    this.hintPair = null;
    for (const b of this.gemBatches) b.commit(0);
    for (const b of this.popBatches) b.commit(0);
    this.ringBatch.commit(0);
  }

  setSelected(sel: Coord | null): void {
    this.selected = sel ? { row: sel.row, col: sel.col } : null;
  }

  showHint(a: Coord, b: Coord, durationMs = 2600): void {
    this.hintPair = { a: { row: a.row, col: a.col }, b: { row: b.row, col: b.col }, until: this.clockMs + durationMs };
  }

  clearHint(): void {
    this.hintPair = null;
  }

  private setTheme(chapter: number): void {
    const idx = clamp(Math.floor(chapter), 0, 2);
    if (idx === this.themeIndex) return;
    this.themeIndex = idx;
    this.trayNodes.forEach((n, i) => {
      n.visible = i === idx;
    });
    this.envNodes.forEach((n, i) => {
      n.visible = i === idx;
    });
    for (let i = 0; i < this.grounds.length; i += 1) this.grounds[i]!.mesh.visible = i === idx;
    const look = MATCH3_LOOKS[idx];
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
   * 0.17.0 画质 2.0：挂载三章延伸台面（大尺寸平铺贴图平面，位于托盘底部之下）。
   * 需在资产加载完成后、首帧前 await 调用。
   */
  async initBackdrop(): Promise<void> {
    const scene = this.stage.scene as unknown as Obj;
    const specs = [
      {
        url: './assets/textures/tex-match3-3d-candy.jpg',
        normalUrl: './assets/textures/tex-match3-3d-candy-normal.jpg',
        color: 0xdfc9d8,
      },
      {
        url: './assets/textures/tex-match3-3d-ice.jpg',
        normalUrl: './assets/textures/tex-match3-3d-ice-normal.jpg',
        color: 0xc6daee,
      },
      {
        url: './assets/textures/tex-match3-3d-night.jpg',
        normalUrl: './assets/textures/tex-match3-3d-night-normal.jpg',
        color: 0x5c5798,
      },
    ];
    const planes = await Promise.all(
      specs.map((spec, i) =>
        createTexturedPlane({
          ...spec,
          name: `Match3Ground-${i}`,
          width: 90,
          height: 90,
          repeatX: 12,
          repeatY: 12,
          roughness: 0.9,
          metalness: 0,
          normalScale: 0.85,
          position: [0, -0.58, 0],
        }),
      ),
    );
    this.grounds = planes;
    const idx = clamp(this.themeIndex < 0 ? 0 : this.themeIndex, 0, 2);
    for (let i = 0; i < planes.length; i += 1) {
      planes[i]!.mesh.visible = i === idx;
      scene.add(planes[i]!.mesh as unknown as Obj);
    }
  }

  // ------------------------------------------------------------------ 相机取景
  /** 让 7×7 托盘 + 宝石 + 抬升余量完整落在视口安全区内：按竖屏（宽度受限）/ 横屏（高度受限）二分出最小距离。 */
  private fitView(): void {
    const narrow = this.narrow;
    const fovDeg = narrow ? 30 : 31;
    const elevDeg = narrow ? (this.menuMode ? 56 : 60) : this.menuMode ? 46 : 50;
    const tanV = Math.tan((fovDeg * PI) / 360);
    const elev = (elevDeg * PI) / 180;
    const dir: [number, number, number] = [0, Math.sin(elev), Math.cos(elev)];
    const up: [number, number, number] = [0, Math.cos(elev), -Math.sin(elev)];
    const T: [number, number, number] = narrow ? [0, 0.25, 1.0] : [0, 0.25, -0.7];
    const xLim = narrow ? 0.955 : 0.92;
    const yLim = narrow ? 0.64 : 0.78;
    const boxX = 5.58;
    const boxZ = 5.58;
    const ys = [0, 1.35];
    let best = 140;
    for (let d = 7; d <= 140; d += 0.25) {
      let ok = true;
      for (const bx of [-boxX, boxX]) {
        for (const bz of [-boxZ, boxZ]) {
          for (const by of ys) {
            const vx = bx - T[0];
            const vy = by - T[1] - d * dir[1];
            const vz = bz - T[2] - d * dir[2];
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
        best = d;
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
    const d = this.fitDistance * (this.menuMode ? 1.0 : 1.0);
    const swayX = this.menuMode ? Math.sin(this.clockMs * 0.00032) * 0.45 : Math.sin(this.clockMs * 0.00018) * 0.06;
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

  // ------------------------------------------------------------------ 事件 → 动画线索 / 粒子
  onEvent(ev: Match3Event, reducedMotion = false): void {
    switch (ev.type) {
      case 'fall':
        for (const m of ev.moves) this.fallFrom.set(m.id, m.fromRow);
        break;
      case 'swap':
        this.spark(ev.a, 0xfff6da, 4, 1.2);
        this.spark(ev.b, 0xfff6da, 4, 1.2);
        break;
      case 'swapBack': {
        this.shake.add(0.06, reducedMotion);
        const ia = ev.a.row * MATCH3_SIZE + ev.a.col;
        const ib = ev.b.row * MATCH3_SIZE + ev.b.col;
        for (const idx of [ia, ib]) {
          const v = this.cells[idx];
          if (v) {
            v.anim = 'reject';
            v.t = 0;
            v.dur = 260;
            v.fromC = idx % MATCH3_SIZE;
            v.fromR = Math.floor(idx / MATCH3_SIZE);
          }
        }
        break;
      }
      case 'clear': {
        const big = ev.chain > 1 || ev.cells.length >= 5;
        for (const c of ev.cells) {
          const t = c.special === 'rainbow' ? 6 : c.type;
          const x = cellX(c.col);
          const z = cellZ(c.row);
          this.pops.push({ type: t, x, y: GEM_Y, z, age: 0, dur: big ? 260 : 210, rot: this.clockMs * 0.004 + c.row });
          this.fx.emit({
            position: [x, GEM_Y + 0.1, z],
            count: big ? 14 : 9,
            color: GEM_COLORS[t] ?? 0xffffff,
            speed: big ? 3.4 : 2.6,
            spread: 1,
            lifeMs: big ? 560 : 440,
            gravity: -3.5,
            size: big ? 1.45 : 1.15,
          });
          if (c.special !== 'none') {
            this.fx.emit({ position: [x, GEM_Y + 0.2, z], count: 16, color: 0xffe27a, speed: 4.2, spread: 1, lifeMs: 620, gravity: -1.5, size: 1.45 });
          }
        }
        if (ev.chain >= 2) this.shake.add(Math.min(0.2, 0.06 + ev.chain * 0.03), reducedMotion);
        break;
      }
      case 'special': {
        if (ev.kind === 'row' || ev.kind === 'col') {
          for (let k = 0; k < MATCH3_SIZE; k += 1) {
            const r = ev.kind === 'col' ? k : ev.row;
            const c = ev.kind === 'row' ? k : ev.col;
            this.fx.emit({ position: [cellX(c), 0.55, cellZ(r)], count: 5, color: 0xffe680, speed: 2.4, spread: 1, lifeMs: 420, gravity: -1, size: 1.25 });
          }
          this.shake.add(0.12, reducedMotion);
        } else if (ev.kind === 'bomb') {
          this.fx.emit({ position: [cellX(ev.col), 0.6, cellZ(ev.row)], count: 36, color: 0xffb347, speed: 5.6, spread: 1, lifeMs: 640, gravity: -2, size: 1.55 });
          this.fx.emit({ position: [cellX(ev.col), 0.6, cellZ(ev.row)], count: 18, color: 0xffffff, speed: 3.2, spread: 1, lifeMs: 480, gravity: 0, size: 1.25 });
          this.shake.add(0.22, reducedMotion);
        } else {
          for (let k = 0; k < 7; k += 1) {
            this.fx.emit({ position: [cellX(ev.col), 0.7, cellZ(ev.row)], count: 9, color: GEM_COLORS[k], speed: 3.6 + k * 0.25, spread: 1, lifeMs: 700, gravity: -1.4, size: 1.45 });
          }
          this.shake.add(0.16, reducedMotion);
        }
        break;
      }
      case 'specialCreate':
        this.fx.emit({ position: [cellX(ev.col), 0.55, cellZ(ev.row)], count: 22, color: 0xfff0b0, speed: 3.2, spread: 1, lifeMs: 560, gravity: 0.6, size: 1.55 });
        break;
      case 'shuffle': {
        for (let k = 0; k < 12; k += 1) {
          const r = (k * 5 + 1) % MATCH3_SIZE;
          const c = (k * 3 + 2) % MATCH3_SIZE;
          this.fx.emit({ position: [cellX(c), 0.5, cellZ(r)], count: 8, color: GEM_COLORS[k % 6], speed: 2.6, spread: 1, lifeMs: 480, gravity: -1, size: 1.15 });
        }
        this.shake.add(0.08, reducedMotion);
        break;
      }
      case 'endlessUp':
        this.fx.emit({ position: [0, 0.9, 0], count: 42, color: 0xffd76a, speed: 5.2, spread: 1, lifeMs: 820, gravity: -1.6, size: 1.55 });
        this.fx.emit({ position: [0, 0.9, 0], count: 24, color: 0xff8fc4, speed: 3.8, spread: 1, lifeMs: 760, gravity: -1.2, size: 1.35 });
        this.shake.add(0.14, reducedMotion);
        break;
      default:
        break;
    }
  }

  spark(at: Coord, color: number, count: number, speed: number): void {
    this.fx.emit({ position: [cellX(at.col), GEM_Y + 0.2, cellZ(at.row)], count, color, speed, spread: 1, lifeMs: 300, gravity: -1, size: 0.95 });
  }

  // ------------------------------------------------------------------ 每帧同步
  sync(state: Match3State, dtMs: number, opts: { reducedMotion: boolean } = { reducedMotion: false }): void {
    if (this.disposed) return;
    const dt = clamp(dtMs, 0, 100);
    this.clockMs += dt;
    this.setTheme(state.chapter);
    this.syncBoard(state, dt);
    this.renderBatches();
    this.updatePops(dt);

    // 环境轻微呼吸
    const env = this.envNodes[this.themeIndex];
    if (env) {
      env.position.x = Math.sin(this.clockMs * 0.00022) * 0.3;
      env.position.y = Math.sin(this.clockMs * 0.0004) * 0.12;
    }
    if (this.jarNode.visible) {
      this.jarNode.rotation.y = this.clockMs * 0.0006;
      this.jarNode.position.y = 0.05 + Math.sin(this.clockMs * 0.002) * 0.07;
    }
    this.fx.update(dtMs);
    this.applyCamera(dtMs, false, opts.reducedMotion);
  }

  private syncBoard(state: Match3State, dt: number): void {
    const nextPos = new Map<number, Coord>();
    for (let r = 0; r < MATCH3_SIZE; r += 1) {
      for (let c = 0; c < MATCH3_SIZE; c += 1) {
        const idx = r * MATCH3_SIZE + c;
        const cell = state.board[idx];
        const vis = this.cells[idx];
        if (!cell) {
          this.cells[idx] = null;
          continue;
        }
        nextPos.set(cell.id, { row: r, col: c });
        if (!vis || vis.id !== cell.id) {
          let next: CellVis;
          const fell = this.fallFrom.get(cell.id);
          const old = this.lastPos.get(cell.id);
          if (fell !== undefined) {
            const dist = Math.max(1, r - fell);
            next = { id: cell.id, type: cell.type, special: cell.special, anim: 'fall', t: 0, dur: 170 + Math.min(9, dist) * 34, fromR: fell, fromC: c };
          } else if (old && (old.row !== r || old.col !== c)) {
            next = { id: cell.id, type: cell.type, special: cell.special, anim: 'swap', t: 0, dur: 170, fromR: old.row, fromC: old.col };
          } else {
            next = { id: cell.id, type: cell.type, special: cell.special, anim: 'spawn', t: -(r + c) * 16, dur: 280, fromR: r, fromC: c };
          }
          this.cells[idx] = next;
        } else {
          vis.type = cell.type;
          vis.special = cell.special;
        }
      }
    }
    this.lastPos.clear();
    for (const [id, p] of nextPos) this.lastPos.set(id, p);
    // 清掉已被消费的落体线索，防止 id 复用（id 单调递增不会复用，但保持表小）
    for (const id of this.fallFrom.keys()) {
      if (!nextPos.has(id)) this.fallFrom.delete(id);
    }
    for (const vis of this.cells) {
      if (vis && vis.anim !== 'none') vis.t += dt;
    }
  }

  private renderBatches(): void {
    const t = this.clockMs;
    const counts = [0, 0, 0, 0, 0, 0, 0];
    let ringCount = 0;
    const hint = this.hintPair && this.hintPair.until > t ? this.hintPair : null;
    const sel = this.selected;

    for (let r = 0; r < MATCH3_SIZE; r += 1) {
      for (let c = 0; c < MATCH3_SIZE; c += 1) {
        const idx = r * MATCH3_SIZE + c;
        const vis = this.cells[idx];
        if (!vis) continue;
        const isSel = !!sel && sel.row === r && sel.col === c;
        const isHint = !!hint && ((hint.a.row === r && hint.a.col === c) || (hint.b.row === r && hint.b.col === c));
        const isSpec = vis.special !== 'none';

        let x = cellX(c);
        let z = cellZ(r);
        let y = GEM_Y;
        let scale = GEM_SCALE;
        let rotY = t * 0.00026 + idx * 0.61;
        let hidden = false;

        if (vis.anim === 'fall') {
          const p = clamp(vis.t / vis.dur, 0, 1);
          const e = easeOutCubic(p);
          const fromZ = cellZ(vis.fromR);
          z = fromZ + (cellZ(r) - fromZ) * e;
          y += (1 - p) * 2.6 + Math.sin(p * PI) * 0.25 * (1 - p);
          scale *= 0.9 + 0.1 * e;
          if (p >= 1) vis.anim = 'none';
        } else if (vis.anim === 'swap') {
          const p = clamp(vis.t / vis.dur, 0, 1);
          const e = smooth(p);
          x = cellX(vis.fromC) + (cellX(c) - cellX(vis.fromC)) * e;
          z = cellZ(vis.fromR) + (cellZ(r) - cellZ(vis.fromR)) * e;
          y += Math.sin(p * PI) * 0.24;
          if (p >= 1) vis.anim = 'none';
        } else if (vis.anim === 'spawn') {
          const p = clamp(vis.t / vis.dur, 0, 1);
          scale *= p <= 0 ? 0.001 : Math.max(0.001, easeOutBack(p));
          y += (1 - p) * 0.7;
          if (p >= 1) vis.anim = 'none';
        } else if (vis.anim === 'reject') {
          const p = clamp(vis.t / vis.dur, 0, 1);
          const dx = c - vis.fromC;
          const dz = r - vis.fromR;
          const wob = Math.sin(p * PI * 2.4) * (1 - p) * 0.3;
          x += dx * wob;
          z += dz * wob;
          if (p >= 1) vis.anim = 'none';
        }

        // 待机呼吸 + 选中抬升 + 提示脉动
        y += Math.sin(t * 0.0021 + idx * 0.73) * 0.016 + 0.018;
        if (isSel) {
          y += 0.34 + Math.sin(t * 0.006) * 0.035;
          scale *= 1.15;
          rotY = t * 0.0016 + idx;
        }
        if (isHint) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 0.009);
          y += 0.1 + pulse * 0.08;
          scale *= 1.04 + pulse * 0.07;
        }
        if (vis.anim === 'fall' && vis.t >= vis.dur) hidden = false;
        if (hidden) continue;

        const bi = vis.special === 'rainbow' ? 6 : vis.type;
        const slot = counts[bi];
        if (slot < 49) {
          this.gemBatches[bi].setInstancePose(slot, x, y, z, TILT_X, rotY, scale);
          counts[bi] = slot + 1;
        }

        // 金环：特殊块常驻 / 选中 / 提示
        if (isSpec || isSel || isHint) {
          const lift = isSel ? 0.34 : isHint ? 0.12 : 0.0;
          let rs = 1.06;
          let ry = t * 0.0026 + idx;
          if (isSel) {
            rs = 1.42 + Math.sin(t * 0.006) * 0.06;
            ry = t * 0.0034;
          } else if (isHint) {
            rs = 1.3 + Math.sin(t * 0.009) * 0.08;
            ry = -t * 0.0032;
          } else if (vis.special === 'bomb') {
            rs = 1.24;
            ry = t * 0.004;
          } else if (vis.special === 'rainbow') {
            rs = 1.18;
            ry = t * 0.0046;
          } else {
            rs = 1.1;
            ry = t * 0.003;
          }
          if (ringCount < RING_CAP) {
            this.ringBatch.setInstancePose(ringCount, x, 0.115 + lift * 0.86, z, TILT_X, ry, rs);
            ringCount += 1;
          }
        }
      }
    }
    for (let b = 0; b < 7; b += 1) this.gemBatches[b].commit(counts[b]);
    this.ringBatch.commit(ringCount);
  }

  private updatePops(dt: number): void {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    for (let i = this.pops.length - 1; i >= 0; i -= 1) {
      const p = this.pops[i];
      p.age += dt;
      if (p.age >= p.dur) {
        this.pops.splice(i, 1);
        continue;
      }
      const k = p.age / p.dur;
      const e = easeOutCubic(k);
      const slot = counts[p.type];
      if (slot < POP_CAP) {
        this.popBatches[p.type].setInstancePose(slot, p.x, p.y + e * 0.5, p.z, TILT_X, p.rot + k * 2.6, GEM_SCALE * (1 + e * 0.24));
        counts[p.type] = slot + 1;
      }
    }
    for (let b = 0; b < 7; b += 1) this.popBatches[b].commit(counts[b]);
  }

  // ------------------------------------------------------------------ 查询 / 探针
  projectCell(row: number, col: number, lift = 0.3): { x: number; y: number; visible: boolean } {
    const p = this.stage.projectToView(cellX(col), GEM_Y + lift, cellZ(row));
    return { x: p.x, y: p.y, visible: p.visible };
  }

  projectWorld(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const p = this.stage.projectToView(x, y, z);
    return { x: p.x, y: p.y, visible: p.visible };
  }

  /** 取景自检：把托盘四角（含宝石抬升余量）投影到视口，返回安全框；必须完整落在视口内且占宽 / 高达到门槛。 */
  frameReport(): { ok: boolean; safe: { x: number; y: number; width: number; height: number }; narrow: boolean; theme: number } {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let visible = true;
    for (const bx of [-5.4, 5.4]) {
      for (const bz of [-5.4, 5.4]) {
        for (const by of [0.05, 1.2]) {
          const p = this.stage.projectToView(bx, by, bz);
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
    const big = this.narrow ? relW >= 0.8 : relH >= 0.55 || relW >= 0.72;
    const safe = { x: Math.round(Math.max(0, minX)), y: Math.round(Math.max(0, minY)), width: Math.round(width), height: Math.round(height) };
    return { ok: inside && big, safe, narrow: this.narrow, theme: this.themeIndex };
  }

  info(): {
    theme: number;
    calls: number;
    triangles: number;
    narrow: boolean;
    fov: number;
    elevationDeg: number;
    distance: number;
    gems: number;
    pops: number;
    selected: Coord | null;
    menu: boolean;
  } {
    const st = this.stage.getStats();
    const counts = [0, 0, 0, 0, 0, 0, 0];
    for (let r = 0; r < MATCH3_SIZE; r += 1) {
      for (let c = 0; c < MATCH3_SIZE; c += 1) {
        const v = this.cells[r * MATCH3_SIZE + c];
        if (!v) continue;
        counts[v.special === 'rainbow' ? 6 : v.type] += 1;
      }
    }
    return {
      theme: this.themeIndex,
      calls: st.calls,
      triangles: st.triangles,
      narrow: this.narrow,
      fov: Math.round(this.fov * 10) / 10,
      elevationDeg: Math.round((this.elev * 180) / PI),
      distance: Math.round(this.fitDistance * 10) / 10,
      gems: counts.reduce((a, b) => a + b, 0),
      pops: this.pops.length,
      selected: this.selected ? { ...this.selected } : null,
      menu: this.menuMode,
    };
  }

  /** 菜单演示：直接按给定棋盘摆放（无内核状态时用于主菜单背景展示）。 */
  showCase(types: readonly number[], chapter: number): void {
    this.setTheme(chapter);
    this.jarNode.visible = this.menuMode;
    for (let i = 0; i < this.cells.length; i += 1) {
      const t = types[i] ?? ((i * 5 + Math.floor(i / 7) * 3) % 6);
      this.cells[i] = { id: 900000 + i, type: t as GemType, special: 'none', anim: 'spawn', t: i * 1.5, dur: 320, fromR: Math.floor(i / 7), fromC: i % 7 };
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.sky.dispose();
    for (const b of this.gemBatches) b.dispose();
    for (const b of this.popBatches) b.dispose();
    this.ringBatch.dispose();
    for (const g of this.grounds) g.dispose();
    this.grounds = [];
    this.fx.dispose();
  }
}