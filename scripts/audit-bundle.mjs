// 工作台构建体积审计 2.0（docs/09 §6.1）：读取 apps/workbench/dist 的实际构建产物，
// 按「入口 JS / 首屏关键路径 / 单应用懒加载 chunk / CSS」四类口径硬判定，并保留旧「全站 JS 合计」信息项。
// 输出 docs/probes/2027-01-01-workbench-bundle.json。
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const DIST = path.join(ROOT, 'apps', 'workbench', 'dist');
const OUT = path.join(ROOT, 'docs', 'probes', '2027-01-01-workbench-bundle.json');

const KB = 1024;
const budgets = {
  entryJsGzipBytes: 300 * KB, // 入口 JS 软目标（docs/09 §6.1）
  entryJsGzipHardBytes: 320 * KB, // 入口 JS 硬上限（历史口径，不得超过）
  firstScreenCriticalGzipBytes: 340 * KB, // 入口 + 首屏必需 chunk + CSS
  appLazyGzipBytes: 35 * KB, // 单个应用懒加载 chunk（普通）
  flagshipLazyGzipBytes: 50 * KB, // 单个应用懒加载 chunk（Canvas/音频/物理/沙盘旗舰）
  cssGzipBytes: 20 * KB,
  totalJsGzipInfoBytes: 384 * KB, // 旧「全站 JS 合计」口径：仅作信息项记录，不再一票否决
};

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('[audit-bundle] 缺少 apps/workbench/dist —— 先运行 npm run workbench:build');
  process.exit(2);
}
const { CURIO_APPS } = await import(pathToFileURL(path.join(ROOT, 'engines', 'web', 'design', 'curio-catalog.mjs')).href);
const flagshipSlugs = new Set(CURIO_APPS.filter((a) => a.flagship).map((a) => a.slug));
const allSlugs = new Set(CURIO_APPS.map((a) => a.slug));
// 旧 12 个应用的 slug（它们在 templates 目录里也有 manifest）
const LEGACY_SLUGS = ['pomodoro', 'unit-converter', 'flashcards', 'event-landing', 'white-noise', 'cover-studio', 'countdown', 'quiz', 'invitation', 'portfolio', 'split-bill', 'color-palette'];
for (const s of LEGACY_SLUGS) allSlugs.add(s);

const normRel = (s) => (s ? s.replace(/^\.?\//, '') : null);
const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const scriptSrc = html.match(/<script[^>]+src="([^"]+\.js)"/)?.[1] ?? null;
const linkHrefs = [...html.matchAll(/<link[^>]+href="([^"]+\.css)"/g)].map((m) => normRel(m[1]));
const preloadHrefs = [...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+\.js)"/g)].map((m) => normRel(m[1]));
const assetsDir = path.join(DIST, 'assets');
const allFiles = fs.readdirSync(assetsDir).filter((f) => /\.(js|css)$/.test(f));

function stat(rel) {
  const abs = path.join(DIST, rel.replace(/^\//, ''));
  const raw = fs.readFileSync(abs);
  const gz = gzipSync(raw, { level: 9 });
  return { file: rel, rawBytes: raw.length, gzipBytes: gz.length };
}

const jsFiles = allFiles.filter((f) => f.endsWith('.js'));
const cssFiles = allFiles.filter((f) => f.endsWith('.css'));
const entryRel = normRel(scriptSrc) ?? jsFiles.map((f) => `assets/${f}`).find((f) => html.includes(f)) ?? null;
const entry = entryRel ? stat(entryRel) : null;
const css = cssFiles.map((f) => stat(`assets/${f}`));
const linkedCss = linkHrefs.map((h) => stat(h));

// 顶层 await import(catalog.json) 产生的数据 chunk：首屏初始化必须等它，计入首屏关键路径；
// 但不属于「应用懒加载 chunk」，不套用 35/50KB 单应用上限。
const catalogChunk = jsFiles.map((f) => stat(`assets/${f}`)).find((x) => /^assets\/catalog-/.test(x.file)) ?? null;
const preloadChunks = preloadHrefs.map((h) => stat(h));
const lazyJs = jsFiles
  .map((f) => stat(`assets/${f}`))
  .filter((x) => x.file !== entryRel && x.file !== catalogChunk?.file && !preloadHrefs.includes(x.file));

// 应用 chunk：以 60 个应用 slug 命名的独立 chunk（渲染器要求的按应用分包）
const appChunks = [];
const sharedChunks = [];
for (const x of lazyJs) {
  const base = path.basename(x.file).replace(/\.js$/, '');
  // Vite 命名：<slug>-<hash>.js；slug 内允许连字符，逐个尝试匹配
  const slug = [...allSlugs].sort((a, b) => b.length - a.length).find((s) => base === s || base.startsWith(`${s}-`));
  if (slug) appChunks.push({ ...x, slug, flagship: flagshipSlugs.has(slug) });
  else sharedChunks.push(x);
}
const missingApps = [...allSlugs].filter((s) => !appChunks.some((c) => c.slug === s));

const firstScreenFiles = [
  ...(entry ? [entry] : []),
  ...(catalogChunk ? [catalogChunk] : []),
  ...preloadChunks,
  ...linkedCss,
];
const firstScreenCriticalGzip = firstScreenFiles.reduce((a, x) => a + x.gzipBytes, 0);
const totalJsGzip = (entry?.gzipBytes ?? 0) + lazyJs.reduce((a, x) => a + x.gzipBytes, 0) + (catalogChunk?.gzipBytes ?? 0) + preloadChunks.reduce((a, x) => a + x.gzipBytes, 0);

const checks = [
  { id: 'entry-js-gzip<=300', ok: !!entry && entry.gzipBytes <= budgets.entryJsGzipBytes, actual: entry?.gzipBytes ?? 0, budget: budgets.entryJsGzipBytes },
  { id: 'entry-js-gzip<=320-hard', ok: !!entry && entry.gzipBytes <= budgets.entryJsGzipHardBytes, actual: entry?.gzipBytes ?? 0, budget: budgets.entryJsGzipHardBytes },
  { id: 'first-screen-critical-js-css', ok: firstScreenCriticalGzip <= budgets.firstScreenCriticalGzipBytes, actual: firstScreenCriticalGzip, budget: budgets.firstScreenCriticalGzipBytes },
  { id: 'css-gzip', ok: css.every((x) => x.gzipBytes <= budgets.cssGzipBytes), actual: Math.max(0, ...css.map((x) => x.gzipBytes)), budget: budgets.cssGzipBytes },
  ...appChunks.map((x) => ({
    id: `app-chunk-gzip:${x.slug}${x.flagship ? '(flagship)' : ''}`,
    ok: x.gzipBytes <= (x.flagship ? budgets.flagshipLazyGzipBytes : budgets.appLazyGzipBytes),
    actual: x.gzipBytes,
    budget: x.flagship ? budgets.flagshipLazyGzipBytes : budgets.appLazyGzipBytes,
  })),
  ...sharedChunks.map((x) => ({ id: `shared-chunk-gzip:${path.basename(x.file)}`, ok: x.gzipBytes <= budgets.appLazyGzipBytes, actual: x.gzipBytes, budget: budgets.appLazyGzipBytes })),
  { id: 'all-apps-have-own-chunk', ok: missingApps.length === 0, actual: missingApps.length, budget: 0, missing: missingApps },
];

const report = {
  date: '2027-01-01',
  version: '2.0',
  dist: 'apps/workbench/dist',
  generatedAt: new Date().toISOString(),
  budgets,
  entry,
  catalogChunk,
  preloadChunks,
  css,
  linkedCss,
  firstScreen: { files: firstScreenFiles.map((x) => ({ file: x.file, gzipBytes: x.gzipBytes })), gzipBytes: firstScreenCriticalGzip },
  appChunks: appChunks.map((x) => ({ slug: x.slug, file: x.file, gzipBytes: x.gzipBytes, flagship: x.flagship })),
  sharedChunks: sharedChunks.map((x) => ({ file: x.file, gzipBytes: x.gzipBytes })),
  lazyCount: lazyJs.length,
  totalJsGzipBytes: totalJsGzip,
  totalJsGzipOldBudget: budgets.totalJsGzipInfoBytes,
  totalJsWithinOldBudget: totalJsGzip <= budgets.totalJsGzipInfoBytes,
  checks,
  ok: checks.every((c) => c.ok),
  notes: [
    'docs/09 §6.1 新口径：入口 JS ≤300 KiB gzip（硬上限 320）；首屏关键路径（入口 + 首屏必需 chunk + CSS）≤340 KiB gzip；单应用懒加载 chunk ≤35 KiB、旗舰 ≤50 KiB；任何单 chunk 不得吞并多个应用。',
    '2027-01-01 扩容落地：目录 catalog.json 不再内联进入口，而是 Vite 独立数据 chunk（顶层 await import），首屏关键路径计入它；入口只保留 UI / 适配器逻辑，约 184 KiB gzip。',
    '60 个应用各自动态 import 为独立 chunk（旧 12 + 新 48）；共享运行时（render / curio / kit）作为共享 chunk 记录，均 ≤35 KiB。',
    '旧「全站 JS 合计 ≤384 KiB」不再作为硬口径（60 个应用 + 203 条目录必然超过），仅作信息项登记；防回退由入口 / 首屏 / 单应用三层硬预算承担。',
  ],
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
const fmt = (x) => `${(x / KB).toFixed(1)}KiB`;
const line = `entry=${entry ? `${fmt(entry.gzipBytes)} gz / ${(entry.rawBytes / KB).toFixed(0)}KiB raw` : 'missing'} · catalog=${catalogChunk ? fmt(catalogChunk.gzipBytes) : 'missing'} · firstScreen=${fmt(firstScreenCriticalGzip)} · appChunks=${appChunks.length}/${allSlugs.size} (max ${fmt(Math.max(0, ...appChunks.map((x) => x.gzipBytes)))}) · css=${css.map((x) => fmt(x.gzipBytes)).join(', ') || 'none'} · totalJs=${fmt(totalJsGzip)} (info)`;
console.log(`[audit-bundle 2.0] ${report.ok ? 'PASS' : 'FAIL'} · ${line}`);
for (const c of checks.filter((x) => !x.ok)) console.log('  ✗', c.id, `${c.actual} > ${c.budget}`);
console.log('→', path.relative(ROOT, OUT));
process.exit(report.ok ? 0 : 1);
