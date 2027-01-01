// @games3d/kernel-diorama —— 小岛沙盘（Tiny Isle · 旗舰 08 · 0.13.0）确定性内核。
// 24 件可摆放物品（8 建筑 / 8 植被 / 8 装饰）、7/9/11 三档小岛、自由沙盘 / 每日主题 / 拍照分享三模式、
// 撤销重做、昼夜与天气、邻接协同评分（0–3 星）、每日主题目标、紧凑二进制分享码（≤ 210 字符，远小于 16KB）。
// 内核零全局时钟：日期一律由调用方传 dayKey 或 Date（dailyKeyFor）。

export * from './types.js';
export * from './terrain.js';
export * from './score.js';
export * from './state.js';
export * from './codec.js';