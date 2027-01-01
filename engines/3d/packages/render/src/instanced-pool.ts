// InstancedPool：固定容量的实例池（金币 / 障碍 / 方块 / 粒子替身等），支持 acquire / release 复用与零缩放隐藏。
// 用法：acquire 拿索引 → setTransform 写变换 → commit 提交；release 归还索引并把该实例缩放到 0。

import {
  Color,
  DynamicDrawUsage,
  Euler,
  InstancedMesh,
  Matrix4,
  Object3D,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import type { Vec3Tuple } from './camera-rigs.js';

export interface InstancedPoolOptions {
  capacity: number;
  geometry: BufferGeometry;
  /** 单材质或材质数组（多材质 GLB 例如双色金币） */
  material: Material | Material[];
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** 给所有实例一个基础颜色（可选） */
  color?: number | string;
}

export interface InstanceTransform {
  position: Vec3Tuple;
  rotationY?: number;
  scale?: number | Vec3Tuple;
  color?: number | string;
}

export class InstancedPool {
  readonly mesh: InstancedMesh;
  readonly capacity: number;
  private readonly free: number[] = [];
  private readonly active = new Set<number>();
  private readonly dummy = new Object3D();
  private readonly matrixDirty = { value: true };
  private colorDirty = false;

  constructor(options: InstancedPoolOptions) {
    if (!Number.isInteger(options.capacity) || options.capacity < 1) {
      throw new RangeError(`InstancedPool capacity must be a positive integer, got ${String(options.capacity)}`);
    }
    this.capacity = options.capacity;
    const mesh = new InstancedMesh(options.geometry, options.material, options.capacity);
    mesh.name = 'InstancedPool';
    mesh.castShadow = options.castShadow ?? true;
    mesh.receiveShadow = options.receiveShadow ?? true;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    // 全部实例初始隐藏（零缩放矩阵）
    this.dummy.position.set(0, 0, 0);
    this.dummy.rotation.set(0, 0, 0);
    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.capacity; i += 1) {
      mesh.setMatrixAt(i, this.dummy.matrix);
      this.free.push(i);
    }
    if (options.color !== undefined) {
      const base = new Color(options.color);
      for (let i = 0; i < this.capacity; i += 1) mesh.setColorAt(i, base);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    this.mesh = mesh;
  }

  /** 取一个空闲实例；池满返回 null */
  acquire(): number | null {
    const index = this.free.pop();
    if (index === undefined) return null;
    this.active.add(index);
    return index;
  }

  /** 归还实例；隐藏它并放入空闲栈；无效或已归还索引返回 false */
  release(index: number): boolean {
    if (!this.active.has(index)) return false;
    this.active.delete(index);
    this.dummy.position.set(0, 0, 0);
    this.dummy.rotation.set(0, 0, 0);
    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(index, this.dummy.matrix);
    this.matrixDirty.value = true;
    this.free.push(index);
    return true;
  }

  /** 写入某个实例的变换（不立即上传 GPU，commit 时统一 needsUpdate） */
  setTransform(index: number, transform: InstanceTransform): boolean {
    if (!Number.isInteger(index) || index < 0 || index >= this.capacity) return false;
    this.dummy.position.set(transform.position[0], transform.position[1], transform.position[2]);
    this.dummy.rotation.set(0, transform.rotationY ?? 0, 0);
    const scale = transform.scale ?? 1;
    if (typeof scale === 'number') this.dummy.scale.set(scale, scale, scale);
    else this.dummy.scale.set(scale[0], scale[1], scale[2]);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(index, this.dummy.matrix);
    if (transform.color !== undefined) {
      this.mesh.setColorAt(index, new Color(transform.color));
      this.colorDirty = true;
    }
    this.matrixDirty.value = true;
    return true;
  }

  commit(): void {
    if (this.matrixDirty.value) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.matrixDirty.value = false;
    }
    if (this.colorDirty && this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
      this.colorDirty = false;
    }
  }

  activeCount(): number {
    return this.active.size;
  }

  freeCount(): number {
    return this.free.length;
  }

  isActive(index: number): boolean {
    return this.active.has(index);
  }

  /** 清空所有活动实例（归还到空闲栈） */
  releaseAll(): void {
    for (const index of [...this.active]) this.release(index);
    this.commit();
  }

  /** 读取实例矩阵（测试 / 投影用） */
  getMatrix(index: number, target = new Matrix4()): Matrix4 {
    this.mesh.getMatrixAt(index, target);
    return target;
  }

  /** 只释放 InstancedMesh 的实例缓冲；外部 geometry / material 由 TrackedResources 或调用方管理 */
  dispose(): void {
    this.mesh.dispose();
  }
}

/** 组合位置 / 偏航 / 缩放的便捷函数（测试与纯逻辑复用） */
export function composeInstanceMatrix(position: Vec3Tuple, rotationY = 0, scale: number | Vec3Tuple = 1): Matrix4 {
  const matrix = new Matrix4();
  const quaternion = new Quaternion().setFromEuler(new Euler(0, rotationY, 0));
  const scaleVec = typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(scale[0], scale[1], scale[2]);
  matrix.compose(new Vector3(position[0], position[1], position[2]), quaternion, scaleVec);
  return matrix;
}