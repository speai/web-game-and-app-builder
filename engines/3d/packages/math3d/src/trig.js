// 确定性三角函数：只用 + - * / sqrt 与 IEEE 精确取余（%），不用 Math.sin/cos/atan2。
// 做法：x % TAU 归约到 (-π, π] → 按 π/2 象限归约（三段 π/2 常数减少相消）→ minimax 级数。
// 典型角度（|x| ≤ 1e4 rad）误差 < 1e-11。
export const PI = 3.141592653589793;
export const HALF_PI = 1.5707963267948966;
export const TAU = 6.283185307179586;
export const DEG2RAD = PI / 180;
export const RAD2DEG = 180 / PI;
// π/2 拆成三段高精度常数
const PIO2_1 = 1.5707963267341256;
const PIO2_2 = 6.077100506506192e-11;
const PIO2_3 = 2.0222662487959506e-21;
const SIN_COEFFS = [
    1,
    -1 / 6,
    1 / 120,
    -1 / 5040,
    1 / 362880,
    -1 / 39916800,
    1 / 6227020800,
    -1 / 1307674368000,
];
const COS_COEFFS = [
    1,
    -1 / 2,
    1 / 24,
    -1 / 720,
    1 / 40320,
    -1 / 3628800,
    1 / 479001600,
    -1 / 87178291200,
    1 / 20922789888000,
];
const ATAN_COEFFS = [1, -1 / 3, 1 / 5, -1 / 7, 1 / 9, -1 / 11, 1 / 13, -1 / 15];
function horner(x, coeffs) {
    const last = coeffs.length - 1;
    let acc = coeffs[last] ?? 0;
    for (let i = last - 1; i >= 0; i -= 1) {
        acc = acc * x + (coeffs[i] ?? 0);
    }
    return acc;
}
/** 归约到 (-π, π]；非有限数返回 NaN */
export function reduceAngle(x) {
    if (!Number.isFinite(x))
        return NaN;
    let r = x % TAU;
    if (r > PI)
        r -= TAU;
    else if (r <= -PI)
        r += TAU;
    return r;
}
function sinPoly(r) {
    return r * horner(r * r, SIN_COEFFS);
}
function cosPoly(r) {
    return horner(r * r, COS_COEFFS);
}
function quadrantOf(x) {
    const k = Math.round(x / HALF_PI);
    const r = x - k * PIO2_1 - k * PIO2_2 - k * PIO2_3;
    return { k: ((k % 4) + 4) % 4, r };
}
/** 确定性 sin；作用同 Math.sin */
export function dSin(x) {
    if (!Number.isFinite(x))
        return NaN;
    const xr = reduceAngle(x);
    const { k, r } = quadrantOf(xr);
    switch (k) {
        case 0:
            return sinPoly(r);
        case 1:
            return cosPoly(r);
        case 2:
            return -sinPoly(r);
        default:
            return -cosPoly(r);
    }
}
/** 确定性 cos；作用同 Math.cos */
export function dCos(x) {
    if (!Number.isFinite(x))
        return NaN;
    const xr = reduceAngle(x);
    const { k, r } = quadrantOf(xr);
    switch (k) {
        case 0:
            return cosPoly(r);
        case 1:
            return -sinPoly(r);
        case 2:
            return -cosPoly(r);
        default:
            return sinPoly(r);
    }
}
/** atan(y) for 0 <= y <= 1 */
function atanUnit(y) {
    let n = 0;
    let z = y;
    while (z > 0.1) {
        z = z / (1 + Math.sqrt(1 + z * z));
        n += 1;
    }
    const value = z * horner(z * z, ATAN_COEFFS);
    return value * 2 ** n;
}
/** atan(z) for z >= 0 */
function atanNonNeg(z) {
    if (Number.isNaN(z))
        return NaN;
    if (z === Infinity)
        return HALF_PI;
    if (z > 1)
        return HALF_PI - atanUnit(1 / z);
    return atanUnit(z);
}
function atanSigned(z) {
    return z < 0 ? -atanNonNeg(-z) : atanNonNeg(z);
}
/** 确定性 atan2，返回 (-π, π]；作用同 Math.atan2（零点符号约定从简） */
export function dAtan2(y, x) {
    if (Number.isNaN(x) || Number.isNaN(y))
        return NaN;
    if (x === 0) {
        if (y === 0)
            return 0;
        return y > 0 ? HALF_PI : -HALF_PI;
    }
    if (x > 0)
        return atanSigned(y / x);
    // x < 0
    if (y === 0)
        return PI;
    const a = atanNonNeg(Math.abs(y / x));
    return y > 0 ? PI - a : a - PI;
}
