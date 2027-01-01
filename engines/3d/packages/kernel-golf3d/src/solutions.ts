// golf3d 18 洞参考解法（由真实物理求解器离线搜索得到；单元测试逐洞重放验证）。
// 键为 hole id，值为该洞从发球台开始的击球序列（绝对角度 rad + 力度 0..1）。

import type { GolfShot } from './holes.js';

export const HOLE_SOLUTIONS: Record<string, GolfShot[]> = {
  'garden-1': [
    { angle: 0, power: 0.63 },
  ],
  'garden-2': [
    { angle: 0, power: 0.63 },
  ],
  'garden-3': [
    { angle: -0.8163, power: 0.85 },
    { angle: 2.4617, power: 0.12 },
  ],
  'garden-4': [
    { angle: -0.1, power: 0.4 },
  ],
  'garden-5': [
    { angle: -0.3333, power: 1 },
    { angle: 1.2999, power: 0.4 },
  ],
  'garden-6': [
    { angle: -0.2432, power: 0.79 },
  ],
  'island-1': [
    { angle: -0.05, power: 0.7 },
  ],
  'island-2': [
    { angle: -2.6108, power: 1 },
    { angle: 1.7306, power: 0.2 },
  ],
  'island-3': [
    { angle: 0, power: 0.67 },
  ],
  'island-4': [
    { angle: 0.6, power: 1 },
  ],
  'island-5': [
    { angle: -0.8065, power: 1 },
    { angle: 1.8316, power: 0.43 },
  ],
  'island-6': [
    { angle: 0, power: 0.65 },
  ],
  'space-1': [
    { angle: 0, power: 0.5 },
  ],
  'space-2': [
    { angle: 0.9, power: 1 },
  ],
  'space-3': [
    { angle: 0.3809, power: 0.84 },
  ],
  'space-4': [
    { angle: -0.9, power: 0.81 },
    { angle: -1.1692, power: 0.12 },
  ],
  'space-5': [
    { angle: -0.1218, power: 0.68 },
  ],
  'space-6': [
    { angle: -0.9, power: 0.76 },
    { angle: 0.3562, power: 1 },
    { angle: 0.2055, power: 0.12 },
  ],
};
