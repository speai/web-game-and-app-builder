# 3D Game Generator · 3D 游戏生成器

开源、可白标、移动端优先的 **旗舰级 3D 网页游戏底座 + 20 个旗舰模板（已全部交付）+ 网页游戏生成器（Studio）+ 可安装 App 形态（PWA / 原生壳）**。

> 当前状态：**1.2.0-β/rc · 过场视频四槽位（片头轻量 / 片头高清母版 / 片尾 / 开局转场，80 条）+ 7 项外观槽位（图标 / 启动屏 / 片头两档 / 片尾 / 开局转场 / 主题底纹 / 3D 摆件）覆盖全部 20 款旗舰**（2026-12-31 深夜至 2027-01-01 凌晨 第六轮，本机实测）：Studio 第 2 步 7 个图片化面板（图标 21 / 启动屏 21 / 片头 **41 卡**=不播放 + 20 轻量 832×384 + 20 高清母版 1280×592 / 片尾 21 / 开局转场 21 / 主题底纹 21 / 3D 摆件 21），8 按钮吸顶快捷导航；点选写入 `GameConfig.assets.{icon,splash,intro,outro,transition,themeTexture,model}`（+ 既有 `bgm`）；单文件 / PWA / 静态包按选择注入三条 mp4 + 主题底纹图 + 摆件 WebP + 摆件 GLB + 4 图标 + 2 启动屏，`sw-assets.json` 预缓存 6 个 `studio-selected-*`、`licenses.json.selectedAssets` 列 7 项署名；三类导出物与模板默认 dist 均不含库内源视频（`EXPORT_LIBRARY_ONLY_FILES` + 20 app Vite 插件构建后删除）。运行时层：开场 `#g3d-intro-layer`（z 99999，静音自动播放 / 跳过 / Esc / ended 淡出 / error 回退 / 切后台暂停 / reduced-motion 移除 / 8 s 超时）、片尾 `#g3d-outro-layer`（z 99998，自动播放 / 跳过 / Esc / 重播）、开局转场 `#g3d-transition-layer`（`pointer-events:none` 自动收回）、主题底纹变量 `--g3d-theme-texture`（覆盖弹窗背板与开场 / 片尾层）、3D 摆件徽章、通用外观桥 `injectOverlayBridge`（`[role="dialog"],[aria-modal="true"],.g3d-dialog-backdrop` 自动标 `g3d-overlay-open`，16 ms 去抖，不因入场动画 `opacity:0` 漏标，真实 match3-3d 原生弹窗已实测）。**80 条过场视频**（Wan2.2 I2V-A14B nvfp4，Apache-2.0 五件套）：`intro` 20 条 832×384·49f·3.0625s 20,054,248 B（SSIM 0.793–0.960）· `intro-master` 20 条 1280×592·65f·4.0625s 41,706,276 B（0.843–0.969）· `outro` 20 条 832×384 18,449,063 B（0.794–0.960）· `transition` 20 条 832×384 29,447,635 B（0.793–0.961），合计 **109,657,222 B ≈ 104.58 MiB**，全部 H.264 / yuv420p / 16 fps / 无音轨；四份 `video-qc` 报告 `allOk=true`（冻帧 0 / 黑场 0），80 张抽条 + 四组 10 行拼版目检通过；入库 `apps/<app>/public/assets/video/{intro,intro-master,outro,transition}.mp4`，台账 1,163 → **1,243 行 / 302,144,142 B（288.15 MB）**。`assets-src/library/catalog.json` **1,243 件**（image 389 / audio 425 / model 349 / **video 80**）；`library-media.json` **46,552 B**（图标 20 套 / 启动屏 20 对 / 片头 40 条 / 片尾 20 条 / 转场 20 条 / 主题底纹 20 / 摆件 20），`library-bgm.json` 58 首 14,818 B。**全量门禁实跑**：`typecheck` 0 错、`vitest` **847/847**（57 文件）、`compliance` OK（packages=31 srcFiles=147 installedPackages=60 catalogRows=20 modelPolicyApproved=20 workflows=24）、`library:check` OK（1,243 件 / 288.15 MB / 外观索引 46,552 B）、`video:check` ✓（briefs 60 / 档位 80 / 在盘 80 / 仓内 0）、`studio-library-probe` **51/51**、`studio-media-probe` **46/46**、`e2e:studio` **91/91**、`budget:studio` **175/175**（Studio HTML 4,946 B、入口 JS 190,575 B / gzip **53,757 B = 52.5 KB** ≤64 KB、CSS 39,829 B / gzip 8,349 B；20 app dist 6.57–18.71 MB 且 `appDistHasVideo=false` 20/20；bundle JS 1132.71–1274.21 KB；四档视频 0.43–1.52 / 0.94–3.49 / 0.38–2.04 / 0.65–1.92 MB）；统一层 `assetforge:check` **1,455 件 / 293.32 MiB**（CC BY 4.0 949 / CC0 506 / video 80 / 上游模型 12 / Wan2.2 五件套各 80）、`gamespec:check` 143 份（3D **453 节点全 verified / missing 0**；**201 门禁 pass 181 / fail 0 / 20 `unit` unknown**，每模板 10 门禁）、工作台 `smoke:workbench` **37/37** 与 5 视口 UI 审计 0 findings（根 `docs/04-全量核验报告-2026-12-31.md`）。**未验证边界**：`outro` / `transition` 仅 832×384，`intro-master` 1280×592，均无音轨、未补帧 24 / 30 fps、未混音、未做多 seed 选优；无人工审美 / 听审，以自动 QC + 拼版目检替代；真机 iOS / Android / PWA 离线与自动播放未实测（无头 Edge 探针 + 模拟事件验证）；非视频外观槽位每模板精选 1 套（主题底纹 20、摆件 20）；20 款未逐款重跑各自单款 smoke / adapt / PWA 离线；`catalog` 版本仍标 v1.1.0（1.2.0-β/rc 开发标签）；仅本地 git 提交，不 push。
>
> 上一轮状态：**1.2.0-β/rc · 外观槽位（图标 / 启动屏 / 片头视频）覆盖全部 20 款旗舰 + 20 条 Wan2.2 fast 片头视频入库**（2026-12-31 第五轮，历史记录）：Studio 第 2 步三面板各 21 卡；20 条 fast 832×384 片头合计 20,054,248 B、SSIM 0.793–0.960，台账 1,183 行；`library-media.json` 25,472 B；`studio-library-probe` 51/51、`studio-media-probe` 28/28、`e2e:studio` 91/91、`budget:studio` 115/115、`vitest` 846/846。当轮未做：master 1280×592 母版、outro / transition、主题底纹 / 摆件槽位（均已于第六轮补齐，见上）。
>
> 再上一轮状态：**1.2.0-β/rc · 素材库 BGM 自选扩展至全部 20 款模板**（2026-12-31 第四轮，历史记录）：Studio「配乐 · 素材库自选」在全部 20 款旗舰可用（59 卡 = 跟随模板默认 + 库内 58 首 BGM；`rhythm3d` 仅替换菜单循环，谱面关卡曲目保持原配并在面板提示）；19 款 app 新增 `GameConfig.assets.bgm` 运行时接线（AudioDirector 族 12 款、lane-runner、HTMLAudio 自研 4 款、room-decor、rhythm3d；match3-3d 为既有样板）。首屏体积：`assets-src/library/catalog.json`（718 KB）不再打进入口，改由 `scripts/build-asset-library.mjs` 生成 58 首瘦身索引 `apps/studio/src/library-bgm.json`（14,818 B），导出内核改走 `@games3d/studio-core/export` 懒加载 chunk，Studio 入口 JS gzip **134.0→42.2 KB**（≤50 KB 预算）；`studio-budget` bundle JS 上限 1.2→1.3 MB（idle-mine3d 1241.0 / hidden3d 1250.9 / rogue3d 1274.3 KB，不拆 three、不压缩画质）。全量门禁实跑：`typecheck` 0 错、`vitest` **842/842**（57 文件）、`compliance` OK（packages=31 srcFiles=147 modelPolicyApproved=20 workflows=22）、`library:check` OK（1,163 件 / 183.57 MB / BGM 瘦身索引 58 首）、`studio-library-probe` **31/31**、`studio-e2e` **91/91**、`budget:studio` **95/95**（含 Studio 首包 42.2 KB gzip、20 款 dist/bundle/截图预算、四旗舰导出预算）；3D `package-lock.json` 与 10 个 workspace spec 已对齐修复（`e61c8d9`，`npm ci --dry-run` OK）。当轮未做：真机音频播放 / PWA 离线走查；自选 BGM 导出包内实际播放听感未逐音轨实听；其余素材槽位（图标 / 启动屏 / 贴图 / 模型 / 视频）未接，库内 video 仍 0 件。
>
> 1.1.0 · 本地 AI 音频版（历史基线）：按「质量最高 + 可完全免费商用、生成内容无使用限制」选定 **ACE-Step 1.5 XL Turbo（MIT）**，用本地 ComfyUI 0.50.0 生成全站 19 款非 `rhythm3d` 旗舰共 **55 首纯器乐 BGM**（55/55 生成成功、55/55 母带客观 QC 通过：58.0s 无缝循环 / -16 LUFS / 160kbps 48kHz 立体声，总 60.92 MB），替换原程序化 BGM；`rhythm3d` 3 首因与谱面判定强绑定保留原创程序化；367 条 SFX 仍为原创程序化。模型许可表由 9→**13 approved**（新增 4 个音频模型：MIT 2 + Apache-2.0 2）；台账 55 条 BGM 改为 `comfyui / MIT`（总数仍 1,163 行）；全仓版本 `1.1.0`（113 文件），`npm run build` 全量重建通过，`examples` **20/20** 重导出 1.1.0 四件套（PWA zip 4.29–11.62 MB、单文件 5.24–15.17 MB，单文件 `file://` verify 20/20 × 13/13；`pool3d` 15.17 / `golf3d` 15.03 略高于 15 MB 软目标，均在 20 MB 硬上限内）；`typecheck` 0 错、`vitest` **840/840**（57 文件）、`audio:check` OK、`compliance` OK（`modelPolicyApproved=13`）、`assets:check` OK（1163=1163）、`catalog` OK、`e2e:studio` **91/91**、`budget:studio` **95/95**、`app-feel2` **660/660**、`adapt:smoke` **24/24**；55 首 BGM 仅做客观声学 QC，**未做人工听审 / 真机 / 原生壳编译验证**；过场视频与 Studio 原创素材库自选留待 1.2.0。只做旗舰，宁缺毋滥。
>
> 1.0.1 交付记录：**1.0.1 · 维护与质量补强版**（2026-12-31）：单文件 HTML 对 GLB / JSON / WASM 等资产无损 gzip 内联（20 款单文件 3.87–13.00 MB，`pool3d` 19.95→12.00 MB）；Studio 导出同步 gzip 并去重 data-URI 重复资产；Studio 白标主题色覆盖全部 20 旗舰（补齐 9 款缺失 skin 与模板 `cssVars` 注入）；文档一致性修正；全仓版本 `1.0.1`（113 个文件），`vitest` **840/840**、`e2e:studio` **91/91**、`budget:studio` **95/95**、`app-feel2` **660/660**、`adapt:smoke` **24/24**、`examples` **20/20**、`compliance` / `assets:check`（1163 条）/ `catalog` OK；仍**未做真机 / 原生壳编译验证**。
>
> 1.0.0 收口基线（2026-12-31）：**20 款旗舰全部交付（F1–F5，7 大品类）+ Studio 1.0 网页游戏生成器 + AppFeel 2.0 / PWA / Capacitor 原生壳模板**。全仓版本统一 `1.0.0`（111 个代码 / 版本文件）；20 款全量重建并重导出 `examples/<slug>/<slug>-1.0.0-{web.zip,single.html}`（zip 3.13–10.06 MB、单文件 5.41–19.95 MB、单文件 `file://` verify 13/13）；1,163 条原创资产 / 145.26 MiB 100% 登记（Blender 349 GLB、ComfyUI 253 图、程序化 561 条；CC0 910 + Apache-2.0 253），模型许可仍 **9 approved / 5 rejected**，工作流仅引用已批准 Z-Image Turbo 三件套（Apache-2.0，输出无使用限制）。收口文档：`docs/18` 版权与知识产权合规审查报告（0 阻断项）、`docs/19` 项目总结报告、`docs/15 §23` 素材台账审计、`docs/09 §5.0 / §25` 最终基线与补记。全量门禁实跑：`typecheck` 0 错、`vitest` **839/839**（57 文件）、`compliance` OK（`packages=31 srcFiles=146 installedPackages=60 catalogRows=20 modelPolicyApproved=9 workflows=20` + capacitor 97 包）、`assets:check` OK（1163=1163）、`catalog` OK、`adapt:smoke` 24/24、`e2e:studio` **91/91**、`budget:studio` **95/95**（Studio 入口 JS gzip 49.30 KB）、`app-feel2` **660/660**（20 旗舰 × 33）、`examples` **20/20**；旗舰 20 `rogue3d` 1.0.0 全套重跑：`smoke` 13/13、`pwa` 12/12（SW `rogue3d-v1.0.0`）、`adapt` **71/71**、`shots` 26 张、`package` 6.33 MB、`single-file` 11.25 MB / verify 13/13、`budget` 13 项 OK（3 软告警，pending 0）。**未做真机 / Capacitor 原生壳编译验证**；旧 19 款本版仅 bump + 全量重建 / 导出 + 全局门禁，未逐款重跑各自 smoke / adapt / PWA 离线；按约定只做本地 git，未推 GitHub、未绑域名。只做旗舰，宁缺毋滥。

## 先看什么

| 文档 | 内容 |
| --- | --- |
| [docs/01-总体计划.md](docs/01-总体计划.md) | 主计划 v2（已批准）：五条硬要求、架构、资产边界、旗舰 12 条、Studio、路线图 0.1.0→1.0.0、门禁、风险、施工清单 §14 |
| [docs/02-旗舰质量契约.md](docs/02-旗舰质量契约.md) | 顶级画质标准（Art Bible / PBR / IBL / 后处理 / 三档画质 / 12 项走查）+ 原生 App 全屏体验（20 条要求 / PWA 规格 / app-feel 14 项）+ 预算表 |
| [docs/03-3D资产管线手册.md](docs/03-3D资产管线手册.md) | 本地 Blender 5.3.1 / ComfyUI 0.50.0 / 本地模型资产管线：环境快照、生产路线、目录、命令、规范、台账与许可（含 0.1.0 实测回填） |
| [docs/04-3D游戏品类与适配总表.md](docs/04-3D游戏品类与适配总表.md) | 7 大类适配说明、形式矩阵、F1–F5 波次名单、暂不覆盖清单（脚本生成） |
| [docs/05-studio-guide.md](docs/05-studio-guide.md) | **0.8.0 Studio 使用与扩展指南**：四步流程、四旗舰默认可调参数、白标配置 `GameConfig`、四形态导出与预算、构建管线、`e2e:studio` 91 项 / `budget:studio` 59 项、`create-game` CLI、新增旗舰扩展清单、未验证边界 |
| [docs/06-旗舰游戏清单与产量质量评估.md](docs/06-旗舰游戏清单与产量质量评估.md) | 20 个旗舰全量明细、质量定义、波次与版本、维护方式（脚本生成） |
| [docs/07-基座适配日志.md](docs/07-基座适配日志.md) | 每款旗舰交付后的基座适配复盘（适配 #1 `lane-runner` 0.3.0/0.4.0、适配 #2 `tilt-maze` 0.5.0、适配 #3 `whack3d` 0.6.0、适配 #4 `hoops` 0.7.0 + F1 基座适配复盘 #1（D-041→D-045）、适配 #5 `studio` 0.8.0、**适配 #6 0.9.0 全屏 App 体验 2.0 + 原生壳** —— AppFeel 2.0 / SW 握手 / Capacitor 驱动 / 实测缺陷与修复 / D-051→D-059 / 0.10.0 所需 / 遗留） |
| [docs/08-架构与核心边界.md](docs/08-架构与核心边界.md) | 已落地架构：包边界、`core` / `math3d` 契约、0.2.0 五个新包、0.3.0–0.7.0 新增（§9–§13）、§14 0.8.0（`studio-core` / `apps/studio` / 生成工具链）、**§15 0.9.0**（Capacitor 驱动 / AppFeel 2.0 / 原生壳子工程 / 版本边界） |
| [docs/09-AI交接手册.md](docs/09-AI交接手册.md) | 历史决策词典（D-001 → D-060）、**1.0.0 最终实测基线与最终状态（§5.0 / §1）**、0.25–0.28 交接摘要与 1.0.0 收口补记（§25）、未验证边界 |
| [docs/10-3D屏幕适配与性能契约.md](docs/10-3D屏幕适配与性能契约.md) | 23 视口矩阵 + 3 安全区档案 + 3D 探针 + app-feel 14 项 + 三档画质 + 预算 13 项 + PWA zip / 单文件 HTML + 新旗舰接入 DoD + 0.6.0 whack3d（§11）/ 0.7.0 hoops（§12）/ 0.8.0 Studio 与导出产物（§13）/ **0.9.0 AppFeel 2.0 实测（§14）** + 未验证清单 |
| [docs/12-原生发布与平台适配指南.md](docs/12-原生发布与平台适配指南.md) | **0.9.0 新建**：平台驱动 API / 四旗舰接线、AppFeel 2.0（更新提示 / 安装引导 / iOS A2HS / 优先级 / 存储键 / SW 握手）、`platforms/capacitor` 工程、`native:prepare` 使用与实测、白标与原生壳、新旗舰 DoD、未验证清单 |
| [docs/13-3D小游戏适配可行性报告.md](docs/13-3D小游戏适配可行性报告.md) | **0.9.0 新建**：微信 / 抖音小游戏适配可行性（结论：暂不做；主包 ≤4 MB / 无 DOM-BOM / 后处理链未测；三条路线对比与未来 Go/NoGo 探针） |
| [docs/15-模型许可与素材准入.md](docs/15-模型许可与素材准入.md) | 本地模型许可审计（**13 approved / 5 rejected**：图像 9 + 音频 4）、default-deny 规则、官方来源核实记录、三处机器门禁、生成内容准入、逐版本登记 §1–§23、**§24 1.1.0 本地音频管线 · ACE-Step 1.5 XL Turbo 许可与 55 首 AI BGM 审计** |
| [docs/16-隐私政策模板.md](docs/16-隐私政策模板.md) | **0.9.0 新建**：隐私政策模板（占位符 / 商店隐私标签参考 / 发布前自查 / 代码事实对照） |
| [docs/18-1.0.0-版权与知识产权合规审查报告.md](docs/18-1.0.0-版权与知识产权合规审查报告.md) | **1.0.0 新建**：代码 / 依赖 / 模型 / 生成素材 / 运行时合规审查（0 阻断项；9 approved / 5 rejected；1,163 条台账；风险与未验证边界） |
| [docs/19-1.0.0-项目总结报告.md](docs/19-1.0.0-项目总结报告.md) | **1.0.0 新建**：0.1.0→1.0.0 项目总结、20 旗舰交付矩阵、架构与画质成果、最终门禁基线、已知不足与后续建议 |
| [docs/probes/](docs/probes/) | 真实实测产物与记录（Blender 导出 GLB、ComfyUI 探活与出图、render 冒烟、20 旗舰可玩 / PWA 离线 / 预算 / adapt / app-feel2 / studio e2e 报告与探针截图） |
| [docs/shots/](docs/shots/) | 20 套旗舰截图矩阵（各含 390×844 ultra 主图、横屏、平板、三档对照等 + `metrics.json`） |
| [examples/](examples/) | **1.1.0 双形态导出（20 款全覆盖，80 个文件）**：每款 `<slug>-1.1.0-web.zip`（4.29–11.62 MB，PWA 静态套件）+ `<slug>-1.1.0-single.html`（5.24–15.17 MB，单文件双击即玩，`file://` verify 20/20 × 13/13）+ `.json` 报告（另保留 1.0.0 / 1.0.1 与历史导出物） |
| [docs/data/3d-games-catalog.csv](docs/data/3d-games-catalog.csv) | 旗舰清单单一数据源（20 行） |
| [docs/data/model-licenses.csv](docs/data/model-licenses.csv) | 本地模型许可审计单一数据源（14 行） |
| [docs/data/3d-games-idea-pool.csv](docs/data/3d-games-idea-pool.csv) | v1 的 116 行灵感池（不排期、不驱动开发） |

## 1.1.0 交付了什么（2026-12-31）· 本地 AI 音频版

- **模型选型（最高质量 + 可完全免费商用、生成内容无使用限制）**：全站纯器乐 BGM 采用 **ACE-Step 1.5 XL Turbo**（`acestep_v1.5_xl_turbo_bf16.safetensors`，**MIT · Copyright (c) 2026 ACEStep**，无附加条件、输出无使用限制）+ `ace_1.5_vae.safetensors`（MIT）+ `qwen_0.6b_ace15.safetensors` / `qwen_4b_ace15.safetensors`（Apache-2.0）。依据 TVCN 无人声四模型对比（综合 4.74/5 最高、30/30 QC 通过、约 8.7s/首）；MiniMax Music 3（营收 <US$20M + 署名 + AI 披露）、ACE Music V1 Flash（营收 <US$500K + 署名 + 禁在线生成等）、Stable Audio 3 Medium（营收 <US$1M + 注册 + 署名 + Gemma 条款）均附条件，落选。旧 `ace-step/ACE-Step`（v1）LICENSE 为 Apache-2.0，v1.5 以 `ace-step/ACE-Step-1.5` MIT 原文为准。
- **本地音频管线（全本地 ComfyUI 0.50.0，零云端）**：`assets-src/audio/bgm-briefs.json`（55 条，19 款 × 3 主题）→ `scripts/audio-bgm.mjs`（8 steps / cfg 1 / euler / simple / shift 3 / 60s → 48kHz 立体声 FLAC，`assets-src/audio/bgm-runs.json` 55/55 success）→ `scripts/audio-master.mjs`（2.0s 交叉淡化 58s 无缝循环 → 两遍 loudnorm I=-16 / TP=-1.5 → 160kbps CBR 48kHz MP3 + ID3 → 客观 QC；`assets-src/audio/bgm-master.json` 55/55 qcOk，总 60.92 MB，LUFS -17.00~-16.35，TP -7.46~-1.31 dBTP，削波 0，仅 `hidden3d/bgm-attic-musicbox` 触发单曲动态回退）→ `scripts/audio-apply.mjs`（回写 19 款 manifest + `docs/assets-ledger.csv` 55 行 + `docs/data/model-licenses.csv` 4 行；`npm run audio:check` OK）。`rhythm3d` 3 首因与谱面判定强绑定保留原创程序化曲目；367 条 SFX 仍为原创程序化。
- **许可与台账**：`docs/data/model-licenses.csv` **13 approved / 5 rejected**（图像 9 + 音频 4）；台账总数仍 **1,163 行**，55 条 BGM 改为 `comfyui / MIT`；`docs/15 §24`、`docs/03 §21`、`docs/09 §25.4`、`THIRD_PARTY_NOTICES.md` 已回填。
- **重建、导出与体积**：`npm run build` 通过（31 包 + 20 app + 20 `studio:bundles` + Studio；Studio 入口 JS gzip 50.90 kB ≤ 50 KB=51,200 B）；`examples` **20/20 PASS**（`failedSteps=0`）：20 款 1.1.0 `web.zip` **4.29–11.62 MB**（全在 13 MB 软限内）、单文件 HTML **5.24–15.17 MB**（`file://` verify 20/20 × 13/13）；`pool3d` 15.17 / `golf3d` 15.03 略超 15 MB 软目标（`size=warn`，在 20 MB 硬上限内）；`scripts/studio-budget.mjs` 完整 dist 上限 17→19 MB（pool3d 18.69 MB，沿用画质优先先例，音质优先不压音频）。
- **全量门禁（实跑）**：`typecheck` 0 错；`vitest` **840/840**（57 文件）；`audio:check` OK；`compliance` OK（`packages=31 srcFiles=146 installedPackages=60 catalogRows=20 modelPolicyApproved=13 workflows=20`）；`assets:check` OK（1163=1163）；`catalog` OK；`e2e:studio` **91/91**（Studio 导出单文件 lane-runner 5.56 / tilt-maze 8.03 / hoops 9.98 / whack3d 10.69 MB，tier=ok）；`budget:studio` **95/95**；`app-feel2` **660/660**；`adapt:smoke` **24/24**。**未验证边界**：55 首 BGM 仅完成客观声学 QC，未做人工 / 真机听审（原始无损 FLAC 在 `D:/ComfyUI/output/g3d-bgm/raw/` 可复核）；真机与 Capacitor 原生壳 1.1.0 未验证；旧 19 款未逐款重跑单款 smoke / adapt / PWA 离线；仍只做本地 git，未推 GitHub、未绑域名。过场 / 开场 / 结束视频与 Studio 原创素材库自选留待 1.2.0。

## 1.0.1 交付了什么（2026-12-31）· 维护与质量补强

- **单文件 HTML 无损 gzip 内联**：`scripts/single-file.mjs` 与 `packages/studio-core/src/export.ts` 对 `.glb/.gltf/.bin/.json/.wasm/.ktx2` 资产做无损 gzip 内联（仅压缩收益 >3% 时启用），shim 内用 `DecompressionStream('gzip')` 解压，解压后字节与磁盘原文件逐位一致，画质与玩法零改动；图片 / 音频保持原始字节（`__G3D_SINGLE_ASSET_URI__` 同步 data URI 依赖）。Studio 单文件导出同步去重已内联为 data URI 的图标 / 启动屏（不再重复进入 shim 资产表）。
- **20 款 1.0.1 导出体积**：`examples` **20/20 PASS**，单文件由 1.0.0 的 5.41–19.95 MB 降到 **3.87–13.00 MB**（`lane-runner` 3.87 / `bowling` 4.51 / `kart-lap` 5.42 / `tilt-maze` 5.82 / `hoops` 5.93 / `match3-3d` 5.96 / `td3d` 6.35 / `whack3d` 6.78 / `cube-turn` 6.90 / `idle-mine3d` 7.60 / `hidden3d` 7.61 / `room-decor` 7.67 / `escape-room` 7.89 / `hop-platform` 8.18 / `rogue3d` 8.25 / `sokoban3d` 8.76 / `rhythm3d` 9.82 / `diorama` 10.04 / `pool3d` 12.00 / `golf3d` 13.00 MB），单文件 `file://` verify 全 13/13；`pool3d` 贴近 20 MB 硬上限的风险解除；Studio 导出的 4 款单文件同步降到 4.19–6.90 MB（原 5.21–7.37 MB）。
- **白标主题色全 20 旗舰覆盖**：`whitelabel.ts` 把 `template.cssVars` 真正注入 `:root`，并补齐 `hop-platform` / `sokoban3d` / `cube-turn` / `diorama` / `bowling` / `escape-room` / `td3d` / `pool3d` / `golf3d` 9 款缺失的专属 skin 分支；`templates.ts` 修正 hop-platform / sokoban3d 的 cssVars 前缀映射（改通用 token）、escape-room 增 `--er-amber-strong`；`core.test.ts` 新增遍历 20 模板的白标全覆盖单测。
- **版本与文档**：全仓 113 个代码 / 版本文件 bump `1.0.1`（20 app 的 `package.json` / `main.ts` / `sw.js` / `index.html` / `assets.manifest.json`、31 包、根 `package.json`、`apps/studio/src/bundle.ts`）；`buildSingleHtmlFromBundle` 改为 async 返回 `Promise<SingleHtmlResult>`，`stats` 新增 `gzipFiles / gzipPackedBytes`；文档修正 `docs/01 §9` 0.25/0.26 顺序、`docs/15 §20` 标题版本号，并回填 `README` / `CHANGELOG` / `docs/01` / `docs/09` / `docs/10` / `docs/19`。
- **1.0.1 全量门禁（实跑）**：`typecheck` 0 错；`vitest` **840/840**（57 文件）；`compliance` OK（`packages=31 srcFiles=146 installedPackages=60 catalogRows=20 modelPolicyApproved=9 workflows=20`）；`assets:check` OK（`apps=21 entries=1163 ledgerRows=1163`）；`catalog` OK；`adapt:smoke` **24/24**；`e2e:studio` **91/91**；`budget:studio` **95/95**（Studio 入口 JS gzip 49.7 KB）；`app-feel2` **660/660**；`examples` **20/20**（`failedSteps=0`）。**未验证边界**：真机与 Capacitor 原生壳编译未验证；旧 19 款未逐款重跑单款 smoke / adapt / PWA 离线（本版仅 bump + 全量重建 + examples 逐款单文件 verify + 全局门禁）；仍只做本地 git，未推 GitHub、未绑域名。

## 1.0.0 交付了什么（2026-12-31）· 稳定版收口

- **版本与构建**：全仓 111 个代码 / 版本文件统一 `1.0.0`（根 + 20 app 的 `package.json` / `src/main.ts` / `public/sw.js` / `index.html` / `assets.manifest.json` + 31 包 + `apps/studio/src/bundle.ts`）；`npm run build` 全量重建 31 包 + 20 app + 20 `studio:bundles` + Studio 1.0.0（Studio 入口 JS gzip **49.30 KB** ≤ 50 KB）；PWA 缓存版本全部 `*-v1.0.0`。
- **双形态导出**：`examples` **20/20**（`failedSteps=0`）重新导出 1.0.0 四件套（80 个文件）：每款 `<slug>-1.0.0-web.zip`（**3.13–10.06 MB**）+ `<slug>-1.0.0-single.html`（**5.41–19.95 MB**，内联 JS / CSS / 资产，`file://` verify 13/13）+ JSON 报告；旧 0.28.0 导出物 80 个（单文件 / zip / 报告）已清理。
- **1.0.0 收口文档**：新建 `docs/18-1.0.0-版权与知识产权合规审查报告.md`（0 阻断项；根依赖 60 包全宽松、Capacitor 97 包全宽松；模型 9 approved / 5 rejected；工作流仅引用已批准 Apache-2.0 三件套；台账 1,163 条 / 145.26 MiB；无第三方图片 / 音乐 / 字体 / 3D 模型）、`docs/19-1.0.0-项目总结报告.md`（0.1.0→1.0.0 演进、20 旗舰交付矩阵、架构与画质成果、最终基线与未验证边界）；`docs/15` 追加 §23 全仓素材台账与模型许可审计；`docs/09` 增 §5.0 最终基线与 §25 收口补记；`docs/07` 增收口适配记录；`docs/01` 1.0.0 行 / 验收基线 / 文档表更正。
- **最终全量门禁（实跑）**：`typecheck` 0 错；`vitest` **839/839**（57 文件）；`compliance` OK（`packages=31 srcFiles=146 installedPackages=60 licenses=[MIT:54, Apache-2.0:3, ISC:2, BSD-3-Clause:1] catalogRows=20 modelPolicyApproved=9 workflows=20` + capacitor 97 包）；`assets:check` OK（`apps=21 entries=1163 ledgerRows=1163`）；`catalog` OK；`adapt:smoke` **24/24**；`e2e:studio` **91/91**；`budget:studio` **95/95**；`app-feel2` **660/660**（20 旗舰 × 33）；`examples` **20/20**。
- **旗舰 20 `rogue3d` 1.0.0 全套重跑**：`smoke` 13/13（loadMs 1,055 ms、calls 585、tris 162,307）、`pwa` 12/12（SW `rogue3d-v1.0.0`）、`adapt` **71/71**、`shots` 26 张（errors=0）、`package` zip 6.33 MB（83 entries）、`single-file` 11.25 MB（内联 64 件 7.11 MB，verify 13/13）、`budget` 13 项 OK / 3 软告警 / 0 pending。
- **修复（验收夹具，非产品缺陷）**：`scripts/rogue3d-adapt.mjs` 每日挑战锁定主题断言原写死点击 `dungeon`；每日主题按日期轮换（2026-12-31 恰锁定 `dungeon`），点击今日主题本身不弹「今日种子锁定」提示导致 70/71 → 改为读取 `.rg-theme-row .rg-pick.is-sel` 的 `data-theme` 并点击另一个主题；复跑 **71/71 PASS**，产品逻辑未改。
- **未验证 / 边界**：真机（iOS Safari / Android Chrome / PWA standalone / 真实触屏与安全区 / 硬件帧率与发热）未测；Capacitor 原生壳 1.0.0 未重新生成 / 未编译 / 未签名 / 未上架；旧 19 款本版仅 bump + 全量重建 / 导出 + 全局门禁，未逐款重跑单款 smoke / adapt / PWA 离线；`rogue3d` 3 项软告警（贴图 2.11 MB / 音频 2.04 MB / draw calls 585，硬限全过）；`pool3d` 单文件 19.95 MB 贴近 20 MB 硬上限；只做本地 git，未推 GitHub、未绑域名。

## 0.28.0 交付了什么（2026-12-30）· 旗舰 20 `rogue3d`（迷你肉鸽 / Rogue Cubes）

- **内核**：`@games3d/kernel-rogue3d`（23 单测）——三主题（`dungeon` / `ice` / `library`）三模式（冒险十层 / 每日 FNV-1a 种子 / 无尽波次）、确定性房间与敌人 / 十层 Boss 生成、自动战斗与圣盾 / 星爆 / 旋风技能冷却、升级祝福三选一与 Build 叠加、金币 / 治疗 / 传送门、存档与 `autoFinish` 确定性收工；零时钟零随机。
- **旗舰画质与 App 体验**：三主题独立 `LOOKS` + 6 灯（半球 + 主方向光阴影 + 轮廓光 + 3 跳动点光，`userData.baseIntensity` 为基准呼吸修复点光覆盖初始强度）；霜晶冰窖专项调光（`exposure 0.98`、主光 1.68 / 轮廓光 1.25、Bloom `{0.34,0.64,0.84}`、地板 `0xc9dcec / roughness 0.4 / envMapIntensity 0.52`）修地板中心过曝；Blender 32 GLB（主角 + 8 敌人 + 6 房间壳 + 17 机关陈设，162,307 三角面峰值 / 3.10 MB）+ ComfyUI Z-Image Turbo 13 jobs（9 张主题贴图 + 3 派生法线 + 4 图标 / 2 启动屏）+ 程序化 3 BGM / 16 SFX，共 69 项 8.04 MB；`Stage3D` 影棚 HDRI 2.0 + ACES + SSAO / Bloom / SMAA（ultra）、DPR 2、TopDown 3/4 机位、3D 粒子与飘字；23 视口（320×568 → 1366×1024）+ 3 安全区全通（`adapt:rogue3d` **71/71**）；全屏 / 安全区 / 返回键暂停 / WakeLock / 触感 / 中英双语 / AppFeel 2.0 / PWA 离线（`rogue3d-v0.28.0`，缓存 76 条）/ 白标运行时 / 单文件 HTML / Studio 第 20 模板（`category: roguelike`、5 选项 `mode / theme / haptics / autoBattle / difficulty`、`debugHook: '__rogue3d'`）。
- **修复**：点光源闪烁固定 `10 + ...` 覆盖初始强度 → 改基准呼吸 + 冰窖调光；祝福三选一弹层被自动战斗分支跳过导致截图不显示 → 新增仅预览标志 `debugBlessingPreview` 与 `setBlessingPreview(on)`，截图真实点击 `.rg-bless-card` 选祝福；适配探针数值字段与横屏 / 矮屏触控尺寸恢复（方向键 / 技能 / CTA ≥44~46px）。
- **产物与实测**：全仓 0.28.0；20 款 dist / `.studio-bundles` / Studio dist 全量重建（rogue3d dist 80 文件 9.77 MB，bundle app.js 1,150KB / app.css 35KB）；rogue3d 资产 8.04 MB（69 项）、PWA zip 6.33 MB（83 entries）、单文件 11.25 MB（内联 64 件 7.11 MB，file:// verify 13/13 PASS）；`examples/rogue3d/rogue3d-0.28.0-web.zip` 与 `rogue3d-0.28.0-single.html`；截图 26 张（旗舰主图 `docs/shots/rogue3d/390x844-ultra.png`）；`docs/probes/2026-12-30-rogue3d-{smoke,pwa,adapt,budget}.json`；`app-feel2` 660/660（二十旗舰）；`e2e:studio` 91/91；`budget:studio` 95/95；`examples` 20/20；`adapt:smoke` 24/24；`compliance` / `assets:check` 1163 条 / `catalog` OK。**未做真机 / 原生壳编译验证**；贴图 2.11 MB、音频 2.04 MB、draw calls 585 属软告警（硬限全过）；旧 19 款本版仅 bump 版本、重建与重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

## 0.27.0 交付了什么（2026-12-30）· 旗舰 19 `hidden3d`（找物房间 / Find It 3D）

- **内核**：`@games3d/kernel-hidden3d`（27 单测）——三场景（`attic` 魔法阁楼 / `toys` 玩具店 / `sub` 海底舱，各 10 件可找物品）与三模式（`timed` 限时寻物 90 秒 7 件 / `zen` 悠闲找物 10 件不限时 / `daily` 每日挑战 75 秒、FNV-1a 日期键选场景、单局 ×1.2 倍分）、清单生成、连击加分、误点扣时、提示冷却与光柱、放大镜、三星阈值、存档与 `autoFinish` 确定性收工；零时钟零随机。
- **旗舰画质与 App 体验**：三场景独立 `LOOKS` + 41 处陈设与 3D 房间微缩场景；Blender 39 GLB 128,266 tris / 4.53 MB + ComfyUI Z-Image Turbo 12 项（三场景壁画 / 墙面 PBR 与法线 / 地板 / 图标 / 启动屏，1.58 MB）+ 程序化 3 BGM 与 16 SFX（2.03 MB），共 76 项 9.02 MB；`Stage3D` 影棚 HDRI 2.0 + ACES + SSAO / Bloom / SMAA（ultra）、DPR 2、6 灯、射线拾取点选物品、连击飘字、光柱提示、放大镜与提示冷却；23 视口（320×568 → 1366×1024）+ 3 安全区全通；全屏 / 安全区 / 返回键暂停 / WakeLock / 触感 / 中英双语 / AppFeel 2.0 / PWA 离线（`hidden3d-v0.27.0`，83 条缓存）/ 白标运行时（`whitelabel.ts` hidden3d 皮肤）/ 单文件 HTML / Studio 第 19 模板（`category: puzzle` 找物解谜、5 选项 `mode / scene / haptics / autoFind / magnifier`、`debugHook: '__hidden3d'`）。
- **修复**：结算卡片被兄弟 `.hd-result-scrim` 压暗且未居中 → `.hd-result` 改 grid 居中 + 安全区 padding、卡片 `z-index: 1`、横屏单独 padding；`.hd-mode-desc` 两行 → 三行截断；补 `game-config.js` 修 404；`debugSnapshot().stage` 改取 `debugStats()`、新增 `wl` 状态。适配修复：320×568 / 360×640 场景卡 `aspect-ratio` 与 `min-height` 联动撑宽 117px 横溢出屏 → 补 `min-width: 0` + 竖屏矮屏固定高度；设置钮压住品牌标题与 FIND IT 3D 徽标 → 矮屏标题 / kicker 缩号；横屏矮屏模式胶囊 40 → 44px；≤340px 记录条缩号去掉「暂无…」省略；`adapt:hidden3d` 由 59/67 迭代至 **67/67 PASS**。Studio 入口 JS gzip 首次超 50KB → 精简 hidden3d 模板文案，最终 51,021 B（50.0KB，**91/91 PASS**）。
- **产物与实测**：全仓 0.27.0；19 款 dist / `.studio-bundles` / Studio dist 全量重建（hidden3d dist 87 文件 10.73 MB，bundle app.js 1,131.9KB / app.css 30.8KB）；hidden3d 资产 9.02 MB（76 项）、PWA zip 5.84 MB（90 entries）、单文件 12.55 MB（内联 71 件 8.14 MB，file:// verify 13/13 PASS）；`examples/hidden3d/hidden3d-0.27.0-web.zip` 与 `hidden3d-0.27.0-single.html`；截图 26 张（旗舰主图 `docs/shots/hidden3d/390x844-ultra.png`）；`docs/probes/2026-12-30-hidden3d-{smoke,pwa,adapt,budget}.json`；`app-feel2` 627/627；`e2e:studio` 91/91；`budget:studio` 91/91；`examples` 19/19；`adapt:smoke` 24/24。**未做真机 / 原生壳编译验证**；海底舱 1,964 draw calls 属软告警（硬限全过）；旧 18 款本版仅 bump 版本、重建与重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

## 0.26.0 交付了什么（2026-12-30）· 旗舰 18 `idle-mine3d`（放置小矿 / Idle Mine 3D）

- **内核**：`@games3d/kernel-idle-mine3d`（20 单测）——三主题（`crystal` 幽蓝水晶洞 / `gold` 落日金矿谷 / `lava` 熔岩深井）、三模式（`mine` 经典放置 / `rush` 60 秒矿潮冲刺 / `daily` 75 秒每日矿脉，FNV-1a 日期键定主题 + 矿石 ×1.2 + 暴击 +10%）、点击敲矿（基础 10，1.16× 成长）与 5% 基础暴击（×3，矿灯每级 +2%，上限 50%）、矿工自动开采（基础 5/秒）与矿车加成（每级 +25%）、矿镐 / 矿工 / 矿车 / 矿灯 4 条升级线（基础价 15 / 30 / 90 / 140）、层目标 `60×1.6^(depth-1)` 与贯通倍率（每层 +4%）、最长 8 小时离线收益（`offlineGain`）、三星阈值（经典 `[4,9,15]` 层 / 冲刺 `[60000,130000,200000]` / 每日 `[350000,750000,1200000]`）、本地存档（progress / bestDepth / bestOre / rushBest / rushStars / daily / plays）、`autoFinish` 确定性收工；零时钟零随机。
- **旗舰画质与 App 体验**：三主题独立 `LOOKS`（水晶洞冰蓝 + 紫边光 / 金矿谷暖金落日 / 熔岩深井熔岩橙）+ `capEmissive` 分主题自发光钳制（水晶 0.82 / 其他 1.2）防过曝；Blender 22 GLB 29,518 tris / 1.60 MB（矿脉三主题 / 巨型水晶簇 / 金堆 / 矿工 / 矿车 / 矿轨 / 升降笼 / 矿灯 / 火把 / 木支架 / 石笋等）+ ComfyUI Z-Image Turbo 12 张贴图（3 张 1024×512 洞窟壁画 + 3 张宝石主题卡 + 3 张岩壁 PBR 基色 + 3 张法线，2.06 MB）+ 程序化 3 BGM + 16 SFX（2.04 MB），共 59 项 6.66 MB；`Stage3D` 影棚 HDRI 2.0 + ACES + SSAO / Bloom / SMAA（ultra，bloom 强度按主题 0.24 / 0.26 / 0.30）、DPR 2、5 灯布光、4 阶段升级卡（两行描述截断）、剧情化层进度条与贯通 Toast、暴击飘字与敲击粒子、离线收益弹层（`fmtDuration` 修复多占位符显示）、主菜单三主题卡 + 三模式卡 + 四格记录条 + 设置弹层（中英 / 画质 / 音量 / 辅助点击 / 触感）；全屏 / 安全区 / 返回键暂停 / WakeLock / 触感 / AppFeel 2.0 / PWA 离线（`idle-mine3d-v0.26.0`，66 条缓存）/ 白标运行时（`whitelabel.ts` idle-mine3d 皮肤）/ 单文件 HTML / Studio 第 18 模板（`category: arcade` 放置经营，4 玩法选项 `mode / theme / haptics / autoTap`，`debugHook: '__idleMine3d'`）。
- **修复**：`style.css` 窄机（≤360px）设置 / 全屏钮贴角收窄 + 标题 / 顶部小字收一号，消除 320×568 / 344×882 上设置钮压住居中品牌标题的真实遮挡；横屏（`max-height: 540px`）工具钮移至右下拇指区，消除 844×390 遮挡今日最佳记录；`.im-modes` 改 `minmax(0,1fr)` + `.im-mode-card { min-width: 0 }` 修 320 / 390 宽横溢；设置分段钮 `min-height: 44px`；`fmtDuration` 离线时长占位符不匹配（显示 `{h} 小时 {m} 分钟 {m} 分钟`）→ 改传 `{h,m}` / `{m}` / `{s}`；补 `toast.fullscreenUnsupported` 中英文案；`capEmissive` + 相机 / 矿脉 / 灯光终调修水晶中心过曝；`single-file.mjs` 修正 idle 分支调试 API 名（`auto(true)` → `setAuto(true)`）与 `flags` 读取路径（`stage.postfxState.flags`）。
- **产物与实测**：全仓 0.26.0；18 款 dist / `.studio-bundles` / Studio dist 全量重建；idle-mine3d 资产 6.66 MB（59 项）、PWA zip 5.88 MB（73 entries，dist 70 文件）、单文件 9.37 MB（内联 54 件 5.70 MB，file:// verify 13/13 PASS）；`examples/idle-mine3d/idle-mine3d-0.26.0-web.zip` 与 `idle-mine3d-0.26.0-single.html`；截图 26 张（旗舰主图 `docs/shots/idle-mine3d/390x844-ultra.png`）；`docs/probes/2026-12-30-idle-mine3d-{smoke,pwa,adapt,budget}.json`；`app-feel2` 594/594；`e2e:studio` 91/91；`budget:studio` 87/87；`examples` 18/18。**未做真机 / 原生壳编译验证**；旧 17 款本版仅 bump 版本、重建与重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

## 0.25.0 交付了什么（2026-12-30）· 旗舰 17 `kart-lap`（迷你卡丁 / Kart Lap）

- **内核**：`@games3d/kernel-kart-lap`（13 单测）——三主题闭合赛道（`coast` 金湾海岸 337.5m / `neon` 霓虹都市 430.5m / `snow` 雪山回环 393m，均 3 圈，各有加速带、赛道宽度与三星时间 `[50,57,68] / [73,81,93] / [61,69,81]`）、4 车 2×2 发车、自动油门 + 转向 + 漂移蓄力小喷、AI 对手、计时赛（time）/ 三站杯赛（cup，10·10·10 积分总冠军）/ 每日挑战（daily，FNV-1a 日期键选赛道）三模式、结算星级与得分、本地存档（tracks / cup / daily / plays）、`autoFinish` 确定性完赛与 `validateKartTracks` 赛道完整性校验；三角计算走 `@games3d/math3d` `dSin / dCos / dAtan2`。
- **旗舰画质与 App 体验**：三主题独立 `LOOKS`（海岸落日暖金 / 霓虹夜景蓝紫粉 / 雪山清晨冷蓝 + 粉光雪山与木屋暖灯）；Blender 22 GLB 25,610 tris / 1.14 MB（卡丁车含独立四轮 FL/FR/RL/RR 与可换色 `Paint` 材质、棕榈 / 灯塔 / 霓虹塔 / 雪松 / 木屋 / 远山 / 看台 / 起点拱门等场景件）+ ComfyUI Z-Image Turbo 12 张 1024² 主题贴图（天空 / 路面 / 横幅等 1.13 MB）+ 程序化 3 BGM + 16 SFX（1.57 MB），共 59 项 4.59 MB；`Stage3D` 影棚 HDRI 2.0 + ACES + SSAO / Bloom / SMAA（ultra）、DPR 2、第三人称追尾相机（速度 FOV 拉伸 / 漂移侧倾）；主菜单三主题三赛道卡 + 三模式卡 + 设置弹层（中英 / 画质 / 音量 / 辅助 / 触感）、HUD 计时 / 圈数 / 速度表 / 漂移条、暂停、结算（冲线 / 星级 / 名次 / 六维数据 / 杯赛积分 / 下一站）；触屏三键（左 / 右 / 漂移，≥64px 可视）+ 键盘映射 + `touch-action: none`、超窄屏 / 横屏平板 / 480×320 矮横屏规则、全屏 / 安全区 / 返回键暂停 / WakeLock / 触感 / AppFeel 2.0 / PWA 离线（`kart-lap-v0.25.0`，66 条缓存）/ 白标运行时（`whitelabel.ts` kart-lap 皮肤）/ 单文件 HTML / Studio 第 17 模板（`category: sports` 竞速街机，4 玩法选项 `mode / track / haptics / assist`，`debugHook: '__kartLap'`）。
- **修复**：`kart-lap-blender.mjs` 汇总覆盖 bug（`--only` 单模型构建覆写 `build-stats.json`，导致 22 个 GLB 只登记 1 个、PWA 离线缺 19 个模型）→ 改为合并旧汇总 + `totalTriangles` 回填 + 新增 `--stats-only`；修复后 manifest 59 条（22 glb / 12 jpg / 19 mp3 / 4 icon / 2 splash）、SW 缓存 66 条。`pickMenuMode('daily')` 同步 `dataset.track` 与赛道卡高亮；`style.css` 三段 media 修 8 处 HUD 重叠（320×568 / 344×882 速度表上移、841×673 等横屏平板速度表移右下、480×320 漂移条上移）；雪山 `LOOKS.snow` 雾 / 光照 / 曝光 / 色调重调（去灰白过曝）；`single-file.mjs` 新增 kart-lap 分支（`snapshot()` 读数、开局 → `setAuto(true)` → `autoFinish()` 自动完赛断言）。
- **产物与实测**：全仓 0.25.0；17 款 dist / `.studio-bundles` / Studio dist 全量重建（kart-lap bundle app.js 1,144 KB + app.css 24 KB，dist 70 文件 / 6.30 MB）；kart-lap 资产 4.59 MB（59 项）、PWA zip 4.19 MB（73 entries）、单文件 6.67 MB（内联 54 件 3.84 MB，file:// verify 13/13 PASS）；`examples/kart-lap/kart-lap-0.25.0-web.zip` 与 `kart-lap-0.25.0-single.html`；截图 29 张（旗舰主图 `docs/shots/kart-lap/390x844-ultra.png`）；`docs/probes/2026-12-30-kart-lap-{smoke,pwa,adapt,budget}.json`；`app-feel2` 561/561；`e2e:studio` 91/91；`budget:studio` 83/83。**未做真机 / 原生壳编译验证**；旧 16 款本版仅 bump 版本、重建与重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

## 0.24.0 交付了什么（2026-12-30）· 旗舰 16 `room-decor`（房间装扮 / Cozy Room）

- **内核**：`@games3d/kernel-room-decor`（44 单测）——3 壁纸 × 3 地板 × 昼夜、38 件家具 / 40 件上限、`placeItem / moveItem / rotateItem / setItemColor / removeItem / clearItems / undo / redo / setWallpaper / setFlooring / setTime / resetRoom`、存档序列化与分享码 `encodeShareCode / parseShareCode`、六维评分 `evaluateRoom`、8 个主题任务 `ROOM_TASKS`（6–10 条子目标）与每日挑战 `dailyTaskFor`（FNV-1a 按日期键确定性抽题）、`goalLabel` 中英双语；纯算术日历换算不构造 `Date` 实例，零时钟零随机。
- **旗舰画质与 App 体验**：房间壳 + 37 件家具共 38 GLB 2.59 MB、16 张贴图（3 壁纸 + 3 地板基色与法线 + 4 张油画）2.03 MB、3 BGM + 16 SFX 2.04 MB；Three.js 影棚 HDRI 2.0 环境 + SSAO / Bloom / SMAA / DoF 后处理、PBR 基色 + 法线、夜晚暖光 + 油画自发光、投影二分自动取景（23 视口 + 3 安全区全部 `vfit=ok`）；主菜单三模式卡 + 游玩顶栏 / 目标栏 / 9 分类家具托盘 / 快捷条 / 12 类弹层；`#app { touch-action: none }`、全部主触控目标 ≥44px、超矮横屏 ≤360px 紧凑菜单、≥720px 顶栏居中且让出安全区；全屏 / 安全区 / 返回键 / 触感 / 中英双语 / AppFeel 2.0 / PWA 离线（`room-decor-v0.24.0`，86 条缓存）/ 白标运行时（`whitelabel.ts` 新增 room-decor 皮肤分支）/ 单文件 HTML（`assetUrl()` + shim data URI 修 file:// 贴图）/ Studio 第 16 模板（4 选项 `haptics / mode / photoTilt / starter`）。
- **原创资产**：Blender 5.3.1 38 GLB（`room-shell` + 37 家具）、ComfyUI 16 贴图 + 4 图标 + 2 启动屏、程序化音频 3 BGM + 16 SFX，台账 900 条，全部 CC0 / 已批准宽松许可模型、输出无使用限制。
- **产物与实测**：全仓 0.24.0；16 款 dist / `.studio-bundles` / Studio dist 全量重建；room-decor 资产 7.35 MB（79 项）、PWA zip 5.82 MB（93 entries）、单文件 10.49 MB（内联 74 件 6.65 MB，verify 13/13 PASS）；`examples/room-decor/room-decor-0.24.0-web.zip` 与 `room-decor-0.24.0-single.html`；截图 29 张（旗舰主图 `docs/shots/room-decor/390x844-ultra.png`）；`docs/probes/2026-12-30-room-decor-{smoke,pwa,adapt}.json`；`app-feel2` 528/528；`e2e:studio` 91/91；`budget:studio` 79/79。**未做真机 / 原生壳编译验证**；旧 15 款未逐款重跑各自 smoke / adapt / PWA 离线。

## 0.23.0 交付了什么（2026-12-30）· 旗舰 15 `rhythm3d`（立体音轨 / Beat Lane）

- **内核**：`@games3d/kernel-rhythm3d`（32 单测）——三轨判定（`perfect` 1000 / `great` 700 / `good` 400 + 金币音符 `GOLD_BONUS=500`，连击倍率 `1 + min(combo, 50) × 0.01` 上限 1.5×，评级 D → C → B → A → S → S+ + 星级）；三首固定曲目谱面 `STAGE_CHARTS`（霓虹脉冲 128 BPM / 60.0s / 232 音符、赛博漂移 140 BPM / 61.7s / 333 音符、星光冲刺 152 BPM / 63.2s / 378 音符）；曲目挑战 stage（3 秒倒计时 + 曲尾 600ms）/ 每日曲目 daily（`localDateKey → dailySeed → dailySongId`，今日 cyber-drift 282 音符，全网同谱）/ 无尽冲分 endless（90 秒延展谱面，默认 cyber-drift 427 音符）；速度 1–4（`noteTravelMs = round(1800 / speed)`）、判定 严格 / 标准 / 宽松（48·96·144ms）、生命 3 / 5 / 无限、判定偏移 ±120ms；`setAutoPlay` 托管、`skipToResult` / `autoFinishRhythm` 直结算；零时钟零随机确定性。
- **旗舰画质与 App 体验**：三主题整景 GLB（`env-neon` 迪斯科球 + 切光片 / `env-cyber` 城市天际线 + 霓虹广告牌 / `env-cosmic` 三重星门 + 空间站环 + 能量水晶）+ 舞台 / 桁架 / 音箱 / 8 根实时律动均衡器光柱 / 音符 / 金币音符 / 判定线 / 命中环 / 金唱片奖杯共 13 GLB 36,912 tris、21 张 1024² 主题 PBR 贴图（9 基色 + 9 派生法线 + 3 主视觉挂画）、`THEME_LOOKS` 三主题曝光 / Bloom / 三轨灯色、漏拍轨色插值回弹、三主题环境自转；三轨带 Pointer + 键盘 `D F J / 1 2 3 / ←↓→` 打轨、`touch-action: none`、AudioContext 时钟、切后台 / 上下文丢失冻结时钟、`prefers-reduced-motion` 降幅；竖屏 3 列曲目卡网格 + ≤380px 压缩、横屏 ≤500px 高紧凑单面板、全部触控目标 ≥44px；全屏 / 安全区 / 返回键暂停 / WakeLock / 触感 / 中英双语 / AppFeel 2.0 / PWA 离线（`rhythm3d-v0.23.0`，66 条缓存）/ 白标运行时（`whitelabel.ts` 新增 rhythm3d 皮肤分支）/ 单文件 HTML（贴图 `fetch→blob URL` 修 file://）/ Studio 第 15 模板（4 玩法参数 `speed / judge / lives / haptics`，`cssVars` 6 项）。
- **原创资产**：Blender 13 GLB 1.65 MB / 36,912 tris（stage / lane / judge-line / note / gold-note / speaker / truss / eq-bar / ring / trophy / env-neon / env-cyber / env-cosmic）、ComfyUI 15 jobs → 12 张 1024² 主题基色与主视觉 + 9 张 512² 派生法线 + 4 图标 + 2 启动屏、程序化音频 3 首 BGM（霓虹脉冲 / 赛博漂移 / 星光冲刺）+ 16 SFX，台账 821 条，全部 CC0 / 已批准宽松许可模型、输出无使用限制。
- **产物与实测**：全仓 0.23.0；15 款 dist / `.studio-bundles` / Studio dist 全量重建；rhythm3d 资产 8.14 MB（59 项）、PWA zip 7.39 MB（73 entries）、单文件 11.56 MB（内联 54 件 7.38 MB，verify 13/13 PASS）；`examples/rhythm3d/rhythm3d-0.23.0-web.zip` 与 `rhythm3d-0.23.0-single.html`；截图 22 张（旗舰主图 `docs/shots/rhythm3d/390x844-ultra.png`）；`docs/probes/2026-12-30-rhythm3d-{smoke,pwa,adapt}.json`；`app-feel2` 495/495；`e2e:studio` 91/91；`budget:studio` 75/75。**未做真机 / 原生壳编译验证**；旧 14 款未逐款重跑各自 smoke / adapt / PWA 离线。

## 0.22.0 交付了什么（2026-12-30）· 旗舰 14 `golf3d`（迷你高尔夫 / Mini Golf 3D）

- **内核**：`@games3d/kernel-golf3d`（29 单测）——三世界 18 洞（garden / island / space 各 6 洞，发球位 / 洞杯 / 围栏 / 障碍 / 标准杆），固定步长推杆物理（滚动摩擦 / 围栏反弹 / 风车拨打 / 移动光墙推挡 / 弹力柱反弹 / 沙坑强阻尼 / 水池罚杆回置 / 加速带 / 坡度 / 风），18 洞巡回（`tourHoles` 18 或 9）/ 每日一洞（FNV-1a 日期键映射 18 洞）/ 一杆挑战（9 个精选一杆洞）三模式，`aimPreview` 物理预测球路、`suggestShot` 提示 / 托管求解；三角计算走 `@games3d/math3d` `dSin / dCos / dAtan2`。
- **旗舰画质与 App 体验**：三世界整景 GLB + 14 GLB 63,420 tris、25 张世界 PBR 贴图 + 高尔夫球凹坑法线、`WORLD_LOOKS` 三世界光照 / Bloom / 点光（修 garden·island 过曝）、`GolfWater-*` 水面材质；`fitCamera` 摆动感知像素安全框拟合 + 窄横屏（480×320）菜单 / HUD 规则；HUD 顶栏 + 底部玻璃控制台（提示 / 力度条 / 出杆 / 托管）全部 ≥44px；全屏 / 安全区 / 返回键暂停 / 切后台暂停 / WakeLock / 触感 / 中英双语 / AppFeel 2.0 / PWA 离线（`golf3d-v0.22.0`，74 条缓存）/ 白标运行时 / 单文件 HTML（`ART_URLS` fetch→blob 修 file:// 缩略图）/ Studio 第 14 模板（4 玩法参数 `tourHoles / guide / autoAdvance / haptics`）。
- **原创资产**：Blender 14 GLB 2.62 MB / 63,420 tris（green / rail / corner / windmill / mover / bumper / boost / cup-flag / ball / putter / trophy / env-garden / env-island / env-space）、ComfyUI 15 张 1024² 世界基色 + 12 张派生法线 + 4 图标 + 2 启动屏、程序化高尔夫球凹坑法线、3 首世界 BGM + 16 SFX，台账 762 条，全部 CC0 / 已批准宽松许可模型、输出无使用限制。
- **产物与实测**：全仓 0.22.0；14 款 dist / `.studio-bundles` / Studio dist 全量重建（Studio dist 13.47 MB / 78 文件）；golf3d 资产 11.76 MB（67 项）、PWA zip 10.06 MB（81 entries）、单文件 15.98 MB（内联 62 件 10.50 MB，verify 13/13 PASS）；`examples/golf3d/golf3d-0.22.0-web.zip` 与 `golf3d-0.22.0-single.html`；截图 23 张（旗舰主图 `docs/shots/golf3d/390x844-ultra.png`）；`docs/probes/2026-12-30-golf3d-{smoke,pwa,adapt}.json`；`app-feel2` 462/462；`e2e:studio` 91/91；`budget:studio` 71/71。**未做真机 / 原生壳编译验证**；旧 13 款未逐款重跑各自 smoke / adapt / PWA 离线。

## 0.21.0 交付了什么（2026-12-29）· 旗舰 13 `pool3d`（台球清台 / Pool Clear 3D）

- **内核**：`@games3d/kernel-pool3d`（14 单测）——2D 俯视台面物理（等质量弹性球碰撞 + 库边反弹 + 6 袋口 + 滚动摩擦）、15 彩球标准三角摆球、确定性每日摆球、清台 / 限时 / 每日三模式、`aimPreview` 瞄准辅助线（幽灵球 + 目标球去向 + 一次库边反弹）、`suggestShot` 托管求解（逐袋直球 + 障碍检测 + 开球 / 安全球回退），三角计算走 `@games3d/math3d` `dSin / dCos / dAtan2`。
- **旗舰画质与 App 体验**：三主题完整 3D 球房（英伦 / 霓虹 / 皇室）各 5 张 1024² PBR 基色 + 4 张 512² 法线，清漆台球桌 + 16 球 Instanced + 瞄准虚线 / 幽灵球 / 目标环 / 击球轨迹与进球特效 + Bloom / SSAO / SMAA（ultra）；`fitCamera` 像素级安全框拟合修复偏置安全区桌面缩半；横屏菜单重排 + 窄横屏规则；HUD / 力度条 / 底部玻璃控制台全部 ≥44px；全屏 / 安全区 / 返回键暂停 / 切后台暂停 / WakeLock / 触感 / 中英双语 / AppFeel 2.0 / PWA 离线（`pool3d-v0.21.0`，82 条）/ 白标运行时 / 单文件 HTML / Studio 第 13 模板（4 玩法参数 `shotLimit / timedSeconds / guide / fastBreak`，清台默认 24 杆）。
- **原创资产**：Blender 8 GLB 6.97 MB / 165,190 tris（table / env-classic / env-neon / env-royal / cue / rack / chalk / trophy）、ComfyUI 15 张 1024² 主题基色 + 12 张派生法线 + 16 张球贴图 + 4 图标 + 2 启动屏、3 首主题 BGM + 15 SFX，台账 695 条，全部 CC0 / 已批准宽松许可模型、输出无使用限制。
- **修复**：`?governor=0` 不再被帧率守卫降档（同时修 td3d / escape-room 同类 `else` 分支）；`data-phase` 不再每帧回写，AppFeel 更新条在游玩态正确隐藏；kernel-pool3d 合规；旧 12 款源码 / sw / manifest 版本统一 0.21.0 修复 Studio 导出离线页版本不一致；预算硬上限为多主题大场景上调（GLB 7 MB / 贴图 6 MB / 资产 15 MB / Studio dist 17 MB，画质优先不压缩资产）。
- **产物与实测**：全仓 0.21.0；13 款 dist / `.studio-bundles` / Studio dist 全量重建；pool3d 资产 14.61 MB（75 项）、PWA zip 9.21 MB（89 entries）、单文件 19.93 MB（内联 70 件 13.68 MB，verify 13/13 PASS）；`examples/pool3d/pool3d-0.21.0-web.zip` 与 `pool3d-0.21.0-single.html`；截图 22 张（旗舰主图 `docs/shots/pool3d/390x844-ultra.png`）；`docs/probes/2026-12-29-pool3d-{smoke,pwa,adapt}.json`；`app-feel2` 429/429；`e2e:studio` 91/91；`budget:studio` 67/67。**未做真机 / 原生壳编译验证**；旧 12 款未逐款重跑各自 smoke / adapt / PWA 离线。

## 0.20.0 交付了什么（2026-12-29）· 旗舰 12 `td3d`（立体塔防 / Tower Defense 3D）

- **内核**：`@games3d/kernel-td3d`（21 单测）——三主题 × 4 关共 12 关（`grass-1..4 / snow-1..4 / lava-1..4`）、5 塔 8 怪数值表、确定性 `createTdState / startTd / buildTower / upgradeTower / sellTower / startWave / stepTd / autoStep / finishTd / tdSummary`、战役 / 无尽 / 每日挑战（`daily-2026-12-29`）三模式、波次与金币 / 生命 / 星级结算、`validateTdLevels` 关卡完整性校验。
- **旗舰画质与 App 体验**：三主题浮岛取景自适应（`fitCamera` 5–110 搜索 + margin 5，23 视口全过）、三套 `THEME_LOOKS`（草原鲜绿高对比 / 雪原冷调 / 火山火光暖调）、ultra 含 SSAO + Bloom + SMAA；5 塔 base / TdHead 分离双 Instanced 批次 + 8 怪 InstancedSceneBatch、射程环 / 建造热区 / 投射物 / 冲击环、12 张主题贴图 fetch→blob 加载（兼容 file:// 单文件）；全屏 / 安全区（`#app --td-safe-* ← --safe-*`）/ 返回键暂停 / 切后台暂停 / WakeLock / 触感 / 中英双语 / PWA 离线（`td3d-v0.20.0` 预缓存 59 项）/ 白标运行时（`wl.brandText`）/ Studio 4 个玩法参数（`startGoldBonus / extraLives / startSpeed / fastPrep`）。
- **原创资产**：Blender 16 GLB（3 主题浮岛 + 5 塔 + 8 怪）、ComfyUI 12 张主题基色 + 12 张派生法线 + 图标 / 启动屏、numpy + ffmpeg 3 首主题 BGM + 25 SFX，台账 620 条，全部 CC0 / 已批准宽松许可模型、输出无使用限制。
- **产物与实测**：全仓 0.20.0；12 款 dist / `.studio-bundles` / Studio dist 全量重建；td3d 资产 6.63 MB（59 项）、PWA zip 5.00 MB（72 条）、单文件 10.72 MB（内联 59 件 / 6.63 MB，verify 13/13 PASS）；`examples/td3d/td3d-0.20.0-web.zip` 与 `td3d-0.20.0-single.html`；截图 17 张（含旗舰主图 `docs/shots/td3d/390x844-ultra.png`）；`docs/probes/2026-12-29-td3d-{smoke,pwa,adapt}.json`。

## 0.19.0 交付了什么（2026-12-29）· 旗舰 11 `escape-room`（密室开门 / One Room Out 3D）

- **玩法**：三主题房间（`study` 烛影书房 / `lab` 量子实验室 / `cabin` 幽灵船舱）各 4 章共 12 关；拖拽环视房间、点击热点环调查并拾取道具、阅读线索推算机关答案，按顺序扳动开关、输入三位密码盘（如书房首章 472）、使用道具开启锁具 / 曲柄 / 门锁，最终开门逃生；故事 / 限时 / 每日三模式。
- **三主题房间与画质**：三套独立 GLB 房间（共 102,868 tris / 4.79 MB，书房 391 对象 / 实验室 294 / 船舱 335，含 HS_* 热点环几何与可动门 / 抽屉 / 反应堆环 / 舵轮）；6 张 1024² 主题 PBR 基色 + 6 张 512² 派生法线 + 图标母版 / 横竖启动屏（ComfyUI 本地 z-image 工作流，模型串 `z_image_turbo_int8_convrot + qwen_3_4b + ae`，已批准宽松许可、输出无使用限制）；程序化 3 BGM + 25 SFX（0.76 MB）；manifest 49 条 / 9.61 MB，台账 561 条。
- **旗舰画质与 App 体验**：RoomLook 环视相机（三主题光照 / 发光降档防白斑、FOV 按视口自适应、菜单静止机位呼吸镜头）；三档画质（ultra 含 SSAO + Bloom + SMAA）；白标运行时 / 全屏 / 安全区（`#app --er-safe-* ← --safe-*`）/ 返回键呼出暂停 / 切后台暂停 / WakeLock / 触感 / 中英双语 / PWA 离线（`escape-room-v0.19.0`，预缓存 49 项）/ 单文件 HTML / Studio 第 11 模板。
- **屏幕适配修复**：HUD 顶栏在 390px 不重叠（房间条 119px + 计时器 108px + 提示 / 暂停各 48px）；横屏矮视口（≤520 高）主菜单紧凑单行（品牌标题 25–30px、模式卡 46px、主题 chips / 底栏按钮 ≥44px）；小屏竖屏（≤660 高）模式卡隐藏描述并压到 52px；设置分段按钮 / 链接按钮 / `touch-action:none` 全部补到 ≥44px 与 App 触控要求；23 视口 × 菜单 / 游玩 46 项 + AppFeel + 探针 + 安全区全过（adapt **62/62**）。
- **产物与实测**：全仓 0.19.0；11 款 dist 5.50 / 6.17 / 8.35 / 7.23 / 8.57 / 7.27 / 9.56 / 10.52 / 6.72 / 5.96 / 11.35 MB（均 ≤ 11.5 MB）；11 款 0.19.0 示例 zip 3.12–7.52 MB、单文件 6.40–14.54 MB（verify 全 PASS，escape-room 单文件内联 49 件 / 9.61 MB）；实测与未验证边界见 `CHANGELOG.md` 0.19.0 段与 `docs/07` 适配 #12。

## 0.18.0 交付了什么（2026-12-29）· 旗舰 10 `bowling`（保龄球道 / Strike Lane 3D）

- **玩法**：整条 60ft 3D 球道 + 标准 10 瓶真实瓶位与连锁碰撞；左右横拖瞄准、下拉蓄力、左曲 / 直球 / 右曲三键，点击或松手出手；经典 10 局标准计分（Strike / Spare / 第 10 局补投）、限时冲分（45 / 60 / 90 秒）、每日挑战（dateKey 播种）；18 枚引导光点沿内核预测轨迹排布。
- **三球馆主题**：复古霓虹 `neon` / 经典木纹 `wood` / 太空三球馆 `space`，整组切换球馆 GLB、1024² PBR 球道基色 + 512² 法线、主光 / 轮廓光 / 雾 / 曝光 / 天穹 / BGM。
- **原创 CC0 资产（零生成式模型）**：Blender 5.3.1 8 GLB（ball 3,640 / pin 1,192 / guide-dot 196 / aim-arrow 146 / lane 3,706 / env-neon 4,400 / env-wood 17,520 / env-space 9,084 tris，共 39,884 tris / 2.00 MB）+ 3 张 1024² 程序化球道基色 + 3 张 512² 派生法线 + 3 首 BGM + 16 SFX + 4 图标 + 2 启动屏；manifest 39 条 / 4.27 MB，台账 512 条；不调用 ComfyUI / 任何图片模型。
- **旗舰画质与 App 体验全量继承**：白标运行时 / 三档画质（ultra 含 SSAO + Bloom + SMAA，DPR 2 / 1.5 / 1）/ 全屏 / 安全区 / 返回键暂停 / 切后台暂停 / WakeLock / 触感 / PWA 离线（`bowling-v0.18.0`，预缓存 46 项）/ 中英双语 / 设置与玩法面板 / 本地最佳 / 单文件导出 / Studio 第 10 模板（4 个可玩选项 `timedSeconds / hook / speed / guide`）。
- **修复与性能收口**：
  - **补中求解器致命 bug**：`suggestThrow` 用已复位的瓶位统计倒瓶数导致补中必吞 0 瓶 → 改读 `sim.rolls` 历史；候选网格按站立瓶真实 `x/z` 重建并补强首球网格，自动托管整局 **300 分**（seed 7/1/3/42/99）。
  - **静态按材质合批**：`mergeStaticByMaterial` 把 lane 48→16、env-neon 72→6、env-wood 143→10、env-space 110→9 次 draw call（外观不变）：超清游玩态 **191→110 calls、geometries 347→58、显存粗估 194→93 MB**，`budget --app=bowling` 13/13 PASS、0 WARN、0 PENDING。
  - **单文件 `file://` 贴图 CORS**：`initBackdrop()` 统一 `fetch → blob URL → TextureLoader`，单文件 verify 从「ready 45s 超时」变 13/13 PASS（7.04 MB / 内联 40 件 4.27 MB）。
  - **横屏矮视口触控**：`.bl-theme-chip` 36px / `.bl-spinbtn` 40px → 44px（`legacy-land-480x320`）；Studio 模板测试对 bowling 改判 `CC0-1.0`，Studio e2e 模板数改为动态（10 模板 10 卡 10 图）。
- **产物与实测**：全仓 0.18.0；10 款 dist 5.50 / 6.16 / 8.35 / 7.23 / 8.57 / 7.26 / 9.55 / 10.52 / 6.72 / 5.95 MB（均 ≤ 11.5 MB）；十款 0.18.0 示例 zip 3.12–7.52 MB、单文件 6.40–13.44 MB（verify 全 PASS）；实测与未验证边界见 `CHANGELOG.md` 0.18.0 段与 `docs/07` 适配 #11。

## 0.17.1 交付了什么（2026-12-29）· 画质 2.1 · 复审补漏（不新增模板）

- **复审**：逐张人工查看九款全部 `docs/shots` 截图 + 九款主菜单拼图；确认 hoops 街头夜空、match3-3d、diorama、cube-turn、lane-runner 无遗漏，集中修 4 个弱项。
- **hop-platform**：花园 / 云海两世界加深天空上 / 中 / 底色，降雾密度，重配主光 / 轮廓光 / 环境光 / 曝光 / Bloom 与云海平面染色 / 透明度，云海由泛白变为深蓝底 + 立体白云，星夜保持深靛。
- **tilt-maze**：新增 `tools/texture/make_brassfloor.py`（CC0）生成 1024² 无缝黄铜甲板 `tex-machine-floor.jpg` + 512² 派生法线，替换旧单块风车铜板平铺（repeat 8、roughness .5、metalness .62）；苔石 repeat 16、星穹大理石调金属质感。
- **whack3d**：新增 `tools/texture/make_kitchenfloor.py`（CC0）生成 1024² 无缝 8×8 奶油白 / 陶土红棋盘格瓷砖 `tex-kitchen-floor.jpg` + 法线，厨房 repeat 10，颗粒和对比收敛，台面主体更突出。
- **sokoban3d**：木地板 / 石板 / 冰砖 repeat 改为 12 / 15 / 15 并降饱和染色，颗粒与棋盘格对齐、主体更清晰。
- **适配修复**：diorama `updateViewReport()` 改为每帧调用，修复 1366×1024 菜单 `dataset.vfit` 滞后竞态（adapt 36/36）。
- **版本 / 产物**：全仓 0.17.1；台账 473 条（+4 张新贴图 / 法线）；九款 dist 5.49 / 6.16 / 8.34 / 7.23 / 8.56 / 7.26 / 9.55 / 10.51 / 6.71 MB（均 ≤ 11.5 MB）；0.17.1 zip 3.24–7.52 MB、单文件 6.40–13.44 MB；实测与未验证边界见 `CHANGELOG.md` 0.17.1 段。

## 0.17.0 交付了什么（2026-12-29）· 画质 2.0 · 共享渲染底座（不新增模板）

- **天穹 2.0**（`packages/render/src/sky.ts`）：fbm 两层地平线云带（受太阳方向染色）+ 双层确定性星点 + 8bit 抖动去色带；收紧太阳光晕，逆光主题（hoops 街头 / lane-runner）不再整屏发灰。
- **`GradePass`**（`packages/render/src/postfx.ts`）：饱和度 1.06 / 对比度 1.04 / 宽高比校正椭圆暗角 0.2，接在 tiltShift 后、SMAA 前。
- **`createTexturedPlane`**（`packages/render/src/backdrop.ts`）：氛围平面助手，支持基色 / 法线 / repeat / 染色 / 透明 / unlit / 加法混合，九款场景外围统一用它。
- **程序化无缝云海**（`tools/texture/make_cloudsea.py`，CC0-1.0）：生成两张 1024² PNG——`tex-diorama-cloudsea.png`、`tex-hop-platform-mist.png`，登记 manifest 与台账（469 条）。
- **九款场景重做**：whack3d / sokoban3d / tilt-maze / match3-3d / hoops 铺满全屏的 PBR 延伸地面 + 星空云带；hop-platform / diorama 半透明云海背景层（hop-platform 重调雾 / 曝光 / 三光 / Bloom 消除泛白）；lane-runner / cube-turn 天空星点云带；diorama 24 个汉字物品图标换成统一线性 SVG。
- **实测**（无头 Edge，非真机）：`typecheck` 0 错 · `vitest` **580/580** · 九款 smoke 全过 · 九款 shots 重拍 · 九款 adapt 全过（diorama 36/36、cube-turn 37/37、lane-runner 24/24、其余 5 款 23/23、hop-platform 5/5）· diorama / sokoban3d PWA 各 11/11 · 九款 budget 13/13 · `studio-budget` **51/51** · `e2e:studio` **91/91** · `app-feel2` **297/297** · `compliance` / `assets:check` / `catalog` 全过 · 九款 zip 3.24–7.52 MB、单文件 verify 全 PASS（6.40–13.44 MB）。
- **未验证**：真机 / 原生壳编译 / 真实手势 / 除 diorama、sokoban3d 外其余 7 款 PWA 离线本版未重跑；新增资产全部程序化 CC0，本版未调用 Blender / ComfyUI。

## 0.9.0 交付了什么（2026-12-28）· 全屏 App 体验 2.0 + 原生壳 · 阶段 E

- **`@games3d/platform` Capacitor 桥（零 npm 运行时依赖，浏览器自动降级）**：新增 `capacitor.ts`（只探测 `window.Capacitor`，不 import `@capacitor/*`；仅 `isNativePlatform()===true` 才切原生；插件缺失 / 拒绝静默降级并记 `stats.errors`），封装 StatusBar / SplashScreen / App backButton / appStateChange / Haptics；`WebPlatform` 新增 `attachToApp / setStatusBar / hideSplash / onAppStateChange / vibrate / nativeStats`；状态栏字色按 `meta[name=theme-color]` 亮度自动选深 / 浅，四旗舰 `setPhase()` 统一写 `data-phase`。
- **AppFeel 2.0（`packages/platform/src/app-feel.ts`，`#g3d-af`，仅 `menu` 展示）**：三种提示——① **SW 新版本更新提示**（已有 active 时新 SW 进 `waiting` → 显示「立即更新」→ `postMessage({type:'SKIP_WAITING'})` → `controllerchange` reload）；② **安装胶囊**（`beforeinstallprompt` 捕获后展示，可关闭且记住，存 `g3d:af:install-dismissed`）；③ **iOS A2HS 引导**（Safari 非 standalone 展示，✕ 永不再弹 / 本会话一次，存 `g3d:af:a2hs-dismissed`）；优先级 update > install > a2hs，按钮 ≥48px，`role=status`、`--wl-*` 白标变量、`AppFeelLabels` 中英双语；静态包 / 单文件 / 原生壳不挂载。
- **四旗舰接入与 SW 新握手**：lane-runner / tilt-maze / whack3d / hoops 统一 `createPlatform + createAppFeel`；四份 `public/sw.js` 版本 `*-v0.9.0`，`install` 末尾 `if (!self.registration.active) await self.skipWaiting();`（首装自动接管可离线；更新停在 waiting 由用户确认，不静默混载）；白标 `pwaAllowed()===false` 时不注册 / 不提示。
- **原生壳子工程 `platforms/capacitor/`**（独立非 workspace 子工程，不进根 lock）：Capacitor 8.7.2 全 MIT（core/cli/android/ios 8.7.2 + app 8.1.3 + haptics/splash-screen 8.0.3 + status-bar 8.0.5），`cap add android/ios` 通过（iOS 用 SPM）；`android/` 62 文件、`ios/` 25 文件；`capacitor.config.json` 保持中性模板（`com.games3d.shell` / `3D Game Shell` / `webDir www`；`www` 仅 `.gitkeep`）。
- **`npm run native:prepare`**：`--copy <slug>` 写到模板壳 `www` 并按旗舰 theme-color / manifest 重写 `capacitor.config.json`（appName / 状态栏 / 启动屏底色 / appId），`--out <dir>` 生成独立工程（package.json + capacitor.config.json + www + `resources/icon.png` + README + native-prepare.json；appId 不同不会共享模板壳 android/ios）；`--template` 四旗舰 `--out` 实测：lane-runner 54 文件 5.22 MB、tilt-maze 50 / 4.47 MB、whack3d 56 / 6.25 MB、hoops 48 / 5.46 MB（`generated/` 已 gitignore）。
- **许可与门禁**：`scripts/check-compliance.mjs` 新增 **C2 段**扫 `platforms/*/package.json` 与 `node_modules`——直接依赖名称与版本必须出现在 `THIRD_PARTY_NOTICES.md`，递归复核许可 97 包全宽松（MIT 75 / ISC 9 / BlueOak-1.0.0 8 / Unlicense 2 / Apache-2.0 2 / 0BSD 1）；0.9.0 未新增任何本地模型或素材（9 approved / 5 rejected 未变）。
- **实测（无头 Edge 159 / ANGLE Intel D3D11，非真机）**：
  - `npm run app-feel2` **132/132 PASS**：四旗舰各 33 项（setup 5 / first-load 5 / update 7 / install 5 / a2hs 5 / runtime-web 2 / native 9），含真实 `waiting` 更新握手 + 新 SW 接管、安装胶囊、iOS A2HS 引导、`window.Capacitor` mock 验证 StatusBar / SplashScreen / backButton / appStateChange / Haptics 9 项；6 张截图。
  - `npm run native:prepare`：模板壳 `--copy hoops` 写 48 文件 / 5,724,788 B + `cap sync android/ios` 通过；四旗舰 `--out` 独立工程实测通过。**未编译、未签名、未上架、未真机或模拟器验证**（本机无 Java / adb / Android SDK / Xcode / CocoaPods）。
  - 四旗舰回归：`smoke:*` **44/44 · 24/24 · 31/31 · 33/33**；`smoke:*:pwa` **各 11/11**（`*-v0.9.0` 离线 reload + 离线开局得分）；`adapt:*` **24/24 · 23/23 · 23/23 · 23/23**（lane-runner dispose 探针修掉随机主题预热误报后 77→77）；`examples` 重建 0.9.0（zip 3.02 / 2.96 / 3.38 / 3.03 MB，单文件 6.07 / 5.76 / 8.23 / 7.01 MB，`file://` 13/13）；`budget:*` 各 **13/13**。
  - 全仓：`typecheck` 0 错 · `vitest` **459 passed / 459**（38 文件）· `compliance` OK（`shellPlatforms=[capacitor{packages:97,...}]`）· `catalog` 无漂移 · `assets:check` OK（`apps=5 entries=168 ledgerRows=168`）· `e2e:studio` **91/91** · `budget:studio` **31/31** · `build:pages` · `create-game` CI 冒烟全过。
- **未验证（如实保留）**：原生壳未编译 / 未签名 / 未上架，无真机或模拟器验证；Haptics 真机触感、原生返回键真实行为（仅 mock 主菜单态）、原生图标各密度 / 启动屏图片未生成；白标成品进原生壳 0.9.0 需手工替换 `www`（无 `--from-zip`）；小游戏平台（微信 / 抖音）明确暂不做（`docs/13`，D-059）；真机帧率 / 温控 / 音频解锁 / 真实全屏手势、`e2e:studio` 未在 Linux CI 实跑仍未闭环。
- **新文档**：[docs/12-原生发布与平台适配指南.md](docs/12-原生发布与平台适配指南.md)、[docs/13-3D小游戏适配可行性报告.md](docs/13-3D小游戏适配可行性报告.md)、[docs/16-隐私政策模板.md](docs/16-隐私政策模板.md)。

## 0.8.0 交付了什么（2026-12-28）· Studio 网页游戏生成器（旗舰版 1.0）· 阶段 D

- **生成器网页 `apps/studio`（四步白标，零上传零后端）**：① 选模板（4 款 F1 旗舰实机截图卡片，搜索 / 分类 / ★ 收藏 / 🕘 最近 / 🎲 随机，空结果空态不放假卡片）→ ② 调玩法（渲染各模板 4–6 个声明选项，改动即重载预览，「试玩一局」真实开局验证参数入内核）→ ③ 挑皮肤（6 UI 主题 × 4 调色预设 × 自定义主色 × 本地图标上传 ≤200 KB 自动生成 4 张 PNG）→ ④ 起名 / 合规确认 / 导出 / `#c=` 分享链接 / 导入配置。手机框实时预览 + 「全屏预览」走真实 Fullscreen API；390×844 四步单列无横向溢出。
- **新内核包 `@games3d/studio-core`（0.8.0 新包，零 DOM / 零 three，24 条单测）**：模板契约 `TEMPLATES`（四旗舰默认品牌 / 主题 / 调色 / 主色 / options / `cssVars` / 许可登记）；`GameConfig schema 1`（`normalizeConfig` / `validateConfig` / `serializeConfig` / `#c=` 编解码 / `configDigest` FNV-1a）；`buildWhitelabelCss` / `brandTextFor`；零依赖 ZIP（CRC32 + deflate 探测）；`buildZipExport(bundle, config, 'pwa'|'static')` + `buildSingleHtmlFromBundle`（内联 JS/CSS/配置/资产/图标/启动屏 + fetch shim + 外链残留断言）；`EXPORT_LIMITS`（单文件软 15 / 硬 20 MB，zip 软 13 / 硬 16 MB）+ `sizeTier`；`createWhitelabelRuntime(slug)`（`window.__GAME_CONFIG__` 优先、`#c=` 次之；注入白标样式 / 标题 / meta / 启动屏品牌 / `data-g3d-*`；`pwaAllowed()` 读 `publish.sw`）。
- **四旗舰接入白标运行时与玩法参数**：`createWhitelabelRuntime` + `optionsOf()` 写入内核构造选项（whack3d `timeLimitMs=30000` / `hazardScale=1.6` 等）；无配置时行为与原旗舰一致。同时修掉预览被销毁时的三类真实问题：预览就绪竞态（stamp + digest 双校验，`previewDocumentMatches`）、`destroyed` 守卫（四旗舰 `pause` / `onVisibilityChange` / `setPhase`）、sandbox iframe 无手势 focus 违规（lane-runner `focusSoon` + iframe `allow`）。
- **四形态导出**（勾选合规确认后解锁，含页脚快捷导出）：**PWA 安装套件 zip（首选）** · 单文件 HTML（`file://` 双击即玩）· 静态站点包 zip（移除 SW、关闭注册）· 配置 JSON；导出包自动带 `licenses.json` / `licenses.html` / `README.txt` / 白标 `game-config.js` / 重写 manifest 与 4 张图标。
- **工具链**：`scripts/flagship-registry.mjs`、`scripts/studio-bundles.mjs`（`.studio-bundles/<slug>/{app.js,app.css,manifest.json}`）、`scripts/studio-harness.mjs`（静态服务器 + 零依赖 CDP + 跨平台浏览器探测）、`scripts/studio-e2e.mjs`（**91 项**）、`scripts/studio-budget.mjs`（**31 项**）、`scripts/build-pages.mjs`（`dist-pages/` Studio 全站 + `play/index.html` 试玩画廊）、`scripts/create-game.mjs`（命令行成品生成 CLI，与网页端共用 `studio-core`；`--list` / `--template` / `--name` / `--id` / `--theme` / `--style` / `--accent` / `--option k=v` / `--quality` / `--orientation` / `--form` / `--out` / `--force`）。根 `npm run build` 串为 `build:packages → build:apps → studio:bundles → build:studio`；新增 `dev:studio`、`e2e:studio`、`budget:studio`、`build:pages`、`create-game`。
- **实测（无头 Edge 159 / ANGLE Intel D3D11，非真机）**：
  - `e2e:studio` **91/91 PASS**：四步工作台 + 4 模板 + 预览白标 `source=hash`、whack3d 参数入内核 30s / 1.6、图标 4 PNG、合规锁（未勾选直调也被拒）、四形态真实下载且字节一致、PWA 解压 HTTP 实玩得分、静态包无 SW 且可玩、单文件 `file://` 零外部请求实玩得分、lane-runner / tilt-maze / hoops 各自 Studio 导出单文件离线实玩 + PWA 导出（PWA 2.66–3.01 MB，单文件 6.15–7.57 MB，tier 全 ok）、`#c=` 分享还原、JSON 导入还原、连续切换 20 次资源 274→274、真实全屏 1440×960、390×844 四步无溢出、全程零 console error。
  - `budget:studio` **31/31 PASS**：Studio HTML 4.8 KB · 入口 JS **31.1 KB gzip**（原 89.2 KB）· CSS **6.9 KB gzip**（原 30.9 KB）；四旗舰副本 dist 4.45–6.23 MB、bundle `app.js` 979–1006 KB（sha 与 manifest 一致）、`app.css` 20.8–33.3 KB、截图 0.40–1.21 MB；e2e 全绿 + 导出预算全过。
  - `create-game`：`whack3d` 定制「夜喵工坊」→ `generated/neko-night/`：PWA zip 3.22 MB · 静态 zip 3.22 MB · 单文件 8.51 MB · 配置 441 B · `art-bible.md` · `assets.manifest.json` · 回执；`build:pages` 产出 234 文件 / 28.62 MB。
  - 全仓：`typecheck` 0 错 · `vitest` **449 passed / 449**（38 文件）· `compliance` OK（`packages=15 srcFiles=76 installedPackages=60 modelPolicyApproved=9 workflows=5`）· `catalog` 无漂移 · `assets:check` OK（`apps=5 entries=168 ledgerRows=168`）· `adapt:smoke`（lane-runner）**24/24** · `budget`（lane-runner）**13/13**。
- **未验证（如实保留）**：真机（iOS Safari / Android 安装、全屏、离线、触控手感）；`e2e:studio` / `budget:studio` 未在 GitHub Actions Linux 实跑；Studio 无预览画质档切换控件（按 auto→ultra）、无本机二维码（`#c=` 文本）、无中英双语界面、图标不持久化；静态站点包全流程 e2e 仅 whack3d；`create-game --quality/--orientation` 仅回执与 art-bible 元数据；三条旧旗舰 smoke / pwa / adapt 未在 0.8.0 重跑；`deploy-pages.yml` 未落盘。`create-game` 落地为基于 `studio-core` 的成品生成 CLI（与早期「复制 app 壳脚手架」规划不同，已在 docs/01 §7 与 docs/05 §9 如实登记）。

## 0.7.0 交付了什么（2026-12-28）· 旗舰 04 `hoops`（投篮机 / Hoop Shot 3D）· 阶段 F1 收口

- **可玩成品**：`apps/hoops`（投篮机 HOOP SHOT 3D）——**三场景**（街头球场夜空霓虹涂鸦墙 / 游乐园莓紫暮色摩天轮 / 海滩黄昏木栈道，每 20 秒真实节拍自动切场，daily 15 秒）+ **动态篮筐**（前 3 球不动，之后左右移动 ±1.15，移动幅度随球数渐入）+ **金球**（每 5 球一颗，分数 ×2）+ **3 模式**（经典 60 秒 / 连中挑战 3 命 90 秒 / 每日挑战 45 秒固定日期种子）+ **拖拽瞄准**（按下—拖动调 yaw / power，松手出手，**12 枚冰青引导光点沿真实弹道排布**）+ 近 / 远两出手点（2 分 / 3 分）+ 空心 / 打板 / 连击倍率 / 星级 / 最佳成绩落盘 + 中英双语 + 三档画质（auto / ultra / high / smooth）。
- **新底座（零依赖、可复用）**：
  - `@games3d/ballistics`（0.7.0 新包，**9 条单测**）：`launchVelocity`（仰角 `LAUNCH_PITCH = 1.02`，速度 5.2–12.8 线性映射）、`stepShotBall`（重力 −12 / 篮筐圆环 / 篮板 AABB / 地面反弹 / `swish / bank / dead` 判定）、`guideArc`（采样整条抛物线）——**内核与渲染共用同一 `stepShotBall`，引导弧线 = 实际弹道**。
  - `@games3d/kernel-hoops`（0.7.0 新包，**23 条单测**，60Hz 确定性、**零时钟** `localDateKey(now: Date)` 必传）：三模式时长 / 3 命 / 三场地切场 / 金球每 5 球 / 动态篮筐 `motionAmpForShots · hoopXAt` / 连击倍率 / 近远出手点 / `hoopsStars`（classic 60·140·240 / streak 70·160·280 / daily 40·95·170）/ `suggestShot` 45×37 求解器（自动演示 attract、自动托管、截图与探针共用）。
- **原创资产（38 项 / 3.89 MB，逐件登记）**：Blender 5.3.1 程序化建模 **7 个 GLB**（`ball / guide-dot / target-ring / hoop / env-street / env-park / env-beach`，2.28 MB，`COLOR_0` 顶点色 AO）；ComfyUI **9 条原创图**（3 张 512² 场景贴图 seed 3301–3303 + 图标母版 3311 及 4 个派生图标 + 横竖启动屏 3321 / 3322），**仅用已批准可免费商用模型**（`z_image_turbo_int8_convrot + qwen_3_4b + ae`，输出无使用限制，未新增模型）；程序化音频 **22 条**（3 首场景 BGM：街头 `bgm-street-neon` 17.78s / 游乐园 `bgm-park-carnival` 16.36s / 海滩 `bgm-beach-sunset` 20.87s + 19 SFX，无音频模型）。`docs/assets-ledger.csv` **168 行**（hoops 38 + whack3d 46 + tilt-maze 40 + lane-runner 44）。
- **画质定稿与 10 张真实节拍截图矩阵**：
  - 三场景 `COURT_LOOKS` 灯光 / 天空 / 雾 / Bloom / 曝光表；`fitProjectionPoints()` 迭代拟合相机（篮板全宽 ±(0.95 + 1.15) / 篮筐 / 高抛顶点 / 近远出手点 / 地面光环全入框，竖屏 `fitDistance ≈ 16.78`，23 视口 `data-vfit=ok`）；`GuideGlow` 染冰青（`0x8fefff / 0x3fd2ff / 2.2`）与暖金出手环拉开对比；篮网脉冲 / 摩天轮自转 / 金球染色 / 拖尾粒子 / 3D→DOM 投影飘字。
  - `npm run shots:hoops -- --sweep` **10/10 PASS**（不摆拍）：同一局真实经典 60 秒走完 `01` 街头首球瞄准 → `02` 第 5 球金球 → `03` 20s 游乐园动筐 `hoopX=-0.651` → `04` 40s 海滩进球飘字「空心 +9」 → `05` **自然时间到结算 312 分 3 星**；`06` 横屏街头瞄准 / `07` 横屏游乐园动筐 / `08` 平板海滩 (`hoopX=-0.437`) / `09` 竖屏 high / `10` 连中挑战金球；**十张过曝全 0%**，calls 45–69、tris 20,727–28,112（预算 140 / 320k）；三档 sweep 亮度 109.4 / 119.7 / 79.6、calls 58 / 57 / 40；`docs/shots/hoops/WALKTHROUGH.md` 12 项旗舰走查（AI 视觉评审）全通过。
  - 实测修掉 4 个真实缺陷：HUD 跨局缓存残留（`setCached` 改为只与上一帧值比较）、引导光点不够醒目（改冰青）、切场 toast 压住命中率胶囊（toast 上移）、横屏瞄准截图拍到「开投！」遮罩（等 `#countdown.hidden` 再瞄准）。详见 `docs/07` 适配 #4 §2。
- **验收（全部无头 Edge 159 / ANGLE Intel D3D11 实测，非真机）**：
  - `smoke:hoops` **33/33 PASS**（loadMs 367 ms、hapticCalls 34、零异常 / 零 console error）：自动演示 attract、三场地（tris 20,728 / 28,112 / 20,972）、`Wheel` 自转 6.283→6.342、`hoopX=-0.123` 内核↔场景同步、12 引导光点 + `release()`、自动托管 8.2s `score=27 hits=4 swishes=4 combo=4 ×2`、streak `lives=3` 且得分不掉命、`forceFinish('lives')` 命尽结算、daily `dateKey=2026-12-28 seed=1076110582 timeLimitMs=45000`、中英切换、`bgm-street-neon` 播放。
  - `smoke:hoops:pwa` **11/11 PASS**（SW `hoops-v0.7.0` 缓存 44 条 = 38 资产 + 壳，断网 reload **267 ms**，离线 `score=13 hits=3`、`bgm-street-neon`、ultra 后处理生效）。
  - `adapt:hoops` **23/23 PASS**（23 视口矩阵含 480×320 超矮横屏 + 3 安全区档案 + 4 个 3D 探针 + app-feel 14 项 + runtime 零错误；ultra 46 / 20,728 · high 45 / 20,727 · smooth 28 且可玩 `score=3`；contextlost 丢上下文 → 自动暂停 → 恢复续玩 `score 0→3`；wakeLock req=1 rel=1、haptic 0→3 关后 4→4；全屏 e2e 真实按钮走完经典→暂停→继续→主菜单→每日→结算→再来一局→主菜单）。
  - `examples`：`hoops-0.7.0-web.zip`（**2.88 MB**，50 entries）+ `hoops-0.7.0-single.html`（**6.64 MB**，内联 38 件 / 3.89 MB，`file://` 实测 **13/13**）；`budget:hoops` **13/13 PASS**（GLB 2.28 MB、贴图 0.21、音频 0.60、UI 图 0.81、资产总计 3.89 MB≤10/12、zip 2.88 MB≤13/16、单文件 6.64 MB≤15/20、calls 46≤140、tris 20,728≤320k、显存估算 70 MB≤256、loadMs 367≤5,000）。
  - 全仓：`typecheck` 0 错 · `vitest` **417 passed / 417**（37 文件）· `build` 14 包 · `catalog` 无漂移 · `compliance` OK（`packages=14 srcFiles=66 installedPackages=60 workflows=5 modelPolicyApproved=9`，内核零时钟复验）· `assets:check` OK（`apps=4 entries=168 ledgerRows=168`）；四旗舰 `examples/` 统一重建 0.7.0（单文件 `file://` 均 13/13、`budget` 各 13/13）。
- **未验证（如实保留）**：真机、真人试玩（312 分 / 100% 命中率是内核 `suggestShot` 自动托管成绩）、连中挑战命尽结算与每日挑战画面未进 10 张矩阵（smoke + adapt 覆盖）、海滩黄昏 / 游乐园整体偏粉彩属设计取向（过曝 0%）、GLB 未做 meshopt / KTX2 压缩、smoke 的 streak / daily 结算用 `forceFinish()` 显式收尾（经典自然时间到由 shots 05 实测）、hoops 未单列 `dispose` 探针（由 render 单测 + lane-runner 循环覆盖）、三条旧旗舰的 smoke / pwa / adapt 未在 0.7.0 重跑（只 bump 版本 + 单测 + 重建 + 单文件 13/13 + budget）。

## 0.6.0 交付了什么（2026-12-27）· 旗舰 03 `whack3d`（地鼠三洞 / Whack 3D）

- **可玩成品**：`apps/whack3d`（地鼠三洞 WHACK 3D）——3×3 九洞金环游乐台，**三场景**（花园草坪 / 厨房陶砖 / 工坊木台，每 20 秒真实节拍自动切场）+ **6 只骨骼动画 Q 版角色**（栗子地鼠、嫩芽精 / 奶黄包仔、辣椒仔 / 齿轮鼠、焊光精灵，各 7 骨骼 + `pop / idle / hit` 三段动画）+ **3 模式**（经典 60 秒 / 生存 3 命 / 每日挑战 45 秒固定日期序列）+ 金鼠、炸弹、**冰冻 / 双倍 / 重锤**三道具、连击加成、爆锤哑弹；射线拾取 + 锤子画面平面内挥击 + DOM 投影飘字；中英双语；三档画质（auto / ultra / high / smooth）。
- **新底座（零依赖、可复用）**：
  - `@games3d/kernel-whack3d`（60Hz 确定性状态机，**25 条单测**）：9 洞 / 6 角色主题池 / 20s 切场 / 三模式 / 道具时长 / 炸弹惩罚 / 星级；**零时钟**——`localDateKey(now: Date)` 必传、随机种子由 app 注入、daily 用 `dailySeed(dateKey)`。
  - `@games3d/render::interact3d`（0.6.0 新模块，three 边界不变）：`pickFromScreen`（屏幕点 → Raycaster 命中）、`CharacterAnimator`（GLB 骨骼片段播放）、`skinStats`（63 蒙皮网格 / 42 骨骼 / 3 片段）、`cloneSkinned`、`createPickPlate`、`createPitDisc`（洞底渐变圆盘，9 洞共用 1 材质）。
- **原创资产（46 项 / 4.67 MB，逐件登记）**：Blender 5.3.1 程序化建模 **15 个 GLB**（6 角色带骨骼动画 + 9 洞地洞 + 锤子 + 炸弹 + 3 道具 + 3 场景台，共 2.96 MB；带 `COLOR_0` 顶点色 AO 与内嵌环境贴图）；ComfyUI **9 张原创图**（3 场景台无缝贴图 seed 3201–3203 + 图标母版 3211 及 4 个派生图标 + 横竖启动屏 3221 / 3222），**仅用已批准可免费商用模型**（`z_image_turbo_int8_convrot + qwen_3_4b + ae`，输出无使用限制）；程序化音频 **22 条**（3 首主题 BGM：花园 112 BPM 木琴 / 厨房 120 BPM swing / 工坊 110 BPM 齿轮律动 + 19 SFX，无音频模型）。`docs/assets-ledger.csv` 130 行（whack3d 46 + tilt-maze 40 + lane-runner 44）。
- **画质定稿（过曝治理 + 三主题真实节拍截图矩阵）**：
  - 修掉初版 ultra 泛白：Bloom 收窄到 `radius 0.32 / threshold 0.9`，三主题 key 1.30–1.34 / hemi 0.40–0.42 / env 0.32–0.38 / exposure 0.95–0.99，`tuneMaterials()` 压暗栅栏 / 叶 / 白花 / 锤箍；角色放大 `CHAR_SCALE 1.12`、洞底 `createPitDisc(0.63)` 遮挡、锤子改为画面平面内后仰→砸下（落点在目标头顶）。
  - `npm run shots:whack3d -- --sweep` **4/4 PASS**（真实游玩节拍等 20s / 40s 切场，不靠调试钩子摆拍）：`390x844-ultra`（花园 · 栗子地鼠 · calls 104 / tris 35,548 / 饱和 0.628 / PNG 612,414 B）、`844x390-ultra`（厨房 · 辣椒仔 · calls 104 / tris 30,420 / 饱和 0.686）、`820x1180-ultra`（工坊 · 齿轮鼠 · calls 102 / tris 32,280 / 含真实 DOM 飘字「溜走了」）、`390x844-high`（calls 103 / tris 35,547）；**四张过曝 0%**；三档 sweep 亮度 59.0 / 62.2 / 40.3、calls 104 / 102 / 86、flags ultra(SSAO+Bloom+SMAA) · high(Bloom+SMAA) · smooth(全关)；`docs/shots/whack3d/WALKTHROUGH.md` 12 项旗舰走查（AI 视觉评审）全通过。
- **验收（全部无头 Edge 159 / ANGLE Intel D3D11 实测，非真机）**：
  - `smoke:whack3d` **31/31 PASS**（loadMs 641ms、hapticCalls 28、零异常 / 零 console error）：经典 / 生存 / 每日三模式、射线拾取 `pickAt` 命中 + `clickAt` 得分 + `hit` 动画 + 飘字 + 锤子、骨骼 `pop → idle → hit`、三主题切换、画质三档、暂停 / 设置 / 再来一局 / aria-live。
  - `smoke:whack3d:pwa` **11/11 PASS**（SW `whack3d-v0.6.0` 缓存 52 条 = 46 资产 + 壳，断网 reload 344ms，离线敲中 score=33 hits=3、`bgm-garden-bounce` 播放）。
  - `adapt:whack3d` **23/23 PASS**（23 视口矩阵含 480×320 超矮横屏 + 3 安全区档案 + 4 个 3D 探针 vframe / quality / contextlost / first-frame + app-feel 14 项 + runtime 零错误；contextlost 丢上下文 → 自动暂停 → 恢复续玩得分 0→10；wakeLock req=1 rel=1；reduced-motion 可玩 score=10）。
  - `examples`：`whack3d-0.6.0-web.zip`（**3.20 MB**，58 entries）+ `whack3d-0.6.0-single.html`（**7.81 MB**，内联 46 件 / 4.67 MB，`file://` 实测 **13/13**）；`budget:whack3d` **13/13 PASS**（GLB 2.96 MB、贴图 0.26、音频 0.56、UI 图 0.90、资产总计 4.67 MB≤10/12、zip 3.20 MB≤13/16、单文件 7.81 MB≤15/20、calls 104≤140、tris 35,548≤320k、显存估算 211 MB≤256、loadMs 641≤5,000）。
  - 全仓：`typecheck` 0 错 · `vitest` **385 passed / 385**（35 文件）· `build` 12 包 · `catalog` 无漂移 · `compliance` OK（`packages=12 srcFiles=64 installedPackages=60 workflows=4 modelPolicyApproved=9`，内核零时钟复验）· `assets:check` OK（`apps=3 entries=130 ledgerRows=130`）；三旗舰 `examples/` 统一重建 0.6.0（单文件 `file://` 均 13/13、`budget` 各 13/13）。
- **未验证（如实保留）**：真机、真人试玩、道具 / 炸弹命中瞬间未进 4 张固定矩阵（探针 + 单测覆盖）、显存估算 211 MB 贴近 256 MB 软上限、GLB 未做 meshopt / KTX2 压缩、smoke 三模式结算用 `forceFinish()` 显式收尾（非自然跑满计时）、whack3d 未单列 `dispose` 探针（由 render 单测 + lane-runner 循环覆盖）。

## 0.5.0 交付了什么（2026-12-27）· 旗舰 02 `tilt-maze`（倾斜迷宫）

- **可玩成品**：`apps/tilt-maze`（倾斜迷宫 TILT MAZE）——三主题 12 关滚球迷宫（花园 1–4 / 发条工坊 5–8 / 星穹天文台 9–12），**3 模式**（战役 / 每日挑战固定种子 / 限时挑战 45s 起、过关 +6s、落坑 −4s）；机制递进：星星 / 坑洞 / 翻板节拍 / 传送带 / 移动挡板；拖动倾斜 + 虚拟摇杆 + 键盘；中英双语；三档画质。
- **新底座（零依赖、可复用）**：`@games3d/physics3d`（圆盘-网格碰撞 / 滚动摩擦 / 反弹 / 固定步长）+ `@games3d/level`（ASCII 关卡解析、`blockedCell`、星级与时间奖励公式）+ `@games3d/kernel-tilt-maze`（60Hz 确定性状态机 + 确定性重放 `encode/decode/run/verifyTiltReplay`）。
- **原创资产（40 项 / 2.87 MB，逐件登记）**：Blender 5.3.1 程序化建模 **12 个 GLB**（带 `COLOR_0` 顶点色 AO 与内嵌环境贴图）；ComfyUI **6 张原创图**（3 主题基座贴图 + 图标母版 + 横竖启动屏），**仅用已批准可免费商用模型**（`z_image_turbo_int8_convrot` 等，见 `docs/data/model-licenses.csv`、`docs/assets-ledger.csv` 84 行）；程序化音频 19 条（2 首 BGM + 17 SFX，无音频模型）。
- **画质与曝光校准**：ultra 默认（dpr 2 + SSAO + Bloom + SMAA + ACES）→ high → smooth；三套主题灯光 / 曝光 / Bloom / 雾统一下调 + `tuneMaterials()` 校正浅色基座与发光件，**4 张截图过曝 0%**；`fitCamera()` 含基座圆盘外扩 + HUD / 摇杆预留区，竖屏 / 横屏 / 平板取景 `vfit=ok`。
- **验收（全部无头 Edge 159 / ANGLE Intel D3D11 实测，非真机）**：
  - `smoke:tilt-maze` **24/24**、`smoke:tilt-maze:pwa` **11/11**（SW `tilt-maze-v0.5.0`，Cache Storage 46 条，断网 reload 266 ms，离线吃星到过关 score=1580）、`adapt:tilt-maze` **23/23**（23 视口 × 菜单 + 游玩、3 安全区档案、4 个 3D 探针、app-feel 14 项、runtime 零错误）、`shots:tilt-maze -- --sweep` **4/4**（ultra 52–63 calls / 4.7–5.0 万三角面 / 过曝 0%；三档对照亮度 36.4 / 37.6 / 24.3）。
  - `examples`：`tilt-maze-0.5.0-web.zip`（2.81 MB，52 entries）+ `tilt-maze-0.5.0-single.html`（5.45 MB，内联 40 项 / 2.87 MB，`file://` 实测 **13/13**）；`budget:tilt-maze` **13/13 PASS**（资产 2.87 MB≤10/12、zip 2.81 MB≤13/16、单文件 5.45 MB≤15/20、calls 52≤140、tris 47,234≤320k、显存估算 73 MB≤256、loadMs 448≤5,000）。
  - 全仓：`typecheck` 0 错 · `vitest` **352 passed / 352**（33 文件）· `check-compliance` OK（packages=11 srcFiles=62 modelPolicyApproved=9 workflows=3）· `assets-check` OK（apps=2 entries=84 ledgerRows=84）；`docs/shots/tilt-maze/WALKTHROUGH.md` 12 项走查（AI 视觉评审）全通过。
- **未验证（如实保留）**：真机、真人试玩、12 关逐关截图（固定 4 张矩阵覆盖三主题）、每日挑战自动托管在含翻板 / 移动挡板关卡可能触发 `forceFinish()` 回退（报告已标 `forced`）、tilt-maze 未单列 `dispose` 探针（由 lane-runner 循环 + render 单测覆盖）。

## 0.4.0 交付了什么（2026-12-27）· 旗舰 01 `lane-runner` 定稿 + 质量契约基线

- **屏幕适配第一优先级（全量实测）**：`npm run adapt:smoke` **24/24**——**23 视口**（iPhone SE 320×568 → iPad Pro 12.9 1366×1024、折叠屏外屏 344×882 / 内屏 673×841 / 841×673 横屏、手机横屏、老式 480×320）× 菜单 + 游玩 + 首帧 + 取景盒 + 触控 + 不可滚动 + 手势屏蔽，**0 flagged**；**3 安全区档案**（刘海竖屏 / 刘海横屏双耳 / iPad）HUD 与 FrameBox 双内缩；**3D 5 探针**（vframe 8 角独立复算 checked=26 failed=0 / quality 三档 dpr 2·1.5·1 / contextlost 丢上下文→暂停→恢复续玩 / dispose 进出 20 次 geo 77→77 · tex 26→26 · prog 24→24 / first-frame bootAt 67 ms · load 189 ms · sd 45.3）；**app-feel 14 项**（manifest / standalone / fullscreen / no-scroll / no-zoom-no-select / safe-area / back-pause / visibility-pause / wakelock-haptics / offline-pwa / touch-targets ≥48px / splash-load / reduced-motion / 全屏一局 e2e）；exceptions=0 · consoleErrors=0 · 耗时 107,379 ms。新增 `docs/10-3D屏幕适配与性能契约.md` 定稿。
- **画质定稿（真实渲染优化 + 截图矩阵 + 12 项走查）**：
  - 环境块 `InstancedSceneBatch`：5 槽 × 3 主题 65 个克隆 Mesh → 每主题 1 个 InstancedMesh（单主题 13 draw）；护盾 / 磁铁拾取物 9 → 2 个实例化批次。
  - Bloom 逐主题重标定（city `0.15/0.38/2.2`、canyon `0.2/0.4/1.6`、snow `0.12/0.34/2.6`）+ 切画质后重放 → 修掉 high 发白、分数不可读；SSAO 默认调为 0.5 / 0.55 / 0.05 → 不再把地面压暗 30+。
  - 主角 `Torso` 6 primitive 实时投影 + 贴地接触阴影（随跳跃淡出）+ 环境批次接收阴影；`smooth` 档关闭实时阴影；HUD 分数三层 `text-shadow`。
  - `npm run shots -- lane-runner --sweep` **4/4 PASS**：`390x844-ultra`（city，calls 83 / tris 75,666 / lum 87.4 / PNG 1,273,031 B）、`844x390-ultra`（canyon，calls 80 / tris 69,386 / lum 94.0）、`1440x900-ultra`（snow，calls 83 / tris 74,086 / lum 133.4）、`390x844-high`（calls 82 / tris 75,665 / lum 106.5）；三档 sweep 亮度 86.8 / 107.5 / 74.3、饱和度 0.420 / 0.419 / 0.420、calls 83 / 82 / 55；首帧 205–489 ms；`renderBreakdown()`：meshes 35 · instanced 17 · points 1 · casters 10 · postfx=true。
  - `docs/shots/lane-runner/WALKTHROUGH.md`：12 项旗舰走查（**AI 视觉评审，非真人**）通过 4 项 + 通过（有保留）8 项 + 不通过 0 项；画质黑名单 0 命中；保留项如实登记（主角高机位辨识度偏弱、snow 默认视角未见极光带、无烘焙 AO、high 比 ultra 亮约 20、桌面 HUD 偏小、真机未测）。
- **双形态导出（`npm run examples`）**：PWA 静态套件 `examples/lane-runner/lane-runner-0.4.0-web.zip`（**3.00 MB**，56 entries，可离线安装）；**单文件 HTML** `lane-runner-0.4.0-single.html`（**6.02 MB**，内联 44 项 / 3.62 MB 资产，`<head>` fetch shim 从内存还原模型与音频）——无头 Edge 以 `file://` 实测 **13/13**（ready、manifest 自检、零外部请求、零异常、开局得分 21、`calls=83 / tris=75,666 / ultra` 后处理全开）。
- **验收（全部无头 Edge 实测，非真机）**：
  - `npm run smoke:lane-runner` **44/44**、`npm run smoke:lane-runner:pwa` **11/11**（SW `lane-runner-v0.4.0`，Cache Storage 50 条，关服务器断网 reload 275 ms，离线开局得分 22）、`npm run smoke:render` **31/31**、`npm run adapt:smoke` **24/24**、`npm run shots --sweep` **4/4**、`npm run budget` **13/13 PASS**（zip 3.00 MB ≤13/16、单文件 HTML 6.02 MB ≤15/20、calls 峰值 86 ≤140、tris 75,990 ≤320k、loadMs 715 ms）。
  - 全仓：`typecheck` 0 错 · `npm test` **304 passed / 304**（30 文件）· `build` 8 包 · `catalog` 无漂移 · `compliance` OK（`packages=8 srcFiles=58 … workflows=2`）· `assets:check` OK（`apps=1 entries=44 ledgerRows=44`）。
- **未验证（如实保留）**：真机（iOS Safari / Android Chrome / PWA standalone 音频解锁与安全区 / 真实全屏手势）、真机帧率 / 120Hz / 温控 / DPR 3.0、auto 预选阈值、Cycles 烘焙 AO、meshopt / KTX2 选型、单文件 HTML 手机内存峰值；12 项走查为 AI 视觉评审而非真人玩家测试。

## 0.3.0 交付了什么（2026-12-27）· 旗舰 01 `lane-runner` 可玩版

- **可玩成品**：`apps/lane-runner`（车道疾跑 LANE DASH）——三车道追尾跑酷，**3 模式**（无尽疾跑 / 每日挑战同种子 / 计时冲刺 60s 金币 +0.18s）、**9 项玩家选项**、**独有机制**：疾风冲刺 `surge`、擦身 `near-miss`、撞碎 `smash`、护盾 ×2 / 磁铁 / 金币；每 420m（计时冲刺 260m / 每日 320m）穿光门循环切换 **霓虹城 / 赤岩峡谷 / 极光雪原** 三段世界（天穹 + 三灯 + 雾 + 曝光 + 粒子逐帧插值过渡）。
- **旗舰画质**：ultra 默认（dpr 2 + 自研 SSAO + Bloom + SMAA + ACES，实测 `calls≈129 / tris≈74.6k / points 360`）→ high → smooth 自动降档（`QualityGovernor`，无头验收用 `?governor=0` 锁定 ultra）；`@games3d/render` 新增程序化天穹 `SkyDome`、`Stage3D.setAtmosphere / setBaseFov`、`InstancedPool` 多材质、辉光面与网格模板提取。
- **原生 App 手感**：全屏按钮 + 安全区 `viewport-fit=cover` + 触控按钮（横屏改双手握持：滑铲贴左拇指、跳跃贴右拇指，中央让给赛道）+ 滑动手势 + 键盘；PWA 可安装（manifest + 4 枚图标 + 2 张启动屏 + Service Worker **50 条预缓存**，关掉服务器断网 reload 仍可玩并得分）；后台自动暂停 / 音频 duck；中英双语。
- **原创资产（全部本地生产 + 逐件登记，44 项 / 3.62 MB）**：Blender 5.3.1 程序化建模 **10 个 GLB**（角色 5,012 三角 + 3 障碍 + 3 道具 + 3 场景块，合计 20,680 三角 / 1.50 MB）；ComfyUI 仅用**已批准可商用模型**（`z_image_turbo_int8_convrot + qwen_3_4b + ae`）出 **8 张**（3 概念图 + 2 霓虹招牌贴图 + 图标母版 + 2 启动屏；再由 `process_comfy.py` 派生方形图标与发布图）；程序化合成 **2 首 BGM + 24 个 SFX**（无音频模型）；台账 `apps/lane-runner/assets.manifest.json` + `docs/assets-ledger.csv`（44 行）。
- **内核**：`@games3d/kernel-lane-runner`（零依赖确定性状态机，**35 条单测**）；`@games3d/audio` 新增 `FileAudioDriver`（真实 mp3 解码 / 播放，13 → 20 条单测）。
- **验收（全部无头 Edge 实测，非真机）**：
  - `npm run smoke:lane-runner` **44/44 checks、`ok=true`**（390×844@2 全流程 + 844×390@2 + 360×640@2；navigate→ready **438 ms**；0 console error / 0 异常 / 0 失败资源；13 张截图 + JSON）。
  - `npm run smoke:lane-runner:pwa` **11/11 checks、`ok=true`**（真实 SW 注册 → Cache Storage 50 条 → **关闭静态服务器** + offline 后 reload 279 ms 进主菜单、主菜单 `tris 73880`、离线开局得分>0）。
  - `npm run budget` **12/12 PASS**（JS gzip 0.29 MB / 首包 0.30 MB / 资产 3.62 MB / PWA zip 3.00 MB / draw calls 129≤140 / tris 74.6k≤320k / 显存估算 94 MB / 加载 438 ms）；`npm run package:lane-runner` → `examples/lane-runner/lane-runner-0.3.0-web.zip`（3.00 MB，56 条目）。
  - 全仓：`typecheck` 0 错 · `npm test` **298 passed / 298**（29 文件）· `build` 8 包 · `catalog` 无漂移 · `compliance` OK（`packages=8 srcFiles=57 … workflows=2`）· `assets:check` OK（`apps=1 entries=44 ledgerRows=44`）· `smoke:render` 复跑 **31/31**。
- **复盘**：`docs/07-基座适配日志.md` 适配 #1 记录了 9 个真实缺陷（槽位未复位、槽位回收过早致地面周期性空洞、`menu.play` i18n 缺键、音频入口未解锁、SW 未缓存 hashed JS/CSS 致离线白屏、横屏触控遮挡等）与修法。

## 0.2.0 交付了什么（2026-12-27）

- **`@games3d/render`**（唯一 import three 的包，**67 条单测**）：`Stage3D`（ACES / sRGB / PCFSoft 阴影 / RoomEnvironment IBL / 三灯 / FrameBox / 5 机位 / 6 主题 × 4 调色预设 / 资源追踪与释放）、三档画质（ultra 2x + SSAO + Bloom + SMAA / high 1.5x + Bloom + SMAA / smooth 1x 无后处理）、帧率守卫自动降档、**自研 `ScreenSpaceAOPass`**（three 0.188 WebGL 无 GTAOPass/SSAOPass）、`AssetLoader3D`（GLB + Meshopt + KTX2）、`InstancedPool`、`FxLayer3D` / `CameraShake`。
- **`@games3d/ui`**（18 条单测 + 浏览器冒烟）：6 主题 `tokens.css`（与 render 同值）、`GameChrome`（启动屏 / 顶栏 / 全屏 / 静音 / 暂停）、`Hud`、`DialogController`（焦点陷阱 / Esc / 焦点归还 / aria-live）、`AriaAnnouncer`、`Haptics`。
- **`@games3d/platform`**（20 条单测）：能力探测、`SafeStorage`、`FullscreenController`、`OrientationController`、`WakeLockController`、`BackInterceptor`、PWA manifest 校验与 SW 注册骨架、`WebPlatform` 门面（不支持 / 被拒一律静默降级）。
- **`@games3d/input`**（16 条单测）：`VirtualJoystick` / `computeJoystickVector`（死区重标定 / 半径钳制）、`SwipeDetector` / `DragLookTracker`、`KeyboardInput`。
- **`@games3d/audio`**（13 条单测）：48 个语义 cue、`AudioDriver`（`NoopAudioDriver` + `WebAudioDriver` 振荡器合成兜底，真实 BGM 留 0.5.0）、`AudioDirector`（首次解锁、静音 / 音量持久化、duck、切后台暂停恢复）。
- **模型许可门禁（按用户追加要求）**：`docs/15` + `docs/data/model-licenses.csv` + `tools/comfy/model_policy.mjs`；`workflow-job.mjs` 提交前后双点校验、`compliance` F 段扫全部 workflow、`assets:check` 要求 comfyui 条目模型全批准；本机 9 approved / 5 rejected，未登记默认拒绝。
- **无头 Edge 冒烟**：`npm run smoke:render`（Vite 打包 + 零依赖 CDP，390×844 @2x，ANGLE Intel D3D11）**31/31 checks、`ok=true`、0 console error**，实测首帧非空、GLB + KTX2 加载、三档画质切换、帧率守卫、外观切换、6 主题计算值、Dialog 焦点 / 播报、全屏接线与降级、返回拦截、Wake Lock、PWA manifest、真实键盘事件、音频解锁 / duck、dispose 后 tracked 17 → 0。产物：`docs/probes/2026-12-27-render-smoke.png` / `.json`。
- **门禁**：`typecheck` 0 错 · `npm test` **250 passed / 250**（26 文件）· `build` 7 包通过 · `catalog` 无漂移 · `compliance` OK（`packages=7 srcFiles=50 installedPackages=60 modelPolicyApproved=9 workflows=1`）· `assets:check` OK。

## 0.1.0 交付了什么（历史，2026-12-27）

- **monorepo 骨架**：npm workspaces、严格 TS（5.9.3）、Vitest 3.2.7、Vite 7.3.8、CI、MIT；运行时依赖只有 `three@0.188.0`。
- **`@games3d/core`**（零依赖，**73 条单测**）：`Kernel3D` 契约、`StepClock` / `GameLoop3D`、种子 `Rng`、`fnv1a32` / `hashState`、`SaveStore`（版本信封 / 迁移链 / 坏档回退）、`ReplayLog3D` / `runReplay3D` / `ReplayRecorder`、`Tweens` / easing、`EventBus`。
- **`@games3d/math3d`**（零依赖，**43 条单测**）：`v3`、四元数最小集、确定性 `dSin / dCos / dAtan2`、AABB / 球 / 射线、样条采样、种子 value noise / fBm。
- **资产管线**：`tools/blender/export.py`（Blender 5.3.1 无头导出 GLB + 统计）、`tools/comfy/*`（ComfyUI 探活 + API workflow 单张出图），实测记录在 `docs/probes/`。

## 常用命令

```powershell
npm install
npm run typecheck
npm test
npm run build
npm run catalog        # 检查 04 / 06 与 CSV 无漂移；改表后用 npm run catalog:write
npm run compliance     # 依赖 / 边界 / 资产许可 / 模型许可 F 段
npm run assets:check
npm run fixtures       # 生成 fixtures/render（GLB 副本 + 程序化 KTX2）
npm run smoke:render   # 无头 Edge 31 项渲染 / 壳层冒烟（截图 + JSON 落 docs/probes/）

# 旗舰 01 lane-runner（0.3.0 可玩 / 0.4.0 定稿）
npm run build:lane-runner          # vite build → apps/lane-runner/dist（静态产物，base './'）
npm run smoke:lane-runner          # 无头 Edge 44 项可玩验收（390×844 / 844×390 / 360×640，13 张截图）
npm run smoke:lane-runner:pwa      # 真实 SW 注册 + 关服务器断网 reload 离线可玩（11 项）
npm run adapt:smoke                # 24 项：23 视口 + 3 安全区 + 3D 5 探针 + app-feel 14 项（可 --only= / --vp= 定向调试）
npm run shots -- lane-runner --sweep   # 4 张截图矩阵 + 三档画质对照 → docs/shots/lane-runner/
npm run examples                   # 统一导出：四个旗舰的 PWA 套件 zip + 单文件 HTML → examples/<slug>/（均 0.9.0）
npm run single-file -- lane-runner # 仅单文件 HTML + 无头 Edge file:// 实测 13 项
npm run package:lane-runner        # 仅打 PWA 套件 → examples/lane-runner/lane-runner-0.7.0-web.zip
npm run budget                     # 13 项体积 / 性能预算（lane-runner；含 zip 13/16 MB、单文件 HTML 15/20 MB）
npm run assets:lane-runner:blender   # Blender 无头重建 10 个 GLB + .blend + stats（需本机 Blender 5.3；可 --only name）
npm run assets:lane-runner:comfy     # ComfyUI 按 jobs/comfy-jobs.json 重出 8 张图（仅已批准模型；共享队列，可 --only id / --dry）
npm run assets:lane-runner:manifest  # 重新生成 assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json

# 旗舰 02 tilt-maze（0.5.0）
npm run build:tilt-maze            # vite build → apps/tilt-maze/dist
npm run smoke:tilt-maze            # 无头 Edge 24 项可玩验收（菜单 / 战役 / 每日 / 限时 / 三档画质 / 音频）
npm run smoke:tilt-maze:pwa        # 真实 SW 注册 + 断网 reload 离线可玩（11 项）
npm run adapt:tilt-maze            # 23 项：23 视口 + 3 安全区 + 4 个 3D 探针 + app-feel 14 项（可 --only= / --vp=）
npm run shots:tilt-maze -- --sweep # 4 张截图矩阵 + 三档画质对照 → docs/shots/tilt-maze/
npm run package:tilt-maze          # 仅打 PWA 套件 → examples/tilt-maze/tilt-maze-0.5.0-web.zip
npm run budget:tilt-maze           # tilt-maze 13 项体积 / 性能预算
npm run assets:tilt-maze:blender   # Blender 无头重建 12 个 GLB + .blend + stats
npm run assets:tilt-maze:comfy     # ComfyUI 重出 6 张原创图（仅已批准模型；--only / --dry）
npm run assets:tilt-maze:manifest  # 重新生成 assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json

# 旗舰 03 whack3d（0.6.0）
npm run build:whack3d            # vite build → apps/whack3d/dist
npm run smoke:whack3d            # 无头 Edge 31 项可玩验收（三模式 / 射线拾取 / 骨骼动画 / 三主题 / 画质 / 音频）
npm run smoke:whack3d:pwa        # 真实 SW 注册 + 断网 reload 离线可玩（11 项）
npm run adapt:whack3d            # 23 项：23 视口 + 3 安全区 + 4 个 3D 探针 + app-feel 14 项（可 --only= / --vp=）
npm run shots:whack3d -- --sweep # 4 张截图矩阵（真实节拍切三主题）+ 三档画质对照 → docs/shots/whack3d/
npm run package:whack3d          # 仅打 PWA 套件 → examples/whack3d/whack3d-0.6.0-web.zip
npm run budget:whack3d           # whack3d 13 项体积 / 性能预算
npm run assets:whack3d:blender   # Blender 无头重建 15 个 GLB（含 6 角色骨骼动画）+ .blend + stats
npm run assets:whack3d:comfy     # ComfyUI 重出 9 张原创图（3 贴图 + 图标母版/派生 + 2 启动屏；仅已批准模型）
npm run assets:whack3d:manifest  # 重新生成 assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json

# 旗舰 04 hoops（0.7.0）
npm run build:hoops            # vite build → apps/hoops/dist
npm run smoke:hoops            # 无头 Edge 33 项可玩验收（三模式 / 动态篮筐 / 金球 / 引导光点 / 三场地 / 音频）
npm run smoke:hoops:pwa        # 真实 SW 注册 + 断网 reload 离线可玩（11 项）
npm run adapt:hoops            # 23 项：23 视口 + 3 安全区 + 4 个 3D 探针 + app-feel 14 项（可 --only= / --vp=）
npm run shots:hoops -- --sweep # 10 张真实节拍矩阵（同一局经典 60 秒 + 横屏 / 平板 / high / streak）+ 三档对照 → docs/shots/hoops/（约 3 分钟）
npm run package:hoops          # 仅打 PWA 套件 → examples/hoops/hoops-0.7.0-web.zip
npm run budget:hoops           # hoops 13 项体积 / 性能预算
npm run assets:hoops:blender   # Blender 无头重建 7 个 GLB + .blend + stats
npm run assets:hoops:comfy     # ComfyUI 重出 9 张原创图（3 贴图 + 图标母版/派生 + 2 启动屏；仅已批准模型）
npm run assets:hoops:manifest  # 重新生成 assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json

# 0.9.0 · AppFeel 2.0 + 原生壳
npm run app-feel2              # 无头 Edge 实测 AppFeel 2.0 + Capacitor 原生桥 mock：四旗舰各 33 项（共 132 项）→ docs/probes/<date>-app-feel2.json + 6 截图
npm run native:prepare -- --template hoops --copy     # 把旗舰 dist 装进原生壳模板 platforms/capacitor/www 并同步 capacitor.config.json（+ cap sync）
npm run native:prepare -- --template hoops --out platforms/capacitor/generated/hoops --force   # 生成独立原生工程（不拷贝 android/ios，未编译）

# 真实 Blender 无头导出探针
npm run assets:blender -- --demo --out docs/probes/2026-12-27-blender-probe.glb --stats-out docs/probes/2026-12-27-blender-probe.stats.json
# ComfyUI 探活 / 单张出图（共享队列，繁忙时加大 --timeout-ms；模型必须已列入 docs/data/model-licenses.csv）
npm run assets:comfy -- --probe --stats-out docs/probes/2026-12-27-comfy-server.json
npm run assets:comfy -- --workflow tools/comfy/workflows/probe-text-to-image.json --out docs/probes/2026-12-27-comfy-probe.png --seed 20261227 --prefix games3d/probe --stats-out docs/probes/2026-12-27-comfy-probe.stats.json --timeout-ms 3600000 --poll-ms 2000
```

> 环境说明：Windows 11 + PowerShell 7；Blender 在 `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`（不在 PATH）；ComfyUI 服务 `http://127.0.0.1:8188`（安装于 `D:\ComfyUI`）。

## 一页速览

- **只做旗舰**：7 大类 · 20 个旗舰 · 5 波 × 4 · 全旗舰单档；取消 B / C 低端与薄模板，原 116 候选进灵感池不排期。
- **画面拉到最高**：Three.js 0.188.0（MIT，仅 `@games3d/render` 引用）跑 PBR + IBL + 阴影 + 后处理链（自研 SSAO + Bloom + SMAA + Output）；本地 Blender 5.3.1 + ComfyUI 0.50.0（RTX 5090）自产原创资产并登记台账，**模型许可 default deny（只放行可完全免费商用、生成内容无限制的模型）**；三档画质 极致 / 高清 / 流畅，默认目标极致。
- **点全屏像原生 App**：全屏按钮 + Fullscreen API + PWA standalone + Capacitor 原生壳；20 条全屏要求 + `app-feel` 14 项自动化审计。
- **基座**：内核零依赖、纯状态机、固定步长、可回放；每完成一款旗舰做一次「基座适配复盘」（`docs/07-基座适配日志.md`）。
- **节奏**：0.1.0 → 0.9.0 均已交付 → 0.10.0–0.14.0 F2 四款 + 旗舰 09 `cube-turn`（已完成）→ 0.15.0 画质攻坚（HDRI 2.0 + 法线贴图样板）· 0.16.0 全旗舰视觉升级（1024² PBR + 派生法线 + 共享贴图 + 全设备适配）· **0.17.0 画质 2.0（天穹 2.0 + GradePass + 氛围平面 + 九款场景重做，2026-12-29 已完成）** · **0.17.1 画质 2.1 复审补漏（云海层次 + 黄铜甲板 + 厨房棋盘砖 + 地面加密，2026-12-29 已完成）** · **0.18.0 阶段 F3 旗舰 10 `bowling`（保龄球道 / Strike Lane 3D，2026-12-29 已完成）** → **0.19.0 阶段 F3 旗舰 11 `escape-room`（下一棒）** → 0.19.0–0.28.0 F3–F5 → 1.0.0。
- **波次**：F1 `lane-runner` · `tilt-maze` · `whack3d` · `hoops` → F2 `hop-platform` · `match3-3d` · `sokoban3d` · `diorama` → F3 `cube-turn` · `bowling` · `escape-room` · `td3d` → F4 `pool3d` · `golf3d` · `rhythm3d` · `room-decor` → F5 `kart-lap` · `idle-mine3d` · `hidden3d` · `rogue3d`。

## 目录

```
packages/core/        # @games3d/core     零依赖内核契约 / 循环 / RNG / 存档 / 回放 / 补间 / 事件
packages/math3d/      # @games3d/math3d   零依赖向量 / 四元数 / 确定性三角 / 碰撞 / 样条 / 噪声
packages/render/      # @games3d/render   唯一 import three：Stage3D / 后处理 / 三档画质 / 资产加载 / 资源追踪 / interact3d（拾取 + 骨骼动画）
packages/ui/          # @games3d/ui       6 主题 tokens.css / GameChrome / Hud / Dialog / a11y / Haptics
packages/platform/    # @games3d/platform Web 能力探测 / 全屏 / Wake Lock / 返回拦截 / 存储 / PWA manifest / Capacitor 原生桥 / AppFeel 2.0
packages/input/       # @games3d/input    虚拟摇杆 / 手势 / 键盘动作
packages/audio/       # @games3d/audio    48 cues / AudioDriver / AudioDirector / FileAudioDriver（真实 mp3）
packages/physics3d/   # @games3d/physics3d 零依赖 2D 圆盘-网格碰撞 / 滚动摩擦 / 反弹 / 固定步长
packages/level/       # @games3d/level     零依赖 ASCII 关卡解析 / blockedCell / 星级与时间奖励公式
packages/ballistics/  # @games3d/ballistics 零依赖抛体弹道：launchVelocity / stepShotBall / guideArc（引导弧线 = 实际弹道）
packages/kernel-lane-runner/ # @games3d/kernel-lane-runner  旗舰 01 零依赖确定性内核（3 模式 × 3 难度）
packages/kernel-tilt-maze/   # @games3d/kernel-tilt-maze    旗舰 02 零依赖确定性内核（三主题 12 关 × 3 模式）
packages/kernel-whack3d/     # @games3d/kernel-whack3d      旗舰 03 零依赖确定性内核（三场景 × 6 角色 × 3 模式，零时钟）
packages/kernel-hoops/       # @games3d/kernel-hoops        旗舰 04 零依赖确定性内核（三场景 × 动态篮筐 × 金球 × 3 模式，零时钟，suggestShot 求解器）
apps/lane-runner/     # 旗舰 01 可玩版：src/{main,ui,scene,input,options,audio,i18n}.ts + public/（资产 / PWA）
apps/tilt-maze/       # 旗舰 02 可玩版：src/{main,ui,scene,input,options,audio,i18n}.ts + public/（资产 / PWA）
apps/whack3d/         # 旗舰 03 可玩版：src/{main,ui,scene,options,audio,i18n}.ts + public/（15 GLB / 46 项资产 / PWA）
apps/hoops/           # 旗舰 04 可玩版：src/{main,ui,scene,options,audio,i18n}.ts + public/（7 GLB / 38 项资产 / PWA）
assets-src/lane-runner/ # 原创资产源：art-bible.md + blender/（脚本 / .blend / stats）+ comfy/（workflow / selected）+ audio/
assets-src/tilt-maze/   # 旗舰 02 资产源：art-bible.md + blender/ + comfy/ + audio/
assets-src/whack3d/     # 旗舰 03 资产源：art-bible.md + blender/（含骨骼动画）+ comfy/ + audio/
assets-src/hoops/       # 旗舰 04 资产源：art-bible.md + blender/（7 GLB）+ comfy/（z-image-hoops.json）+ audio/（3 BGM + 19 SFX）
examples/lane-runner/ # 0.9.0 双形态导出：lane-runner-0.9.0-web.zip（PWA 套件）+ lane-runner-0.9.0-single.html（单文件）+ .json
examples/tilt-maze/   # 0.9.0 双形态导出：tilt-maze-0.9.0-web.zip（PWA 套件）+ tilt-maze-0.9.0-single.html（单文件）+ .json
examples/whack3d/     # 0.9.0 双形态导出：whack3d-0.9.0-web.zip（PWA 套件）+ whack3d-0.9.0-single.html（单文件）+ .json
examples/hoops/       # 0.9.0 双形态导出：hoops-0.9.0-web.zip（PWA 套件）+ hoops-0.9.0-single.html（单文件，7.01 MB）+ .json
platforms/capacitor/  # 独立原生壳子工程（Capacitor 8.7.2，android/ + ios/ + 中性模板 config + www/.gitkeep；generated/ gitignored）
fixtures/render/      # 冒烟确定性资产：smoke-probe.glb + smoke-texture.ktx2
tools/blender/        # export.py         Blender 5.3.1 无头导出 GLB + 统计
tools/comfy/          # ComfyUI API 客户端 / 探活 / workflow 单张出图 / model_policy 许可策略 + workflows/
tools/smoke/render/   # 无头 Edge 冒烟页（Vite + CDP，390×844 @2x）
scripts/              # 目录生成、合规门禁、资产检查、Blender / ComfyUI 入口、fixtures、smoke-render、{lane-runner,tilt-maze,whack3d,hoops}-*、smoke-*{,-pwa}、adapt-smoke、{tilt-maze,whack3d,hoops}-adapt、shots、{tilt-maze,whack3d,hoops}-shots、lib-headless、single-file、examples、budget
docs/                 # 01 / 02 / 03 / 04 / 05 / 06 / 07 / 08 / 09 / 10 / 12 / 13 / 15 / 16 + data/ CSV + probes/ 实测产物 + shots/{lane-runner,tilt-maze,whack3d,hoops}/ 截图矩阵与走查
```

改完 `docs/data/3d-games-catalog.csv` 后运行 `npm run catalog:write` 重新生成 04 / 06 两份文档；`npm run catalog` 检查漂移。

## 许可

- 代码：MIT（见 [LICENSE](LICENSE)）；第三方依赖见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)（运行时只有 `three`，开发期 `@types/three / typescript / vite / vitest`）。
- 文档：CC BY 4.0（建议）；自产原创资产随项目许可。
- 本地生成模型：逐模型审计并登记在 [docs/data/model-licenses.csv](docs/data/model-licenses.csv)（规则见 [docs/15-模型许可与素材准入.md](docs/15-模型许可与素材准入.md)）——只允许官方核实可完全免费商用、生成内容无附加限制的模型，未登记默认拒绝。
- 贡献规则见 [CONTRIBUTING.md](CONTRIBUTING.md)。