# Third-Party Notices

运行时依赖只有 `three`；其余均为开发期工具与类型声明。资产生产中使用的 Blender / ComfyUI 与本地生成模型是**本地外部工具**，不随本项目分发；模型许可逐项审计并记录在 `docs/data/model-licenses.csv` 与 `docs/15-模型许可与素材准入.md`，由 `npm run compliance` 与 `npm run assets:check` 强制执行。

| 包 | 版本 | 许可 | 用途 | 备注 |
| --- | --- | --- | --- | --- |
| `three` | 0.188.0 | MIT | 运行时唯一渲染依赖（仅 `@games3d/render` 引用） | 0.2.0 起启用 |
| `@types/three` | 0.188.0 | MIT | three 0.188 的 TypeScript 类型声明 | 开发依赖（类型） |
| `typescript` | 5.9.3 | Apache-2.0 | 类型检查 / 构建 | 开发依赖 |
| `vite` | 7.3.8 | MIT | 构建 / 开发服务器 / 无头冒烟打包 | 开发依赖 |
| `vitest` | 3.2.7 | MIT | 单元测试 | 开发依赖 |

`@types/three` 安装带入的传递依赖：`@types/webxr@0.5.24`（MIT）、`@types/stats.js@0.17.4`（MIT）、`fflate@0.8.4`（MIT）、`meshoptimizer@1.1.1`（MIT）。`npm run compliance` 会递归校验 `node_modules` 中每个包的 `license` 字段。

## 原生壳子工程（`platforms/capacitor`）

0.9.0 起新增独立的 Capacitor 原生壳子工程，**不在根 `package.json` 依赖里**，也不进入 Web 产物的运行时包；只有需要打原生包时才在 `platforms/capacitor/` 目录执行 `npm install`。全部为 MIT 许可：

| 包 | 版本 | 许可 | 用途 | 备注 |
| --- | --- | --- | --- | --- |
| `@capacitor/core` | 8.7.2 | MIT | 原生桥运行时（`Capacitor.Plugins` / 事件监听） | 壳子工程依赖 |
| `@capacitor/cli` | 8.7.2 | MIT | `cap add` / `cap sync` / `cap open` 命令行 | 壳子工程开发依赖 |
| `@capacitor/android` | 8.7.2 | MIT | Android 原生工程模板与 Gradle 库 | 壳子工程依赖 |
| `@capacitor/ios` | 8.7.2 | MIT | iOS 原生工程模板与 Swift Package（SPM） | 壳子工程依赖 |
| `@capacitor/app` | 8.1.3 | MIT | 应用生命周期（前后台切换、返回键） | 壳子工程依赖 |
| `@capacitor/haptics` | 8.0.3 | MIT | 触觉反馈（`Haptics.impact` / `notification` / `vibrate`） | 壳子工程依赖 |
| `@capacitor/splash-screen` | 8.0.3 | MIT | 启动屏隐藏 | 壳子工程依赖 |
| `@capacitor/status-bar` | 8.0.5 | MIT | 状态栏样式与背景色 | 壳子工程依赖 |

`platforms/capacitor/node_modules` 安装后的全部传递依赖（递归 97 个包：MIT 75、ISC 9、BlueOak-1.0.0 8、Apache-2.0 2、Unlicense 2、0BSD 1）同样全部在宽松许可允许清单内；`npm run compliance` 在检测到该目录时会递归复核，并校验上表 8 个直接依赖的名称与版本已写入本文件。

> 依赖与模型许可均在安装 / 审计后以真实包信息复核；`npm run compliance` 每次都会重新校验。
## 本地生成模型（生成内容作为项目素材分发）

项目内全部 3D 模型、贴图、图标、启动屏与 AI 生成音乐均由本地 Blender / ComfyUI 与本地模型自产，无第三方版权素材。除图像模型（Z-Image Turbo 等，见 `docs/data/model-licenses.csv` 与 `docs/15-模型许可与素材准入.md`）外，1.1.0 起引入本地音频生成模型：

| 模型 | 文件 | 许可 | 版权 / 来源 | 用途 | 生成内容限制 |
| --- | --- | --- | --- | --- | --- |
| ACE-Step 1.5 XL Turbo | `acestep_v1.5_xl_turbo_bf16.safetensors` | MIT | Copyright (c) 2026 ACEStep · https://github.com/ace-step/ACE-Step-1.5 · https://huggingface.co/ACE-Step/acestep-v15-xl-turbo | 全站 19 款旗舰 55 首纯器乐 BGM | 无使用限制，可免费商用 |
| ACE-Step 1.5 VAE | `ace_1.5_vae.safetensors` | MIT | Copyright (c) 2026 ACEStep · https://github.com/ace-step/ACE-Step-1.5 | 音频解码 | 无使用限制 |
| Qwen3-Embedding-0.6B（ACE-Step 1.5 配套） | `qwen_0.6b_ace15.safetensors` | Apache-2.0 | https://huggingface.co/Qwen/Qwen3-Embedding-0.6B | 文本编码 | 无使用限制 |
| Qwen3-4B（ACE-Step 1.5 配套） | `qwen_4b_ace15.safetensors` | Apache-2.0 | https://huggingface.co/Qwen/Qwen3-4B | 文本编码 | 无使用限制 |

> 说明：`ace-step/ACE-Step`（v1 旧仓库）LICENSE 为 Apache-2.0；v1.5 以 `ace-step/ACE-Step-1.5` 仓库 MIT 原文为准。生成的 55 首 BGM（`apps/*/public/assets/audio/**/bgm-*.mp3`）与全部生成素材同样以项目许可（代码 MIT）分发，无第三方署名或版税要求。未采用的 MiniMax Music 3 / ACE Music V1 Flash / Stable Audio 3 Medium 均为附条件许可，不进入本项目分发物。

### 视频模型（1.2.0 过场视频试点，2026-12-31 准入）

| 模型 | 文件 | 许可 | 版权 / 来源 | 用途 | 生成内容限制 |
| --- | --- | --- | --- | --- | --- |
| Wan2.2 TI2V-5B | `wan2.2_ti2v_5B_fp16.safetensors` | Apache-2.0 | Wan-AI · https://github.com/Wan-Video/Wan2.2 · https://huggingface.co/Comfy-Org/Wan_2.2_ComfyUI_Repackaged | 过场视频管线冒烟（2026-12-31，仅技术验证） | 官方声明 Apache-2.0 且不主张生成内容权利，可免费商用、无使用限制 |
| Wan2.2 I2V-A14B（高噪 / 低噪） | `wan2.2_i2v_high_noise_14B_nvfp4.safetensors` · `wan2.2_i2v_low_noise_14B_nvfp4.safetensors` | Apache-2.0 | 同上（官方权重 nvfp4 量化） | 以自有高清关键帧驱动的片头候选（1.2.0-α 试点） | 无使用限制，可免费商用 |
| Wan2.2 VAE | `wan2.2_vae.safetensors` | Apache-2.0 | 同上 | TI2V-5B 解码 | 无使用限制 |
| Wan2.1 VAE | `wan_2.1_vae.safetensors` | Apache-2.0 | https://huggingface.co/Comfy-Org/Wan_2.1_ComfyUI_Repackaged | Wan2.2 14B（I2V / T2V）解码 | 无使用限制 |
| UMT5-XXL（fp8 scaled） | `umt5_xxl_fp8_e4m3fn_scaled.safetensors` | Apache-2.0 | https://huggingface.co/Comfy-Org/Wan_2.1_ComfyUI_Repackaged | Wan2.2 文本编码 | 无使用限制 |
| CLIP ViT-H/14 视觉编码器 | `clip_vision_h.safetensors` | Apache-2.0 | https://huggingface.co/Comfy-Org/Wan_2.1_ComfyUI_Repackaged | Wan2.2 I2V 起始帧条件编码 | 无使用限制 |

> 说明：以上 7 个权重已逐行登记到 `docs/data/model-licenses.csv`（`commercial_use=allowed`、`output_terms=no-restrictions`、`decision=approved`）；本机目录里可见的 LTX-2.5、MiniMax H3、HunyuanVideo 1.5 等视频权重为附条件许可（营收门槛 / 地域排除 / AI 披露等），**不进入本项目的工作流、底座与分发物**。视频试片产物当前只作技术验证，不随游戏包分发。
