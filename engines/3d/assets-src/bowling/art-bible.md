# 保龄球道（bowling · Strike Lane 3D · 旗舰 10）Art Bible

> 版本 0.18.0 · 2026-12-29 · 三球馆（复古霓虹 / 经典木纹 / 太空三球馆）· 10 瓶标准球道 · LaneCam

## 1. 一句话定位

把整条 60 英尺球道做成「可以摸到木纹、听见球瓶炸开」的旗舰级 3D 保龄球馆：拖动瞄准、下拉蓄力、左右旋转掷球，三种完整模式（经典 10 局 / 限时冲分 / 每日挑战），全屏后是原生 App 的手感。

## 2. 三球馆主题（整组切换 setTheme）

| 主题 | id | 氛围 | 球道 | 主光 / 轮廓光 | 雾 / 曝光 | BGM |
| --- | --- | --- | --- | --- | --- | --- |
| 复古霓虹 Retro Neon | `neon` | 80 年代霓虹保龄球馆：品红 / 青蓝灯带、菱格地毯、镀铬球瓶 | 深蓝聚氨酯 + 霓虹边条 | `#ff5fa2` / `#38e8ff` | 深靛雾 · exposure 1.04 | `bgm-neon-strike` |
| 经典木纹 Classic Wood | `wood` | 暖色橡木球道、黄铜灯、皮革卡座 | 蜂蜜色枫木 39 条木板 | `#ffd9a0` / `#ff9b54` | 暖褐雾 · exposure 1.06 | `bgm-wood-lounge` |
| 太空三球馆 Cosmic Alley | `space` | 深空紫蓝穹顶、星点灯带、悬浮行星 | 星云紫晶树脂球道 | `#8f7bff` / `#48f0d0` | 深紫雾 · exposure 1.0 | `bgm-space-orbit` |

## 3. 色板与材质红线

- 球道反光必须来自真实 PBR（1024² 基色 + 512² 派生法线 + HDRI IBL），禁止用纯色平面冒充木纹。
- 三主题都使用 `createSkyDome` 天穹 + 雾 + 轮廓光；背景禁止死黑或泛白，必须能读出球馆空间层次。
- 球瓶为象牙白底 + 两道红色颈环（太空主题为青紫霓虹环），瓶身有清漆高光；球为深紫黑大理石纹 + 三条电光蓝/金/品红描边。
- 球道木板沿 Z 向铺设，法线由程序化木纹高度场派生；边沟为深色高光沟槽。
- 回球机 / 记分屏 / 卡座 / 灯带构成前景与两侧框景，保持中轴球道清晰。

## 4. 资产清单（0.18.0）

- Blender GLB：`ball`（球 0.218m 直径）、`pin`（标准瓶高 0.381m）、`lane`（球道 + 边沟 + 犯规线 + 回球机 + 记分屏 + 两侧卡座/灯带）、`env-neon`、`env-wood`、`env-space`、`guide-dot`（落点/引导光点）、`aim-arrow`（瞄准箭头）。
- 贴图：`tex-bowling-lane-wood.jpg`（1024² 木纹）、`tex-bowling-lane-neon.jpg`、`tex-bowling-lane-space.jpg` 及对应 `-normal.jpg`（512²），图标母版与横竖启动屏（程序化 CC0，不调用非商用模型）。
- 音频：3 首主题 BGM + 16 个 SFX（滚球、撞瓶、全中、补中、落沟、洗球、UI 等，numpy + ffmpeg 程序化 CC0）。
- 许可：全部 `CC0-1.0`（原创程序化）；未使用任何受限模型。

## 5. 相机与屏幕适配（LaneCam）

- 竖屏：犯规线后上方 45° 俯视整条球道，球瓶群位于画面上 1/3，球与回球机在下 1/5；HUD 顶栏与底部操作区不遮挡球道。
- 横屏：相机后拉 + 降低俯角，球道横向居中，两侧球馆陈设入画。
- 菜单：慢摆 LaneCam 环绕球道中段，三主题立即可切换。
- 所有视口下球道起点 / 头瓶 / 两侧边沟均在视口内（`frameReport` 供 adapt 探针读取）。

## 6. 玩法与手感

- 拖拽横向瞄准（±2.9°），下拉蓄力（0–100%），松手掷球；HUD 旋转三键切换左曲 / 直球 / 右曲（键盘 A / S / D 或 Q / W / E，空格投球）。
- 内核固定 16ms 步长、纯整数毫米；同一 seed + 同一输入完全可复现；引导线由同一物理预测生成。
- 模式：经典 10 局（标准计分，含第 10 局 3 球）、限时冲分（默认 60s，连中倍率）、每日挑战（按日期种子、10 局）。
- 白标选项：`timedSeconds`（45/60/90）、`hook`（low/std/high）、`speed`（relaxed/std/fast）、`guide`（full/short/off）。

## 7. 画质与验收红线

- 三档画质 `ultra/high/smooth` 可切；`ultra` 含 SSAO + Bloom + SMAA + HDRI IBL。
- 全屏 AppFeel 2.0：安全区、触控 ≥44px、切后台自动暂停、震动降级、reduced-motion、aria-live 成绩播报。
- 每张正式截图须通过人工逐张检查；`budget`、`smoke:bowling`、`adapt:bowling`、`app-feel2`、`e2e:studio`、`compliance`、`assets:check` 全部通过。