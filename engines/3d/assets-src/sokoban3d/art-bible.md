# 旗舰 07 · 立体推箱（sokoban3d）美术圣经 · 0.12.0

## 一句话定位

一款**竖屏优先、三主题 24 关**的 3D 立体推箱：一枚发条木偶机器人「小推」走在 1×1 格子的立体房间里，把所有木箱推到发光的目标垫上——从炉火噼啪的「炉火木屋」推到苔痕石板的「苔石庭院」，再推进极光垂落的「极光冰屋」。**不追求写实，追求「像摆在桌上的精致微缩房间模型（diorama）」**——地板与墙块都是带倒角的厚实积木、木箱有真实板条与铜角、归位的箱子会鎏金发光、三章靠室内光 / 天光 / 极光区分，而不是换一套 UI。

## 视觉三原则

1. **棋盘永远是画面最亮、最清晰的部分**：地板砖比墙块矮、比墙块亮，墙块顶部压深；木箱比地板更暖更饱和；目标垫发暖金微光；「墙 = 深、地 = 中、箱 = 亮、目标 = 发光」四级明度阶梯，一眼读懂可走 / 不可走 / 可推 / 该推去哪。
2. **三章只换材质、灯光与陈设，棋盘与棋子结构不变**：同一枚「小推」、同一只木箱（归位变鎏金宝箱）、同一块目标垫，放在三个主题的房间套件里——木屋（暖木地板 + 灰泥木框墙 + 壁炉书架）、庭院（石板苔径 + 树篱墙 + 喷泉长椅）、冰屋（冰砖地 + 冰砖墙 + 冰晶雪堆 + 极光穹顶）。
3. **金色 / 青色＝好事发生**：箱子归位→金角 + 金色符文发光 + 金色光粒 + 目标垫脉冲；提示箭头与可交互高亮用青金色；得分飘字、星级、通关彩带全部暖金渐变。

## 棋盘与棋子设定

- 棋盘：最大 8×8（`width, height ∈ [5, 10]`），单格 `CELL = 1.0` 世界单位；地板砖 1×1×0.2（顶面在 y=0），墙块 1×1×1.05（底部对齐 y=0）。棋盘外围再留 1.3 单位「房间外沿」放主题陈设，不遮挡棋盘。
- 共享棋子（5 个 Blender GLB）：
  - `hero`「小推」：奶白桦木圆筒身 + 青绿针织帽 + 橘色围巾 + 深色护目镜屏（两只青色发光眼）+ 背后黄铜发条钥匙 + 短手短脚；高约 1.15，脚底在 y=0，正面朝 three.js `+Z`；程序化代码动画（待机浮沉、行走跳步前倾、推箱下压、通关欢呼旋转、失败耷拉）。
  - `crate` 木箱：0.86³，六面松木板 + 12 条边框木条 + 前后 X 交叉撑 + 四角铜包角 + 左右麻绳提手；正面贴 `tex-sokoban3d-wood-crate`。
  - `crate-gold` 归位宝箱：同轮廓深胡桃木 + 金色包角 + 顶面金色发光符文 + 正面青色宝石锁；`emissive` 金 / 青，归位时替代 `crate` 渲染。
  - `goal-pad` 目标垫：直径 0.78、高 0.035 的圆垫，黄铜外环 + 内圈发光暖金盘 + 4 枚星钉；每个目标格一枚。
  - `arrow-tile` 提示箭头：平放的 V 形箭头（指向 three.js `+Z`），青金自发光；提示时浮起在待推箱子或待走格上并脉冲。
- 主题套件（19 个 GLB）：每主题 1 地板砖 + 1 墙块 + 4–5 件陈设，陈设摆在棋盘外沿，按章节与棋盘尺寸确定性摆放。

## 三章色彩脚本（`SOKOBAN_LOOKS`）

| 章节 | 背景 / 雾 | 主光 key | 轮廓补光 rim | 半球光 hemi | 曝光 | Bloom | 环境陈设 |
|---|---|---|---|---|---|---|---|
| 0 炉火木屋 Hearth Cabin（1–8 关） | `#241710` / 雾 `#3a2618`（密度 0.020） | `#ffd7a0` × 2.15（前上方偏暖） | `#ff9648` × 1.05（炉火侧） | 天 `#ffe4c2` 地 `#4a2f1c` × 0.72 | 1.08 | 0.22 | 暖木地板、灰泥木框墙、壁炉（发光炉膛）、书架、扶手椅、立式提灯、编织地毯 |
| 1 苔石庭院 Mossy Courtyard（9–16 关） | `#cfe6d8` / 雾 `#dcefe2`（密度 0.014） | `#fff4d8` × 2.05 | `#8fd0a0` × 0.85 | 天 `#eef9f0` 地 `#4d6b46` × 0.78 | 1.02 | 0.14 | 石板苔径、修剪树篱墙、石喷泉、木长椅、石灯笼、花箱 |
| 2 极光冰屋 Aurora Igloo（17–24 关） | `#081428` / 雾 `#102a4c`（密度 0.018） | `#dcedff` × 2.05（冷白偏青） | `#4be0c8` × 1.25（极光绿青） | 天 `#bfe6ff` 地 `#234068` × 0.74 | 1.05 | 0.28 | 冰砖地板、冰砖雪顶墙、发光冰晶簇、雪堆、冰灯、冰屋穹顶、天幕极光 |

> 视觉门禁：每章棋盘四边与陈设不重叠、hero 与箱子在任何格子上都不得被墙块 / 陈设遮挡（`frameReport` 取景占比 `relW ≥ 0.55` 且四角安全区不压 HUD）。

## 资产清单（全部原创程序化 / 本地宽松许可模型）

- **Blender 5.3 程序化建模**（`assets-src/sokoban3d/blender/build_assets.py`，每个模型独立场景 + 独立进程）：
  - 共享 5：`hero`、`crate`、`crate-gold`、`goal-pad`、`arrow-tile`；
  - 木屋 7：`floor-cabin`、`wall-cabin`、`fireplace`、`bookshelf`、`armchair`、`lantern`、`rug`；
  - 庭院 6：`floor-garden`、`wall-garden`、`fountain`、`bench`、`lantern-post`、`planter`；
  - 冰屋 6：`floor-ice`、`wall-ice`、`ice-crystal`、`snow-pile`、`ice-lantern`、`igloo-dome`；
  - 共 **24 个 GLB**（目标 ≤ 2.6 MB、总三角面 ≤ 60k，单模型 0.4k–5k 面）。
- **ComfyUI 本地出图**（`z_image_turbo_int8_convrot` + `qwen_3_4b` CLIP + `ae` VAE，steps 8 / cfg 1.0，Apache-2.0，见 `docs/15` 与 `docs/data/model-licenses.csv` approved 行）：9 张 512² 无缝材质贴图（`tex-sokoban3d-wood-planks` / `wood-crate` / `cabin-wall` / `stone-hearth` / `stone-cobble` / `hedge-leaf` / `ice-slab` / `ice-block` / `rug-weave`）、应用图标母版 1024²、竖 / 横启动屏各一张（导出 WebP），全部经 `assets-src/sokoban3d/process_comfy.py` 处理。贴图嵌入对应 GLB（`floor-*`、`wall-*`、`crate`、`crate-gold`、`fireplace`、`bookshelf`、`rug`）。
- **程序化音频**（`assets-src/sokoban3d/audio/synth_audio.py`，numpy + ffmpeg libmp3lame）：3 首 BGM（`bgm-cabin` 暖木八音盒 / `bgm-garden` 轻快拨弦 / `bgm-igloo` 冰晶钟琴，44.1kHz 128k，各 24–26s 无缝循环）＋ **20 个 SFX**（step / push / blocked / place / undo / reset / hint / click / confirm / back / pause / countdown / go / levelClear / levelFail / movesWarn / movesOut / dailyDone / chapterShift / newRecord），清单 `audio/sfx-manifest.json`。
- 全量清单见 `apps/sokoban3d/assets.manifest.json` 与 `docs/assets-ledger.csv`（模型 CC0-1.0 / Blender；贴图·图标·启动屏 Apache-2.0 输出无限制 / ComfyUI；音频 CC0-1.0 / 程序化合成）。

## 镜头与界面

- 竖屏 3/4 俯拍（`TopDownCam`：`fov 30 / elevation 56°`），相机按棋盘包围盒（含四周 1.25 单位陈设外沿）自动求最小距离；窄屏（aspect < 0.78）后退适配，宽屏横屏 `elevation 48°`；主菜单自动演示在背后运行（当前关棋盘 + hero 自动推箱），菜单态相机稍远露出房间外沿陈设与天幕。
- 棕金木屋主题（`style.css` 末尾覆写 `--sb-*` 变量）：主按钮琥珀金渐变、次按钮胡桃木玻璃、结算头暖金渐变、HUD 圆角玻璃胶囊；底部 Dock「撤销 / 提示 / 重置 / 全屏」四按钮 ≥ 48px，设置面板画质四档 / 语言 / 触感 / 静音 / 全屏开关全部 ≥ 44px，面板卡片按 `100dvh` 限高内部滚动。
- 矮横屏（`orientation: landscape` 且 `max-height: 520px`）：主菜单三张模式卡横排、章节关卡表分三列并排、结算面板双栏 grid。
- 图标：Q 版发条木偶「小推」把一只鎏金木箱推上发光目标垫的暖光微缩房间特写，圆润 3D 渲染、无文字。

## 玩法规格（`@games3d/kernel-sokoban3d`）

- 24 关（三章各 8 关）+ 每日一关（`dailyKeyFor(today)`，本地时区 `YYYY-MM-DD` 确定性生成，30 天全量预验证可解）+ 限步挑战（预算 `budgetFor(par, extraSlack)`）。
- **每一关都带 BFS 可解性证明**（`proof.method = 'bfs-moves'` 精确最少步数，或 `'bfs-push-canonical'` 推动次数规范 BFS）；关卡生成器逆向拉动 + 非目标死角过滤，24 关 `par 5–39`、`pushes 2–13`，三章 par 均值 12.8 / 21.4 / 28.9。
- 撤销栈无限步（通关后不可撤销、失败后撤销回 playing）；提示 `hintSokoban` 返回一条最短解方向序列（先推动规范 BFS 后步数 BFS）；死局检测 `isDeadlocked`（非目标墙角、贴墙且该行列无目标）。
- 评级：`moves ≤ par` → 3★；`moves ≤ par + max(2, ceil(par*0.3))` → 2★；否则 1★；限步挑战达成 2★。得分 `300 + round(700 * par / max(par, moves))`。
- 操作：点地板寻路（`walkPath` 最短可行走路径，自动逐格移动）、点箱子推动（自动走到推位再推）、滑动 / 方向键 / 屏幕 D-pad、键盘方向键 / Z 撤销 / R 重置 / H 提示 / Esc 暂停；Dock 4 按钮常驻。
- 存档（`localStorage`）：每关最佳步数 / 星级 / 最高分、解锁进度（章内顺序解锁，前一章通关解锁下一章）、每日一关打卡记录与连续天数 streak、设置（画质 / 语言 / 触感 / 静音 / 音量）。

## 验收基准（0.12.0 待实测回填）

- 无头 Edge 390×844@2 `smoke:sokoban3d`、PWA 离线 `smoke:sokoban3d:pwa`、`adapt:sokoban3d` 23 视口 + 3D 探针 + AppFeel 2.0 + 真按钮 e2e、`shots:sokoban3d` 4 张截图矩阵、`package:sokoban3d` 预算门禁与单文件 HTML，全部实测后回填本表与 `docs/shots/sokoban3d/WALKTHROUGH.md`。