import { type Vec3 } from './vec3';
export type Quat = readonly [number, number, number, number];
export declare const Q_IDENTITY: Quat;
export declare function quatIdentity(): Quat;
/** 绕单位轴 axis 旋转 angle（弧度） */
export declare function quatFromAxisAngle(axis: Vec3, angle: number): Quat;
export declare function quatNormalize(q: Quat): Quat;
/** 复合：先施加 b 再施加 a（等价于矩阵 A·B） */
export declare function quatMultiply(a: Quat, b: Quat): Quat;
export declare function quatConjugate(q: Quat): Quat;
/** 用（单位）四元数旋转向量：v' = v + 2·cross(q.xyz, cross(q.xyz, v) + q.w·v) */
export declare function quatRotateVec3(q: Quat, v: Vec3): Vec3;
export declare const quat: {
    readonly identity: typeof quatIdentity;
    readonly fromAxisAngle: typeof quatFromAxisAngle;
    readonly normalize: typeof quatNormalize;
    readonly multiply: typeof quatMultiply;
    readonly conjugate: typeof quatConjugate;
    readonly rotateVec3: typeof quatRotateVec3;
};
