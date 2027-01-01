# 迷你肉鸽（Rogue3D / Rogue Cubes）· 美术圣经 · 0.28.0

> 旗舰 20 · F5 第五波第 4 款 · 回合制 Roguelike（roguelike）品类首作
> 目标：移动端全屏即原生 App 的旗舰级「3D 方块地牢肉鸽」：三主题独立房间（沉眠地牢 / 霜晶冰窖 / 秘典图书馆）、32 件 Blender 原创模型、ComfyUI 壁画 / PBR 墙面 / 地砖与冷青 / 炽金双调灯光，自动战斗 + 祝福 Build + 十层通关，画质第一优先。

## 1. 视觉定位

- **一句话**：把经典回合肉鸽做成一间间可俯视巡视的 3D 立体地牢 —— 骑士、史莱姆、蝙蝠、骷髅兵、小恶魔、石魔像、怨灵、法师与 Boss 都是独立 GLB 模型，击杀、暴击、圣盾、星爆靠 3D 粒子与动态点光打在石墙 / 冰砖 / 书架上。
- **视角**：Stage3D 透视相机，菜单缓速环绕展示当前主题房间；游玩切 TopDown 俯视 3/4 机位，房间主体居中，竖屏以底部技能栏 + 摇杆为重心，横屏左右分栏（左 3D 房间，右 HUD）。
- **三主题 LOOKS**：

| 主题 | 主色 | 补色 | 主光 / 点缀光 | 氛围 | 地标 |
| --- | --- | --- | --- | --- | --- |
| 沉眠地牢 `dungeon` | 暖石褐 `#c9a06a` | 火把橙红 `#ff9a4a` | 暖主光 + 火盆 / 火把点光 | 古老地牢，暖光与深影对比 | 石墙垛口 + 火盆 + 旗帜 + 木桶木箱 + 骨骸 |
| 霜晶冰窖 `ice` | 冰蓝 `#8fe6ff` | 深钴蓝 `#0b1a2a` | 冷青主光 + 冰晶灯点光 | 极寒冰窖，通透冷冽 | 冰砖地 + 冰墙 + 冰晶簇 + 冰雕 + 水晶灯 |
| 秘典图书馆 `library` | 书金 `#e8b04a` | 深木棕 `#3b2417` | 金色暖光 + 烛台点光 | 秘典禁书库，静谧神秘 | 满墙书架 + 高柱 + 祭坛 + 雕像 + 蜡烛 + 炼金锅 |

## 2. 建模资产（Blender 5.3.1 · 32 个 GLB · 3.10 MB · 162,307 三角面峰值 · CC0-1.0）

| 分组 | 资产 | 用途 / 位置 |
| --- | --- | --- |
| 主角（1） | `hero` | 方块骑士：蓝金铠甲 + 红色羽饰头盔 + 发光长剑 + 鸢盾 + 披风 |
| 敌人（8） | `slime` `bat` `skeleton` `imp` `golem` `wraith` `mage` `boss-cube` | 普通怪 → 精英 → 十层 Boss，逐层强度递增 |
| 房间壳（6） | `floor-dungeon` `floor-ice` `floor-library` `wall-stone` `wall-ice` `wall-bookcase` | 三主题地板与墙体模块，供房间拼装与碰撞边界 |
| 机关与陈设（17） | `pillar` `torch` `brazier` `crystal-lamp` `candles` `portal` `chest` `altar` `spike-trap` `banner` `barrel` `crate` `bones` `ice-crystal` `statue` `cauldron` `books` | 三主题按场景摆放的道具与地标，构成房间层次与远近景 |

坐标约定：three (x 右, y 上, z 前/后)，Blender (x, -z, y)；底面 y=0；正面朝 three -Z。每个 `.blend` 与 `.glb` 同名，附 `.stats.json`（面数 / 尺寸）。

## 3. ComfyUI 贴图与图像（13 jobs · Z-Image Turbo 系列 · Apache-2.0 类宽松许可，输出可免费商用无使用限制）

模型：Z-Image Turbo 系列（`z_image_turbo_int8_convrot.safetensors` + `qwen_3_4b.safetensors` + `ae.safetensors`），均在 `docs/data/model-licenses.csv` 已批准；**禁用** FLUX dev / FLUX.2 klein 9B / Qwen-Image-2.1。jobs 与种子见 `assets-src/rogue3d/comfy/jobs`，发布处理脚本 `assets-src/rogue3d/process_comfy.py`。

| 类型 | 数量 | 发布文件 | 用途 |
| --- | --- | --- | --- |
| 场景壁画 | 3 | `tex-rogue-{dungeon,ice,library}-mural.jpg`（1024×512 级） | 房间远墙主视觉 / 菜单背景壁画 |
| 墙面 PBR | 3 | `tex-rogue-{dungeon,ice,library}-wall.jpg` | 石墙 / 冰墙 / 书架墙基色，并派生法线 |
| 地板 PBR | 3 | `tex-rogue-{dungeon,ice,library}-floor.jpg` | 石板 / 冰砖 / 木地板基色，并派生法线 |
| 图标 / 启动屏 | 4 + 2 | `apps/rogue3d/public/icons/*`、`public/assets/ui/splash-*.webp` | PWA 图标（骑士盾徽 / 骰子地牢母版派生 4 尺寸）与横竖启动屏 |

另有 3 张 512² 派生法线贴图（`tools/comfy/derive_normal.py` 由已批准基色派生，OpenGL Y+）。

## 4. 光照 / 后处理 / 动效

- Stage3D 影棚 HDRI 2.0 + ACES + `SSAO + Bloom + SMAA`（ultra）；high 关 SSAO 保 Bloom+SMAA；smooth 关后处理。DPR 上限 2。
- 每主题 6 盏灯：半球环境 + 主方向光（带阴影）+ 边缘轮廓光 + 3 盏跳动的火把 / 冰晶 / 烛台点光（以 `userData.baseIntensity` 为基准做 10% + 4.5% 呼吸闪烁，不再覆盖初始强度）。
- 霜晶冰窖专项：`exposure 0.98`、主光 1.68 / 轮廓光 1.25、Bloom `{ strength: 0.34, radius: 0.64, threshold: 0.84 }`、半球光 0.5、冰地板 `color 0xc9dcec / roughness 0.4 / envMapIntensity 0.52`，修复中心过曝发白并保留冰蓝层次。
- 交互反馈：攻击命中 → 敌人白闪 + 击退 + 飘字（普通 / 暴击 `!`）+ 粒子；圣盾 → 环形护盾光；星爆 / 旋风技能 → 3D 粒子与点光爆闪；升级 / 祝福 → 弹层三选一卡片（烈焰剑刃 / 回旋星刃 / 点金术等）；击杀掉落金币与治疗球。
- 菜单态房间缓慢旋转 + 灯光呼吸；`prefers-reduced-motion` 下停用所有脉冲 / 环绕动效并保留静态高亮。

## 5. UI / 动效规范

- 主菜单：顶部左上品牌「迷你肉鸽 / ROGUE CUBES」+ 一句话 tagline，右上设置与全屏；记录条 4 格；三张主题卡（壁画缩略图 + 中文名 + 英文副标）；三张模式卡（冒险模式 / 每日挑战 / 无尽模式）；底部「开始冒险」金色 CTA。
- 游玩 HUD：左上暂停 + 模式胶囊，右上生命 / 护盾 / 层数；第二行得分 / 连击 / 金币；右下技能栏（普通攻击 / 圣盾 / 星爆）与自动战斗开关；左下方向键（Pointer 触控 + 键盘 WASD / 方向键）；祝福升级弹层、暂停、设置、结算（通关 / 阵亡）弹层。
- 触控尺寸：横屏与矮屏 `.rg-icon-btn` ≥40px、方向键 `--dcell` ≥44px、技能键 ≥44px、`.rg-auto-chip` ≥34px、主 CTA ≥46px；`touch-action: none`；安全区读 `--safe-*`。
- 适配：320×568 → 1366×1024 共 23 视口 × 菜单 / 战斗矩阵 + 3 安全区 + 渲染 / 上下文丢失探针 + App Feel 9 项 + runtime，`adapt:rogue3d` **71/71 PASS**。

## 6. 音频（程序化原创 · CC0-1.0）

- 3 首循环 BGM：`bgm-dungeon-march`（沉眠地牢，1.93 MB 合计）、`bgm-ice-chimes`、`bgm-library-secrets`。
- 16 个 SFX：`sfx-step` `sfx-hit` `sfx-crit` `sfx-hurt` `sfx-shield` `sfx-nova` `sfx-whirl` `sfx-guard` `sfx-kill` `sfx-coin` `sfx-clear` `sfx-portal` `sfx-blessing` `sfx-select` `sfx-win` `sfx-lose`（210,498 B）。
