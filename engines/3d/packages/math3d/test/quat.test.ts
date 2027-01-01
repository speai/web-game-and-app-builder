import { describe, expect, it } from 'vitest';
import { HALF_PI, Q_IDENTITY, quat, v3, type Quat, type Vec3 } from '../src/index';

function expectVec(actual: Vec3, expected: Vec3, eps = 1e-12): void {
  expect(Math.abs(actual[0] - expected[0])).toBeLessThan(eps);
  expect(Math.abs(actual[1] - expected[1])).toBeLessThan(eps);
  expect(Math.abs(actual[2] - expected[2])).toBeLessThan(eps);
}

describe('quat', () => {
  it('identity leaves vectors unchanged', () => {
    expectVec(quat.rotateVec3(Q_IDENTITY, [1, 2, 3]), [1, 2, 3]);
  });

  it('90° rotations around principal axes', () => {
    const qz = quat.fromAxisAngle([0, 0, 1], HALF_PI);
    expectVec(quat.rotateVec3(qz, [1, 0, 0]), [0, 1, 0]);
    const qx = quat.fromAxisAngle([1, 0, 0], HALF_PI);
    expectVec(quat.rotateVec3(qx, [0, 1, 0]), [0, 0, 1]);
    const qy = quat.fromAxisAngle([0, 1, 0], HALF_PI);
    expectVec(quat.rotateVec3(qy, [0, 0, 1]), [1, 0, 0]);
  });

  it('non-unit axis is normalised; zero axis yields identity', () => {
    const a = quat.fromAxisAngle([0, 0, 5], HALF_PI);
    const b = quat.fromAxisAngle([0, 0, 1], HALF_PI);
    expectVec(quat.rotateVec3(a, [1, 0, 0]), quat.rotateVec3(b, [1, 0, 0]));
    expect(quat.fromAxisAngle([0, 0, 0], 1)).toEqual(Q_IDENTITY);
  });

  it('multiply composes rotations: multiply(a, b) applies b first, then a', () => {
    const qx = quat.fromAxisAngle([1, 0, 0], HALF_PI);
    const qz = quat.fromAxisAngle([0, 0, 1], HALF_PI);
    const combined: Quat = quat.multiply(qz, qx);
    // (0,1,0) --qx--> (0,0,1) --qz--> (0,0,1)
    expectVec(quat.rotateVec3(combined, [0, 1, 0]), [0, 0, 1]);
    // (1,0,0) --qx--> (1,0,0) --qz--> (0,1,0)
    expectVec(quat.rotateVec3(combined, [1, 0, 0]), [0, 1, 0]);
  });

  it('normalize repairs scaled quaternions and zero maps to identity', () => {
    const q = quat.fromAxisAngle([0, 0, 1], HALF_PI);
    const scaled: Quat = [q[0] * 3, q[1] * 3, q[2] * 3, q[3] * 3];
    const fixed = quat.normalize(scaled);
    expectVec(quat.rotateVec3(fixed, [1, 0, 0]), [0, 1, 0]);
    expect(quat.normalize([0, 0, 0, 0])).toEqual(Q_IDENTITY);
  });

  it('conjugate is the inverse rotation', () => {
    const q = quat.fromAxisAngle([1, 2, 3], 1.234);
    const v: Vec3 = [0.5, -1.5, 2.5];
    const rotated = quat.rotateVec3(q, v);
    const back = quat.rotateVec3(quat.conjugate(q), rotated);
    expectVec(back, v, 1e-11);
    expect(v3.length(rotated)).toBeCloseTo(v3.length(v), 11);
  });
});