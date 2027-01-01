#!/usr/bin/env node
// 为 Studio 浏览器端导出准备「单入口」构建产物：.studio-bundles/<slug>/{app.js, app.css, manifest.json}
// 使用 Vite 程序化构建（inlineDynamicImports），不拷贝 public；与 scripts/single-file.mjs 同一口径。
// 用法：node scripts/studio-bundles.mjs [--only=<slug>]

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { FLAGSHIPS, REPO_ROOT, abs, flagshipPaths } from './flagship-registry.mjs';

const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const targets = only ? FLAGSHIPS.filter((f) => f.slug === only) : FLAGSHIPS;
if (targets.length === 0) {
  console.error(`[studio:bundles] 未知模板：${only}`);
  process.exit(2);
}

const rootPkg = JSON.parse(readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
const version = rootPkg.version ?? '0.0.0';

function walk(dir, base = dir, out = []) {
  for (const ent of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, base, out);
    else if (ent.isFile()) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

function escapeCheck(js) {
  const htmlOpen = (js.match(/<!--/g) ?? []).length;
  if (htmlOpen > 0) throw new Error(`入口 JS 含 ${htmlOpen} 处 "<!--"，无法安全内联`);
  return (js.match(/<\/script/gi) ?? []).length;
}

async function buildBundle(entry) {
  const p = flagshipPaths(entry);
  if (!existsSync(path.join(p.distDir, 'index.html'))) {
    throw new Error(`[studio:bundles] 缺少 ${entry.distDir}/index.html —— 先运行 npm run build:${entry.slug}`);
  }
  const { build } = await import('vite');
  const tmpDir = path.join(p.appDir, '.studio-tmp');
  rmSync(tmpDir, { recursive: true, force: true });
  const t0 = Date.now();
  try {
    await build({
      root: p.appDir,
      configFile: false,
      base: './',
      publicDir: false,
      logLevel: 'warn',
      build: {
        outDir: tmpDir,
        emptyOutDir: true,
        target: 'es2022',
        sourcemap: false,
        cssCodeSplit: false,
        assetsInlineLimit: 0,
        modulePreload: false,
        chunkSizeWarningLimit: 4000,
        rollupOptions: {
          output: {
            inlineDynamicImports: true,
            entryFileNames: 'app.js',
            assetFileNames: (info) => {
              const name = info.name ?? info.names?.[0] ?? '';
              return name.endsWith('.css') ? 'app.css' : 'assets/[name]-[hash][extname]';
            },
          },
        },
      },
    });
    const html = readFileSync(path.join(tmpDir, 'index.html'), 'utf8');
    const scriptMatch = html.match(/<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"[^>]*><\/script>/);
    const cssMatch = html.match(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/);
    if (!scriptMatch) throw new Error('内联构建缺少入口 module 脚本');
    const jsRel = scriptMatch[1].replace(/^\.\//, '');
    const jsPath = path.join(tmpDir, jsRel);
    const jsRaw = readFileSync(jsPath, 'utf8');
    const escapedScriptClose = escapeCheck(jsRaw);
    let cssRaw = '';
    if (cssMatch) cssRaw = readFileSync(path.join(tmpDir, cssMatch[1].replace(/^\.\//, '')), 'utf8');
    // 入口 JS 之外不应再有带 hash 的 app chunk（three 已随 inlineDynamicImports 并入）
    const extraJs = walk(path.join(tmpDir, 'assets')).filter((f) => f.endsWith('.js') && !/basis_transcoder/.test(f));
    if (extraJs.length > 0) throw new Error(`inlineDynamicImports 后仍有额外 JS chunk：${extraJs.join(', ')}`);
    mkdirSync(p.bundleDir, { recursive: true });
    writeFileSync(path.join(p.bundleDir, 'app.js'), jsRaw, 'utf8');
    writeFileSync(path.join(p.bundleDir, 'app.css'), cssRaw, 'utf8');
    const distFiles = walk(p.distDir).map((rel) => {
      const full = path.join(p.distDir, rel);
      return { path: rel, bytes: statSync(full).size };
    });
    const manifest = {
      slug: entry.slug,
      version,
      builtAt: new Date().toISOString(),
      appJs: { bytes: Buffer.byteLength(jsRaw, 'utf8'), sha256: createHash('sha256').update(jsRaw).digest('hex').slice(0, 16), escapedScriptClose },
      appCss: { bytes: Buffer.byteLength(cssRaw, 'utf8'), sha256: createHash('sha256').update(cssRaw).digest('hex').slice(0, 16) },
      distFiles,
      distBytes: distFiles.reduce((n, f) => n + f.bytes, 0),
      buildMs: Date.now() - t0,
    };
    writeFileSync(path.join(p.bundleDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    console.log(
      `[studio:bundles] ${entry.slug}: app.js ${(manifest.appJs.bytes / 1024).toFixed(0)}KB + app.css ${(manifest.appCss.bytes / 1024).toFixed(0)}KB · dist ${distFiles.length} 文件 / ${(manifest.distBytes / 1024 / 1024).toFixed(2)}MB · ${manifest.buildMs}ms`,
    );
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

for (const entry of targets) await buildBundle(entry);
console.log(`[studio:bundles] 完成 ${targets.length} 款（${targets.map((t) => t.slug).join(', ')}）→ ${path.relative(REPO_ROOT, abs('.studio-bundles'))}/`);