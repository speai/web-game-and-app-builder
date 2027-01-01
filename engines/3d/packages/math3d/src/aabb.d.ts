import { type Vec3 } from './vec3';
export interface Aabb {
    readonly min: Vec3;
    readonly max: Vec3;
}
export interface Sphere {
    readonly center: Vec3;
    readonly radius: number;
}
export interface Ray {
    readonly origin: Vec3;
    /** 方向（不必归一化；参数 t 以 dir 为单位） */
    readonly dir: Vec3;
}
export interface RayHit {
    hit: boolean;
    /** 命中时的参数 t；未命中为 0 */
    t: number;
}
export declare function aabbFromCenterSize(center: Vec3, size: Vec3): Aabb;
export declare function aabbOverlap(a: Aabb, b: Aabb): boolean;
export declare function aabbContainsPoint(a: Aabb, p: Vec3): boolean;
export declare function aabbExpand(a: Aabb, margin: number): Aabb;
export declare function aabbMerge(a: Aabb, b: Aabb): Aabb;
export declare function sphereSphere(a: Sphere, b: Sphere): boolean;
export declare function sphereAabb(s: Sphere, b: Aabb): boolean;
/** 射线-AABB（slab 法）；起点在盒内时 t = 0 且 hit = true */
export declare function rayAabb(ray: Ray, box: Aabb, maxT?: number): RayHit;
/** 射线-球；起点在球内时 t = 0 且 hit = true */
export declare function raySphere(ray: Ray, sphere: Sphere, maxT?: number): RayHit;
