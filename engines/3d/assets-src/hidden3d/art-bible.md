# 找物房间（Hidden3D / Find It 3D）· 美术圣经 · 0.27.0

> 旗舰 19 · F5 第五波第 3 款 · 找物解谜（hidden-object）品类首作
> 目标：移动端全屏即原生 App 的旗舰级「3D 微缩房间寻物」：每个场景是一间可从菜单旋转欣赏、开局后可点击搜寻的立体房间，暖光/冷光对比、ComfyUI 手绘壁画与 PBR 墙面、39 件 Blender 原创道具，画质第一优先。

## 1. 视觉定位

- **一句话**：把经典「找物」搬到一间真 3D 小屋里 —— 清单上的物品不是贴图，而是摆在架子、地毯、箱子上的独立模型，点中时金色标记 + 飘分 + 连击。
- **视角**：Stage3D 透视相机，菜单缓速环绕展示房间（可看到三面墙 + 地板 + 天花板），开局切到固定 3/4 正面俯视（相机 z≈24、y≈12），放大镜模式推进近景。竖屏以房间中央+底部清单为视觉重心，横屏把提示/放大镜按钮移到右侧拇指区。
- **三场景 LOOKS**：

| 场景 | 主色 | 补色 | 主光 | 氛围 | 地标 |
| --- | --- | --- | --- | --- | --- |
| 魔法阁楼 `attic` | 月光蓝 `#6fa8ff` | 烛金 `#ffb84a` | 圆窗冷月光 + 烛台暖点光 | 深夜魔法书房，神秘安静 | 圆窗满月壁画 + 壁炉 + 书架 + 猫头鹰 |
| 玩具店 `toys` | 暖金 `#ffc857` | 珊瑚红 `#ff6b6b` | 橱窗暖阳 + 串灯 | 童趣明亮、色彩跳跃 | 橱窗玩具架 + 条纹遮阳篷 + 积木堆 |
| 海底舱 `sub` | 青蓝 `#4fd6e8` | 黄铜金 `#e8b04a` | 舷窗水下青蓝 + 舱顶灯 | 深海观察舱，静謐通透 | 黄铜舷窗 + 鱼群 + 仪表台 |

## 2. 建模资产（Blender 5.3 · 39 个 GLB · 4.53 MB · 128,266 三角面 · CC0-1.0）

| 分组 | 资产 | 用途 / 位置 |
| --- | --- | --- |
| 房间壳（3） | `attic-shell` / `toys-shell` / `sub-shell` | 三场景房间结构（墙体、地板、天花、门窗），独立于道具承载贴图与灯光 |
| 阁楼目标物（10） | `spellbook` `potion` `owl` `candle` `key` `pocket-watch` `mushroom` `teapot` `wand` `crystal-ball` | 魔法阁楼清单物品（限时 7 件 / 悠闲 10 件） |
| 玩具店目标物（10） | `teddy` `robot` `rocket` `train` `top` `blocks` `drum` `kite` `ball` `dino` | 玩具店清单物品 |
| 海底舱目标物（10） | `seahorse` `starfish` `shell` `pearl` `compass` `message-bottle` `dive-helmet` `octopus` `chest` `anchor` | 海底舱清单物品 |
| 布景家具（6） | `rug` `cushion` `shelf` `floor-lamp` `crate` `bubble-lamp` | 三场景共用/场景化布景，不打入清单但构成房间层次与遮挡 |

坐标约定：three (x 右, y 上, z 前/后)，Blender (x, -z, y)；底面 y=0；正面朝 three -Z。每个 `.blend` 与 `.glb` 同名，附 `.stats.json`（面数/尺寸）。

## 3. ComfyUI 贴图与图像（12 张 · Z-Image Turbo 系列 · Apache-2.0 类宽松许可，输出可免费商用无使用限制）

模型：Z-Image Turbo 系列（`z_image_turbo_int8_convrot.safetensors` + `qwen_3_4b.safetensors` + `ae.safetensors`），均在 `docs/data/model-licenses.csv` 已批准；**禁用** FLUX dev / FLUX.2 klein 9B / Qwen-Image-2.1。jobs 与种子见 `assets-src/hidden3d/comfy/jobs`，发布处理脚本 `assets-src/hidden3d/process_comfy.py`。

| 类型 | 数量 | 发布文件 | 用途 |
| --- | --- | --- | --- |
| 场景壁画 | 3 | `tex-hidden-{attic,toys,sub}-mural.jpg`（1024×512 级） | 房间远墙主视觉 / 菜单背景壁画 |
| 墙面 PBR | 3 + 3 | `tex-hidden-{scene}-wall.jpg` + `-wall-normal.jpg` | 墙体基色 + 派生法线贴图 |
| 地板 PBR | 3 | `tex-hidden-{scene}-floor.jpg` | 地板木纹/地砖/金属舱板 |
| 图标 / 启动屏 | 视发布清单 | `apps/hidden3d/public/icons/*`、`splash/*` | PWA 图标（金色放大镜罩住月光魔法阁楼微缩房间）与启动屏 |

## 4. 光照 / 后处理 / 动效

- Stage3D HDRI 2.0 + `SSAO + Bloom + SMAA` + ACES（ultra）；high 关 SSAO 保 Bloom+SMAA；smooth 关后处理。DPR 上限 2。
- 每场景 6 盏灯：半球环境 + 主方向光（带阴影）+ 场景补光/点光（月光/烛光/橱窗/舱灯）。
- 交互反馈：找到物品 → 物件金色脉冲 + 3D 锚点金色标记环 + 屏幕飘分 + 连击提示 + 清单 chip 高亮；点错 → 轻震 + 连击清零提示；提示 → 目标物品上方光柱 + 清单 chip 提示态；放大镜 → 相机拉近并显示 HUD 高亮。
- 菜单态房间缓慢环绕 + 壁炉/灯光呼吸；切换场景用淡入淡出 + 贴图/模型按需加载。
- `prefers-reduced-motion` 下停用所有脉冲/环绕动效并保留静态高亮。

## 5. UI / 动效规范

- 主菜单：顶部左上品牌（「找物房间 / FIND IT 3D」+ 一句话 tagline）、右上设置与全屏；记录条 4 格；三张场景卡（壁画缩略图 + 中文名 + 英文副标 + 每日锁定标）；三张模式卡（限时/悠闲/每日，3 行说明）；底部「开始找物」金色 CTA。
- 游玩 HUD：左上暂停 + 模式胶囊，右上得分/连击；第二行计时器（悠闲隐藏、每日 ×1.2 标）+ 进度条；右侧竖排提示 / 放大镜双钮（≥44px）；底部清单面板 + 7/10 个 chip（已找高亮划勾、提示态发光）。
- 弹层：暂停（继续/重开/设置/退出）、设置（语言/画质/音效/触感/自动找物/放大镜/音量）、结算（星级 + 6 行数据 + 再次/换场景/主菜单）；背景模糊 + 卡片居中，横屏双列。
- 安全区：所有 HUD 与菜单内容读 `--safe-top/right/bottom/left`；320×568 至 1366×1024 共 23 视口零溢出零重叠。

## 6. 音频（19 段 · CC0-1.0 程序化合成）

- 3 首循环 BGM：`bgm-attic-musicbox`（八音盒）、`bgm-toys-march`（玩具进行曲）、`bgm-sub-dive`（深海氛围）。
- 16 个音效（`sfx-*`）：点击、命中、连击、提示、放大镜、点错、暂停/确认/取消、计时告急、结算胜负与三星等，经 `@games3d/audio` 统一调度，切后台自动暂停。

## 7. 许可与门禁

- 代码 MIT；Blender 模型与程序化音频 CC0-1.0；ComfyUI 出图模型全部为已批准的宽松许可（Apache-2.0 类），输出无商用限制。
- 资产登记：`docs/assets-ledger.csv`（hidden3d 行）；本作 manifest `scripts/hidden3d-manifest.mjs` → 76 项 / 9,460,471 B；门禁 `npm run assets:check`、`npm run check:compliance`、`npm run budget:hidden3d`。
