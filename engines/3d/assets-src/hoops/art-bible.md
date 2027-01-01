# hoops · Art Bible（旗舰 04 · 投篮机 / Hoop Shot）

> 版本 0.7.0 · 2026-12-28 · 状态：定稿（与 `apps/hoops` 实际资产一一对应，38 条登记见 `apps/hoops/assets.manifest.json` / `docs/assets-ledger.csv`）

## 1. 一句话视觉方向

**「黄昏三连场 · 金色篮筐的街头嘉年华」**：三段连成一体的黄昏球场——霓虹暖光的**街头球场**、彩灯闪烁的**游乐园嘉年华**、落日熔金的**海滩栈道**。一颗橙色皮革篮球拖着光尾划出抛物线，穿过金橙色金属筐，白网如火焰般荡起。观感目标是**旗舰 3A 手游主视觉的 3D 卡通渲染质感**——饱满的落日色调、清晰的材质对比（柏油 / 彩绘木板 / 风化木栈道）、发光只留给交互件（篮筐、引导光点、目标光环、串灯、摩天轮与火把）。

- 与旗舰 01 lane-runner（霓虹疾速）、旗舰 02 tilt-maze（玉石珠宝）、旗舰 03 whack3d（桌面玩具）并列的第四套美术语言：**黄昏体育嘉年华 + 真实弹道**，首次在底座上验证**自定义抛体物理（`@games3d/ballistics`）**、动态篮筐、抛物线引导与实时 3D → DOM 投影飘字。
- 游戏规则内核在 `@games3d/kernel-hoops`（零依赖确定性 60Hz，30/45/23 球全自动满分路径均由单测与模拟验证），本文件只约定「长什么样 / 动起来什么感觉」。

## 2. 三场景（对应内核 court 0 / 1 / 2，每 20 秒自动切场；每日挑战每 15 秒）

| 场景 | 时间段（经典 60 秒） | 气质 | 环境模型（GLB） | 嵌入贴图（ComfyUI） | 主色 / 强调色 |
| --- | --- | --- | --- | --- | --- |
| **street 街头球场** | 0–20s | 夜场柏油球场 + 四色霓虹涂鸦墙 + 铁丝网围栏 + 双臂路灯 + 双串暖灯 + 录音机音箱 | `env-street.glb`（11,554 tris / 625 KB） | `tex-hoops-street-asphalt.jpg`（seed 3301） | 深蓝 `#131a2e` / 琥珀 `#ffb347` / 珊瑚 `#ff5f4a` |
| **park 游乐园嘉年华** | 20–40s | 彩绘木板 + 可旋转摩天轮（8 吊舱 + 16 轮缘灯）+ 糖果灯柱 + 彩旗灯泡串 + 奖品摊 + 条纹帐篷 + 气球束 | `env-park.glb`（17,990 tris / 863 KB） | `tex-hoops-park-confetti.jpg`（seed 3302） | 莓紫 `#2a1e3e` / 蜜金 `#ffc247` / 青绿 `#22c7b8` |
| **beach 海滩黄昏** | 40–60s | 风化木栈道 + 沙滩 + 海面浪花 + 三棵棕榈 + 救生员塔 + 冲浪板架 + 4 支提基火把 + 远处帆船 | `env-beach.glb`（11,390 tris / 539 KB） | `tex-hoops-beach-boardwalk.jpg`（seed 3303） | 落日橙 `#ff8a4a` / 海蓝 `#1789a3` / 沙金 `#e9bd7c` |

- 贴图为 512×512 无缝平铺 JPEG，嵌入 GLB 的 UV 按 4–5 次重复（约 3 m 一个周期）；三套 `env-*` 随 `setCourt(index)` 交叉淡入淡出，天空渐变 / 雾 / 主光 / 轮廓光 / 半球光 / 曝光 / Bloom 全部平滑 lerp。
- 切场由内核发出 `court` 事件（`HOOPS_COURT_SPAN_*`：经典 20,000ms、连中 20,000ms、每日 15,000ms，封顶 2）。

## 3. 球、篮筐与交互件（4 个 GLB）

| 模型 | 三角面 | 大小 | 造型 / 语义 |
| --- | ---: | ---: | --- |
| `ball.glb` 篮球 | 3,384 | 85.4 KB | 半径 0.17 m（与内核 `HOOPS_BALL_RADIUS` 一致）：橙色皮革（`BallLeather` #f26a1b，Coat 0.28）+ 赤道 / 经线 / 两条侧弧共 4 道黑色接缝环（管径 6.2mm） |
| `hoop.glb` 篮筐总成 | 4,340 | 225.9 KB | 筐心 (0, 3.05, -6.0)：筐半径 0.48 / 管径 0.04（`RimOrange` 金属橙微发光 0.35，与碰撞参数一致）；篮板 1.9×1.22 磨砂亚克力（Coat 1.0）+ 白框 + 0.59×0.45 白色投篮框 + 深蓝护垫；支撑臂 / 立柱 / 底座；**独立子对象 `Net`**（12 股 × 5 层双击螺旋，约 1,900 tris，双面材质 `NetCord`）供空心球时摆动 |
| `target-ring.glb` 投篮点光环 | 1,164 | 39.0 KB | 外环 0.56 + 内环 0.40 + 8 径向刻度 + 4 角括标 + 中心点；常驻当前出手点地面（近距 2 分位 / 远距 3 分位），金球时由 `setGoldenLook` 染成金色并加快自转 |
| `guide-dot.glb` 引导光点 | 288 | 9.1 KB | 0.07 m 自发光暖白小球（`GuideGlow` 2.6）；app 克隆 12 枚沿 `guideArc()` 绘制抛物线预览 |

**自发光纪律**：只有「篮筐 / 引导光点 / 目标光环 / 串灯灯泡 / 路灯 / 摩天轮灯 / 火把 / 窗灯」这些语义件发光；反光过强的 `BoardFrame`、`NetCord` 仅 0.18–0.28 微发光，`tuneMaterials` 再压暗。

## 4. 材质语言（PBR 参数节选，源自 `assets-src/hoops/blender/build_assets.py::mat_pbr()`）

| 材质 | BaseColor | Metallic | Roughness | 自发光 / Coat | 用途 |
| --- | --- | ---: | ---: | --- | --- |
| `BallLeather` / `BallSeam` | `#f26a1b` / `#1a1210` | 0 / 0 | 0.6 / 0.5 | Coat 0.28 | 篮球 |
| `RimOrange` / `SteelBlue` / `SteelDark` | `#ff5a1f` / `#4d5f85` / `#28324a` | 0.72 / 0.72 / 0.6 | 0.28–0.42 | 筐 0.35 / — | 篮筐 / 支架 |
| `BoardAcrylic` / `BoardFrame` / `BoardPad` | `#e9f5ff` / `#ffffff` / `#1c2a4a` | 0.2 / 0.1 / 0 | 0.08 / 0.35 / 0.62 | Coat 1.0；Frame 0.18 | 篮板 |
| `NetCord` | `#fffaf0` | 0 | 0.82 | 0.28 双面 | 篮网 |
| `GuideGlow` / `TargetRing` / `TargetGlow` | `#ffe28a` / `#ffb347` / `#fff3d0` | 0 / 0.25 / 0 | 0.25–0.3 | 2.6 / 1.7 / 2.4 | 引导 / 光环 |
| `StreetAsphalt`（贴图） | 贴图 | 0.04 | 0.82 | — | 街头地面 |
| `LinePaint` / `KeyPaint` | `#f4efe2` / `#b9482a` | 0 | 0.72–0.8 | 0.06 / 0.05 | 球场线 |
| `MuralCoral` / `Teal` / `Gold` / `Violet` | `#ff5f4a` / `#20c7b8` / `#ffc93c` / `#8a5cf6` | 0 | 0.5–0.6 | 0.18–0.22 | 涂鸦墙 |
| `FenceWire` / `FencePost` | `#9aa7ba` / `#34405c` | 0.82 / 0.7 | 0.34 / 0.38 | — | 围栏 |
| `LampWarm` / `BulbWarm` | `#ffd49a` / `#ffd27a` | 0 | 0.25–0.3 | 4.2 / 3.0 | 路灯 / 串灯 |
| `WheelSteel` / `WheelBulb` | `#eef4ff` / `#ffe08a` | 0.6 / 0 | 0.3 / 0.25 | 0.22 / 2.6 | 摩天轮 |
| `GondolaCoral` / `Gold` / `Teal` | `#ff5f6d` / `#ffc247` / `#22c7b8` | 0.1–0.25 | 0.35–0.4 | 0.2–0.25 | 吊舱 |
| `PalmLeaf` / `PalmTrunk` / `SandWarm` | `#2f9e5e` / `#a06c3f` / `#e9bd7c` | 0 | 0.62–0.92 | 叶 0.12 双面 | 海滩 |
| `OceanTeal` / `SeaFoam` / `Flame` | `#1789a3` / `#fff7e6` / `#ffd27a` | 0.15 / 0 / 0 | 0.08 / 0.5 / 0.3 | 0.22 / 0.45 / 3.8 | 海面 / 浪花 / 火把 |
| `Surfboard*` / `TowerCoral` / `TowerTeal` | 见脚本 | 0–0.1 | 0.3–0.55 | Coat 0.6 | 冲浪板 / 救生塔 |

## 5. 动态部件与运行时驱动

- **`Net`**（hoop.glb 子对象）：`step` 里按入筐事件触发一次「网兜脉冲」（`netKick` 1 → 0，约 0.5s），网格绕筐心做衰减的 Y 轴扭转 + 径向缩放 + 下坠回弹；空心球幅度 ×1.35，擦筐进球 ×0.8。
- **`Wheel`**（env-park.glb 根节点 Empty）：常驻 `rotation.z` 自转（约 0.22 rad/s，正方向朝上），暂停时冻结、切到 park 时随场景显现；`WheelMesh_*` 为其子网格。
- **`target-ring.glb`**：position 跟随内核 `state.spotX / state.spotZ`（y=0.03），旋转缓慢自转；金球（`state.golden`）时把 `TargetRing` / `TargetGlow` 材质 emissive 染为金色（`#ffd04d` / `#fff6c2`）并提速。
- **`ball.glb`**：飞行中按速度向量自转（绕 `(-vz, 0, vx)` 轴角速度 ∝ 速度 / 半径），落地反弹后按水平速度滚动衰减；每次新球在出手点 (spotX, 1.55, spotZ) 重置位置/缩放/旋转。金球时 `BallLeather` 提亮为金橙色并叠加 `#ffb347` 自发光 0.55 + 粒子拖尾。
- **`guide-dot.glb`**：固定 12 个克隆体，随 `previewGuide()` 解析抛物线更新位置与缩放（离手近大远小），玩家拖动瞄准时实时更新；`autoInput('win')` 走的 `suggestShot` 不显示引导（默认）。暂停 / 菜单 / 结算时隐藏。
- **投篮弧线拖尾**：`FxLayer3D.emit` 沿飞行段持续补金色火花粒子（金球加量），篮球本体不加任何贴图。

## 6. 镜头与构图

- 相机：透视 FOV **46°**、俯角 **0.16 rad（≈9.2°）**、注视点固定 `(0, 2.35, -2.2)`，`follow` 机位（`damping: 0`）由 `applyRig(dist)` 摆位：`cam = (0, 2.35 + sin(0.16)·dist, -2.2 + cos(0.16)·dist)`。距离不是写死的：`fitCamera()` 用 `fitProjectionPoints()` 的 17 个投影点（篮板全宽含 ±1.15m 摆幅 + 篮圈 + 高抛弧线顶点区 y=6.55 + 近 / 远出手点与地面光环）做最多 30 次迭代拟合；实测 `docs/shots/hoops/metrics.json`：竖屏 390×844 `fitDistance = 16.78`、横屏 844×390 = 13.94。球在出手点 (spotX 1.1–1.55, z 0.6–2.2) 到篮筐 (hoopX ±1.15, y 3.05, z -6.0) 的整条抛物线都在画面内。
- 构图锚点：地平面 `y=0`，篮筐 `(hoopX, 3.05, -6.0)`，篮板 `z=-6.62`，远距出手点 `z=2.2`、近距 `z=0.6`。屏幕右 = +X，屏幕下 = +Z。
- 多视口：沿用底座 `fitProjectionPoints` / safe-area 机制（由 `adapt:smoke` 23 视口验证）：竖屏 390×844 / 宽屏 844×390 / 平板 820×1180 都必须让整块篮筐 + 当前出手点同时可见而不压 HUD。
- 动态篮筐：`hoop.position.x = state.hoopX`（`hoopXAt`：第 4 球起飞后开始横移 `amp = min(1.15, (shots - 1) * 0.16)`，ω=1.05 rad/s，速度越快拍越宽）；相机沿 X 不跟移（只按视口拟合距离），靠篮筐位置与投影 / 阴影变化制造可读性；出手时篮筐上叠加淡金脉冲环提示位置。

## 7. 灯光 / 氛围（三场景，`COURT_LOOKS`，与 `apps/hoops/src/scene.ts` 实测值对齐）

| 场景 | 背景 / 雾 | 主光（暖） | 轮廓光 | 半球光 | 曝光 | Bloom | 天空（顶 / 地平 / 底 / 日晕） |
| --- | --- | --- | --- | --- | ---: | ---: | --- |
| street 街头 | `#131a2e` / `#1c2748` 0.007 | `#ffd39a` @1.5（-5, 9, 5） | `#5cd0ff` @0.8 | `#93a9e8` / `#1c2238` 0.44 | 1.0 | 0.2 | `#070d24` / `#3a3f86` / `#0a0e1e` / `#ffb060` |
| park 游乐园 | `#2a1e3e` / `#54306a` 0.006 | `#ffd9a8` @1.45（4, 9, 6） | `#ff8ad0` @0.75 | `#ffd0e8` / `#2c1838` 0.46 | 1.02 | 0.22 | `#1a1238` / `#ff8a6a` / `#170f22` / `#ffd27a` |
| beach 海滩 | `#3a2638` / `#8a4a56` 0.0058 | `#ffb570` @1.55（-6, 8, 4） | `#7fd8ff` @0.7 | `#ffe0c0` / `#5a3826` 0.46 | 1.04 | 0.24 | `#2b3a78` / `#ff9d5c` / `#2a1b2c` / `#fff0b0` |

- 天穹由 `createSkyDome` 三段渐变 + 低角度日晕；三场景切换全部 lerp（背景 / 雾 / 主光 / 轮廓光 / 半球光 / 环境强度 / 曝光 / Bloom / 天空 / 环境模型透明度）。
- 过曝治理：主光 ≤ 1.55、半球光 ≤ 0.46、Bloom 阈值 0.9 / 半径 0.32，实拍矩阵 `blownPct = 0%` 为验收底线。

## 8. 音频（19 SFX + 3 BGM，全部 numpy 程序化合成，`assets-src/hoops/audio/synth_audio.py`，self-authored / CC0）

- BGM（随场景切换：street → park → beach，切后台 / 暂停自动暂停）：
  - `bgm-street-neon` 街头霓虹 · 都市夜场律动（108 BPM，4/4，8 小节 = 17.78s 无缝循环）
  - `bgm-park-carnival` 游乐园嘉年华 · 手风琴圆舞曲（132 BPM，3/4，12 小节 = 16.36s 无缝循环）
  - `bgm-beach-sunset` 海滩日落 · 慵懒 Lo-fi 海湾（92 BPM，4/4，8 小节 = 20.87s 无缝循环）
- SFX 语义映射（app 侧 `handleEvent` → 语义 cue → mp3）：
  - UI：`ui.tap / ui.confirm / ui.cancel / ui.toggle / ui.error / ui.countdown / ui.go / ui.win / ui.lose`
  - 玩法：出手 `shoot` → `sfx-game-shoot`；落地 / 拍球 `bounce` → `sfx-game-bounce`；空心 `swish` → `sfx-game-swish`；打板 `backboard` → `sfx-game-backboard`；擦筐 `rim` → `sfx-game-rim`；未进 `miss` → `sfx-game-miss`；连击升级 `combo` → `sfx-game-combo`；金球命中 `golden` → `sfx-game-golden`；时间到 `timeup` → `sfx-game-timeup`；结算喝彩 `level-clear` → `sfx-game-level-clear`。

## 9. UI / 图标 / 启动屏

- 图标母版 `icon-master`（ComfyUI，seed 3311）：落日渐变橙紫天空 + 金框霓虹光环 + 橙色篮球穿过金色篮筐 + 火焰白网 + 金色四角星；派生 512 / 192 / maskable-512 / apple-touch 180。
- 启动屏：`splash-portrait.webp`（1170×2532，seed 3321）与 `splash-landscape.webp`（2532×1170，seed 3322）——三段球场拼接 + 金色光尾篮球飞向篮筐；`sw.js` 预缓存 38 条资产。
- UI 视觉：沿用底座 `--g3d-*` 设计令牌 + hoops 专属 `hp-*` 类（毛玻璃面板 / 大圆角 / 暖金描边 / 安全区适配 / ≥44px 触控目标）。主菜单三张模式卡（经典 60 秒 / 连中挑战 90 秒三命 / 每日挑战 45 秒）带本机最佳与星数；HUD：左上分数 + 连击倍率 / 右上倒计时胶囊 + 场景标签 + 暂停；底部命中率与连中胶囊；暂停 / 设置 / 玩法 / 结算面板沿用 whack3d 的 sheet 体系与 `data-action` 约定。

## 10. 来源与许可（与 `docs/assets-ledger.csv` 一致）

| 类别 | 来源 | 许可 / 门禁 |
| --- | --- | --- |
| 7 个 GLB 模型（ball / guide-dot / target-ring / hoop + 3 场景） | 本项目 `assets-src/hoops/blender/build_assets.py` 程序化建模（Blender 5.3.1） | CC0-1.0（原创） |
| 3 张场景贴图、图标母版与 4 个派生图标、2 张启动屏 | 本地 ComfyUI 0.50.0 + `assets-src/hoops/comfy/workflows/z-image-hoops.json` | 模型 `z_image_turbo_int8_convrot + qwen_3_4b + ae` 全部在 `docs/data/model-licenses.csv` approved（Apache-2.0 等宽松商用，输出无使用限制），`check-compliance` 强制校验 |
| 19 SFX + 3 BGM | 本项目 `assets-src/hoops/audio/synth_audio.py`（numpy + ffmpeg） | CC0-1.0（原创，无 ML 模型） |

> 与用户全局偏好一致：**质量最高前提下可完全免费商用、无使用限制**；禁用任何非商用 / 研究许可模型（FLUX dev、FLUX.2 klein 9B、Qwen-Image-2.1 等）；每次出图都登记 seed / prompt / workflow，由 `npm run compliance` 与 `npm run assets:check` 门禁把关（hoops 38 条全登记）。