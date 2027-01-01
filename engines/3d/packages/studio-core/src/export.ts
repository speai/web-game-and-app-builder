// 导出内核：把「已构建的模板 bundle + GameConfig」组装成三种成品（PWA zip / 静态站点 zip / 单文件 HTML）。
// 与 Node 侧 scripts/single-file.mjs / *-package.mjs 同一规范：同样 ≤ 15MB 目标 / ≤ 20MB 硬上限，同样内联 shim。
// 纯函数（不读文件系统）：Studio 在浏览器里取 bundle 后直接调用；单测用假 bundle 验证产物结构。

import { configDigest, type GameConfig } from './config.js';
import { GENERATOR_NAME } from './config.js';
import { getTemplate, type TemplateSlug } from './templates.js';
import {
  buildGameConfigJs,
  buildLicensesHtml,
  buildLicensesJson,
  buildReadmeTxt,
  buildWhitelabelCss,
  rewriteIndexHtml,
  rewriteManifest,
  type LicenseMeta,
} from './whitelabel.js';
import { buildZip, ZIP_FIXED_MTIME, type ZipResult } from './zip.js';

export const EXPORT_LIMITS = {
  singleSoftBytes: 15 * 1024 * 1024,
  singleHardBytes: 20 * 1024 * 1024,
  zipSoftBytes: 13 * 1024 * 1024,
  zipHardBytes: 16 * 1024 * 1024,
} as const;

export type ExportForm = 'pwa' | 'static' | 'single';

export interface BundleFile {
  path: string;
  data: Uint8Array;
}

export interface TemplateBundle {
  slug: TemplateSlug;
  version: string;
  /** 正常 vite build 产出的 dist/index.html 文本（预览用） */
  html: string;
  /** inlineDynamicImports 入口 JS 文本（单文件导出用） */
  js: string;
  /** 入口 CSS 文本（单文件导出用） */
  css: string;
  /** dist 内全部文件（rel 路径 → 字节） */
  files: readonly BundleFile[];
}

export interface IconOverride {
  'icons/icon-192.png'?: Uint8Array;
  'icons/icon-512.png'?: Uint8Array;
  'icons/icon-maskable-512.png'?: Uint8Array;
  'icons/apple-touch-icon.png'?: Uint8Array;
}

export interface ExportOptions {
  version: string;
  exportedAt?: string;
  /** 自定义图标（Studio 由上传图生成 192 / 512 / maskable / apple-touch 四张 PNG） */
  icons?: IconOverride;
  /** 随包附带的完整法律文本（Studio 从 /legal/ 读取） */
  legal?: { license?: string; notices?: string };
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesOf(text: string): Uint8Array {
  return encoder.encode(text);
}

function textOf(data: Uint8Array): string {
  return decoder.decode(data);
}

function mimeFor(path: string): string {
  const ext = path.slice(path.lastIndexOf('.')).toLowerCase();
  switch (ext) {
    case '.glb':
      return 'model/gltf-binary';
    case '.mp3':
      return 'audio/mpeg';
    case '.mp4':
      return 'video/mp4';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.svg':
      return 'image/svg+xml';
    case '.json':
      return 'application/json';
    case '.webmanifest':
      return 'application/manifest+json';
    case '.ktx2':
      return 'image/ktx2';
    case '.gltf':
      return 'model/gltf+json';
    default:
      return 'application/octet-stream';
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) bin += String.fromCharCode(...bytes.subarray(i, i + step));
  return btoa(bin);
}

function dataUri(path: string, bytes: Uint8Array): string {
  return `data:${mimeFor(path)};base64,${bytesToBase64(bytes)}`;
}

const EXPORT_ROOT_FILES = new Set(['licenses.html', 'licenses.json', 'README.txt']);

/** Studio 导出：过场视频 / 外观槽位固定打包路径（PWA / 静态为实体文件，单文件内联 data URI）。 */
export const STUDIO_SELECTED_INTRO_PATH = 'assets/video/studio-selected-intro.mp4';
export const STUDIO_SELECTED_OUTRO_PATH = 'assets/video/studio-selected-outro.mp4';
export const STUDIO_SELECTED_TRANSITION_PATH = 'assets/video/studio-selected-transition.mp4';
export const STUDIO_SELECTED_THEME_TEXTURE_PATH = 'assets/ui/studio-selected-theme-texture.jpg';
export const STUDIO_SELECTED_MODEL_PREVIEW_PATH = 'assets/ui/studio-selected-model.webp';
export const STUDIO_SELECTED_MODEL_PATH = 'assets/models/studio-selected-model.glb';
/**
 * 素材库专用源文件：模板 public 里的过场视频 / 模型预览只作为素材库可选项（Studio 面板预览 / 导出自选时另存为
 * studio-selected-*），默认导出（PWA / 静态 / 单文件）一律不携带，避免每款成品无谓增大。
 */
export const EXPORT_LIBRARY_ONLY_FILES = new Set([
  'assets/video/intro.mp4',
  'assets/video/intro-master.mp4',
  'assets/video/outro.mp4',
  'assets/video/transition.mp4',
]);
const LIBRARY_ONLY_MODEL_PREVIEW = /^assets\/ui\/model-[a-z0-9-]+\.webp$/;
export function isExportLibraryOnlyFile(path: string): boolean {
  return EXPORT_LIBRARY_ONLY_FILES.has(path) || LIBRARY_ONLY_MODEL_PREVIEW.test(path);
}

/** 外观层来源：PWA / 静态包为相对路径，单文件为 data URI。 */
export interface AppearanceRenderSources {
  intro?: { src: string; poster?: string };
  outro?: { src: string; poster?: string };
  transition?: { src: string; poster?: string };
  themeTexture?: string;
  model?: { preview: string; alt?: string };
}

interface ZipFileOut {
  name: string;
  data: Uint8Array;
}

/** 组装 PWA / 静态站点 zip 的文件清单（未压缩）；单文件导出不走这里。 */
export function planZipFiles(bundle: TemplateBundle, config: GameConfig, form: 'pwa' | 'static', opts: ExportOptions): ZipFileOut[] {
  if (!getTemplate(bundle.slug)) throw new RangeError(`unknown template: ${bundle.slug}`);
  if (config.template !== bundle.slug) throw new RangeError(`config template ${config.template} does not match bundle ${bundle.slug}`);
  const meta: LicenseMeta = { version: opts.version, exportedAt: opts.exportedAt };
  const swEnabled = form === 'pwa';
  const effective: GameConfig = { ...config, publish: { sw: swEnabled } };
  const skip = new Set<string>(EXPORT_ROOT_FILES);
  if (form === 'static') {
    skip.add('sw.js');
    skip.add('sw-assets.json');
  }
  const iconOverride = opts.icons ?? {};
  const hasBundleFile = (p: string) => bundle.files.some((f) => f.path.replace(/^\.\//, '') === p);
  const requiredByAsset: Array<[keyof NonNullable<GameConfig['assets']>, string, string]> = [
    ['intro', STUDIO_SELECTED_INTRO_PATH, '片头视频'],
    ['outro', STUDIO_SELECTED_OUTRO_PATH, '片尾视频'],
    ['transition', STUDIO_SELECTED_TRANSITION_PATH, '开局转场视频'],
    ['themeTexture', STUDIO_SELECTED_THEME_TEXTURE_PATH, '主题底纹'],
    ['model', STUDIO_SELECTED_MODEL_PREVIEW_PATH, '3D 摆件预览'],
    ['model', STUDIO_SELECTED_MODEL_PATH, '3D 摆件模型'],
  ];
  for (const [key, path, label] of requiredByAsset) {
    if (effective.assets?.[key] && !hasBundleFile(path)) throw new Error(`${label}素材缺失：${path}`);
  }
  const seen = new Set<string>();
  const out: ZipFileOut[] = [];

  for (const file of bundle.files) {
    const path = file.path.replace(/^\.\//, '');
    if (path.includes('..') || path.startsWith('/')) continue;
    if (skip.has(path) || isExportLibraryOnlyFile(path)) continue;
    let data: Uint8Array;
    if (path === 'index.html') {
      let html = rewriteIndexHtml(textOf(file.data), effective, { version: opts.version });
      html = injectWhitelabelStyle(html, buildWhitelabelCss(bundle.slug, effective));
      const appearance: AppearanceRenderSources = {};
      const poster = './assets/ui/splash-landscape.webp';
      if (effective.assets?.intro) appearance.intro = { src: `./${STUDIO_SELECTED_INTRO_PATH}`, poster };
      if (effective.assets?.outro) appearance.outro = { src: `./${STUDIO_SELECTED_OUTRO_PATH}`, poster };
      if (effective.assets?.transition) appearance.transition = { src: `./${STUDIO_SELECTED_TRANSITION_PATH}`, poster };
      if (effective.assets?.themeTexture) appearance.themeTexture = `./${STUDIO_SELECTED_THEME_TEXTURE_PATH}`;
      if (effective.assets?.model) appearance.model = { preview: `./${STUDIO_SELECTED_MODEL_PREVIEW_PATH}`, alt: '3D 收藏摆件' };
      html = injectAppearanceLayers(html, appearance);
      data = bytesOf(html);
    } else if (path === 'manifest.webmanifest') {
      let manifest: Record<string, unknown> = {};
      try {
        manifest = JSON.parse(textOf(file.data)) as Record<string, unknown>;
      } catch {
        manifest = {};
      }
      const rewritten = rewriteManifest(manifest, effective);
      data = bytesOf(`${JSON.stringify(rewritten, null, 2)}\n`);
    } else if (path === 'game-config.js') {
      data = bytesOf(buildGameConfigJs(effective));
    } else if (path === 'sw-assets.json') {
      // 1.2.0-β：素材库自选附加文件（如 studio-selected.mp3）不在应用构建期 sw-assets.json 里，导出时补进预缓存清单，离线可用
      try {
        const list = JSON.parse(textOf(file.data)) as unknown;
        if (Array.isArray(list)) {
          const urls = list as string[];
          for (const f of bundle.files) {
            const p = f.path.replace(/^\.\//, '');
            if (!p.startsWith('assets/') || p.endsWith('.map') || isExportLibraryOnlyFile(p)) continue;
            const rel = `./${p}`;
            if (!urls.includes(rel)) urls.push(rel);
          }
          data = bytesOf(`${JSON.stringify(urls, null, 2)}\n`);
        } else {
          data = file.data;
        }
      } catch {
        data = file.data;
      }
    } else if (iconOverride[path as keyof IconOverride]) {
      data = iconOverride[path as keyof IconOverride]!;
    } else {
      data = file.data;
    }
    seen.add(path);
    out.push({ name: path, data });
  }

  if (!seen.has('game-config.js')) out.push({ name: 'game-config.js', data: bytesOf(buildGameConfigJs(effective)) });
  for (const [path, data] of Object.entries(iconOverride)) {
    if (data && !seen.has(path)) out.push({ name: path, data });
  }
  out.push({ name: 'licenses.html', data: bytesOf(buildLicensesHtml(effective, meta)) });
  out.push({ name: 'licenses.json', data: bytesOf(`${JSON.stringify(buildLicensesJson(effective, meta), null, 2)}\n`) });
  out.push({ name: 'README.txt', data: bytesOf(buildReadmeTxt(effective, meta, form)) });
  if (opts.legal?.license) out.push({ name: 'LICENSE', data: bytesOf(opts.legal.license) });
  if (opts.legal?.notices) out.push({ name: 'THIRD_PARTY_NOTICES.md', data: bytesOf(opts.legal.notices) });
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

export async function buildZipExport(bundle: TemplateBundle, config: GameConfig, form: 'pwa' | 'static', opts: ExportOptions): Promise<{ zip: ZipResult; files: ZipFileOut[]; base: string }> {
  const files = planZipFiles(bundle, config, form, opts);
  const zip = await buildZip(files.map((f) => ({ name: f.name, data: f.data, mtime: ZIP_FIXED_MTIME })));
  return { zip, files, base: `${bundle.slug}-${configDigest(config)}-${form}` };
}

export function injectWhitelabelStyle(html: string, css: string): string {
  const tag = `<style id="g3d-whitelabel">\n${css}\n</style>`;
  if (/<style\s+id="g3d-whitelabel">[\s\S]*?<\/style>/i.test(html)) return html.replace(/<style\s+id="g3d-whitelabel">[\s\S]*?<\/style>/i, () => tag);
  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, () => `  ${tag}\n  </head>`);
  return `${tag}\n${html}`;
}

/**
 * 片头视频层（1.2.0-β/rc）：导出物在 <body> 顶部注入一个全屏 <video> 开场层，
 * 静音自动播放、可点击「跳过」/ Esc / 视频结束 / 播放失败立即隐藏；遵守 prefers-reduced-motion；
 * 切后台自动暂停、回前台继续；不修改 20 款模板各自运行时，所有白标导出物统一生效。
 * src 在 PWA / 静态包为相对路径，在单文件里为 data:video/mp4;base64,...。
 */
export function injectIntroLayer(html: string, src: string, poster?: string): string {
  const clean = html.replace(/<div\s+id="g3d-intro-layer"[\s\S]*?<\/script>\s*/i, '');
  const posterAttr = poster ? ` poster="${poster}"` : '';
  const layer = `<style id="g3d-intro-style">
#g3d-intro-layer{position:fixed;inset:0;z-index:99999;background:#05070f;display:grid;place-items:center;overflow:hidden;opacity:1;transition:opacity .36s ease}
#g3d-intro-layer.is-hiding{opacity:0;pointer-events:none}
#g3d-intro-layer video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:radial-gradient(circle at 50% 45%,#101827 0%,#05070f 75%);cursor:pointer}
#g3d-intro-skip{position:absolute;right:max(16px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));z-index:2;appearance:none;border:1px solid rgba(255,255,255,.42);border-radius:999px;background:rgba(8,10,20,.56);color:#fff;font:600 13px/1 system-ui,-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;letter-spacing:.06em;padding:10px 16px;cursor:pointer;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
#g3d-intro-skip:hover,#g3d-intro-skip:focus-visible{background:rgba(255,255,255,.2);outline:none;border-color:#fff}
@media (prefers-reduced-motion:reduce){#g3d-intro-layer{display:none!important}}
</style>
<div id="g3d-intro-layer" role="region" aria-label="开场视频">
  <video id="g3d-intro-video" muted playsinline preload="auto"${posterAttr} src="${src}" aria-label="开场视频画面"></video>
  <button id="g3d-intro-skip" type="button" aria-label="跳过开场视频">跳过开场 ›</button>
</div>
<script id="g3d-intro-script">
(function () {
  var l = document.getElementById('g3d-intro-layer');
  if (!l) return;
  var v = document.getElementById('g3d-intro-video');
  var skip = document.getElementById('g3d-intro-skip');
  var done = false;
  var reduce = false;
  try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
  function finish() {
    if (done) return;
    done = true;
    try { v && v.pause(); } catch (e) {}
    if (reduce) { if (l.parentNode) l.parentNode.removeChild(l); return; }
    l.className = l.className ? l.className + ' is-hiding' : 'is-hiding';
    setTimeout(function () { if (l.parentNode) l.parentNode.removeChild(l); }, 380);
  }
  if (reduce || !v) { finish(); return; }
  skip && skip.addEventListener('click', function (ev) { ev.preventDefault(); finish(); });
  v.addEventListener('ended', finish);
  v.addEventListener('error', finish);
  v.addEventListener('click', function () { if (v.paused && !done) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' || ev.key === 'Esc') finish(); });
  document.addEventListener('visibilitychange', function () {
    if (done) return;
    if (document.hidden) { try { v.pause(); } catch (e) {} }
    else { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  });
  var started = v.play();
  if (started && started.catch) started.catch(function () {});
  setTimeout(function () { if (!done && v.readyState < 2) finish(); }, 8000);
})();
</script>`;
  if (/<body[^>]*>/i.test(clean)) return clean.replace(/<body[^>]*>/i, (m) => `${m}\n${layer}`);
  return `${layer}\n${clean}`;
}

/**
 * 主题底纹层（1.2.0-rc）：注入 CSS 变量 --g3d-theme-texture，让结算/暂停/设置弹窗背板与开场/片尾层使用所选底纹；
 * 默认不改游戏场景贴图，避免破坏 PBR 法线与玩法材质。
 */
/** 主题底纹层（1.2.0-rc）：把所选底纹设为 CSS 变量并覆盖所有可见对话框 / 结算面板与开场 / 片尾层背板。 */
export function injectThemeLayer(html: string, textureUrl: string): string {
  const clean = html.replace(/\s*<style\s+id="g3d-theme-style">[\s\S]*?<\/style>\s*/i, '');
  const style = `<style id="g3d-theme-style">
:root{--g3d-theme-texture:url("${textureUrl}")}
body .g3d-dialog-backdrop{background-image:linear-gradient(180deg,rgba(4,8,18,.72),rgba(4,8,18,.88)),var(--g3d-theme-texture)!important;background-size:cover!important;background-position:center!important;background-repeat:no-repeat!important}
#g3d-intro-layer,#g3d-outro-layer{background-image:linear-gradient(180deg,rgba(4,8,18,.52),rgba(4,8,18,.78)),var(--g3d-theme-texture)!important;background-size:cover!important;background-position:center!important;background-repeat:no-repeat!important}
</style>`;
  if (/<\/head>/i.test(clean)) return clean.replace(/<\/head>/i, () => `${style}\n</head>`);
  return `${style}\n${clean}`;
}

/**
 * 外观层通用桥（1.2.0-rc）：监听页面 DOM，把所有「当前可见」的模态对话框（role="dialog" / aria-modal="true"）
 * 标记为 .g3d-dialog-backdrop 并在 <html> 上切换 .g3d-overlay-open；隐藏时移除标记。
 * 主题底纹据此铺到真实弹窗/结算面板，3D 摆件徽章据此在真实弹窗打开时显示（不依赖模板各自实现）。
 */
export function injectOverlayBridge(html: string): string {
  const clean = html.replace(/\s*<script\s+id="g3d-overlay-bridge">[\s\S]*?<\/script>/i, '');
  const script = `<script id="g3d-overlay-bridge">
(function () {
  var SEL = '[role="dialog"],[aria-modal="true"],.g3d-dialog-backdrop';
  var marked = [];
  function visible(el) {
    if (!el || el.hidden) return false;
    // 不按 opacity 判隐藏：模板弹窗常用 opacity:0 起始的入场动画（如 .hop-sheet-card 0.22s），弹窗刚插入 DOM 时 opacity 仍为 0，
    // 若因此忽略它就会漏标且动画结束无 DOM 变更不再重扫；display/visibility/尺寸为 0 才是真隐藏。
    if (typeof el.checkVisibility === 'function') {
      try { if (!el.checkVisibility({ checkVisibilityCSS: true })) return false; } catch (e) {}
    }
    var cs = window.getComputedStyle ? getComputedStyle(el) : null;
    if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
    var r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    return !!r && r.width > 0 && r.height > 0;
  }
  function scan() {
    var list = document.querySelectorAll(SEL);
    var open = false, active = [];
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (visible(el)) {
        open = true;
        active.push(el);
        if (!el.classList.contains('g3d-dialog-backdrop')) el.classList.add('g3d-dialog-backdrop');
      }
    }
    for (var j = 0; j < marked.length; j++) {
      if (active.indexOf(marked[j]) === -1) marked[j].classList.remove('g3d-dialog-backdrop');
    }
    marked = active;
    if (document.documentElement) document.documentElement.classList.toggle('g3d-overlay-open', open);
  }
  // 用 setTimeout 批处理（16ms 去抖）而非 requestAnimationFrame：弹窗可能在后台标签 / 无头环境里打开，rAF 会被节流或暂停，setTimeout 在可见与后台都能可靠触发
  var timer = 0;
  function schedule() {
    if (timer) return;
    timer = setTimeout(function () { timer = 0; scan(); }, 16);
  }
  function bind() {
    if (!document.body || typeof MutationObserver !== 'function') return;
    new MutationObserver(schedule).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class', 'style', 'role', 'aria-modal', 'aria-hidden', 'open'] });
    window.addEventListener('resize', schedule);
    scan();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind); else bind();
})();
</script>`;
  if (/<body[^>]*>/i.test(clean)) return clean.replace(/<body[^>]*>/i, (m) => `${m}\n${script}`);
  return `${script}\n${clean}`;
}

/**
 * 片尾视频层（1.2.0-rc）：结算弹窗出现（#app[data-result] 或 data-phase="result"）时自动播放 3 秒致谢片尾，
 * 可点击「跳过片尾」/ Esc / 视频结束 / 播放失败立即收回；遵守 prefers-reduced-motion；每轮结算只播一次；
 * 也支持 window.dispatchEvent(new Event('g3d:outro')) 手动播放（无结算状态的沙盒模板用）。
 */
export function injectOutroLayer(html: string, src: string, poster?: string): string {
  const clean = html
    .replace(/\s*<style\s+id="g3d-outro-style">[\s\S]*?<\/style>/i, '')
    .replace(/\s*<div\s+id="g3d-outro-layer"[\s\S]*?<\/script>/i, '');
  const posterAttr = poster ? ` poster="${poster}"` : '';
  const layer = `<style id="g3d-outro-style">
#g3d-outro-layer{position:fixed;inset:0;z-index:99998;background:radial-gradient(circle at 50% 45%,#101827 0%,#05070f 75%);display:none;place-items:center;overflow:hidden;opacity:1;transition:opacity .28s ease}
#g3d-outro-layer.is-show{display:grid}
#g3d-outro-layer.is-hiding{opacity:0;pointer-events:none}
#g3d-outro-layer video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:radial-gradient(circle at 50% 45%,#101827 0%,#05070f 75%);cursor:pointer}
#g3d-outro-skip{position:absolute;right:max(16px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));z-index:2;appearance:none;border:1px solid rgba(255,255,255,.42);border-radius:999px;background:rgba(8,10,20,.56);color:#fff;font:600 13px/1 system-ui,-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;letter-spacing:.06em;padding:10px 16px;cursor:pointer;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
#g3d-outro-skip:hover,#g3d-outro-skip:focus-visible{background:rgba(255,255,255,.2);outline:none;border-color:#fff}
@media (prefers-reduced-motion:reduce){#g3d-outro-layer{display:none!important}}
</style>
<div id="g3d-outro-layer" role="region" aria-label="结算片尾">
  <video id="g3d-outro-video" muted playsinline preload="metadata"${posterAttr} src="${src}" aria-label="结算片尾画面"></video>
  <button id="g3d-outro-skip" type="button" aria-label="跳过片尾视频">跳过片尾 ›</button>
</div>
<script id="g3d-outro-script">
(function () {
  var l = document.getElementById('g3d-outro-layer');
  if (!l) return;
  var v = document.getElementById('g3d-outro-video');
  var skip = document.getElementById('g3d-outro-skip');
  var reduce = false;
  try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
  var showing = false, lastKey = null, guard = null;
  function finish() {
    if (!showing) return;
    showing = false;
    try { if (v) v.pause(); } catch (e) {}
    if (guard) { clearTimeout(guard); guard = null; }
    l.className = 'is-hiding';
    setTimeout(function () {
      if (showing) return;
      l.className = '';
      try { if (v) v.currentTime = 0; } catch (e) {}
    }, 300);
  }
  function start(force) {
    if (reduce || showing || !v) return;
    var app = document.getElementById('app');
    var key = force ? 'manual' : app ? (app.getAttribute('data-result') || (app.getAttribute('data-phase') === 'result' ? 'result' : '')) : '';
    if (!key) return;
    if (!force && key === lastKey) return;
    lastKey = key;
    showing = true;
    l.className = 'is-show';
    try { v.currentTime = 0; } catch (e) {}
    if (guard) clearTimeout(guard);
    guard = setTimeout(function () { if (showing && v.readyState < 2) finish(); }, 8000);
    var p = v.play();
    if (p && p.catch) p.catch(function () { finish(); });
  }
  skip && skip.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); finish(); });
  v && v.addEventListener('ended', finish);
  v && v.addEventListener('error', finish);
  v && v.addEventListener('click', function () { if (showing && v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } });
  document.addEventListener('keydown', function (ev) { if (showing && (ev.key === 'Escape' || ev.key === 'Esc')) finish(); });
  document.addEventListener('visibilitychange', function () {
    if (!showing || !v) return;
    if (document.hidden) { try { v.pause(); } catch (e) {} }
    else { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  });
  function sync() {
    var app = document.getElementById('app');
    if (!app) return;
    var key = app.getAttribute('data-result') || (app.getAttribute('data-phase') === 'result' ? 'result' : '');
    if (!key) { lastKey = null; return; }
    if (key !== lastKey) start(false);
  }
  function bind() {
    var app = document.getElementById('app');
    if (app && window.MutationObserver) new MutationObserver(sync).observe(app, { attributes: true, attributeFilter: ['data-result', 'data-phase'] });
    sync();
  }
  window.addEventListener('g3d:outro', function () { start(true); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind); else bind();
})();
</script>`;
  if (/<body[^>]*>/i.test(clean)) return clean.replace(/<body[^>]*>/i, (m) => `${m}\n${layer}`);
  return `${layer}\n${clean}`;
}

/**
 * 开局转场视频层（1.2.0-rc）：从菜单/引导进入对局（#app data-phase 首次变为 playing）时叠加一次 2–3 秒转场，
 * 不拦截输入（pointer-events:none）；结束 / 2.6 秒上限 / 播放失败自动收层；遵守 prefers-reduced-motion；
 * 支持 window.dispatchEvent(new Event('g3d:transition')) 手动触发。
 */
export function injectTransitionLayer(html: string, src: string, poster?: string): string {
  const clean = html
    .replace(/\s*<style\s+id="g3d-transition-style">[\s\S]*?<\/style>/i, '')
    .replace(/\s*<div\s+id="g3d-transition-layer"[\s\S]*?<\/script>/i, '');
  const posterAttr = poster ? ` poster="${poster}"` : '';
  const layer = `<style id="g3d-transition-style">
#g3d-transition-layer{position:fixed;inset:0;z-index:99997;pointer-events:none;display:none;place-items:center;overflow:hidden;background:#05070f;opacity:0;transition:opacity .22s ease}
#g3d-transition-layer.is-show{display:grid;opacity:1}
#g3d-transition-layer.is-hiding{opacity:0}
#g3d-transition-layer video{width:100%;height:100%;object-fit:cover;pointer-events:none}
@media (prefers-reduced-motion:reduce){#g3d-transition-layer{display:none!important}}
</style>
<div id="g3d-transition-layer" aria-hidden="true">
  <video id="g3d-transition-video" muted playsinline preload="auto"${posterAttr} src="${src}"></video>
</div>
<script id="g3d-transition-script">
(function () {
  var l = document.getElementById('g3d-transition-layer');
  if (!l) return;
  var v = document.getElementById('g3d-transition-video');
  var reduce = false;
  try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
  var showing = false, lastPhase = null, guard = null;
  function finish() {
    if (!showing) return;
    showing = false;
    if (guard) { clearTimeout(guard); guard = null; }
    try { if (v) v.pause(); } catch (e) {}
    l.className = 'is-hiding';
    setTimeout(function () { if (!showing) l.className = ''; }, 240);
  }
  function start() {
    if (reduce || showing || !v) return;
    showing = true;
    l.className = 'is-show';
    try { v.currentTime = 0; } catch (e) {}
    if (guard) clearTimeout(guard);
    guard = setTimeout(finish, 2600);
    var p = v.play();
    if (p && p.catch) p.catch(function () { finish(); });
  }
  v && v.addEventListener('ended', finish);
  v && v.addEventListener('error', finish);
  function sync() {
    var app = document.getElementById('app');
    if (!app) return;
    var phase = app.getAttribute('data-phase') || '';
    if (phase === 'playing' && lastPhase !== 'playing' && lastPhase !== 'paused') start();
    lastPhase = phase;
  }
  function bind() {
    var app = document.getElementById('app');
    if (app && window.MutationObserver) new MutationObserver(sync).observe(app, { attributes: true, attributeFilter: ['data-phase'] });
    sync();
  }
  window.addEventListener('g3d:transition', function () { start(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind); else bind();
})();
</script>`;
  if (/<body[^>]*>/i.test(clean)) return clean.replace(/<body[^>]*>/i, (m) => `${m}\n${layer}`);
  return `${layer}\n${clean}`;
}

/**
 * 3D 收藏摆件徽章（1.2.0-rc）：在结算/暂停/设置弹窗与片尾层打开时，于右下角展示所选 3D 摆件的 Blender 渲染徽章；
 * 纯装饰、pointer-events:none，不遮挡弹窗按钮。所选 GLB 随导出包附带（assets/models/studio-selected-model.glb）。
 */
export function injectModelBadge(html: string, previewUrl: string, alt?: string): string {
  const safeAlt = String(alt ?? '3D 收藏摆件').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const clean = html
    .replace(/\s*<style\s+id="g3d-model-style">[\s\S]*?<\/style>/i, '')
    .replace(/\s*<div\s+id="g3d-model-badge"[\s\S]*?<\/div>/i, '');
  const layer = `<style id="g3d-model-style">
#g3d-model-badge{position:fixed;right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));z-index:99996;width:92px;height:92px;border-radius:24px;background:radial-gradient(circle at 50% 32%,rgba(34,48,86,.82),rgba(6,10,20,.92));border:1px solid rgba(255,255,255,.24);box-shadow:0 12px 30px rgba(0,0,0,.42);display:grid;place-items:center;opacity:0;transform:translateY(8px) scale(.96);transition:opacity .25s ease,transform .25s ease;pointer-events:none;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
#g3d-model-badge img{width:80%;height:80%;object-fit:contain;filter:drop-shadow(0 6px 10px rgba(0,0,0,.45))}
body:has(.g3d-dialog-backdrop) #g3d-model-badge,body.g3d-overlay-open #g3d-model-badge,body:has(#g3d-outro-layer.is-show) #g3d-model-badge{opacity:1;transform:none}
@media (max-width:480px){#g3d-model-badge{width:70px;height:70px;border-radius:18px}}
@media (prefers-reduced-motion:reduce){#g3d-model-badge{transition:none}}
</style>
<div id="g3d-model-badge" aria-hidden="true"><img src="${previewUrl}" alt="${safeAlt}" /></div>`;
  if (/<body[^>]*>/i.test(clean)) return clean.replace(/<body[^>]*>/i, (m) => `${m}\n${layer}`);
  return `${layer}\n${clean}`;
}

/** 组合注入所有外观层（主题底纹 / 片头 / 片尾 / 转场 / 3D 摆件徽章）。 */
export function injectAppearanceLayers(html: string, sources: AppearanceRenderSources): string {
  let out = html;
  if (sources.themeTexture) out = injectThemeLayer(out, sources.themeTexture);
  if (sources.intro) out = injectIntroLayer(out, sources.intro.src, sources.intro.poster);
  if (sources.outro) out = injectOutroLayer(out, sources.outro.src, sources.outro.poster);
  if (sources.transition) out = injectTransitionLayer(out, sources.transition.src, sources.transition.poster);
  if (sources.model?.preview) out = injectModelBadge(out, sources.model.preview, sources.model.alt);
  if (sources.themeTexture || sources.model?.preview) out = injectOverlayBridge(out);
  return out;
}

// ---------------------------------------------------------------------------
// 单文件 HTML 组装（浏览器端，等价于 scripts/single-file.mjs 的产物结构）
// ---------------------------------------------------------------------------

function escapeInlineJs(js: string): { code: string; escapedScriptClose: number } {
  const htmlOpen = (js.match(/<!--/g) ?? []).length;
  if (htmlOpen > 0) throw new Error(`入口 JS 含 ${htmlOpen} 处 "<!--"，无法安全内联`);
  const tagClose = (js.match(/<\/script/gi) ?? []).length;
  return { code: js.replace(/<\/script/gi, '<\\/script'), escapedScriptClose: tagClose };
}

function escapeInlineCss(css: string): string {
  const tagClose = (css.match(/<\/style/gi) ?? []).length;
  if (tagClose > 0) throw new Error(`CSS 含 ${tagClose} 处 "</style"，无法安全内联`);
  return css;
}

function buildSingleShim(payload: { assets: Record<string, { mime: string; b64: string; gz?: number }>; manifest: string; meta: Record<string, unknown>; config: unknown }): string {
  const json = JSON.stringify(payload).replace(/</g, '\\u003c');
  return `<script>
/* 3d-game-generator · Studio single-file runtime shim（必须在入口模块之前执行） */
(function () {
  var M = ${json};
  window.__GAME_CONFIG__ = M.config;
  var keys = Object.keys(M.assets);
  window.__G3D_SINGLE_FILE__ = { version: M.meta.version, template: M.meta.template, brand: M.meta.brand, digest: M.meta.digest, assetCount: keys.length, files: M.meta.files, embeddedBytes: M.meta.embeddedBytes };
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

// 与 scripts/single-file.mjs 相同的无损 gzip 内联规则：几何 / JSON / WASM 压缩；图片与音频保持原始字节（__G3D_SINGLE_ASSET_URI__ 需同步 data URI）
const SINGLE_GZIP_EXT = new Set(['.glb', '.gltf', '.bin', '.json', '.wasm', '.ktx2']);
// 图标与启动屏已在 HTML/JS 里内联为 data URI，不再重复进入 shim 资产表（与 CLI 单文件一致，约省 1.4MB）。
const SINGLE_DATA_URI_FILES = new Set(['icons/icon-192.png', 'icons/apple-touch-icon.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'assets/ui/splash-portrait.webp', 'assets/ui/splash-landscape.webp', STUDIO_SELECTED_INTRO_PATH, STUDIO_SELECTED_OUTRO_PATH, STUDIO_SELECTED_TRANSITION_PATH, STUDIO_SELECTED_THEME_TEXTURE_PATH, STUDIO_SELECTED_MODEL_PREVIEW_PATH]);

async function gzipForSingle(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream !== 'function' || typeof DecompressionStream !== 'function') return null;
  try {
    const buf = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buf).set(bytes);
    const stream = new Blob([buf]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

function isSingleInlineAsset(path: string): boolean {
  if (path === 'index.html' || path === 'sw.js' || path === 'sw-assets.json' || path === 'manifest.webmanifest' || path === 'game-config.js') return false;
  if (EXPORT_ROOT_FILES.has(path)) return false;
  if (path.endsWith('.map')) return false;
  if (/^assets\/.*\.(?:js|css)$/i.test(path)) return false;
  if (SINGLE_DATA_URI_FILES.has(path)) return false;
  if (isExportLibraryOnlyFile(path)) return false;
  return true;
}

export interface SingleHtmlResult {
  html: string;
  bytes: number;
  stats: { jsBytes: number; cssBytes: number; embeddedFiles: number; embeddedBytes: number; gzipFiles: number; gzipPackedBytes: number; escapedScriptClose: number };
}

/**
 * 从 bundle 组装单文件（file:// 可直接打开）：等价于 CLI single-file 的产物结构，
 * 但入口 JS/CSS 来自预构建的 inlineDynamicImports 产物（bundle.js / bundle.css）。
 * 1.0.1 起：对 GLB / MP3 / JSON / WASM 等大体积可压缩资产做无损 gzip 内联（DecompressionStream 在 shim 内解码），
 * 图片保持原始字节以支持 __G3D_SINGLE_ASSET_URI__ data URI；字节解压后与原资产逐位一致。
 */
export async function buildSingleHtmlFromBundle(bundle: TemplateBundle, config: GameConfig, opts: ExportOptions): Promise<SingleHtmlResult> {
  if (!getTemplate(bundle.slug)) throw new RangeError(`unknown template: ${bundle.slug}`);
  if (config.template !== bundle.slug) throw new RangeError(`config template ${config.template} does not match bundle ${bundle.slug}`);
  const meta: LicenseMeta = { version: opts.version, exportedAt: opts.exportedAt };
  const effective: GameConfig = { ...config, publish: { sw: false } };
  const iconOverride = opts.icons ?? {};

  const fileMap = new Map<string, Uint8Array>();
  for (const f of bundle.files) fileMap.set(f.path.replace(/^\.\//, ''), f.data);
  for (const [p, data] of Object.entries(iconOverride)) if (data) fileMap.set(p, data);

  // 资产表：public 资产（模型 / 音频 / 贴图 / 启动屏 / 图标）；可压缩类型走无损 gzip
  const assets: Record<string, { mime: string; b64: string; gz?: number }> = {};
  const embedded: { file: string; bytes: number; gzipBytes?: number }[] = [];
  let embeddedBytes = 0;
  let gzipFiles = 0;
  let gzipPackedBytes = 0;
  for (const [path, data] of [...fileMap.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (!isSingleInlineAsset(path)) continue;
    const ext = /\.[a-z0-9]+$/i.exec(path)?.[0].toLowerCase() ?? '';
    const packed = SINGLE_GZIP_EXT.has(ext) ? await gzipForSingle(data) : null;
    if (packed && packed.length < data.length * 0.97) {
      assets[path] = { mime: mimeFor(path), b64: bytesToBase64(packed), gz: 1 };
      embedded.push({ file: path, bytes: data.length, gzipBytes: packed.length });
      gzipFiles += 1;
      gzipPackedBytes += packed.length;
    } else {
      assets[path] = { mime: mimeFor(path), b64: bytesToBase64(data) };
      embedded.push({ file: path, bytes: data.length });
    }
    embeddedBytes += data.length;
  }

  const manifestObj = (() => {
    try {
      return rewriteManifest(JSON.parse(textOf(fileMap.get('manifest.webmanifest') ?? bytesOf('{}'))) as Record<string, unknown>, effective);
    } catch {
      return rewriteManifest({}, effective);
    }
  })();
  const manifestText = `${JSON.stringify(manifestObj, null, 2)}\n`;

  let html = rewriteIndexHtml(bundle.html, effective, opts);
  // 去掉外链资源标签
  html = html.replace(/<link\b[^>]*\brel="modulepreload"[^>]*>\s*/gi, '');
  html = html.replace(/<link\b[^>]*\brel="manifest"[^>]*>\s*/gi, '');
  html = html.replace(/<script\b[^>]*\bsrc="(?:\.\/|\/)?game-config\.js"[^>]*><\/script>\s*/gi, '');

  const icon192 = fileMap.get('icons/icon-192.png');
  const appleIcon = fileMap.get('icons/apple-touch-icon.png');
  const iconUri = icon192 ? dataUri('icons/icon-192.png', icon192) : null;
  const appleUri = appleIcon ? dataUri('icons/apple-touch-icon.png', appleIcon) : null;
  const splashUris: Record<string, string> = {};
  for (const name of ['splash-portrait.webp', 'splash-landscape.webp']) {
    const p = `assets/ui/${name}`;
    const d = fileMap.get(p);
    if (d) splashUris[`./${p}`] = dataUri(p, d);
  }
  if (iconUri) html = html.replace(/<link\b[^>]*\brel="icon"[^>]*>/gi, () => `<link rel="icon" type="image/png" sizes="192x192" href="${iconUri}" />`);
  if (appleUri) html = html.replace(/<link\b[^>]*\brel="apple-touch-icon"[^>]*>/gi, () => `<link rel="apple-touch-icon" href="${appleUri}" />`);

  const cssMatch = /<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/i.exec(html);
  const scriptMatch = /<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"[^>]*><\/script>/i.exec(html);
  if (!scriptMatch) throw new Error('index.html 中未找到入口 module 脚本');
  if (!cssMatch) throw new Error('index.html 中未找到入口样式表');

  const wlCss = buildWhitelabelCss(bundle.slug, effective);
  const cssRaw = escapeInlineCss(`${bundle.css}\n${wlCss}`);
  const jsRaw = bundle.js;
  const { code: jsCode, escapedScriptClose } = escapeInlineJs(jsRaw);
  let jsInline = jsCode;
  if (iconUri) jsInline = jsInline.split('./icons/icon-192.png').join(iconUri);
  if (appleUri) jsInline = jsInline.split('./icons/apple-touch-icon.png').join(appleUri);
  for (const [ref, uri] of Object.entries(splashUris)) jsInline = jsInline.split(ref).join(uri);

  const shim = buildSingleShim({
    assets,
    manifest: manifestText,
    meta: {
      version: opts.version,
      template: bundle.slug,
      brand: config.brand.name,
      digest: configDigest(effective),
      embeddedBytes,
      files: embedded,
    },
    config: effective,
  });
  html = html.replace(cssMatch[0], () => `<style>\n${cssRaw}\n</style>`);
  html = html.replace(scriptMatch[0], () => `${shim}\n<script type="module">\n${jsInline}\n</script>`);
  for (const [ref, uri] of Object.entries(splashUris)) html = html.split(ref).join(uri);
  const appearance: AppearanceRenderSources = {};
  const needData = (path: string, label: string): Uint8Array => {
    const d = fileMap.get(path);
    if (!d) throw new Error(`${label}素材缺失：${path}`);
    return d;
  };
  if (effective.assets?.intro) appearance.intro = { src: dataUri(STUDIO_SELECTED_INTRO_PATH, needData(STUDIO_SELECTED_INTRO_PATH, '片头视频')) };
  if (effective.assets?.outro) appearance.outro = { src: dataUri(STUDIO_SELECTED_OUTRO_PATH, needData(STUDIO_SELECTED_OUTRO_PATH, '片尾视频')) };
  if (effective.assets?.transition) appearance.transition = { src: dataUri(STUDIO_SELECTED_TRANSITION_PATH, needData(STUDIO_SELECTED_TRANSITION_PATH, '开局转场视频')) };
  if (effective.assets?.themeTexture) appearance.themeTexture = dataUri(STUDIO_SELECTED_THEME_TEXTURE_PATH, needData(STUDIO_SELECTED_THEME_TEXTURE_PATH, '主题底纹'));
  if (effective.assets?.model) {
    appearance.model = { preview: dataUri(STUDIO_SELECTED_MODEL_PREVIEW_PATH, needData(STUDIO_SELECTED_MODEL_PREVIEW_PATH, '3D 摆件预览')), alt: '3D 收藏摆件' };
    needData(STUDIO_SELECTED_MODEL_PATH, '3D 摆件模型');
  }
  html = injectAppearanceLayers(html, appearance);
  if (iconUri) {
    html = html.replace(/(<img\b[^>]*\bclass="boot-icon"[^>]*\bsrc=")\.\/icons\/icon-192\.png(")/g, (_m, a: string, b: string) => `${a}${iconUri}${b}`);
  }
  const leftovers = [...html.matchAll(/(?:src|href)="(\.\/(?:assets|icons)\/[^"]+)"/g)].map((m) => m[1]);
  if (leftovers.length > 0) throw new Error(`单文件内联后仍残留外部引用：${leftovers.slice(0, 3).join(', ')}`);
  const comment = singleLicensesComment(effective, meta);
  html = /<\/html>/i.test(html) ? html.replace(/<\/html>/i, () => `${comment}\n</html>`) : `${html}\n${comment}`;

  return {
    html,
    bytes: bytesOf(html).length,
    stats: { jsBytes: jsRaw.length, cssBytes: bundle.css.length, embeddedFiles: embedded.length, embeddedBytes, gzipFiles, gzipPackedBytes, escapedScriptClose },
  };
}

/** 导出产物大小档位（相对契约预算）。 */
export function sizeTier(bytes: number, soft: number, hard: number): 'ok' | 'warn' | 'fail' {
  if (bytes > hard) return 'fail';
  if (bytes > soft) return 'warn';
  return 'ok';
}

/** 单文件导出的许可证摘要页（附在单文件末尾注释里，便于人工核对） */
export function singleLicensesComment(config: GameConfig, meta: LicenseMeta): string {
  const data = buildLicensesJson(config, meta);
  return `<!-- ${GENERATOR_NAME} ${meta.version} · ${config.template} · digest ${String(data.digest)} · code MIT · assets original · models Apache-2.0 -->`;
}