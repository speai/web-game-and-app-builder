// @games3d/kernel-hidden3d —— 找物房间（Find It 3D · 旗舰 19 · 0.27.0）确定性内核。
// 三场景（魔法阁楼 attic / 玩具店 toys / 海底舱 sub）、三模式（限时找物 timed / 悠闲找物 zen / 每日清单 daily）、
// 每场景 10 件隐藏目标 + 射线拾取判定 + 连击与速度加分 + 误点惩罚 + 提示冷却 + 结算星级。零时钟零外部随机（FNV-1a 哈希驱动）。
// 3D 渲染与 UI 只读本内核状态；命中 / 误点 / 提示 / 倒计时全部由本内核裁决。

export * from './hidden.js';