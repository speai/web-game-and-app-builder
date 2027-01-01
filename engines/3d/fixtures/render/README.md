# fixtures/render

无头冒烟（`npm run smoke:render`）与 KTX2 / GLB 加载路径使用的确定性测试资产，全部为项目自有内容，无第三方版权素材。

| 文件 | 字节 | sha256 | 来源 |
| --- | ---: | --- | --- |
| `smoke-probe.glb` | 53056 | `ab440d2c8fece98184ec29c19262d400a76166abc1fdafdba61f76b053db04ea` | 复制自 `docs/probes/2026-12-27-blender-probe.glb`（Blender 5.3.1 探针场景，自有几何与材质） |
| `smoke-texture.ktx2` | 16612 | `16bce06cca6ec4664d0b72faa572f63d9cd7b593364c97188ded9944862ef7af` | `scripts/make-fixtures.mjs` 生成：未压缩 RGBA8 SRGB 64×64 棋盘渐变 KTX2（KTX2 容器头 + DFD 由 three 的 ktx-parse 写出） |

重新生成：`npm run fixtures`（输出字节级确定）。
