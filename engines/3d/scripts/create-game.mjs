#!/usr/bin/env node
// 0.8.0 模板工厂 / 一键成品生成 CLI（npm run create-game）
// 与 Studio 网页共用 @games3d/studio-core 的配置规范化、白标重写、ZIP 打包与单文件内联内核（同一套预算与输出结构）。
//
// 用法：
//   npm run create-game -- --list
//   npm run create-game -- --template whack3d --name "夜喵工坊" --subtitle "NEKO NIGHT ARCADE" --id neko-night \
//     [--theme midnight] [--style film] [--accent "#7c9cff"] [--option classicSeconds=30] [--option hazards=high] \
//     [--quality ultra|high|smooth|auto] [--orientation auto|portrait|landscape] \
//     [--form all|pwa,static,single,json] [--out generated/neko-night] [--force]
//
// 输出（默认目录 generated/<id>/，已在 .gitignore）：
//   game.config.json           Studio 规范配置（可直接拖回 Studio 顶部「导入配置」二次编辑）
//   <id>.game.config.json      同上（带 id 文件名，方便分发）
//   <id>-pwa.zip               PWA 安装套件（含 sw.js / manifest / 自定义品牌 / 许可文本）
//   <id>-static.zip            静态站点包（关闭 SW）
//   <id>-single.html           单文件离线 HTML（file:// 直接打开，受 15/20MB 预算约束）
//   assets.manifest.json       源模板资产登记（标注 generatedFrom / 新 gameVersion / generatedAt）
//   art-bible.md               Art Bible 起始模板（色板 / 质量红线 / 资产清单 / 验收命令）
//   README.txt                 上手说明
//   create-game.json           本次生成回执（digest / 各产物字节数 / tier / 参数）

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { FLAGSHIPS, FLAGSHIP_SLUGS, REPO_ROOT, abs } from './flagship-registry.mjs';

const core = await import(pathToFileURL(abs('packages/studio-core/dist/index.js')).href);
const {
  STYLE_PACK_KEYS, THEME_KEYS, STUDIO_THEMES, STUDIO_STYLE_PACKS,
  TEMPLATES, getTemplate, createDefaultConfig, normalizeConfig, validateConfig,
  serializeConfig, configDigest, isThemeKey, isStylePackKey,
  buildZipExport, buildSingleHtmlFromBundle, sizeTier, EXPORT_LIMITS,
} = core;

const pkg = JSON.parse(readFileSync(abs('package.json'), 'utf8'));
const VERSION = pkg.version;
const MB = 1024 * 1024;

const HELP = `3D 游戏生成器 · 模板工厂 create-game v${VERSION}

用法：
  npm run create-game -- --list
  npm run create-game -- --template <${FLAGSHIP_SLUGS.join('|')}> --name <品牌名> [选项]

必填：
  --template <slug>       F1 旗舰模板：${FLAGSHIP_SLUGS.join(' / ')}
  --name <品牌名>          游戏名称（≤20 字符；默认取模板默认品牌）
                           ⚠ 为安全起见省略 --name 时使用模板默认品牌，并在回执中记 defaultBrand=true

可选：
  --subtitle <副标题>     副标题（≤40 字符）
  --id <game-id>          产物与包标识，小写字母 / 数字 / 连字符（≤24 字符；缺省 <template>-<digest 前 6 位>）
  --theme <key>           UI 主题：${THEME_KEYS.join(' / ')}（默认跟随模板）
  --style <key>           调色光照预设：${STYLE_PACK_KEYS.join(' / ')}（默认跟随模板）
  --accent <#rrggbb>      自定义主色（默认跟随模板）
  --option <key=value>    玩法参数，可重复；合法值与 Studio Step 2 相同（--list 可查）
  --quality <ultra|high|smooth|auto>   写入回执与 art-bible 的目标画质（运行时默认 auto 首选 ultra）
  --orientation <auto|portrait|landscape>  目标朝向（写入回执与 art-bible）
  --form <all|pwa,static,single,json>  导出形态，默认 all
  --out <dir>             输出目录，默认 generated/<id>
  --force                 输出目录非空时覆盖

示例：
  npm run create-game -- --template whack3d --name "夜喵工坊" --subtitle "NEKO NIGHT ARCADE" \\
    --id neko-night --theme midnight --style film --accent "#7c9cff" \\
    --option classicSeconds=30 --option hazards=high --quality ultra --orientation portrait
`;

function parseArgs(argv) {
  const out = { options: [], forms: [] };
  const takesValue = new Set(['template', 'name', 'subtitle', 'id', 'theme', 'style', 'accent', 'option', 'quality', 'orientation', 'form', 'out']);
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`无法识别的参数：${a}`);
    const eq = a.indexOf('=');
    const key = a.slice(2, eq >= 0 ? eq : undefined);
    if (key === 'list' || key === 'help' || key === 'force') { out[key] = true; continue; }
    if (!takesValue.has(key)) throw new Error(`未知选项：--${key}（--help 查看用法）`);
    let val;
    if (eq >= 0) val = a.slice(eq + 1);
    else {
      val = argv[++i];
      if (val === undefined) throw new Error(`--${key} 缺少取值`);
    }
    if (key === 'option') out.options.push(val);
    else if (key === 'form') out.forms.push(...val.split(',').map((s) => s.trim()).filter(Boolean));
    else out[key] = val;
  }
  return out;
}

function listTemplates() {
  console.log(`3D 游戏生成器 v${VERSION} · 可用旗舰模板 ${FLAGSHIPS.length} 款\n`);
  for (const t of TEMPLATES) {
    console.log(`● ${t.slug} — ${t.name}（${t.nameEn}）[${t.categoryLabel}]`);
    console.log(`  默认品牌：${t.defaultBrand.name} · ${t.defaultBrand.subtitle}`);
    console.log(`  默认外观：theme=${t.defaultTheme}  style=${t.defaultStylePack}  accent=${t.accent}`);
    console.log('  可调玩法：');
    for (const o of t.options) {
      if (o.kind === 'toggle') {
        console.log(`    --option ${o.key}=<true|false>   默认 ${o.default}（${o.label}）`);
        continue;
      }
      const vals = o.options.map((c) => `${c.value}（${c.label}）`).join(' / ');
      console.log(`    --option ${o.key}=…   默认 ${JSON.stringify(o.default)}（${o.label}）  可选：${vals}`);
    }
    console.log('');
  }
  console.log('主题：' + THEME_KEYS.map((k) => `${k}(${STUDIO_THEMES[k].label})`).join(' / '));
  console.log('调色：' + STYLE_PACK_KEYS.map((k) => `${k}(${STUDIO_STYLE_PACKS[k].label})`).join(' / '));
}

/** 读取已构建模板的完整导出素材（dist + 单入口 bundle + manifest）。 */
function loadTemplateBundle(slug) {
  const entry = FLAGSHIPS.find((f) => f.slug === slug);
  if (!entry) throw new Error(`未知模板：${slug}（可选：${FLAGSHIP_SLUGS.join(' / ')}）`);
  const distDir = abs(entry.distDir);
  const bundleDir = abs(path.join('.studio-bundles', slug));
  if (!existsSync(path.join(distDir, 'index.html')) || !existsSync(path.join(bundleDir, 'manifest.json'))) {
    throw new Error(`缺少 ${slug} 构建产物，请先运行：npm run build`);
  }
  const manifest = JSON.parse(readFileSync(path.join(bundleDir, 'manifest.json'), 'utf8'));
  const js = readFileSync(path.join(bundleDir, 'app.js'), 'utf8');
  const css = readFileSync(path.join(bundleDir, 'app.css'), 'utf8');
  const files = [];
  for (const f of manifest.distFiles ?? []) {
    const full = path.join(distDir, f.path);
    if (!existsSync(full)) throw new Error(`模板 ${slug} 缺少 dist 文件：${f.path}（请重新 npm run build）`);
    const data = readFileSync(full);
    if (typeof f.bytes === 'number' && data.length !== f.bytes) throw new Error(`模板 ${slug} 产物与 bundle manifest 不一致：${f.path}`);
    files.push({ path: f.path, data: new Uint8Array(data) });
  }
  const indexFile = files.find((f) => f.path === 'index.html');
  if (!indexFile) throw new Error(`模板 ${slug} 的 dist 缺少 index.html`);
  const legal = {
    license: readFileSync(abs('LICENSE'), 'utf8'),
    notices: readFileSync(abs('THIRD_PARTY_NOTICES.md'), 'utf8'),
  };
  return {
    entry,
    manifest,
    legal,
    bundle: { slug, version: manifest.version || VERSION, html: new TextDecoder().decode(indexFile.data), js, css, files },
  };
}

function parseOptionValue(key, raw, opt) {
  if (opt.kind === 'toggle') {
    if (raw === 'true' || raw === '1' || raw === 'on') return true;
    if (raw === 'false' || raw === '0' || raw === 'off') return false;
    throw new Error(`--option ${key} 需要布尔值 true/false（收到 ${raw}）`);
  }
  // choice：若候选值含数字，则把数字串转成数字再比对（否则 normalizeConfig 会因类型不符丢弃）
  const numeric = opt.options.some((c) => typeof c.value === 'number');
  if (numeric) {
    const n = Number(raw);
    if (!Number.isFinite(n)) throw new Error(`--option ${key} 需要数字（收到 ${raw}）`);
    return n;
  }
  return raw;
}

function buildArtBible({ id, config, template, quality, orientation, assetManifest, digest }) {
  const theme = STUDIO_THEMES[config.theme];
  const style = STUDIO_STYLE_PACKS[config.stylePack];
  const entries = assetManifest.entries ?? [];
  const byType = {};
  for (const e of entries) {
    const k = e.type ?? 'other';
    byType[k] = byType[k] ?? { count: 0, bytes: 0 };
    byType[k].count += 1;
    byType[k].bytes += Number(e.bytes || 0);
  }
  const assetRows = Object.entries(byType)
    .map(([k, v]) => `| ${k} | ${v.count} | ${(v.bytes / 1024).toFixed(0)} KB |`)
    .join('\n');
  const optRows = template.options
    .map((o) => `| \`${o.key}\` | ${JSON.stringify(config.options[o.key])} | ${o.label} |`)
    .join('\n');
  return `# ${config.brand.name} · Art Bible（起始模板）

> 由 \`npm run create-game\` 生成 · 基准模板 \`${template.slug}\`（${template.name} / ${template.nameEn}）· 配置指纹 \`${digest}\`

## 1. 定位与气质
- 品牌：**${config.brand.name}** — ${config.brand.subtitle}
- 玩法母体：${template.name}（${template.categoryLabel}）；目标朝向：${orientation}；目标画质：${quality}
- 一句话体验：${template.tagline}
- 玩法概述：${template.description}

## 2. 视觉规范（由 Studio 白标配置派生）
- UI 主题：\`${config.theme}\`（${theme.label}）— 背景 \`${theme.bg}\`，面板 \`${theme.surface}\`，主文字 \`${theme.ink}\`
- 调色光照预设：\`${config.stylePack}\`（${style.label}）— ${style.description}${style.canvasFilter && style.canvasFilter !== 'none' ? `；canvas filter \`${style.canvasFilter}\`` : ''}
- 品牌主色：\`${config.accent}\`
- 质量红线（不可妥协）：真实 PBR + 阴影 + 后处理（SSAO / Bloom / SMAA）；60fps 目标；切后台暂停；全屏与原生 App 一致；本地模型仅允许 Apache-2.0 / MIT 等宽松许可（禁用 FLUX dev、FLUX.2 klein 9B、Qwen-Image-2.1）。

## 3. 玩法参数（写入内核的默认值）
| 参数 | 值 | 说明 |
| --- | --- | --- |
${optRows}

## 4. 资产清单（源模板已登记）
| 类型 | 数量 | 合计 |
| --- | ---: | ---: |
${assetRows}

> 资产来源：Blender 5.3 程序化建模（原创 CC0-1.0）+ ComfyUI 本地宽松许可模型出图 + 程序化合成音频。新增资产须更新 \`docs/data/model-licenses.csv\` 并通过 \`npm run compliance\` / \`npm run assets:check\`。

## 5. 白标与验收
- 重新生成（CLI）：\`npm run create-game -- --template ${template.slug} --name "${config.brand.name}" --id ${id}\`
- 网页端二次编辑：打开 Studio → 顶部「导入配置」选择 \`game.config.json\` → 调参数 / 皮肤 → 重新导出。
- 门禁：\`npm run typecheck\`、\`npm test\`、\`npm run build\`、\`npm run budget:studio\`、\`npm run e2e:studio\`、\`npm run compliance\`。
- 上架前核对 PWA 离线可玩、单文件 \`file://\` 可玩、移动端 390×844 无横向溢出、Export 预算 tier ≠ fail。
`;
}

const rawArgs = process.argv.slice(2);
if (rawArgs.includes('--help') || rawArgs.includes('-h')) {
  console.log(HELP);
  process.exit(0);
}

let args;
try {
  args = parseArgs(rawArgs);
} catch (err) {
  console.error(`[create-game] ${err.message}`);
  process.exit(2);
}

if (args.list) {
  listTemplates();
  process.exit(0);
}
if (!args.template) {
  console.error(HELP);
  process.exit(2);
}

const slug = args.template;
if (!FLAGSHIP_SLUGS.includes(slug)) {
  console.error(`[create-game] 未知模板：${slug}（可选：${FLAGSHIP_SLUGS.join(' / ')}）`);
  process.exit(2);
}
const template = getTemplate(slug);
const quality = args.quality ?? 'auto';
if (!['auto', 'ultra', 'high', 'smooth'].includes(quality)) {
  console.error(`[create-game] --quality 只支持 auto / ultra / high / smooth（收到 ${quality}）`);
  process.exit(2);
}
const orientation = args.orientation ?? 'auto';
if (!['auto', 'portrait', 'landscape'].includes(orientation)) {
  console.error(`[create-game] --orientation 只支持 auto / portrait / landscape（收到 ${orientation}）`);
  process.exit(2);
}
if (args.theme && !isThemeKey(args.theme)) {
  console.error(`[create-game] --theme 未知：${args.theme}（可选：${THEME_KEYS.join(' / ')}）`);
  process.exit(2);
}
if (args.style && !isStylePackKey(args.style)) {
  console.error(`[create-game] --style 未知：${args.style}（可选：${STYLE_PACK_KEYS.join(' / ')}）`);
  process.exit(2);
}

const base = createDefaultConfig(slug);
const overrides = { ...base, brand: { ...base.brand }, options: { ...base.options } };
if (args.name) overrides.brand.name = args.name;
if (args.subtitle) overrides.brand.subtitle = args.subtitle;
if (args.theme) overrides.theme = args.theme;
if (args.style) overrides.stylePack = args.style;
if (args.accent) overrides.accent = args.accent;
for (const kv of args.options) {
  const eq = kv.indexOf('=');
  if (eq <= 0) {
    console.error(`[create-game] --option 需要 key=value（收到 ${kv}）`);
    process.exit(2);
  }
  const key = kv.slice(0, eq).trim();
  const val = kv.slice(eq + 1).trim();
  const opt = template.options.find((o) => o.key === key);
  if (!opt) {
    console.error(`[create-game] 模板 ${slug} 没有玩法参数 ${key}（可用：${template.options.map((o) => o.key).join(', ')}）`);
    process.exit(2);
  }
  try {
    const parsed = parseOptionValue(key, val, opt);
    const allowed = opt.kind === 'toggle' ? [true, false] : opt.options.map((c) => c.value);
    if (!allowed.includes(parsed)) {
      throw new Error(`可选值：${allowed.join(' / ')}`);
    }
    overrides.options[key] = parsed;
  } catch (err) {
    console.error(`[create-game] --option ${key}: ${err.message}`);
    process.exit(2);
  }
}

let config;
try {
  config = normalizeConfig(overrides);
} catch (err) {
  console.error(`[create-game] 配置无效：${err.message}`);
  process.exit(2);
}
const validation = validateConfig(config);
if (!validation.ok) {
  console.error('[create-game] 配置校验失败：');
  for (const e of validation.errors) console.error(`  - ${e.path}: ${e.message}`);
  process.exit(2);
}
for (const w of validation.warnings) console.warn(`  ! 提示 ${w.path}: ${w.message}`);

const digest = configDigest(config);
const idRaw = args.id ?? `${slug}-${digest.slice(0, 6)}`;
if (!/^[a-z0-9][a-z0-9-]{1,23}$/.test(idRaw)) {
  console.error('[create-game] --id 只允许 2–24 位小写字母 / 数字 / 连字符，且以字母或数字开头');
  process.exit(2);
}
const id = idRaw;

let forms = args.forms.length ? args.forms : ['all'];
if (forms.includes('all')) forms = ['pwa', 'static', 'single', 'json'];
const validForms = ['pwa', 'static', 'single', 'json'];
const badForm = forms.find((f) => !validForms.includes(f));
if (badForm) {
  console.error(`[create-game] --form 未知：${badForm}（可选：all / ${validForms.join(' / ')}）`);
  process.exit(2);
}
forms = [...new Set(forms)];

const outDir = path.resolve(process.cwd(), args.out ?? path.join('generated', id));
if (existsSync(outDir) && readdirSync(outDir).length > 0 && !args.force) {
  console.error(`[create-game] 输出目录非空：${outDir}（加 --force 覆盖）`);
  process.exit(2);
}

let loaded;
try {
  loaded = loadTemplateBundle(slug);
} catch (err) {
  console.error(`[create-game] ${err.message}`);
  process.exit(1);
}

const exportedAt = new Date().toISOString();
const serialized = serializeConfig(config, { version: VERSION, exportedAt });
const opts = { version: VERSION, exportedAt, legal: loaded.legal };

mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(outDir, 'game.config.json'), serialized, 'utf8');
writeFileSync(path.join(outDir, `${id}.game.config.json`), serialized, 'utf8');

// 源模板资产登记（标注新游戏 id / 版本）
let sourceAssetManifest = {};
try {
  sourceAssetManifest = JSON.parse(readFileSync(abs(`apps/${slug}/assets.manifest.json`), 'utf8'));
} catch { /* ignore */ }
const assetManifest = {
  app: id,
  generatedFrom: slug,
  gameVersion: VERSION,
  generatedAt: exportedAt.slice(0, 10),
  licenseNote: sourceAssetManifest.licenseNote,
  entries: sourceAssetManifest.entries ?? [],
};
writeFileSync(path.join(outDir, 'assets.manifest.json'), `${JSON.stringify(assetManifest, null, 2)}\n`, 'utf8');
writeFileSync(path.join(outDir, 'art-bible.md'), buildArtBible({ id, config, template, quality, orientation, assetManifest, digest }), 'utf8');

const outputs = {};
if (forms.includes('pwa')) {
  const r = await buildZipExport(loaded.bundle, config, 'pwa', opts);
  const buf = Buffer.from(r.zip.bytes);
  const tier = sizeTier(buf.length, EXPORT_LIMITS.zipSoftBytes, EXPORT_LIMITS.zipHardBytes);
  const filename = `${id}-pwa.zip`;
  writeFileSync(path.join(outDir, filename), buf);
  outputs.pwa = { filename, bytes: buf.length, tier, entries: r.files.length };
}
if (forms.includes('static')) {
  const r = await buildZipExport(loaded.bundle, config, 'static', opts);
  const buf = Buffer.from(r.zip.bytes);
  const tier = sizeTier(buf.length, EXPORT_LIMITS.zipSoftBytes, EXPORT_LIMITS.zipHardBytes);
  const filename = `${id}-static.zip`;
  writeFileSync(path.join(outDir, filename), buf);
  outputs.static = { filename, bytes: buf.length, tier, entries: r.files.length };
}
if (forms.includes('single')) {
  const r = await buildSingleHtmlFromBundle(loaded.bundle, config, opts);
  const buf = Buffer.from(r.html, 'utf8');
  const tier = sizeTier(buf.length, EXPORT_LIMITS.singleSoftBytes, EXPORT_LIMITS.singleHardBytes);
  if (tier === 'fail') {
    console.error(`[create-game] 单文件 ${(buf.length / MB).toFixed(2)}MB 超过 20MB 硬上限，已中止（请改用 PWA 套件）`);
    process.exit(1);
  }
  const filename = `${id}-single.html`;
  writeFileSync(path.join(outDir, filename), buf);
  outputs.single = { filename, bytes: buf.length, tier, embeddedFiles: r.stats.embeddedFiles, embeddedBytes: r.stats.embeddedBytes };
}
if (forms.includes('json')) {
  outputs.json = { filename: `${id}.game.config.json`, bytes: Buffer.byteLength(serialized) };
}

const receipt = {
  id,
  template: slug,
  version: VERSION,
  generator: `${core.GENERATOR_NAME} ${VERSION}`,
  generatedAt: exportedAt,
  config,
  digest,
  defaultBrand: !args.name,
  quality,
  orientation,
  forms,
  outputs,
  sources: { distFiles: loaded.bundle.files.length, bundleVersion: loaded.bundle.version, license: 'MIT', assets: 'original CC0-1.0 / local Apache-2.0+ models' },
};
writeFileSync(path.join(outDir, 'create-game.json'), `${JSON.stringify(receipt, null, 2)}\n`, 'utf8');

// README.txt
const outLines = Object.entries(outputs)
  .map(([kind, o]) => `  - ${o.filename}  ${(o.bytes / 1024 / 1024).toFixed(2)}MB${o.tier ? `  tier=${o.tier}` : ''}  [${kind}]`)
  .join('\n');
const readme = `${config.brand.name} · ${config.brand.subtitle}
由 3d-game-generator v${VERSION} · create-game 生成（模板 ${slug} · digest ${digest}）

配置：${JSON.stringify({ theme: config.theme, stylePack: config.stylePack, accent: config.accent, options: config.options })}
目标画质：${quality}    目标朝向：${orientation}

产物：
${outLines}
  - game.config.json / ${id}.game.config.json   Studio 配置（可拖回 Studio 导入二次编辑）
  - assets.manifest.json                        源模板资产登记
  - art-bible.md                                Art Bible 起始模板
  - create-game.json                            生成回执

使用：
  1) PWA：解压 ${id}-pwa.zip 到任意目录，用本地 HTTP 服务打开（如 npx serve .），手机/桌面浏览器可安装为 App。
  2) 单文件：直接双击 ${id}-single.html（file:// 离线运行，无外部请求）。
  3) 回到 Studio：打开生成器 → 顶部「导入配置」选择 game.config.json 继续改品牌 / 皮肤 / 参数。
`;
writeFileSync(path.join(outDir, 'README.txt'), readme, 'utf8');

console.log(`[create-game] 完成：${path.relative(process.cwd(), outDir) || outDir}/`);
console.log(`  品牌：${config.brand.name} · ${config.brand.subtitle} · 模板 ${slug} · digest ${digest}`);
for (const [kind, o] of Object.entries(outputs)) {
  console.log(`  ${kind.padEnd(6)} ${o.filename}  ${(o.bytes / 1024 / 1024).toFixed(2)}MB${o.tier ? `  tier=${o.tier}` : ''}`);
}
if (receipt.defaultBrand) console.log('  提示：未传 --name，使用模板默认品牌；可加 --name "你的品牌名" 重新生成。');