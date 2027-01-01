# 17 · 0.28.0 旗舰 20 `rogue3d`（迷你肉鸽 / Rogue Cubes）方案与验收记录

> 日期：2026-12-30 · 阶段 F5 第五波第 4 款（收尾）· 模板 19 → 20，二十旗舰集齐
> 目标：在移动端全屏即原生 App 的旗舰级 3D 回合肉鸽；画质第一优先、原创本地资产、可完全免费商用、离线可玩、白标 / Studio 第 20 模板。

## 1. 方案摘要

- **品类**：回合制 Roguelike（`roguelike`，`C7`），三主题 3D 房间：`dungeon` 沉眠地牢 / `ice` 霜晶冰窖 / `library` 秘典图书馆。
- **模式**：冒险模式（十层通关，含十层 Boss）/ 每日挑战（FNV-1a 日期种子、确定性房间）/ 无尽模式（波次递增）。
- **核心循环**：俯视 3D 房间内自动攻击 + 方向移动走位（键盘 WASD / 方向键 / 触屏 Pointer 方向键）、圣盾 / 星爆 / 旋风技能冷却、击杀掉落金币与治疗球、清层传送门、升级与祝福三选一 Build（烈焰剑刃 / 回旋星刃 / 点金术等）、十层 Boss 结算；存档持久化 + 本地最佳记录。
- **内核**：`@games3d/kernel-rogue3d`（23 单测，零时钟零随机，固定步长确定性，`autoFinish` 供自动化验收）。
- **渲染**：`@games3d/render` 的 `Stage3D` 影棚 HDRI 2.0 + ACES + `SSAO + Bloom + SMAA`（ultra）、DPR 上限 2；三主题独立 `LOOKS`（背景 / 雾 / 曝光 / 半球光 / 主光 / 轮廓光 / Bloom / 火把 / 环光）；每主题 6 灯（半球 + 主方向光阴影 + 轮廓光 + 3 跳动点光）；点光以 `userData.baseIntensity` 做 ±10% / ±4.5% 呼吸，避免覆盖初始强度；冰窖专项调光（`exposure 0.98`、主光 1.68 / 轮廓光 1.25、Bloom `{0.34,0.64,0.84}`、半球 0.5、地板 `0xc9dcec / roughness 0.4 / envMapIntensity 0.52`）消除地板中心过曝。
- **资产**：Blender 5.3.1 32 GLB（主角 1 + 敌人 8 + 房间壳 6 + 机关陈设 17，3.10 MB，162,307 三角面峰值）；ComfyUI 13 jobs → 9 张 Z-Image Turbo 主题贴图（3 壁画 + 3 墙 + 3 地板）+ 3 张 512² 派生法线 + 4 图标 / 2 启动屏；3 首程序化 BGM + 16 SFX；manifest 69 项 8.04 MB。全部 CC0-1.0 或已批准 Z-Image Turbo 宽松许可（Apache-2.0 系列，输出无使用限制）；未新增模型，`model-licenses.csv` 仍 9 approved / 5 rejected，禁用 FLUX dev / FLUX.2 klein 9B / Qwen-Image-2.1。
- **App 体验**：全屏、安全区 `--safe-*`、触控尺寸（横屏工具钮 ≥40px、方向键 ≥44px、技能 ≥44px、自动战斗 chip ≥34px、CTA ≥46px）、`touch-action: none`、返回键暂停、WakeLock、触感、中英双语、AppFeel 2.0、PWA `rogue3d-v0.28.0` 离线、白标运行时、单文件 HTML、Studio 第 20 模板（5 选项 `mode / theme / haptics / autoBattle / difficulty`）。

## 2. 验收结果（2026-12-30 实跑）

| 门禁 | 结果 | 关键数字 |
| --- | --- | --- |
| `typecheck` | PASS | 全仓 0 错 |
| `vitest run` | **839/839** | 57 文件（含 kernel-rogue3d 23、studio-core 20 模板断言） |
| `adapt:rogue3d` | **71/71** | 23 视口 × 菜单 / 战斗 46 + 3 安全区 + 渲染 / 上下文探针 + App Feel 9 + runtime |
| `shots:rogue3d` | **26 张** | errors=0；主图 `docs/shots/rogue3d/390x844-ultra.png`；含祝福三选一 `09-blessing-choice.png`、横屏菜单 / 战斗 |
| `smoke:rogue3d` | **13/13** | loadMs 1,176 ms；ultra ssao/bloom/smaa；真实点击主题 / 模式 / 中英切换 / 开局 / 方向键走一步 / 圣盾 / 暂停继续 / 十层通关 / 每日挑战 / 刷新持久化 |
| `smoke:rogue3d:pwa` | **12/12** | SW `rogue3d-v0.28.0`；缓存 76 条；断网重载主菜单 + 断网冰窖开局 + 断网十层通关 + 每日挑战；零错误 |
| `budget:rogue3d` | **13 项 OK / 3 WARN / 0 pending** | 软告警：贴图 2.11 MB（软 1.5）、音频 2.04 MB（软 2.0）、draw calls 585（软 140）；硬限全过（JS gzip 0.36 MB、首包 0.37 MB、GLB 2.95 MB、UI 0.93 MB、资产 8.04 MB / 69 项、zip 6.33 MB、单文件 11.25 MB、三角面 162,307、显存 94 MB、加载 1,176 ms） |
| `package:rogue3d` | PASS | `examples/rogue3d/rogue3d-0.28.0-web.zip` 6.33 MB / 83 entries |
| 单文件 | PASS 13/13 | `examples/rogue3d/rogue3d-0.28.0-single.html` 11.25 MB（内联 64 件 7.11 MB）verify 13/13 |
| `app-feel2` | **660/660** | 二十旗舰 × 33（含 rogue3d 33/33；报告 `docs/probes/2026-12-30-app-feel2.json`） |
| `e2e:studio` | **91/91** | 20 模板 + 导出 PWA / 静态 / 单文件离线 |
| `budget:studio` | **95/95** | Studio 入口 JS gzip 约 49.3KB；rogue3d dist 80 文件 9.77 MB |
| `examples` | **20/20** | 全量 20 旗舰重新导出 0.28.0 zip + single.html（failedSteps=0） |
| `adapt:smoke` | **24/24** | 23 视口 + 3 安全区 + 3D 探针 5/5 + app-feel 14/14 |
| `compliance` | OK | `packages=31 srcFiles=146 installedPackages=60 catalogRows=20 modelPolicyApproved=9 workflows=20` |
| `assets:check` | OK | `apps=21 entries=1163 ledgerRows=1163` |
| `catalog` | OK | 20 行 CSV 与 docs/04、docs/06 一致 |

## 3. 本轮修复记录

1. **祝福三选一弹层不显示**：根因是 `autoStep` → `commitOutcome(..., fromAuto=true)` 时自动分支关闭祝福弹层（自动战斗逻辑本身正确）；新增 `debugBlessingPreview` 仅预览标志与 `window.__rogue3d.setBlessingPreview(on)`，截图脚本开启后真实点击 `.rg-bless-card` 选祝福再关闭；`09-blessing-choice.png` 正常显示三选一（烈焰剑刃 / 回旋星刃 / 点金术）。
2. **冰窖地板过曝**：点光闪烁循环用固定 `10 + ...` 覆盖三主题初始强度；改 `userData.baseIntensity` 为基准呼吸，并重调冰窖曝光 / 主光 / 轮廓光 / Bloom / 半球光 / 地板材质；重拍 26 张后冰蓝层次恢复。
3. **适配修复**：PLAY_PROBE 数值字段读取；横屏 / 矮屏触控尺寸恢复 ≥44px 档位；`adapt:rogue3d` 71/71。
4. **Studio 入口 JS gzip 超 50KB**：压缩 rogue3d 模板文案 + 缩短 20 模板英文描述，从 52,070 B 降到约 49.3KB；`budget:studio` 95/95。
5. **Studio 导出包版本残留 0.27.0**：0.27.0 → 0.28.0 bump 后旧 19 款 `apps/*/dist` 未重建，`build:studio` 拷贝的是旧 dist；全量 `npm run build` 重建 20 款 dist + `.studio-bundles` + Studio 后 `e2e:studio` 91/91。
6. **app-feel2 全量在 hidden3d SW 更新握手处 CDP 超时（验收夹具修复，非产品逻辑）**：定位到无头软件 WebGL 下 hidden3d 菜单场景（1,200+ draw calls）持续满帧 rAF 会饿死浏览器进程的 SW `registration.update()` 任务（同页停掉 rAF 后 update 立即完成；`?nosw=1` 手动注册同样复现；与 SW 脚本 / 缓存 / 抓取处理无关）；`scripts/app-feel2.mjs` 仅在 `update()` 握手期间把 rAF 节流到约 8fps，握手结束立即恢复；不改产品代码与任何断言。修复后 `--app=hidden3d` 33/33、全量 `app-feel2` **660/660 PASS**。

## 4. 未验证 / 遗留

- **未做真机 / 原生壳编译验证**：iOS Safari、Android Chrome 真机、Capacitor 原生壳编译、真实触屏摇杆与技能手感、刘海 safe-area、硬件帧率与发热均未验证。
- 贴图、音频、draw calls 为软目标告警（硬限全过）。
- 旧 19 款本版仅 bump 版本、重建与重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。
