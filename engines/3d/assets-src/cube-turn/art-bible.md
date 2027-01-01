# 旗舰 09 · 方块转面（cube-turn / Cube Turn 3D）美术圣经 · 0.15.0

## 一句话定位

一款**一颗 3×3 三阶魔方摆在专属展台上的 3D 转面解谜**：金 / 木 / 水晶三套整台质感（展台、角饰、灯光、BGM 全部随主题切换），限时复原 / 步数挑战 / 每日打乱三种模式。**不追求花哨特效，追求「博物馆展柜里那颗会呼吸的魔方」**——厚倒角圆润方块、54 张带磨砂斜纹的彩色贴纸、展台上的金属/胡桃木/冰晶细节，以及层旋转时整层 9 块一起滑过的顺滑动画。

## 视觉三原则

1. **深蓝紫星幕 + 单束展台追光，魔方永远是唯一主体**：背景 / 雾 / 天穹压在深靛紫（`#141230` → 主题雾 `#1d1a44`），三主题各自一盏主光：金 `#ffe2a8 × 2.5`、木 `#ffd9a0 × 2.4`、水晶 `#bfe8ff × 2.6`；轮廓补光与半球光随主题偏色，Bloom 只让高光、光环、宝珠起晕。
2. **ACES Filmic 管线 + PBR 材质三件套**：ultra 档 `OutputPass`（ACES + sRGB），`RoomEnvironment` IBL，方块主体用 `MeshStandardMaterial`（金：金属 0.92 粗糙 0.24；木：粗糙 0.55 + 清漆感；水晶：粗糙 0.12 + 轻微发光），贴纸用 `MeshStandardMaterial`（贴图 `tex-cube-sticker.jpg` 乘六色，粗糙 0.42，轻微自发光保证暗面可读）。
3. **每个动作都有物理反馈**：转层动画 170ms（easeOutCubic，整层 9 块 + 面贴纸绕轴转 90°）、贴纸选中放大 1.06 + 发光、转错/非法（打乱阶段）轻微阻尼回弹、面复原时该面贴纸脉冲一次、复原时整颗魔方「加冕」：跳跃 + 环光 + 彩带粒子 + 王冠/水晶簇高亮。

## 三主题（`CUBE_THEMES`）

| 主题 | id | 展台 / 角饰 | 方块主体 | 贴纸 | 灯光主色 | BGM |
|---|---|---|---|---|---|---|
| 金 | `gold` | `plinth-gold` + `crown` | 亮金金属 `#f2c35c` metallic 0.92 / rough 0.24 | 六色 + 拉丝斜纹 | `#ffe2a8` | `bgm-gold`（Garden 104 BPM） |
| 木 | `wood` | `plinth-wood` + `sprout` | 暖胡桃木 `#c58a52` rough 0.52 | 六色 + 斜纹 | `#ffd9a0` | `bgm-wood`（Night 86 BPM） |
| 水晶 | `crystal` | `plinth-crystal` + `crystal-a` + `crystal-b` | 冰蓝水晶 `#9fd4ff` rough 0.12，emissive `#2f6fa8` | 六色 + 斜纹 | `#bfe8ff` | `bgm-crystal`（Cloud 90 BPM） |

六贴纸色（固定，不随主题变）：U 白 `#f4f1e8`、D 黄 `#ffd23a`、F 绿 `#2fc06a`、B 蓝 `#2f7bf0`、R 红 `#e8403a`、L 橙 `#ff8a2a`。

## 三模式与评分（`packages/kernel-cube-turn`）

- **限时复原（timed）**：90s 内复原，打乱深度 12。
- **步数挑战（moves）**：28 步预算内复原，打乱深度 12。
- **每日打乱（daily）**：按本地日期键 `YYYYMMDD` 经 FNV-1a 派生种子，120s、打乱深度 14；同一日期所有人同一题面。
- 打乱序列不连续同面；打乱回合不计步不计时，`phase: scrambling → playing → solved | failed`。用户每一步维护一条求解 `plan`（沿路径自动缩短、乱走则前置逆步），提示 `hintCubeTurn` 必为最短路径下一步，保证沿提示走必在 `≤ 2 + depth` 步内复原。
- 评分：`moves` 模式 3★ `moves ≤ depth+6`、2★ `≤ depth+12`；`timed / daily` 按剩余时间比 ≥0.5 → 3★、≥0.2 → 2★。得分 = 1000 + 剩余步数/时间加成 + 星级奖励。

## 资产清单（全部原创程序化 / 本地宽松许可模型）

- **Blender 5.3 程序化建模**（`assets-src/cube-turn/blender/build_assets.py`，每个模型独立进程）：**10 个 GLB** —— 核心 2（`cubie`、`sticker`）+ 展台 3（`plinth-gold`、`plinth-wood`、`plinth-crystal`）+ 装饰 4（`crown`、`sprout`、`crystal-a`、`crystal-b`）+ 特效 1（`ring`）；共 12,736 三角面 / 0.83 MB。展台嵌入对应主题贴图。
- **ComfyUI 本地出图**（`z_image_turbo_int8_convrot.safetensors` + `qwen_3_4b.safetensors` + `ae.safetensors`，Apache-2.0、输出无使用限制，见 `docs/data/model-licenses.csv` approved 行）：4 张 512² 无缝贴图（`tex-cube-{gold,wood,crystal,sticker}.jpg`）、4 个图标（`icon-512 / icon-192 / icon-maskable-512 / apple-touch-icon`）、竖 / 横启动屏各一张（WebP 1170×2532 / 2532×1170），经 `assets-src/cube-turn/process_comfy.py` 处理。
- **程序化音频**（`assets-src/cube-turn/audio/synth_audio.py`，numpy + ffmpeg libmp3lame 128k）：3 首 BGM（`bgm-gold / bgm-wood / bgm-crystal`）＋ **21 个 SFX**（与 `@games3d/audio` 的 `AudioCue` 全集一一对应：`click / confirm / back / pause / invalid / countdown / go / levelClear / levelFail / newRecord / match / matchBig / swap / select / shuffle / hint / specialLine / specialRainbow / specialBomb / worldShift / timeout`），共 1.48 MB，清单 `assets-src/cube-turn/audio/sfx-manifest.json`。
- 全量清单见 `apps/cube-turn/assets.manifest.json`（44 条，3.19 MB）与 `docs/assets-ledger.csv`（+44 行）。

## 场景、镜头与界面

- 场景：`plinth-*`（台面高 0.54）+ 主题角饰 + `cubeRoot`（中心 y = 2.06，魔方半边长 1.5 + 0.06 间隙）；26 个 `cubie`（跳过中心块），每个 cubie 的 1–3 个外露面上挂 `sticker`（共 54 张）。由 kernel 的 `cubies[].pos / rot` 直接驱动每个 cubie 与贴纸的位置与朝向，贴纸位置 = cubie 中心 + `rot·homeNormal × 0.471`，朝向 = 将 +Z 旋到 `rot·homeNormal`。
- 转层动画：`animateMove(move, before, after)` —— 取该层 9 个 cubie 的当前矩阵，挂到临时 `pivot` 绕轴旋转 ±90°（170ms），完成后把 `after` 矩阵写回并归零 pivot。
- 镜头（OrbitCam）：默认方位 `az 0.66`、仰角 `el 0.52 rad ≈ 30°`，拖拽旋转（方位自由、仰角限 0.14–1.22 rad）、滚轮 / 双指缩放相对适配距离 0.66–1.45 倍；`fitView` 把含展台的包围球二分装进「安全取景框」（HUD 与安全区之后的可视区）。
- 界面：深靛蓝底 + 玻璃拟态暗卡（主题强调色金 `#f2c35c` / 木 `#d99252` / 水晶 `#7fd0ff`），圆角卡片 + 44px 级触控目标。主菜单：标题 + 三模式卡（限时复原 / 步数挑战 / 每日打乱）+ 三主题切换；游玩 HUD：顶栏（暂停 / 模式与计时或步数 / 提示）+ 底部转层 Dock（六面按钮 U D L R F B + 顺/逆时针切换 ↻/↺ + 全屏）；结算面板（星级 / 分数 / 用时与步数 / 称号 / 再来一局 / 换模式）。
- 白标：`brand.name / subtitle / tagline`、`icons`、主题强调色全部来自 `game-config.js` 注入；不写死品牌文案。
- 可访问性 / App 手感：`prefers-reduced-motion` 下缩短动画、`aria-live` 播报（打乱完成 / 开局 / 复原 / 超时 / 步数耗尽）、触觉日志降级、`user-select:none`、禁双指缩放 / 右键、全屏 API、切后台自动暂停、AppFeel 2.0（安装到主屏 / 更新提示 / 原生壳 Capacitor 生命周期）。

## 未验证 / 已知取舍

- 真机触感与真机 GPU 帧率未测（本环境仅无头 Edge 软件渲染）；音频主观听感仅由波形 / 时长 / RMS 门禁校验。
- 仅支持 3×3 魔方；4×4 / 2×2 留给后续版本。
- 求解提示为「沿当前 plan 的下一步」，不是每帧重算最短解；足够教学与兜底。