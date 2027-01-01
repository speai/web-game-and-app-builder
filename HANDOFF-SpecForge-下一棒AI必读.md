# HANDOFF — SpecForge 下一棒必读（2027-01-01 公开发布版）

## 0. 一句话现状

SpecForge（造游工坊）已以单仓公开主仓 **`speai/web-game-and-app-builder`** 上线：<https://forge.specul.com/>；旧 `speai/2d-game-generator` 已改名（GitHub 自动 301），原 2D 历史保留并整体迁入 `engines/2d/`。素材二进制与站点运行时预构建包走 GitHub Release，`main` 推送由根 `.github/workflows/deploy-pages.yml` 自动部署 GitHub Pages。

**当前站点为 Beta 测试版 `v0.2.0-beta.1`**（2027-01-01 更新）：品牌旁 Beta 徽标、页脚版本号、顶部全屏 / 界面音效 / 明暗主题 / 中英切换四控件、完整英文界面（工作台、3D 分类与 GameSpec 外壳、Asset Forge 列表与详情、页脚与法律弹窗）、页脚版权与四个法律弹窗（使用条款 / 隐私 / 免责声明 / 版权与许可）。偏好存 `localStorage["specforge:site:v1"]`，`?lang=en|zh` 可强制语言。英文模式下 3D 预览通过 `g3d:*` 选项存档自动切为英文游戏界面；2D 引擎官方只支持基础双语导出（模板名/选项/`htmlLang`），游戏内固定标签仍为中文。源码：`apps/workbench/src/site-i18n.ts`、`i18n-catalog-extra.ts`、`main.ts`、`style.css`、`index.html`、`packages/engine-adapters/src/{types,engine2d}.ts`；3D `lane-runner` 修复了中英文副标题写反的一行（`engines/3d` 独立仓库）。验收：默认中文 `npm run smoke:workbench` 37/37；Beta 专项无头探针 25/25（报告 `docs/probes/2027-01-01-beta-ui-probe.json`）。已上线：远端 main `90f45a79bf9e266edbc01d2143229f7e6cf34260`（workflow 已切 `site-runtime-v1.0.1`，Actions run `53081064381` 成功，线上冒烟 37/37，线上 `?lang=en` 的 3D 预览全英文）。

## 1. 关键入口

- 公开主仓：<https://github.com/speai/web-game-and-app-builder>
- 线上站点：<https://forge.specul.com/>（工作台 + 素材工坊）；旧版试玩画廊：<https://forge.specul.com/play/>
- 素材 Release：`assets-v1.0.0`（`specforge-assets-1.0.0.zip` 292.84 MiB + SHA256SUMS + ATTRIBUTION.md）
- 运行时 Release：`site-runtime-v1.0.1`（`specforge-site-runtime-1.0.1.zip` 662,123,820 B，sha256 `d0678e7a8758f4c4ab65980b983e22fa01a545ecff4a45ea11ce8b9e1279b08b`，供 Actions 部署；含修正后的 3D `lane-runner` 构建）；上一版 `site-runtime-v1.0.0` 保留但不再被 workflow 引用
- 凭据：`C:\Users\chenhua\.config\gh_api_env\specul.com.env`（`GH_ACCOUNT=speai`，40 位 token；勿提交、勿打印）。本机默认 Git 凭据是 `jingnanqizi`，对 `speai` 无权限，push 需使用该 env 中 token。

## 2. 架构（单仓 + 外置素材）

- 统一层：`apps/workbench`、`packages/engine-adapters`、`catalog`、`gamespec`、`assetforge`、`schemas`、`scripts`、`tests`、`docs`。
- 引擎源码：`engines/2d`（v0.34.0，123 模板）、`engines/3d`（v1.1.0 / 1.2.0-βrc 素材库，20 旗舰）。
- 二进制素材不进 Git：`library/2d` 二进制与 `engines/3d/apps/*/public` 媒体、`docs/probes` 媒体、`docs/shots` 大矩阵、`examples/`、`assets-src` 的 blend/参考图都由 `.gitignore` 排除；下载 `assets-v1.0.0` 的 zip 解压覆盖到仓库根即可恢复素材。
- 站点部署：Actions `npm ci` → `workbench:build` → 下载 `site-runtime-v1.0.1` zip → 解压并叠加工作台壳 → `dist-site/`（`CNAME=forge.specul.com`）→ `deploy-pages`。
- 本地站点构建：`node scripts/build-site.mjs`（需要本地 3D studio dist 与 2D dist-pages；公开源码首次重建见 README）；`node scripts/serve-site.mjs` 本地静态服务器；`SITE_URL=http://127.0.0.1:5198/ npm run smoke:workbench` 对静态站点跑 37 项冒烟。

## 3. 已完成基线（2027-01-01）

- 第六轮收口：根 `fbfab17`、3D `db8bbe2`（3D 仓历史未进公开仓的单仓 commit，但源码已快照进公开仓）；2D 0.34.0 的 48 项改动随公开仓提交。
- 素材：1,455 件 / 293.32 MiB（CC BY 949 / CC0 506）；GameSpec 143 份；80 条 Wan2.2 过场视频；3D Studio 7 项外观槽位全 20 模板。
- 本地静态站点 `dist-site/` 37/37 冒烟通过（`docs/probes/2027-01-01-site-smoke-local.json`）；线上复验记录见 `docs/05-公开发布与上线-2027-01-01.md` 与 `docs/probes/2027-01-01-site-smoke-live.json`。

## 4. 仍未验证 / 待办

- 人工审美 / BGM 听审；真机 iOS Safari / Android Chrome / PWA standalone、触屏安全区、硬件帧率与发热实测。
- 3D `outro`/`transition` 仅 fast 832×384；`intro-master` 1280×592 无音轨未补帧/未混音；非视频外观槽位每模板 1 套；每模板 `unit` 门禁 unknown；catalog 版本仍 v1.1.0。
- 旧域名 `2dgame.specul.com` 的 301 跳转策略未配置（旧试玩内容已保留在 `forge.specul.com/play/`；可在 Cloudflare 配 Redirect Rule 或建独立跳转仓）。
- 中国大陆多区域访问稳定性未拨测；商标未检索/未注册。

## 5. 用户长期口径（必须遵守）

- 本地 AI 模型第一门槛：免费商用、零附加条件（无营收门槛 / 无地域排除 / 欧美可用 / 无输出限制），在范围内取质量最高；MiniMax H3、LTX-2.5、HunyuanVideo 1.5、FLUX dev、FLUX.2 klein 9B、Qwen-Image-2.1 omni 等不进 SpecForge 底座与素材库。
- 素材独立成库、2D/3D 共用、可单独下载；对外 CC BY 4.0（纯程序化 CC0 1.0）并随附署名。
- 无人工验收时用自动探针 / 客观 QC / 拼版目检，未覆盖项如实登记。
