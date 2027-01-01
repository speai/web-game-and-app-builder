# 旗舰 06 · 宝石三消（match3-3d）美术圣经 · 0.11.0

## 一句话定位

一款**竖屏优先、三章 24 关**的 3D 立体三消：7×7 甜品托盘上码着 49 颗带金环镶边的切面宝石，从粉奶油色的「糖果庭院」消到冰蓝通透的「冰霜工坊」，再落进靛紫灯串的「星夜甜品台」。**不追求写实，追求「像摆在一张会发光的甜品台上的珠宝盒」**——宝石每颗都有独立切面与高光、托盘带软绒布面与烫金边、三章靠天光 / 雾色 / 灯串区分，而不是换一套 UI。

## 视觉三原则

1. **颜色 × 形状双编码，色弱也能一眼认**：红＝圆瓣红宝石、橙＝方糖、黄＝三角切面、绿＝六边形祖母绿、蓝＝五边形蓝晶、紫＝圆紫晶；每种形状都套一圈金色镶边，宝石与浅色托盘永远分得开。
2. **三章只换光、雾与背景陈设，棋盘结构不变**：同一只 7×7 托盘，糖果庭院＝粉奶油＋暖阳；冰霜工坊＝冰蓝＋冷白高光；星夜甜品台＝深靛夜空＋暖金背光。宝石在第三章仍保持同一套切面与金边，是最亮的主体。
3. **圆润倒角 + 金色＝得分与目标**：宝石全部切面倒角、无尖锐直角；分数飘字、连锁提示、目标进度条、星级都用暖金 / 粉金渐变，形成「金色＝好事发生」的视觉语言。

## 棋盘与宝石设定

- 棋盘：7×7（`MATCH3_SIZE = 7`、49 格），单格 `CELL = 1.2` 世界单位；每格底下一块浅色方格垫，托盘四周烫金边框 + 奶油 / 冰蓝 / 夜紫主题底色；四角各有一颗棒棒糖 / 冰晶 / 金星装饰（随章节主题）。
- 宝石：6 种基础色（红 / 橙 / 黄 / 绿 / 蓝 / 紫）＋ 1 种彩虹特殊宝石 `gem-rainbow` ＋ 1 种金环装饰件 `gem-ring`，共 8 个 Blender GLB，单颗 276–592 三角面；材质为「宝石本体 + 内芯发光 + 金边」三材质槽。
- 特殊宝石（`GemSpecial = none | row | col | bomb | rainbow`）：四连 → 直线火箭（清整行 / 整列）；L / T 形 → 炸弹（清周围 3×3）；五连 → 彩虹（与任意普通宝石交换即清空全盘该色）。
- 动效：选中抬升 + 金环脉冲；交换缓动；消除弹出 + 缩放 + 32×32 径向衰减光点贴图做的柔圆星屑；新宝石自上方落入；连锁飘字（`{n} 连锁!`）与得分飘字（`+240` 等）用 DOM 投影贴到棋盘上方。

## 三章色彩脚本（`MATCH3_LOOKS`）

| 章节 | 背景 / 雾 | 主光 key | 轮廓补光 rim | 曝光 | Bloom | 环境氛围 |
|---|---|---|---|---|---|---|
| 0 糖果庭院 Candy Courtyard（1–8 关） | `#ffd9e8` / 雾 `#ffe9f3`（密度 0.0022） | `#fff2de` × 1.40 | `#ff9ec6` × 0.75 | 1.00 | 0.07 | 粉奶油天空、棒棒糖 / 马卡龙 / 奶油蛋糕陈设，清亮通透 |
| 1 冰霜工坊 Frost Workshop（9–16 关） | `#cfeaff` / 雾 `#e8f5ff`（密度 0.0020） | `#f4faff` × 1.38 | `#7fd8ff` × 0.80 | 0.98 | 0.09 | 冰蓝通透、冰晶柱与霜白糖果装饰，冷白高光 |
| 2 星夜甜品台 Starlit Dessert Bar（17–24 关） | `#150f36` / 雾 `#231a58`（密度 0.0022） | `#e4dcff` × 1.30 | `#ffb85e` × 0.90 | 1.02 | 0.20 | 深靛夜空、暖金灯泡串与紫蘑菇装饰，金边宝石在暗底上微辉 |

> **0.11.0 实测坑（粒子量纲）**：`FxLayer3D.emit({ size })` 的 `size` 是**世界单位**且全池共享最后一次写入；消除特效曾写 `size: 14` 导致蓝 / 黄巨型方块盖满屏幕。修复为 `big ? 1.45 : 1.15` 并给 `points.material.map` 换成 32×32 径向衰减 `DataTexture`（线性过滤），硬边方块变成柔和圆形星屑。

## 资产清单（全部原创程序化 / 本地宽松许可模型）

- **Blender 5.3 程序化建模**（`assets-src/match3-3d/blender/build_assets.py`，每个模型独立场景 + 独立进程）：`gem-{red,orange,yellow,green,blue,purple,rainbow,ring}.glb` 8 个、`tray-{candy,ice,night}.glb` 3 个（每个 ~486 KB）、`jar.glb`、`env-{candy,ice,night}.glb` 3 个（远景陈设），共 **15 个 GLB、45,780 三角面、2.16 MB**（托盘 6.6–7.5k 面、远景 3.9–10.1k 面、jar 1.5k 面），`.blend` 源文件与 `build-stats.json` 一并入库。
- **ComfyUI 本地出图**（`z_image_turbo_int8_convrot` + `qwen_3_4b` CLIP + `ae` VAE，steps 8 / cfg 1.0，Apache-2.0，见 `docs/15` 与 `docs/data/model-licenses.csv`）：3 张三章贴图 512²（candy 48 KB / ice 70 KB / night 64 KB）、应用图标母版 1024²、竖 / 横启动屏各一张（导出 WebP），全部经 `assets-src/match3-3d/process_comfy.py` 处理。
- **程序化音频**（`assets-src/match3-3d/audio/synth_audio.py`，numpy + ffmpeg libmp3lame）：3 首 BGM（`bgm-candy` 24s·112bpm / `bgm-ice` 26s·84bpm / `bgm-night` 24s·114bpm，44.1kHz 128k，合计约 1.19 MB）＋ **21 个 SFX**（select / swap / invalid / match / matchBig / specialLine / specialBomb / specialRainbow / shuffle / hint / click / confirm / back / countdown / go / levelClear / levelFail / timeout / pause / newRecord / worldShift），清单 `audio/sfx-manifest.json`（音频合计 1,514,034 B）。
- 全量清单见 `apps/match3-3d/assets.manifest.json`（**48 条、4.49 MB**：model 15 / texture 3 / splash 2 / icon 4 / bgm 3 / sfx 21）与 `docs/assets-ledger.csv`。

## 镜头与界面

- 竖屏高机位俯拍（`fov 30 / elevation 60° / dist 50.5`），窄屏（aspect < 0.78）自动回退到「俯拍 + 后退」取景；宽屏横屏 `fov 31 / elevation 50° / dist 27`；主菜单自动演示在背后运行，菜单态 `elevation 56° / dist 50.8°` 露出整只棋盘与远景。
- `frameReport()` 的 `big` 判定按窄屏 / 宽屏分流：`narrow ? relW >= 0.8 : relH >= 0.55 || relW >= 0.72`，修复平板竖屏（744–1024 宽）棋盘台占比偏小导致的 `vfit=fail`。
- 粉金主题（`style.css` 末尾覆写）：主按钮粉紫渐变、次按钮暖粉、结算头粉桃渐变、HUD 圆角玻璃胶囊；底部工具条「提示 / 重新开始 / 全屏」三大按钮 ≥44px，设置面板的画质四档 / 语言 / 触感 / 静音 / 全屏开关全部 ≥44px，面板卡片按 `100dvh` 限高、内容区内部滚动（320×568 也能触达「完成」）。
- 矮横屏（`orientation: landscape` 且 `max-height: 520px`）：主菜单三张模式卡横排、三章并排各 4×2 大格（24 关一屏放下）；结算面板双栏 grid（`"head rating" "stats stats" "actions actions"`），操作按钮横排。
- 图标 / 模式卡图形延续粉金配色：关卡模式（3 章 24 关）、限时挑战（90 秒）、无尽升阶（25 步起、达标加步）三张大卡，关卡表按三章分色展示星级与最佳分。

## 玩法规格（`@games3d/kernel-match3-3d`）

- 7×7 棋盘、6 色宝石、24 关（三章各 8 关）；每关有步数上限与分数目标，星级按达标分档，最佳分与星级落 `localStorage`。
- 三模式：**关卡模式**（3 章 24 关，达标过关）、**限时挑战**（90 秒不限步数冲高分）、**无尽升阶**（25 步起，每 1800 分升一阶并 +8 步）。
- 60Hz 确定性内核：种子洗牌保证无初始三连且必有可行步；`findHint` 提示；无解自动洗牌（`ensurePlayable`）；`base 60 分 / 连锁上限 24 层`。
- 操作：点选一颗宝石再点相邻宝石交换（或直接滑向相邻格）；无效交换自动弹回；提示 / 重新开始 / 全屏常驻底部工具条。

## 验收基准（0.11.0 实测）

- 无头 Edge 390×844@2 `smoke:match3-3d` **19/19 PASS**：loadMs≈460–576ms，ultra draw calls≈50–54、三角面≈3.4–3.7 万，high 52 / smooth 36（后处理关）；真实点击模式卡 → 倒计时 → 提示交换得分 → 托管通关（1560 分、3 星）→ 下一关 / 暂停 / 重开 / 回菜单；限时、无尽、三章主题、三档画质全过。
- PWA 离线 `smoke:match3-3d:pwa` **11/11 PASS**（缓存 55 条，断网重载 274–289ms，离线托管通关 1800 分）。
- `adapt:match3-3d` **23/23 PASS**：23 视口矩阵（菜单 + 游玩 0 项 flag）、3 档刘海安全区、4 项 3D 探针（取景 / 画质三档 / WebGL 上下文丢失恢复 / 首帧 ≤3s）、14 项 AppFeel 2.0、真实按钮 e2e（score=720）。
- 预算 **13/13 PASS**：资产 4.49 MB（soft 10）/ PWA zip 3.32 MB（soft 13）/ 单文件 7.39 MB（soft 15）/ draw calls 峰值 53 / 三角面峰值 36,590 / 显存估算 75 MB / 加载 460–576ms。