# 密室开门（escape-room · One Room Out 3D · 旗舰 11）Art Bible

> 版本 0.19.0 · 2026-12-29 · 三主题房间（烛影书房 study / 量子实验室 lab / 幽灵船舱 cabin）· 各 4 章共 12 关机关解谜 · RoomLook 环视相机

## 1. 一句话定位

把一整间可 360° 环视的密室做成「能看清木纹、听见锁舌弹开」的旗舰级 3D 机关解谜游戏：拖动环视、点热点调查、查线索找密码、按顺序扳开关、输入三位密码盘、转动曲柄、拉门逃生；三种主题 12 个原创章节，全屏后是原生 App 的手感。

## 2. 三主题房间（整组切换 setTheme）

| 主题 | id | 氛围 | 墙 / 地材质 | 主光 / 轮廓光 | 雾 / 曝光 | BGM |
| --- | --- | --- | --- | --- | --- | --- |
| 烛影书房 Study | `study` | 维多利亚私人藏书室：胡桃木书架、红毯、黄铜烛台、拱窗夜色、星空油画、地球仪 | 深酒红墨绿大马士革壁纸 / 深胡桃鱼骨拼木地板 | 暖烛光 `#ffcf9a` / 冷月光 `#7fa4ff` | 暖褐雾 · exposure≈1.02 | `bgm-study` |
| 量子实验室 Lab | `lab` | 深蓝装甲板科幻实验室：反应堆玻璃罐、服务器机柜、白色书写板、显微镜、警示黄条 | 深蓝黑拉丝金属装甲墙板 / 深色环氧树脂网格地 | 青色霓虹 `#3fe8ff` / 品红警示 `#ff4fa0` | 深靛雾 · exposure≈1.0 | `bgm-lab` |
| 幽灵船舱 Cabin | `cabin` | 月夜老船舱：橡木肋骨、两个舷窗海月、舵轮、铁箱、提灯、航海图、罗盘 | 斑驳深青绿船体漆面铁板 / 风化深褐橡木甲板 | 暖提灯 `#ffb15c` / 冷月青 `#63b8d8` | 墨蓝雾 · exposure≈1.0 | `bgm-cabin` |

## 3. 色板与材质红线

- 墙面与地面必须使用 1024² 主题 PBR 基色贴图 + 512² 派生法线贴图，禁止用纯色平面冒充壁纸 / 鱼骨木地板 / 装甲板 / 船板。
- 三主题全部使用共享天穹 / 环境光 + 雾 + 轮廓光；暗部不得死黑，亮部不得过曝（shots 曝光体检 blown ≤ 阈值）。
- 发光材质按旗舰画质降档：书房烛焰 `StudyFlame ×0.55`、光晕 `StudyHalo ×0.4`、余烬 `StudyEmber ×0.6`；船舱暖光 `CabinGlowWarm ×0.46`、青光 `CabinGlowTeal ×0.72`、提灯玻璃 `CabinLanternGlass ×0.2`（透明度 ≤0.28）、月光 `CabinMoon ×0.82`；避免提灯白斑与泛白。
- 每个热点环由真实建模物件承载：书房 8 个 HS_*（bookshelf / clock / painting / door / drawer / note / globe / safe），实验室含 cabinet / console / microscope / reactor / terminal / whiteboard / door 等，船舱含 barrel / compass / door / lantern / logbook / map / radio / strongbox 等（游戏内热点环按关卡交互项投影）。
- 三主题布局保持「门在尽头中轴、左侧主陈设、右侧道具、前景桌面 / 工作台」构图，保证 RoomLook 起始视角即可读出房间纵深与热点。

## 4. 资产清单（0.19.0）

- Blender GLB（原创程序化建模，导出 stats 见 `assets-src/escape-room/blender/build-stats.json`）：
  - `room-study.glb` 2.09 MB · 37,008 三角面 · 391 对象 · 24 材质；
  - `room-lab.glb` 1.28 MB · 25,176 三角面 · 294 对象 · 17 材质；
  - `room-cabin.glb` 1.65 MB · 40,684 三角面 · 335 对象 · 22 材质；
  - 合计约 5.0 MB / 102,868 三角面，含热点环几何（HS_*）与可动部件（门、抽屉、反应堆环、舵轮等）。
- 贴图（ComfyUI 本地 z-image 工作流 `z-image-escape-room.json`，模型串 `z_image_turbo_int8_convrot + qwen_3_4b + ae`，许可已入 `docs/data/model-licenses.csv`，Apache-2.0 等宽松许可、输出无使用限制）：6 张 1024² 主题基色（`tex-escape-{study,lab,cabin}-{wall,floor}.jpg`）+ 6 张 512² 派生法线（`-normal.png`），外加图标母版与横 / 竖两张启动屏（`icon-master` / `splash-portrait` / `splash-landscape`）。
- 音频（numpy 程序化合成，原创 CC0）：3 首主题 BGM（study 25.0s / lab 18.46s / cabin 25.26s）+ 25 个 SFX（UI 9 + 解谜 16：线索、拾取、使用、开关、密码盘、门锁、开门、提示、倒计时、胜负等），总计 0.80 MB。
- 清单：`apps/escape-room/assets.manifest.json` 49 条 / 10,078,799 B（9.61 MB），`docs/assets-ledger.csv` 561 行全量登记。
- 许可：GLB 与音频为原创程序化 `CC0-1.0`；贴图 / 图标 / 启动屏由本地 ComfyUI 宽松许可模型生成；未使用 FLUX dev / FLUX.2 klein 9B / Qwen-Image-2.1 等受限模型。

## 5. 相机与屏幕适配（RoomLook）

- 竖屏：房间中轴线略后上方固定机位 + 小范围拖拽环视（±yaw / ±pitch 限位），起始视角同时容纳门、主陈设与前景工作台；FOV 按视口比例自适应，热点环保持屏幕可点直径。
- 横屏：相机后拉 / 加宽 FOV，三面墙与顶部梁架入画；HUD 顶栏与底部物品栏压缩为紧凑单行（≥44px 触控）。
- 菜单：固定静止机位做呼吸式缓慢摆动，三主题背景即时切换；`frameReport()` 在菜单态以静止机位投影，菜单取景体检不受呼吸相位影响。
- 所有 23 个视口下 `vfit=ok`，HUD 顶栏房间条 / 计时器 / 提示 / 暂停不重叠，底部物品栏 / 线索不溢出，暂停 / 提示 / 线索按钮 ≥44px。

## 6. 玩法与手感

- 触摸拖拽环视，点击热点环弹出调查卡：阅读线索、拾取物品加入物品栏；组合道具在物品栏内使用。
- 机关类型：按顺序扳动开关（顺序错触发提示）、三位密码盘（依据线索推算密码，如书房首章 472）、使用道具（钥匙 / 曲柄 / 保险丝等开启对应锁）、转动曲柄 / 拉门逃生。
- 三模式：故事（12 章 3 主题逐章解锁）、限时（默认 300s 冲分）、每日挑战（按日期键种子选关）。
- 内核 60Hz 确定性状态机、零时钟（`localDateKey(now: Date)` 必传、种子由 app 注入），同 seed + 输入可完全复现。
- 白标选项：计时时长、提示次数、主题默认值等由 Studio 配置注入。

## 7. 画质与验收红线

- 三档画质 `ultra/high/smooth` 可切；`ultra` 含 SSAO + Bloom + SMAA + 环境 IBL。
- 全屏 AppFeel 2.0：安全区 CSS 变量 `#app --er-safe-* ← --safe-*`、`touch-action:none`、所有可点目标 ≥44px、切后台自动暂停、返回键呼出暂停、reduced-motion、aria-live 成绩播报。
- 实测门禁：`smoke:escape-room` 21/21、`smoke:escape-room:pwa` 11/11、`shots` 14/14（maxCalls 207 / maxTris 52,335 / 零错误 / 取景与曝光全过）、`adapt` 62/62、`budget` 全 PASS、`compliance`、`assets:check` 全部通过；单文件 HTML、examples 包与 Studio e2e / budget 见发布记录。
- 未做真机编译验证的项在交接文档如实标注「未验证」。

[End of file.]
