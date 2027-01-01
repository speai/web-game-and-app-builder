import { describe, expect, it } from 'vitest';
import { BoxGeometry, MeshBasicMaterial, Vector3 } from 'three';
import { InstancedPool, composeInstanceMatrix } from '@games3d/render';

function makePool(capacity = 3): InstancedPool {
  return new InstancedPool({ capacity, geometry: new BoxGeometry(1, 1, 1), material: new MeshBasicMaterial() });
}

describe('InstancedPool', () => {
  it('rejects invalid capacities', () => {
    const geometry = new BoxGeometry();
    const material = new MeshBasicMaterial();
    expect(() => new InstancedPool({ capacity: 0, geometry, material })).toThrow(RangeError);
    expect(() => new InstancedPool({ capacity: 2.5, geometry, material })).toThrow(RangeError);
  });

  it('starts empty with all indices free', () => {
    const pool = makePool(3);
    expect(pool.capacity).toBe(3);
    expect(pool.freeCount()).toBe(3);
    expect(pool.activeCount()).toBe(0);
    expect(pool.isActive(0)).toBe(false);
  });

  it('acquires and releases indices, reusing the most recent release', () => {
    const pool = makePool(2);
    const a = pool.acquire();
    const b = pool.acquire();
    expect(a).toBe(1);
    expect(b).toBe(0);
    expect(pool.acquire()).toBeNull();
    expect(pool.release(a as number)).toBe(true);
    expect(pool.release(a as number)).toBe(false);
    expect(pool.acquire()).toBe(a);
    expect(pool.activeCount()).toBe(2);
  });

  it('writes transforms into the instance matrix', () => {
    const pool = makePool(2);
    const index = pool.acquire() as number;
    expect(pool.setTransform(index, { position: [2, 3, -4], rotationY: Math.PI / 2, scale: 2 })).toBe(true);
    const matrix = pool.getMatrix(index);
    const position = new Vector3().setFromMatrixPosition(matrix);
    expect(position.x).toBeCloseTo(2, 5);
    expect(position.y).toBeCloseTo(3, 5);
    expect(position.z).toBeCloseTo(-4, 5);
    expect(matrix.elements[0]).toBeCloseTo(0, 5); // cos(90°)=0 scaled
    expect(matrix.elements[5]).toBeCloseTo(2, 5); // scale y = 2
  });

  it('supports non-uniform scale and per-instance color', () => {
    const pool = makePool(1);
    const index = pool.acquire() as number;
    expect(pool.setTransform(index, { position: [0, 0, 0], scale: [1, 2, 3], color: 0xff0000 })).toBe(true);
    pool.commit();
    const matrix = pool.getMatrix(index);
    expect(matrix.elements[0]).toBeCloseTo(1, 5);
    expect(matrix.elements[5]).toBeCloseTo(2, 5);
    expect(matrix.elements[10]).toBeCloseTo(3, 5);
    expect(pool.mesh.instanceColor).not.toBeNull();
  });

  it('hides a released instance with a zero-scale matrix', () => {
    const pool = makePool(1);
    const index = pool.acquire() as number;
    pool.setTransform(index, { position: [1, 2, 3], scale: 1.5 });
    pool.release(index);
    const matrix = pool.getMatrix(index);
    const position = new Vector3().setFromMatrixPosition(matrix);
    expect(position.x).toBe(0);
    expect(matrix.elements[0]).toBe(0);
    expect(matrix.elements[5]).toBe(0);
    expect(matrix.elements[10]).toBe(0);
  });

  it('rejects out-of-range indices and releaseAll clears active instances', () => {
    const pool = makePool(3);
    expect(pool.setTransform(-1, { position: [0, 0, 0] })).toBe(false);
    expect(pool.setTransform(3, { position: [0, 0, 0] })).toBe(false);
    expect(pool.release(99)).toBe(false);
    pool.acquire();
    pool.acquire();
    pool.releaseAll();
    expect(pool.activeCount()).toBe(0);
    expect(pool.freeCount()).toBe(3);
  });

  it('composeInstanceMatrix composes translation and scale', () => {
    const matrix = composeInstanceMatrix([1, 2, 3], 0, [2, 2, 2]);
    const position = new Vector3().setFromMatrixPosition(matrix);
    expect([position.x, position.y, position.z]).toEqual([1, 2, 3]);
    expect(matrix.elements[0]).toBeCloseTo(2, 6);
  });
});