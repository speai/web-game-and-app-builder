import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, Object3D, Vector3 } from 'three';
import { InstancedSceneBatch } from '@games3d/render';

function makeTemplate(): { root: Group; a: Mesh; b: Mesh; parent: Object3D } {
  const root = new Group();
  root.position.set(10, 0, 5); // 模板根自带偏移：批处理应以「相对根的局部变换」为准
  const parent = new Object3D();
  parent.position.set(0, 2, 0);
  const matA = new MeshBasicMaterial();
  const matB = new MeshBasicMaterial();
  const a = new Mesh(new BoxGeometry(1, 1, 1), matA);
  a.position.set(3, 0, 0);
  const b = new Mesh(new BoxGeometry(2, 2, 2), matB);
  b.position.set(0, 1, 0);
  parent.add(a);
  root.add(parent);
  root.add(b);
  return { root, a, b, parent };
}

describe('InstancedSceneBatch', () => {
  it('rejects invalid capacity', () => {
    const { root } = makeTemplate();
    expect(() => new InstancedSceneBatch(root, 0)).toThrow(RangeError);
    expect(() => new InstancedSceneBatch(root, 2.5)).toThrow(RangeError);
  });

  it('creates one InstancedMesh per template mesh, hidden and empty initially', () => {
    const { root } = makeTemplate();
    const batch = new InstancedSceneBatch(root, 3, 'Env');
    expect(batch.capacity).toBe(3);
    expect(batch.meshes).toHaveLength(2);
    for (const m of batch.meshes) {
      expect(m.count).toBe(0);
      expect(m.visible).toBe(false);
      expect(m.frustumCulled).toBe(false);
      expect(m.name.startsWith('Env:')).toBe(true);
    }
  });

  it('writes instance translations relative to the template root (root offset ignored)', () => {
    const { root } = makeTemplate();
    const batch = new InstancedSceneBatch(root, 2);
    expect(batch.setInstance(0, 0, 0, -36)).toBe(true);
    // a 相对根：parent(0,2,0) + a(3,0,0) → (3,2,0)，再叠加实例平移 (0,0,-36)
    const tmp = new Matrix4();
    batch.meshes[0]!.getMatrixAt(0, tmp);
    const pa = new Vector3().setFromMatrixPosition(tmp);
    expect([pa.x, pa.y, pa.z]).toEqual([3, 2, -36]);
    batch.meshes[1]!.getMatrixAt(0, tmp);
    const pb = new Vector3().setFromMatrixPosition(tmp);
    expect([pb.x, pb.y, pb.z]).toEqual([0, 1, -36]);
    // 直接验证矩阵平移分量（列主序 12/13/14）
    const arr = Array.from(batch.meshes[0]!.instanceMatrix.array as ArrayLike<number>);
    expect(arr[12]).toBeCloseTo(3, 5);
    expect(arr[13]).toBeCloseTo(2, 5);
    expect(arr[14]).toBeCloseTo(-36, 5);
  });

  it('commit clamps count, toggles visibility and flags upload', () => {
    const { root } = makeTemplate();
    const batch = new InstancedSceneBatch(root, 2);
    batch.setInstance(0, 0, 0, 0);
    batch.commit(5);
    expect(batch.meshes[0]!.count).toBe(2);
    expect(batch.meshes[0]!.visible).toBe(true);
    batch.commit(0);
    expect(batch.meshes[0]!.count).toBe(0);
    expect(batch.meshes[0]!.visible).toBe(false);
    batch.commit(-3);
    expect(batch.meshes[0]!.count).toBe(0);
  });

  it('rejects out-of-range instance indices', () => {
    const { root } = makeTemplate();
    const batch = new InstancedSceneBatch(root, 2);
    expect(batch.setInstance(-1, 0, 0, 0)).toBe(false);
    expect(batch.setInstance(2, 0, 0, 0)).toBe(false);
    expect(batch.setInstance(1, 5, 0, 7)).toBe(true);
    const tmp = new Matrix4();
    batch.meshes[1]!.getMatrixAt(1, tmp);
    const p = new Vector3().setFromMatrixPosition(tmp);
    expect([p.x, p.y, p.z]).toEqual([5, 1, 7]);
  });

  it('supports per-instance Y rotation (pickups spin around Y)', () => {
    const { root } = makeTemplate();
    const batch = new InstancedSceneBatch(root, 2);
    expect(batch.setInstance(0, 1, 2, -3, Math.PI / 2)).toBe(true);
    const tmp = new Matrix4();
    batch.meshes[1]!.getMatrixAt(0, tmp);
    // 模板 b 局部平移 (0,1,0)：绕 Y 转 90° 后仍为 (0,1,0)，再平移 (1,2,-3) → (1,3,-3)
    const p = new Vector3().setFromMatrixPosition(tmp);
    expect(p.x).toBeCloseTo(1, 5);
    expect(p.y).toBeCloseTo(3, 5);
    expect(p.z).toBeCloseTo(-3, 5);
    // 绕 Y 转 90°：列主序 m11=cosθ→0（arr[0]），m13=-sinθ→-1（arr[2]），m31=sinθ→+1（arr[8]）
    const arr = Array.from(batch.meshes[1]!.instanceMatrix.array as ArrayLike<number>);
    expect(arr[0]).toBeCloseTo(0, 5);
    expect(arr[2]).toBeCloseTo(-1, 5);
    expect(arr[8]).toBeCloseTo(1, 5);
  });
});