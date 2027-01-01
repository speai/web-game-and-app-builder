#!/usr/bin/env node
/**
 * SpecForge 素材工坊（Asset Forge）目录 + 对外署名签发器 · 阶段 D
 *
 * 素材独立成库：不挂在某个游戏模板下，2D / 3D 可共用，可单独下载。
 * 唯一事实来源：engines/3d/docs/assets-ledger.csv（1,183 条素材账本）+ engines/3d/docs/data/model-licenses.csv（上游模型许可登记）。
 *
 * 对外授权口径（用户确认）：
 *  - AI 生成（ComfyUI + Z-Image-Turbo / ACE-Step 1.5）与原创建模（Blender 脚本建模）→ CC BY 4.0
 *    须署名「SpecForge Contributors」、保留许可链接与来源、注明是否改动；
 *  - 纯程序化原创（Python / numpy / ffmpeg 合成）→ CC0 1.0（无需署名，仍欢迎署名）。
 *
 * 上游准入（零附加条件）：
 *  - AI 素材用到的每个模型 token 都必须在 model-licenses.csv 里 decision=approved 且 commercial_use=allowed 且
 *    output_terms=no-restrictions（无营收门槛、无地域排除、无输出限制），且账本登记的原始许可为 Apache-2.0 / MIT；
 *  - 任一条件不满足 → 不进公开素材库（记入 excluded，不签发授权）。
 *
 * 用法：
 *   node scripts/build-assetforge.mjs            生成 assetforge/catalog.json + assetforge/ATTRIBUTION.md
 *   node scripts/build-assetforge.mjs --check    重新生成并与磁盘比对（忽略 generatedAt）
 *
 * 依赖：Node >= 22（只用标准库）。
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const E3 = join(ROOT, 'engines', '3d');
const OUT_DIR = join(ROOT, 'assetforge');
const CATALOG_PATH = join(OUT_DIR, 'catalog.json');
const ATTRIBUTION_PATH = join(OUT_DIR, 'ATTRIBUTION.md');
const LEDGER_REL = 'engines/3d/docs/assets-ledger.csv';
const LEDGER_2D_REL = 'library/2d/ledger.csv';
const LEDGER_2D_TEXTURES_REL = 'library/2d/ledger-textures.csv';
const LICENSES_REL = 'engines/3d/docs/data/model-licenses.csv';
const SCHEMA_VERSION = '1.0';
const EXPECTED_3D_TOTAL = 1243;
const checkMode = process.argv.includes('--check');
const problems = [];
const rel = (abs) => abs.slice(ROOT.length + 1).replaceAll('\\', '/');
const MB = 1024 * 1024;
const SAFE_SEG = /^[A-Za-z0-9._-]+$/;

const KINDS = [
  { id: 'image', label: '图片' },
  { id: 'model', label: '3D 模型' },
  { id: 'audio', label: '音乐与音效' },
  { id: 'video', label: '片头 / 片尾 / 转场视频' },
];
const TYPES = [
  { id: 'texture', kind: 'image', label: '贴图' },
  { id: 'icon', kind: 'image', label: '图标' },
  { id: 'splash', kind: 'image', label: '启动屏' },
  { id: 'model', kind: 'model', label: '3D 模型' },
  { id: 'sfx', kind: 'audio', label: '音效' },
  { id: 'bgm', kind: 'audio', label: '背景音乐' },
  { id: 'video', kind: 'video', label: '片头 / 片尾 / 转场视频' },
  { id: 'keyart', kind: 'image', label: '2D 主视觉' },
];
const LICENSES = {
  'CC-BY-4.0': {
    id: 'CC-BY-4.0',
    label: 'CC BY 4.0',
    url: 'https://creativecommons.org/licenses/by/4.0/',
    summary: '可免费商用、可改编、可再分发；必须署名 SpecForge Contributors、保留许可链接与来源、注明是否改动。',
    requiresAttribution: true,
  },
  'CC0-1.0': {
    id: 'CC0-1.0',
    label: 'CC0 1.0',
    url: 'https://creativecommons.org/publicdomain/zero/1.0/',
    summary: '作者放弃著作权，公有领域贡献；可免费商用，无需署名（欢迎自愿署名）。',
    requiresAttribution: false,
  },
};
const POLICY = {
  upstream:
    '只收零附加条件上游的产出：AI 素材用到的每个模型都必须在 model-licenses.csv 中 decision=approved、commercial_use=allowed、output_terms=no-restrictions（无营收门槛、无地域排除、无输出限制），且账本登记的原始许可为 Apache-2.0 / MIT；不满足的只归档、不进公开素材库、不签发对外授权。',
  outbound:
    'AI 生成（Z-Image-Turbo / ACE-Step 1.5）与原创建模（Blender 脚本建模）对外 CC BY 4.0（署名 SpecForge Contributors + 注明是否改动）；纯程序化原创（Python / numpy / ffmpeg 合成）对外 CC0 1.0。',
  attribution:
    '每件素材附带可直接复制的 attribution 署名文本与单件署名 .txt 下载；全库逐条署名与上游模型清单见 assetforge/ATTRIBUTION.md。',
};

/* ------------------------------------------------------------------ helpers */

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
    } else if (ch !== '\r') field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    if (row.some((v) => v !== '')) rows.push(row);
  }
  const [header, ...body] = rows;
  if (!header) return [];
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

/* ------------------------------------------------------------------ 事实源 */

const catalog = readJson('catalog/catalog.json');
const entries3d = catalog.entries.filter((e) => e.engine === '3d');
const entries2d = catalog.entries.filter((e) => e.engine === '2d');
const entryBySlug = new Map(entries3d.map((e) => [e.slug, e]));
const entry2dBySlug = new Map(entries2d.map((e) => [e.slug, e]));
const ledger = parseCsv(readFileSync(join(ROOT, LEDGER_REL), 'utf8'));
const ledger2d = [
  ...(existsSync(join(ROOT, LEDGER_2D_REL)) ? parseCsv(readFileSync(join(ROOT, LEDGER_2D_REL), 'utf8')) : []),
  ...(existsSync(join(ROOT, LEDGER_2D_TEXTURES_REL)) ? parseCsv(readFileSync(join(ROOT, LEDGER_2D_TEXTURES_REL), 'utf8')) : []),
];
const licensesCsv = parseCsv(readFileSync(join(ROOT, LICENSES_REL), 'utf8'));
const licByFile = new Map(licensesCsv.map((r) => [r.file, r]));
/* 2D L1 BGM 跨引擎复用映射：slug → 3D BGM asset id（library/2d/bgm-map.json，由 scripts/build-2d-bgm-map.mjs 生成） */
const bgmMapPath = join(ROOT, 'library', '2d', 'bgm-map.json');
const bgmMap2d = existsSync(bgmMapPath) ? JSON.parse(readFileSync(bgmMapPath, 'utf8')) : null;
const bgmUsersBy3dId = new Map();
if (bgmMap2d) {
  for (const m of bgmMap2d.mappings ?? []) {
    if (!entry2dBySlug.has(m.slug)) {
      problems.push(`library/2d/bgm-map.json: 未知 2D 模板 ${m.slug}`);
      continue;
    }
    if (!bgmUsersBy3dId.has(m.bgmId)) bgmUsersBy3dId.set(m.bgmId, []);
    bgmUsersBy3dId.get(m.bgmId).push(`2d:${m.slug}`);
  }
  if ((bgmMap2d.mappings ?? []).length !== entries2d.length) {
    problems.push(`library/2d/bgm-map.json: 映射 ${(bgmMap2d.mappings ?? []).length} 条 ≠ 2D 模板 ${entries2d.length} 条`);
  }
}

/* 2D 专属无缝循环母带派生层（library/2d/bgm-loop-manifest.json，由 scripts/build-2d-bgm-loops.mjs 生成）。
   ！仅给源 BGM 挂 loop2d 引用，不改资产数量 / ID / 原文件 / URL；2D 运行时会优先取 loop2d。 */
const bgmLoopPath = join(ROOT, 'library', '2d', 'bgm-loop-manifest.json');
const bgmLoopManifest = existsSync(bgmLoopPath) ? JSON.parse(readFileSync(bgmLoopPath, 'utf8')) : null;
const bgmLoopBySource = new Map();
if (bgmLoopManifest) {
  for (const e of bgmLoopManifest.entries ?? []) bgmLoopBySource.set(e.bgmId, e);
  if (bgmMap2d && (bgmLoopManifest.counts?.uniqueSources ?? 0) !== new Set((bgmMap2d.mappings ?? []).map((m) => m.bgmId)).size) {
    problems.push(`library/2d/bgm-loop-manifest.json: 源曲 ${bgmLoopManifest.counts?.uniqueSources} 首 ≠ 2D 复用的唯一 BGM 数`);
  }
}

const excludedModels = licensesCsv
  .filter((r) => r.decision !== 'approved')
  .map((r) => ({ token: r.file, name: r.model, license: r.license, decision: r.decision || 'unverified', reason: r.note || '未通过零附加条件审核' }));

const tokenize = (modelString) =>
  String(modelString ?? '')
    .split('+')
    .map((s) => s.trim())
    .filter((t) => /\.safetensors$/i.test(t));

/** 零附加条件准入：token 已登记、approved、allowed、no-restrictions。 */
function checkAdmission(row) {
  const tokens = tokenize(row.model);
  if (row.sourceTool === 'comfyui') {
    if (tokens.length === 0) return { ok: false, reason: 'AI 素材没有登记模型 token' };
    if (!['Apache-2.0', 'MIT'].includes(row.license)) return { ok: false, reason: `账本登记的原始许可 ${row.license || '（空）'} 不在零附加条件白名单（Apache-2.0 / MIT）` };
    for (const t of tokens) {
      const lic = licByFile.get(t);
      if (!lic) return { ok: false, reason: `模型 ${t} 未在 model-licenses.csv 登记` };
      if (lic.decision !== 'approved' || lic.commercial_use !== 'allowed' || lic.output_terms !== 'no-restrictions') {
        return { ok: false, reason: `模型 ${lic.model}（${t}）未通过零附加条件：decision=${lic.decision} commercial_use=${lic.commercial_use} output_terms=${lic.output_terms}` };
      }
    }
    return { ok: true, tokens };
  }
  if (row.sourceTool === 'blender' || row.sourceTool === 'procedural') {
    if (row.license !== 'CC0-1.0') return { ok: false, reason: `原创素材的账本许可应为 CC0-1.0，实际为 ${row.license}` };
    return { ok: true, tokens: [] };
  }
  return { ok: false, reason: `未知来源工具 sourceTool=${row.sourceTool}` };
}

function originLabelFor(row, aiModels) {
  if (row.sourceTool === 'comfyui') {
    if (row.type === 'bgm') return 'AI 生成 · ACE-Step 1.5 XL Turbo';
    if (row.type === 'video') return 'AI 生成 · Wan2.2 I2V-A14B';
    return 'AI 生成 · Z-Image-Turbo';
  }
  if (row.sourceTool === 'blender') return 'Blender 原创建模';
  return '程序化原创合成';
}

function attributionFor(a) {
  if (a.license === 'CC0-1.0') {
    return `「${a.title}」· CC0 1.0 公有领域贡献（${LICENSES['CC0-1.0'].url}）· 来源：SpecForge 素材工坊（${a.id}）· 未改动`;
  }
  let upstream = '';
  if (a.aiModels.length) {
    upstream = ` · 上游模型 ${a.aiModels.map((m) => `${m.name}（${m.license}）`).join(' + ')}`;
  } else if (a.origin === 'blender') {
    upstream = ' · 原创 Blender 脚本建模，无外部生成模型';
  }
  return `「${a.title}」© SpecForge Contributors · CC BY 4.0（${LICENSES['CC-BY-4.0'].url}）· 来源：SpecForge 素材工坊（${a.id}）· 未改动${upstream}`;
}

const VIDEO_SLOT_TITLE = {
  'intro': '片头视频',
  'intro-master': '片头母版视频（1280×592）',
  'outro': '片尾视频',
  'transition': '开局转场视频',
};
function assetTitle(row, entry) {
  if (row.type !== 'video') return row.id;
  return `${entry.title} · ${VIDEO_SLOT_TITLE[row.id] ?? '过场视频'}`;
}

/* ------------------------------------------------------------------ 逐条签发 */

const assets = [];
const excluded = [];
const apps = {};
const modelUsage = new Map(); // token -> { assets: number, kinds: Set }
const typeOrder = new Map(TYPES.map((t, i) => [t.id, i]));
let ledgerMismatch = 0;

/* ------------------------------------------------------------------ 2D 命名空间（library/2d，独立成库，不写进 engines/2d） */

for (const row of ledger2d) {
  const id = `2d:${row.app}:${row.id}`;
  const entry = entry2dBySlug.get(row.app);
  if (!entry) {
    problems.push(`${id}: 账本 app=${row.app} 不在统一目录的 2D 模板里`);
    continue;
  }
  const abs = join(ROOT, row.file);
  let st;
  try {
    st = statSync(abs);
  } catch {
    problems.push(`${id}: 素材文件不存在 ${row.file}`);
    continue;
  }
  if (!st.isFile()) {
    problems.push(`${id}: 不是文件 ${row.file}`);
    continue;
  }
  if (st.size !== Number(row.bytes)) ledgerMismatch++;
  if (!row.file.startsWith(`library/2d/${row.app}/`)) {
    problems.push(`${id}: 账本 file 字段应以 library/2d/${row.app}/ 开头：${row.file}`);
    continue;
  }
  const underApp = row.file.slice(`library/2d/${row.app}/`.length);
  if (underApp.split('/').some((s) => !SAFE_SEG.test(s))) {
    problems.push(`${id}: 文件名含不安全字符：${row.file}`);
    continue;
  }
  const admission = checkAdmission(row);
  if (!admission.ok) {
    excluded.push({ id, sourceId: row.id, app: row.app, type: row.type, reason: admission.reason });
    continue;
  }
  const typeMeta = TYPES.find((t) => t.id === row.type);
  if (!typeMeta) {
    problems.push(`${id}: 未知素材类型 ${row.type}`);
    continue;
  }
  const kindMeta = KINDS.find((k) => k.id === typeMeta.kind);
  const aiModels = admission.tokens.map((t) => {
    const lic = licByFile.get(t);
    return { token: t, name: lic.model, license: lic.license };
  });
  const origin = row.sourceTool === 'comfyui' ? 'ai' : row.sourceTool;
  const license = origin === 'procedural' ? 'CC0-1.0' : 'CC-BY-4.0';
  const sha256 = createHash('sha256').update(readFileSync(abs)).digest('hex');
  const seedNum = row.seed && /^-?\d+$/.test(row.seed) ? Number(row.seed) : null;
  const a = {
    id,
    sourceId: row.id,
    engine: '2d',
    app: row.app,
    appTitle: entry.title,
    kind: typeMeta.kind,
    type: row.type,
    kindLabel: kindMeta.label,
    typeLabel: row.type === 'texture' ? '2D 装饰底纹' : typeMeta.label,
    title: assetTitle(row, entry),
    file: row.file,
    url: `/forge-assets/assetforge/file/2d/${row.app}/${underApp}`,
    bytes: st.size,
    sha256,
    license,
    licenseUrl: LICENSES[license].url,
    upstreamLicense: row.license,
    origin,
    originLabel: originLabelFor(row, aiModels),
    tool: row.toolVersion || '',
    model: row.model || null,
    aiModels,
    workflow: row.workflow || null,
    prompt: row.prompt || null,
    seed: seedNum,
    createdAt: row.createdAt || null,
    note: row.note || '',
    attribution: '',
    tags: ['2d', row.app, row.type, origin],
    usedBy: [`2d:${row.app}`],
  };
  a.attribution = attributionFor(a);
  assets.push(a);

  if (!apps[row.app]) {
    apps[row.app] = {
      slug: row.app,
      engine: '2d',
      title: entry.title,
      category: entry.category.label,
      assets: 0,
      bytes: 0,
    };
  }
  apps[row.app].assets += 1;
  apps[row.app].bytes += st.size;

  for (const t of admission.tokens) {
    if (!modelUsage.has(t)) modelUsage.set(t, { assets: 0, kinds: new Set() });
    const u = modelUsage.get(t);
    u.assets += 1;
    u.kinds.add(typeMeta.kind);
  }
}


for (const row of ledger) {
  const id = `3d:${row.app}:${row.id}`;
  const entry = entryBySlug.get(row.app);
  if (!entry) {
    problems.push(`${id}: 账本 app=${row.app} 不在统一目录的 3D 模板里`);
    continue;
  }
  const abs = join(E3, 'apps', row.app, row.file);
  let st;
  try {
    st = statSync(abs);
  } catch {
    problems.push(`${id}: 素材文件不存在 ${rel(abs)}`);
    continue;
  }
  if (!st.isFile()) {
    problems.push(`${id}: 不是文件 ${rel(abs)}`);
    continue;
  }
  if (st.size !== Number(row.bytes)) ledgerMismatch++;
  if (!row.file.startsWith('public/')) {
    problems.push(`${id}: 账本 file 字段应以 public/ 开头：${row.file}`);
    continue;
  }
  const publicRel = row.file.slice('public/'.length);
  const segs = publicRel.split('/');
  if (segs.some((s) => !SAFE_SEG.test(s))) {
    problems.push(`${id}: 文件名含不安全字符：${row.file}`);
    continue;
  }

  const admission = checkAdmission(row);
  if (!admission.ok) {
    excluded.push({ id, sourceId: row.id, app: row.app, type: row.type, reason: admission.reason });
    continue;
  }

  const typeMeta = TYPES.find((t) => t.id === row.type);
  if (!typeMeta) {
    problems.push(`${id}: 未知素材类型 ${row.type}`);
    continue;
  }
  const kindMeta = KINDS.find((k) => k.id === typeMeta.kind);
  const aiModels = admission.tokens.map((t) => {
    const lic = licByFile.get(t);
    return { token: t, name: lic.model, license: lic.license };
  });
  const origin = row.sourceTool === 'comfyui' ? 'ai' : row.sourceTool;
  const license = origin === 'procedural' ? 'CC0-1.0' : 'CC-BY-4.0';
  const sha256 = createHash('sha256').update(readFileSync(abs)).digest('hex');
  const seedNum = row.seed && /^-?\d+$/.test(row.seed) ? Number(row.seed) : null;
  const a = {
    id,
    sourceId: row.id,
    engine: '3d',
    app: row.app,
    appTitle: entry.title,
    kind: typeMeta.kind,
    type: row.type,
    kindLabel: kindMeta.label,
    typeLabel: typeMeta.label,
    title: assetTitle(row, entry),
    file: `engines/3d/apps/${row.app}/${row.file}`,
    url: `/forge-assets/assetforge/file/${row.app}/${publicRel}`,
    bytes: st.size,
    sha256,
    license,
    licenseUrl: LICENSES[license].url,
    upstreamLicense: row.license,
    origin,
    originLabel: originLabelFor(row, aiModels),
    tool: row.toolVersion || '',
    model: row.model || null,
    aiModels,
    workflow: row.workflow || null,
    prompt: row.prompt || null,
    seed: seedNum,
    createdAt: row.createdAt || null,
    note: row.note || '',
    attribution: '',
    tags: ['3d', row.app, row.type, origin],
    usedBy: [`3d:${row.app}`, ...(row.type === 'bgm' ? bgmUsersBy3dId.get(id) ?? [] : [])],
  };
  if (a.usedBy.length > 1) {
    a.tags.push('reused-by-2d');
    a.note = `${a.note ? `${a.note} · ` : ''}2D L1 循环 BGM 跨引擎复用（${a.usedBy.length - 1} 个 2D 模板，文件只保留一份）`;
  }
  a.attribution = attributionFor(a);
  assets.push(a);

  if (!apps[row.app]) {
    apps[row.app] = {
      slug: row.app,
      engine: '3d',
      title: entry.title,
      category: entry.category.label,
      assets: 0,
      bytes: 0,
    };
  }
  apps[row.app].assets += 1;
  apps[row.app].bytes += st.size;

  for (const t of admission.tokens) {
    if (!modelUsage.has(t)) modelUsage.set(t, { assets: 0, kinds: new Set() });
    const u = modelUsage.get(t);
    u.assets += 1;
    u.kinds.add(typeMeta.kind);
  }
}

for (const [bgmId, e] of bgmLoopBySource) {
  const a = assets.find((x) => x.id === bgmId);
  if (!a) {
    problems.push(`library/2d/bgm-loop-manifest.json: 找不到源 BGM 资产 ${bgmId}`);
    continue;
  }
  if (a.type !== 'bgm') problems.push(`library/2d/bgm-loop-manifest.json: ${bgmId} 不是 bgm`);
  const abs = join(ROOT, e.loopFile ?? '');
  if (!existsSync(abs)) {
    problems.push(`${bgmId}: 2D 循环母带文件不存在 ${e.loopFile}`);
    continue;
  }
  const buf = readFileSync(abs);
  if (buf.length !== e.bytes) problems.push(`${bgmId}: 2D 循环母带字节数不符（清单 ${e.bytes} / 磁盘 ${buf.length}）`);
  if (createHash('sha256').update(buf).digest('hex') !== e.sha256) problems.push(`${bgmId}: 2D 循环母带 sha256 与清单不符`);
  if (a.sha256 !== e.sourceSha256) problems.push(`${bgmId}: 3D 源 BGM 已变化，需重跑 npm run 2d-bgm-loops:build`);
  a.loop2d = {
    file: e.loopFile,
    url: e.url,
    bytes: e.bytes,
    sha256: e.sha256,
    durationSec: e.loopDurationSec,
    bitRate: e.bitRate,
    sampleRate: e.sampleRate,
    channels: e.channels,
    trimStartSec: e.trimStartSec,
    trimEndSec: e.trimEndSec,
    crossfadeSec: e.crossfadeSec,
    method: 'trim-fade+equal-power-crossfade+edge-fade',
    license: 'CC-BY-4.0',
    sourceSha256: e.sourceSha256,
    attributionNote: `改动说明：已由原曲派生 2D 无缝循环母带（裁去首尾淡入淡出至 ${e.trimStartSec}s–${e.trimEndSec}s，${e.crossfadeSec}s 等功率交叠循环，首尾 4ms 抗毛刺微坡，48 kHz 立体声 MP3 160 kbps）`,
  };
  if (!a.tags.includes('loop-master-2d')) a.tags.push('loop-master-2d');
  a.note = `${a.note ? `${a.note} · ` : ''}2D 无缝循环母带派生（${e.sourceMetrics?.seamDiffDb ?? '—'} dB → ${e.metrics?.seamDiffDb ?? '—'} dB）`;
}

if (ledgerMismatch > 0) problems.push(`${ledgerMismatch} 条素材的磁盘大小与账本 bytes 不一致`);

// 按「目录顺序 → 类型 → 账本原顺序」排序，保证输出稳定
const appOrder = new Map([...catalog.entries.filter((e) => e.engine === '3d'), ...entries2d].map((e, i) => [e.slug, i]));
assets.sort((a, b) => {
  const dApp = (appOrder.get(a.app) ?? 0) - (appOrder.get(b.app) ?? 0);
  if (dApp !== 0) return dApp;
  const dType = (typeOrder.get(a.type) ?? 0) - (typeOrder.get(b.type) ?? 0);
  if (dType !== 0) return dType;
  return a.sourceId.localeCompare(b.sourceId);
});
// 输出顺序的 apps 也按目录顺序
const appsOrdered = Object.fromEntries(Object.entries(apps).sort(([a], [b]) => (appOrder.get(a) ?? 0) - (appOrder.get(b) ?? 0)));

const countBy = (list, fn) => {
  const m = {};
  for (const x of list) {
    const k = fn(x);
    m[k] = (m[k] ?? 0) + 1;
  }
  return m;
};
const upstreamModels = [...modelUsage.entries()].map(([token, u]) => {
  const lic = licByFile.get(token);
  return {
    token,
    name: lic.model,
    role: lic.role,
    license: lic.license,
    decision: lic.decision,
    commercialUse: lic.commercial_use,
    outputTerms: lic.output_terms,
    source: LICENSES_REL,
    sourceUrl: lic.source_url,
    verifiedOn: lic.verified_on,
    usedByAssets: u.assets,
    usedByKinds: [...u.kinds].sort(),
  };
});

const generatedAt = new Date().toISOString();
const outCatalog = {
  schemaVersion: SCHEMA_VERSION,
  name: 'SpecForge Asset Forge Catalog',
  generatedAt,
  generatedBy: 'scripts/build-assetforge.mjs',
  policy: { ...POLICY, excludedModels },
  counts: {
    total: ledger.length + ledger2d.length,
    published: assets.length,
    excluded: excluded.length,
    bytes: assets.reduce((s, a) => s + a.bytes, 0),
    byEngine: countBy(assets, (a) => a.engine),
    byKind: countBy(assets, (a) => a.kind),
    byType: countBy(assets, (a) => a.type),
    byLicense: countBy(assets, (a) => a.license),
    byOrigin: countBy(assets, (a) => a.origin),
    byApp: countBy(assets, (a) => a.app),
  },
  kinds: KINDS,
  types: TYPES,
  licenses: LICENSES,
  upstreamModels,
  apps: appsOrdered,
  assets,
};

/* ------------------------------------------------------------------ ATTRIBUTION.md */

function buildAttributionMd(cat) {
  const lines = [];
  lines.push('# SpecForge 素材工坊 · 对外署名清单（Asset Forge Attribution）');
  lines.push('');
  lines.push('> 本文件由 `scripts/build-assetforge.mjs` 从 `engines/3d/docs/assets-ledger.csv`、`library/2d/ledger.csv` 与 `assetforge/catalog.json` 自动生成，请勿手改。');
  lines.push(`> 生成时间：${cat.generatedAt}`);
  lines.push(
    `> 素材总数：${cat.counts.published.toLocaleString('en-US')} 件 · CC BY 4.0 ${cat.counts.byLicense['CC-BY-4.0'] ?? 0} 件 / CC0 1.0 ${cat.counts.byLicense['CC0-1.0'] ?? 0} 件 · 合计 ${(cat.counts.bytes / MB).toFixed(2)} MB · 来源：3D 引擎素材账本（20 个模板）+ 2D 主视觉库 library/2d（${cat.counts.byEngine?.['2d'] ?? 0} 张），2D / 3D 共用同一素材库`,
  );
  lines.push('');
  lines.push('## 怎么署名');
  lines.push('');
  lines.push('- **CC BY 4.0（AI 生成 + Blender 原创建模）**：对外分发、改编或商用时可免费使用，但必须保留署名：作者 `SpecForge Contributors`、许可名称与链接 `CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）`、素材名与来源 `SpecForge 素材工坊（素材 id）`，并注明是否改动（未改动可原样复制下面每条署名文本）。');
  lines.push('- **CC0 1.0（纯程序化原创：Python / numpy / ffmpeg 合成）**：无需署名，可任意商用与改编；下面仍列出自愿署名文本。');
  lines.push('- 每件素材的 `attribution` 字段（见 `assetforge/catalog.json`）即标准署名文本；工作台「素材工坊」里可单件复制 / 下载 `.txt`。');
  lines.push('- 上游模型全部为零附加条件许可（Apache-2.0 / MIT）：免费商用、无营收门槛、无地域排除（欧美可用）、无输出限制；被排除的模型不产出任何素材。');
  lines.push('');
  lines.push('## 上游模型许可');
  lines.push('');
  lines.push('| 模型 | 角色 | 许可 | 商用 | 输出条款 | 产出素材数 | 来源 |');
  lines.push('| --- | --- | --- | --- | --- | ---: | --- |');
  for (const m of cat.upstreamModels) {
    const src = m.sourceUrl.split(';')[0].trim();
    lines.push(`| ${m.name} | ${m.role} | ${m.license} | ${m.commercialUse} | ${m.outputTerms} | ${m.usedByAssets} | ${src} |`);
  }
  lines.push('');
  lines.push('## 已排除模型（零附加条件不达标，不产出任何对外素材）');
  lines.push('');
  lines.push('| 模型 | 许可 | 结论 | 原因 |');
  lines.push('| --- | --- | --- | --- |');
  for (const m of cat.policy.excludedModels) {
    lines.push(`| ${m.name} | ${m.license} | ${m.decision} | ${m.reason.replaceAll('|', '\\|')} |`);
  }
  lines.push('');
  lines.push('## 素材署名逐条清单');
  lines.push('');
  for (const [slug, app] of Object.entries(cat.apps)) {
    const list = cat.assets.filter((a) => a.app === slug);
    const engineLabel = app.engine === '2d' ? '2D' : '3D';
    lines.push(`### ${engineLabel} · ${app.title}（${slug}）— ${list.length} 件 · ${(app.bytes / MB).toFixed(2)} MB`);
    lines.push('');
    for (const a of list) {
      lines.push(`- \`${a.id}\` — ${cat.licenses[a.license].label} — ${a.attribution}`);
    }
    lines.push('');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

const attributionMd = buildAttributionMd(outCatalog);

/* ------------------------------------------------------------------ 校验 */

if (outCatalog.counts.published !== outCatalog.counts.total || outCatalog.counts.excluded !== 0) {
  problems.push(`有素材未通过零附加条件准入：published=${outCatalog.counts.published} / total=${outCatalog.counts.total} / excluded=${outCatalog.counts.excluded} → ${excluded.map((x) => x.id + '：' + x.reason).join('；')}`);
}
if (ledger.length !== EXPECTED_3D_TOTAL) problems.push(`3D 账本条数 ${ledger.length} 不符合基线 ${EXPECTED_3D_TOTAL}`);
const ids = new Set();
for (const a of outCatalog.assets) {
  if (ids.has(a.id)) problems.push(`素材 id 重复：${a.id}`);
  ids.add(a.id);
  if (!existsSync(join(ROOT, a.file))) problems.push(`${a.id}: 文件不存在 ${a.file}`);
  if (!/^[a-f0-9]{64}$/.test(a.sha256)) problems.push(`${a.id}: sha256 非法`);
  if (a.license === 'CC-BY-4.0' && !a.attribution.includes('CC BY 4.0')) problems.push(`${a.id}: 署名文本缺许可`);
}
if (problems.length) {
  console.error('✗ 生成素材工坊目录时发现问题：');
  for (const p of problems.slice(0, 30)) console.error(`  - ${p}`);
  if (problems.length > 30) console.error(`  …共 ${problems.length} 项`);
  process.exit(1);
}

/* ------------------------------------------------------------------ 写出 / --check */

const stripTime = (o) => {
  const { generatedAt, ...rest } = o;
  return rest;
};
const stripAttrTime = (s) => s.replace(/^> 生成时间：.*$/m, '');

if (checkMode) {
  if (!existsSync(CATALOG_PATH) || !existsSync(ATTRIBUTION_PATH)) {
    console.error('✗ --check：找不到 assetforge/catalog.json 或 ATTRIBUTION.md，先跑 npm run assetforge:build');
    process.exit(1);
  }
  const diffs = [];
  const disk = JSON.parse(readFileSync(CATALOG_PATH, 'utf8'));
  if (JSON.stringify(stripTime(outCatalog)) !== JSON.stringify(stripTime(disk))) diffs.push('assetforge/catalog.json 与数据源不同步');
  if (stripAttrTime(attributionMd) !== stripAttrTime(readFileSync(ATTRIBUTION_PATH, 'utf8'))) diffs.push('assetforge/ATTRIBUTION.md 与目录不同步');
  if (diffs.length) {
    console.error('✗ assetforge:check 失败：');
    for (const d of diffs) console.error(`  - ${d}`);
    process.exit(1);
  }
  console.log(`✓ assetforge:check 通过：${outCatalog.counts.published} 件素材（CC BY 4.0 ${outCatalog.counts.byLicense['CC-BY-4.0']} / CC0 1.0 ${outCatalog.counts.byLicense['CC0-1.0']}）· ${(outCatalog.counts.bytes / MB).toFixed(2)} MB · 排除 ${outCatalog.counts.excluded}`);
  process.exit(0);
}

mkdirSync(OUT_DIR, { recursive: true });
const catalogText = `${JSON.stringify(outCatalog, null, 2)}\n`;
writeFileSync(CATALOG_PATH, catalogText, 'utf8');
writeFileSync(ATTRIBUTION_PATH, attributionMd, 'utf8');
console.log(`✓ 已生成 assetforge/catalog.json（${(Buffer.byteLength(catalogText) / 1024).toFixed(0)} KB）+ ATTRIBUTION.md（${(Buffer.byteLength(attributionMd) / 1024).toFixed(0)} KB）`);
console.log(`  素材 ${outCatalog.counts.published} / ${outCatalog.counts.total} 件入选，排除 ${outCatalog.counts.excluded} 件 · 合计 ${(outCatalog.counts.bytes / MB).toFixed(2)} MB`);
console.log(`  按类型：${Object.entries(outCatalog.counts.byType).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
console.log(`  按对外许可：${Object.entries(outCatalog.counts.byLicense).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
console.log(`  上游模型（已用）：${outCatalog.upstreamModels.map((m) => `${m.name}（${m.license}，${m.usedByAssets} 件）`).join(' · ')}`);
console.log(`  已排除模型：${excludedModels.map((m) => m.name).join('、')}`);
