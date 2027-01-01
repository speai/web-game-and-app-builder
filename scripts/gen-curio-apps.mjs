#!/usr/bin/env node
/**
 * 生成奇趣实验室 48 个新应用的 manifest.json 与每应用探针模块（scripts/probes/webapps/<slug>.mjs）。
 * 数据源：engines/web/design/curio-catalog.mjs（docs/09 v2.0 奇想优先版）。
 * 用法：node scripts/gen-curio-apps.mjs [--check]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CURIO_APPS, CURIO_COUNTS } from '../engines/web/design/curio-catalog.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const VERSION = '0.7.0';
const check = process.argv.includes('--check');
const diffs = [];

const LICENSE = {
  code: 'MIT',
  assets: '程序化原创：Canvas / SVG / DOM 代码绘制 + WebAudio 合成，无外部素材（CC0-1.0）。',
  assetsEn: 'Procedural originals: Canvas / SVG / DOM drawing + WebAudio synthesis, no external assets (CC0-1.0).',
  models: [],
};
const BADGE = '奇趣实验室';
const BADGE_EN = 'Curio Lab';

function manifestOf(a) {
  return {
    slug: a.slug,
    title: a.title,
    titleEn: a.titleEn,
    tagline: a.tagline,
    taglineEn: a.taglineEn,
    summary: a.summary,
    summaryEn: a.summaryEn,
    appFamily: a.appFamily,
    capabilities: [...a.capabilities],
    tags: [...a.tags],
    glyph: a.glyph,
    tone: [...a.tone],
    version: VERSION,
    license: LICENSE,
    curioType: a.curioType,
    difficulty: a.difficulty,
    flagship: a.flagship,
    season: a.season,
    takeaway: a.takeaway,
    takeawayEn: a.takeawayEn,
    options: a.options.map((o) => {
      const out = { ...o };
      if (out.kind === 'choice' || out.kind === 'select-multi') out.choices = o.choices.map((c) => ({ ...c }));
      if (out.kind === 'list' && Array.isArray(out.default)) out.default = [...out.default];
      return out;
    }),
  };
}

function probeOf(a) {
  const ex = [];
  for (const cap of a.capabilities) {
    if (cap === 'image-export') ex.push({ cap, sel: '[data-export="png"]', kind: 'png' });
    if (cap === 'svg-export') ex.push({ cap, sel: '[data-export="svg"]', kind: 'svg' });
    if (cap === 'audio-export') ex.push({ cap, sel: '[data-export="wav"]', kind: 'wav' });
    if (cap === 'midi-export') ex.push({ cap, sel: '[data-export="midi"]', kind: 'midi' });
    if (cap === 'json-export') ex.push({ cap, sel: '[data-export="json"]', kind: 'json' });
    if (cap === 'csv-export') ex.push({ cap, sel: '[data-export="csv"]', kind: 'csv' });
    if (cap === 'print') ex.push({ cap, sel: '[data-export="pdf"]', kind: 'pdf' });
    if (cap === 'webm-export') ex.push({ cap, sel: '[data-export="webm"]', kind: 'webm', fallback: ['png', 'json'] });
    if (cap === 'json-import') ex.push({ cap, sel: 'input[data-import="json"]', kind: 'file-json' });
    if (cap === 'file-import') ex.push({ cap, sel: 'input[data-import="file"]', kind: 'file' });
  }
  const contentCjk = ['hanzi-autopsy', 'measure-zoo', 'poem-vending'].includes(a.slug);
  return `// 自动生成：scripts/gen-curio-apps.mjs —— ${a.title} (${a.titleEn}) 应用探针契约
export default {
  slug: ${JSON.stringify(a.slug)},
  title: ${JSON.stringify(a.title)},
  titleEn: ${JSON.stringify(a.titleEn)},
  marker: '#appMain',
  primary: '#primaryBtn',
  cjkContent: ${contentCjk},
  exports: ${JSON.stringify(ex, null, 2).replaceAll('\n', '\n  ')},
  share: ${a.capabilities.includes('share-link')},
  storage: ${a.capabilities.includes('storage')},
  audio: ${a.capabilities.includes('audio')},
  offline: true,
  pwa: true,
};
`;
}

for (const a of CURIO_APPS) {
  const m = manifestOf(a);
  const mPath = join(ROOT, 'engines/web/templates', a.slug, 'manifest.json');
  const mText = JSON.stringify(m, null, 2) + '\n';
  if (!check) {
    mkdirSync(dirname(mPath), { recursive: true });
    writeFileSync(mPath, mText);
  } else if (!existsSync(mPath) || readFileSync(mPath, 'utf8') !== mText) diffs.push(mPath);

  const pPath = join(ROOT, 'scripts/probes/webapps', `${a.slug}.mjs`);
  const pText = probeOf(a);
  if (!check) {
    mkdirSync(dirname(pPath), { recursive: true });
    writeFileSync(pPath, pText);
  } else if (!existsSync(pPath) || readFileSync(pPath, 'utf8') !== pText) diffs.push(pPath);
}

console.log(`[gen-curio-apps] ${CURIO_APPS.length} manifests + probes ${check ? 'check' : 'written'} · ${JSON.stringify(CURIO_COUNTS)}`);
if (check && diffs.length) {
  console.error('不同步：\n' + diffs.map((p) => '  ' + p.slice(ROOT.length + 1)).join('\n'));
  process.exit(1);
}
