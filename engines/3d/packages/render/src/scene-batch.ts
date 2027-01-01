// InstancedSceneBatch：把一份静态场景模板（glTF 导入后常被拆成多个 primitive × material 的 Mesh）
// 批成「每个 primitive 一个 InstancedMesh」，用一份实例平移数组复制到 N 个位置。
// 用途：lane-runner 的 5 个世界块共用同一主题 GLB —— 不批处理时 5 块 × 13 个 primitive = 65 次 draw call，
// 批处理后单主题只占 13 次（见 docs/10 差分调用预算）。
// 约束：模板内不含逐节点动画（lane-runner 的环境块只做整块平移）；调用方负责把 mesh 加进场景并在销毁时 dispose()。

import { DynamicDrawUsage, InstancedMesh, Matrix4, type Material, type Mesh, type Object3D } from 'three';

export class InstancedSceneBatch {
  readonly meshes: InstancedMesh[] = [];
  readonly capacity: number;
  private readonly locals: Matrix4[] = [];
  private readonly _world = new Matrix4();
  private readonly _rot = new Matrix4();
  private readonly _tilt = new Matrix4();
  private readonly _scale = new Matrix4();
  private readonly _out = new Matrix4();

  constructor(template: Object3D, capacity: number, namePrefix = 'Batch') {
    if (!Number.isInteger(capacity) || capacity <= 0) throw new RangeError(`InstancedSceneBatch capacity must be a positive integer, got ${capacity}`);
    this.capacity = capacity;
    template.updateMatrixWorld(true);
    const invRoot = new Matrix4().copy(template.matrixWorld).invert();
    template.traverse((node) => {
      const mesh = node as Mesh;
      if (!(mesh as unknown as { isMesh?: boolean }).isMesh || !mesh.geometry || !mesh.material) return;
      const inst = new InstancedMesh(mesh.geometry, mesh.material as Material, capacity);
      inst.name = `${namePrefix}:${mesh.name || `prim${this.meshes.length}`}`;
      inst.count = 0;
      inst.visible = false;
      inst.frustumCulled = false; // 实例会被整块平移，静态包围球不可信；整批始终提交给渲染器
      inst.castShadow = false;
      inst.receiveShadow = mesh.receiveShadow;
      inst.matrixAutoUpdate = false;
      inst.instanceMatrix.setUsage(DynamicDrawUsage);
      this.locals.push(new Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld));
      this.meshes.push(inst);
    });
  }

  /** 写入第 i 个实例的位姿（模板根位于 (x, y, z)，可绕 Y 轴自转）；索引越界返回 false */
  setInstance(i: number, x: number, y: number, z: number, rotationY = 0): boolean {
    if (!Number.isInteger(i) || i < 0 || i >= this.capacity) return false;
    this._world.makeTranslation(x, y, z);
    if (rotationY !== 0) this._world.multiply(this._rot.makeRotationY(rotationY));
    for (let k = 0; k < this.meshes.length; k += 1) {
      this._out.multiplyMatrices(this._world, this.locals[k]!);
      this.meshes[k]!.setMatrixAt(i, this._out);
    }
    return true;
  }

  /**
   * 写入带俯仰与缩放的实例位姿（0.11.0 新增，供立体三消的平铺宝石 / 弹跳 / 缩放消失使用）。
   * 变换顺序：T(x,y,z) · Ry(rotationY) · Rx(rotationX) · S(scale)；scale ≤ 0 时该实例不可见。
   */
  setInstancePose(i: number, x: number, y: number, z: number, rotationX = 0, rotationY = 0, scale = 1): boolean {
    if (!Number.isInteger(i) || i < 0 || i >= this.capacity) return false;
    this._world.makeTranslation(x, y, z);
    if (rotationY !== 0) this._world.multiply(this._rot.makeRotationY(rotationY));
    if (rotationX !== 0) this._world.multiply(this._tilt.makeRotationX(rotationX));
    if (scale !== 1) this._world.multiply(this._scale.makeScale(scale, scale, scale));
    for (let k = 0; k < this.meshes.length; k += 1) {
      this._out.multiplyMatrices(this._world, this.locals[k]!);
      this.meshes[k]!.setMatrixAt(i, this._out);
    }
    return true;
  }

  /** 提交本帧有效实例数：count 之外的旧矩阵不参与绘制；0 时整批隐藏 */
  commit(count: number): void {
    const n = Math.max(0, Math.min(this.capacity, Math.floor(count)));
    for (const mesh of this.meshes) {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** 只释放实例缓冲；geometry / material 归模板（由 TrackedResources / 调用方管理） */
  dispose(): void {
    for (const mesh of this.meshes) mesh.dispose();
  }
}