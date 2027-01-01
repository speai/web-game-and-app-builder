#!/usr/bin/env node
// 0.8.0 Studio 体积 / 产物预算门禁（npm run budget:studio）
// 校验：
//   1. apps/studio/dist 完整（index.html / assets / games×4 / shots×4 / bundles×4 / legal / studio-build.json）
//   2. 生成器首包预算：HTML ≤ 12KB、JS gzip ≤ 64KB、CSS gzip ≤ 16KB
//      （1.2.0 第六轮起 50→64KB：新增片尾 / 开局转场 / 主题底纹 / 3D 摆件 4 个图片化素材槽面板与 8 按钮吸顶快捷导航，入口 JS 实测 53.8KB gzip；library-media 索引同步去掉账本长 note 瘦身至 46KB，导出内核仍走懒加载子 chunk）
//   3. 每款旗舰：dist ≤ 19MB、bundle app.js ≤ 1.3MB、app.css ≤ 64KB；bundle 的 sha256/字节数与副本一致
//      （0.15.0 起 dist 上限 8→9MB；0.16.0 起 9→10MB：全老旗舰 1024² PBR 贴图 + 派生法线后 diorama 9.80MB / sokoban3d 9.54MB；
//       0.17.0 起 10→11.5MB：画质 2.0 给 diorama 新增 1024² 无缝云海背景、hop-platform 新增 1024² 云海层，画质优先不压缩资产；
//       0.21.0 起 11.5→17MB：pool3d 三主题完整球房 GLB（6.97MB）+ 15 张 1024² 主题 PBR/法线 + 16 张球贴图 + 3 首 BGM，dist 16.29MB，画质优先不压缩资产；
//       1.1.0 起 17→19MB：全站 BGM 升级为本地 ACE-Step 1.5 XL Turbo（MIT）AI 生成母带 160kbps 48kHz，pool3d dist 18.69MB，音质优先不压缩音频；
//       1.2.0-β/rc 起 1.2→1.3MB：单入口内联 three 后，idle-mine3d / hidden3d / rogue3d 接入自选配乐运行时为 1.24–1.27MB，不拆 three、不压缩画质）
//   4. 截图：4 张实机截图均存在且 ≤ 2.5MB
//   5. 导出预算（读取最新一份 *-studio-e2e.json）：e2e 全过；四旗舰 PWA zip ≤ 13/16MB、单文件 HTML ≤ 15/20MB，
//      tier 不得为 fail；另核对静态站点包与配置 JSON 已产出。
// 报告写入 docs/probes/<date>-studio-budget.json；任一项失败退出码 1。
// 用法：node scripts/studio-budget.mjs [--no-write]

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { FLAGSHIPS, FLAGSHIP_SLUGS, REPO_ROOT, abs } from './flagship-registry.mjs';

const MB = 1024 * 1024;
const KB = 1024;
const DIST = abs('apps/studio/dist');
const PROBES = abs('docs/probes');
const noWrite = process.argv.includes('--no-write');

// 与 packages/studio-core/src/export.ts EXPORT_LIMITS 保持一致（此处不 import TS 源码，避免依赖构建顺序）
const LIMITS = {
  studioHtmlBytes: 12 * KB,
  studioJsGzipBytes: 64 * KB,
  studioCssGzipBytes: 16 * KB,
  gameDistBytes: 19 * MB,
  bundleJsBytes: 1.3 * MB,
  bundleCssBytes: 64 * KB,
  shotBytes: 2.5 * MB,
  singleSoftBytes: 15 * MB,
  singleHardBytes: 20 * MB,
  zipSoftBytes: 13 * MB,
  zipHardBytes: 16 * MB,
};

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function walk(dir, base = dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, base, out);
    else if (ent.isFile()) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

const checks = [];
const add = (name, ok, detail = '') => {
  checks.push({ name, ok: !!ok, detail: String(detail) });
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const mb = (n) => `${(n / MB).toFixed(2)}MB`;
const sha = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 16);

const report = { generatedAt: new Date().toISOString(), limits: LIMITS, checks, dist: {}, games: {}, exports: null };

console.log('[budget:studio] Studio 产物与导出预算门禁');

// 1. 产物完整性
const required = [
  'index.html', 'studio-build.json', 'legal/LICENSE', 'legal/THIRD_PARTY_NOTICES.md',
  ...FLAGSHIP_SLUGS.flatMap((s) => [
    `games/${s}/index.html`, `games/${s}/game-config.js`, `games/${s}/manifest.webmanifest`, `games/${s}/sw.js`,
    `games/${s}/assets/video/intro.mp4`,
    `games/${s}/assets/video/intro-master.mp4`,
    `games/${s}/assets/video/outro.mp4`,
    `games/${s}/assets/video/transition.mp4`,
    `shots/${s}.png`, `bundles/${s}/app.js`, `bundles/${s}/app.css`, `bundles/${s}/manifest.json`,
  ]),
];
const missing = required.filter((rel) => !existsSync(path.join(DIST, rel)));
add('Studio dist 完整（壳 + 20 游戏 + 20×4 素材库过场视频 + 20 截图 + 20 bundle + legal + build manifest）', missing.length === 0, missing.length ? `缺失：${missing.slice(0, 4).join(', ')}` : `${required.length} 项`);

// 2. 生成器首包
const htmlPath = path.join(DIST, 'index.html');
const html = existsSync(htmlPath) ? readFileSync(htmlPath) : Buffer.alloc(0);
const jsRel = /<script[^>]+src="\.\/(assets\/[^"]+\.js)"/.exec(html.toString('utf8'))?.[1];
const cssRel = /<link[^>]+href="\.\/(assets\/[^"]+\.css)"/.exec(html.toString('utf8'))?.[1];
const js = jsRel && existsSync(path.join(DIST, jsRel)) ? readFileSync(path.join(DIST, jsRel)) : Buffer.alloc(0);
const css = cssRel && existsSync(path.join(DIST, cssRel)) ? readFileSync(path.join(DIST, cssRel)) : Buffer.alloc(0);
const htmlBytes = html.length;
const jsGzip = gzipSync(js).length;
const cssGzip = gzipSync(css).length;
report.dist = { htmlBytes, js: jsRel, jsBytes: js.length, jsGzipBytes: jsGzip, css: cssRel, cssBytes: css.length, cssGzipBytes: cssGzip };
add('Studio 首屏 HTML ≤ 12KB', htmlBytes > 0 && htmlBytes <= LIMITS.studioHtmlBytes, `${(htmlBytes / KB).toFixed(1)}KB / 12KB`);
add('Studio 入口 JS gzip ≤ 64KB', js.length > 0 && jsGzip <= LIMITS.studioJsGzipBytes, `${(jsGzip / KB).toFixed(1)}KB gzip（原 ${(js.length / KB).toFixed(1)}KB）`);
add('Studio 样式 gzip ≤ 16KB', css.length > 0 && cssGzip <= LIMITS.studioCssGzipBytes, `${(cssGzip / KB).toFixed(1)}KB gzip（原 ${(css.length / KB).toFixed(1)}KB）`);

// 3. 每款旗舰：dist / bundle / 截图
for (const entry of FLAGSHIPS) {
  const slug = entry.slug;
  const distDir = path.join(DIST, 'games', slug);
  const allDistFiles = walk(distDir);
  // 素材库过场视频（apps/<slug>/public/assets/video/{intro,intro-master,outro,transition}.mp4）是素材库资产、
  // 不是模板默认运行时负载：模板 dist 本身不含它们（见各 app vite.config.ts 的 g3d-exclude-library-video）；
  // Studio 分发目录单独拷入供素材库面板加载，单独计量预算。
  const VIDEO_SLOTS = [
    ['intro', 'intro.mp4', 2.5 * MB],
    ['introMaster', 'intro-master.mp4', 4.0 * MB],
    ['outro', 'outro.mp4', 2.5 * MB],
    ['transition', 'transition.mp4', 2.5 * MB],
  ];
  const videoDistRels = new Set(VIDEO_SLOTS.map(([, name]) => `assets/video/${name}`));
  const distFiles = allDistFiles.filter((rel) => !videoDistRels.has(rel));
  const distBytes = distFiles.reduce((n, rel) => n + statSync(path.join(distDir, rel)).size, 0);
  const introBytes = existsSync(path.join(distDir, 'assets', 'video', 'intro.mp4')) ? statSync(path.join(distDir, 'assets', 'video', 'intro.mp4')).size : 0;
  const appDistVideo = VIDEO_SLOTS.map(([, name]) => existsSync(path.join(REPO_ROOT, 'apps', slug, 'dist', 'assets', 'video', name)));
  const bundleDir = path.join(DIST, 'bundles', slug);
  const appJs = existsSync(path.join(bundleDir, 'app.js')) ? readFileSync(path.join(bundleDir, 'app.js')) : Buffer.alloc(0);
  const appCss = existsSync(path.join(bundleDir, 'app.css')) ? readFileSync(path.join(bundleDir, 'app.css')) : Buffer.alloc(0);
  let manifest = null;
  try {
    manifest = JSON.parse(readFileSync(path.join(bundleDir, 'manifest.json'), 'utf8'));
  } catch { /* ignore */ }
  const shotPath = path.join(DIST, 'shots', `${slug}.png`);
  const shotBytes = existsSync(shotPath) ? statSync(shotPath).size : 0;
  const videoStats = {};
  for (const [key, name, cap] of VIDEO_SLOTS) {
    const p = path.join(distDir, 'assets', 'video', name);
    const bytes = existsSync(p) ? statSync(p).size : 0;
    videoStats[key] = bytes;
    add(`[${slug}] 素材库过场视频 ${name} 0 < bytes ≤ ${(cap / MB).toFixed(1)}MB、Studio 分发目录在盘，且模板默认 dist 不含它`, bytes > 0 && bytes <= cap && existsSync(path.join(REPO_ROOT, 'apps', slug, 'dist')) && !VIDEO_SLOTS.some(([, n]) => existsSync(path.join(REPO_ROOT, 'apps', slug, 'dist', 'assets', 'video', n))), `${mb(bytes)} · app dist hasVideo=${VIDEO_SLOTS.some(([, n]) => existsSync(path.join(REPO_ROOT, 'apps', slug, 'dist', 'assets', 'video', n)))}`);
  }
  report.games[slug] = { distFiles: distFiles.length, distBytes, introBytes, videos: videoStats, appDistHasVideo: appDistVideo.some(Boolean), appJsBytes: appJs.length, appCssBytes: appCss.length, shotBytes };
  add(`[${slug}] 完整 dist ≤ 19MB（${distFiles.length} 文件，不含素材库过场视频）`, distFiles.length > 0 && distBytes <= LIMITS.gameDistBytes, `${mb(distBytes)} / 19MB`);
  add(`[${slug}] 单入口 bundle app.js ≤ 1.3MB 且与 manifest 的字节/哈希一致`, appJs.length > 0 && appJs.length <= LIMITS.bundleJsBytes && manifest?.appJs?.bytes === appJs.length && manifest?.appJs?.sha256 === sha(appJs), `${(appJs.length / KB).toFixed(1)}KB sha=${sha(appJs)}`);
  add(`[${slug}] bundle app.css ≤ 64KB 且与 manifest 一致`, appCss.length <= LIMITS.bundleCssBytes && manifest?.appCss?.bytes === appCss.length && manifest?.appCss?.sha256 === sha(appCss), `${(appCss.length / KB).toFixed(1)}KB`);
  add(`[${slug}] 实机截图存在且 ≤ 2.5MB`, shotBytes > 0 && shotBytes <= LIMITS.shotBytes, mb(shotBytes));
}

// 4. 导出预算（最新 e2e 报告）
const e2eFiles = existsSync(PROBES)
  ? readdirSync(PROBES).filter((f) => /-studio-e2e\.json$/.test(f)).sort()
  : [];
const e2ePath = e2eFiles.length ? path.join(PROBES, e2eFiles[e2eFiles.length - 1]) : null;
if (!e2ePath) {
  add('找到 Studio e2e 报告（npm run e2e:studio）', false, 'docs/probes 下无 *-studio-e2e.json');
} else {
  const e2e = JSON.parse(readFileSync(e2ePath, 'utf8'));
  const summary = e2e.summary ?? {};
  const exp = e2e.exportsSummary ?? {};
  report.exports = { source: path.basename(e2ePath), e2eSummary: summary, entries: exp };
  add('e2e 报告全绿', summary.ok === true && summary.failed?.length === 0 && summary.total >= 85, `${summary.passed}/${summary.total} ok=${summary.ok}`);
  const checked = [];
  for (const slug of FLAGSHIP_SLUGS) {
    for (const kind of ['pwa', 'single']) {
      const e = exp[`${kind}:${slug}`];
      if (!e) {
        checked.push({ name: `${slug} ${kind} 缺失`, ok: false, detail: '未记录' });
        continue;
      }
      const soft = kind === 'pwa' ? LIMITS.zipSoftBytes : LIMITS.singleSoftBytes;
      const hard = kind === 'pwa' ? LIMITS.zipHardBytes : LIMITS.singleHardBytes;
      const ok = typeof e.bytes === 'number' && e.bytes <= soft && e.tier !== 'fail';
      checked.push({ name: `${slug} ${kind}`, ok, bytes: e.bytes, tier: e.tier, soft, hard });
      add(`[${slug}] ${kind === 'pwa' ? 'PWA 套件 zip' : '单文件 HTML'} ≤ 软限（tier ≠ fail）`, ok, `${mb(e.bytes ?? 0)} / 软限 ${mb(soft)} · tier=${e.tier}`);
    }
  }
  const stat = exp['static:whack3d'];
  add('[whack3d] 静态站点包 zip ≤ 软限且关闭 SW', !!stat && typeof stat.bytes === 'number' && stat.bytes <= LIMITS.zipSoftBytes && stat.tier !== 'fail', stat ? `${mb(stat.bytes)} / 软限 ${mb(LIMITS.zipSoftBytes)} · tier=${stat.tier}` : '未记录');
  add('配置 JSON 导出已产出且非空', typeof exp.json?.bytes === 'number' && exp.json.bytes > 0, `${exp.json?.bytes ?? 0}B`);
  report.exports.checked = checked;
}

const ok = checks.every((c) => c.ok);
report.summary = { ok, total: checks.length, passed: checks.filter((c) => c.ok).length, failed: checks.filter((c) => !c.ok).map((c) => c.name) };
if (!noWrite) {
  mkdirSync(PROBES, { recursive: true });
  const out = path.join(PROBES, `${today()}-studio-budget.json`);
  writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`[budget:studio] 报告：${path.relative(REPO_ROOT, out)}`);
}
console.log(`[budget:studio] ${ok ? 'PASS' : 'FAIL'} ${report.summary.passed}/${report.summary.total}`);
if (!ok) {
  console.error('失败项：');
  for (const c of checks.filter((x) => !x.ok)) console.error(`  ✗ ${c.name} — ${c.detail}`);
  process.exit(1);
}