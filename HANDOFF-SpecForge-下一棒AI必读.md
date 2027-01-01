# HANDOFF — SpecForge 下一棒必读（2027-01-01 应用工坊 Beta v0.3.0-beta.1）

## 0. 一句话现状

SpecForge（造游工坊）以单仓公开主仓 **`speai/web-game-and-app-builder`** 上线：<https://forge.specul.com/>；旧 `speai/2d-game-generator` 已改名（GitHub 自动 301），原 2D 历史保留并整体迁入 `engines/2d/`。素材二进制与站点运行时预构建包走 GitHub Release，`main` 推送由根 `.github/workflows/deploy-pages.yml` 自动部署 GitHub Pages。

**当前版本为 Beta 测试版 `v0.3.0-beta.1`（应用工坊扩容 + 2D 英文固定标签，2027-01-01 更新）**：
- 目录 **155 条**：2D 游戏 123 + 3D 旗舰 20 + **Web 应用 12**（原 6：番茄钟、单位换算、闪卡记忆、活动落地页、白噪音机、封面排版器；新增 6：倒计时与纪念日、随堂测验、电子邀请函、作品集、分账器、配色生成器）。`engines/web` 纯前端零远程，可导出单文件 HTML / PWA ZIP / 静态 ZIP，Web AppSpec 双语，每个应用 manifest 声明能力并由三层门禁验证（**12/12 pass**）。
- 工作台顶部一级 **`游戏 143` / `应用 12`**；左侧游戏 `全部游戏 / 2D / 3D 旗舰` + 题材，应用 `全部应用 + 7 family` + 能力筛选；URL（`tab/runtime/family/cat/cap/q/app/lang`）与旧 `localStorage` v1 兼容；英文界面 **82 步审计 0 中文残留**（`?lang=en|zh` 强制语言）。
- **2D 固定标签英文（M3）**：根仓 `packages/engine-adapters/src/i18n-2d.ts`（490 条词典 + 52 条动态规则）由 `engine2d.ts` 在英文预览 / 单文件 / PWA 拼装前注入；DOM 文本与属性、Canvas 文字、MutationObserver 全覆盖；`probe:2d-en` **123/123 通过、固定标签违规 0**，`probe:2d` 全量 **492 单文件 + 212 PWA failures=0**。玩法提示、物品名、题库/成语/汉字等内容型中文不做机翻（初始画面残留 832 文本 / 1324 属性，报告已如实统计）。
- 自动门禁全绿：`npm test` 目录 **21/21** + vitest **95/95**；`catalog:check` 155 / `gamespec:check` 143 / `assetforge:check` 1,455；`probe:workbench-ia` **42/42**、`probe:webapps` **142/142**（含 12 个 Web 应用 PWA 真实 Service Worker 离线复验）、`smoke:workbench` **37/37**、`probe:beta` **25/25**、`audit:en` **82 步 0 findings**、`probe:2d-en` **123/123**、`audit:bundle` **PASS**（入口 **286.6 KB gzip** / JS 合计 **349.1 KB gzip**，预算 320 / 384）；报告 / 截图在 `docs/probes/`，详细交付与偏差见 `docs/07` §14。

## 1. 关键入口

- 公开主仓：<https://github.com/speai/web-game-and-app-builder>
- 线上站点：<https://forge.specul.com/>（工作台 + 素材工坊）；旧版试玩画廊：<https://forge.specul.com/play/>
- 素材 Release：`assets-v1.0.0`（`specforge-assets-1.0.0.zip` 292.84 MiB + SHA256SUMS + ATTRIBUTION.md）
- 运行时 Release：`site-runtime-v1.0.1`（`specforge-site-runtime-1.0.1.zip` 662,123,820 B，sha256 `d0678e7a8758f4c4ab65980b983e22fa01a545ecff4a45ea11ce8b9e1279b08b`，供 Actions 部署；含修正后的 3D `lane-runner` 构建）；上一版 `site-runtime-v1.0.0` 保留但不再被 workflow 引用
- 凭据：`C:\Users\chenhua\.config\gh_api_env\specul.com.env`（`GH_ACCOUNT=speai`，40 位 token；勿提交、勿打印）。本机默认 Git 凭据是 `jingnanqizi`，对 `speai` 无权限，push 需使用该 env 中 token。**无 Cloudflare API Token**，旧域名 301 与 Always Use HTTPS 需在 Cloudflare 控制台手工配置。

## 2. 架构（单仓 + 外置素材）

- 统一层：`apps/workbench`、`packages/engine-adapters`（含 `i18n-2d.ts` 英文固定标签层）、`engines/web`、`catalog`、`gamespec`、`assetforge`、`schemas`、`scripts`、`tests`、`docs`。
- 引擎源码：`engines/2d`（v0.34.0，123 模板，独立仓 48 项 dirty 原样保留不提交）、`engines/3d`（v1.1.0 / 1.2.0-βrc 素材库，20 旗舰，独立仓未动）、`engines/web`（v0.3.0-beta.1，12 个应用模板 + `src/kit.ts` / `meta.ts` / 懒加载 `render.ts`，属于根仓跟踪范围）。
- 二进制素材不进 Git：`library/2d` 二进制与 `engines/3d/apps/*/public` 媒体、`docs/probes` 媒体、`docs/shots` 大矩阵、`examples/`、`assets-src` 的 blend/参考图都由 `.gitignore` 排除；下载 `assets-v1.0.0` 的 zip 解压覆盖到仓库根即可恢复素材。
- 站点部署：Actions `npm ci` → `workbench:build` → 下载 `site-runtime-v1.0.1` zip → 解压并叠加工作台壳 → `dist-site/`（`CNAME=forge.specul.com`）→ `deploy-pages`。
- 本地站点构建：`node scripts/build-site.mjs`（需要本地 3D studio dist 与 2D dist-pages；公开源码首次重建见 README）；`node scripts/serve-site.mjs` 本地静态服务器；`SITE_URL=http://127.0.0.1:5198/ npm run smoke:workbench` 对静态站点跑 37 项冒烟。

## 3. 已完成基线（2027-01-01）

- **M2 应用扩容**：新增 6 个 Web 模板与 6 个 manifest（version 0.3.0-beta.1），catalog 155 条（123 / 20 / 12）；family 7 类全部非空；能力声明门禁 `audit:web-capabilities` 12/12 + `tests/web-capabilities.test.mjs` 3 项；`probe-webapps` 142/142（含 PWA 真实离线 12/12）；Web AppSpec 4 门禁（含 `capabilities`）。版本统一 `0.3.0-beta.1`。
- **M3 2D 固定标签英文**：`packages/engine-adapters/src/i18n-2d.ts`（490 词典 + 52 动态规则 + DOM/属性/Canvas 翻译层）；`engine2d.ts` 三类产出（preview / single / PWA）均接入；`scripts/probe-2d-en.mjs` 正式门禁 123/123；`engine2d.test.ts` 增 2 条英文翻译层用例。
- **M2 旧探针/测试同步**：`smoke-workbench` 37、`probe-workbench-ia` 42、`probe-beta-ui` 25、`audit-en` 82 步、`probe-live-beta`、`probe-webapps` 142（含 12 个 PWA 真实离线用例）及 `catalog-filter.test.ts` 58 均更新到 155/12。
- 第六轮收口：根 `fbfab17`、3D `db8bbe2`（3D 独立仓历史；源码已快照进公开仓）；2D 0.34.0 的 48 项 dirty 在本轮仍原样保留、不提交。
- 素材：1,455 件 / 293.32 MiB（CC BY 949 / CC0 506）；游戏 GameSpec 143 份；80 条 Wan2.2 过场视频；3D Studio 7 项外观槽位全 20 模板。
- 历史发布：公开快照 `38105ef`（v0.3.0-alpha.1）已部署线上（Actions run `53123452442` 成功），线上 smoke 37/37、英文专项 7/7、线上 Web 应用 62/62，记录见 `docs/05` §8。本轮 `v0.3.0-beta.1`：代码快照 **`bc17aed4cfca96c2edf96b104e2db7b7a5e5b494`**（父 `f850771`）已推送 `main`，Actions run **`53131110048`** 成功；文档/探针补充快照 **`bfd1a5f8450ec72a3daa71af5f70bd41edfeba83`**（父 `bc17aed`，tree `14950f943977ac06367282fbe66655c404c53cb8`）已推送，Actions run **`53134450521`** 成功。线上 `index--v6A3wGF.js` 与本地 dist 字节一致，线上 `probe:live` **7/7**、`smoke:workbench` **37/37**、`probe:webapps` **142/142**（含从线上导出 PWA 的真实 Service Worker 离线复验 12/12），记录见 `docs/05` §9。

## 4. 仍未验证 / 待办

- **M4 收尾（需人工 / 外部控制台）**：① Cloudflare Dashboard → `specul.com` 站点 → Rules → Redirect Rules 新增 `2dgame.specul.com` → 301 到 `https://forge.specul.com/`（保留路径按需）；② SSL/TLS → Edge Certificates → 开启 **Always Use HTTPS**（并确认 Automatic HTTPS Rewrites 开启），让 `http://forge.specul.com` 返回 301 → HTTPS；本机无 Cloudflare API Token，无法自动操作，现状证据见 `docs/probes/2027-01-01-domain-https-audit.json`。2027-01-01 复测：桌面 Chrome 可登录的 Cloudflare 账户没有 `specul.com`；登录页保存的 GitHub SSO 配置（`charles@specul.com`）所需 GitHub 账号被要求先更新密码，未修改密码、未提交登录表单。需有 `specul.com` 管理权限的账号人工完成。可选：GitHub Pages 源站启用 Enforce HTTPS（需先通过 GitHub API 检查证书状态）。
- 人工审美 / BGM 听审；真机 iOS Safari / Android Chrome / PWA standalone、触屏安全区、硬件帧率与发热实测。Web 应用 PWA 已在无头 Edge 做真实 Service Worker 离线复验（12/12，本地与线上导出包均通过），但独立 PWA 安装图标 / standalone 启动 / 真机离线仍未实测。
- 2D 英文模式仅固定标签英文化；玩法提示、物品/食材/宝石名、题库、成语/汉字/知识问答等内容层中文保留中文（不做机翻），若后续需要全英文内容，可逐模板补内容词典。
- 入口 JS 286.6 KB gzip（较旧版约 +40 KB，仍低于 320 KB 硬预算；`docs/07` §8 的 +3 KB 目标未达，`audit:bundle` 已记录偏差）；通用 ConfigPanel 与 Asset Forge `usedBy` 对 Web 模板的联动仍为后续项。
- 3D `outro`/`transition` 仅 fast 832×384；`intro-master` 1280×592 无音轨未补帧/未混音；非视频外观槽位每模板 1 套；每模板 `unit` 门禁 unknown；catalog 版本仍 v1.1.0。
- 中国大陆多区域访问稳定性未拨测；商标未检索/未注册；英文法律文案已去掉中文品牌名，中文名保留在中文界面；2D/3D GameSpec 中文 prompt 在英文界面以说明代替逐字翻译。

## 5. 用户长期口径（必须遵守）

- 本地 AI 模型第一门槛：免费商用、零附加条件（无营收门槛 / 无地域排除 / 欧美可用 / 无输出限制），在范围内取质量最高；MiniMax H3、LTX-2.5、HunyuanVideo 1.5、FLUX dev、FLUX.2 klein 9B、Qwen-Image-2.1 omni 等不进 SpecForge 底座与素材库。
- 素材独立成库、2D/3D 共用、可单独下载；对外 CC BY 4.0（纯程序化 CC0 1.0）并随附署名。
- 无人工验收时用自动探针 / 客观 QC / 拼版目检，未覆盖项如实登记。
