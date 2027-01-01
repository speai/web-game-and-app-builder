# whack3d · Art Bible（旗舰 03 · 地鼠三洞 / Whack 3D）

> 版本 0.6.0 · 2026-12-27 · 状态：定稿（与 `apps/whack3d` 实际资产一一对应，46 条登记见 `apps/whack3d/assets.manifest.json` / `docs/assets-ledger.csv`）

## 1. 一句话视觉方向

**「桌面上的掌上游乐台」**：一座悬浮在暮色渐变天空里的圆润木质游乐台，台上整齐嵌着九口金环地洞，六只圆滚滚的 Q 版小家伙从洞里一弹一弹地钻出来，玩家挥一把珊瑚红锤头的小木锤「咚」地敲下去。观感目标是**精修玩具广告的棚拍质感**——奶油色的柔光、饱和但不刺眼的糖果色、所有发光只留给「要你去点它」的交互件（金环、火花、道具、炸弹引信）。

- 与旗舰 01 lane-runner（霓虹疾速）和旗舰 02 tilt-maze（玉石珠宝）并列的第三套美术语言：**Q 版骨骼动画角色 + 桌面玩具质感**，首次在底座上验证 SkinnedMesh 骨骼动画、射线拾取（Raycaster）与 DOM 投影飘字。
- 游戏规则内核在 `@games3d/kernel-whack3d`（零依赖确定性），本文件只约定「长什么样 / 动起来什么感觉」。

## 2. 三场景（对应内核 theme 0 / 1 / 2，每 20 秒自动切场）

| 主题 | 时间段（经典 60 秒） | 场景台气质 | 环境模型（GLB） | 嵌入贴图（ComfyUI） | 角色池（各 2 只） | 主色 / 强调色 |
| --- | --- | --- | --- | --- | --- | --- |
| **garden 花园** | 0–20s | 嫩绿草坪圆盘 + 奶油白尖桩栅栏 + 四角花丛 / 蘑菇 / 踏脚石 | `env-garden.glb`（10,484 tris） | `tex-garden-meadow.jpg`（seed 3201） | `char-mole` 栗子地鼠 / `char-sprout` 嫩芽精 | 草绿 `#23401f` / 暖金 `#ffd27a` |
| **kitchen 厨房** | 20–40s | 奶油白 + 暖橙陶砖台面 + 木框 + 灶台红锅蓝水壶 + 砧板蔬菜 + 叠盘盆栽 + 盐胡椒瓶 | `env-kitchen.glb`（5,972 tris） | `tex-kitchen-tile.jpg`（seed 3202） | `char-bun` 奶黄包仔 / `char-pepper` 辣椒仔 | 暖橙 `#281712` / 琥珀 `#ffb04d` |
| **workshop 工坊** | 40–60s | 暖棕实木台面 + 钢框黄铜角栓 + 洞洞板挂件具 + 齿轮塔 + 红工具箱 + 油桶木箱 | `env-workshop.glb`（4,608 tris） | `tex-workshop-wood.jpg`（seed 3203） | `char-bolt` 齿轮鼠 / `char-spark` 焊光精灵 | 蓝调黄昏 `#10162a` / 暖灯 `#ffc46b` |

切场由 `apps/whack3d/src/scene.ts::setTheme` 做平滑过渡（默认 0.9s 交叉淡入：背景 / 雾 / 主光 / 轮廓光 / 半球光 / 环境强度 / 曝光 / Bloom 强度 / 天空渐变全部 lerp）；三套 `env-*` 模型常驻场上按 0→1 透明度与缩放过渡。内核按 `elapsedMs` 每 20,000ms 切一次主题（`themeForElapsed`），角色池按 `theme × 2` 取一对，20% 概率从相邻主题借一只「客串」。

## 3. 六只 Q 版角色（7 骨骼 + 3 段骨骼动画 idle / pop / hit）

| 模型 | 主题 | 造型要点 | 三角面 | 大小 | 动画 |
| --- | --- | --- | ---: | ---: | --- |
| `char-mole.glb` 栗子地鼠 | garden | 栗棕色圆身 + 奶油肚 + 粉耳 + 大门牙 | 5,092 | 250.6 KB | idle 1.67s 循环（呼吸 + 摆耳）/ pop 0.5s（冒头弹起）/ hit 0.58s（被敲晕压扁 + 眼转圈） |
| `char-sprout.glb` 嫩芽精 | garden | 奶白萝卜身 + 头顶三片萝卜叶 + 雀斑 | 4,452 | 211.3 KB | 同上 |
| `char-bun.glb` 奶黄包仔 | kitchen | 奶黄包身 + 厨师帽 + 红领巾 | 5,024 | 233.2 KB | 同上 |
| `char-pepper.glb` 辣椒仔 | kitchen | 红辣椒身 + 绿萼 + 头顶小火苗 | 4,476 | 212.4 KB | 同上 |
| `char-bolt.glb` 齿轮鼠 | workshop | 黄铜齿轮大耳 + 蓝光护目镜 + 金属身 | 7,700 | 429.1 KB | 同上 |
| `char-spark.glb` 焊光精灵 | workshop | 焊接头盔 + 琥珀面罩 + 发光天线 | 5,144 | 244.0 KB | 同上 |

- **骨架**：`root / body / head / earL / earR / armL / armR` 共 7 根骨骼，全部蒙皮到同一个 SkinnedMesh（`armature` 驱动，`tools/blender/export.py` 走 `export_animations=True`）。运行时 `SkeletonStats`：63 蒙皮网格 / 42 骨骼（9 洞 × 若干角色槽）。
- **动画分工**：`pop` 在角色出生（`spawn` 事件）时从帧 0 播一次；`idle` 在完全冒头后循环；`hit` 在敲中（`hit` 事件）时从 0 重播；被敲下 / 逃回洞里由场景的 `CHAR_BASE_Y=-1.62` + `CHAR_RISE=1.7` 位移驱动，配合洞口「坑盘」遮挡实现「从洞里钻出来」的错觉。
- **可读性**：所有角色头身比 ≈ 1:1.4、眼睛占脸 1/3 且带高光片（`EyeShine` 自发光 1.4），保证 390px 宽手机上一眼分清「这是可敲的」。

## 4. 道具与交互件（6 个 GLB）

| 模型 | 三角面 | 大小 | 用途 / 发光语义 |
| --- | ---: | ---: | --- |
| `hole.glb` 九洞地洞 | 2,048 | 69.5 KB | 暖木环 + 金环（`HoleGold` 微发光 0.35）+ 金钉 + 四角叶芽；运行时叠加 `createPitDisc(0.63)` 深棕渐暗圆盘遮住未冒头角色的下半身 |
| `hammer.glb` 玩家玩具锤 | 1,756 | 53.5 KB | 木柄 + 珊瑚红锤头（`HammerHead` 自发光 0.5）+ 奶油白箍 + 金钉；握点 `(hx + side*0.86, 0.42, hz + 0.08)`，挥击在画面平面内后仰→砸下（`rotation.z`），锤头落点 ≈ 目标角色头顶 |
| `bomb.glb` 炸弹 | 1,696 | 63.7 KB | 铸铁球 + 金箍 + 引信火花（`BombGlow` 自发光 2.6）+ 斜眉怒眼；碰到会扣命 / 扣分 |
| `item-freeze.glb` 冰冻道具 | 600 | 21.3 KB | 三层冰晶尖锥 + 冰环 + 发光核心（`IceCore` 1.5）→ 冻结 5s |
| `item-double.glb` 双倍道具 | 108 | 7.5 KB | 三颗金色五角星（`PickupGold` 1.6）→ 双倍得分 10s |
| `item-hammer.glb` 重锤道具 | 1,144 | 34.4 KB | 纯金小锤 + 木环 + 金色光环（`ItemGold` 1.2）→ 重锤 8s（一敲清场 / 金锤加时） |

**自发光纪律**：只有「金环 / 锤头 / 引信火花 / 三件道具 / 角色眼睛高光」五类语义件发光，且强度 ≤ 2.6；台面、栅栏、角色身体一律不发光。Bloom 在 `ultra / high` 档启用，**阈值 0.9 / 半径 0.32**（0.6.0 初版 0.72 / 0.62 过宽导致全屏泛白，已在终版收窄）。

## 5. 材质语言（PBR 参数表节选，源自 `build_assets.py::mat_pbr()`）

| 材质 | BaseColor | Metallic | Roughness | 自发光 / Coat | 用途 |
| --- | --- | ---: | ---: | --- | --- |
| `*Body` / `*Belly` | 各角色主色 / 肚皮色 | 0.04 / 0 | 0.46 / 0.55 | Coat 0.3 | 角色身体 |
| `EyeBlack` / `EyeShine` / `CheekPink` | `#140f0c` / `#ffffff` / `#ff8f9c` | 0.1 / 0 / 0 | 0.06 / 0.2 / 0.6 | Coat 1.0；高光 1.4 / 腮红 0.22 | 五官 |
| `AccentGold` / `HoleGold` | `#ffcf6b` | 0.85 | 0.24–0.26 | `#ffb347` @0.35–0.4 | 金钉 / 地洞金环 |
| `HoleRim` / `HolePit` | `#d8a15a` / `#1a130f` | 0.18 / 0 | 0.42 / 0.95 | Coat 0.25 | 地洞木环 / 洞底 |
| `HammerHead` / `HammerBand` / `HammerWood` | `#ff6a4a` / `#fff3dd` / `#c98a4b` | 0.12 / 0.08 / 0 | 0.34 / 0.4 / 0.5 | 锤头 Coat 0.5 + 发光 0.5 | 玩家锤 |
| `BombBody` / `BombGlow` | `#2b2f3a` / `#ff7a3a` | 0.72 / 0.1 | 0.3 / 0.3 | 引信 2.6 | 炸弹 |
| `IceCore` / `IceRing` | `#a8ecff` / `#e6fbff` | 0.05 / 0.2 | 0.12 / 0.2 | 1.5 / 0.9，Coat 0.8 | 冰冻道具 |
| `PickupGold` / `ItemGold` | `#ffd04d` / `#ffcf6b` | 0.85 / 0.9 | 0.2 | 1.6 / 1.2 | 双倍 / 重锤道具 |
| `GardenWood` / `GardenLeaf` / `FlowerWhite` | `#fff1d6` / `#3aa55e` / `#fffaf0` | 0 / 0 / 0 | 0.55 / 0.55 / 0.5 | — | 栅栏 / 叶 / 花（`tuneMaterials` 压暗 0.84–0.92 防泛光） |
| `KitchenSteel` / `KitchenRed` / `KitchenBlue` / `KitchenCream` | `#9aa7b8` / `#e8593c` / `#3f7fbf` / `#fff2da` | 0.8 / 0.25 / 0.2 / 0 | 0.28–0.45 | 锅具 Coat 0.4–0.5 | 厨房台面陈设 |
| `ShopWood` / `ShopSteel` / `ShopBrass` / `ShopGlow` | `#a06a3c` / `#707c8c` / `#ffbe55` / `#ffd27a` | 0 / 0.78 / 0.86 / 0.1 | 0.3–0.55 | 台灯 2.2 | 工坊台面陈设 |

运行时 `tuneMaterials` 额外做全局统一：按材质名压低泛光敏感件（`GardenWood 0.84`、`GardenLeaf 0.92`、`FlowerWhite 0.92`、`HammerBand 0.94`），并给场景台贴图设 `anisotropy`。

## 6. 顶点色 AO 与「坑盘」遮挡

- Blender 构建期对 hole / hammer / bomb / items / env 的各网格用解析式高度 AO（`apply_height_ao(z0, z1, lo, hi)`，写入颜色属性 `Col`，BYTE_COLOR / CORNER 域，经 `export_vertex_color="ACTIVE"` 写成 `COLOR_0`）一次性烘焙；带贴图的台面主体不写 `Col`，避免贴图被二次压暗。
- 九洞内圈叠加 `@games3d/render::createPitDisc(0.63)`：CanvasTexture 径向渐变（中心 `#140c07` → 边缘 `#3a2412`）的圆盘，`MeshBasicMaterial`，`rotation.x=-π/2`，y=0.022（略低于金环发光面 0.025、略高于台面 0.02）。它靠深度测试遮住「未冒头 / 正在被敲下」的角色下半身 → 角色看起来是从洞里钻出来而不是浮在台面上。`pitDiscMaterial` 为模块级缓存，9 个洞共用 1 个材质（不多占 draw call 预算）。

## 7. 镜头与构图

- 相机：`CAMERA_PITCH = 1.0 rad`（≈57° 俯角）、`CAMERA_FOV = 36`，正向看向台面中心；不做轨道旋转（保持 3×3 洞位与屏幕方向一一对应：**屏幕右 = +X，屏幕下 = +Z**）。
- 取景：`fitProjectionPoints` 用台面四角（±3.98）做透视投影包围盒，按视口自动求距离并留 `padX = min(9px, 2.4%)`、`padTop = min(88px, 11.5%)`、`padBottom = min(64px, 8.5%)` → 全视口保证玩法台完整入框且不压 HUD。
- 洞位：`HOLE_SPREAD = 1`（±2.35、间距 2.35）——Blender 场景台的四角装饰（花丛 / 灶台 / 工具箱）就是按这个间距设计的，放大洞口金环会压到装饰，故保持 1。
- 角色尺寸：`CHAR_SCALE = 1.12`、`CHAR_BASE_Y = -1.62`、`CHAR_RISE = 1.7` → 完全冒头时角色头顶约在 y ≈ +1.8，占单洞宽度 ~1.4 单位，390px 竖屏下约 66px 高，清晰可点。

## 8. 灯光 / 氛围（三主题，`THEME_LOOKS`，终版实测值）

| 主题 | 背景 | 雾（色 / 密度） | 主光（暖） | 轮廓光 | 半球光（天 / 地 / 强度） | 环境强度 | 曝光 | Bloom 强度 | 天空（顶 / 地平 / 底 / 日晕） |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | --- |
| garden 花园 | `#23401f` | `#4d7c4c` / 0.0058 | `#ffe0a6` @1.34（-5.5, 10, 6） | `#9fe0a2` @0.6 | `#dcf2d2` / `#1e3624` / 0.42 | 0.34 | 0.95 | 0.12 | `#2f6dab` / `#ffd596` / `#213c24` / `#fff0c2` |
| kitchen 厨房 | `#281712` | `#5a3122` / 0.0068 | `#ffd29a` @1.32（5.5, 9.5, 5.5） | `#8fd9ff` @0.62 | `#ffe4c8` / `#26160f` / 0.40 | 0.32 | 0.97 | 0.14 | `#2b2244` / `#ff9b5c` / `#1a100d` / `#ffc680` |
| workshop 工坊 | `#10162a` | `#1f2a4c` / 0.0068 | `#ffcb82` @1.30（-4.5, 10, 4.5） | `#86acff` @0.78 | `#c0d2ff` / `#10172a` / 0.42 | 0.38 | 0.99 | 0.18 | `#0b1438` / `#46529e` / `#070b1a` / `#ffd7a0` |

- 天穹由 `createSkyDome` 生成三段渐变 + 低角度日晕；地面无独立地面网格 → 「悬浮游乐台」。
- **过曝治理（0.6.0 终版关键改动）**：初版 ultra 档 Bloom 半径 0.62 / 阈值 0.72 叠加过高的 key / hemi / env，导致栅栏与白花整片泛白；终版收窄到 `BLOOM_RADIUS = 0.32` / `BLOOM_THRESHOLD = 0.9`，主光降到 1.30–1.34、半球光 0.40–0.42、环境 0.32–0.38，并把冻结 / 双倍 / 重锤 / 连击脉冲的 Bloom 加成各减半（冻结 +0.025、双倍 +0.03、脉冲 +pulse·0.12）。实测 4 张矩阵 `blownPct = 0%`。

## 9. 音频（19 SFX + 3 BGM，全部 numpy 程序化合成，`assets-src/whack3d/audio/synth_audio.py`，self-authored / CC0）

- BGM（随主题切场切换，切后台 / 暂停自动暂停，`AudioDirector` 统一 duck）：
  - `bgm-garden-bounce` 花园 · 轻快木琴蹦跳（112 BPM，4/4，8 小节 = 17.14s 无缝循环）
  - `bgm-kitchen-swing` 厨房 · 摇摆厨房小调（120 BPM swing，4/4，8 小节 = 16.0s 无缝循环）
  - `bgm-workshop-groove` 工坊 · 齿轮律动（110 BPM，4/4，8 小节 = 17.45s，带金属敲击）
- SFX 语义映射（app 侧 `handleEvent` → 语义 cue → mp3，完整表见 `apps/whack3d/src/audio.ts::CUE_URLS`）：
  - UI：`ui.tap / ui.confirm / ui.cancel / ui.toggle / ui.error / ui.countdown / ui.go / ui.win / ui.lose`；升星 `ui.unlock` → `sfx-game-level-clear`。
  - 玩法：敲中普通地鼠 `game.hit` → `sfx-game-bonk`；金鼠 `game.coin` → `sfx-game-golden`；道具击分 `item` → `game.score` → `sfx-game-star`；炸弹 `obj.bomb` → `sfx-game-bomb`；砸空 `miss` → `ui.tap`；漏怪 / 连击中断 `escape / combo-break` → `sfx-game-escape`；冰冻 `game.freeze` → `sfx-game-freeze`；双倍 / 重锤 `game.powerup` → `sfx-game-frenzy`；连击升级 `game.combo` → `sfx-game-combo`；结算 / 时间到 `ui.win / ui.lose / sport.whistle` → `sfx-ui-win / sfx-ui-lose / sfx-game-timeup`。
- `CUE_URLS` 是底座 `AudioCue` 全集的 `Record<AudioCue, string>`（类型检查即门禁）；whack3d 实际使用其中 19 个原创 mp3 文件，其余底座 cue 复用同一批文件以保持接口完整。smoke 实测 `AudioDirector` 解码 0 失败、经典局 BGM `bgm-garden-bounce` 播放、震动日志 32 次。

## 10. UI / 图标 / 启动屏

- 图标母版 `icon-512`（ComfyUI，seed 3211）：暖橙圆角方形底 + 棕色小地鼠从草绿洞口探头 + 红白小木锤 + 金色星星速度线；派生 512 / 192 / maskable-512 / apple-touch 180。
- 启动屏：`splash-portrait.webp`（1170×2532，seed 3221）、`splash-landscape.webp`（2532×1170，seed 3222），黄昏花园游乐台 + 六个角色探头 + 小木锤主视觉；`sw.js` 预缓存 52 条（46 资产 + 启动壳）。
- UI 视觉：沿用底座 `--g3d-*` 设计令牌 + whack3d 专属 `wh-*` 类（毛玻璃面板 / 大圆角 / 奶油描边 / 安全区适配 / ≥44px 触控目标，模式卡默认 ≥60px）。菜单三张模式卡（经典 60 秒 / 生存模式 / 每日挑战）带本机最佳与每日日期；HUD 常驻左上分数、顶部倒计时胶囊 + 场景标签（花园 / 厨房 / 工坊）、右上暂停；连击 / 生命 / 道具 buff 胶囊按状态显隐。
- 超矮横屏（`orientation: landscape` 且 `max-height: 400px` 且 `max-width: 640px`，如 480×320）：隐藏 kicker / 模式说明 / 每日日期，压紧卡片到 60px 高，保证 `.wh-menu` 与三张模式卡完整落在 320px 高度内。

## 11. 来源与许可（与 `docs/assets-ledger.csv` 一致）

| 类别 | 来源 | 许可 / 门禁 |
| --- | --- | --- |
| 15 个 GLB 模型（6 角色 + hole / hammer / bomb / 3 道具 + 3 场景台） | 本项目 `assets-src/whack3d/blender/build_assets.py` 程序化建模 + 骨骼动画（Blender 5.3.1） | CC0-1.0（原创） |
| 3 张场景台贴图、图标母版与 4 个派生图标、2 张启动屏 | 本地 ComfyUI 0.50.0 + `assets-src/whack3d/comfy/workflows/`（`z-image-whack3d-*.json`） | 模型 `z_image_turbo_int8_convrot + qwen_3_4b + ae` 全部在 `docs/data/model-licenses.csv` approved（Apache-2.0 等宽松商用，输出无使用限制），`check-compliance` 强制校验 |
| 19 SFX + 3 BGM | 本项目 `assets-src/whack3d/audio/synth_audio.py`（numpy + ffmpeg） | CC0-1.0（原创，无 ML 模型） |

> 与用户全局偏好一致：**质量最高前提下可完全免费商用、无使用限制**；禁用任何非商用 / 研究许可模型（FLUX dev、FLUX.2 klein 9B、Qwen-Image-2.1 等）；每次出图都登记 seed / prompt / workflow，由 `npm run compliance` 与 `npm run assets:check` 门禁把关（whack3d 46 条全登记）。