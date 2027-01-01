// @games3d/kernel-room-decor —— 房间装扮（Cozy Room · 旗舰 16 · 0.24.0）确定性内核。
// 37 件原创家具 / 灯具 / 墙饰 / 绿植 / 地毯（6×5 地面网格 + 6×2 后墙槽位）、
// 自由装修 / 主题任务（8 主题）/ 每日挑战（日期哈希定题）三模式、槽位吸附与旋转换色、撤销重做、
// 六维评分（目标 / 风格 / 灯光 / 绿植 / 空间 / 预算，0–1000 与 0–3 星）、紧凑二进制分享码（≤ 280 字符）与 ≤16KB JSON 存档。
// 内核零全局时钟、零随机（compliance 门禁）：日期一律由调用方传 dayKey 或 Date。

export * from './types.js';
export * from './catalog.js';
export * from './tasks.js';
export * from './score.js';
export * from './state.js';
export * from './codec.js';