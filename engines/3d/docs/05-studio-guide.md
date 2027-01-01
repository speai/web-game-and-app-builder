# 05 · 网页游戏生成器 Studio 使用与扩展指南（0.8.0 旗舰版 1.0）

> 适用版本：**3d-game-generator 0.8.0**（2026-12-28）。本文所有数字均为实测（无头 Edge 159 / ANGLE Intel D3D11，Windows 本地；**未做真机实测**）。
> 相关文档：[01 总体计划 §7/§9/§10](./01-总体计划.md)、[02 旗舰质量契约](./02-旗舰质量契约.md)、[08 架构与核心边界 §14](./08-架构与核心边界.md)、[09 AI 交接手册](./09-AI交接手册.md)、[10 屏幕适配与性能契约 §13](./10-屏幕适配与性能契约.md)、[15 模型许可与素材准入 §11](./15-模型许可与素材准入.md)。

---

## 1. Studio 是什么

**在浏览器里把一款已验收的 F1 旗舰模板，四步变成你自己的 3D 网页游戏成品，并在本机导出可离线实玩的安装包。** 全程本地运行、零上传、零后端、零远程资源。

- **只列已验收旗舰**：4 款 F1 模板（`lane-runner` 车道疾跑 / `tilt-maze` 倾斜迷宫 / `whack3d` 地鼠三洞 / `hoops` 投篮机），没有低端模板、没有占位卡片、没有「即将上线」。
- **预览就是最终成品**：右侧手机框里跑的是各旗舰真实 Vite 构建产物（`apps/studio/dist/games/<slug>/`），不是缩略 demo；改品牌 / 皮肤 / 玩法参数即时重载生效；「全屏预览」走真实 Fullscreen API，全屏后即为移动端 App 体验。
- **同一内核两端复用**：网页端 Studio 与命令行 `create-game` 共用 `@games3d/studio-core` 的配置规范化、白标重写、ZIP 打包与单文件内联内核，输出结构、预算口径、许可文本完全一致。
- **白标只换皮、不换内核**：四款旗舰共用 `createWhitelabelRuntime(slug)`；运行时从 `window.__GAME_CONFIG__`（导出包的 `game-config.js`；单文件为内联配置）或 Studio 预览的 URL hash `#c=…` 读取 `GameConfig`，注入 CSS 变量、改标题 / meta / 启动屏品牌、把玩法参数写进内核构造选项。模板不匹配的配置会被忽略（不会把 hoops 配置套到 whack3d 上）。

### 1.1 关键文件

| 位置 | 作用 |
| --- | --- |
| `packages/studio-core/` | 纯函数内核（无 DOM / 无 three）：模板契约 `templates.ts`、主题 `theme.ts`、配置/分享链接 `config.ts`、指纹 `digest.ts`、白标 CSS/文案 `whitelabel.ts`、ZIP `zip.ts`、导出 `export.ts`、运行时 `runtime.ts`；**24 条单测**（`test/core.test.ts`） |
| `apps/studio/` | Vite 单页应用：`index.html`、`src/{main,style.css,bundle.ts,icons.ts}`；构建产物 `apps/studio/dist/` |
| `scripts/studio-bundles.mjs` | 把四款旗舰 app dist 打成单入口 `app.js` / `app.css` + `manifest.json` → `.studio-bundles/<slug>/` |
| `scripts/studio-e2e.mjs` + `scripts/studio-harness.mjs` | 零依赖 CDP 无头浏览器端到端（**91 项**）+ 离线实玩四旗舰导出物；产物写入 `docs/probes/<date>-studio-*.{json,png}` |
| `scripts/studio-budget.mjs` | 产物 + 导出预算门禁（**31 项**），报告 `docs/probes/<date>-studio-budget.json` |
| `scripts/build-pages.mjs` | 静态发布目录 `dist-pages/`（Studio 全站 + `play/index.html` 试玩画廊） |
| `scripts/create-game.mjs` | 命令行模板工厂：基于同一 `studio-core` 产出成品包与配置（见 §9） |
| `scripts/flagship-registry.mjs` | 四款旗舰统一登记（路径 / 截图 / 顺序），新脚本都从这里取 |
| `docs/probes/2026-12-28-studio-e2e.json` | 91/91 端到端报告（含 `exportsSummary` 各模板导出体积与 tier） |
| `docs/probes/2026-12-28-studio-budget.json` | 31/31 预算门禁报告 |
| `docs/probes/2026-12-28-studio-*.png` | 10 张真实截图（桌面 1440 五步 + PWA 离线实玩 + 全屏 + 移动 390 三步） |

---

## 2. 四步流程（网页端）

打开 Studio（本地 `npm run dev:studio`，或构建后的 `apps/studio/dist/index.html` 起静态服务）。

| 步骤 | 做什么 | 细节 |
| --- | --- | --- |
| **① 选模板** | 浏览 4 款旗舰卡片（实机截图 + 分类角标） | 7 大类筛选里当前有内容的分类：跑酷 / 解谜 / 街机 / 体育；搜索；★ 收藏；🕘 最近；🎲 随机开玩；空结果给空态不放假卡片。点卡片先 `__GAME_DESTROY__()` 释放旧预览的 GPU 资源再重载，切模板会重置品牌 / 皮肤 / 玩法为模板默认（收藏与最近保留） |
| **② 调玩法** | 渲染该模板声明的 4–6 个选项 | 选项与 Studio 单测 / 内核默认值一致，改动即写入配置并触发预览重载；右上「试玩一局」跳过倒计时真实开局验证参数是否进入内核（如 whack3d 经典 30s → `timeLimitMs=30000`、炸弹密集 → `hazardScale=1.6`） |
| **③ 挑皮肤** | 6 套 UI 主题 × 4 套调色预设 × 自定义主色 × 本地上传图标 | 主题：`cream / noir / mint / sakura / midnight / ember`；调色：`natural / neon / dusk / film`（作用于预览 canvas 的 CSS filter）；主色 `#rrggbb`（含对比度提示）；上传本地 PNG/JPG/WebP/SVG ≤ **200 KB**，本机 canvas 自动生成 4 张 PNG（192 / 512 / maskable 512 / apple-touch 180），不上传 |
| **④ 起名 / 合规 / 导出** | 品牌名（≤20 字）、副标题（≤40 字）；勾选合规确认；导出 4 种形态；复制分享链接 | 实时同步预览标题与启动屏品牌；**未勾选合规时 4 个导出按钮全部禁用，直调导出也会被拒绝**；分享链接为 `#c=…`（base64url 紧凑配置，不含图标文件）；顶部「导入配置」可读回任意 `game.config.json` / 分享 JSON 并直接跳到 Step 4 |

顶栏常驻：`本地生成 · 零上传`、版本号、`4 款旗舰已上线`、`导入配置`。配置、收藏、最近自动存 `localStorage`；`#c=` hash 链接打开时自动还原配置并进 Step 4。

### 2.1 四款模板默认值与可调维度

| 模板 | 默认品牌 | 默认主题 / 调色 / 主色 | 可调玩法（`--option`） |
| --- | --- | --- | --- |
| `lane-runner` | 车道疾跑 · 暮色霓虹 · 极速追尾跑酷 | `midnight` / `dusk` / `#38e8ff` | `difficulty`（relaxed/standard/intense）· `startTheme`（-1/0/1/2）· `powerUps`（布尔）· `nearMiss`（布尔）· `assistShield`（布尔）· `rushSeconds`（30/60/90） |
| `tilt-maze` | 倾斜迷宫 · TILT MAZE | `noir` / `natural` / `#e9a63a` | `tiltPower`（0.75/1/1.3）· `timeAttackSec`（30/45/60）· `timeBonusSec`（3/6/9）· `campaignStart`（0/4/8） |
| `whack3d` | 地鼠三洞 · WHACK 3D | `ember` / `neon` / `#ff8a3d` | `classicSeconds`（30/60/90）· `survivalLives`（2/3/5）· `hazards`（low/standard/high）· `themeSpanSec`（10/20/30） |
| `hoops` | 投篮机 · HOOP SHOT 3D | `noir` / `dusk` / `#ffa63d` | `moving`（布尔）· `classicSeconds`（30/45/60/90）· `streakLives`（2/3/5）· `goldenEvery`（0/3/5/7） |

单一数据源是 `packages/studio-core/src/templates.ts` 的 `TEMPLATES`；网页端 UI、`create-game --list`、导出白标、单测全部从这里读，不允许在别处另写一份默认值。

---

## 3. 实时预览与预览约定

- **iframe**：`apps/studio/index.html` 的 `#pv-frame`，`sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups"`（同源以读取预览 DOM 做就绪校验）+ `allow="fullscreen; autoplay; gamepad; focus-without-user-activation"` + `allowfullscreen`。
- **就绪判定防竞态**：`previewUrl(token)` 带 `&stamp=<token>`；`watchPreviewReady` 必须同时看到 `hook.ready === true` **且** `previewDocumentMatches`：iframe href 含当前 stamp + `#c=` hash，且 `documentElement.dataset.g3dDigest === configDigest(state.config)`。校验失败则 `previewReady=false` + toast 并中止试玩。
- **销毁约定**：四款旗舰均导出 `window.__GAME_DESTROY__()`（停循环、释放几何 / 纹理 / 渲染目标 / `forceContextLoss()`、移除监听、置 `destroyed` 标记）。e2e 连续切换 20 次断言每次先调 destroy、WebGL tracked 资源计数无线性累积（实测 274 → 274）。
- **暂停 / 可见性守卫**：四款旗舰 `pause()` / `onVisibilityChange()` 顶部均有 `destroyed` 守卫，避免预览被销毁时触发 `visibilitychange → pause → ui.setPhase` 崩溃。
- **无手势 focus**：lane-runner `focusSoon()` 在 `navigator.userActivation.hasBeenActive === false` 时直接返回，sandbox iframe 内不触发 `focus-without-user-activation` 违规。
- **全屏预览**：点「全屏预览」对 `#phone-frame` 调真实 `requestFullscreen()`（e2e 用 CDP 真实鼠标点击验证：`fsId=phone-frame`、1440×960、刘海栏隐藏、iframe 撑满、按钮变「退出全屏」，Esc 退出恢复）。
- **当前没有画质档切换控件**：预览内游戏按各自默认 `auto → ultra` 首选运行（e2e 断言 ultra 后处理生效）。画质档切换留作后续版本，不在 0.8.0 冒称存在。
- **预览调试钩子**：`window.__studio = { version, ready, templates, getState, getConfig, setTemplate, setConfig, setOption, goStep, reloadPreview, waitPreviewReady, setCompliance, exportForm, getLastExport, getPreviewInfo, readPreview, resetAll }`；`readPreview()` 返回 `{ state, stats, docTitle, brandTitle, appPhase, rootDataset, whitelabel, ... }`。仅供 e2e / 调试，不是公开 API。

---

## 4. 白标配置 `game.config.json`

```json
{
  "schema": 1,
  "template": "whack3d",
  "brand": { "name": "夜喵工坊", "subtitle": "NEKO NIGHT ARCADE" },
  "theme": "midnight",
  "stylePack": "film",
  "accent": "#7c9cff",
  "options": { "classicSeconds": 30, "survivalLives": 3, "hazards": "high", "themeSpanSec": 20 },
  "publish": { "sw": true },
  "generator": { "name": "3d-game-generator studio", "version": "0.8.0", "exportedAt": "2026-12-28T…Z" }
}
```

- **字段**：`schema` 固定 `1`；`template` ∈ 4 个 slug；`brand.name ≤ 20` 码点、`brand.subtitle ≤ 40` 码点（空副标题 warning 并回退默认）；`theme` / `stylePack` 见 §2；`accent` 归一化 `#rrggbb`；`options` 按模板 schema 容错回退默认；`publish.sw=false` 用于静态站点包（关闭 SW 注册，分享链接不携带）；`generator` 仅导出时写入。
- **指纹**：`configDigest(config)` 对 `[template, brand.name, brand.subtitle, theme, stylePack, accent, options]` 做 FNV-1a 32 位，输出 8 位十六进制（如 `b25beed1`），用于预览就绪校验、导出文件名、`<html data-g3d-digest>`。仅用于一致性判断，非安全用途。
- **分享链接**：`#c=` + base64url(compact JSON `{v:1,t,b:[name,subtitle],th,sp,a,o}`)；`decodeConfigHash` 兼容完整 `#c=…`、`c=…`、纯 token；非法输入返回 `null`；跨模板不套用。
- **导入**：顶部「导入配置」读 JSON → `tryNormalizeConfig` → 进 Step 4；`create-game` 输出的 `game.config.json` 可直接拖回 Studio 二次编辑。

---

## 5. 导出四种形态

勾选合规确认后解锁（页脚也有 PWA 快捷导出，共 5 个入口）。文件名基名 = `exportFileBase(config)`（品牌 ASCII 化或模板 slug + `-` + digest）。

| 形态 | 后缀 | 内容 | 预算（`EXPORT_LIMITS`） | 0.8.0 实测（e2e `exportsSummary`） |
| --- | --- | --- | --- | --- |
| **PWA 安装套件（首选）** | `.zip` | 完整构建 + 重写 `index.html` / `manifest.webmanifest` / `game-config.js` / 4 张图标 / `sw.js` + `sw-assets.json` / `licenses.json` + `licenses.html` / `README.txt`；完整可安装、离线可玩 | 软 13 MB / 硬 16 MB | lane-runner 3.01 MB · tilt-maze 2.82 MB · whack3d 2.66 MB · hoops 2.89 MB（tier 全 ok） |
| **单文件 HTML** | `.html` | 内联 JS / CSS / 资产（base64）/ 配置 / 图标 / 启动屏 + fetch shim；`file://` 双击即玩、零外部请求；超 20 MB 硬上限拒绝（提示改用 PWA） | 软 15 MB / 硬 20 MB | lane-runner 6.72 MB · tilt-maze 6.15 MB · whack3d 7.57 MB · hoops 7.34 MB（tier 全 ok） |
| **静态站点包** | `.zip` | 同 PWA 套件，但清除 `sw.js` / `sw-assets.json`、重写 HTML 去掉 SW 注册、`publish.sw=false`；适合任意静态托管 | 软 13 MB / 硬 16 MB | whack3d 2.66 MB（e2e 仅对 whack3d 走静态包全流程；其余三款同一 `buildZipExport('static')` 代码路径） |
| **配置 JSON** | `.json` | `serializeConfig`：完整配置 + `generator{name,version,exportedAt}`；可分享 / 导入 / 交给 `create-game` | — | 441 B |

- `sizeTier(bytes, soft, hard)` → `ok` / `warn` / `fail`；导出回执写入 `tier`，e2e 与 `budget:studio` 都断言 `tier !== 'fail'`。
- 许可与合规：PWA / 静态 / 单文件都带模板许可 + 本地模型登记（`licenses.html` / `licenses.json` / 单文件末尾注释）；模型仅 `z_image_turbo_int8_convrot + qwen_3_4b + ae`（Apache-2.0，输出无使用限制），见 [15](./15-模型许可与素材准入.md)。
- ZIP 打包为 `packages/studio-core/src/zip.ts` 零依赖实现（CRC32 + 可选 raw deflate 探测，不支持时 store）。
- **0.9.0 起的 SW 更新行为（D-058，导出物自动继承）**：Studio 0.9.0 未新增界面 / 导出功能；四旗舰 `public/sw.js` 已改为「首次安装（`!self.registration.active`）自动 `skipWaiting` 立即接管；已有旧版本在跑时新 SW 进 `waiting`，由页面 AppFeel 2.0 弹『发现新版本 · 立即更新』→ `postMessage({type:'SKIP_WAITING'})` → `controllerchange` 后自动 reload 一次」。因此：**0.9.0 重新导出的 PWA 套件**自带该更新提示握手（`VERSION` 为 `<slug>-v0.9.0`）；**静态站点包**仍无 SW、无更新提示；**单文件 HTML** 无 SW、无 AppFeel。旧版 0.8.0 导出的 PWA 套件不受影响也不具备新握手，需用 0.9.0 重新导出。`e2e:studio` 与 `budget:studio` 已在 0.9.0 构建上复跑通过（报告日期 2026-12-28）。

---

## 6. 构建管线

```powershell
# 全量（0.8.0 起 npm run build 一条命令串完）
npm run build
# 等价于：
npm run build:packages    # tsc -b 15 个 packages
npm run build:apps        # 四款旗舰 vite build（lane-runner → tilt-maze → whack3d → hoops）
npm run studio:bundles    # node scripts/studio-bundles.mjs → .studio-bundles/<slug>/{app.js,app.css,manifest.json}
npm run build:studio      # cd apps/studio && vite build → apps/studio/dist（games/ shots/ bundles/ legal/ studio-build.json）
```

> **改过 kernel / app / studio-core 源码后的重建顺序**固定为：`npm run build`（或按需 `build:packages → build:<slug> → studio:bundles → build:studio`）。只改 `apps/studio/src` 可只跑 `build:studio`；只改文档 / 脚本无需重建。

`apps/studio/dist/` 结构：

```
apps/studio/dist/
├─ index.html / assets/index-*.js / assets/style-*.css
├─ studio-build.json            # games 文件数 / shots 字节 / bundles 字节 / legal 列表
├─ games/<slug>/                # 四款旗舰完整 app dist（含 game-config.js、sw.js、manifest.webmanifest）
├─ shots/<slug>.png             # 四张实机截图（模板卡片 / 画廊用）
├─ bundles/<slug>/{app.js,app.css,manifest.json}
└─ legal/{LICENSE,THIRD_PARTY_NOTICES.md}
```

Vite 插件（`apps/studio/vite.config.ts`）负责把四款旗舰 dist、截图、`.studio-bundles`、legal 拷进 Studio dist；缺任何一项会直接构建失败。

本地开发：`npm run dev:studio`（Vite dev server；预览 iframe 需要 `games/<slug>/` 已存在，所以先至少跑过一次 `npm run build`）。

---

## 7. 验收与预算门禁

### 7.1 `npm run e2e:studio` —— 91 项（实测 PASS 91/91）

`scripts/studio-e2e.mjs` 零依赖 CDP 驱动无头 Edge/Chrome（`scripts/studio-harness.mjs`：查 `G3D_BROWSER` / `EDGE_PATH` / Windows Edge 路径 / Linux `/usr/bin/{microsoft-edge,microsoft-edge-stable,google-chrome,google-chrome-stable,chromium,chromium-browser}`；非 Windows 不加 `--use-angle=d3d11`）。约 1–2 分钟，报告写 `docs/probes/<date>-studio-e2e.json`，截图写 `docs/probes/<date>-studio-*.png`，并复制导出配置 `2026-12-28-studio-export-config.json`。

覆盖 13 组（91 项）：

| 组 | 断言要点 |
| --- | --- |
| 1 启动与目录 | `data-ready=1`；10 模板全展示无低端占位（断言数随 `Object.keys(HOOKS).length` 动态）；10 张实机截图加载成功；默认 lane-runner 预览就绪；白标 runtime `source=hash` 生效；品牌 / 标题 / 数据集同步；dusk 调色 canvas filter；ultra 画质真实渲染；预览零 errors；桌面 1440 无横向溢出 |
| 2 模板筛选与切换 | 搜索「投篮」精确命中 hoops；空态；收藏筛选；分类「跑酷」；切 hoops 先销毁旧实例再重载；hoops 白标正确；切 whack3d 恢复模板默认 `ember / neon` |
| 3 玩法参数 | Step 2 展示 whack3d 4 项参数；点击后配置与 UI 同步（经典 30 秒 + 炸弹密集）；参数变化触发重载回菜单；「试玩一局」真实开局 `timeLimitMs=30000`、`hazardScale=1.6` |
| 4 皮肤 / 图标 | 午夜主题 + 胶片调色 + 自定义主色写入配置；预览主题 / 风格 / 指纹一致；胶片 canvas filter；白标 CSS 注入；上传 PNG 自动生成 4 张 PNG（192/512/maskable 512/apple 180）；图标网格正常、Step 3 无横向溢出 |
| 5 起名 / 合规锁 | 品牌名 / 副标题实时同步预览与预览卡片；未勾选时 4 个导出按钮 + 页脚快捷导出全部禁用且直调被拒；勾选后解锁 |
| 6 导出与离线实玩 | 配置 JSON 可下载含 generator 元信息；PWA zip 字节数与回执一致，含 sw.js / sw-assets.json / manifest / 4 图标 / 许可文本；`game-config.js`、manifest、index.html 白标重写；自定义图标替换 4 张 PNG；licenses.json/html 含模板许可与本地模型；单文件 HTML 内联品牌/样式/配置/资产、≤20MB；静态包移除 SW 并关闭注册；四形态 tier 非 fail；PWA 解压本地 HTTP：就绪 + manifest 自检 + SW 接管 + `source=window` + 30s/1.6 入内核并真实得分；静态包无 SW 注册且可玩得分；单文件 `file://` 离线：就绪 + 零外部请求 + 白标完整（midnight / film / 指纹）+ 30s/1.6/ultra 实玩得分 + 零异常；**lane-runner / tilt-maze / hoops 各自**：Studio 导出单文件 + 离线白标零外部请求 + 真实游玩得分 + 零异常 + 导出 PWA 套件预算内 |
| 7 分享 / 导入 | 分享链接 `#c=`；打开分享链接直进 Step 4 完整还原；预览自动应用（whack3d + 夜喵工坊）；「导入配置」JSON 完整还原并跳 Step 4；预览就绪应用品牌与肤质 |
| 8 内存与资源 | 连续切换 20 次均先 `__GAME_DESTROY__` 再重载；20 次后 WebGL tracked 无线性累积（实测 274 → 274：geo 49 / tex 44 / prog 25） |
| 9 全屏 | 真实点击「全屏预览」→ `fsId=phone-frame`、1440×960、刘海栏 `display:none`、iframe 撑满、按钮「退出全屏」；Esc 退出恢复 |
| 10 移动 390×844 | 四步均无横向溢出（390/390）、卡片单列；手机框与 iframe 宽度自适应、按钮高度 ≥ 32、可点；顶栏 / 工作区 / 预览面板均在视口内 |
| 11 日志 | Studio 全程零未捕获异常 / 零 console error；无失败网络请求（仅预览切换主动中止除外，本轮 abortedBySwitch=0、realFailed=[]）；导出物离线页面零异常 |

**本轮（0.8.0 收口）修掉的真实问题**见 `docs/07-基座适配日志.md` 适配 #5；e2e 报告修复后的 `exportsSummary` 已含四旗舰 `pwa:*` / `single:*`、`static:whack3d`、`json` 体积与 tier。

### 7.2 `npm run budget:studio` —— 59 项（实测 PASS 59/59）

`scripts/studio-budget.mjs` 检查：

1. `apps/studio/dist` 完整（壳 + 11 游戏 / 11 截图 / 11 bundle / legal / build manifest）。
2. Studio 首包：HTML ≤ 12 KB（实测 4.9 KB）；入口 JS gzip ≤ 50 KB（实测 **40.10 KB gzip**）；CSS gzip ≤ 16 KB（实测 **7.07 KB gzip**）。
3. 每款旗舰（0.19.0 起 11 款）：完整 dist ≤ 11.5 MB（0.15.0 起 8→9 MB；0.16.0 起 9→10 MB；**0.17.0 起 10→11.5 MB**：画质 2.0 给 diorama 新增 1024² 无缝云海背景、hop-platform 新增 1024² 云海层，画质优先不压资产；0.19.0 实测 lane 5.50 / tilt 6.17 / whack 8.35 / hoops 7.23 / hop-platform 8.57 / match3-3d 7.27 / sokoban3d 9.56 / diorama 10.52 / cube-turn 6.72 / bowling 5.96 / **escape-room 11.35 MB**，均含 three + 资产 + 内嵌影棚 HDRI）；单入口 `app.js` ≤ 1.2 MB 且字节 / sha256 前 16 位与 `manifest.json` 一致；`app.css` ≤ 64 KB 且与 manifest 一致；实机截图 ≤ 2.5 MB。
4. 最新 `docs/probes/*-studio-e2e.json` 全绿（ok=true、failed=[]）且 `exportsSummary` 各旗舰 `pwa:*` / `single:*` 在软限内、tier ≠ fail、配置 JSON 非空。
5. 报告写 `docs/probes/<date>-studio-budget.json`；任一项失败退出码 1（0.19.0 实测 **PASS 59/59**）。

### 7.3 其它门禁

- `npm run build:pages` → `dist-pages/`（实测 234 文件 / 28.62 MB）：Studio 完整站点 + `play/index.html` 试玩画廊（四旗舰截图卡片 + 直玩链接 + 返回 Studio 按钮）+ `.nojekyll` + `404.html` + `studio-pages.json` 清单；`dist-pages/` 在 `.gitignore`，本地构建或 GitHub Pages 部署用。
- `npm run create-game`（见 §9）。
- `.github/workflows/ci.yml`：`npm ci → typecheck → test → catalog → compliance → assets:check → build → budget → budget:studio → build:pages → create-game（whack3d pwa,json 冒烟）`。**`e2e:studio` 需要本机/CI 有 Chromium 系浏览器，当前仅在 Windows 本机实跑并提交报告，未在 GitHub Actions Linux 上实跑验证**；CI 以仓库内最新 e2e 报告 + `budget:studio` 作门禁。

---

## 8. 合规与模型许可

- **导出前合规确认**是硬门禁：未勾选时 UI 禁用 + 程序拒绝。
- **本地模型白名单**：仅 `z_image_turbo_int8_convrot` + `qwen_3_4b` + `ae`（Apache-2.0，生成内容无使用限制）；FLUX dev / FLUX.2 klein 9B / Qwen-Image-2.1 等非商用 / 研究许可模型禁止进入管线（`docs/15` + `compliance` + `assets:check`）。0.8.0 **未新增任何模型或素材**，Studio 只消费四款旗舰已验收的资产。
- **代码许可**：仓库代码 MIT → 导出包附 `LICENSE` + `THIRD_PARTY_NOTICES.md` + `licenses.json/html`；字体全部系统字体，零 `@font-face`、零远程 URL。

---

## 9. 命令行模板工厂：`create-game`

> **与早期计划的差异（如实说明）**：`docs/01` 原先设想 `create-game` 是「复制 app 壳 + 自动登记新模板」的脚手架；0.8.0 实际落地为**基于 `@games3d/studio-core` 的成品生成 CLI**——因为四款旗舰 dist 已完整、直接复用同一套白标 / 打包 / 单文件内联内核即可产出与 Studio 完全同构的成品，且不会产生一套需要长期维护的模板脚手架代码。新旗舰的登记流程见 §10。

```powershell
npm run create-game -- --list
npm run create-game -- --template whack3d --name "夜喵工坊" --subtitle "NEKO NIGHT ARCADE" --id neko-night `
  --theme midnight --style film --accent "#7c9cff" `
  --option classicSeconds=30 --option hazards=high --quality ultra --orientation portrait

# CI 冒烟（默认品牌 + 只出 PWA/JSON）
npm run create-game -- --template hoops --form pwa,json --out dist-runtime/create-game-ci --force
```

| 参数 | 说明 |
| --- | --- |
| `--list` | 列出 4 模板默认品牌 / 外观 / 全部可调参数与取值 |
| `--template <slug>` | 必填，四选一 |
| `--name` / `--subtitle` | 品牌名 ≤20 字 / 副标题 ≤40 字；省略 `--name` 用模板默认品牌并在回执记 `defaultBrand: true` |
| `--id` | 产物与包标识，`^[a-z0-9][a-z0-9-]{1,23}$`；缺省 `<template>-<digest 前 6 位>` |
| `--theme` / `--style` / `--accent` | 校验合法性；非法值列出可选值并退出码 2 |
| `--option k=v` | 可重复；按模板 schema 校验（类型 / 枚举），未知 key 报错 |
| `--quality` | `auto`（默认）/ `ultra` / `high` / `smooth`；写入回执与 art-bible 作目标画质元数据（**不写入 `GameConfig`**——配置 schema 无此字段，运行时仍 auto 首选 ultra） |
| `--orientation` | `auto` / `portrait` / `landscape`；同上仅元数据 |
| `--form` | `all`（默认 = pwa,static,single,json）或逗号列表 |
| `--out` | 输出目录，默认 `generated/<id>`（`generated/` 已 gitignore）；非空需 `--force` |

输出目录内容（实测 `generated/neko-night/`，whack3d 定制：brand 夜喵工坊 / midnight / film / `#7c9cff` / 30s / 高危）：

| 文件 | 说明 | 实测体积 |
| --- | --- | --- |
| `game.config.json` + `<id>.game.config.json` | Studio 规范配置（含 generator），可拖回 Studio「导入配置」 | 441 B |
| `<id>-pwa.zip` | PWA 套件（含 `game-config.js`、SW、自定义品牌与许可文本） | 3.22 MB（tier ok） |
| `<id>-static.zip` | 静态站点包（关闭 SW） | 3.22 MB（tier ok） |
| `<id>-single.html` | 单文件离线 HTML | 8.51 MB（tier ok） |
| `assets.manifest.json` | 源模板资产登记：`app=<id>`、`generatedFrom`、`gameVersion 0.8.0`、`generatedAt`、entries | 27.6 KB |
| `art-bible.md` | 起始 Art Bible：定位 / 色板 / 调色光照 / 质量红线 / 玩法参数表 / 资产统计 / 白标与验收命令 | 2.5 KB |
| `README.txt` | 产物清单与使用方式（解压起 HTTP / 双击单文件 / 回 Studio） | 1.2 KB |
| `create-game.json` | 回执：id / digest / config / quality / orientation / forms / outputs（bytes、tier）/ sources | 1.4 KB |

错误处理：未知模板 / 参数 / 选项 / 非法值 → 退出码 2 并给出可选值；缺少构建产物 → 提示先 `npm run build` 退出码 1；单文件超 20 MB 硬上限 → 中止退出码 1。

---

## 10. 新增一款旗舰模板（扩展清单）

要让第 5 款旗舰进 Studio，按顺序改这些地方（缺一 Studio 构建或 e2e 会失败）：

1. **内核 + app + 资产**：按 [02 质量契约](./02-旗舰质量契约.md) 与 [09 交接手册](./09-AI交接手册.md) 完成旗舰 12 条 / 16 步 DoD；app 需接入 `createWhitelabelRuntime(slug)`、品牌文案钩子、`optionsOf()` 写入内核选项，并导出 `window.__GAME_DESTROY__()`。
2. **登记模板**：`packages/studio-core/src/templates.ts` 加一条 `TemplateManifest`（slug / 名称 / 分类 / 默认品牌 / 主题与调色 / options ≥4 维 / `cssVars` 映射 / `license` 等）；`TemplateSlug` 联合类型加 slug。同步在 `packages/studio-core/test/core.test.ts` 加默认值 / 规范化断言。
3. **登记路径**：`scripts/flagship-registry.mjs` 加 `FLAGSHIPS` 条目（slug / name / order / appDir / distDir / shot）。
4. **构建脚本**：根 `package.json` 加 `build:<slug>` 并加入 `build:apps`；`scripts/studio-bundles.mjs` / `apps/studio/vite.config.ts` / `scripts/build-pages.mjs` / `scripts/studio-budget.mjs` / `scripts/studio-e2e.mjs` 的循环或断言列表（`vite.config.ts` 内的 `FLAGSHIPS` 与 e2e 的导出记录列表目前是硬编码 4 款，需逐处补）。
5. **重建与验收**：`npm run build` → `npm run typecheck` → `npm test` → `npm run e2e:studio`（扩断言到新模板导出/离线实玩）→ `npm run budget:studio` → `npm run compliance` / `assets:check` / `catalog`。
6. **文档**：references 本指南 §2.1 表、`docs/01 §7`、`docs/08`、`docs/09`、README/CHANGELOG。

---

## 11. 常见问题与排错

| 现象 | 原因 / 处理 |
| --- | --- |
| Studio 构建报缺 `games/<slug>` / `shots` / `bundles` | 先 `npm run build`（串行完成 packages → apps → studio:bundles → studio） |
| e2e 预览一直不就绪 | 检查是否改过 kernel / app 却只重建了 Studio；按 §6 重建顺序；`readPreview()` 看 `rootDataset.g3dDigest` 是否等于 `configDigest(getConfig())` |
| e2e 找不到浏览器 | 设 `G3D_BROWSER=<chrome/edge 可执行文件>` 或 `EDGE_PATH`；Linux 候选见 harness `findEdge()` |
| 改了 `GameConfig` 字段 | 需同步 `normalizeConfig` / `validateConfig` / `serializeConfig` / `configDigest` / `whitelabel.ts` / `export.ts` / `create-game.mjs` 与单测；**不要**把 quality / orientation 塞进 `GameConfig`（会导致 normalize 丢字段或单测漂移） |
| `create-game` 输出目录已存在 | 加 `--force` 覆盖，或换 `--out` |
| `budget:studio` 报 e2e 报告缺失 | 先 `npm run e2e:studio` 生成最新 `docs/probes/*-studio-e2e.json` |

---

## 12. 未验证 / 已知边界（如实保留）

- 未做真机实测：全部 UI / 全屏 / 导出实玩均为无头 Edge 159 / ANGLE Intel D3D11 桌面环境 + 390×844 视口仿真；未在 iOS Safari / Android 真机验证安装、全屏、离线。
- 未在 GitHub Actions（ubuntu-latest）实跑 `e2e:studio` 与 `budget:studio`；harness 已加 Linux 浏览器路径与参数适配，但未验证。
- Studio 当前**没有**预览画质档切换控件（预览按各旗舰 auto→ultra 运行）；没有二维码分享（分享链接为 `#c=` 文本复制）；图标只在本机内存与导出包中生成，不持久化到 localStorage；无中英双语界面（中文单语）。
- 静态站点包全流程 e2e 只覆盖 whack3d；其余三款与 whack3d 共用同一 `buildZipExport('static')` 分支，仅单测覆盖打包逻辑。
- `create-game` 的 `--quality` / `--orientation` 只是回执与 art-bible 元数据，不改变运行时默认（运行时仍 auto 首选 ultra）。
- 导出包里的游戏离线可玩性依赖 Service Worker（PWA）或单文件内联；普通静态站点包无 SW、需整目录一起托管。

## 8. 0.20.0 第 12 模板 `td3d` 登记（Studio 实测 91/91 · 预算 63/63）

- 模板：`packages/studio-core/src/templates.ts` 新增 `td3d`（order 12、category `strategy` / 策略、`debugHook: '__td3d'`、`webZipMb: '8.6'`、`previewMode: 'campaign'`、`defaultBrand`: 立体塔防 / TOWER DEFENSE 3D、4 个玩法参数 `startGoldBonus [0,50,100,150]` / `extraLives [0,5,10]` / `startSpeed [1,2,3]` / `fastPrep toggle`、cssVars `--td-*` 9 项映射）。
- 端到端：`apps/studio/vite.config.ts` FLAGSHIPS 加 `td3d`；`apps/studio/src/bundle.ts` `STUDIO_VERSION='0.20.0'`；`e2e:studio` **91/91**、`budget:studio` **63/63**（12 游戏 / 12 截图 / 12 bundle / 最新 e2e）；td3d dist 8.34 MB / 69 文件，Studio 预览、白标改品牌文字（`wl.brandText`）、4 参数注入、离线导出包全验证。
- 未实现 / 未验证：cssVars `--td-*` 仅契约映射，`style.css` 尚未消费 `--td-gold / --td-ink` 等主题色（白标主题色视觉变化未实现，品牌文字变化已支持）；真机未验证。

## 9. 0.21.0 第 13 模板 `pool3d` 登记（Studio 实测 91/91 · 预算 67/67）

- 模板：`packages/studio-core/src/templates.ts` 新增 `pool3d`（order 13、category `sports` / 体育、`debugHook: '__pool3d'`、`defaultTheme: 'cream'`、`defaultStylePack: 'natural'`、`accent: '#ffd166'`、`defaultBrand`: 台球清台 / POOL CLEAR 3D、4 个玩法参数 `timedSeconds 60/75/90/120`（默认 90）/ `shotLimit 16/20/24/30`（默认 24）/ `guide` / `fastBreak`、cssVars `--pool-ink / --pool-dim / --pool-line / --pool-gold / --pool-red`）；`packages/studio-core/test/core.test.ts` 补 pool3d 默认值与规范化断言。
- 端到端：`apps/studio/vite.config.ts` FLAGSHIPS 加 pool3d（order 13、shot `docs/shots/pool3d/390x844-ultra.png`）；`apps/studio/src/bundle.ts` `STUDIO_VERSION='0.21.0'`；`flagship-registry` / `studio-bundles` / `examples` / `single-file` / `studio-e2e` / `app-feel2` 全量登记；`e2e:studio` **91/91**（13 模板）、`budget:studio` **67/67**（13 游戏 / 13 截图 / 13 bundle / 最新 e2e；pool3d dist 16.29 MB / 86 文件，上限 11.5→17 MB）、`app-feel2` **429/429**（十三旗舰 × 33）。Studio 预览、白标、导出 PWA zip 9.21 MB / 单文件 19.93 MB 全验证。
- 未实现 / 未验证：cssVars `--pool-*` 仅契约映射，`style.css` 尚未消费 `--pool-gold / --pool-ink` 等白标主题色变量；真机未验证；旧 12 款仅 bump 版本并重建 / 重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

## 10. 0.22.0 第 14 模板 `golf3d` 登记（Studio 实测 91/91 · 预算 71/71）

- 模板：`packages/studio-core/src/templates.ts` 新增 `golf3d`（order 14、category `sports` / 体育、`debugHook: '__golf3d'`、`defaultTheme: 'mint'`、`defaultStylePack: 'natural'`、`rig: 'orbit'`、`accent: '#ffd166'`、`defaultBrand`: 迷你高尔夫 / MINI GOLF 3D、4 个玩法参数 `tourHoles [18, 9]`（默认 18）/ `guide toggle` / `autoAdvance toggle` / `haptics toggle`）；`packages/studio-core/test/core.test.ts` 补 golf3d 默认值与规范化断言。
- 端到端：`apps/studio/vite.config.ts` FLAGSHIPS 加 golf3d（order 14、shot `docs/shots/golf3d/390x844-ultra.png`）；`apps/studio/src/bundle.ts` `STUDIO_VERSION='0.22.0'`；`flagship-registry` / `studio-bundles` / `examples` / `single-file`（golf3d 语法分支：`startTour()` → `skipToResult()`、启动 phase 读 `appPhase ?? phase`）/ `studio-e2e` / `app-feel2` 全量登记；`e2e:studio` **91/91**（14 模板）、`budget:studio` **71/71**（14 游戏 / 14 截图 / 14 bundle / 最新 e2e；golf3d dist 13.47 MB / 78 文件，上限 17 MB 不变）、`app-feel2` **462/462**（十四旗舰 × 33）。Studio 预览、白标改品牌文字、4 参数注入、导出 PWA zip 10.06 MB / 单文件 15.98 MB 全验证。
- 未实现 / 未验证：cssVars `--golf-*` 仅契约映射，`style.css` 尚未消费 `--golf-gold / --golf-ink` 等白标主题色变量；真机未验证；旧 13 款仅 bump 版本并重建 / 重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。

## 11. 0.23.0 第 15 模板 `rhythm3d` 登记（Studio 实测 91/91 · 预算 75/75）

- 模板：`packages/studio-core/src/templates.ts` 新增 `rhythm3d`（order 15、category `arcade` / 音乐节奏 `Rhythm`、`debugHook: '__rhythm3d'`、`defaultBrand`: 立体音轨 / BEAT LANE、`brandKeys`: `brand.title / brand.sub / brand.tagline`、4 个玩法参数 `speed [1,2,3,4]`（默认 `2`）/ `judge [strict,normal,relaxed]`（默认 `normal`）/ `lives [3,5,0]`（0 = 无限，默认 `5`）/ `haptics toggle`（默认 on）、`modes: stage / daily / endless`、`previewMode: 'stage'`、`webZipMb: '12.2'`、`cssVars` 6 项 `--r-ink / --r-ink-soft / --r-line / --r-accent / --r-accent-2 / --r-panel`）；`whitelabel.ts` `skinRules()` 新增 `rhythm3d` 分支：把 `--wl-accent / --wl-accent2 / --wl-ink / --wl-line`（或预览注入的 `--r-*`）映射到 `#app` 全主题 UI 强调色 / 墨色 / 边框（CTA、激活页签 / 分段钮、进度条渐变、副标、结算新纪录、面板边框），不改三舞台灯光主题；`packages/studio-core/test/core.test.ts` 更新为十五旗舰目录并新增 rhythm3d 默认值与规范化断言（选项键 `haptics / judge / lives / speed`、默认 `'2' / 'normal' / '5' / true`、`__rhythm3d`、icon / shot 路径）。
- 端到端：`apps/studio/vite.config.ts` FLAGSHIPS 加 rhythm3d（order 15、shot `docs/shots/rhythm3d/390x844-ultra.png` → `shots/rhythm3d.png`）；`flagship-registry.mjs` / `single-file.mjs`（rhythm3d 分支：`setOptions({ quality: 'ultra' })` → `startStage('neon-pulse')` → `advance / setAutoPlay(true) / seekTo(5200)` → 等 `appPhase==='playing'` 与 `score > 0` → `skipToResult()` → 断言 `appPhase==='result' && score>0`，并新增「内联单曲挑战『霓虹脉冲』：开局后托管连击得分并结算」检查）/ `app-feel2.mjs` / `studio-e2e.mjs` / `examples.mjs` 全量登记；`e2e:studio` **91/91**（15 模板）、`budget:studio` **75/75**（15 游戏 / 15 截图 / 15 bundle / 最新 e2e；rhythm3d dist 9.83 MB / 70 文件 ≤ 17 MB，app.js 1125.4 KB、app.css 22.3 KB、主图 1.25 MB）、`app-feel2` **495/495**（十五旗舰 × 33）。Studio 预览、白标改品牌文字、4 参数注入、导出 PWA zip 7.39 MB / 单文件 11.56 MB 全验证。
- 未实现 / 未验证：真机（iOS / Android / Capacitor 原生壳 / 真实打歌手感与音频延迟）未验证；旧 14 款仅 bump 版本并重建 / 重新导出，未逐款重跑各自 smoke / adapt / PWA 离线；白标皮肤仅在单文件 / Studio 导出实测 `data-whitelabel` 与品牌注入，未做逐主题视觉截图比对。

## 12. 0.24.0 第 16 模板 room-decor 登记（Studio 实测 91/91 · 预算 79/79）

- 模板：`packages/studio-core/src/templates.ts` 新增 `room-decor`（order 16、category `casual` / 装扮创作 `Cozy Room`、`debugHook: '__roomDecor'`、`defaultBrand`: 房间装扮 / COZY ROOM、`defaultTheme: 'cream'`、`defaultStylePack: 'natural'`、4 个玩法参数 `haptics toggle` / `mode [free,task,daily]` / `photoTilt [low,medium,high]` / `starter toggle`、`previewMode: 'free'`、`webZipMb: '8.0'`）；`whitelabel.ts` `skinRules()` 新增 `room-decor` 皮肤分支；`studio-core/test/core.test.ts` 更新为十六旗舰目录并新增 room-decor 断言。
- 端到端：`apps/studio/vite.config.ts` FLAGSHIPS 加 room-decor（order 16、shot `docs/shots/room-decor/390x844-ultra.png` → `shots/room-decor.png`）；`flagship-registry.mjs` / `single-file.mjs`（room-decor 分支：`__roomDecor` 进入自由装修 → 摆放家具得分 → 断言分数与家具数）/ `app-feel2.mjs` / `studio-e2e.mjs` / `examples.mjs` 全量登记；`e2e:studio` **91/91**（16 模板）、`budget:studio` **79/79**、`app-feel2` **528/528**（十六旗舰 × 33）。
- 尺寸与产物：room-decor dist **90 文件 9.09 MB**（≤ 17 MB），`app.js` 1161.3 KB、`app.css` 32.2 KB、主图 `390x844-ultra.png` 799 KB；导出 `examples/room-decor/room-decor-0.24.0-web.zip` 5.82 MB（93 entries）与 `room-decor-0.24.0-single.html` 10.49 MB（内联 74 件 6.65 MB，verify 13/13 PASS）。
- 未实现 / 未验证：真机（iOS / Android / Capacitor 原生壳）未验证；旧 15 款仅 bump 版本并重建 / 重新导出，未逐款重跑各自 smoke / adapt / PWA 离线。
