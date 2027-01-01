# SpecForge — Web Game & App Builder（造游工坊）

**No-code App Forge for web games and apps.** 149 个可玩 / 可用模板（2D 游戏 123 + 3D 旗舰 20 + Web 应用 6），选模板、调玩法 / 主题 / 素材、实时预览，一键导出 **HTML5 单文件 / PWA / 静态站点**；内置 **1,455 件 CC BY 4.0 / CC0 素材库**与可追溯的 **GameSpec / AppSpec 制作档案**。以应用为核心：游戏是应用的一类，音乐 / 图片 / 视频是应用素材与应用能力 / 副产物。

[![Live](https://img.shields.io/badge/live-forge.specul.com-ffb454)](https://forge.specul.com/)
[![Repo](https://img.shields.io/badge/github-speai%2Fweb--game--and--app--builder-181717)](https://github.com/speai/web-game-and-app-builder)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

- **在线使用**：<https://forge.specul.com/>（工作台 · 素材工坊）
- **旧版 2D 试玩画廊**：<https://forge.specul.com/play/>（123 个模板的单文件在线试玩）
- **素材下载**：[Release `assets-v1.0.0`](https://github.com/speai/web-game-and-app-builder/releases/tag/assets-v1.0.0)（1,455 件，292.84 MiB）
- **站点运行时包**：[Release `site-runtime-v1.0.1`](https://github.com/speai/web-game-and-app-builder/releases/tag/site-runtime-v1.0.1)（GitHub Actions 部署时下载；`site-runtime-v1.0.0` 为上一版）
- **站点版本**：**Beta 测试版 `v0.3.0-alpha.1`（应用工坊预览）** — 品牌名旁 Beta 徽标、页脚 `Beta 测试版 · v0.3.0-alpha.1`；顶部提供全屏 / 界面音效开关 / 明暗主题 / 中英切换；工作台顶部一级只分 `游戏 143` / `应用 6`，2D / 3D 与题材下沉左侧，应用按 7 个分类 + 能力筛选；英文界面覆盖工作台、6 个 Web 应用内、GameSpec / AppSpec、素材工坊、页脚与四个法律弹窗。

> 仓库名 `web-game-and-app-builder` 由用户可搜索的日常关键词组成（web + game + app + builder）；**SpecForge / 造游工坊** 是产品品牌，域名是 **forge.specul.com**。运行时不调用在线大模型，因此仓库名不写 AI；素材确实由本地 AI 模型与 Blender 生产，逐件来源见 `assetforge/catalog.json`。

## 能做什么

- **统一工作台（`apps/workbench`）**：三栏式「模板库 → 预览舞台 → 配置 / 导出」，149 条目录（游戏 143 / 应用 6）；顶部 `游戏 | 应用` 一级切换，左侧游戏 `全部 / 2D / 3D 旗舰` + 题材两级筛选、应用 `全部 + 7 分类` + 能力筛选面板；单行滚动芯片、跨标签搜索 / 收藏提示、URL 状态直达（`?tab=apps&family=tool&cap=offline&app=web:pomodoro`）与旧 `localStorage` 迁移；2D 用同源 srcdoc 单文件实时预览，3D 用 iframe 白标运行时实时预览，Web 应用用 srcdoc 实时预览并可导出单文件 / PWA / 静态 ZIP。
- **Web 应用运行时（`engines/web`，v0.3.0-alpha.1，6 模板）**：番茄钟、单位换算、闪卡记忆、活动落地页、白噪音机、封面排版器；零远程请求、纯前端、双语界面、三套主题（midnight / paper / forest）；支持导出单文件 HTML、PWA 套件 ZIP、静态站点 ZIP，每份导出附 README 与 ATTRIBUTION（MIT + CC0 1.0）；Web AppSpec 6 节点 / 3 门禁 / 2 条未验证声明双语可查。
- **2D 轻量引擎（`engines/2d`，v0.34.0，123 模板）**：单文件 HTML / PWA 安装套件；4 档素材（rich 典藏 / standard 标准 / light 轻量 / none 极简）；L0 主视觉 123 张、L1 循环 BGM 51 首（其中 39 首 2D 无缝循环母带）、L2 装饰底纹 89 张。
- **3D 旗舰引擎（`engines/3d`，v1.1.0 / 1.2.0-βrc 素材库，20 旗舰）**：Three.js 0.188；单文件 HTML / PWA ZIP / 静态 ZIP；可玩预览与导出共用同一套白标运行时；8 个素材槽位（配乐 + 图标 / 启动屏 / 片头两档 / 片尾 / 开局转场 / 主题底纹 / 3D 摆件），80 条 Wan2.2 过场视频。
- **素材工坊（Asset Forge，1,455 件 / 293.32 MiB）**：图片 / 建模 / 音乐 / 音效 / 视频独立成库，2D / 3D 共用，可单独预览、下载原文件、复制署名；**CC BY 4.0 949 件 / CC0 506 件**；上游 12 个模型全部零附加条件（Apache-2.0 / MIT，无营收门槛、欧美可用、无输出限制）。
- **制作档案（GameSpec 143 份 + Web AppSpec 6 份）**：每个模板的提示词 / 模型 / 工具 / 代码 / 许可 / 门禁 / 未验证项全链路可追溯（2D 950 节点全 verified；3D 453 节点全 verified · missing 0 · 201 门禁 pass 181 / fail 0 / 20 unit unknown；143 份 GameSpec 含英文层 `summaryEn / titleEn / noteEn / gate nameEn·detailEn` 等，英文界面 0 中文残留）。
- **扩展性**：`EngineId` 开放、`AdapterRegistry` 可注册新适配器、视图注册表 + 模板目录驱动；后续互动 H5、教育互动、互动故事、3D 展示、轻量 PWA 应用可沿用同一底座。

## 目录结构

```text
web-game-and-app-builder/
├─ apps/workbench/            统一工作台（Vite + 原生 TS，无框架）
├─ packages/engine-adapters/  EngineAdapter 契约 + 2D / 3D / Web 适配器 + 资源路径解析
├─ engines/web/                Web 应用运行时（6 模板：番茄钟 / 单位换算 / 闪卡 / 活动页 / 白噪音 / 封面）
├─ catalog/catalog.json       149 条统一模板目录（游戏 143 + Web 应用 6）
├─ gamespec/                  143 份游戏 GameSpec（index + 2d/ + 3d/，含英文层）
├─ assetforge/                catalog.json + ATTRIBUTION.md（素材元数据与全库署名）
├─ library/2d/                2D 素材元数据（二进制由 Release assets-v1.0.0 提供）
├─ engines/2d/                2D 轻量引擎源码与文档（v0.34.0；保留原 2D 仓提交历史）
├─ engines/3d/                3D 旗舰引擎源码与文档（v1.1.0；素材二进制由 Release 提供）
├─ scripts/                   build-site / serve-site / build-release-assets / 门禁与探针
├─ tests/                     目录 / 素材库 / GameSpec 测试
├─ docs/                      总规划、核验报告、公开发布记录、探针报告
├─ .github/workflows/         GitHub Pages 部署（deploy-pages.yml）
└─ LICENSE / THIRD_PARTY_NOTICES.md / README.md
```

单仓策略：**一个公开主仓**容纳统一层、2D / 3D 源码、Markdown 文档与工作台网页源码。旧 `speai/2d-game-generator` 已改名为 `speai/web-game-and-app-builder`（旧 URL 由 GitHub 自动 301）；原 2D 历史保留在 `engines/2d/` 之前并随本次改名整体迁入子目录。**大体积二进制素材不进入 Git**：1,455 件素材与运行时预构建包放在 GitHub Release，站点由同一仓 GitHub Actions 自动构建部署。

## 在线部署架构

```text
GitHub push main
  └─ .github/workflows/deploy-pages.yml
       ├─ npm ci（根） → npx tsc -b engines/3d/packages/studio-core → npm run workbench:build → apps/workbench/dist
       ├─ 下载 Release site-runtime-v1.0.1 / specforge-site-runtime-1.0.1.zip
       │    （forge-assets/2d、forge-assets/3d、gamespec、assetforge 文件、play/）
       ├─ 叠加工作台壳 → dist-site/（CNAME = forge.specul.com）
       └─ actions/upload-pages-artifact → actions/deploy-pages
            └─ https://forge.specul.com/ （GitHub Pages + Cloudflare 代理）
```

本地复现同一份静态站点：

```powershell
npm ci
npm run workbench:build
node scripts/build-site.mjs --skip-build   # 需要本地已具备 3d studio dist 与 2d dist-pages；否则先构建引擎
npm run site:serve                          # http://127.0.0.1:5198/
```

从公开源码完整重建引擎（首次需先恢复素材二进制）：

1. 下载 Release `assets-v1.0.0` 的 `specforge-assets-1.0.0.zip`，解压覆盖到仓库根目录（恢复 `library/2d/`、`engines/3d/apps/<app>/public/` 的素材）。
2. 安装并构建 3D：`npm --prefix engines/3d ci` → `npm --prefix engines/3d run build`（packages + 20 apps + bundles + studio）。
3. 构建 2D 页面与运行时：`npm --prefix engines/2d ci` → `npm --prefix engines/2d run build:pages`。
4. 根目录：`npm ci` → `node scripts/build-site.mjs`。

## 本地开发与验证

```powershell
npm run workbench          # Vite dev：http://127.0.0.1:5180/（/forge-assets/* 中间件读本地引擎产物）
npm run workbench:build    # 构建工作台静态壳
npm run workbench:preview  # 预览构建产物
npm run smoke:workbench    # 37 项无头 Edge 端到端冒烟（本地 Vite preview）
npm run probe:workbench-ia # 42 项工作台 IA / 筛选 / URL / 双语 / 移动端探针
npm run probe:webapps      # 62 项 Web 应用交互 / 导出 / 英文 / 离线探针
npm run probe:beta         # 25 项 Beta 界面探针（英文 / 主题 / 四控件 / 法律 / 移动端）
npm run audit:en           # 70 步英文界面审计（0 中文残留，含 2D/3D/Web 制作档案）
npm run audit:bundle       # 工作台构建体积预算审计
npm run probe:live         # 线上站点复验（部署后运行）

npm run typecheck
npm run test               # 目录 / 素材库 / GameSpec 测试 + vitest
npm run catalog:check
npm run assetforge:check
npm run gamespec:check
npm run 2d-ai-assets:check
npm run 2d-bgm:check
npm run 2d-textures:check
npm run 2d-bgm-loops:check
npm run video:check
npm run probe:2d           # 2D 123 模板 × 4 档单文件 + PWA 全量导出探针
npm run qc:2d              # 图像 335 张 + BGM 51 首客观 QC
npm run site:build         # 组装 dist-site/（站点构建）
npm run site:serve         # 本地静态服务器（与 GitHub Pages 同形态）
npm run site:release       # 生成 Release 附件 zip + SHA256SUMS
```

对任意静态托管（本地 `dist-site/` 或线上）跑同一套 37 项冒烟：

```powershell
$env:SITE_URL = 'https://forge.specul.com/'
$env:SMOKE_REPORT = 'docs/probes/2027-01-01-site-smoke-live.json'
npm run smoke:workbench
```

3D 引擎另有 `vitest 847/847`、`studio-library-probe 51/51`、`studio-media-probe 46/46`、`e2e:studio 91/91`、`budget:studio 175/175`；命令见 `engines/3d/README.md` 与 `engines/3d/package.json`。2D 引擎命令见 `engines/2d/README.md`。

## 许可与署名

- **代码**：MIT（根 `LICENSE`；`engines/2d/LICENSE`、`engines/3d/LICENSE` 同为 MIT）。
- **素材**：AI 生成与 Blender 原创建模 **CC BY 4.0**（署名 `SpecForge Contributors`，注明是否改动）；纯程序化原创 **CC0 1.0**。逐件署名 / 提示词 / 上游模型 / 引用模板见 [`assetforge/catalog.json`](assetforge/catalog.json) 与 [`assetforge/ATTRIBUTION.md`](assetforge/ATTRIBUTION.md)。
- **上游模型**：Z-Image-Turbo、ACE-Step 1.5 XL Turbo、Wan2.2 I2V-A14B 等全部 Apache-2.0 / MIT 零附加条件；MiniMax H3、LTX-2.5、HunyuanVideo 1.5、FLUX dev、FLUX.2 klein 9B、Qwen-Image-2.1 omni 等附条件模型**不进入**底座、素材库或分发物。
- 第三方依赖与模型清单见 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。名称 SpecForge / 造游工坊未做商标注册检索。

## 当前状态（2027-01-01，v0.3.0-alpha.1 应用工坊预览）

- **应用工坊工作台改版已落地**（`docs/07` Phase A–E）：149 条目录（2D 123 + 3D 20 + Web 应用 6）、`engines/web` + 6 个 Web 试点应用、顶部 `游戏 / 应用` 一级切换、左侧两级筛选与能力面板、URL / localStorage 兼容迁移、英文 0 中文残留、明暗主题与 390 / 768 / 1440 响应式。
- **自动门禁全绿**：`typecheck` 通过；`npm test` 目录 18/18 + vitest 93/93；`catalog:check` 149 / `gamespec:check` 143 / `assetforge:check` 1,455；`probe:workbench-ia` **42/42**；`probe:webapps` **62/62**；`smoke:workbench` **37/37**（Vite preview 与本地静态站 `dist-site/` 各一次）；`probe:beta` **25/25**；`audit:en` **70 步 0 findings**；`audit:bundle` **PASS**（入口 268.9 KB gzip / JS 合计 302.1 KB gzip）；`audit-workbench` **0 findings**。报告与截图在 `docs/probes/`。
- **版本与发布**：`package.json` / `package-lock.json` / `engines/web` / `SITE_VERSION` 统一 `0.3.0-alpha.1`；`docs/06` 路线图、`docs/07` 详细计划与实施结果、`docs/05` §8 发布记录、本 README 与 `HANDOFF` 已同步；站点静态站构建通过（4,036 文件 / 772.29 MiB）。公开快照提交 `38105ef` 已部署线上（Actions run `53123452442` 成功），线上复验：smoke **37/37**、英文专项 **7/7**、线上 Web 应用全量探针 **62/62**。
- **历史基线**：第六轮收口与公开发布记录见 [`docs/04-全量核验报告-2026-12-31.md`](docs/04-全量核验报告-2026-12-31.md)、[`docs/05-公开发布与上线-2027-01-01.md`](docs/05-公开发布与上线-2027-01-01.md)。

### 未验证边界（如实保留）

- 无人工审美 / BGM 听审；无真机 iOS Safari / Android Chrome / PWA standalone、触屏安全区、硬件帧率与发热实测；2D / 3D / Web 应用的音频解锁、静音持久化、切后台暂停、PWA 离线只在无头 Edge 与探针做静态 / DOM 断言。
- 英文模式下 2D 引擎生成游戏内的固定标签（如“分数 / 最高”）仍为中文；3D 导出单文件不读取工作台语言存档（游戏内可手动切 EN）；中文生成提示词保留在中文 GameSpec，英文界面显示英文说明而非逐字机翻；两份中文文档路径在英文界面以英文文献引用显示。
- Web 应用目前 6 / 12 个试点（`docs/06` M2 进行中）；入口 JS 较旧版增加约 23 KB gzip（仍低于 320 KB 硬预算）；通用 ConfigPanel 与 Asset Forge `usedBy` 对 Web 模板的联动仍为后续项。
- 3D `outro` / `transition` 仅 832×384 fast 档；`intro-master` 1280×592 无音轨、未补帧 / 混音；非视频外观槽位每模板精选 1 套；每模板 `unit` 门禁仍为 `unknown`；`catalog` 版本仍标 v1.1.0。
- 旧域名 `2dgame.specul.com` 的 301 跳转策略尚未配置（新站把旧试玩画廊保留在 `forge.specul.com/play/`）。
- 中国大陆网络访问 GitHub Pages / `forge.specul.com` 的稳定性未做多区域真机拨测；Cloudflare 代理与 HTTPS 证书状态以线上响应为准。
