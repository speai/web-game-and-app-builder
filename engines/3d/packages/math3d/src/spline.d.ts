import { type Vec3 } from './vec3';
export type SplineKind = 'polyline' | 'catmull-rom';
export interface SplineOptions {
    /** 默认 catmull-rom */
    kind?: SplineKind;
    closed?: boolean;
}
/** 沿折线等参数采样（每段等分参数，不等弧长） */
export declare function samplePolyline(points: readonly Vec3[], t: number): Vec3;
/** Catmull-Rom（张力 0.5）采样；open 时两端用端点复制，closed 时首尾相接 */
export declare function sampleCatmullRom(points: readonly Vec3[], t: number, closed?: boolean): Vec3;
export declare function sampleSpline(points: readonly Vec3[], t: number, options?: SplineOptions): Vec3;
/** 等参数重采样为 count 个点（含两端；closed 时首尾重合） */
export declare function resampleSpline(points: readonly Vec3[], count: number, options?: SplineOptions): Vec3[];
