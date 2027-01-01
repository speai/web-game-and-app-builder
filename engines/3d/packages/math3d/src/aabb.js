// AABB / 球 / 射线 碰撞与拾取（规则层用；渲染层自己用 three 的 Box3 / Raycaster）。
import { distanceSq, dot, sub } from './vec3';
export function aabbFromCenterSize(center, size) {
    const hx = Math.abs(size[0]) / 2;
    const hy = Math.abs(size[1]) / 2;
    const hz = Math.abs(size[2]) / 2;
    return {
        min: [center[0] - hx, center[1] - hy, center[2] - hz],
        max: [center[0] + hx, center[1] + hy, center[2] + hz],
    };
}
export function aabbOverlap(a, b) {
    return (a.min[0] <= b.max[0] &&
        a.max[0] >= b.min[0] &&
        a.min[1] <= b.max[1] &&
        a.max[1] >= b.min[1] &&
        a.min[2] <= b.max[2] &&
        a.max[2] >= b.min[2]);
}
export function aabbContainsPoint(a, p) {
    return (p[0] >= a.min[0] &&
        p[0] <= a.max[0] &&
        p[1] >= a.min[1] &&
        p[1] <= a.max[1] &&
        p[2] >= a.min[2] &&
        p[2] <= a.max[2]);
}
export function aabbExpand(a, margin) {
    return {
        min: [a.min[0] - margin, a.min[1] - margin, a.min[2] - margin],
        max: [a.max[0] + margin, a.max[1] + margin, a.max[2] + margin],
    };
}
export function aabbMerge(a, b) {
    return {
        min: [Math.min(a.min[0], b.min[0]), Math.min(a.min[1], b.min[1]), Math.min(a.min[2], b.min[2])],
        max: [Math.max(a.max[0], b.max[0]), Math.max(a.max[1], b.max[1]), Math.max(a.max[2], b.max[2])],
    };
}
export function sphereSphere(a, b) {
    const r = a.radius + b.radius;
    return distanceSq(a.center, b.center) <= r * r;
}
export function sphereAabb(s, b) {
    const cx = Math.min(Math.max(s.center[0], b.min[0]), b.max[0]);
    const cy = Math.min(Math.max(s.center[1], b.min[1]), b.max[1]);
    const cz = Math.min(Math.max(s.center[2], b.min[2]), b.max[2]);
    const dx = s.center[0] - cx;
    const dy = s.center[1] - cy;
    const dz = s.center[2] - cz;
    return dx * dx + dy * dy + dz * dz <= s.radius * s.radius;
}
/** 射线-AABB（slab 法）；起点在盒内时 t = 0 且 hit = true */
export function rayAabb(ray, box, maxT = Infinity) {
    let tmin = -Infinity;
    let tmax = Infinity;
    for (let i = 0; i < 3; i += 1) {
        const o = ray.origin[i];
        const d = ray.dir[i];
        const mn = box.min[i];
        const mx = box.max[i];
        if (d === 0) {
            if (o < mn || o > mx)
                return { hit: false, t: 0 };
        }
        else {
            let t1 = (mn - o) / d;
            let t2 = (mx - o) / d;
            if (t1 > t2) {
                const tmp = t1;
                t1 = t2;
                t2 = tmp;
            }
            if (t1 > tmin)
                tmin = t1;
            if (t2 < tmax)
                tmax = t2;
            if (tmin > tmax)
                return { hit: false, t: 0 };
        }
    }
    if (tmax < 0)
        return { hit: false, t: 0 };
    const t = tmin >= 0 ? tmin : 0;
    if (t > maxT)
        return { hit: false, t: 0 };
    return { hit: true, t };
}
/** 射线-球；起点在球内时 t = 0 且 hit = true */
export function raySphere(ray, sphere, maxT = Infinity) {
    const oc = sub(ray.origin, sphere.center);
    const a = dot(ray.dir, ray.dir);
    if (a === 0)
        return { hit: false, t: 0 };
    const b = 2 * dot(oc, ray.dir);
    const c = dot(oc, oc) - sphere.radius * sphere.radius;
    const disc = b * b - 4 * a * c;
    if (disc < 0)
        return { hit: false, t: 0 };
    const sq = Math.sqrt(disc);
    const t1 = (-b - sq) / (2 * a);
    const t2 = (-b + sq) / (2 * a);
    let t;
    if (t1 >= 0)
        t = t1;
    else if (t2 >= 0)
        t = 0;
    else
        return { hit: false, t: 0 };
    if (t > maxT)
        return { hit: false, t: 0 };
    return { hit: true, t };
}
