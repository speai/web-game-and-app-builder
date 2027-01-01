#!/usr/bin/env node
// 0.3.0 起的性能 / 体积预算门禁（npm run budget；0.4.0 补齐 PWA zip 13/16 MB 与单文件 HTML 15/20 MB，对齐 docs/02 §3.2）
// 数据来源：apps/lane-runner/assets.manifest.json（资产分类体积）+ apps/lane-runner/dist（Vite 构建产物）
//           + docs/probes/<date>-lane-runner-smoke.json（无头 Edge 实测：draw calls / 三角面 / 加载耗时，若存在）
//           + examples/lane-runner/*.zip 与 *-single.html（npm run examples 产出）。
// 指标（软限 / 硬限，MB 均按 1024*1024 字节）：
//   JS gzip ≤1.2 / 1.6 MB（不含按需加载的 KTX2 basis 解码器）；首包 ≤2.5 / 3 MB；
//   GLB ≤3.5 / 7 MB；贴图 ≤1.5 / 6 MB；音频 ≤2 / 3 MB；UI 图 ≤1 / 1.5 MB；资产总计 ≤10 / 15 MB（0.21.0 起为多主题大场景上调硬上限：3 套完整环境 GLB + 15 张 1024² 主题贴图）；
//   PWA zip ≤13 / 16 MB；单文件 HTML ≤15 / 20 MB；draw calls ≤140；三角面 ≤320k；显存估算 ≤256 MB；加载耗时 ≤5s。
// 用法：node scripts/budget.mjs [--no-write]

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const appArg = process.argv.find((a) => a.startsWith('--app='));
const slug = appArg ? appArg.slice(6) : 'lane-runner';
const appDir = join(root, 'apps', slug);
const distDir = join(appDir, 'dist');
const probesDir = join(root, 'docs', 'probes');
const MB = 1024 * 1024;
const noWrite = process.argv.includes('--no-write');

function stamp() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

const fmtMB = (bytes) => `${(bytes / MB).toFixed(2)} MB`;
const fmtNum = (n) => Number(n).toLocaleString('en-US');

if (!existsSync(join(appDir, 'assets.manifest.json'))) {
  console.error(`[budget] missing apps/${slug}/assets.manifest.json (run node scripts/${slug}-manifest.mjs)`);
  process.exit(1);
}
if (!existsSync(join(distDir, 'index.html'))) {
  console.error(`[budget] missing apps/${slug}/dist (run npm run build && npm run build:${slug})`);
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(join(appDir, 'assets.manifest.json'), 'utf8'));
const entries = manifest.entries ?? [];
const sumBy = (pred) => entries.filter(pred).reduce((a, e) => a + Number(e.bytes || 0), 0);

const glbBytes = sumBy((e) => e.type === 'model' || /\.glb$/i.test(e.file));
const textureBytes = sumBy((e) => e.type === 'texture' || /\.(jpg|jpeg|png|webp|ktx2)$/i.test(e.file) ? e.type === 'texture' : false);
const audioBytes = sumBy((e) => e.type === 'bgm' || e.type === 'sfx');
const uiBytes = sumBy((e) => e.type === 'splash' || e.type === 'icon');
const assetsTotal = entries.reduce((a, e) => a + Number(e.bytes || 0), 0);

// 构建产物
const distFiles = walk(distDir);
const distEntryJs = [];
const distLazyJs = [];
let distCssBytes = 0;
let distCssGzip = 0;
let distHtmlBytes = 0;
let distHtmlGzip = 0;
let distLazyWasm = 0;
for (const file of distFiles) {
  const rel = relative(distDir, file).replaceAll('\\', '/');
  const buf = readFileSync(file);
  if (rel.endsWith('.js')) {
    if (/basis_transcoder-/.test(rel)) distLazyJs.push({ rel, bytes: buf.byteLength, gzip: gzipSync(buf).byteLength });
    else distEntryJs.push({ rel, bytes: buf.byteLength, gzip: gzipSync(buf).byteLength });
  } else if (rel.endsWith('.wasm') && /basis_transcoder-/.test(rel)) {
    distLazyWasm += buf.byteLength;
  } else if (rel.endsWith('.css')) {
    distCssBytes += buf.byteLength;
    distCssGzip += gzipSync(buf).byteLength;
  } else if (rel.endsWith('.html')) {
    distHtmlBytes += buf.byteLength;
    distHtmlGzip += gzipSync(buf).byteLength;
  }
}

const jsGzipSoft = 1.2 * MB;
const jsGzipHard = 1.6 * MB;
const entryJsGzip = distEntryJs.reduce((a, f) => a + f.gzip, 0);
const lazyJsGzip = distLazyJs.reduce((a, f) => a + f.gzip, 0);
const jsGzipForBudget = entryJsGzip; // 按需加载的 basis 解码器（仅 KTX2 时拉取）单列
const firstLoad = distHtmlGzip + distCssGzip + entryJsGzip;
const pwaSize = distFiles.reduce((a, f) => a + statSync(f).size, 0);

// PWA zip 与单文件 HTML（npm run examples 产出）
const examplesDir = join(root, 'examples', slug);
let zipPath = null;
let zipBytes = 0;
let singleHtmlPath = null;
let singleHtmlBytes = 0;
if (existsSync(examplesDir)) {
  const zips = readdirSync(examplesDir).filter((f) => f.endsWith('.zip')).map((f) => join(examplesDir, f));
  if (zips.length > 0) {
    zips.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
    zipPath = zips[0];
    zipBytes = statSync(zipPath).size;
  }
  const singles = readdirSync(examplesDir).filter((f) => /-single\.html$/i.test(f)).map((f) => join(examplesDir, f));
  if (singles.length > 0) {
    singles.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
    singleHtmlPath = singles[0];
    singleHtmlBytes = statSync(singleHtmlPath).size;
  }
}

// 探针实测（取最新一份含 stageStats 的 lane-runner smoke 报告）
let probe = null;
if (existsSync(probesDir)) {
  const reports = readdirSync(probesDir)
    .filter((f) => new RegExp(`(?:^|-)${slug}-smoke\\.json$`).test(f) || f === `${slug}-smoke.json`)
    .map((f) => join(probesDir, f))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  for (const r of reports) {
    try {
      const data = JSON.parse(readFileSync(r, 'utf8'));
      if (data && data.stage && data.stage.triangles > 0) {
        probe = { file: relative(root, r).replaceAll('\\', '/'), data };
        break;
      }
    } catch {
      /* ignore */
    }
  }
}

const checks = [];
function add(name, actual, soft, hard, detail, mode = 'upper', unit = 'bytes') {
  let status = 'pass';
  if (mode === 'info') status = 'info';
  else if (mode === 'pending') status = 'pending';
  else if (hard !== null && hard !== undefined && actual > hard) status = 'fail';
  else if (soft !== null && soft !== undefined && actual > soft) status = 'warn';
  checks.push({ name, actual, soft, hard, status, detail, unit });
}

add('JS gzip（入口 chunk 合计）', jsGzipForBudget, jsGzipSoft, jsGzipHard, `index+three gzip=${fmtMB(entryJsGzip)}；按需 KTX2 解码器另计 ${fmtMB(lazyJsGzip)}（raw ${fmtMB(distLazyWasm + distLazyJs.reduce((a, f) => a + f.bytes, 0))}）`);
add('首包（html+css+入口 js，gzip）', firstLoad, 2.5 * MB, 3 * MB, `html ${distHtmlGzip}B + css ${distCssGzip}B + js ${entryJsGzip}B`);
add('GLB 模型合计', glbBytes, 3.5 * MB, 7 * MB, `${entries.filter((e) => e.type === 'model').length} 个 GLB`);
add('贴图合计', textureBytes, 1.5 * MB, 6 * MB, entries.filter((e) => e.type === 'texture').length + ' 张贴图（基座贴图嵌入 env GLB 时按独立发布文件计一次）');
add('音频合计', audioBytes, 2 * MB, 3 * MB, entries.filter((e) => e.type === 'bgm').length + ' 首 BGM + ' + entries.filter((e) => e.type === 'sfx').length + ' 个 SFX（程序化合成 mp3）');
add('UI 图合计（启动屏 + 图标）', uiBytes, 1 * MB, 1.5 * MB, 'splash ×' + entries.filter((e) => e.type === 'splash').length + ' + icons ×' + entries.filter((e) => e.type === 'icon').length);
add('资产总计', assetsTotal, 10 * MB, 15 * MB, `manifest ${entries.length} 项`);
if (zipBytes > 0) add('PWA 套件 zip', zipBytes, 13 * MB, 16 * MB, relative(root, zipPath).replaceAll('\\', '/'));
else add('PWA 套件 zip', null, 13 * MB, 16 * MB, `尚未打包（运行 npm run examples 或 node scripts/${slug}-package.mjs）`, 'pending');
if (singleHtmlBytes > 0) add('单文件 HTML', singleHtmlBytes, 15 * MB, 20 * MB, relative(root, singleHtmlPath).replaceAll('\\', '/'));
else add('单文件 HTML', null, 15 * MB, 20 * MB, `尚未导出（运行 npm run examples 或 node scripts/single-file.mjs ${slug}）`, 'pending');

const stage = probe?.data?.stage ?? null;
if (stage) {
  add('draw calls 峰值', stage.calls, 140, null, `探针：${probe.file}`, 'upper', 'count');
  add('三角面峰值', stage.triangles, 320000, null, `探针：${probe.file}`, 'upper', 'count');
  const vramEst = Math.round(Number(stage.textures || 0) * 2.5 + Number(stage.geometries || 0) * 0.35);
  add('显存占用（估算）', vramEst, 256, null, `textures=${stage.textures} geometries=${stage.geometries}（粗估 2.5MB/贴图 + 0.35MB/几何）`, 'upper', 'MB-est');
  if (probe.data.loadMs != null) add('加载耗时（navigate → ready）', probe.data.loadMs, 5000, null, `探针：${probe.file}`, 'upper', 'ms');
  else add('加载耗时（navigate → ready）', null, 5000, null, '探针报告缺 loadMs', 'pending', 'ms');
} else {
  add('draw calls 峰值', null, 140, null, `探针报告未生成（运行 node scripts/smoke-${slug}.mjs）`, 'pending', 'count');
  add('三角面峰值', null, 320000, null, '探针报告未生成', 'pending', 'count');
  add('显存占用（估算）', null, 256, null, '探针报告未生成', 'pending', 'MB-est');
  add('加载耗时（navigate → ready）', null, 5000, null, '探针报告未生成', 'pending', 'ms');
}

function pretty(c) {
  let a = 'n/a';
  let s = 'n/a';
  let h = 'n/a';
  if (c.actual !== null && c.actual !== undefined) {
    if (c.unit === 'bytes') a = fmtMB(c.actual);
    else if (c.unit === 'ms') a = `${Math.round(c.actual)} ms`;
    else if (c.unit === 'MB-est') a = `${c.actual} MB(est)`;
    else a = fmtNum(c.actual);
  }
  if (c.soft !== null && c.soft !== undefined) s = c.unit === 'bytes' ? fmtMB(c.soft) : c.unit === 'ms' ? `${c.soft} ms` : fmtNum(c.soft);
  if (c.hard !== null && c.hard !== undefined) h = c.unit === 'bytes' ? fmtMB(c.hard) : fmtNum(c.hard);
  return { name: c.name, status: c.status.toUpperCase(), actual: a, soft: s, hard: h, detail: c.detail };
}

for (const c of checks) {
  const p = pretty(c);
  console.log(`[budget] ${p.status.padEnd(7)} ${p.name}: ${p.actual} (soft ${p.soft}${c.hard !== null && c.hard !== undefined ? ` / hard ${p.hard}` : ''}) — ${p.detail}`);
}

const failed = checks.filter((c) => c.status === 'fail');
const warned = checks.filter((c) => c.status === 'warn');
const pending = checks.filter((c) => c.status === 'pending');
const out = {
  generatedAt: new Date().toISOString(),
  ok: failed.length === 0,
  softWarnings: warned.length,
  pending: pending.length,
  checks: checks.map((c) => ({ ...c, display: pretty(c) })),
  build: {
    entryJs: distEntryJs.map((f) => ({ file: f.rel, bytes: f.bytes, gzip: f.gzip })),
    lazyJs: distLazyJs.map((f) => ({ file: f.rel, bytes: f.bytes, gzip: f.gzip })),
    cssBytes: distCssBytes,
    cssGzip: distCssGzip,
    htmlBytes: distHtmlBytes,
    htmlGzip: distHtmlGzip,
    distTotalBytes: pwaSize,
    pwaZip: zipPath ? { file: relative(root, zipPath).replaceAll('\\', '/'), bytes: zipBytes } : null,
    singleHtml: singleHtmlPath ? { file: relative(root, singleHtmlPath).replaceAll('\\', '/'), bytes: singleHtmlBytes } : null,
  },
  probe: probe ? probe.file : null,
};
if (!noWrite) {
  writeFileSync(join(probesDir, `${stamp()}-${slug}-budget.json`), `${JSON.stringify(out, null, 2)}\n`, 'utf8');
}
console.log(`[budget] ${failed.length === 0 ? 'OK' : 'FAIL'} checks=${checks.length} warn=${warned.length} pending=${pending.length} probe=${probe ? probe.file : 'none'}`);
if (failed.length > 0) process.exitCode = 1;