// 纯函数 Vec3（readonly 元组，不分配类实例、不修改入参）。
export const ZERO = [0, 0, 0];
export function vec3(x, y, z) {
    return [x, y, z];
}
export function add(a, b) {
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
export function sub(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
export function scale(a, s) {
    return [a[0] * s, a[1] * s, a[2] * s];
}
export function addScaled(a, b, s) {
    return [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
}
export function negate(a) {
    return [-a[0], -a[1], -a[2]];
}
export function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
export function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
export function lengthSq(a) {
    return a[0] * a[0] + a[1] * a[1] + a[2] * a[2];
}
export function length(a) {
    return Math.sqrt(lengthSq(a));
}
export function distanceSq(a, b) {
    return lengthSq(sub(a, b));
}
export function distance(a, b) {
    return Math.sqrt(distanceSq(a, b));
}
/** 零向量归一化返回 ZERO（不产生 NaN） */
export function normalize(a) {
    const len = length(a);
    if (len === 0)
        return ZERO;
    return [a[0] / len, a[1] / len, a[2] / len];
}
export function lerp(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
export function min(a, b) {
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])];
}
export function max(a, b) {
    return [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
}
/** 超过 maxLength 时截断到 maxLength，否则原样返回 */
export function clampLength(a, maxLength) {
    const len = length(a);
    if (len === 0 || len <= maxLength)
        return a;
    const k = maxLength / len;
    return [a[0] * k, a[1] * k, a[2] * k];
}
export function approxEqual(a, b, eps = 1e-6) {
    return Math.abs(a[0] - b[0]) <= eps && Math.abs(a[1] - b[1]) <= eps && Math.abs(a[2] - b[2]) <= eps;
}
export const v3 = {
    zero: ZERO,
    vec3,
    add,
    sub,
    scale,
    addScaled,
    negate,
    dot,
    cross,
    lengthSq,
    length,
    distanceSq,
    distance,
    normalize,
    lerp,
    min,
    max,
    clampLength,
    approxEqual,
};
