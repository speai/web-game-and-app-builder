# 放置小矿（Idle Mine 3D）· 美术圣经 · 0.26.0

> 旗舰 18 · F5 第五波第 2 款 · 放置（idle）品类首作
> 目标：移动端全屏即原生 App 的旗舰级「矿洞微缩景（diorama）」：深色矿洞 + 自发光矿脉 + 暖色矿灯 + 黄金/水晶/熔岩三主题，画质第一优先。

## 1. 视觉定位

- **一句话**：一座会呼吸的地下矿洞微缩景 —— 前景是正对镜头的发光矿脉，中景是矿车沿轨循环与挥镐矿工，背景是 ComfyUI 岩壁/洞窟壁画与体积感洞顶。
- **视角**：OrbitCam 固定 3/4 斜俯视（约 48° 俯角、28° 侧角），竖屏以矿脉为视觉中心、矿车轨道沿对角线穿出画面，横屏把矿工与升降机纳入全景。
- **三主题 LOOKS**：
  | 主题 | 主色 | 补色 | 主光 | 氛围 | 关卡地标 |
  | --- | --- | --- | --- | --- | --- |
  | 幽蓝水晶洞 `crystal` | 冰蓝 `#58e6ff` | 紫罗兰 `#a66bff` | 冷青点光 + 紫边光 | 通透冷冽、晶簇发光 | 巨型水晶簇 + 水晶矿脉 |
  | 落日金矿谷 `gold` | 暖金 `#ffc23d` | 落日橙 `#ff7a2f` | 金黄主光 + 暖橙轮廓 | 加州淘金热余温 | 金矿脉 + 金堆 + 木支架 |
  | 熔岩深井 `lava` | 赤红 `#ff5a2a` | 熔金 `#ffd166` | 暗红底光 + 橙黄跳动 | 地心炽热高压 | 熔岩裂隙矿脉 + 岩浆池反光 |

## 2. 建模资产（Blender 5.3.1 · 22 个 GLB · CC0-1.0）

| # | 名称 | 用途 | 关键结构 / 节点 |
| --- | --- | --- | --- |
| 1 | `mine-cart` | 主角矿车，沿轨循环 | 车斗 + 铆钉 + 矿石堆 + 前灯 Glow；四轮独立节点 `Wheel_FL/FR/RL/RR`（原点轮心） |
| 2 | `rail-segment` | 3m 矿轨（沿 Z 平铺） | 双钢轨 + 6 根木枕 + 道钉 + 石砟 |
| 3 | `pickaxe` | 矿镐（矿工手持 / 菜单装饰） | 弯柄 + 双尖钢镐头 + 握把缠带；原点在柄底 |
| 4 | `ore-vein-crystal` | 水晶矿脉（点击目标） | 母岩 + 8 根六棱发光晶柱（`Crystal*` 节点可脉冲） |
| 5 | `ore-vein-gold` | 金矿脉 | 母岩 + 金块簇 + 石英脉 + 金粉闪点 |
| 6 | `ore-vein-lava` | 熔岩矿脉 | 黑曜岩 + 熔岩裂纹发光体 + 熔核 |
| 7 | `support-frame` | 矿道木支架 | 双立柱 + 横梁 + 斜撑 + 铁角码 + 挂钩 |
| 8 | `lantern` | 矿灯（发光 + 吊挂） | 底座 + 玻璃罩发光芯 + 顶盖 + 提环 |
| 9 | `crate` | 木箱 | 条板 + 铁角 + 标牌 |
| 10 | `barrel` | 木桶 | 鼓形桶身 + 铁箍 + 桶盖 |
| 11 | `miner` | Q 版矿工（自动开采动画） | 大头 + 安全帽矿灯 + 胡子 + 背带裤；`Arm_L` / `Arm_R` 以肩为原点可摆动，右手带镐 |
| 12 | `crystal-cluster` | 巨型晶簇地标 | 5 根高低错落巨型晶柱 + 碎晶 |
| 13 | `stalagmite` | 石笋簇 | 5 根锥形石笋 |
| 14 | `rock-a` | 棱角岩块 A | 双二十面体主岩 + 碎石 |
| 15 | `rock-b` | 层状岩块 B | 三层扁岩叠放 |
| 16 | `ladder` | 矿道梯 | 双木梁 + 8 横档 |
| 17 | `signpost` | 木路牌 | 立柱 + 箭头牌 + 灯 |
| 18 | `track-stop` | 轨道止挡 | 双钢柱 + 横梁 + 斜撑 + 红色反光片 |
| 19 | `lift` | 矿井升降笼 | 钢框 + 栅栏 + 顶轮 + 缆绳 + 内灯 |
| 20 | `gold-pile` | 金堆 | 金块丘 + 金币 + 小宝箱 |
| 21 | `torch` | 壁挂火把 | 铁托 + 木柄 + 火焰（发光）+ 炭火 |
| 22 | `cave-post` | 矿道灯柱 | 粗木柱 + 铁环 + 挑臂 + 吊灯 |

坐标约定：three (x 右, y 上, z 前/后)，Blender (x, -z, y)；底面 y=0；正面朝 three -Z。

## 3. ComfyUI 贴图与图像（12 张 · Z-Image Turbo · Apache-2.0 输出无限制）

模型：`z_image_turbo_int8_convrot.safetensors` + `qwen_3_4b.safetensors` + `ae.safetensors`（全部为 `docs/data/model-licenses.csv` 已批准宽松许可；禁用 FLUX dev / FLUX.2 klein 9B / Qwen-Image-2.1）。

| job id | 尺寸 | 发布文件 | 用途 |
| --- | --- | --- | --- |
| `tex-idlemine-cave-crystal` | 1024×512 | `tex-idlemine-cave-crystal.jpg` | 水晶洞窟背景壁画（远墙 / 菜单背景） |
| `tex-idlemine-cave-gold` | 1024×512 | `tex-idlemine-cave-gold.jpg` | 金矿峡谷背景壁画 |
| `tex-idlemine-cave-lava` | 1024×512 | `tex-idlemine-cave-lava.jpg` | 熔岩深井背景壁画 |
| `tex-idlemine-wall-crystal` | 1024×1024 | `tex-idlemine-wall-crystal.jpg` + `-normal.jpg` | 水晶岩壁 PBR 基色（派生 512² 法线） |
| `tex-idlemine-wall-gold` | 1024×1024 | `tex-idlemine-wall-gold.jpg` + `-normal.jpg` | 金矿岩壁 PBR 基色（派生 512² 法线） |
| `tex-idlemine-wall-lava` | 1024×1024 | `tex-idlemine-wall-lava.jpg` + `-normal.jpg` | 熔岩黑曜岩壁 PBR 基色（派生 512² 法线） |
| `tex-idlemine-gem-crystal` | 1024×1024 | `tex-idlemine-gem-crystal.jpg` | 水晶主题 UI / 章节卡 / 粒子参考 |
| `tex-idlemine-gem-gold` | 1024×1024 | `tex-idlemine-gem-gold.jpg` | 金矿主题 UI / 章节卡 |
| `tex-idlemine-gem-lava` | 1024×1024 | `tex-idlemine-gem-lava.jpg` | 熔岩主题 UI / 章节卡 |
| `icon-master` | 1024×1024 | 派生 512/192/maskable/apple-touch | 应用图标 |
| `splash-portrait` | 1024×1536 | `splash-portrait.webp` 1170×2532 | 竖屏启动屏 |
| `splash-landscape` | 1536×1024 | `splash-landscape.webp` 2532×1170 | 横屏启动屏 |

## 4. 音频（3 BGM + 16 SFX · CC0-1.0 · numpy + ffmpeg 程序化合成）

- BGM：`bgm-crystal-cavern`（水晶洞 · 92 BPM 空灵铃音）、`bgm-gold-gulch`（金矿谷 · 108 BPM 班卓拨弦）、`bgm-magma-deep`（熔岩井 · 84 BPM 低音鼓+暗流 pad），均可无缝循环。
- SFX（16）：`tap` 敲击、`crit` 暴击、`break` 矿脉崩解、`layer` 下层、`buy` 升级、`deny` 拒绝、`cart` 矿车、`gem` 宝石、`offline` 离线收益、`timeup` 倒计时结束、`win` 胜利、`lose` 失败、`ui-tap`、`ui-confirm`、`ui-cancel`、`star`。

## 5. 画面构成与光照（Stage3D HDRI 2.0 + SSAO/Bloom/SMAA + ACES）

- **洞窟舞台**：ComfyUI 壁画贴图贴于后墙（自发光微亮）+ 程序化洞顶钟乳石剪影（半透明暗层）+ 程序化矿区地面 PBR（岩石基色 + 法线，来自 ComfyUI wall 贴图循环）。
- **矿脉核心**：`ore-vein` GLB 置于画面黄金分割点（x≈0.6, y≈1.1），外加点光 + `crystal-cluster`；点击时矿脉压缩回弹、晶簇 emissive 脉冲、迸发粒子与飘字（暴击金/红色加大）。
- **矿车轨循环**：`rail-segment` 沿 Z 排列，`mine-cart` 从远景隧道口滑到近景岔道再循环；装矿堆随层进度增减。
- **矿工**：`miner` 立于矿脉右侧，`Arm_R` 持镐做 1.4s 周期挥镐动作，敲击瞬间生成火花粒子。
- **背景陈设**：`support-frame` 构成矿道入口，`lantern`、`torch`、`cave-post` 暖光点，`crate`/`barrel`/`gold-pile`/`ladder`/`lift`/`signpost`/`track-stop`/`stalagmite`/`rock-a`/`rock-b` 铺陈两侧。
- **三主题灯光**：每主题独立 key/fill/rim/ambient 色彩、Bloom 强度、雾色；切换主题时 0.6s 平滑过渡（减少动态时立即切换）。
- **性能预算**：draw calls ≤ 420、三角面 ≤ 120k、单帧 CPU ≤ 8ms（桌面向）；移动端 Ultra 档 SSAO+Bloom+SMAA 全开，Balanced 关 SSAO，Lite 关后处理。

## 6. 移动端 App 体验（App Feel 2.0）

- 全屏（Capacitor / PWA standalone / Fullscreen API）、安全区变量、横竖屏与折叠屏/平板适配（390×844 / 360×780 / 412×915 / 768×1024 / 1024×768 / 844×390 / 1280×720）。
- 触控：整块矿脉画布点击（Pointer Events + 多点/快速连点）+ 键盘 Space/Enter 辅助；触觉反馈（轻/中/重三档）。
- 离线收益：主矿洞存档（`idlemine.save.v1`）+ 8 小时上限离线结算弹层。
- 暂停自动冻结渲染与倒计时；切后台自动暂停 BGM；`prefers-reduced-motion` 降级粒子/镜头晃动。