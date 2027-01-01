#!/usr/bin/env node
// SpecForge 公开站点构建：把统一工作台 + 2D / 3D 运行时资源 + GameSpec + Asset Forge
// 组装成一个可直接静态托管的目录（dist-site/）。GitHub Pages / 任意对象存储 / CDN 均可直接部署。
//
//   node scripts/build-site.mjs                 # 重新构建工作台并组装 dist-site/
//   node scripts/build-site.mjs --skip-build    # 复用 apps/workbench/dist 直接组装
//   node scripts/build-site.mjs --out <dir>     # 自定义输出目录
//
// 目录映射（与 apps/workbench/vite.config.ts 的 /forge-assets/* 中间件逐条对齐）：
//   /                          → apps/workbench/dist（统一工作台 SPA）
//   /forge-assets/2d/runtimes  → engines/2d/apps/studio/public/runtimes（2D 运行时单文件）
//   /forge-assets/3d/games     → engines/3d/apps/studio/dist/games（20 款 3D 旗舰实时预览）
//   /forge-assets/3d/bundles   → engines/3d/apps/studio/dist/bundles（3D 导出内核 bundle）
//   /forge-assets/3d/legal     → engines/3d/apps/studio/dist/legal
//   /forge-assets/3d/shots     → engines/3d/apps/studio/dist/shots
//   /forge-assets/gamespec     → gamespec/（143 份游戏制作档案；Web 应用 AppSpec 由适配器内嵌生成，无需静态文件）
//   /forge-assets/assetforge   → assetforge/{catalog.json,ATTRIBUTION.md} + 素材文件（2D / 3D）
//   /play/                     → engines/2d/dist-pages/play（旧版 125 份在线试玩，保留直达入口）
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const args = process.argv.slice(2);
const hasFlag = (f) => args.includes(f);
const opt = (f, d) => {
  const i = args.indexOf(f);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const OUT = path.resolve(ROOT, opt('--out', 'dist-site'));
const DOMAIN = 'forge.specul.com';

function log(msg) {
  console.log(`[build-site] ${msg}`);
}
function fail(msg) {
  console.error(`[build-site] ERROR: ${msg}`);
  process.exit(1);
}
function copyDir(src, dest, label) {
  if (!fs.existsSync(src)) fail(`缺少目录 ${label}: ${path.relative(ROOT, src)}`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true, force: true });
  log(`copied ${label} → ${path.relative(OUT, dest)}/`);
}
function copyFile(src, dest, label) {
  if (!fs.existsSync(src)) fail(`缺少文件 ${label}: ${path.relative(ROOT, src)}`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  if (label) log(`copied ${label} → ${path.relative(OUT, dest)}`);
}
function walk(dir, base = dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, base, out);
    else out.push({ rel: path.relative(base, full).split(path.sep).join('/'), bytes: fs.statSync(full).size });
  }
  return out;
}
function assetPathFor(urlPath) {
  return path.join(OUT, ...urlPath.split('/').filter(Boolean));
}

// 1) 构建工作台
if (!hasFlag('--skip-build')) {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const res = spawnSync(npm, ['run', 'workbench:build'], { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
  if (res.status !== 0) fail('workbench:build 失败');
}
const WB = path.join(ROOT, 'apps', 'workbench', 'dist');
if (!fs.existsSync(path.join(WB, 'index.html'))) fail('apps/workbench/dist/index.html 不存在，先运行 npm run workbench:build');

// 2) 组装输出目录
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
copyDir(WB, OUT, 'workbench');

// 3) 2D 运行时 + 旧版试玩画廊（保留 /play/ 入口）
copyDir(path.join(ROOT, 'engines', '2d', 'apps', 'studio', 'public', 'runtimes'), path.join(OUT, 'forge-assets', '2d', 'runtimes'), '2D runtimes');
const legacyPlay = path.join(ROOT, 'engines', '2d', 'dist-pages', 'play');
if (fs.existsSync(path.join(legacyPlay, 'index.html'))) {
  copyDir(legacyPlay, path.join(OUT, 'play'), 'legacy 2D play gallery');
} else {
  log('skip legacy play gallery（engines/2d/dist-pages/play 未构建）');
}

// 4) 3D Studio 预构建产物（20 款旗舰 dist / bundles / legal / shots）
const STUDIO_DIST = path.join(ROOT, 'engines', '3d', 'apps', 'studio', 'dist');
copyDir(path.join(STUDIO_DIST, 'games'), path.join(OUT, 'forge-assets', '3d', 'games'), '3D games');
copyDir(path.join(STUDIO_DIST, 'bundles'), path.join(OUT, 'forge-assets', '3d', 'bundles'), '3D bundles');
copyDir(path.join(STUDIO_DIST, 'legal'), path.join(OUT, 'forge-assets', '3d', 'legal'), '3D legal');
copyDir(path.join(STUDIO_DIST, 'shots'), path.join(OUT, 'forge-assets', '3d', 'shots'), '3D shots');

// 5) GameSpec 制作档案
copyDir(path.join(ROOT, 'gamespec'), path.join(OUT, 'forge-assets', 'gamespec'), 'GameSpec');

// 6) Asset Forge 元数据 + 全库素材文件（2D library/2d → file/2d；3D apps/<app>/public → file/<app>）
fs.mkdirSync(path.join(OUT, 'forge-assets', 'assetforge'), { recursive: true });
copyFile(path.join(ROOT, 'assetforge', 'catalog.json'), path.join(OUT, 'forge-assets', 'assetforge', 'catalog.json'), 'assetforge catalog');
copyFile(path.join(ROOT, 'assetforge', 'ATTRIBUTION.md'), path.join(OUT, 'forge-assets', 'assetforge', 'ATTRIBUTION.md'), 'assetforge attribution');
copyDir(path.join(ROOT, 'library', '2d'), path.join(OUT, 'forge-assets', 'assetforge', 'file', '2d'), '2D asset library');
const APPS_3D = path.join(ROOT, 'engines', '3d', 'apps');
for (const ent of fs.readdirSync(APPS_3D, { withFileTypes: true })) {
  if (!ent.isDirectory() || ent.name === 'studio') continue;
  const pub = path.join(APPS_3D, ent.name, 'public');
  if (!fs.existsSync(pub)) continue;
  copyDir(pub, path.join(OUT, 'forge-assets', 'assetforge', 'file', ent.name), `3D assets ${ent.name}`);
}

// 7) 站点元文件
fs.writeFileSync(path.join(OUT, 'CNAME'), `${DOMAIN}\n`, 'utf8');
fs.writeFileSync(path.join(OUT, '.nojekyll'), '', 'utf8');
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: https://${DOMAIN}/sitemap.xml\n`, 'utf8');
fs.writeFileSync(
  path.join(OUT, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://${DOMAIN}/</loc><priority>1.0</priority></url>\n  <url><loc>https://${DOMAIN}/play/</loc><priority>0.6</priority></url>\n</urlset>\n`,
  'utf8',
);
// SPA：页面只用 hash / 查询串；404 也回首页壳，避免旧深链直接 404。
fs.copyFileSync(path.join(OUT, 'index.html'), path.join(OUT, '404.html'));

// 8) 逐项校验：目录契约、素材 URL、GameSpec、预览入口
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog', 'catalog.json'), 'utf8'));
const af = JSON.parse(fs.readFileSync(path.join(ROOT, 'assetforge', 'catalog.json'), 'utf8'));
const problems = [];
const check = (condition, msg) => {
  if (!condition) problems.push(msg);
};

check(fs.existsSync(path.join(OUT, 'index.html')), '缺 index.html');
for (const ent of catalog.entries) {
  if (ent.appKind === 'app') {
    // Web 应用模板是纯前端单文件/iframe，AppSpec 与预览均由工作台适配器内嵌提供，无静态 forge-assets 依赖。
    check(ent.engine === 'web', `应用条目应为 web 引擎: ${ent.id}`);
    check(Array.isArray(ent.capabilities), `Web 应用缺 capabilities 数组: ${ent.id}`);
    continue;
  }
  check(fs.existsSync(path.join(OUT, 'forge-assets', 'gamespec', ent.engine, `${ent.slug}.json`)), `缺 GameSpec: ${ent.engine}/${ent.slug}`);
  if (ent.engine === '2d') {
    check(fs.existsSync(path.join(OUT, 'forge-assets', '2d', 'runtimes', path.basename(ent.runtime || ''))), `缺 2D runtime: ${ent.runtime}`);
    for (const f of ['keyart.webp', 'keyart-sm.webp']) {
      check(fs.existsSync(path.join(OUT, 'forge-assets', 'assetforge', 'file', '2d', ent.slug, f)), `缺 2D keyart: ${ent.slug}/${f}`);
    }
  } else if (ent.engine === '3d') {
    check(fs.existsSync(path.join(OUT, 'forge-assets', '3d', 'games', ent.slug, 'index.html')), `缺 3D game: ${ent.slug}`);
    check(fs.existsSync(path.join(OUT, 'forge-assets', '3d', 'shots', `${ent.slug}.png`)), `缺 3D shot: ${ent.slug}`);
    check(fs.existsSync(path.join(OUT, 'forge-assets', '3d', 'bundles', ent.slug, 'manifest.json')), `缺 3D bundle: ${ent.slug}`);
  }
}
for (const a of af.assets) {
  check(fs.existsSync(assetPathFor(a.url)), `素材不可达: ${a.url}`);
  if (a.loop2d) check(fs.existsSync(assetPathFor(a.loop2d.url)), `2D 循环母带不可达: ${a.loop2d.url}`);
}
check(fs.existsSync(path.join(OUT, 'forge-assets', 'assetforge', 'catalog.json')), '缺 assetforge/catalog.json');
check(fs.existsSync(path.join(OUT, 'forge-assets', 'assetforge', 'ATTRIBUTION.md')), '缺 assetforge/ATTRIBUTION.md');
if (problems.length) {
  console.error(`[build-site] 校验失败 ${problems.length} 项，前 20 项：`);
  for (const p of problems.slice(0, 20)) console.error('  - ' + p);
  process.exit(1);
}

const files = walk(OUT);
const bytes = files.reduce((s, f) => s + f.bytes, 0);
const summary = {
  domain: DOMAIN,
  builtAt: new Date().toISOString(),
  files: files.length,
  bytes,
  mib: +(bytes / 1024 / 1024).toFixed(2),
  catalogTemplates: catalog.entries.length,
  catalogByKind: catalog.counts?.byKind ?? null,
  webApps: catalog.entries.filter((e) => e.appKind === 'app').length,
  assetforgeAssets: af.assets.length,
  legacyPlay: fs.existsSync(path.join(OUT, 'play', 'index.html')),
  checks: { templates: catalog.entries.length, assetUrls: af.assets.length, problems: 0 },
};
fs.writeFileSync(path.join(OUT, 'site-build.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');
log(`✓ ${files.length} files, ${summary.mib} MiB → ${OUT}`);
log(`  https://${DOMAIN}/  ·  https://${DOMAIN}/play/`);
