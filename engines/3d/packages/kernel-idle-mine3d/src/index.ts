// @games3d/kernel-idle-mine3d —— 放置小矿（Idle Mine 3D · 旗舰 18 · 0.27.0）确定性内核。
// 三主题矿洞（水晶 / 金矿 / 熔岩）、三模式（经典放置 mine / 限时冲刺 rush / 每日矿脉 daily）、
// 点击 + 自动产出 + 四项升级 + 层数推进 + 离线收益 + 结算星级。零时钟零随机（FNV-1a 哈希驱动）。
// 3D 渲染只读本内核状态；场景层只经 @games3d/render 读取与展示。

export * from './mine.js';
export * from './upgrades.js';
