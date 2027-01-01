export declare const PI = 3.141592653589793;
export declare const HALF_PI = 1.5707963267948966;
export declare const TAU = 6.283185307179586;
export declare const DEG2RAD: number;
export declare const RAD2DEG: number;
/** 归约到 (-π, π]；非有限数返回 NaN */
export declare function reduceAngle(x: number): number;
/** 确定性 sin；作用同 Math.sin */
export declare function dSin(x: number): number;
/** 确定性 cos；作用同 Math.cos */
export declare function dCos(x: number): number;
/** 确定性 atan2，返回 (-π, π]；作用同 Math.atan2（零点符号约定从简） */
export declare function dAtan2(y: number, x: number): number;
