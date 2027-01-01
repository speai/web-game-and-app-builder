# SpecForge — Web Game & App Builder（造游工坊）

**No-code App Forge for web games and apps.** 203 个可玩 / 可用模板（2D 游戏 123 + 3D 旗舰 20 + Web 应用 60，含 **48 个奇趣实验室 Curio 应用**），选模板、调玩法 / 主题 / 素材 / 富配置、实时预览，一键导出 **HTML5 单文件 / PWA / 静态站点**；内置 **1,455 件 CC BY 4.0 / CC0 素材库**与可追溯的 **GameSpec / AppSpec 制作档案**。以应用为核心：游戏是应用的一类，音乐 / 图片 / 视频是应用素材与应用能力 / 副产物；10 个应用家族 + 12 个镇店招牌 + 应用接力 App Relay。

[![Live](https://img.shields.io/badge/live-forge.specul.com-ffb454)](https://forge.specul.com/)
[![Repo](https://img.shields.io/badge/github-speai%2Fweb--game--and--app--builder-181717)](https://github.com/speai/web-game-and-app-builder)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

- **在线使用**：<https://forge.specul.com/>（工作台 · 素材工坊）
- **旧版 2D 试玩画廊**：<https://forge.specul.com/play/>（123 个模板的单文件在线试玩）
- **素材下载**：[Release `assets-v1.0.0`](https://github.com/speai/web-game-and-app-builder/releases/tag/assets-v1.0.0)（1,455 件，293.90 MiB；2027-01-01 BGM 归一后已更新附件）
- **站点运行时包**：[Release `site-runtime-v1.0.1`](https://github.com/speai/web-game-and-app-builder/releases/tag/site-runtime-v1.0.1)（664,696,758 B / 633.90 MiB，sha256 `65db92af…3b4b`；GitHub Actions 部署时下载校验；`site-runtime-v1.0.0` 为上一版）
- **站点版本**：**Beta 测试版 `v0.7.0`（奇趣实验室：应用工坊 12 → 60）** — 品牌名旁 Beta 徽标、页脚 `Beta 测试版 · v0.7.0`；顶部提供全屏 / 界面音效开关 / 明暗主题 / 中英切换（`?lang=en|zh`）；工作台顶部一级只分 `游戏 143` / `应用 60`，应用区有 **10 个家族**（+ 全部 = 11 chip）、8 个场景入口、奇趣实验室 12 招牌货架、「摇一个」随机发现、奇想 / 巧用徽标与 15 项能力筛选；48 个新应用全部纯前端程序化原创（Canvas / SVG / DOM + WebAudio，零外部素材、零远程请求），应用间可通过 **App Relay**（`sfweb:relay` 同源临时槽，≤4 KB，schema 校验）互相接力配置；英文界面覆盖工作台、60 个 Web 应用内、GameSpec / AppSpec、素材工坊、页脚与四个法律弹窗。

> 仓库名 `web-game-and-app-builder` 由用户可搜索的日常关键词组成（web + game + app + builder）；**SpecForge / 造游工坊** 是产品品牌，域名是 **forge.specul.com**。运行时不调用在线大模型，因此仓库名不写 AI；素材确实由本地 AI 模型与 Blender 生产，逐件来源见 `assetforge/catalog.json`。

## 能做什么

- **统一工作台（`apps/workbench`）**：三栏式「模板库 → 预览舞台 → 配置 / 导出」，203 条目录（2D 123 + 3D 20 + Web 应用 60；游戏 143 / 应用 60）；顶部 `游戏 | 应用` 一级切换，左侧游戏 `全部 / 2D / 3D 旗舰` + 题材两级筛选，应用 `全部 + 10 家族` + 场景入口 + 奇趣实验室货架 + 摇一个 + 15 项能力筛选面板；单行滚动芯片、跨标签搜索 / 收藏提示、URL 状态直达（`?tab=apps&family=play&app=web:sound-garden`）与旧 `localStorage` 迁移；2D 用同源 srcdoc 单文件实时预览，3D 用 iframe 白标运行时实时预览，Web 应用用 srcdoc 实时预览并可导出单文件 / PWA / 静态 ZIP。
- **Web 应用运行时（`engines/web`，v0.7.0，60 模板）**：12 个经典应用（番茄钟、单位换算、闪卡记忆、活动落地页、白噪音机、封面排版器、倒计时与纪念日、随堂测验、电子邀请函、作品集、分账器、配色生成器）+ **48 个奇趣实验室 Curio 应用**（4 季 × 12：怪奇初醒 / 脑洞课堂 / 造物怪店 / 奇异沙盘，含 12 个镇店招牌：声音花园、纸片剧场、词海水族馆、梦境寄存处、墨滴观察室、汉字解剖台、弹珠唱片店、字在散步、怪兽裁缝铺、蚁路工坊、声波沙盘、回声洞穴）；零远程请求、纯前端、双语界面、三套主题（midnight / paper / forest）；App Kit 2.0 统一 Canvas / WebAudio / 存储 / 分享 / 9 类导出（PNG / SVG / WAV / WebM / MIDI / CSV / JSON / PDF / HTML）与文件导入；支持导出单文件 HTML、PWA 套件 ZIP、静态站点 ZIP，每份导出附 README 与 ATTRIBUTION（MIT + CC0 1.0）；Web AppSpec 6 节点 / 4 门禁（含能力声明 `capabilities`）/ 2 条未验证声明双语可查，能力声明三层门禁 **60/60 pass**（15 项能力）；构建期 60 个独立应用 chunk，最大 8.3 KiB gzip。
- **2D 轻量引擎（`engines/2d`，v0.34.0，123 模板）**：单文件 HTML / PWA 安装套件；4 档素材（rich 典藏 / standard 标准 / light 轻量 / none 极简）；L0 主视觉 123 张、L1 循环 BGM 51 首（其中 39 首 2D 无缝循环母带）、L2 装饰底纹 89 张。
- **3D 旗舰引擎（`engines/3d`，v1.1.0 / 1.2.0-βrc 素材库，20 旗舰）**：Three.js 0.188；单文件 HTML / PWA ZIP / 静态 ZIP；可玩预览与导出共用同一套白标运行时；8 个素材槽位（配乐 + 图标 / 启动屏 / 片头两档 / 片尾 / 开局转场 / 主题底纹 / 3D 摆件），80 条 Wan2.2 过场视频。
- **素材工坊（Asset Forge，1,455 件 / 294.40 MiB）**：图片 / 建模 / 音乐 / 音效 / 视频独立成库，2D / 3D 共用，可单独预览、下载原文件、复制署名；**CC BY 4.0 949 件 / CC0 506 件**；上游 12 个模型全部零附加条件（Apache-2.0 / MIT，无营收门槛、欧美可用、无输出限制）。
- **制作档案（GameSpec 143 份 + Web AppSpec 60 份）**：每个模板的提示词 / 模型 / 工具 / 代码 / 许可 / 门禁 / 未验证项全链路可追溯（2D 950 节点全 verified；3D 453 节点全 verified · missing 0 · 201 门禁 pass 181 / fail 0 / 20 unit unknown；143 份 GameSpec 含英文层 `summaryEn / titleEn / noteEn / gate nameEn·detailEn` 等；60 个 Web 应用均有 6 节点 / 4 门禁 AppSpec，含 48 个 Curio 的原创程序化声明与能力证据；英文界面 0 中文残留）。
- **扩展性**：`EngineId` 开放、`AdapterRegistry` 可注册新适配器、视图注册表 + 模板目录驱动；后续互动 H5、教育互动、互动故事、3D 展示、轻量 PWA 应用可沿用同一底座。

## 目录结构

```text
web-game-and-app-builder/
├─ apps/workbench/            统一工作台（Vite + 原生 TS，无框架）
├─ packages/engine-adapters/  EngineAdapter 契约 + 2D / 3D / Web 适配器 + 资源路径解析
├─ engines/web/                Web 应用运行时（60 模板：12 经典 + 48 奇趣实验室 Curio，App Kit 2.0）
├─ catalog/catalog.json       203 条统一模板目录（2D 123 + 3D 20 + Web 应用 60，含 10 家族 / 15 能力 / defaultEn）
├─ gamespec/                  143 份游戏 GameSpec（index + 2d/ + 3d/，含英文层）
├─ assetforge/                catalog.json + ATTRIBUTION.md（素材元数据与全库署名）
├─ library/2d/                2D 素材元数据（二进制由 Release assets-v1.0.0 提供）
├─ engines/2d/                2D 轻量引擎源码与文档（v0.34.0；保留原 2D 仓提交历史）
├─ engines/3d/                3D 旗舰引擎源码与文档（v1.1.0；素材二进制由 Release 提供）
├─ scripts/                   build-site / serve-site / build-release-assets / 门禁与探针
├─ tests/                     目录 / 素材库 / GameSpec / Web 能力声明测试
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
npm run probe:workbench-ia # 47 项工作台 IA / 10 家族 / 场景 / 货架 / 摇一个 / URL / 双语 / 移动端探针
npm run probe:webapps      # 60 个 Web 应用交互 / 导出 / 英文 / PWA 可安装 / 真实 Service Worker 离线全量探针（合并报告）
npm run probe:app-relay    # App Relay 应用接力 31 项（5 来源 6 条链，token 校验 / 配置落点 / 预览就绪）
npm run probe:curio-device # Curio AI 模拟真机 8 代表应用 × 9 视口 / 触控 / 安全区 / 节流 / PWA standalone
node scripts/probe-device-acceptance.mjs # 旧 12 应用 + 工作台 AI 模拟真机 56 项
npm run probe:2d-en        # 123 个 2D 模板英文固定标签探针（固定标签 0 违规）
npm run probe:beta         # 25 项 Beta 界面探针（英文 / 主题 / 四控件 / 法律 / 移动端）
npm run audit:en           # 181 步英文界面审计（0 中文残留，含 2D/3D/Web 制作档案）
npm run audit:web-capabilities # Web 应用能力声明 / 实现 / 探针三层门禁（60/60，15 能力）
npm run audit:bundle       # 工作台构建体积预算审计（入口 182.7 KiB gzip；60/60 应用 chunk）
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

## 当前状态（2027-01-01，v0.7.0 奇趣实验室 Beta）

- **应用工坊 12 → 60**：目录 **203 条**（2D 123 + 3D 20 + Web 应用 60）。新增 **48 个奇趣实验室 Curio 应用**（4 季 × 12：怪奇初醒 / 脑洞课堂 / 造物怪店 / 奇异沙盘；奇想 29 + 巧用 19；12 个镇店招牌、10 个家族），全部纯前端程序化原创（Canvas / SVG / DOM + WebAudio，零外部素材、零远程请求）。列表：声音花园、纸片剧场、词海水族馆、梦境寄存处、墨滴观察室、汉字解剖台、弹珠唱片店、字在散步、怪兽裁缝铺、蚁路工坊、声波沙盘、回声洞穴等，逐项见 [`docs/11-奇趣实验室与模板设计卡.md`](docs/11-奇趣实验室与模板设计卡.md)。
- **工作台 2.0 奇趣 / 发现体验**：顶部一级 `游戏 143` / `应用 60`；应用区 10 家族 + 全部、8 个场景入口、奇趣实验室 12 招牌货架、「摇一个」随机发现、奇想 / 巧用 / Curio 徽标、15 项能力筛选；架构为 60 个独立应用 chunk 懒加载（最大 8.3 KiB gzip），入口 JS **182.7 KiB gzip**（548 KiB raw；预算 ≤300 KiB，硬上限 320）；**App Relay 应用接力**（5 来源 6 条链，`sfweb:relay` 同源临时槽 ≤4 KiB、schema 校验）让一个应用的结果接力到下一个应用继续玩。
- **App Kit 2.0 / 配置与能力层**：12 种富配置字段（含 `defaultEn`）；能力字典 9 → 15（新增 `json-export / json-import / file-import / webm-export / midi-export / print`）；9 类导出（PNG / SVG / WAV / WebM / MIDI / CSV / JSON / PDF / HTML）+ 文件导入；Web AppSpec 60 份，能力声明三层门禁 **60/60 pass**；6 个虚构类应用（`nonsense-bureau`、`secret-base`、`cosmic-lost-found`、`human-manual`、`today-cinema`、`party-badge`）界面与导出物均带固定中英文免责声明「虚构内容，仅供娱乐」/ "Fictional, just for fun"，由 `tests/curio-disclaimer.test.mjs` 守护。
- **自动门禁全绿（AI 模拟真机 + AI 代理验收）**：`typecheck` 通过；`npm test` 目录 **22/22** + vitest **113/113**；`catalog:check` **203** / `gamespec:check` **143** / `audit:assets` — `assetforge:check` **1,455**；`audit:web-capabilities` **60/60**；`audit:bundle` **PASS**；`probe:curio-apps` **777/777**；`probe:webapps` 合并 **954/954**（60 应用，PWA 真实离线 60/60、reduced-motion 60/60、真实触控 60/60、0 异常 0 控制台错误）；`node scripts/probe-device-acceptance.mjs` **56/56**（AI 模拟真机验收）；`node scripts/probe-curio-device.mjs` **104/104**（8 应用 × 9 视口 / CDP 触控 / 安全区 / 4× CPU+Fast 3G 节流 / `--app` standalone）；`probe:app-relay` **31/31**；`probe:workbench-ia` **47/47**；`probe:beta` **25/25**；`smoke:workbench` **37/37**；`audit:en` **181 步 0 findings**；AI 代理目检拼版见 `docs/probes/ai-review-2027-01-01/`。2D / 3D 引擎与素材本轮未改动，沿用既有基线（Asset Forge 1,455 件 / 308,697,364 B；3D 账本 1,243 件 / 303,277,608 B；GameSpec 143 份）。
- **文档与验收**：计划 [`docs/09`](docs/09-应用工坊大幅扩容与奇趣应用设计计划-2027-01-01.md)（v2.0 奇想优先版，§15 回填）、[`docs/08`](docs/08-AI代理验收报告-2027-01-01.md) §8（v0.7.0 验收）、[`docs/10`](docs/10-Web应用模板开发手册.md)（App Kit 2.0）、[`docs/11`](docs/11-奇趣实验室与模板设计卡.md)（设计卡）。版本统一 `0.7.0`（根 / `engines/web` / 60 个 Web manifest / `SITE_VERSION`）。

### 未验证边界（v0.7.0，如实保留）

- **AI 模拟真机 / AI 代理验收，不是真人真机**：无真机与人工验收条件，本轮以 Chromium 无头多视口、CDP 触控、安全区仿真、`--app` 独立窗口、4× CPU + Fast 3G 节流模拟真机，以自动探针 + 拼版目检替代人工验收（沿用 `docs/08` 口径）。iOS Safari / Android Chrome 真机上的安装图标、standalone 启动、触屏硬件、帧率 / 发热 / 音频路由未实测；人类审美与 BGM 听审未做。
- AI 目检范围：48 个新应用 1440 桌面全量 + 12 个招牌 390 移动拼版；其余 36 个新应用 390 / 768 版面由 `probe:curio-apps` / `probe:webapps` 自动断言（无横向溢出、主控件 ≥44 px、无截断文案），未逐张人工目检。
- 工作台在 390 宽手机把逻辑 390 宽预览 iframe 等比缩放到约 344 px 设备框（`scaleX ≈ 0.883`，逻辑 336×44 主按钮显示约 297×39）；触控探针已按缩放换算坐标并断言 `elementFromPoint` 命中主按钮。
- **线上发布与复验（2027-01-01）**：根仓 `bd62105` → 公开快照 `56dfaf0`（tree `0d800ef`，父 `a48c596`）已推送 `main`，Actions run `53166136545` build + deploy 成功；线上入口 `assets/index-CEXeAIhh.js`（561,432 B，sha256 `9591d729…13ec4`，与本地 dist 字节一致）；线上 `probe:live` **8/8**（`docs/probes/2027-01-01-live-beta-v0.7.0.json`）、`smoke:workbench` **37/37**、**`probe:webapps` 954/954**（`docs/probes/2027-01-01-webapps-live-v0.7.0.json`，60 应用、0 失败、0 异常、0 控制台错误）；记录见 `docs/05` §11。

## 当前状态（2027-01-01，v0.3.0-beta.1 应用工坊）

- **应用工坊扩到 12 个 Web 应用**：目录 **155 条**（2D 123 + 3D 20 + Web 应用 12）。新增 6 个零远程纯前端应用：倒计时与纪念日 `countdown`、随堂测验 `quiz`、电子邀请函 `invitation`、作品集 `portfolio`、分账器 `split-bill`、配色生成器 `color-palette`；原有 6 个为番茄钟 / 单位换算 / 闪卡记忆 / 活动落地页 / 白噪音机 / 封面排版器。7 个应用 family 全部非空（工具 3 / 学习 2 / 活动与营销 2 / 展示 1 / 创意生活 1 / 数据 1 / 生成器 2）。
- **Web 应用能力声明门禁**：`scripts/audit-web-capabilities.mjs` 三层检查（声明层已知能力、强制 `offline`+`pwa`、双语/许可；实现层 `appShell`/无远程/本地存储/Canvas PNG/SVG/CSV/剪贴板/音频、skip-link + 唯一 h1、`@media`；探针层登记与真实断言），**12/12 pass**；`tests/web-capabilities.test.mjs` 3 项通过；Web AppSpec 升为 4 道门禁（新增 `capabilities`）。
- **2D 游戏内固定标签英文化（M3）**：不改独立仓 `engines/2d`，在根仓 `packages/engine-adapters/src/i18n-2d.ts` 维护英文固定标签词典（490 条）与 52 条动态规则，由 `engine2d.ts` 在英文模式的预览 / 单文件 / PWA ZIP 拼装前注入自包含脚本（DOM 文本、`aria-label/title/placeholder/alt`、Canvas `fillText/strokeText/measureText`，`MutationObserver` 覆盖动态内容）。`probe:2d-en` **123/123 通过、固定标签违规 0**；`probe:2d` 全量导出 **492 单文件 + 212 PWA failures=0**。各模板独有的玩法提示、物品名、题库/成语/汉字等**内容型中文不做机翻**，在报告中如实统计（初始画面 832 条文本 / 1324 条属性，详见 `docs/probes/2027-01-01-2d-en.json`）。
- **自动门禁全绿（AI 代理验收后最终复跑）**：`typecheck` 通过；`npm test` 目录 21/21 + vitest **95/95**；`catalog:check` 155 / `gamespec:check` 143 / `assetforge:check` 1,455；`probe:workbench-ia` **42/42**；`probe:webapps` **178/178**（12 应用真实交互、PWA manifest 可安装性、真实 Service Worker 离线 12/12、触控、reduced-motion）；`node scripts/probe-device-acceptance.mjs` **56/56**（AI 模拟真机验收）；`node scripts/probe-ai-proxy-review.mjs` **97/97**（BGM 声学代理验收）；`smoke:workbench` **37/37**；`probe:beta` **25/25**；`audit:en` **82 步 0 findings**；`probe:2d-en` **123/123**；`probe:2d` **492 单文件 + 212 PWA failures=0**；`qc:2d` 图像 **335** / BGM **51** fail=0 warnings=0；`audit:bundle` **PASS**（入口 **293,683 B gzip ≈ 286.8 KiB** / 1,093,396 B raw，JS 合计 357,716 B gzip ≈ 349.3 KiB，预算 320 / 384 KiB）；报告与截图在 `docs/probes/`，完整验收见 [`docs/08-AI代理验收报告-2027-01-01.md`](docs/08-AI代理验收报告-2027-01-01.md)。
- **AI 代理验收收尾（2027-01-01）**：按用户指示，Cloudflare 两项手工配置直接豁免；无真机 / 人工条件改为 **AI 模拟真机验收 56/56 + AI 代理人工验收**。修复 3 类真实缺陷：① PWA 导出缺少 `<link rel="manifest">`（`engineweb.ts` 注入 manifest / theme-color / iOS 元信息，12/12 `--app` 独立窗口 standalone 通过）；② 工作台 `viewport-fit=cover` 与安全区被媒体查询覆盖（9 视口 / 刘海底部安全区仿真通过）；③ rhythm3d 3 首 BGM 过响（-8.3~-9.4 LUFS、3D 仅 112kbps/44.1kHz）归一为约 -16 LUFS / 160kbps / 48kHz，并重建 2D 循环母带、2D 映射、Asset Forge 与 GameSpec 账本。素材总字节更新为 **308,697,364 B（294.40 MiB）**、3D **303,277,608 B（289.23 MiB）**。
- **版本与发布**：根 `package.json` / `package-lock.json` / `engines/web` / 12 个 Web manifest / `SITE_VERSION` 统一 `0.3.0-beta.1`；首页 meta/og 为 155 模板；历史快照 `bc17aed` → `bfd1a5f` → `8c476b5`（beta.1 文档记录）见 `docs/05` §9；2027-01-01 AI 代理验收收尾：根仓最终提交 **`d15f037`**，公开快照 **`e373231`**（tree `ab5133`，父 `8c476b5`）已推送 `main`，Actions run **`53145110926`** 成功；线上入口 `assets/index-CL_u6xy4.js`（1,093,396 B，与本地 dist 字节一致），线上 `probe:live` **7/7**、`smoke:workbench` **37/37**、`probe:webapps` **178/178**（12 应用 PWA manifest 可安装性 + Service Worker 离线复验），0 异常 0 控制台错误；Release 附件已更新（assets zip 308,180,648 B / 293.90 MiB；runtime zip 664,696,758 B / 633.90 MiB），详见 `docs/05` §3 / §10。
- **历史基线**：第六轮收口与公开发布记录见 [`docs/04-全量核验报告-2026-12-31.md`](docs/04-全量核验报告-2026-12-31.md)、[`docs/05-公开发布与上线-2027-01-01.md`](docs/05-公开发布与上线-2027-01-01.md)。

### 未验证边界（如实保留）

- **AI 模拟真机 / AI 代理人工验收（非真人真机）**：无真机与人工验收条件，本轮以 **AI 模拟真机验收 56/56**（Chromium 无头 9 视口、CDP 触控、刘海 / 底部安全区覆盖、4× CPU + Fast 3G 节流首屏可交互 1,939 ms、12/12 PWA `--app` 独立窗口 standalone）+ **AI 代理人工验收**（BGM 97/97 声学阈值、5 张拼版 37 卡片目检、`audit:en` 82 步 0 findings、`probe:2d-en` 123/123）替代真机与人工验收，详见 [`docs/08-AI代理验收报告-2027-01-01.md`](docs/08-AI代理验收报告-2027-01-01.md)。**不等于真机**：iOS Safari / Android Chrome 真机上的安装图标、standalone 启动、硬件帧率 / 发热 / 音频路由未实测；**不等于人类验收**：人类审美与 BGM 听审未做，AI 目检只覆盖版面 / 截断 / 空白 / 重叠 / 语言残留等可判定项。PWA Service Worker 离线在本地与线上导出包均以桌面无头 Edge 验证 12/12；2D / 3D 音频解锁、静音持久化、切后台暂停仍以无头 Edge 探针断言为准。
- 2D 英文模式：共享固定标签（工具栏、统计标签、按钮、弹窗动作、模式与计数、坐标/数字动态标签、Canvas 文字）已英文化；玩法提示、物品/食材/宝石名、题库与成语/汉字/知识问答等**内容层中文**按设计保留中文原文，不做逐字机翻（`probe:2d-en` 统计初始画面 831 条文本 / 1325 条属性；`docs/07` §14 已登记统计口径）。
- 3D 导出单文件不读取工作台语言存档（游戏内可手动切 EN）；中文生成提示词保留在中文 GameSpec，英文界面显示英文说明而非逐字机翻；两份中文文档路径在英文界面以英文文献引用显示。
- **Cloudflare 两项已由用户豁免**：旧域名 `2dgame.specul.com` 的 301 跳转、`http://forge.specul.com` → HTTPS 的 Always Use HTTPS 按用户 2027-01-01 指示直接无视、不再处理；线上现状（`http://forge.specul.com` 200、`https://2dgame.specul.com` 404，无 Cloudflare API Token / 可管理账户）只作事实留档于 `docs/probes/2027-01-01-domain-https-audit.json` 与 `docs/05` §6，不列为待办或验收缺口。入口 JS 293,683 B（约 286.8 KiB）gzip，低于 320 KiB 硬预算；`audit:bundle` 已记录相对于 ≤200 KB 长期目标的偏差。
- 3D `outro` / `transition` 仅 832×384 fast 档；`intro-master` 1280×592 无音轨、未补帧 / 混音；非视频外观槽位每模板精选 1 套；每模板 `unit` 门禁仍为 `unknown`；`catalog` 版本仍标 v1.1.0。
- 中国大陆网络访问 GitHub Pages / `forge.specul.com` 的稳定性未做多区域真机拨测；商标未检索 / 未注册。
