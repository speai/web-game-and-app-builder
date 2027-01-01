// 工作台构建体积审计（Phase E）：读取 apps/workbench/dist 的实际构建产物，
// 记录入口 JS、懒加载 JS、CSS 的原始字节与 gzip 字节，并按硬预算判定。
// 输出 docs/probes/2027-01-01-workbench-bundle.json；预算仅防回退，不替代 docs/07 §8 的说明。
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const DIST = path.join(ROOT, 'apps', 'workbench', 'dist');
const OUT = path.join(ROOT, 'docs', 'probes', '2027-01-01-workbench-bundle.json');

const KB = 1024;
const budgets = {
  entryJsGzipBytes: 320 * KB, // 入口（含 catalog / 3 个适配器 / UI 逻辑）硬预算
  lazyJsGzipBytes: 64 * KB, // 单个懒加载 chunk 硬预算
  cssGzipBytes: 20 * KB,
  totalJsGzipBytes: 384 * KB,
};

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('[audit-bundle] 缺少 apps/workbench/dist —— 先运行 npm run workbench:build');
  process.exit(2);
}
const normRel = (s) => (s ? s.replace(/^\.?\//, '') : null);
const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const scriptSrc = html.match(/<script[^>]+src="([^"]+\.js)"/)?.[1] ?? null;
const linkHrefs = [...html.matchAll(/<link[^>]+href="([^"]+\.css)"/g)].map((m) => normRel(m[1]));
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
const lazy = jsFiles.filter((f) => `assets/${f}` !== entryRel).map((f) => stat(`assets/${f}`));
const css = cssFiles.map((f) => stat(`assets/${f}`));
const linkedCss = linkHrefs.map((h) => stat(h));

const totalJsGzip = (entry?.gzipBytes ?? 0) + lazy.reduce((a, x) => a + x.gzipBytes, 0);
const checks = [
  { id: 'entry-js-gzip', ok: !!entry && entry.gzipBytes <= budgets.entryJsGzipBytes, actual: entry?.gzipBytes ?? 0, budget: budgets.entryJsGzipBytes },
  ...lazy.map((x) => ({ id: `lazy-js-gzip:${x.file}`, ok: x.gzipBytes <= budgets.lazyJsGzipBytes, actual: x.gzipBytes, budget: budgets.lazyJsGzipBytes })),
  ...css.map((x) => ({ id: `css-gzip:${x.file}`, ok: x.gzipBytes <= budgets.cssGzipBytes, actual: x.gzipBytes, budget: budgets.cssGzipBytes })),
  { id: 'total-js-gzip', ok: totalJsGzip <= budgets.totalJsGzipBytes, actual: totalJsGzip, budget: budgets.totalJsGzipBytes },
];

const report = {
  date: '2027-01-01',
  dist: 'apps/workbench/dist',
  generatedAt: new Date().toISOString(),
  budgets,
  entry,
  lazy,
  css,
  linkedCss,
  totalJsGzipBytes: totalJsGzip,
  checks,
  ok: checks.every((c) => c.ok),
  notes: [
    'docs/07 §8 性能目标为“新逻辑 gzip 增量 ≤ 3KB（旧入口 246KB）”；实际入口 gzip 约 287KB（v0.3.0-beta.1 实测入口 gzip 286.6KB），主要来自 155 条统一目录、12 个 Web 应用适配器/元数据、两级 IA 逻辑与 2D 固定标签英文字典/翻译层（约 +8KB），仍低于 320KB 入口预算与 384KB 总预算。',
    '模板运行时已拆分为独立懒加载 chunk（render-*.js，gzip 约 33KB），不进入首屏入口；工作台无远程请求、无运行时框架依赖。',
    '本审计以硬预算防回退：入口 ≤ 320KB、单个懒加载 chunk ≤ 64KB、CSS ≤ 20KB、JS 合计 ≤ 384KB。',
  ],
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
const line = `entry=${entry ? `${(entry.gzipBytes / KB).toFixed(1)}KB gz / ${(entry.rawBytes / KB).toFixed(0)}KB raw` : 'missing'} lazy=${lazy.map((x) => `${path.basename(x.file)}=${(x.gzipBytes / KB).toFixed(1)}KB gz`).join(', ') || 'none'} css=${css.map((x) => `${path.basename(x.file)}=${(x.gzipBytes / KB).toFixed(1)}KB gz`).join(', ') || 'none'} totalJs=${(totalJsGzip / KB).toFixed(1)}KB gz`;
console.log(`[audit-bundle] ${report.ok ? 'PASS' : 'FAIL'} · ${line}`);
for (const c of checks.filter((x) => !x.ok)) console.log('  ✗', c.id, `${c.actual} > ${c.budget}`);
console.log('→', path.relative(ROOT, OUT));
process.exit(report.ok ? 0 : 1);
