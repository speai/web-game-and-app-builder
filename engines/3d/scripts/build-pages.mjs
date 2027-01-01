#!/usr/bin/env node
// 0.8.0 静态发布构建（npm run build:pages）：产出 dist-pages/ = Studio 完整站点 + 试玩画廊。
// - 复制 apps/studio/dist（已含 games/<slug>/、shots/、bundles/、legal/）
// - 追加 dist-pages/play/index.html 试玩画廊（四款旗舰直链 games/<slug>/index.html）与 .nojekyll
// - 写 dist-pages/studio-pages.json（版本 / 文件数 / 各目录体积 / 总字节）
// dist-pages/ 已在 .gitignore，仅本地构建或 GitHub Pages 部署使用。

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { FLAGSHIPS, FLAGSHIP_SLUGS, REPO_ROOT, abs } from './flagship-registry.mjs';

const DIST = abs('apps/studio/dist');
const OUT = abs('dist-pages');

if (!existsSync(path.join(DIST, 'index.html')) || !existsSync(path.join(DIST, 'studio-build.json'))) {
  console.error('[build:pages] 缺少 apps/studio/dist —— 先运行 npm run build');
  process.exit(1);
}
const buildInfo = JSON.parse(readFileSync(path.join(DIST, 'studio-build.json'), 'utf8'));
for (const slug of FLAGSHIP_SLUGS) {
  for (const rel of [`games/${slug}/index.html`, `shots/${slug}.png`, `bundles/${slug}/app.js`]) {
    if (!existsSync(path.join(DIST, rel))) {
      console.error(`[build:pages] Studio dist 缺少 ${rel} —— 先运行 npm run build`);
      process.exit(1);
    }
  }
}

const pkg = JSON.parse(readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync(DIST, OUT, { recursive: true });

function walk(dir, out = []) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, out);
    else if (ent.isFile()) out.push(full);
  }
  return out;
}
const dirBytes = (rel) => walk(path.join(OUT, rel)).reduce((n, f) => n + statSync(f).size, 0);

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cards = FLAGSHIPS.map((f) => `        <a class="card" href="../games/${f.slug}/index.html" target="_blank" rel="noopener">
          <img src="../shots/${f.slug}.png" alt="${esc(f.name)} 实机截图" loading="lazy" />
          <div class="card__body">
            <span class="card__no">旗舰 0${f.order}</span>
            <h2>${esc(f.name)} <small>${esc(f.nameEn)}</small></h2>
            <p>独立内核 · 全屏 App 手感 · PWA 可安装</p>
            <span class="card__go">直接试玩 →</span>
          </div>
        </a>`).join('\n');

const gallery = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="theme-color" content="#080a0f" />
  <meta name="generator" content="3d-game-generator ${esc(pkg.version)} · build:pages" />
  <title>3D 游戏工坊 · 试玩画廊</title>
  <style>
    :root { color-scheme: dark; --bg:#080a0f; --panel:#11151e; --line:rgba(255,255,255,.08); --ink:#f2f5fb; --muted:#9aa4b8; --accent:#5fe3ff; --accent2:#ffb347; }
    * { box-sizing: border-box; }
    html, body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.6 "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif; }
    body { background: radial-gradient(1100px 520px at 12% -8%, rgba(95,227,255,.14), transparent 62%), radial-gradient(900px 480px at 88% 0%, rgba(255,179,71,.10), transparent 58%), var(--bg); min-height: 100vh; }
    .wrap { width: min(1180px, 100% - 36px); margin: 0 auto; padding: 28px 0 56px; }
    .top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; margin-bottom: 24px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .logo { width: 38px; height: 38px; border-radius: 11px; display: grid; place-items: center; font-weight: 800; color: #04121a; background: linear-gradient(135deg, var(--accent), #8af2ff 55%, var(--accent2)); box-shadow: 0 0 26px rgba(95,227,255,.35); }
    h1 { font-size: clamp(22px, 3vw, 30px); margin: 0; letter-spacing: -.02em; }
    .sub { margin: 2px 0 0; color: var(--muted); font-size: 13px; }
    .btn { display: inline-flex; align-items: center; gap: 8px; padding: 10px 16px; border-radius: 999px; color: #04121a; background: linear-gradient(135deg, var(--accent), var(--accent2)); font-weight: 700; text-decoration: none; box-shadow: 0 8px 24px rgba(95,227,255,.18); }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }
    .card { display: flex; flex-direction: column; background: linear-gradient(180deg, rgba(22,27,40,.92), rgba(13,17,26,.96)); border: 1px solid var(--line); border-radius: 18px; overflow: hidden; text-decoration: none; color: inherit; transition: transform .18s ease, border-color .18s ease, box-shadow .18s ease; }
    .card:hover, .card:focus-visible { transform: translateY(-3px); border-color: rgba(95,227,255,.45); box-shadow: 0 18px 44px rgba(0,0,0,.45); outline: none; }
    .card img { display: block; width: 100%; aspect-ratio: 4 / 3.2; object-fit: cover; object-position: 50% 34%; background: #070a10; }
    .card__body { padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 4px; }
    .card__no { color: var(--accent); font-size: 11px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
    .card h2 { margin: 0; font-size: 18px; }
    .card h2 small { color: var(--muted); font-weight: 500; font-size: 12px; margin-left: 4px; }
    .card p { margin: 0; color: var(--muted); font-size: 13px; }
    .card__go { margin-top: 8px; color: var(--accent); font-weight: 600; font-size: 13px; }
    .foot { margin-top: 28px; color: var(--muted); font-size: 12px; display: flex; flex-wrap: wrap; gap: 8px 18px; justify-content: space-between; }
    .foot a { color: var(--accent); text-decoration: none; }
  </style>
</head>
<body>
  <main class="wrap">
    <header class="top">
      <div class="brand">
        <div class="logo">3D</div>
        <div>
          <h1>3D 游戏工坊 · 试玩画廊</h1>
          <p class="sub">四款 F1 旗舰模板 · 独立真实构建产物 · 旗舰画质 · 全屏 App 手感</p>
        </div>
      </div>
      <a class="btn" href="../index.html">打开生成器 Studio →</a>
    </header>
    <section class="grid" aria-label="旗舰模板列表">
${cards}
    </section>
    <footer class="foot">
      <span>3d-game-generator v${esc(pkg.version)} · Studio ${esc(buildInfo.generatedAt?.slice(0, 10) ?? '')}</span>
      <span>试玩页运行的是各旗舰完整 PWA 构建产物；返回 <a href="../index.html">Studio</a> 可改品牌、皮肤、玩法参数并导出。</span>
    </footer>
  </main>
</body>
</html>
`;

mkdirSync(path.join(OUT, 'play'), { recursive: true });
writeFileSync(path.join(OUT, 'play', 'index.html'), gallery, 'utf8');
writeFileSync(path.join(OUT, '.nojekyll'), '', 'utf8');
// 根路径入口同时保留 Studio；404 回退到 Studio 首页（GitHub Pages 子路径部署友好）
writeFileSync(path.join(OUT, '404.html'), readFileSync(path.join(OUT, 'index.html'), 'utf8'), 'utf8');

const files = walk(OUT);
const bytes = files.reduce((n, f) => n + statSync(f).size, 0);
const manifest = {
  generatedAt: new Date().toISOString(),
  version: pkg.version,
  studioGeneratedAt: buildInfo.generatedAt,
  files: files.length,
  bytes,
  dirs: {
    studio: dirBytes('assets'),
    games: dirBytes('games'),
    shots: dirBytes('shots'),
    bundles: dirBytes('bundles'),
    legal: dirBytes('legal'),
    play: dirBytes('play'),
  },
  entry: 'index.html',
  gallery: 'play/index.html',
  games: FLAGSHIP_SLUGS,
};
writeFileSync(path.join(OUT, 'studio-pages.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(`[build:pages] dist-pages/ ${files.length + 1} 文件 / ${(bytes / 1024 / 1024).toFixed(2)}MB（Studio + 试玩画廊 play/index.html）`);