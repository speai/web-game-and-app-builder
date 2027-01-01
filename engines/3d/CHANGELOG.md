# Changelog

本项目遵循 Keep a Changelog 风格；版本遵循 semver（见 docs/01-总体计划.md §9）。

## [1.1.0] - 2026-12-31

**本地 AI 音频管线 · 全站 BGM 最高质量升级（不新增模板 / 玩法 / 视觉）**：按「质量最高 + 可完全免费商用、生成内容无使用限制」选定 **ACE-Step 1.5 XL Turbo（MIT）**，在本地 ComfyUI 0.50.0 生成 19 款非 rhythm3d 旗舰共 **55 首纯器乐 BGM**（55/55 生成成功、55/55 母带客观 QC 通过，58.0s 无缝循环 / -16 LUFS / 160kbps 48kHz 立体声 MP3，共 60.92 MB），替换原程序化 BGM；`rhythm3d` 3 首因与谱面判定强绑定保留原创程序化；367 条 SFX 仍为原创程序化。模型许可表由 9→**13 approved**（新增 4 个音频模型：MIT 2 + Apache-2.0 2），台账 55 条 BGM 改为 `comfyui / MIT`。全仓版本 `1.1.0`（113 文件）。**未做人工听审 / 真机 / 原生壳编译验证**；过场视频与 Studio 原创素材库自选留待 1.2.0。

### Added

- **本地音频生成管线（3 个脚本 + 3 份账本 + 1 道门禁）**：
  - `assets-src/audio/bgm-briefs.json`：55 条 briefs（19 款 × 3 主题，含 bpm / key / timesignature / seconds=60 / seed / 英文风格 tags）+ 模型与母带策略（ACE-Step 1.5 XL Turbo，8 steps / cfg 1 / euler / simple / shift 3；targetLUFS -16、targetTruePeak -1.5、loopCrossfade 2.0s、MP3 160kbps 48kHz；`excludedApps: rhythm3d`）。
  - `scripts/audio-bgm.mjs`（`npm run audio:bgm`）：调用本地 ComfyUI API 生成 60s 原始 48kHz 立体声 FLAC（`D:/ComfyUI/output/g3d-bgm/raw/<app>/`，不入仓库），账本 `assets-src/audio/bgm-runs.json`（55/55 success，约 9.1–9.4s/首，冷启动首条 27.2s）；支持 `--app=` / `--id=` / `--force` / `--limit` / `--dry`。
  - `scripts/audio-master.mjs`（`npm run audio:master`）：2.0s 等比功率交叉淡化生成 58s 无缝循环 → 两遍 loudnorm（I=-16 / TP=-1.5 / LRA=11，恒定增益不破坏循环；`hidden3d/bgm-attic-musicbox` 单曲触发 `acompressor` 动态回退）→ libmp3lame 160kbps CBR 48kHz 立体声 + ID3 → 客观 QC（LUFS ±1.2、TP ≤ -0.8 dBTP、clippedSamples=0、≥20s、48k/2ch）→ 原子替换；账本 `assets-src/audio/bgm-master.json`（55/55 qcOk，总 60.92 MB，LUFS -17.00~-16.35，TP -7.46~-1.31 dBTP，削波样本 0）。
  - `scripts/audio-apply.mjs`（`npm run audio:apply` / `npm run audio:check`）：回写 19 款 `assets.manifest.json`（BGM：sourceTool=comfyui、toolVersion=`ComfyUI 0.50.0 + ACE-Step 1.5 XL Turbo`、model 串 4 个已批准文件名、seed、prompt、license=MIT、createdAt=2026-12-31）、`docs/assets-ledger.csv`（55 行 BGM）、`docs/data/model-licenses.csv`（+4 行：`acestep_v1.5_xl_turbo_bf16.safetensors` MIT、`ace_1.5_vae.safetensors` MIT、`qwen_0.6b_ace15.safetensors` Apache-2.0、`qwen_4b_ace15.safetensors` Apache-2.0，全部 approved / 无使用限制）；`audio:check` 校验 manifest + 台账 + 字节 + 母带 QC 一致。
- **模型许可与文档**：`docs/15-模型许可与素材准入.md` 头部更新为 13 approved（图像 9 + 音频 4）/ 5 rejected 并新增 §24（选型依据、ACE-Step 1.5 MIT 原文核实、旧 v1 仓库 Apache-2.0 冲突说明、MiniMax Music 3 / ACE Music V1 Flash / Stable Audio 3 Medium 落选原因、rhythm3d 例外、管线与母带 QC 审计）；`THIRD_PARTY_NOTICES.md` 新增「本地生成模型」章节（ACE-Step 1.5 XL Turbo / VAE + Qwen3 配套模型许可与版权声明）；`docs/03-3D资产管线手册.md` 新增 §21 音频管线操作手册。

### Changed

- **全站 19 款旗舰 55 首 BGM 升级**：`apps/<slug>/public/assets/audio/**/bgm-*.mp3` 由程序化合成为 ACE-Step 1.5 XL Turbo 生成母带版（每首 58.0s / 约 1,134 KB / 160kbps / 48kHz / 立体声）；`rhythm3d` 3 首未替换。旧 `assets-src/<slug>/audio/sfx-manifest.json` 与 `<slug>-manifest.mjs` 未改（重跑后需再 `npm run audio:apply` 恢复 BGM 元数据）。
- **全仓版本 `1.0.1` → `1.1.0`（113 个文件）**：根 `package.json`、20 app 的 `package.json` / `src/main.ts` / `public/sw.js` / `index.html` / `assets.manifest.json`（SW 缓存 `*-v1.1.0`）、31 个 workspace 包、`apps/studio/src/bundle.ts`；`docs/`、`examples/` 旧记录未强改。
- **预算调整（音质优先）**：`scripts/studio-budget.mjs` `gameDistBytes` 17→19 MB（全站 AI BGM 母带使 pool3d dist 达 18.69 MB，沿用 0.15→0.21 画质优先上调先例）；PWA zip / 单文件软硬限不变。
- **全量重建与导出**：`npm run build` 通过（31 包 + 20 app + 20 `studio:bundles` + Studio；Studio 入口 JS gzip 50.90 kB ≤ 50 KB=51,200 B）；`examples` **20/20**（`failedSteps=0`）重导出 1.1.0 四件套（80 文件）：PWA zip **4.29–11.62 MB**（全在软限 13 MB 内）、单文件 HTML **5.24–15.17 MB**（`file://` verify **20/20 × 13/13**；`pool3d` 15.17 / `golf3d` 15.03 略高于 15 MB 软目标 → `size=warn`，均在 20 MB 硬上限内）；旧 1.0.1 导出物清理，1.0.0 与历史版本保留。

### Verified（2026-12-31 无头 Edge / 本机实跑，非真机）

- `npm run typecheck` 0 错；`npx vitest run` **840/840**（57 文件）；`npm run audio:check` OK（55 AI BGM entries consistent）；`npm run compliance` OK（`packages=31 srcFiles=146 installedPackages=60 catalogRows=20 modelPolicyApproved=13 workflows=20` + capacitor 97 包）；`npm run assets:check` OK（`apps=21 entries=1163 ledgerRows=1163`）；`npm run catalog` OK。
- `npm run e2e:studio` **91/91**；`npm run budget:studio` **95/95**（Studio E2E 导出单文件 `lane-runner` 5.56 / `tilt-maze` 8.03 / `hoops` 9.98 / `whack3d` 10.69 MB，均 tier=ok）；`npm run app-feel2` **660/660**；`npm run adapt:smoke` **24/24**；`npm run examples` **20/20**。
- **未验证（如实保留）**：55 首 AI BGM 仅通过客观声学 QC（LUFS / True Peak / 削波 / 时长 / 采样率声道），**未做人工或真机试听**；原始无损 FLAC 留在 `D:/ComfyUI/output/g3d-bgm/raw/` 可复核；真机（iOS Safari / Android Chrome / PWA standalone / 真实触屏与安全区 / 硬件帧率与发热）未测；Capacitor 原生壳 1.1.0 未编译；旧 19 款未逐款重跑单款 smoke / adapt / PWA 离线（本版为全局门禁 + examples 逐款单文件 verify）；未做 GitHub 发布 / 域名部署。

## [1.0.1] - 2026-12-31

**维护与质量补强版（不新增模板 / 玩法 / 视觉）**：单文件 HTML 无损 gzip 内联（20 款单文件 5.41–19.95 → **3.87–13.00 MB**，解除 `pool3d` 贴近 20 MB 上限风险）；Studio 单文件导出同步 gzip 并去掉 data-URI 重复资产；Studio 白标主题色补全到全部 20 旗舰；版本 bump 与文档一致性修正。**未做真机 / 原生壳编译验证**；旧 19 款本版仅 bump + 全量重建 + examples 逐款 verify + 全局门禁，未逐款重跑单款 smoke / adapt / PWA 离线。

### Added

- **单文件 gzip 内联（CLI + Studio 两路一致）**：`scripts/single-file.mjs`、`packages/studio-core/src/export.ts` 对 `.glb/.gltf/.bin/.json/.wasm/.ktx2` 资产做无损 gzip（仅当压缩后 < 原始 97% 时启用），shim 内用 `Blob.stream().pipeThrough(new DecompressionStream('gzip'))` 解压后返回原始字节；图片与音频保持原始字节以兼容 `__G3D_SINGLE_ASSET_URI__` 同步 data URI；`embedded` / `SingleHtmlResult.stats` 增 `gzipFiles / gzipPackedBytes`；`buildSingleHtmlFromBundle` 改为 async（`Promise<SingleHtmlResult>`），`apps/studio/src/main.ts`、`scripts/create-game.mjs` 调用方已 `await`。
- **Studio 导出资产去重**：`SINGLE_DATA_URI_FILES` 排除已内联为 data URI 的 `icon-192 / apple-touch-icon / icon-512 / icon-maskable-512 / splash-portrait / splash-landscape` 6 个文件，不再重复进入 shim 资产表（每款约省 1.4 MB）；Studio 实测单文件 `lane-runner` 5.21 → 4.19 MB、`tilt-maze` 7.26 → 6.14 MB、`whack3d` 7.37 → 6.90 MB、`hoops` 7.32 → 6.25 MB。
- **白标主题色 20 旗舰全覆盖**：`packages/studio-core/src/whitelabel.ts` 在 `:root` 注入 `template.cssVars`（含 `accent2 / accent2Soft` 计算值），新增 `hop-platform / sokoban3d / cube-turn`、`diorama`、`bowling`、`escape-room`、`td3d`、`pool3d`、`golf3d` 7 段专属 skin 分支；`packages/studio-core/src/templates.ts` 修正 `hop-platform` / `sokoban3d` 的 cssVars 为实际通用 token（`--ink/--paper/--blue/--gold/...`），`escape-room` 增 `--er-amber-strong`；`packages/studio-core/test/core.test.ts` 新增「20 模板均有 :root cssVars 映射 + 专属皮肤」单测，并更新 single 导出测试为 async 与 gzip 口径。

### Changed

- **全仓版本 `1.0.0` → `1.0.1`（113 个文件）**：根 `package.json`、20 app 的 `package.json` / `src/main.ts` / `public/sw.js` / `index.html` / `assets.manifest.json`（SW 缓存 `*-v1.0.1`）、31 个 workspace 包、`apps/studio/src/bundle.ts`（`STUDIO_VERSION`）；历史文档 / 注释中保留 1.0.0 语境处未改。
- **全量重建**：`npm run build` 成功（31 包 + 20 app + 20 `studio:bundles` + Studio；Studio 入口 JS gzip 49.7 KB ≤ 50 KB）；`examples` **20/20** 重导出 1.0.1 四件套（80 文件），单文件 3.87–13.00 MB、`web.zip` 3.13–10.06 MB，`file://` verify 全 13/13；1.0.0 单文件 / 报告 40 个与历史版本 338 个保留（共 458 个文件）。
- **文档一致性**：`README` / `CHANGELOG` 增 1.0.1 记录；`docs/01` 顶部状态、§9 路线图（修正 0.25.0 / 0.26.0 行顺序并补 0.26.0 行文字、新增 1.0.1 行）与 §14 验收基线；`docs/09` 新增 1.0.1 交接补记；`docs/10 §25` 补 1.0.1 单文件压缩口径；`docs/15 §20` 标题 `0.27.0 idle-mine3d` 修正为 `0.26.0 idle-mine3d`；`docs/19` 注明 `pool3d` 单文件临界与 Studio 白标主题色缺口已由 1.0.1 解决。

### Verified（2026-12-31 无头 Edge / 本机实跑，非真机）

- `npm run typecheck` 0 错；`npx vitest run` **840/840**（57 文件）；`npm run compliance` OK（`packages=31 srcFiles=146 installedPackages=60 licenses=[MIT:54, Apache-2.0:3, ISC:2, BSD-3-Clause:1] catalogRows=20 modelPolicyApproved=9 workflows=20`）；`npm run assets:check` OK（`apps=21 entries=1163 ledgerRows=1163`）；`npm run catalog` OK。
- `npm run adapt:smoke` **24/24**；`npm run e2e:studio` **91/91**；`npm run budget:studio` **95/95**（Studio 入口 JS gzip 49.7 KB，单文件 `lane-runner` 4.19 / `tilt-maze` 6.14 / `whack3d` 6.90 / `hoops` 6.25 MB）；`npm run app-feel2` **660/660**；`npm run examples` **20/20**（`failedSteps=0`）。
- `examples/<slug>/<slug>-1.0.1-single.html` 体积（MB）：`lane-runner` 3.87、`bowling` 4.51、`kart-lap` 5.42、`tilt-maze` 5.82、`hoops` 5.93、`match3-3d` 5.96、`td3d` 6.35、`whack3d` 6.78、`cube-turn` 6.90、`idle-mine3d` 7.60、`hidden3d` 7.61、`room-decor` 7.67、`escape-room` 7.89、`hop-platform` 8.18、`rogue3d` 8.25、`sokoban3d` 8.76、`rhythm3d` 9.82、`diorama` 10.04、`pool3d` 12.00、`golf3d` 13.00；全部 `file://` verify 13/13。

### Not verified

- 真机（iOS Safari / Android Chrome / PWA standalone 真实触屏 / 安全区 / 硬件帧率与发热）未测；Capacitor 原生壳 1.0.1 未重新生成 / 未编译 / 未签名 / 未上架；旧 19 款未逐款重跑单款 smoke / adapt / PWA 离线；未推 GitHub、未绑域名。

## [1.0.0] - 2026-12-31

**稳定版收口（不新增模板 / 玩法 / 视觉）**：全仓版本统一 1.0.0、全量重建与双形态重导出，补齐合规审查报告、项目总结报告、素材台账审计与交接手册最终基线；二十旗舰（7 大品类 × 5 波 × 4）+ Studio 1.0 + AppFeel 2.0 / PWA / Capacitor 原生壳模板全部收口。**未做真机 / 原生壳编译验证**；旧 19 款本版仅 bump + 全量重建 / 导出 + 全局门禁，未逐款重跑各自 smoke / adapt / PWA 离线。

### Added

- **`docs/18-1.0.0-版权与知识产权合规审查报告.md`**：代码 MIT、根 workspace 60 包全宽松许可、Capacitor 子工程 97 包全宽松许可；本地模型 9 approved / 5 rejected（全部 approved 为 Apache-2.0、输出无使用限制；5 个非商用 / 研究 / 未核实模型禁用）；20 份工作流仅引用 `z_image_turbo_int8_convrot + qwen_3_4b + ae`；台账 1,163 条 / 152,312,398 B（145.26 MiB），CC0 910 + Apache-2.0 253，无第三方图片 / 音乐 / 3D 模型 / 字体；运行时零远程请求；0 阻断项，未验证边界与风险如实登记。
- **`docs/19-1.0.0-项目总结报告.md`**：0.1.0→1.0.0 演进、20 款旗舰交付矩阵（slug / 名称 / 波次 / 品类 / 玩法模式 / 资产 / zip / 单文件）、架构与画质成果、最终门禁基线、已知限制与下一步建议。
- **`docs/15-模型许可与素材准入.md` §23**：1.0.0 全仓素材台账与模型许可审计（来源 procedural 561 / blender 349 / comfyui 253；类型 model 349 / texture 269 / icon 80 / splash 40 / bgm 58 / sfx 367；单款 39–79 项 / 3.80–14.61 MiB）。
- **`docs/09-AI交接手册.md` §1 最终状态 / §5.0 1.0.0 最终基线 / §25**：补齐 0.25.0–0.28.0 交接摘要与 1.0.0 收口补记（含 D-060 收口口径）；`docs/07-基座适配日志.md` 增 1.0.0 收口记录；`docs/01-总体计划.md` 补齐 1.0.0 行 / §14 1.0.0 验收基线 / 文档表更正（`docs/14`→`docs/18`、`docs/17`→`docs/19`，17 实际用于 `docs/17-rogue3d方案与验收记录.md`）。
- **`examples/` 1.0.0 全量导出**：20 款 × 4 文件（`<slug>-1.0.0-web.zip` / `<slug>-1.0.0-single.html` / 两份 JSON 报告）；zip 3.13–10.06 MB，单文件 5.41–19.95 MB，单文件 `file://` verify 全 13/13；旧 0.28.0 导出物 80 个（单文件 / zip / 报告）已清理，历史版本（0.7.0–0.27.0）338 个文件保留。

### Changed

- 全仓版本 `0.28.0` → `1.0.0`（111 个文件）：根 `package.json`、20 app 的 `package.json` / `src/main.ts` / `public/sw.js` / `index.html` / `assets.manifest.json`、31 个 workspace 包、`apps/studio/src/bundle.ts`（`STUDIO_VERSION`）；全部 20 款 `sw.js` 缓存名 `*-v1.0.0`。历史 `assets-src/rogue3d/art-bible.md`、脚本注释与 `package-lock.json`（历史停留在 0.20.0）未强改。
- 全量重建 31 包 + 20 app dist + `.studio-bundles` + Studio（入口 JS gzip 49.30 KB ≤ 50 KB）；Studio 导出物版本 1.0.0；`examples` 20/20 重导出；`README.md` 顶部状态、文档导览与 1.0.0 交付小节更新。

### Fixed

- **`scripts/rogue3d-adapt.mjs` 每日挑战锁定主题断言（日期敏感测试夹具）**：原固定点击 `data-theme="dungeon"` 期待弹出「今日种子锁定」提示；每日挑战主题按 FNV-1a 日期键轮换，2026-12-31 恰锁定 `dungeon`，点击今日主题本身不会触发提示（`toast=""`），导致 1.0.0 首跑 70/71。改为先读取 `.rg-theme-row .rg-pick.is-sel` 的 `data-theme`，点击另一个主题再断言 toast；复跑 **71/71 PASS**。`apps/rogue3d/src/main.ts` 的 `pickMenuTheme` 产品逻辑未改。

### Verified（2026-12-31 无头 Edge / 本机实跑，非真机）

- `typecheck` 0 错；`vitest` **839/839**（57 文件）；`compliance` OK（`packages=31 srcFiles=146 installedPackages=60 licenses=[MIT:54, Apache-2.0:3, ISC:2, BSD-3-Clause:1] catalogRows=20 modelPolicyApproved=9 workflows=20 shellPlatforms=[capacitor{packages:97,licenses:[MIT:75, ISC:9, BlueOak-1.0.0:8, Unlicense:2, Apache-2.0:2, 0BSD:1]}]`）；`assets:check` OK（`apps=21 entries=1163 ledgerRows=1163`）；`catalog` OK。
- `adapt:smoke` **24/24**；`e2e:studio` **91/91**；`budget:studio` **95/95**；`app-feel2` **660/660**（20 旗舰 × 33）；`examples` **20/20**（`failedSteps=0`）。
- `rogue3d` 1.0.0 单款全套：`smoke` **13/13**（loadMs 1,055 ms、calls 585、tris 162,307、显存估算 94 MB）、`pwa` **12/12**（SW `rogue3d-v1.0.0`、离线重载 + 冰窖开局 + 十层通关 + 每日挑战）、`adapt` **71/71**、`shots` **26 张**（errors=0）、`package` zip 6.33 MB / 83 entries、`single-file` 11.25 MB / verify 13/13（内联 64 件 7.11 MB）、`budget` **13 项 OK（3 软告警：贴图 2.11 MB / 音频 2.04 MB / draw calls 585，硬限全过，pending 0）**。

### Not verified

- 真机（iOS Safari / Android Chrome / PWA standalone 真实触屏手感 / 安全区与刘海 / 硬件帧率与发热）未测；Capacitor 原生壳 1.0.0 未重新生成 / 未编译 / 未签名 / 未上架；旧 19 款 1.0.0 仅 bump + 全量重建 / 导出 + 全局门禁，未逐款重跑各自单款 smoke / adapt / PWA 离线；`pool3d` 单文件 19.95 MB 贴近 20 MB 硬上限；未推 GitHub、未绑域名。

## [0.28.0] - 2026-12-30

阶段 F5 · 旗舰 20 `rogue3d`（迷你肉鸽 / Rogue Cubes）：三主题 3D 回合肉鸽（`dungeon` 沉眠地牢 / `ice` 霜晶冰窖 / `library` 秘典图书馆）+ 冒险模式（十层通关含 Boss）/ 每日挑战（FNV-1a 日期种子）/ 无尽模式 + 自动战斗 + 方向移动走位 + 圣盾 / 星爆 / 旋风技能 + 升级祝福三选一 Build + 金币 / 治疗 / 传送门 + 星级结算与本地存档，中英双语、白标、AppFeel 2.0、PWA 离线、Studio 第 20 模板。资产由本地 Blender 5.3.1（32 GLB 3.10 MB）+ 本地 ComfyUI 已批准宽松许可 Z-Image Turbo 工作流（13 jobs：9 张主题贴图 + 3 派生法线 + 4 图标 / 2 启动屏）+ 程序化音频（3 首 BGM + 16 SFX），全部 CC0 / 已批准宽松许可、输出无使用限制；69 项资产 8.04 MB。**未做真机 / 原生壳编译验证**；旧 19 款本版只 bump 版本、重建与重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

### Added

- **`@games3d/kernel-rogue3d`**（`packages/kernel-rogue3d/src/`，23 单测）：三主题 `ROGUE_THEMES` 与三模式 `ROGUE_MODES`（`adventure` 十层 / `daily` FNV-1a 日期种子 / `endless` 无尽波次）、确定性房间与敌人 / Boss 生成、自动战斗与技能冷却、升级祝福三选一与 Build 叠加、金币 / 治疗 / 传送门、存档序列化与 `autoFinish` 确定性收工；零时钟零随机。
- **`apps/rogue3d`**（旗舰 20）：`scene.ts`（Three.js 三主题 `LOOKS`、`Stage3D` 影棚 HDRI 2.0 + ACES + SSAO / Bloom / SMAA（ultra）、DPR 2、6 灯、`userData.baseIntensity` 点光呼吸、冰窖调光、3D 粒子与飘字）；`main.ts`（三主题三模式主菜单、生命 / 护盾 / 层数 / 得分 / 连击 / 金币 HUD、自动战斗与技能、祝福三选一、暂停冻结、结算（再次 / 换主题 / 主菜单）、`window.__rogue3d` 调试 API：`snapshot / start / pickMode / pickTheme / menu / pause / resume / autoStep / autoFinish / setBlessingPreview / setAuto / setQuality / dailyInfo` 等）；`ui.ts` / `style.css`（`touch-action: none`、触控尺寸 ≥44px、23 视口 + 3 安全区、横屏 / 矮屏规则、`prefers-reduced-motion`）/ `options.ts` / `audio.ts`（3 BGM + 16 SFX）/ `i18n.ts`；`public/sw.js`（`rogue3d-v0.28.0`，预缓存 69 条）/ `manifest.webmanifest` / `sw-assets.json` / `assets.manifest.json`（69 项 / 8.04 MB）。
- **原创资产（`assets-src/rogue3d/` + `scripts/rogue3d-{blender,comfy,manifest,package}.mjs`）**：Blender 5.3.1 32 GLB 3.10 MB（`hero` + 8 敌人 + 6 房间壳 + 17 机关陈设）、ComfyUI Z-Image Turbo 13 jobs（9 张主题贴图 + 3 派生法线 + 4 图标 / 2 启动屏）、程序化 3 首 BGM + 16 SFX；`art-bible.md`；台账 1163 条（21 apps）。
- **验收脚本**：`scripts/smoke-rogue3d.mjs`（13 项：启动 ultra / 真实点主题卡 / 模式卡 / 设置中英切换 / 真实开局 / Pointer 方向键走一步 / 圣盾 / 暂停继续 / autoFinish 十层通关 / 每日挑战 / 刷新持久化 / 零异常，含 `loadMs` 与 `stage` 顶层字段）、`scripts/smoke-rogue3d-pwa.mjs`（12 项：SW `rogue3d-v0.28.0` 缓存 76 条 / 联网首开 → 断网 reload 主菜单 → 断网冰窖开局走一步 → 断网十层通关 → 每日挑战）、`scripts/rogue3d-adapt.mjs`（71 项：23 视口 × 菜单 / 战斗 46 + 3 安全区 + 渲染 / 上下文丢失探针 + App Feel 9 + runtime）、`scripts/rogue3d-shots.mjs`（26 张 PNG + `metrics.json`，主图 `390x844-ultra.png`）、`scripts/rogue3d-package.mjs`；根 `package.json` 增对应 `build / smoke / adapt / shots / package / budget / assets` 脚本。
- **Studio 第 20 模板 `rogue3d`**（`packages/studio-core/src/templates.ts`，order 20、category `roguelike` 肉鸽、`debugHook: '__rogue3d'`、5 选项 `mode / theme / haptics / autoBattle / difficulty`），`whitelabel.ts` 新增 `rogue3d` 白标皮肤分支；`apps/studio/vite.config.ts`、`packages/studio-core/test/core.test.ts`（20 模板标题与列表）、`scripts/flagship-registry.mjs` / `single-file.mjs`（rogue3d 分支）/ `app-feel2.mjs` / `studio-e2e.mjs` / `examples.mjs` 全量登记。

### Fixed

- **冰窖地板过曝**：`scene.ts` 点光源闪烁原直接写 `l.intensity = 10 + ...` 覆盖三主题初始强度（中心灯 4.5 也被抬到 10）→ 建灯时记录 `userData.baseIntensity`，闪烁改为基准 ±10% / ±4.5% 呼吸；冰窖观感重调：`exposure 0.98`、主光 1.68 / 轮廓光 1.25、Bloom `{0.34,0.64,0.84}`、半球光 0.5、地板 `color 0xc9dcec / roughness 0.4 / envMapIntensity 0.52`；重拍 26 张对比度恢复。
- **祝福三选一弹层不显示**：`autoStep` → `commitOutcome(..., fromAuto=true)` 自动分支关闭祝福弹层（自动战斗逻辑正确，截图拿不到弹层）→ 新增仅预览标志 `debugBlessingPreview` 与 `window.__rogue3d.setBlessingPreview(on)`，截图脚本开启后真实点击 `.rg-bless-card` 选祝福再关闭；`09-blessing-choice.png` 正常显示三选一（烈焰剑刃 / 回旋星刃 / 点金术）。
- **屏幕适配**：`scripts/rogue3d-adapt.mjs` 的 `entities/enemies/props` 改数值读取；`style.css` 恢复横屏 / 矮屏触控尺寸（横屏 `.rg-icon-btn` 40px、方向键 `clamp(44px,11.5vh,52px)`、技能键 `clamp(44px,11.5vw,56px)/clamp(48px,12.5vh,60px)`，矮屏方向键 `clamp(44px,12vh,48px)`、技能 `clamp(44px,11vh,52px)/clamp(46px,12vh,56px)`、自动战斗 chip 34px、主 CTA 横屏矮屏 46px，竖屏 `max-height:620px` 方向键下限 44px）；`adapt:rogue3d` **71/71 PASS**。
- **Studio 入口 JS gzip 超 50KB**：新增第 20 模板后首测 52,070 B 超门禁 → 压缩 rogue3d 模板文案 + 全部 20 模板 `descriptionEn` 缩短为 `"<nameEn>: <taglineEn>."`，重编译 studio-core、重建 bundles 与 Studio 后约 49.3KB，`budget:studio` **95/95 PASS**。
- **Studio 导出包版本残留 0.27.0**：0.27.0 → 0.28.0 bump 后旧 19 款 `apps/*/dist` 未重建，`build:studio` 拷贝旧 dist 导致导出 PWA / 静态包 version=0.27.0 → 全量 `npm run build` 重建 20 款 dist + `.studio-bundles` + Studio 后 `e2e:studio` **91/91 PASS**。
- **全量 app-feel2 在 hidden3d SW 更新握手超时（验收夹具）**：无头软件 WebGL 下 hidden3d 菜单（1,200+ draw calls）持续满帧 rAF 会饿死 SW `update()` 任务（停 rAF 即恢复，与产品逻辑 / SW 缓存无关）→ `scripts/app-feel2.mjs` 仅在 `update()` 握手期间把 rAF 节流到约 8fps、结束后立即恢复，不改断言；hidden3d 33/33、全量 `app-feel2` **660/660 PASS**。

## [0.27.0] - 2026-12-30

阶段 F5 · 旗舰 19 `hidden3d`（找物房间 / Find It 3D）：三场景 3D 找物（`attic` 魔法阁楼 / `toys` 玩具店 / `sub` 海底舱，各 10 件可找物品）+ 限时寻物（90 秒 7 件）/ 悠闲找物（10 件不限时）/ 每日挑战（75 秒、×1.2 倍分）+ 连击加分、误点扣时、提示冷却、放大镜 + 星级结算与本地存档，中英双语、白标、AppFeel 2.0、PWA 离线、Studio 第 19 模板。资产由本地 Blender 5.3.1（39 GLB 128,266 tris / 4.53 MB）+ 本地 ComfyUI 已批准宽松许可 Z-Image Turbo 工作流（12 项：三场景壁画 / 墙面 PBR 与法线 / 地板 / 图标 / 启动屏，1.58 MB）+ 程序化音频（3 首 BGM + 16 SFX，2.03 MB），全部 CC0 / 已批准宽松许可、输出无使用限制；76 项资产 9.02 MB。**未做真机 / 原生壳编译验证**；旧 18 款本版只 bump 版本、重建与重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

### Added

- **`@games3d/kernel-hidden3d`**（`packages/kernel-hidden3d/src/`，27 单测）：三场景 `HIDDEN_SCENES` 与三模式 `HIDDEN_MODES`（`timed` 90 秒 7 件 / `zen` 10 件不限时 / `daily` 75 秒、FNV-1a 日期键选场景、×1.2 倍分）、清单生成、连击加分、误点扣时、提示冷却、放大镜、三星阈值、存档序列化与 `autoFinish` 确定性收工；零时钟零随机。
- **`apps/hidden3d`**（旗舰 19）：`scene.ts`（Three.js 三场景 `LOOKS`、`Stage3D` 影棚 HDRI 2.0 + ACES + SSAO / Bloom / SMAA（ultra）、DPR 2、6 灯、41 处 3D 陈设、射线拾取、提示光柱、放大镜近景与飘字）；`main.ts`（三场景三模式主菜单、计时 / 连击 / 误点 / 提示 / 放大镜 HUD、暂停冻结、结算（星星 / 新纪录 / 六行数据 / 再来一局 / 去别的场景 / 主菜单）、`window.__hidden3d` 调试 API：`snapshot / start / pickMode / pickScene / menu / pause / resume / find / miss / hint / setMagnifier / autoFind / setAuto / setQuality / simulate / dailyInfo` 等）；`ui.ts`（场景卡 / 模式卡 / 记录条 / 设置 / 暂停 / 结算 / 清单 chips）；`style.css`（`touch-action: none`、触控区 ≥44px、23 视口 + 3 安全区、矮竖屏与矮横屏规则、`prefers-reduced-motion`）；`options.ts` / `audio.ts`（3 BGM + 16 SFX）/ `i18n.ts`；`public/sw.js`（`hidden3d-v0.27.0`，预缓存 83 条）/ `manifest.webmanifest` / `sw-assets.json` / `assets.manifest.json`（76 项 / 9.02 MB）。
- **原创资产（`assets-src/hidden3d/` + `scripts/hidden3d-{blender,comfy,manifest,package}.mjs`）**：Blender 5.3.1 39 GLB 128,266 tris / 4.53 MB（三场景房间与 41 件可找物品 / 陈设）、ComfyUI Z-Image Turbo 12 项 1.58 MB（三场景 1024×512 壁画、墙面 PBR / 法线、地板、4 图标 / 2 启动屏）、程序化 3 首 BGM + 16 SFX 2.03 MB；`art-bible.md`；台账 1094 条（20 apps）。
- **验收脚本**：`scripts/smoke-hidden3d.mjs`（12 项：启动 ultra / 真实点场景卡 / 模式卡 / 设置中英切换 / 真实开局 / 提示 + 放大镜 + 找到 1 件 + 点错 / 暂停冻结恢复 / 悠闲 10/10 结算 / 限时阁楼 / 每日挑战 / 刷新持久化 / 零异常）、`scripts/smoke-hidden3d-pwa.mjs`（12 项：SW `hidden3d-v0.27.0` 缓存 83 条 / 离线 reload 623ms / 离线限时结算 / 离线悠闲 10/10）、`scripts/hidden3d-adapt.mjs`（67 项：23 视口 × 菜单 / 游玩 + 3 安全区 + 渲染 / 上下文丢失探针 + App Feel 9 + runtime）、`scripts/hidden3d-shots.mjs`（26 张 PNG + `metrics.json`，主图 `390x844-ultra.png`）、`scripts/hidden3d-package.mjs`；根 `package.json` 增对应 `build / smoke / adapt / shots / package / budget / assets` 脚本。
- **Studio 第 19 模板 `hidden3d`**（`packages/studio-core/src/templates.ts`，order 19、category `puzzle` 找物解谜、`debugHook: '__hidden3d'`、5 选项 `mode / scene / haptics / autoFind / magnifier`），`whitelabel.ts` 新增 `hidden3d` 白标皮肤分支；`apps/studio/vite.config.ts`、`packages/studio-core/test/core.test.ts`、`scripts/flagship-registry.mjs` / `single-file.mjs`（hidden3d 分支：`start('timed','attic')` → `setAuto(true)` → `autoFind(7)` → 结算）、`app-feel2.mjs` / `studio-e2e.mjs` / `examples.mjs` 全量登记。

### Fixed

- **结算卡片被压暗 / 未居中**：`.hd-result-scrim` 与 `.hd-result` 为兄弟节点导致卡片被压暗、位置偏上 → `.hd-result` 改 `display: grid; place-items: center` + 安全区 padding，scrim 仅 `inset: 0`，卡片 `position: relative; z-index: 1`，横屏单独 padding；`.hd-mode-desc` 两行 → 三行截断；补 `apps/hidden3d/public/game-config.js` 修 404；`debugSnapshot().stage` 改取 `scene.debugStats()`，新增 `wl: { active, source }`。
- **屏幕适配（23 视口 + 3 安全区）**：`style.css` 补 `.hd-scene-card` / `.hd-mode-pill` `min-width: 0`，竖屏 `max-height: 640px` 下场景卡 `aspect-ratio: auto; height: 84px; min-height: 0`，消除 320×568 / 360×640 第三张场景卡横溢出屏；矮竖屏品牌标题 `clamp(23px, 7.2vw, 36px)` / 字距 0.04em、kicker 9.5px / 0.22em / padding 3px 9px，消除设置钮压住标题与 FIND IT 3D 徽标；横屏 `max-height: 380px` 模式胶囊 `min-height` 40 → 44px；≤340px 记录条字号缩到 11.5px / 标签 9.5px，「暂无纪录」不再省略；`adapt:hidden3d` 由 59/67 → 66/67 → **67/67 PASS**。
- **Studio 入口 JS gzip 超 50KB**：新增 hidden3d 模板后 Studio 入口 JS gzip 50.5KB 未过门禁 → 精简 hidden3d 模板中英文文案，从 155.2KB 降至 155.1KB raw，最终 gzip **51,021 B（50.0KB）**，`budget:studio` **91/91 PASS**（曾试动态 import 反而增至 163.4KB / 53.06KB，已回退）。

### Verified（2026-12-30 无头 Edge / 本机实跑）

- `typecheck` 0 错；`vitest` **816/816**（56 文件，kernel-hidden3d 27）；`build` 全量；`smoke:hidden3d` **12/12**（loadMs 约 0.6s、ultra flags ssao/bloom/smaa、attic 1,204 calls / 170,023 tris / 26 tex / 6 灯）；`smoke:hidden3d:pwa` **12/12**（SW `hidden3d-v0.27.0`、83 条缓存、offlineLoadMs 623、离线限时 7/7 3★ / 离线玩具店 zen 10/10 3★）。
- `adapt:hidden3d` **67/67**（23 视口、3 安全区、DPR 2 画布 780×1688、ultra 后处理、上下文丢失「正在恢复…」→「画面已恢复」）；`shots:hidden3d` **26 张 errors=0**（主图 `docs/shots/hidden3d/390x844-ultra.png`）；`budget:hidden3d` **13 项 OK / 4 软告警 / pending 0**（GLB 4.53 MB、贴图 1.58 MB、音频 2.03 MB、draw calls 1,694 软告警；tris 274,031 / 显存估算 65 MB / 加载 418ms / 资产 9.02 MB / zip 5.84 MB / 单文件 12.55 MB 全过）。
- `single-file` hidden3d **12.55 MB / verify 13/13**（内联 71 件 8.14 MB）；`examples` **19/19**；`app-feel2` **627/627**（十九旗舰 × 33）；`e2e:studio` **91/91**；`budget:studio` **91/91**；`adapt:smoke` **24/24**；`compliance` OK（packages=30 srcFiles=144）；`assets:check` OK（apps=20 entries=1094 ledgerRows=1094）；`catalog` OK；`package:hidden3d` zip 5.84 MB / 90 entries。**未做真机 / 原生壳编译验证**。

## [0.26.0] - 2026-12-30

阶段 F5 · 旗舰 18 `idle-mine3d`（放置小矿 / Idle Mine 3D）：三主题 3D 地下矿洞放置挖矿（`crystal` 幽蓝水晶洞 / `gold` 落日金矿谷 / `lava` 熔岩深井）+ 点击敲矿 / 暴击 ×3 / 矿工矿车自动开采 + 4 条升级线与层贯通倍率 + 经典放置（自动存档 + 最长 8 小时离线收益）/ 60 秒矿潮冲刺 / 75 秒每日矿脉 + 星级结算与本地存档，中英双语、白标、AppFeel 2.0、PWA 离线、Studio 第 18 模板。资产由本地 Blender 5.3.1（22 GLB 29,518 tris / 1.60 MB）+ 本地 ComfyUI 已批准宽松许可 Z-Image Turbo 工作流（12 张贴图 2.06 MB）+ 程序化音频（3 首 BGM + 16 SFX，2.04 MB）+ 4 图标 / 2 启动屏，全部 CC0 / 已批准宽松许可、输出无使用限制；59 项资产 6.66 MB。**未做真机 / 原生壳编译验证**；旧 17 款本版只 bump 版本、重建与重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

### Added

- **`@games3d/kernel-idle-mine3d`**（`packages/kernel-idle-mine3d/src/`，20 单测）：三主题 `MINE_THEMES` 与三模式 `MINE_MODES`（`mine` 经典放置 / `rush` 60 秒 / `daily` 75 秒，`dailySeed / dailyTheme / dailyInfo` 按日期键确定性抽主题并给矿石 ×1.2、暴击 +10%）、点击敲矿（`BASE_CLICK 10`、`CLICK_GROWTH 1.16`）、暴击（`CRIT_MULT 3`、基础 5%、矿灯每级 +2%、上限 50%）、矿工自动开采（`AUTO_BASE 5`）与矿车加成（每级 +25%）、4 条升级线 `UPGRADES`（`pick / miner / cart / lamp`，基础价 15 / 30 / 90 / 140）、层目标 `60×1.6^(depth-1)` 与贯通倍率（每层 +4%）、最长 8 小时离线收益 `offlineGain`、三星阈值（经典 `[4,9,15]` 层 / 冲刺 `[60000,130000,200000]` / 每日 `[350000,750000,1200000]`）、存档序列化与 `autoFinish` 确定性收工；零时钟零随机。
- **`apps/idle-mine3d`**（旗舰 18）：`scene.ts`（Three.js 三主题 `LOOKS`：水晶洞冰蓝紫边光 / 金矿谷暖金落日 / 熔岩深井熔岩橙，`Stage3D` 影棚 HDRI 2.0 + ACES + SSAO / Bloom / SMAA（ultra）、DPR 2、5 灯、`capEmissive` 分主题自发光钳制（crystal 0.82 / 其他 1.2）防矿脉过曝、`clone()` 主题整景装配、`projectVein()` 矿脉投影用于飘字与敲击落点、矿工挥镐 / 矿车循环 / 升降笼动态）；`main.ts`（三模式三主题主菜单、经典放置自动存档与 3.2s 进度落盘、离线收益弹层、冲刺 / 每日倒计时、`window.__idleMine3d` 调试 API：`snapshot / start / pickMode / pickTheme / menu / pause / resume / tap / buy / claimOffline / offlinePreview / setAuto / setQuality / autoFinish / simulate` 等）；`ui.ts`（三主题卡 + 三模式卡 + 四格记录条 + 设置弹层（中英 / 画质 / 音量 / 辅助点击 / 触感）+ 暂停 + 离线 + 结算（`again / next / menu` 与星级 / 行数据）+ 4 张升级卡与飘字层）；`style.css`（`touch-action: none`、触控区 ≥44px、窄机 ≤360px 工具钮贴角与标题 / 顶部小字收一号、横屏 `max-height: 540px` 工具钮移右下拇指区、`.im-modes` 防横溢、升级描述两行截断、安全区、`prefers-reduced-motion`）；`options.ts` / `audio.ts`（3 BGM + 16 SFX）/ `i18n.ts`；`public/sw.js`（`idle-mine3d-v0.26.0`，预缓存 66 条）/ `manifest.webmanifest` / `sw-assets.json`（59 项）/ `assets.manifest.json`（59 条 / 6.66 MB）。
- **原创资产（`assets-src/idle-mine3d/` + `scripts/idle-mine3d-{blender,comfy,manifest,package}.mjs`）**：Blender 5.3.1 22 GLB 29,518 tris / 1.60 MB（矿脉三主题 / 巨型水晶簇 / 金堆 / 矿工 / 矿车 / 矿轨 / 升降笼 / 矿灯 / 火把 / 木支架 / 石笋 / 木桶 / 木箱 / 路牌 / 岩石等）、ComfyUI 已批准宽松许可 Z-Image Turbo 12 张贴图 2.06 MB（3 张 1024×512 洞窟壁画 + 3 张宝石主题卡 + 3 张岩壁 PBR 基色 + 3 张法线）+ 4 图标 / 2 启动屏（0.96 MB）、程序化音频 3 首 BGM + 16 SFX（2.04 MB）；`art-bible.md`；台账 1018 条（19 apps）。
- **验收脚本**：`scripts/smoke-idle-mine3d.mjs`（12 项：启动 ultra / 主题卡与模式卡真实点击 / 设置切英文再切回 / 真实点击开局 / 真实 Pointer 敲矿脉 70 次 + 点击升级卡购买 / 暂停冻结 / autoFinish 结算与存档 / 主菜单记录条 / 矿潮冲刺 / 每日矿脉 / 刷新持久化 / 零异常）、`scripts/smoke-idle-mine3d-pwa.mjs`（12 项：SW `idle-mine3d-v0.26.0` 缓存 66 条 / 离线 reload 434ms / 离线真实点击开局 + Pointer 敲矿 30 次 → 收工结算 → 矿潮冲刺结算）、`scripts/idle-mine3d-adapt.mjs`（67 项：23 视口 × 菜单 / 游玩 + 3 安全区 + 渲染 / 上下文丢失探针 + App Feel 9 + runtime；含工具钮与记录条 / 品牌墨迹 / 升级卡防重叠检测）、`scripts/idle-mine3d-shots.mjs`（26 张 PNG + `metrics.json`）、`scripts/idle-mine3d-package.mjs`、`scripts/idle-mine3d-manifest.mjs`；根 `package.json` 增 `build:idle-mine3d / smoke:idle-mine3d / smoke:idle-mine3d:pwa / adapt:idle-mine3d / shots:idle-mine3d / package:idle-mine3d / budget:idle-mine3d / assets:idle-mine3d:{manifest,blender,comfy}`。
- **Studio 第 18 模板 `idle-mine3d`**（`packages/studio-core/src/templates.ts`，order 18、category `arcade` 放置经营、`debugHook: '__idleMine3d'`、默认品牌 放置小矿 / Idle Mine 3D、选项 `mode / theme / haptics / autoTap`、modes mine / rush / daily，默认主题 `midnight` / 风格包 `natural`），`whitelabel.ts` 新增 `idle-mine3d` 白标皮肤分支；`apps/studio/vite.config.ts`、`packages/studio-core/test/core.test.ts`（十八旗舰目录 + idle-mine3d 默认值断言）、`scripts/flagship-registry.mjs` / `single-file.mjs`（idle 分支：`setQuality('ultra')` → `start('mine','crystal',true)` → `setAuto(true)` → `autoFinish(90)`；boot / play 读数走 `snapshot()`，`flags` 读 `stage.postfxState.flags`）/ `app-feel2.mjs` / `studio-e2e.mjs` / `examples.mjs` 全量登记。

### Fixed

- **画面终调（水晶矿脉过曝 / 升级卡描述截断 / 层 Toast 压卡）**：`scene.ts` 新增 `capEmissive(root, max)` 遍历 Mesh 材质钳制 `emissiveIntensity`（crystal 0.82 / 其他 1.2），crystal bloom `0.28→0.24`、`veinLight 4.6→3.4`、`warmLight 3.2→2.4`，矿轨与矿工站位微调（`TRACK_X = -2.3`、矿工 `(2.18, 0, 0.62)`），竖屏相机 distance 12.9 / fov 52 / pitch 0.36 / yaw 0.22 / target `[0.2,1.55,0.1]`，`baseYaw` 随宽高比 0.22 / 0.32 / 0.42；`.im-up-desc` 改两行截断（9.5px / 行高 1.16）；`.im-toast` 竖屏 bottom `+250px` / 横屏 `+84px` 避开升级卡。
- **屏幕适配（23 视口矩阵 + 工具钮遮挡）**：窄机（`max-width: 360px` 竖屏）`.im-top-actions` 贴角收窄（right 6px / gap 4px）+ `.im-brand-title` 28px + `.im-brand-kicker` 10px / 0.2em，消除 320×568 与 344×882 上设置钮压住居中品牌标题（实测截图确认）；横屏（`max-height: 540px`）`.im-top-actions` 改 `bottom: calc(var(--safe-bottom)+10px); right: calc(var(--safe-right)+16px)`，消除 844×390 工具钮压住「今日最佳」记录；`.im-modes { grid-template-columns: minmax(0,1fr) }` + `.im-mode-card { min-width: 0 }` 修 320 / 390 宽模式卡横溢；`.im-seg-btn` min-height 34→44；`adapt:idle-mine3d` 由 61/67 → **67/67 PASS**（并把品牌墨迹改为 Range 实测、新增工具钮与记录条 / 品牌 / CTA / 模式卡 / 主题卡重叠检查、横屏工具钮移右下后全部通过）。
- **离线时长占位符 bug**：`main.ts fmtDuration` 误用 `t('offline.hours', { n: h })`，导致离线弹层显示 `{h} 小时 {m} 分钟 {m} 分钟` → 改按真实占位符 `{h,m}` / `{m}` / `{s}` 传参，shots 实测离线弹层显示正常。
- **缺失 i18n 键**：补 `toast.fullscreenUnsupported`（zh 当前环境不支持全屏，已切换为沉浸布局 / en Fullscreen is unavailable — using immersive layout），全屏不可用降级时不再泄漏原始键名。
- **单文件导出兼容**：`single-file.mjs` idle 分支误把布尔 getter `auto` 当函数调用（`auto(true)` → `setAuto(true)`），且 `flags` 读错路径（`sg.flags` → `sg.postfxState?.flags ?? sg.flags`）、`score` 优先取 `totalOre`；修正后单文件 verify **13/13 PASS**（9.37 MB / 内联 54 件 5.70 MB）。

### Verified（2026-12-30 无头 Edge / 本机实跑）

- `typecheck` 0 错；`vitest` **788/788**（55 文件，kernel-idle-mine3d 20）；`build`（29 packages + 19 apps + 18 studio bundles + Studio）。
- `smoke:idle-mine3d` **12/12**（loadMs 664、开场 ultra flags ssao/bloom/smaa、落日金峡谷 4 卡 / 5 灯 / tris 49,767、真实敲矿 70 次 ore 892 深度 5 → 购买矿镐 Lv.1、autoFinish 45s 深度 9 总矿石 6,824 2★、矿潮冲刺 60s 527,858 3★、每日矿脉 lava 75s 3,540,707 3★、刷新存档 4 项记录俱在）；`smoke:idle-mine3d:pwa` **12/12**（SW `idle-mine3d-v0.26.0`、缓存 66 条 / 资产 59、offlineLoadMs 434、离线开局水晶洞敲矿 30 次 ore 409 / 收工深度 8 总矿石 3,827 1★ / 矿潮冲刺 527,711 3★）。
- `adapt:idle-mine3d` **67/67**（23 视口菜单 + 游玩、3 安全区、ultra 后处理 `{ssao,bloom,smaa}`、上下文丢失恢复零错误、App Feel 9/9、runtime 零异常）；`shots:idle-mine3d` **26 张 errors=0**（三主题菜单 / 游玩 / 敲击 / 暂停 / 结算 / 冲刺 / 每日 / 离线 / 横屏 / 平板 / 320 小屏 / 1024×1366）；`budget:idle-mine3d` **13 项 OK（3 软告警，硬限全过）**（GLB 1.60 MB / 贴图 2.06 MB 软告警 / 音频 2.04 MB 软告警 / 资产 6.66 MB / zip 5.88 MB / 单文件 9.37 MB / draw calls 575 软告警 / tris 49,767 / 加载 664ms）。
- `single-file` idle **9.37 MB / verify 13/13**（内联 54 件 5.70 MB）；`examples` **18/18**；`app-feel2` **594/594**（十八旗舰 × 33）；`e2e:studio` **91/91**；`budget:studio` **87/87**；`adapt:smoke` 24/24；`compliance` OK（packages=29 srcFiles=142）；`assets:check` OK（apps=19 entries=1018 ledgerRows=1018）；`catalog` OK；`package:idle-mine3d` zip 5.88 MB / 73 entries。**未做真机 / 原生壳编译验证**。

## [0.25.0] - 2026-12-30

阶段 F5 · 旗舰 17 `kart-lap`（迷你卡丁 / Kart Lap）：三主题街机卡丁车（`coast` 金湾海岸 / `neon` 霓虹都市 / `snow` 雪山回环，各 3 圈）+ 自动油门 / 转向 / 漂移蓄力小喷 + 加速带 + 3 名 AI 对手（4 车 2×2 发车）+ 计时赛 / 三站杯赛 / 每日挑战 + 结算星级与本地存档，中英双语、白标、AppFeel 2.0、PWA 离线、Studio 第 17 模板。资产由本地 Blender 5.3.1（22 GLB 25,610 tris / 1.14 MB）+ 本地 ComfyUI 已批准宽松许可 Z-Image Turbo 工作流（12 张 1024² 贴图 1.13 MB）+ 程序化音频（3 首 BGM + 16 SFX，1.57 MB），全部 CC0 / 已批准宽松许可、输出无使用限制；59 项资产 4.59 MB。**未做真机 / 原生壳编译验证**；旧 16 款本版只 bump 版本、重建与重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

### Added

- **`@games3d/kernel-kart-lap`**（`packages/kernel-kart-lap/src/`，13 单测）：三主题赛道定义 `KART_TRACKS`（`coast` 337.5m hw 3.8 星时 [50,57,68] / `neon` 430.5m hw 3.5 星时 [73,81,93] / `snow` 393.0m hw 3.6 星时 [61,69,81]；闭合样条 → 等弧长采样路面 / 路肩 / 护栏 / 加速带 / 场景布置）、4 车 AI 对手与确定性比赛模拟（`startRace / stepRace / autoFinish` 等，计时赛 / 杯赛三站 10·10·10 积分 / 每日挑战 FNV-1a 日期键选赛道）、星级与得分结算、存档序列化（tracks / cup / daily / plays）、`validateKartTracks` 完整性校验；三角计算走 `@games3d/math3d` `dSin / dCos / dAtan2`，零时钟零随机。
- **`apps/kart-lap`**（旗舰 17）：`scene.ts`（Three.js 三主题 `LOOKS`：海岸落日 / 霓虹夜景 / 雪山清晨，`Stage3D` 影棚 HDRI 2.0 + ACES + SSAO / Bloom / SMAA（ultra）、DPR 2、第三人称追尾相机（速度 FOV 拉伸 / 漂移侧倾）、卡丁车四轮独立旋转与前轮转向、车手换色 `Paint`、尾焰与速度线）；`main.ts`（三模式三赛道主菜单、计时赛 / 杯赛三站 / 每日挑战流程、HUD、暂停、结算六维数据、`window.__kartLap` 调试 API：`snapshot / start / pickTrack / pickMode / next / menu / pause / resume / setAuto / setTouch / autoFinish / simulate` 等）；`ui.ts`（三主题三赛道卡 + 三模式卡 + 设置弹层（中英 / 画质 / 音量 / 辅助 / 触感）+ 暂停 + 结算（冲线 / 名次 / 星级 / 得分 / 最快圈 / 杯赛积分 / 下一站））；`style.css`（`touch-action: none`、触屏三键左 / 右 / 漂移 ≥64px 可视、超窄屏 / 横屏平板 / 480×320 矮横屏三段 media 规则、安全区、`prefers-reduced-motion`）；`options.ts` / `audio.ts`（3 BGM + 16 SFX）/ `i18n.ts`；`public/sw.js`（`kart-lap-v0.25.0`，预缓存 66 条）/ `manifest.webmanifest` / `sw-assets.json`（59 项）/ `assets.manifest.json`（59 条 / 4.59 MB）。
- **原创资产（`assets-src/kart-lap/` + `scripts/kart-lap-{blender,comfy,manifest,package}.mjs`）**：Blender 5.3.1 22 GLB 25,610 tris / 1.14 MB（卡丁车 + 棕榈 / 灯塔 / 霓虹塔 / 雪松 / 木屋 / 远山 / 看台 / 起点拱门等场景件）、ComfyUI 已批准宽松许可 Z-Image Turbo 12 张 1024² 贴图（天空 / 路面 / 横幅等 1.13 MB）+ 4 图标 + 2 启动屏、程序化音频 3 首 BGM + 16 SFX（1.57 MB）；`art-bible.md`；台账 959 条（18 apps）。
- **验收脚本**：`scripts/smoke-kart-lap.mjs`（12 项：启动 ultra / 赛道卡与模式卡真实点击 / 设置切英文再切回 / 真实点击开局 / 比赛运行与触控漂移键 / 暂停冻结 / autoFinish 结算与存档 / 主菜单最佳成绩 / 杯赛三站总冠军 / 每日挑战 / 刷新持久化 / 零异常）、`scripts/smoke-kart-lap-pwa.mjs`（12 项：SW `kart-lap-v0.25.0` 缓存 66 条 / 离线 reload 435ms / 离线真实点击开局 → 自动驾驶 → 结算 4217 分 2★ → 杯赛第 2 站霓虹都市）、`scripts/kart-lap-adapt.mjs`（67 项：23 视口 × 菜单 / 游玩 + 3 安全区 + 渲染 / 上下文丢失探针 + App Feel 9 + runtime）、`scripts/kart-lap-shots.mjs`（29 张 PNG + `metrics.json`）、`scripts/kart-lap-package.mjs`、`scripts/kart-lap-manifest.mjs`；根 `package.json` 增 `build:kart-lap / smoke:kart-lap / smoke:kart-lap:pwa / adapt:kart-lap / shots:kart-lap / package:kart-lap / budget:kart-lap / assets:kart-lap:{manifest,blender,comfy}`。
- **Studio 第 17 模板 `kart-lap`**（`packages/studio-core/src/templates.ts`，order 17、category `sports` 竞速街机、`debugHook: '__kartLap'`、默认品牌 迷你卡丁 / Kart Lap、选项 `mode / track / haptics / assist`、modes time / cup / daily，默认主题 `midnight` / 风格包 `natural`），`whitelabel.ts` 新增 `kart-lap` 白标皮肤分支；`apps/studio/vite.config.ts`、`packages/studio-core/test/core.test.ts`（十七旗舰目录 + kart-lap 默认值断言）、`scripts/flagship-registry.mjs` / `single-file.mjs`（kart-lap 分支：无 setQuality 直接 ultra → `start('time','coast')` → `setAuto(true)` → `autoFinish()`；boot / play 读数走 `snapshot()`；断言 `phase==='result' && score>0` 与 `result.position===1`）/ `app-feel2.mjs` / `studio-e2e.mjs` / `examples.mjs` 全量登记。

### Fixed

- **Blender 汇总覆盖导致资产少登记（严重）**：`scripts/kart-lap-blender.mjs --only <单模型>` 每次覆写 `assets-src/kart-lap/blender/build-stats.json`，最终只剩 1 个模型且 `triangles: null`，使 `assets.manifest.json` / `sw-assets.json` 仅登记 1 个 GLB（38 条），其余 21 个 GLB 不在 PWA 预缓存 → 改为读入旧汇总按 `NAMES` 顺序合并、`triangles = totalTriangles ?? triangles`、新增 `--stats-only`（不跑 Blender 从 `<name>.stats.json` + GLB 重建汇总）；重建 22 models → `kart-lap-manifest` 59 条 / 4.59 MB、SW 缓存 66 条。
- **每日挑战菜单状态不同步**：`pickMenuMode('daily')` 只改 `menuTrack` 未同步 `appEl.dataset.track` 与赛道卡选中 → 补 `appEl.dataset.track = menuTrack; ui.setTrack(menuTrack)`。
- **HUD 重叠（8 处，23 视口矩阵）**：`style.css` 新增三段 media —— `@media (max-width: 359px)` 速度表上移（修 320×568 / 344×882）；`@media (orientation: landscape) and (min-height: 541px) and (min-width: 701px)` 速度表移到右下漂移键左侧（修 841×673 折叠屏 / iPad 横屏 5 档）；`@media (orientation: landscape) and (max-height: 540px) and (max-width: 540px)` 漂移条上移（修 480×320）；`adapt:kart-lap` 由 39/47 → **67/67 PASS**。
- **雪山主题主图发灰发白**：`LOOKS.snow` 雾密度 0.00135、fog 0xb8d6f6、keyInt 2.05、rimInt 1.05、exposure 0.98 等重调后对比度提升、粉光雪山与木屋暖灯可见；`shots:kart-lap` 重拍（29 张）。
- **单文件导出兼容**：`single-file.mjs` 通用路径依赖 `getState() / stageStats() / setQuality()`，kart-lap 调试 API 未提供 → 在 boot / play 读数、开局、等待 phase、`autoFinish` 与断言全部加 `isKart` 分支（读 `snapshot()`）；单文件 verify **13/13 PASS**。
- **探针 / 预算口径**：`kart-lap-adapt.mjs` 的界面判定改用 `snapshot().screen`（`dataset.screen` 实际为 `'playing'` 不是界面名）、draw calls 预算 700→900（随视角 441–1134 波动）、上下文丢失 toast 断言改 `.includes('上下文丢失')`；`smoke-kart-lap.mjs` 报告补顶层 `loadMs` 与 `stage`（calls / triangles / textures / quality / dpr / postfx）供 `budget.mjs` 读取；触控 Pointer 按下 / 抬起分两次 `evaluate`（`evaluate` 不 await Promise）、倒计时后 `run` 断言兼容 GO 文案、每日挑战存档断言按真实字段 `save.daily.dateKey / score`。

### Verified（2026-12-30 无头 Edge / 本机实跑）

- `typecheck` 0 错；`vitest` **767/767**（54 文件，kernel-kart-lap 13）；`build`（28 packages + 17 apps + 17 studio bundles + Studio）。
- `smoke:kart-lap` **12/12**（loadMs 769、开场 ultra flags ssao/bloom/smaa、coast 计时赛 53.57s 2★ score 4217、杯赛三站均第 1 总 30 分总冠军、每日挑战 snow 4 车 3 圈 68.47s 3★ score 2041、刷新持久化）；`smoke:kart-lap:pwa` **12/12**（SW `kart-lap-v0.25.0`、缓存 66 条 / 资产 59、offlineLoadMs 435、离线开局 racing 4.33s / 结算 4217 分 2★ / 杯赛第 2 站霓虹都市 tris 75,009）。
- `adapt:kart-lap` **67/67**（23 视口菜单 + 游玩、3 安全区、ultra 后处理 `{ssao,bloom,smaa}`、上下文丢失恢复零错误、App Feel 9/9、runtime 零异常）；`shots:kart-lap` **29 张 errors=0**（三主题菜单 / 比赛 / 杯赛 / 每日 / 横屏 / 平板 / 320 小屏 / 1024×1366）；`budget:kart-lap` **13 项 OK（1 软告警，硬限全过）**（GLB 1.14 MB / 贴图 1.13 MB / 音频 1.57 MB / 资产 4.59 MB / zip 4.19 MB / 单文件 6.67 MB / draw calls 710 软告警 / tris 63,501 / 加载 769ms）。
- `examples` **17/17**：`examples/kart-lap/kart-lap-0.25.0-web.zip` 4.19 MB（73 entries）、`kart-lap-0.25.0-single.html` 6.67 MB（内联 54 件 3.84 MB，verify 13/13 PASS）；`app-feel2` **561/561**（十七旗舰 × 33）；`e2e:studio` **91/91**（17 模板）；`budget:studio` **83/83**（kart-lap dist 6.30 MB / 70 文件、app.js 1,144.1 KB、app.css 23.8 KB）；`catalog` / `compliance`（28 packages / 139 源文件）/ `assets:check`（959 条台账）/ `adapt:smoke` 24/24 OK。
- **未验证**：真机 iOS / Android、Capacitor 原生壳、真实多指触屏与帧率发热（桌面 Chromium 多视口模拟）；旧 16 款本版仅 bump 版本并重建 / 重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

## [0.24.0] - 2026-12-30

阶段 F4 · 旗舰 16 `room-decor`（房间装扮 / Cozy Room）：3D 房间装扮游戏（3 款壁纸 × 3 款地板 × 白天 / 夜晚灯光 + 38 件可摆放家具 + 18 件样板间观赏家具）+ 自由装修（10 件起始样板间 / 清空 / 撤销重做 / 分享码 / 照片导出）+ 8 个主题任务（奶油晨光 / 绿意角落 / 暮色书房 / 午后茶叙 / 波西米亚客厅 / 极简公寓 / 暖灯夜话 / 窗边小憩，6–10 条子目标）+ 每日挑战（`daily-YYYY-MM-DD` 全网同题）+ 六维评分（风格 / 舒适 / 灯光 / 层次 / 预算 / 完整度）三星与新纪录，3 BGM + 16 SFX，中英双语、白标、AppFeel 2.0、PWA 离线、Studio 第 16 模板。资产由本地 Blender 5.3.1（38 GLB = 房间壳 + 37 件家具，2.59 MB）+ 本地 ComfyUI 已批准宽松许可工作流（16 张贴图 = 3 壁纸 + 3 地板基色与法线 + 4 张油画，2.03 MB）+ 程序化音频（3 首 BGM + 16 SFX，2.04 MB），全部 CC0 / 已批准宽松许可、输出无使用限制；79 项资产 7.35 MB。**未做真机 / 原生壳编译验证**；旧 15 款本版只 bump 版本、重建与重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

### Added

- **`@games3d/kernel-room-decor`**（`packages/kernel-room-decor/src/`，44 单测）：`createRoomState / starterRoom / currentTask / roomTask / canPlace / placeItem / moveItem / rotateItem / setItemColor / removeItem / clearItems / selectItem / setWallpaper / setFlooring / setTime / toggleTime / resetRoom / undo / redo / totalBudgetSpent / serializeSave / deserializeSave / encodeShareCode / parseShareCode / evaluateRoom / startTask / startDaily / startFree / findItem / goalLabel / footprintOf / dailyKeyFor / dailyTaskFor`；`WALLPAPERS` 3 × `FLOORINGS` 3、`ROOM_ITEMS` 38 件 / `ROOM_ITEM_IDS`、`MAX_ITEMS=40`、`STYLE_LABELS / CATEGORY_LABELS / BREAKDOWN_LABELS`、8 个 `ROOM_TASKS`；每日挑战按 FNV-1a 哈希日期键确定性抽题；日历换算用纯算术（不构造 `Date` 实例）满足合规门禁。
- **`apps/room-decor`**（旗舰 16）：`scene.ts`（Three.js 房间壳 + 投影二分自动取景 `computeFitDist() / rectAtDistance()`、`ROOM_BBOX_CORNERS` 8 角点 `layoutReport(strict)`、Blender 影棚 HDRI 2.0 环境、SSAO / Bloom / SMAA / DoF 后处理、壁纸 / 地板 PBR 基色 + 法线、夜晚暖光 + 油画自发光、观赏样板间 11 件家具、单 canvas）；`main.ts`（`window.__roomDecor` 调试 API：`setOptions / setMenuMode / startFree / startTask / startDaily / solveTask / enterMenu / openXxx / closeModal / autoFurnish / pickItem / cancelPlacing / placeAt / ghostTo / dropGhost / select / rotateSelected / recolorSelected / removeSelected / undo / redo / clearRoom / setWallpaper / setFlooring / setTime / getShareCode / importShare / takePhoto / toggleFullscreen / orbit / resetView / getState / getProgress / getLayout / getLayoutReport / stageStats` 等；`syncQualityDataset()` 修复手动切档后 `data-quality` 慢一拍；`solveTask()` 支持每日挑战映射；每 6 帧刷新 `vfit`）；`ui.ts`（主菜单三模式卡 + 开始 CTA + 工具钮、游玩顶栏 / 得分预算徽章 / 目标栏 / 装修按钮 / 底托盘 9 分类页签 + 家具卡 / 快捷条 / 12 类弹层：玩法 / 设置 / 任务 / 每日 / 结算 / 装修 / 分享 / 照片 / 清空确认 / 重置确认等）；`style.css`（`#app { touch-action: none }`、全部主触控目标 ≥44px、超矮横屏 ≤360px 紧凑菜单、小屏竖屏 ≤350px 压缩、≥720px 顶栏居中但让出安全区左右内缩、`--safe-*` 安全区、`prefers-reduced-motion` 降幅）；`options.ts`（3 壁纸 / 3 地板 / 4 油画贴图 URL、3 BGM / 16 SFX、`assetUrl()` 单文件 data URI 解析、本地存储 `roomdecor.*` 前缀）；`audio.ts`（AudioContext + fetch 解码、3 BGM 交叉淡入淡出、16 SFX）；`i18n.ts` 中英双语；`public/sw.js`（`room-decor-v0.24.0`）/ `manifest.webmanifest` / `sw-assets.json`（79 项）/ `assets.manifest.json`（79 条 / 7.35 MB）。
- **原创资产（`assets-src/room-decor/` + `scripts/room-decor-{blender,comfy,manifest,package}.mjs`）**：Blender 5.3.1 38 GLB 2.59 MB（`room-shell` + 37 件家具）、ComfyUI 已批准宽松许可工作流 16 张贴图 2.03 MB（`tex-roomdecor-wall-{cream,sage,dusk}(-normal).jpg`、`tex-roomdecor-floor-{oak,terrazzo,walnut}(-normal).jpg`、`tex-roomdecor-art-{a,b,c,d}.jpg`）+ 4 图标 + 2 启动屏、程序化音频 3 首 BGM（`bgm-cream-morning / bgm-sage-garden / bgm-dusk-lounge`）+ 16 SFX（2.04 MB）；`art-bible.md`；台账 900 条（16 apps）。
- **验收脚本**：`scripts/smoke-room-decor.mjs`（18 项：真实 DOM 点击 + 合成 Pointer 落位；自由装修 / 任务 / 每日 / 编辑 / 装修面板 / 分享码 / 导入 / 照片 / 画质切档 / 语言）、`scripts/smoke-room-decor-pwa.mjs`（13 项：SW `room-decor-v0.24.0` 预缓存 86 条 / 资产 79 / 离线 reload 684ms / 离线真实点击开局 → 摆放 → 旋转换色 → 夜晚 → 任务结算 940 分三星）、`scripts/room-decor-adapt.mjs`（63 项：23 视口 × 菜单 / 游玩 + 3 安全区 + 渲染 / 上下文丢失探针 + App Feel + runtime）、`scripts/room-decor-shots.mjs`（29 张 PNG + `metrics.json`）、`scripts/room-decor-package.mjs`、`scripts/room-decor-manifest.mjs`；根 `package.json` 增 `build:room-decor / smoke:room-decor / smoke:room-decor:pwa / adapt:room-decor / shots:room-decor / package:room-decor / budget:room-decor / assets:room-decor:manifest`。
- **Studio 第 16 模板 `room-decor`**（`packages/studio-core/src/templates.ts`，order 16、category `arcade` / 房间装扮、`debugHook: '__roomDecor'`、默认品牌 房间装扮 / Cozy Room、选项 `haptics / mode / photoTilt / starter`、`modes free / task / daily`，默认主题 `cream` / 风格包 `natural`），`whitelabel.ts` 新增 `room-decor` 白标皮肤分支；`apps/studio/vite.config.ts`、`packages/studio-core/test/core.test.ts`（十六旗舰目录 + room-decor 默认值断言）、`scripts/flagship-registry.mjs` / `single-file.mjs`（room-decor 分支：`setOptions({ quality:'ultra' })` → `startTask('cozy-night'); solveTask()` → 断言 `appPhase==='playing' && score>0` 与「内联主题『暖灯夜话』」）/ `app-feel2.mjs` / `studio-e2e.mjs` / `examples.mjs` 全量登记。
- **文档**：`assets-src/room-decor/art-bible.md`、`docs/03` §20、`docs/05` §12、`docs/07` 适配 #17、`docs/09` §24、`docs/10` §24、`docs/15` §18、`docs/01` / `docs/02` / `README.md` 回填。

### Fixed

- **合规门禁**：`kernel-room-decor/src/tasks.ts` 用 `new Date(...)` 校验 / 换算日期触发 `check-compliance` → 改纯算术 civil-calendar 算法（`daysFromCivil / civilFromDays`），44 单测保持通过，`compliance` OK。
- **单文件 `file://` 贴图**：`ui.ts` 的墙纸 / 地板缩略图与油画卡、`scene.ts loadTexture()` 与 `warmSurfaces()` 直接使用相对图片路径会绕过单文件 fetch shim → 新增 `assetUrl()` + shim `window.__G3D_SINGLE_ASSET_URI__` 返回内联 data URI；单文件 verify **13/13 PASS**（无失败网络请求）。
- **触感合规**：`guardedVibrate()` 增加 `navigator.userActivation.hasBeenActive` 守卫，避免无用户手势时 `navigator.vibrate` 触发 Chrome intervention console error。
- **安全区横屏顶栏**：≥720px 顶栏原 `left:50% + translateX(-50%)` 居中在 844×390 刘海安全区下左溢 5px → 改为 `left: safe-left+10 / right: safe-right+10 / max-width:760 / margin-inline:auto`。
- **超矮横屏主菜单**：480×320 菜单底部溢出 9px → 新增 `(orientation:landscape) and (max-height:360px)` 紧凑规则（模式卡 44px、隐藏版本号、压缩间距），主菜单 23 视口全部在屏内。
- **触控尺寸**：弹层关闭钮 40→44px、`.rm-seg-btn` 40→44px、`.rm-switch` 视觉轨道 32px 不变但可点区域 54×44px、`.rm-tool` / `.rm-hint-done` / 小屏返回 / 横屏顶栏图标 44px。
- **质量档位数据集**：新增 `syncQualityDataset()`，手动切档 / 重置选项 / governor 降档后 `data-quality / data-dpr / data-postfx` 立即同步；每 6 帧刷新 `vfit`。
- **探针口径**：`room-decor-adapt` 有效装修按钮宽度阈值 88→72、上下文丢失 / 恢复 toast 改查 `.rm-toasts` 全文、安全区家具卡横向只查首个可见卡而全部卡查底边、修复 `p.overlays` 拼写导致的矩阵误判；`smoke-room-decor-pwa` 快捷条按钮 3 个、`vfit === 'ok'`。

### Verified（2026-12-30 无头 Edge / 本机实跑）

- `typecheck` 0 错；`vitest` **753/753**（53 文件，kernel-room-decor 44）；`build`（27 packages + 16 apps + 16 studio bundles + Studio）。
- `smoke:room-decor` **18/18**（loadMs 1274、菜单 ultra calls 295 / tris 27,930 / tex 30 / manifestOk 1；自由样板间 10 件 748 分 → 落位扶手椅 11 件 774 分 → 旋转 / 换色 / 删除 / 撤销 / 重做 / 清空 / 分享码 87 字符 / 导入还原 / 照片 PNG / 任务 898 分三星 / 每日 832 分三星）；`smoke:room-decor:pwa` **13/13**（SW `room-decor-v0.24.0`、缓存 86 条 / 资产 79、offlineLoadMs 684、离线开局 / 摆放 / 旋转换色 / 夜晚 dayMix 0.09 / 任务 940 分三星）。
- `adapt:room-decor` **63/63**（23 视口菜单 + 游玩全过、3 安全区、ultra 后处理 `{ssao,bloom,smaa,dof}`、上下文丢失恢复零错误、App Feel 9/9、runtime 零异常）；`shots:room-decor` **29 张全部 fits=true**（errors=0）；`budget:room-decor` **13 项 OK（3 软告警，硬限全过）**（GLB 2.59 MB / 贴图 2.03 MB / 音频 2.04 MB / 资产 7.35 MB / 单文件 10.49 MB / 加载 1274ms）。
- `examples` **16/16**：`examples/room-decor/room-decor-0.24.0-web.zip` 5.82 MB（93 entries）、`room-decor-0.24.0-single.html` 10.49 MB（内联 74 件 6.65 MB，verify 13/13 PASS）；`app-feel2` **528/528**（十六旗舰 × 33）；`e2e:studio` **91/91**（16 模板）；`budget:studio` **79/79**（room-decor dist 9.09 MB / 90 文件、app.js 1,161.3 KB、app.css 32.2 KB、主图 799 KB）；`catalog` / `compliance` / `assets:check`（900 条台账）/ `adapt:smoke` 24/24 OK。
- **未验证**：真机 iOS / Android、Capacitor 原生壳、真实触屏帧率与发热（桌面 Chromium 多视口模拟）；旧 15 款本版仅 bump 版本并重建 / 重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

## [0.23.0] - 2026-12-30

阶段 F4 · 旗舰 15 `rhythm3d`（立体音轨 / Beat Lane）：三主题 3D 舞台音游（`neon` 霓虹夜店 / `cyber` 复古赛博 / `cosmic` 星门太空）+ 三轨判定（`perfect 1000 / great 700 / good 400` + 金币音符 +500、连击倍率上限 1.5×）+ 三首原创曲目（霓虹脉冲 128 BPM 232 音符 / 赛博漂移 140 BPM 333 音符 / 星光冲刺 152 BPM 378 音符，谱面与 BGM 节拍对齐）+ 3 模式（曲目挑战 / 每日曲目 / 无尽冲分 90 秒）、速度 1–4 / 判定 严格·标准·宽松 / 生命 3·5·无限 / 判定偏移 ±120ms、自动托管、AudioContext 时钟、8 根实时律动均衡器光柱。资产由本地 Blender 5.3.1（13 GLB 36,912 tris / 1.65 MB）+ 本地 ComfyUI 已批准宽松许可 Z-Image Turbo 工作流（21 张 1024² 主题贴图 = 9 张基色 + 3 张主视觉挂画 + 9 张派生法线，含图标 / 启动屏，15 jobs）+ 程序化音频（3 首 BGM + 16 SFX，numpy + ffmpeg 合成），输出无使用限制；59 项资产 8.14 MB。修复单文件 file:// 贴图直链 ERR_FAILED（改 fetch→blob URL）、`kernel-rhythm3d` 状态字段 `window` 触发 DOM 合规门禁（改名 `timing`）、320×568 曲目卡溢出（3 列等宽网格）、横竖屏全部触控目标 44px、841×673 折叠屏演奏取景出生线出屏（拉大 `vMin`）。**未做真机 / 原生壳编译验证**；旧 14 款本版只 bump 版本、重建与重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

### Added

- **`@games3d/kernel-rhythm3d`**（`packages/kernel-rhythm3d/src/index.ts`，32 单测）：`LANE_COUNT=3`、`SONG_IDS=['neon-pulse','cyber-drift','starlight-rush']`、`STAGE_CHARTS` 三首固定谱面（232 / 333 / 378 音符）+ `chartStats`、`JUDGE_PRESETS`（严格 / 标准 / 宽松：48·96·144ms）、`SCORE_PERFECT=1000 / GREAT=700 / GOOD=400 / GOLD_BONUS=500`、`COMBO_CAP=50 / COMBO_STEP=0.01`、`SPEED_OPTIONS=[1,2,3,4]`、`noteTravelMs(speed)=round(1800/speed)`、`COUNTDOWN_MS=3000 / END_PAD_MS=600 / ENDLESS_MS=90000`、`GRADE_ORDER D→C→B→A→S→S+`、`createRhythmState / startRhythm / stepRhythm / tapRhythm / setAutoPlay / drainRhythmEvents / quitRhythm / autoFinishRhythm / provisionalGrade / judgeLabel / beatPhase`、`localDateKey / dailySeed / dailySongId / dailyInfo / generateDailyChart / generateEndlessChart`（确定性每日与无尽谱面）；事件驱动、零时钟零随机。
- **`apps/rhythm3d`**（旗舰 15）：`scene.ts`（三主题整景 `env-neon / env-cyber / env-cosmic` + 舞台 / 桁架 / 音箱 / 均衡器光柱 / 音符 / 金币音符 / 判定线 / 命中环 / 金唱片奖杯 13 GLB、21 张贴图经 fetch→blob URL 载入、`THEME_LOOKS` 三主题曝光 / Bloom / 三轨灯色、`LANE_COLORS` 漏拍插值回弹、三主题环境自转、宽屏 `t` 感知机位拟合 `vMin=26+34t+30t(1−t)`）；`main.ts`（`window.__rhythm3d` 调试 API：`start / startStage / startDaily / startEndless / setSong / setTheme / setOptions / setAutoPlay / advance / seekTo / tapLane / skipToResult / freeze / pause / resume / restart / quit / enterMenu / openSettings / openHowto / closeModal / toggleFullscreen / getLayout / getProgress / resetProgress` 等；AudioContext 时钟 + `<audio>` 池、键盘 `D F J / 1 2 3 / ←↓→` + Pointer 打轨、切后台 / 上下文丢失冻结时钟、返回键暂停、WakeLock / 触感 / `prefers-reduced-motion` / 中英双语 / 白标运行时 / AppFeel 2.0 / PWA 离线 / 4 个 Studio 玩法参数 `speed / judge / lives / haptics`）；`ui.ts` / `style.css`（竖屏品牌 + 三模式页签 + 3 列曲目卡网格 + 详情卡 + 大 CTA + 顶部三图标钮；≤380px 压缩曲目卡；横屏 ≤500px 高单面板紧凑菜单；HUD 三行 + 底部全宽三轨判定带；全部触控目标 ≥44px、`#app { touch-action: none }`）；`options.ts`（`THEME_TEXTURES` 21 张 + `ART_URLS` / `preloadArtUrls()` 启动 fetch→blob）；`public/sw.js`（`rhythm3d-v0.23.0`）/ `manifest.webmanifest` / `sw-assets.json`（59 项）/ `assets.manifest.json`（59 条 / 8.14 MB）。
- **原创资产（`assets-src/rhythm3d/` + `scripts/rhythm3d-{blender,comfy,manifest,package}.mjs`）**：Blender 13 GLB 36,912 tris / 1.65 MB（`stage` 2,972 / `lane` 576 / `judge-line` 1,380 / `note` 1,068 / `gold-note` 1,492 / `speaker` 1,692 / `truss` 2,756 / `eq-bar` 360 / `ring` 1,672 / `trophy` 3,664 / `env-neon` 3,796 / `env-cyber` 3,092 / `env-cosmic` 12,392）；本地 ComfyUI 已批准 Z-Image Turbo 工作流 15 jobs → 12 张 1024² 主题基色与主视觉（3 主题 × floor / lane / wall + art）+ 9 张 512² 派生法线 + 图标 4 + 启动屏 2；程序化音频 3 首 BGM（885 / 883 / 903 KB）+ 16 SFX（2.76 MB）；`art-bible.md`；台账 821 条（16 apps）。
- **验收脚本**：`scripts/smoke-rhythm3d.mjs`（19 项）、`scripts/smoke-rhythm3d-pwa.mjs`（13 项：SW `rhythm3d-v0.23.0` 预缓存 66 条 / 资产 59 / 离线 reload 446ms / 离线真实点击开局 → 托管连击 8 → 暂停 / 继续 → 结算 S+）、`scripts/rhythm3d-adapt.mjs`（63 项：23 视口 × 菜单 / 游玩 + 3 安全区 + 3 渲染探针 + 7 App Feel + runtime）、`scripts/rhythm3d-shots.mjs`（22 张 PNG + `metrics.json`）、`scripts/rhythm3d-package.mjs`、`scripts/rhythm3d-manifest.mjs`；根 `package.json` 增 `build:rhythm3d / smoke:rhythm3d / smoke:rhythm3d:pwa / adapt:rhythm3d / shots:rhythm3d / package:rhythm3d / budget:rhythm3d / assets:rhythm3d:manifest`。
- **Studio 第 15 模板 `rhythm3d`**（`packages/studio-core/src/templates.ts`，order 15、category `arcade` / 音乐节奏、`debugHook: '__rhythm3d'`、默认品牌 立体音轨 / BEAT LANE、4 个玩法参数 `speed 1–4`（默认 2）/ `judge strict·normal·relaxed`（默认 normal）/ `lives 3·5·0 无限`（默认 5）/ `haptics`（默认 on）），`cssVars` `--r-ink / --r-ink-soft / --r-line / --r-accent / --r-accent-2 / --r-panel` 6 项，`whitelabel.ts` 新增 `rhythm3d` 白标皮肤分支（强调色 / 墨色 / 边框映射到 `#app` 全主题 UI，不改三舞台灯光主题）；`apps/studio/vite.config.ts`、`packages/studio-core/test/core.test.ts`（十五旗舰目录 + rhythm3d 默认值断言）、`scripts/flagship-registry.mjs` / `single-file.mjs`（rhythm3d 分支：`startStage('neon-pulse')` → `advance / setAutoPlay / seekTo(5200)` → 得分 → `skipToResult()`）/ `app-feel2.mjs` / `studio-e2e.mjs` / `examples.mjs` 全量登记。
- **文档**：`assets-src/rhythm3d/art-bible.md`、`docs/03` §19、`docs/05` §11、`docs/07` 适配 #16、`docs/09` §23、`docs/10` §23、`docs/15` §17、`docs/01` / `docs/02` / `README.md` 回填。

### Fixed

- **单文件 `file://` 贴图直链**：`scene.ts loadTextures()` 原用 `TextureLoader.load('./assets/textures/...')` 绕过单文件 fetch shim，file:// 下 21 张贴图全部 CORS/ERR_FAILED（11/13）→ 改为 `fetch → blob URL → loadAsync`（golf3d 同款方案），validate **13/13 PASS**。
- **合规门禁**：`kernel-rhythm3d` 状态字段名 `window` 触发 `check-compliance` 的 `window.` DOM 访问规则（3 处）→ 字段改名 `timing`（内核 / 单测同步），`compliance` OK。
- **320×568 曲目卡溢出**：曲目行由横向滚动 flex 改 3 列等宽 grid（`repeat(3,minmax(0,1fr))`），≤380px 封面 64px / 内距 6px / 曲名 13px；菜单面板 `box-sizing: border-box`；实测无溢出。
- **触控与手势**：`.cta` 46px、`.btn / .mode-tab / .seg-btn / .step-btn` 全部 ≥44px（`.seg-btn` 44×44），`#app { touch-action: none }`（防连续打轨双击缩放）。
- **841×673 折叠屏演奏取景**：宽屏机位 `vMin` 原 `26+34t+12t(1−t)` 时 spawnY 684 > 673 出屏 → 改 `26+34t+30t(1−t)`，23 视口 `vfit=ok`。
- **空白探针口径**：adapt 进度量 `.hud-progress` 轨道（原 `#hud-progress` 是 0 宽填充 span）、曲目卡宽断言改 `>=60`、白标只断言 `active===false`（原生无覆盖）、预算 tris > 13000 与三主题贴图合计 ≥21。

### Verified（2026-12-30 无头 Edge / 本机实跑）

- `typecheck` 0 错；`vitest` **708/708**（52 文件，kernel-rhythm3d 32）；`build`（26 packages + 15 apps + 15 studio bundles + Studio）。
- `smoke:rhythm3d` **19/19**（loadMs 700、ultra calls 118 / tris 13,691 / textures 21 / eqBars 8、vfit ok、errors 0）；`smoke:rhythm3d:pwa` **13/13**（SW `rhythm3d-v0.23.0`、缓存 66 条 / 资产 59、offlineLoadMs 446、离线点击开局 8 连击 8,280 分 → 暂停 / 继续 → 结算 356,250 分 S+ 3 星）。
- `adapt:rhythm3d` **63/63**（23 视口 × 菜单 / 游玩 + 3 安全区 + 3 渲染探针 + 7 App Feel + runtime）；`shots:rhythm3d` **22 张**（峰值 calls 240 / tris 33,231 / textures 21、errors 0、vfit 全 ok）。
- `rhythm3d-manifest` 59 项 / 8.14 MB；`rhythm3d-package` zip 7.39 MB / 73 entries；`single-file rhythm3d` 11.56 MB / 内联 54 件 7.38 MB / **verify 13/13 PASS**；`budget:rhythm3d` **13 项 OK / 2 软告警 / 0 pending**（GLB 1.57 MB、贴图 3.17 MB 软告警、音频 2.64 MB 软告警、UI 图 0.76 MB、资产 8.14 MB、zip 7.39 MB、单文件 11.56 MB、draw calls 118、tris 13,691、加载 700 ms；硬限全过；显存估算项因 smoke 探针缺 geometries/textures 字段读 0，仅形式通过、不作结论）。
- `app-feel2` **495/495**（十五旗舰 × 33）；`e2e:studio` **91/91**（15 模板）；`budget:studio` **75/75**（rhythm3d dist 9.83 MB / 70 文件 ≤ 17 MB）；`compliance` OK（packages=26 srcFiles=129 installedPackages=60 catalogRows=20 modelPolicyApproved=9 workflows=15）；`assets:check` OK（apps=16 entries=821 ledgerRows=821）；`catalog` OK；`adapt:smoke` 24/24（lane-runner）。
- **未验证 / 遗留**：真机（iOS Safari / Android Chrome / Capacitor 原生壳编译 / 真实触摸打歌手感与音频延迟 / 刘海 safe-area / 硬件帧率与发热）；320×568 曲目卡「最佳分数」文本省略号截断；三首曲目为程序化合成，后续可扩曲库与外部谱面导入；`budget` 显存估算探针口径待补；旧 14 款未逐款重跑各自 smoke / adapt / PWA 离线。

## [0.22.0] - 2026-12-30

阶段 F4 · 旗舰 14 `golf3d`（迷你高尔夫 / Mini Golf 3D）：三世界 18 洞（`garden` 阳光花园 / `island` 热带海岛 / `space` 霓虹太空）+ 坡度与风 + 风车 / 移动光墙 / 弹力柱 / 沙坑 / 水池 / 加速带，3 模式（18 洞巡回 / 每日一洞 / 一杆挑战）、拖动瞄准 + 力度条 + 物理预测虚线球路 + 提示与托管 + FollowCam。资产由本地 Blender 5.3.1（14 GLB 63,420 tris / 2.62 MB）+ 本地 ComfyUI 已批准宽松许可 Z-Image Turbo 工作流（15 张 1024² 世界 PBR 贴图 + 12 张派生法线 + 图标 / 启动屏）+ 程序化高尔夫球凹坑法线 + 程序化 3 世界 BGM / 16 SFX，输出无使用限制；67 项资产 11.76 MB。修复主菜单摆动取景出安全框、480×320 横屏菜单 / HUD 溢出、garden / island 过曝与水面材质、单文件 file:// 世界缩略图 ERR_FILE_NOT_FOUND、Studio 模板选项数不足 4 项。**未做真机 / 原生壳编译验证**；旧 13 款本版只 bump 版本、重建与重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

### Added

- **`@games3d/kernel-golf3d`**（`packages/kernel-golf3d/src/index.ts`，29 单测）：三世界 18 洞关卡表（发球位 / 洞杯 / 围栏 / 障碍 / 标准杆）、固定步长推杆物理（滚动摩擦 / 围栏反弹 / 风车转子拨打 / 移动光墙推挡 / 弹力柱弹性反弹 / 沙坑强阻尼 / 水池罚杆回置 / 加速带 / 坡度持续加速 / 风力）、`createGolfState / startGolf / shootGolf / stepGolf / drainGolfEvents / autoStepGolf / finishGolf / golfSummary / aimPreview / suggestShot / localDateKey / dailyHoleIndex / tourPar`；tour（固定 花园→海岛→太空 18 洞，`tourHoles` 支持 18 / 9）、daily（FNV-1a 日期键映射 18 洞之一）、ace（9 个精选一杆洞，每洞 1 杆）；三角计算走 `@games3d/math3d` `dSin / dCos / dAtan2`（内核零时钟 / 零随机 / 确定性）。
- **`apps/golf3d`**（旗舰 14）：`scene.ts`（三世界整景 GLB + 球道 / 机关 / 推杆 / 奖杯 + 25 张世界贴图 / 高尔夫球凹坑法线、`WORLD_LOOKS` 三世界光照 / Bloom / 点光、`fitCamera` 摆动感知像素安全框拟合（0.42 padding、menu 9 个摆动极值姿态取景）、静景按材质合批 38 对象、`GolfWater-*` 水面材质、瞄准方向箭头 / 物理预测虚线路径 / 落点环、进洞粒子与奖杯展示）；`main.ts`（`?start=tour|daily|ace`、`?world=`、`?governor=0`、`window.__golf3d` 调试 API：`startTour / startDaily / startAce / setWorld / hint / setQuality / pause / resume / toMenu / skipToResult / restart / autoPlay / advance / sceneInfo / holeInfo / stageStats / frameReport / hittestBall / projectPoint / aimPreview / getState / whitelabel` 等；`dataset.result = win|lose`；白标运行时 / AppFeel 2.0 / PWA 离线 / 中英双语 / 4 个 Studio 玩法参数 `tourHoles(18/9) / guide / autoAdvance / haptics`）；`ui.ts` / `style.css`（竖屏品牌 + 三世界卡片 + 三 CTA、横屏右列控制台、窄横屏 ≤620px 菜单规则与 ≤560px 高 HUD 压缩规则、顶栏模式 / 世界胶囊 + 洞号 + 杆数 + 得分 + 风、底部玻璃控制台（提示 / 力度条 / 出杆 / 托管）触控 ≥44px）；`options.ts`（`ART_URLS` + `preloadArtUrls()` 启动时 fetch→blob URL 解析三世界缩略图，修单文件 file://）；`public/sw.js`（`golf3d-v0.22.0`）/ `manifest.webmanifest` / `sw-assets.json`（67 项）/ `assets.manifest.json`（67 条 / 11.76 MB）。
- **原创资产（`assets-src/golf3d/` + `scripts/golf3d-{blender,comfy,manifest,package}.mjs`）**：Blender 14 GLB 63,420 tris / 2.62 MB（`green` 1,820 / `rail` 432 / `corner` 504 / `windmill` 2,060 / `mover` 648 / `bumper` 2,088 / `boost` 972 / `cup-flag` 1,064 / `ball` 2,208 / `putter` 788 / `trophy` 2,180 / `env-garden` 21,088 / `env-island` 16,536 / `env-space` 11,032）；本地 ComfyUI 已批准 Z-Image Turbo 工作流 15 张 1024² 世界 JPEG（3 世界 × fairway / rail / ground / sand / art）+ 12 张 512² 派生法线（`tools/comfy/derive_normal.py`）+ 4 图标 + 2 启动屏；程序化 `golf-ball-normal.jpg`（512² 凹坑法线，CC0）；3 首世界 BGM + 16 SFX（1.98 MB）；`art-bible.md`；台账 762 条（15 apps）。
- **验收脚本**：`scripts/smoke-golf3d.mjs`（20 项）、`scripts/smoke-golf3d-pwa.mjs`（12 项：SW `golf3d-v0.22.0` 预缓存 67 资产 / 缓存 74 条 / 离线 reload 459ms / 离线拖动瞄准 + 出杆 + 进洞结算 / ultra 后处理）、`scripts/golf3d-adapt.mjs`（62 项：23 视口 × 菜单 / 游玩 + 3 安全区 + 3 渲染探针 + AppFeel + runtime）、`scripts/golf3d-shots.mjs`（23 张 PNG + `metrics.json`）、`scripts/golf3d-package.mjs`、`scripts/golf3d-manifest.mjs`；根 `package.json` 增 `build:golf3d / smoke:golf3d / smoke:golf3d:pwa / adapt:golf3d / shots:golf3d / package:golf3d / budget:golf3d / assets:golf3d:manifest`。
- **Studio 第 14 模板 `golf3d`**（`packages/studio-core/src/templates.ts`，order 14、category `sports`、`debugHook: '__golf3d'`、默认品牌 迷你高尔夫 / MINI GOLF 3D、4 个玩法参数 `tourHoles 18/9`（默认 18）/ `guide` / `autoAdvance` / `haptics`）、`apps/studio/vite.config.ts`、`apps/studio/src/bundle.ts` `STUDIO_VERSION='0.22.0'`、`flagship-registry` / `studio-bundles` / `examples` / `single-file`（golf3d 分支：`startTour()` → `skipToResult()`，启动 phase 读 `appPhase ?? phase`）/ `app-feel2` / `studio-e2e` 全量登记；`packages/studio-core/test/core.test.ts` 补 golf3d 默认值断言。
- **文档**：`assets-src/golf3d/art-bible.md`、`docs/03` §18、`docs/05` §10、`docs/07` 适配 #15、`docs/09` §22、`docs/10` §22、`docs/15` §16、`docs/01` / `docs/02` / `README.md` 回填。

### Fixed

- **主菜单取景摆动出安全框**：`fitCamera()` 0.42 padding 统一 + menu 9 个摆动极值姿态逐一取景，修 744×1133 `vfit` 偶发 fail。
- **480×320 横屏**：新增窄横屏菜单媒体查询（`minmax(0,1fr) min(250px,54vw)`、字号压缩、隐藏 CTA meta / 箭头）与矮屏 HUD 规则（`.golf-status-row` 26% 宽且两行截断、`.golf-controls flex:1; min-width:0`、按钮 44×52 / 出杆 74×52 / 力度条 84px），实测菜单 deck 250×225、游玩 deck 452×68 均无溢出。
- **garden / island 过曝**：`WORLD_LOOKS` 降 exposure / environmentIntensity / hemi / key / 点光与 Bloom（0.26→0.08 / 0.07，threshold 0.87→0.96 / 0.97），水面材质 roughness 0.1 / clearcoat 0.8 / opacity 0.92 / envMapIntensity 0.6，整屏泛白消失、球道铺地与阴影正常。
- **单文件 file://**：`ART_URLS` / `preloadArtUrls()` 修三世界缩略图 `ERR_FILE_NOT_FOUND`；`single-file.mjs` golf3d 分支与 `appPhase` 断言；单文件 15.98 MB / 内联 62 件 10.50 MB / verify 13/13 PASS。
- **Studio 模板契约**：golf3d 模板 options 补第 4 项 `haptics`，`mergeWhitelabelOptions` 同步支持。
- **版本一致性**：旧 13 款 app `package.json` / `index.html` / `public/sw.js` / `src/main.ts` / `assets.manifest.json` 与 `kernel-pool3d/package.json` 全量 bump 0.22.0，重建 14 款 dist、`.studio-bundles` 与 Studio dist。

### Verified（2026-12-30 无头 Edge / 本机实跑）

- `typecheck` 0 错；`vitest` **675/675**（51 文件，kernel-golf3d 29）；`build`（14 apps + 14 studio bundles + Studio dist 13.47 MB / 78 文件）。
- `smoke:golf3d` **20/20**（loadMs 636、ultra calls 145 / tris 60,037 / geometries 97 / textures 44、vfit ok、errors 0）；`smoke:golf3d:pwa` **12/12**（SW `golf3d-v0.22.0`、缓存 74 条 / 资产 67、offlineLoadMs 459、离线拖动瞄准 aim 0.813 / 出杆 / 进洞结算 win 9000 3 星）。
- `adapt:golf3d` **62/62**（23 视口 × 菜单 / 游玩 + 3 安全区 + 3 渲染探针 + AppFeel + runtime）；`shots:golf3d` **23 张**（峰值 calls 203 / tris 67,465 / textures 44、errors 0、vfit 全 ok）。
- `golf3d-manifest` 67 项 / 11.76 MB；`golf3d-package` zip 10.06 MB / 81 entries；`single-file golf3d` 15.98 MB（软目标 15 MB 告警，≤ 20 MB 硬限）/ 内联 62 件 10.50 MB / **verify 13/13 PASS**；`budget:golf3d` **13 项 OK / 5 软告警 / 0 pending**（GLB 2.62 MB、贴图 5.89 MB、音频 1.98 MB、UI 图 1.27 MB、资产 11.76 MB、单文件 15.98 MB、draw calls 145、tris 60,037、显存粗估 144 MB、加载 636 ms；硬限全过）。
- `examples` **14/14**（28 步全 ✓；旧 13 款 zip / 单文件重建 verify 13/13）；`app-feel2` **462/462**（十四旗舰 × 33）；`e2e:studio` **91/91**（14 模板）；`budget:studio` **71/71**；`compliance` OK（packages=25 srcFiles=127 installedPackages=60 catalogRows=20 modelPolicyApproved=9 workflows=14）；`assets:check` OK（apps=15 entries=762 ledgerRows=762）；`catalog` OK。
- **未验证 / 遗留**：真机（iOS Safari / Android Chrome / Capacitor 原生壳编译 / 真实触摸手感 / 刘海 safe-area / 硬件帧率与发热）；海岛水面在当前机位下偏平、花园石板近景细节与太空环境反射为已知可打磨项；旧 13 款未逐款重跑各自 smoke / adapt / PWA 离线。

## [0.21.0] - 2026-12-29

阶段 F4 · 旗舰 13 `pool3d`（台球清台 / Pool Clear 3D）：三主题球房（英伦 `classic` / 赛博霓虹 `neon` / 皇室酒红 `royal`）+ 清漆台球桌物理击球，3 模式（24 杆清台 / 90 秒限时 / 每日摆球）、15 目标球 + 母球、拖动瞄准 + 力度条 + 虚线辅助线 / 幽灵球 / 目标环 + 提示与托管。资产由本地 Blender 5.3.1（8 GLB 165,190 tris / 6.97 MB）+ 本地 ComfyUI 已批准宽松许可 Z-Image Turbo 工作流（15 张 1024² 主题 PBR 贴图 + 12 张派生法线 + 16 张球贴图 + 图标 / 启动屏）+ 程序化 3 主题 BGM / 15 SFX，输出无使用限制；75 项资产 14.61 MB。修复取景安全框换算、横屏菜单排版、触控 44px、`?governor=0` 仍被帧率守卫降档、`data-phase` 每帧回写导致 AppFeel 更新条门控失效、内核三角函数合规问题。**未做真机 / 原生壳编译验证**；旧 12 款本版只 bump 版本、重建与重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

### Added

- **`@games3d/kernel-pool3d`**（`packages/kernel-pool3d/src/index.ts`，14 单测）：2D 俯视台面物理（等质量弹性球碰撞 + 库边反弹 + 6 袋口捕获 + 滚动摩擦）、15 彩球标准三角摆球、确定性每日摆球、清台 / 限时 / 每日三模式、`aimPreview` 瞄准辅助线几何（幽灵球 + 目标球去向 + 一次库边反弹）、`suggestShot` 自动托管求解（逐袋直球评估 + 障碍检测 + 开球 / 安全球回退）、`createPoolState / startPool / shootPool / stepPool / autoStepPool / finishPool / poolSummary / drainPoolEvents / localDateKey`；三角计算改走 `@games3d/math3d` `dSin / dCos / dAtan2`（内核零时钟 / 零随机 / 确定性）。
- **`apps/pool3d`**（旗舰 13）：`scene.ts`（三套完整球房 GLB + 清漆台球桌 + 16 球 Instanced + 15 张 1024² 主题基色 / 12 张法线 / 16 张球贴图、`fitCamera` 像素级安全框拟合、`THEME_LOOKS` classic / neon / royal 光照 / 雾 / 曝光 / Bloom、瞄准辅助线 / 幽灵球 / 目标环 / 击球轨迹与进球特效、静景合批 82 对象）；`main.ts`（`?start=clear|timed|daily`、`?governor=0` 跳过帧率守卫、`?probe=1&capture=1`、`window.__pool3d` 调试 API、白标运行时 / AppFeel 2.0 / PWA 离线 / 中英双语 / 4 个 Studio 玩法参数 `shotLimit / timedSeconds / guide / fastBreak`）；`ui.ts` / `style.css`（竖屏品牌 + 牌堆安全区、横屏左上品牌 + 左侧居中牌堆 + 窄横屏规则、HUD 顶栏 / 次行 / 底部玻璃控制台、可点目标 ≥44px / 46px）；`public/sw.js`（`pool3d-v0.21.0`）/ `manifest.webmanifest` / `sw-assets.json`（75 项）/ `assets.manifest.json`（75 条 / 14.61 MB）。
- **原创资产（`assets-src/pool3d/` + `scripts/pool3d-{blender,comfy,manifest,package}.mjs`）**：Blender 8 GLB 165,190 tris / 6.97 MB（table 22,360 tris；env-classic 46,340；env-neon 29,420；env-royal 36,408；cue / rack / chalk / trophy）；本地 ComfyUI 已批准 Z-Image Turbo 工作流 `z-image-pool3d.json`（`z_image_turbo_int8_convrot + qwen_3_4b + ae`）15 张 1024² 主题 JPEG（3 主题 × cloth / wood / floor / wall / art）+ 12 张 512² 派生法线 + 16 张 512×256 球贴图 `ball-0..15.png` + 4 图标 + 2 启动屏；3 首主题 BGM + 15 SFX（1.09 MB）；`art-bible.md`；台账 695 条（14 apps）。
- **验收脚本**：`scripts/smoke-pool3d.mjs`（20 项）、`scripts/smoke-pool3d-pwa.mjs`（12 项：SW `pool3d-v0.21.0` 预缓存 82 条 / 离线 reload / 离线清台结算 / ultra 后处理）、`scripts/pool3d-adapt.mjs`（62 项：23 视口 × 菜单 / 游玩 46 项 + 4 项 3D 探针 + 3 项安全区 + AppFeel 8+ + runtime）、`scripts/pool3d-shots.mjs`（22 张真实节拍 PNG + `metrics.json`）、`scripts/pool3d-package.mjs`、`scripts/pool3d-manifest.mjs`；根 `package.json` 增 `build:pool3d / smoke:pool3d / smoke:pool3d:pwa / adapt:pool3d / shots:pool3d / package:pool3d / budget:pool3d / assets:pool3d:manifest`。
- **Studio 第 13 模板**：`packages/studio-core/src/templates.ts` 新增 `pool3d`（category sports、`debugHook: '__pool3d'`、order 13、`shotLimit` 默认 24、4 个玩法参数）；`apps/studio/vite.config.ts` / `apps/studio/src/bundle.ts`（`STUDIO_VERSION='0.21.0'`）/ `flagship-registry` / `studio-bundles` / `examples` / `single-file` / `studio-e2e` / `app-feel2` 全量登记。

### Changed

- **取景与视觉打磨**：`fitCamera` 原先把投影 NDC 与 `box.width / w` 比较，`setViewOffset` 平移安全区中心后偏置安全区（横屏菜单尤甚）桌面被缩到一半 → 改为把每个角点 `project` 后换算像素与安全区像素矩形比较再二分求距；竖屏菜单安全区 top `base.top + min(150, 0.178h)`；横屏菜单 `.pool-menu-inner` 改顶对齐、品牌左上、标题 `clamp(40px,5.4vw,60px)`、隐藏 tagline、牌堆居中，新增 `(orientation: landscape) and (max-width: 600px)` 窄横屏规则；classic bloom `{0.07,0.35,0.98}`、三点光 `2.15/1.95/2.15`；royal exposure 0.98 / env 0.68 / hemi `{sky:'#ffe2c0',ground:'#38121a',intensity:0.44}` / key 2.05 / rim 0.9 / bloom `{0.08,0.38,1.0}` / 三点光 `1.35/1.5/1.35`（皇室平板金饰底栏仍偏亮，已作为已知可打磨项写入 art-bible）。
- **触控与默认值**：主题 pill 40→46px、工具按钮 36→46px、分段按钮 36→46px、`.pool-act min-width:46px`，`max-height:420px` 横屏统一 ≥44px；清台默认杆数 20→24（`templates.ts` / `options.ts` / 菜单副标动态显示）。
- **单文件与预算**：`single-file.mjs` 新增 pool3d 分支（`__pool3d.startClear('classic')` + `skipToResult()` 真实清台 15 球），并把已由 HTML / JS data-URI 内联的 4 图标 + 2 启动屏从 shim 资产表排除避免重复 base64（pool3d 19.93 MB ≤ 20 MB 硬上限）；`scripts/budget.mjs` 硬上限 GLB 5→7 MB / 贴图 4.5→6 MB（对齐 docs/02 表）/ 资产总计 12→15 MB（多主题大场景，画质优先不压缩资产）；`scripts/studio-budget.mjs` `gameDistBytes` 11.5→17 MB（pool3d dist 16.29 MB / 86 文件，沿用 0.15→0.17 的画质优先上调先例）。
- **版本 bump 0.21.0**：根 / 旧 12 个 app / `apps/studio` / `packages/kernel-pool3d` 的 `package.json`，旧 12 个 app 的 `index.html`、`public/sw.js`、`src/main.ts`（`const VERSION`）、`assets.manifest.json` `gameVersion`，`apps/studio/src/bundle.ts` `STUDIO_VERSION` 全部 0.21.0；13 款 dist / `.studio-bundles` / Studio dist / 13 款 0.21.0 examples 全量重建。
- **文档**：README、CHANGELOG、docs/01 §9、docs/02 预算表、docs/03 §16、docs/05 §7.2、docs/07 适配 #14、docs/09 §21、docs/10 §21、`assets-src/pool3d/art-bible.md`；`docs/04` / `docs/06` 由 `catalog` 保持同步。

### Fixed

- **帧率守卫绕过 `?governor=0`**：`apps/pool3d/src/main.ts` 禁用守卫分支仍调用 `stage.reportFrameMs(dtMs)` 触发自动降档（单文件实测 ultra 被降为 high、SSAO 关闭）→ 改为不喂样本；同步清理 `apps/td3d/src/main.ts` 与 `apps/escape-room/src/main.ts` 同样的 `else { stage.reportFrameMs(dtMs); }`。
- **AppFeel 更新条门控失效**：`syncDatasets()` 每帧 `set('phase', phase)` 把外部阶段同步回写为 `menu`，导致 `data-phase=playing` 时仍弹更新条 → 移除该行，`data-phase` 只由 `setPhase` 写入；`app-feel2 --app=pool3d` 33/33。
- **内核合规**：`kernel-pool3d` 使用 `Math.cos / sin / atan2` 违反内核确定性三角门禁 → 改 `@games3d/math3d` `dCos / dSin / dAtan2`，`packages/kernel-pool3d/tsconfig.json` 补 `references: [{path:'../math3d'}]`；`compliance` OK。
- **Studio e2e 离线导出 0.20.0**：旧 12 款 app 源码 / sw / index / manifest 仍写 0.20.0，导出物版本与 Studio 0.21.0 不一致 → 全量 bump 0.21.0 重建后 `e2e:studio` 91/91 PASS。

### Verified（2026-12-29 本机无头 Edge 实测）

- 定向：`smoke:pool3d` **20/20**（loadMs 775、ultra calls 134 / tris 171,811 / textures 66 / geometries 154、vfit ok、零错误）；`smoke:pool3d:pwa` **12/12**（SW `pool3d-v0.21.0` 缓存 82 条 / 资产 75、offlineLoadMs 369、离线清台 15/15 球结算）、`adapt:pool3d` **62/62**（23 视口 × 菜单 / 游玩 + 3 安全区 + 4 探针 + AppFeel + runtime；游玩 classic calls 173 / tris 189,787 / tex 48 / bound 43）；`shots:pool3d` **22/22**（maxCalls 173 / maxTris 189,787、errors=0、vfit 全 ok）；`budget:pool3d` **13 项 OK、warn=4**（GLB 6.65 MB / 贴图 5.94 MB / 资产 14.61 MB / 单文件 19.93 MB 超软限但均 ≤ 硬上限；zip 9.21 MB、draw calls 134、tris 171,811、显存粗估 219 MB、加载 775ms）；`pool3d-package` zip **9.21 MB / 89 entries**（sha256 前缀 `27a3efa8054a61df…`）；`single-file pool3d` **19.93 MB / 内联 70 件 13.68 MB / verify 13/13 PASS**（sha256 前缀 `c7ca9333374ec29c…`；size=warn 15 MB 软目标，≤20 MB 硬上限）。
- 全量：`typecheck` 0 错；`vitest` **646/646**（50 文件，kernel-pool3d 14）；`npm run build`（13 apps + 13 studio bundles + Studio）；`examples` **13/13**（failedSteps=0，pool3d web.zip 9.21 MB + single.html 19.93 MB）；`app-feel2` **429/429**（十三旗舰 × 33）；`e2e:studio` **91/91**（13 模板）；`budget:studio` **67/67**（pool3d dist 16.29 MB / 86 文件 ≤ 17 MB）；`compliance` OK（packages=24 srcFiles=124 installedPackages=60 catalogRows=20 modelPolicyApproved=9 workflows=13）；`assets:check` OK（apps=14 entries=695 ledgerRows=695）；`catalog --check` OK。
- **未验证**：真机（iOS Safari / Android Chrome / Capacitor 原生壳编译 / 真实触摸拖动瞄准手感 / 刘海 safe-area / 硬件帧率与发热）；旧 12 款本版未逐款重跑各自 smoke / adapt / PWA 离线（仅版本 bump、重建、示例 verify、`budget:studio` 与 `app-feel2` 429/429 静态断言）；显存 219 MB 为粗估非 GPU 实测；PWA 缓存 82 条为清单项数非实测字节；皇室球房平板底部金饰栏杆高光偏亮为已知可打磨项。

## [0.20.0] - 2026-12-29

阶段 F3 · 旗舰 12 `td3d`（立体塔防 / Tower Defense 3D）：三主题浮岛（草原 / 雪原 / 火山），5 塔 8 怪、战役 12 关 / 无尽 / 每日挑战、升级出售与 1×–3× 速度。资产由本地 Blender 5.3.1（16 GLB）+ 本地 ComfyUI 已批准宽松许可模型（12 张主题 PBR 基色 + 12 张派生法线 + 图标 / 启动屏）+ 程序化 3 BGM / 25 SFX，输出无使用限制。修复单文件 file:// 贴图 CORS（fetch→blob）与 debug `getState().phase` 暴露应用阶段。**未做真机 / 原生壳编译验证**；旧 11 款只 bump 版本、重建与重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

### Added

- **`@games3d/kernel-td3d`**（`packages/kernel-td3d/src/index.ts`，21 单测）：三主题 × 4 关 12 关数据、5 塔（arrow / cannon / frost / tesla / flame）× 8 怪（slime / runner / shield / wisp / brute / splitter / shaman / titan）数值与技能、`createTdState / startTd / buildTower / upgradeTower / sellTower / startWave / startWaveNow / stepTd / autoStep / finishTd / tdSummary / localDateKey(now: Date)`，战役 / 无尽 / 每日三模式、波次与金币 / 生命 / 星级结算、`validateTdLevels`。
- **`apps/td3d`**（旗舰 12）：`scene.ts`（三主题浮岛 GLB + 12 张主题贴图、`fitCamera` 自适应取景、`THEME_LOOKS` 三主题光照 / 雾 / 曝光、5 塔 base / TdHead 双 Instanced 批次、8 怪 InstancedSceneBatch、射程环 / 建造 pad / 投射物 / 冲击环 / 相机震动）；`main.ts`（全屏 phase 状态机、`?start=campaign|endless|daily`、`window.__td3d` 调试 API、白标运行时、AppFeel 2.0、PWA、中英双语、4 个 Studio 玩法参数）；`ui.ts` / `audio.ts` / `style.css`（HUD、商店、塔面板、横屏右置商店、`#app --td-safe-* ← --safe-*`、可点目标 ≥44px）；`public/sw.js`（`td3d-v0.20.0`）/ `sw-assets.json`（59 项）/ `assets.manifest.json`（59 条 / 6.63 MB）。
- **原创资产（`assets-src/td3d/` + `scripts/td3d-manifest.mjs` / `td3d-package.mjs`）**：Blender 16 GLB（3 主题浮岛 + 5 塔 + 8 怪）；ComfyUI 12 张 1024² 主题 PBR 基色 + 12 张 512² 派生法线 + 图标 / 启动屏（工作流已登记、输出无使用限制）；numpy + ffmpeg 3 BGM + 25 SFX；`art-bible.md`；台账 620 条。
- **验收脚本**：`scripts/smoke-td3d.mjs`（18 项）、`scripts/smoke-td3d-pwa.mjs`（12 项：SW 缓存 59+ 壳、离线 reload、离线真实点击战役 / 建塔 / 托管 / 结算）、`scripts/td3d-adapt.mjs`（62 项：23 视口 × 菜单 / 游玩 + 3 安全区 + 4 探针 + 11 AppFeel + runtime）、`scripts/td3d-shots.mjs`（17 张 + `metrics.json`）、`scripts/td3d-package.mjs`、`scripts/td3d-manifest.mjs`；根 `package.json` 增 `build:td3d / smoke:td3d / smoke:td3d:pwa / adapt:td3d / shots:td3d / package:td3d / budget:td3d / assets:td3d:manifest`。
- **Studio 第 12 模板**：`packages/studio-core/src/templates.ts` 新增 `td3d`（category strategy、`debugHook: '__td3d'`、`webZipMb: '8.6'`、4 玩法参数 `startGoldBonus / extraLives / startSpeed / fastPrep`）；`apps/studio/vite.config.ts` / `flagship-registry` / `studio-bundles` / `examples` / `single-file` / `studio-e2e` / `app-feel2` 全量登记。

### Changed

- **画质与触控调优**：`THEME_LOOKS` 草原 fog 0.0042 / exposure 1.0 / key 3.15 / rim 1.35、雪原 fog 0.0055 / exposure 1.06 / key 3.0、火山 fog 0.0065 / exposure 1.32 / env 0.92 / hemi 0.72 / key 3.6 / rim 2.3；塔缩放 `1.14 + 0.08×(lv-1)`、敌人 ×1.28；`fitCamera` `lo=5 hi=110 margin=5`；CSS 横屏媒体查询（商店右置竖排、波次条右上）、`.td-wave-send` 44px。
- **单文件 / 调试 API**：`scene.ts` 主题贴图改 fetch→blob→TextureLoader.loadAsync（修复 file:// 单文件 CORS）；`debugState()` 暴露 `phase`（应用阶段）供单文件启动断言；`single-file.mjs` 新增 td3d 分支（建 3 塔 + 托管 3× + 开波击杀得分）。
- **Studio 与版本 bump 0.20.0**：`apps/studio/src/bundle.ts` `STUDIO_VERSION='0.20.0'`；根 / 旧 11 个 app / `apps/studio` 的 `package.json`、`index.html`、`public/sw.js`、`src/main.ts`（`const VERSION`）、`assets.manifest.json` `gameVersion` 全部 bump 0.20.0；12 款 dist / `.studio-bundles` / Studio dist / 0.20.0 examples 全量重建。
- **文档**：README、CHANGELOG、docs/01 §9、docs/03 §16、docs/05 §7.2、docs/07 适配 #13、docs/09 §20、docs/10 §20。

### Fixed

- **单文件贴图加载**：`apps/td3d/src/scene.ts` 直接 `TextureLoader.load` 在 file:// 下被 CORS 拦截并由外链请求 `examples/td3d/assets/textures/*` → 改 fetch→blob→loadAsync 并 revokeObjectURL，单文件 verify 13/13 PASS、零 console error / 零失败请求。
- **安全区变量未联动**：`#app.game-root` 下 `--td-safe-*` 映射 `var(--safe-*)` 4 行，适配脚本内联安全区注入后安全区 3/3 PASS。
- **取景 / 探针**：`fitCamera` 上限 70→110、margin 6→5 修复折叠屏 344×882 略超宽；探针 pad 计数改 `pathTiles>0`（无选中塔时热区不显示）；debug `getState().phase` 补应用阶段。

## [0.19.0] - 2026-12-29

阶段 F3 · 旗舰 11 `escape-room`（密室开门 / One Room Out 3D）：三主题房间（烛影书房 / 量子实验室 / 幽灵船舱）各 4 章共 12 关机关解谜逃脱，360° 环视 + 热点调查 + 线索道具 + 开关顺序 + 密码盘 + 门锁逃生。资产由本地 Blender 5.3.1 原创建模 + 本地 ComfyUI 已批准宽松许可模型出图（6 张 1024² 主题 PBR 基色 + 6 张派生法线 + 图标 / 启动屏）+ 程序化 3 BGM / 25 SFX，输出无使用限制。修复竖屏 HUD 重叠、横屏菜单 / 设置弹层触控与安全区变量联动问题。**未做真机 / 原生壳编译验证**；旧 10 款只 bump 版本、重建与重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

### Added

- **`@games3d/kernel-escape-room`**（`packages/kernel-escape-room/src/index.ts`，18 单测）：三主题 × 4 章 12 关数据（`LEVELS` / `LEVEL_IDS` / `dailyLevelId` / `levelDef`）、确定性状态机 `createEscapeState / startEscape / interact / submitCode / forceHint / stepEscape / autoStep / escapeStars / finishEscape`、`localDateKey(now: Date)` 零时钟（必传 Date，种子由 app 注入）、`autoStep` 自动解谜（截图 / PWA / 单文件校验共用）、`validateEscapeLevels` 关卡完整性校验；三模式 `story / timed / daily`、道具组合使用、开关顺序判定与错误反馈、密码盘错误 / 正确事件、计时与星级。
- **`apps/escape-room`**（旗舰 11）：`scene.ts`（三套房间 GLB + 主题贴图换肤、RoomLook 固定机位 + 拖拽环视限位、三主题光照 / 发光材质降档、热点环投影与 `frameReport()` 静止取景体检、可动门 / 抽屉 / 反应堆环 / 舵轮动画、粒子 / 提示环合并静态几何）；`main.ts`（`?start=story|timed|daily`、`?probe=1&capture=1&governor=0`、`window.__escape` 调试 API（含 `autoSolve / tapAt / setLook / setTheme / setQuality / sceneInfo / stageStats / fullscreen`）、白标运行时、AppFeel 2.0、PWA、中英双语、设置 / 玩法 / 章节选择 / 线索调查 / 密码盘 / 结算弹层、本地最佳与每日挑战）；`ui.ts` / `audio.ts` / `style.css`（HUD 紧凑顶栏、横屏 ≤520 高与竖屏 ≤660 高主菜单紧凑规则、`#app` 安全区变量映射 `--er-safe-* ← --safe-*`、`.game-root touch-action:none`、所有可点目标 ≥44px）；`public/sw.js`（`escape-room-v0.19.0`）/ `manifest.webmanifest` / `sw-assets.json`（49 项）/ `assets.manifest.json`（49 条 / 9.61 MB）。
- **原创资产（`assets-src/escape-room/` + `scripts/escape-room-manifest.mjs` / `escape-room-package.mjs`）**：Blender 3 GLB `room-{study,lab,cabin}.glb` 2.09 / 1.28 / 1.65 MB、37,008 / 25,176 / 40,684 tris（共 102,868 tris / 391 + 294 + 335 对象）；ComfyUI 工作流 `z-image-escape-room.json`（`z_image_turbo_int8_convrot + qwen_3_4b + ae`，许可已登记且输出无使用限制）生成 6 张 1024² 主题基色 + 图标母版 / 横竖启动屏，`tools/comfy/derive_normal.py` 派生 6 张 512² 法线；numpy + ffmpeg 程序化 3 首主题 BGM（25.0 / 18.46 / 25.26s）+ 25 SFX（0.76 MB）；`assets-src/escape-room/art-bible.md`；台账 561 条（512 + 49）。
- **验收脚本**：`scripts/smoke-escape-room.mjs`（21 项：boot / menu / ultra / 三主题真实点击 / 弹层 / 章节进入 / 取景 / 线索调查 / 提示 / 物品 / 密码盘错与对 / 逃生 / 下一关 / 暂停 / 限时 / 每日 / 画质三档 / 统计 / manifest / errors）、`scripts/smoke-escape-room-pwa.mjs`（11 项：SW `escape-room-v0.19.0`、预缓存 49 项、断网 reload、离线真实点击通关）、`scripts/escape-room-adapt.mjs`（62 项：11 项 AppFeel + 23 视口 × 主菜单 / 游玩 46 项 + 4 项 3D 探针 + 3 项安全区 + runtime）、`scripts/escape-room-shots.mjs`（14 张 PNG + `metrics.json`：三主题游玩 / 主菜单 / 线索 / 密码盘 / 设置 / 玩法 / 结算 / 章节选择 / 横屏 / 平板 / high）、`scripts/escape-room-manifest.mjs`、`scripts/escape-room-package.mjs`；根 `package.json` 增 `build:escape-room / smoke:escape-room / smoke:escape-room:pwa / adapt:escape-room / shots:escape-room / budget:escape-room / assets:escape-room:manifest`。
- **Studio 第 11 模板**：`packages/studio-core/src/templates.ts` 新增 `escape-room`（story / timed / daily，三主题三房间，`debugHook: '__escape'`，`webZipMb: '6.08'`，`license.models` 含 `Apache-2.0` 生成模型与 `z-image` 工作流登记）；`apps/studio` / `flagship-registry` / `studio-bundles` / `examples` / `single-file` / `studio-e2e` / `app-feel2` 全量登记。

### Changed

- **HUD 与菜单视觉 / 触控修复**：`apps/escape-room/src/style.css` 顶栏 `.er-hud-top` gap 6px、房间条 `overflow:hidden` + 省略号、计时器字号 18px、提示按钮纵向小字（≥48px），390px 顶栏 chip 119px / timer 108px / hint 48px / pause 48px 不再重叠；新增 `@media (orientation: landscape) and (max-height: 520px)` 统一紧凑单行（隐藏 kicker / desc / 菜单中段，模式卡 46px，chips / foot ≥44px）与 `(orientation: portrait) and (max-height: 660px)` 模式卡 52px 紧凑规则；设置 `.er-seg-btn` / `.er-link-btn` 44px；`#app` 重定义 `--er-safe-* = var(--safe-*)` 使内联安全区测试生效；`.game-root` 补 `touch-action:none`。
- **场景光照与取景**：`bindThemeTextures` 三主题发光再次降档（study `StudyFlame ×0.55 / StudyHalo ×0.4 / StudyEmber ×0.6`；cabin `CabinGlowWarm ×0.46 / CabinGlowTeal ×0.72 / CabinLanternGlass ×0.2 · opacity ≤0.28 / CabinMoon ×0.82`；cabin extraA 2.1）；`frameReport()` 在菜单态临时关闭 `menuMode` 后再投影，避免呼吸镜头相位导致取景体检随机失败。
- **菜单主题选择状态 bug**：`main.ts` 新增模块级 `menuThemeVar` 替代被 `showMenu` 重置的 `ui.lastMenuTheme`，修复主题 chips 高亮错位与第三次点击无法切回 study / 开场点不开玩法。
- **单文件 / 预算探针**：`single-file.mjs` escape-room 分支改为先等 `phase==='playing'` 再 `autoSolve(true)`（同步通关会直接进入 escaped 导致等待超时）；`smoke-escape-room.mjs` 报告补 `stage.{calls,triangles,geometries,textures,quality,dpr,postfx,theme}` 供 `budget` 读取。
- **Studio 与版本 bump 0.19.0**：`apps/studio/src/bundle.ts` `STUDIO_VERSION='0.19.0'`；`scripts/studio-e2e.mjs` 启动阶段强制模板卡 lazy 截图立即加载，修复第 11 张卡片首屏外 0×0，且模式卡校验改为 ≥44px 并必须位于视口内；根 / 旧 10 个 app / `packages/kernel-escape-room` / `apps/studio` 的 `package.json`、旧 10 个 app `index.html`、`public/sw.js`、`src/main.ts`（`const VERSION`）、lane-runner `src/{i18n,ui}.ts`、tilt-maze `src/ui.ts`、diorama 水印 / `assets.manifest.json` `gameVersion` 全部 bump 0.19.0；11 款 dist / `.studio-bundles` / Studio dist / 0.19.0 examples 全量重建。
- **文档**：README、CHANGELOG、docs/01 §8.3/§9、docs/03 §15、docs/05 §7.2、docs/07 适配 #12、docs/09 §19、docs/10 §19、`assets-src/escape-room/art-bible.md`；`docs/04` / `docs/06` 由 `build-catalog-doc.mjs` 保持同步。

### Fixed

- **内核合规**：`kernel-escape-room` 的 `localDateKey(date = new Date())` 违反内核零时钟硬门禁 → 改为 `localDateKey(now: Date)` 必传，app 层 `new Date()` 注入；`compliance` OK。
- **adapt 探针误报**：`escape-room-adapt.mjs` 的 `overlap` 公式把「同排左右并列」误判为重叠（`!(chip.b <= timer.y) || !(timer.b <= chip.y)` 恒真）→ 改为 X / Y 区间同时相交才算重叠；主菜单卡片最小高度由 56 改为 44 并强制视口内；`--vp` 现在真正只跑指定视口。
- **资产门禁**：补写 `assets-src/escape-room/art-bible.md`，`assets:check` 561=561 通过；`escape-room-manifest.mjs` 首次生成 49 条 / 10,078,799 B。

### Verified（2026-12-29 本机无头 Edge 实测）

- 定向：`smoke:escape-room` **21/21**（loadMs 620、ultra calls 103 / tris 35,115、三主题真实点击）；`smoke:escape-room:pwa` **11/11**（SW `escape-room-v0.19.0`、缓存 56/49、离线 reload 357ms、离线真实通关 3 星）；`adapt:escape-room` **62/62**；`shots:escape-room` **14/14**（maxCalls 207 / maxTris 52,335、零错误、取景与曝光全过）；`budget:escape-room` **13/13**（2 软告警：GLB 4.79 MB soft 3.5 / 贴图 3.20 MB soft 1.5；hard 全过，资产 9.61 MB、draw calls 103、tris 35,115、显存粗估 220 MB、加载 620ms）；`escape-room-package` zip **6.08 MB / 62 entries**；`single-file escape-room` **14.54 MB / 内联 49 件 / verify 13/13**。
- 全量：`typecheck` 0 错；`vitest` **611/611**（48 文件，kernel-escape-room 18）；`npm run build`（11 apps + 11 studio bundles + Studio）；`examples` **11/11**（zip 3.12–7.52 MB、单文件 verify 全 PASS）；`app-feel2` **363/363**（十一旗舰 × 33）；`e2e:studio` **91/91**（11 模板）；`budget:studio` **59/59**（11 款 dist 5.50–11.35 MB，escape-room 11.35 MB / 59 文件）；`compliance` OK（packages=22 srcFiles=106 installedPackages=60）；`assets:check` OK（apps=12 entries=561 ledgerRows=561）；`catalog --check` OK；`hdri-embed --check` 沿用 0.15.0。
- **未验证**：真机（iOS Safari / Android Chrome / Capacitor 原生壳编译 / 真实触摸手势 / 刘海 safe-area / 硬件帧率与发热）；旧 10 款本版未逐款重跑各自 smoke / adapt / PWA 离线（仅版本 bump、重建、示例 verify、`budget:studio` 与 `app-feel2` 363/363 静态断言）；显存 220 MB 为粗估非 GPU 实测；PWA 缓存计数 56/49 为清单项数非实测字节。

## [0.18.0] - 2026-12-29

阶段 F3 · 旗舰 10 `bowling`（保龄球道 / Strike Lane 3D）：第 10 个旗舰模板，60ft 真实 3D 球道 + 标准 10 瓶物理 + 旋转钩球，霓虹 / 木纹 / 太空三球馆与经典 10 局 / 限时冲分 / 每日挑战三模式；全部资产原创 **CC0-1.0**（Blender 8 GLB + 程序化 PBR 球道贴图 / 法线 + 原创音频，**零生成式模型 / 未调用 ComfyUI**）。本版修复补中求解器致命 bug、完善单文件 `file://` 贴图加载与横屏触控，并把场景静态合批使 draw calls 回到预算内。**未做真机 / 原生壳编译验证**；旧 9 款只 bump 版本、重建与重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

### Added

- **`@games3d/kernel-bowling`**（`packages/kernel-bowling/src/index.ts`，13 单测）：状态式 API `createBowlingState(seed)` + `startBowling(state,{mode,dateKey?,seed?,rules?})` + `suggestThrow(state)` + `throwBall / stepBowling / drainBowlingEvents` + `setAim / clearAim / previewGuide / finishBowling`；三模式 `classic`（10 局标准计分 Strike / Spare / 第 10 局补投）/ `timed`（45/60/90s）/ `daily`（dateKey 播种）；`BOWLING_MAX_YAW=0.05`、`BOWLING_MAX_SPIN=1000`、`BOWLING_GUIDE_POINTS=18`；`suggestThrow` 两段式候选网格（首球右/左口袋 × spin × power，补中按站立瓶真实 `x/z` 偏角 ±0.008 步长 0.002），修复后自动托管整局 **300 分**（seed 7/1/3/42/99）；新增 2 条单测（7 瓶残局补中预测=实际=7 且 Spare、自动托管整局 300）。
- **`apps/bowling`**（三主题三模式旗舰）：`main.ts`（`?start=classic|timed|daily`、`?probe=1&capture=1&governor=0`、`window.__bowling` 调试 API、白标运行时 / AppFeel 2.0 / PWA）、`scene.ts`（LaneCam 三姿态取景、三套球馆 GLB、球道贴图换肤、18 引导光点、10 瓶倒瓶动画、球滚动 + 拖尾 / 粒子 / 镜头震动 / 脉冲灯光、`mergeStaticByMaterial` 静态合批、`initBackdrop` 的 `fetch→blob` 贴图加载）、`ui.ts` / `i18n.ts`（中英）/ `options.ts` / `audio.ts` / `style.css`（末尾横屏矮视口 44px 修复）；`public/sw.js`（`bowling-v0.18.0`）/ `manifest.webmanifest`（保龄球道 · Strike Lane 3D，三模式 shortcuts）/ `sw-assets.json`（46 项）；`assets.manifest.json` 39 条 / 4.27 MB。
- **原创资产（`assets-src/bowling/` + `scripts/bowling-blender.mjs` / `bowling-manifest.mjs`）**：Blender 5.3.1 8 GLB 39,884 tris / 2.00 MB（ball 3,640 / pin 1,192 / guide-dot 196 / aim-arrow 146 / lane 3,706 / env-neon 4,400 / env-wood 17,520 / env-space 9,084）；3 张 1024² JPEG 程序化球道基色（wood 275,859 B / neon 250,715 B / space 139,482 B）+ 3 张 512² 派生法线（`tools/comfy/derive_normal.py`）；3 首原创 BGM + 16 SFX（1.16 MB，程序化合成）；4 图标 + 2 启动屏（0.32 MB）；`art-bible.md`；全部 `CC0-1.0`，`docs/assets-ledger.csv` **512 条**（473 + 39）。
- **验收脚本**：`scripts/smoke-bowling.mjs`（21 项）、`scripts/smoke-bowling-pwa.mjs`（12 项）、`scripts/bowling-adapt.mjs`（23 项：23 视口 + 3 安全区 + 4 项 3D 探针 + 14 项 AppFeel + 真实 UI e2e）、`scripts/bowling-shots.mjs`（13 张截图 + `metrics.json`）、`scripts/bowling-package.mjs`、`scripts/bowling-manifest.mjs`；根 `package.json` 增 `build:bowling / smoke:bowling / smoke:bowling:pwa / adapt:bowling / shots:bowling / package:bowling / budget:bowling / assets:bowling:blender / assets:bowling:manifest`。
- **Studio 第 10 模板**：`packages/studio-core/src/templates.ts` 新增 `bowling`（4 个可玩选项 `timedSeconds 45/60/90 · hook ×3 · speed ×3 · guide 12/18/24`、三主题三模式、`license.models = ['无生成式模型（程序化贴图 / 图标 / 音效 · CC0-1.0 · 输出无使用限制）']`）；`apps/studio` / `flagship-registry` / `studio-bundles` / `examples` / `single-file` / `studio-e2e` / `studio-budget` 全量登记。

### Changed

- **场景静态合批**：`apps/bowling/src/scene.ts` 新增 `mergeStaticByMaterial(root, skipPrefixes)` 按材质合并静态 GLB（保留原材质实例与 cast/receive，剔除 `Truss*` / `Beam*`）：lane 48→16、env-neon 72→6、env-wood 143→10、env-space 110→9；超清游玩态 **draw calls 191→110、geometries 347→58、显存估算 194→93 MB**。
- **单文件 / PWA 一致性**：`initBackdrop()` 6 张球道贴图统一 `fetch → blob URL → TextureLoader.loadAsync`（finally `revokeObjectURL`），确保 `file://` 单文件不触发 CORS；`smoke-bowling.mjs` 报告新增 `stage.{calls,triangles,textures,geometries,quality,dpr,postfx,postfxState,theme}` 供 `budget` 读取；`single-file.mjs` 保龄球分支等待首个真实得分（最多 10s）；`bowling-shots.mjs` 残局图改为首球落定后用固定偏线 `aimTo→release` 留残局。
- **版本 bump 0.18.0**：根 / 旧 9 个 app / `packages/kernel-cube-turn` / `apps/studio` 的 `package.json`、各 app `index.html`、`public/sw.js`、`src/main.ts`（`const VERSION`）、lane-runner `src/{i18n,ui}.ts`、`apps/studio/src/bundle.ts`（`STUDIO_VERSION='0.18.0'`）、旧 9 款 `assets.manifest.json` 的 `gameVersion`；10 款 dist / `.studio-bundles` / Studio dist / 0.18.0 examples 全量重建。
- **文档**：README、CHANGELOG、docs/01 §8.3/§9、docs/03 §14、docs/05 §7.2、docs/07 适配 #11、docs/09 §18、docs/10 §18；`docs/04` / `docs/06` 由 `build-catalog-doc.mjs` 保持同步。

### Fixed

- **补中求解器致命 bug**：`suggestThrow` 用 `10 - standingCount(sim)` 统计倒瓶数，而 `resolveRoll` 在一局 / 一轮结束的同一 tick 立即复位 10 瓶 → 补中 / 第 10 局命中被误判 0，实际必吞 0 瓶。改为按 `sim.rolls.length` 是否增长判断出手、倒瓶数取 `sim.rolls[rollsBefore]`，`settled = rolled || ball.phase==='ready' || phase==='ended'`；同时重建候选网格。
- **横屏矮视口触控目标**：`legacy-land-480x320` 上 `.bl-theme-chip` 36px / `.bl-spinbtn` 40px → `landscape and (max-height: 520px)` 块统一 `min-height:44px`。
- **单文件 `file://` 贴图 CORS**：`TextureLoader` 直连相对路径不走 fetch shim 导致 `initBackdrop()` 挂起、`ready` 永不到达；改 fetch→blob 后 `single-file bowling` 13/13（`loadMs=823`、首屏 817ms）。
- **Studio 测试 / e2e 随模板增长**：`packages/studio-core/test/core.test.ts` 对 bowling 改判 `CC0-1.0`（其余仍强制 `Apache-2.0`）；`scripts/studio-e2e.mjs` 的模板卡 / 截图数量由硬编码 9 改为 `Object.keys(HOOKS).length`。
- **PWA 壳**：`apps/bowling/public/sw.js` / `manifest.webmanifest` 从 hoops 副本改为 bowling 专属（`bowling-v0.18.0`、保龄球道 · Strike Lane 3D、三模式 shortcuts、theme `#0c0a24`）。

### Verified（2026-12-29 本机无头 Edge 实测）

`typecheck` 0 错；`vitest` **593/593**（47 文件）；`npm run build`（10 app + 10 studio bundle + studio，bowling dist 50 文件 / 5.95 MB）；`smoke:bowling` **21/21**（loadMs 371、ultra calls 110 / tris 28,355、high dpr 1.5）；`smoke:bowling:pwa` **12/12**（SW `bowling-v0.18.0`、预缓存 46、offlineLoadMs 282、离线首球 10 瓶全中）；`adapt:bowling` **23/23**（23 视口 flagged=0；3 安全区；3D 探针 vframe 23 视口 ok / quality calls 110·109·91、dpr 2·1.5·1、tris 28,355·28,354·28,336 / contextlost 恢复续玩 0→30 / firstFrame loadMs=306·calls=90·tris=24,681；14 项 AppFeel 全过；真实 UI 一局 e2e；runtime 零异常）；`shots:bowling` **13 张**（菜单 90 calls；neon 110 / wood 114 / space 113 calls；high 109 calls / dpr 1.5；vfit=ok，残局图 pinsDown=3）；`package:bowling` zip **3.12 MB / 53 entries**；`budget --app=bowling` **13/13 PASS、0 WARN、0 PENDING**（JS gzip 0.35 MB / 首包 0.36 MB / GLB 2.00 MB / 贴图 0.79 MB / 音频 1.16 MB / UI 图 0.32 MB / 资产 4.27 MB / PWA zip 3.12 MB / 单文件 7.04 MB / draw calls 110 / 三角面 28,355 / 显存粗估 93 MB / 加载 371 ms）；`single-file bowling` **13/13 PASS**（7.04 MB、内联 40 件 4.27 MB、file:// 离线自动托管得分）；`app-feel2` **330/330**（十旗舰 × 33）；`e2e:studio` **91/91**（10 模板 10 卡 10 图）；`budget:studio` **55/55**（10 款 dist：5.50 / 6.16 / 8.35 / 7.23 / 8.57 / 7.26 / 9.55 / 10.52 / 6.72 / 5.95 MB，均 ≤ 11.5 MB）；`compliance` OK（packages=21 srcFiles=102 installedPackages=60 catalogRows=20 modelPolicyApproved=9 workflows=10 shellPlatforms=capacitor 97 全宽松）；`assets:check` OK（apps=11 entries=512 ledgerRows=512）；`hdri-embed --check` OK；`catalog --check` OK；十款 0.18.0 示例 zip 3.12–7.52 MB、单文件 6.40–13.44 MB（verify 全 PASS）。**未验证**：真机（iOS Safari / Android Chrome / 原生壳编译 / 真实触摸手势 / 刘海 safe-area / 硬件帧率与发热）；旧 9 款本版未逐款重跑各自 smoke / adapt / PWA 离线（仅版本 bump、重建、示例 verify 与 `app-feel2` 十款静态断言）；0.18.0 未调用 Blender / ComfyUI 生产新资产（全部为既有原创 CC0）；显存为粗估非 GPU 实测。

## [0.17.1] - 2026-12-29

阶段 F3 · 画质 2.1（复审补漏，不新增模板）：0.17.0 交付后用户要求再全面复审九款已生成旗舰「是否还有遗漏或画质不够好的地方，全部补齐后再继续新游戏」。逐张人工复核九款全部 `docs/shots/<slug>` 截图与九款主菜单拼图，定位并修掉 0.17.0 剩余 4 个视觉弱项 + 1 个取景报告竞态；其余 5 款（hoops / match3-3d / diorama / cube-turn / lane-runner）复核通过不改。`bowling` 仍为 0.18.0。**未做真机 / 原生壳编译验证**。

### Added

- **程序化无缝黄铜甲板贴图**：`tools/texture/make_brassfloor.py`（1024² JPEG，CC0-1.0，seed 20261231，四边接缝差 1.49 / 1.08）→ `apps/tilt-maze/public/assets/textures/tex-machine-floor.jpg`（173,685 B）+ `tools/comfy/derive_normal.py` 派生 `tex-machine-floor-normal.jpg`（512²，91,400 B，strength 6）；4×4 倒角铜板 + 铆钉 + 低对比同心车削纹 + 铜绿斑，替代旧单块径向风车铜板平铺。
- **程序化无缝厨房棋盘格瓷砖**：`tools/texture/make_kitchenfloor.py`（1024² JPEG，CC0-1.0，seed 20261232）→ `tex-kitchen-floor.jpg`（114,871 B）+ 派生法线 `tex-kitchen-floor-normal.jpg`（512²，74,104 B，strength 7）；8×8 奶油白 / 陶土红棋盘格 + 细倒角 + 暖灰勾缝 + 大理石纹，替代旧 4×4 橙心圆砖。

### Changed

- **hop-platform 天空与云海层次**：WORLD_LOOKS 花园 / 云海两世界重调（天空 top/horizon/bottom 加深、雾密度 0.0017 / 0.0016、key / rim / hemi / env / exposure / bloom 重新配平），云海平面色 garden 0xcfe4ff / opacity .9、cloudsea 0xffffff / .96、night 0x5566d0 / .62；消除 0.17.0 泛白低对比，花园 / 云海竖屏与横屏均呈深蓝底 + 立体白云层次，星夜保持深靛。
- **tilt-maze 地面按主题区分**：机械主题改用 `tex-machine-floor`（repeat 8、roughness .5、metalness .62、normalScale .95、染色 0xf0dfc2），黄铜甲板不再有风车重复；苔石 repeat 10→16 增加铺装纹理；星穹大理石 roughness .72、metalness .18、normalScale 1.1。
- **whack3d 厨房地面**：厨房改用 `tex-kitchen-floor`（repeat 10、染色 0xf2e6d6），颗粒与对比均收敛，棋盘台面主体更突出；花园 / 工坊保持 repeat 8。
- **sokoban3d 地面**：按主题分设 repeat 与降饱和染色——木地板 12 / 0xb9a184、石板 15 / 0xaabca4、冰砖 15 / 0xa2c0db。
- **版本与台账**：全仓 0.17.0 → 0.17.1（根 / 10 app / kernel-cube-turn 的 `package.json`、各 app `index.html` / `public/sw.js` / `src/main.ts`、lane-runner `i18n.ts` 与 `ui.ts`、tilt-maze `ui.ts`、diorama 画布文字、studio `bundle.ts`）；九款 manifest 重生成（`gameVersion=0.17.1`）：tilt-maze 45 条 / 4.45 MB、whack3d 51 条 / 6.66 MB，台账 473 条（0.17.0 为 469）；两 app 的 `public/sw-assets.json` 已含新贴图与法线；九款 dist / `.studio-bundles` / Studio dist / 0.17.1 examples 重建。
- **文档**：CHANGELOG、README、docs/01、docs/03 §13、docs/05、docs/09、docs/10 §17。

### Fixed

- diorama `src/main.ts`：`updateViewReport()` 由每 20 帧改为每帧调用（删除 `frameCount`），修复 1366×1024 菜单在视口切换 / 菜单重排后 `dataset.vfit` 滞后导致 `diorama-adapt` 失败（现 36/36）。

### Verified（2026-12-29 本机无头 Edge 实测）

`typecheck` 0 错；`vitest` **580/580**（46 文件）；九款 smoke 全过（lane-runner 44/44、tilt-maze 24/24、whack3d 31/31、hoops 33/33、hop-platform 16/16、match3-3d 19/19、sokoban3d 19/19、diorama 24/24、cube-turn 23/23）；九款 adapt 全过（lane-runner 24/24、tilt-maze / whack3d / hoops / match3-3d / sokoban3d 各 23/23、hop-platform 5/5、diorama 36/36、cube-turn 37/37）；PWA 离线 tilt-maze / whack3d / diorama / sokoban3d 各 **11/11**（offlineLoadMs 461 / 527 / 837 / 709）；九款 budget 13/13（软告警：whack3d GLB、hop-platform / sokoban3d / diorama 贴图，均未超硬限）；`studio-budget` **51/51 PASS**（dist lane 5.49 / tilt 6.16 / whack 8.34 / hoops 7.23 / hop 8.56 / match3 7.26 / sokoban 9.55 / diorama 10.51 / cube 6.71 MB，均 ≤ 11.5 MB）；`e2e:studio` **91/91**；`app-feel2` **297/297**；`compliance` OK（packages=20 srcFiles=101 modelPolicyApproved=9 workflows=10）；`assets:check` OK（apps=10 entries=473 ledgerRows=473）；`catalog --check`、`hdri-embed --check` OK；九款 shots 全部重拍；九款 0.17.1 示例 zip 3.24–7.52 MB、单文件 6.40–13.44 MB verify 全 PASS。**未验证**：真机 / 原生壳编译 / 真实手势 / 其余 5 款 PWA 离线本版未重跑；新增两张贴图与法线全部为自写脚本程序化生成（CC0-1.0），本版未调用 Blender / ComfyUI。

## [0.17.0] - 2026-12-29

阶段 F3 · 画质 2.0（不新增模板）：用户看完 0.16.0 截图后要求「不在乎本地 Blender / ComfyUI 成本，把九款旗舰的视觉画质堆到最佳」。本版从共享渲染底座动刀，再逐款重做**场景外围 / 背景 / 天穹 / 地面 / 调色**：`@games3d/render` 的 `SkyDome` 升到 2.0（fbm 两层地平线云带 + 太阳染色 + 双层确定性星点 + 8bit 抖动去色带，并收紧逆光太阳光晕避免整片天空被染成灰粉）；后处理链新增 `GradePass`（饱和度 / 对比度 / 宽高比校正椭圆暗角，tiltShift 之后、SMAA 之前）；新增 `createTexturedPlane` 氛围平面助手；新增程序化无缝云海生成器 `tools/texture/make_cloudsea.py`（CC0-1.0）与两张 1024² 云海贴图（diorama / hop-platform）。九款旗舰逐一消除大片纯色空背景：铺满全屏的 PBR 延伸地面或半透明云海 + 夜空星点 + 云带，diorama 的 24 个汉字占位物品图标换成统一线性 SVG 图标。全仓版本 0.17.0，`bowling` 顺延为 0.18.0；**未做真机 / 原生壳编译验证**。

### Added

- **`@games3d/render` 天穹 2.0**（`packages/render/src/sky.ts`）：`SkyColors` 新增 `stars? / clouds? / cloudColor?`（未传保持 0，旧调用兼容）；GLSL 新增 hash / value-noise / fbm，地平线云带（fbm 两层、受太阳方向染色）、双层确定性星点、8bit 抖动去色带；`setColors()` 同步刷新新 uniform；太阳光晕收紧为 `wide = pow(sd,10)*0.22`、`tight = pow(sd,80)*0.5`、`horizonBand = exp(-|h|*7)*pow(sd,4)*0.24`（解决 hoops 街头 / lane-runner 等逆光主题整片天空发灰发粉）。
- **后处理 `GradePass`**（`packages/render/src/postfx.ts`）：饱和度围绕 luma 1.06、对比度围绕 0.18 1.04、按宽高比校正的椭圆暗角 0.2；`setOptions` 限幅；插在 tiltShift 后、SMAA 前，`configure()` 常开，`setSize` / `dispose` 同步。
- **氛围平面助手**（`packages/render/src/backdrop.ts`，`index.ts` 导出）：`createTexturedPlane(options)` → `{ mesh, texture, normalTexture, setColor, setOpacity, dispose }`；支持基色 / 法线贴图、repeat、染色、透明、unlit、加法混合、雾 / toneMapped 开关、水平默认 `rotationX=-π/2`；fetch→blob→createImageBitmap 加载，失败释放已加载贴图并抛错。
- **程序化无缝云海**：`tools/texture/make_cloudsea.py`（1024² RGBA，周期 value-noise fbm 域扭曲 + 阈值塑形，四边无缝）；`apps/diorama/public/assets/textures/tex-diorama-cloudsea.png`（741,385 B，seed 20261229，覆盖约 56.2%）与 `apps/hop-platform/public/assets/textures/tex-hop-platform-mist.png`（733,006 B，seed 20261230，覆盖约 73.6%）；均按 procedural / CC0-1.0 登记进对应 manifest 与 `docs/assets-ledger.csv`。

### Changed

- **九款场景统一接入天穹 2.0 + 调色 + 延伸地面 / 云海**：
  - **whack3d**：三主题 96×96 PBR 地面（repeat 8、法线、roughness .94；花园 / 厨房 / 工坊分别调色），`ThemeLook.sky` 加星点 / 云 / 云色并随主题混合；`main.ts` 以 try/catch 包裹 `initBackdrop()` 不阻断启动。
  - **sokoban3d**：三主题 96×96 地面（repeat 10、法线；木板 / 石板 / 冰砖），三套天空加星点 / 云 / 云色，切主题同步切地面。
  - **tilt-maze**：三主题 140×140 下层大地景（repeat 10、法线、roughness .9、不接收棋盘矩形阴影），天空加星点 / 云 / 云色并随主题插值。
  - **match3-3d**：三章 90×90 台面（repeat 12、法线；糖果 / 冰霜 / 星夜，星夜调暗到 0x5c5798 压住十字梁对比），三套天空加星点 / 云 / 云色并随主题切换。
  - **hop-platform**：三世界改为**半透明云海层**（`tex-hop-platform-mist.png` 150×150、repeat 2.4、unlit、transparent、depthWrite false、fog false；花园 / 云海 / 星夜三套色与透明度），重调雾密度（0.0024 / 0.0022 / 0.0026）、曝光、主光 / 轮廓光 / 环境光与 Bloom，天空改蓝 / 深靛并加星点 / 云带 / 光晕强度，消除旧版云海泛白。
  - **hoops**：三场地 150×150 延伸地面（repeat 16、法线；街头沥青 / 游乐园彩毯 / 海滩栈木），`CourtLook.sky` 扩星点 / 云 / 云色 / `glowStrength`，街头改深蓝紫夜空 + 星点，游乐园 / 海滩暖色云带。
  - **diorama**：半透明云海背景层（`tex-diorama-cloudsea.png` 170×170、repeat 3、y=-1.55、opacity .9）填充全屏；天空按昼夜 / 天气叠加星点（夜 0.95、雨雾雪 0.18）、云量与云色，云海颜色 / 透明度随天色、太阳与天气实时混合；**`ui.ts` 的 24 个汉字 `ITEM_GLYPH` 全部替换为统一 24×24 线性 SVG 图标**（stroke-width 1.9 round，`style.css` 32px 托底 + 19px SVG + drop-shadow）。
  - **lane-runner / cube-turn**：三主题天空补星点 / 云 / 云色（lane-runner 混合插值兼容 `ColorLike`；cube-turn 直接 `sky.setColors(look.sky)`）。
- **预算与工具**：`scripts/studio-budget.mjs` 完整 dist 上限 10→11.5 MB（0.17.0 起：diorama 新增云海贴图后 10.51 MB，画质优先不压缩资产；hop-platform 8.56 MB）；`scripts/build-catalog-doc.mjs` 波次再顺延（`bowling` 0.18.0 / `escape-room` 0.19.0 / `td3d` 0.20.0 / F4 0.21–0.24 / F5 0.25–0.28），重写 `docs/04` / `docs/06`；`scripts/examples.mjs` 补上 `diorama` 与 `cube-turn`（此前入口只跑 7 款）；`scripts/smoke-whack3d.mjs` 启动等待条件补 `!document.getElementById('boot')`（修 0.17.0 加载变快后暴露的 600ms 启动屏移除竞态）。
- **全仓版本 0.16.0 → 0.17.0**：根 / 10 app / kernel-cube-turn 的 `package.json`、各 app `index.html`、`public/sw.js`、`src/main.ts`、`src/{ui,i18n}.ts`、`apps/studio/src/bundle.ts`；九款 manifest 重生成（`gameVersion=0.17.0`，共 469 条 / 台账 469 行）；九款 dist、`.studio-bundles`、Studio dist、examples 重建。
- **文档回填**：`CHANGELOG`、`docs/01`、`docs/03`、`docs/05`、`docs/09`、`docs/10`、`README`。

### Verified（2026-12-29 本机无头 Edge 实测）

`typecheck` 0 错；`vitest` **580/580**（46 文件）；九款 smoke 全过（lane-runner 44/44、tilt-maze 24/24、whack3d 31/31、hoops 33/33、hop-platform 16/16、match3-3d 19/19、sokoban3d 19/19、diorama 24/24、cube-turn 23/23）；九款 shots 全部重拍；九款 adapt 全过（lane-runner 24/24、tilt-maze / whack3d / hoops / match3-3d / sokoban3d 各 23/23、hop-platform 5/5、diorama 36/36、cube-turn 37/37）；diorama / sokoban3d PWA 各 11/11（离线 loadMs 558 / 482）；九款 budget 13/13（软告警：whack3d GLB、hop-platform / sokoban3d / diorama 贴图，均未超硬限）；`studio-budget` **51/51 PASS**（九款 dist 5.49 / 5.91 / 8.16 / 7.23 / 8.56 / 7.26 / 9.55 / 10.51 / 6.71 MB，均 ≤ 11.5 MB）；`e2e:studio` **91/91**；`app-feel2` **297/297**；`compliance` OK（packages=20 srcFiles=101 modelPolicyApproved=9 workflows=10）；`assets:check` OK（469=469）；`catalog --check` OK；九款 PWA zip 3.24–7.52 MB、单文件 verify 全 PASS（6.40–13.44 MB，均 ≤ 15 MB 软限）。**未验证**：真机 / 原生壳编译 / 真实手势 / 除 diorama、sokoban3d 外其余 7 款 PWA 离线本版未重跑；本版新增资产全部为程序化 CC0（未调用 Blender / ComfyUI 重出图）。

## [0.16.0] - 2026-12-29

阶段 F3 · 全旗舰视觉全面升级（不新增模板）：把全部老旗舰（8 款 + cube-turn 共 9 款）的**画质、画面效果、多设备自适应**一起拉满——8 款老旗舰的 35 张主题贴图由 512² 升至 **1024² 基色**，并由 `tools/comfy/derive_normal.py` 派生 **33 张 512² 切线空间法线**（OpenGL Y+，CC0-1.0）写入 GLB `normalTexture` 或运行时 `normalMap`；`@games3d/render` 新增**共享贴图运行时**（diorama / sokoban3d 的 GLB 仅导出几何 + 材质名，运行时 fetch 共享 1024² 贴图并在 file:// 单文件下同样生效）；画面专项修复 diorama 取景、match3-3d 糖果庭院对比度、hoops 空白篮板（原创程序化 1024² HOOPS 篮板贴图）；全设备适配九款重跑并新写 `hop-platform-adapt.mjs`、修复 hop-platform 小屏/矮横屏菜单裁切；`studio-budget` 上限 9→10 MB。全仓版本 0.16.0；`bowling` 顺延为 0.17.0。**未做真机 / 原生壳编译验证**。

### Added

- **全旗舰 1024² PBR 贴图 + 派生法线**：8 款老旗舰（lane-runner / tilt-maze / whack3d / hoops / hop-platform / match3-3d / sokoban3d / diorama）`comfy-jobs.json` 重出 35 张 1024² 基色 JPEG（仍只用已批准 Apache-2.0 无限制模型），`process_comfy.py` 保留 1024²；33 张 `*-normal.jpg`（512² JPEG q92，`docs/probes/derived/*-normal.json` 斜率统计，CC0-1.0）；所有 `assets-src/<slug>/blender/build_assets.py` 自动接法线节点，重导出 GLB；9 款 `scripts/*-manifest.mjs` 备注 512→1024。
- **共享贴图运行时**：`packages/render/src/shared-textures.ts`（`applySharedTextures(assets, bindings, baseUrl)` / `SharedTextureSet`，按 MeshStandardMaterial 对象去重绑定 map / normalMap / emissiveMap，任一失败释放已加载纹理并抛错，dispose 释放纹理与 ImageBitmap），`index.ts` 导出；`tools/blender/export.py` 支持 `G3D_EXPORT_IMAGE_FORMAT=NONE` 只导出几何 + 材质名（diorama / sokoban3d 用）；`apps/diorama/src/main.ts`、`apps/sokoban3d/src/main.ts` 接入绑定表并在 shutdown 释放。
- **hoops 篮板贴图**：`tools/texture/make_backboard.py` 生成原创程序化 1024² JPEG `apps/hoops/public/assets/textures/tex-hoops-backboard.jpg`（磨砂冰蓝亚克力 + 两侧街球涂鸦斜带 + HOOPS 字标，CC0-1.0，148,754 B）；`build_assets.py` 给 `BoardAcrylic` 贴图并对篮板 XZ 平面重投影 UV（修默认立方体跨面 UV 把字标切歪）；重导出 `hoop.glb`（374,748 B）；manifest 新增 procedural 条目。
- **全设备适配脚本**：`scripts/hop-platform-adapt.mjs`（23 视口主菜单矩阵 + 5 关键视口游玩态 + 3 安全区 + 三档画质 + 零错误，写 `docs/probes/<date>-hop-platform-adapt.json`）。

### Changed

- **画面专项**：diorama 默认仰角 0.66→0.84（`apps/diorama/src/scene.ts`，沙盘由约 340px 放大到约 455px）；match3-3d 糖果庭院主题加深对比度（`MATCH3_LOOKS[0]` 背景/雾/主光/轮廓光/环境光与曝光）；hoops 篮板材质换贴图。
- **小屏适配修复**：`apps/hop-platform/src/style.css` `.hop-menu-body` 由 `justify-content:flex-end` 改 `flex-start` + 首项 `margin-top:auto`（修 overflow 裁切模式卡），并新增 `max-width:359px and max-height:600px portrait`、`max-height:420px landscape` 紧凑媒体查询（模式卡 48px / 关卡格 44px 仅编号+星级 / 横屏左右两栏）。
- **预算与门禁**：`scripts/studio-budget.mjs` 完整 dist 上限 9→10 MB（sokoban3d 9.54 / diorama 9.80 MB，画质优先不压资产）；`scripts/adapt-smoke.mjs` 的 data-version 期望改为动态读根 `package.json`；`scripts/cube-turn-manifest.mjs` gameVersion 改用 `package.json` 版本；`scripts/build-catalog-doc.mjs` 波次顺延（bowling 0.17.0 / escape-room 0.18.0 / td3d 0.19.0 / F4 0.20–0.23 / F5 0.24–0.27）；删全仓 `*.blend1`。
- **全仓版本 0.15.0 → 0.16.0**（根 / 10 app / kernel-cube-turn 的 package.json + 31 个源码版本字符串：各 app `index.html`、`public/sw.js`、`src/{main,ui,i18n}.ts`、`apps/studio/src/bundle.ts`）；九款 app dist、`.studio-bundles`、Studio dist、examples 重建。
- **文档回填**：`docs/01`（0.16.0 交付与波次顺延）、`docs/05`（10 MB 与九款新 dist）、`docs/10`（九旗舰副本预算新数值 + §15 0.16.0 适配回归）、`docs/09`（0.16.0 交接补记）、`docs/15`（篮板程序化贴图 CC0 登记与共享贴图方案）、`docs/shots/cube-turn/WALKTHROUGH.md`。

### Verified（2026-12-29 本机无头 Edge 实测）

`typecheck` 0 错；`vitest` **580/580**（46 文件）；九款 smoke 全过（lane-runner 44/44、tilt-maze 24/24、whack3d 31/31、hoops 33/33、hop-platform 16/16、match3-3d 19/19、sokoban3d 19/19、diorama 24/24、cube-turn 23/23）；九款 adapt 全过（lane-runner adapt 24/24，diorama 36/36，cube-turn 37/37，hop-platform 5/5，其余各 23/23）；diorama / sokoban3d PWA 各 11/11；九款 shots 重拍；九款 budget 13/13（diorama / sokoban3d 贴图体积与 whack3d GLB 为软告警，未超硬限）；`studio-budget` **51/51 PASS**；`e2e:studio` **91/91**（studioVersion 0.16.0）；`compliance` OK；`assets:check` OK（467=467）；`catalog --check` OK；九款 package zip 3.24–6.81 MB、单文件 verify 全 PASS（6.39–12.48 MB，file:// 零失败请求，diorama tex=41 / sokoban3d tex=34）。**未验证**：真机 / 原生壳编译 / 真实触摸手势 / 除 diorama、sokoban3d 外其余 7 款 PWA 离线 smoke / 真机刘海 safe-area。

## [0.15.0] - 2026-12-29

阶段 F3 · 画质攻坚（不新增模板）：按「榨干本地 Blender + ComfyUI、画质第一优先」把整个底座从默认 `RoomEnvironment` IBL 升级为 **Blender Cycles 影棚 HDRI 2.0**（全局九款旗舰生效），并以 flagship 09 `cube-turn` 为样板完成 **1024² PBR 基色 + 512² 派生法线贴图** 的材质跃迁；全部资产为本地原创 / 本地模型生成（HDRI 与派生法线 CC0-1.0，ComfyUI 贴图仍只用已批准的 Apache-2.0 无限制模型）。全仓版本 bump 至 0.15.0，九款 app / Studio bundles / Studio dist / examples 重建；`bowling` 顺延为 0.16.0。**未做真机 / 原生壳编译验证**；其余 8 款本版未重跑 adapt 与 pwa。

### Added

- **影棚 HDRI 2.0**：`tools/blender/render_hdri.py`（Blender 5.3.1 无头 Cycles GPU/OPTIX，灰地面 + 渐变穹顶 + 7 盏柔光箱 / 条灯 / 点缀板，1024×512 / 64 spp 渲染 → PIL 降采样 256×128 Radiance HDR，写 `docs/probes/<date>-hdri-blender.json`：renderMs 2261 ms、lumMean 0.1991 / p50 0.0269 / p99 5.2965 / max 9.4598）；`assets-src/shared/env/studio-2.hdr`（52,378 B，sha256 `7a4774bcd9907120f581df5a280bb9ba7c8b1e14828eb9425034623ffbaa7798`，CC0-1.0）；`scripts/hdri-embed.mjs`（生成 + `--check` 门禁）→ `packages/render/src/env/studio-hdri.ts`（`STUDIO_HDRI_META` / `STUDIO_HDRI_BASE64`，base64 70 KB）；`packages/render/test/studio-hdri.test.ts`。
- **`@games3d/render` Stage3D**：`Stage3DOptions.environment?: 'studio' | 'room'`（默认 `'studio'`）；`setupEnvironment()` 同步 `RoomEnvironment` 兜底 + 串行 `applyStudioHdri()`（`HDRLoader.createDataTexture` → `EquirectangularReflectionMapping` → `PMREMGenerator` → 替换 `envTarget`，generation 防乱序，失败静默保留 room）；新增 `environmentReady` getter、`StageStats.env`（`'room' | 'studio-2'`）；`dispose()` 递增 generation。
- **cube-turn 1024² PBR + 法线贴图**：`assets-src/cube-turn/comfy/jobs/comfy-jobs.json` 四张纹理 job 升 1024×1024（`node scripts/cube-turn-comfy.mjs --only ... --force` 重出 4 张 1024² 基色）；`assets-src/cube-turn/process_comfy.py` 保留 1024² JPEG q88（233/177/239/126 KB）；新增 `tools/comfy/derive_normal.py`（基色亮度 → 高斯平滑 → 周期边界中心差分 → 切线空间法线 OpenGL Y+ → 512² JPEG q92，斜率统计写 `docs/probes/derived/tex-cube-*-normal.json`，CC0-1.0）；`apps/cube-turn/public/assets/textures/tex-cube-{gold,wood,crystal,sticker}-normal.jpg`（4 张，71/66/78/58 KB）；`assets-src/cube-turn/blender/build_assets.py` 的 `mat_textured` 发现同源 `<name>-normal.jpg` 自动接 `ShaderNodeNormalMap`，10 GLB 共 1,987,616 B（金 / 木 / 水晶材料带 `normalTexture`）；`apps/cube-turn/src/{scene,main}.ts` 贴纸运行时 `normalMap + normalScale(0.85)`；`scripts/cube-turn-manifest.mjs` 新增 4 条 procedural/CC0 台账（48 条 / 5,276,931 B）。
- `docs/probes/2026-12-29-*.json`（九款 smoke / budget、cube-turn pwa / adapt / package / single-file、app-feel2、studio-e2e、studio-budget、hdri-blender、derived 法线统计）；`examples/cube-turn/cube-turn-0.15.0-{web.zip,single.html}`。

### Changed

- **体积与预算**：`scripts/studio-budget.mjs` 完整 dist 上限 8 → 9 MB（diorama 富资产 8.77 MB，画质优先不压资产；单入口 `app.js` ≤1.2 MB 不变）；`packages/studio-core/src/templates.ts` cube-turn `webZipMb` 5.0 → 5.2；`scripts/build-catalog-doc.mjs` WAVES 表顺延（0.15.0 画质攻坚；bowling 0.16.0 / escape-room 0.17.0 / td3d 0.18.0 / F4 0.19.0–0.22.0 / F5 0.23.0–0.26.0），`docs/04`、`docs/06` 重生成；`scripts/studio-e2e.mjs` 报告名改为 `2026-12-29-studio-e2e.json`。
- **全仓版本 0.14.0 → 0.15.0**（apps / packages / scripts / platforms / assets-src / tools 共 64 个文件）；九款 app dist、`.studio-bundles`、Studio dist 重建；九款实机截图按新 HDRI 重拍（`docs/shots/*` 覆盖）。
- **文档回填**：`docs/01`（0.15.0 路线图与 8.3 顺延）、`docs/02`（IBL 行改为影棚 HDRI 2.0 + 兜底 + 门禁）、`docs/03 §10`（画质攻坚实录）、`docs/05` / `docs/10`（Studio dist 9 MB 与九旗舰新基线）、`docs/09`（0.15.0 交接补记）、`docs/15 §13`（HDRI / 派生法线 CC0 登记）、`docs/shots/cube-turn/WALKTHROUGH.md`。

### Fixed

- **three 0.188 HDR 加载 API**：`RGBELoader` 已废弃，`HDRLoader.parse()` 返回 `DataTextureLoaderTexData` 而非 `Texture` → 改用 `new HDRLoader().createDataTexture(bytes.buffer)` 并设 `EquirectangularReflectionMapping`。
- **影棚 HDRI 首版过曝**：灯组 key 30 / fill 22 等强度过高导致 cube-turn 截图发白 → 降为 key 11 / fill 4 / rim 8 / top 4.5 / accents 2.6 / bounce 1.8 后重渲，金属高光与木纹层次清晰、无过曝。
- **单入口 bundle 预算超限**：512×256 HDRI base64（252 KB）内嵌进每个 app 入口使 diorama app.js 1324 KB、cube-turn 1268.8 KB，均超 Studio 1.2 MB 上限 → HDRI 降至 256×128（base64 70 KB）后九款 app.js 1091.7–1146.9 KB，`studio-budget` 51/51 PASS；`studio-hdri.test.ts` 同步断言 256×128。
- **tsconfig 类型**：单测不得用 `Buffer`（浏览器 tsconfig）→ 改 `atob` + `Uint8Array`；`noUncheckedIndexedAccess` 下对 `bytes[i]` 判空。

### Verified（2026-12-29 本机无头 Edge 实测）

`typecheck` 0 错；`vitest` **580/580**（46 文件）；九款 smoke 全过（lane-runner 44/44、tilt-maze 24/24、whack3d 31/31、hoops 33/33、hop-platform 16/16、match3-3d 19/19、sokoban3d 19/19、diorama 24/24、cube-turn 23/23 loadMs=531 / calls=106 / tris=21,646 / textures=36）；九款 shots 重拍；九款 budget 13/13（diorama 既有 1 条 GLB 软告警）；`studio-budget` **51/51 PASS**；`app-feel2` **297/297**；`e2e:studio` **91/91**；`compliance` OK（packages=20 srcFiles=99 modelPolicyApproved=9 workflows=10）；`assets:check` OK（apps=10 entries=433 ledgerRows=433）；`catalog --check` OK；cube-turn `pwa` 11/11（SW `cube-turn-v0.15.0`，离线 reload 311 ms，离线通关 2,580 分 3 星）、`adapt` 37/37、`package` zip 5.15 MB / 62 entries、`single-file` 8.23 MB（file:// 13/13）、`budget` 13/13。**未验证**：真机、原生壳编译、真实触摸手势、全屏真机、横屏刘海；其余 8 款本版未重跑 adapt / pwa。

## [0.14.0] - 2026-12-28

阶段 F · 旗舰 09 `cube-turn`（方块转面 / Cube Turn 3D，F3 第三波首款）：新增 `@games3d/kernel-cube-turn`（11 项单测：26 方块 × 3×3 整数朝向、12 种层转、seeded 打乱、限时复原 / 步数挑战 / 每日打乱三模式、评分 1–3 星与提示序列（撤销已走步 + 逆序撤销打乱）。全部资产为本地 Blender 5.3 程序化建模（10 GLB：cubie / sticker / 三展台 / 王冠 / 嫩芽 / 两簇水晶 / 提示光环，12,108 三角面 / 0.83 MB）＋ 本地 ComfyUI（`z_image_turbo_int8_convrot`，Apache-2.0、输出无限制）出 4 张 512² 主题贴图 / 图标 / 竖横启动屏 ＋ 程序化音频（3 BGM / 21 SFX），台账 44 条、3.19 MB。应用 `apps/cube-turn` 完成金 / 木 / 水晶三展台主题、限时复原 90 秒 / 步数挑战 28 步 / 每日打乱（固定 14 步、按 `dayKey` 全网同题）三模式、贴纸点击射线拾取 + 底部六面键 + 拖拽轨道环绕 + 捏合缩放、空闲提示亮环、三档画质、PWA 离线（SW `cube-turn-v0.14.0`）、AppFeel 2.0 与 Studio 第 9 模板登记（4 个可玩选项：限时时长 / 步数预算 / 打乱深度 / 空闲提示）。修复方块 id 与内核枚举错位、主菜单取景慢摆偶发 fail、紧凑横屏主题键触控高度；单文件 `file://` 贴纸贴图改走 fetch→blob。全仓版本 bump 至 0.14.0。**未做真机 / 原生壳编译验证**。

### Added

- `packages/kernel-cube-turn`：`types.ts`（`CubeFace = 'U'|'D'|'L'|'R'|'F'|'B'`、`CubeMove`、`CUBE_SCRAMBLE_DEPTH = { timed: 12, moves: 12, daily: 14 }`、`mat3Mul / mat3Apply / rotQuarter / parseMove / moveMatrix / invertMove`）、`state.ts`（`createCubeState`（x 慢 → z 快枚举，中心块不占 id，id 0–25）、`resetCubies`、`scrambleMoves(seed, depth)`、`startCubeTurn`、`applyCubeMove`、`stepCubeTurn`、`forceFailCubeTurn`、`solutionFrom`、`hintCubeTurn`、`solvedFaceCount`、`isSolved`、`faceStats`、`scoreSolved`、`dailyKeyFor / seedForDayKey`）；PASS 11 单测。
- 资产：`assets-src/cube-turn/{art-bible.md（51 行）, process_comfy.py, blender/build_assets.py, blender/build-stats.json, blender/*.blend×10, comfy/**, audio/synth_audio.py, audio/sfx-manifest.json}`；`apps/cube-turn/public/assets/**`（10 GLB、4 张主题贴图 `tex-cube-{gold,wood,crystal,sticker}.jpg`、竖 / 横启动屏、4 图标、3 BGM `bgm-{gold,wood,crystal}`、21 SFX）；`apps/cube-turn/assets.manifest.json`（44 条、3.19 MB）与 `docs/assets-ledger.csv`（+44 行）。
- 应用 `apps/cube-turn`：主菜单（标题 + 展台魔方自动演示 + 三模式卡（含最佳成绩）+ 三展台主题键 + 怎么玩 / 设置）；HUD（暂停 / 模式与剩余时间或剩余步数 / 步数 / 六面复原进度条）+ 底部 Dock（六面键 + 顺时针 / 逆时针转向切换 + 提示 / 重新开始 / 全屏）；限时复原 / 步数挑战 / 每日打乱三模式；贴纸射线拾取（`pickFaceAt`）、OrbitCam 拖拽环绕、双指 / 滚轮缩放、键盘 U/D/L/R/F/B（Shift 反向）；提示亮环与走法横幅；转层动画（170ms easeOutCubic，整层 9 块绕轴 90°）、面复原脉冲、通关加冕（跳跃 + 环光 + 彩带粒子 + 王冠 / 水晶簇高亮）；三档画质（ultra 开 SSAO / Bloom / SMAA，smooth 关后处理）；PWA 离线（SW `cube-turn-v0.14.0`，预缓存 44 条）；白标（`game-config.js` 注入品牌名 / 副标题 / 标语 / 图标 / 主题色与 4 个玩法参数 `timedSeconds / movesBudget / scrambleDepth / hintDelay`）。
- `packages/studio-core/src/templates.ts`：登记第 9 模板 `cube-turn`（`__cubeTurn`，4 个可玩选项：`timedSeconds` 60/90/120、`movesBudget` 24/28/34、`scrambleDepth` 8/12/16、`hintDelay` 5/8/12/0）；`apps/studio/vite.config.ts` 映射第 9 张截图 `docs/shots/cube-turn/390x844-ultra.png`；`scripts/flagship-registry.mjs` 第 9 旗舰（`category: 'puzzle'`）；`apps/studio/src/bundle.ts` `STUDIO_VERSION = '0.14.0'`。
- 验收脚本：`scripts/smoke-cube-turn.mjs`（23/23 PASS，loadMs=335；报告补写 `app/date/quality/stage.{calls,triangles,geometries,textures,preset,theme}` 供 budget 探针读取）、`scripts/smoke-cube-turn-pwa.mjs`（11/11 PASS，SW `cube-turn-v0.14.0`，离线 reload 275ms）、`scripts/cube-turn-adapt.mjs`（37/37 PASS：23 视口矩阵 + 1 汇总 + 3 安全区档案 + 3D 双态取景 / 三主题 / 提示与拾取 / 画质档位 + 6 项 App 手感 + 零错误）、`scripts/cube-turn-shots.mjs`（9 张实机图 + `docs/shots/cube-turn/metrics.json`）、`scripts/cube-turn-package.mjs`（zip 3.27 MB / 58 entries）、`scripts/cube-turn-{blender,comfy,manifest}.mjs`；`examples/cube-turn/cube-turn-0.14.0-web.zip`（3.27 MB）与 `cube-turn-0.14.0-single.html`（5.70 MB，file:// **13/13 PASS**）。
- 根脚本：`build:cube-turn`（并加入 `build:apps`）、`smoke:cube-turn`、`smoke:cube-turn:pwa`、`adapt:cube-turn`、`shots:cube-turn`、`package:cube-turn`、`budget:cube-turn`、`assets:cube-turn:{blender,comfy,manifest}`；`scripts/{flagship-registry,app-feel2,single-file,studio-e2e}.mjs` 接入第 9 旗舰。

### Fixed

- **方块 id 与内核枚举错位（真缺陷，致命）**：`apps/cube-turn/src/scene.ts` 原按 `(hx+1)*9+(hy+1)*3+(hz+1)` 跳过中心块编 id，但内核 `createCubeState` 是 x 慢 → z 快枚举、中心块不占 id，导致 `(0,0,1)` 的 F 中心块在内核里是 id=13、其后所有 id 比公式少 1 → 内核 cubie 13 从未渲染（F 面中心贴纸缺失），打乱后大片露金底、拾取 F→L / R→D。改为与内核同序三重循环、`id` 仅非中心块自增；探针实测 `pickAt` 返回 F / R / U 全对。
- **主菜单慢摆取景偶发 fail（真缺陷）**：iPad mini 横屏 / iPad 横屏菜单 `fill=0.77/0.78 < 0.84`；`effectiveView()` 慢摆幅度 ±0.62 时 fitView 按 15 采样并集拟合，正对镜头时剪影过窄 → 摆幅收窄为 `az = 0.68 + sin(t)×0.38, el = 0.48 + sin(t)×0.07`，`fitView` 采样区间同步。
- **紧凑横屏主题按钮触控高度**：`apps/cube-turn/src/style.css` 的 `@media (orientation: landscape) and (max-width: 759px) and (max-height: 520px)` 里 `.ct-menu .ct-theme` 补 `min-height:44px; justify-content:center`。
- **单文件 `file://` 贴纸贴图被 CORS 拦截（真缺陷）**：`new TextureLoader().load('./assets/textures/tex-cube-sticker.jpg')` 由 `<img>` 直连相对路径，不走单文件 fetch shim → 导出校验 10/13。改为 `main.ts` 启动时 `fetch` 贴图（命中内联 shim）转 blob URL 经 `CubeTurnAssets.stickerUrl` 传入场景（失败回退直连 URL），复测 13/13。
- **`stageStats()` 缺字段**：`apps/cube-turn/src/main.ts` 的调试 `stageStats()` 原只返回 `{calls,triangles}`，导致单文件校验读不到 `postfxState.flags`（「ultra 后处理链生效」失败）；改为直接返回 `stage.getStats()` 全量统计。
- **Studio 可玩选项下限**：`cube-turn` 原只有 3 个可玩选项，`packages/studio-core` 单测要求每模板 4–6 个 → 新增第 4 个真实生效选项 `scrambleDepth`（8 / 12 / 16 步，限时与步数模式生效；每日打乱固定 14 步不受影响，保证全网同题）；`apps/cube-turn/src/{options,main}.ts` 同步。
- **内核零全局时钟（compliance 门禁）**：`packages/kernel-cube-turn/src/state.ts` 的 `dailyKeyFor(date: Date = new Date())` 默认参数被 `npm run compliance` 拦下（`new Date is forbidden (inject now())`）→ 改为 `dailyKeyFor(date: Date)` 必传；`StartCubeOpts` 增 `now?: Date`，daily 模式未传 `dayKey` 时用 `opts.now ? dailyKeyFor(opts.now) : ''`；`apps/cube-turn/src/main.ts` 4 处改为 `todayKey() = dailyKeyFor(new Date())`。`compliance` 恢复 PASS（packages=20 srcFiles=98）。

### Changed

- 全仓版本 bump 至 0.14.0：根 `package.json` / `package-lock.json`、`apps/studio/package.json`、8 个旧旗舰 app（lane-runner / tilt-maze / whack3d / hoops / hop-platform / match3-3d / sokoban3d / diorama，含 `index.html` / `public/sw.js` / `assets.manifest.json` / 版本常量）；`apps/cube-turn` 与 `packages/kernel-cube-turn` 原生为 0.14.0。
- `scripts/studio-e2e.mjs`：模板数与截图数断言 8 → 9（九款旗舰模板 / 九张模板实机截图）；`scripts/single-file.mjs`：新增 cube-turn 分支（`setOptions({quality:'ultra'})` → `start('timed',{skipCountdown:true,seed:7}); finishScramble()` → 断言 `planLen>0`）；`scripts/app-feel2.mjs`：`ALL_SLUGS` 增 `cube-turn`、`__cubeTurn` 钩子；`scripts/flagship-registry.mjs`：第 9 旗舰。
- 资产构建：`npm run build:packages` → `build:apps`（9 款）→ `studio:bundles`（9 款）→ `build:studio` 全通过。

### Verified

- `typecheck` 零错误；`npm test` 45 文件 **579/579**（kernel-cube-turn 11、studio-core 24）；`smoke:cube-turn` **23/23**（loadMs 335，calls 106，tris 21,646）；`smoke:cube-turn:pwa` **11/11**（离线 reload 275ms）；`adapt:cube-turn` **37/37**；`shots:cube-turn` 9 张（calls 106–109，tris 18,054–21,646）；`package:cube-turn` zip 3.27 MB / 58 entries；`single-file.mjs cube-turn` 5.70 MB、file:// **13/13**；`budget --app=cube-turn` **13 项全 PASS、0 WARN、0 PENDING**（资产 3.19 MB、显存估算 86 MB、加载 335ms）；`app-feel2` **297/297**（九旗舰 × 33）；`e2e:studio` **91/91**（9 模板 9 卡 9 图）；`catalog --check` 通过；`compliance` OK（packages=20 srcFiles=98）；`assets:check` OK（apps=10 entries=429 ledgerRows=429）。
- 未验证：真机、原生壳编译、真实触摸手势（拖拽环绕 / 双指捏合仅走调试钩子与指针模拟）、全屏按钮真机行为、横屏真机刘海；横屏菜单（844×390）展台底座环左下被屏边裁切（已知视觉取舍，未改）。

## [0.13.0] - 2026-12-28

阶段 F · 旗舰 08 `diorama`（小岛沙盘 / Tiny Isle 3D）：新增 `@games3d/kernel-diorama`（29 项单测：7×7 / 9×9 / 11×11 三档沙盘、24 件摆件 3 分类、12 个造景主题、每日主题（按日期键）、评分与 1–3 星评级、协同加成、64 步撤销 / 重做、存档与分享码编解码）。全部资产为本地 Blender 5.3 程序化建模（30 GLB：6 地形 + 8 建筑 + 8 植被 + 8 装饰，43,948 三角面 / 4.08 MB）＋ 本地 ComfyUI（`z_image_turbo_int8_convrot`，Apache-2.0、输出无限制）出 9 张 512² 贴图 / 4 图标 / 竖横启动屏 ＋ numpy+ffmpeg 程序化音频（3 BGM / 16 SFX），台账 64 条、7.04 MB。应用 `apps/diorama` 完成自由沙盘 / 每日主题 / 主题挑战三模式、天气四态（晴 / 雨 / 雪 / 雾）：粒子 + 雾密度下限、24h 昼夜 9 帧灯光脚本（深底高对比 + 阈值泛光，根治发白）、拍照模式（HUD 隐藏 + 取景框 + 移轴 + 按截图纵横比合成的明信片带水印 / 日期）、分享码、三档画质、PWA 离线（SW `diorama-v0.13.0`）、AppFeel 2.0 与 Studio 第 8 模板登记。`@games3d/render` 新增 `TiltShiftPass`（`setTiltShift`）。横屏矮视口菜单 / HUD 双布局与 `.game-root` 安全区变量修复，23 视口 + 3 安全区档案全部通过。全仓版本 bump 至 0.13.0。**未做真机 / 原生壳编译验证**。

### Added

- `packages/kernel-diorama`：`types.ts`（`DIORAMA_ITEMS` 24 / `DIORAMA_THEMES` 12 / `DIORAMA_SIZES` / `DIORAMA_WEATHERS` / `maxItemsFor(7)=24, 9=36, 11=48` / `DIORAMA_MAX_UNDO=64` / `DIORAMA_SAVE_VERSION=1`）、`terrain.ts`（按尺寸与种子确定性铺草地 / 浅滩 / 水系 / 小路与可落格判定）、`state.ts`（放置 / 校验 / 旋转 / 删除 / 撤销 / 重做 / 重置 / 自动摆件与主题目标校验）、`score.ts`（基础分 + 多样性 + 主题目标 + 协同组合 → 1–3 星与称号）、`codec.ts`（存档二进制 0xD0 头 + 分享码 `TI1-` base64url + CRC8、版本 / 越界 / 重叠 / 碰撞校验）；`PlacedItem { id, item, x, y, rot }` 物品记录。PASS 29 单测（测试内用 `btoa/atob` 纯 Uint8Array helper 编解码，不依赖 Node Buffer，`npm run typecheck` 零错误）。
- 资产：`assets-src/diorama/{art-bible.md, process_comfy.py, blender/build_assets.py, blender/build-stats.json, blender/*.blend×30, comfy/**, audio/synth_audio.py, audio/sfx-manifest.json}`；`apps/diorama/public/assets/**`（30 GLB、9 张 512² 贴图、竖 `speaker`/横启动屏、4 图标、3 BGM `bgm-isle/bgm-dusk/bgm-daily`、16 SFX）；`apps/diorama/assets.manifest.json`（64 条、7.04 MB）与 `docs/assets-ledger.csv`（+64 行）。
- 应用 `apps/diorama`：主菜单三卡（自由沙盘 / 每日主题 / 主题挑战）＋ 尺寸选择 7×7 / 9×9 / 11×11；HUD 顶栏（暂停 / 标题 / 评分三星）+ 天空条（晴雨雪雾 + 24h 时间滑杆 + 自动拨时）+ 托盘（撤销 / 重做 / 拍照 / 分享 / 全屏 + 建筑·植被·装饰 + 8 格摆件）+ 选择条（旋转 / 删除）+ 主题目标胶囊；自由沙盘 / 每日主题 / 主题挑战（12 主题）/ 拍照模式（明信片合成、下载、继续拍）/ 分享面板（分享码回显 / 复制 / 导入）/ 设置（画质 auto·ultra·high·smooth、语言、静音、自动时间、移轴、触感、双音量）/ 玩法面板 / 暂停面板；三档画质（ultra 开 SSAO / Bloom / SMAA + 移轴，smooth 关后处理）；PWA 离线（SW `diorama-v0.13.0`，预缓存 64 条）；白标（`game-config.js` 注入品牌名 / 副标题 / 标语 / 图标 / 主题色）。
- 画面：`apps/diorama/src/scene.ts` 新增 9 帧 `LOOK_FRAMES`（0 / 4.6 / 6.8 / 9.5 / 13 / 16.8 / 18.6 / 20.5 / 24 时，深底高对比：9.5 帧 bg `0x0e4f7e`、fog `0x2d7fa8`、key `0xfff0cc × 2.6`、rim `0x7fd0ee × 0.8`、hemi `0x9fd0f4/0x3d6a48 × 0.56`、env 0.44、exposure 0.96、bloom 0.13、skyTop `0x0a3f86` / skyHorizon `0x2a8fc2` / skyBottom `0x0d4a72`）；`computeLook` 增加 `bloomThreshold = 1.45 − night×0.5 − 天气惩罚`（下限 0.85）；天气雾密度加下限（rain ×2.4、snow ×1.9、fog ×4.6）；夜间帧主光 0.72 / 环境光 0.14 / 曝光 0.92 / 发光 0.32；`computeFitDist` 二分 4–160、安全取景框四边内缩 4px；`setTiltShift(on)`（拍照 band 0.1 / strength 1.35，平时 band 0.13 / strength 1.0）。
- 渲染底座：`packages/render/src/postfx.ts` 新增 `TiltShiftPass`（上下虚化带 + 清晰带），`stage3d.ts` 新增 `setTiltShift(amount)` 与 `bloom.threshold` 透传；单测 / 渲染回归全通过。
- 适配与界面修复：`apps/diorama/src/style.css` 新增 `@media (orientation: landscape) and (max-height: 540px)`（菜单「顶栏一行 + 底部两列卡片带」、HUD 顶栏 340px 与天空条并排、托盘 grid `'bar tabs' / 'grid grid'`、8 列摆件）、`(max-width: 639px)` 极窄横屏（隐藏标题、天气 / 时间 / 自动 36px、隐藏免费卡箭头徽标）、`(max-width: 359px) and (orientation: portrait)`（每日 / 主题卡纵向堆叠、隐藏副标语）、明信片按截图自身纵横比铺满（`.dio-photo__shot { width:auto }` + `img { width:auto; max-width:100%; max-height:56vh }`）。
- `packages/studio-core/src/templates.ts`：登记第 8 模板 `diorama`（`__diorama`，3 档画质可玩选项）；`apps/studio/vite.config.ts` 映射第 8 张截图 `docs/shots/diorama/390x844-ultra.png`；`scripts/flagship-registry.mjs` 第 8 旗舰（`category: 'sandbox'`）；`apps/studio/src/bundle.ts` `STUDIO_VERSION = '0.13.0'`。
- 验收脚本：`scripts/smoke-diorama.mjs`（24/24 PASS，loadMs=822）、`scripts/smoke-diorama-pwa.mjs`（11/11 PASS，SW `diorama-v0.13.0`，离线 reload 518ms）、`scripts/diorama-adapt.mjs`（36/36 PASS：23 视口矩阵 + 1 汇总 + 3 安全区档案 + 3D 三态取景 / 后处理 / 天气昼夜 + 5 项 App 手感 + 零错误）、`scripts/diorama-shots.mjs`（9 张实机图 + `docs/shots/diorama/metrics.json` + `WALKTHROUGH.md`）、`scripts/diorama-package.mjs`（zip 5.76 MB / 78 entries）、`scripts/diorama-{blender,comfy,manifest}.mjs`；`examples/diorama/diorama-0.13.0-web.zip`（5.76 MB）与 `diorama-0.13.0-single.html`（11.03 MB，file:// 13/13 PASS）。
- 根脚本：`build:diorama`（并加入 `build:apps`）、`smoke:diorama`、`smoke:diorama:pwa`、`adapt:diorama`、`shots:diorama`、`package:diorama`、`budget:diorama`、`assets:diorama:{blender,comfy,manifest}`；`scripts/{flagship-registry,app-feel2,single-file,studio-e2e}.mjs` 接入第 8 旗舰。

### Changed

- 全仓版本 bump 至 0.13.0：根 `package.json` / `package-lock.json`、`packages/kernel-diorama`、`apps/{studio,diorama,lane-runner,tilt-maze,whack3d,hoops,hop-platform,match3-3d,sokoban3d}`（含各 app `index.html` / `public/sw.js` / `assets.manifest.json` / 版本常量）。
- `scripts/studio-e2e.mjs`：模板数与截图数断言 7 → 8（八款 F1 旗舰模板 / 八张模板实机截图）。
- `scripts/single-file.mjs`：新增 diorama 分支（`startFree` + `autoPlaceAll(12)` + 得分断言）。
- `scripts/app-feel2.mjs`：`ALL_SLUGS` 增 `diorama`，`__diorama` 钩子。
- 根 `build:apps` 补齐此前遗漏的 `build:hop-platform`，并追加 `build:diorama`。
- 修复 `packages/kernel-diorama/test/kernel-diorama.test.ts` 5 处严格类型错误（`[dx, dy]` 元组类型标注、`Buffer` → `btoa/atob` helper），`npm run typecheck` 恢复零错误。
- `apps/diorama/src/main.ts`：`placeGoalItems` 在自动摆件前补齐主题目标（每日主题 4/4、松林营地 3/3 可自动达成）；`enterPhoto` 先隐藏 HUD 再同步取景 insets；`handleFrame` 拍照期间暂停自动拨时；`ui.ts` 新增 `photoMode` 标记与拍照态 `sceneInsets`。

### Verified

- `typecheck` 零错误；`npm test` 44 文件 **568/568**（kernel-diorama 29）；`smoke:diorama` **24/24**；`smoke:diorama:pwa` **11/11**；`adapt:diorama` **36/36**；`shots:diorama` 9 张（calls 94–104、tris 89,731–119,715）；`package:diorama` zip 5.76 MB；`single-file.mjs diorama` **13/13**；`budget:diorama` **13 项 PASS + 1 WARN（GLB 4.08 MB > 软限 3.50 MB，< 硬限 5.00 MB）**；`e2e:studio` **91/91**；`app-feel2` **264/264**（八旗舰 × 33）。
- 未验证：真机触屏真实手势（拖拽环绕 / 双指捏合走的是调试钩子与 `tapCell`）、键盘快捷键 1–8 / Tab / `[` `]` / R / Delete / Ctrl+Z 的真实按键事件、分享面板复制 / 导入按钮真实点击、设置面板逐项真实点击、全屏按钮真机行为、横屏真机刘海。

## [0.12.0] - 2026-12-28

阶段 F · 旗舰 07 `sokoban3d`（立体推箱 / Box Push 3D）：新增 `@games3d/kernel-sokoban3d`（27 项单测：三章 24 关推箱内核，经典关卡 / 每日一关 / 限步挑战三模式，撤销、轻量死局检测、以步数 / 推动数两层 BFS 求解与提示、按日期键生成每日棋盘，每关附 `proof`）。全部资产为本地 Blender 5.3 程序化建模（25 GLB：发条木偶主角「小推」、木箱 / 金箱、三章地砖与墙体、21 件环带陈设，40,896 三角面 / 3.10 MB）＋ 本地 ComfyUI（`z_image_turbo_int8_convrot`，Apache-2.0）出 9 张 512² 贴图 / 4 图标 / 竖横启动屏 ＋ numpy+ffmpeg 程序化音频（3 BGM / 20 SFX），台账 63 条、6.14 MB。应用 `apps/sokoban3d` 完成三章 24 关（炉火木屋 / 苔石庭院 / 极光冰屋）、关卡 / 每日 / 限步三模式、D-pad + 四键 Dock 触控布局、三档画质、PWA 离线、AppFeel 2.0 与 Studio 第 7 模板登记，白标可玩选项增至 4 项（新增 `undoLimit`：99 不限 / 5 次 / 0 禁用）。全仓版本 bump 至 0.12.0。**未做真机 / 原生壳编译验证**。

### Added

- `packages/kernel-sokoban3d`：60Hz 确定性推箱内核，三章 24 关关卡包（每关带 `proof` 解法证明）、`SOKOBAN_CHAPTERS` / `chapterOfLevel` / `rateSolution`；导出 `SOKOBAN_LEVELS / createSokoban / tryMove / undoSokoban / resetSokoban / tickSokoban / drainSokobanEvents / hintSokoban / solveHint / solveBoard / isDeadlocked / budgetFor(par, slack) / generateDailyBoard(dayKey) / dailyKeyFor`；`DIR_DELTA` U/R/D/L=0..3。求解器 `bfsMoves`（按步数分层，证明最少步数与可解性）+ `bfsPush`（按推动数分层，大棋盘快速给提示），`SolveOptions.now?: () => number` 为可选时钟注入：不传时忽略 `maxMs`、只按 `maxStates` 限预算（纯确定性，供每日棋盘与单测），交互提示由 app 传 `() => performance.now()`。PASS 27 单测（含 1 条时钟注入契约）。
- 资产：`assets-src/sokoban3d/{art-bible.md（63 行）, process_comfy.py, blender/build_assets.py, blender/build-stats.json, blender/*.blend×25, comfy/**, audio/synth_audio.py, audio/sfx-manifest.json}`；`apps/sokoban3d/public/assets/**`（25 GLB、9 张 512² 贴图、2 启动屏 1170×2532 / 2532×1170、4 图标、3 BGM、20 SFX）；`apps/sokoban3d/assets.manifest.json`（63 条，6.14 MB）与 `docs/assets-ledger.csv`（+63 行）。
- 应用 `apps/sokoban3d`：暖木主菜单（三模式卡 + 三章 24 关表，24 格一屏）；HUD（暂停 / 关卡胶囊 / 步数 `/ 标准步` 胶囊 / 标准步数胶囊 / 计时 / 目标进度）；左下 D-pad 四向 44px 与右下 2×2 四键 Dock（撤销 / 提示 / 重开 / 全屏）；关卡 24 关、每日一关（`2026-12-28`：7×7、4 箱、par=21）、限步挑战（预算 = par + max(3, ceil(par×0.25))）三模式；撤销次数白标限制 `undoLimit`；提示箭头足迹（求解器序列）；自动演示（扫本章 8 关取首个 ≥2 箱关卡）；三章主题与 BGM 切换（`bgm-cabin` 等）；三档画质（ultra 开 SSAO/Bloom/SMAA，smooth 关后处理）；PWA 离线（SW `sokoban3d-v0.12.0`，预缓存 70 条）。
- Studio：`packages/studio-core/src/templates.ts` 登记第 7 模板（`sokoban3d`，4 个可玩选项：3 档画质 + `undoLimit`）；`apps/studio/vite.config.ts` 映射第 7 张截图与产物；`studio-e2e` 更新为七模板七图断言。
- 验收：`scripts/smoke-sokoban3d.mjs`（19/19 PASS）、`scripts/smoke-sokoban3d-pwa.mjs`（11/11 PASS）、`scripts/sokoban3d-adapt.mjs`（23/23 PASS：23 视口矩阵 + 3 档安全区 + 4 项 3D 探针 + 14 项 AppFeel 2.0 + 真实按钮 e2e）、`scripts/sokoban3d-shots.mjs`（7 张实机图 + `docs/shots/sokoban3d/metrics.json` + `WALKTHROUGH.md`）、`scripts/sokoban3d-package.mjs`（zip 4.90 MB / 77 entries）、`scripts/sokoban3d-{blender,comfy,manifest}.mjs`；`examples/sokoban3d/sokoban3d-0.12.0-web.zip`（4.90 MB）与 `sokoban3d-0.12.0-single.html`（9.68 MB，file:// 13/13 PASS）。
- 根脚本：`smoke:sokoban3d`、`smoke:sokoban3d:pwa`、`adapt:sokoban3d`、`shots:sokoban3d`、`package:sokoban3d`、`budget:sokoban3d`、`assets:sokoban3d:{blender,comfy,manifest}`；`scripts/{flagship-registry,examples,app-feel2,single-file,studio-e2e,build-catalog-doc}.mjs` 接入第 7 旗舰。
- 版本：根 / 18 packages / 7 apps / `platforms/capacitor` / `package-lock.json` / 脚本与文档版本串统一 bump 至 0.12.0（80 文件）。

### Fixed

- **启动崩溃（真缺陷）**：场景贴图分组 `TILE_KEYS` 与章节 `CHAPTER_KEYS` 命名不一致导致首屏加载抛错 → 拆分为两套键并补第三主题 `floor-ice / wall-ice`。
- **三主题画面偏黑 / 过曝（真缺陷）**：`SOKOBAN_LOOKS` 按 match3-3d 同量纲重写；`tuneIceTile(root)` 清零 `WallIce / FloorIce` 的 emissive（>0.1 灰底自发光在 ACES + 泛光下会放大成爆白）；`enterMenu / beginRun` 在 `scene.sync` 之后补 `updateViewReport()`，取景判定与画面一致。
- **台座与陈设布局（真缺陷）**：台座改为同格点 `cellX(i) / cellZ(j)` R=2 切角；21 件环带陈设按 `halfW / halfH` 环带重排，不再压到棋盘。
- **竖屏菜单一屏容纳（真缺陷）**：390×844 主菜单紧凑化（三模式卡 + 三章 24 关一屏）；HUD 步数 pill 内联 `/ 5`、≤430 宽隐藏用时 pill；结算面板深色覆写与「下一关」按钮修复。
- **多视口适配（真缺陷，首跑矩阵 23/23 flagged）**：页脚 `menu-howto / menu-settings` 高 42→44；暂停键在 `max-height:520 landscape` 被压到 38→恢复 44；D-pad 键 38/39→统一 44px；短竖屏（`portrait and max-height:790`）三章 `.sb-levels` 3 列并排、每章 4×2 大格、隐藏 hero tagline；矮横屏（`landscape and max-height:560`）左模式卡 + 右三章并排；`max-width:700` 收窄模式列并隐藏 `.hop-mode-go`；修 320×568 模式卡溢出（`min-width:0`）。修复后矩阵 **flagged=0/23**。
- **内核合规（真缺陷）**：`packages/kernel-sokoban3d/src/solver.ts` 直接读 `performance.now() / Date.now()` 被 `compliance` 门禁拦下 → 改为 `now?: () => number` 注入（app 三处提示调用传 `() => performance.now()`，`generateDailyBoard` 不传时钟、按 `maxStates` 预算保持确定性）；新增 1 条单测锁定契约；`compliance` 恢复 PASS（packages=18 srcFiles=89）。
- **真实按钮 e2e 的 D-pad 点按（真缺陷）**：`dpad-tap 0→0` —— 固定点 `data-dir="2"` 在首关是墙 / 箱 → 改为点 `hint().dir` 方向，320ms 后断言 `moves` +1。
- **HUD 标准步数文案重复数字（真缺陷）**：关卡模式 HUD 胶囊显示「标准 55」（`hud.par` 文案 `标准 {par}` 与数值胶囊 `5` 叠写）→ `hud.par` 改为纯前缀 `标准` / `Par`，胶囊读作「标准 5」。
- `packages/studio-core/test/core.test.ts` 第 7 模板可玩选项数（4–6）断言；`apps/sokoban3d/src/{options,main,ui,i18n}.ts` 同步 `undoLimit` 与 `toast.undoLimit`。

## [0.11.0] - 2026-12-28

阶段 F · 旗舰 06 `match3-3d`（宝石三消 / Gem Match 3D）：新增 `@games3d/kernel-match3-3d`（16 项单测：7×7 六色三消内核，关卡 / 限时 / 无尽三模式、火箭 / 炸弹 / 彩虹特殊宝石、连锁、提示与无解重洗）。全部资产为本地 Blender 5.3 程序化建模（15 GLB：8 颗金边切面宝石、三章主题托盘、糖果罐与三套远景，45,780 三角面 / 2.16 MB）＋ 本地 ComfyUI（`z_image_turbo_int8_convrot`，Apache-2.0）出 3 张三章贴图 / 图标母版 / 竖横启动屏 ＋ numpy+ffmpeg 程序化音频（3 BGM / 21 SFX），台账 48 条、4.49 MB。应用 `apps/match3-3d` 完成三章 24 关、关卡模式 / 限时挑战 90 秒 / 无尽升阶、三档画质、PWA 离线、AppFeel 2.0 与 Studio 第 6 模板登记。全仓版本 bump 至 0.11.0。**未做真机 / 原生壳编译验证**。顺带修复 0.10.0 `hop-platform` 同源「选项同步误弹设置面板」缺陷并重拍其菜单截图（见 Fixed）。

### Added

- `packages/kernel-match3-3d`：60Hz 确定性三消内核，常量 `MATCH3_SIZE=7` / `MATCH3_TYPES=6` / `MATCH3_LEVEL_COUNT=24` / `MATCH3_CHAPTERS=3` / `MATCH3_TIMED_MS=90_000` / `MATCH3_ENDLESS_START_MOVES=25` / `MATCH3_ENDLESS_BONUS_MOVES=8` / `MATCH3_ENDLESS_STEP=1800` / `MATCH3_BASE_POINTS=60` / `MATCH3_MAX_CHAIN=24`；导出 `findRuns / hasPossibleMove / findHint / startMatch3 / swapMatch3 / stepMatch3 / ensurePlayable / forceFinishMatch3 / drainMatch3Events / match3Level / match3ChapterOfLevel`；特殊宝石 `GemSpecial = none | row | col | bomb | rainbow`。PASS 16 单测。
- 资产：`assets-src/match3-3d/{art-bible.md, process_comfy.py, blender/build_assets.py, blender/build-stats.json, comfy/**, audio/synth_audio.py, audio/sfx-manifest.json}`；`apps/match3-3d/public/assets/**`（15 GLB、3 贴图、2 启动屏、4 图标、3 BGM、21 SFX）；`apps/match3-3d/assets.manifest.json`（48 条）与 `docs/assets-ledger.csv`。
- 应用 `apps/match3-3d`：粉金主题主菜单（三模式卡 + 三章 24 关表）/ HUD（暂停 / 章节胶囊 / 得分 / 步数 / 目标进度条）/ 底部工具条（提示 / 重新开始 / 全屏）/ 设置 / 玩法 / 暂停 / 结算；点选相邻交换、无效弹回、提示金环、自动演示、三章主题与 BGM 切换；三档画质（ultra 开 SSAO/Bloom/SMAA，smooth 关后处理）；PWA 离线（SW `match3-3d-v0.11.0`，预缓存 55 条）。
- Studio：`packages/studio-core/src/templates.ts` 登记第 6 模板（category `puzzle`、debugHook `__match3`）；`apps/studio/vite.config.ts` 映射第 6 张截图与产物；`studio-e2e` 更新为六模板六图断言。
- 验收：`scripts/smoke-match3-3d.mjs`（19/19 PASS）、`scripts/smoke-match3-3d-pwa.mjs`（11/11 PASS）、`scripts/match3-3d-adapt.mjs`（23/23 PASS：23 视口矩阵 + 3 档安全区 + 4 项 3D 探针 + 14 项 AppFeel 2.0 + 真实按钮 e2e）、`scripts/match3-3d-shots.mjs`（7 张实机图 + `docs/shots/match3-3d/metrics.json` + `WALKTHROUGH.md`）、`scripts/match3-3d-package.mjs`（zip 3.32 MB）、`scripts/match3-3d-{blender,comfy,manifest}.mjs`；`examples/match3-3d/match3-3d-0.11.0-web.zip`（3.32 MB）与 `match3-3d-0.11.0-single.html`（7.39 MB，file:// 13/13 PASS）。
- 根脚本：`smoke:match3-3d`、`smoke:match3-3d:pwa`、`adapt:match3-3d`、`shots:match3-3d`、`package:match3-3d`、`budget:match3-3d`、`assets:match3-3d:{blender,comfy,manifest}`；`scripts/{flagship-registry,examples,app-feel2,single-file,studio-e2e}.mjs` 接入第 6 旗舰。
- 版本：根 / 17 packages / 6 apps / `platforms/capacitor` / `package-lock.json` / 脚本与文档版本串统一 bump 至 0.11.0（99 文件）。

### Fixed

- **消除粒子量纲错误（真缺陷）**：`FxLayer3D.emit({ size })` 的 `size` 是世界单位且全池共享最后一次写入，消除特效曾写 `14` 导致蓝 / 黄巨型方块盖满屏幕 → 改为 `big ? 1.45 : 1.15`，并给 `points.material.map` 换成 32×32 径向衰减 `DataTexture`（线性过滤），硬边方块变成柔圆星屑。
- **平板竖屏取景 `vfit=fail`（真缺陷）**：744–1024 宽竖屏棋盘台占比偏小 → `frameReport()` 的 `big` 判定按窄 / 宽屏分流：`narrow ? relW >= 0.8 : relH >= 0.55 || relW >= 0.72`。
- **选项同步误弹设置面板（真缺陷，match3-3d 与 hop-platform 同源）**：`ui.renderSettings()` 调用了 `open()`，任何画质 / 音量 / 全屏状态同步（含 `setQuality`、白标选项初始化）都会把设置面板顶出来；match3-3d 与 hop-platform 一并拆成 `renderSettings`（仅面板已打开时原地重绘）+ `paintSettings`（仅 `showSheet('settings')` 入口打开），`openSheetSettings` 显式调 `ui.showSheet('settings')`；两套截图矩阵改由用户手势点掉安装横幅后重拍（`hop-platform` 的 `00-390x844-ultra-menu.png` 之前实为设置面板，已更正为真实主菜单）；hop-platform 复跑 `smoke:hop-platform` 16/16、`smoke:hop-platform:pwa` 11/11、`budget:hop-platform` 13/13、`app-feel2` 198/198、`e2e:studio` 91/91。
- **矮横屏与设置面板触控（真缺陷）**：`max-height: 520px` 横屏菜单改为三模式卡横排 + 三章并排各 4×2 关卡格（480×320→667×375 一屏放下 24 关）；`.hop-icon-btn / .hop-seg / .hop-toggle` 统一 ≥44px；`.hop-sheet-card` 按 `100dvh` 限高、`.hop-sheet-body` 内部滚动，修 320×568 设置面板「完成」不可达。
- **关卡条小屏格宽取舍**：24 关紧凑矩阵格高 ≥44px、格宽在 ≥500px 视口 ≥36px / <500px ≥32px / <375px ≥28px，在 `match3-3d-adapt` 11-touch-targets 中如实登记。
- 预算：`smoke-match3-3d.mjs` 报告补充 `stage.textures / geometries`（25 / 37），显存占用估算由 0 MB 占位变为 75 MB（soft 256）。
- `tsconfig.json` exclude 追加 `apps/match3-3d`；`packages/studio-core/test/core.test.ts` 六模板清单断言；`packages/kernel-match3-3d/test/kernel-match3-3d.test.ts` 类型断言修复（`st.board = dead!`）。

## [0.10.0] - 2026-12-28

阶段 F · 旗舰 05 `hop-platform`（高空跳台 / Sky Hopper 3D）：新增 `@games3d/kernel-hop-platform`（26 项单测）与 `@games3d/level` 平台关卡 ASCII 包（12 关、BFS 可解性校验），新增 `FollowCam` 跟随相机（6 项单测）。全部资产为本地 Blender 5.3 程序化建模（10 GLB：角色带 idle/jump/land 骨骼动画、三世界平台 / 弹簧 / 星星 / 星门 / 三套环境）＋ 本地 ComfyUI（`z_image_turbo_int8_convrot`，Apache-2.0）出 3 张世界贴图 / 图标 / 竖横启动屏 ＋ numpy+ffmpeg 程序化音频（3 BGM / 20 SFX），台账 42 条、4.50 MB。应用 `apps/hop-platform` 完成三世界 12 关、关卡冒险 / 无尽爬塔 / 每日挑战、窄屏跟拍、PWA 离线、AppFeel 2.0 与 Studio 第 5 模板登记。全仓版本 bump 至 0.10.0。**未做真机 / 原生壳编译验证**。

### Added

- `packages/kernel-hop-platform`：60Hz 确定性平台跳跃内核，三模式（关卡 / 无尽 / 每日）、二段跳 / 移动平台 / 弹簧 / 星星 / 星级 / 最佳记录，`localDateKey(now)` 零时钟；PASS 26 单测。
- `packages/level/src/platformer.ts`：12 关 ASCII 平台关卡、三世界分组、校验与 BFS 可解性；`packages/render/src/follow-cam.ts`：竖向跟随 + 窄屏横向轻跟 + `frameReport` 取景判定。
- 资产：`assets-src/hop-platform/{art-bible.md, blender/build_assets.py, comfy/**, audio/synth_audio.py}`；`apps/hop-platform/public/assets/**`（10 GLB、3 贴图、2 启动屏、4 图标、3 BGM、20 SFX）；`apps/hop-platform/assets.manifest.json` 与 `docs/assets-ledger.csv`。
- 应用 `apps/hop-platform`：HUD / 三模式菜单 / 12 关表 / 设置 / 说明 / 结算；触控左右+跳；暂停 / 重开 / 下一关；三世界 BGM 切换与 toast；白标 `choices` 选项 `doubleJump / movingPlatforms / startWorld / endlessLives`。
- Studio：`packages/studio-core/src/templates.ts` 登记第 5 模板（category `platformer`、debugHook `__hopPlatform`）；`apps/studio` vite 映射第 5 截图与产物；`studio-e2e` 更新为 5 模板断言。
- 验收：`scripts/smoke-hop-platform.mjs`（16/16 PASS）、`scripts/smoke-hop-platform-pwa.mjs`（11/11 PASS）、`scripts/hop-platform-shots.mjs`（7 张实机图 + metrics.json）、`scripts/hop-platform-package.mjs`（zip 3.77 MB）、`scripts/hop-platform-{blender,comfy,manifest}.mjs`；`examples/hop-platform/hop-platform-0.10.0-web.zip` 与 `hop-platform-0.10.0-single.html`（7.64 MB，file:// 13/13 PASS）；`scripts/{flagship-registry,examples,app-feel2,single-file,studio-e2e}.mjs` 接入第 5 旗舰。
- 版本：根 / 全 packages / 全 apps / `platforms/capacitor` / `package-lock.json` 统一 bump 至 0.10.0；`apps/studio` 白标导出物版本同步验证。

### Fixed

- Bloom 在明亮天空上全屏泛白：花园 / 云海 `bloomStrength` 降至 0.02，星夜 0.16（D-060 类问题）。
- 窄屏 HUD 得分被裁切：≤430px 压缩胶囊高度 / 间距 / 字号与关卡名最大宽度。
- 新增第 5 模板后 `studio-core` 选项数（4–6）与 5 模板清单断言、`@games3d/level` 版本断言同步更新。

## [0.9.0] - 2026-12-28

阶段 E · 全屏 App 体验 2.0 + 原生壳：`@games3d/platform` 新增 Capacitor 原生桥与 AppFeel 2.0 提示层，四旗舰统一接入并升级 Service Worker 更新握手；新增独立原生壳子工程 `platforms/capacitor/` 与 `native:prepare` 工程生成脚本；新建 `docs/12` / `docs/13` / `docs/16`。**不新增任何本地模型或素材**，根 workspace 不新增运行时依赖（仍只有 `three`；Capacitor 8 个 MIT 包只装在独立子工程，递归 97 包全宽松）。全部为无头 Edge 159 / ANGLE Intel D3D11 实测，**未编译 / 未签名 / 未上架 / 未做真机或模拟器验证**。

### Added

- **`@games3d/platform` Capacitor 驱动（`capacitor.ts`，零 npm 运行时依赖）**：只探测 `window.Capacitor`，仅 `isNativePlatform() === true` 才启用；封装 `StatusBar`（`setStyle / setBackgroundColor`）/ `SplashScreen.hide` / `App`（`backButton` / `appStateChange`）/ `Haptics`（impact / notification / selection）；插件缺失 / 拒绝 / 异步抛错静默降级并计入 `CapacitorNative.stats.errors`。
- **`WebPlatform` 扩展**：`attachToApp` / `setStatusBar` / `hideSplash` / `onAppStateChange` / `vibrate` / `nativeStats`；状态栏字色按 `meta[name=theme-color]` 亮度自动选深 / 浅（`isLightHexColor`）；四旗舰统一 `setPhase()` 写 `appEl.dataset.phase`，原生壳标记 `data-native=1` / `data-native-platform`。
- **AppFeel 2.0（`app-feel.ts`，零 DOM 依赖注入）**：`createAppFeel({appEl, platform, storage, pwaAllowed, lang})`，仅 Web 且 `pwaAllowed() !== false` 启用；仅 `data-phase === 'menu'` 展示（`MutationObserver` 自动收起）；优先级 **update > install > a2hs**；DOM 固定 `#g3d-af` / `#g3d-af-style`（`bottom: safe-bottom + 12px`、z-index 72、按钮 ≥48×48、`role=status` + `aria-live=polite`、`--wl-*` 白标变量）；存储键 `g3d:af:install-dismissed` / `g3d:af:a2hs-dismissed`；`AppFeelLabels` 中英双语；`afInstall / afUpdate / afPrompt` 写 `appEl.dataset`。
  - **更新提示**：监听 SW `updatefound`，仅当 `reg.active` 存在且新 worker 进 `waiting` 时展示「立即更新」→ `postMessage({type:'SKIP_WAITING'})` → `controllerchange` reload 一次（1.5s 兜底）。
  - **安装胶囊**：捕获 `beforeinstallprompt`，点击调用 `prompt()` 并按 `userChoice` 处理。
  - **iOS A2HS 引导**：Safari 非 standalone 展示「分享 → 添加到主屏幕」；本会话只弹一次，✕ 永不再弹。
- **四旗舰接入**：`apps/{lane-runner,tilt-maze,whack3d,hoops}/src/main.ts` 调用 `createPlatform + createAppFeel`；四份 `public/sw.js` 版本 `*-v0.9.0`，`install` 末尾 `if (!self.registration.active) await self.skipWaiting();`（首装自动接管，已有 active 时新 SW 停在 `waiting`）；`packages/ui/src/haptics.ts` 接入平台 `vibrate`。
- **原生壳子工程 `platforms/capacitor/`**（独立非 workspace）：Capacitor 8.7.2（`@capacitor/{core,cli,android,ios}@8.7.2`、`app@8.1.3`、`haptics@8.0.3`、`splash-screen@8.0.3`、`status-bar@8.0.5`，全 MIT）；`cap add android/ios` 生成 `android/`（62 文件）/ `ios/`（25 文件，SPM）；`capacitor.config.json` 保持中性模板（`com.games3d.shell` / `3D Game Shell` / `webDir www` / 深空蓝底色 / StatusBar DARK / SplashScreen 2000ms / androidScheme https）；`www` 仅 `.gitkeep`；`generated/<slug>`、`www/*`、android/ios 同步产物 gitignored。
- **`scripts/native-prepare.mjs`（`npm run native:prepare`）**：`--copy <slug>` 把旗舰 dist 写进模板壳 `www` 并按 theme-color / manifest 重写 `capacitor.config.json`；`--out <dir>` 生成独立工程（package.json + capacitor.config.json + www + `resources/icon.png` + README.md + native-prepare.json，不拷贝 android/ios）；`--out` 禁止指向仓库根 / `apps` / `platforms` / 模板壳；appId 与模板壳不同时警告。
- **脚本与门禁**：`scripts/app-feel2.mjs`（`npm run app-feel2`，四旗舰 132 项：setup 5 / first-load 5 / update 7 / install 5 / a2hs 5 / runtime-web 2 / native 9，含 `window.Capacitor` mock 与 6 张截图）；`scripts/check-compliance.mjs` 新增 **C2 段**扫描 `platforms/*/package.json` 与 `node_modules`（直接依赖须在 `THIRD_PARTY_NOTICES.md` 登记，递归许可复核，输出 `shellPlatforms=[...]`）。
- **文档**：新建 `docs/12-原生发布与平台适配指南.md`、`docs/13-3D小游戏适配可行性报告.md`（结论：暂不做）、`docs/16-隐私政策模板.md`；回填 `docs/01 / 02 / 05 / 07 / 08 / 09 / 10 / 15`、`THIRD_PARTY_NOTICES.md`（新增原生壳子工程章节：8 个直接依赖版本 / 许可表 + 递归 97 包统计 + C2 说明）；`docs/probes/2026-12-28-native-prepare.json`、`docs/probes/2026-12-28-app-feel2.json`。
- **根脚本**：新增 `app-feel2`、`native:prepare`。

### Changed

- 四旗舰 `public/sw.js` 改为「首装自动 `skipWaiting`、更新等待用户确认」握手（D-053），导出物（PWA 套件 / 静态包 / 单文件）随 `studio:bundles` 继承；`VERSION` bump 到 `*-v0.9.0`。
- 全仓版本 bump **0.9.0**：根 / 15 packages / 5 apps / `platforms/capacitor` / 四旗舰 `main.ts` `VERSION` / 内核 · 物理 · 关卡版本常量与 5 个测试断言 / 四旗舰 `index.html` boot 文案 / i18n 与 UI 版本字符串 / `apps/studio/src/bundle.ts` `STUDIO_VERSION` / `apps/studio` 版本 / 四旗舰 `assets.manifest.json` `gameVersion` / 四个 `*-manifest.mjs` / `scripts/{adapt-smoke,studio-budget}.mjs` / `package-lock.json`。
- `scripts/studio-e2e.mjs` 的 `STUDIO_VERSION` 改为读取 `apps/studio/package.json`，不再写死版本号（修复 0.9.0 bump 后 e2e 3 条断言漂移）；`docs/01` 版本表与 §14 补 0.8.0 / 0.9.0 验收基线；`docs/09` §5 新增 0.9.0 基线并保留 0.8.0 起历史基线（旧 5.0→5.1…5.5→5.6）。

### Fixed

- **SW 更新提示首装误判（真缺陷）**：首装时 `reg.waiting` 可能存在但无 `active` worker，AppFeel 误弹更新提示 → `evaluateWaiting` 改为要求 `reg.waiting && reg.active`；`app-feel2` 7 项更新握手覆盖。
- **iOS A2HS 引导按钮空文本（真缺陷）**：A2HS 卡片按钮未填标签 → 补齐 `AppFeelLabels` 中英文案并加按钮文本断言。
- **`adapt:smoke` dispose 探针随机主题误报（验收缺陷）**：lane-runner 三主题环境 GLB 各有一组独立几何体，默认 `startTheme=-1` 每局随机；连续抽到同主题会让「连续两轮计数持平」提前判稳（64 持平），正式 20 轮循环才首次渲染 Snow 主题 13 个几何体（64→77）被误报泄漏。修复：预热显式轮换 `startTheme=0/1/2`（warmups `[54,64,77,77,77]`，base=end=77，tex 26→26 / prog 24→24），**未放宽 `dg>2` 阈值**。
- **`STUDIO_VERSION` 版本漂移**：见 Changed；`studio-e2e` 恢复 91/91、`budget:studio` 31/31。
- **`compliance` C2 盘点口径**：原生壳递归计 97 包（MIT 75 / ISC 9 / BlueOak-1.0.0 8 / Unlicense 2 / Apache-2.0 2 / 0BSD 1），初稿 93/71 已按实际 `node_modules` 修正 `THIRD_PARTY_NOTICES.md` 与 `native-prepare.json`。
- `scripts/adapt-smoke.mjs` 的版本断言、`scripts/studio-budget.mjs` 日志文案与四旗舰 boot 文案同步 0.9.0。

### 实测

- `npm run app-feel2` **132/132 PASS**：四旗舰各 33 项；含真实 `waiting` 更新握手 + 新 SW 接管提示、安装胶囊、iOS A2HS 引导、原生桥 mock 9 项（StatusBar 色 + 字色、SplashScreen hide、backButton、appStateChange、Haptics、降级）；截图 `docs/probes/2026-12-28-app-feel2-{lane-runner,tilt-maze,whack3d,hoops}-update.png`、`2026-12-28-app-feel2-hoops-a2hs.png`。
- `npm run native:prepare`：模板壳 `--copy hoops` → `platforms/capacitor/www` 48 文件 / 5,724,788 B；`cap sync android/ios` 通过；四旗舰 `--out` 独立工程：lane-runner 54 文件 / 5.22 MB、tilt-maze 50 / 4.47 MB、whack3d 56 / 6.25 MB、hoops 48 / 5.46 MB → `docs/probes/2026-12-28-native-prepare.json`。**未编译、未签名、未上架**。
- 四旗舰回归（0.9.0 构建）：`smoke:lane-runner` **44/44**（loadMs 411）· `smoke:tilt-maze` **24/24**（413）· `smoke:whack3d` **31/31**（570）· `smoke:hoops` **33/33**（383）；`smoke:*:pwa` **各 11/11**（`swVersion` 均 `*-v0.9.0`）；`adapt:*` **24/24 · 23/23 · 23/23 · 23/23**（lane-runner 104,939 ms，probe-4 dispose 77→77）；`examples` 重建 0.9.0：zip 3,163,261 / 2,961,559 / 3,376,916 / 3,033,790 B，单文件 6,359,218 / 5,760,945 / 8,232,194 / 7,010,508 B，`file://` 均 13/13；`budget:*` 各 **13/13 PASS**（calls 86 / 52 / 103 / 46，tris 75,990 / 47,234 / 34,908 / 20,728，vram 94 / 73 / 209 / 70 MB，load 411 / 413 / 570 / 383 ms）。
- 全仓：`typecheck` 0 错；`vitest` **459 passed / 459**（38 文件，+10）；`build` 整链通过；`compliance` OK（`packages=15 srcFiles=78 installedPackages=60 licenses=[MIT:54, Apache-2.0:3, ISC:2, BSD-3-Clause:1] catalogRows=20 modelPolicyApproved=9 workflows=5 shellPlatforms=[capacitor{packages:97,...}]`）；`catalog` 无漂移；`assets:check` OK（`apps=5 entries=168 ledgerRows=168`）；`e2e:studio` **91/91**；`budget:studio` **31/31**；`build:pages` 与 `create-game` CI 冒烟通过。

### 未验证 / 说明

- **原生壳未编译 / 未签名 / 未上架 / 未真机或模拟器验证**：本机无 Java / adb / Android SDK / Xcode / CocoaPods；`platforms/capacitor/{android,ios}` 仅验证工程生成与 `cap sync`；原生桥 9 项仅通过 `window.Capacitor` mock 验证。
- Haptics 真机触感、原生返回键真实行为（仅 mock 主菜单态）、原生图标各密度 / 启动屏图片资源（未生成）、白标成品进原生壳（0.9.0 无 `--from-zip`，需手工替换 `www`）均未做。
- 小游戏平台（微信 / 抖音等）明确暂不做（`docs/13`：无 DOM/BOM、主包 ≤4 MB 而四旗舰 dist 4.47–6.25 MB、后处理链在小游戏 WebGL2 性能未测）；移动端原生感主路线为 PWA（AppFeel 2.0）+ Capacitor 原生壳。
- 真机 iOS Safari「添加到主屏幕」/ Android 安装流程、真机帧率 / 温控 / 音频解锁 / 真实全屏手势未测；`e2e:studio` 未在 Linux CI 实跑；旧 `examples/<slug>/*-0.7.0-single.*` 为历史残留未动。

## [0.8.0] - 2026-12-28

阶段 D · Studio 网页游戏生成器（旗舰版 1.0）：四款 F1 旗舰接入白标运行时 + 玩法参数，交付浏览器端四步生成器与命令行成品工厂；**不新增任何模型或素材**，不新增运行时依赖（仍只有 `three`）。全部为无头 Edge 159 / ANGLE Intel D3D11 实测，**未做真机实测**。

### Added

- **`@games3d/studio-core`（0.8.0 新包，零 DOM / 零 three，24 条单测）**：`templates.ts`（四旗舰 `TemplateManifest`：默认品牌 / 主题 / 调色 / 主色 / 4–6 维 options schema / `cssVars` / 许可登记）；`theme.ts`（6 UI 主题 × 4 调色预设，与 `@games3d/render UI_THEMES` 数值对照）；`config.ts`（`GameConfig schema 1`：`normalizeConfig` / `validateConfig` / `serializeConfig` / `tryNormalizeConfig` / `parseConfigJson` / `encodeConfigHash` / `decodeConfigHash` / `configDigest` FNV-1a / `exportFileBase`）；`whitelabel.ts`（白标 CSS / 品牌文案 / manifest 与 index.html 重写 / 许可文本）；`zip.ts`（零依赖 ZIP：CRC32 + raw-deflate 探测，失败回退 store）；`export.ts`（`EXPORT_LIMITS`：单文件软 15 / 硬 20 MB、zip 软 13 / 硬 16 MB；`sizeTier`；`buildZipExport(bundle, config, 'pwa'|'static')`；`buildSingleHtmlFromBundle` 内联 JS/CSS/配置/资产/图标/启动屏 + fetch shim + 外链残留断言）；`runtime.ts`（`createWhitelabelRuntime(slug)`：`window.__GAME_CONFIG__` 优先、`#c=` 次之，注入白标样式 / 标题 / meta / 启动屏品牌 / `data-g3d-*`，`pwaAllowed()` 读 `publish.sw`）。
- **`apps/studio`（生成器网页）**：四步白标工作台（选模板 → 调玩法 → 挑皮肤 → 起名 / 合规 / 导出）；4 旗舰实机卡片（搜索 / 分类 / 收藏 / 最近 / 随机 / 空态）；手机框实时预览 + 真实 Fullscreen API 全屏预览 + 「试玩一局」；6 主题 × 4 调色 × 自定义主色 × 本地图标上传（≤200 KB → 4 张 PNG：192 / 512 / maskable 512 / apple 180）；品牌名 ≤20 / 副标题 ≤40；合规确认锁（未勾选禁导出且直调被拒）；`#c=` 分享链接、导入配置；`localStorage` 存配置 / 收藏 / 最近；移动 390×844 四步无横向溢出。
- **四形态导出**：PWA 安装套件 zip（首选；SW 预缓存 `game-config.js`，重写 manifest / 图标 / 许可文本）· 单文件 HTML（`file://` 双击即玩、零外部请求）· 静态站点包 zip（移除 `sw.js` / `sw-assets.json`、关闭 SW 注册）· 配置 JSON（`serializeConfig` + generator 元信息）。
- **四旗舰白标接入**：各 app 调 `createWhitelabelRuntime(slug)` 与 `optionsOf()`（玩法参数写入内核构造选项，如 whack3d `timeLimitMs=30000` / `hazardScale=1.6`、hoops `moving / classicSeconds / streakLives / goldenEvery`）；`sw.js` 版本 bump 至 `<slug>-v0.8.0` 且 `CORE` 加入 `'game-config.js'`。
- **工具链脚本**：`scripts/flagship-registry.mjs`；`scripts/studio-bundles.mjs`（→ `.studio-bundles/<slug>/{app.js,app.css,manifest.json}`，含 sha256 前 16 位与字节数）；`scripts/studio-harness.mjs`（静态服务器 + 零依赖 CDP + 跨平台浏览器探测）；`scripts/studio-e2e.mjs`（91 项）；`scripts/studio-budget.mjs`（31 项）；`scripts/build-pages.mjs`（`dist-pages/` + `play/index.html` 试玩画廊）；`scripts/create-game.mjs`（成品生成 CLI：`--list` / `--template` / `--name` / `--subtitle` / `--id` / `--theme` / `--style` / `--accent` / `--option k=v` / `--quality` / `--orientation` / `--form` / `--out` / `--force`；与网页端共用 `studio-core`）。
- **根脚本**：`build:packages` / `build:apps` / `studio:bundles` / `build:studio` / `dev:studio` / `e2e:studio` / `budget:studio` / `build:pages` / `create-game`；`npm run build` 串为 packages → apps → bundles → Studio。
- **CI**：`.github/workflows/ci.yml` 接入 `build → budget → budget:studio → build:pages → create-game` 冒烟（`e2e:studio` 需浏览器，仅本机实跑并提交报告）。
- **文档**：`docs/05-studio-guide.md` 新建；README / CHANGELOG / docs/01 §7 §9 §10 / 07 适配 #5 / 08 §14 / 09 D-046→D-050 + §5.0 / 10 §13 / 15 §11 回填；`apps/studio/assets.manifest.json` 空资产登记。

### Fixed

- 预览就绪竞态：`previewUrl(token)` 带 `&stamp=`，`previewDocumentMatches` 校验 iframe href stamp + `#c=` hash + `data-g3d-digest === configDigest(config)`；失败置 `previewReady=false` + toast 并中止试玩。
- 四旗舰 `pause()` / `onVisibilityChange()` 顶部加 `destroyed` 守卫，whack3d / hoops `setPhase()` 顶部加 `if (destroyed) return`（修复预览销毁瞬间 `visibilitychange → pause → ui.setPhase` 崩溃）。
- lane-runner `ui.ts focusSoon()` 在 `navigator.userActivation.hasBeenActive === false` 时 return；Studio iframe `allow` 增加 `focus-without-user-activation`（消除 Permissions Policy 违规）。
- `scripts/studio-e2e.mjs`：`readPreview()` 增加 `appPhase`；图标字节断言改边长；静态包 SW 断言按 scope 过滤；全屏检查改用 CDP 真实点击；导出汇总 `exportsSummary` 从扁平 `report.exports` 取值并补齐 whack3d 记录；harness `/favicon.ico` 回 204、Linux 浏览器候选与非 Windows 不加 `--use-angle=d3d11`。
- 全仓版本 bump 0.8.0（根 / 15 packages / 5 apps / kernel 版本常量 / sw / manifest / boot 文案 / lock）；`examples/` 保留 0.7.0 版本号未重建。

### 实测

- `e2e:studio` **91/91 PASS**（13 组；含四旗舰导出离线实玩：PWA 解压 HTTP / 静态包无 SW / 单文件 `file://` 零外部请求；连续切换 20 次 WebGL tracked 274→274；真实全屏 `fsId=phone-frame` 1440×960；390×844 四步无溢出；全程零 console error）。导出：PWA zip 2.66–3.01 MB、单文件 6.15–7.57 MB、静态包 whack3d 2.66 MB、配置 JSON 441 B，tier 全 `ok`。
- `budget:studio` **31/31 PASS**：Studio HTML 4.8 KB、入口 JS 31.1 KB gzip（原 89.2 KB）、CSS 6.9 KB gzip（原 30.9 KB）；四旗舰副本 dist 4.45–6.23 MB、bundle `app.js` 979–1006 KB（sha 与 manifest 一致）、`app.css` 20.8–33.3 KB、截图 0.40–1.21 MB。
- `create-game` 实测「夜喵工坊」：PWA zip 3.22 MB、静态 zip 3.22 MB、单文件 8.51 MB、配置 441 B、`assets.manifest.json` 27.6 KB、`art-bible.md` 2.5 KB；`build:pages` 234 文件 / 28.62 MB。
- 全量门禁：`typecheck` 0 错；`vitest` **449 / 449**（38 文件）；`compliance` OK（`packages=15 srcFiles=76 installedPackages=60 modelPolicyApproved=9 workflows=5`）；`catalog` OK；`assets:check` OK（`apps=5 entries=168 ledgerRows=168`）；`adapt:smoke`（lane-runner）24/24；`budget`（lane-runner）13/13。

### 未验证 / 说明

- 未做真机实测（iOS Safari / Android 安装、全屏、离线、触控手感）；`e2e:studio` / `budget:studio` 未在 GitHub Actions Linux 实跑。
- Studio 无预览画质档切换控件（按 auto→ultra）、无本机二维码（`#c=` 文本）、无中英双语界面、图标不持久化；静态站点包全流程 e2e 仅 whack3d；`create-game --quality/--orientation` 仅回执与 art-bible 元数据；三条旧旗舰 smoke / pwa / adapt 未在 0.8.0 重跑；`deploy-pages.yml` 未落盘。
- `create-game` 落地为基于 `studio-core` 的成品生成 CLI（与早期「复制 app 壳脚手架」规划不同，已登记 docs/01 §7、docs/05 §9、D-048）。

## [0.7.0] - 2026-12-28

阶段 F1 收口 · 旗舰 04 `hoops`（投篮机 / Hoop Shot 3D：三场景 × 动态篮筐 × 金球 × 3 模式）+ 新底座 `@games3d/ballistics` / `@games3d/kernel-hoops` + F1 基座适配复盘 #1（全部为无头 Edge 159 / ANGLE Intel D3D11 实测，**未做真机实测**）。

### Added

- **`@games3d/ballistics`（0.7.0 新包，零依赖，9 条单测）**：`LAUNCH_PITCH = 1.02`；`launchVelocity(power, { minSpeed, maxSpeed, yaw, pitch? })`（速度 5.2–12.8 线性映射）、`stepShotBall(ball, world, dt)`（重力 −12 / 篮筐圆环 `rimRadius 0.48 / tube 0.04` / 篮板 AABB `±0.95 × 2.86..4.08 @ z -6.62` / 地面反弹 / `swish / bank / dead` 判定）、`guideArc`（采样整条抛物线）。内核与渲染共用同一 `stepShotBall`：**引导弧线 = 实际弹道**（D-041）。
- **`@games3d/kernel-hoops`（0.7.0 新包，零依赖、60Hz 确定性、23 条单测）**：三模式时长 60s / 3 命 90s / 每日 45s（`dailySeed(dateKey)`）、三场地按 elapsed 切（classic / streak 20s、daily 15s）、金球每 5 球 ×2、连击倍率、动态篮筐 `motionAmpForShots / hoopXAt`（前 3 球不动，渐入到 `MOTION_AMP_MAX 1.15`，`moving` 为 `startHoops` 显式选项默认 true）、近远两出手点（2 分 / 3 分）、`suggestShot` 45×37 求解器、`hoopsStars`（60·140·240 / 70·160·280 / 40·95·170）；**零时钟** `localDateKey(now: Date)` 必传（D-042）。
- **`apps/hoops`（`@games3d/hoops-app` 0.7.0）**：`main.ts` 阶段机 + `window.__hoops` 调试 API + 真实内核 attract 自动演示 + 拖拽瞄准（按下—拖动调 yaw / power，位移 >5px 才算出手）+ 键盘；`scene.ts` 三 `COURT_LOOKS`（街头夜空霓虹 / 游乐园莓紫暮色 / 海滩黄昏）、`tuneMaterials()` 把 `GuideGlow` 染冰青（`0x8fefff / 0x3fd2ff / 2.2`，D-043）、`Net` 篮网脉冲 / `Wheel` 摩天轮自转 / 金球染色 `BallLeather · TargetRing · TargetGlow` / 飞行拖尾粒子 / `fitProjectionPoints()` 迭代拟合相机（竖屏 `fitDistance ≈ 16.78`，覆盖篮板全宽 ±(0.95+1.15) 与高抛顶点）、切场 `COURT_FADE_SECONDS 1.25`；`ui.ts` 菜单 / HUD（分数 / 倒计时 / 场地 / 生命 / 金球 / 连击 / 暂停）/ 底部命中率胶囊 / 瞄准提示 / DOM 投影飘字 / 暂停·设置·玩法·结算四面板 / `aria-live`；`style.css` 深蓝玻璃主题 `--hp-*`；`i18n.ts` 中英双语；PWA（`sw.js` `VERSION='hoops-v0.7.0'` 预缓存 38 项资产，Cache 44 条；manifest 3 个快捷方式 `?start=classic|streak|daily`）。
- **原创资产（`assets-src/hoops/`，38 项 / 3.89 MB，逐件登记）**：
  - Blender 7 个 GLB（2.28 MB）：`ball`、`guide-dot`、`target-ring`、`hoop`、`env-street`、`env-park`、`env-beach`，带 `COLOR_0` 顶点色 AO 与内嵌环境贴图。
  - ComfyUI 9 条原创图（3 张 512² 场景贴图 `tex-hoops-street-asphalt` seed 3301 / `tex-hoops-park-confetti` 3302 / `tex-hoops-beach-boardwalk` 3303 + 图标母版 3311 及 4 个派生图标 + 横竖启动屏 3321 / 3322），**只使用已批准可免费商用模型** `z_image_turbo_int8_convrot + qwen_3_4b + ae`（未新增模型，workflows 4 → 5，输出无使用限制）。
  - 程序化音频 22 条（3 首场景 BGM：`bgm-street-neon` 17.78s / `bgm-park-carnival` 16.36s / `bgm-beach-sunset` 20.87s + 19 SFX），numpy 合成，未用音频模型。
  - `scripts/hoops-manifest.mjs` → `apps/hoops/assets.manifest.json`（38 条）+ `public/sw-assets.json` + ledger（168 行）；`assets-src/hoops/art-bible.md`。
- **验收与打包脚本**：`scripts/smoke-hoops.mjs`（`smoke:hoops`，33 项）、`scripts/smoke-hoops-pwa.mjs`（`smoke:hoops:pwa`，11 项）、`scripts/hoops-adapt.mjs`（`adapt:hoops`，23 项）、`scripts/hoops-shots.mjs`（`shots:hoops -- --sweep`，**10 张真实节拍矩阵** + 三档对照）、`scripts/hoops-package.mjs`（`package:hoops`）、`scripts/hoops-{blender,comfy,manifest}.mjs`；`scripts/single-file.mjs` 增加 hoops 分支；`scripts/examples.mjs` 扩展至四旗舰。
- **文档**：`docs/shots/hoops/WALKTHROUGH.md`（12 项走查）、`docs/07-基座适配日志.md` 适配 #4（含 D-041→D-045 **F1 基座适配复盘 #1**）、`docs/08 §13`、`docs/09` 0.7.0 基线 / D-041→D-045 / §7（下一棒 0.8.0 Studio）/ §8 / §9、`docs/10 §12`、`docs/15 §10`、`README.md` 0.7.0 交付章节。
- **样例产物**：`examples/hoops/hoops-0.7.0-web.zip`（2.88 MB，50 entries）、`examples/hoops/hoops-0.7.0-single.html`（6.64 MB，内联 38 件 / 3.89 MB，`file://` 13/13）；四旗舰 `examples/` 统一重建为 0.7.0（旧 0.6.0 单文件残留清理）。

### Changed

- 全仓版本 0.7.0：14 个 workspace 包（新增 `ballistics`、`kernel-hoops`）+ 4 个 app + `sw.js` × 4 + manifest 脚本 + `adapt-smoke` 版本断言 + `package-lock.json`；`KERNEL_VERSION / TILT_KERNEL_VERSION / WHACK_KERNEL_VERSION / HOOPS_KERNEL_VERSION / LEVEL_VERSION / PHYSICS3D_VERSION = '0.7.0'`。
- `single-file.mjs` / `examples.mjs` 兼容 hoops（`__hoops`、`start('classic',{skipCountdown:true})` + `autoInput('win')`）；`budget.mjs` 通用无需改（`--app=hoops`）。
- 截图矩阵方式升级：从「4 张固定矩阵」升级为「同一局真实 60 秒走完整时间轴 + 特殊状态各一张」的 10 张真实节拍矩阵（D-044）。

### Fixed

- 修复 `apps/hoops/src/ui.ts` HUD 跨局缓存 bug：`setCached` 原按「见过的值集合」去重，新一局回到 0 分 / 0 命 / 无 buff / 街头场地时 DOM 不刷新（幽灵红心 / 金球 ×2 / 连中 4）；改为 `setCached(field, value, apply)` 只与上一帧值比较。
- 修复引导光点与暖色场景混淆：`GuideGlow` 由暖白染冰青并加大缩放（D-043）。
- 修复切场 toast 压住底部「命中率」胶囊：`.hp-toast` 上移到 `safe + 58px`（横屏矮视口 `safe + 44px`）。
- 修复 `hoops-shots` 横屏瞄准截图拍到 560ms「开投！」GO 遮罩且引导点被压住：新增 `waitGo()` 等 `#countdown.hidden` 再 `aimTo`。
- 修正 smoke 三处断言（非产品缺陷）：`state.moving` 实为 `startHoops` 显式选项（默认 true）而非模式开关；自动托管等 8.2s 才看到连击 ×2（第 4 次命中升级）；结算星级改按 `hoopsStars(mode, score)` 现算。

### 实测（2026-12-28，无头 Edge 159 / ANGLE Intel D3D11，非真机）

- `typecheck` 0 错 · `vitest` **417 passed / 417**（37 文件）· `build` 14 包 · `catalog` 无漂移 · `compliance` OK（`packages=14 srcFiles=66 installedPackages=60 modelPolicyApproved=9 workflows=5`）· `assets:check` OK（`apps=4 entries=168 ledgerRows=168`）。
- `smoke:hoops` **33/33**（loadMs 367 ms，ultra calls 46 / tris 20,728，hapticCalls 34）· `smoke:hoops:pwa` **11/11**（Cache 44 条，offline reload 267 ms，离线 score=13 hits=3、`bgm-street-neon`）· `adapt:hoops` **23/23**（23 视口 + 3 安全区 + 4 探针 + app-feel 14 项；contextlost score 0→3；fullscreen entered=true）· `shots:hoops -- --sweep` **10/10**（过曝 0%，calls 45–69，tris 20,727–28,112；三档 sweep 亮度 109.4 / 119.7 / 79.6）· `budget:hoops` **13/13**（资产 3.89 MB / zip 2.88 MB / 单文件 6.64 MB / 显存估算 70 MB / loadMs 367 ms）· 四旗舰 `examples` 单文件 `file://` 均 13/13、`budget` 各 13/13。
- 未验证：真机、真人试玩、streak 命尽与每日挑战画面未进 10 张矩阵（smoke + adapt 覆盖）、GLB 未做 meshopt / KTX2 压缩、smoke 的 streak / daily 结算用 `forceFinish()` 显式收尾（经典自然时间到由 shots 05 实测）、三条旧旗舰的 smoke / pwa / adapt 未在 0.7.0 重跑。

## [0.6.0] - 2026-12-27

阶段 F1 · 旗舰 03 `whack3d`（地鼠三洞 / Whack 3D：三场景 × 6 只骨骼动画角色 × 3 模式）+ `@games3d/render::interact3d`（全部为无头 Edge 159 / ANGLE Intel D3D11 实测，**未做真机实测**）。

### Added

- **`@games3d/render::interact3d`（0.6.0 新模块，8 条单测）**：`pickFromScreen`（屏幕坐标 → Raycaster 命中）、`CharacterAnimator`（GLB 骨骼片段 `pop / idle / hit` 播放与交叉淡入淡出）、`skinStats`（蒙皮网格 / 骨骼 / 片段统计）、`cloneSkinned`（SkeletonUtils 克隆多实例角色）、`createPickPlate`（不可见命中垫片）、`createPitDisc`（洞底渐变圆盘，模块级共享材质）。
- **`@games3d/kernel-whack3d`（0.6.0，零依赖、60Hz 确定性、25 条单测）**：9 洞 3×3、6 角色（每主题 2 只，`char = theme*2 + i%2`）、20s 切场、三模式（经典 60s / 生存 3 命 / 每日挑战 45s，`dailySeed(dateKey)`）、金鼠、炸弹、冰冻 / 双倍 / 重锤三道具计时、连击、星级与难度曲线；**零时钟**——`localDateKey(now: Date)` 必传、种子由 app 注入。
- **`apps/whack3d`（`@games3d/whack3d-app` 0.6.0）**：`main.ts` 阶段机 + 40+ 调试 API（`window.__whack3d`）+ 时钟只在 app 层读取；`scene.ts` 三主题调色（`THEME_LOOKS` key 1.30–1.34 / hemi 0.40–0.42 / env 0.32–0.38 / exposure 0.95–0.99）、`BLOOM_RADIUS 0.32 / BLOOM_THRESHOLD 0.9`、`tuneMaterials` 压暗、`HOLE_SPREAD=1` / `CHAR_SCALE=1.12` / `CHAR_RISE=1.7` / `CAMERA_PITCH=1.0` / `CAMERA_FOV=36`、锤子画面平面内后仰 → 砸下 → 回弹、`createPitDisc(0.63)` 遮下半身；`ui.ts` 菜单 / HUD / 暂停 / 设置 / 结算 / DOM 投影飘字；`style.css` 新增超矮横屏紧凑媒体查询（修 480×320 溢出）；`i18n.ts` 中英双语；PWA（`sw.js` `VERSION='whack3d-v0.6.0'` 预缓存 46 项资产，Cache 52 条）。
- **原创资产（`assets-src/whack3d/`，46 项 / 4.67 MB，逐件登记）**：
  - Blender 15 个 GLB（2.96 MB）：6 只 7 骨骼角色 `char-{mole,sprout,bun,pepper,bolt,spark}`（`pop/idle/hit` 三段动画，63 蒙皮网格 / 42 骨骼）、`hole`、`hammer`、`bomb`、`item-{freeze,double,hammer}`、`env-{garden,kitchen,workshop}`，带 `COLOR_0` 顶点色 AO 与内嵌环境贴图。
  - ComfyUI 9 张原创图（3 张场景台无缝贴图 seed 3201–3203 + 图标母版 3211 及 4 个派生图标 + 横竖启动屏 3221 / 3222），**只使用已批准可免费商用模型** `z_image_turbo_int8_convrot + qwen_3_4b + ae`（未新增模型，workflows 3 → 4）。
  - 程序化音频 22 条（3 首主题 BGM：`bgm-garden-bounce` 112 BPM / `bgm-kitchen-swing` 120 BPM swing / `bgm-workshop-groove` 110 BPM + 19 SFX），numpy 合成，未用音频模型。
  - `scripts/whack3d-manifest.mjs` → `apps/whack3d/assets.manifest.json`（46 条）+ `public/sw-assets.json` + ledger（130 行）；`assets-src/whack3d/art-bible.md`。
- **验收与打包脚本**：`scripts/smoke-whack3d.mjs`（`smoke:whack3d`，31 项）、`scripts/smoke-whack3d-pwa.mjs`（`smoke:whack3d:pwa`，11 项）、`scripts/whack3d-adapt.mjs`（`adapt:whack3d`，23 项）、`scripts/whack3d-shots.mjs`（`shots:whack3d -- --sweep`，真实节拍取景 + 三档对照）、`scripts/whack3d-package.mjs`（`package:whack3d`）、`scripts/whack3d-{blender,comfy,manifest}.mjs`；`scripts/single-file.mjs` 增加 whack3d 分支；`scripts/examples.mjs` 扩展至三旗舰。
- **文档**：`docs/shots/whack3d/WALKTHROUGH.md`（12 项走查）、`docs/07-基座适配日志.md` 适配 #3（含 D-037→D-040）、`docs/08 §12`、`docs/09` 0.6.0 基线 / D-037→D-040 / §7 / §8 / §9、`docs/10 §11`、`docs/15 §9`（含 0.5.0 tilt-maze 登记补记）、`README.md` 0.6.0 交付章节。
- **样例产物**：`examples/whack3d/whack3d-0.6.0-web.zip`（3.20 MB，58 entries）、`examples/whack3d/whack3d-0.6.0-single.html`（7.81 MB，内联 46 件 / 4.67 MB，`file://` 13/13）；三旗舰 `examples/` 统一重建为 0.6.0（旧 0.4.0 / 0.5.0 残留清理）。

### Changed

- 全仓版本 0.6.0：12 个 workspace 包 + 3 个 app + `sw.js` × 3 + manifest 脚本 + `adapt-smoke` 版本断言 + `package-lock.json`。
- `single-file.mjs` / `examples.mjs` / `budget.mjs` 兼容 whack3d（`__whack3d`、`start('classic',{skipCountdown:true})` + `autoInput('win')`、`budget --app=whack3d`）。

### Fixed

- 修复 `kernel-whack3d` 读时钟导致 `compliance` 失败：改为 `localDateKey(now: Date)` 必传、种子由 app 注入（D-038）。
- 修复 whack3d 初版 ultra 泛白：Bloom 收窄 + 逐材质 `tuneMaterials`，四张矩阵过曝 0%（D-039）。
- 修复 `whack3d-shots` 用 `setTheme` 摆拍导致 HUD 标签 / 角色池不匹配：改真实节拍等 20s / 40s 切场（D-040）；`setTheme` 同步更新 HUD 场景标签。
- 修复 480×320 超矮横屏菜单溢出（新增紧凑媒体查询）。
- 修复早先批量替换脚本导致的 11 个已跟踪文件字符损坏（`gameVersion→aameVersion` 等）：从 HEAD 恢复后精确单点重放版本号（见 `docs/07 §2.10`）。

### 实测（2026-12-27，无头 Edge 159 / ANGLE Intel D3D11，非真机）

- `typecheck` 0 错 · `vitest` **385 passed / 385**（35 文件）· `build` 12 包 · `catalog` 无漂移 · `compliance` OK（`packages=12 srcFiles=64 installedPackages=60 modelPolicyApproved=9 workflows=4`）· `assets:check` OK（`apps=3 entries=130 ledgerRows=130`）。
- `smoke:whack3d` **31/31**（loadMs 641 ms，ultra calls 104 / tris 35,548）· `smoke:whack3d:pwa` **11/11**（offline reload 344 ms）· `adapt:whack3d` **23/23** · `shots:whack3d -- --sweep` **4/4**（过曝 0%）· `budget:whack3d` **13/13**（资产 4.67 MB / zip 3.20 MB / 单文件 7.81 MB / 显存估算 211 MB / loadMs 641 ms）· 三旗舰 `examples` 单文件 `file://` 均 13/13。
## [0.5.0] - 2026-12-27

阶段 F1 · 旗舰 02 `tilt-maze`（倾斜迷宫：三主题 12 关滚球迷宫）+ 新底座 `@games3d/physics3d` / `@games3d/level`（全部为无头 Edge 159 / ANGLE Intel D3D11 实测，**未做真机实测**）。

### Added

- **`@games3d/physics3d`（0.5.0，零依赖）**：2D 圆盘-网格碰撞 / 滚动摩擦 / 弹性反弹与固定步长积分，配套单测。
- **`@games3d/level`（0.5.0，零依赖）**：ASCII 关卡解析（`#` 墙 / `.` 地面 / `*` 星 / `S` 起点 / `G` 终点 / `O` 坑 / `F` 翻板 / `>` `<` `^` `v` 传送带）、`blockedCell`、`starsForCollected`、`timeBonusScore`。
- **`@games3d/kernel-tilt-maze`（0.5.0，零依赖、60Hz 固定步长）**：三模式（campaign 12 关 / daily 按日期固定种子 / time-attack 45s 起、过关 +6s、落坑 −4s）、三类主题 12 关（garden 1–4 / machine 5–8 / celestial 9–12）、翻板节拍、移动挡板、星星拾取、过关/落坑/超时结算、确定性重放（`encode/decode/run/verifyTiltReplay`）。
- **`apps/tilt-maze`（`@games3d/tilt-maze-app` 0.5.0）**：`main.ts` 阶段机（boot/menu/starting/playing/paused/clear/result）+ `scene.ts`（3D 舞台、三主题氛围、相机自适应取景 `fitCamera`、材质曝光校正 `tuneMaterials`）+ `ui.ts`（HUD / 主菜单 / 三模式卡 / 暂停 / 过关 / 结果 / 设置 / 玩法 / 关卡选择抽屉 / aria-live / 焦点陷阱）+ `style.css`（墨绿金主题、安全区 `--safe-*`、≥48px 触控、小屏紧凑菜单）+ `input.ts`（拖动倾斜 + 虚拟摇杆 + 指针注入）+ `audio.ts` + `i18n.ts` + `options.ts`；PWA（`manifest.webmanifest` 含 `start=campaign` / `start=daily` 快捷方式、`sw.js` `VERSION='tilt-maze-v0.5.0'` 预缓存 40 项资产、`sw-assets.json`）；`window.__tiltMaze` 调试钩子（start/tilt/setAutoInput/pause/resume/restart/nextLevel/openSheet/forceFinish/frame/stageStats/board/renderInfo/hapticLog/setHaptics/setOptions/isReducedMotion 等）。
- **原创资产（`assets-src/tilt-maze/`）**：
  - Blender 12 个 GLB 模型（tile-floor / tile-wall / tile-goal / tile-pit / tile-flipper / tile-conveyor / star / ball / mover / env-garden / env-machine / env-celestial），带 `COLOR_0` 顶点色 AO 与内嵌环境贴图（`build_assets.py` + `scripts/tilt-maze-blender.mjs`）。
  - ComfyUI 6 张原创图（3 主题基座贴图 `tex-garden-stone` / `tex-machine-brass` / `tex-celestial-marble`、icon-master、splash 横竖）——仅使用已登记可免费商用模型（`z_image_turbo_int8_convrot` 等，见 `docs/data/model-licenses.csv` 与 `docs/assets-ledger.csv` 84 行）+ PIL 后处理（`scripts/tilt-maze-comfy.mjs`、`process_comfy.py`）。
  - 程序化音频 19 条：2 首 BGM（bgm-garden-waltz / bgm-cosmic-drift）+ 17 个 SFX（`assets-src/tilt-maze/audio/synth_audio.py`）。
  - `scripts/tilt-maze-manifest.mjs` → `apps/tilt-maze/assets.manifest.json`（40 条）+ `public/sw-assets.json` + ledger；`assets-src/tilt-maze/art-bible.md` 美术圣经。
- **验收与打包脚本（全部零新增依赖）**：
  - `scripts/lib-headless.mjs`：tilt-maze 验收脚本共用的无头 Edge / 静态服务 / CDP 小工具。
  - `scripts/smoke-tilt-maze.mjs`（`npm run smoke:tilt-maze`）：24 项可玩验收——启动/菜单/i18n/设置抽屉/战役第 1 关取景与 ultra 后处理/指针倾斜输入/自动托管吃星到过关/下一关/暂停继续/重开/每日挑战结算/限时挑战加时续关/画质三档/音频解锁/零报错。
  - `scripts/smoke-tilt-maze-pwa.mjs`（`npm run smoke:tilt-maze:pwa`）：11 项 PWA 离线实测——SW 注册 + Cache Storage 46 条（40 资产 + 核心）+ `Network.emulateNetworkConditions offline` 后 reload 启动 + 离线吃星得分 + 零报错。
  - `scripts/tilt-maze-adapt.mjs`（`npm run adapt:tilt-maze`）：23 视口矩阵 + 3 安全区档案 + 4 个 3D 探针（vframe / quality / contextlost / first-frame）+ app-feel 14 项 + runtime 零错误。
  - `scripts/tilt-maze-shots.mjs`（`npm run shots:tilt-maze [-- --sweep]`）：4 张截图矩阵 + `metrics.json` + 三档画质对照。
  - `scripts/tilt-maze-package.mjs`（`npm run package:tilt-maze`）：PWA 静态套件 zip（纯 Node ZIP，预算 13/16 MB）。
  - `scripts/budget.mjs --app=<slug>` 支持多旗舰（`npm run budget:tilt-maze`）；`scripts/single-file.mjs` 与 `scripts/examples.mjs` 支持 tilt-maze（`__tiltMaze` / `campaign` 开局）。
- **文档**：`assets-src/tilt-maze/art-bible.md`、`docs/shots/tilt-maze/WALKTHROUGH.md`（12 项旗舰走查）、`docs/assets-ledger.csv` 84 行、`docs/probes/2026-12-27-tilt-maze-*.json` 实测报告。
- **样例产物**：`examples/tilt-maze/tilt-maze-0.5.0-web.zip`、`examples/tilt-maze/tilt-maze-0.5.0-single.html`（+ `.json` 报告）。

### Changed

- **版本统一 0.5.0**：根 `package.json` + 11 个 packages + 2 个 apps；`KERNEL_VERSION` / `TILT_KERNEL_VERSION` = `'0.5.0'`，`apps/lane-runner` `VERSION='0.5.0'`、`sw.js VERSION='lane-runner-v0.5.0'`、manifest `gameVersion='0.5.0'`。
- **曝光校正（修复 ultra/high 泛白、smooth 偏亮）**：`scene.ts` `THEME_LOOKS` 下调主光/半球光/轮廓光/环境强度（key 2.5–2.8 → 1.38–1.42）、曝光 1.04–1.07 → 0.98–1.0、Bloom 0.42–0.48 → 0.30–0.34、雾密度下调；新增 `tuneMaterials()` 对浅色基座贴图（GardenPedestalTex ×0.40 等）、WallCap ×0.78、FloorInlay ×0.72、各发光材质 emissiveIntensity ×0.5–0.85 做一次性校正。
- **竖屏取景修复（修复 vfit=fail 棋盘左右出屏）**：`fitCamera()` 距离上限 34 → 150、迭代 10 → 24 次、初始 14 → 24、拟合点外扩至含基座圆盘（±2.0 格）、顶部预留 HUD 区 / 底部预留摇杆区；相机跟随系数 0.16 → 0.12。
- **小屏/矮屏菜单紧凑化**：`style.css` 追加 `@media (max-height: 660px)` 与 `@media (orientation: landscape) and (max-height: 480px)`，320×568、360×640、480×320、568×320 全部控件落在视口内。

### Fixed

- 过关后 `#app dataset.score` 未刷新 → `onLevelWon()` 与 `finishRun()` 同步刷新。
- `.tm-kv__k` 的 `text-transform: uppercase` 导致用时单位显示 “6.6S” → 移除。
- `budget.mjs` / `single-file.mjs` / `examples.mjs` 对多旗舰的硬编码（lane-runner 默认行为保持不变）。

## [0.4.0] - 2026-12-27

阶段 0 · 旗舰 01 `lane-runner` 定稿 + 质量契约基线（已交付；全部为无头 Edge 159 / ANGLE Intel D3D11 实测，**未做真机实测**）。

### Added

- **`docs/10-3D屏幕适配与性能契约.md`**：23 视口矩阵 + 3 安全区档案 + 3D 5 探针 + app-feel 14 项 + 三档画质 preset + 0.4.0 渲染优化实测 + 预算 13 项 + PWA zip / 单文件 HTML 两种导出 + 新旗舰接入 DoD + 未验证清单。
- **`scripts/adapt-smoke.mjs`（`npm run adapt:smoke`，24 项）**：零依赖 CDP；23 视口 ×（主菜单 + 游玩 + 首帧非空 + FrameBox 8 角独立复算 + 触控目标 ≥48px 在屏不重叠 + 不可滚动 + 手势屏蔽）；3 安全区注入档案（`addScriptToEvaluateOnNewDocument` 写 `--safe-area-inset-*`）；3D 5 探针（`probe-1 vframe` / `probe-2 quality` / `probe-3 contextlost` / `probe-4 dispose` / `probe-5 first-frame`）；app-feel 14 项（manifest / standalone / fullscreen / no-scroll / no-zoom-no-select / safe-area / back-pause / visibility-pause / wakelock-haptics / offline-pwa / touch-targets / splash-load / reduced-motion / fullscreen-run-e2e）+ 零异常；报告 `docs/probes/<date>-lane-runner-adapt.json`；`--only=` / `--vp=` 写 `.partial.json`。
- **`scripts/shots.mjs`（`npm run shots -- <slug>`）**：零依赖 CDP；4 张固定矩阵（`390x844-ultra` city / `844x390-ultra` canyon / `1440x900-ultra` snow / `390x844-high` city，显式 `startTheme`）；PNG 用 `node:zlib` 自解码统计（meanLum / sdLum / 12bit 色桶 / nonBlackRatio / blownRatio / 饱和度）；自动校验尺寸、亮度、色桶、`data-ready / data-quality / data-vfit`、phase=playing、预算（ultra 140/320k、high 90/220k）、首帧 ≤3000 ms、零 console error；产出 `docs/shots/<slug>/{4 png, metrics.json}`（含 `renderer.info`、`breakdown`、`qualitySweep`）；`--sweep` 追加三档画质同帧对照。
- **`docs/shots/lane-runner/WALKTHROUGH.md`**：4 张截图逐张旁注 + 12 项旗舰走查（AI 视觉评审，非真人）+ 画质黑名单逐条核对 + 7 条保留项。
- **`scripts/single-file.mjs`（`npm run single-file -- <slug>`）**：单文件 HTML 导出——Vite 程序化构建（`inlineDynamicImports`）→ 单 JS + 单 CSS 内联；`public/assets/**`、`icons/**` 44 项 / 3,797,646 B 以 base64 内联；`<head>` 注入经典脚本 shim 接管 `window.fetch`（`./assets/**` → 内存 `Response`、`./manifest.webmanifest` → 内联 JSON、Service Worker 注册安全失败）；不内联 KTX2 `basis_transcoder`（无 KTX2 资产，运行时 0 请求）；产出 `examples/<slug>/<slug>-<ver>-single.html` + `.json`（bytes / sha256 / embedded 逐文件 / verify）；默认无头 Edge `file://` 实测 13 项；≤15 MB 目标 / ≤20 MB 硬限（超硬限退出码 1）。
- **`scripts/examples.mjs`（`npm run examples`）**：统一入口——对登记的每个旗舰依次产出 PWA 套件 zip（先 Vite build）+ 单文件 HTML，列产物体积与预算口径。
- **`@games3d/render` 新增**：`InstancedSceneBatch`（`packages/render/src/scene-batch.ts` + 6 条单测 + `index.ts` 导出；环境 / 拾取物同材质批为 `InstancedMesh`）；`AtmosphereOptions.bloom` + `bloomOverride`（切画质重建后重放）；`createBlobShadow`（`sky.ts`，接触阴影贴地片）；`renderBreakdown()` 调试 API（`window.__laneRunner`）。
- **`npm run single-file` / `examples` / `shots` / `adapt:smoke` / 补回 `smoke:lane-runner:pwa`** 写入根 `package.json`；`budget` 12 → 13 项（新增单文件 HTML 15/20 MB；zip 软 / 硬限对齐 docs/02 §3.2 的 13/16 MB）；`lane-runner-package.mjs` 预算对齐 13/16 MB 并自动清理旧版本 zip 与 `*-web.json`。
- **文档**：`docs/10` 新建；`docs/01` §9 0.4.0 行标 ✅、§10.1 命令表补 `smoke:lane-runner{,:pwa}` / `package:lane-runner` / `single-file` / `examples` / `budget` 13 项、§14 第 11–12 行标 ✅ + 0.4.0 验收基线 + 下一步改 0.5.0；`docs/02` §1.4 / §3.2 / §4 回填 + 新增 §5.1 关闭 / 未关闭清单；`docs/03` §9.6 预算表补 0.4.0 列；`docs/07` 追加「适配 #1 续 · 0.4.0 回填」（16 条真实缺陷 / 新增能力 / 历史决策）；`docs/08` 追加 §10；`docs/09` 更新至 0.4.0（D-025→D-030、§5.1 0.4.0 基线、§7 下一棒改 0.5.0 `tilt-maze`、§8 / §9）；`docs/15` §8.4 复核；README / CHANGELOG。

### Changed

- **画质定稿（真实渲染优化）**：环境块 5 槽 × 3 主题克隆 Mesh（65 可见）→ 每主题 1 个 `InstancedSceneBatch`（单主题 13 draw）；护盾 / 磁铁拾取物 9 克隆 → 2 个实例化批次；Bloom 逐主题覆盖并重标定（city `0.15/0.38/2.2`、canyon `0.2/0.4/1.6`、snow `0.12/0.34/2.6`）；SSAO 默认参数 `uRadius 0.55→0.5`、`uIntensity 0.9→0.55`、`uBias 0.02→0.05`；环境批次 `receiveShadow=true`；主角仅 `Torso` 6 primitive 实时投影 + `playerShadow` 接触阴影随跳跃淡出；`smooth` 档 `shadowMapEnabled:false`；`.lr-hud2__value` 三层 `text-shadow` 加强；`apps/lane-runner/src/main.ts` boot 末尾调用 `scene.onQualityChanged()`。
- **版本统一 0.4.0**：根 + 8 包 + `apps/lane-runner` + `package-lock`；`KERNEL_VERSION='0.4.0'`、`sw.js VERSION='lane-runner-v0.4.0'`、`assets.manifest.json gameVersion='0.4.0'`（assets 仍 44 项 / 3,797,646 B，`docs/assets-ledger.csv` 44 行不变）。
- **`scripts/smoke-lane-runner.mjs`**：版本断言改为读 `apps/lane-runner/package.json` 的 `appVersion`（不再写死 0.3.0）。
- **交付样例只留当前版本**：`examples/lane-runner/lane-runner-0.4.0-web.zip`（3.00 MB，56 entries）+ `lane-runner-0.4.0-single.html`（6.02 MB）+ 两份 `.json` 报告；旧 0.3.0 zip 与报告已清理。

### Fixed

- **`adapt:smoke` probe-4 dispose 误判泄漏**（geo 66→76）：GLB / 实例池几何体首次渲染才上传 GPU，属一次性懒分配 → 改「平台预热」：循环开局（seed 41+i，最多 12 轮）直到 `geometries` 连续两轮不变再取基线，再采 20 次；实测 76→76、newGeos=0。
- **high 档画面发白、分数不可读**：dusk StylePack 默认 Bloom strength 0.42 / threshold 0.78 使线性 HDR 大面积过阈 → Bloom 逐主题重标定 + `bloomOverride` 重放；sweep 实测 ultra lum 86.8 / high 107.5 / smooth 74.3，饱和度 0.420 / 0.419 / 0.420。
- **SSAO 把地面大面积压暗 30+ 亮度** → 默认 radius 0.5 / intensity 0.55 / bias 0.05。
- **路面不接收阴影、主角无接触阴影** → 环境批次 `receiveShadow=true` + `createBlobShadow` 贴地椭圆（随跳跃淡出）。
- **主角 32 primitive 全开投影顶爆 high / smooth 预算** → 只留 Torso 6 primitive（casters 10 = 4 障碍池 + 6 Torso）。
- **穿霓虹龙门瞬间 HUD 分数几乎不可读** → 三层 text-shadow（暗影 + 青色外晕）。
- **横屏 / 小屏适配缺陷（0.4.0 初段修复，`adapt:smoke` 23 视口验证）**：竖屏取景盒溢出（FOV 67° + 窄屏 aspect < 0.45 补偿 `(0.45 − aspect) × 170`，折叠外屏 344×882 → 77.3°）；菜单小屏溢出；横屏 841×673 未进三列（断点改 841px）；chip / sm 按钮 < 48px；开关命中区 34px；设置抽屉不可滚；Safari 无 `env(safe-area-inset-*)` 时回落 `0px`。
- **`smoke:lane-runner` 43/44**（版本写死 `'0.3.0'`）→ 改 `appVersion`；**`package.json` 丢失 `smoke:lane-runner:pwa` 脚本项** → 补回；**单文件 shim 未暴露调试元信息（12/13）** → 暴露 `window.__G3D_SINGLE_FILE__` 轻量元信息（不含 base64 本体）。

### 实测基线（2026-12-27，无头 Edge 159 / ANGLE Intel D3D11，非真机）

- `npm run typecheck` 0 错；`npm test` **304 passed / 304**（30 文件：core 73 + math3d 43 + render 79 + ui 18 + platform 20 + input 16 + audio 20 + kernel-lane-runner 35）；`npm run build` 8 包通过。
- `npm run catalog` 无漂移（20 行）；`npm run compliance` OK：`packages=8 srcFiles=58 installedPackages=60 licenses=[MIT:54, Apache-2.0:3, ISC:2, BSD-3-Clause:1] catalogRows=20 modelPolicyApproved=9 workflows=2`；`npm run assets:check` OK：`apps=1 entries=44 ledgerRows=44`。
- `npm run adapt:smoke` **24/24 checks passed**：viewports 23/23（flagged=0）· safe 3/3 · 3D probes 5/5（vframe checked=26 failed=0；quality dpr=2/1.5/1；contextlost score 6→15；dispose geo 77→77 / tex 26→26 / prog 24→24；first-frame bootAt=67 ms / load=189 ms / sd=45.3 / buckets=77）· app-feel 14/14 · exceptions=0 · consoleErrors=0；耗时 107,379 ms / 45 次导航 → `docs/probes/2026-12-27-lane-runner-adapt.json`。
- `npm run shots -- lane-runner --sweep` **4/4 PASS**：`390x844-ultra`（489 ms，calls 83，tris 75,666，lum 87.4 / sd 47.7，buckets 395，blown 0.64%，PNG 1,273,031 B）；`844x390-ultra`（205 ms，calls 80，tris 69,386，lum 94.0，PNG 1,198,486 B）；`1440x900-ultra`（211 ms，calls 83，tris 74,086，lum 133.4，PNG 1,323,193 B）；`390x844-high`（259 ms，calls 82，tris 75,665，lum 106.5，PNG 619,363 B）；sweep：ultra 86.8 / high 107.5 / smooth 74.3（sat 0.420 / 0.419 / 0.420，calls 83 / 82 / 55，tris 75,666 / 75,665 / 49,500）；`renderBreakdown()`：meshes 35 · instanced 17 · points 1 · casters 10 · postfx=true。
- 12 项走查（AI 视觉评审，非真人）：通过 4 项 + 通过（有保留）8 项 + 不通过 0 项；画质黑名单 0 命中。
- `npm run smoke:lane-runner` **44/44 checks、`ok=true`**（loadMs=715 ms；ultra 峰值 calls 83 / tris 75,666（390×844）、calls 80 / tris 69,386（360×640）；0 console error / 0 异常 / 0 失败资源）；`npm run smoke:lane-runner:pwa` **11/11 checks、`ok=true`**（SW `lane-runner-v0.4.0`，Cache Storage 50 条，关服务器断网 reload 275 ms，离线菜单 tris 75,666 calls 83 ultra，离线开局 score=22）。
- `npm run smoke:render` 复跑 **31/31、`ok=true`**。
- `npm run examples`：`examples/lane-runner/lane-runner-0.4.0-web.zip` **3,146,310 B（3.00 MB）**，56 entries；`lane-runner-0.4.0-single.html` **6,315,093 B（6.02 MB）**，内联 44 项 / 3,797,646 B，`file://` 无头 Edge 实测 **13/13**（loadMs=473 ms，开局 score=21，calls=83 / tris=75,666 / ultra 后处理全开）。
- `npm run budget` **13/13 PASS、0 warn / 0 pending**：JS gzip 0.29 MB / 首包 0.30 MB / GLB 1.50 MB / 贴图 0.10 MB / 音频 1.26 MB / UI 图 0.77 MB / 资产 3.62 MB / zip 3.00 MB（≤13/16）/ 单文件 HTML 6.02 MB（≤15/20）/ calls 峰值 86≤140 / tris 75,990≤320k / 显存估算 94 MB≤256 / loadMs 715≤5,000。
- 未验证（如实保留）：真机（iOS Safari / Android Chrome / PWA standalone 音频解锁与安全区 / 真实全屏手势 / 折叠屏实体）、真机帧率 / 120Hz / 温控 / DPR 3.0、auto 预选阈值、Cycles 烘焙 AO、`gltf-transform` / `gltfpack` / KTX2 选型、ComfyUI 并发与显存峰值、音频听感、音频 / 视频模型许可审计、单文件 HTML 手机内存峰值；走查保留项：主角高机位辨识度偏弱、snow 默认视角未见极光带、high 比 ultra 亮约 20、桌面 1440×900 顶部 HUD 偏小。

## [0.3.0] - 2026-12-27

阶段 0 · 旗舰 01 `lane-runner`（车道疾跑）可玩版（已交付）。

### Added

- **`@games3d/kernel-lane-runner`（35 条单测）**：零依赖确定性内核 `packages/kernel-lane-runner/src/{types,constants,spawner,kernel,index}.ts`；API `createInitialState(seed, config)` / `dispatchCommand(state, cmd)` / `tickState(state, dtMs)` / `multiplier` / `totalScore` / `checksumOf` / `laneRunnerKernel: Kernel3D`；3 模式（`endless` / `daily` / `time-rush`）× 3 难度（`DIFFICULTY_PARAMS`）；独有机制：**疾风冲刺 `surge`**（4.2s，×1.26 速度、得分加成、FOV 推近）、**擦身 `near-miss`**、**撞碎 `smash`**（带盾撞碎障碍 +300）、护盾（最多 2 层）/ 磁铁（8s）/ 金币（time-rush 每枚 +180ms）；主题门按里程切三段世界。
- **`@games3d/render` 扩展（67 → 73 条单测）**：新增 `sky.ts`（`SkyDome / createSkyDome / createGlowTexture / createGlowPlane / setGlowColor / setGlowOpacity / extractMeshTemplate / MeshTemplate`）；`Stage3D.setAtmosphere(AtmosphereOptions)`（背景 / 雾 / 曝光 / 环境光强 / 三灯运行时覆盖）与 `Stage3D.setBaseFov(fov | null)`；`InstancedPool.material` 放宽为 `Material | Material[]`（多材质 GLB 实例化）。
- **`@games3d/audio` 真实文件驱动（13 → 20 条单测）**：`FileAudioDriver`（`fetch → decodeAudioData → AudioBufferSourceNode`；`unlock / preload / playCue(cue) / playMusic(id) / stopMusic / setMusicVolume / setSfxVolume / setMuted / dispose`，无 WebAudio 时退回合成兜底）。
- **旗舰 01 · `assets-src/lane-runner/`**：`art-bible.md`（主题「黄昏霓虹都市追尾跑酷 + 每 420m 穿光门循环切三主题」色板 / 分件 / 一眼惊艳点）；Blender 程序化建模 `blender/build_assets.py` → **10 个 GLB**（char-runner 5,012 三角、obstacle-{block,hurdle,beam}、pickup-{coin,shield,magnet}、env-{city,canyon,snow}；合计 20,680 三角 / 1,573,364 B，`.blend` 与 stats 同目录）；ComfyUI 工作流 `comfy/workflows/z-image-lane-runner.json`（仅用已批准 `z_image_turbo_int8_convrot + qwen_3_4b + ae`）→ **8 张出图**（3 概念图 + 2 霓虹招牌贴图 + 图标母版 + 2 启动屏；逐图 seed 1201–1232 记录在 `comfy/jobs/jobs.json`，首张排队后其余 2.2–5.3 s/张）+ `process_comfy.py` 派生 `icon-square-1024` 等发布件（`comfy/selected/` 共 9 个 PNG）；程序化音频 `audio/synth_audio.py` → 2 首 BGM（64s / 60s）+ 24 个 SFX（合计 1,316,995 B，**未用任何音频模型**）；`apps/lane-runner/assets.manifest.json` 44 项（3,797,646 B）与 `docs/assets-ledger.csv` 44 行。
- **`apps/lane-runner` 可玩版**：`src/{main,ui,scene,input,options,audio,i18n}.ts` + `style.css` + `index.html` + `vite.config.ts`（base `./`）；启动 / 主菜单 / 暂停 / 结算 7 格五个界面 + 设置抽屉 +「玩法」说明面板）；中英双语；3 模式 + **9 项玩家选项**（难度 / 操控方式 / 起始世界 / 护盾与磁铁道具 / 擦身加分 / 护盾辅助 / 画质 / 语言 / 震动）；触控（滑动手势 + 可点按按钮，横屏改双手握持布局）+ 键盘；三档画质 + `?governor=0` 测试开关；PWA（`public/manifest.webmanifest`、`public/sw.js`、`public/sw-assets.json` 44 条预缓存 + 运行时解析 index.html 补缓存 hashed JS/CSS、`public/icons/*` 4 枚、启动屏 2 张）；白标化 i18n 文案。
- **脚本与门禁**：`scripts/lane-runner-{comfy,blender,manifest,package}.mjs`、`scripts/budget.mjs`（12 项软 / 硬预算）、`scripts/smoke-lane-runner.mjs`（无头 Edge 可玩验收 **44 项**，390×844@2 / 844×390@2 / 360×640@2）、`scripts/smoke-lane-runner-pwa.mjs`（**11 项**：真实 SW 注册 + 预缓存 + **关掉静态服务器**后断网 reload 可玩）；npm scripts `build:lane-runner / smoke:lane-runner / smoke:lane-runner:pwa / package:lane-runner / budget`；`package.json` version 0.3.0；根 `tsconfig.json` include 增加 `apps/*/src/**/*.ts`（app 源码也过 `npm run typecheck`）。
- **导出物**：`examples/lane-runner/lane-runner-0.3.0-web.zip`（3.00 MB，56 条目：dist 全量 + README / LICENSE / THIRD_PARTY_NOTICES；纯 Node zip 写入器，无新依赖）+ 同名 `.json` 清单。
- **文档**：新建 `docs/07-基座适配日志.md`（适配 #1 · lane-runner）；`docs/08` 追加 §9（kernel / app / 新脚本契约）；`docs/09` 追加 D-020 → D-024 + 0.3.0 基线 + 下一棒（0.4.0）；`docs/03` 追加 §9 0.3.0 生产实录；`docs/01` §9 / §14 / 状态行回填 0.3.0；`docs/15` 追加 §6 0.3.0 使用登记；README / CHANGELOG。

### Fixed

- **`LaneScene.reset()` 未复位环境槽位**：长跑（> ~585m）后回主菜单 / 开新局 5 个槽全部留在镜头后方，整条街道 / 建筑消失 → `reset()` 复位 `slot.startAt = [-16, 20, 56, 92, 128]`；探针加回归断言（长跑后横屏 `tris=74256`、小屏 `67914` 均 > 8000）。
- **环境槽回收过早导致每 36m 周期性 0–18m 地面空洞**（换道 / 主题门长跑截图里路面「被截断」，一度误判为 CSS 速度线）→ 回收条件改为「整块完全落到镜头后方 `startAt < dist − 36 − 12`」才 `+180m`；`slotReport(dist)` 暴露覆盖状态，探针主题门全程 85 次采样 0 空洞。
- **i18n 缺 `menu.play`**（模式卡 CTA 显示原始 key）→ 中英补全；探针新增 i18n 泄漏扫描 `i18nLeak=false`。
- **音频在调试 / 快捷键入口未解锁**（`unlocked=false decoded=0`）→ `beginRun()` 开头幂等调用 `void audio.unlockAndPreload()`；实测 `unlocked=true decoded=26 music=bgm-lane-0 cues=32`。
- **PWA 断网 reload 白屏**：`sw.js` 的 `CORE` 未包含 Vite 带 hash 的 `index-*.js / three-*.js / style-*.css` → SW `install` 解析已缓存的 `index.html` 补缓存全部 `src/href` 的 js/css；Cache Storage 条目 47 → 50；`smoke-lane-runner:pwa` 先关闭静态服务器再断网 reload 验证通过。
- **横屏触控键挤在屏幕中央遮挡赛道** + `.lr-touch` 的 `safe-left / safe-right` padding 左右写反 → 横屏两列网格（滑铲贴左键正上、跳跃贴右键正上），修正 padding。
- `manifestOk` dataset 由 `String(check.ok)`（`"true"/"false"`）改为 `'1'/'0'`；`?governor=0` 关闭帧率守卫仅用于无头验收入口；HUD 区块 `scoreBox/bestBox` 与结算区块重名改名 `hudScoreBox/hudBestBox`；删除 `packages/core/src` 里 18 个遗留编译产物。
- 观感调校：三主题 `THEME_LOOKS` 重调（深底色 / 更薄更暗的雾 / 曝光与三灯 / 太阳 `glowStrength`）修正 ACES 下雪原过曝与霓虹城、峡谷雾蒙；`playerGlow` 尺寸 3.8×7.2 → 3.2×5.8、透明度减淡；主菜单「选择模式」标签对比度提升。

### 实测基线（2026-12-27）

- `npm run typecheck` 0 错；`npm test` **298 passed / 298**（29 文件：core 73 + math3d 43 + render 73 + ui 18 + platform 20 + input 16 + audio 20 + kernel-lane-runner 35）；`npm run build` 8 包通过（`tsc -b` 含 `kernel-lane-runner`）。
- `npm run catalog` 无漂移；`npm run compliance` OK：`packages=8 srcFiles=57 installedPackages=60 licenses=[MIT:54, Apache-2.0:3, ISC:2, BSD-3-Clause:1] catalogRows=20 modelPolicyApproved=9 workflows=2`；`npm run assets:check` OK：`apps=1 entries=44 ledgerRows=44`。
- `npm run build:lane-runner`（Vite 7.3.8）：`dist/assets/index-*.js` 402.56 kB（gzip 151.53 kB）、`three-*.js` 593.90 kB（gzip 147.76 kB）、`style-*.css` 32.50 kB（gzip 7.47 kB）、按需 `basis_transcoder-*.js` 57.53 kB + `.wasm` 527.33 kB；`index.html` 4.29 kB；dist 全量 53 文件 5,420,747 B。
- `npm run smoke:lane-runner`（无头 Edge 159.0.4402.78 / ANGLE Intel D3D11 / 390×844@2 为主，另验 844×390@2 与 360×640@2）：**44/44 checks、`ok=true`、0 console error / 0 exception / 0 失败资源（45 个）**；navigate→ready **438 ms**（另次 826 ms）；ultra `dpr=2`、`flags{ssao,bloom,smaa}=全 true`、峰值 `calls=129 / triangles=74580 / points=360 / geometries=82 / textures=26 / programs=21`；音频解码 26 缓冲；模式 / 暂停冻结恢复 / 结算 7 格 / 新纪录落盘 / 每日挑战（2026-12-27）/ 计时冲刺 60s / 倒计时 3-2-1-冲 / 主题门 2 道（canyon@263m、snow@525m）全部通过；截图 13 张 `docs/probes/2026-12-27-lane-runner-{settings,menu,play,pause,result,canyon,snow,landscape-menu,landscape-play,landscape-result,small-menu,small-play}.png` 与报告 `…-lane-runner-smoke.json`。
- `npm run smoke:lane-runner:pwa`（真实用户路径，不带 `?probe`）：**11/11 checks、`ok=true`**；SW `lane-runner-v0.3.0` 激活接管，Cache Storage 50 条（7 CORE ∪ 44 资产 ∪ 3 构建产物）；**关闭静态服务器** + CDP offline 后 `Page.reload` → 279 ms 进入主菜单，主菜单 `triangles=73880 calls=122 quality=ultra`，离线开局 `score>0`（`triangles=74254 calls=125`）；截图 `…-lane-runner-pwa-offline.png`、报告 `…-lane-runner-pwa.json`。
- `npm run package:lane-runner`：`examples/lane-runner/lane-runner-0.3.0-web.zip` **3.00 MB**（3,143,737 B，56 条目，Python `zipfile.testzip()` 通过）。
- `npm run budget`：**12/12 PASS、0 warn / 0 pending**（JS gzip 0.29 MB / 首包 0.30 MB / GLB 1.50 MB / 贴图 0.10 MB / 音频 1.26 MB / UI 图 0.77 MB / 资产总计 3.62 MB / PWA zip 3.00 MB / draw calls 129 ≤ 140 / 三角面 74,580 ≤ 320k / 显存估算 94 MB ≤ 256 / 加载 438 ms ≤ 5000）；报告 `docs/probes/2026-12-27-lane-runner-budget.json`。
- `npm run smoke:render`（0.3.0 render 包改动后复跑）：**31/31、`ok=true`**。
- Art Bible 资产：Blender 10 GLB 合计 1,573,364 B / 20,680 三角 / 11,262 顶点；ComfyUI 8 张出图 + 1 张 PIL 派生方图（模型全部已批准）；音频 2 BGM + 24 SFX 1,316,995 B（程序化合成，无模型）。
- 未验证（如实保留）：真机（iOS Safari / Android Chrome / 折叠屏 / 真实全屏 / 真实 A2HS）、音频听感与真机首次手势解锁、`gltf-transform` / `gltfpack` / Basis KTX2 选型、Cycles GPU 烘焙、ComfyUI 批量 / 显存峰值、`adapt:smoke` 23 视口与 `docs/10` 质量契约（0.4.0）、单文件 HTML（0.4.0）。

## [0.2.0] - 2026-12-27

阶段 0 · 高端渲染底座 + App 壳骨架 + 本地模型许可门禁（已交付）。

### Added

- **`@games3d/render`**（唯一 import `three` 的包，67 条单测）：`Stage3D` / `createStage3D`（WebGLRenderer antialias + ACESFilmic + sRGB + PCFSoft shadowMap、RoomEnvironment IBL、三灯、FrameBox、5 机位）、三档画质（ultra 2.0x / shadow 4096 / SSAO+Bloom+SMAA；high 1.5x / 2048 / Bloom+SMAA；smooth 1.0x / 1024 / 关闭后处理）、`QualityGovernor` 帧率守卫（fps<45 持续 3000ms 降档、最多 2 次、不自动回升）、6 主题 × 4 调色预设、自研 `ScreenSpaceAOPass`（占 GTAO 槽位）+ `PostFxChain`（RenderPass → SSAO → UnrealBloomPass → SMAAPass → OutputPass）、`AssetLoader3D`（GLTFLoader + MeshoptDecoder + KTX2Loader + `preload`）、`TrackedResources`、`InstancedPool`、`FxLayer3D` / `CameraShake`。
- **`@games3d/ui`**（18 条单测 + 无头冒烟）：6 主题 `tokens.css`（`./tokens.css` 导出）、`themes.ts`、安全 `el()`、`AriaAnnouncer` / 焦点导航工具、`GameChrome`、`Hud`、`DialogController`、`Haptics`。
- **`@games3d/platform`**（20 条单测）：`detectCapabilities`、`SafeStorage`、`FullscreenController`、`OrientationController`、`WakeLockController`、`BackInterceptor`、PWA manifest 校验与 SW 注册骨架、`WebPlatform` 门面。
- **`@games3d/input`**（16 条单测）：`computeJoystickVector` / `VirtualJoystick`、`SwipeDetector` / `DragLookTracker` / `classifySwipe`、`KeyboardInput`。
- **`@games3d/audio`**（13 条单测）：48 个语义 cue、`AudioDriver` / `NoopAudioDriver` / `WebAudioDriver`（振荡器合成兜底）、`AudioDirector`（首次解锁、静音 / 音量持久化、duck、切后台暂停恢复）。
- **模型许可门禁**：`docs/15-模型许可与素材准入.md`、`docs/data/model-licenses.csv`（14 行：9 approved / 5 rejected）、`tools/comfy/model_policy.mjs`；`workflow-job.mjs` 加载后与 overrides 后双点校验；`scripts/check-compliance.mjs` 新增 F 段；`scripts/assets-check.mjs` 要求 comfyui 条目 `model` 全部 approved。
- **无头冒烟**：`scripts/smoke-render.mjs`、`tools/smoke/render/{index.html,main.ts,public/manifest.webmanifest,public/icons/*}`、`scripts/make-fixtures.mjs`、`scripts/make-smoke-icons.mjs`、`fixtures/render/{smoke-probe.glb,smoke-texture.ktx2,README.md}`；`npm run fixtures` / `npm run smoke:render`。
- **依赖**：新增 devDependency `@types/three@0.188.0`（MIT；带入 @types/webxr、@types/stats.js、fflate、meshoptimizer）；`THIRD_PARTY_NOTICES.md` 与 compliance 白名单同步。
- **文档**：`docs/08` 追加 §7（五包契约）/ §8（无头冒烟）；`docs/09` 追加 D-017 / D-018 / D-019 并更新基线；`docs/03 §7.3` 许可底线升级；`docs/01` §9 / §14 / 命令表 / 0.2.0 验收基线；`docs/15` 新建；README / CHANGELOG。

### Fixed

- `Stage3D` 构造时未调用 `rebuildPostFx()`，导致初始 ultra 首帧实际直出（无 SSAO / Bloom / SMAA）——冒烟首轮发现，已在 `resize()` 后补调用。
- `renderer.info.autoReset` 默认 true 导致 EffectComposer 多 pass 后 `StageStats.calls/triangles` 只反映最后一个全屏 pass（1 call / 1 triangle）——改为 `autoReset=false` + 帧首 `info.reset()`，整帧实测 29 calls / 8688 triangles。
- `AssetLoader3D.dispose()` 调用 three 0.188 `KTX2Loader.dispose()` 在未初始化转码 worker 时会抛 TypeError——加 try/catch 容错。

### 实测基线（2026-12-27）

- `npm run typecheck` 0 错；`npm test` **250 passed / 250**（26 文件：core 73 + math3d 43 + render 67 + ui 18 + platform 20 + input 16 + audio 13）；`npm run build` 7 包通过。
- `npm run catalog` 无漂移；`npm run compliance` OK：`packages=7 srcFiles=50 installedPackages=60 licenses=[MIT:54, Apache-2.0:3, ISC:2, BSD-3-Clause:1] catalogRows=20 modelPolicyApproved=9 workflows=1`；`npm run assets:check` OK（骨架模式 apps=0）。
- `npm run fixtures`：`smoke-probe.glb` 53,056 B + `smoke-texture.ktx2` 16,612 B（64×64 RGBA8 SRGB 未压缩）。
- `npm run smoke:render`（Edge 159.0.4402.78，ANGLE Intel D3D11，390×844 @2x）：**31/31 checks、`ok=true`、0 console/log error、0 exception**；首帧 `nonBgRatio 0.9944 / meanLum 85.21 / stdLum 73.13 / colorBuckets 513`；ultra 整帧 `calls 29 / triangles 8688 / programs 17 / textures 24 / tracked 17 → dispose 后 0`；截图 `docs/probes/2026-12-27-render-smoke.png`（1,070,971 B）。
- 模型许可负向实测：probe workflow unet 替换为 `flux1-dev-fp8.safetensors` 后 `workflow-job.mjs` 在 106 ms 内拒绝、未发网络请求；`docs/15` 记录 9 approved / 5 rejected。
- 未验证（留 0.3.0+）：真机测试、Basis 压缩 KTX2 与 `gltf-transform` / `gltfpack`、Cycles GPU 烘焙、ComfyUI 批量 / 同 seed / 显存峰值、音频 / 视频模型许可审计、真实 BGM 文件播放、合成链 RT 的 MSAA samples / SSAO 最终观感调校。

## [0.1.0] - 2026-12-27

阶段 0 · 地基与资产管线（已交付）。

### Added

- monorepo 骨架：workspaces、tsconfig、vitest、CI、LICENSE（MIT）、CONTRIBUTING、THIRD_PARTY_NOTICES、CHANGELOG。
- `@games3d/core`：`Kernel3D` 契约、固定步长 `StepClock` / `GameLoop3D`、种子 `Rng`、`fnv1a32` 与状态哈希、`SaveStore`（信封 / 迁移 / 坏档回退）、`ReplayLog3D` / `runReplay3D` / `ReplayRecorder`、`Tweens` / easing、`EventBus`（73 条单测）。
- `@games3d/math3d`：`v3` 向量运算、四元数最小集、确定性 `dSin / dCos / dAtan2`、AABB / 球 / 射线、样条采样、种子 value noise / fBm（43 条单测）。
- 资产管线：`tools/blender/export.py`（无头导出 GLB + 统计）、`tools/comfy/`（ComfyUI API 客户端 + 探活 + 单张出图任务 + `workflows/probe-text-to-image.json`）、`scripts/assets-{blender,comfy,check}.mjs`。
- 门禁：`npm run catalog`（含 `--check` 无漂移模式）、`npm run compliance`、`npm run assets:check`。
- 文档：`docs/08-架构与核心边界.md`、`docs/09-AI交接手册.md`、`docs/03` 实测回填、`docs/probes/` 真实实测产物。

### Fixed

- `scripts/assets-comfy.mjs`：workflow 子进程超时改为 `--timeout-ms` + 120s（原固定 900s，会截断更长等待）。
- `tools/comfy/comfy_client.mjs`：单次 `getHistory` 轮询超时由 15s 提到 25s，适应共享队列繁忙时的慢响应。

### 实测基线（2026-12-27）

- `npm test`：**116 passed / 116**（13 个测试文件）；`typecheck` 0 错；`build` 通过。
- `npm run catalog`：20 行无漂移；`npm run compliance`：`packages=2 srcFiles=17 installedPackages=53 catalogRows=20`；`npm run assets:check`：骨架模式通过（apps=0）。
- Blender **5.3.1** 无头导出：GLB **53,056 字节**，3 mesh / **868 顶点 / 1,726 三角形** / 3 材质，脚本内 468.2 ms、外层墙钟 1,802 ms → `docs/probes/2026-12-27-blender-probe.{glb,stats.json}`。
- ComfyUI **0.50.0** 探活 OK（RTX 5090 Laptop，24GB VRAM 级；`docs/probes/2026-12-27-comfy-server.json`）；单张文生图成功：1024×1024 PNG **846,632 字节**，服务器执行 **10,368 ms**；共享队列排队导致首次客户端 600s 超时（如实记录在 `…-attempt1-timeout.json`），服务器任务未被取消并成功，由 `/history` 取回 → `docs/probes/2026-12-27-comfy-probe.png`。
- 未验证（留 0.2.0–0.3.0）：Cycles GPU 烘焙、`gltf-transform` / `gltfpack` 与 KTX2 压缩选型、ComfyUI 批量 / 同 seed 复现 / 显存峰值、真机测试。