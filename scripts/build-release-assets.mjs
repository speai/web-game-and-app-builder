#!/usr/bin/env node
// 生成 GitHub Release 附件（两个独立发布包）：
//   release-out/specforge-assets-1.0.0.zip        素材库 1,455 件 + catalog + ATTRIBUTION + 解压说明（repo 相对路径）
//   release-out/specforge-site-runtime-1.0.0.zip  forge.specul.com 运行时（forge-assets/ + play/ + 站点元文件）
//   release-out/SHA256SUMS.txt
//
//   node scripts/build-release-assets.mjs [--out release-out]
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const args = process.argv.slice(2);
const opt = (f, d) => {
  const i = args.indexOf(f);
  return i >= 0 && args[i + 1] ? path.resolve(args[i + 1]) : d;
};
const OUT = opt('--out', path.join(ROOT, 'release-out'));
const DIST = path.join(ROOT, 'dist-site');
const VERSION = '1.0.0';
const AF = JSON.parse(fs.readFileSync(path.join(ROOT, 'assetforge', 'catalog.json'), 'utf8'));

function log(m) { console.log(`[release-assets] ${m}`); }
function ensureEmpty(dir) { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); }
function copy(src, dest) {
  if (!fs.existsSync(src)) throw new Error(`missing ${path.relative(ROOT, src)}`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}
function copyDir(src, dest) {
  if (!fs.existsSync(src)) throw new Error(`missing ${path.relative(ROOT, src)}`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true, force: true });
}
function walk(dir, base = dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, base, out);
    else out.push({ rel: path.relative(base, full).split(path.sep).join('/'), bytes: fs.statSync(full).size });
  }
  return out;
}
function zipDir(stage, zipFile) {
  fs.rmSync(zipFile, { force: true });
  const seven = 'C:\\Program Files\\7-Zip\\7z.exe';
  let r;
  if (process.platform === 'win32' && fs.existsSync(seven)) {
    // -mx=1：媒体文件本身已压缩，快速打包；-tzip 保持 GitHub Release 直接下载
    r = spawnSync(seven, ['a', '-tzip', '-mx=1', '-bso0', '-bsp0', zipFile, '.'], { cwd: stage, encoding: 'utf8' });
  } else {
    r = spawnSync('zip', ['-r', '-1', '-q', zipFile, '.'], { cwd: stage, encoding: 'utf8' });
  }
  if (r.status !== 0) throw new Error(`zip failed: ${r.stderr || r.stdout}`);
}
function sha256(file) {
  const h = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.allocUnsafe(8 * 1024 * 1024);
  let n;
  while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n));
  fs.closeSync(fd);
  return h.digest('hex');
}

fs.mkdirSync(OUT, { recursive: true });

// ---------- 1) 素材库 zip（按 catalog file 的真实相对路径，解压到仓库根即可恢复） ----------
const stageAssets = path.join(OUT, 'stage-assets');
ensureEmpty(stageAssets);
copy(path.join(ROOT, 'assetforge', 'catalog.json'), path.join(stageAssets, 'assetforge', 'catalog.json'));
copy(path.join(ROOT, 'assetforge', 'ATTRIBUTION.md'), path.join(stageAssets, 'assetforge', 'ATTRIBUTION.md'));
let assetFiles = 0;
let assetBytes = 0;
const copied = new Set();
function take(rel) {
  const norm = rel.replace(/\\/g, '/');
  if (copied.has(norm)) return;
  const src = path.join(ROOT, ...norm.split('/'));
  const dest = path.join(stageAssets, ...norm.split('/'));
  copy(src, dest);
  copied.add(norm);
  assetFiles++;
  assetBytes += fs.statSync(src).size;
}
for (const a of AF.assets) {
  take(a.file);
  if (a.loop2d) take(a.loop2d.file);
}
// 2D 轻量档 256 主视觉（不在 catalog 条目里但运行时/导出会按 URL 读取）
for (const ent of fs.readdirSync(path.join(ROOT, 'library', '2d'), { withFileTypes: true })) {
  if (!ent.isDirectory()) continue;
  const sm = path.join('library', '2d', ent.name, 'keyart-sm.webp');
  if (fs.existsSync(path.join(ROOT, sm))) take(sm);
}
for (const f of ['briefs.json', 'bgm-loop-manifest.json', 'bgm-map.json', 'derivatives.json', 'ledger.csv', 'ledger-textures.csv']) {
  const rel = path.join('library', '2d', f);
  if (fs.existsSync(path.join(ROOT, rel))) take(rel);
}
const README_ASSETS = `SpecForge Asset Library ${VERSION}
==================================
1,455 件独立素材（3D 1,243 + 2D 212）· CC BY 4.0 949 件 / CC0 506 件

目录与仓库相对路径一致，解压（覆盖）到 web-game-and-app-builder 仓库根目录即可恢复：
  assetforge/catalog.json      素材总目录（逐件 URL、许可、上游模型、署名）
  assetforge/ATTRIBUTION.md    全库逐条署名清单
  library/2d/...               2D 主视觉 / 底纹 / 2D 无缝循环 BGM 母带
  engines/3d/apps/<app>/public/...  3D 模型 / 纹理 / 图标 / 启动屏 / BGM / 过场视频

在线浏览与单件下载：https://forge.specul.com/  （工作台 → 素材工坊）
许可：
  - AI 生成与 Blender 原创建模：CC BY 4.0（署名 "SpecForge Contributors"，注明是否改动）
  - 纯程序化原创：CC0 1.0
  - 上游模型（Z-Image / ACE-Step / Wan2.2 等）均为 Apache-2.0 或零附加条件许可，逐条列出见 ATTRIBUTION.md
  - 完整逐件署名文本随目录提供；再分发请保留 ATTRIBUTION.md 与各游戏/素材内署名
生成时间：${new Date().toISOString()}
`;
fs.writeFileSync(path.join(stageAssets, 'README-ASSETS.txt'), README_ASSETS, 'utf8');
const zipAssets = path.join(OUT, `specforge-assets-${VERSION}.zip`);
log(`staging assets: ${assetFiles} files, ${(assetBytes / 1024 / 1024).toFixed(2)} MiB`);
zipDir(stageAssets, zipAssets);
log(`zip assets → ${path.basename(zipAssets)} ${(fs.statSync(zipAssets).size / 1024 / 1024).toFixed(2)} MiB`);

// ---------- 2) 站点运行时 zip（不含工作台壳，CI 构建工作台后叠加） ----------
if (!fs.existsSync(path.join(DIST, 'forge-assets'))) throw new Error('dist-site 不存在，先运行 node scripts/build-site.mjs');
const stageRuntime = path.join(OUT, 'stage-runtime');
ensureEmpty(stageRuntime);
copyDir(path.join(DIST, 'forge-assets'), path.join(stageRuntime, 'forge-assets'));
if (fs.existsSync(path.join(DIST, 'play'))) copyDir(path.join(DIST, 'play'), path.join(stageRuntime, 'play'));
for (const f of ['CNAME', '.nojekyll', 'robots.txt', 'sitemap.xml']) {
  if (fs.existsSync(path.join(DIST, f))) copy(path.join(DIST, f), path.join(stageRuntime, f));
}
const runtimeFiles = walk(stageRuntime);
const runtimeBytes = runtimeFiles.reduce((s, f) => s + f.bytes, 0);
const zipRuntime = path.join(OUT, `specforge-site-runtime-${VERSION}.zip`);
log(`staging site runtime: ${runtimeFiles.length} files, ${(runtimeBytes / 1024 / 1024).toFixed(2)} MiB`);
zipDir(stageRuntime, zipRuntime);
log(`zip runtime → ${path.basename(zipRuntime)} ${(fs.statSync(zipRuntime).size / 1024 / 1024).toFixed(2)} MiB`);

// ---------- 3) 校验文件 ----------
const sums = [];
for (const z of [zipAssets, zipRuntime]) sums.push(`${sha256(z)}  ${path.basename(z)}`);
fs.writeFileSync(path.join(OUT, 'SHA256SUMS.txt'), sums.join('\n') + '\n', 'utf8');
log('SHA256SUMS.txt:\n' + sums.join('\n'));

// 清理 staging，保留 zip 与校验
fs.rmSync(stageAssets, { recursive: true, force: true });
fs.rmSync(stageRuntime, { recursive: true, force: true });
log('done');
