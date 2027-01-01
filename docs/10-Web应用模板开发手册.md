# SpecForge Web 应用模板开发手册（App Kit 2.0 / Curio Kit 2.0）

> 版本：v0.7.0（2027-01-01） · 适用范围：`engines/web/` 下全部 60 个 Web 应用（12 个经典应用 + 48 个奇趣实验室 Curio 应用）。
> 读者：新增/修改 Web 应用模板的开发者，以及编写探针、目录、文档与验收记录的人。
> 口径：全部应用纯前端、无远程依赖、无账号、无追踪；每个应用是一份可独立离线打开的单文件 HTML，同时可由工作台导出单文件 / PWA / 静态包。

---

## 1. 60 个应用的地图

| 分组 | 数量 | 说明 |
|---|---:|---|
| 经典应用（legacy） | 12 | 番茄钟、单位换算、闪卡、活动落地页、白噪音机、封面排版器、倒计时、测验、请柬、作品集、AA 分账、配色板 |
| 奇趣实验室 Curio（新） | 48 | 奇想型 29 + 巧用型 19；12 个镇店招牌；四季各 12 个；分属 10 个应用家族 |
| 合计 | 60 | 目录 `catalog/catalog.json` 共 203 条（123 个 2D 游戏 + 20 个 3D 旗舰 + 60 个 Web 应用） |

奇趣实验室的 10 个家族：`tool`（工具）、`learning`（学习）、`marketing`（活动与营销）、`showcase`（展示）、`creative`（创意生活）、`data`（数据）、`generator`（生成器）、`play`（奇趣互动）、`ritual`（生活仪式）、`sim`（模拟沙盘）。

目录构建：`npm run catalog:build` 读取 `engines/web/templates/*/manifest.json`，生成 `catalog/catalog.json` 与工作台静态目录；`--check` 校验计数、双语、家族、能力、slug 唯一与类型。

---

## 2. 目录结构与数据流

```text
engines/web/
  templates/<slug>/manifest.json     # 单一事实源：元数据 + 配置 + 能力 + 许可
  src/
    kit.ts                           # appShell / 主题 / escapeHtml / jsonForScript
    curio.ts                         # Curio Kit 2.0：共享 CSS + 运行时 prelude + renderCurio()
    meta.ts                          # manifest 加载与类型
    render.ts                        # 60 个模板的按 slug 动态 import（每模板独立 chunk）
    templates/<slug>.ts              # 模板：render + body + css + script
packages/engine-adapters/src/
  types.ts                           # AppFamily / WebOptionKind / CatalogOption（含 defaultEn）
  engineweb.ts                       # Web 适配器；getPipeline() 动态生成 AppSpec（6 节点 / 4 门禁 / 2 未验证声明）
scripts/
  build-catalog.mjs                  # manifest → catalog
  build-gamespec.mjs                 # 143 个游戏静态 AppSpec（Web 由 engineweb 动态生成，不写静态文件）
  lib/webapps-harness.mjs            # 通用 Curio 探针 harness（runCurioApp）
  probe-curio-apps.mjs               # 单独跑 Curio（--slug= / --limit=）
  probe-webapps.mjs                  # 旧 12 应用 178 项 + 48 Curio 合并全量
  audit-web-capabilities.mjs         # 15 项能力静态证据审计
  audit-bundle.mjs                   # 入口 / 单应用 chunk / 首屏预算
  probes/webapps/<slug>.mjs          # 每个应用一份探针契约（60 份）
```

数据流：`manifest.json` → `build-catalog` → `catalog.json` → 工作台列表/筛选/配置/预览 → `render.ts` 动态导入模板 → `curio.ts` 拼装单文件 HTML（srcdoc）→ 同一份 HTML 用于预览与全部导出。

---

## 3. Manifest 字段规范

```jsonc
{
  "slug": "paper-theater",            // 必填，唯一，kebab-case，与文件名/目录/探针一致
  "title": "纸片剧场",                 // 中文名
  "titleEn": "Paper Theater",
  "tagline": "三张纸片，六秒钟的一出小戏", // 中文一句话（≤25 字最佳）
  "taglineEn": "Three paper cutouts, one six-second play",
  "summary": "……",                    // 中文简介（2–3 句，说清玩法与带走什么）
  "summaryEn": "……",
  "appFamily": "play",                // 10 家族之一：tool/learning/marketing/showcase/creative/data/generator/play/ritual/sim
  "capabilities": ["offline", "pwa", "image-export", "json-export", "storage"], // 15 项能力子集，必须逐项有静态与探针证据
  "tags": ["纸偶", "动画", "paper", "theater"], // 中英混合，用于搜索与同义词
  "glyph": "⌂",                       // 单字形图标（英文界面避免用汉字字形）
  "tone": ["#fb7185", "#fbbf24"],     // 卡片渐变主色两枚
  "version": "0.7.0",                 // 统一版本号
  "license": {
    "code": "MIT",
    "assets": "程序化原创：Canvas / SVG / DOM 代码绘制 + WebAudio 合成，无外部素材（CC0-1.0）。",
    "assetsEn": "Procedural originals: Canvas / SVG / DOM drawing + WebAudio synthesis, no external assets (CC0-1.0).",
    "models": []
  },
  "curioType": "whimsy",              // 仅 Curio：whimsy 奇想型 / clever 巧用型
  "difficulty": "S",                  // 仅 Curio：S / A / B
  "flagship": true,                   // 仅 Curio：是否 12 招牌之一
  "season": 1,                         // 仅 Curio：1 / 2 / 3 / 4
  "takeaway": "一段 6 秒纸偶戏 WebM + 海报 + 场景 JSON", // 用户能带走的结果
  "takeawayEn": "6-second WebM + poster + scene JSON",
  "options": [ /* 见 §4 */ ]
}
```

### 3.1 48 个 Curio 与 12 个招牌

- 12 个招牌（全为奇想型）：`sound-garden`、`paper-theater`、`word-aquarium`、`dream-luggage`、`ink-observatory`、`hanzi-autopsy`、`type-walk`、`marble-records`、`monster-tailor`、`ant-trails`、`cymatics-sand`、`echo-cave`。
- 四季各 12 个：第 1 季怪奇初醒（5 招牌 / 9 奇想）、第 2 季脑洞课堂（1 招牌 / 7 奇想）、第 3 季造物怪店（3 招牌 / 7 奇想）、第 4 季奇异沙盘（3 招牌 / 6 奇想）。
- 合计奇想 29 + 巧用 19；工作台「奇趣实验室」货架、`奇想` 徽标、场景入口与「摇一个」都读取这些字段。

---

## 4. 12 种富配置字段

`WebOptionKind` 定义在 `packages/engine-adapters/src/types.ts`，工作台 `optionControl()` 与 `defaultEn` 注入在 `apps/workbench/src/main.ts`。

| kind | 控件 | 默认值类型 | 额外字段 | 运行时读取 |
|---|---|---|---|---|
| `choice` | 分段按钮 / 下拉 | string | `choices:[{value,label,labelEn}]` | `OPT.key` 字符串 |
| `toggle` | 开关 | boolean | — | `OPT.key === true` |
| `number` | 数字输入 | number | `min,max,step,unit,unitEn` | `Number(OPT.key)` |
| `text` | 单行输入 | string | `maxLength` | `String(OPT.key)` |
| `textarea` | 多行输入 | string | `maxLength` | `String(OPT.key)` |
| `range` | 滑块 | number | `min,max,step,unit,unitEn` | `Number(OPT.key)` |
| `color` | 颜色选择 | string (`#rrggbb`) | — | 校验 `/^#[0-9a-fA-F]{3,8}$/` 后使用 |
| `date` | 日期选择 | string (`YYYY-MM-DD`) | — | `String(OPT.key)` |
| `list` | 每行一条的列表 | string[] | `maxItems` | `Array.isArray(OPT.key) ? OPT.key.map(String) : []` |
| `time` | 时间选择 | string (`HH:MM`) | — | `String(OPT.key)` |
| `url` | 链接输入 | string | `maxLength` | 仅作为展示文本，`escapeHtml` 后输出；禁止 `javascript:` |
| `select-multi` | 多选芯片 | string[] | `choices` | `Array.isArray(OPT.key)` |

### 4.1 `defaultEn`（英文模式默认内容）

- 任何 `default` 含中文文本/列表的选项，必须同时提供 `defaultEn`；`choices[].label` 也必须提供 `labelEn`。
- 工作台在三处使用 `defaultEn`：① `optionControl()` 的当前值 `cfg.options[key] ?? (isEn() && opt.defaultEn !== undefined ? opt.defaultEn : opt.default)`；② `selectEntry()` 的英文分支把 `state.config.options[key]` 中等价于中文默认的预填值替换为英文默认；③ 目录双语字段（`labelEn/helpEn/defaultEn`）由 `build-catalog` 原样带入 `catalog.json`。
- 不要用「英文界面仍然显示中文默认」偷懒：`audit:en` 与 48 份 Curio 探针的英文断言都会检查。

### 4.2 选项在模板中的读取原则

```js
var raw = Array.isArray(OPT.items) ? OPT.items.map(String).filter(Boolean) : [];
if (!raw.length) raw = EN ? ['English fallback'] : ['中文兜底'];
var text = String(OPT.note ?? (EN ? 'English default' : '中文默认')).slice(0, 120);
var color = /^#[0-9a-fA-F]{3,8}$/.test(String(OPT.tint)) ? String(OPT.tint) : '#fb7185';
```

- 列表必须做空值兜底；空输入时界面显示引导文案而不是崩溃。
- 颜色、数字、枚举一律 clamp/校验；文件导入和分享载荷同样校验后再渲染（所有输出走 `textContent` 或 `escapeHtml`）。

---

## 5. Curio Kit 2.0 运行时

`engines/web/src/curio.ts` 的 `renderCurio(input, def)` 把 `CURIO_CSS`、模板 `css`、`body` 与运行时 `prelude + script` 一起交给 `appShell()`，生成一份内联全部 CSS/JS 的单文件 HTML。`appShell()` 外层是 IIFE + `'use strict'`，无任何远程请求。

### 5.1 模板入口

```ts
import { curioHeader, renderCurio, type CurioInput } from '../curio';
import { escapeHtml } from '../kit';

export function renderMyApp(input: CurioInput): string {
  const en = input.lang === 'en';
  const S = en ? { /* 英文界面文案 */ } : { /* 中文界面文案 */ };
  const body = `<a class="skip-link" href="#appMain">${escapeHtml(S.skip)}</a>
<main id="appMain" class="sf-app">
${curioHeader(input, en ? '✦' : '图', '奇趣实验室 · …', 'Curio Lab · …')}
<div class="sf-grid">
  <section class="sf-panel">
    <button id="primaryBtn" class="sf-btn primary wide" type="button">…</button>
    <button class="sf-btn" type="button" data-export="png">…</button>
    <button class="sf-btn" type="button" data-share>…</button>
    <p class="sf-status" id="status" role="status">${escapeHtml(S.status)}</p>
  </section>
  <section class="sf-stage">
    <canvas id="mainCanvas" class="sf-canvas" aria-label="${escapeHtml(S.scene)}"></canvas>
  </section>
</div>
</main>`;
  const css = `.sf-canvas{aspect-ratio:4/3}`;
  const script = `
var cv=$('#mainCanvas');
function draw(){var g=fitCanvas(cv),c=g.ctx,w=g.w,h=g.h;/* … */}
on($('#primaryBtn'),'click',function(){/* 主流程：写 storeSet / playTone / draw / status */});
draw();
markReady(function(){return { /* 可比较的状态快照字段 */ };});`;
  return renderCurio(input, { slug: 'my-app', css, body, script });
}
```

硬约定（探针与门禁依赖）：

- 主容器必须是 `#appMain`；主按钮必须是 `#primaryBtn`（≥44×44）；状态行 `#status`（`role="status"`）；至少一个 `canvas.sf-canvas` 或等价舞台。
- `markReady(snapshot)` 必须调用，且返回对象/函数的 `JSON.stringify` 在主流程后发生变化（或同时触发 `storeSet` / `playTone` / 分享写入）。
- 所有导出按钮用 `data-export="<type>"`，分享按钮用 `data-share`。

### 5.2 运行时 prelude 速查

| 分类 | API | 说明 |
|---|---|---|
| DOM | `$(sel,root)` / `$$(sel,root)` / `on(el,ev,fn)` | `querySelector` / 数组化 `querySelectorAll` / 安全事件绑定 |
| 数学 | `clamp(v,a,b)` / `lerp(a,b,t)` / `pad2(n)` / `noteFreq(m)` | 夹取、插值、两位补零、MIDI→Hz |
| 随机 | `hashStr(str)` / `rng(seed)` | FNV-1a 哈希与确定性 PRNG（用于程序化绘制、可复现） |
| 反馈 | `toast(msg)` / `status(msg)` | 轻提示（2.2s 自动消失） / 写入 `#status` |
| 下载 | `dl(name,data,mime)` / `saveText` / `saveJson` / `saveCsv` | 创建 Blob 并触发 `<a download>`，记录 `__dlCount` 与 `data-last-download` |
| 画布 | `fitCanvas(cv)` / `canvasBlob(cv,cb,type,q)` / `savePng(cv,name)` / `saveSvg(svg,name)` | DPR 上限 2 的 2D 适配；PNG 下载；SVG 文本下载 |
| 音频 | `ac()` / `playTone(freq,dur,type,vol,delay)` / `playNoise(dur,vol)` | 手势内首次调用解锁 WebAudio；成功发声后写 `body.dataset.audio='1'` |
| 文件 | `saveWav(samples,sr,name)` / `saveMidi(notes,name)` / `savePdf(title,lines,name)` / `savePdfFromCanvas(cv,name)` | 16-bit 单声道 WAV；SMF MIDI；A4 单页 PDF（图片或文字行） |
| 视频 | `saveWebm(cv,ms,frame,name,fallback)` | `captureStream(0)` + `track.requestFrame()` + `MediaRecorder`（VP8，1.5 Mbps，start(250)）；不支持时执行 `fallback` |
| 存储 | `storeKey(k)` / `storeGet(k,fb)` / `storeSet(k,v)` / `storeDel(k)` | `localStorage` 键为 `sfweb:<slug>:<k>`；写入同时设 `body.dataset.saved='1'` |
| 分享 | `shareLink(payload)` / `copyText(s)` / `readShare()` | `#s=<base64>` 写入历史并复制链接；设置 `window.__sfApp.lastShare` 与 `body.dataset.shared='1'`；禁止携带隐私正文 |
| 导入 | `readJsonFile(input,cb)` / `readTextFile(input,cb)` | 仅浏览器内 `FileReader`，绝不上传 |
| 生命周期 | `markReady(snapshot)` | 设置 `body.dataset.ready='1'` 与 `window.__sfApp = { ready, slug, lang, options, snapshot }` |

### 5.3 共享 CSS 令牌与组件类

`CURIO_CSS` 基于 `appShell()` 的主题变量 `--bg / --surface / --surface2 / --ink / --muted / --line / --brand / --on-brand`（三套主题：午夜、纸白、松林）。常用类：`sf-app`、`sf-head`、`sf-mark`、`sf-kicker`、`sf-grid`、`sf-panel`、`sf-stage`、`sf-stage-head`、`sf-title`、`sf-canvas`、`sf-row`、`sf-col`、`sf-btn`（`primary` / `ghost` / `small` / `wide`）、`sf-input`、`sf-select`、`sf-area`、`sf-label`、`sf-chips`、`sf-chip`、`sf-badge`、`sf-note`、`sf-status`、`sf-disclaimer`、`sf-list`、`sf-metrics`、`sf-metric`、`sf-toast`、`sf-credit`。

- 按钮、输入、选择框 `min-height:44px`；`@media (max-width:430px)` 进一步压缩标题与标记尺寸。
- `@media (prefers-reduced-motion: reduce)` 在 `baseCss()` 内把动画/过渡压到 0.001ms；画布动画在 `document.hidden` 时暂停 rAF 与音频。
- 禁用远程字体：优先系统字体栈；中文可用 `"Noto Serif SC"` 作为本地候选，不 `@import`、不加载字体文件。

---

### 5.4 App Relay 应用接力（`apps/workbench/src/relay.ts`）

- **协议**：`{ v: 1, from: <slug>, kind: <kind>, data: {...} }` → `JSON.stringify` → UTF-8 → base64url；载荷硬上限 **4096 B**；`decodeRelay()` 校验 `v === 1`、`from` 在白名单、`kind` 与 `data` 结构合法，非法载荷返回 `null` 绝不抛错。
- **跨页传递**：写入同源 `localStorage` 临时槽 `sfweb:relay`（`writeRelaySlot`），跳转 / 选中目标应用后 `readRelaySlot` 回读并 `decodeRelay`；`selectEntry(id, { relay })` 在英文默认值生效后调用 `applyRelay` 覆盖目标配置，再触发预览重建。
- **6 条真实链（5 个来源）**：`color-palette → monster-tailor`（body 主色）、`sound-garden → marble-records`（scale + bpm 归档 70–140 / 5）、`sound-garden → beat-blocks`（bpm 归档 70–150 / 2）、`flashcards → memory-palace`（牌组 6 词按语言映射）、`mood-weather → today-cinema`（sunny→brave / cloudy→soft / rainy→calm / storm→restless / snow→soft）、`countdown → invitation`（eventDate 归一 + 邀请语「诚挚邀请：label」）。
- **工作台 UI**：`renderInspector()` 对来源应用输出 `#relay-block`（`data-relay-to` 按钮，中英 label / hint）；点击后构造并写槽、回读校验、调用 `selectEntry`，toast 显示映射后的目标配置键。
- **测试**：`apps/workbench/test/relay.test.ts`（9 项：链数、往返、非法载荷、槽篡改、6 条映射与夹紧、语言分支、无链来源）；`scripts/probe-app-relay.mjs`（真实工作台点击 6 条链，token 解码 / 目标选中 / 配置落点 / 预览 ready / 0 异常，31/31）。

---

## 6. 能力字典（15 项）与证据要求

| 能力 | 含义 | 静态/运行时证据（audit-web-capabilities + 探针） |
|---|---|---|
| `offline` | 无远程依赖 | HTML 内无 `http(s)` 资源引用；探针网络拦截 0 远程 |
| `pwa` | 可安装 PWA | 导出 PWA ZIP 含 manifest + service worker；Chromium `getInstallabilityErrors` 0；离线重载成功 |
| `audio` | WebAudio 发声 | 主流程手势后 `body.dataset.audio === '1'` |
| `image-export` | PNG 导出 | 点击 `[data-export="png"]` 下载 `.png` 且字节/尺寸合法 |
| `svg-export` | SVG 导出 | 下载 `.svg` 且以 `<svg` 开头、含矢量图元 |
| `audio-export` | WAV 导出 | 下载 `.wav`，RIFF/WAVE 头、采样率与时长合法 |
| `storage` | 本地存储 | 交互后 `localStorage` 存在 `sfweb:<slug>:` 前缀键（≥1） |
| `share-link` | 分享链接 | 点击 `[data-share]` 后 `#s=` 载荷、`body.dataset.shared='1'`、toast/状态变化 |
| `csv-export` | CSV 导出 | `.csv` 含 UTF-8 BOM、表头与行数合法 |
| `json-export` | JSON 导出 | `.json` 可解析，含 `schemaVersion: 1` 与必要字段 |
| `json-import` | JSON 导入 | 导入后状态变化并回写界面/画布 |
| `file-import` | 文本/词库导入 | `FileReader` 读入后词表/数据变化，无网络请求 |
| `webm-export` | WebM 导出 | 下载 `.webm` 字节 > 阈值（录制主链路 ≥ 100 KB；降级路径产出关键帧 PNG/JSON 并说明） |
| `midi-export` | MIDI 导出 | `.mid` 以 `MThd` 开头，轨道/事件合法 |
| `print` | 打印/PDF | 下载 `.pdf` 以 `%PDF-` 开头，或 `window.print()` 被真实调用并记录 |

规则：manifest 里声明的每个能力必须同时有静态实现证据与探针通过证据；**不允许空声明**。`npm run audit:web-capabilities` 输出 `docs/probes/2027-01-01-web-capabilities.json`（60/60）。

---

## 7. 探针契约（每应用一份）

路径：`scripts/probes/webapps/<slug>.mjs`。最低字段：

```js
export default {
  slug: 'paper-theater',
  titleZh: '纸片剧场', titleEn: 'Paper Theater',
  cjkContent: false,            // 仅 hanzi-autopsy / measure-zoo / poem-vending 为 true（汉字/量词/诗句是内容本身）
  marker: '#appMain',
  primary: '#primaryBtn',
  primaryLabel: /纸偶|演|开演/,   // 用于核对主按钮文案
  theme: 'midnight',
  capabilities: ['image-export', 'json-export', 'storage'], // 探针侧要逐项验证的导出/能力
  exports: ['png', 'json'],
  share: true,
  audio: false,
  check: async () => true,       // 可选的内容/文案/边界附加断言
};
```

harness（`scripts/lib/webapps-harness.mjs` 的 `runCurioApp`）在独立标签页打开 `?lang=zh&tab=apps&app=web%3A<slug>`，依次验证：

1. 预览基线：srcdoc 体积、同源渲染、无横向溢出、零远程引用、a11y（`#appMain` / `#primaryBtn` / `#status` / `lang`）、三主题切换、署名。
2. 主流程：`Page.bringToFront` 后点击 `#primaryBtn`，快照/状态变化；`audio` 能力等待 `body.dataset.audio=1`。
3. 本地存储：`sfweb:<slug>:` 键 ≥1。
4. 分享链接：`#s=` 载荷 + 历史 + 提示。
5. 每个导出类型的真实下载：文件落盘、字节/头/可解析性/关键字段。
6. 三主题（午夜/纸白/松林）+ 英文模式（`?lang=en`）：`html lang=en`、`cjkContent=true` 仅放行内容，其余 chrome/舞台/配置/模板 0 中文残留。
7. 单文件 HTML 导出：下载、字节、同源标题/主容器/署名、无外部脚本样式、≤300 KB。
8. PWA 套件 ZIP：index/manifest/sw/双图标/README/ATTRIBUTION、standalone、相对 `start_url`、SW 注册；Chromium 可安装性 0 错误；真实离线重载。
9. 减少动效：`prefers-reduced-motion` 命中时 animation/transition ≤0.002s。
10. 单文件离线 `file://` 三视口（390×844 / 768×1024 / 1440×900）：无横向溢出、主控件 ≥44px、无崩溃文案、0 异常。
11. 0 未捕获异常 / 0 控制台错误。

单跑与全量：

```powershell
npm run workbench:build
node scripts/probe-curio-apps.mjs --slug=paper-theater
node scripts/probe-curio-apps.mjs --limit=4
$env:CURIO_REPORT='docs/probes/2027-01-01-curio-webapps.json'; node scripts/probe-curio-apps.mjs
npm run probe:webapps        # 178 项旧 12 应用 + 48 Curio 合并
```

常见坑：

- **后台标签页 rAF 被节流**：harness 在进入应用与导出循环前调用 `Page.bringToFront`；Canvas 录制类 WebM 必须依赖这一调用，否则 MediaRecorder 只录到首帧。
- **英文默认值**：`manifest.options[].defaultEn` + 模板里的英文兜底缺一不可；列表为空时也不要回落中文。
- **存储断言**：主按钮提前 `return` 的分支也要先 `storeSet`（看到 `measure-zoo` 的教训），否则「点了但没写键」。
- **脚本语法**：模板里 `script` 是字符串，TS 编译器不会检查其内部 JS 语法；改完用 Node `new Function(code)` 或单跑探针验证。
- **`cjkContent` 滥用**：只允许 3 个语言/文字内容应用；其他应用出现 `DIV.sf-mark` 汉字也会失败（英文界面请用 `en ? '✦' : '字'`）。

---

## 8. 英文化、隐私、内容边界

- 英文界面：所有界面文案（标题、kicker、按钮、状态、toast、aria-label、画布内文字）必须有 EN 分支；`curioHeader(input, en ? '✦' : '汉', '中文 kicker', 'English kicker')`。
- 虚构类（`nonsense-bureau`、`secret-base`、`cosmic-lost-found`、`human-manual`、`today-cinema`、`party-badge`）在界面和导出图上醒目标注「虚构 / 仅供娱乐」，不冒用真实机构名、公章或证件版式。
- 隐私类（`dream-luggage`、`awkward-museum`、`mood-weather`、`life-nutrition`）默认只存本地；分享默认脱敏（正文不进链接）；提示不要填写真实姓名与敏感信息；提供一键清空；`life-nutrition` 标注「娱乐化自我记录，不是健康或营养建议」，`breath-conductor` 标注「非医疗建议，如有不适请停止」。
- 不使用摄像头、麦克风、定位；不接第三方广告或带追踪参数的外链；所有输入均转义/白名单校验。

---

## 9. 包体与性能预算

| 指标 | 目标 | 工具 |
|---|---|---|
| 工作台入口 JS | ≤300 KiB gzip（硬上限 320） | `npm run audit:bundle` |
| 单应用 chunk | ≤35 KiB gzip；Canvas/音频/沙盘旗舰 ≤50 KiB | 同上 |
| 首屏关键路径 | ≤340 KiB gzip | 同上 |
| 单文件导出 | ≤300 KiB（无内嵌大素材） | `probe:webapps` |
| 预览首交互 | 本地桌面 ≤1.5s；4× CPU + Fast 3G ≤3.5s（基线实测校准） | `probe:workbench-ia` / `probe:curio-device` |
| 渲染上限 | DPR ≤2；墨滴粒子 ≤700；声波粒子 1400（单点绘制）；指尖星系天体 ≤24；蚂蚁 ≤300；细胞格 ≤80×80；弹珠 ≤12；页面不可见时暂停 rAF 与音频 | 模板与探针静态检查 |

---

## 10. 新增一个 Curio 应用的标准流程

1. **概念卡**：写清 slug / 中英文名 / 家族 / 奇想或巧用 / 难度 / 3 秒魔法时刻 / 核心动词 / 怪点 / 带走什么（模板见 `docs/11` §1）。
2. **manifest**：新建 `engines/web/templates/<slug>/manifest.json`，按 §3 填全；`defaultEn` 与 `labelEn` 不遗漏。
3. **模板**：在 `engines/web/src/templates/<slug>.ts` 实现 `render<Name>(input: CurioInput)`，只返回 `renderCurio(...)`。
4. **注册**：在 `render.ts` 的 `RENDERERS` 中加一条动态 `import('./templates/<slug>')`；`meta.ts` 走 manifest 自动发现，无需静态 import。
5. **探针**：新增 `scripts/probes/webapps/<slug>.mjs`，声明能力、导出、分享、`cjkContent` 等。
6. **构建目录**：`npm run catalog:build`（必要时同步 `build-gamespec` 的 Web 动态逻辑无需改）。
7. **本地单跑**：`npm run workbench:build` → `node scripts/probe-curio-apps.mjs --slug=<slug>`，直到全绿。
8. **门禁**：`npm run typecheck` → `npm test` → `npm run audit:web-capabilities` → `npm run audit:bundle` → `npm run probe:workbench-ia` → `npm run probe:webapps` → `npm run audit:en` → `npm run probe:beta`。
9. **视觉与文案**：三视口截图 + 拼版目检 + 文案/免责声明/隐私审校，记录进验收报告。
10. **文档与提交**：回填 `docs/09 §15`、`docs/11`、计数文档与 `README`；只做本地 commit，不 push。

---

## 11. 常见故障排查

| 现象 | 常见原因 | 处理 |
|---|---|---|
| 主按钮点击后快照仍为 `null` | 模板脚本语法错误导致整个 IIFE 未执行（如 `fillText(EN?'a':'b')` 少括号、多余 `}`） | 用 Node 对 `script` 字符串做语法检查；看探针的 `SyntaxError` 行 |
| 主按钮点击但无存储键 | 提前 `return` 前没写 `storeSet` | 把 `storeSet` 放到任何分支之前 |
| 英文界面 inspector 仍有中文 | manifest 缺 `defaultEn`，或模板列表为空时回落了中文 | 同时补 manifest 与模板 EN 兜底 |
| WebM 文件只有几 KB | MediaRecorder 所在 target 被切到后台，rAF/帧请求被节流 | harness 已 `Page.bringToFront`；模板确保导出循环持续 `requestFrame()`，并提供降级 |
| 导出 PNG 为空白 | `fitCanvas()` 在尺寸为 0 的隐藏容器上调用，或 canvas 被重建后未重绘 | 导出前重新 `draw()`；确保元素可见或显式设置尺寸 |
| 分享链接 `location.href` 没变 | srcdoc/沙箱里 `history.replaceState` 抛错 | 运行时已降级到 `location.hash` / `window.__sfApp.lastShareHash`，探针按 `shared=1` 判定 |
| PWA 离线失败 | SW 未接管（首次加载立刻断网）或资源是远程 URL | 探针等待 `controller` 与缓存完成再离线；确保全部资源内联/相对路径 |
