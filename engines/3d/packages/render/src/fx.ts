// FxLayer3D：轻量粒子层（环形缓冲，确定性伪随机，不依赖 Math.random）+ 相机震动。
// 粒子上限随画质档变化（ultra 360 / high 200 / smooth 96，见 quality.ts）。

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Points,
  PointsMaterial,
} from 'three';
import type { Vec3Tuple } from './camera-rigs.js';

export type RgbTuple = readonly [number, number, number];

export interface FxEmitOptions {
  position: Vec3Tuple;
  count?: number;
  /** 颜色：0xRRGGBB 或 [r,g,b]（0..1） */
  color?: number | RgbTuple;
  /** 初速度大小（单位/秒） */
  speed?: number;
  /** 速度方向随机抖动（0..1） */
  spread?: number;
  lifeMs?: number;
  /** 重力加速度（单位/秒²，负值下落） */
  gravity?: number;
  /** 粒子像素大小（写入材质 size） */
  size?: number;
}

const HIDDEN_Y = -9999;

function nextState(state: number): { state: number; value: number } {
  // mulberry32 同款（内联避免 render 依赖 core；仅用于视觉抖动，不参与玩法确定性）
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { state: next, value };
}

function colorToRgb(color: number | RgbTuple): [number, number, number] {
  if (typeof color === 'number') {
    const c = new Color(color);
    return [c.r, c.g, c.b];
  }
  return [color[0], color[1], color[2]];
}

export class FxLayer3D {
  readonly points: Points;
  readonly capacity: number;
  private limit: number;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly velocities: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly gravity: Float32Array;
  private readonly positionAttr: BufferAttribute;
  private readonly colorAttr: BufferAttribute;
  private readonly material: PointsMaterial;
  private readonly geometry: BufferGeometry;
  private cursor = 0;
  private rngState = 0x9e3779b9;
  private alive = 0;
  private disposed = false;

  constructor(capacity = 360) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new RangeError(`FxLayer3D capacity must be a positive integer, got ${String(capacity)}`);
    }
    this.capacity = capacity;
    this.limit = capacity;
    this.positions = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 3);
    this.velocities = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.gravity = new Float32Array(capacity);
    for (let i = 0; i < capacity; i += 1) {
      this.positions[i * 3 + 1] = HIDDEN_Y;
      this.colors[i * 3] = 1;
      this.colors[i * 3 + 1] = 1;
      this.colors[i * 3 + 2] = 1;
    }
    this.positionAttr = new BufferAttribute(this.positions, 3);
    this.positionAttr.setUsage(DynamicDrawUsage);
    this.colorAttr = new BufferAttribute(this.colors, 3);
    this.colorAttr.setUsage(DynamicDrawUsage);
    this.geometry = new BufferGeometry();
    this.geometry.setAttribute('position', this.positionAttr);
    this.geometry.setAttribute('color', this.colorAttr);
    this.geometry.setDrawRange(0, capacity);
    this.material = new PointsMaterial({
      size: 0.14,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    this.points = new Points(this.geometry, this.material);
    this.points.name = 'FxLayer3D';
    this.points.frustumCulled = false;
  }

  /** 画质档更新粒子上限；缩小时立即隐藏超出的粒子 */
  setMaxParticles(limit: number): void {
    const clamped = Math.max(1, Math.min(this.capacity, Math.floor(limit)));
    this.limit = clamped;
    this.geometry.setDrawRange(0, clamped);
    for (let i = clamped; i < this.capacity; i += 1) {
      if (this.life[i]! > 0) {
        this.life[i] = 0;
        this.positions[i * 3 + 1] = HIDDEN_Y;
      }
    }
    if (this.cursor >= clamped) this.cursor = 0;
    this.recount();
    this.positionAttr.needsUpdate = true;
  }

  get maxParticles(): number {
    return this.limit;
  }

  get activeCount(): number {
    return this.alive;
  }

  /** 从 position 发射一簇粒子；返回实际发射数量（池按环形覆盖最旧粒子） */
  emit(options: FxEmitOptions): number {
    if (this.disposed) return 0;
    const count = Math.max(1, Math.floor(options.count ?? 8));
    const speed = options.speed ?? 3;
    const spread = Math.max(0, Math.min(1, options.spread ?? 0.6));
    const lifeMs = options.lifeMs ?? 600;
    const gravity = options.gravity ?? -6;
    const rgb = colorToRgb(options.color ?? 0xffffff);
    if (options.size !== undefined) this.material.size = options.size;
    for (let n = 0; n < count; n += 1) {
      const i = this.cursor % this.limit;
      this.cursor = (i + 1) % this.limit;
      // 均匀球面方向
      const r1 = nextState(this.rngState);
      this.rngState = r1.state;
      const r2 = nextState(this.rngState);
      this.rngState = r2.state;
      const theta = r1.value * Math.PI * 2;
      const z = (r2.value * 2 - 1) * (0.35 + spread * 0.65);
      const planar = Math.sqrt(Math.max(0, 1 - z * z));
      const r3 = nextState(this.rngState);
      this.rngState = r3.state;
      const magnitude = speed * (0.45 + r3.value * 0.55);
      this.velocities[i * 3] = Math.cos(theta) * planar * magnitude;
      this.velocities[i * 3 + 1] = Math.abs(z) * magnitude * 0.9 + 0.4;
      this.velocities[i * 3 + 2] = Math.sin(theta) * planar * magnitude;
      this.positions[i * 3] = options.position[0];
      this.positions[i * 3 + 1] = options.position[1];
      this.positions[i * 3 + 2] = options.position[2];
      this.colors[i * 3] = rgb[0];
      this.colors[i * 3 + 1] = rgb[1];
      this.colors[i * 3 + 2] = rgb[2];
      this.life[i] = lifeMs;
      this.maxLife[i] = lifeMs;
      this.gravity[i] = gravity;
    }
    this.positionsDirty();
    this.recount();
    return count;
  }

  /** 推进模拟；dtMs 建议钳制在 0..250ms */
  update(dtMs: number): void {
    if (this.disposed || !(dtMs > 0)) return;
    const dt = Math.min(dtMs, 250) / 1000;
    let changed = false;
    for (let i = 0; i < this.limit; i += 1) {
      if (this.life[i]! <= 0) continue;
      changed = true;
      this.life[i] = this.life[i]! - dtMs;
      if (this.life[i]! <= 0) {
        this.positions[i * 3 + 1] = HIDDEN_Y;
        continue;
      }
      this.velocities[i * 3 + 1] = this.velocities[i * 3 + 1]! + this.gravity[i]! * dt;
      this.positions[i * 3] = this.positions[i * 3]! + this.velocities[i * 3]! * dt;
      this.positions[i * 3 + 1] = this.positions[i * 3 + 1]! + this.velocities[i * 3 + 1]! * dt;
      this.positions[i * 3 + 2] = this.positions[i * 3 + 2]! + this.velocities[i * 3 + 2]! * dt;
    }
    if (changed) {
      this.positionsDirty();
      this.recount();
    }
  }

  private positionsDirty(): void {
    this.positionAttr.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
  }

  private recount(): void {
    let alive = 0;
    for (let i = 0; i < this.limit; i += 1) if (this.life[i]! > 0) alive += 1;
    this.alive = alive;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.geometry.dispose();
    this.material.dispose();
    this.alive = 0;
  }
}

export interface CameraShakeOptions {
  /** 最大平移幅度（世界单位），默认 0.25 */
  maxOffset?: number;
  /** 每秒 trauma 衰减速度，默认 1.8 */
  decayPerSecond?: number;
}

/** 相机震动：trauma² 缩放噪声；reduced-motion 时永远输出 0；确定性可测 */
export class CameraShake {
  private trauma = 0;
  private timeMs = 0;
  private readonly maxOffset: number;
  private readonly decayPerSecond: number;

  constructor(options: CameraShakeOptions = {}) {
    this.maxOffset = options.maxOffset ?? 0.25;
    this.decayPerSecond = options.decayPerSecond ?? 1.8;
  }

  get level(): number {
    return this.trauma;
  }

  add(amount: number, reducedMotion = false): void {
    if (reducedMotion || !(amount > 0)) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** 推进并采样一个 3D 偏移；reducedMotion 立即清零 */
  update(dtMs: number, reducedMotion = false): [number, number, number] {
    if (reducedMotion) {
      this.trauma = 0;
      return [0, 0, 0];
    }
    const dt = Math.max(0, dtMs);
    this.timeMs += dt;
    this.trauma = Math.max(0, this.trauma - (dt / 1000) * this.decayPerSecond);
    if (this.trauma <= 1e-4) {
      this.trauma = 0;
      return [0, 0, 0];
    }
    const amp = this.trauma * this.trauma * this.maxOffset;
    const t = this.timeMs * 0.06;
    return [noise(t) * amp, noise(t + 17.13) * amp, noise(t + 41.71) * amp * 0.5];
  }
}

function noise(x: number): number {
  const s = Math.sin(x) * 43758.5453123;
  return (s - Math.floor(s)) * 2 - 1;
}