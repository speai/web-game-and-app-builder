// rhythm3d 3D 场景：动态舞台 + 三轨音符 + 霓虹环境（霓虹夜店 / 赛博日落 / 星际轨道）+ 节拍灯光 / 均衡器光柱 / 粒子 / 相机震动。
// 所有 GLB 由 Blender 原创生成（assets-src/rhythm3d/blender/build_assets.py），贴图由本地 ComfyUI（Z-Image Turbo，Apache-2.0）出图后经 PIL 后处理。
// 世界坐标（three）：舞台在原点，三轨 x = -1.15 / 0 / +1.15，判定线 z = 2.2（y = 0.305），音符出生 z = 4.6。

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  CameraShake,
  FxLayer3D,
  type LoadedAsset,
  type Stage3D,
  type StylePackKey,
  type ThemeKey,
} from '@games3d/render';
import type { Judgment, StageTheme } from '@games3d/kernel-rhythm3d';
import { THEME_TEXTURES } from './options.js';

export const LANE_X: readonly [number, number, number] = [-1.15, 0, 1.15];
export const JUDGE_Z = 2.2;
export const JUDGE_Y = 0.305;
export const NOTE_Y = 0.32;
export const NOTE_SPAWN_Z = 4.6;
/** 音符从出生点到判定线的行进距离（米）：对应 noteTravelMs */
export const NOTE_TRAVEL_M = NOTE_SPAWN_Z - JUDGE_Z;

export const RHYTHM_THEMES: readonly StageTheme[] = ['neon', 'cyber', 'cosmic'];

export interface ThemeLook {
  stageTheme: ThemeKey;
  stylePack: StylePackKey;
  background: string;
  fogColor: string;
  fogDensity: number;
  exposure: number;
  environmentIntensity: number;
  hemi: { sky: string; ground: string; intensity: number };
  key: { color: string; intensity: number; position: readonly [number, number, number] };
  rim: { color: string; intensity: number; position: readonly [number, number, number] };
  bloom: { strength: number; radius: number; threshold: number };
  lanes: readonly [number, number, number];
  accent: number;
  lamp: number;
}

export const THEME_LOOKS: Record<StageTheme, ThemeLook> = {
  neon: {
    stageTheme: 'midnight',
    stylePack: 'neon',
    background: '#07041a',
    fogColor: '#0e0830',
    fogDensity: 0.02,
    exposure: 1.02,
    environmentIntensity: 0.8,
    hemi: { sky: '#8a6cff', ground: '#160a2a', intensity: 0.62 },
    key: { color: '#ffd9ff', intensity: 1.9, position: [4, 10, 8] },
    rim: { color: '#ff3df2', intensity: 2.0, position: [-6, 6, -6] },
    bloom: { strength: 0.34, radius: 0.46, threshold: 0.84 },
    lanes: [0xff3df2, 0x23e6ff, 0x9a6bff],
    accent: 0xff3df2,
    lamp: 0xffe0ff,
  },
  cyber: {
    stageTheme: 'ember',
    stylePack: 'dusk',
    background: '#160812',
    fogColor: '#2a0f22',
    fogDensity: 0.018,
    exposure: 0.98,
    environmentIntensity: 0.78,
    hemi: { sky: '#ffb07a', ground: '#2a1030', intensity: 0.6 },
    key: { color: '#fff0d8', intensity: 2.1, position: [-5, 10, 7] },
    rim: { color: '#ff7a2f', intensity: 2.2, position: [6, 5, -6] },
    bloom: { strength: 0.32, radius: 0.44, threshold: 0.86 },
    lanes: [0xff8a2a, 0xff2f7e, 0xffd24a],
    accent: 0xff7a2f,
    lamp: 0xffe6c8,
  },
  cosmic: {
    stageTheme: 'midnight',
    stylePack: 'neon',
    background: '#040718',
    fogColor: '#0a0f30',
    fogDensity: 0.016,
    exposure: 1.0,
    environmentIntensity: 0.8,
    hemi: { sky: '#7d86ff', ground: '#150a2a', intensity: 0.66 },
    key: { color: '#dfe8ff', intensity: 2.0, position: [5, 11, 6] },
    rim: { color: '#4ff2ff', intensity: 2.0, position: [-5, 6, -7] },
    bloom: { strength: 0.36, radius: 0.46, threshold: 0.82 },
    lanes: [0x8a7dff, 0x4ff2ff, 0xff7ae0],
    accent: 0x4ff2ff,
    lamp: 0xd8f4ff,
  },
};

/** 三条轨道的主题色（预建 Color，避免演奏中按帧分配） */
const LANE_COLORS: Record<StageTheme, [THREE.Color, THREE.Color, THREE.Color]> = {
  neon: [new THREE.Color(THEME_LOOKS.neon.lanes[0]!), new THREE.Color(THEME_LOOKS.neon.lanes[1]!), new THREE.Color(THEME_LOOKS.neon.lanes[2]!)],
  cyber: [new THREE.Color(THEME_LOOKS.cyber.lanes[0]!), new THREE.Color(THEME_LOOKS.cyber.lanes[1]!), new THREE.Color(THEME_LOOKS.cyber.lanes[2]!)],
  cosmic: [new THREE.Color(THEME_LOOKS.cosmic.lanes[0]!), new THREE.Color(THEME_LOOKS.cosmic.lanes[1]!), new THREE.Color(THEME_LOOKS.cosmic.lanes[2]!)],
};

/**
 * 发光材质上限：Blender 导出的自发光强度（3.5–9.0）是给 Cycles 演示用的，直接进 three.js + Bloom 会整屏过曝。
 * 这里按材质名压到 HDR 高光区间（1.2–2.6），保留霓虹管感的发光核心，同时让 Bloom 只在灯带 / 音符 / 判定线上起光晕。
 */
const EMISSIVE_CAP: Record<string, number> = {
  RhythmNeon: 1.75,
  RhythmNeon2: 1.75,
  RhythmCyan: 1.7,
  RhythmNeonSoft: 1.05,
  RhythmLampA: 1.35,
  RhythmLaneGlow: 1.45,
  RhythmJudgeGlow: 1.25,
  RhythmJudgeHot: 2.6,
  RhythmNoteGlow: 1.5,
  RhythmNoteGem: 2.0,
  RhythmGoldGlow: 2.3,
  RhythmEqGlow: 2.0,
  RhythmRingGlow: 1.9,
  RhythmRingCore: 2.4,
  RhythmScreen: 0.9,
  RhythmSunset: 1.25,
  RhythmCityWindow: 1.4,
  RhythmPlanetRing: 0.95,
  RhythmCrystal: 0.95,
  RhythmPlanet: 0.55,
  RhythmPlanetB: 0.6,
  RhythmTrussGlow: 1.6,
  RhythmSpeakerRing: 1.4,
  RhythmTrophy: 1.5,
};
const EMISSIVE_DEFAULT_CAP = 1.3;

function capEmissive(mat: THREE.MeshStandardMaterial): void {
  if (!mat.emissive || mat.emissiveIntensity <= 0.05) return;
  const cap = EMISSIVE_CAP[mat.name] ?? EMISSIVE_DEFAULT_CAP;
  if (mat.emissiveIntensity > cap) mat.emissiveIntensity = cap;
}

export interface SceneNote {
  lane: number;
  timeMs: number;
  gold: boolean;
}

export interface SceneChart {
  bpm: number;
  notes: readonly SceneNote[];
}

export type ScenePhase = 'boot' | 'menu' | 'playing' | 'paused' | 'result';

export interface SceneView {
  dtMs: number;
  phase: ScenePhase;
  /** 判定时刻（歌曲位置 + offsetMs），毫秒 */
  judgeTimeMs: number;
  /** 音符从出生到判定线的行进时长（由流速决定） */
  noteTravelMs: number;
  /** 当前拍相位 0..1 */
  beatPhase: number;
  /** 0..1 画面能量（菜单/暂停/结算低于演奏中） */
  energy: number;
  reduced: boolean;
}

interface ThemeTex {
  floor?: THREE.Texture;
  floorN?: THREE.Texture;
  lane?: THREE.Texture;
  laneN?: THREE.Texture;
  wall?: THREE.Texture;
  wallN?: THREE.Texture;
  art?: THREE.Texture;
}

interface ChartNoteNode {
  node: THREE.Object3D;
  lane: number;
  timeMs: number;
  gold: boolean;
  judged: boolean;
}

interface RingSlot {
  obj: THREE.Object3D;
  mats: THREE.MeshStandardMaterial[];
  life: number;
  dur: number;
  targetScale: number;
  active: boolean;
}

function bakeTemplate(glb: THREE.Group): THREE.Group {
  glb.updateMatrixWorld(true);
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  glb.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!(mesh as unknown as { isMesh?: boolean }).isMesh || !mesh.geometry) return;
    const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!rawMat) return;
    let g = mesh.geometry.clone();
    g.applyMatrix4(mesh.matrixWorld);
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const n = g.attributes.position?.count ?? 0;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    const list = buckets.get(rawMat);
    if (list) list.push(g);
    else buckets.set(rawMat, [g]);
  });
  const out = new THREE.Group();
  for (const [mat, geos] of buckets) {
    let merged: THREE.BufferGeometry | null = null;
    try {
      const allIndexed = geos.every((g) => g.index !== null);
      const noneIndexed = geos.every((g) => g.index === null);
      const list = allIndexed || noneIndexed ? geos : geos.map((g) => (g.index ? g.toNonIndexed() : g));
      merged = list.length === 1 ? list[0]! : mergeGeometries(list, false);
    } catch {
      merged = null;
    }
    if (merged) {
      out.add(new THREE.Mesh(merged, mat));
    } else {
      for (const g of geos) out.add(new THREE.Mesh(g, mat));
    }
  }
  return out;
}

function stdMat(m: THREE.Material): THREE.MeshStandardMaterial {
  return m as THREE.MeshStandardMaterial;
}

export class RhythmScene {
  readonly stage: Stage3D;
  private readonly root = new THREE.Group();
  private readonly worldRoot = new THREE.Group();
  private readonly envRoots: Record<StageTheme, THREE.Group | null> = { neon: null, cyber: null, cosmic: null };
  private readonly laneRoots: THREE.Group[] = [];
  private readonly noteRoot = new THREE.Group();
  private readonly fxRoot = new THREE.Group();
  private readonly trophy: THREE.Object3D;
  private readonly noteTemplates: THREE.Group[] = [];
  private readonly ringPool: RingSlot[] = [];
  private readonly goldRings: RingSlot[] = [];
  private readonly eqBars: THREE.Object3D[] = [];
  private readonly eqPhase: number[] = [];
  private readonly spots: { light: THREE.SpotLight; base: number; target: THREE.Vector3 }[] = [];
  private readonly laneLights: THREE.PointLight[] = [];
  private readonly laneGlowMats: THREE.MeshStandardMaterial[] = [];
  private readonly noteGlowMats: THREE.MeshStandardMaterial[] = [];
  private readonly noteGemMats: THREE.MeshStandardMaterial[] = [];
  private readonly byName = new Map<string, THREE.MeshStandardMaterial[]>();
  private readonly pulseMats: { mat: THREE.MeshStandardMaterial; base: number }[] = [];
  private readonly textures: Record<StageTheme, ThemeTex> = { neon: {}, cyber: {}, cosmic: {} };
  private readonly fx: FxLayer3D;
  private readonly shake = new CameraShake({ maxOffset: 0.16, decayPerSecond: 7 });
  private readonly camPos = new THREE.Vector3(0, 4.6, 7.6);
  private readonly camTarget = new THREE.Vector3(0, 1.0, 0.8);
  private camFov = 58;

  private theme: StageTheme = 'neon';
  private phase: ScenePhase = 'boot';
  private animMs = 0;
  private chart: SceneChart | null = null;
  private chartNotes: ChartNoteNode[] = [];
  private noteTravelMs = 900;
  private beatPhase = 0;
  private energy = 0.5;
  private reduced = false;
  private judgeTimeMs = -99999;
  private readonly laneFlash = [0, 0, 0];
  private readonly laneMiss = [0, 0, 0];
  private readonly missColor = new THREE.Color(0xff2a3c);
  private disposed = false;
  private debugCam: { pos: [number, number, number]; target: [number, number, number]; fov?: number } | null = null;

  constructor(stage: Stage3D, loaded: Map<string, LoadedAsset>) {
    this.stage = stage;
    stage.scene.add(this.root);
    this.root.add(this.worldRoot, this.noteRoot, this.fxRoot);

    const glb = (id: string): THREE.Group => {
      const a = loaded.get(id);
      if (!a || !('scene' in a)) throw new Error(`rhythm3d asset missing: ${id}`);
      return a.scene;
    };

    // ---- 模板烘焙（同材质合并，减少 draw call）----
    const tmpl: Record<string, THREE.Group> = {};
    for (const id of ['stage', 'lane', 'judge-line', 'note', 'gold-note', 'speaker', 'truss', 'eq-bar', 'ring', 'trophy']) {
      tmpl[id] = bakeTemplate(glb(id));
    }

    // ---- 环境根（保持原对象层级，供迪斯科球 / 星门等动画）----
    for (const theme of RHYTHM_THEMES) {
      const env = glb(`env-${theme}`);
      env.traverse((o) => {
        const m = o as THREE.Mesh;
        if ((m as unknown as { isMesh?: boolean }).isMesh) {
          m.castShadow = false;
          m.receiveShadow = false;
        }
      });
      env.visible = theme === this.theme;
      this.envRoots[theme] = env;
      this.root.add(env);
    }

    // ---- 固定舞台结构 ----
    const addStatic = (g: THREE.Group, x: number, y: number, z: number, rotY = 0): THREE.Group => {
      const c = g.clone(true);
      c.position.set(x, y, z);
      c.rotation.y = rotY;
      c.traverse((o) => {
        const m = o as THREE.Mesh;
        if ((m as unknown as { isMesh?: boolean }).isMesh) {
          m.castShadow = false;
          m.receiveShadow = true;
        }
      });
      this.worldRoot.add(c);
      return c;
    };
    addStatic(tmpl['stage']!, 0, 0, 0);
    addStatic(tmpl['judge-line']!, 0, JUDGE_Y, JUDGE_Z);
    addStatic(tmpl['truss']!, 0, 5.6, -4.9);
    // 舞台大音箱 4 只（左右各 2，正面 +z）
    addStatic(tmpl['speaker']!, -6.9, 0, -5.3);
    addStatic(tmpl['speaker']!, 6.9, 0, -5.3);
    addStatic(tmpl['speaker']!, -6.55, 0, -3.9, 0.22);
    addStatic(tmpl['speaker']!, 6.55, 0, -3.9, -0.22);

    // ---- 三轨（每轨独立发光材质，按主题换色）----
    for (let lane = 0; lane < 3; lane += 1) {
      const laneGrp = tmpl['lane']!.clone(true);
      laneGrp.position.set(LANE_X[lane]!, 0, 0);
      laneGrp.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!(m as unknown as { isMesh?: boolean }).isMesh) return;
        m.receiveShadow = true;
        const mat = stdMat(m.material as THREE.Material);
        if (mat.name === 'RhythmLaneGlow') {
          const cl = mat.clone();
          m.material = cl;
          this.laneGlowMats[lane] = cl;
        }
      });
      this.laneRoots[lane] = laneGrp;
      this.worldRoot.add(laneGrp);
    }

    // ---- 舞台两侧均衡器光柱（8 根，位于台面两侧：x = ±2.85..±4.11，z = -6.1，台面 y = 0.62）----
    for (const side of [-1, 1]) {
      for (let k = 0; k < 4; k += 1) {
        const bar = tmpl['eq-bar']!.clone(true);
        bar.position.set(side * (2.85 + k * 0.42), 0.64, -6.1);
        bar.scale.set(0.92, 1, 0.92);
        bar.traverse((o) => {
          const m = o as THREE.Mesh;
          if ((m as unknown as { isMesh?: boolean }).isMesh) m.castShadow = false;
        });
        this.eqBars.push(bar);
        this.eqPhase.push(side * (0.7 + k * 0.55) + k * 1.3);
        this.worldRoot.add(bar);
      }
    }

    // ---- 奖杯（结算展示）----
    this.trophy = tmpl['trophy']!.clone(true);
    this.trophy.position.set(0, 0.66, 0.7);
    this.trophy.visible = false;
    this.trophy.traverse((o) => {
      const m = o as THREE.Mesh;
      if ((m as unknown as { isMesh?: boolean }).isMesh) m.castShadow = true;
    });
    this.worldRoot.add(this.trophy);

    // ---- 收集全部材质 ----
    for (const grp of [this.worldRoot, this.envRoots.neon, this.envRoots.cyber, this.envRoots.cosmic]) {
      if (!grp) continue;
      grp.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!(m as unknown as { isMesh?: boolean }).isMesh) return;
        for (const mm of Array.isArray(m.material) ? m.material : [m.material]) this.registerMat(stdMat(mm));
      });
    }
    for (const l of this.laneGlowMats) this.registerMat(l);

    // ---- 音符模板（按轨着色；金音符单独）----
    for (let lane = 0; lane < 3; lane += 1) {
      const nt = tmpl['note']!.clone(true);
      nt.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!(m as unknown as { isMesh?: boolean }).isMesh) return;
        m.castShadow = true;
        const mat = stdMat(m.material as THREE.Material);
        if (mat.name === 'RhythmNoteGlow') {
          const cl = mat.clone();
          m.material = cl;
          capEmissive(cl);
          this.noteGlowMats[lane] = cl;
        } else if (mat.name === 'RhythmNoteGem') {
          const cl = mat.clone();
          m.material = cl;
          capEmissive(cl);
          this.noteGemMats[lane] = cl;
        } else {
          capEmissive(mat);
        }
      });
      this.noteTemplates[lane] = nt;
    }
    const goldTmpl = tmpl['gold-note']!.clone(true);
    goldTmpl.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!(m as unknown as { isMesh?: boolean }).isMesh) return;
      m.castShadow = true;
      const mat = stdMat(m.material as THREE.Material);
      const cl = mat.clone();
      capEmissive(cl);
      m.material = cl;
    });
    this.goldTemplate = goldTmpl;

    // ---- 击中光环池（每轨 3 个 + 金音符 3 个）----
    const ringTemplate = tmpl['ring']!;
    for (let lane = 0; lane < 3; lane += 1) {
      for (let k = 0; k < 3; k += 1) {
        const slot = this.makeRing(ringTemplate, THEME_LOOKS[this.theme].lanes[lane]!);
        this.ringPool.push(slot);
      }
    }
    for (let k = 0; k < 3; k += 1) {
      const slot = this.makeRing(ringTemplate, 0xffd24a);
      slot.obj.scale.setScalar(0.01);
      slot.obj.visible = false;
      this.goldRings.push(slot);
    }

    // ---- 粒子层 ----
    this.fx = new FxLayer3D(360);
    this.fx.points.position.set(0, 0, 0);
    this.fxRoot.add(this.fx.points);

    // ---- 灯：舞檯射灯 3 盏（无阴影）+ 三轨近景补光 3 盏 ----
    const spotDefs: { pos: [number, number, number]; tgt: [number, number, number]; base: number }[] = [
      { pos: [-2.9, 5.0, -4.3], tgt: [-1.15, 0.32, 2.2], base: 26 },
      { pos: [0, 5.0, -4.3], tgt: [0, 0.32, 2.4], base: 20 },
      { pos: [2.9, 5.0, -4.3], tgt: [1.15, 0.32, 2.2], base: 26 },
    ];
    for (const d of spotDefs) {
      const light = new THREE.SpotLight(0xffffff, d.base, 24, 0.58, 0.8, 1.3);
      light.position.set(...d.pos);
      light.target.position.set(...d.tgt);
      light.castShadow = false;
      this.root.add(light, light.target);
      this.spots.push({ light, base: d.base, target: new THREE.Vector3(...d.tgt) });
    }
    for (let lane = 0; lane < 3; lane += 1) {
      const pl = new THREE.PointLight(0xffffff, 5, 5.5, 2);
      pl.position.set(LANE_X[lane]!, 1.15, 2.45);
      this.root.add(pl);
      this.laneLights.push(pl);
    }

    this.applyThemeColors(this.theme);
    this.applyLook(this.theme);
    this.loadTextures();
    this.stage.track(this.root);
  }

  private goldTemplate!: THREE.Group;

  private registerMat(mat: THREE.MeshStandardMaterial): void {
    const name = mat.name || '';
    if (name) {
      const list = this.byName.get(name);
      if (list) {
        if (!list.includes(mat)) list.push(mat);
      } else {
        this.byName.set(name, [mat]);
      }
    }
    capEmissive(mat);
    if (name && name !== 'RhythmScreen' && mat.emissive && mat.emissiveIntensity > 0.05) {
      if (!this.pulseMats.some((p) => p.mat === mat)) this.pulseMats.push({ mat, base: mat.emissiveIntensity });
    }
  }

  private matsOf(name: string): THREE.MeshStandardMaterial[] {
    return this.byName.get(name) ?? [];
  }

  private makeRing(template: THREE.Group, color: number): RingSlot {
    const obj = template.clone(true);
    const mats: THREE.MeshStandardMaterial[] = [];
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!(m as unknown as { isMesh?: boolean }).isMesh) return;
      const cl = stdMat(m.material as THREE.Material).clone();
      cl.transparent = true;
      cl.depthWrite = false;
      cl.opacity = 1;
      cl.color.setHex(0xffffff);
      cl.emissive.setHex(color);
      cl.emissiveIntensity = Math.min(cl.emissiveIntensity, 1.9);
      mats.push(cl);
      m.material = cl;
      m.castShadow = false;
      m.receiveShadow = false;
    });
    obj.visible = false;
    this.fxRoot.add(obj);
    return { obj, mats, life: 0, dur: 420, targetScale: 1, active: false };
  }

  // ------------------------------------------------------------------ 主题 / 贴图

  private applyLook(theme: StageTheme): void {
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
  }

  private applyThemeColors(theme: StageTheme): void {
    const look = THEME_LOOKS[theme];
    const setCol = (mat: THREE.MeshStandardMaterial, hex: number): void => {
      mat.color.setHex(hex);
      mat.emissive.setHex(hex);
    };
    for (const m of this.matsOf('RhythmNeon')) setCol(m, look.lanes[0]);
    for (const m of this.matsOf('RhythmNeon2')) setCol(m, look.lanes[1]);
    for (const m of this.matsOf('RhythmCyan')) setCol(m, look.lanes[2]);
    for (const m of this.matsOf('RhythmLampA')) setCol(m, look.lamp);
    for (const m of this.matsOf('RhythmJudgeGlow')) setCol(m, 0xffffff);
    for (const m of this.matsOf('RhythmJudgeHot')) setCol(m, look.accent);
    for (const m of this.matsOf('RhythmEqGlow')) setCol(m, look.accent);
    for (const m of this.matsOf('RhythmNeonSoft')) setCol(m, look.lanes[2]);
    for (let lane = 0; lane < 3; lane += 1) {
      const c = look.lanes[lane]!;
      const lg = this.laneGlowMats[lane];
      if (lg) setCol(lg, c);
      const ng = this.noteGlowMats[lane];
      if (ng) setCol(ng, c);
      const nm = this.noteGemMats[lane];
      if (nm) {
        nm.color.setHex(c);
        nm.emissive.setHex(c);
      }
      this.laneLights[lane]!.color.setHex(c);
      this.spots[lane]!.light.color.setHex(c);
    }
  }

  private loadTextures(): void {
    const loader = new THREE.TextureLoader();
    let maxAniso = 4;
    try {
      maxAniso = Math.min(8, this.stage.renderer.capabilities.getMaxAnisotropy());
    } catch {
      maxAniso = 4;
    }
    // 经 fetch → blob URL 载入：单文件导出（file://）下 fetch shim 能命中内联资产，不再发出真实 network 请求
    const load = async (theme: StageTheme, key: keyof ThemeTex, url: string, srgb: boolean, repeat: [number, number]): Promise<void> => {
      try {
        const res = await fetch(url);
        if (!res.ok) return;
        const blob = await res.blob();
        const objUrl = URL.createObjectURL(blob);
        let tex: THREE.Texture;
        try {
          tex = await loader.loadAsync(objUrl);
        } finally {
          URL.revokeObjectURL(objUrl);
        }
        if (this.disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeat[0], repeat[1]);
        tex.anisotropy = maxAniso;
        tex.needsUpdate = true;
        this.textures[theme][key] = tex;
        if (theme === this.theme) this.bindThemeTextures(theme);
      } catch {
        /* 贴图失败时保留材质基线色 */
      }
    };
    for (const theme of RHYTHM_THEMES) {
      const t = THEME_TEXTURES[theme];
      void load(theme, 'floor', t.floor, true, [3.2, 2.8]);
      void load(theme, 'floorN', t.floorNormal, false, [3.2, 2.8]);
      void load(theme, 'lane', t.lane, true, [1, 2.2]);
      void load(theme, 'laneN', t.laneNormal, false, [1, 2.2]);
      void load(theme, 'wall', t.wall, true, [2, 1]);
      void load(theme, 'wallN', t.wallNormal, false, [2, 1]);
      void load(theme, 'art', t.art, true, [1, 1]);
    }
  }

  private bindThemeTextures(theme: StageTheme): void {
    const tx = this.textures[theme];
    if (tx.floor) {
      for (const m of this.matsOf('RhythmEnvFloor')) {
        m.map = tx.floor;
        if (tx.floorN) {
          m.normalMap = tx.floorN;
          m.normalScale.set(0.85, 0.85);
        }
        m.color.setHex(0xffffff);
        m.roughness = 0.46;
        m.metalness = 0.42;
        m.needsUpdate = true;
      }
    }
    if (tx.lane) {
      for (const m of this.matsOf('RhythmLanePanel')) {
        m.map = tx.lane;
        if (tx.laneN) {
          m.normalMap = tx.laneN;
          m.normalScale.set(0.9, 0.9);
        }
        m.color.setHex(0xffffff);
        m.roughness = 0.36;
        m.metalness = 0.42;
        m.needsUpdate = true;
      }
    }
    if (tx.wall) {
      for (const m of this.matsOf('RhythmStageWall')) {
        m.map = tx.wall;
        if (tx.wallN) {
          m.normalMap = tx.wallN;
          m.normalScale.set(0.7, 0.7);
        }
        m.color.setHex(0xffffff);
        m.roughness = 0.58;
        m.metalness = 0.22;
        m.needsUpdate = true;
      }
    }
    if (tx.art) {
      for (const m of this.matsOf('RhythmScreen')) {
        m.map = tx.art;
        m.emissiveMap = tx.art;
        m.color.setHex(0x15121f);
        m.emissive.setHex(0xffffff);
        m.emissiveIntensity = 0.95;
        m.roughness = 0.18;
        m.metalness = 0.0;
        m.needsUpdate = true;
      }
    }
  }

  setTheme(theme: StageTheme): void {
    if (!RHYTHM_THEMES.includes(theme)) return;
    this.theme = theme;
    for (const t of RHYTHM_THEMES) {
      const e = this.envRoots[t];
      if (e) e.visible = t === theme;
    }
    this.applyLook(theme);
    this.applyThemeColors(theme);
    this.bindThemeTextures(theme);
  }

  currentTheme(): StageTheme {
    return this.theme;
  }

  // ------------------------------------------------------------------ 谱面 / 反馈

  setChart(chart: SceneChart | null): void {
    for (const n of this.chartNotes) this.noteRoot.remove(n.node);
    this.chartNotes = [];
    this.chart = chart;
    if (!chart) return;
    for (let i = 0; i < chart.notes.length; i += 1) {
      const n = chart.notes[i]!;
      const proto = n.gold ? this.goldTemplate : this.noteTemplates[n.lane] ?? this.noteTemplates[0]!;
      const node = proto.clone(true);
      node.visible = false;
      this.noteRoot.add(node);
      this.chartNotes.push({ node, lane: n.lane, timeMs: n.timeMs, gold: n.gold, judged: false });
    }
  }

  hideNote(id: number): void {
    const n = this.chartNotes[id];
    if (!n) return;
    n.judged = true;
    n.node.visible = false;
  }

  hideAllNotes(): void {
    for (const n of this.chartNotes) {
      n.judged = true;
      n.node.visible = false;
    }
  }

  chartSize(): number {
    return this.chartNotes.length;
  }

  triggerHit(lane: number, judgment: Judgment, gold: boolean): void {
    const li = Math.max(0, Math.min(2, lane));
    const look = THEME_LOOKS[this.theme];
    const color = gold ? 0xffd24a : look.lanes[li]!;
    const dur = judgment === 'perfect' ? 440 : judgment === 'great' ? 380 : 320;
    const targetScale = gold ? 1.5 : judgment === 'perfect' ? 1.2 : judgment === 'great' ? 0.98 : 0.76;

    if (gold) {
      const slot = this.goldRings.find((s) => !s.active) ?? this.goldRings[0]!;
      this.fireRing(slot, li, dur, targetScale * 1.08);
    } else {
      const pool = this.ringPool.filter((s) => s.active === false || s.obj.userData.lane === li);
      const slot = pool.find((s) => !s.active) ?? this.ringPool[li * 3]!;
      this.fireRing(slot, li, dur, targetScale);
    }

    const count = gold ? 24 : judgment === 'perfect' ? 14 : judgment === 'great' ? 9 : 6;
    this.fx.emit({
      position: [LANE_X[li]!, 0.42, JUDGE_Z],
      count,
      color: gold ? 0xffd24a : look.lanes[li]!,
      speed: gold ? 3.4 : 2.6,
      spread: 0.8,
      lifeMs: 520,
      gravity: -4.5,
      size: gold ? 0.16 : 0.13,
    });
    if (gold) {
      this.fx.emit({
        position: [LANE_X[li]!, 0.6, JUDGE_Z],
        count: 14,
        color: 0xffffff,
        speed: 2.0,
        spread: 0.9,
        lifeMs: 420,
        gravity: -2.5,
        size: 0.11,
      });
    }
    this.laneFlash[li] = Math.min(1.6, this.laneFlash[li]! + (gold ? 1.4 : judgment === 'perfect' ? 1.0 : 0.65));
    this.shake.add(gold ? 0.3 : judgment === 'perfect' ? 0.1 : 0.04, this.reduced);
  }

  triggerMiss(lane: number): void {
    const li = Math.max(0, Math.min(2, lane));
    this.laneMiss[li] = Math.min(1.4, this.laneMiss[li]! + 1.0);
    this.shake.add(0.16, this.reduced);
  }

  private fireRing(slot: RingSlot, lane: number, dur: number, targetScale: number): void {
    slot.obj.position.set(LANE_X[lane]!, JUDGE_Y + 0.03, JUDGE_Z);
    slot.obj.visible = true;
    slot.obj.userData.lane = lane;
    slot.life = 0;
    slot.dur = dur;
    slot.targetScale = targetScale;
    slot.active = true;
  }

  // ------------------------------------------------------------------ 每帧同步

  sync(view: SceneView): void {
    if (this.disposed) return;
    const dt = Math.max(0, Math.min(80, view.dtMs));
    this.animMs += dt;
    this.phase = view.phase;
    this.judgeTimeMs = view.judgeTimeMs;
    this.noteTravelMs = Math.max(120, view.noteTravelMs);
    this.beatPhase = Math.max(0, Math.min(0.999, view.beatPhase));
    this.energy = Math.max(0, Math.min(1, view.energy));
    this.reduced = view.reduced;

    this.updateNotes();
    this.updateCamera(dt);
    this.updateBeatFx(dt);
    this.updateRings(dt);
    this.updateEnvAnim(dt);
    this.fx.update(dt);
  }

  private updateNotes(): void {
    const playing = this.phase === 'playing' || this.phase === 'paused';
    const v = NOTE_TRAVEL_M / (this.noteTravelMs / 1000);
    for (let i = 0; i < this.chartNotes.length; i += 1) {
      const n = this.chartNotes[i]!;
      if (n.judged || !playing || !this.chart) {
        n.node.visible = false;
        continue;
      }
      const z = JUDGE_Z + ((n.timeMs - this.judgeTimeMs) / 1000) * v;
      if (z > NOTE_SPAWN_Z + 0.75 || z < JUDGE_Z - 1.4) {
        n.node.visible = false;
        continue;
      }
      n.node.visible = true;
      const bob = n.gold && !this.reduced ? Math.sin(this.animMs * 0.006 + i * 0.7) * 0.035 : 0;
      n.node.position.set(LANE_X[n.lane] ?? 0, NOTE_Y + bob, z);
      if (n.gold) n.node.rotation.y = this.reduced ? 0 : this.animMs * 0.0022 + i * 0.4;
    }
  }

  private aspectT(): number {
    const aspect = this.stage.camera.aspect || 1;
    return Math.max(0, Math.min(1, (aspect - 0.62) / (1.7 - 0.62)));
  }

  private updateCamera(dt: number): void {
    const aspect = this.stage.camera.aspect || 1;
    const t = this.aspectT();
    const aim = this.animMs * 0.001;
    let pos: [number, number, number];
    let tgt: [number, number, number];
    let fov: number;

    if (this.debugCam) {
      pos = this.debugCam.pos;
      tgt = this.debugCam.target;
      fov = this.debugCam.fov ?? this.camFov;
      this.camPos.set(...pos);
      this.camTarget.set(...tgt);
      this.camFov = fov;
      this.applyCamera(0, 0, 0);
      return;
    }

    if (this.phase === 'playing' || this.phase === 'paused' || this.phase === 'boot') {
      // 演奏机位：竖屏高机位俯视三轨；宽屏（平板/横屏）退远 + 压低机位 + 抬高注视点 + 加大视场角，让整条音轨与舞台同时入画
      const lerp = (a: number, b: number): number => a + (b - a) * t;
      pos = [
        Math.sin(aim * 0.55) * 0.05,
        lerp(5.0, 4.25) - t * 0.85 + Math.sin(aim * 0.9) * 0.03,
        lerp(8.2, 5.75) + t * 2.95,
      ];
      tgt = [0, lerp(1.35, 0.55) + t * 0.87, lerp(1.0, 1.6) + t * 0.15];
      const dist = Math.hypot(pos[1] - 0.32, pos[2] - JUDGE_Z);
      const halfW = lerp(2.9, 3.4) + t * 0.3;
      const hFov = 2 * Math.atan(halfW / dist);
      const vFov = (2 * Math.atan(Math.tan(hFov / 2) / aspect) * 180) / Math.PI;
      const vMin = 26 + t * 34 + t * (1 - t) * 30;
      fov = Math.max(26, Math.min(80, Math.max(vFov, vMin)));
    } else if (this.phase === 'result') {
      const sway = Math.sin(aim * 0.28);
      pos = [sway * 2.3 * (1 - 0.3 * t), 2.55, 4.35 - t * 0.5];
      tgt = [0, 1.35, 0.55];
      const vFov = (2 * Math.atan(Math.tan((22 * Math.PI) / 180) / Math.max(0.5, aspect)) * 180) / Math.PI;
      fov = Math.max(38, Math.min(70, vFov));
    } else {
      // menu：缓慢环绕舞台正面（竖屏拉近让舞台填满上半屏，横屏退远露出整座舞台）
      const sway = Math.sin(aim * 0.2);
      const drift = Math.cos(aim * 0.2);
      pos = [sway * 1.7, 2.62 + Math.sin(aim * 0.17) * 0.12, 6.95 + drift * 0.32 - t * 0.6];
      tgt = [0, 1.88, -2.9];
      const dist = Math.hypot(pos[1] - 1.88, pos[2] + 2.9);
      const hFov = 2 * Math.atan((t < 0.5 ? 3.45 + t * 1.2 : 4.05 + (t - 0.5) * 3.0) / dist);
      const vFov = (2 * Math.atan(Math.tan(hFov / 2) / aspect) * 180) / Math.PI;
      fov = Math.max(30, Math.min(82, vFov));
    }

    const k = dt <= 0 ? 1 : 1 - Math.exp(-dt * 0.0042);
    this.camPos.lerp(new THREE.Vector3(pos[0], pos[1], pos[2]), k);
    this.camTarget.lerp(new THREE.Vector3(tgt[0], tgt[1], tgt[2]), k);
    this.camFov = this.camFov + (fov - this.camFov) * k;
    this.applyCamera(0, 0, 0);
  }

  private applyCamera(shakeX: number, shakeY: number, shakeZ: number): void {
    const cam = this.stage.camera;
    cam.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z + shakeZ);
    cam.up.set(0, 1, 0);
    cam.lookAt(this.camTarget.x + shakeX * 0.4, this.camTarget.y, this.camTarget.z);
    const f = Math.max(18, Math.min(100, this.camFov));
    if (Math.abs(cam.fov - f) > 0.01) {
      cam.fov = f;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
  }

  private updateBeatFx(dt: number): void {
    const pulse = Math.pow(1 - this.beatPhase, 2.2);
    const energy = this.energy;
    const amp = this.reduced ? 0.35 : 1;
    const tMs = this.animMs;

    // 射灯 / 补光
    for (let i = 0; i < this.spots.length; i += 1) {
      const s = this.spots[i]!;
      s.light.intensity = s.base * (0.62 + 0.5 * pulse * energy * amp);
    }
    const look = THEME_LOOKS[this.theme];
    for (let lane = 0; lane < 3; lane += 1) {
      const pl = this.laneLights[lane]!;
      this.laneFlash[lane] = Math.max(0, this.laneFlash[lane]! - dt * 0.0042);
      this.laneMiss[lane] = Math.max(0, this.laneMiss[lane]! - dt * 0.0028);
      const miss = this.laneMiss[lane]!;
      const flash = this.laneFlash[lane]!;
      if (miss > 0.02) pl.color.copy(this.missColor).lerp(LANE_COLORS[this.theme][lane]!, Math.max(0, 1 - miss));
      else pl.color.setHex(look.lanes[lane]!);
      pl.intensity = 2.0 + flash * 7 + miss * 6 + pulse * 1.4 * energy;
    }
    // 发光材质呼吸
    const glow = 1 + 0.32 * energy * pulse * amp;
    const look2 = 0.94 + 0.06 * Math.sin(tMs * 0.0025);
    for (const p of this.pulseMats) p.mat.emissiveIntensity = p.base * (glow * look2);
    for (const m of this.matsOf('RhythmScreen')) m.emissiveIntensity = 0.95 * (1 + 0.5 * energy * pulse * amp);

    // 均衡器光柱
    for (let i = 0; i < this.eqBars.length; i += 1) {
      const bar = this.eqBars[i]!;
      const ph = this.eqPhase[i]!;
      const wave = 0.5 + 0.5 * Math.sin(tMs * 0.0034 + ph * 2.1 + Math.sin(tMs * 0.0011 + i) * 1.2);
      const hit = i % 2 === 0 ? pulse : Math.pow(1 - ((this.beatPhase + 0.5) % 1), 2.4);
      const s = 0.28 + energy * (0.9 * hit * (0.5 + 0.5 * wave) + 0.42 * wave);
      bar.scale.y = Math.max(0.14, s);
    }

    // 奖杯
    this.trophy.visible = this.phase === 'result';
    if (this.trophy.visible) {
      this.trophy.rotation.y = this.reduced ? 0.35 : Math.sin(tMs * 0.0008) * 0.45;
      this.trophy.position.y = 0.66 + (this.reduced ? 0 : Math.sin(tMs * 0.002) * 0.04);
    }
  }

  private updateRings(dt: number): void {
    for (const slot of [...this.ringPool, ...this.goldRings]) {
      if (!slot.active) continue;
      slot.life += dt;
      const p = Math.min(1, slot.life / slot.dur);
      const ease = 1 - Math.pow(1 - p, 3);
      const sc = 0.28 + (slot.targetScale - 0.28) * ease;
      slot.obj.scale.set(sc, 1, sc);
      const op = Math.pow(1 - p, 1.4);
      for (const m of slot.mats) m.opacity = op * 0.92;
      if (p >= 1) {
        slot.active = false;
        slot.obj.visible = false;
      }
    }
  }

  private updateEnvAnim(dt: number): void {
    const env = this.envRoots[this.theme];
    if (!env || this.reduced) return;
    if (this.theme === 'neon') {
      const ball = env.getObjectByName('DiscoBall');
      const cut = env.getObjectByName('DiscoCut');
      if (ball) ball.rotation.y += dt * 0.00055;
      if (cut) cut.rotation.y -= dt * 0.0004;
    } else if (this.theme === 'cosmic') {
      for (let i = 0; i < 3; i += 1) {
        const gate = env.getObjectByName(`StarGate${i}`);
        if (gate) gate.rotation.z += dt * (i % 2 === 0 ? 0.00007 : -0.00006);
      }
      const station = env.getObjectByName('StationRing');
      if (station) station.rotation.z += dt * 0.00016;
    }
  }

  setDebugCamera(cam: { pos: [number, number, number]; target: [number, number, number]; fov?: number } | null): void {
    this.debugCam = cam;
  }

  getNoteScreenPos(lane: number, z: number): { x: number; y: number; visible: boolean } {
    const p = this.stage.projectToView(LANE_X[lane] ?? 0, NOTE_Y, z);
    return { x: p.x, y: p.y, visible: p.visible };
  }

  /** 世界坐标 → 视口 CSS 像素（供适配审计验证三轨 / 判定线是否落在可视区域内） */
  projectPoint(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const p = this.stage.projectToView(x, y, z);
    return { x: p.x, y: p.y, visible: p.visible };
  }

  getStats(): Record<string, unknown> {
    const stats = this.stage.getStats();
    let visibleNotes = 0;
    for (const n of this.chartNotes) if (n.node.visible) visibleNotes += 1;
    return {
      theme: this.theme,
      phase: this.phase,
      calls: stats.calls,
      triangles: stats.triangles,
      quality: stats.quality,
      dpr: stats.dpr,
      postfx: stats.postfx,
      postfxState: stats.postfxState,
      env: stats.env,
      chartNotes: this.chartNotes.length,
      visibleNotes,
      eqBars: this.eqBars.length,
      camera: {
        pos: [Number(this.camPos.x.toFixed(2)), Number(this.camPos.y.toFixed(2)), Number(this.camPos.z.toFixed(2))],
        target: [Number(this.camTarget.x.toFixed(2)), Number(this.camTarget.y.toFixed(2)), Number(this.camTarget.z.toFixed(2))],
        fov: Number(this.camFov.toFixed(1)),
        aspect: Number((this.stage.camera.aspect || 1).toFixed(3)),
      },
      textures: {
        neon: Object.keys(this.textures.neon).length,
        cyber: Object.keys(this.textures.cyber).length,
        cosmic: Object.keys(this.textures.cosmic).length,
      },
      texturesTotal: Object.values(this.textures).reduce((n, t) => n + Object.keys(t).length, 0),
    };
  }

  onQualityChanged(): void {
    const q = this.stage.getStats().quality;
    const limit = q === 'smooth' ? 96 : q === 'high' ? 220 : 360;
    this.fx.setMaxParticles(limit);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stage.scene.remove(this.root);
    this.fx.dispose();
    for (const k of ['neon', 'cyber', 'cosmic'] as const) {
      for (const tex of Object.values(this.textures[k])) tex?.dispose();
    }
  }
}