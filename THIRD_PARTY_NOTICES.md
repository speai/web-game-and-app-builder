# Third-Party Notices（SpecForge 总览）

本仓库是 SpecForge（造游工坊）的统一公开主仓：包含统一工作台、统一目录 / GameSpec / Asset Forge 元数据，以及 `engines/2d`、`engines/3d` 两套引擎源码。

- 代码许可以根目录 `LICENSE`（MIT）为准；两套引擎各自保留 MIT `LICENSE`。
- 运行时依赖只有 `three@0.188.0`（MIT）；其余为开发期工具（TypeScript Apache-2.0、Vite MIT、Vitest MIT 等）。完整逐包清单见 `engines/3d/THIRD_PARTY_NOTICES.md`、`engines/2d/THIRD_PARTY_NOTICES.md` 与各 `package-lock.json`。
- 素材许可：**AI 生成与 Blender 原创建模 CC BY 4.0；纯程序化原创 CC0 1.0**。1,455 件素材的逐件署名、上游模型、提示词、来源与引用模板见 `assetforge/catalog.json` 与 `assetforge/ATTRIBUTION.md`。
- 上游生成模型（Z-Image-Turbo、ACE-Step 1.5 XL Turbo、Wan2.2 I2V-A14B 等，均为 Apache-2.0 / MIT 零附加条件）不随仓库或发布包分发；逐项审计见 `engines/3d/docs/15-模型许可与素材准入.md`、`engines/3d/docs/data/model-licenses.csv`。
- 素材二进制不进入 Git 历史：完整素材库由 GitHub Release [`assets-v1.0.0`](https://github.com/speai/web-game-and-app-builder/releases/tag/assets-v1.0.0) 分发，再分发时请保留 `assetforge/ATTRIBUTION.md` 与逐件署名文本。
- 第三方链接、商标与 AI 生成披露见站点与文档说明；SpecForge / 造游工坊名称未做商标注册检索，不构成商标授权。
