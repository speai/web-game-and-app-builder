# 旗舰 08 · 小岛沙盘（diorama / Tiny Isle 3D）美术圣经 · 0.13.0

## 一句话定位

一款**竖屏优先、可自由造景的 3D 微缩小岛沙盘**：一座漂浮在深蓝海面上的方形浮岛（7×7 / 9×9 / 11×11 三档），玩家从 24 件原创微缩摆件（8 建筑 / 8 植被 / 8 装饰）里挑选取、旋转、落格，把 12 个造景主题逐一「点亮」；天气（晴 / 雨 / 雪 / 雾）与 24 小时昼夜由玩家亲手拨动，还能一键进拍照模式把整座岛收进一张带水印与日期的明信片。**不追求写实，追求「摆在深蓝丝绒展台上的手作微缩模型」**——厚实倒角的木底座、像糖果一样干净的草地与水面砖、圆润到想捏一下的建筑与树。

## 视觉三原则

1. **深底高对比，小岛永远是画面唯一的亮色主体**：背景 / 雾 / 天穹一律压在深海蓝（日间 bg `#0e4f7e`、雾 `#2d7fa8`、天顶 `#0a3f86` → 地平 `#2a8fc2` → 天底 `#0d4a72`），岛体、摆件和它们的暖窗光、珊瑚橙 UI 才跳得出来；绝不允许雾或环境光把画面洗成灰白。
2. **ACES + sRGB 的正确管线，再用「深底 + 阈值泛光」造旗舰感**：ultra 档走 `OutputPass`（ACES Filmic + sRGB 编码），主光 `#fff0cc × 2.6`、轮廓补光 `#7fd0ee × 0.8`、半球光 `#9fd0f4 / #3d6a48 × 0.56`、环境光 0.44、曝光 0.96、Bloom 0.13，泛光阈值 `1.45 − night×0.5 − 天气惩罚`（下限 0.85）——只有暖窗灯、灯塔、星星这类高光才起晕，不发灰、不糊。
3. **天气与昼夜是同一套灯光脚本的连续曲线**：`LOOK_FRAMES` 9 帧（0 / 4.6 / 6.8 / 9.5 / 13 / 16.8 / 18.6 / 20.5 / 24 时）线性插值出 `computeLook(timeOfDay, weather)`；入夜主光降到 0.72、环境光 0.14、曝光 0.92，同时 `lightsOn → 1` 点亮暖窗 / 路灯 / 灯塔；雨、雪、雾各自叠加粒子（雨丝 / 雪花 / 雾团 101–368 点）与带下限的雾密度（`rain ×2.4`、`snow ×1.9`、`fog ×4.6`），保证坏天气也有层次而不是一锅粥。

## 岛体与 24 件摆件设定

- 岛体：`base-island` 木质展示底座（按 `(size+0.9)²` 拉伸）+ 6 种地形砖 `tile-grass / tile-sand / tile-water / tile-rock / tile-path`（1×1×0.46，土体 + 草/沙/水/岩/径顶面，全部从 `assets-src/diorama/blender/*.blend` 程序化生成）；地形在开局按种子与主题确定性铺出草地、浅滩、环岛水系与小路。
- **建筑 8**：`house-cottage` 奶油小屋、`house-cabin` 尖顶木屋、`windmill` 风车（叶片可转）、`lighthouse` 灯塔（夜间发光）、`tower-stone` 石塔、`chapel` 小教堂、`cafe` 咖啡屋、`barn` 谷仓。
- **植被 8**：`tree-pine` 松树、`tree-oak` 橡树、`tree-sakura` 樱花树、`tree-palm` 棕榈、`tree-birch` 白桦、`bush` 灌木丛、`flowers` 花丛、`reeds` 芦苇。
- **装饰 8**：`dock` 栈桥、`boat` 小帆船、`rock-s` 礁石、`rock-l` 巨石、`fence` 栅栏、`bench` 长椅、`lamp` 路灯（夜间发光）、`well` 水井。
- 每个摆件一件一个 GLB（30 个模型共 43,948 三角面 / 4.08 MB，单件 216–3,704 面），材质以少量 canonical 材质合并批渲染；落位吸附网格、支持旋转 90°、撤销 / 重做栈各 64 步，摆件数上限按沙盘尺寸 7×7 / 9×9 / 11×11 分别为 24 / 36 / 48 件。

## 12 个造景主题（`DIORAMA_THEMES`）

海风小镇、樱花村落、松林营地、石塔传说、田园农庄、海湾码头、圣堂钟声、灯影栈道、秘境花园、风车牧场、星夜小岛、湖心村落——每个主题 3–4 条目标（指定物品计数 `kind:'item'` 或类别计数 `kind:'category'`），达成全部目标即「主题点亮」并写入本地进度；每日主题按日期键取当天的主题与目标，完成后记连胜与最高分。

## 评分与评级（`score.ts`）

基础分来自摆件本身价值 + 类别多样性 + 主题目标加成 + 协同组合（水边放栈桥 / 帆船、树下放长椅 / 花丛、路口放路灯等），再按完成度与整洁度折算 1–3 星与称号（如「温馨小岛」「精致沙盘」「传世微缩」）；每日主题全部达成时额外结算「主题达成」飘字与打卡。

## 资产清单（全部原创程序化 / 本地宽松许可模型）

- **Blender 5.3 程序化建模**（`assets-src/diorama/blender/build_assets.py`，每个模型独立场景 + 独立进程）：地形 6 + 建筑 8 + 植被 8 + 装饰 8 = **30 个 GLB**；`build-stats.json` 记录 43,948 三角面；贴图嵌入对应 GLB（草地 / 沙 / 水 / 岩 / 路径 / 灰泥墙 / 屋顶 / 木 / 石共 9 张）。
- **ComfyUI 本地出图**（`z_image_turbo_int8_convrot.safetensors` + `qwen_3_4b.safetensors` CLIP + `ae.safetensors` VAE，Apache-2.0、输出无使用限制，见 `docs/15` 与 `docs/data/model-licenses.csv` approved 行）：9 张 512² 无缝材质贴图（`tex-diorama-{grass,sand,water,rock,path,plaster,roof,wood,stone}`）、4 个图标（`icon-512 / icon-192 / icon-maskable-512 / apple-touch-icon`）、竖 / 横启动屏各一张（导出 WebP），经 `assets-src/diorama/process_comfy.py` 处理。
- **程序化音频**（`assets-src/diorama/audio/synth_audio.py`，numpy + ffmpeg libmp3lame）：3 首 BGM（`bgm-isle` 岛屿日间 / `bgm-dusk` 暮色 / `bgm-daily` 每日挑战，44.1kHz 128k）＋ **16 个 SFX**（`place / remove / rotate / click / back / confirm / invalid / weather / time / photo / undo / redo / star / themeDone / share / reset`），共 1.34 MB，清单 `audio/sfx-manifest.json`。
- 全量清单见 `apps/diorama/assets.manifest.json`（64 条，7.04 MB）与 `docs/assets-ledger.csv`（+64 行：模型 CC0-1.0 / Blender；贴图·图标·启动屏 Apache-2.0 输出无限制 / ComfyUI；音频 CC0-1.0 / 程序化合成）。

## 镜头与界面

- 相机：默认等距俯视（方位 `az 0.62`、仰角 `el 0.66 rad ≈ 38°`）+ 拖拽环绕（方位自由、仰角限 0.16–1.24 rad ≈ 9°–71°）、滚轮 / 双指缩放（相对适配距离 0.62–1.50 倍）；`computeFitDist` 在 4–160 距离内二分，把岛体 8 角 + 最高点的投影包围盒严丝合缝装进「安全取景框」（HUD 与安全区之后的可视区，四边内缩 4px），主菜单、游玩、拍照三态分别计算；横屏矮视口同样 `vfit=ok`。
- 界面：深海蓝底 + 奶油纸卡（主操作珊瑚橙 `#ff8a5c` / 辅助青绿 `#1fb8a6`），全部圆角卡片与 44px 级触控目标。主菜单三卡（自由沙盘 / 每日主题 / 主题挑战）+ 尺寸选择；游玩 HUD 顶栏（暂停 / 标题 / 评分三星）+ 天空条（晴雨雪雾四键 + 24h 时间滑杆 + 自动拨时）+ 底部托盘（撤销 / 重做 / 拍照 / 分享 / 全屏 + 建筑·植被·装饰 3 分类 + 8 格摆件）；横屏矮视口（≤540 高）菜单改「顶栏一行 + 底部两列卡片带」、HUD 顶栏与天空条并排、托盘压成「工具+分类同排，8 列摆件」；≤639 宽极窄横屏再收掉标题、天气键 36px；320 宽直屏每日 / 主题卡纵向堆叠。
- 拍照模式：HUD 全隐，四角取景框 + 移轴（TiltShift band 0.1 / strength 1.35）+ 快门，合成明信片按截图自身纵横比铺满（竖屏竖片、横屏横片）＋底部渐晕 + `TINY ISLE 3D · v0.13.0` 水印 + 日期，支持保存 / 继续拍。
- 白标：`brand.name / subtitle / tagline`、`icons`、主题色变量全部来自 `game-config.js` 注入；`diagram` 不写死任何品牌文案。
- 可访问性 / App 手感：`prefers-reduced-motion` 下关闭动画与自动时间、`aria-live` 播报（放入 / 主题达成 / 明信片生成）、触觉日志降级、`user-select:none`、禁双指缩放 / 右键、全屏 API、切后台自动暂停、AppFeel 2.0（安装到主屏 / 更新提示 / 原生壳 Capacitor 生命周期）。