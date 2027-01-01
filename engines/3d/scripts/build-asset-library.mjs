#!/usr/bin/env node
/**
 * 3D 引擎 · 1.2.0-β 原创素材库目录生成器（assets-src/library/catalog.json）。
 * 单一数据源：docs/assets-ledger.csv（1,163 条已入库原创资产），生成前端只读的素材库索引：
 *   - id = 3d:<app>:<assetId>；kind（image / audio / model / video）；slot（icon / splash / theme-texture / bgm / sfx / model / intro / outro）
 *   - 每个 game 的 public 相对路径、字节数、许可、来源工具与备注；视频（kinds=video）已接入片头 intro 槽位。
 * 用法：node scripts/build-asset-library.mjs [--check]    （根 package 对应 npm run library:build | library:check）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEDGER = path.join(ROOT, 'docs', 'assets-ledger.csv');
const OUT_DIR = path.join(ROOT, 'assets-src', 'library');
const OUT = path.join(OUT_DIR, 'catalog.json');
/** Studio 首屏只内联 BGM 槽位（58 首）的瘦身索引，避免把 718 KB 全量目录打进入口 JS（首屏 gzip 预算 ≤64KB）。 */
const STUDIO_BGM_OUT = path.join(ROOT, 'apps', 'studio', 'src', 'library-bgm.json');
/** Studio 外观素材索引：图标 20 套 / 启动屏 20 对 / 片头 40 条（轻量+高清）/ 片尾 20 条 / 开局转场 20 条 / 主题底纹 20 张 / 3D 摆件 20 件的瘦身索引（不含账本长 note）。 */
const STUDIO_MEDIA_OUT = path.join(ROOT, 'apps', 'studio', 'src', 'library-media.json');
const UNIFIED_CATALOG = path.join(ROOT, '..', '..', 'catalog', 'catalog.json');
const CHECK = process.argv.includes('--check');

const SLOT_BY_TYPE = { icon: 'icon', splash: 'splash', texture: 'theme-texture', bgm: 'bgm', sfx: 'sfx', model: 'model' };
const KIND_BY_TYPE = { icon: 'image', splash: 'image', texture: 'image', bgm: 'audio', sfx: 'audio', model: 'model', video: 'video' };
const VIDEO_SLOT_BY_ID = { intro: 'intro', 'intro-master': 'intro', outro: 'outro', transition: 'transition' };
const VIDEO_KINDS = ['intro', 'outro', 'transition'];

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); cell = ''; rows.push(row); row = []; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.length > 1 || (r[0] ?? '').trim() !== '');
}

const table = parseCsv(fs.readFileSync(LEDGER, 'utf8'));
const header = table[0].map((h) => h.trim());
const idx = Object.fromEntries(header.map((h, i) => [h, i]));
const items = [];
const missing = [];
for (const r of table.slice(1)) {
  const app = (r[idx.app] ?? '').trim();
  const assetId = (r[idx.id] ?? '').trim();
  const type = (r[idx.type] ?? '').trim();
  const rel = (r[idx.file] ?? '').trim().replace(/^\.\//, '');
  if (!app || !assetId || !type || !rel) continue;
  const abs = path.join(ROOT, 'apps', app, rel);
  if (!fs.existsSync(abs)) missing.push(`${app}:${assetId} → apps/${app}/${rel}`);
  const publicRel = rel.replace(/^public\//, '');
  const bytes = fs.statSync(abs, { throwIfNoEntry: false })?.size ?? Number(r[idx.bytes]) ?? 0;
  const slot = type === 'video' ? (VIDEO_SLOT_BY_ID[assetId] ?? 'video') : (SLOT_BY_TYPE[type] ?? type);
  const kind = KIND_BY_TYPE[type] ?? (VIDEO_KINDS.includes(slot) ? 'video' : 'other');
  const variant = type === 'video' ? (assetId === 'intro' ? 'fast' : assetId === 'intro-master' ? 'master' : assetId) : undefined;
  items.push({
    id: `3d:${app}:${assetId}`,
    engine: '3d',
    app,
    assetId,
    type,
    kind,
    slot,
    ...(variant ? { variant } : {}),
    file: publicRel,
    publicPath: `./${publicRel}`,
    bytes,
    license: (r[idx.license] ?? '').trim(),
    sourceTool: (r[idx.sourceTool] ?? '').trim(),
    model: (r[idx.model] ?? '').trim(),
    createdAt: (r[idx.createdAt] ?? '').trim(),
    note: (r[idx.note] ?? '').trim(),
  });
}
items.sort((a, b) => a.id.localeCompare(b.id));

const CURATED_PATH = path.join(ROOT, 'assets-src', 'appearance', 'curated.json');
const curated = JSON.parse(fs.readFileSync(CURATED_PATH, 'utf8'));
const itemById = new Map(items.map((it) => [it.id, it]));
const curatedErrors = [];
function curatedItem(ref, kind) {
  const it = itemById.get(ref.id);
  if (!it) { curatedErrors.push(`curated ${kind} ${ref.id} 不在账本`); return null; }
  return it;
}

const countBy = (key) => {
  const out = {};
  for (const it of items) out[it[key]] = (out[it[key]] ?? 0) + 1;
  return Object.fromEntries(Object.entries(out).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
};
const kinds = { image: 0, audio: 0, model: 0, video: 0 };
for (const it of items) if (it.kind in kinds) kinds[it.kind] += 1;
const catalog = {
  schemaVersion: '1.0',
  generatedAt: new Date().toISOString(),
  generatedBy: 'engines/3d/scripts/build-asset-library.mjs（npm run library:build）',
  source: 'docs/assets-ledger.csv',
  engine: '3d',
  engineVersion: JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version,
  scope: '3D 引擎已入库原创资产（图片 / 音频 / 模型 / 过场视频：片头 intro 轻量+高清母版、片尾 outro、开局转场 transition）',
  videoSlots: VIDEO_KINDS,
  videoSlotsReserved: [],
  counts: {
    total: items.length,
    totalBytes: items.reduce((s, it) => s + it.bytes, 0),
    kinds,
    byType: countBy('type'),
    bySlot: countBy('slot'),
    byLicense: countBy('license'),
    byApp: countBy('app'),
  },
  items,
};
catalog.counts.missingFiles = missing.length;

if (missing.length) {
  console.error(`[library] 账本文件缺失 ${missing.length} 件：\n  - ${missing.slice(0, 8).join('\n  - ')}`);
  process.exitCode = 1;
}
const text = `${JSON.stringify(catalog, null, 2)}\n`;
const studioBgmItems = items
  .filter((it) => it.slot === 'bgm')
  .map((it) => ({ id: it.id, app: it.app, assetId: it.assetId, kind: it.kind, slot: it.slot, file: it.file, bytes: it.bytes, license: it.license }));
const studioBgmText = `${JSON.stringify({
  schemaVersion: '1.0',
  generatedBy: 'engines/3d/scripts/build-asset-library.mjs（npm run library:build）',
  source: 'assets-src/library/catalog.json',
  count: studioBgmItems.length,
  items: studioBgmItems,
}, null, 2)}\n`;

// Studio 外观素材瘦身索引：只收图标套组 / 启动屏对 / 片头视频，不含全量模型与贴图目录。
let unified3d = [];
try {
  unified3d = JSON.parse(fs.readFileSync(UNIFIED_CATALOG, 'utf8')).entries.filter((e) => e.engine === '3d');
} catch {
  unified3d = [];
}
const titleByApp = new Map(unified3d.map((e) => [e.slug, e.title]));
const appOrder = new Map(unified3d.map((e, i) => [e.slug, i]));
const byAppOrder = (a, b) => (appOrder.get(a) ?? 999) - (appOrder.get(b) ?? 999) || String(a).localeCompare(String(b));
const appsInItems = [...new Set(items.map((it) => it.app))].sort(byAppOrder);
const pathSet = (app, rel) => fs.existsSync(path.join(ROOT, 'apps', app, 'public', rel));
const iconSets = appsInItems
  .map((app) => {
    const files = {
      icon192: 'icons/icon-192.png',
      icon512: 'icons/icon-512.png',
      maskable512: 'icons/icon-maskable-512.png',
      appleTouch: 'icons/apple-touch-icon.png',
    };
    const present = Object.values(files).every((rel) => pathSet(app, rel));
    if (!present) return null;
    const bytes = Object.values(files).reduce((sum, rel) => sum + (items.find((it) => it.app === app && it.file === rel)?.bytes ?? fs.statSync(path.join(ROOT, 'apps', app, 'public', rel)).size), 0);
    return { id: `3d:${app}:icon-512`, app, appTitle: titleByApp.get(app) ?? app, preview: files.icon192, files, bytes };
  })
  .filter(Boolean);
const splashPairs = appsInItems
  .map((app) => {
    const landscape = 'assets/ui/splash-landscape.webp';
    const portrait = 'assets/ui/splash-portrait.webp';
    if (!pathSet(app, landscape) || !pathSet(app, portrait)) return null;
    const bytes = items.filter((it) => it.app === app && it.slot === 'splash').reduce((sum, it) => sum + it.bytes, 0);
    return { id: `3d:${app}:splash-landscape`, app, appTitle: titleByApp.get(app) ?? app, landscape, portrait, bytes };
  })
  .filter(Boolean);
// Studio 运行时只消费 id/档位/体积/许可等结构化字段，不展示账本长 note；省略 note 避免把 80 条视频的账本说明（约 60KB）打进入口首包。
const videoSummary = (it) => ({ id: it.id, app: it.app, assetId: it.assetId, tier: it.variant ?? null, appTitle: titleByApp.get(it.app) ?? it.app, file: it.file, bytes: it.bytes, license: it.license });
const videos = items
  .filter((it) => it.slot === 'intro' && it.kind === 'video')
  .sort((a, b) => byAppOrder(a.app, b.app) || String(a.variant).localeCompare(String(b.variant)))
  .map(videoSummary);
const outros = items
  .filter((it) => it.slot === 'outro' && it.kind === 'video')
  .sort((a, b) => byAppOrder(a.app, b.app))
  .map(videoSummary);
const transitions = items
  .filter((it) => it.slot === 'transition' && it.kind === 'video')
  .sort((a, b) => byAppOrder(a.app, b.app))
  .map(videoSummary);
const themeTextures = (curated.themeTextures ?? []).flatMap((ref) => {
  const it = curatedItem(ref, 'themeTexture');
  if (!it) return [];
  const abs = path.join(ROOT, 'apps', it.app, 'public', it.file);
  if (!fs.existsSync(abs)) { curatedErrors.push(`curated themeTexture ${ref.id} 文件缺失 ${it.file}`); return []; }
  return [{ id: it.id, app: it.app, assetId: it.assetId, appTitle: titleByApp.get(it.app) ?? it.app, label: ref.label, file: it.file, bytes: it.bytes, license: it.license }];
});
const models = (curated.models ?? []).flatMap((ref) => {
  const it = curatedItem(ref, 'model');
  if (!it) return [];
  const glbAbs = path.join(ROOT, 'apps', it.app, 'public', it.file);
  const prevAbs = path.join(ROOT, 'apps', it.app, 'public', ref.preview);
  if (!fs.existsSync(glbAbs)) { curatedErrors.push(`curated model ${ref.id} 文件缺失 ${it.file}`); return []; }
  if (!fs.existsSync(prevAbs)) { curatedErrors.push(`curated model ${ref.id} 预览缺失 ${ref.preview}`); return []; }
  const previewBytes = fs.statSync(prevAbs).size;
  return [{ id: it.id, app: it.app, assetId: it.assetId, appTitle: titleByApp.get(it.app) ?? it.app, label: ref.label, file: it.file, preview: ref.preview, bytes: it.bytes, previewBytes, license: it.license }];
});
if (curatedErrors.length) {
  console.error(`[library] 精选外观素材校验失败：\n  - ${curatedErrors.join('\n  - ')}`);
  process.exitCode = 1;
}
const studioMediaText = `${JSON.stringify({
  schemaVersion: '1.0',
  generatedBy: 'engines/3d/scripts/build-asset-library.mjs（npm run library:build）',
  source: 'assets-src/library/catalog.json + assets-src/appearance/curated.json',
  counts: { iconSets: iconSets.length, splashPairs: splashPairs.length, videos: videos.length, outros: outros.length, transitions: transitions.length, themeTextures: themeTextures.length, models: models.length },
  iconSets,
  splashPairs,
  videos,
  outros,
  transitions,
  themeTextures,
  models,
}, null, 2)}\n`;
if (CHECK) {
  const prev = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  const strip = (s) => s.replace(/"generatedAt": "[^"]+"/, '"generatedAt": ""');
  let ok = true;
  if (strip(prev) !== strip(text)) {
    console.error('[library] assets-src/library/catalog.json 与账本不同步，请运行 npm run library:build');
    ok = false;
  }
  const prevBgm = fs.existsSync(STUDIO_BGM_OUT) ? fs.readFileSync(STUDIO_BGM_OUT, 'utf8') : '';
  if (prevBgm !== studioBgmText) {
    console.error('[library] apps/studio/src/library-bgm.json 与全量目录 BGM 槽位不同步，请运行 npm run library:build');
    ok = false;
  }
  const prevMedia = fs.existsSync(STUDIO_MEDIA_OUT) ? fs.readFileSync(STUDIO_MEDIA_OUT, 'utf8') : '';
  if (prevMedia !== studioMediaText) {
    console.error('[library] apps/studio/src/library-media.json 与外观素材槽位不同步，请运行 npm run library:build');
    ok = false;
  }
  if (!ok) {
    process.exitCode = 1;
  } else {
    console.log(`[library] OK · ${items.length} 件（${JSON.stringify(kinds)}）· ${(catalog.counts.totalBytes / 1024 / 1024).toFixed(2)} MB · Studio BGM 索引 ${studioBgmItems.length} 首 / ${Buffer.byteLength(studioBgmText)} B · 外观索引 图标 ${iconSets.length} 套 / 启动屏 ${splashPairs.length} 对 / 片头 ${videos.length} 条 / 片尾 ${outros.length} 条 / 转场 ${transitions.length} 条 / 主题底纹 ${themeTextures.length} / 摆件 ${models.length} / ${Buffer.byteLength(studioMediaText)} B`);
  }
} else {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT, text, 'utf8');
  fs.writeFileSync(STUDIO_BGM_OUT, studioBgmText, 'utf8');
  fs.writeFileSync(STUDIO_MEDIA_OUT, studioMediaText, 'utf8');
  console.log(`[library] 写入 assets-src/library/catalog.json · ${items.length} 件 · kinds=${JSON.stringify(kinds)} · ${(catalog.counts.totalBytes / 1024 / 1024).toFixed(2)} MB`);
  console.log(`[library] byType=${JSON.stringify(catalog.counts.byType)}`);
  console.log(`[library] 写入 apps/studio/src/library-bgm.json · ${studioBgmItems.length} 首 · ${Buffer.byteLength(studioBgmText)} B`);
  console.log(`[library] 写入 apps/studio/src/library-media.json · 图标 ${iconSets.length} 套 / 启动屏 ${splashPairs.length} 对 / 片头 ${videos.length} 条 / 片尾 ${outros.length} 条 / 转场 ${transitions.length} 条 / 主题底纹 ${themeTextures.length} / 摆件 ${models.length} · ${Buffer.byteLength(studioMediaText)} B`);
}
