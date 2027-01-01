# 立体音轨（rhythm3d · Beat Lane）· 方案与美术圣经

> 版本 0.23.0 · 旗舰 15 · 类别：音乐节奏（rhythm）· 平台：移动端优先 PWA（可安装 / 全屏 / 离线）· 2026-12-30

## 1. 一句话定位

**一座能跟着节拍踩点的旗舰 3D 舞台音游**：三条发光音轨从舞台背景的巨型 LED 屏前一直铺到指尖，圆形音符沿轨滑向判定线，在鼓点与灯光的呼吸里敲出 Perfect；霓虹夜店 / 复古赛博 / 星门太空三座主题舞台各配一首原创曲目（128 / 140 / 152 BPM），曲目挑战 / 每日曲目 / 无尽冲分三模式，全 3D 高俯角透视机位 + 旗舰光影（SSAO / Bloom / SMAA / 影棚 IBL）+ 8 根实时律动的均衡器光柱，目标是在手机上玩出原生 App 音游大作的节奏感、灯光感与手感。

## 2. 玩法规格（由 `@games3d/kernel-rhythm3d` 确定性实现）

| 项 | 规格 |
| --- | --- |
| 音轨与判定 | 3 轨（`LANE_COUNT=3`，左/中/右 `D F J` 或 `1 2 3` 或 `← ↓ →` 或直接点按轨带）；音符到达判定线时按轨判定：`perfect` 1000 / `great` 700 / `good` 400 分，单曲金币音符（gold）额外 `GOLD_BONUS=500`；空拍（empty）不扣分但断连、无尽模式不掉命 |
| 连击与评分 | 连击倍率 `1 + min(combo, COMBO_CAP=50) × 0.01`（最高 1.5×）；准确率按加权命中率计算；评级 `GRADE_ORDER = D → C → B → A → S → S+`，结算给星级 ★–★★★ |
| 音符行进 | `noteTravelMs(speed) = round(1800 / speed)`，速度档 `SPEED_OPTIONS=[1,2,3,4]`；判定窗口 `JUDGE_PRESETS`（严格 / 标准 / 宽松），可在设置中调判定偏移 `offsetMs` |
| 曲目 | `SONG_IDS = ['neon-pulse', 'cyber-drift', 'starlight-rush']`：霓虹脉冲 128 BPM / 60.0s / 232 音符 / 主题 neon；赛博漂移 140 BPM / 61.7s / 333 音符 / 主题 cyber；星光冲刺 152 BPM / 63.2s / 378 音符 / 主题 cosmic（`STAGE_CHARTS` 确定性谱面，`chartStats` 统计） |
| 曲目挑战 stage | 三首固定曲目逐首挑战，3 秒倒计时（`COUNTDOWN_MS=3000`）+ 曲尾 600ms 收尾（`END_PAD_MS`）；默认 5 命（`DEFAULT_OPTIONS.lives=5`，可在设置调 3 / 5 / 无限），生命耗尽或曲终结算；完整通关后解锁「下一首」直达下一曲 |
| 每日曲目 daily | 本地日期键 `localDateKey` → `dailySeed` → `dailySongId`（今日 2026-12-30 为 cyber-drift / 282 音符），全网同曲同谱（`generateDailyChart`），独立每日最佳记录 |
| 无尽冲分 endless | 90 秒（`ENDLESS_MS=90000`）延展谱面（`generateEndlessChart`，默认 cyber-drift 427 音符），5 命，断空不掉命、漏拍掉命，按总分结算，无「下一首」 |
| 自动托管 | `setAutoPlay(true)` / `stepRhythm` 内自动完美击打全部音符（用于演示、冒烟与验收）；`skipToResult` / `autoFinishRhythm` 直接结算 |

## 3. 视觉圣经

### 3.1 视角与构图（全屏旗舰 App 感）

- **演奏机位**：竖屏高机位俯视三轨（`pos y≈5.0, z≈8.2`，注视 `y=1.35, z=1.0`），让判定线落在屏高约 62%、音符出生线落于 80% 附近；宽屏按 `t = clamp((aspect − 0.62) / 1.08, 0, 1)` 退远 + 压低机位 + 抬高注视点（`pos y = lerp(5.0, 4.25) − 0.85t`、`z = lerp(8.2, 5.75) + 2.95t`、`tgt y = lerp(1.35, 0.55) + 0.87t`），并用 `halfW = lerp(2.9, 3.4) + 0.3t` 锁定三轨横向入画、`vMin = 26 + 34t + 30t(1−t)` 保证判定线与出生线全在屏内（`adapt:rhythm3d` 23 视口实测 `vfit=ok`，出生线最紧处 841×673 也有 95% 屏高余量）。
- **主菜单机位**：缓慢环绕舞台正面（`pos x=sin·1.7, y=2.62+sin·0.12, z=6.95+cos·0.32−0.6t`，注视 `[0, 1.88, −2.9]`），竖屏拉近让舞台 + 桁架 + 迪斯科球 + LED 屏填满上半屏，横屏退远露出整座舞台与地面 LED 反射。
- **结算机位**：拉近到舞台中央展示金唱片奖杯（`trophy.glb`，随 `sin(t·0.0008)` 摆动正面朝向镜头，避免侧对），奖杯下方是评级、分数、四档 / 五档计数。
- **镜头语言**：演奏中相机随节拍轻微呼吸（`sin(aim·0.55)·0.05`）；击拍瞬间 Bloom 与均衡器光柱随 `beatPhase` 脉冲；`prefers-reduced-motion` 时摆动 / 光柱幅度降到 0.35 / 0.35。
- **安全区**：菜单顶部 `--safe-top+10px`；HUD 顶栏 `--safe-top+10px`（暂停 44×44 / 连击 / 得分·命中率），曲目·速度·判定·生命胶囊位于 `--safe-top+64px`，进度条位于 `--safe-top+96px`，三项都随 `--safe-left/right` 内缩；轨道带铺满底部全宽，`lane-key` 键位提示在 `--safe-bottom+10px` 之上。
- **菜单**：竖屏品牌居上（图标 + 「立体音轨」+ `Beat Lane · 立体音轨` 副标）+ 三模式页签（曲目挑战 / 每日曲目 / 无尽冲分，各带副标）+ 三曲目卡（3 列等宽网格，主题主视觉封面 + 曲名 + 难度星级 + BPM + 最佳分数）+ 当前曲目详情卡（主视觉 + 标题 + BPM/时长/音符数/难度 + 描述）+ 大渐变「开始演奏」CTA + 顶部玩法 / 设置 / 全屏三图标钮；横屏（`orientation: landscape and max-height: 500px`）压缩为单面板（页签横排 44px 高、曲目卡横排带 54px 封面、CTA 46px 高）。

### 3.2 三主题配色与光照（`THEME_LOOKS`）

| 主题 | 舞台 / 地面 | 环境整景 | 曝光 / 环境强度 | 三轨灯色 | Bloom | 情绪 |
| --- | --- | --- | --- | --- | --- | --- |
| 霓虹夜店 neon（霓虹脉冲 128 BPM） | 紫粉霓虹舞台 + 深紫地面 + 冷蓝反光 | `env-neon.glb` 3,796 tris：旋转迪斯科球 + 切光片、拱门光球、立式灯管阵、地板灯条 | 1.02 / 0.80 | 粉 `#ff3df2` / 青 `#23e6ff` / 紫 `#9a6bff` | {0.34, 0.46, 0.84} | 深夜俱乐部、紫粉主调、强节拍闪烁 |
| 复古赛博 cyber（赛博漂移 140 BPM） | 橙粉落日赛博舞台 + 深蓝夜路地面 | `env-cyber.glb` 3,092 tris：城市天际线楼群、霓虹广告牌、路障灯带 | 0.98 / 0.78 | 橙 `#ff8a2a` / 玫红 `#ff2f7e` / 金 `#ffd24a` | {0.32, 0.44, 0.86} | 80 年代合成波、落日暖橙、追车霓虹 |
| 星门太空 cosmic（星光冲刺 152 BPM） | 蓝紫星环舞台 + 星云地面 | `env-cosmic.glb` 12,392 tris：三重旋转星门、轨道空间站环、能量水晶与光环、陨石群、星云极光 | 1.00 / 0.80 | 蓝紫 `#8a7dff` / 青 `#4ff2ff` / 粉 `#ff7ae0` | {0.36, 0.46, 0.82} | 深空星门、冷色星云、高速冲刺 |

- **渲染管线**：`@games3d/render` Stage3D（ultra：Bloom + SSAO + SMAA + 影棚 HDRI 2.0 IBL + 环境贴图）；三主题各预建 `LANE_COLORS`（漏拍时轨道灯从主题轨色向 `missColor` 插值回弹），发射材质经 `EMISSIVE_CAP` 封顶避免过曝。
- **舞台与判定区材质**：舞台本体 `RhythmStageBody / RhythmStageFloor / RhythmStageWall / RhythmNeon / RhythmNeon2 / RhythmScreen / RhythmLampA`；音轨 `RhythmLaneBase / RhythmLanePanel / RhythmLaneRail / RhythmLaneGlow`（含 8 段刻度 `LaneTick0-7`）；判定线 `RhythmJudgeBase / RhythmJudgeHot / RhythmJudgeGlow / RhythmJudgeHalo / RhythmCyan`；普通音符与金币音符各带自发光外壳与内芯。
- **动态灯光语言**：每轨一盏点光随击拍加亮（`2.0 + flash·7 + pulse·1.4·energy`）、漏拍闪红；舞台顶射灯随 `beatPhase` 呼吸；8 根均衡器光柱（`eq-bar.glb`，`x=±(2.85+k·0.42)`，`y=0.64`，`z=−6.1`）随奇偶交错的节拍波形缩放；LED 屏材质 `RhythmScreen` 脉动；三主题环境整景各自带程序化自转（迪斯科球 / 切光片、星门 / 空间站环）。
- **辅助线语言**：判定线白色光环 + 命中环（`ring.glb` 命中扩散 / 金币金环）；`#hud-pops` 飘字在屏中下部（`完美 +1040` 金字 / `很好` / `不错` / `漏拍`）。

### 3.3 资产清单（全部原创 CC0 / 已批准 Z-Image Turbo Apache-2.0 等宽松许可，见 `docs/assets-ledger.csv`）

- **Blender 13 GLB（合计 1,647,644 B / 36,912 tris）**：
  - 舞台与机关：`stage.glb`（2,972 tris / 33 物件：舞台台面 + LED 屏 + 幕墙 + 边灯 + 侧塔 + 监控音箱）、`lane.glb`（576，单条音轨带刻度）、`judge-line.glb`（1,380）、`note.glb`（1,068）、`gold-note.glb`（1,492）、`speaker.glb`（1,692）、`truss.glb`（2,756，顶部桁架射灯阵）、`eq-bar.glb`（360）、`ring.glb`（1,672）、`trophy.glb`（3,664，金唱片奖杯）。
  - 三主题整景：`env-neon.glb`（3,796 tris / 迪斯科球 + 射灯 + 音箱塔）、`env-cyber.glb`（3,092）、`env-cosmic.glb`（12,392 / 星门 + 空间站环 + 行星）。
- **ComfyUI 21 张 1024² 贴图（`z_image_turbo_int8_convrot + qwen_3_4b + ae`，15 jobs，Apache-2.0 等宽松许可，输出无使用限制）**：
  - 3 主题 ×（floor / lane / wall）基色 9 张 + 对应 512² 派生法线 9 张（亮度高度场 Sobel，OpenGL Y+）；
  - 3 张主题主视觉挂画 `tex-rhythm3d-art-{neon,cyber,cosmic}.jpg`（用于曲目卡封面与详情卡）；
  - 图标母版 → `icon-512 / icon-192 / icon-maskable-512 / apple-touch-icon`；竖 / 横启动屏 WebP。
- **程序化音频 19 段（numpy + ffmpeg 合成，`assets-src/rhythm3d/audio/compose_tracks.py` + `charts.json`）**：
  - 3 首原创曲目 BGM：`bgm-neon-pulse.mp3`（128 BPM）/ `bgm-cyber-drift.mp3`（140 BPM）/ `bgm-starlight-rush.mp3`（152 BPM），谱面与音轨节拍一一对齐；
  - 16 个 SFX：`sfx-hit-perfect / hit-great / hit-good / miss / empty / gold / combo / life-lost / count / go / win / fail / ui-tap / ui-toggle / ui-confirm / ui-cancel`。
- **合计**：59 项资产 / 8.14 MB（13 GLB 1.65 MB + 21 贴图 3.32 MB + 19 音频 2.76 MB + 4 图标 + 2 启动屏），`sw-assets.json` 59 条，PWA 套件在 soft 13 MB / hard 16 MB 预算内。

### 3.4 色彩与可读性

- 三主题下音符与判定线在 390×844 均清晰可辨：普通音符为高亮白芯 + 主题色外环，金币音符为金色 + 星形光晕，判定线为白色光条 + 双端光球，漏拍音符不残留遮挡。
- 顶栏：左暂停圆钮，中连击数字 + `连击` 小标（50 连以上变金色 `hot`），右得分 + 命中率（青绿）；第二行：曲目 / 速度 / 判定 / 生命（♥ 红色，≤1 心跳动）；第三行进度条（渐变填充）。
- 曲目卡：封面图 + 曲名 + 难度星级 + BPM + 最佳分（`最佳 356,250` 高亮）；选中态主题色描边 + 辉光。
- 结算：大评级 `S+`（主题色渐变）+ 三星 + 新纪录徽标（含顶部 toast「刷新最佳纪录！」）+ 得分 + 四档计数（无尽五档含空拍）+ 再来一次 / 下一首 / 返回菜单（无下一首场景只剩两钮）。
- 全部触控目标 ≥44×44（含菜单顶部图标钮、模式页签、曲目卡、CTA、设置弹层分段按钮、步进按钮、弹层关闭钮、结算按钮）；`adapt:rhythm3d` 63/63 PASS（23 视口逐个实测菜单 / 游玩布局、3 安全区、3 渲染探针、App Feel）。
- 尊重 `prefers-reduced-motion`：关闭镜头摆动 / 光柱大幅脉动 / 飘字动效；`aria-live` 播报得分、连击与结算结果；`role="dialog" aria-modal` 管理弹层焦点。

## 4. 交互规格

1. **主菜单**：三模式页签 + 三曲目卡（点卡实时切换 3D 舞台主题：霓虹夜店 / 复古赛博 / 星门太空，同时刷新详情卡与菜单 BGM）+ 开始演奏 + 玩法 / 设置 / 全屏；每日页签显示今日日期与曲目、无尽页签显示 90 秒 / 5 命说明。
2. **开局**：点「开始演奏」→ 3-2-1 倒计时（`#countdown`，每拍音效）→ 进入演奏；音频首次用户手势解锁（WebAudio + `<audio>` 池）。
3. **打轨**：真实点击 / 触摸三条 `.lane-zone[data-lane=0|1|2]`（Pointer Events，`touch-action:none`），或键盘 `D / F / J`、`1 / 2 / 3`、`← / ↓ / →`；命中即出光环、飘字、点光加闪与触感反馈（`Haptics`）。
4. **节奏时钟**：优先 `AudioContext` 时钟，回退 `performance.now()`；暂停 / 切后台 / 上下文丢失时冻结时钟，恢复不跳拍。
5. **暂停**：HUD 暂停钮或 Esc 或 Android 返回键 → 暂停弹层（继续 / 重开 / 设置 / 返回菜单）；弹层可嵌套打开设置；切后台（`visibilitychange hidden`）与 WebGL 上下文丢失自动暂停。
6. **结算**：通过（`passed`）才写入本地最佳（`rhythm3d.progress.v1`：`songs[id]` / `daily` / `endless` 各自记 score / accuracy / maxCombo / grade / stars / plays）；新纪录显示徽标 + toast；「再来一次」立即重开同曲；「下一首」仅曲目挑战且已通关时出现；「返回菜单」回到对应页签。
7. **每日 / 无尽**：每日 `dailyKey` 写当日最佳不覆盖历史曲目记录；无尽 5 命耗尽即结算，时间到自动结算。
8. **设置**：语言（中文 / English，品牌切为「Beat Lane」）、画质（自动 / 极致 / 高 / 流畅，即时生效并同步 `dataset.quality`）、速度（1 / 2 / 3 / 4）、判定（严格 / 标准 / 宽松）、生命（3 / 5 / 无限）、震动开关、判定偏移（−120 ~ +120 ms，±10 步进）、重置默认；白标 `game-config.js` 与 Studio 导出可覆盖品牌名 / 副标 / 配色 / 玩法参数。

## 5. 屏幕适配

- 竖屏（320×568 → 430×932 / 折叠屏 344×882 / 673×841 / 平板 744×1133 ~ 1024×1366）：主菜单单列（页签 3 等分、曲目卡 3 列等宽网格、CTA 全宽），≤380px 压缩曲目封面高度（64px）与字号避免溢出；演奏 HUD 三行固定在上方，轨道带铺满全宽。
- 横屏（844×390 → 932×430 / 480×320 / 841×673 / 平板 1133×744 ~ 1366×1024）：`max-height: 500px` 触发紧凑菜单（单面板，页签 44px、曲目卡横排 54px 封面、CTA 46px），演奏机位按 `t` 退远并加大竖向视场角，让整座舞台 + 三条音轨 + 判定线 + 出生线全入画。
- 安全区探针：刘海竖屏（390×844 顶 47 底 34）、刘海横屏（844×390 左 47 右 47 底 21）、iPad（820×1180 顶 24 底 20）下 3D 轨道左右边界与判定线 / 出生线内缩在安全区内，HUD（暂停 / 连击 / 得分 / 进度条）避开刘海与底部横条。
- 实测：`npm run adapt:rhythm3d` 63/63 PASS（23 视口 × 菜单 / 游玩 + 3 安全区 + 3 渲染探针 + 7 App Feel + 运行时）。

## 6. 性能与质量门禁

- `npm run shots:rhythm3d`：22 张无头 Edge 截图（390×844@2 主图 `docs/shots/rhythm3d/390x844-ultra.png`），全部 `errors=0`，演奏截图 `vfit=ok`；实测 ultra 档 390×844 演奏：draw calls 约 144、三角面约 1.4 万、贴图 21；宽屏 / 平板演奏 draw calls 约 209–240、三角面约 2.2–3.4 万。
- `npm run smoke:rhythm3d` 19/19 PASS（真实点击开局 / 三主题切卡 / 弹层 / 打轨 Pointer + 键盘 / 暂停 / 托管计分 / 结算 / 重开 / 下一首 / 每日 / 无尽 / 画质三档 / 语言）；`npm run smoke:rhythm3d:pwa` 13/13 PASS（SW 预缓存 66 条：壳层 4 + 构建产物 3 + 59 项原创资产，含图标 / GLB / 贴图 / BGM / SFX / 启动屏；断网 reload 507ms 就绪，离线真实点击开局 → 托管连击 → 暂停 / 继续 → 完整结算）。
- 画质三档：ultra（SSAO + Bloom + SMAA + HDRI）/ high（SMAA + 轻后处理）/ smooth（关闭后处理）；auto 档由 `@games3d/render` governor 按帧率自动降级，`?governor=0` 可锁定。
- 许可门禁：`npm run assets:check` + `npm run compliance` 校验 59 项资产全部登记；Z-Image Turbo 系模型在 `docs/data/model-licenses.csv` 为 approved（本版复用，不新增模型）；禁用 FLUX dev / FLUX.2 klein 9B / Qwen-Image-2.1。

## 7. 验收与遗留（如实标注）

- 已完成：内核单测 32 项、typecheck、vite build、22 张截图矩阵、adapt 63/63、smoke 19/19、PWA 离线 13/13、单文件 HTML 导出与 Studio 第 15 模板接入、examples 套件打包。
- 未验证：真机 iOS / Android 浏览器与 Capacitor 原生壳实机帧率、音频延迟与触感（无真机）；无真实玩家手感 / 判定延迟测试（由 AI 走查与托管回放替代）；Blender / ComfyUI 资产未在低端 GPU 真机复测。
- 已知可继续打磨（不阻塞 0.23.0）：320×568 小屏曲目卡内「最佳分数」文本被省略号截断（可改为更短数字格式）；三首曲目目前均为程序化合成，后续可扩曲库并支持外部谱面导入；键盘 / 手柄映射可再增加自定义键位。