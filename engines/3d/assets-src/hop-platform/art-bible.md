# 旗舰 05 · 高空跳台（hop-platform）美术圣经 · 0.10.0

## 一句话定位

一款**竖屏优先、三世界 12 关**的高空平台跳跃游戏：Q 版蓝兜帽星旅人「啵啵」踩着浮空花园的苔面石台，一路从花园跃到云海、再登上星夜的星门之巅。**不追求写实，追求「像一本会动的精装绘本」**——低多边形但轮廓干净、色彩明快而不刺眼、材质有轻微的布绒与草面颗粒感，镜头始终跟着角色往上爬。

## 视觉三原则

1. **平台上沿必须一眼可读**：可落脚面永远有一条亮色草边 / 金边，侧面与底部压暗一档，让玩家 0.2 秒内判断「哪里能踩」。
2. **三世界靠光与配色区分，不靠换模型**：同一套平台结构，花园＝晨光草绿＋粉花；云海＝淡蓝天青＋奶白；星夜＝靛紫夜空＋金边星光。角色在三世界保持同一套蓝金配色，永远是最饱和的主体。
3. **倒角与圆润优先**：所有箱体倒角 0.05–0.18，拒绝尖锐直角；星星、弹簧、星门用金黄点缀，形成「金色＝可收集 / 目标」的视觉语言。

## 角色设定 · 啵啵（BoBo）

- 身份：戴着蓝兜帽、金色航镜头环的小小星旅人，胸前一颗白星，系珊瑚橙围巾，背着两侧各一颗小灯球的天线。
- 比例：约 2.2 头身，头大身小、手脚短圆；总高约 1.9 个世界单位，碰撞盒宽 0.56 / 高 0.9。
- 动画（Blender NLA 三段）：`idle`（1.5s 呼吸 + 轻微摆臂）、`jump`（0.6s 起跳举臂、身体前倾）、`land`（0.45s 落地压缩回弹）。全部由内核 `player.anim` 字段驱动 `CharacterAnimator` 切换。
- 配色：兜帽/上衣 `#2a6fe0`→`#3d8dff` 渐变感、面部奶油 `#ffe9c8`、围巾珊瑚 `#ff7d5c`、星与镜环金 `#ffc93c`、裤腿浅卡其 `#d9c7a8`。

## 三世界色彩脚本

| 世界 | 天空 / 雾 | 主光（key） | 描边补光（rim） | 平台顶点色 / 材质 | 环境氛围 |
|---|---|---|---|---|---|
| 花园 Garden（1–4 关） | 淡天蓝 `#bfe3ff` → 奶白雾，天空穹顶柔和渐变 | 1.55 暖白 | 0.55 淡金 | 苔绿草边＋暖灰石身，粉色花瓣点缀；环境 `env-garden`：绿岛、小树、粉色花丛、石柱 | bloom 0.02，清亮通透 |
| 云海 Cloudsea（5–8 关） | 高亮天青 `#cfeaff`，白云雾带 | 1.50 冷白 | 0.60 冰蓝 | 青蓝琉璃顶边＋奶白石身；环境 `env-cloud`：云朵、浮空岛、瀑布光柱 | bloom 0.02，轻盈 |
| 星夜 Starry Night（9–12 关） | 靛紫夜空 `#5a4b9c`→深蓝，紫粉星云 | 1.35 冷月白 | 0.70 淡紫 | 深蓝曜石顶边＋亮金描边；环境 `env-night`：金尖塔、城堡剪影、冰蓝水晶与星点 | bloom 0.16，星光微辉 |

> **0.10.0 实测坑**：Bloom 低阈值作用在明亮天空上会把整屏冲白（不是光强 / 雾的问题）。花园与云海把 `bloomStrength` 压到 0.02 才恢复通透；星夜底色暗，可保留 0.16 让金边与星门起辉。

## 资产清单（全部原创程序化 / 本地模型）

- **Blender 5.3 程序化建模**（`assets-src/hop-platform/blender/build_assets.py`，每个模型独立场景 + 独立进程）：`player.glb`（8,252 tris，含 `idle/jump/land` 三段动画）、`platform-{garden,cloud,night}.glb`、`spring.glb`、`star.glb`、`goal.glb`、`env-{garden,cloud,night}.glb`，共 10 个 GLB、合计 1.83 MB。
- **ComfyUI 本地出图**（`z_image_turbo_int8_convrot` + `qwen_3_4b` CLIP + `ae` VAE，steps 8 / cfg 1.0，许可 Apache-2.0，见 `docs/15` 与 `docs/data/model-licenses.csv`）：3 张三世界地面 / 背景贴图 512²、应用图标母版 1024²、竖 / 横启动屏各一张（导出 WebP），全部经 `process_comfy.py` 处理。
- **程序化音频**（`assets-src/hop-platform/audio/synth_audio.py`，numpy + ffmpeg libmp3lame）：3 首 BGM（花园 104bpm / 云海 80bpm / 星夜 112bpm）＋ 20 个 SFX（jump / doubleJump / land / spring / star / starAll / goal / fall / respawn / click / confirm / back / countdown / go / levelClear / levelFail / timeout / pause / newRecord / worldShift）。
- 全量清单见 `apps/hop-platform/assets.manifest.json`（42 条、4.50 MB）与 `docs/assets-ledger.csv`。

## 镜头与界面

- 竖屏高机位跟拍：`FollowCam`，花园 / 云海 `dist 16 / fov 56`，星夜同；宽屏 `dist 21.5 / fov 42`；窄屏（aspect<0.78）横向按玩家 x 轻跟 `camX = clamp(x*0.62, ±(9.6-halfW))`，避免跳到屏幕边缘看不见前路。
- HUD 深空蓝玻璃胶囊；窄屏（≤430px）自动压小间距与字号，保证暂停 / 关卡 / 高度 / 星星 / 得分 / 时间 / 生命一行可读。
- 触控：左下左右两个 72px 圆角玻璃键，右下 96px 橙金「跳」大键；全部 ≥48px 且避开 safe-area。
- 图标 / 模式卡图形延续金蓝配色：关卡冒险、无尽爬塔、每日挑战三张大卡；12 关按三世界分段展示三档星级。

## 验收基准（0.10.0 实测）

- 无头 Edge 390×844@2 `smoke:hop-platform` 16/16：loadMs≈300–360ms，ultra draw calls≈91、三角面≈5.2 万；真实开局→倒计时→托管→5.5s 通关 3/3 星。
- PWA 离线 11/11（缓存 49 条，断网重载 285ms）；AppFeel 2.0 33/33；Studio e2e 91/91（第 5 模板卡片与截图加载、白标导出）。
- 预算 13/13 全 PASS：资产 4.50 MB / PWA zip 3.77 MB / 单文件 7.64 MB。