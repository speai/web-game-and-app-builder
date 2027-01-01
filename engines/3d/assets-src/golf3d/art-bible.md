# 迷你高尔夫（golf3d · Mini Golf 3D）· 方案与美术圣经

> 版本 0.22.0 · 旗舰 14 · 类别：体育（sports）· 平台：移动端优先 PWA（可安装 / 全屏 / 离线）· 2026-12-30

## 1. 一句话定位

**三座可以一洞一洞打过去的旗舰迷你球场**：阳光花园 / 热带海岛 / 霓虹太空三世界共 18 洞，配风车、移动光墙、弹力柱、沙坑、水池、加速带与坡度；按住球道拖动瞄准、调力出杆，虚线显示内核真实物理预测的球路；18 洞巡回 / 每日一洞 / 一杆挑战三模式，全 3D 高俯角（FollowCam 跟随球体）机位 + 旗舰光影 / SSAO / Bloom / SMAA / 影棚 IBL，目标是在手机上玩出原生 App 迷你高尔夫大作的手感与画质。

## 2. 玩法规格（由 `@games3d/kernel-golf3d` 确定性实现）

| 项 | 规格 |
| --- | --- |
| 世界与球洞 | 3 世界 × 6 洞 = 18 洞：`garden`（花园，标准杆 2–4）/ `island`（海岛）/ `space`（太空）；每洞由发球位 `tee`、洞杯 `hole`、围栏 `bounds`、障碍 `obstacles`（风车 / 移动光墙 / 弹力柱 / 沙坑 / 水池 / 加速带 / 坡度）与标准杆 `par` 组成 |
| 物理 | 固定步长积分：推杆初速沿 `aimAngle` 方向、滚动摩擦减速、围栏反弹、障碍碰撞（风车转子拨打 / 移动光墙推挡 / 弹力柱弹性反弹 / 加速带加速 / 沙坑强阻尼 / 水池罚杆回置）、坡度沿坡向持续加速；`stepGolf(st, dt)` 推进一步并返回事件，`shoot` 事件经 `drainGolfEvents` 取出 |
| 出杆 | `shootGolf(st, angle, power)`，power∈[0,1]；事件含 `shoot / bounce / obstacle-hit / bunker / water / boost / holed` 等 |
| 巡回 tour | 固定顺序 花园 → 海岛 → 太空 共 18 洞（`tourHoles` 可设 18 或 9：花园 6 + 海岛 3）；按总杆数与标准杆差（toPar）计分，逐洞星级 + 总结算 |
| 每日 daily | 本地日期键 `localDateKey` 经 FNV-1a 确定性映射到 18 洞之一（`dailyHoleIndex`），独立最佳记录 |
| 一杆挑战 ace | 9 个精选一杆洞，每洞仅 1 杆；累计一杆进洞（ace）数与得分 |
| 计分 | 一杆进洞（ace）、小鸟球（birdie）等按杆数差加分；结算给星级、toPar、aces、得分与本地最佳 |
| 辅助 | `aimPreview` 预测球路（方向箭头 + 虚线路径 + 落点环）；`suggestShot` 为提示 / 自动托管求解瞄准角与力度，`debugSkipToResult` 托管打完一巡回 |

## 3. 视觉圣经

### 3.1 视角与构图（全屏旗舰 App 感）

- **机位**：高俯角透视相机（竖屏约 52–58°，横屏略低），FOV 约 34°；`fitCamera` 把球道包围盒 4 角（含围栏高度与 0.42 像素安全框 padding）经 `project` 投到像素坐标后二分求距离，主菜单对缓慢摆动（`swayYaw ±0.045` / `swayPitch ±0.008`）的 9 个极值姿态逐一取景，保证任意刘海屏 / 横竖屏 / 折叠屏 / 平板下球道完整入框且尽量大。
- **FollowCam**：游玩时相机跟随球体与瞄准方向轻移（`@games3d` 相机模块）；`prefers-reduced-motion` 时关闭摆动与跟随缓动。
- **安全区**：竖屏游玩：顶栏 2 行 HUD + 底部玻璃控制台（提示 / 力度条 / 出杆 / 托管）；横屏游玩：顶栏 → 主 3D 区 → 底部横向控制台；窄横屏（≤620px）单独压缩品牌与 HUD 排版（480×320 实测不溢出）。
- **菜单**：竖屏品牌居上 + 大球道预览（发球杆 + 旗洞）+ 三世界选择卡（花园 / 海岛 / 太空实时切换背景）+ 18 洞巡回 / 每日一洞 / 一杆挑战三 CTA + 玩法 / 设置 / 全屏 / 版权；横屏品牌左上 + 球道右侧 + 右列控制台。
- **镜头语言**：主菜单低频摆动；击球 / 进洞 `CameraShake` 轻震（`prefers-reduced-motion` 关闭）；进洞 `FxLayer3D` 粒子 + 旗杆闪光；结算奖杯 3D 展示。

### 3.2 三世界配色与光照（`WORLD_LOOKS`）

| 世界 | 球道 / 地面 | 环境 | 曝光 / 环境强度 | Hemi / 主光 / 轮廓光 | 点光（2 盏） | Bloom | 情绪 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 花园 garden | 明亮草绿果岭 / 米黄石板铺地 | 修剪绿篱与花簇、四角大树、暖光石灯笼、三层喷泉、踏脚石与玫瑰拱门 | 0.98 / 0.62 | 0.5 / 2.2 / 0.78 | 0.8 / 0.7 | {0.08, 0.38, 0.96} | 阳光、治愈、庄园午后 |
| 海岛 island | 浓绿果岭 / 浅滩沙地 | 弯斜椰子树、礁石群、提基火把、冲浪板、海星贝壳、茅草遮阳伞（水面为青绿浅滩半透明材质） | 0.96 / 0.58 | 0.46 / 2.1 / 0.72 | 0.75 / 0.65 | {0.07, 0.36, 0.97} | 清爽、度假、碧海沙滩 |
| 太空 space | 深蓝霓虹球道 / 金属甲板 | 霓虹能量柱、雷达天线阵、悬浮能量水晶与光环、陨石群、蓝紫行星与星环、着陆坪、太阳能翼板 | 1.02 / 0.7 | 0.42 / 2.0 / 0.8 | 青 `#59e6ff` / 紫 `#b388ff` | {0.28, 0.5, 0.82} | 科幻、霓虹、太空站夜场 |

- **渲染管线**：`@games3d/render` Stage3D（ultra：Bloom + SSAO + SMAA + 影棚 HDRI 2.0 IBL）；静景按材质名合批（`mergeStaticByMaterial`）。
- **球道材质**：果岭（`GolfFairway` + 25 张世界贴图中的 fairway 基色 / 法线）、护栏 `GolfRail / GolfRailCap / GolfRailTrim`、地面 `GolfGround`、沙坑 `GolfSand`、水面 `GolfWater-*`（MeshPhysicalMaterial，roughness 0.1 / clearcoat 0.8 / opacity 0.92 / envMapIntensity 0.6）；高尔夫球用程序化 512² 凹坑法线贴图（`golf-ball-normal.jpg`）。
- **辅助线语言**：白色方向箭头 + 沿真实物理预测的浅青虚线路径 + 落点环；主题强调色 `--golf-accent`（金 `#ffd166`）/ `--golf-accent-2`。

### 3.3 资产清单（全部原创 CC0 / 已批准 Z-Image Turbo Apache-2.0 等宽松许可，见 `docs/assets-ledger.csv`）

- **Blender 14 GLB（合计约 2.62 MB / 63,420 tris）**：
  - 球道与机关：`green.glb`（1,820 tris，果岭 + 石质底座 + 金包角）、`rail.glb`（432）、`corner.glb`（504）、`windmill.glb`（2,060）、`mover.glb`（648）、`bumper.glb`（2,088）、`boost.glb`（972）、`cup-flag.glb`（1,064）、`ball.glb`（2,208，48×24 段 UV 球）、`putter.glb`（788）、`trophy.glb`（2,180）。
  - 三世界整景：`env-garden.glb`（21,088 tris / 130 物件）、`env-island.glb`（16,536 tris / 131 物件）、`env-space.glb`（11,032 tris / 83 物件）。
- **ComfyUI 15 张 1024² 基色贴图 + 12 张派生法线（Z-Image Turbo int8 + Qwen3-4B + ae，Apache-2.0 等宽松许可，输出无使用限制）**：
  - 3 世界 ×（fairway / rail / ground / sand + 挂画 art）= 15 张基色 JPEG（Pillow q88 转换，PNG 归档于 `assets-src/golf3d/comfy/selected/`）；
  - 3 世界 ×（fairway / rail / ground / sand）= 12 张 512² 派生法线（亮度高度场 Sobel，OpenGL Y+）；
  - 图标母版 → `icon-512 / icon-192 / icon-maskable-512 / apple-touch-icon`；竖 / 横启动屏 WebP。
- **程序化贴图**：1 张 `golf-ball-normal.jpg`（512² 高尔夫球凹坑法线），Pillow 原创。
- **音频 19 段**：3 首世界 BGM（garden 轻快 / island 热带 / space 合成器，各约 30s 循环）+ 16 SFX（出杆 / 围栏 / 障碍 / 弹力柱 / 沙坑 / 水池 / 加速带 / 进洞 / 一杆 / 小鸟球 / 提示 / 胜利 / 失败等），numpy + ffmpeg 程序化合成。
- **合计**：67 项资产 / 11.76 MB（原始），PWA 套件 zip 10.06 MB（soft 13 MB / hard 16 MB 预算内）。

### 3.4 色彩与可读性

- 球道 / 障碍 / 洞杯在 390×844 下清晰可辨：果岭草皮高饱和、金白围栏高对比、红旗黑洞杯在顶端醒目；风车横杆 / 光墙 / 加速带发光材质在三个世界都具备足够亮度差。
- 顶栏：模式 / 世界胶囊 + 中央洞号（如「第 1/18 洞 · 花园」）+ 洞名 + 杆数；下一行：得分胶囊 + 风向 / 风力胶囊；底部玻璃控制台：提示 / 力度条（百分比）/ 出杆（金色主按钮）/ 托管。
- 全部触控目标 ≥44×44；`adapt:golf3d` 62/62 PASS（23 视口逐个实测菜单 / 游玩布局、3 安全区、3 渲染探针、App Feel）。
- 尊重 `prefers-reduced-motion`：关闭镜头摆动 / 震动 / 粒子缩放；`aria-live` 播报杆数、得分、进洞与结算结果；`role="dialog" aria-modal` 管理弹层焦点。

## 4. 交互规格

1. **主菜单**：三世界卡片（花园 / 海岛 / 太空，实时切换预览）+ 18 洞巡回（标「花园 → 海岛 → 太空 · 标准杆 53」）+ 每日一洞（今日球洞名）+ 一杆挑战（9 个一杆洞 · 每洞仅 1 杆）+ 玩法 / 设置 / 全屏 / 版权。
2. **瞄准**：在球道 3D 区域按住拖动（Pointer Events，`touch-action:none`），方向 = 球指向拖拽世界方向；虚线球路实时预测；桌面方向键微调角度、↑/↓ 调力度，空格出杆，H 提示，T 托管，Esc 暂停。
3. **力度与出杆**：底部力度条（自绘渐变滑块 + 百分比）实时变化；点「出杆」击球；球滚动期间禁用瞄准与出杆；推杆随力度后拉蓄势。
4. **提示 / 托管**：提示调用 `suggestShot` 写入当前瞄准角与力度；托管自动循环建议出杆直到本轮结束或手动关闭。
5. **进洞与换洞**：进洞后自动跟随（`autoAdvance` 开启约 1.6 秒进入下一洞；关闭则显示「下一洞」按钮）；结算前逐洞小结（杆数 / 标准杆差 / 一杆进洞 / 小鸟球）。
6. **暂停**：暂停弹层（当前洞 / 杆数 / 得分）、继续 / 重开 / 设置 / 返回菜单；切后台、WebGL 上下文丢失、Android 返回键自动暂停。
7. **结算**：星级 ★★★、新纪录徽标、得分、toPar、一杆进洞数、奖杯 3D 展示、再来一局 / 返回菜单。
8. **设置**：画质（自动 / 极致 / 高 / 流畅）、语言（中文 / English）、辅助线（完整 / 简短 / 关闭）、巡回洞数（18 / 9）、自动进下一洞、触感开关；白标 `game-config.js` 与 Studio 导出可覆盖品牌名 / 副标 / 配色 / 玩法参数（`tourHoles / guide / autoAdvance / haptics`）。

## 5. 屏幕适配

- 竖屏（320×568 → 430×932 / 折叠屏 / 平板 1024×1366）：顶栏 2 行 + 全宽底部控制台；矮屏隐藏提示条、压缩间距；球道按安全框最大化。
- 横屏（320×480 → 932×430 / 平板 1366×1024）：顶栏单行、底部居中横向控制台；窄横屏（≤620px）品牌字号 / CTA 压缩；≤560px 高隐藏次要信息、按钮 44px 保持可点。
- 安全区探针：刘海竖屏 / 刘海横屏 / iPad 下 3D 安全框与 HUD / 控制台均避开刘海与底部横条。
- 实测：`npm run adapt:golf3d` 62/62 PASS（23 视口 × 菜单 / 游玩 + 3 安全区 + 3 渲染探针 + App Feel + 运行时）。

## 6. 性能与质量门禁

- `npm run shots:golf3d`：23 张无头 Edge 截图（390×844@2 主图 `docs/shots/golf3d/390x844-ultra.png`），全部 `vfit=ok`、`errors=0`；实测 ultra 档 390×844：draw calls 144–203、三角面 4.4–6.7 万、贴图 44、静景合批 38。
- `npm run smoke:golf3d` 20/20 PASS（真实点击开局 / 拖动瞄准 / 出杆 / 进洞 / 提示 / 托管 / 暂停 / 结算 / 重开 / 每日 / 一杆 / 画质三档）；`npm run smoke:golf3d:pwa` 12/12 PASS（SW 预缓存 67 条资产 + 壳层共 74 条、断网 reload 459ms 就绪、离线拖动瞄准 + 出杆 + 进洞结算）；`npm run package:golf3d` 10.06 MB。
- 画质三档：ultra（SSAO + Bloom + SMAA + HDRI）/ high（SMAA + 轻后处理）/ smooth（关闭后处理）；auto 档由 `@games3d/render` governor 按帧率自动降级，`?governor=0` 可锁定。
- 许可门禁：`npm run assets:check` + `npm run compliance` 校验 67 项资产全部登记；Z-Image Turbo 系模型在 `docs/data/model-licenses.csv` 为 approved（本版复用，不新增模型）；禁用 FLUX dev / FLUX.2 klein 9B / Qwen-Image-2.1。

## 7. 验收与遗留（如实标注）

- 已完成：内核单测、typecheck、vite build、23 张截图矩阵、adapt 62/62、smoke 20/20、PWA 离线 12/12、PWA 套件 10.06 MB、单文件 HTML 导出与 Studio 第 14 模板接入。
- 未验证：真机 iOS / Android 浏览器与 Capacitor 原生壳实机帧率与触感（无真机）；无真实玩家手感测试（由 AI 走查替代）；Blender / ComfyUI 资产未在低端 GPU 真机复测。
- 已知可继续打磨（不阻塞 0.22.0）：海岛世界水面在当前机位下偏平，可加入动态波纹 / 法线滚动；花园世界的铺地石板在近景可再加一层细节法线；太空世界环境贴图反射可再加强。