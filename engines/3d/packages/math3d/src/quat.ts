// 四元数最小集：[x, y, z, w]；只做旋转，不依赖 three。旋转公式假定单位四元数。

import { dCos, dSin } from './trig';
import { normalize, type Vec3 } from './vec3';

export type Quat = readonly [number, number, number, number];

export const Q_IDENTITY: Quat = [0, 0, 0, 1];

export function quatIdentity(): Quat {
  return Q_IDENTITY;
}

/** 绕单位轴 axis 旋转 angle（弧度） */
export function quatFromAxisAngle(axis: Vec3, angle: number): Quat {
  const n = normalize(axis);
  if (n[0] === 0 && n[1] === 0 && n[2] === 0) return Q_IDENTITY;
  const half = angle / 2;
  const s = dSin(half);
  return [n[0] * s, n[1] * s, n[2] * s, dCos(half)];
}

export function quatNormalize(q: Quat): Quat {
  const len = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]);
  if (len === 0) return Q_IDENTITY;
  return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
}

/** 复合：先施加 b 再施加 a（等价于矩阵 A·B） */
export function quatMultiply(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

export function quatConjugate(q: Quat): Quat {
  return [-q[0], -q[1], -q[2], q[3]];
}

/** 用（单位）四元数旋转向量：v' = v + 2·cross(q.xyz, cross(q.xyz, v) + q.w·v) */
export function quatRotateVec3(q: Quat, v: Vec3): Vec3 {
  const [qx, qy, qz, qw] = q;
  const [vx, vy, vz] = v;
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx),
  ];
}

export const quat = {
  identity: quatIdentity,
  fromAxisAngle: quatFromAxisAngle,
  normalize: quatNormalize,
  multiply: quatMultiply,
  conjugate: quatConjugate,
  rotateVec3: quatRotateVec3,
} as const;