# Contributing · 贡献指南

围绕 [docs/01-总体计划.md](./docs/01-总体计划.md) 的规则推进；不确定先看 docs/02、03、04、06。

## 硬约束

- **只做旗舰**：只接受旗舰 12 条全过的模板；不接受低端 / 薄模板。
- **内核零依赖**：`packages/core`、`packages/math3d`、`packages/kernel-*` 不碰 DOM、不碰 three、不读 `Date.now()` / `Math.random()` / 存储。
- **只有 `@games3d/render` 可以 import `three`**（含 `three/addons/*`），必须具名导入。
- **资产自产原创**：只用本地 Blender / ComfyUI / 本地模型生产的资产；逐件登记 `assets.manifest.json`，逐模型登记许可；运行时零远程请求。
- **不伪造数据**：只写实测数字；没有真机测试就写「未做真机实测」。
- **三次法则**：共用层第三次复用才抽包；每次基座改动写进 `docs/07-基座适配日志.md`。

## 提交流程

1. 小步提交，提交信息用祈使句（如 `feat(core): add StepClock`）。
2. 提交前跑：`npm run typecheck && npm test && npm run catalog && npm run compliance && npm run assets:check && npm run build`。
3. 涉及新内核 / 新旗舰时，补齐单测、回放一致性与文档。
4. 统一提交身份：`git -c user.name="3D Game Generator Contributors" -c user.email="3d-game-generator@example.invalid" commit -m "..."`。