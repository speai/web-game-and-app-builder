#!/usr/bin/env node
// 单文件 HTML 导出（npm run single-file -- <slug>，默认 lane-runner）
// 依据 docs/02-旗舰质量契约.md §3.2：单文件 HTML ≤ 15 MB 目标 / ≤ 20 MB 硬上限；超过硬上限禁止导出，改导出 PWA 套件。
// 做法：
//   1) 用 Vite 程序化构建到临时目录（inlineDynamicImports → 单个入口 JS + 单个 CSS，不拷贝 public）；
//   2) 把 CSS / 入口 JS 内联进 index.html；把 public 下的模型 / 音频 / 图标 / 贴图 / 启动屏按 base64 内联；
//   3) 在 <head> 注入一段经典脚本 shim：接管 window.fetch，把 ./assets/** 请求从内存 base64 还原成 Response，
//      把 ./manifest.webmanifest 用内联 JSON 应答，并让 Service Worker 注册安全失败（单文件形态没有 sw.js）；
//   4) 产出 examples/<slug>/<slug>-<version>-single.html + 同名 .json 报告；
//   5) 默认用无头 Edge 以 file:// 打开成品实测：ready、manifest 自检、零错误、零外部请求、开局后分数增长且场景真有渲染。
// 零新增依赖（复用已有的 vite devDependency；CDP 用 Node 22 全局 WebSocket）。
// 用法：node scripts/single-file.mjs [slug] [--no-verify] [--out=<path>]

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const MB = 1024 * 1024;
const LIMITS = { soft: 15 * MB, hard: 20 * MB };

const argv = process.argv.slice(2);
const flags = argv.filter((a) => a.startsWith('--'));
const positional = argv.filter((a) => !a.startsWith('--'));
const slug = positional[0] ?? 'lane-runner';
const appDir = path.join(root, 'apps', slug);
const publicDir = path.join(appDir, 'public');
const tmpDir = path.join(appDir, '.single-tmp');
const outDir = path.join(root, 'examples', slug);
const noVerify = flags.includes('--no-verify');
const outFlag = flags.find((a) => a.startsWith('--out='))?.slice(6);

if (!existsSync(path.join(appDir, 'package.json'))) {
  console.error(`[single] 未找到模板 app：apps/${slug}`);
  process.exit(2);
}
const pkg = JSON.parse(readFileSync(path.join(appDir, 'package.json'), 'utf8'));
// 版本以根 package.json 为准（与 zip / 文档同一口径）
const rootPkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = rootPkg.version ?? pkg.version ?? '0.0.0';
const outPath = outFlag ? path.resolve(outFlag) : path.join(outDir, `${slug}-${version}-single.html`);
const reportPath = outPath.replace(/\.html$/i, '.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const ent of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, out);
    else if (ent.isFile()) out.push(full);
  }
  return out;
}

function mimeFor(file) {
  switch (path.extname(file).toLowerCase()) {
    case '.glb': return 'model/gltf-binary';
    case '.mp3': return 'audio/mpeg';
    case '.png': return 'image/png';
    case '.jpg': case '.jpeg': return 'image/jpeg';
    case '.webp': return 'image/webp';
    case '.svg': return 'image/svg+xml';
    case '.json': return 'application/json';
    case '.webmanifest': return 'application/manifest+json';
    case '.ktx2': return 'image/ktx2';
    case '.gltf': return 'model/gltf+json';
    default: return 'application/octet-stream';
  }
}

const dataUri = (file) => `data:${mimeFor(file)};base64,${readFileSync(file).toString('base64')}`;

// 内联脚本结束标签转义：JS 字符串 / 模板 / 正则里的 </script 写成 <\/script，值等价；注释与代码里若出现 <!-- 直接失败（需人工确认）
function escapeInlineJs(js) {
  const htmlOpen = (js.match(/<!--/g) ?? []).length;
  if (htmlOpen > 0) throw new Error(`入口 JS 含 ${htmlOpen} 处 "<!--"，无法安全内联，请检查产物`);
  const tagClose = (js.match(/<\/script/gi) ?? []).length;
  return { code: js.replace(/<\/script/gi, '<\\/script'), escapedScriptClose: tagClose };
}
function escapeInlineCss(css) {
  const tagClose = (css.match(/<\/style/gi) ?? []).length;
  if (tagClose > 0) throw new Error(`CSS 含 ${tagClose} 处 "</style"，无法安全内联`);
  return css;
}

// ---------------------------------------------------------------------------
// 单文件 shim（经典脚本，运行在模块脚本之前）
// ---------------------------------------------------------------------------
function buildShim(assets, manifestText, meta) {
  const payload = JSON.stringify({ assets, manifest: manifestText, meta }).replace(/</g, '\\u003c');
  return `<script>
/* 3d-game-generator · single-file runtime shim（必须在入口模块之前执行） */
(function () {
  var M = ${payload};
  var keys = Object.keys(M.assets);
  // 供调试 / 探针查看的轻量元信息（不含 base64 本体，避免重复占内存）
  window.__G3D_SINGLE_FILE__ = { version: M.meta.version, assetCount: keys.length, files: M.meta.files, embeddedBytes: M.meta.embeddedBytes };
  function bytesOf(b64) {
    var bin = atob(b64); var n = bin.length; var out = new Uint8Array(n);
    for (var i = 0; i < n; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }
  function lookup(raw) {
    var pathname;
    try { pathname = decodeURIComponent(new URL(raw, location.href).pathname); } catch (e) { pathname = String(raw); }
    for (var i = 0; i < keys.length; i += 1) {
      var k = keys[i];
      if (pathname.length >= k.length + 1 && pathname.slice(-(k.length + 1)) === '/' + k) return M.assets[k];
    }
    return null;
  }
  // 单文件下给应用层图片路径（墙纸 / 地板缩略图、油画贴图）提供 data URI 解析器，避免 file:// 下相对图片 404
  // 图片类资产不参与 gzip 内联（体积几乎无收益，且 data URI 需原始字节）；若未来有压缩过的图片请求，退化为原始路径。
  window.__G3D_SINGLE_ASSET_URI__ = function (raw) {
    var hit = lookup(raw);
    return hit && !hit.gz ? 'data:' + hit.mime + ';base64,' + hit.b64 : raw;
  };
  function decode(hit) {
    var bytes = bytesOf(hit.b64);
    if (!hit.gz) return Promise.resolve(bytes);
    if (typeof DecompressionStream !== 'function') return Promise.reject(new Error('single-file: DecompressionStream(gzip) unavailable'));
    var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).arrayBuffer().then(function (buf) { return new Uint8Array(buf); });
  }
  var nativeFetch = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
  window.fetch = function (input, init) {
    var raw = typeof input === 'string' ? input : (input && input.url) || '';
    if (/game-config\\.js(\\?|$)/.test(raw)) {
      return Promise.resolve(new Response('window.__GAME_CONFIG__ = null;', { status: 200, headers: { 'content-type': 'text/javascript', 'cache-control': 'no-store' } }));
    }
    if (/manifest\\.webmanifest(\\?|$)/.test(raw)) {
      return Promise.resolve(new Response(M.manifest, { status: 200, headers: { 'content-type': 'application/manifest+json', 'cache-control': 'no-store' } }));
    }
    var hit = lookup(raw);
    if (hit) {
      return decode(hit).then(function (bytes) {
        return new Response(bytes, { status: 200, headers: { 'content-type': hit.mime, 'content-length': String(bytes.length) } });
      });
    }
    if (nativeFetch) return nativeFetch(input, init);
    return Promise.reject(new Error('single-file: asset not embedded: ' + raw));
  };
  try {
    if (navigator.serviceWorker && typeof navigator.serviceWorker.register === 'function') {
      navigator.serviceWorker.register = function () { return Promise.reject(new Error('single-file export: no service worker')); };
    }
  } catch (e) { /* 不可写时忽略：注册失败会被应用自身捕获 */ }
})();
</script>`;
}

// ---------------------------------------------------------------------------
// 构建 + 内联
// ---------------------------------------------------------------------------
async function buildSingleFile() {
  const { build } = await import('vite');
  rmSync(tmpDir, { recursive: true, force: true });
  const t0 = Date.now();
  // configFile:false —— 与 apps/<slug>/vite.config.ts 同口径（base './'、es2022、cssCodeSplit:false、assetsInlineLimit:0），
  // 但改用 inlineDynamicImports 产出单入口 JS，且不拷贝 public（资产由本脚本按需内联）。
  await build({
    root: appDir,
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
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  });
  const tmpHtmlPath = path.join(tmpDir, 'index.html');
  if (!existsSync(tmpHtmlPath)) throw new Error('单文件构建失败：临时目录缺少 index.html');
  let html = readFileSync(tmpHtmlPath, 'utf8');
  const tmpFiles = walk(tmpDir);

  // 1) 取出入口 JS 与 CSS（inlineDynamicImports 下应恰好各一个）
  const scriptMatch = html.match(/<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"[^>]*><\/script>/);
  if (!scriptMatch) throw new Error('未在临时 index.html 中找到入口 module 脚本');
  const entryRel = scriptMatch[1].replace(/^\.\//, '');
  const entryFile = path.join(tmpDir, entryRel);
  if (!existsSync(entryFile)) throw new Error(`入口脚本不存在：${entryRel}`);
  const jsFiles = tmpFiles.filter((f) => f.endsWith('.js') && /[\\/]assets[\\/]/.test(f));
  const otherJs = jsFiles.filter((f) => path.resolve(f) !== path.resolve(entryFile) && !/basis_transcoder/.test(f));
  if (otherJs.length > 0) throw new Error(`inlineDynamicImports 后仍存在多余 JS chunk：${otherJs.map((f) => path.relative(tmpDir, f)).join(', ')}`);
  const jsRaw = readFileSync(entryFile, 'utf8');
  const { code: jsCode, escapedScriptClose } = escapeInlineJs(jsRaw);

  const cssMatch = html.match(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/);
  let cssRaw = '';
  if (cssMatch) {
    const cssFile = path.join(tmpDir, cssMatch[1].replace(/^\.\//, ''));
    if (!existsSync(cssFile)) throw new Error(`样式文件不存在：${cssMatch[1]}`);
    cssRaw = escapeInlineCss(readFileSync(cssFile, 'utf8'));
  }

  // 2) 收集并内联 public 资产（排除 sw.js / sw-assets.json / manifest.webmanifest / game-config.js）
  // 已由下方 HTML / JS data-URI 内联替换的图标与启动屏不再重复进入 shim 资产表（每份约 0.7–1.3 MB base64，避免 pool3d 这类大资产包撑破 20 MB 硬上限）
  const INLINE_AS_DATA_URI = new Set([
    'icons/icon-192.png', 'icons/apple-touch-icon.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
    'assets/ui/splash-portrait.webp', 'assets/ui/splash-landscape.webp',
  ]);
  const pubFiles = walk(publicDir).filter((f) => {
    const rel = path.relative(publicDir, f).split(path.sep).join('/');
    return rel !== 'sw.js' && rel !== 'sw-assets.json' && rel !== 'manifest.webmanifest' && rel !== 'game-config.js' && !rel.endsWith('.map') && !INLINE_AS_DATA_URI.has(rel);
  });
  // 无损 gzip 内联：GLB 几何 / 浮点缓冲、JSON、WASM 等可显著压缩；图片（PNG/JPG/WebP）与音频（MP3/WAV/OGG）不压，
  // 因为部分旗舰用 __G3D_SINGLE_ASSET_URI__ 把图片 / 音频解析为同步 data URI（无法等待异步解压）。
  // 解码在 fetch shim 内用浏览器原生 DecompressionStream('gzip') 完成，字节与磁盘原文件逐位一致，不改变任何画质或玩法。
  const GZIP_EXT = new Set(['.glb', '.gltf', '.bin', '.json', '.wasm', '.ktx2']);
  const assets = {};
  const embedded = [];
  let embeddedBytes = 0;
  let gzipFiles = 0;
  let gzipRawBytes = 0;
  let gzipPackedBytes = 0;
  for (const f of pubFiles) {
    const rel = path.relative(publicDir, f).split(path.sep).join('/');
    const raw = readFileSync(f);
    const ext = path.extname(f).toLowerCase();
    const packed = GZIP_EXT.has(ext) ? gzipSync(raw, { level: 9 }) : null;
    const useGzip = packed !== null && packed.byteLength < raw.byteLength * 0.97;
    if (useGzip) {
      assets[rel] = { mime: mimeFor(f), b64: packed.toString('base64'), gz: 1 };
      embedded.push({ file: rel, bytes: raw.byteLength, gzipBytes: packed.byteLength });
      gzipFiles += 1;
      gzipRawBytes += raw.byteLength;
      gzipPackedBytes += packed.byteLength;
    } else {
      assets[rel] = { mime: mimeFor(f), b64: raw.toString('base64') };
      embedded.push({ file: rel, bytes: raw.byteLength });
    }
    embeddedBytes += raw.byteLength;
  }
  const manifestPath = path.join(publicDir, 'manifest.webmanifest');
  const manifestText = existsSync(manifestPath) ? readFileSync(manifestPath, 'utf8') : '{}';

  // 3) 改造 index.html：去外链，换内联
  html = html.replace(/<link\b[^>]*\brel="modulepreload"[^>]*>\s*/g, '');
  html = html.replace(/<link\b[^>]*\brel="manifest"[^>]*>\s*/g, '');
  // 白标运行时配置脚本（Studio 白标用；原生单文件导出保持模板默认品牌，剔除脚本标签）
  html = html.replace(/<script\b[^>]*\bsrc="(?:\.\/|\/)?game-config\.js"[^>]*><\/script>\s*/g, '');
  const icon192 = path.join(publicDir, 'icons', 'icon-192.png');
  const appleIcon = path.join(publicDir, 'icons', 'apple-touch-icon.png');
  const iconUri = existsSync(icon192) ? dataUri(icon192) : null;
  const appleUri = existsSync(appleIcon) ? dataUri(appleIcon) : null;
  const splashUris = {};
  for (const name of ['splash-portrait.webp', 'splash-landscape.webp']) {
    const p = path.join(publicDir, 'assets', 'ui', name);
    if (existsSync(p)) splashUris[`./assets/ui/${name}`] = dataUri(p);
  }
  if (iconUri) {
    html = html.replace(/<link\b[^>]*\brel="icon"[^>]*>/g, () => `<link rel="icon" type="image/png" sizes="192x192" href="${iconUri}" />`);
  }
  if (appleUri) {
    html = html.replace(/<link\b[^>]*\brel="apple-touch-icon"[^>]*>/g, () => `<link rel="apple-touch-icon" href="${appleUri}" />`);
  }
  // 用函数形式替换，避免内联 JS/CSS 中的 $& / $' / $` 被 String.replace 当成特殊替换模板
  if (cssMatch) html = html.replace(cssMatch[0], () => `<style>\n${cssRaw}\n</style>`);
  // 构建产物 JS 里程序化设置的图标 / 启动屏路径（如品牌图标 p.src="./icons/icon-192.png"）也换成 data URI，file:// 单文件不留外链
  let jsInline = jsCode;
  if (iconUri) jsInline = jsInline.split('./icons/icon-192.png').join(iconUri);
  if (appleUri) jsInline = jsInline.split('./icons/apple-touch-icon.png').join(appleUri);
  for (const [ref, uri] of Object.entries(splashUris)) jsInline = jsInline.split(ref).join(uri);
  const shim = buildShim(assets, manifestText, { version, embeddedBytes, files: embedded });
  html = html.replace(scriptMatch[0], () => `${shim}\n<script type="module">\n${jsInline}\n</script>`);
  // 启动屏背景图（index.html 内联 CSS 里的 ./assets/ui/splash-*.webp）→ data URI，file:// 单文件也能显示启动屏
  for (const [ref, uri] of Object.entries(splashUris)) html = html.split(ref).join(uri);
  // 启动屏图标：<img src="./icons/icon-192.png"> → data URI
  if (iconUri) {
    html = html.replace(/(<img\b[^>]*\bclass="boot-icon"[^>]*\bsrc=")\.\/icons\/icon-192\.png(")/g, (_m, a, b) => `${a}${iconUri}${b}`);
  }
  // 标记
  if (!/<meta name="generator"/.test(html)) {
    html = html.replace(/<meta charset="UTF-8" \/>/i, () => `<meta charset="UTF-8" />\n    <meta name="generator" content="3d-game-generator single-file export ${version}" />`);
  }
  // 残留的外部引用检查（任何 ./assets/ 或 ./icons/ 静态引用都不应再出现在标签属性里）
  const leftovers = [...html.matchAll(/(?:src|href)="(\.\/(?:assets|icons)\/[^"]+)"/g)].map((m) => `${m[1]} @…${html.slice(Math.max(0, m.index - 60), m.index + 40).replace(/\s+/g, ' ')}…`);
  if (leftovers.length > 0) throw new Error(`内联后仍残留外部引用：${leftovers.slice(0, 5).join(' | ')}`);

  const htmlBuf = Buffer.from(html, 'utf8');
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, htmlBuf);
  rmSync(tmpDir, { recursive: true, force: true });

  const report = {
    generatedAt: new Date().toISOString(),
    slug,
    version,
    file: path.relative(root, outPath).split(path.sep).join('/'),
    bytes: htmlBuf.byteLength,
    sha256: createHash('sha256').update(htmlBuf).digest('hex'),
    limits: { softBytes: LIMITS.soft, hardBytes: LIMITS.hard },
    build: {
      jsBytes: Buffer.byteLength(jsRaw, 'utf8'),
      cssBytes: Buffer.byteLength(cssRaw, 'utf8'),
      escapedScriptClose,
      emittedExtraJs: jsFiles.map((f) => path.relative(tmpDir, f).split(path.sep).join('/')).filter((r) => r !== entryRel),
      buildMs: Date.now() - t0,
    },
    embedded: { files: embedded.length, bytes: embeddedBytes, gzipFiles, gzipRawBytes, gzipPackedBytes, items: embedded },
    verify: null,
  };
  console.log(`[single] ${report.file}  ${(htmlBuf.byteLength / MB).toFixed(2)} MB  embedded=${embedded.length} 件 / ${(embeddedBytes / MB).toFixed(2)} MB（gzip ${gzipFiles} 件：${(gzipRawBytes / MB).toFixed(2)} → ${(gzipPackedBytes / MB).toFixed(2)} MB）  js=${(report.build.jsBytes / 1024).toFixed(0)}KB css=${(report.build.cssBytes / 1024).toFixed(0)}KB  sha256=${report.sha256.slice(0, 16)}…`);
  return report;
}

// ---------------------------------------------------------------------------
// 无头 Edge file:// 实测
// ---------------------------------------------------------------------------
function findEdge() {
  const candidates = [
    process.env.EDGE_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  for (const c of candidates) if (existsSync(c)) return c;
  throw new Error('未找到 Edge（可用 EDGE_PATH 指定 msedge.exe 路径）');
}

class CdpConnection {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.nextId = 1; this.pending = new Map(); this.handlers = []; this.ws = null; }
  open() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      const timer = setTimeout(() => reject(new Error('CDP WebSocket open timeout')), 15000);
      ws.addEventListener('open', () => { clearTimeout(timer); resolve(); });
      ws.addEventListener('error', (event) => { clearTimeout(timer); reject(new Error(`CDP WebSocket error: ${event.message ?? 'unknown'}`)); });
      ws.addEventListener('message', (event) => {
        let message;
        try { message = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data)); } catch { return; }
        if (typeof message.id === 'number') {
          const pending = this.pending.get(message.id);
          if (!pending) return;
          this.pending.delete(message.id);
          clearTimeout(pending.timer);
          if (message.error) pending.reject(new Error(`${pending.method}: ${message.error.message ?? JSON.stringify(message.error)}`));
          else pending.resolve(message.result ?? {});
        } else for (const handler of this.handlers) handler(message);
      });
    });
  }
  onEvent(handler) { this.handlers.push(handler); }
  send(method, params = {}, sessionId, timeoutMs = 30000) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer, method });
      this.ws.send(JSON.stringify(payload));
    });
  }
  close() { try { this.ws?.close(); } catch { /* ignore */ } }
}

function launchEdge(edgePath, profileDir) {
  const edgeArgs = [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
    '--disable-component-update', '--disable-sync', '--disable-translate', '--hide-scrollbars', '--mute-audio',
    '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required',
    '--window-size=390,844', '--lang=zh-CN', 'about:blank',
  ];
  const proc = spawn(edgePath, edgeArgs, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  let stderrBuf = '';
  const wsUrlPromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Edge 未在 25s 内报告 DevTools 地址。stderr: ${stderrBuf.slice(-800)}`)), 25000);
    proc.stderr.setEncoding('utf8');
    proc.stderr.on('data', (chunk) => {
      stderrBuf = (stderrBuf + chunk).slice(-16000);
      const match = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    proc.once('error', (error) => { clearTimeout(timer); reject(error); });
    proc.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Edge 提前退出 code=${code}。stderr: ${stderrBuf.slice(-800)}`)); });
  });
  return { proc, wsUrlPromise };
}

async function verifySingleFile(filePath) {
  const edgePath = findEdge();
  const profileDir = mkdtempSync(path.join(os.tmpdir(), 'g3d-single-'));
  const edge = launchEdge(edgePath, profileDir);
  let conn = null;
  const exceptions = [];
  const consoleErrors = [];
  const externalRequests = [];
  const loadingFailed = [];
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok: !!ok, detail: String(detail ?? '') });
  try {
    const wsUrl = await edge.wsUrlPromise;
    conn = new CdpConnection(wsUrl);
    await conn.open();
    const browserVersion = (await conn.send('Browser.getVersion')).product ?? 'unknown';
    const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await conn.send('Target.attachToTarget', { targetId, flatten: true });
    const s = (method, params, timeoutMs) => conn.send(method, params, sessionId, timeoutMs);
    conn.onEvent((message) => {
      if (message.sessionId !== sessionId || !message.method) return;
      if (message.method === 'Runtime.exceptionThrown') {
        const d = message.params?.exceptionDetails;
        exceptions.push((d?.exception?.description ?? d?.text ?? 'exception').slice(0, 400));
      } else if (message.method === 'Runtime.consoleAPICalled' && message.params?.type === 'error') {
        consoleErrors.push((message.params.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 400));
      } else if (message.method === 'Log.entryAdded' && message.params?.entry?.level === 'error') {
        const e = message.params.entry;
        consoleErrors.push(`${e.source}: ${String(e.text).slice(0, 300)} ${e.url ?? ''}`.trim());
      } else if (message.method === 'Network.requestWillBeSent') {
        const u = message.params?.request?.url ?? '';
        if (!/^(file:|data:|blob:|about:)/.test(u)) externalRequests.push(u.slice(0, 240));
      } else if (message.method === 'Network.loadingFailed') {
        loadingFailed.push(`${message.params?.errorText ?? 'failed'} ${message.params?.type ?? ''}`.trim());
      }
    });
    await s('Page.enable');
    await s('Runtime.enable');
    await s('Network.enable');
    await s('Log.enable');
    const evaluate = async (expression, { awaitPromise = false, timeoutMs = 60000 } = {}) => {
      const result = await s('Runtime.evaluate', { expression, awaitPromise, returnByValue: true }, timeoutMs);
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? 'evaluate exception');
      return result.result?.value;
    };
    const evalJson = async (expr) => {
      const raw = await evaluate(`JSON.stringify(${expr})`);
      return raw === undefined ? null : JSON.parse(raw);
    };
    const waitFor = async (predicate, timeoutMs, label = '') => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        const ok = await evaluate(`(()=>{try{return !!(${predicate});}catch(e){return false;}})()`).catch(() => false);
        if (ok) return true;
        await sleep(100);
      }
      throw new Error(`waitFor 超时（${label || predicate}，${timeoutMs}ms）`);
    };

    await s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await s('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true, screenWidth: 390, screenHeight: 844, screenOrientation: { type: 'portraitPrimary', angle: 0 } });
    const url = `${pathToFileURL(filePath).href}?governor=0`;
    const tNav = Date.now();
    await s('Page.navigate', { url });
    await sleep(80);
    // 按 slug 选择调试钩子与开局脚本（lane-runner → __laneRunner/endless；tilt-maze → __tiltMaze/campaign；whack3d → __whack3d/classic；hoops → __hoops/classic）
    const H = slug === 'tilt-maze' ? '__tiltMaze' : slug === 'whack3d' ? '__whack3d' : slug === 'hoops' ? '__hoops' : slug === 'hop-platform' ? '__hopPlatform' : slug === 'match3-3d' ? '__match3' : slug === 'sokoban3d' ? '__sokoban' : slug === 'diorama' ? '__diorama' : slug === 'cube-turn' ? '__cubeTurn' : slug === 'bowling' ? '__bowling' : slug === 'escape-room' ? '__escape' : slug === 'td3d' ? '__td3d' : slug === 'pool3d' ? '__pool3d' : slug === 'golf3d' ? '__golf3d' : slug === 'rhythm3d' ? '__rhythm3d' : slug === 'room-decor' ? '__roomDecor' : slug === 'kart-lap' ? '__kartLap' : slug === 'idle-mine3d' ? '__idleMine3d' : slug === 'hidden3d' ? '__hidden3d' : slug === 'rogue3d' ? '__rogue3d' : '__laneRunner';
    const isTilt = slug === 'tilt-maze';
    const isWhack = slug === 'whack3d';
    const isHoops = slug === 'hoops';
const isHop = slug === 'hop-platform';
    const isMatch3 = slug === 'match3-3d';
    const isSokoban = slug === 'sokoban3d';
    const isDiorama = slug === 'diorama';
    const isCube = slug === 'cube-turn';
    const isBowling = slug === 'bowling';
    const isEscape = slug === 'escape-room';
    const isTd3d = slug === 'td3d';
    const isPool = slug === 'pool3d';
    const isGolf = slug === 'golf3d';
    const isRhythm = slug === 'rhythm3d';
    const isRoom = slug === 'room-decor';
    const isKart = slug === 'kart-lap';
    const isIdle = slug === 'idle-mine3d';
    const isHidden = slug === 'hidden3d';
    const isRogue = slug === 'rogue3d';
    await waitFor(`window.${H} && window.${H}.ready === true && document.getElementById('app')?.dataset.ready === '1'`, 45000, 'single-file ready');
    const loadMs = Date.now() - tNav;
    const readyPerf = await evaluate('Math.round(performance.now())');
    await sleep(500);

    const boot = await evalJson(isHidden ? `(() => {
      const app = document.getElementById('app');
      const s = window.__hidden3d.snapshot(); const st = s.stats ?? null;
      return {
        version: window.__hidden3d.version, dataset: { ready: app.dataset.ready ?? null, quality: app.dataset.quality ?? null, vfit: app.dataset.vfit ?? null, manifestOk: app.dataset.manifestOk ?? null, sw: app.dataset.sw ?? null, phase: app.dataset.phase ?? null },
        errors: [...(window.__hidden3d.errors ?? [])], phase: (s.phase ?? app.dataset.phase),
        stats: st ? { calls: st.calls, triangles: st.triangles, geometries: st.geometries, textures: st.textures, postfx: st.postfx, quality: st.quality } : null,
        resourceEntries: performance.getEntriesByType('resource').map((r) => r.name).filter((n) => !/^(file:|data:|blob:)/.test(n)),
        embeddedKeys: window.__G3D_SINGLE_FILE__?.assetCount ?? 0,
      };
    })()` : isRogue ? `(() => {
      const app = document.getElementById('app');
      const s = window.__rogue3d.snapshot(); const st = s.stage ?? null;
      return {
        version: window.__rogue3d.version, dataset: { ready: app.dataset.ready ?? null, quality: app.dataset.quality ?? null, vfit: app.dataset.vfit ?? null, manifestOk: app.dataset.manifestOk ?? null, sw: app.dataset.sw ?? null, phase: app.dataset.phase ?? null },
        errors: [...(window.__rogue3d.errors ?? [])], phase: (s.phase ?? app.dataset.phase),
        stats: st ? { calls: st.calls, triangles: st.triangles, geometries: st.geometries, textures: st.textures, postfx: st.postfx, quality: st.quality } : null,
        resourceEntries: performance.getEntriesByType('resource').map((r) => r.name).filter((n) => !/^(file:|data:|blob:)/.test(n)),
        embeddedKeys: window.__G3D_SINGLE_FILE__?.assetCount ?? 0,
      };
    })()` : isIdle ? `(() => {
      const app = document.getElementById('app');
      const s = window.__idleMine3d.snapshot(); const st = s.stats ?? null;
      return {
        version: window.__idleMine3d.version, dataset: { ready: app.dataset.ready ?? null, quality: app.dataset.quality ?? null, vfit: app.dataset.vfit ?? null, manifestOk: app.dataset.manifestOk ?? null, sw: app.dataset.sw ?? null, phase: app.dataset.phase ?? null },
        errors: [...(window.__idleMine3d.errors ?? [])], phase: (s.phase ?? app.dataset.phase),
        stats: st ? { calls: st.calls, triangles: st.triangles, geometries: st.geometries, textures: st.textures, postfx: st.postfx, quality: st.quality } : null,
        resourceEntries: performance.getEntriesByType('resource').map((r) => r.name).filter((n) => !/^(file:|data:|blob:)/.test(n)),
        embeddedKeys: window.__G3D_SINGLE_FILE__?.assetCount ?? 0,
      };
    })()` : isKart ? `(() => {
      const app = document.getElementById('app');
      const s = window.__kartLap.snapshot(); const st = s.stage ?? s.stats ?? null;
      return {
        version: window.__kartLap.version, dataset: { ready: app.dataset.ready ?? null, quality: app.dataset.quality ?? null, vfit: app.dataset.vfit ?? null, manifestOk: app.dataset.manifestOk ?? null, sw: app.dataset.sw ?? null, phase: app.dataset.phase ?? null },
        errors: [...(window.__kartLap.errors ?? [])], phase: (s.phase ?? app.dataset.phase),
        stats: st ? { calls: st.calls, triangles: st.triangles, geometries: st.geometries, textures: st.textures, postfx: st.postfx, quality: st.quality } : null,
        resourceEntries: performance.getEntriesByType('resource').map((r) => r.name).filter((n) => !/^(file:|data:|blob:)/.test(n)),
        embeddedKeys: window.__G3D_SINGLE_FILE__?.assetCount ?? 0,
      };
    })()` : `(() => {
      const app = document.getElementById('app');
      const st = window.${H}.stageStats ? window.${H}.stageStats() : null;
      return {
        version: window.${H}.version, dataset: { ready: app.dataset.ready ?? null, quality: app.dataset.quality ?? null, vfit: app.dataset.vfit ?? null, manifestOk: app.dataset.manifestOk ?? null, sw: app.dataset.sw ?? null, phase: app.dataset.phase ?? null },
        errors: [...(window.${H}.errors ?? [])], phase: (window.${H}.getState()?.appPhase ?? window.${H}.getState()?.phase ?? app.dataset.phase),
        stats: st ? { calls: st.calls, triangles: st.triangles, geometries: st.geometries, textures: st.textures, postfx: st.postfx, quality: st.quality } : null,
        resourceEntries: performance.getEntriesByType('resource').map((r) => r.name).filter((n) => !/^(file:|data:|blob:)/.test(n)),
        embeddedKeys: window.__G3D_SINGLE_FILE__?.assetCount ?? 0,
      };
    })()`);
    add(`启动就绪：${H}.ready 且 data-ready=1`, boot.dataset.ready === '1' && boot.phase === 'menu', `version=${boot.version} phase=${boot.phase} quality=${boot.dataset.quality} loadMs=${loadMs}`);
    add('版本与构建一致', boot.version === version, `${boot.version} vs ${version}`);
    add('内联 manifest 自检通过（fetch shim 生效）', boot.dataset.manifestOk === '1', `manifestOk=${boot.dataset.manifestOk} sw=${boot.dataset.sw}`);
    add('启动阶段应用 errors 为空', boot.errors.length === 0, JSON.stringify(boot.errors));
    add('内联资产表已注入', boot.embeddedKeys > 0, `keys=${boot.embeddedKeys}`);
    add('无外部资源请求（除 file/data/blob）', externalRequests.length === 0 && boot.resourceEntries.length === 0, JSON.stringify(externalRequests.slice(0, 3)));

    // 开一局：验证 GLB 从内联数据加载、场景真的在渲染（draw calls / 三角面 > 0）
    await evaluate(isKart ? "void 0" : isRogue ? "window.__rogue3d.setQuality('ultra')" : isHidden ? "window.__hidden3d.setQuality('ultra')" : isIdle ? "window.__idleMine3d.setQuality('ultra')" : isCube ? "window.__cubeTurn.setOptions({ quality: 'ultra' })" : isRhythm ? "window.__rhythm3d.setOptions({ quality: 'ultra' })" : isRoom ? "window.__roomDecor.setOptions({ quality: 'ultra' })" : `window.${H}.setQuality('ultra')`);
    await waitFor("document.getElementById('app')?.dataset.quality === 'ultra'", 6000, 'quality=ultra');
    await sleep(350);
    if (isCube) {
      await evaluate("window.__cubeTurn.start('timed', { skipCountdown: true, seed: 7 }); window.__cubeTurn.finishScramble();");
    } else if (isDiorama) {
      await evaluate("window.__diorama.startFree({ seed: 20261028, size: 9, timeOfDay: 10, weather: 'clear' }); window.__diorama.setAutoCycle(false); window.__diorama.autoPlaceAll(12);");
    } else if (isMatch3) {
      await evaluate("window.__match3.start('level', { level: 0, skipCountdown: true, seed: 7 })");
      await evaluate("window.__match3.autoInput(true)");
    } else if (isSokoban) {
      await evaluate("window.__sokoban.start('level', { level: 0, skipCountdown: true })");
      await evaluate("window.__sokoban.autoInput(true)");
    } else if (isHop) {
      await evaluate("window.__hopPlatform.start('level', { level: 0, skipCountdown: true, seed: 7 })");
      await evaluate("window.__hopPlatform.autoInput(true)");
    } else if (isHoops) {
      await evaluate("window.__hoops.start('classic', { skipCountdown: true })");
      await evaluate("window.__hoops.autoInput('win')");
    } else if (isPool) {
      await evaluate("window.__pool3d.startClear('classic')");
    } else if (isGolf) {
      await evaluate("window.__golf3d.startTour()");
    } else if (isRoom) {
      await evaluate("window.__roomDecor.startTask('cozy-night'); window.__roomDecor.solveTask();");
    } else if (isRogue) {
      await evaluate("window.__rogue3d.start('adventure', 'dungeon')");
      await evaluate("window.__rogue3d.autoStep(14)", { awaitPromise: true, timeoutMs: 60000 });
    } else if (isHidden) {
      await evaluate("window.__hidden3d.start('timed', 'attic')");
      await evaluate("window.__hidden3d.setAuto(true)");
    } else if (isIdle) {
      await evaluate("window.__idleMine3d.start('mine', 'crystal', true)");
    } else if (isKart) {
      await evaluate("window.__kartLap.start('time', 'coast')");
    } else if (isRhythm) {
      await evaluate("window.__rhythm3d.startStage('neon-pulse')");
      await evaluate("window.__rhythm3d.advance(); window.__rhythm3d.setAutoPlay(true); window.__rhythm3d.seekTo(5200)");
    } else if (isTd3d) {
      await evaluate("window.__td3d.start('campaign', { levelId: 'grass-1' })");
      await sleep(350);
      await evaluate("window.__td3d.buildCell(5, 4, 'arrow'); window.__td3d.buildCell(5, 5, 'frost'); window.__td3d.buildCell(6, 4, 'cannon'); window.__td3d.autoPlay(true); window.__td3d.setSpeed(3); window.__td3d.startWaveNow();");
    } else if (isEscape) {
      await evaluate("window.__escape.start('story', { levelId: 'study-1' })");
    } else if (isBowling) {
      await evaluate("window.__bowling.start('timed', { skipCountdown: true, seed: 7 })");
      await evaluate("window.__bowling.autoInput('smart')");
    } else if (isWhack) {
      await evaluate("window.__whack3d.start('classic', { skipCountdown: true })");
      await evaluate("window.__whack3d.autoInput('win')");
    } else if (isTilt) {
      await evaluate("window.__tiltMaze.start('campaign', { skipCountdown: true, levelIndex: 0 })");
      await evaluate("window.__tiltMaze.setAutoInput('win')");
    } else {
      await evaluate("window.__laneRunner.start('endless', { skipCountdown: true, seed: 11, startTheme: 0 })");
    }
    await waitFor(isRogue ? "window.__rogue3d.snapshot().phase === 'playing'" : isHidden ? "window.__hidden3d.snapshot().phase === 'playing'" : isIdle ? "window.__idleMine3d.snapshot().phase === 'playing'" : isKart ? "window.__kartLap.snapshot().racePhase === 'racing'" : isGolf ? "window.__golf3d.getState()?.appPhase === 'playing'" : isRhythm ? "window.__rhythm3d.getState()?.appPhase === 'playing'" : isRoom ? "window.__roomDecor.getState()?.appPhase === 'playing'" : `window.${H}.getState()?.phase === 'playing'`, 9000, 'phase=playing');
    if (isKart) await evaluate('window.__kartLap.setAuto(true)');
    if (isIdle) await evaluate('window.__idleMine3d.setAuto(true)');
    if (isEscape) await evaluate("window.__escape.autoSolve(true)");
    await sleep(2400);
    // 保龄球单球滚行 + 倒瓶落定约 3–4 秒，固定 sleep 2.4s 读分偏早：等首个球落定得分再采样（最多 10s，失败留给断言报详情）
    if (isBowling) {
      try {
        await waitFor('Number(window.__bowling.getState()?.score) > 0', 10000, 'bowling first score');
      } catch {
        /* 下方断言记录 phase / score 实际值 */
      }
    }
    if (isPool) {
      await sleep(500);
      await evaluate("window.__pool3d.skipToResult()");
      await sleep(450);
    }
    if (isGolf) {
      await sleep(500);
      await evaluate("window.__golf3d.skipToResult()");
      await sleep(450);
    }
    if (isRhythm) {
      try {
        await waitFor('Number(window.__rhythm3d.getState()?.score) > 0', 10000, 'rhythm first score');
      } catch {
        /* 下方断言记录 appPhase / score 实际值 */
      }
      await evaluate("window.__rhythm3d.skipToResult()");
      await sleep(600);
    }
    if (isTd3d) {
      try {
        await waitFor('Number(window.__td3d.getState()?.score) > 0 && Number(window.__td3d.getState()?.kills) > 0', 12000, 'td3d first kills');
      } catch {
        /* 下方断言记录 phase / score 实际值 */
      }
      await evaluate("window.__td3d.autoPlay(false)");
    }
    if (isKart) {
      await evaluate('window.__kartLap.autoFinish()');
      await sleep(320);
    }
    if (isIdle) {
      await evaluate('window.__idleMine3d.autoFinish(90)');
      await sleep(320);
    }
    if (isRogue) {
      await evaluate('window.__rogue3d.autoFinish(8000)');
      await sleep(1100);
    }
    if (isHidden) {
      try {
        await waitFor("Number(window.__hidden3d.snapshot().score) > 0", 6000, 'hidden3d first find');
      } catch {
        /* 下方断言记录 score / found 实际值 */
      }
      await evaluate('window.__hidden3d.autoFind(30)');
      await sleep(1150);
    }
    await evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))', { awaitPromise: true });
    const play = await evalJson(isRogue ? `(() => {
      const s = window.__rogue3d.snapshot(); const st = s.stage || {}; const w = s.world || {};
      return { phase: s.screen, appPhase: s.phase, score: Number(s.score ?? s.result?.score ?? 0), pocketed: 0, dist: 0, starsGot: 0, maxRow: 0, planLen: 0, roomsCleared: 0, theme: s.theme, fps: 0, calls: st.calls ?? 0, triangles: st.triangles ?? 0, geometries: st.geometries ?? 0, textures: st.textures ?? 0, quality: st.quality ?? null, flags: st.flags ?? {}, errors: [...(window.__rogue3d.errors ?? [])], result: s.result, world: { roomReady: !!w.roomReady, entities: (w.entities || []).length, enemies: (w.enemies || []).length } };
    })()` : isHidden ? `(() => {
      const s = window.__hidden3d.snapshot(); const st = s.stage || {};
      return { phase: s.screen, appPhase: s.phase, score: Number(s.score ?? s.result?.score ?? 0), pocketed: 0, dist: 0, starsGot: 0, maxRow: 0, planLen: 0, roomsCleared: 0, theme: s.scene, fps: 0, calls: st.calls ?? 0, triangles: st.triangles ?? 0, geometries: st.geometries ?? 0, textures: st.textures ?? 0, quality: st.quality ?? null, flags: st.flags ?? {}, errors: [...(window.__hidden3d.errors ?? [])], result: s.result };
    })()` : isIdle ? `(() => {
      const s = window.__idleMine3d.snapshot(); const st = s.stats || {}; const sg = s.stage || {};
      return { phase: s.screen, appPhase: s.phase, score: Number(s.totalOre ?? s.result?.totalOre ?? s.ore ?? 0), pocketed: 0, dist: 0, starsGot: 0, maxRow: 0, planLen: 0, roomsCleared: 0, theme: s.theme, fps: 0, calls: st.calls ?? 0, triangles: st.triangles ?? 0, geometries: st.geometries ?? 0, textures: st.textures ?? 0, quality: st.quality ?? null, flags: sg.postfxState?.flags ?? sg.flags ?? {}, errors: [...(window.__idleMine3d.errors ?? [])], result: s.result };
    })()` : isKart ? `(() => {
      const s = window.__kartLap.snapshot(); const st = s.stats || {}; const sg = s.stage || {};
      return { phase: s.screen, appPhase: s.phase, score: Number(s.result?.score ?? 0), pocketed: 0, dist: 0, starsGot: 0, maxRow: 0, planLen: 0, roomsCleared: 0, theme: s.track, fps: 0, calls: st.calls ?? 0, triangles: st.triangles ?? 0, geometries: st.geometries ?? 0, textures: st.textures ?? 0, quality: st.quality ?? null, flags: sg.postfxState?.flags ?? {}, errors: [...(window.__kartLap.errors ?? [])], result: s.result };
    })()` : `(() => {
      const st = window.${H}.getState();
      const stats = window.${H}.stageStats ? window.${H}.stageStats() : (window.${H}.getState().scene ?? null);
      const flags = stats?.postfxState?.flags ?? {};
      return { phase: st.phase, appPhase: st.appPhase ?? null, score: Number(st.score), pocketed: Number(st.pocketed ?? 0), dist: Number(st.dist ?? 0), starsGot: Number(st.collectedStars ?? st.starsGot ?? 0), maxRow: Number(st.maxRow ?? 0), planLen: Number(st.planLen ?? 0), roomsCleared: Number(st.roomsCleared ?? 0), theme: st.theme, fps: st.fps, calls: stats?.calls ?? 0, triangles: stats?.triangles ?? 0, geometries: stats?.geometries ?? 0, textures: stats?.textures ?? stats?.texturesTotal ?? 0, quality: stats?.quality ?? null, flags, errors: [...(window.${H}.errors ?? [])] };
    })()`);
    if (isRogue) add('内联迷你肉鸽：冒险模式开局 → 14 步自动推进 → autoFinish 十层通关结算', play.phase === 'result' && play.appPhase === 'result' && play.score > 0 && play.result?.mode === 'adventure' && play.result?.won === true && play.world.roomReady === true, `phase=${play.phase} floor=${play.result?.floor} score=${play.score} 3★=${(play.result?.stars ?? 0)} calls=${play.calls} tris=${play.triangles}`);
    else if (isHidden) add('内联找物房间：开局魔法阁楼 → 自动寻物 7 件 → 结算（结果面板出现）', play.phase === 'result' && play.appPhase === 'result' && play.score > 0 && play.result?.mode === 'timed' && play.result?.scene === 'attic', `phase=${play.phase} score=${play.score} found=${play.found} calls=${play.calls} tris=${play.triangles}`);
    else if (isIdle) add('内联放置小矿：开局水晶矿洞 → 自动敲矿与购买升级 → autoFinish 结算（结果面板出现）', play.phase === 'result' && play.appPhase === 'result' && play.score > 0 && play.result?.mode === 'mine' && play.result?.theme === 'crystal', `phase=${play.phase} score=${play.score} depth=${play.result?.depth} calls=${play.calls} tris=${play.triangles}`);
    else if (isKart) add('内联卡丁计时赛：开局 → 自动驾驶开跑 → autoFinish 完赛结算得分（结果面板出现）', play.phase === 'result' && play.appPhase === 'result' && play.score > 0 && play.result?.trackId === 'coast' && play.result?.position === 1, `phase=${play.phase} score=${play.score} stars=${play.result?.stars} calls=${play.calls} tris=${play.triangles}`);
    else if (isPool) add('内联清台：开局后托管清台 15 球并得分结算', play.phase === 'result' && play.score > 0 && Number(play.pocketed ?? 0) === 15, `phase=${play.phase} score=${play.score} pocketed=${play.pocketed} fps=${play.fps}`);
    else if (isGolf) add('内联 18 洞巡回：开局后自动完赛并得分结算', play.appPhase === 'result' && play.score > 0, `appPhase=${play.appPhase} score=${play.score} fps=${play.fps}`);
    else if (isRhythm) add('内联单曲挑战「霓虹脉冲」：开局后托管连击得分并结算', play.appPhase === 'result' && play.score > 0, `appPhase=${play.appPhase} score=${play.score} calls=${play.calls} tris=${play.triangles}`);
    else if (isRoom) add('内联主题「暖灯夜话」：套用参考解自动布置 10 件家具并实时评分', play.appPhase === 'playing' && play.score > 0, `appPhase=${play.appPhase} score=${play.score} calls=${play.calls} tris=${play.triangles}`);
    else if (isTd3d) add('开局后进入游玩且建塔开波得分（实时托管击杀）', play.phase === 'playing' && Number(play.score) > 0, `phase=${play.phase} score=${play.score} fps=${play.fps}`);
    else if (isEscape) add('开局后进入游玩并自动解谜通关（房间清空）', (play.phase === 'playing' || play.phase === 'escaped') && (Number(play.roomsCleared ?? 0) > 0 || play.phase === 'escaped'), `phase=${play.phase} rooms=${play.roomsCleared} fps=${play.fps}`);
    else if (isCube) add('开局后进入游玩且打乱完成（必胜解序列已生成）', play.phase === 'playing' && play.planLen > 0, `phase=${play.phase} planLen=${play.planLen} fps=${play.fps}`);
    else if (isDiorama) add('开局后进入游玩且自动摆放 12 件摆件得分（沙盘评分写入）', play.phase === 'playing' && Number(play.score) > 0, `phase=${play.phase} score=${play.score} fps=${play.fps}`);
    else if (isMatch3) add('开局后进入游玩且自动托管三消得分（可通关结算）', (play.phase === 'playing' || play.phase === 'ended') && play.score > 0, `phase=${play.phase} score=${play.score} fps=${play.fps}`);
    else if (isSokoban) add('开局后进入游玩且自动托管推箱得分（可通关结算）', (play.phase === 'playing' || play.phase === 'won') && play.score > 0, `phase=${play.phase} score=${play.score} fps=${play.fps}`);
    else if (isHop) add('开局后进入游玩且自动托管跳跃推进（maxRow / 星星）', (play.phase === 'playing' || play.phase === 'ended') && (Number(play.maxRow ?? 0) > 0 || play.starsGot > 0), `phase=${play.phase} maxRow=${play.maxRow} stars=${play.starsGot} fps=${play.fps}`);
    else if (isHoops) add('开局后进入游玩且自动托管投篮得分', (play.phase === 'playing' || play.phase === 'ended') && play.score > 0, `phase=${play.phase} score=${play.score} fps=${play.fps}`);
    else if (isBowling) add('开局后进入游玩且自动托管掷球得分', (play.phase === 'playing' || play.phase === 'ended') && play.score > 0, `phase=${play.phase} score=${play.score} fps=${play.fps}`);
    else if (isWhack) add('开局后进入游玩且自动托管敲中得分', (play.phase === 'playing' || play.phase === 'ended') && play.score > 0, `phase=${play.phase} score=${play.score} fps=${play.fps}`);
    else if (isTilt) add('开局后进入游玩且自动托管已得分（吃星/过关）', (play.phase === 'playing' || play.phase === 'clear') && play.score > 0, `phase=${play.phase} score=${play.score} stars=${play.starsGot} fps=${play.fps}`);
    else add('开局后进入游玩且分数 / 距离推进', play.phase === 'playing' && play.score > 0 && play.dist > 0, `phase=${play.phase} score=${play.score} dist=${play.dist} fps=${play.fps}`);
    add('内联 GLB 已加载并渲染（drawCalls > 20 且三角面 > 10000）', play.calls > 20 && play.triangles > 10000, `calls=${play.calls} tris=${play.triangles} geo=${play.geometries} tex=${play.textures}`);
    add('画质 ultra 后处理链生效', play.quality === 'ultra' && play.flags.ssao === true && play.flags.bloom === true && play.flags.smaa === true, JSON.stringify(play.flags));
    add('应用 errors 全程为空', play.errors.length === 0, JSON.stringify(play.errors));
    add('页面零未捕获异常、零 console error', exceptions.length === 0 && consoleErrors.length === 0, JSON.stringify({ exceptions, consoleErrors }));
    add('无失败网络请求', loadingFailed.length === 0, JSON.stringify(loadingFailed.slice(0, 3)));
    add('单文件 ≤ 20 MB 硬上限', statSync(filePath).size <= LIMITS.hard, `${(statSync(filePath).size / MB).toFixed(2)} MB`);

    const ok = checks.every((c) => c.ok);
    console.log(`[single] verify ${ok ? 'PASS' : 'FAIL'} ${checks.filter((c) => c.ok).length}/${checks.length} — ${checks.map((c) => `${c.ok ? '✓' : '✗'} ${c.name}`).join(' | ')}`);
    return { ok, mode: 'file://', browser: browserVersion, loadMs, firstScreenMs: readyPerf, boot, play, exceptions, consoleErrors, externalRequests, loadingFailed, checks };
  } finally {
    conn?.close();
    try { edge.proc.kill(); } catch { /* ignore */ }
    await sleep(250);
    try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------
async function main() {
  const report = await buildSingleFile();
  const sizeOk = report.bytes <= LIMITS.soft ? 'ok' : report.bytes <= LIMITS.hard ? 'warn' : 'fail';
  if (report.bytes > LIMITS.hard) {
    console.error(`[single] 超出硬上限 ${(LIMITS.hard / MB).toFixed(0)} MB（${(report.bytes / MB).toFixed(2)} MB）—— 禁止单文件导出，改导出 PWA 套件`);
  } else if (report.bytes > LIMITS.soft) {
    console.warn(`[single] 超出目标 ${(LIMITS.soft / MB).toFixed(0)} MB（${(report.bytes / MB).toFixed(2)} MB），硬上限 ${(LIMITS.hard / MB).toFixed(0)} MB 内允许`);
  }
  if (!noVerify) {
    try {
      report.verify = await verifySingleFile(outPath);
    } catch (error) {
      report.verify = { ok: false, error: String(error?.message ?? error) };
      console.error('[single] verify FATAL', report.verify.error);
    }
  }
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`[single] report → ${path.relative(root, reportPath).split(path.sep).join('/')}`);
  console.log(`[single] summary size=${sizeOk} (${(report.bytes / MB).toFixed(2)} MB, soft ${(LIMITS.soft / MB).toFixed(0)} / hard ${(LIMITS.hard / MB).toFixed(0)}) verify=${report.verify ? (report.verify.ok ? 'PASS' : 'FAIL') : 'skipped'}`);
  if (sizeOk === 'fail' || (report.verify && !report.verify.ok)) process.exitCode = 1;
}

main().catch((error) => {
  try { rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
  console.error('[single] FATAL', error?.stack ?? error);
  process.exit(2);
});