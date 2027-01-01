# HANDOFF — SpecForge 下一棒必读（2027-01-01 应用工坊预览版 v0.3.0-alpha.1）

## 0. 一句话现状

SpecForge（造游工坊）以单仓公开主仓 **`speai/web-game-and-app-builder`** 上线：<https://forge.specul.com/>；旧 `speai/2d-game-generator` 已改名（GitHub 自动 301），原 2D 历史保留并整体迁入 `engines/2d/`。素材二进制与站点运行时预构建包走 GitHub Release，`main` 推送由根 `.github/workflows/deploy-pages.yml` 自动部署 GitHub Pages。

**当前站点为 Beta 测试版 `v0.3.0-alpha.1`（应用工坊预览，2027-01-01 更新）**：在 `v0.2.0-beta.1` 的 Beta 徽标 / 页脚版本号 / 顶部全屏 · 界面音效 · 明暗主题 · 中英切换 / 完整英文界面 / 页脚版权与四个法律弹窗之上，完成了 **应用工坊工作台改版（`docs/07` Phase A–E）**：
- 目录扩到 **149 条**：2D 游戏 123 + 3D 旗舰 20 + Web 应用 6（番茄钟、单位换算、闪卡记忆、活动落地页、白噪音机、封面排版器），`engines/web` v0.3.0-alpha.1 纯前端、零远程请求，可导出单文件 HTML / PWA ZIP / 静态 ZIP，Web AppSpec 双语。
- 工作台顶部一级仅 **`游戏 143` / `应用 6`**；左侧游戏 `全部游戏 / 2D / 3D 旗舰` + 题材，应用 `全部应用 + 7 family` + 能力筛选面板；单行滚动芯片、空状态、跨标签搜索 / 收藏提示；URL（`tab/runtime/family/cat/cap/q/app/lang`）与旧 `localStorage` v1 兼容迁移。
- 英文界面全量：工作台、6 个 Web 应用内、Web AppSpec、2D/3D GameSpec 英文层（`scripts/lib/gamespec-en.mjs`）、素材工坊、法律弹窗；`audit:en` **70 步 0 中文残留**。偏好仍存 `localStorage["specforge:site:v1"]`，`?lang=en|zh` 可强制语言。
- 自动门禁全绿：`npm test` 目录 18/18 + vitest 93/93；`catalog:check` 149 / `gamespec:check` 143 / `assetforge:check` 1,455；`probe:workbench-ia` **42/42**、`probe:webapps` **62/62**、`smoke:workbench` **37/37**、`probe:beta` **25/25**、`audit:en` **0 findings**、`audit:bundle` **PASS**、`audit-workbench` **0 findings**；本地静态站构建 4,036 文件 / 772.29 MiB 并通过 37/37 冒烟。报告 / 截图在 `docs/probes/`，实施结果与偏差在 `docs/07` §13。

## 1. 关键入口

- 公开主仓：<https://github.com/speai/web-game-and-app-builder>
- 线上站点：<https://forge.specul.com/>（工作台 + 素材工坊）；旧版试玩画廊：<https://forge.specul.com/play/>
- 素材 Release：`assets-v1.0.0`（`specforge-assets-1.0.0.zip` 292.84 MiB + SHA256SUMS + ATTRIBUTION.md）
- 运行时 Release：`site-runtime-v1.0.1`（`specforge-site-runtime-1.0.1.zip` 662,123,820 B，sha256 `d0678e7a8758f4c4ab65980b983e22fa01a545ecff4a45ea11ce8b9e1279b08b`，供 Actions 部署；含修正后的 3D `lane-runner` 构建）；上一版 `site-runtime-v1.0.0` 保留但不再被 workflow 引用
- 凭据：`C:\Users\chenhua\.config\gh_api_env\specul.com.env`（`GH_ACCOUNT=speai`，40 位 token；勿提交、勿打印）。本机默认 Git 凭据是 `jingnanqizi`，对 `speai` 无权限，push 需使用该 env 中 token。

## 2. 架构（单仓 + 外置素材）

- 统一层：`apps/workbench`、`packages/engine-adapters`、`engines/web`、`catalog`、`gamespec`、`assetforge`、`schemas`、`scripts`、`tests`、`docs`。
- 引擎源码：`engines/2d`（v0.34.0，123 模板）、`engines/3d`（v1.1.0 / 1.2.0-βrc 素材库，20 旗舰）、`engines/web`（v0.3.0-alpha.1，6 个应用模板 + `src/kit.ts` / `meta.ts` / 懒加载 `render.ts`，属于根仓跟踪范围）。
- 二进制素材不进 Git：`library/2d` 二进制与 `engines/3d/apps/*/public` 媒体、`docs/probes` 媒体、`docs/shots` 大矩阵、`examples/`、`assets-src` 的 blend/参考图都由 `.gitignore` 排除；下载 `assets-v1.0.0` 的 zip 解压覆盖到仓库根即可恢复素材。
- 站点部署：Actions `npm ci` → `workbench:build` → 下载 `site-runtime-v1.0.1` zip → 解压并叠加工作台壳 → `dist-site/`（`CNAME=forge.specul.com`）→ `deploy-pages`。
- 本地站点构建：`node scripts/build-site.mjs`（需要本地 3D studio dist 与 2D dist-pages；公开源码首次重建见 README）；`node scripts/serve-site.mjs` 本地静态服务器；`SITE_URL=http://127.0.0.1:5198/ npm run smoke:workbench` 对静态站点跑 37 项冒烟。

## 3. 已完成基线（2027-01-01）

- 应用工坊工作台改版 Phase A–E：149 条目录（143 游戏 + 6 Web 应用）、`engines/web` + `engineweb.ts`、顶部游戏/应用 + 左侧两级筛选 + 能力面板、URL/localStorage 兼容、2D/3D GameSpec 英文层（143 份，4,451 KB）、英文审计 70 步 0 残留、Beta 25/25、IA 42/42、Web 应用 62/62、smoke 37/37、`audit:bundle` PASS、`audit-workbench` 0 findings。
- 第六轮收口：根 `fbfab17`、3D `db8bbe2`（3D 独立仓历史；源码已快照进公开仓）；2D 0.34.0 的 48 项 dirty 在本轮仍原样保留、不提交。
- 素材：1,455 件 / 293.32 MiB（CC BY 949 / CC0 506）；游戏 GameSpec 143 份；80 条 Wan2.2 过场视频；3D Studio 7 项外观槽位全 20 模板。
- 本地静态站点 `dist-site/` 构建通过（4,036 文件 / 772.29 MiB，`site-build.json` 已含 `webApps: 6`）并 37/37 冒烟通过（`docs/probes/2027-01-01-site-smoke-local-v0.3.0-alpha.1.json`）；公开快照提交 `38105ef` 已部署线上（Actions run `53123452442` 成功），线上 smoke 37/37、英文专项 7/7、线上 Web 应用 62/62，记录见 `docs/05` §8 与 `docs/probes/2027-01-01-{live-beta,webapps-live,site-smoke-live}-v0.3.0-alpha.1.json`。

## 4. 仍未验证 / 待办

- `docs/06` M2 继续：第 7–12 个 Web 模板（候选：倒计时/纪念日、待办清单、随堂测验、作品集、分账器、配色生成器）；Asset Forge `usedBy` 与 Web 模板联动；通用 ConfigPanel 抽离。
- 入口 JS 268.9 KB gzip（比 v0.2 增加约 23 KB；`docs/07` §8 的 +3 KB 目标未达，仍低于 320 KB 硬预算，`audit:bundle` 已记录偏差）；M4 前需压到 ≤ 200 KB 或书面豁免。
- 人工审美 / BGM 听审；真机 iOS Safari / Android Chrome / PWA standalone、触屏安全区、硬件帧率与发热实测。
- 3D `outro`/`transition` 仅 fast 832×384；`intro-master` 1280×592 无音轨未补帧/未混音；非视频外观槽位每模板 1 套；每模板 `unit` 门禁 unknown；catalog 版本仍 v1.1.0。
- 旧域名 `2dgame.specul.com` 的 301 跳转策略未配置（旧试玩内容已保留在 `forge.specul.com/play/`；可在 Cloudflare 配 Redirect Rule 或建独立跳转仓）。
- 中国大陆多区域访问稳定性未拨测；商标未检索/未注册；英文法律文案已去掉中文品牌名，中文名保留在中文界面；2D 生成游戏内固定标签仍中文；GameSpec 中文 prompt 在英文界面以说明代替逐字翻译。

## 5. 用户长期口径（必须遵守）

- 本地 AI 模型第一门槛：免费商用、零附加条件（无营收门槛 / 无地域排除 / 欧美可用 / 无输出限制），在范围内取质量最高；MiniMax H3、LTX-2.5、HunyuanVideo 1.5、FLUX dev、FLUX.2 klein 9B、Qwen-Image-2.1 omni 等不进 SpecForge 底座与素材库。
- 素材独立成库、2D/3D 共用、可单独下载；对外 CC BY 4.0（纯程序化 CC0 1.0）并随附署名。
- 无人工验收时用自动探针 / 客观 QC / 拼版目检，未覆盖项如实登记。
