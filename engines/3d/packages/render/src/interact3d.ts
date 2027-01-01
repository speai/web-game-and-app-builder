// 交互与骨骼动画小工具（0.6.0 新增）：把 three 的 Raycaster / AnimationMixer 包在 @games3d/render 内，
// app 层只通过这里做「屏幕点选 3D 目标」与「GLB 片段动画播放」，不直接 import three。

import {
  AnimationMixer,
  CanvasTexture,
  CircleGeometry,
  LoopOnce,
  LoopRepeat,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  SRGBColorSpace,
  Vector2,
  type AnimationAction,
  type AnimationClip,
  type Object3D,
} from 'three';
import { clone as cloneWithSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { Stage3D } from './stage3d.js';

/** 克隆带骨骼蒙皮的 GLB 子树（three 原生 clone 不会重绑骨骼，必须走 SkeletonUtils）。 */
export function cloneSkinned<T extends Object3D>(root: T): T {
  return cloneWithSkeleton(root) as T;
}

/**
 * 点击拾取板：一块水平放置的圆形网格，visible=false 不参与渲染 / 不占 draw call，
 * 但 Raycaster 仍会命中它（three 的射线求交不检查 visible）。把它挂到洞口组下即可扩大点击热区。
 */
export function createPickPlate(radius: number): Mesh {
  const geometry = new CircleGeometry(radius, 18);
  const material = new MeshBasicMaterial({ name: 'PickPlateMaterial', colorWrite: false, depthWrite: false, depthTest: false, transparent: true });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'PickPlate';
  mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;
  return mesh;
}

let pitDiscMaterial: MeshBasicMaterial | null = null;

/**
 * 洞口黑影盘：盖在台面（草地 / 瓷砖 / 石板）之上的深色圆盘（径向渐变，中黑边棕），
 * 让「地洞」看起来是真的向下凹陷，并借深度测试遮住尚未冒头 / 被敲下去的角色下半身。
 * 位置贴着洞口金环内沿（半径 ≤ 0.63），不参与拾取。
 */
export function createPitDisc(radius: number): Mesh {
  if (!pitDiscMaterial) {
    const size = 128;
    const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    const ctx = canvas ? canvas.getContext('2d') : null;
    if (canvas && ctx) {
      canvas.width = size;
      canvas.height = size;
      const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.04, size / 2, size / 2, size * 0.5);
      g.addColorStop(0, '#090604');
      g.addColorStop(0.58, '#1a100a');
      g.addColorStop(0.86, '#382315');
      g.addColorStop(1, '#2b1a10');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      const tex = new CanvasTexture(canvas);
      tex.name = 'PitDiscTexture';
      tex.colorSpace = SRGBColorSpace;
      pitDiscMaterial = new MeshBasicMaterial({ name: 'PitDiscMaterial', map: tex });
    } else {
      pitDiscMaterial = new MeshBasicMaterial({ name: 'PitDiscMaterial', color: 0x150d09 });
    }
  }
  const mesh = new Mesh(new CircleGeometry(radius, 30), pitDiscMaterial);
  mesh.name = 'PitDisc';
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export interface PickHit {
  root: Object3D;
  /** 实际命中的网格（可能是 root 的后代）。 */
  object: Object3D;
  /** 世界坐标命中点。 */
  point: [number, number, number];
  /** 相机到命中点的距离。 */
  distance: number;
  /** 屏幕坐标（CSS 像素，左上原点）。 */
  screenX: number;
  screenY: number;
}

interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * 从屏幕坐标（clientX/clientY）向场景发一条射线，返回最近的一个命中目标；没命中返回 null。
 * targets 中的对象会被递归求交，命中后代时向上归并到 targets 里的根。
 */
export function pickFromScreen(
  stage: Pick<Stage3D, 'camera' | 'canvas'>,
  clientX: number,
  clientY: number,
  targets: readonly Object3D[],
): PickHit | null {
  if (targets.length === 0) return null;
  const canvas = stage.canvas as unknown as { getBoundingClientRect?: () => RectLike };
  const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: 1, height: 1 };
  const w = rect.width || 1;
  const h = rect.height || 1;
  const ndcX = ((clientX - rect.left) / w) * 2 - 1;
  const ndcY = -(((clientY - rect.top) / h) * 2 - 1);
  const raycaster = new Raycaster();
  raycaster.setFromCamera(new Vector2(ndcX, ndcY), stage.camera);
  const hits = raycaster.intersectObjects(targets as Object3D[], true);
  if (hits.length === 0) return null;
  const hit = hits[0]!;
  let root: Object3D | null = null;
  for (const t of targets) {
    let cur: Object3D | null = hit.object;
    while (cur) {
      if (cur === t) {
        root = t;
        break;
      }
      cur = cur.parent;
    }
    if (root) break;
  }
  if (!root) return null;
  return {
    root,
    object: hit.object,
    point: [hit.point.x, hit.point.y, hit.point.z],
    distance: hit.distance,
    screenX: clientX,
    screenY: clientY,
  };
}

export interface AnimPlayOptions {
  /** 默认 true；false 时只播一次并停在末帧。 */
  loop?: boolean;
  /** 单次播放结束时停在最后一帧（默认 true）。 */
  clamp?: boolean;
  /** 交叉淡入淡出时长（毫秒，默认 120）。 */
  fadeMs?: number;
  /** 播放速度倍率（默认 1）。 */
  timeScale?: number;
  /** 重新从第 0 帧播放（默认 true）。 */
  reset?: boolean;
}

interface ActiveEntry {
  action: AnimationAction;
  name: string;
}

/**
 * 骨骼 / 关键帧片段播放器：包一层 AnimationMixer，按 GLB 里的 clip 名字播放片段。
 * 同一时间只保留一个主片段，切换时自动交叉淡入淡出。
 */
export class CharacterAnimator {
  readonly root: Object3D;
  private readonly mixer: AnimationMixer;
  private readonly clips = new Map<string, AnimationClip>();
  private readonly actions = new Map<string, AnimationAction>();
  private active: ActiveEntry | null = null;
  private disposed = false;

  constructor(root: Object3D, clips?: readonly AnimationClip[]) {
    this.root = root;
    this.mixer = new AnimationMixer(root);
    const list = clips ?? (root as unknown as { animations?: AnimationClip[] }).animations ?? [];
    for (const clip of list) this.clips.set(clip.name, clip);
  }

  /** 可用片段名（GLB 内 animation 名称）。 */
  names(): string[] {
    return [...this.clips.keys()];
  }

  has(name: string): boolean {
    return this.clips.has(name);
  }

  get current(): string {
    return this.active?.name ?? '';
  }

  /** 当前是否停在末帧（单次片段播完且 clamp 时返回 true）。 */
  get finished(): boolean {
    if (!this.active) return true;
    return this.active.action.paused || !this.active.action.isRunning();
  }

  play(name: string, opts: AnimPlayOptions = {}): boolean {
    if (this.disposed) return false;
    const clip = this.clips.get(name);
    if (!clip) return false;
    if (this.active && this.active.name === name && opts.reset === false) {
      this.active.action.setEffectiveTimeScale(opts.timeScale ?? 1);
      return true;
    }
    let next = this.actions.get(name);
    if (!next) {
      next = this.mixer.clipAction(clip);
      this.actions.set(name, next);
    }
    const loop = opts.loop !== false;
    const fade = Math.max(0, opts.fadeMs ?? 120) / 1000;
    next.enabled = true;
    next.clampWhenFinished = opts.clamp !== false;
    next.setLoop(loop ? LoopRepeat : LoopOnce, loop ? Infinity : 1);
    next.setEffectiveTimeScale(opts.timeScale ?? 1);
    next.setEffectiveWeight(1);
    if (opts.reset !== false) next.reset();
    if (this.active && this.active.action !== next && fade > 0) this.active.action.fadeOut(fade);
    if (fade > 0 && opts.reset !== false) next.fadeIn(fade);
    next.play();
    this.active = { action: next, name };
    return true;
  }

  /** 停止所有片段（回到绑定姿态）。 */
  stopAll(): void {
    this.mixer.stopAllAction();
    this.active = null;
  }

  update(dtMs: number): void {
    if (this.disposed) return;
    this.mixer.update(Math.max(0, dtMs) / 1000);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopAll();
    this.mixer.uncacheRoot(this.root);
  }
}

/** 统计一棵 GLB 子树里的 SkinnedMesh 数量与骨骼数量（验收探针用）。 */
export function skinStats(root: Object3D): { skinnedMeshes: number; bones: number; clipNames: string[] } {
  let skinnedMeshes = 0;
  let bones = 0;
  root.traverse((o) => {
    const anyO = o as unknown as { isSkinnedMesh?: boolean; isBone?: boolean };
    if (anyO.isSkinnedMesh) skinnedMeshes += 1;
    if (anyO.isBone) bones += 1;
  });
  const clips = (root as unknown as { animations?: AnimationClip[] }).animations ?? [];
  return { skinnedMeshes, bones, clipNames: clips.map((c) => c.name) };
}