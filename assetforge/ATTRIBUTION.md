# SpecForge 素材工坊 · 对外署名清单（Asset Forge Attribution）

> 本文件由 `scripts/build-assetforge.mjs` 从 `engines/3d/docs/assets-ledger.csv`、`library/2d/ledger.csv` 与 `assetforge/catalog.json` 自动生成，请勿手改。
> 生成时间：2026-12-31T17:46:10.842Z
> 素材总数：1,455 件 · CC BY 4.0 949 件 / CC0 1.0 506 件 · 合计 293.32 MB · 来源：3D 引擎素材账本（20 个模板）+ 2D 主视觉库 library/2d（212 张），2D / 3D 共用同一素材库

## 怎么署名

- **CC BY 4.0（AI 生成 + Blender 原创建模）**：对外分发、改编或商用时可免费使用，但必须保留署名：作者 `SpecForge Contributors`、许可名称与链接 `CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）`、素材名与来源 `SpecForge 素材工坊（素材 id）`，并注明是否改动（未改动可原样复制下面每条署名文本）。
- **CC0 1.0（纯程序化原创：Python / numpy / ffmpeg 合成）**：无需署名，可任意商用与改编；下面仍列出自愿署名文本。
- 每件素材的 `attribution` 字段（见 `assetforge/catalog.json`）即标准署名文本；工作台「素材工坊」里可单件复制 / 下载 `.txt`。
- 上游模型全部为零附加条件许可（Apache-2.0 / MIT）：免费商用、无营收门槛、无地域排除（欧美可用）、无输出限制；被排除的模型不产出任何素材。

## 上游模型许可

| 模型 | 角色 | 许可 | 商用 | 输出条款 | 产出素材数 | 来源 |
| --- | --- | --- | --- | --- | ---: | --- |
| Z-Image-Turbo int8 | diffusion | Apache-2.0 | allowed | no-restrictions | 465 | https://huggingface.co/Tongyi-MAI/Z-Image-Turbo |
| Qwen3-4B | text_encoder | Apache-2.0 | allowed | no-restrictions | 465 | https://huggingface.co/Qwen/Qwen3-4B |
| FLUX.1 schnell VAE / Z-Image VAE | vae | Apache-2.0 | allowed | no-restrictions | 465 | https://huggingface.co/black-forest-labs/FLUX.1-schnell |
| ACE-Step 1.5 XL Turbo | diffusion | MIT | allowed | no-restrictions | 55 | https://github.com/ace-step/ACE-Step-1.5 |
| ACE-Step 1.5 Oobleck VAE | vae | MIT | allowed | no-restrictions | 55 | https://github.com/ace-step/ACE-Step-1.5 |
| Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder) | text_encoder | Apache-2.0 | allowed | no-restrictions | 55 | https://huggingface.co/Qwen/Qwen3-Embedding-0.6B |
| Qwen3-4B (ACE-Step 1.5 XL text encoder) | text_encoder | Apache-2.0 | allowed | no-restrictions | 55 | https://huggingface.co/Qwen/Qwen3-4B |
| Wan2.2 I2V-A14B high-noise nvfp4 | diffusion | Apache-2.0 | allowed | no-restrictions | 80 | https://github.com/Wan-Video/Wan2.2 |
| Wan2.2 I2V-A14B low-noise nvfp4 | diffusion | Apache-2.0 | allowed | no-restrictions | 80 | https://github.com/Wan-Video/Wan2.2 |
| UMT5-XXL fp8 scaled (Wan text encoder) | text_encoder | Apache-2.0 | allowed | no-restrictions | 80 | https://github.com/Wan-Video/Wan2.2 |
| Wan2.1 VAE (used by Wan2.2 14B I2V/T2V) | vae | Apache-2.0 | allowed | no-restrictions | 80 | https://github.com/Wan-Video/Wan2.2 |
| CLIP ViT-H/14 vision encoder (Wan I2V) | clip_vision | Apache-2.0 | allowed | no-restrictions | 80 | https://huggingface.co/Comfy-Org/Wan_2.1_ComfyUI_Repackaged |

## 已排除模型（零附加条件不达标，不产出任何对外素材）

| 模型 | 许可 | 结论 | 原因 |
| --- | --- | --- | --- |
| Qwen-Image-2.1 Omni | Qwen Research License | rejected | Research or evaluation only; commercial use needs a separate license from Qwen |
| FLUX.1 dev fp8 | FLUX.1 [dev] Non-Commercial License | rejected | Weights are non-commercial; requires a commercial FLUX license |
| FLUX.2 klein 9B | FLUX Non-Commercial License | rejected | 9B variant is FLUX Non-Commercial License (only 4B is Apache-2.0) |
| MOSS Image SFT int8 | unverified | rejected | No official commercial license verified; default deny until audited |
| MOSS Image SFT nvfp4 | unverified | rejected | No official commercial license verified; default deny until audited |

## 素材署名逐条清单

### 2D · 数字合并（2048）— 2 件 · 0.02 MB

- `2d:2048:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:2048:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:2048:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:2048:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 数字连并（2248）— 2 件 · 0.01 MB

- `2d:2248:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:2248:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:2248:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:2248:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 3D · 车道疾跑（lane-runner）— 48 件 · 10.62 MB

- `3d:lane-runner:tex-neon-sign-a` — CC BY 4.0 — 「tex-neon-sign-a」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:tex-neon-sign-a）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:lane-runner:tex-neon-sign-b` — CC BY 4.0 — 「tex-neon-sign-b」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:tex-neon-sign-b）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:lane-runner:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:lane-runner:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:lane-runner:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:lane-runner:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:lane-runner:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:lane-runner:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:lane-runner:char-runner` — CC BY 4.0 — 「char-runner」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:char-runner）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:lane-runner:env-canyon` — CC BY 4.0 — 「env-canyon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:env-canyon）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:lane-runner:env-city` — CC BY 4.0 — 「env-city」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:env-city）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:lane-runner:env-snow` — CC BY 4.0 — 「env-snow」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:env-snow）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:lane-runner:obstacle-beam` — CC BY 4.0 — 「obstacle-beam」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:obstacle-beam）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:lane-runner:obstacle-block` — CC BY 4.0 — 「obstacle-block」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:obstacle-block）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:lane-runner:obstacle-hurdle` — CC BY 4.0 — 「obstacle-hurdle」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:obstacle-hurdle）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:lane-runner:pickup-coin` — CC BY 4.0 — 「pickup-coin」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:pickup-coin）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:lane-runner:pickup-magnet` — CC BY 4.0 — 「pickup-magnet」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:pickup-magnet）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:lane-runner:pickup-shield` — CC BY 4.0 — 「pickup-shield」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:pickup-shield）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:lane-runner:sfx-game.coin` — CC0 1.0 — 「sfx-game.coin」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-game.coin）· 未改动
- `3d:lane-runner:sfx-game.combo` — CC0 1.0 — 「sfx-game.combo」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-game.combo）· 未改动
- `3d:lane-runner:sfx-game.combo-break` — CC0 1.0 — 「sfx-game.combo-break」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-game.combo-break）· 未改动
- `3d:lane-runner:sfx-game.dash` — CC0 1.0 — 「sfx-game.dash」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-game.dash）· 未改动
- `3d:lane-runner:sfx-game.hit` — CC0 1.0 — 「sfx-game.hit」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-game.hit）· 未改动
- `3d:lane-runner:sfx-game.jump` — CC0 1.0 — 「sfx-game.jump」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-game.jump）· 未改动
- `3d:lane-runner:sfx-game.land` — CC0 1.0 — 「sfx-game.land」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-game.land）· 未改动
- `3d:lane-runner:sfx-game.powerdown` — CC0 1.0 — 「sfx-game.powerdown」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-game.powerdown）· 未改动
- `3d:lane-runner:sfx-game.powerup` — CC0 1.0 — 「sfx-game.powerup」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-game.powerup）· 未改动
- `3d:lane-runner:sfx-game.score` — CC0 1.0 — 「sfx-game.score」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-game.score）· 未改动
- `3d:lane-runner:sfx-game.shield` — CC0 1.0 — 「sfx-game.shield」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-game.shield）· 未改动
- `3d:lane-runner:sfx-game.slide` — CC0 1.0 — 「sfx-game.slide」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-game.slide）· 未改动
- `3d:lane-runner:sfx-obj.magnet` — CC0 1.0 — 「sfx-obj.magnet」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-obj.magnet）· 未改动
- `3d:lane-runner:sfx-obj.metal-hit` — CC0 1.0 — 「sfx-obj.metal-hit」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-obj.metal-hit）· 未改动
- `3d:lane-runner:sfx-sport.whistle` — CC0 1.0 — 「sfx-sport.whistle」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-sport.whistle）· 未改动
- `3d:lane-runner:sfx-ui.cancel` — CC0 1.0 — 「sfx-ui.cancel」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-ui.cancel）· 未改动
- `3d:lane-runner:sfx-ui.confirm` — CC0 1.0 — 「sfx-ui.confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-ui.confirm）· 未改动
- `3d:lane-runner:sfx-ui.countdown` — CC0 1.0 — 「sfx-ui.countdown」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-ui.countdown）· 未改动
- `3d:lane-runner:sfx-ui.error` — CC0 1.0 — 「sfx-ui.error」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-ui.error）· 未改动
- `3d:lane-runner:sfx-ui.go` — CC0 1.0 — 「sfx-ui.go」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-ui.go）· 未改动
- `3d:lane-runner:sfx-ui.lose` — CC0 1.0 — 「sfx-ui.lose」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-ui.lose）· 未改动
- `3d:lane-runner:sfx-ui.tap` — CC0 1.0 — 「sfx-ui.tap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-ui.tap）· 未改动
- `3d:lane-runner:sfx-ui.toggle` — CC0 1.0 — 「sfx-ui.toggle」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-ui.toggle）· 未改动
- `3d:lane-runner:sfx-ui.win` — CC0 1.0 — 「sfx-ui.win」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:sfx-ui.win）· 未改动
- `3d:lane-runner:bgm-canyon-pulse` — CC BY 4.0 — 「bgm-canyon-pulse」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:bgm-canyon-pulse）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:lane-runner:bgm-neon-drive` — CC BY 4.0 — 「bgm-neon-drive」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:bgm-neon-drive）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:lane-runner:intro` — CC BY 4.0 — 「车道疾跑 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:lane-runner:intro-master` — CC BY 4.0 — 「车道疾跑 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:lane-runner:outro` — CC BY 4.0 — 「车道疾跑 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:lane-runner:transition` — CC BY 4.0 — 「车道疾跑 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:lane-runner:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 倾斜迷宫（tilt-maze）— 49 件 · 11.31 MB

- `3d:tilt-maze:tex-celestial-marble` — CC BY 4.0 — 「tex-celestial-marble」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:tex-celestial-marble）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:tilt-maze:tex-celestial-marble-normal` — CC0 1.0 — 「tex-celestial-marble-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:tex-celestial-marble-normal）· 未改动
- `3d:tilt-maze:tex-garden-stone` — CC BY 4.0 — 「tex-garden-stone」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:tex-garden-stone）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:tilt-maze:tex-garden-stone-normal` — CC0 1.0 — 「tex-garden-stone-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:tex-garden-stone-normal）· 未改动
- `3d:tilt-maze:tex-machine-brass` — CC BY 4.0 — 「tex-machine-brass」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:tex-machine-brass）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:tilt-maze:tex-machine-brass-normal` — CC0 1.0 — 「tex-machine-brass-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:tex-machine-brass-normal）· 未改动
- `3d:tilt-maze:tex-machine-floor` — CC0 1.0 — 「tex-machine-floor」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:tex-machine-floor）· 未改动
- `3d:tilt-maze:tex-machine-floor-normal` — CC0 1.0 — 「tex-machine-floor-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:tex-machine-floor-normal）· 未改动
- `3d:tilt-maze:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:tilt-maze:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:tilt-maze:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:tilt-maze:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:tilt-maze:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:tilt-maze:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:tilt-maze:ball` — CC BY 4.0 — 「ball」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:ball）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:tilt-maze:env-celestial` — CC BY 4.0 — 「env-celestial」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:env-celestial）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:tilt-maze:env-garden` — CC BY 4.0 — 「env-garden」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:env-garden）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:tilt-maze:env-machine` — CC BY 4.0 — 「env-machine」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:env-machine）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:tilt-maze:mover` — CC BY 4.0 — 「mover」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:mover）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:tilt-maze:star` — CC BY 4.0 — 「star」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:star）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:tilt-maze:tile-conveyor` — CC BY 4.0 — 「tile-conveyor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:tile-conveyor）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:tilt-maze:tile-flipper` — CC BY 4.0 — 「tile-flipper」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:tile-flipper）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:tilt-maze:tile-floor` — CC BY 4.0 — 「tile-floor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:tile-floor）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:tilt-maze:tile-goal` — CC BY 4.0 — 「tile-goal」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:tile-goal）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:tilt-maze:tile-pit` — CC BY 4.0 — 「tile-pit」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:tile-pit）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:tilt-maze:tile-wall` — CC BY 4.0 — 「tile-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:tile-wall）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:tilt-maze:sfx-game.bounce` — CC0 1.0 — 「sfx-game.bounce」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-game.bounce）· 未改动
- `3d:tilt-maze:sfx-game.fall` — CC0 1.0 — 「sfx-game.fall」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-game.fall）· 未改动
- `3d:tilt-maze:sfx-game.flipper` — CC0 1.0 — 「sfx-game.flipper」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-game.flipper）· 未改动
- `3d:tilt-maze:sfx-game.goal` — CC0 1.0 — 「sfx-game.goal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-game.goal）· 未改动
- `3d:tilt-maze:sfx-game.level-clear` — CC0 1.0 — 「sfx-game.level-clear」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-game.level-clear）· 未改动
- `3d:tilt-maze:sfx-game.mover-hit` — CC0 1.0 — 「sfx-game.mover-hit」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-game.mover-hit）· 未改动
- `3d:tilt-maze:sfx-game.star` — CC0 1.0 — 「sfx-game.star」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-game.star）· 未改动
- `3d:tilt-maze:sfx-game.timeup` — CC0 1.0 — 「sfx-game.timeup」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-game.timeup）· 未改动
- `3d:tilt-maze:sfx-ui.cancel` — CC0 1.0 — 「sfx-ui.cancel」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-ui.cancel）· 未改动
- `3d:tilt-maze:sfx-ui.confirm` — CC0 1.0 — 「sfx-ui.confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-ui.confirm）· 未改动
- `3d:tilt-maze:sfx-ui.countdown` — CC0 1.0 — 「sfx-ui.countdown」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-ui.countdown）· 未改动
- `3d:tilt-maze:sfx-ui.error` — CC0 1.0 — 「sfx-ui.error」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-ui.error）· 未改动
- `3d:tilt-maze:sfx-ui.go` — CC0 1.0 — 「sfx-ui.go」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-ui.go）· 未改动
- `3d:tilt-maze:sfx-ui.lose` — CC0 1.0 — 「sfx-ui.lose」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-ui.lose）· 未改动
- `3d:tilt-maze:sfx-ui.tap` — CC0 1.0 — 「sfx-ui.tap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-ui.tap）· 未改动
- `3d:tilt-maze:sfx-ui.toggle` — CC0 1.0 — 「sfx-ui.toggle」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-ui.toggle）· 未改动
- `3d:tilt-maze:sfx-ui.win` — CC0 1.0 — 「sfx-ui.win」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:sfx-ui.win）· 未改动
- `3d:tilt-maze:bgm-cosmic-drift` — CC BY 4.0 — 「bgm-cosmic-drift」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:bgm-cosmic-drift）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:tilt-maze:bgm-garden-waltz` — CC BY 4.0 — 「bgm-garden-waltz」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:bgm-garden-waltz）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:tilt-maze:intro` — CC BY 4.0 — 「倾斜迷宫 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:tilt-maze:intro-master` — CC BY 4.0 — 「倾斜迷宫 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:tilt-maze:outro` — CC BY 4.0 — 「倾斜迷宫 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:tilt-maze:transition` — CC BY 4.0 — 「倾斜迷宫 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:tilt-maze:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 地鼠三洞（whack3d）— 55 件 · 16.84 MB

- `3d:whack3d:tex-garden-meadow` — CC BY 4.0 — 「tex-garden-meadow」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:tex-garden-meadow）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:whack3d:tex-garden-meadow-normal` — CC0 1.0 — 「tex-garden-meadow-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:tex-garden-meadow-normal）· 未改动
- `3d:whack3d:tex-kitchen-floor` — CC0 1.0 — 「tex-kitchen-floor」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:tex-kitchen-floor）· 未改动
- `3d:whack3d:tex-kitchen-floor-normal` — CC0 1.0 — 「tex-kitchen-floor-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:tex-kitchen-floor-normal）· 未改动
- `3d:whack3d:tex-kitchen-tile` — CC BY 4.0 — 「tex-kitchen-tile」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:tex-kitchen-tile）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:whack3d:tex-kitchen-tile-normal` — CC0 1.0 — 「tex-kitchen-tile-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:tex-kitchen-tile-normal）· 未改动
- `3d:whack3d:tex-workshop-wood` — CC BY 4.0 — 「tex-workshop-wood」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:tex-workshop-wood）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:whack3d:tex-workshop-wood-normal` — CC0 1.0 — 「tex-workshop-wood-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:tex-workshop-wood-normal）· 未改动
- `3d:whack3d:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:whack3d:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:whack3d:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:whack3d:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:whack3d:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:whack3d:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:whack3d:bomb` — CC BY 4.0 — 「bomb」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:bomb）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:whack3d:char-bolt` — CC BY 4.0 — 「char-bolt」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:char-bolt）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:whack3d:char-bun` — CC BY 4.0 — 「char-bun」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:char-bun）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:whack3d:char-mole` — CC BY 4.0 — 「char-mole」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:char-mole）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:whack3d:char-pepper` — CC BY 4.0 — 「char-pepper」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:char-pepper）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:whack3d:char-spark` — CC BY 4.0 — 「char-spark」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:char-spark）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:whack3d:char-sprout` — CC BY 4.0 — 「char-sprout」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:char-sprout）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:whack3d:env-garden` — CC BY 4.0 — 「env-garden」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:env-garden）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:whack3d:env-kitchen` — CC BY 4.0 — 「env-kitchen」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:env-kitchen）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:whack3d:env-workshop` — CC BY 4.0 — 「env-workshop」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:env-workshop）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:whack3d:hammer` — CC BY 4.0 — 「hammer」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:hammer）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:whack3d:hole` — CC BY 4.0 — 「hole」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:hole）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:whack3d:item-double` — CC BY 4.0 — 「item-double」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:item-double）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:whack3d:item-freeze` — CC BY 4.0 — 「item-freeze」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:item-freeze）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:whack3d:item-hammer` — CC BY 4.0 — 「item-hammer」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:item-hammer）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:whack3d:sfx-game.bomb` — CC0 1.0 — 「sfx-game.bomb」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-game.bomb）· 未改动
- `3d:whack3d:sfx-game.bonk` — CC0 1.0 — 「sfx-game.bonk」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-game.bonk）· 未改动
- `3d:whack3d:sfx-game.combo` — CC0 1.0 — 「sfx-game.combo」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-game.combo）· 未改动
- `3d:whack3d:sfx-game.escape` — CC0 1.0 — 「sfx-game.escape」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-game.escape）· 未改动
- `3d:whack3d:sfx-game.freeze` — CC0 1.0 — 「sfx-game.freeze」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-game.freeze）· 未改动
- `3d:whack3d:sfx-game.frenzy` — CC0 1.0 — 「sfx-game.frenzy」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-game.frenzy）· 未改动
- `3d:whack3d:sfx-game.golden` — CC0 1.0 — 「sfx-game.golden」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-game.golden）· 未改动
- `3d:whack3d:sfx-game.level-clear` — CC0 1.0 — 「sfx-game.level-clear」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-game.level-clear）· 未改动
- `3d:whack3d:sfx-game.star` — CC0 1.0 — 「sfx-game.star」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-game.star）· 未改动
- `3d:whack3d:sfx-game.timeup` — CC0 1.0 — 「sfx-game.timeup」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-game.timeup）· 未改动
- `3d:whack3d:sfx-ui.cancel` — CC0 1.0 — 「sfx-ui.cancel」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-ui.cancel）· 未改动
- `3d:whack3d:sfx-ui.confirm` — CC0 1.0 — 「sfx-ui.confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-ui.confirm）· 未改动
- `3d:whack3d:sfx-ui.countdown` — CC0 1.0 — 「sfx-ui.countdown」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-ui.countdown）· 未改动
- `3d:whack3d:sfx-ui.error` — CC0 1.0 — 「sfx-ui.error」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-ui.error）· 未改动
- `3d:whack3d:sfx-ui.go` — CC0 1.0 — 「sfx-ui.go」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-ui.go）· 未改动
- `3d:whack3d:sfx-ui.lose` — CC0 1.0 — 「sfx-ui.lose」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-ui.lose）· 未改动
- `3d:whack3d:sfx-ui.tap` — CC0 1.0 — 「sfx-ui.tap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-ui.tap）· 未改动
- `3d:whack3d:sfx-ui.toggle` — CC0 1.0 — 「sfx-ui.toggle」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-ui.toggle）· 未改动
- `3d:whack3d:sfx-ui.win` — CC0 1.0 — 「sfx-ui.win」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:whack3d:sfx-ui.win）· 未改动
- `3d:whack3d:bgm-garden-bounce` — CC BY 4.0 — 「bgm-garden-bounce」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:bgm-garden-bounce）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:whack3d:bgm-kitchen-swing` — CC BY 4.0 — 「bgm-kitchen-swing」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:bgm-kitchen-swing）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:whack3d:bgm-workshop-groove` — CC BY 4.0 — 「bgm-workshop-groove」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:bgm-workshop-groove）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:whack3d:intro` — CC BY 4.0 — 「地鼠三洞 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:whack3d:intro-master` — CC BY 4.0 — 「地鼠三洞 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:whack3d:outro` — CC BY 4.0 — 「地鼠三洞 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:whack3d:transition` — CC BY 4.0 — 「地鼠三洞 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:whack3d:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 投篮机（hoops）— 46 件 · 13.32 MB

- `3d:hoops:tex-hoops-backboard` — CC0 1.0 — 「tex-hoops-backboard」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:tex-hoops-backboard）· 未改动
- `3d:hoops:tex-hoops-beach-boardwalk` — CC BY 4.0 — 「tex-hoops-beach-boardwalk」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:tex-hoops-beach-boardwalk）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hoops:tex-hoops-beach-boardwalk-normal` — CC0 1.0 — 「tex-hoops-beach-boardwalk-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:tex-hoops-beach-boardwalk-normal）· 未改动
- `3d:hoops:tex-hoops-park-confetti` — CC BY 4.0 — 「tex-hoops-park-confetti」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:tex-hoops-park-confetti）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hoops:tex-hoops-park-confetti-normal` — CC0 1.0 — 「tex-hoops-park-confetti-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:tex-hoops-park-confetti-normal）· 未改动
- `3d:hoops:tex-hoops-street-asphalt` — CC BY 4.0 — 「tex-hoops-street-asphalt」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:tex-hoops-street-asphalt）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hoops:tex-hoops-street-asphalt-normal` — CC0 1.0 — 「tex-hoops-street-asphalt-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:tex-hoops-street-asphalt-normal）· 未改动
- `3d:hoops:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hoops:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hoops:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hoops:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hoops:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hoops:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hoops:ball` — CC BY 4.0 — 「ball」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:ball）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hoops:env-beach` — CC BY 4.0 — 「env-beach」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:env-beach）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hoops:env-park` — CC BY 4.0 — 「env-park」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:env-park）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hoops:env-street` — CC BY 4.0 — 「env-street」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:env-street）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hoops:guide-dot` — CC BY 4.0 — 「guide-dot」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:guide-dot）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hoops:hoop` — CC BY 4.0 — 「hoop」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:hoop）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hoops:target-ring` — CC BY 4.0 — 「target-ring」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:target-ring）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hoops:sfx-game.backboard` — CC0 1.0 — 「sfx-game.backboard」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-game.backboard）· 未改动
- `3d:hoops:sfx-game.bounce` — CC0 1.0 — 「sfx-game.bounce」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-game.bounce）· 未改动
- `3d:hoops:sfx-game.combo` — CC0 1.0 — 「sfx-game.combo」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-game.combo）· 未改动
- `3d:hoops:sfx-game.golden` — CC0 1.0 — 「sfx-game.golden」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-game.golden）· 未改动
- `3d:hoops:sfx-game.level-clear` — CC0 1.0 — 「sfx-game.level-clear」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-game.level-clear）· 未改动
- `3d:hoops:sfx-game.miss` — CC0 1.0 — 「sfx-game.miss」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-game.miss）· 未改动
- `3d:hoops:sfx-game.rim` — CC0 1.0 — 「sfx-game.rim」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-game.rim）· 未改动
- `3d:hoops:sfx-game.shoot` — CC0 1.0 — 「sfx-game.shoot」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-game.shoot）· 未改动
- `3d:hoops:sfx-game.swish` — CC0 1.0 — 「sfx-game.swish」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-game.swish）· 未改动
- `3d:hoops:sfx-game.timeup` — CC0 1.0 — 「sfx-game.timeup」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-game.timeup）· 未改动
- `3d:hoops:sfx-ui.cancel` — CC0 1.0 — 「sfx-ui.cancel」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-ui.cancel）· 未改动
- `3d:hoops:sfx-ui.confirm` — CC0 1.0 — 「sfx-ui.confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-ui.confirm）· 未改动
- `3d:hoops:sfx-ui.countdown` — CC0 1.0 — 「sfx-ui.countdown」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-ui.countdown）· 未改动
- `3d:hoops:sfx-ui.error` — CC0 1.0 — 「sfx-ui.error」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-ui.error）· 未改动
- `3d:hoops:sfx-ui.go` — CC0 1.0 — 「sfx-ui.go」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-ui.go）· 未改动
- `3d:hoops:sfx-ui.lose` — CC0 1.0 — 「sfx-ui.lose」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-ui.lose）· 未改动
- `3d:hoops:sfx-ui.tap` — CC0 1.0 — 「sfx-ui.tap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-ui.tap）· 未改动
- `3d:hoops:sfx-ui.toggle` — CC0 1.0 — 「sfx-ui.toggle」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-ui.toggle）· 未改动
- `3d:hoops:sfx-ui.win` — CC0 1.0 — 「sfx-ui.win」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hoops:sfx-ui.win）· 未改动
- `3d:hoops:bgm-beach-sunset` — CC BY 4.0 — 「bgm-beach-sunset」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:bgm-beach-sunset）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:hoops:bgm-park-carnival` — CC BY 4.0 — 「bgm-park-carnival」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:bgm-park-carnival）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:hoops:bgm-street-neon` — CC BY 4.0 — 「bgm-street-neon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:bgm-street-neon）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:hoops:intro` — CC BY 4.0 — 「投篮机 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:hoops:intro-master` — CC BY 4.0 — 「投篮机 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:hoops:outro` — CC BY 4.0 — 「投篮机 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:hoops:transition` — CC BY 4.0 — 「投篮机 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hoops:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 高空跳台（hop-platform）— 50 件 · 14.80 MB

- `3d:hop-platform:tex-hop-platform-cloud` — CC BY 4.0 — 「tex-hop-platform-cloud」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:tex-hop-platform-cloud）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hop-platform:tex-hop-platform-cloud-normal` — CC0 1.0 — 「tex-hop-platform-cloud-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:tex-hop-platform-cloud-normal）· 未改动
- `3d:hop-platform:tex-hop-platform-garden` — CC BY 4.0 — 「tex-hop-platform-garden」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:tex-hop-platform-garden）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hop-platform:tex-hop-platform-garden-normal` — CC0 1.0 — 「tex-hop-platform-garden-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:tex-hop-platform-garden-normal）· 未改动
- `3d:hop-platform:tex-hop-platform-mist` — CC0 1.0 — 「tex-hop-platform-mist」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:tex-hop-platform-mist）· 未改动
- `3d:hop-platform:tex-hop-platform-night` — CC BY 4.0 — 「tex-hop-platform-night」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:tex-hop-platform-night）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hop-platform:tex-hop-platform-night-normal` — CC0 1.0 — 「tex-hop-platform-night-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:tex-hop-platform-night-normal）· 未改动
- `3d:hop-platform:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hop-platform:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hop-platform:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hop-platform:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hop-platform:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hop-platform:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hop-platform:env-cloud` — CC BY 4.0 — 「env-cloud」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:env-cloud）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hop-platform:env-garden` — CC BY 4.0 — 「env-garden」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:env-garden）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hop-platform:env-night` — CC BY 4.0 — 「env-night」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:env-night）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hop-platform:goal` — CC BY 4.0 — 「goal」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:goal）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hop-platform:platform-cloud` — CC BY 4.0 — 「platform-cloud」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:platform-cloud）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hop-platform:platform-garden` — CC BY 4.0 — 「platform-garden」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:platform-garden）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hop-platform:platform-night` — CC BY 4.0 — 「platform-night」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:platform-night）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hop-platform:player` — CC BY 4.0 — 「player」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:player）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hop-platform:spring` — CC BY 4.0 — 「spring」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:spring）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hop-platform:star` — CC BY 4.0 — 「star」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:star）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hop-platform:sfx-back` — CC0 1.0 — 「sfx-back」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-back）· 未改动
- `3d:hop-platform:sfx-click` — CC0 1.0 — 「sfx-click」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-click）· 未改动
- `3d:hop-platform:sfx-confirm` — CC0 1.0 — 「sfx-confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-confirm）· 未改动
- `3d:hop-platform:sfx-countdown` — CC0 1.0 — 「sfx-countdown」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-countdown）· 未改动
- `3d:hop-platform:sfx-doubleJump` — CC0 1.0 — 「sfx-doubleJump」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-doubleJump）· 未改动
- `3d:hop-platform:sfx-fall` — CC0 1.0 — 「sfx-fall」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-fall）· 未改动
- `3d:hop-platform:sfx-go` — CC0 1.0 — 「sfx-go」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-go）· 未改动
- `3d:hop-platform:sfx-goal` — CC0 1.0 — 「sfx-goal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-goal）· 未改动
- `3d:hop-platform:sfx-jump` — CC0 1.0 — 「sfx-jump」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-jump）· 未改动
- `3d:hop-platform:sfx-land` — CC0 1.0 — 「sfx-land」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-land）· 未改动
- `3d:hop-platform:sfx-levelClear` — CC0 1.0 — 「sfx-levelClear」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-levelClear）· 未改动
- `3d:hop-platform:sfx-levelFail` — CC0 1.0 — 「sfx-levelFail」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-levelFail）· 未改动
- `3d:hop-platform:sfx-newRecord` — CC0 1.0 — 「sfx-newRecord」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-newRecord）· 未改动
- `3d:hop-platform:sfx-pause` — CC0 1.0 — 「sfx-pause」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-pause）· 未改动
- `3d:hop-platform:sfx-respawn` — CC0 1.0 — 「sfx-respawn」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-respawn）· 未改动
- `3d:hop-platform:sfx-spring` — CC0 1.0 — 「sfx-spring」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-spring）· 未改动
- `3d:hop-platform:sfx-star` — CC0 1.0 — 「sfx-star」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-star）· 未改动
- `3d:hop-platform:sfx-starAll` — CC0 1.0 — 「sfx-starAll」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-starAll）· 未改动
- `3d:hop-platform:sfx-timeout` — CC0 1.0 — 「sfx-timeout」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-timeout）· 未改动
- `3d:hop-platform:sfx-worldShift` — CC0 1.0 — 「sfx-worldShift」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:sfx-worldShift）· 未改动
- `3d:hop-platform:bgm-cloud` — CC BY 4.0 — 「bgm-cloud」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:bgm-cloud）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:hop-platform:bgm-garden` — CC BY 4.0 — 「bgm-garden」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:bgm-garden）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:hop-platform:bgm-night` — CC BY 4.0 — 「bgm-night」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:bgm-night）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:hop-platform:intro` — CC BY 4.0 — 「高空跳台 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:hop-platform:intro-master` — CC BY 4.0 — 「高空跳台 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:hop-platform:outro` — CC BY 4.0 — 「高空跳台 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:hop-platform:transition` — CC BY 4.0 — 「高空跳台 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hop-platform:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 宝石三消（match3-3d）— 55 件 · 10.82 MB

- `3d:match3-3d:tex-match3-3d-candy` — CC BY 4.0 — 「tex-match3-3d-candy」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:tex-match3-3d-candy）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:match3-3d:tex-match3-3d-candy-normal` — CC0 1.0 — 「tex-match3-3d-candy-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:tex-match3-3d-candy-normal）· 未改动
- `3d:match3-3d:tex-match3-3d-ice` — CC BY 4.0 — 「tex-match3-3d-ice」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:tex-match3-3d-ice）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:match3-3d:tex-match3-3d-ice-normal` — CC0 1.0 — 「tex-match3-3d-ice-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:tex-match3-3d-ice-normal）· 未改动
- `3d:match3-3d:tex-match3-3d-night` — CC BY 4.0 — 「tex-match3-3d-night」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:tex-match3-3d-night）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:match3-3d:tex-match3-3d-night-normal` — CC0 1.0 — 「tex-match3-3d-night-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:tex-match3-3d-night-normal）· 未改动
- `3d:match3-3d:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:match3-3d:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:match3-3d:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:match3-3d:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:match3-3d:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:match3-3d:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:match3-3d:env-candy` — CC BY 4.0 — 「env-candy」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:env-candy）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:match3-3d:env-ice` — CC BY 4.0 — 「env-ice」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:env-ice）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:match3-3d:env-night` — CC BY 4.0 — 「env-night」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:env-night）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:match3-3d:gem-blue` — CC BY 4.0 — 「gem-blue」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:gem-blue）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:match3-3d:gem-green` — CC BY 4.0 — 「gem-green」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:gem-green）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:match3-3d:gem-orange` — CC BY 4.0 — 「gem-orange」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:gem-orange）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:match3-3d:gem-purple` — CC BY 4.0 — 「gem-purple」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:gem-purple）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:match3-3d:gem-rainbow` — CC BY 4.0 — 「gem-rainbow」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:gem-rainbow）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:match3-3d:gem-red` — CC BY 4.0 — 「gem-red」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:gem-red）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:match3-3d:gem-ring` — CC BY 4.0 — 「gem-ring」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:gem-ring）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:match3-3d:gem-yellow` — CC BY 4.0 — 「gem-yellow」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:gem-yellow）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:match3-3d:jar` — CC BY 4.0 — 「jar」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:jar）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:match3-3d:tray-candy` — CC BY 4.0 — 「tray-candy」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:tray-candy）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:match3-3d:tray-ice` — CC BY 4.0 — 「tray-ice」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:tray-ice）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:match3-3d:tray-night` — CC BY 4.0 — 「tray-night」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:tray-night）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:match3-3d:sfx-back` — CC0 1.0 — 「sfx-back」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-back）· 未改动
- `3d:match3-3d:sfx-click` — CC0 1.0 — 「sfx-click」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-click）· 未改动
- `3d:match3-3d:sfx-confirm` — CC0 1.0 — 「sfx-confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-confirm）· 未改动
- `3d:match3-3d:sfx-countdown` — CC0 1.0 — 「sfx-countdown」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-countdown）· 未改动
- `3d:match3-3d:sfx-go` — CC0 1.0 — 「sfx-go」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-go）· 未改动
- `3d:match3-3d:sfx-hint` — CC0 1.0 — 「sfx-hint」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-hint）· 未改动
- `3d:match3-3d:sfx-invalid` — CC0 1.0 — 「sfx-invalid」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-invalid）· 未改动
- `3d:match3-3d:sfx-levelClear` — CC0 1.0 — 「sfx-levelClear」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-levelClear）· 未改动
- `3d:match3-3d:sfx-levelFail` — CC0 1.0 — 「sfx-levelFail」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-levelFail）· 未改动
- `3d:match3-3d:sfx-match` — CC0 1.0 — 「sfx-match」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-match）· 未改动
- `3d:match3-3d:sfx-matchBig` — CC0 1.0 — 「sfx-matchBig」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-matchBig）· 未改动
- `3d:match3-3d:sfx-newRecord` — CC0 1.0 — 「sfx-newRecord」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-newRecord）· 未改动
- `3d:match3-3d:sfx-pause` — CC0 1.0 — 「sfx-pause」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-pause）· 未改动
- `3d:match3-3d:sfx-select` — CC0 1.0 — 「sfx-select」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-select）· 未改动
- `3d:match3-3d:sfx-shuffle` — CC0 1.0 — 「sfx-shuffle」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-shuffle）· 未改动
- `3d:match3-3d:sfx-specialBomb` — CC0 1.0 — 「sfx-specialBomb」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-specialBomb）· 未改动
- `3d:match3-3d:sfx-specialLine` — CC0 1.0 — 「sfx-specialLine」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-specialLine）· 未改动
- `3d:match3-3d:sfx-specialRainbow` — CC0 1.0 — 「sfx-specialRainbow」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-specialRainbow）· 未改动
- `3d:match3-3d:sfx-swap` — CC0 1.0 — 「sfx-swap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-swap）· 未改动
- `3d:match3-3d:sfx-timeout` — CC0 1.0 — 「sfx-timeout」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-timeout）· 未改动
- `3d:match3-3d:sfx-worldShift` — CC0 1.0 — 「sfx-worldShift」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:sfx-worldShift）· 未改动
- `3d:match3-3d:bgm-candy` — CC BY 4.0 — 「bgm-candy」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:bgm-candy）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:match3-3d:bgm-ice` — CC BY 4.0 — 「bgm-ice」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:bgm-ice）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:match3-3d:bgm-night` — CC BY 4.0 — 「bgm-night」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:bgm-night）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:match3-3d:intro` — CC BY 4.0 — 「宝石三消 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:match3-3d:intro-master` — CC BY 4.0 — 「宝石三消 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:match3-3d:outro` — CC BY 4.0 — 「宝石三消 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:match3-3d:transition` — CC BY 4.0 — 「宝石三消 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:match3-3d:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 立体推箱（sokoban3d）— 76 件 · 12.83 MB

- `3d:sokoban3d:tex-sokoban3d-cabin-wall` — CC BY 4.0 — 「tex-sokoban3d-cabin-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-cabin-wall）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:sokoban3d:tex-sokoban3d-cabin-wall-normal` — CC0 1.0 — 「tex-sokoban3d-cabin-wall-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-cabin-wall-normal）· 未改动
- `3d:sokoban3d:tex-sokoban3d-hedge-leaf` — CC BY 4.0 — 「tex-sokoban3d-hedge-leaf」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-hedge-leaf）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:sokoban3d:tex-sokoban3d-hedge-leaf-normal` — CC0 1.0 — 「tex-sokoban3d-hedge-leaf-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-hedge-leaf-normal）· 未改动
- `3d:sokoban3d:tex-sokoban3d-ice-block` — CC BY 4.0 — 「tex-sokoban3d-ice-block」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-ice-block）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:sokoban3d:tex-sokoban3d-ice-block-normal` — CC0 1.0 — 「tex-sokoban3d-ice-block-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-ice-block-normal）· 未改动
- `3d:sokoban3d:tex-sokoban3d-ice-slab` — CC BY 4.0 — 「tex-sokoban3d-ice-slab」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-ice-slab）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:sokoban3d:tex-sokoban3d-ice-slab-normal` — CC0 1.0 — 「tex-sokoban3d-ice-slab-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-ice-slab-normal）· 未改动
- `3d:sokoban3d:tex-sokoban3d-rug-weave` — CC BY 4.0 — 「tex-sokoban3d-rug-weave」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-rug-weave）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:sokoban3d:tex-sokoban3d-rug-weave-normal` — CC0 1.0 — 「tex-sokoban3d-rug-weave-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-rug-weave-normal）· 未改动
- `3d:sokoban3d:tex-sokoban3d-stone-cobble` — CC BY 4.0 — 「tex-sokoban3d-stone-cobble」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-stone-cobble）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:sokoban3d:tex-sokoban3d-stone-cobble-normal` — CC0 1.0 — 「tex-sokoban3d-stone-cobble-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-stone-cobble-normal）· 未改动
- `3d:sokoban3d:tex-sokoban3d-stone-hearth` — CC BY 4.0 — 「tex-sokoban3d-stone-hearth」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-stone-hearth）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:sokoban3d:tex-sokoban3d-stone-hearth-normal` — CC0 1.0 — 「tex-sokoban3d-stone-hearth-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-stone-hearth-normal）· 未改动
- `3d:sokoban3d:tex-sokoban3d-wood-crate` — CC BY 4.0 — 「tex-sokoban3d-wood-crate」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-wood-crate）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:sokoban3d:tex-sokoban3d-wood-crate-normal` — CC0 1.0 — 「tex-sokoban3d-wood-crate-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-wood-crate-normal）· 未改动
- `3d:sokoban3d:tex-sokoban3d-wood-planks` — CC BY 4.0 — 「tex-sokoban3d-wood-planks」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-wood-planks）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:sokoban3d:tex-sokoban3d-wood-planks-normal` — CC0 1.0 — 「tex-sokoban3d-wood-planks-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:tex-sokoban3d-wood-planks-normal）· 未改动
- `3d:sokoban3d:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:sokoban3d:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:sokoban3d:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:sokoban3d:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:sokoban3d:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:sokoban3d:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:sokoban3d:armchair` — CC BY 4.0 — 「armchair」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:armchair）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:arrow-tile` — CC BY 4.0 — 「arrow-tile」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:arrow-tile）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:bench` — CC BY 4.0 — 「bench」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:bench）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:bookshelf` — CC BY 4.0 — 「bookshelf」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:bookshelf）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:crate` — CC BY 4.0 — 「crate」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:crate）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:crate-gold` — CC BY 4.0 — 「crate-gold」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:crate-gold）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:fireplace` — CC BY 4.0 — 「fireplace」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:fireplace）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:floor-cabin` — CC BY 4.0 — 「floor-cabin」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:floor-cabin）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:floor-garden` — CC BY 4.0 — 「floor-garden」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:floor-garden）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:floor-ice` — CC BY 4.0 — 「floor-ice」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:floor-ice）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:fountain` — CC BY 4.0 — 「fountain」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:fountain）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:goal-pad` — CC BY 4.0 — 「goal-pad」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:goal-pad）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:hero` — CC BY 4.0 — 「hero」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:hero）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:ice-crystal` — CC BY 4.0 — 「ice-crystal」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:ice-crystal）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:ice-lantern` — CC BY 4.0 — 「ice-lantern」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:ice-lantern）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:igloo-dome` — CC BY 4.0 — 「igloo-dome」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:igloo-dome）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:lantern` — CC BY 4.0 — 「lantern」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:lantern）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:lantern-post` — CC BY 4.0 — 「lantern-post」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:lantern-post）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:planter` — CC BY 4.0 — 「planter」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:planter）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:plinth` — CC BY 4.0 — 「plinth」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:plinth）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:rug` — CC BY 4.0 — 「rug」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:rug）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:snow-pile` — CC BY 4.0 — 「snow-pile」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:snow-pile）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:wall-cabin` — CC BY 4.0 — 「wall-cabin」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:wall-cabin）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:wall-garden` — CC BY 4.0 — 「wall-garden」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:wall-garden）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:wall-ice` — CC BY 4.0 — 「wall-ice」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:wall-ice）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:sokoban3d:sfx-back` — CC0 1.0 — 「sfx-back」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-back）· 未改动
- `3d:sokoban3d:sfx-blocked` — CC0 1.0 — 「sfx-blocked」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-blocked）· 未改动
- `3d:sokoban3d:sfx-chapterShift` — CC0 1.0 — 「sfx-chapterShift」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-chapterShift）· 未改动
- `3d:sokoban3d:sfx-click` — CC0 1.0 — 「sfx-click」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-click）· 未改动
- `3d:sokoban3d:sfx-confirm` — CC0 1.0 — 「sfx-confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-confirm）· 未改动
- `3d:sokoban3d:sfx-countdown` — CC0 1.0 — 「sfx-countdown」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-countdown）· 未改动
- `3d:sokoban3d:sfx-dailyDone` — CC0 1.0 — 「sfx-dailyDone」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-dailyDone）· 未改动
- `3d:sokoban3d:sfx-go` — CC0 1.0 — 「sfx-go」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-go）· 未改动
- `3d:sokoban3d:sfx-hint` — CC0 1.0 — 「sfx-hint」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-hint）· 未改动
- `3d:sokoban3d:sfx-levelClear` — CC0 1.0 — 「sfx-levelClear」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-levelClear）· 未改动
- `3d:sokoban3d:sfx-levelFail` — CC0 1.0 — 「sfx-levelFail」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-levelFail）· 未改动
- `3d:sokoban3d:sfx-movesOut` — CC0 1.0 — 「sfx-movesOut」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-movesOut）· 未改动
- `3d:sokoban3d:sfx-movesWarn` — CC0 1.0 — 「sfx-movesWarn」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-movesWarn）· 未改动
- `3d:sokoban3d:sfx-newRecord` — CC0 1.0 — 「sfx-newRecord」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-newRecord）· 未改动
- `3d:sokoban3d:sfx-pause` — CC0 1.0 — 「sfx-pause」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-pause）· 未改动
- `3d:sokoban3d:sfx-place` — CC0 1.0 — 「sfx-place」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-place）· 未改动
- `3d:sokoban3d:sfx-push` — CC0 1.0 — 「sfx-push」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-push）· 未改动
- `3d:sokoban3d:sfx-reset` — CC0 1.0 — 「sfx-reset」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-reset）· 未改动
- `3d:sokoban3d:sfx-step` — CC0 1.0 — 「sfx-step」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-step）· 未改动
- `3d:sokoban3d:sfx-undo` — CC0 1.0 — 「sfx-undo」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:sfx-undo）· 未改动
- `3d:sokoban3d:bgm-cabin` — CC BY 4.0 — 「bgm-cabin」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:bgm-cabin）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:sokoban3d:bgm-garden` — CC BY 4.0 — 「bgm-garden」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:bgm-garden）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:sokoban3d:bgm-igloo` — CC BY 4.0 — 「bgm-igloo」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:bgm-igloo）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:sokoban3d:intro` — CC BY 4.0 — 「立体推箱 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:sokoban3d:intro-master` — CC BY 4.0 — 「立体推箱 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:sokoban3d:outro` — CC BY 4.0 — 「立体推箱 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:sokoban3d:transition` — CC BY 4.0 — 「立体推箱 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:sokoban3d:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 小岛沙盘（diorama）— 78 件 · 14.04 MB

- `3d:diorama:tex-diorama-cloudsea` — CC0 1.0 — 「tex-diorama-cloudsea」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-cloudsea）· 未改动
- `3d:diorama:tex-diorama-grass` — CC BY 4.0 — 「tex-diorama-grass」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-grass）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:diorama:tex-diorama-grass-normal` — CC0 1.0 — 「tex-diorama-grass-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-grass-normal）· 未改动
- `3d:diorama:tex-diorama-path` — CC BY 4.0 — 「tex-diorama-path」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-path）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:diorama:tex-diorama-path-normal` — CC0 1.0 — 「tex-diorama-path-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-path-normal）· 未改动
- `3d:diorama:tex-diorama-plaster` — CC BY 4.0 — 「tex-diorama-plaster」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-plaster）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:diorama:tex-diorama-plaster-normal` — CC0 1.0 — 「tex-diorama-plaster-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-plaster-normal）· 未改动
- `3d:diorama:tex-diorama-rock` — CC BY 4.0 — 「tex-diorama-rock」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-rock）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:diorama:tex-diorama-rock-normal` — CC0 1.0 — 「tex-diorama-rock-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-rock-normal）· 未改动
- `3d:diorama:tex-diorama-roof` — CC BY 4.0 — 「tex-diorama-roof」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-roof）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:diorama:tex-diorama-roof-normal` — CC0 1.0 — 「tex-diorama-roof-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-roof-normal）· 未改动
- `3d:diorama:tex-diorama-sand` — CC BY 4.0 — 「tex-diorama-sand」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-sand）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:diorama:tex-diorama-sand-normal` — CC0 1.0 — 「tex-diorama-sand-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-sand-normal）· 未改动
- `3d:diorama:tex-diorama-stone` — CC BY 4.0 — 「tex-diorama-stone」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-stone）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:diorama:tex-diorama-stone-normal` — CC0 1.0 — 「tex-diorama-stone-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-stone-normal）· 未改动
- `3d:diorama:tex-diorama-water` — CC BY 4.0 — 「tex-diorama-water」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-water）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:diorama:tex-diorama-water-normal` — CC0 1.0 — 「tex-diorama-water-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-water-normal）· 未改动
- `3d:diorama:tex-diorama-wood` — CC BY 4.0 — 「tex-diorama-wood」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-wood）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:diorama:tex-diorama-wood-normal` — CC0 1.0 — 「tex-diorama-wood-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:tex-diorama-wood-normal）· 未改动
- `3d:diorama:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:diorama:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:diorama:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:diorama:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:diorama:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:diorama:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:diorama:barn` — CC BY 4.0 — 「barn」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:barn）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:base-island` — CC BY 4.0 — 「base-island」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:base-island）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:bench` — CC BY 4.0 — 「bench」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:bench）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:boat` — CC BY 4.0 — 「boat」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:boat）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:bush` — CC BY 4.0 — 「bush」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:bush）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:cafe` — CC BY 4.0 — 「cafe」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:cafe）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:chapel` — CC BY 4.0 — 「chapel」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:chapel）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:dock` — CC BY 4.0 — 「dock」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:dock）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:fence` — CC BY 4.0 — 「fence」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:fence）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:flowers` — CC BY 4.0 — 「flowers」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:flowers）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:house-cabin` — CC BY 4.0 — 「house-cabin」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:house-cabin）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:house-cottage` — CC BY 4.0 — 「house-cottage」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:house-cottage）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:lamp` — CC BY 4.0 — 「lamp」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:lamp）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:lighthouse` — CC BY 4.0 — 「lighthouse」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:lighthouse）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:reeds` — CC BY 4.0 — 「reeds」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:reeds）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:rock-l` — CC BY 4.0 — 「rock-l」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:rock-l）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:rock-s` — CC BY 4.0 — 「rock-s」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:rock-s）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:tile-grass` — CC BY 4.0 — 「tile-grass」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tile-grass）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:tile-path` — CC BY 4.0 — 「tile-path」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tile-path）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:tile-rock` — CC BY 4.0 — 「tile-rock」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tile-rock）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:tile-sand` — CC BY 4.0 — 「tile-sand」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tile-sand）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:tile-water` — CC BY 4.0 — 「tile-water」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tile-water）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:tower-stone` — CC BY 4.0 — 「tower-stone」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tower-stone）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:tree-birch` — CC BY 4.0 — 「tree-birch」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tree-birch）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:tree-oak` — CC BY 4.0 — 「tree-oak」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tree-oak）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:tree-palm` — CC BY 4.0 — 「tree-palm」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tree-palm）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:tree-pine` — CC BY 4.0 — 「tree-pine」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tree-pine）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:tree-sakura` — CC BY 4.0 — 「tree-sakura」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:tree-sakura）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:well` — CC BY 4.0 — 「well」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:well）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:windmill` — CC BY 4.0 — 「windmill」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:windmill）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:diorama:sfx-back` — CC0 1.0 — 「sfx-back」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:sfx-back）· 未改动
- `3d:diorama:sfx-click` — CC0 1.0 — 「sfx-click」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:sfx-click）· 未改动
- `3d:diorama:sfx-confirm` — CC0 1.0 — 「sfx-confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:sfx-confirm）· 未改动
- `3d:diorama:sfx-invalid` — CC0 1.0 — 「sfx-invalid」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:sfx-invalid）· 未改动
- `3d:diorama:sfx-photo` — CC0 1.0 — 「sfx-photo」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:sfx-photo）· 未改动
- `3d:diorama:sfx-place` — CC0 1.0 — 「sfx-place」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:sfx-place）· 未改动
- `3d:diorama:sfx-redo` — CC0 1.0 — 「sfx-redo」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:sfx-redo）· 未改动
- `3d:diorama:sfx-remove` — CC0 1.0 — 「sfx-remove」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:sfx-remove）· 未改动
- `3d:diorama:sfx-reset` — CC0 1.0 — 「sfx-reset」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:sfx-reset）· 未改动
- `3d:diorama:sfx-rotate` — CC0 1.0 — 「sfx-rotate」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:sfx-rotate）· 未改动
- `3d:diorama:sfx-share` — CC0 1.0 — 「sfx-share」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:sfx-share）· 未改动
- `3d:diorama:sfx-star` — CC0 1.0 — 「sfx-star」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:sfx-star）· 未改动
- `3d:diorama:sfx-themeDone` — CC0 1.0 — 「sfx-themeDone」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:sfx-themeDone）· 未改动
- `3d:diorama:sfx-time` — CC0 1.0 — 「sfx-time」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:sfx-time）· 未改动
- `3d:diorama:sfx-undo` — CC0 1.0 — 「sfx-undo」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:sfx-undo）· 未改动
- `3d:diorama:sfx-weather` — CC0 1.0 — 「sfx-weather」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:diorama:sfx-weather）· 未改动
- `3d:diorama:bgm-daily` — CC BY 4.0 — 「bgm-daily」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:bgm-daily）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:diorama:bgm-dusk` — CC BY 4.0 — 「bgm-dusk」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:bgm-dusk）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:diorama:bgm-isle` — CC BY 4.0 — 「bgm-isle」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:bgm-isle）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:diorama:intro` — CC BY 4.0 — 「小岛沙盘 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:diorama:intro-master` — CC BY 4.0 — 「小岛沙盘 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:diorama:outro` — CC BY 4.0 — 「小岛沙盘 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:diorama:transition` — CC BY 4.0 — 「小岛沙盘 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:diorama:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 方块转面（cube-turn）— 52 件 · 11.28 MB

- `3d:cube-turn:tex-cube-crystal` — CC BY 4.0 — 「tex-cube-crystal」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:tex-cube-crystal）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:cube-turn:tex-cube-crystal-normal` — CC0 1.0 — 「tex-cube-crystal-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:tex-cube-crystal-normal）· 未改动
- `3d:cube-turn:tex-cube-gold` — CC BY 4.0 — 「tex-cube-gold」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:tex-cube-gold）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:cube-turn:tex-cube-gold-normal` — CC0 1.0 — 「tex-cube-gold-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:tex-cube-gold-normal）· 未改动
- `3d:cube-turn:tex-cube-sticker` — CC BY 4.0 — 「tex-cube-sticker」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:tex-cube-sticker）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:cube-turn:tex-cube-sticker-normal` — CC0 1.0 — 「tex-cube-sticker-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:tex-cube-sticker-normal）· 未改动
- `3d:cube-turn:tex-cube-wood` — CC BY 4.0 — 「tex-cube-wood」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:tex-cube-wood）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:cube-turn:tex-cube-wood-normal` — CC0 1.0 — 「tex-cube-wood-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:tex-cube-wood-normal）· 未改动
- `3d:cube-turn:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:cube-turn:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:cube-turn:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:cube-turn:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:cube-turn:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:cube-turn:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:cube-turn:crown` — CC BY 4.0 — 「crown」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:crown）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:cube-turn:crystal-a` — CC BY 4.0 — 「crystal-a」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:crystal-a）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:cube-turn:crystal-b` — CC BY 4.0 — 「crystal-b」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:crystal-b）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:cube-turn:cubie` — CC BY 4.0 — 「cubie」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:cubie）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:cube-turn:plinth-crystal` — CC BY 4.0 — 「plinth-crystal」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:plinth-crystal）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:cube-turn:plinth-gold` — CC BY 4.0 — 「plinth-gold」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:plinth-gold）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:cube-turn:plinth-wood` — CC BY 4.0 — 「plinth-wood」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:plinth-wood）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:cube-turn:ring` — CC BY 4.0 — 「ring」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:ring）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:cube-turn:sprout` — CC BY 4.0 — 「sprout」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sprout）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:cube-turn:sticker` — CC BY 4.0 — 「sticker」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sticker）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:cube-turn:sfx-back` — CC0 1.0 — 「sfx-back」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-back）· 未改动
- `3d:cube-turn:sfx-click` — CC0 1.0 — 「sfx-click」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-click）· 未改动
- `3d:cube-turn:sfx-confirm` — CC0 1.0 — 「sfx-confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-confirm）· 未改动
- `3d:cube-turn:sfx-countdown` — CC0 1.0 — 「sfx-countdown」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-countdown）· 未改动
- `3d:cube-turn:sfx-go` — CC0 1.0 — 「sfx-go」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-go）· 未改动
- `3d:cube-turn:sfx-hint` — CC0 1.0 — 「sfx-hint」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-hint）· 未改动
- `3d:cube-turn:sfx-invalid` — CC0 1.0 — 「sfx-invalid」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-invalid）· 未改动
- `3d:cube-turn:sfx-levelClear` — CC0 1.0 — 「sfx-levelClear」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-levelClear）· 未改动
- `3d:cube-turn:sfx-levelFail` — CC0 1.0 — 「sfx-levelFail」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-levelFail）· 未改动
- `3d:cube-turn:sfx-match` — CC0 1.0 — 「sfx-match」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-match）· 未改动
- `3d:cube-turn:sfx-matchBig` — CC0 1.0 — 「sfx-matchBig」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-matchBig）· 未改动
- `3d:cube-turn:sfx-newRecord` — CC0 1.0 — 「sfx-newRecord」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-newRecord）· 未改动
- `3d:cube-turn:sfx-pause` — CC0 1.0 — 「sfx-pause」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-pause）· 未改动
- `3d:cube-turn:sfx-select` — CC0 1.0 — 「sfx-select」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-select）· 未改动
- `3d:cube-turn:sfx-shuffle` — CC0 1.0 — 「sfx-shuffle」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-shuffle）· 未改动
- `3d:cube-turn:sfx-specialBomb` — CC0 1.0 — 「sfx-specialBomb」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-specialBomb）· 未改动
- `3d:cube-turn:sfx-specialLine` — CC0 1.0 — 「sfx-specialLine」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-specialLine）· 未改动
- `3d:cube-turn:sfx-specialRainbow` — CC0 1.0 — 「sfx-specialRainbow」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-specialRainbow）· 未改动
- `3d:cube-turn:sfx-swap` — CC0 1.0 — 「sfx-swap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-swap）· 未改动
- `3d:cube-turn:sfx-timeout` — CC0 1.0 — 「sfx-timeout」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-timeout）· 未改动
- `3d:cube-turn:sfx-worldShift` — CC0 1.0 — 「sfx-worldShift」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:sfx-worldShift）· 未改动
- `3d:cube-turn:bgm-crystal` — CC BY 4.0 — 「bgm-crystal」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:bgm-crystal）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:cube-turn:bgm-gold` — CC BY 4.0 — 「bgm-gold」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:bgm-gold）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:cube-turn:bgm-wood` — CC BY 4.0 — 「bgm-wood」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:bgm-wood）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:cube-turn:intro` — CC BY 4.0 — 「方块转面 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:cube-turn:intro-master` — CC BY 4.0 — 「方块转面 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:cube-turn:outro` — CC BY 4.0 — 「方块转面 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:cube-turn:transition` — CC BY 4.0 — 「方块转面 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:cube-turn:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 保龄球道（bowling）— 43 件 · 10.43 MB

- `3d:bowling:tex-bowling-lane-neon` — CC0 1.0 — 「tex-bowling-lane-neon」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:tex-bowling-lane-neon）· 未改动
- `3d:bowling:tex-bowling-lane-neon-normal` — CC0 1.0 — 「tex-bowling-lane-neon-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:tex-bowling-lane-neon-normal）· 未改动
- `3d:bowling:tex-bowling-lane-space` — CC0 1.0 — 「tex-bowling-lane-space」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:tex-bowling-lane-space）· 未改动
- `3d:bowling:tex-bowling-lane-space-normal` — CC0 1.0 — 「tex-bowling-lane-space-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:tex-bowling-lane-space-normal）· 未改动
- `3d:bowling:tex-bowling-lane-wood` — CC0 1.0 — 「tex-bowling-lane-wood」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:tex-bowling-lane-wood）· 未改动
- `3d:bowling:tex-bowling-lane-wood-normal` — CC0 1.0 — 「tex-bowling-lane-wood-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:tex-bowling-lane-wood-normal）· 未改动
- `3d:bowling:apple-touch-icon` — CC0 1.0 — 「apple-touch-icon」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:apple-touch-icon）· 未改动
- `3d:bowling:icon-192` — CC0 1.0 — 「icon-192」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:icon-192）· 未改动
- `3d:bowling:icon-512` — CC0 1.0 — 「icon-512」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:icon-512）· 未改动
- `3d:bowling:icon-maskable-512` — CC0 1.0 — 「icon-maskable-512」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:icon-maskable-512）· 未改动
- `3d:bowling:splash-landscape` — CC0 1.0 — 「splash-landscape」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:splash-landscape）· 未改动
- `3d:bowling:splash-portrait` — CC0 1.0 — 「splash-portrait」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:splash-portrait）· 未改动
- `3d:bowling:aim-arrow` — CC BY 4.0 — 「aim-arrow」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:bowling:aim-arrow）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:bowling:ball` — CC BY 4.0 — 「ball」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:bowling:ball）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:bowling:env-neon` — CC BY 4.0 — 「env-neon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:bowling:env-neon）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:bowling:env-space` — CC BY 4.0 — 「env-space」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:bowling:env-space）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:bowling:env-wood` — CC BY 4.0 — 「env-wood」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:bowling:env-wood）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:bowling:guide-dot` — CC BY 4.0 — 「guide-dot」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:bowling:guide-dot）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:bowling:lane` — CC BY 4.0 — 「lane」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:bowling:lane）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:bowling:pin` — CC BY 4.0 — 「pin」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:bowling:pin）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:bowling:sfx-game-combo` — CC0 1.0 — 「sfx-game-combo」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:sfx-game-combo）· 未改动
- `3d:bowling:sfx-game-finish` — CC0 1.0 — 「sfx-game-finish」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:sfx-game-finish）· 未改动
- `3d:bowling:sfx-game-gutter` — CC0 1.0 — 「sfx-game-gutter」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:sfx-game-gutter）· 未改动
- `3d:bowling:sfx-game-pin` — CC0 1.0 — 「sfx-game-pin」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:sfx-game-pin）· 未改动
- `3d:bowling:sfx-game-roll` — CC0 1.0 — 「sfx-game-roll」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:sfx-game-roll）· 未改动
- `3d:bowling:sfx-game-spare` — CC0 1.0 — 「sfx-game-spare」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:sfx-game-spare）· 未改动
- `3d:bowling:sfx-game-strike` — CC0 1.0 — 「sfx-game-strike」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:sfx-game-strike）· 未改动
- `3d:bowling:sfx-ui-cancel` — CC0 1.0 — 「sfx-ui-cancel」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:sfx-ui-cancel）· 未改动
- `3d:bowling:sfx-ui-confirm` — CC0 1.0 — 「sfx-ui-confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:sfx-ui-confirm）· 未改动
- `3d:bowling:sfx-ui-countdown` — CC0 1.0 — 「sfx-ui-countdown」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:sfx-ui-countdown）· 未改动
- `3d:bowling:sfx-ui-error` — CC0 1.0 — 「sfx-ui-error」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:sfx-ui-error）· 未改动
- `3d:bowling:sfx-ui-go` — CC0 1.0 — 「sfx-ui-go」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:sfx-ui-go）· 未改动
- `3d:bowling:sfx-ui-lose` — CC0 1.0 — 「sfx-ui-lose」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:sfx-ui-lose）· 未改动
- `3d:bowling:sfx-ui-tap` — CC0 1.0 — 「sfx-ui-tap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:sfx-ui-tap）· 未改动
- `3d:bowling:sfx-ui-toggle` — CC0 1.0 — 「sfx-ui-toggle」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:sfx-ui-toggle）· 未改动
- `3d:bowling:sfx-ui-win` — CC0 1.0 — 「sfx-ui-win」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:bowling:sfx-ui-win）· 未改动
- `3d:bowling:bgm-neon-strike` — CC BY 4.0 — 「bgm-neon-strike」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:bowling:bgm-neon-strike）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:bowling:bgm-space-orbit` — CC BY 4.0 — 「bgm-space-orbit」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:bowling:bgm-space-orbit）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:bowling:bgm-wood-lounge` — CC BY 4.0 — 「bgm-wood-lounge」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:bowling:bgm-wood-lounge）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:bowling:intro` — CC BY 4.0 — 「保龄球道 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:bowling:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:bowling:intro-master` — CC BY 4.0 — 「保龄球道 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:bowling:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:bowling:outro` — CC BY 4.0 — 「保龄球道 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:bowling:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:bowling:transition` — CC BY 4.0 — 「保龄球道 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:bowling:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 密室开门（escape-room）— 53 件 · 16.73 MB

- `3d:escape-room:tex-escape-cabin-floor` — CC BY 4.0 — 「tex-escape-cabin-floor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:tex-escape-cabin-floor）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:escape-room:tex-escape-cabin-floor-normal` — CC0 1.0 — 「tex-escape-cabin-floor-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:tex-escape-cabin-floor-normal）· 未改动
- `3d:escape-room:tex-escape-cabin-wall` — CC BY 4.0 — 「tex-escape-cabin-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:tex-escape-cabin-wall）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:escape-room:tex-escape-cabin-wall-normal` — CC0 1.0 — 「tex-escape-cabin-wall-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:tex-escape-cabin-wall-normal）· 未改动
- `3d:escape-room:tex-escape-lab-floor` — CC BY 4.0 — 「tex-escape-lab-floor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:tex-escape-lab-floor）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:escape-room:tex-escape-lab-floor-normal` — CC0 1.0 — 「tex-escape-lab-floor-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:tex-escape-lab-floor-normal）· 未改动
- `3d:escape-room:tex-escape-lab-wall` — CC BY 4.0 — 「tex-escape-lab-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:tex-escape-lab-wall）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:escape-room:tex-escape-lab-wall-normal` — CC0 1.0 — 「tex-escape-lab-wall-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:tex-escape-lab-wall-normal）· 未改动
- `3d:escape-room:tex-escape-study-floor` — CC BY 4.0 — 「tex-escape-study-floor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:tex-escape-study-floor）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:escape-room:tex-escape-study-floor-normal` — CC0 1.0 — 「tex-escape-study-floor-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:tex-escape-study-floor-normal）· 未改动
- `3d:escape-room:tex-escape-study-wall` — CC BY 4.0 — 「tex-escape-study-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:tex-escape-study-wall）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:escape-room:tex-escape-study-wall-normal` — CC0 1.0 — 「tex-escape-study-wall-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:tex-escape-study-wall-normal）· 未改动
- `3d:escape-room:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:escape-room:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:escape-room:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:escape-room:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:escape-room:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:escape-room:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:escape-room:room-cabin` — CC BY 4.0 — 「room-cabin」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:room-cabin）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:escape-room:room-lab` — CC BY 4.0 — 「room-lab」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:room-lab）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:escape-room:room-study` — CC BY 4.0 — 「room-study」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:room-study）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:escape-room:sfx-game.blocked` — CC0 1.0 — 「sfx-game.blocked」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-game.blocked）· 未改动
- `3d:escape-room:sfx-game.clue` — CC0 1.0 — 「sfx-game.clue」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-game.clue）· 未改动
- `3d:escape-room:sfx-game.dial-ok` — CC0 1.0 — 「sfx-game.dial-ok」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-game.dial-ok）· 未改动
- `3d:escape-room:sfx-game.dial-tick` — CC0 1.0 — 「sfx-game.dial-tick」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-game.dial-tick）· 未改动
- `3d:escape-room:sfx-game.dial-wrong` — CC0 1.0 — 「sfx-game.dial-wrong」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-game.dial-wrong）· 未改动
- `3d:escape-room:sfx-game.door-locked` — CC0 1.0 — 「sfx-game.door-locked」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-game.door-locked）· 未改动
- `3d:escape-room:sfx-game.door-open` — CC0 1.0 — 「sfx-game.door-open」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-game.door-open）· 未改动
- `3d:escape-room:sfx-game.hint` — CC0 1.0 — 「sfx-game.hint」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-game.hint）· 未改动
- `3d:escape-room:sfx-game.lose` — CC0 1.0 — 「sfx-game.lose」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-game.lose）· 未改动
- `3d:escape-room:sfx-game.pickup` — CC0 1.0 — 「sfx-game.pickup」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-game.pickup）· 未改动
- `3d:escape-room:sfx-game.switch` — CC0 1.0 — 「sfx-game.switch」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-game.switch）· 未改动
- `3d:escape-room:sfx-game.switch-solved` — CC0 1.0 — 「sfx-game.switch-solved」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-game.switch-solved）· 未改动
- `3d:escape-room:sfx-game.switch-wrong` — CC0 1.0 — 「sfx-game.switch-wrong」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-game.switch-wrong）· 未改动
- `3d:escape-room:sfx-game.tick` — CC0 1.0 — 「sfx-game.tick」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-game.tick）· 未改动
- `3d:escape-room:sfx-game.use` — CC0 1.0 — 「sfx-game.use」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-game.use）· 未改动
- `3d:escape-room:sfx-game.win` — CC0 1.0 — 「sfx-game.win」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-game.win）· 未改动
- `3d:escape-room:sfx-ui.cancel` — CC0 1.0 — 「sfx-ui.cancel」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-ui.cancel）· 未改动
- `3d:escape-room:sfx-ui.confirm` — CC0 1.0 — 「sfx-ui.confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-ui.confirm）· 未改动
- `3d:escape-room:sfx-ui.countdown` — CC0 1.0 — 「sfx-ui.countdown」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-ui.countdown）· 未改动
- `3d:escape-room:sfx-ui.error` — CC0 1.0 — 「sfx-ui.error」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-ui.error）· 未改动
- `3d:escape-room:sfx-ui.go` — CC0 1.0 — 「sfx-ui.go」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-ui.go）· 未改动
- `3d:escape-room:sfx-ui.lose` — CC0 1.0 — 「sfx-ui.lose」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-ui.lose）· 未改动
- `3d:escape-room:sfx-ui.tap` — CC0 1.0 — 「sfx-ui.tap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-ui.tap）· 未改动
- `3d:escape-room:sfx-ui.toggle` — CC0 1.0 — 「sfx-ui.toggle」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-ui.toggle）· 未改动
- `3d:escape-room:sfx-ui.win` — CC0 1.0 — 「sfx-ui.win」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:escape-room:sfx-ui.win）· 未改动
- `3d:escape-room:bgm-cabin` — CC BY 4.0 — 「bgm-cabin」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:bgm-cabin）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:escape-room:bgm-lab` — CC BY 4.0 — 「bgm-lab」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:bgm-lab）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:escape-room:bgm-study` — CC BY 4.0 — 「bgm-study」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:bgm-study）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:escape-room:intro` — CC BY 4.0 — 「密室开门 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:escape-room:intro-master` — CC BY 4.0 — 「密室开门 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:escape-room:outro` — CC BY 4.0 — 「密室开门 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:escape-room:transition` — CC BY 4.0 — 「密室开门 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:escape-room:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 立体塔防（td3d）— 63 件 · 15.73 MB

- `3d:td3d:tex-td3d-grass-ground` — CC BY 4.0 — 「tex-td3d-grass-ground」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:tex-td3d-grass-ground）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:td3d:tex-td3d-grass-ground-normal` — CC0 1.0 — 「tex-td3d-grass-ground-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:tex-td3d-grass-ground-normal）· 未改动
- `3d:td3d:tex-td3d-grass-path` — CC BY 4.0 — 「tex-td3d-grass-path」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:tex-td3d-grass-path）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:td3d:tex-td3d-grass-path-normal` — CC0 1.0 — 「tex-td3d-grass-path-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:tex-td3d-grass-path-normal）· 未改动
- `3d:td3d:tex-td3d-lava-ground` — CC BY 4.0 — 「tex-td3d-lava-ground」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:tex-td3d-lava-ground）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:td3d:tex-td3d-lava-ground-normal` — CC0 1.0 — 「tex-td3d-lava-ground-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:tex-td3d-lava-ground-normal）· 未改动
- `3d:td3d:tex-td3d-lava-path` — CC BY 4.0 — 「tex-td3d-lava-path」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:tex-td3d-lava-path）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:td3d:tex-td3d-lava-path-normal` — CC0 1.0 — 「tex-td3d-lava-path-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:tex-td3d-lava-path-normal）· 未改动
- `3d:td3d:tex-td3d-snow-ground` — CC BY 4.0 — 「tex-td3d-snow-ground」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:tex-td3d-snow-ground）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:td3d:tex-td3d-snow-ground-normal` — CC0 1.0 — 「tex-td3d-snow-ground-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:tex-td3d-snow-ground-normal）· 未改动
- `3d:td3d:tex-td3d-snow-path` — CC BY 4.0 — 「tex-td3d-snow-path」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:tex-td3d-snow-path）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:td3d:tex-td3d-snow-path-normal` — CC0 1.0 — 「tex-td3d-snow-path-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:tex-td3d-snow-path-normal）· 未改动
- `3d:td3d:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:td3d:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:td3d:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:td3d:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:td3d:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:td3d:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:td3d:enemy-brute` — CC BY 4.0 — 「enemy-brute」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:enemy-brute）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:td3d:enemy-runner` — CC BY 4.0 — 「enemy-runner」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:enemy-runner）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:td3d:enemy-shaman` — CC BY 4.0 — 「enemy-shaman」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:enemy-shaman）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:td3d:enemy-shield` — CC BY 4.0 — 「enemy-shield」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:enemy-shield）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:td3d:enemy-slime` — CC BY 4.0 — 「enemy-slime」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:enemy-slime）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:td3d:enemy-splitter` — CC BY 4.0 — 「enemy-splitter」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:enemy-splitter）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:td3d:enemy-titan` — CC BY 4.0 — 「enemy-titan」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:enemy-titan）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:td3d:enemy-wisp` — CC BY 4.0 — 「enemy-wisp」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:enemy-wisp）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:td3d:env-grass` — CC BY 4.0 — 「env-grass」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:env-grass）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:td3d:env-lava` — CC BY 4.0 — 「env-lava」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:env-lava）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:td3d:env-snow` — CC BY 4.0 — 「env-snow」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:env-snow）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:td3d:tower-arrow` — CC BY 4.0 — 「tower-arrow」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:tower-arrow）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:td3d:tower-cannon` — CC BY 4.0 — 「tower-cannon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:tower-cannon）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:td3d:tower-flame` — CC BY 4.0 — 「tower-flame」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:tower-flame）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:td3d:tower-frost` — CC BY 4.0 — 「tower-frost」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:tower-frost）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:td3d:tower-tesla` — CC BY 4.0 — 「tower-tesla」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:tower-tesla）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:td3d:sfx-arrow` — CC0 1.0 — 「sfx-arrow」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-arrow）· 未改动
- `3d:td3d:sfx-build` — CC0 1.0 — 「sfx-build」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-build）· 未改动
- `3d:td3d:sfx-cannon` — CC0 1.0 — 「sfx-cannon」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-cannon）· 未改动
- `3d:td3d:sfx-defeat` — CC0 1.0 — 「sfx-defeat」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-defeat）· 未改动
- `3d:td3d:sfx-enemy.die` — CC0 1.0 — 「sfx-enemy.die」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-enemy.die）· 未改动
- `3d:td3d:sfx-flame` — CC0 1.0 — 「sfx-flame」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-flame）· 未改动
- `3d:td3d:sfx-frost` — CC0 1.0 — 「sfx-frost」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-frost）· 未改动
- `3d:td3d:sfx-gold` — CC0 1.0 — 「sfx-gold」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-gold）· 未改动
- `3d:td3d:sfx-hit` — CC0 1.0 — 「sfx-hit」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-hit）· 未改动
- `3d:td3d:sfx-leak` — CC0 1.0 — 「sfx-leak」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-leak）· 未改动
- `3d:td3d:sfx-sell` — CC0 1.0 — 「sfx-sell」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-sell）· 未改动
- `3d:td3d:sfx-tesla` — CC0 1.0 — 「sfx-tesla」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-tesla）· 未改动
- `3d:td3d:sfx-ui.cancel` — CC0 1.0 — 「sfx-ui.cancel」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-ui.cancel）· 未改动
- `3d:td3d:sfx-ui.confirm` — CC0 1.0 — 「sfx-ui.confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-ui.confirm）· 未改动
- `3d:td3d:sfx-ui.error` — CC0 1.0 — 「sfx-ui.error」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-ui.error）· 未改动
- `3d:td3d:sfx-ui.tap` — CC0 1.0 — 「sfx-ui.tap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-ui.tap）· 未改动
- `3d:td3d:sfx-ui.toggle` — CC0 1.0 — 「sfx-ui.toggle」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-ui.toggle）· 未改动
- `3d:td3d:sfx-upgrade` — CC0 1.0 — 「sfx-upgrade」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-upgrade）· 未改动
- `3d:td3d:sfx-victory` — CC0 1.0 — 「sfx-victory」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-victory）· 未改动
- `3d:td3d:sfx-wave.boss` — CC0 1.0 — 「sfx-wave.boss」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-wave.boss）· 未改动
- `3d:td3d:sfx-wave.clear` — CC0 1.0 — 「sfx-wave.clear」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-wave.clear）· 未改动
- `3d:td3d:sfx-wave.start` — CC0 1.0 — 「sfx-wave.start」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:td3d:sfx-wave.start）· 未改动
- `3d:td3d:bgm-grass` — CC BY 4.0 — 「bgm-grass」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:bgm-grass）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:td3d:bgm-lava` — CC BY 4.0 — 「bgm-lava」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:bgm-lava）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:td3d:bgm-snow` — CC BY 4.0 — 「bgm-snow」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:bgm-snow）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:td3d:intro` — CC BY 4.0 — 「立体塔防 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:td3d:intro-master` — CC BY 4.0 — 「立体塔防 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:td3d:outro` — CC BY 4.0 — 「立体塔防 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:td3d:transition` — CC BY 4.0 — 「立体塔防 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:td3d:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 台球清台（pool3d）— 79 件 · 21.25 MB

- `3d:pool3d:ball-0` — CC0 1.0 — 「ball-0」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:ball-0）· 未改动
- `3d:pool3d:ball-1` — CC0 1.0 — 「ball-1」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:ball-1）· 未改动
- `3d:pool3d:ball-10` — CC0 1.0 — 「ball-10」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:ball-10）· 未改动
- `3d:pool3d:ball-11` — CC0 1.0 — 「ball-11」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:ball-11）· 未改动
- `3d:pool3d:ball-12` — CC0 1.0 — 「ball-12」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:ball-12）· 未改动
- `3d:pool3d:ball-13` — CC0 1.0 — 「ball-13」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:ball-13）· 未改动
- `3d:pool3d:ball-14` — CC0 1.0 — 「ball-14」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:ball-14）· 未改动
- `3d:pool3d:ball-15` — CC0 1.0 — 「ball-15」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:ball-15）· 未改动
- `3d:pool3d:ball-2` — CC0 1.0 — 「ball-2」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:ball-2）· 未改动
- `3d:pool3d:ball-3` — CC0 1.0 — 「ball-3」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:ball-3）· 未改动
- `3d:pool3d:ball-4` — CC0 1.0 — 「ball-4」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:ball-4）· 未改动
- `3d:pool3d:ball-5` — CC0 1.0 — 「ball-5」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:ball-5）· 未改动
- `3d:pool3d:ball-6` — CC0 1.0 — 「ball-6」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:ball-6）· 未改动
- `3d:pool3d:ball-7` — CC0 1.0 — 「ball-7」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:ball-7）· 未改动
- `3d:pool3d:ball-8` — CC0 1.0 — 「ball-8」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:ball-8）· 未改动
- `3d:pool3d:ball-9` — CC0 1.0 — 「ball-9」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:ball-9）· 未改动
- `3d:pool3d:tex-pool3d-art-classic` — CC BY 4.0 — 「tex-pool3d-art-classic」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-art-classic）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:tex-pool3d-art-neon` — CC BY 4.0 — 「tex-pool3d-art-neon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-art-neon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:tex-pool3d-art-royal` — CC BY 4.0 — 「tex-pool3d-art-royal」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-art-royal）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:tex-pool3d-classic-cloth` — CC BY 4.0 — 「tex-pool3d-classic-cloth」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-classic-cloth）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:tex-pool3d-classic-cloth-normal` — CC0 1.0 — 「tex-pool3d-classic-cloth-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-classic-cloth-normal）· 未改动
- `3d:pool3d:tex-pool3d-classic-floor` — CC BY 4.0 — 「tex-pool3d-classic-floor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-classic-floor）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:tex-pool3d-classic-floor-normal` — CC0 1.0 — 「tex-pool3d-classic-floor-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-classic-floor-normal）· 未改动
- `3d:pool3d:tex-pool3d-classic-wall` — CC BY 4.0 — 「tex-pool3d-classic-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-classic-wall）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:tex-pool3d-classic-wall-normal` — CC0 1.0 — 「tex-pool3d-classic-wall-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-classic-wall-normal）· 未改动
- `3d:pool3d:tex-pool3d-classic-wood` — CC BY 4.0 — 「tex-pool3d-classic-wood」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-classic-wood）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:tex-pool3d-classic-wood-normal` — CC0 1.0 — 「tex-pool3d-classic-wood-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-classic-wood-normal）· 未改动
- `3d:pool3d:tex-pool3d-neon-cloth` — CC BY 4.0 — 「tex-pool3d-neon-cloth」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-neon-cloth）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:tex-pool3d-neon-cloth-normal` — CC0 1.0 — 「tex-pool3d-neon-cloth-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-neon-cloth-normal）· 未改动
- `3d:pool3d:tex-pool3d-neon-floor` — CC BY 4.0 — 「tex-pool3d-neon-floor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-neon-floor）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:tex-pool3d-neon-floor-normal` — CC0 1.0 — 「tex-pool3d-neon-floor-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-neon-floor-normal）· 未改动
- `3d:pool3d:tex-pool3d-neon-wall` — CC BY 4.0 — 「tex-pool3d-neon-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-neon-wall）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:tex-pool3d-neon-wall-normal` — CC0 1.0 — 「tex-pool3d-neon-wall-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-neon-wall-normal）· 未改动
- `3d:pool3d:tex-pool3d-neon-wood` — CC BY 4.0 — 「tex-pool3d-neon-wood」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-neon-wood）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:tex-pool3d-neon-wood-normal` — CC0 1.0 — 「tex-pool3d-neon-wood-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-neon-wood-normal）· 未改动
- `3d:pool3d:tex-pool3d-royal-cloth` — CC BY 4.0 — 「tex-pool3d-royal-cloth」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-royal-cloth）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:tex-pool3d-royal-cloth-normal` — CC0 1.0 — 「tex-pool3d-royal-cloth-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-royal-cloth-normal）· 未改动
- `3d:pool3d:tex-pool3d-royal-floor` — CC BY 4.0 — 「tex-pool3d-royal-floor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-royal-floor）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:tex-pool3d-royal-floor-normal` — CC0 1.0 — 「tex-pool3d-royal-floor-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-royal-floor-normal）· 未改动
- `3d:pool3d:tex-pool3d-royal-wall` — CC BY 4.0 — 「tex-pool3d-royal-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-royal-wall）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:tex-pool3d-royal-wall-normal` — CC0 1.0 — 「tex-pool3d-royal-wall-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-royal-wall-normal）· 未改动
- `3d:pool3d:tex-pool3d-royal-wood` — CC BY 4.0 — 「tex-pool3d-royal-wood」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-royal-wood）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:tex-pool3d-royal-wood-normal` — CC0 1.0 — 「tex-pool3d-royal-wood-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:tex-pool3d-royal-wood-normal）· 未改动
- `3d:pool3d:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:pool3d:chalk` — CC BY 4.0 — 「chalk」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:chalk）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:pool3d:cue` — CC BY 4.0 — 「cue」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:cue）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:pool3d:env-classic` — CC BY 4.0 — 「env-classic」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:env-classic）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:pool3d:env-neon` — CC BY 4.0 — 「env-neon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:env-neon）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:pool3d:env-royal` — CC BY 4.0 — 「env-royal」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:env-royal）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:pool3d:rack` — CC BY 4.0 — 「rack」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:rack）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:pool3d:table` — CC BY 4.0 — 「table」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:table）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:pool3d:trophy` — CC BY 4.0 — 「trophy」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:trophy）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:pool3d:sfx-ball` — CC0 1.0 — 「sfx-ball」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:sfx-ball）· 未改动
- `3d:pool3d:sfx-break` — CC0 1.0 — 「sfx-break」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:sfx-break）· 未改动
- `3d:pool3d:sfx-combo` — CC0 1.0 — 「sfx-combo」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:sfx-combo）· 未改动
- `3d:pool3d:sfx-cue` — CC0 1.0 — 「sfx-cue」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:sfx-cue）· 未改动
- `3d:pool3d:sfx-cushion` — CC0 1.0 — 「sfx-cushion」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:sfx-cushion）· 未改动
- `3d:pool3d:sfx-lose` — CC0 1.0 — 「sfx-lose」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:sfx-lose）· 未改动
- `3d:pool3d:sfx-pocket` — CC0 1.0 — 「sfx-pocket」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:sfx-pocket）· 未改动
- `3d:pool3d:sfx-scratch` — CC0 1.0 — 「sfx-scratch」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:sfx-scratch）· 未改动
- `3d:pool3d:sfx-tick` — CC0 1.0 — 「sfx-tick」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:sfx-tick）· 未改动
- `3d:pool3d:sfx-ui.cancel` — CC0 1.0 — 「sfx-ui.cancel」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:sfx-ui.cancel）· 未改动
- `3d:pool3d:sfx-ui.confirm` — CC0 1.0 — 「sfx-ui.confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:sfx-ui.confirm）· 未改动
- `3d:pool3d:sfx-ui.error` — CC0 1.0 — 「sfx-ui.error」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:sfx-ui.error）· 未改动
- `3d:pool3d:sfx-ui.tap` — CC0 1.0 — 「sfx-ui.tap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:sfx-ui.tap）· 未改动
- `3d:pool3d:sfx-ui.toggle` — CC0 1.0 — 「sfx-ui.toggle」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:sfx-ui.toggle）· 未改动
- `3d:pool3d:sfx-win` — CC0 1.0 — 「sfx-win」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:pool3d:sfx-win）· 未改动
- `3d:pool3d:bgm-classic` — CC BY 4.0 — 「bgm-classic」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:bgm-classic）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:pool3d:bgm-neon` — CC BY 4.0 — 「bgm-neon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:bgm-neon）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:pool3d:bgm-royal` — CC BY 4.0 — 「bgm-royal」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:bgm-royal）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:pool3d:intro` — CC BY 4.0 — 「台球清台 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:pool3d:intro-master` — CC BY 4.0 — 「台球清台 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:pool3d:outro` — CC BY 4.0 — 「台球清台 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:pool3d:transition` — CC BY 4.0 — 「台球清台 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:pool3d:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 迷你高尔夫（golf3d）— 71 件 · 21.91 MB

- `3d:golf3d:golf-ball-normal` — CC0 1.0 — 「golf-ball-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:golf-ball-normal）· 未改动
- `3d:golf3d:tex-golf3d-art-garden` — CC BY 4.0 — 「tex-golf3d-art-garden」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-art-garden）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:tex-golf3d-art-island` — CC BY 4.0 — 「tex-golf3d-art-island」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-art-island）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:tex-golf3d-art-space` — CC BY 4.0 — 「tex-golf3d-art-space」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-art-space）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:tex-golf3d-garden-fairway` — CC BY 4.0 — 「tex-golf3d-garden-fairway」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-garden-fairway）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:tex-golf3d-garden-fairway-normal` — CC0 1.0 — 「tex-golf3d-garden-fairway-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-garden-fairway-normal）· 未改动
- `3d:golf3d:tex-golf3d-garden-ground` — CC BY 4.0 — 「tex-golf3d-garden-ground」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-garden-ground）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:tex-golf3d-garden-ground-normal` — CC0 1.0 — 「tex-golf3d-garden-ground-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-garden-ground-normal）· 未改动
- `3d:golf3d:tex-golf3d-garden-rail` — CC BY 4.0 — 「tex-golf3d-garden-rail」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-garden-rail）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:tex-golf3d-garden-rail-normal` — CC0 1.0 — 「tex-golf3d-garden-rail-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-garden-rail-normal）· 未改动
- `3d:golf3d:tex-golf3d-garden-sand` — CC BY 4.0 — 「tex-golf3d-garden-sand」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-garden-sand）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:tex-golf3d-garden-sand-normal` — CC0 1.0 — 「tex-golf3d-garden-sand-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-garden-sand-normal）· 未改动
- `3d:golf3d:tex-golf3d-island-fairway` — CC BY 4.0 — 「tex-golf3d-island-fairway」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-island-fairway）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:tex-golf3d-island-fairway-normal` — CC0 1.0 — 「tex-golf3d-island-fairway-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-island-fairway-normal）· 未改动
- `3d:golf3d:tex-golf3d-island-ground` — CC BY 4.0 — 「tex-golf3d-island-ground」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-island-ground）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:tex-golf3d-island-ground-normal` — CC0 1.0 — 「tex-golf3d-island-ground-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-island-ground-normal）· 未改动
- `3d:golf3d:tex-golf3d-island-rail` — CC BY 4.0 — 「tex-golf3d-island-rail」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-island-rail）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:tex-golf3d-island-rail-normal` — CC0 1.0 — 「tex-golf3d-island-rail-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-island-rail-normal）· 未改动
- `3d:golf3d:tex-golf3d-island-sand` — CC BY 4.0 — 「tex-golf3d-island-sand」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-island-sand）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:tex-golf3d-island-sand-normal` — CC0 1.0 — 「tex-golf3d-island-sand-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-island-sand-normal）· 未改动
- `3d:golf3d:tex-golf3d-space-fairway` — CC BY 4.0 — 「tex-golf3d-space-fairway」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-space-fairway）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:tex-golf3d-space-fairway-normal` — CC0 1.0 — 「tex-golf3d-space-fairway-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-space-fairway-normal）· 未改动
- `3d:golf3d:tex-golf3d-space-ground` — CC BY 4.0 — 「tex-golf3d-space-ground」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-space-ground）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:tex-golf3d-space-ground-normal` — CC0 1.0 — 「tex-golf3d-space-ground-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-space-ground-normal）· 未改动
- `3d:golf3d:tex-golf3d-space-rail` — CC BY 4.0 — 「tex-golf3d-space-rail」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-space-rail）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:tex-golf3d-space-rail-normal` — CC0 1.0 — 「tex-golf3d-space-rail-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-space-rail-normal）· 未改动
- `3d:golf3d:tex-golf3d-space-sand` — CC BY 4.0 — 「tex-golf3d-space-sand」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-space-sand）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:tex-golf3d-space-sand-normal` — CC0 1.0 — 「tex-golf3d-space-sand-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:tex-golf3d-space-sand-normal）· 未改动
- `3d:golf3d:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:golf3d:ball` — CC BY 4.0 — 「ball」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:ball）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:golf3d:boost` — CC BY 4.0 — 「boost」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:boost）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:golf3d:bumper` — CC BY 4.0 — 「bumper」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:bumper）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:golf3d:corner` — CC BY 4.0 — 「corner」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:corner）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:golf3d:cup-flag` — CC BY 4.0 — 「cup-flag」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:cup-flag）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:golf3d:env-garden` — CC BY 4.0 — 「env-garden」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:env-garden）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:golf3d:env-island` — CC BY 4.0 — 「env-island」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:env-island）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:golf3d:env-space` — CC BY 4.0 — 「env-space」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:env-space）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:golf3d:green` — CC BY 4.0 — 「green」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:green）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:golf3d:mover` — CC BY 4.0 — 「mover」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:mover）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:golf3d:putter` — CC BY 4.0 — 「putter」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:putter）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:golf3d:rail` — CC BY 4.0 — 「rail」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:rail）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:golf3d:trophy` — CC BY 4.0 — 「trophy」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:trophy）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:golf3d:windmill` — CC BY 4.0 — 「windmill」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:windmill）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:golf3d:sfx-ace` — CC0 1.0 — 「sfx-ace」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:sfx-ace）· 未改动
- `3d:golf3d:sfx-birdie` — CC0 1.0 — 「sfx-birdie」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:sfx-birdie）· 未改动
- `3d:golf3d:sfx-boost` — CC0 1.0 — 「sfx-boost」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:sfx-boost）· 未改动
- `3d:golf3d:sfx-bumper` — CC0 1.0 — 「sfx-bumper」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:sfx-bumper）· 未改动
- `3d:golf3d:sfx-cup` — CC0 1.0 — 「sfx-cup」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:sfx-cup）· 未改动
- `3d:golf3d:sfx-lose` — CC0 1.0 — 「sfx-lose」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:sfx-lose）· 未改动
- `3d:golf3d:sfx-putt` — CC0 1.0 — 「sfx-putt」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:sfx-putt）· 未改动
- `3d:golf3d:sfx-sand` — CC0 1.0 — 「sfx-sand」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:sfx-sand）· 未改动
- `3d:golf3d:sfx-ui.cancel` — CC0 1.0 — 「sfx-ui.cancel」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:sfx-ui.cancel）· 未改动
- `3d:golf3d:sfx-ui.confirm` — CC0 1.0 — 「sfx-ui.confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:sfx-ui.confirm）· 未改动
- `3d:golf3d:sfx-ui.error` — CC0 1.0 — 「sfx-ui.error」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:sfx-ui.error）· 未改动
- `3d:golf3d:sfx-ui.tap` — CC0 1.0 — 「sfx-ui.tap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:sfx-ui.tap）· 未改动
- `3d:golf3d:sfx-ui.toggle` — CC0 1.0 — 「sfx-ui.toggle」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:sfx-ui.toggle）· 未改动
- `3d:golf3d:sfx-wall` — CC0 1.0 — 「sfx-wall」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:sfx-wall）· 未改动
- `3d:golf3d:sfx-water` — CC0 1.0 — 「sfx-water」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:sfx-water）· 未改动
- `3d:golf3d:sfx-win` — CC0 1.0 — 「sfx-win」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:golf3d:sfx-win）· 未改动
- `3d:golf3d:bgm-garden` — CC BY 4.0 — 「bgm-garden」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:bgm-garden）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:golf3d:bgm-island` — CC BY 4.0 — 「bgm-island」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:bgm-island）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:golf3d:bgm-space` — CC BY 4.0 — 「bgm-space」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:bgm-space）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:golf3d:intro` — CC BY 4.0 — 「迷你高尔夫 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:golf3d:intro-master` — CC BY 4.0 — 「迷你高尔夫 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:golf3d:outro` — CC BY 4.0 — 「迷你高尔夫 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:golf3d:transition` — CC BY 4.0 — 「迷你高尔夫 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:golf3d:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 立体音轨（rhythm3d）— 63 件 · 15.42 MB

- `3d:rhythm3d:tex-rhythm3d-art-cosmic` — CC BY 4.0 — 「tex-rhythm3d-art-cosmic」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-art-cosmic）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:tex-rhythm3d-art-cyber` — CC BY 4.0 — 「tex-rhythm3d-art-cyber」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-art-cyber）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:tex-rhythm3d-art-neon` — CC BY 4.0 — 「tex-rhythm3d-art-neon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-art-neon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:tex-rhythm3d-cosmic-floor` — CC BY 4.0 — 「tex-rhythm3d-cosmic-floor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-cosmic-floor）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:tex-rhythm3d-cosmic-floor-normal` — CC0 1.0 — 「tex-rhythm3d-cosmic-floor-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-cosmic-floor-normal）· 未改动
- `3d:rhythm3d:tex-rhythm3d-cosmic-lane` — CC BY 4.0 — 「tex-rhythm3d-cosmic-lane」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-cosmic-lane）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:tex-rhythm3d-cosmic-lane-normal` — CC0 1.0 — 「tex-rhythm3d-cosmic-lane-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-cosmic-lane-normal）· 未改动
- `3d:rhythm3d:tex-rhythm3d-cosmic-wall` — CC BY 4.0 — 「tex-rhythm3d-cosmic-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-cosmic-wall）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:tex-rhythm3d-cosmic-wall-normal` — CC0 1.0 — 「tex-rhythm3d-cosmic-wall-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-cosmic-wall-normal）· 未改动
- `3d:rhythm3d:tex-rhythm3d-cyber-floor` — CC BY 4.0 — 「tex-rhythm3d-cyber-floor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-cyber-floor）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:tex-rhythm3d-cyber-floor-normal` — CC0 1.0 — 「tex-rhythm3d-cyber-floor-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-cyber-floor-normal）· 未改动
- `3d:rhythm3d:tex-rhythm3d-cyber-lane` — CC BY 4.0 — 「tex-rhythm3d-cyber-lane」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-cyber-lane）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:tex-rhythm3d-cyber-lane-normal` — CC0 1.0 — 「tex-rhythm3d-cyber-lane-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-cyber-lane-normal）· 未改动
- `3d:rhythm3d:tex-rhythm3d-cyber-wall` — CC BY 4.0 — 「tex-rhythm3d-cyber-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-cyber-wall）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:tex-rhythm3d-cyber-wall-normal` — CC0 1.0 — 「tex-rhythm3d-cyber-wall-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-cyber-wall-normal）· 未改动
- `3d:rhythm3d:tex-rhythm3d-neon-floor` — CC BY 4.0 — 「tex-rhythm3d-neon-floor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-neon-floor）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:tex-rhythm3d-neon-floor-normal` — CC0 1.0 — 「tex-rhythm3d-neon-floor-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-neon-floor-normal）· 未改动
- `3d:rhythm3d:tex-rhythm3d-neon-lane` — CC BY 4.0 — 「tex-rhythm3d-neon-lane」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-neon-lane）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:tex-rhythm3d-neon-lane-normal` — CC0 1.0 — 「tex-rhythm3d-neon-lane-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-neon-lane-normal）· 未改动
- `3d:rhythm3d:tex-rhythm3d-neon-wall` — CC BY 4.0 — 「tex-rhythm3d-neon-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-neon-wall）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:tex-rhythm3d-neon-wall-normal` — CC0 1.0 — 「tex-rhythm3d-neon-wall-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:tex-rhythm3d-neon-wall-normal）· 未改动
- `3d:rhythm3d:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rhythm3d:env-cosmic` — CC BY 4.0 — 「env-cosmic」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:env-cosmic）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rhythm3d:env-cyber` — CC BY 4.0 — 「env-cyber」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:env-cyber）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rhythm3d:env-neon` — CC BY 4.0 — 「env-neon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:env-neon）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rhythm3d:eq-bar` — CC BY 4.0 — 「eq-bar」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:eq-bar）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rhythm3d:gold-note` — CC BY 4.0 — 「gold-note」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:gold-note）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rhythm3d:judge-line` — CC BY 4.0 — 「judge-line」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:judge-line）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rhythm3d:lane` — CC BY 4.0 — 「lane」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:lane）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rhythm3d:note` — CC BY 4.0 — 「note」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:note）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rhythm3d:ring` — CC BY 4.0 — 「ring」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:ring）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rhythm3d:speaker` — CC BY 4.0 — 「speaker」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:speaker）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rhythm3d:stage` — CC BY 4.0 — 「stage」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:stage）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rhythm3d:trophy` — CC BY 4.0 — 「trophy」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:trophy）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rhythm3d:truss` — CC BY 4.0 — 「truss」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:truss）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rhythm3d:sfx-combo` — CC0 1.0 — 「sfx-combo」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:sfx-combo）· 未改动
- `3d:rhythm3d:sfx-count` — CC0 1.0 — 「sfx-count」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:sfx-count）· 未改动
- `3d:rhythm3d:sfx-empty` — CC0 1.0 — 「sfx-empty」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:sfx-empty）· 未改动
- `3d:rhythm3d:sfx-fail` — CC0 1.0 — 「sfx-fail」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:sfx-fail）· 未改动
- `3d:rhythm3d:sfx-go` — CC0 1.0 — 「sfx-go」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:sfx-go）· 未改动
- `3d:rhythm3d:sfx-gold` — CC0 1.0 — 「sfx-gold」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:sfx-gold）· 未改动
- `3d:rhythm3d:sfx-hit-good` — CC0 1.0 — 「sfx-hit-good」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:sfx-hit-good）· 未改动
- `3d:rhythm3d:sfx-hit-great` — CC0 1.0 — 「sfx-hit-great」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:sfx-hit-great）· 未改动
- `3d:rhythm3d:sfx-hit-perfect` — CC0 1.0 — 「sfx-hit-perfect」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:sfx-hit-perfect）· 未改动
- `3d:rhythm3d:sfx-life-lost` — CC0 1.0 — 「sfx-life-lost」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:sfx-life-lost）· 未改动
- `3d:rhythm3d:sfx-miss` — CC0 1.0 — 「sfx-miss」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:sfx-miss）· 未改动
- `3d:rhythm3d:sfx-ui-cancel` — CC0 1.0 — 「sfx-ui-cancel」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:sfx-ui-cancel）· 未改动
- `3d:rhythm3d:sfx-ui-confirm` — CC0 1.0 — 「sfx-ui-confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:sfx-ui-confirm）· 未改动
- `3d:rhythm3d:sfx-ui-tap` — CC0 1.0 — 「sfx-ui-tap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:sfx-ui-tap）· 未改动
- `3d:rhythm3d:sfx-ui-toggle` — CC0 1.0 — 「sfx-ui-toggle」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:sfx-ui-toggle）· 未改动
- `3d:rhythm3d:sfx-win` — CC0 1.0 — 「sfx-win」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:sfx-win）· 未改动
- `3d:rhythm3d:bgm-cyber-drift` — CC0 1.0 — 「bgm-cyber-drift」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:bgm-cyber-drift）· 未改动
- `3d:rhythm3d:bgm-neon-pulse` — CC0 1.0 — 「bgm-neon-pulse」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:bgm-neon-pulse）· 未改动
- `3d:rhythm3d:bgm-starlight-rush` — CC0 1.0 — 「bgm-starlight-rush」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:bgm-starlight-rush）· 未改动
- `3d:rhythm3d:intro` — CC BY 4.0 — 「立体音轨 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:rhythm3d:intro-master` — CC BY 4.0 — 「立体音轨 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:rhythm3d:outro` — CC BY 4.0 — 「立体音轨 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:rhythm3d:transition` — CC BY 4.0 — 「立体音轨 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rhythm3d:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 房间装扮（room-decor）— 83 件 · 11.85 MB

- `3d:room-decor:tex-roomdecor-art-a` — CC BY 4.0 — 「tex-roomdecor-art-a」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tex-roomdecor-art-a）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:room-decor:tex-roomdecor-art-b` — CC BY 4.0 — 「tex-roomdecor-art-b」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tex-roomdecor-art-b）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:room-decor:tex-roomdecor-art-c` — CC BY 4.0 — 「tex-roomdecor-art-c」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tex-roomdecor-art-c）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:room-decor:tex-roomdecor-art-d` — CC BY 4.0 — 「tex-roomdecor-art-d」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tex-roomdecor-art-d）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:room-decor:tex-roomdecor-floor-oak` — CC BY 4.0 — 「tex-roomdecor-floor-oak」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tex-roomdecor-floor-oak）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:room-decor:tex-roomdecor-floor-oak-normal` — CC0 1.0 — 「tex-roomdecor-floor-oak-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tex-roomdecor-floor-oak-normal）· 未改动
- `3d:room-decor:tex-roomdecor-floor-terrazzo` — CC BY 4.0 — 「tex-roomdecor-floor-terrazzo」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tex-roomdecor-floor-terrazzo）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:room-decor:tex-roomdecor-floor-terrazzo-normal` — CC0 1.0 — 「tex-roomdecor-floor-terrazzo-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tex-roomdecor-floor-terrazzo-normal）· 未改动
- `3d:room-decor:tex-roomdecor-floor-walnut` — CC BY 4.0 — 「tex-roomdecor-floor-walnut」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tex-roomdecor-floor-walnut）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:room-decor:tex-roomdecor-floor-walnut-normal` — CC0 1.0 — 「tex-roomdecor-floor-walnut-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tex-roomdecor-floor-walnut-normal）· 未改动
- `3d:room-decor:tex-roomdecor-wall-cream` — CC BY 4.0 — 「tex-roomdecor-wall-cream」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tex-roomdecor-wall-cream）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:room-decor:tex-roomdecor-wall-cream-normal` — CC0 1.0 — 「tex-roomdecor-wall-cream-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tex-roomdecor-wall-cream-normal）· 未改动
- `3d:room-decor:tex-roomdecor-wall-dusk` — CC BY 4.0 — 「tex-roomdecor-wall-dusk」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tex-roomdecor-wall-dusk）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:room-decor:tex-roomdecor-wall-dusk-normal` — CC0 1.0 — 「tex-roomdecor-wall-dusk-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tex-roomdecor-wall-dusk-normal）· 未改动
- `3d:room-decor:tex-roomdecor-wall-sage` — CC BY 4.0 — 「tex-roomdecor-wall-sage」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tex-roomdecor-wall-sage）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:room-decor:tex-roomdecor-wall-sage-normal` — CC0 1.0 — 「tex-roomdecor-wall-sage-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tex-roomdecor-wall-sage-normal）· 未改动
- `3d:room-decor:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:room-decor:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:room-decor:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:room-decor:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:room-decor:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:room-decor:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:room-decor:armchair` — CC BY 4.0 — 「armchair」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:armchair）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:beanbag` — CC BY 4.0 — 「beanbag」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:beanbag）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:bed-cozy` — CC BY 4.0 — 「bed-cozy」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:bed-cozy）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:bench-window` — CC BY 4.0 — 「bench-window」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:bench-window）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:bookshelf` — CC BY 4.0 — 「bookshelf」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:bookshelf）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:cabinet-low` — CC BY 4.0 — 「cabinet-low」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:cabinet-low）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:cabinet-round` — CC BY 4.0 — 「cabinet-round」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:cabinet-round）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:cactus` — CC BY 4.0 — 「cactus」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:cactus）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:candle-set` — CC BY 4.0 — 「candle-set」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:candle-set）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:coffee-table` — CC BY 4.0 — 「coffee-table」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:coffee-table）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:desk-study` — CC BY 4.0 — 「desk-study」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:desk-study）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:dining-chair` — CC BY 4.0 — 「dining-chair」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:dining-chair）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:dining-table` — CC BY 4.0 — 「dining-table」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:dining-table）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:fiddle-leaf` — CC BY 4.0 — 「fiddle-leaf」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:fiddle-leaf）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:floor-lamp` — CC BY 4.0 — 「floor-lamp」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:floor-lamp）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:flower-vase` — CC BY 4.0 — 「flower-vase」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:flower-vase）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:hanging-plant` — CC BY 4.0 — 「hanging-plant」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:hanging-plant）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:mirror-round` — CC BY 4.0 — 「mirror-round」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:mirror-round）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:monstera` — CC BY 4.0 — 「monstera」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:monstera）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:painting-a` — CC BY 4.0 — 「painting-a」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:painting-a）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:painting-b` — CC BY 4.0 — 「painting-b」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:painting-b）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:painting-c` — CC BY 4.0 — 「painting-c」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:painting-c）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:painting-d` — CC BY 4.0 — 「painting-d」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:painting-d）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:pendant-lamp` — CC BY 4.0 — 「pendant-lamp」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:pendant-lamp）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:room-shell` — CC BY 4.0 — 「room-shell」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:room-shell）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:rug-checker` — CC BY 4.0 — 「rug-checker」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:rug-checker）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:rug-rect` — CC BY 4.0 — 「rug-rect」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:rug-rect）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:rug-round` — CC BY 4.0 — 「rug-round」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:rug-round）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:side-table` — CC BY 4.0 — 「side-table」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:side-table）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:sofa-cozy` — CC BY 4.0 — 「sofa-cozy」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sofa-cozy）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:stool` — CC BY 4.0 — 「stool」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:stool）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:string-lights` — CC BY 4.0 — 「string-lights」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:string-lights）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:table-lamp` — CC BY 4.0 — 「table-lamp」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:table-lamp）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:tv-stand` — CC BY 4.0 — 「tv-stand」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:tv-stand）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:wall-clock` — CC BY 4.0 — 「wall-clock」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:wall-clock）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:wall-sconce` — CC BY 4.0 — 「wall-sconce」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:wall-sconce）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:wall-shelf` — CC BY 4.0 — 「wall-shelf」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:wall-shelf）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:wardrobe` — CC BY 4.0 — 「wardrobe」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:wardrobe）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:room-decor:sfx-color` — CC0 1.0 — 「sfx-color」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sfx-color）· 未改动
- `3d:room-decor:sfx-daynight` — CC0 1.0 — 「sfx-daynight」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sfx-daynight）· 未改动
- `3d:room-decor:sfx-delete` — CC0 1.0 — 「sfx-delete」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sfx-delete）· 未改动
- `3d:room-decor:sfx-error` — CC0 1.0 — 「sfx-error」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sfx-error）· 未改动
- `3d:room-decor:sfx-floor` — CC0 1.0 — 「sfx-floor」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sfx-floor）· 未改动
- `3d:room-decor:sfx-photo` — CC0 1.0 — 「sfx-photo」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sfx-photo）· 未改动
- `3d:room-decor:sfx-pick` — CC0 1.0 — 「sfx-pick」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sfx-pick）· 未改动
- `3d:room-decor:sfx-place` — CC0 1.0 — 「sfx-place」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sfx-place）· 未改动
- `3d:room-decor:sfx-rotate` — CC0 1.0 — 「sfx-rotate」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sfx-rotate）· 未改动
- `3d:room-decor:sfx-star` — CC0 1.0 — 「sfx-star」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sfx-star）· 未改动
- `3d:room-decor:sfx-task-complete` — CC0 1.0 — 「sfx-task-complete」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sfx-task-complete）· 未改动
- `3d:room-decor:sfx-ui-cancel` — CC0 1.0 — 「sfx-ui-cancel」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sfx-ui-cancel）· 未改动
- `3d:room-decor:sfx-ui-confirm` — CC0 1.0 — 「sfx-ui-confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sfx-ui-confirm）· 未改动
- `3d:room-decor:sfx-ui-tap` — CC0 1.0 — 「sfx-ui-tap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sfx-ui-tap）· 未改动
- `3d:room-decor:sfx-ui-toggle` — CC0 1.0 — 「sfx-ui-toggle」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sfx-ui-toggle）· 未改动
- `3d:room-decor:sfx-wallpaper` — CC0 1.0 — 「sfx-wallpaper」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:room-decor:sfx-wallpaper）· 未改动
- `3d:room-decor:bgm-cream-morning` — CC BY 4.0 — 「bgm-cream-morning」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:bgm-cream-morning）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:room-decor:bgm-dusk-lounge` — CC BY 4.0 — 「bgm-dusk-lounge」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:bgm-dusk-lounge）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:room-decor:bgm-sage-garden` — CC BY 4.0 — 「bgm-sage-garden」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:bgm-sage-garden）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:room-decor:intro` — CC BY 4.0 — 「房间装扮 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:room-decor:intro-master` — CC BY 4.0 — 「房间装扮 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:room-decor:outro` — CC BY 4.0 — 「房间装扮 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:room-decor:transition` — CC BY 4.0 — 「房间装扮 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:room-decor:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 迷你卡丁（kart-lap）— 63 件 · 12.64 MB

- `3d:kart-lap:tex-kartlap-banner-coast` — CC BY 4.0 — 「tex-kartlap-banner-coast」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:tex-kartlap-banner-coast）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:kart-lap:tex-kartlap-banner-neon` — CC BY 4.0 — 「tex-kartlap-banner-neon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:tex-kartlap-banner-neon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:kart-lap:tex-kartlap-banner-snow` — CC BY 4.0 — 「tex-kartlap-banner-snow」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:tex-kartlap-banner-snow）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:kart-lap:tex-kartlap-road-coast` — CC BY 4.0 — 「tex-kartlap-road-coast」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:tex-kartlap-road-coast）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:kart-lap:tex-kartlap-road-coast-normal` — CC0 1.0 — 「tex-kartlap-road-coast-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:tex-kartlap-road-coast-normal）· 未改动
- `3d:kart-lap:tex-kartlap-road-neon` — CC BY 4.0 — 「tex-kartlap-road-neon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:tex-kartlap-road-neon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:kart-lap:tex-kartlap-road-neon-normal` — CC0 1.0 — 「tex-kartlap-road-neon-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:tex-kartlap-road-neon-normal）· 未改动
- `3d:kart-lap:tex-kartlap-road-snow` — CC BY 4.0 — 「tex-kartlap-road-snow」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:tex-kartlap-road-snow）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:kart-lap:tex-kartlap-road-snow-normal` — CC0 1.0 — 「tex-kartlap-road-snow-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:tex-kartlap-road-snow-normal）· 未改动
- `3d:kart-lap:tex-kartlap-sky-coast` — CC BY 4.0 — 「tex-kartlap-sky-coast」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:tex-kartlap-sky-coast）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:kart-lap:tex-kartlap-sky-neon` — CC BY 4.0 — 「tex-kartlap-sky-neon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:tex-kartlap-sky-neon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:kart-lap:tex-kartlap-sky-snow` — CC BY 4.0 — 「tex-kartlap-sky-snow」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:tex-kartlap-sky-snow）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:kart-lap:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:kart-lap:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:kart-lap:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:kart-lap:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:kart-lap:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:kart-lap:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:kart-lap:beach-umbrella` — CC BY 4.0 — 「beach-umbrella」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:beach-umbrella）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:billboard` — CC BY 4.0 — 「billboard」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:billboard）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:cone` — CC BY 4.0 — 「cone」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:cone）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:flag` — CC BY 4.0 — 「flag」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:flag）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:grandstand` — CC BY 4.0 — 「grandstand」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:grandstand）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:holo-sign` — CC BY 4.0 — 「holo-sign」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:holo-sign）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:kart` — CC BY 4.0 — 「kart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:kart）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:lighthouse` — CC BY 4.0 — 「lighthouse」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:lighthouse）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:mountain` — CC BY 4.0 — 「mountain」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:mountain）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:neon-arch` — CC BY 4.0 — 「neon-arch」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:neon-arch）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:neon-tower-a` — CC BY 4.0 — 「neon-tower-a」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:neon-tower-a）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:neon-tower-b` — CC BY 4.0 — 「neon-tower-b」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:neon-tower-b）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:palm` — CC BY 4.0 — 「palm」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:palm）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:snow-crystal` — CC BY 4.0 — 「snow-crystal」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:snow-crystal）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:snow-lodge` — CC BY 4.0 — 「snow-lodge」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:snow-lodge）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:snow-pine` — CC BY 4.0 — 「snow-pine」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:snow-pine）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:snow-rock` — CC BY 4.0 — 「snow-rock」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:snow-rock）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:snowman` — CC BY 4.0 — 「snowman」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:snowman）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:start-arch` — CC BY 4.0 — 「start-arch」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:start-arch）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:streetlight` — CC BY 4.0 — 「streetlight」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:streetlight）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:surfboard` — CC BY 4.0 — 「surfboard」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:surfboard）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:tire-stack` — CC BY 4.0 — 「tire-stack」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:tire-stack）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:kart-lap:sfx-boost` — CC0 1.0 — 「sfx-boost」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:sfx-boost）· 未改动
- `3d:kart-lap:sfx-bump` — CC0 1.0 — 「sfx-bump」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:sfx-bump）· 未改动
- `3d:kart-lap:sfx-countdown` — CC0 1.0 — 「sfx-countdown」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:sfx-countdown）· 未改动
- `3d:kart-lap:sfx-drift` — CC0 1.0 — 「sfx-drift」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:sfx-drift）· 未改动
- `3d:kart-lap:sfx-drift-boost` — CC0 1.0 — 「sfx-drift-boost」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:sfx-drift-boost）· 未改动
- `3d:kart-lap:sfx-engine` — CC0 1.0 — 「sfx-engine」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:sfx-engine）· 未改动
- `3d:kart-lap:sfx-final-lap` — CC0 1.0 — 「sfx-final-lap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:sfx-final-lap）· 未改动
- `3d:kart-lap:sfx-go` — CC0 1.0 — 「sfx-go」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:sfx-go）· 未改动
- `3d:kart-lap:sfx-lap` — CC0 1.0 — 「sfx-lap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:sfx-lap）· 未改动
- `3d:kart-lap:sfx-lose` — CC0 1.0 — 「sfx-lose」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:sfx-lose）· 未改动
- `3d:kart-lap:sfx-star` — CC0 1.0 — 「sfx-star」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:sfx-star）· 未改动
- `3d:kart-lap:sfx-ui-cancel` — CC0 1.0 — 「sfx-ui-cancel」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:sfx-ui-cancel）· 未改动
- `3d:kart-lap:sfx-ui-confirm` — CC0 1.0 — 「sfx-ui-confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:sfx-ui-confirm）· 未改动
- `3d:kart-lap:sfx-ui-tap` — CC0 1.0 — 「sfx-ui-tap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:sfx-ui-tap）· 未改动
- `3d:kart-lap:sfx-wall` — CC0 1.0 — 「sfx-wall」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:sfx-wall）· 未改动
- `3d:kart-lap:sfx-win` — CC0 1.0 — 「sfx-win」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:sfx-win）· 未改动
- `3d:kart-lap:bgm-coast-breeze` — CC BY 4.0 — 「bgm-coast-breeze」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:bgm-coast-breeze）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:kart-lap:bgm-frost-drift` — CC BY 4.0 — 「bgm-frost-drift」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:bgm-frost-drift）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:kart-lap:bgm-neon-pulse` — CC BY 4.0 — 「bgm-neon-pulse」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:bgm-neon-pulse）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:kart-lap:intro` — CC BY 4.0 — 「迷你卡丁 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:kart-lap:intro-master` — CC BY 4.0 — 「迷你卡丁 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:kart-lap:outro` — CC BY 4.0 — 「迷你卡丁 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:kart-lap:transition` — CC BY 4.0 — 「迷你卡丁 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:kart-lap:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 放置小矿（idle-mine3d）— 63 件 · 15.16 MB

- `3d:idle-mine3d:tex-idlemine-cave-crystal` — CC BY 4.0 — 「tex-idlemine-cave-crystal」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:tex-idlemine-cave-crystal）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:idle-mine3d:tex-idlemine-cave-gold` — CC BY 4.0 — 「tex-idlemine-cave-gold」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:tex-idlemine-cave-gold）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:idle-mine3d:tex-idlemine-cave-lava` — CC BY 4.0 — 「tex-idlemine-cave-lava」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:tex-idlemine-cave-lava）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:idle-mine3d:tex-idlemine-gem-crystal` — CC BY 4.0 — 「tex-idlemine-gem-crystal」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:tex-idlemine-gem-crystal）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:idle-mine3d:tex-idlemine-gem-gold` — CC BY 4.0 — 「tex-idlemine-gem-gold」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:tex-idlemine-gem-gold）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:idle-mine3d:tex-idlemine-gem-lava` — CC BY 4.0 — 「tex-idlemine-gem-lava」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:tex-idlemine-gem-lava）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:idle-mine3d:tex-idlemine-wall-crystal` — CC BY 4.0 — 「tex-idlemine-wall-crystal」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:tex-idlemine-wall-crystal）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:idle-mine3d:tex-idlemine-wall-crystal-normal` — CC0 1.0 — 「tex-idlemine-wall-crystal-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:tex-idlemine-wall-crystal-normal）· 未改动
- `3d:idle-mine3d:tex-idlemine-wall-gold` — CC BY 4.0 — 「tex-idlemine-wall-gold」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:tex-idlemine-wall-gold）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:idle-mine3d:tex-idlemine-wall-gold-normal` — CC0 1.0 — 「tex-idlemine-wall-gold-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:tex-idlemine-wall-gold-normal）· 未改动
- `3d:idle-mine3d:tex-idlemine-wall-lava` — CC BY 4.0 — 「tex-idlemine-wall-lava」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:tex-idlemine-wall-lava）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:idle-mine3d:tex-idlemine-wall-lava-normal` — CC0 1.0 — 「tex-idlemine-wall-lava-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:tex-idlemine-wall-lava-normal）· 未改动
- `3d:idle-mine3d:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:idle-mine3d:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:idle-mine3d:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:idle-mine3d:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:idle-mine3d:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:idle-mine3d:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:idle-mine3d:barrel` — CC BY 4.0 — 「barrel」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:barrel）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:cave-post` — CC BY 4.0 — 「cave-post」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:cave-post）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:crate` — CC BY 4.0 — 「crate」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:crate）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:crystal-cluster` — CC BY 4.0 — 「crystal-cluster」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:crystal-cluster）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:gold-pile` — CC BY 4.0 — 「gold-pile」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:gold-pile）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:ladder` — CC BY 4.0 — 「ladder」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:ladder）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:lantern` — CC BY 4.0 — 「lantern」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:lantern）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:lift` — CC BY 4.0 — 「lift」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:lift）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:mine-cart` — CC BY 4.0 — 「mine-cart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:mine-cart）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:miner` — CC BY 4.0 — 「miner」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:miner）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:ore-vein-crystal` — CC BY 4.0 — 「ore-vein-crystal」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:ore-vein-crystal）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:ore-vein-gold` — CC BY 4.0 — 「ore-vein-gold」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:ore-vein-gold）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:ore-vein-lava` — CC BY 4.0 — 「ore-vein-lava」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:ore-vein-lava）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:pickaxe` — CC BY 4.0 — 「pickaxe」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:pickaxe）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:rail-segment` — CC BY 4.0 — 「rail-segment」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:rail-segment）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:rock-a` — CC BY 4.0 — 「rock-a」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:rock-a）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:rock-b` — CC BY 4.0 — 「rock-b」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:rock-b）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:signpost` — CC BY 4.0 — 「signpost」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:signpost）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:stalagmite` — CC BY 4.0 — 「stalagmite」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:stalagmite）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:support-frame` — CC BY 4.0 — 「support-frame」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:support-frame）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:torch` — CC BY 4.0 — 「torch」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:torch）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:track-stop` — CC BY 4.0 — 「track-stop」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:track-stop）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:idle-mine3d:sfx-break` — CC0 1.0 — 「sfx-break」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:sfx-break）· 未改动
- `3d:idle-mine3d:sfx-buy` — CC0 1.0 — 「sfx-buy」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:sfx-buy）· 未改动
- `3d:idle-mine3d:sfx-cart` — CC0 1.0 — 「sfx-cart」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:sfx-cart）· 未改动
- `3d:idle-mine3d:sfx-crit` — CC0 1.0 — 「sfx-crit」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:sfx-crit）· 未改动
- `3d:idle-mine3d:sfx-deny` — CC0 1.0 — 「sfx-deny」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:sfx-deny）· 未改动
- `3d:idle-mine3d:sfx-gem` — CC0 1.0 — 「sfx-gem」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:sfx-gem）· 未改动
- `3d:idle-mine3d:sfx-layer` — CC0 1.0 — 「sfx-layer」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:sfx-layer）· 未改动
- `3d:idle-mine3d:sfx-lose` — CC0 1.0 — 「sfx-lose」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:sfx-lose）· 未改动
- `3d:idle-mine3d:sfx-offline` — CC0 1.0 — 「sfx-offline」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:sfx-offline）· 未改动
- `3d:idle-mine3d:sfx-star` — CC0 1.0 — 「sfx-star」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:sfx-star）· 未改动
- `3d:idle-mine3d:sfx-tap` — CC0 1.0 — 「sfx-tap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:sfx-tap）· 未改动
- `3d:idle-mine3d:sfx-timeup` — CC0 1.0 — 「sfx-timeup」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:sfx-timeup）· 未改动
- `3d:idle-mine3d:sfx-ui-cancel` — CC0 1.0 — 「sfx-ui-cancel」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:sfx-ui-cancel）· 未改动
- `3d:idle-mine3d:sfx-ui-confirm` — CC0 1.0 — 「sfx-ui-confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:sfx-ui-confirm）· 未改动
- `3d:idle-mine3d:sfx-ui-tap` — CC0 1.0 — 「sfx-ui-tap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:sfx-ui-tap）· 未改动
- `3d:idle-mine3d:sfx-win` — CC0 1.0 — 「sfx-win」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:sfx-win）· 未改动
- `3d:idle-mine3d:bgm-crystal-cavern` — CC BY 4.0 — 「bgm-crystal-cavern」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:bgm-crystal-cavern）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:idle-mine3d:bgm-gold-gulch` — CC BY 4.0 — 「bgm-gold-gulch」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:bgm-gold-gulch）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:idle-mine3d:bgm-magma-deep` — CC BY 4.0 — 「bgm-magma-deep」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:bgm-magma-deep）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:idle-mine3d:intro` — CC BY 4.0 — 「放置小矿 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:idle-mine3d:intro-master` — CC BY 4.0 — 「放置小矿 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:idle-mine3d:outro` — CC BY 4.0 — 「放置小矿 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:idle-mine3d:transition` — CC BY 4.0 — 「放置小矿 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:idle-mine3d:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 找物房间（hidden3d）— 80 件 · 14.70 MB

- `3d:hidden3d:tex-hidden-attic-floor` — CC BY 4.0 — 「tex-hidden-attic-floor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:tex-hidden-attic-floor）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hidden3d:tex-hidden-attic-mural` — CC BY 4.0 — 「tex-hidden-attic-mural」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:tex-hidden-attic-mural）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hidden3d:tex-hidden-attic-wall` — CC BY 4.0 — 「tex-hidden-attic-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:tex-hidden-attic-wall）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hidden3d:tex-hidden-attic-wall-normal` — CC0 1.0 — 「tex-hidden-attic-wall-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:tex-hidden-attic-wall-normal）· 未改动
- `3d:hidden3d:tex-hidden-sub-floor` — CC BY 4.0 — 「tex-hidden-sub-floor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:tex-hidden-sub-floor）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hidden3d:tex-hidden-sub-mural` — CC BY 4.0 — 「tex-hidden-sub-mural」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:tex-hidden-sub-mural）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hidden3d:tex-hidden-sub-wall` — CC BY 4.0 — 「tex-hidden-sub-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:tex-hidden-sub-wall）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hidden3d:tex-hidden-sub-wall-normal` — CC0 1.0 — 「tex-hidden-sub-wall-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:tex-hidden-sub-wall-normal）· 未改动
- `3d:hidden3d:tex-hidden-toys-floor` — CC BY 4.0 — 「tex-hidden-toys-floor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:tex-hidden-toys-floor）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hidden3d:tex-hidden-toys-mural` — CC BY 4.0 — 「tex-hidden-toys-mural」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:tex-hidden-toys-mural）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hidden3d:tex-hidden-toys-wall` — CC BY 4.0 — 「tex-hidden-toys-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:tex-hidden-toys-wall）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hidden3d:tex-hidden-toys-wall-normal` — CC0 1.0 — 「tex-hidden-toys-wall-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:tex-hidden-toys-wall-normal）· 未改动
- `3d:hidden3d:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hidden3d:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hidden3d:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hidden3d:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hidden3d:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hidden3d:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:hidden3d:anchor` — CC BY 4.0 — 「anchor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:anchor）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:attic-shell` — CC BY 4.0 — 「attic-shell」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:attic-shell）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:ball` — CC BY 4.0 — 「ball」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:ball）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:blocks` — CC BY 4.0 — 「blocks」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:blocks）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:bubble-lamp` — CC BY 4.0 — 「bubble-lamp」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:bubble-lamp）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:candle` — CC BY 4.0 — 「candle」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:candle）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:chest` — CC BY 4.0 — 「chest」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:chest）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:compass` — CC BY 4.0 — 「compass」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:compass）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:crate` — CC BY 4.0 — 「crate」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:crate）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:crystal-ball` — CC BY 4.0 — 「crystal-ball」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:crystal-ball）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:cushion` — CC BY 4.0 — 「cushion」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:cushion）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:dino` — CC BY 4.0 — 「dino」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:dino）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:dive-helmet` — CC BY 4.0 — 「dive-helmet」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:dive-helmet）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:drum` — CC BY 4.0 — 「drum」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:drum）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:floor-lamp` — CC BY 4.0 — 「floor-lamp」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:floor-lamp）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:key` — CC BY 4.0 — 「key」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:key）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:kite` — CC BY 4.0 — 「kite」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:kite）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:message-bottle` — CC BY 4.0 — 「message-bottle」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:message-bottle）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:mushroom` — CC BY 4.0 — 「mushroom」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:mushroom）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:octopus` — CC BY 4.0 — 「octopus」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:octopus）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:owl` — CC BY 4.0 — 「owl」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:owl）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:pearl` — CC BY 4.0 — 「pearl」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:pearl）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:pocket-watch` — CC BY 4.0 — 「pocket-watch」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:pocket-watch）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:potion` — CC BY 4.0 — 「potion」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:potion）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:robot` — CC BY 4.0 — 「robot」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:robot）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:rocket` — CC BY 4.0 — 「rocket」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:rocket）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:rug` — CC BY 4.0 — 「rug」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:rug）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:seahorse` — CC BY 4.0 — 「seahorse」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:seahorse）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:shelf` — CC BY 4.0 — 「shelf」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:shelf）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:shell` — CC BY 4.0 — 「shell」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:shell）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:spellbook` — CC BY 4.0 — 「spellbook」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:spellbook）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:starfish` — CC BY 4.0 — 「starfish」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:starfish）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:sub-shell` — CC BY 4.0 — 「sub-shell」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sub-shell）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:teapot` — CC BY 4.0 — 「teapot」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:teapot）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:teddy` — CC BY 4.0 — 「teddy」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:teddy）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:top` — CC BY 4.0 — 「top」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:top）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:toys-shell` — CC BY 4.0 — 「toys-shell」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:toys-shell）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:train` — CC BY 4.0 — 「train」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:train）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:wand` — CC BY 4.0 — 「wand」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:wand）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:hidden3d:sfx-break` — CC0 1.0 — 「sfx-break」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sfx-break）· 未改动
- `3d:hidden3d:sfx-buy` — CC0 1.0 — 「sfx-buy」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sfx-buy）· 未改动
- `3d:hidden3d:sfx-cart` — CC0 1.0 — 「sfx-cart」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sfx-cart）· 未改动
- `3d:hidden3d:sfx-crit` — CC0 1.0 — 「sfx-crit」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sfx-crit）· 未改动
- `3d:hidden3d:sfx-deny` — CC0 1.0 — 「sfx-deny」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sfx-deny）· 未改动
- `3d:hidden3d:sfx-gem` — CC0 1.0 — 「sfx-gem」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sfx-gem）· 未改动
- `3d:hidden3d:sfx-layer` — CC0 1.0 — 「sfx-layer」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sfx-layer）· 未改动
- `3d:hidden3d:sfx-lose` — CC0 1.0 — 「sfx-lose」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sfx-lose）· 未改动
- `3d:hidden3d:sfx-offline` — CC0 1.0 — 「sfx-offline」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sfx-offline）· 未改动
- `3d:hidden3d:sfx-star` — CC0 1.0 — 「sfx-star」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sfx-star）· 未改动
- `3d:hidden3d:sfx-tap` — CC0 1.0 — 「sfx-tap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sfx-tap）· 未改动
- `3d:hidden3d:sfx-timeup` — CC0 1.0 — 「sfx-timeup」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sfx-timeup）· 未改动
- `3d:hidden3d:sfx-ui-cancel` — CC0 1.0 — 「sfx-ui-cancel」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sfx-ui-cancel）· 未改动
- `3d:hidden3d:sfx-ui-confirm` — CC0 1.0 — 「sfx-ui-confirm」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sfx-ui-confirm）· 未改动
- `3d:hidden3d:sfx-ui-tap` — CC0 1.0 — 「sfx-ui-tap」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sfx-ui-tap）· 未改动
- `3d:hidden3d:sfx-win` — CC0 1.0 — 「sfx-win」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:sfx-win）· 未改动
- `3d:hidden3d:bgm-attic-musicbox` — CC BY 4.0 — 「bgm-attic-musicbox」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:bgm-attic-musicbox）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:hidden3d:bgm-sub-dive` — CC BY 4.0 — 「bgm-sub-dive」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:bgm-sub-dive）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:hidden3d:bgm-toys-march` — CC BY 4.0 — 「bgm-toys-march」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:bgm-toys-march）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:hidden3d:intro` — CC BY 4.0 — 「找物房间 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:hidden3d:intro-master` — CC BY 4.0 — 「找物房间 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:hidden3d:outro` — CC BY 4.0 — 「找物房间 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:hidden3d:transition` — CC BY 4.0 — 「找物房间 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:hidden3d:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 3D · 迷你肉鸽（rogue3d）— 73 件 · 16.48 MB

- `3d:rogue3d:tex-rogue-dungeon-floor` — CC BY 4.0 — 「tex-rogue-dungeon-floor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:tex-rogue-dungeon-floor）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rogue3d:tex-rogue-dungeon-mural` — CC BY 4.0 — 「tex-rogue-dungeon-mural」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:tex-rogue-dungeon-mural）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rogue3d:tex-rogue-dungeon-wall` — CC BY 4.0 — 「tex-rogue-dungeon-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:tex-rogue-dungeon-wall）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rogue3d:tex-rogue-dungeon-wall-normal` — CC0 1.0 — 「tex-rogue-dungeon-wall-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:tex-rogue-dungeon-wall-normal）· 未改动
- `3d:rogue3d:tex-rogue-ice-floor` — CC BY 4.0 — 「tex-rogue-ice-floor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:tex-rogue-ice-floor）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rogue3d:tex-rogue-ice-mural` — CC BY 4.0 — 「tex-rogue-ice-mural」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:tex-rogue-ice-mural）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rogue3d:tex-rogue-ice-wall` — CC BY 4.0 — 「tex-rogue-ice-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:tex-rogue-ice-wall）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rogue3d:tex-rogue-ice-wall-normal` — CC0 1.0 — 「tex-rogue-ice-wall-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:tex-rogue-ice-wall-normal）· 未改动
- `3d:rogue3d:tex-rogue-library-floor` — CC BY 4.0 — 「tex-rogue-library-floor」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:tex-rogue-library-floor）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rogue3d:tex-rogue-library-mural` — CC BY 4.0 — 「tex-rogue-library-mural」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:tex-rogue-library-mural）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rogue3d:tex-rogue-library-wall` — CC BY 4.0 — 「tex-rogue-library-wall」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:tex-rogue-library-wall）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rogue3d:tex-rogue-library-wall-normal` — CC0 1.0 — 「tex-rogue-library-wall-normal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:tex-rogue-library-wall-normal）· 未改动
- `3d:rogue3d:apple-touch-icon` — CC BY 4.0 — 「apple-touch-icon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:apple-touch-icon）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rogue3d:icon-192` — CC BY 4.0 — 「icon-192」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:icon-192）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rogue3d:icon-512` — CC BY 4.0 — 「icon-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:icon-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rogue3d:icon-maskable-512` — CC BY 4.0 — 「icon-maskable-512」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:icon-maskable-512）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rogue3d:splash-landscape` — CC BY 4.0 — 「splash-landscape」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:splash-landscape）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rogue3d:splash-portrait` — CC BY 4.0 — 「splash-portrait」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:splash-portrait）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `3d:rogue3d:altar` — CC BY 4.0 — 「altar」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:altar）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:banner` — CC BY 4.0 — 「banner」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:banner）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:barrel` — CC BY 4.0 — 「barrel」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:barrel）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:bat` — CC BY 4.0 — 「bat」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:bat）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:bones` — CC BY 4.0 — 「bones」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:bones）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:books` — CC BY 4.0 — 「books」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:books）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:boss-cube` — CC BY 4.0 — 「boss-cube」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:boss-cube）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:brazier` — CC BY 4.0 — 「brazier」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:brazier）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:candles` — CC BY 4.0 — 「candles」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:candles）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:cauldron` — CC BY 4.0 — 「cauldron」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:cauldron）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:chest` — CC BY 4.0 — 「chest」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:chest）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:crate` — CC BY 4.0 — 「crate」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:crate）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:crystal-lamp` — CC BY 4.0 — 「crystal-lamp」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:crystal-lamp）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:floor-dungeon` — CC BY 4.0 — 「floor-dungeon」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:floor-dungeon）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:floor-ice` — CC BY 4.0 — 「floor-ice」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:floor-ice）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:floor-library` — CC BY 4.0 — 「floor-library」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:floor-library）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:golem` — CC BY 4.0 — 「golem」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:golem）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:hero` — CC BY 4.0 — 「hero」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:hero）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:ice-crystal` — CC BY 4.0 — 「ice-crystal」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:ice-crystal）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:imp` — CC BY 4.0 — 「imp」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:imp）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:mage` — CC BY 4.0 — 「mage」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:mage）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:pillar` — CC BY 4.0 — 「pillar」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:pillar）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:portal` — CC BY 4.0 — 「portal」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:portal）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:skeleton` — CC BY 4.0 — 「skeleton」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:skeleton）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:slime` — CC BY 4.0 — 「slime」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:slime）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:spike-trap` — CC BY 4.0 — 「spike-trap」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:spike-trap）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:statue` — CC BY 4.0 — 「statue」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:statue）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:torch` — CC BY 4.0 — 「torch」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:torch）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:wall-bookcase` — CC BY 4.0 — 「wall-bookcase」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:wall-bookcase）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:wall-ice` — CC BY 4.0 — 「wall-ice」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:wall-ice）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:wall-stone` — CC BY 4.0 — 「wall-stone」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:wall-stone）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:wraith` — CC BY 4.0 — 「wraith」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:wraith）· 未改动 · 原创 Blender 脚本建模，无外部生成模型
- `3d:rogue3d:sfx-blessing` — CC0 1.0 — 「sfx-blessing」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:sfx-blessing）· 未改动
- `3d:rogue3d:sfx-clear` — CC0 1.0 — 「sfx-clear」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:sfx-clear）· 未改动
- `3d:rogue3d:sfx-coin` — CC0 1.0 — 「sfx-coin」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:sfx-coin）· 未改动
- `3d:rogue3d:sfx-crit` — CC0 1.0 — 「sfx-crit」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:sfx-crit）· 未改动
- `3d:rogue3d:sfx-guard` — CC0 1.0 — 「sfx-guard」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:sfx-guard）· 未改动
- `3d:rogue3d:sfx-hit` — CC0 1.0 — 「sfx-hit」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:sfx-hit）· 未改动
- `3d:rogue3d:sfx-hurt` — CC0 1.0 — 「sfx-hurt」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:sfx-hurt）· 未改动
- `3d:rogue3d:sfx-kill` — CC0 1.0 — 「sfx-kill」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:sfx-kill）· 未改动
- `3d:rogue3d:sfx-lose` — CC0 1.0 — 「sfx-lose」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:sfx-lose）· 未改动
- `3d:rogue3d:sfx-nova` — CC0 1.0 — 「sfx-nova」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:sfx-nova）· 未改动
- `3d:rogue3d:sfx-portal` — CC0 1.0 — 「sfx-portal」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:sfx-portal）· 未改动
- `3d:rogue3d:sfx-select` — CC0 1.0 — 「sfx-select」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:sfx-select）· 未改动
- `3d:rogue3d:sfx-shield` — CC0 1.0 — 「sfx-shield」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:sfx-shield）· 未改动
- `3d:rogue3d:sfx-step` — CC0 1.0 — 「sfx-step」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:sfx-step）· 未改动
- `3d:rogue3d:sfx-whirl` — CC0 1.0 — 「sfx-whirl」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:sfx-whirl）· 未改动
- `3d:rogue3d:sfx-win` — CC0 1.0 — 「sfx-win」· CC0 1.0 公有领域贡献（https://creativecommons.org/publicdomain/zero/1.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:sfx-win）· 未改动
- `3d:rogue3d:bgm-dungeon-march` — CC BY 4.0 — 「bgm-dungeon-march」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:bgm-dungeon-march）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:rogue3d:bgm-ice-chimes` — CC BY 4.0 — 「bgm-ice-chimes」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:bgm-ice-chimes）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:rogue3d:bgm-library-secrets` — CC BY 4.0 — 「bgm-library-secrets」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:bgm-library-secrets）· 未改动 · 上游模型 ACE-Step 1.5 XL Turbo（MIT） + ACE-Step 1.5 Oobleck VAE（MIT） + Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)（Apache-2.0） + Qwen3-4B (ACE-Step 1.5 XL text encoder)（Apache-2.0）
- `3d:rogue3d:intro` — CC BY 4.0 — 「迷你肉鸽 · 片头视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:intro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:rogue3d:intro-master` — CC BY 4.0 — 「迷你肉鸽 · 片头母版视频（1280×592）」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:intro-master）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:rogue3d:outro` — CC BY 4.0 — 「迷你肉鸽 · 片尾视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:outro）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）
- `3d:rogue3d:transition` — CC BY 4.0 — 「迷你肉鸽 · 开局转场视频」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（3d:rogue3d:transition）· 未改动 · 上游模型 Wan2.2 I2V-A14B high-noise nvfp4（Apache-2.0） + Wan2.2 I2V-A14B low-noise nvfp4（Apache-2.0） + UMT5-XXL fp8 scaled (Wan text encoder)（Apache-2.0） + Wan2.1 VAE (used by Wan2.2 14B I2V/T2V)（Apache-2.0） + CLIP ViT-H/14 vision encoder (Wan I2V)（Apache-2.0）

### 2D · 打地鼠（whack）— 2 件 · 0.07 MB

- `2d:whack:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:whack:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:whack:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:whack:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 倒水排序（water）— 1 件 · 0.01 MB

- `2d:water:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:water:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 数独（sudoku）— 1 件 · 0.01 MB

- `2d:sudoku:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sudoku:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 扫雷（mines）— 1 件 · 0.01 MB

- `2d:mines:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:mines:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 记忆翻牌（memory）— 1 件 · 0.01 MB

- `2d:memory:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:memory:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 贪吃蛇（snake）— 2 件 · 0.06 MB

- `2d:snake:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:snake:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:snake:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:snake:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 穿越缝隙（dodge）— 2 件 · 0.07 MB

- `2d:dodge:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:dodge:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:dodge:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:dodge:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 推箱入位（box-push）— 1 件 · 0.01 MB

- `2d:box-push:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:box-push:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 接水管（pipe）— 1 件 · 0.01 MB

- `2d:pipe:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:pipe:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 方块拼盘（block）— 1 件 · 0.01 MB

- `2d:block:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:block:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 五子棋（gomoku）— 2 件 · 0.04 MB

- `2d:gomoku:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:gomoku:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:gomoku:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:gomoku:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 猜成语（idiom）— 2 件 · 0.06 MB

- `2d:idiom:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:idiom:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:idiom:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:idiom:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 连连看（link）— 1 件 · 0.01 MB

- `2d:link:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:link:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 知识答题（trivia）— 2 件 · 0.04 MB

- `2d:trivia:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:trivia:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:trivia:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:trivia:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 纸牌接龙（solitaire）— 2 件 · 0.05 MB

- `2d:solitaire:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:solitaire:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:solitaire:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:solitaire:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 点击放置（idle）— 2 件 · 0.04 MB

- `2d:idle:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:idle:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:idle:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:idle:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 猜词（word-guess）— 2 件 · 0.05 MB

- `2d:word-guess:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:word-guess:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:word-guess:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:word-guess:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 打砖块（breakout）— 2 件 · 0.06 MB

- `2d:breakout:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:breakout:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:breakout:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:breakout:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 飞机射击（shooter）— 2 件 · 0.07 MB

- `2d:shooter:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:shooter:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:shooter:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:shooter:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 彩球连消（bubble）— 2 件 · 0.06 MB

- `2d:bubble:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:bubble:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:bubble:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:bubble:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 三消（match3）— 1 件 · 0.01 MB

- `2d:match3:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:match3:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 水果罐罐（fruit-merge）— 2 件 · 0.06 MB

- `2d:fruit-merge:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:fruit-merge:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:fruit-merge:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:fruit-merge:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 2D 跑酷（runner）— 2 件 · 0.07 MB

- `2d:runner:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:runner:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:runner:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:runner:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 数织（grid-nonogram）— 1 件 · 0.01 MB

- `2d:grid-nonogram:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-nonogram:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 华容道（grid-slide）— 1 件 · 0.01 MB

- `2d:grid-slide:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-slide:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 弹弓抛射（physics-slingshot）— 2 件 · 0.06 MB

- `2d:physics-slingshot:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-slingshot:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:physics-slingshot:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-slingshot:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 切水果（arcade-slice）— 2 件 · 0.07 MB

- `2d:arcade-slice:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-slice:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:arcade-slice:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-slice:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 塔防（tower-defense）— 2 件 · 0.07 MB

- `2d:tower-defense:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:tower-defense:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:tower-defense:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:tower-defense:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 肉鸽牌组（cards-roguelike）— 2 件 · 0.03 MB

- `2d:cards-roguelike:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:cards-roguelike:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:cards-roguelike:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:cards-roguelike:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 挖矿放置（idle-miner）— 2 件 · 0.05 MB

- `2d:idle-miner:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:idle-miner:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:idle-miner:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:idle-miner:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 农场种植（sim-farm）— 2 件 · 0.06 MB

- `2d:sim-farm:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sim-farm:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:sim-farm:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sim-farm:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 寻找隐藏物（gadget-hidden）— 1 件 · 0.01 MB

- `2d:gadget-hidden:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:gadget-hidden:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 回合地牢（roguelike-grid）— 1 件 · 0.01 MB

- `2d:roguelike-grid:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:roguelike-grid:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 屋檐连跳（arcade-jump）— 2 件 · 0.07 MB

- `2d:arcade-jump:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-jump:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:arcade-jump:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-jump:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 乒乓球对打（arcade-pong）— 2 件 · 0.06 MB

- `2d:arcade-pong:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-pong:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:arcade-pong:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-pong:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 投篮（physics-hoop）— 2 件 · 0.07 MB

- `2d:physics-hoop:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-hoop:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:physics-hoop:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-hoop:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 节奏记忆（rhythm-memory）— 2 件 · 0.06 MB

- `2d:rhythm-memory:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:rhythm-memory:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:rhythm-memory:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:rhythm-memory:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 分支故事（story-choices）— 2 件 · 0.06 MB

- `2d:story-choices:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:story-choices:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:story-choices:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:story-choices:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 聊天谜案（story-chat）— 1 件 · 0.01 MB

- `2d:story-chat:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:story-chat:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 找不同（gadget-spot）— 1 件 · 0.01 MB

- `2d:gadget-spot:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:gadget-spot:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 云朵咖啡（sim-cafe）— 2 件 · 0.05 MB

- `2d:sim-cafe:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sim-cafe:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:sim-cafe:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sim-cafe:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 黑白棋（board-reversi）— 2 件 · 0.05 MB

- `2d:board-reversi:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:board-reversi:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:board-reversi:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:board-reversi:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 海战棋（board-battleship）— 2 件 · 0.04 MB

- `2d:board-battleship:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:board-battleship:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:board-battleship:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:board-battleship:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 迷宫穿行（grid-maze）— 1 件 · 0.01 MB

- `2d:grid-maze:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-maze:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 孔明棋（grid-peg）— 1 件 · 0.01 MB

- `2d:grid-peg:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-peg:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 方格跳棋（board-checkers）— 2 件 · 0.05 MB

- `2d:board-checkers:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:board-checkers:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:board-checkers:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:board-checkers:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 一笔画（grid-path）— 1 件 · 0.01 MB

- `2d:grid-path:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-path:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 激光反射（grid-laser）— 1 件 · 0.01 MB

- `2d:grid-laser:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-laser:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 快艇骰子（board-dice）— 2 件 · 0.06 MB

- `2d:board-dice:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:board-dice:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:board-dice:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:board-dice:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 方块消行（grid-fall）— 1 件 · 0.01 MB

- `2d:grid-fall:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-fall:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 箭头消消（grid-arrow）— 1 件 · 0.01 MB

- `2d:grid-arrow:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-arrow:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 同色点消（grid-pop）— 1 件 · 0.01 MB

- `2d:grid-pop:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-pop:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 堆叠大师（arcade-stack）— 2 件 · 0.06 MB

- `2d:arcade-stack:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-stack:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:arcade-stack:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-stack:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 台球（physics-pool）— 2 件 · 0.07 MB

- `2d:physics-pool:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-pool:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:physics-pool:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-pool:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 迷你高尔夫（physics-golf）— 2 件 · 0.06 MB

- `2d:physics-golf:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-golf:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:physics-golf:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-golf:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 点球射门（physics-soccer）— 2 件 · 0.07 MB

- `2d:physics-soccer:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-soccer:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:physics-soccer:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-soccer:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 飞镖挑战（physics-darts）— 2 件 · 0.05 MB

- `2d:physics-darts:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-darts:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:physics-darts:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-darts:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 翻转瓶（casual-flip）— 2 件 · 0.05 MB

- `2d:casual-flip:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:casual-flip:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:casual-flip:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:casual-flip:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 打水漂（casual-skip）— 2 件 · 0.06 MB

- `2d:casual-skip:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:casual-skip:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:casual-skip:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:casual-skip:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 静水垂钓（sim-fishing）— 2 件 · 0.04 MB

- `2d:sim-fishing:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sim-fishing:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:sim-fishing:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sim-fishing:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 节拍琴键（rhythm-piano）— 2 件 · 0.06 MB

- `2d:rhythm-piano:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:rhythm-piano:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:rhythm-piano:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:rhythm-piano:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 数字填色（grid-color）— 2 件 · 0.06 MB

- `2d:grid-color:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-color:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:grid-color:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-color:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 涂抹修复（gadget-scratch）— 2 件 · 0.06 MB

- `2d:gadget-scratch:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:gadget-scratch:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:gadget-scratch:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:gadget-scratch:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 捏泡泡（gadget-fidget）— 2 件 · 0.04 MB

- `2d:gadget-fidget:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:gadget-fidget:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:gadget-fidget:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:gadget-fidget:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 收纳整理（sim-organize）— 2 件 · 0.07 MB

- `2d:sim-organize:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sim-organize:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:sim-organize:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sim-organize:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 喷气飞行（arcade-jet）— 2 件 · 0.06 MB

- `2d:arcade-jet:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-jet:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:arcade-jet:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-jet:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 重力翻转（arcade-gravity）— 2 件 · 0.07 MB

- `2d:arcade-gravity:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-gravity:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:arcade-gravity:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-gravity:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 纸飞机滑翔（arcade-glider）— 2 件 · 0.07 MB

- `2d:arcade-glider:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-glider:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:arcade-glider:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-glider:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 平衡塔（arcade-tower）— 2 件 · 0.06 MB

- `2d:arcade-tower:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-tower:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:arcade-tower:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-tower:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 下厨时刻（sim-cook）— 2 件 · 0.07 MB

- `2d:sim-cook:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sim-cook:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:sim-cook:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sim-cook:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 修补小屋（sim-fix）— 2 件 · 0.06 MB

- `2d:sim-fix:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sim-fix:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:sim-fix:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sim-fix:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 花束工坊（sim-flower）— 2 件 · 0.06 MB

- `2d:sim-flower:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sim-flower:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:sim-flower:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sim-flower:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 衣橱搭配（sim-dressup）— 2 件 · 0.06 MB

- `2d:sim-dressup:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sim-dressup:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:sim-dressup:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:sim-dressup:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 宝石方阵（grid-columns）— 1 件 · 0.01 MB

- `2d:grid-columns:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-columns:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 三合一消除（grid-triple）— 1 件 · 0.01 MB

- `2d:grid-triple:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-triple:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 连线方块（grid-lines）— 1 件 · 0.01 MB

- `2d:grid-lines:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-lines:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 合成订单（merge-orders）— 2 件 · 0.01 MB

- `2d:merge-orders:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:merge-orders:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:merge-orders:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:merge-orders:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 六边形拼盘（grid-hex-block）— 1 件 · 0.01 MB

- `2d:grid-hex-block:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-hex-block:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 七巧板拼图（grid-tangram）— 1 件 · 0.01 MB

- `2d:grid-tangram:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-tangram:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 划线消除（grid-dots）— 1 件 · 0.01 MB

- `2d:grid-dots:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-dots:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 数字搭桥（grid-loop）— 1 件 · 0.01 MB

- `2d:grid-loop:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-loop:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 速算闯关（quiz-math）— 2 件 · 0.04 MB

- `2d:quiz-math:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-math:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:quiz-math:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-math:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 24 点（cards-24）— 1 件 · 0.01 MB

- `2d:cards-24:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:cards-24:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 知识卡片（quiz-cards）— 2 件 · 0.06 MB

- `2d:quiz-cards:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-cards:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:quiz-cards:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-cards:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 打字练习（quiz-typing）— 2 件 · 0.05 MB

- `2d:quiz-typing:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-typing:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:quiz-typing:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-typing:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 成语接龙（quiz-chain）— 2 件 · 0.06 MB

- `2d:quiz-chain:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-chain:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:quiz-chain:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-chain:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 找词拼图（word-search）— 2 件 · 0.05 MB

- `2d:word-search:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:word-search:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:word-search:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:word-search:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 填字游戏（word-cross）— 2 件 · 0.05 MB

- `2d:word-cross:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:word-cross:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:word-cross:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:word-cross:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 汉字找茬（quiz-hanzi）— 2 件 · 0.05 MB

- `2d:quiz-hanzi:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-hanzi:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:quiz-hanzi:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-hanzi:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 宾果（board-bingo）— 2 件 · 0.04 MB

- `2d:board-bingo:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:board-bingo:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:board-bingo:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:board-bingo:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 分类大师（grid-sort）— 2 件 · 0.05 MB

- `2d:grid-sort:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-sort:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:grid-sort:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:grid-sort:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 电子宠物（idle-pet）— 2 件 · 0.05 MB

- `2d:idle-pet:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:idle-pet:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:idle-pet:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:idle-pet:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 同屏对战答题（quiz-duo）— 2 件 · 0.05 MB

- `2d:quiz-duo:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-duo:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:quiz-duo:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-duo:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 大鱼吃小鱼（arcade-grow）— 2 件 · 0.07 MB

- `2d:arcade-grow:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-grow:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:arcade-grow:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-grow:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 数字门跑酷（arcade-gates）— 2 件 · 0.07 MB

- `2d:arcade-gates:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-gates:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:arcade-gates:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-gates:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 开蛋收集（idle-hatch）— 2 件 · 0.06 MB

- `2d:idle-hatch:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:idle-hatch:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:idle-hatch:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:idle-hatch:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 儿童数学（kids-math）— 2 件 · 0.05 MB

- `2d:kids-math:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:kids-math:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:kids-math:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:kids-math:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 节奏点击（rhythm-tap）— 2 件 · 0.06 MB

- `2d:rhythm-tap:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:rhythm-tap:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:rhythm-tap:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:rhythm-tap:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 反应拳击（arcade-boxer）— 2 件 · 0.06 MB

- `2d:arcade-boxer:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-boxer:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:arcade-boxer:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-boxer:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 抓娃娃机（arcade-claw）— 2 件 · 0.05 MB

- `2d:arcade-claw:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-claw:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:arcade-claw:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-claw:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 每日一题（quiz-daily）— 2 件 · 0.05 MB

- `2d:quiz-daily:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-daily:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:quiz-daily:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-daily:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 合成小铺（merge-board）— 2 件 · 0.02 MB

- `2d:merge-board:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:merge-board:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:merge-board:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:merge-board:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 合成冲刺（merge-rush）— 2 件 · 0.01 MB

- `2d:merge-rush:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:merge-rush:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:merge-rush:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:merge-rush:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 平衡滚球（physics-balance）— 2 件 · 0.07 MB

- `2d:physics-balance:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-balance:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:physics-balance:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-balance:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 弹珠台（arcade-pinball）— 2 件 · 0.08 MB

- `2d:arcade-pinball:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-pinball:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:arcade-pinball:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-pinball:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 外语闯关（quiz-language）— 2 件 · 0.04 MB

- `2d:quiz-language:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-language:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:quiz-language:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-language:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 极速车道（arcade-racer）— 2 件 · 0.06 MB

- `2d:arcade-racer:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-racer:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:arcade-racer:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-racer:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 云阶跳跃（arcade-platformer）— 2 件 · 0.06 MB

- `2d:arcade-platformer:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-platformer:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:arcade-platformer:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-platformer:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 拔针解谜（physics-pin）— 1 件 · 0.01 MB

- `2d:physics-pin:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-pin:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 画线引路（physics-draw）— 1 件 · 0.01 MB

- `2d:physics-draw:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-draw:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 螺丝拆板（physics-screw）— 1 件 · 0.01 MB

- `2d:physics-screw:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:physics-screw:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 下落音游（rhythm-tiles）— 2 件 · 0.07 MB

- `2d:rhythm-tiles:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:rhythm-tiles:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:rhythm-tiles:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:rhythm-tiles:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 坡道单车（arcade-bike）— 2 件 · 0.08 MB

- `2d:arcade-bike:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-bike:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:arcade-bike:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:arcade-bike:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 迷宫塔防（tower-maze）— 2 件 · 0.06 MB

- `2d:tower-maze:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:tower-maze:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:tower-maze:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:tower-maze:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 卡牌闯关（cards-dungeon）— 2 件 · 0.06 MB

- `2d:cards-dungeon:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:cards-dungeon:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:cards-dungeon:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:cards-dungeon:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 密室逃脱（gadget-room）— 1 件 · 0.01 MB

- `2d:gadget-room:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:gadget-room:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 弓箭手肉鸽（roguelike-archer）— 2 件 · 0.06 MB

- `2d:roguelike-archer:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:roguelike-archer:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:roguelike-archer:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:roguelike-archer:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 声画猜谜（quiz-media）— 2 件 · 0.05 MB

- `2d:quiz-media:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-media:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:quiz-media:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:quiz-media:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 脑洞解谜（gadget-brain）— 2 件 · 0.05 MB

- `2d:gadget-brain:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:gadget-brain:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:gadget-brain:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:gadget-brain:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 儿童识字（kids-literacy）— 2 件 · 0.05 MB

- `2d:kids-literacy:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:kids-literacy:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:kids-literacy:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:kids-literacy:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）

### 2D · 儿童形状配对（kids-puzzle）— 2 件 · 0.07 MB

- `2d:kids-puzzle:texture` — CC BY 4.0 — 「texture」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:kids-puzzle:texture）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
- `2d:kids-puzzle:keyart` — CC BY 4.0 — 「keyart」© SpecForge Contributors · CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）· 来源：SpecForge 素材工坊（2d:kids-puzzle:keyart）· 未改动 · 上游模型 Z-Image-Turbo int8（Apache-2.0） + Qwen3-4B（Apache-2.0） + FLUX.1 schnell VAE / Z-Image VAE（Apache-2.0）
