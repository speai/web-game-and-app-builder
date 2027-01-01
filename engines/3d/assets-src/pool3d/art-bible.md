# 台球清台（pool3d · Pool Clear 3D）· 方案与美术圣经

> 版本 0.21.0 · 旗舰 13 · 类别：体育（sports）· 平台：移动端优先 PWA（可安装 / 全屏 / 离线）· 2026-12-29

## 1. 一句话定位

**一间能走进去的旗舰球房**：英伦球房 / 赛博霓虹 / 皇室酒红三主题，6 袋口清漆台球桌 + 16 颗 540° 贴图号码球，按住台面拖动瞄准、蓄力出杆，清台（24 杆）/ 限时（90 秒）/ 每日球局三模式；全 3D 斜俯视机位 + 旗舰级光影 / SSAO / Bloom / SMAA / 影棚 IBL，目标是在手机上玩出原生 App 台球大作的手感与画质。

## 2. 玩法规格（由 `@games3d/kernel-pool3d` 确定性实现）

| 项 | 规格 |
| --- | --- |
| 桌面 | 世界坐标 x∈[−1.12, 1.12]（长轴）、z∈[−0.56, 0.56]，球半径 R=0.0286；6 个袋口 `POCKETS`（四角 + 上下中袋），袋口判定半径 `POCKET_R` |
| 母球 | 初始位 `CUE_START={x:−0.62, z:0}`；摔袋（scratch）复位母球并扣分 |
| 摆球 | 15 目标球三角形摆球（顶点在 +0.58 侧），每日按 `dailySeed(dateKey)` 确定性摆位 |
| 物理 | 固定步长积分（摩擦减速 / 球-球弹性碰撞 / 库边反弹 / 袋口捕获）；`stepPool(st, dt)` 推进一步并返回事件，`shootPool` 入队 `shoot` 事件需 `drainPoolEvents` 取出 |
| 出杆 | `shootPool(st, angle, power)`，power∈[0,1]（`MAX_SPEED=3.7`）；碰撞事件 `ball-hit / cushion / pocket / scratch / turn-end` |
| 清台 clear | 默认 24 杆清完 15 球；`starForClear(shots, max)`：≤60% 杆 3 星、≤80% 杆 2 星、清台即 1 星，未清完按进球比例 0–2 星 |
| 限时 timed | 90 秒（可选 60/75/90/120），不限杆数；进球续时 + 连击加成；`finishPool(st,'time')` 结算 |
| 每日 daily | 本地日期键 `localDateKey` + `dailySeed` 生成确定性摆球；独立最佳记录 |
| 得分 | 进球按球号/连击/袋口奖励，清台/剩余杆/时间奖励，最高连击与摔倒记录进结算 |
| 辅助 | `aimPreview(st, angle, power)` 返回幽灵球、目标球去向与一次库边反弹；`suggestShot(st)` 求解建议目标球 / 袋口 / 切角 / 力度（提示与托管共用） |

## 3. 视觉圣经

### 3.1 视角与构图（全屏旗舰 App 感）

- **机位**：竖屏俯角约 58°（menu 0.93 rad / play 1.02 rad），横屏约 51°（0.88 / 1.00 rad），透视 FOV 32°；`fitCamera` 以「桌面 4 角（含球半径与台边高度）经 `project` 投到像素坐标后必须落入安全区矩形 `box`」二分求距离，并考虑 `setViewOffset` 造成的中心偏移，保证任意刘海屏 / 横竖屏 / 折叠屏 / 平板下台面完整且尽量大。
- **安全区**：竖屏游玩：顶栏 2 行 HUD（10..116px）+ 底部控制台（约 152px 高）+ 底部 safe-area；横屏游玩：顶栏 → 主 3D 区 → 底部横向玻璃控制台（力度条 + 提示 / 击球 / 托管）；菜单竖屏顶部 150px 留品牌、底部 302px 留控制台；全部通过 `readSafeArea` 换算 DOM 安全区像素并传 `stage.resize(w,h,safeArea)`。
- **菜单**：竖屏品牌居中 + 大桌面预览（巧粉 + 三角框摆球 + 球杆）；横屏品牌左上、球房桌面左下大特写、右侧控制台；三主题可实时切换预览。
- **镜头语言**：菜单低频呼吸机位；击球瞬间 `CameraShake` 轻震（`prefers-reduced-motion` 时关闭）；进球 `FxLayer3D` 彩带粒子 + 球体缩放落袋动画 + 袋口金环脉冲。

### 3.2 三主题配色与光照

| 主题 | 台呢 / 木饰 | 球房环境 | 曝光 / 环境光 | 主光 / 轮廓光 | 点光（3 盏） | Bloom | 情绪 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 英伦球房 classic | 经典墨绿台呢 / 胡桃木清漆 | 胡桃木护墙板、深绿墙纸、人字拼橡木地板、皮沙发、书架、挂画框 | 0.96 / env 0.62，hemi 0.4 | 暖白 `#ffe7c4` 2.2 / 金 `#ffcf7a` 0.9 | `#ffd89a` 2.15 / 1.95 / 2.15（距离 7） | {0.07, 0.35, 0.98} | 温暖、绅士、酒廊台球俱乐部 |
| 赛博霓虹 neon | 电光蓝台呢 / 碳纤黑木 | 暗色金属墙板、发光网格地板、霓虹灯带、吧台、金属座椅 | 1.02 / env 0.72，hemi 0.46 | 冷白 `#dff1ff` 1.95 / 品红 `#ff3fa4` 0.95 | `#59e6ff` 2.0 / `#ff4fc3` 1.7 / `#59e6ff` 2.0 | {0.3, 0.52, 0.8} | 炫酷、赛博夜场、霓虹反光 |
| 皇室酒红 royal | 酒红丝绒台呢 / 黑漆描金木 | 酒红丝绒墙布、黑白大理石拼花地板、红皮沙发、金饰壁柱、烛台 | 0.98 / env 0.68，hemi 0.44 | 暖白 `#fff0d2` 2.05 / 玫红 `#ff8f9e` 0.9 | `#ffd9a0` 1.35 / `#ffe2b8` 1.5 / `#ffd9a0` 1.35（抬高至 1.85–1.9） | {0.08, 0.38, 1.0} | 奢华、宫廷酒会、金饰高光 |

- **渲染管线**：`@games3d/render` Stage3D（ultra 档：Bloom + SSAO + SMAA + 影棚 HDRI 2.0 IBL）；静景按材质名合批（`mergeStaticByMaterial`，剔除 `Lamp/Chandelier/Ceiling` 吊灯以免遮挡台面与 Bloom 过曝，由 3 盏 PointLight 补光）；材质按语义名重映射：`PoolCloth / PoolWood / PoolWoodDark / EnvFloor / EnvWall / EnvWood / EnvArt1/2/3`。
- **台球桌**：`MeshPhysicalMaterial` 清漆木（clearcoat 0.56 / roughness 0.36）+ 台呢法线（normalScale 0.42）+ 派生木纹法线（0.28）；16 颗球 `MeshPhysicalMaterial` clearcoat 1.0，等距柱状球贴图（512×256），球体滚动用四元数累积、号码朝向相机（billboard 朝向修正）。
- **辅助线语言**：虚线母球路径 + 幽灵球半透明环 + 目标球去向箭头 / 目标环，主题强调色 `--pool-accent` / `--pool-accent-2`（classic 金 / neon 青-品红 / royal 金-酒红）。

### 3.3 资产清单（全部原创 CC0 / approved Apache-2.0，见 `docs/assets-ledger.csv`）

- **Blender 8 GLB（合计 6.97 MB / 165,190 tris）**：`table.glb`（22,360 tris，6 袋口黄铜圈、拉绒台呢床、嵌点、青石桌板、6 腿）；`env-classic.glb`（46,340 tris）/ `env-neon.glb`（29,420 tris）/ `env-royal.glb`（36,408 tris）整间球房；`cue.glb` / `rack.glb` / `chalk.glb` / `trophy.glb`。
- **ComfyUI 18 次出图（Z-Image Turbo int8 + Qwen3-4B + ae，Apache-2.0 等宽松许可，输出无使用限制）**：
  - 3 主题 ×（cloth / wood / floor / wall + 挂画 art）= 15 张 1024² 基色 JPEG（Pillow q88 转换，PNG 归档于 `assets-src/pool3d/comfy/selected/`）；
  - 图标母版 → `icon-512 / icon-192 / icon-maskable-512 / apple-touch-icon`；竖 / 横启动屏 WebP（1170×2532 / 2532×1170）。
- **程序化贴图**：12 张 512² 派生法线（基色亮度高度场 Sobel，OpenGL Y+）；16 张 512×256 球体贴图 `ball-0..15.png`（母球 + 1–8 全色 + 9–15 花色带白腰带 + 号码白斑），Pillow 原创。
- **音频 18 段**：3 首主题 BGM（classic 爵士酒廊 / neon 合成器夜场 / royal 弦乐竖琴宫廷，各约 32s 循环）+ 15 SFX（击球 / 球碰球 / 库边 / 落袋 / 摔袋 / 连击 / 提示 / 胜利 / 失败等），numpy + ffmpeg 程序化合成。
- **合计**：75 项资产 / 14.61 MB（原始），PWA 套件 zip 9.21 MB（soft 13 MB / hard 16 MB 预算内）。

### 3.4 色彩与可读性

- 目标球号码 / 花色在 512×256 贴图上高对比绘制；瞄准时幽灵球 + 虚线 + 目标环三重反馈，提示按钮直接对准 `suggestShot` 结果。
- 顶栏：模式 / 主题胶囊 + 中央杆数（限时显示 `MM:SS`）+ 得分 + 暂停；次行：第 N 杆 · 已进球 n/15 · 连击徽章；底部玻璃控制台：力度条 8%–100% + 提示 / 击球 / 托管三键（≥44px，击球 52–58px 高金色主按钮）。
- 全部触控目标 ≥44×44（菜单主题胶囊 46px、模式 CTA 64–73px、工具按钮 46px、弹层分段按钮 46px、游玩按钮 ≥46px），`adapt:pool3d` 23 视口逐个实测。
- 尊重 `prefers-reduced-motion`：关闭镜头呼吸 / 震动 / 粒子缩放；`aria-live` 播报杆数、得分、落袋与结算结果；`role="dialog" aria-modal` 管理弹层焦点。

## 4. 交互规格

1. **主菜单**：三主题胶囊（英伦球房 / 赛博霓虹 / 皇室酒红）+ 清台最佳（★ 与分数）+ 开始清台（副标「24 杆清完 15 球」）+ 限时挑战（90 秒）+ 每日球局（今日摆球 · MM-DD）+ 玩法 / 设置 / 全屏 / 制作名单。
2. **瞄准**：在台面 3D 区域按住拖动（Pointer Events，`touch-action:none`），方向 = 母球指向指针世界点；辅助线实时期中。桌面滚轮或 ↑/↓ 调力度，空格 / 回车击球，H 提示，T 托管，Esc 暂停。
3. **力度与出杆**：底部力度条（range 8–100，自绘渐变填充）实时百分比；点「击球」出杆，按钮在球未静止时禁用；球杆随力度后拉蓄势。
4. **提示 / 托管**：提示调用 `suggestShot` 并写入当前瞄准角与力度；托管自动循环建议击球直到本局结束或手动关闭。
5. **暂停**：暂停弹层（当前得分 / 已进球）、继续 / 重开 / 设置 / 返回菜单；切后台、WebGL 上下文丢失、Android 返回键自动暂停。
6. **结算**：星级 ★★★、新纪录徽标、得分、进球 n/15、用杆 / 最大杆、最高连击、再来一局 / 返回菜单。
7. **设置**：画质（自动 / 极致 / 高 / 流畅）、语言（中文 / English）、辅助线（完整 / 简短 / 关闭）、触感开关；白标 `game-config.js` 与 Studio 导出可覆盖品牌名 / 副标 / 配色 / 播放参数。

## 5. 屏幕适配

- 竖屏（320×568 → 430×932 / 折叠屏 673×841 / 平板 1024×1366）：顶栏 2 行 + 全宽底部控制台；矮屏隐藏提示条、压缩间距；桌面在品牌与底部控制台之间按安全框最大化。
- 横屏（480×320 → 932×430 / 平板 1366×1024）：顶栏单行、底部居中横向控制台（力度条在左、三键在右）；窄横屏（≤600px）压缩品牌与卡宽、软按钮字号降档；桌面放大到左侧 3D 安全区。
- 安全区探针：刘海竖屏 47/0/34/0、刘海横屏 0/47/21/47、iPad 24/0/20/0 下 3D 安全框与 HUD / 控制台均避开刘海与底部横条。
- 实测：`npm run adapt:pool3d` 62/62 PASS（23 视口 × 菜单 / 游玩 + 3 安全区 + 3 渲染探针 + 8 App Feel + 运行时）。

## 6. 性能与质量门禁

- `npm run shots:pool3d`：22 张无头 Edge 截图（390×844@2 主图 `docs/shots/pool3d/390x844-ultra.png`），全部 `vfit=ok`、`errors=0`；实测 ultra 档 390×844：draw calls 约 134–173、三角面 16–19 万、贴图 48–66、DPR=2。
- `npm run smoke:pool3d` 20/20 PASS（真实点击开局 / 拖动瞄准 / 力度条 / 击球 / 提示 / 托管 / 暂停 / 清台结算 / 重开 / 限时 / 每日 / 画质三档）；`npm run smoke:pool3d:pwa` 12/12 PASS（SW 预缓存 82 条目、断网 reload 365ms 就绪、离线拖动瞄准 + 击球 + 清台结算）；`npm run package:pool3d` 9.21 MB。
- 画质三档：ultra（SSAO + Bloom + SMAA + HDRI）/ high（SMAA + 轻后处理）/ smooth（关闭后处理）；auto 档由 `@games3d/render` governor 按帧率自动降级，`?governor=0` 可锁定。
- 许可门禁：`npm run assets:check` + `npm run compliance` 校验 75 项资产全部登记；Z-Image Turbo 系模型在 `docs/data/model-licenses.csv` 为 approved；禁用 FLUX dev / FLUX.2 klein 9B / Qwen-Image-2.1。

## 7. 验收与遗留（如实标注）

- 已完成：内核 14/14 单测、typecheck、vite build、22 张截图矩阵、adapt 62/62、smoke 20/20、PWA 离线 12/12、PWA 套件 9.21 MB。
- 未验证：真机 iOS / Android 浏览器与 Capacitor 原生壳实机帧率与触感（无真机）；无真实玩家手感测试（由 AI 走查替代）；Blender/ComfyUI 资产未在低端 GPU 真机复测。
- 已知可继续打磨（不阻塞 0.21.0）：皇室酒红主题在部分横屏角度下金饰高光偏亮（已通过降低点光 / 提高 Bloom 阈值缓解）；竖屏菜单桌面相比横屏占屏比例仍小；`ui.ts` credits 按钮文案 `ⓘ` 可改为独立 i18n key。