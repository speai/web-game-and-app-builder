# tilt-maze · Art Bible（旗舰 02 · 倾斜迷宫）

> 版本 0.5.0 · 2026-12-27 · 状态：定稿（与 `apps/tilt-maze` 实际资产一一对应，40 条登记见 `apps/tilt-maze/assets.manifest.json` / `docs/assets-ledger.csv`）

## 1. 一句话视觉方向

**「桌面上的珠宝级玩具」**：一块悬浮在暮色云海之上的玉石迷宫盘，一颗翡翠玻璃弹珠带着金环在上面滚动，金环终点和星星发着暖光。不是霓虹赛博的反乌托邦，而是**温润材质 + 硬朗倒角 + 克制自发光**的高级玩具质感——关闭 UI 后随便截一帧，都要像一张精修的产品棚拍。

## 2. 三主题（对应关卡 theme 0 / 1 / 2）

| 主题 | 关卡 | 棋盘气质 | 环境模型 | 嵌入贴图（ComfyUI） | 主色 / 强调色 |
| --- | --- | --- | --- | --- | --- |
| **garden 苔庭** | 第 1–4 关 | 松石绿石板 + 浅金内嵌 + 浅灰绿压顶墙 | `env-garden.glb`：苔石玉盘、金环、四角灯柱暖光球、四向修剪树 | `tex-garden-stone.jpg` | `#4e7d6f` / `#ffd27a` |
| **machine 黄铜工坊** | 第 5–8 关 | 同一棋盘 + 黄铜铭牌基座、齿轮塔、管道灯带 | `env-machine.glb`：黄铜铭牌盘、四角双层齿轮塔（8+6 齿）、四向管道灯带 | `tex-machine-brass.jpg` | `#39414f` / `#ffb04d` |
| **celestial 星象台** | 第 9–12 关 | 同一棋盘 + 午夜蓝大理石基座、蓝晶方尖碑、两道倾斜星轨环 | `env-celestial.glb`：星空大理石盘、四角蓝晶尖碑、星轨环、浮动星屑 | `tex-celestial-marble.jpg` | `#355a55` / `#9fc4ff` |

主题切场由 app 的 `scene.ts` 做 0.9s 交叉淡入（氛围参数 lerp：背景 / 雾 / 主光 / 轮廓光 / 曝光）；三套 `env-*` 模型始终都在场上，按当前主题做 0→1 透明度与缩放过渡，避免切关时模型突现。

## 3. 材质语言（PBR 参数表，源自 `build_assets.py::mats()`）

| 材质 | BaseColor | Metallic | Roughness | 自发光 / Coat | 用途 |
| --- | --- | --- | --- | --- | --- |
| FloorStone | `#4e7d6f` 深松玉 | 0.06 | 0.42 | — | 地砖石板 |
| FloorInlay | `#d9c89a` 浅金 | 0.40 | 0.34 | `#3a2f15` @0.25 | 地砖内嵌板 |
| WallBody / WallCap | `#1f4b49` / `#cfe0d2` | 0.12 / 0.18 | 0.50 / 0.36 | — | 墙体 / 压顶 |
| AccentGold | `#ffcf6b` | 0.85 | 0.24 | `#ffb347` @0.45 | 金钉、金环、铰链帽 |
| PitFrame / PitVoid / PitHazard | `#2a2f3a` / `#05070d` / `#ff5c4d` | 0.65 / 0 / 0.1 | 0.34 / 0.96 / 0.40 | 深渊 @0.9 / 警示灯 @2.4 | 深坑 |
| FlipperBrass / FlipperGlow | `#b07a3a` / `#ffd166` | 0.60 / 0.20 | 0.30 / 0.35 | 发光条 @1.9 | 翻板桥 |
| ConvBelt / ConvArrow | `#22303a` / `#ffb35c` | 0.30 / 0.20 | 0.55 / 0.40 | 箭头 @1.7 | 传送带 |
| GoalStone / GoalGlow | `#355a55` / `#ffd98a` | 0.22 / 0.10 | 0.40 / 0.30 | 圆心 @2.5 | 终点 |
| StarGold | `#ffcf4d` | 0.85 | 0.20 | `#ffb020` @1.7 | 星星 |
| BallGlass / BallBand | `#1fa87c` / `#ffd06b` | 0.28 / 0.90 | **0.07** / 0.22 | Coat 1.0（CoatRough 0.03）+ 微发光 @0.3；金环 @0.65 | 弹珠 |
| MoverMetal / MoverGlow | `#39414f` / `#ff8a4d` | 0.78 / 0.15 | 0.30 / 0.40 | 警示条 @2.4 | 移动挡板 |

**自发光使用纪律**：只允许星星、终点圆心、翻板桥面光条、传送带箭头、挡板警示条、坑角灯这 6 类「可交互语义件」发光，且强度 ≤ 2.5；石板、墙、基座一律不发光。Bloom 在 `ultra/high` 档启用（阈值 0.82），保证只有这些语义件泛光。

## 4. 顶点色 AO（烘焙约定）

- 写入对象：`tile-floor`（−0.20→0.03 高度，lo 0.56→1.0）、`tile-wall`（0→0.6，lo 0.50→0.96；压顶 0.58→0.70，lo 0.82→1.0）、`tile-flipper` 桥板（lo 0.70→1.0）、`tile-conveyor` 底座（lo 0.62→1.0）、`mover` 主体（lo 0.55→1.0）。
- 方法：**解析式高度 AO 烘到顶点色**（颜色属性 `Col`，BYTE_COLOR / CORNER 域，`brightness = lo + (hi−lo)·sqrt(clamp((z−z0)/(z1−z0)))`），在 Blender 构建期一次性烘焙；导出时经 `tools/blender/export.py` 以 `export_vertex_color="ACTIVE"` 写成 `COLOR_0`，three.js `GLTFLoader` 自动 `vertexColors=true` 乘到 baseColor 上。
- 选解析式而非 Cycles 光线追踪烘焙的理由：确定、无设备依赖、12 个模型全量重建 < 30s；且棋盘格是同一套实例化几何，解析式「底暗顶亮」正是接触阴影最关键的观感。
- 带贴图的 `env-*` 对象**不写** `Col`（否则贴图会被二次压暗）。

## 5. 模型清单（12 个 GLB，全部 Blender 5.3.1 程序化建模，`assets-src/tilt-maze/blender/build_assets.py`）

| 模型 | 三角面 | 材质数（= 合并后 draw call） | 大小 | 说明 |
| --- | --- | --- | --- | --- |
| `tile-floor.glb` | 216 | 2 | 20.6 KB | 0.92² 倒角石板 + 镶金内嵌板，InstancedSceneBatch（≤128 实例） |
| `tile-wall.glb` | 296 | 3 | 29.8 KB | 墙体 + 压顶 + 4 金钉（同材质合并） |
| `tile-pit.glb` | 492 | 3 | 38.1 KB | 坑框 + 深渊 + 4 警示灯 |
| `tile-flipper.glb` | 516 | 4 | 43.0 KB | 翻板桥 + 发光条 + 铰链 + 铰链帽（每关 ≤3 块，独立 Mesh 以做翻转动画） |
| `tile-conveyor.glb` | 756 | 2 | 57.5 KB | 履带 + 6 条人字箭头（默认 +X，rotY 转向） |
| `tile-goal.glb` | 1160 | 3 | 41.1 KB | 石座 + 发光圆心 + 金环 + 4 金珠 |
| `star.glb` | 36 | 1 | 2.9 KB | 五角星（X-Z 立起，厚 0.09），运行时悬浮旋转 + 拾取时缩放飞出 |
| `ball.glb` | 2576 | 3 | 72.5 KB | UV 球 32×20 + 赤道金环 + 子午金环 + 顶宝石（R=0.32 与内核 `BALL_RADIUS` 一致） |
| `mover.glb` | 512 | 3 | 44.0 KB | 0.34×0.74 挡板 + 顶/侧橙光条 + 4 金钉 |
| `env-garden.glb` | 3244 | 5 | 209.6 KB | 基座（嵌入 `tex-garden-stone`）+ 金环 + 4 灯柱 + 4 树 |
| `env-machine.glb` | 5324 | 4 | 248.4 KB | 基座（嵌入 `tex-machine-brass`）+ 4 齿轮塔 + 4 管道 |
| `env-celestial.glb` | 5292 | 5 | 240.2 KB | 基座（嵌入 `tex-celestial-marble`）+ 4 晶碑 + 2 星轨环 + 4 星屑 |

**同材质合并**：Blender 构建收尾 `join_by_material()` 把同材质网格 join 成一个对象 → 每个 GLB 的 draw call = 材质数（最多 5），保证低端机也 ≤ 140 calls 预算。

## 6. 镜头与构图

- 相机机位：`orbit` 低俯角（pitch≈0.86 rad，距离 ≈ 12.6，FOV 38）看向棋盘中心；关卡开始时按棋盘尺寸（9×9 / 9×11 / 11×9 / 11×11）自动求距离，保证整盘入框且四周留 8% 呼吸位（竖屏/横屏/平板自适应）。
- 相机随落球点轻微横移（±0.6 单位，阻尼 3/s）提供「跟球」的临场感，但不旋转 → 保持倾斜方向与屏幕方向严格一致（核心可玩性约束：**屏幕右 = +X，屏幕下 = +Z**）。
- 棋盘中心 (cx, cz) = `((w−1)/2, (h−1)/2)`，镜头始终看向它 → 不论棋盘尺寸，倾斜操控都直观。

## 7. 灯光 / 氛围（三主题）

| 主题 | 背景 | 雾 | 主光（暖） | 轮廓光（冷/亮） | 环境强度 | 曝光 |
| --- | --- | --- | --- | --- | --- | --- |
| garden 苔庭 | `#123b34` 暮色墨绿 | `#1d5448` @0.016 | `#ffe3b0` @2.6 | `#8fe3c8` @1.0 | 0.75 | 1.06 |
| machine 黄铜工坊 | `#241d18` 暖褐暗室 | `#3a2a1c` @0.018 | `#ffd9a0` @2.7 | `#ffb86b` @0.9 | 0.70 | 1.04 |
| celestial 星象台 | `#0b1230` 午夜蓝 | `#141d46` @0.016 | `#dfe6ff` @2.4 | `#8fb4ff` @1.2 | 0.80 | 1.08 |

- 天穹：`createSkyDome` 三主题渐变 + 低角度暖阳晕；地面只保留 `env-*` 基座，无额外地面 → 营造「悬浮岛」。
- 灯光统一在 `createStage3D` 的 hemi/key/rim 上做每主题参数覆盖（`setAtmosphere`），不额外加灯，阴影只用 key light。

## 8. 音频（17 SFX + 2 BGM，全部 numpy 程序化合成，`assets-src/tilt-maze/audio/synth_audio.py`，self-authored / CC0）

- BGM：`bgm-garden-waltz`（96 BPM 3/4 木琴小圆舞，45.0s 无缝循环，garden 主题）、`bgm-cosmic-drift`（100 BPM 合成垫音 + 钟琴琶音，38.4s 无缝循环，machine / celestial 主题）。
- SFX 语义映射（app 侧 cue → 文件）：
  - UI：`ui.tap / ui.confirm / ui.cancel / ui.toggle / ui.error / ui.countdown / ui.go / ui.win / ui.lose`
  - 玩法：`game.coin`（拾星→`sfx-game-star`）、`game.bounce`（撞墙，带速度门限与 90ms 节流）、`obj.metal-hit`（撞挡板→`sfx-game-mover-hit`）、`game.hurt`（落坑→`sfx-game-fall`）、`ui.win`（过终点→`sfx-game-goal` 更长的版本 `game.level-clear` 用于过关结算）、`obj.switch`（翻板开合→`sfx-game-flipper`）、`sport.whistle`（限时结束→`sfx-game-timeup`）。
  - 其余 41 个 `AudioCue` 全部复用同一批文件，保证 `CUE_URLS` 完整覆盖 `AUDIO_CUES`。

## 9. UI / 图标 / 启动屏

- 图标母版 `icon-master.png`（ComfyUI，1024²，seed 2211）：墨绿圆角底 + 翡翠玻璃弹珠 + 石质迷宫 + 金星；派生 512 / 192 / maskable-512 / apple-touch 180。
- 启动屏：`splash-portrait.webp`（1170×2532，seed 2221）、`splash-landscape.webp`（2532×1170，seed 2222），暮色云海 + 悬浮迷宫 + 弹珠主视觉。
- UI 视觉：沿用 lane-runner 的 `tm-*` 设计令牌（毛玻璃面板 / 大号圆角按钮 / 安全区适配 / 48px 触控目标），强调色按三主题切换；HUD 常驻：左上关卡胶囊（`3/12 · 苔庭` 或「每日挑战」）、顶部三星进度、右上分数与暂停；限时模式追加倒计时环。

## 10. 来源与许可（与 `docs/assets-ledger.csv` 一致）

| 类别 | 来源 | 许可 / 门禁 |
| --- | --- | --- |
| 12 个 GLB 模型 | 本项目 `build_assets.py` 程序化建模（Blender 5.3.1） | CC0-1.0（原创） |
| 3 张主题贴图、图标母版、2 张启动屏 | 本地 ComfyUI 0.50.0 + `z-image-tilt-maze.json` | 模型 `z_image_turbo_int8_convrot + qwen_3_4b + ae` 全部在 `docs/data/model-licenses.csv` approved（Apache-2.0 等宽松商用，输出无使用限制），`check-compliance` 强制校验 |
| 17 SFX + 2 BGM | 本项目 `synth_audio.py`（numpy + ffmpeg） | CC0-1.0（原创，无 ML 模型） |

> 与用户全局偏好一致：**质量最高前提下可完全免费商用、无使用限制**；禁用任何非商用/研究许可模型（FLUX dev、FLUX.2 klein 9B、Qwen-Image-2.1 等）；每次出图都登记 seed / prompt / workflow，由 `npm run compliance` 与 `npm run assets:check` 门禁把关。