#!/usr/bin/env node
/**
 * SpecForge 统一目录生成器（Phase A）
 *
 * 从两个引擎的「真实数据源」聚合出 catalog/catalog.json（143 条 = 2D 123 + 3D 20），
 * 不手写模板清单；生成后立即做一致性校验。
 *
 * 数据源（唯一事实来源）：
 *   2D  engines/2d/apps/studio/src/catalog.ts   —— TEMPLATES(123) / SKINS(6) / CATEGORIES / TEMPLATE_CATEGORY / TEMPLATE_KEYWORDS
 *       engines/2d/apps/studio/src/i18n.ts      —— EN_TEMPLATES(123) 英文文案
 *       engines/2d/scripts/build-runtimes.mjs   —— 模板 runtime → app 目录映射
 *       engines/2d/examples/*.html              —— 每个模板一份单文件示例
 *   3D  engines/3d/packages/studio-core/dist  —— TEMPLATES(20) / STUDIO_THEMES / STUDIO_STYLE_PACKS / EXPORT_LIMITS
 *       engines/3d/docs/data/3d-games-catalog.csv —— 3D 旗舰目录表（cat / wave / form / camera / kernel / note 等）
 *       engines/3d/apps/<slug>/public/icons/icon-192.png、docs/shots/<slug>/*.png —— 图标与截图
 *
 * 用法：
 *   node scripts/build-catalog.mjs           生成 catalog/catalog.json
 *   node scripts/build-catalog.mjs --check   重新生成并与磁盘上的 catalog.json 比对（忽略 generatedAt）
 *
 * 依赖：Node >= 22.18（原生剥离 TypeScript 类型，直接 import 2D 的 catalog.ts / i18n.ts）。
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const E2 = join(ROOT, 'engines', '2d');
const E3 = join(ROOT, 'engines', '3d');
const OUT = join(ROOT, 'catalog', 'catalog.json');

const SCHEMA_VERSION = 1;
/** 目录规模基线：引擎模板数变化时必须同步更新这里（防静默漂移）。 */
const EXPECTED = { total: 143, '2d': 123, '3d': 20 };

const checkMode = process.argv.includes('--check');
const problems = [];
const rel = (abs) => abs.slice(ROOT.length + 1).replaceAll('\\', '/');

/* ------------------------------------------------------------------ helpers */

function readJson(abs) {
  return JSON.parse(readFileSync(abs, 'utf8'));
}

/** 极简 CSV 解析（支持双引号包裹字段与 "" 转义）。 */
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

function requireFile(abs, hint) {
  if (!existsSync(abs)) {
    throw new Error(`缺少文件：${rel(abs)}${hint ? `（${hint}）` : ''}`);
  }
}

/* ------------------------------------------------------------ sources: 2D */

async function load2d() {
  const pkg = readJson(join(E2, 'package.json'));
  const catalogTs = join(E2, 'apps/studio/src/catalog.ts');
  const i18nTs = join(E2, 'apps/studio/src/i18n.ts');
  requireFile(catalogTs);
  requireFile(i18nTs);
  const c = await import(pathToFileURL(catalogTs).href);
  const i18n = await import(pathToFileURL(i18nTs).href);

  // runtime 文件名 → app 目录（来自 2D 的 build-runtimes 清单，不猜命名规律）
  const buildRt = readFileSync(join(E2, 'scripts/build-runtimes.mjs'), 'utf8');
  const runtimeToApp = new Map();
  for (const m of buildRt.matchAll(/\{\s*app:\s*'([^']+)',\s*out:\s*'([^']+)'\s*\}/g)) {
    runtimeToApp.set(m[2].split('/').pop(), m[1]);
  }

  // 每个模板的 examples 单文件（用 2D export-examples 同款「最长 id 前缀」匹配）
  const examplesDir = join(E2, 'examples');
  const exampleFiles = readdirSync(examplesDir)
    .filter((f) => f.endsWith('.html'))
    .sort();
  const idsByLen = c.TEMPLATES.map((t) => t.id).sort((a, b) => b.length - a.length);
  const exampleById = new Map();
  for (const f of exampleFiles) {
    const id = idsByLen.find((tid) => f === `${tid}.html` || f.startsWith(`${tid}-`));
    if (!id) {
      problems.push(`2D 示例文件无法匹配模板：examples/${f}`);
      continue;
    }
    if (exampleById.has(id)) problems.push(`2D 模板 ${id} 有多个示例文件：${exampleById.get(id)} / ${f}`);
    exampleById.set(id, f);
  }

  const catLabel = new Map(c.CATEGORIES.map((x) => [x.id, x.label]));

  return { pkg, c, i18n, runtimeToApp, exampleById, catLabel };
}

/* ------------------------------------------------------------ sources: 3D */

async function load3d() {
  const pkg = readJson(join(E3, 'package.json'));
  const distIndex = join(E3, 'packages/studio-core/dist/index.js');
  requireFile(distIndex, '先跑 cd engines/3d && npm run build:packages');
  const s = await import(pathToFileURL(distIndex).href);

  const csvPath = join(E3, 'docs/data/3d-games-catalog.csv');
  requireFile(csvPath);
  const sheet = parseCsv(readFileSync(csvPath, 'utf8'));
  const sheetBySlug = new Map(sheet.map((r) => [r.id, r]));

  return { pkg, s, sheet, sheetBySlug };
}

/* ------------------------------------------------------------ build 2D entries */

function build2dEntries({ c, i18n, runtimeToApp, exampleById, catLabel }) {
  return c.TEMPLATES.map((t, i) => {
    const en = i18n.EN_TEMPLATES[t.id] ?? {};
    const catId = c.TEMPLATE_CATEGORY[t.id];
    const label = catLabel.get(catId) ?? null;
    if (!catId) problems.push(`2D 模板 ${t.id} 没有 TEMPLATE_CATEGORY 记录`);
    if (catId && !label) problems.push(`2D 模板 ${t.id} 的分类 ${catId} 不在 CATEGORIES 中`);

    const appRel = runtimeToApp.get(t.runtime);
    if (!appRel) problems.push(`2D 模板 ${t.id} 的 runtime ${t.runtime} 在 build-runtimes.mjs 中找不到 app`);
    if (appRel && !existsSync(join(E2, appRel, 'package.json'))) problems.push(`2D app 目录缺失：${appRel}`);

    const runtimeRel = `engines/2d/apps/studio/public/runtimes/${t.runtime}`;
    if (!existsSync(join(ROOT, runtimeRel))) problems.push(`2D runtime 产物缺失：${runtimeRel}（先跑 2D 的 npm run build:runtimes）`);

    const exampleFile = exampleById.get(t.id);
    if (!exampleFile) problems.push(`2D 模板 ${t.id} 没有 examples 单文件示例`);

    return {
      id: `2d:${t.id}`,
      engine: '2d',
      slug: t.id,
      order: i + 1,
      title: t.name,
      titleEn: en.name ?? null,
      tagline: t.defTagline,
      taglineEn: en.tagline ?? null,
      summary: t.summary,
      summaryEn: en.description ?? null,
      category: { id: catId, label },
      tags: [...(c.TEMPLATE_KEYWORDS[t.id] ?? [])],
      sourceDir: appRel ? `engines/2d/${appRel}` : null,
      runtime: runtimeRel,
      example: exampleFile ? `engines/2d/examples/${exampleFile}` : null,
      art: { kind: 'glyph', glyph: t.glyph, toneA: t.toneA, toneB: t.toneB },
      options: t.options.map((o) => ({
        key: o.key,
        kind: 'choice',
        label: o.label,
        default: o.default,
        choices: o.choices.map((ch) => ({
          value: ch.value,
          label: ch.label,
          ...(ch.note ? { note: ch.note } : {}),
        })),
      })),
      optionCount: t.options.length,
      engineMeta: {
        badge: t.badge,
        kernelFamily: t.kernel,
        features: [...t.features],
      },
    };
  });
}

/* ------------------------------------------------------------ build 3D entries */

function pickShot(slug) {
  const dir = join(E3, 'docs/shots', slug);
  if (!existsSync(dir)) return null;
  const pngs = readdirSync(dir)
    .filter((f) => f.endsWith('.png'))
    .sort();
  if (pngs.length === 0) return null;
  const preferred = ['390x844-ultra.png', '390x844-high.png'];
  const hit = preferred.find((p) => pngs.includes(p)) ?? pngs.find((p) => p.startsWith('390x844')) ?? pngs[0];
  return `engines/3d/docs/shots/${slug}/${hit}`;
}

function build3dEntries({ s, sheetBySlug }) {
  const list = [...s.TEMPLATES].sort((a, b) => a.order - b.order);
  const slugs = new Set(list.map((t) => t.slug));
  for (const id of sheetBySlug.keys()) {
    if (!slugs.has(id)) problems.push(`3d-games-catalog.csv 有未知模板 id：${id}`);
  }

  return list.map((t) => {
    const sheet = sheetBySlug.get(t.slug);
    if (!sheet) problems.push(`3D 模板 ${t.slug} 在 3d-games-catalog.csv 中没有记录`);

    const appRel = `engines/3d/apps/${t.slug}`;
    if (!existsSync(join(E3, 'apps', t.slug, 'package.json'))) problems.push(`3D app 目录缺失：${appRel}`);

    const iconRel = `engines/3d/apps/${t.slug}/public/icons/icon-192.png`;
    if (!existsSync(join(ROOT, iconRel))) problems.push(`3D 图标缺失：${iconRel}`);
    const shotRel = pickShot(t.slug);
    if (!shotRel) problems.push(`3D 截图缺失：engines/3d/docs/shots/${t.slug}/*.png`);

    return {
      id: `3d:${t.slug}`,
      engine: '3d',
      slug: t.slug,
      order: t.order,
      title: t.name,
      titleEn: t.nameEn,
      tagline: t.tagline,
      taglineEn: t.taglineEn,
      summary: t.description,
      summaryEn: t.descriptionEn,
      // 3D 的 category（run/puzzle/arcade/sports/platformer/strategy）是 Studio 的粗分组；
      // 模板卡片上展示的细分题材是 categoryLabel（16 种，例如 解谜 / 益智推箱 / 体育）。
      category: { id: t.category, label: t.categoryLabel, labelEn: t.categoryLabelEn },
      tags: [],
      sourceDir: appRel,
      art: { kind: 'image', icon: iconRel, shot: shotRel },
      options: t.options.map((o) =>
        o.kind === 'choice'
          ? {
              key: o.key,
              kind: 'choice',
              label: o.label,
              labelEn: o.labelEn,
              ...(o.help ? { help: o.help } : {}),
              ...(o.helpEn ? { helpEn: o.helpEn } : {}),
              default: o.default,
              choices: o.options.map((x) => ({ value: x.value, label: x.label, labelEn: x.labelEn })),
            }
          : {
              key: o.key,
              kind: 'toggle',
              label: o.label,
              labelEn: o.labelEn,
              ...(o.help ? { help: o.help } : {}),
              ...(o.helpEn ? { helpEn: o.helpEn } : {}),
              default: o.default,
            },
      ),
      optionCount: t.options.length,
      modes: t.modes.map((m) => ({ id: m.id, label: m.label, labelEn: m.labelEn })),
      previewMode: t.previewMode,
      defaults: { theme: t.defaultTheme, stylePack: t.defaultStylePack, accent: t.accent, brand: t.defaultBrand },
      webZipMb: t.webZipMb,
      license: t.license,
      engineMeta: {
        kernel: sheet?.kernel ?? null,
        cat: sheet?.cat ?? null,
        wave: sheet?.wave ?? null,
        form: sheet?.form ?? null,
        camera: sheet?.camera ?? null,
        play: sheet?.play ?? null,
        hook: sheet?.hook ?? null,
        note: sheet?.note ?? null,
        art: sheet?.art ?? null,
        debugHook: t.debugHook,
        // 设计总表（docs/data/3d-games-catalog.csv）里的命名，可能与 Studio 现行展示名不同，原样保留
        sheetNameCn: sheet?.nameCn ?? null,
        sheetNameEn: sheet?.nameEn ?? null,
      },
    };
  });
}

/* ------------------------------------------------------------ engine blocks */

function buildEngines({ pkg2, c, pkg3, s, entries2d, entries3d }) {
  const count2d = new Map();
  for (const e of entries2d) count2d.set(e.category.id, (count2d.get(e.category.id) ?? 0) + 1);
  // 3D 用细分题材（category.label）计数，避免粗分组把 16 种题材压成 6 类
  const cats3d = [];
  const cat3Index = new Map();
  for (const e of entries3d) {
    let it = cat3Index.get(e.category.label);
    if (!it) {
      it = { id: e.category.id, label: e.category.label, labelEn: e.category.labelEn ?? null, count: 0 };
      cat3Index.set(e.category.label, it);
      cats3d.push(it);
    }
    it.count++;
  }

  const themes3d = s.THEME_KEYS.map((k) => {
    const t = s.STUDIO_THEMES[k];
    return { id: t.key, label: t.label, labelEn: t.labelEn, mode: t.mode, bg: t.bg, surface: t.surface, ink: t.ink, accent: t.accent };
  });
  const stylePacks3d = s.STYLE_PACK_KEYS.map((k) => {
    const p = s.STUDIO_STYLE_PACKS[k];
    return { id: p.key, label: p.label, labelEn: p.labelEn, description: p.description, swatch: p.swatch };
  });

  return {
    '2d': {
      id: '2d',
      label: '2D 引擎',
      labelEn: '2D Engine',
      repoDir: 'engines/2d',
      packageName: pkg2.name,
      version: pkg2.version,
      description: '轻量 2D 游戏底座：TypeScript + DOM/CSS + 程序化 Canvas/SVG 绘制，合并前零位图 / 零音频文件；123 个玩法模板 + Studio 2.0。',
      assetPolicy: {
        current: 'procedural-zero-asset',
        note: '2026-12-31 用户确认合并后 2D 也全面 AI 化（默认素材与管线改造留待后续阶段落地）',
      },
      templateCount: entries2d.length,
      categories: c.CATEGORIES.filter((x) => x.id !== 'all').map((x) => ({
        id: x.id,
        label: x.label,
        count: count2d.get(x.id) ?? 0,
      })),
      themes: c.SKINS.map((s2) => ({ id: s2.id, label: s2.name, mood: s2.mood, dark: s2.dark, bg: s2.bg, accent: s2.accent })),
      stylePacks: [],
      exportFormats: ['single-html', 'pwa-kit', 'config-json', 'share-link'],
    },
    '3d': {
      id: '3d',
      label: '3D 旗舰引擎',
      labelEn: '3D Flagship Engine',
      repoDir: 'engines/3d',
      packageName: pkg3.name,
      version: pkg3.version,
      description: '旗舰 3D 游戏底座：Three.js + Blender 原创模型 + ComfyUI 贴图/图标/启动屏 + 本地 AI BGM（ACE-Step 1.5 XL Turbo）；20 款旗舰 + Studio。',
      assetPolicy: {
        current: 'ai-assisted',
        note: 'Blender 5.3 建模、ComfyUI 出图（Z-Image Turbo 等 Apache-2.0 模型）、55 首本地 AI BGM（MIT）；详见 engines/3d/docs/15-模型许可与素材准入.md',
      },
      templateCount: entries3d.length,
      categories: cats3d,
      themes: themes3d,
      stylePacks: stylePacks3d,
      exportFormats: ['single-html', 'pwa-zip', 'static-zip'],
      exportLimits: s.EXPORT_LIMITS,
    },
  };
}

/* ------------------------------------------------------------------ validate */

function validate(catalog) {
  const errs = [];
  const { entries, counts, engines } = catalog;

  if (entries.length !== EXPECTED.total) errs.push(`条目数 ${entries.length} ≠ 基线 ${EXPECTED.total}`);
  if (counts.byEngine['2d'] !== EXPECTED['2d']) errs.push(`2D 条目数 ${counts.byEngine['2d']} ≠ 基线 ${EXPECTED['2d']}`);
  if (counts.byEngine['3d'] !== EXPECTED['3d']) errs.push(`3D 条目数 ${counts.byEngine['3d']} ≠ 基线 ${EXPECTED['3d']}`);

  const ids = new Set();
  const perEngineSlug = { '2d': new Set(), '3d': new Set() };
  for (const e of entries) {
    if (!/^(2d|3d):[a-z0-9][a-z0-9-]*$/.test(e.id)) errs.push(`id 格式不合法：${e.id}`);
    if (ids.has(e.id)) errs.push(`id 重复：${e.id}`);
    ids.add(e.id);
    if (!e.engine || !e.slug) errs.push(`条目缺少 engine/slug：${e.id}`);
    if (e.id !== `${e.engine}:${e.slug}`) errs.push(`id 与 engine:slug 不一致：${e.id}`);
    if (perEngineSlug[e.engine]?.has(e.slug)) errs.push(`同引擎 slug 重复：${e.id}`);
    perEngineSlug[e.engine]?.add(e.slug);

    if (!e.sourceDir || !existsSync(join(ROOT, e.sourceDir))) errs.push(`sourceDir 不存在：${e.id} → ${e.sourceDir}`);
    if (!e.category?.id || !e.category?.label) errs.push(`category 缺失：${e.id}`);
    const engCats = engines[e.engine]?.categories ?? [];
    if (e.category?.id && !engCats.some((c) => c.id === e.category.id && c.label === e.category.label)) {
      errs.push(`category ${e.category.id}/${e.category.label} 不在引擎 ${e.engine} 的 categories 中（${e.id}）`);
    }
    if (!Array.isArray(e.options) || e.options.length === 0) errs.push(`options 为空：${e.id}`);
    for (const o of e.options ?? []) {
      if (!o.key || o.key !== o.key.trim()) errs.push(`option key 不合法：${e.id} → ${o.key}`);
      if (o.default === undefined || o.default === null || o.default === '') errs.push(`option ${e.id}.${o.key} 缺默认值`);
      if (o.kind === 'choice') {
        if (!Array.isArray(o.choices) || o.choices.length < 2) errs.push(`choice 选项过少：${e.id}.${o.key}`);
        if (!o.choices?.some((ch) => ch.value === o.default)) {
          errs.push(`choice 默认值 ${o.default} 不在候选中：${e.id}.${o.key}`);
        }
      } else if (o.kind === 'toggle') {
        if (typeof o.default !== 'boolean') errs.push(`toggle 默认值不是布尔：${e.id}.${o.key}`);
      } else errs.push(`未知 option kind：${e.id}.${o.key} → ${o.kind}`);
    }
    if (e.optionCount !== e.options?.length) errs.push(`optionCount 不一致：${e.id}`);
    if (e.art?.kind === 'glyph' && (!e.art.glyph || !e.art.toneA || !e.art.toneB)) errs.push(`glyph art 不完整：${e.id}`);
    if (e.art?.kind === 'image') {
      for (const k of ['icon', 'shot']) {
        if (!e.art[k] || !existsSync(join(ROOT, e.art[k]))) errs.push(`art.${k} 不存在：${e.id} → ${e.art?.[k]}`);
      }
    }
    if (e.engine === '2d') {
      if (!e.runtime || !existsSync(join(ROOT, e.runtime))) errs.push(`2D runtime 不存在：${e.id}`);
      if (!e.example || !existsSync(join(ROOT, e.example))) errs.push(`2D example 不存在：${e.id}`);
    }
  }

  for (const [eng, engBlock] of Object.entries(engines)) {
    const n = entries.filter((e) => e.engine === eng).length;
    if (engBlock.templateCount !== n) errs.push(`engines.${eng}.templateCount ${engBlock.templateCount} ≠ ${n}`);
    const catSum = engBlock.categories.reduce((a, c) => a + c.count, 0);
    if (catSum !== n) errs.push(`engines.${eng}.categories 计数和 ${catSum} ≠ ${n}`);
  }

  return errs;
}

/* ---------------------------------------------------------------------- main */

async function main() {
  const sources2d = await load2d();
  const sources3d = await load3d();

  const entries2d = build2dEntries(sources2d);
  const entries3d = build3dEntries(sources3d);
  const engines = buildEngines({
    pkg2: sources2d.pkg,
    c: sources2d.c,
    pkg3: sources3d.pkg,
    s: sources3d.s,
    entries2d,
    entries3d,
  });

  const entries = [...entries2d, ...entries3d];
  const byCategory = {
    '2d': Object.fromEntries(engines['2d'].categories.map((c) => [c.id, c.count])),
    '3d': Object.fromEntries(engines['3d'].categories.map((c) => [c.label, c.count])),
  };

  const catalog = {
    schemaVersion: SCHEMA_VERSION,
    name: 'SpecForge Catalog',
    generatedAt: new Date().toISOString(),
    generatedBy: 'scripts/build-catalog.mjs',
    counts: {
      total: entries.length,
      byEngine: {
        '2d': entries2d.length,
        '3d': entries3d.length,
      },
      byCategory,
    },
    engines,
    entries,
  };

  const errs = [...problems, ...validate(catalog)];

  if (checkMode) {
    if (!existsSync(OUT)) {
      console.error(`✗ --check：找不到 ${rel(OUT)}，先跑 npm run catalog:build`);
      process.exit(1);
    }
    const old = JSON.parse(readFileSync(OUT, 'utf8'));
    const strip = (o) => {
      const { generatedAt, ...rest } = o;
      return rest;
    };
    const a = JSON.stringify(strip(catalog));
    const b = JSON.stringify(strip(old));
    if (a !== b) {
      // 给出第一处差异定位
      const oldById = new Map((old.entries ?? []).map((e) => [e.id, e]));
      const newById = new Map(catalog.entries.map((e) => [e.id, e]));
      const added = [...newById.keys()].filter((k) => !oldById.has(k));
      const removed = [...oldById.keys()].filter((k) => !newById.has(k));
      const changed = [...newById.keys()].filter((k) => oldById.has(k) && JSON.stringify(newById.get(k)) !== JSON.stringify(oldById.get(k)));
      console.error('✗ catalog.json 与当前数据源不一致，请重新运行 npm run catalog:build');
      if (added.length) console.error('  新增：' + added.join(', '));
      if (removed.length) console.error('  移除：' + removed.join(', '));
      if (changed.length) console.error('  变化：' + changed.join(', '));
      if (!added.length && !removed.length && !changed.length) console.error('  差异在 counts / engines 块或字段顺序');
      process.exit(1);
    }
    if (errs.length) {
      console.error(`✗ catalog 校验失败（${errs.length} 项）：`);
      for (const e of errs.slice(0, 30)) console.error('  - ' + e);
      process.exit(1);
    }
    console.log(`✓ catalog:check 通过：${catalog.counts.total} 条（2D ${catalog.counts.byEngine['2d']} + 3D ${catalog.counts.byEngine['3d']}），与数据源同步`);
    return;
  }

  if (errs.length) {
    console.error(`✗ catalog 生成校验失败（${errs.length} 项）：`);
    for (const e of errs.slice(0, 40)) console.error('  - ' + e);
    process.exit(1);
  }

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');

  console.log(`✓ 已生成 ${rel(OUT)}：${catalog.counts.total} 条（2D ${catalog.counts.byEngine['2d']} + 3D ${catalog.counts.byEngine['3d']}）`);
  console.log(`  2D v${engines['2d'].version} 分类：` + engines['2d'].categories.map((c) => `${c.label} ${c.count}`).join(' / '));
  console.log(`  3D v${engines['3d'].version} 分类 ${engines['3d'].categories.length} 个，主题 ${engines['3d'].themes.length} 套，风格包 ${engines['3d'].stylePacks.length} 套`);
}

main().catch((err) => {
  console.error('✗ build-catalog 失败：' + (err?.message ?? err));
  process.exit(1);
});
