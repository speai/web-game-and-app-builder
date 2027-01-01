// 3D 游戏工坊 · Studio 旗舰版 1.0（0.11.0）
// 四步白标流程：① 选模板 → ② 调玩法 → ③ 挑皮肤 → ④ 起名 / 合规确认 / 导出
// 全程在浏览器本地完成；预览运行真实构建产物，切模板 / 改配置前先调用 __GAME_DESTROY__()。

import './style.css';
import {
  STUDIO_STYLE_PACKS,
  STUDIO_THEMES,
  STYLE_PACK_KEYS,
  TEMPLATES,
  THEME_KEYS,
  configDigest,
  configSummary,
  contrastRatio,
  createDefaultConfig,
  decodeConfigHash,
  deriveAccent,
  describeOption,
  encodeConfigHash,
  exportFileBase,
  getTemplate,
  normalizeConfig,
  normalizeHex,
  parseConfigJson,
  serializeConfig,
  validateConfig,
  type ExportForm,
  type GameConfig,
  type IconOverride,
  type OptionValue,
  type StylePackKey,
  type TemplateManifest,
  type TemplateSlug,
  type ThemeKey,
} from '@games3d/studio-core';
import { STUDIO_VERSION, bytesToBlob, clearBundleCache, loadBundle, loadLegal, triggerDownload } from './bundle.js';
import { MAX_ICON_UPLOAD_BYTES, buildIconsFromFile, revokeIconUrls, type GeneratedIcon } from './icons.js';
import libraryBgmCatalog from './library-bgm.json';
import libraryMediaCatalog from './library-media.json';

// 导出预算的 UI 展示值（与 packages/studio-core/src/export.ts EXPORT_LIMITS 保持一致；导出内核走 @games3d/studio-core/export 懒加载）。
const UI_EXPORT_LIMITS = { singleSoftBytes: 15 * 1024 * 1024, singleHardBytes: 20 * 1024 * 1024, zipSoftBytes: 13 * 1024 * 1024, zipHardBytes: 16 * 1024 * 1024 } as const;

/** 3D 原创素材库 BGM 瘦身索引（由 scripts/build-asset-library.mjs 从 assets-src/library/catalog.json 派生，58 首）：1.2.0-β/rc 全部 20 款模板可自选。 */
interface LibraryItem {
  id: string;
  app: string;
  assetId: string;
  kind: string;
  slot: string;
  file: string;
  bytes: number;
  license: string;
}
const LIBRARY_ITEMS = (libraryBgmCatalog as { items: LibraryItem[] }).items;
const LIBRARY_BGM = LIBRARY_ITEMS;
/** 1.2.0-β/rc：素材库自选 BGM 已接入全部 20 款 3D 模板 */
const BGM_SUPPORTED_COUNT = 20;
/** 个别模板的槽位语义说明（rhythm3d 的 3 首曲目同时驱动谱面关卡，自选配乐只替换菜单 BGM） */
const BGM_SLOT_NOTES: Record<string, string> = {
  rhythm3d: '仅替换菜单循环 BGM；谱面关卡曲目保持原配，避免与节奏谱面错位',
};
const STUDIO_SELECTED_BGM_PATH = 'assets/audio/bgm/studio-selected.mp3';
/** 过场视频 / 外观槽位在导出包中的固定路径（与 studio-core/export.ts 常量保持一致） */
const STUDIO_SELECTED_INTRO_PATH = 'assets/video/studio-selected-intro.mp4';
const STUDIO_SELECTED_OUTRO_PATH = 'assets/video/studio-selected-outro.mp4';
const STUDIO_SELECTED_TRANSITION_PATH = 'assets/video/studio-selected-transition.mp4';
const STUDIO_SELECTED_THEME_TEXTURE_PATH = 'assets/ui/studio-selected-theme-texture.jpg';
const STUDIO_SELECTED_MODEL_PREVIEW_PATH = 'assets/ui/studio-selected-model.webp';
const STUDIO_SELECTED_MODEL_PATH = 'assets/models/studio-selected-model.glb';

/** 素材库外观素材瘦身索引（scripts/build-asset-library.mjs 生成）：图标 20 套 / 启动屏 20 对 / 片头 40 条（轻量+高清）/ 片尾 20 / 转场 20 / 主题底纹 20 / 3D 摆件 20。 */
interface LibraryIconSet {
  id: string;
  app: string;
  appTitle: string;
  preview: string;
  files: { icon192: string; icon512: string; maskable512: string; appleTouch: string };
  bytes: number;
}
interface LibrarySplashPair {
  id: string;
  app: string;
  appTitle: string;
  landscape: string;
  portrait: string;
  bytes: number;
}
interface LibraryVideo {
  id: string;
  app: string;
  assetId: string;
  appTitle: string;
  tier?: string | null;
  file: string;
  bytes: number;
  license: string;
  note?: string;
}
interface LibraryThemeTexture {
  id: string;
  app: string;
  assetId: string;
  appTitle: string;
  label: string;
  file: string;
  bytes: number;
  license: string;
}
interface LibraryModel {
  id: string;
  app: string;
  assetId: string;
  appTitle: string;
  label: string;
  file: string;
  preview: string;
  bytes: number;
  previewBytes: number;
  license: string;
}
const LIBRARY_MEDIA = libraryMediaCatalog as {
  counts: { iconSets: number; splashPairs: number; videos: number; outros: number; transitions: number; themeTextures: number; models: number };
  iconSets: LibraryIconSet[];
  splashPairs: LibrarySplashPair[];
  videos: LibraryVideo[];
  outros: LibraryVideo[];
  transitions: LibraryVideo[];
  themeTextures: LibraryThemeTexture[];
  models: LibraryModel[];
};
const LIBRARY_ICONS = LIBRARY_MEDIA.iconSets ?? [];
const LIBRARY_SPLASHES = LIBRARY_MEDIA.splashPairs ?? [];
const LIBRARY_VIDEOS = LIBRARY_MEDIA.videos ?? [];
const LIBRARY_OUTROS = LIBRARY_MEDIA.outros ?? [];
const LIBRARY_TRANSITIONS = LIBRARY_MEDIA.transitions ?? [];
const LIBRARY_THEME_TEXTURES = LIBRARY_MEDIA.themeTextures ?? [];
const LIBRARY_MODELS = LIBRARY_MEDIA.models ?? [];
function libraryItemById(id: string | null | undefined): LibraryItem | null {
  return id ? LIBRARY_ITEMS.find((it) => it.id === id) ?? null : null;
}
function libraryIconById(id: string | null | undefined): LibraryIconSet | null {
  return id ? LIBRARY_ICONS.find((it) => it.id === id) ?? null : null;
}
function librarySplashById(id: string | null | undefined): LibrarySplashPair | null {
  return id ? LIBRARY_SPLASHES.find((it) => it.id === id) ?? null : null;
}
function libraryVideoById(id: string | null | undefined): LibraryVideo | null {
  return id ? LIBRARY_VIDEOS.find((it) => it.id === id) ?? null : null;
}
function libraryOutroById(id: string | null | undefined): LibraryVideo | null {
  return id ? LIBRARY_OUTROS.find((it) => it.id === id) ?? null : null;
}
function libraryTransitionById(id: string | null | undefined): LibraryVideo | null {
  return id ? LIBRARY_TRANSITIONS.find((it) => it.id === id) ?? null : null;
}
function libraryThemeTextureById(id: string | null | undefined): LibraryThemeTexture | null {
  return id ? LIBRARY_THEME_TEXTURES.find((it) => it.id === id) ?? null : null;
}
function libraryModelById(id: string | null | undefined): LibraryModel | null {
  return id ? LIBRARY_MODELS.find((it) => it.id === id) ?? null : null;
}
function videoTierBadge(tier?: string | null): string {
  return tier === 'master' ? '高清母版 1280×592' : '轻量档 832×384';
}
function assetUrl(app: string, file: string): string {
  return `./games/${app}/${file.split('/').map(encodeURIComponent).join('/')}`;
}
function libraryPreviewUrl(it: LibraryItem): string {
  return assetUrl(it.app, it.file);
}

type StepIndex = 0 | 1 | 2 | 3;
type ExportKind = ExportForm | 'json';
type CategoryFilter = 'all' | 'run' | 'puzzle' | 'arcade' | 'sports';
type StyleCategory = 'favorite' | 'recent' | 'all';

interface LastExport {
  form: ExportKind;
  filename?: string;
  bytes?: number;
  tier?: 'ok' | 'warn' | 'fail';
  at?: string;
  error?: string;
}

interface StudioState {
  step: StepIndex;
  config: GameConfig;
  favorites: string[];
  recent: string[];
  search: string;
  category: CategoryFilter;
  styleCategory: StyleCategory;
  icon: { icons: IconOverride; items: GeneratedIcon[]; sourceName: string; sourceBytes: number; sourceDims: string } | null;
  iconBusy: boolean;
  iconError: string | null;
  compliance: boolean;
  exporting: ExportKind | null;
  lastExport: LastExport | null;
  previewSwitches: number;
  previewDestroyCalls: number;
  previewReady: boolean;
}

const STORAGE_KEY = 'g3d-studio:v1';
const $app = document.getElementById('app') as HTMLElement;
const $rail = document.getElementById('rail') as HTMLElement;
const $workspace = document.getElementById('workspace') as HTMLElement;
const $frame = document.getElementById('pv-frame') as HTMLIFrameElement;
const $phone = document.getElementById('phone-frame') as HTMLElement;
const $pvStatus = document.getElementById('pv-status') as HTMLElement;
const $toast = document.getElementById('toast') as HTMLElement;

const ACCENT_PRESETS = [
  '#ff7a2f', '#ffb347', '#ffd166', '#5fe3ff', '#38e8ff', '#7c9cff', '#b48cff',
  '#ff5fa2', '#e45886', '#12a37f', '#64e3a3', '#e7b34c',
];

function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function charLen(s: string): number {
  return Array.from(s).length;
}

function clampChars(s: string, max: number): string {
  const clean = s.replace(/[\u0000-\u001f\u007f]/g, '');
  const arr = Array.from(clean);
  return arr.length <= max ? clean : arr.slice(0, max).join('');
}

function fmtBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)} MB`;
  return `${(n / 1024).toFixed(1)} KB`;
}

function templateOf(cfg: GameConfig): TemplateManifest {
  return getTemplate(cfg.template)!;
}

function cloneConfig(c: GameConfig): GameConfig {
  return {
    schema: c.schema,
    template: c.template,
    brand: { ...c.brand },
    theme: c.theme,
    stylePack: c.stylePack,
    accent: c.accent,
    options: { ...c.options },
    ...(c.assets ? { assets: { ...c.assets } } : {}),
  };
}

// ---------------------------------------------------------------------------
// 状态初始化与持久化
// ---------------------------------------------------------------------------

function loadPersisted(): { config?: GameConfig; favorites?: string[]; recent?: string[] } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { config?: unknown; favorites?: unknown; recent?: unknown };
    const config = parsed.config ? normalizeConfig(parsed.config) : undefined;
    const valid = new Set<string>(TEMPLATES.map((t) => t.slug));
    const favorites = Array.isArray(parsed.favorites) ? parsed.favorites.filter((x): x is string => typeof x === 'string' && valid.has(x)) : undefined;
    const recent = Array.isArray(parsed.recent) ? parsed.recent.filter((x): x is string => typeof x === 'string' && valid.has(x)) : undefined;
    return { config, favorites, recent };
  } catch {
    return {};
  }
}

function persist(): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ config: cloneConfig(state.config), favorites: state.favorites, recent: state.recent }),
    );
  } catch {
    /* 存储不可用时静默：不影响生成与导出 */
  }
}

const persisted = loadPersisted();
const hashConfig = typeof location.hash === 'string' && location.hash.includes('c=') ? decodeConfigHash(location.hash) : null;
const initialConfig = hashConfig ?? persisted.config ?? createDefaultConfig('lane-runner');

const state: StudioState = {
  step: hashConfig ? 3 : 0,
  config: cloneConfig(initialConfig),
  favorites: persisted.favorites ?? [],
  recent: persisted.recent ?? [],
  search: '',
  category: 'all',
  styleCategory: 'all',
  icon: null,
  iconBusy: false,
  iconError: null,
  compliance: false,
  exporting: null,
  lastExport: null,
  previewSwitches: 0,
  previewDestroyCalls: 0,
  previewReady: false,
};

function setConfig(next: GameConfig, opts: { preview?: boolean | 'now'; persistNow?: boolean } = {}): void {
  state.config = normalizeConfig(next);
  if (opts.persistNow !== false) persist();
  updateChrome();
  if (opts.preview === 'now') loadPreview();
  else if (opts.preview !== false) schedulePreview();
}

// ---------------------------------------------------------------------------
// Toast
// ---------------------------------------------------------------------------

let toastTimer: number | undefined;
function toast(message: string, kind: 'info' | 'ok' | 'error' = 'info'): void {
  $toast.textContent = message;
  $toast.dataset.kind = kind;
  $toast.classList.add('toast--on');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => $toast.classList.remove('toast--on'), kind === 'error' ? 5200 : 3200);
}

// ---------------------------------------------------------------------------
// 预览：destroy → 重载 → 就绪探测
// ---------------------------------------------------------------------------

let previewTimer: number | undefined;
let previewToken = 0;

function previewUrl(token = previewToken): string {
  const c = state.config;
  return `./games/${c.template}/index.html?preview=1&nosw=1&governor=0&stamp=${token}#c=${encodeConfigHash(c)}`;
}

/** 只有 iframe 当前文档确实是本轮加载、且白标运行时已应用当前配置指纹时，才算就绪（避免把上一份已销毁文档误判为就绪）。 */
function previewDocumentMatches(win: Record<string, unknown> | null, token: number, tplSlug: string): boolean {
  if (!win) return false;
  try {
    const href = String((win as { location?: { href?: string } }).location?.href ?? '');
    if (!href.includes(`/games/${tplSlug}/index.html`) || !href.includes(`stamp=${token}`) || !href.includes(`#c=${encodeConfigHash(state.config)}`)) return false;
    const doc = (win as { document?: Document }).document;
    return doc?.documentElement?.dataset?.g3dDigest === configDigest(state.config);
  } catch {
    return false;
  }
}

function destroyPreview(): void {
  try {
    const win = $frame.contentWindow as unknown as { __GAME_DESTROY__?: () => void } | null;
    if (win && typeof win.__GAME_DESTROY__ === 'function') {
      win.__GAME_DESTROY__();
      state.previewDestroyCalls += 1;
    }
  } catch {
    /* iframe 可能已卸载或跨源：忽略 */
  }
}

function setPreviewStatus(kind: 'idle' | 'loading' | 'ready' | 'error', title: string, detail = ''): void {
  $pvStatus.dataset.state = kind;
  const b = $pvStatus.querySelector('b');
  const s = $pvStatus.querySelector('small');
  if (b) b.textContent = title;
  if (s) s.textContent = detail;
  $pvStatus.classList.toggle('phone__status--on', kind !== 'ready');
}

function loadPreview(): void {
  if (previewTimer) {
    clearTimeout(previewTimer);
    previewTimer = undefined;
  }
  destroyPreview();
  state.previewReady = false;
  const token = ++previewToken;
  state.previewSwitches += 1;
  setPreviewStatus('loading', '正在加载预览…', state.config.brand.name);
  updateChrome();
  const url = previewUrl(token);
  // 清空旧引用并按新 stamp 加载；location 里的 stamp 唯一，旧文档不可能通过就绪校验
  $frame.src = 'about:blank';
  window.setTimeout(() => {
    if (token !== previewToken) return;
    $frame.src = url;
    watchPreviewReady(token);
  }, 30);
}

function watchPreviewReady(token: number): void {
  const tpl = templateOf(state.config);
  const started = Date.now();
  const tick = (): void => {
    if (token !== previewToken) return;
    let win: Record<string, unknown> | null = null;
    try {
      win = $frame.contentWindow as unknown as Record<string, unknown> | null;
    } catch {
      win = null;
    }
    const hook = win?.[tpl.debugHook] as { ready?: boolean; errors?: string[]; getState?: () => { fps?: number; phase?: string } } | undefined;
    if (hook && hook.ready === true && previewDocumentMatches(win, token, tpl.slug)) {
      state.previewReady = true;
      const errs = hook.errors ?? [];
      if (errs.length > 0) setPreviewStatus('error', '预览启动有报错', errs.slice(0, 2).join(' / '));
      else setPreviewStatus('ready', '实时预览已就绪', `模板 ${tpl.slug} · ${((Date.now() - started) / 1000).toFixed(1)}s`);
      updateChrome();
      return;
    }
    if (Date.now() - started > 25_000) {
      setPreviewStatus('error', '预览加载超时', '可点击「重载」重试');
      return;
    }
    window.setTimeout(tick, 150);
  };
  tick();
}

function schedulePreview(): void {
  state.previewReady = false;
  updateChrome();
  if (previewTimer) clearTimeout(previewTimer);
  setPreviewStatus('loading', '配置已变化，即将重载…', '');
  previewTimer = window.setTimeout(() => {
    previewTimer = undefined;
    loadPreview();
  }, 600);
}

function startPreviewRun(): void {
  if (!state.previewReady) {
    toast('预览尚未就绪，请稍候');
    return;
  }
  const tpl = templateOf(state.config);
  try {
    const win = $frame.contentWindow as unknown as Record<string, { start?: (mode: string, opts?: Record<string, unknown>) => void }> | null;
    if (!previewDocumentMatches(win, previewToken, tpl.slug)) {
      state.previewReady = false;
      toast('预览尚未就绪，请稍候', 'error');
      return;
    }
    const hook = win?.[tpl.debugHook];
    if (hook?.start) {
      hook.start(tpl.previewMode, { skipCountdown: true });
      toast(`已开局：${tpl.modes.find((m) => m.id === tpl.previewMode)?.label ?? tpl.previewMode}`);
    } else {
      toast('当前预览不支持直接开局');
    }
  } catch (err) {
    toast(`开局失败：${err instanceof Error ? err.message : String(err)}`, 'error');
  }
}

function toggleFullscreen(): void {
  if (document.fullscreenElement) {
    void document.exitFullscreen?.();
    return;
  }
  const req = $phone.requestFullscreen?.bind($phone);
  if (!req) {
    toast('当前浏览器不支持全屏 API');
    return;
  }
  req({ navigationUI: 'hide' }).catch((err: unknown) => toast(`全屏失败：${err instanceof Error ? err.message : String(err)}`, 'error'));
}

function updateChrome(): void {
  const c = state.config;
  const tpl = templateOf(c);
  const theme = STUDIO_THEMES[c.theme];
  const pack = STUDIO_STYLE_PACKS[c.stylePack];
  $app.dataset.step = String(state.step);
  $app.dataset.template = c.template;
  $app.dataset.theme = c.theme;
  $app.dataset.stylePack = c.stylePack;
  $app.dataset.digest = configDigest(c);
  $app.dataset.compliance = state.compliance ? '1' : '0';
  $app.dataset.exporting = state.exporting ?? '';
  const pvName = document.getElementById('pv-name');
  const pvSub = document.getElementById('pv-sub');
  const metaTpl = document.getElementById('pv-meta-template');
  const metaSkin = document.getElementById('pv-meta-skin');
  const metaDigest = document.getElementById('pv-meta-digest');
  const metaSwitch = document.getElementById('pv-meta-switches');
  const hint = document.getElementById('pv-url-hint');
  if (pvName) pvName.textContent = c.brand.name;
  if (pvSub) pvSub.textContent = c.brand.subtitle;
  if (metaTpl) metaTpl.textContent = `${tpl.order.toString().padStart(2, '0')} · ${tpl.name}`;
  if (metaSkin) metaSkin.textContent = `${theme.label} / ${pack.label}`;
  if (metaDigest) metaDigest.textContent = configDigest(c);
  if (metaSwitch) metaSwitch.textContent = `${state.previewSwitches}（已销毁 ${state.previewDestroyCalls}）`;
  if (hint) hint.textContent = c.template;
  const fsBtn = document.getElementById('pv-fullscreen');
  if (fsBtn) fsBtn.textContent = document.fullscreenElement ? '退出全屏' : '全屏预览';
  $rail.innerHTML = renderRail();
}

// ---------------------------------------------------------------------------
// Rail
// ---------------------------------------------------------------------------

function renderRail(): string {
  const c = state.config;
  const tpl = templateOf(c);
  const theme = STUDIO_THEMES[c.theme];
  const pack = STUDIO_STYLE_PACKS[c.stylePack];
  const changed = tpl.options.filter((o) => c.options[o.key] !== o.default).length;
  const steps: Array<{ id: StepIndex; n: string; title: string; sub: string }> = [
    { id: 0, n: '01', title: '选模板', sub: `${tpl.order.toString().padStart(2, '0')} · ${tpl.name}` },
    { id: 1, n: '02', title: '调玩法', sub: changed > 0 ? `已调整 ${changed} / ${tpl.options.length} 项` : `${tpl.options.length} 项参数 · 默认` },
    { id: 2, n: '03', title: '挑皮肤', sub: `${theme.label} · ${pack.label}` },
    { id: 3, n: '04', title: '起名与导出', sub: `${c.brand.name} · ${tpl.nameEn}` },
  ];
  return `
    <div class="rail__head">
      <span class="eyebrow">WORKFLOW</span>
      <h2>四步做出成品</h2>
    </div>
    <ol class="rail__steps">
      ${steps
        .map(
          (s) => `
        <li>
          <button type="button" class="rail__step ${s.id === state.step ? 'is-on' : ''} ${s.id < state.step ? 'is-done' : ''}" data-action="step" data-step="${s.id}" aria-current="${s.id === state.step ? 'step' : 'false'}">
            <span class="rail__num">${s.id < state.step ? '✓' : s.n}</span>
            <span class="rail__text"><strong>${esc(s.title)}</strong><small>${esc(s.sub)}</small></span>
          </button>
        </li>`,
        )
        .join('')}
    </ol>
    <div class="rail__card">
      <div class="rail__thumb"><img src="./shots/${c.template}.png" alt="${esc(tpl.name)} 预览" loading="lazy" /></div>
      <span class="eyebrow">当前方案</span>
      <strong>${esc(c.brand.name)}</strong>
      <small>${esc(c.brand.subtitle)}</small>
      <div class="rail__tags">
        <span>${esc(tpl.categoryLabel)}</span><span>${esc(theme.label)}</span><span>${esc(pack.label)}</span>
      </div>
    </div>
    <p class="rail__note">全程本地运行：不上传配置、图标或导出包。<br />四款旗舰均已通过 0.11.0 全量门禁。</p>`;
}

// ---------------------------------------------------------------------------
// Step 1 · 选模板
// ---------------------------------------------------------------------------

function filteredTemplates(): TemplateManifest[] {
  const q = state.search.trim().toLowerCase();
  return TEMPLATES.filter((t) => {
    if (state.category !== 'all' && t.category !== state.category) return false;
    if (state.styleCategory === 'favorite' && !state.favorites.includes(t.slug)) return false;
    if (state.styleCategory === 'recent' && !state.recent.includes(t.slug)) return false;
    if (!q) return true;
    const hay = `${t.name} ${t.nameEn} ${t.tagline} ${t.taglineEn} ${t.description} ${t.categoryLabel} ${t.slug}`.toLowerCase();
    return hay.includes(q);
  });
}

const CATEGORY_LABELS: Record<CategoryFilter, string> = {
  all: '全部',
  run: '跑酷',
  puzzle: '解谜',
  arcade: '街机',
  sports: '体育',
};

function renderStepTemplates(): string {
  const c = state.config;
  const list = filteredTemplates();
  const favCount = state.favorites.length;
  return `
    <div class="step">
      <header class="step__head">
        <div>
          <span class="eyebrow">STEP 01 · TEMPLATE</span>
          <h1>选一款旗舰模板</h1>
          <p>只列已验收的旗舰，不做低端、不放占位卡片。换模板会重置品牌、皮肤与玩法参数（收藏与最近记录保留）。</p>
        </div>
        <button type="button" class="btn btn--ghost" data-action="random-template" title="随机挑一款旗舰">🎲 随机开玩</button>
      </header>

      <div class="toolbar">
        <label class="search" aria-label="搜索模板">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m16.5 16.5 4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          <input id="inp-search" data-input="search" type="search" placeholder="搜索模板名称 / 玩法 / 类型…" value="${esc(state.search)}" autocomplete="off" />
        </label>
        <div class="chips" role="group" aria-label="分类筛选">
          ${(Object.keys(CATEGORY_LABELS) as CategoryFilter[])
            .map(
              (cat) => `<button type="button" class="chip ${state.category === cat ? 'is-on' : ''}" data-action="category" data-cat="${cat}" aria-pressed="${state.category === cat}">${CATEGORY_LABELS[cat]}</button>`,
            )
            .join('')}
        </div>
        <div class="chips" role="group" aria-label="范围筛选">
          <button type="button" class="chip chip--star ${state.styleCategory === 'favorite' ? 'is-on' : ''}" data-action="style-category" data-cat="favorite" aria-pressed="${state.styleCategory === 'favorite'}">★ 收藏 ${favCount}</button>
          <button type="button" class="chip ${state.styleCategory === 'recent' ? 'is-on' : ''}" data-action="style-category" data-cat="recent" aria-pressed="${state.styleCategory === 'recent'}">🕘 最近</button>
          ${state.styleCategory !== 'all' ? `<button type="button" class="chip chip--clear" data-action="style-category" data-cat="all">显示全部</button>` : ''}
        </div>
      </div>

      ${state.recent.length > 0 ? `<div class="recent-row"><span>最近使用</span>${state.recent.map((s) => `<button type="button" class="mini-chip" data-action="select-template" data-slug="${s}">${esc(getTemplate(s)?.name ?? s)}</button>`).join('')}</div>` : ''}

      <div class="tpl-grid">
        ${list
          .map((t) => {
            const on = t.slug === c.template;
            const fav = state.favorites.includes(t.slug);
            return `
          <article class="tpl-card ${on ? 'is-on' : ''}" data-slug="${t.slug}">
            <button type="button" class="tpl-card__main" data-action="select-template" data-slug="${t.slug}" aria-pressed="${on}">
              <div class="tpl-card__shot">
                <img src="./shots/${t.slug}.png" alt="${esc(t.name)} 游戏画面" loading="lazy" />
                <span class="tpl-card__order">${t.order.toString().padStart(2, '0')}</span>
                <span class="tpl-card__cat">${esc(t.categoryLabel)}</span>
                ${on ? '<span class="tpl-card__check">✓ 当前模板</span>' : ''}
              </div>
              <div class="tpl-card__body">
                <div class="tpl-card__title"><h3>${esc(t.name)}</h3><span>${esc(t.nameEn)}</span></div>
                <p class="tpl-card__tag">${esc(t.tagline)}</p>
                <p class="tpl-card__desc">${esc(t.description)}</p>
                <div class="tpl-card__stats">
                  <span><b>${t.modes.length}</b> 种模式</span>
                  <span><b>${t.options.length}</b> 项玩法参数</span>
                  <span><b>${t.webZipMb}</b> MB 套件</span>
                </div>
              </div>
            </button>
            <button type="button" class="tpl-card__fav ${fav ? 'is-on' : ''}" data-action="toggle-favorite" data-slug="${t.slug}" aria-label="${fav ? '取消收藏' : '收藏'} ${esc(t.name)}" aria-pressed="${fav}">${fav ? '★' : '☆'}</button>
          </article>`;
          })
          .join('')}
      </div>
      ${list.length === 0 ? `<div class="empty"><strong>没有匹配的模板</strong><span>换个关键词，或清空筛选条件。</span><button type="button" class="btn btn--ghost btn--sm" data-action="clear-filters">清空筛选</button></div>` : ''}

      <footer class="step__foot">
        <span class="hint">已上线 ${TEMPLATES.length} / ${TEMPLATES.length} 款 F1 旗舰 · 当前选中 <b>${esc(templateOf(c).name)}</b></span>
        <div class="step__nav">
          <button type="button" class="btn btn--primary" data-action="next">下一步：调玩法 →</button>
        </div>
      </footer>
    </div>`;
}

// ---------------------------------------------------------------------------
// Step 2 · 调玩法
// ---------------------------------------------------------------------------

function renderStepOptions(): string {
  const c = state.config;
  const tpl = templateOf(c);
  const changed = tpl.options.filter((o) => c.options[o.key] !== o.default).length;
  const changedCount = tpl.options.length - changed;
  return `
    <div class="step">
      <header class="step__head">
        <div>
          <span class="eyebrow">STEP 02 · GAMEPLAY</span>
          <h1>调玩法参数</h1>
          <p>${esc(tpl.name)} 声明了 ${tpl.options.length} 个可调维度；默认值与模板原生行为完全一致，改动会立即在右侧预览生效。</p>
        </div>
        <button type="button" class="btn btn--ghost btn--sm" data-action="reset-options" ${changed === 0 ? 'disabled' : ''}>恢复模板默认</button>
      </header>

      <div class="info-strip">
        <span class="info-strip__k">原生模式全部保留</span>
        ${tpl.modes.map((m) => `<span class="pill">${esc(m.label)}</span>`).join('')}
        <span class="info-strip__note">参数作用域见每项说明（如「仅某模式生效」）。</span>
      </div>

      <div class="opt-list">
        ${tpl.options
          .map((opt) => {
            const val = c.options[opt.key] ?? opt.default;
            const isDefault = val === opt.default;
            let control = '';
            if (opt.kind === 'toggle') {
              control = `
                <button type="button" class="switch ${val ? 'is-on' : ''}" role="switch" aria-checked="${!!val}" aria-label="${esc(opt.label)}" data-action="option-toggle" data-key="${esc(opt.key)}">
                  <i></i><span>${val ? '开启' : '关闭'}</span>
                </button>`;
            } else {
              control = `
                <div class="seg" role="group" aria-label="${esc(opt.label)}">
                  ${opt.options
                    .map(
                      (ch) => `<button type="button" class="seg__btn ${ch.value === val ? 'is-on' : ''}" data-action="option-choice" data-key="${esc(opt.key)}" data-value="${esc(ch.value)}" aria-pressed="${ch.value === val}">${esc(ch.label)}</button>`,
                    )
                    .join('')}
                </div>`;
            }
            return `
          <div class="opt ${isDefault ? '' : 'opt--changed'}" data-opt="${esc(opt.key)}">
            <div class="opt__meta">
              <div class="opt__title"><h3>${esc(opt.label)}</h3>${isDefault ? '<span class="tag">默认</span>' : '<span class="tag tag--on">已调整</span>'}</div>
              <code class="opt__key">${esc(opt.key)}</code>
              <p>${esc(opt.help)}</p>
              <small>${esc(opt.labelEn)} · ${esc(opt.helpEn)}</small>
            </div>
            <div class="opt__control">${control}</div>
          </div>`;
          })
          .join('')}
      </div>

      <footer class="step__foot">
        <span class="hint">已调整 <b>${changed}</b> 项 · 保持默认 <b>${changedCount}</b> 项</span>
        <div class="step__nav">
          <button type="button" class="btn btn--ghost" data-action="prev">← 上一步</button>
          <button type="button" class="btn btn--primary" data-action="next">下一步：挑皮肤 →</button>
        </div>
      </footer>
    </div>`;
}

// ---------------------------------------------------------------------------
// Step 3 · 挑皮肤
// ---------------------------------------------------------------------------

function renderStepSkin(): string {
  const c = state.config;
  const tpl = templateOf(c);
  const theme = STUDIO_THEMES[c.theme];
  const acc = deriveAccent(c.accent, theme.bg, theme.mode);
  const ratio = contrastRatio(acc.base, theme.bg);
  const presets = [...new Set([tpl.accent, theme.accent, theme.highlight, ...ACCENT_PRESETS])];
  const icon = state.icon;
  return `
    <div class="step">
      <header class="step__head">
        <div>
          <span class="eyebrow">STEP 03 · SKIN</span>
          <h1>挑皮肤</h1>
          <p>6 套 UI 主题 × 4 套调色预设 × 自定义主色 × 素材库配乐 / 图标 / 启动屏 / 电影片头 / 片尾 / 开局转场 / 主题底纹 / 3D 摆件 × 本地图标。点选即生效，调色预设只对 3D 画布做 CSS 二次调色，不改各旗舰手工校准的场馆灯光。</p>
        </div>
      </header>

      <nav class="asset-nav" aria-label="素材分区快捷跳转">
        <button type="button" class="asset-nav__btn" data-action="jump" data-target="sec-bgm">♫ 配乐</button>
        <button type="button" class="asset-nav__btn" data-action="jump" data-target="sec-icon">◈ 图标</button>
        <button type="button" class="asset-nav__btn" data-action="jump" data-target="sec-splash">▣ 启动屏</button>
        <button type="button" class="asset-nav__btn" data-action="jump" data-target="sec-intro">▶ 片头</button>
        <button type="button" class="asset-nav__btn" data-action="jump" data-target="sec-outro">◼ 片尾</button>
        <button type="button" class="asset-nav__btn" data-action="jump" data-target="sec-transition">✦ 开局转场</button>
        <button type="button" class="asset-nav__btn" data-action="jump" data-target="sec-theme-texture">▧ 主题底纹</button>
        <button type="button" class="asset-nav__btn" data-action="jump" data-target="sec-model">◆ 3D 摆件</button>
      </nav>

      <section class="block">
        <div class="block__head"><h3>UI 主题</h3><span class="block__val">${esc(theme.label)} · ${theme.mode === 'dark' ? '深色' : '浅色'} · ${esc(theme.bg)}</span></div>
        <div class="theme-grid">
          ${THEME_KEYS.map((key) => {
            const th = STUDIO_THEMES[key];
            const on = key === c.theme;
            return `
            <button type="button" class="theme-card ${on ? 'is-on' : ''}" data-action="theme" data-theme="${key}" aria-pressed="${on}">
              <span class="theme-mock" style="background:${th.bg};color:${th.ink};border-color:${th.line}">
                <span class="theme-mock__surface" style="background:${th.surface};border-color:${th.line}">
                  <i style="background:${th.ink}"></i><i style="background:${th.inkSoft};width:56%"></i>
                  <em style="background:${th.accent};color:${th.accentInk}">PLAY</em>
                </span>
                <span class="theme-mock__dots"><b style="background:${th.accent}"></b><b style="background:${th.highlight}"></b></span>
              </span>
              <span class="theme-card__name"><strong>${esc(th.label)}</strong><small>${esc(th.labelEn)} · ${th.mode === 'dark' ? '深色' : '浅色'}</small></span>
              ${on ? '<span class="theme-card__check">✓</span>' : ''}
            </button>`;
          }).join('')}
        </div>
      </section>

      <section class="block">
        <div class="block__head"><h3>调色预设</h3><span class="block__val">作用在 <code>canvas#gl</code> 的 CSS filter</span></div>
        <div class="pack-grid">
          ${STYLE_PACK_KEYS.map((key) => {
            const p = STUDIO_STYLE_PACKS[key];
            const on = key === c.stylePack;
            return `
            <button type="button" class="pack-card ${on ? 'is-on' : ''}" data-action="style" data-style="${key}" aria-pressed="${on}">
              <span class="pack-swatch" style="background:linear-gradient(135deg, ${p.swatch[0]} 0%, ${p.swatch[1]} 52%, ${p.swatch[2]} 100%)"></span>
              <span class="pack-card__body"><strong>${esc(p.label)} <small>${esc(p.labelEn)}</small></strong><span>${esc(p.description)}</span></span>
              ${on ? '<span class="pack-card__check">✓</span>' : ''}
            </button>`;
          }).join('')}
        </div>
      </section>

      ${renderBgmLibraryBlock(c)}

      <section class="block">
        <div class="block__head"><h3>自定义主色</h3><span class="block__val">对比度 <b class="${ratio >= 4.5 ? 'ok' : ratio >= 3 ? 'warn' : 'bad'}">${ratio.toFixed(2)} : 1</b> · 自动派生渐变与按钮文字色</span></div>
        <div class="accent-row">
          <label class="color-well" title="打开系统取色器">
            <input id="inp-accent-color" data-input="accent-color" type="color" value="${esc(c.accent)}" aria-label="自定义主色取色器" />
            <span style="background:${esc(c.accent)}"></span>
          </label>
          <input id="inp-accent-hex" class="hex-input" data-input="accent-hex" type="text" value="${esc(c.accent)}" spellcheck="false" autocomplete="off" maxlength="7" aria-label="主色十六进制值" />
          <div class="accent-presets" role="group" aria-label="主色预设">
            ${presets.map((hex) => `<button type="button" class="swatch ${hex.toLowerCase() === c.accent.toLowerCase() ? 'is-on' : ''}" data-action="accent" data-accent="${hex}" style="background:${hex}" aria-label="主色 ${hex}" aria-pressed="${hex.toLowerCase() === c.accent.toLowerCase()}"></button>`).join('')}
          </div>
          <button type="button" class="btn btn--ghost btn--sm" data-action="reset-accent">恢复模板主色</button>
        </div>
        <div class="derived">
          <div class="derived__chip"><span style="background:${acc.base}"></span><small>accent</small><code>${acc.base}</code></div>
          <div class="derived__chip"><span style="background:${acc.top}"></span><small>accentTop</small><code>${acc.top}</code></div>
          <div class="derived__chip"><span style="background:${acc.strong}"></span><small>accentStrong</small><code>${acc.strong}</code></div>
          <div class="derived__chip"><span style="background:${acc.soft}"></span><small>accentSoft</small><code>${acc.soft}</code></div>
          <div class="derived__chip"><span style="background:${acc.ink}"></span><small>accentInk</small><code>${acc.ink}</code></div>
        </div>
      </section>

      ${renderIconLibraryBlock(c)}

      ${renderSplashLibraryBlock(c)}

      ${renderIntroLibraryBlock(c)}

      ${renderClipLibraryBlock(c, 'outro')}

      ${renderClipLibraryBlock(c, 'transition')}

      ${renderThemeTextureLibraryBlock(c)}

      ${renderModelLibraryBlock(c)}

      <footer class="step__foot">
        <span class="hint">当前皮肤：<b>${esc(theme.label)}</b> × <b>${esc(STUDIO_STYLE_PACKS[c.stylePack].label)}</b> · 主色 <code>${esc(c.accent)}</code></span>
        <div class="step__nav">
          <button type="button" class="btn btn--ghost" data-action="prev">← 上一步</button>
          <button type="button" class="btn btn--primary" data-action="next">下一步：起名与导出 →</button>
        </div>
      </footer>
    </div>`;
}

// ---------------------------------------------------------------------------
// Step 3 · 配乐（素材库自选，1.2.0-β/rc 全部 20 款 3D 模板）
// ---------------------------------------------------------------------------

function renderBgmLibraryBlock(c: GameConfig): string {
  const selectedId = c.assets?.bgm ?? null;
  const selected = libraryItemById(selectedId);
  const slotNote = BGM_SLOT_NOTES[c.template];
  return `
      <section class="block" id="sec-bgm" data-bgm-library="ready">
        <div class="block__head"><h3>配乐 · 素材库自选</h3><span class="block__val">${selected ? `已选 ${esc(selected.assetId)} · ${esc(selected.app)}` : '跟随模板默认（模板原配）'} · 库内 ${LIBRARY_BGM.length} 首 · ${BGM_SUPPORTED_COUNT} 款模板可用</span></div>
        <div class="bgm-grid" role="listbox" aria-label="素材库配乐">
          <button type="button" class="bgm-card ${selectedId === null ? 'is-on' : ''}" data-action="bgm" data-bgm-id="" role="option" aria-selected="${selectedId === null}">
            <strong>跟随模板默认</strong>
            <small>保留该模板原配 BGM（不增加导出体积）</small>
            <em class="bgm-card__meta">默认 · 0 额外体积</em>
          </button>
          ${LIBRARY_BGM.map((it) => {
            const on = it.id === selectedId;
            return `<button type="button" class="bgm-card ${on ? 'is-on' : ''}" data-action="bgm" data-bgm-id="${esc(it.id)}" role="option" aria-selected="${on}">
            <strong>${esc(it.assetId)}</strong>
            <small>${esc(it.app)} · ${fmtBytes(it.bytes)}</small>
            <em class="bgm-card__meta">${esc(it.license)}${on ? ' · 已选' : ''}</em>
          </button>`;
          }).join('')}
        </div>
        <div class="bgm-preview">
          <span class="hint">${selected ? `试听素材库曲目：<b>${esc(selected.assetId)}</b>（${esc(selected.app)}）· 导出时打包为 <code>${STUDIO_SELECTED_BGM_PATH}</code>，替换模板默认配乐` : '试听所选素材库曲目（选「跟随模板默认」时不显示）'}</span>
          ${slotNote ? `<span class="hint" data-bgm-slot-note>${esc(slotNote)}</span>` : ''}
          ${selected ? `<audio controls preload="none" src="${libraryPreviewUrl(selected)}"></audio>` : ''}
        </div>
      </section>`;
}

// ---------------------------------------------------------------------------
// 素材库外观槽位：图标套组 / 启动屏 / 电影片头（1.2.0-β/rc，全部 20 款 3D 模板可选）
// ---------------------------------------------------------------------------

function renderIconLibraryBlock(c: GameConfig): string {
  const icon = state.icon;
  const selectedId = c.assets?.icon ?? null;
  const selectedSet = libraryIconById(selectedId);
  const status = icon ? `自定义 · ${esc(icon.sourceName)}（优先）` : selectedSet ? `素材库 · ${esc(selectedSet.appTitle)}` : '模板原生图标';
  return `
      <section class="block" id="sec-icon" data-icon-library="ready" data-icon-count="${LIBRARY_ICONS.length}">
        <div class="block__head"><h3>应用图标 · 素材库自选</h3><span class="block__val">${status} · 库内 ${LIBRARY_ICONS.length} 套（各 4 张 PNG）</span></div>
        <div class="icon-row">
          <div class="icon-source">
            ${
              icon
                ? `<img src="${icon.items[1]?.url ?? icon.items[0]?.url ?? ''}" alt="自定义图标预览" class="icon-source__img" />
                   <div><strong>${esc(icon.sourceName)}</strong><small>${(icon.sourceBytes / 1024).toFixed(0)} KB · ${esc(icon.sourceDims)} · 已生成 ${icon.items.length} 张 PNG</small>
                   <button type="button" class="btn btn--ghost btn--sm" data-action="icon-clear">移除自定义图标</button></div>`
                : selectedSet
                  ? `<img src="${assetUrl(selectedSet.app, selectedSet.preview)}" alt="${esc(selectedSet.appTitle)} 图标预览" class="icon-source__img" />
                     <div><strong>${esc(selectedSet.appTitle)}</strong><small>素材库图标套组 · ${fmtBytes(selectedSet.bytes)} · 192 / 512 / maskable 512 / apple-touch 180</small>
                     <button type="button" class="btn btn--ghost btn--sm" data-action="icon-lib-clear">恢复模板原生图标</button></div>`
                  : `<div class="icon-source__placeholder"><span>＋</span><small>PNG / JPG / WebP / SVG<br />≤ ${Math.round(MAX_ICON_UPLOAD_BYTES / 1024)} KB · 不上传</small></div>
                     <div><strong>上传本地图片生成图标</strong><small>192 · 512 · maskable 512（缩进 80% 安全区）· apple-touch 180；也可在下方素材库 20 套图标里直接点选。</small></div>`
            }
            <label class="btn btn--primary btn--sm icon-upload ${state.iconBusy ? 'is-busy' : ''}">
              ${state.iconBusy ? '生成中…' : icon ? '更换图标' : '上传图标'}
              <input id="icon-file" data-input="icon-file" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" ${state.iconBusy ? 'disabled' : ''} hidden />
            </label>
          </div>
          ${icon ? `<div class="icon-grid">${icon.items.map((it) => `<figure class="icon-tile"><img src="${it.url}" alt="${esc(it.label)}" width="${it.size}" height="${it.size}" /><figcaption>${esc(it.label)} · ${it.size}px · ${fmtBytes(it.bytes)}</figcaption></figure>`).join('')}</div>` : ''}
        </div>
        ${state.iconError ? `<p class="form-error" role="alert">${esc(state.iconError)}</p>` : ''}
        <div class="media-subhead"><strong>或点选素材库图标套组</strong><span class="hint">原生手绘与 AI 主视觉图标各 20 套；点一下即替换 PWA 四件套图标，导出后生效。</span></div>
        <div class="media-grid icon-lib-grid" role="listbox" aria-label="素材库图标套组">
          <button type="button" class="media-card media-card--icon ${selectedSet === null ? 'is-on' : ''}" data-action="icon-lib" data-icon-id="" role="option" aria-selected="${selectedSet === null}">
            <span class="media-card__placeholder">原生</span>
            <strong>模板原生</strong>
            <small>跟随当前模板</small>
          </button>
          ${LIBRARY_ICONS.map((it) => {
            const on = it.id === selectedId;
            return `<button type="button" class="media-card media-card--icon ${on ? 'is-on' : ''}" data-action="icon-lib" data-icon-id="${esc(it.id)}" role="option" aria-selected="${on}">
              <img loading="lazy" src="${assetUrl(it.app, it.preview)}" alt="${esc(it.appTitle)} 图标" width="64" height="64" />
              <strong>${esc(it.appTitle)}</strong>
              <small>${esc(it.app)} · ${fmtBytes(it.bytes)}${on ? ' · 已选' : ''}</small>
            </button>`;
          }).join('')}
        </div>
      </section>`;
}

function renderSplashLibraryBlock(c: GameConfig): string {
  const selectedId = c.assets?.splash ?? null;
  const selected = librarySplashById(selectedId);
  return `
      <section class="block" id="sec-splash" data-splash-library="ready" data-splash-count="${LIBRARY_SPLASHES.length}">
        <div class="block__head"><h3>启动屏 · 素材库自选</h3><span class="block__val">${selected ? `已选 ${esc(selected.appTitle)} · ${esc(selected.app)}` : '跟随模板原生启动屏'} · 库内 ${LIBRARY_SPLASHES.length} 对（横 + 竖）</span></div>
        <div class="splash-grid" role="listbox" aria-label="素材库启动屏">
          <button type="button" class="splash-card splash-card--default ${selected === null ? 'is-on' : ''}" data-action="splash" data-splash-id="" role="option" aria-selected="${selected === null}">
            <span class="splash-card__native">保持<br />原生</span>
            <strong>模板原生启动屏</strong>
            <small>不替换横 / 竖启动图（0 额外体积）</small>
          </button>
          ${LIBRARY_SPLASHES.map((it) => {
            const on = it.id === selectedId;
            return `<button type="button" class="splash-card ${on ? 'is-on' : ''}" data-action="splash" data-splash-id="${esc(it.id)}" role="option" aria-selected="${on}">
              <span class="splash-card__thumbs">
                <img loading="lazy" class="splash-card__land" src="${assetUrl(it.app, it.landscape)}" alt="${esc(it.appTitle)} 横屏启动屏" />
                <img loading="lazy" class="splash-card__port" src="${assetUrl(it.app, it.portrait)}" alt="${esc(it.appTitle)} 竖屏启动屏" />
              </span>
              <strong>${esc(it.appTitle)}</strong>
              <small>${esc(it.app)} · ${fmtBytes(it.bytes)} · 横竖双图${on ? ' · 已选' : ''}</small>
            </button>`;
          }).join('')}
        </div>
        <div class="media-preview">
          <span class="hint">${selected ? `导出时替换 <code>assets/ui/splash-landscape.webp</code> 与 <code>assets/ui/splash-portrait.webp</code>（横屏 ${fmtBytes(selected.bytes)} 双图），并在单文件中内联为 data URI。` : '选择一对启动屏，导出成品会同时替换横屏与竖屏启动图；不选则保留模板原生启动屏。'}</span>
        </div>
      </section>`;
}

function renderIntroLibraryBlock(c: GameConfig): string {
  const selectedId = c.assets?.intro ?? null;
  const selected = libraryVideoById(selectedId);
  const fastCount = LIBRARY_VIDEOS.filter((v) => v.tier !== 'master').length;
  const masterCount = LIBRARY_VIDEOS.filter((v) => v.tier === 'master').length;
  const cards = LIBRARY_VIDEOS.length
    ? LIBRARY_VIDEOS.map((it) => {
        const on = it.id === selectedId;
        const poster = assetUrl(it.app, 'assets/ui/splash-landscape.webp');
        const isMaster = it.tier === 'master';
        return `<button type="button" class="intro-card intro-card--${isMaster ? 'master' : 'fast'} ${on ? 'is-on' : ''}" data-action="intro" data-intro-id="${esc(it.id)}" role="option" aria-selected="${on}">
          <span class="intro-card__poster"><img loading="lazy" src="${poster}" alt="${esc(it.appTitle)} 片头海报" /><span class="intro-card__tier">${isMaster ? '高清' : '轻量'}</span><span class="intro-card__play" aria-hidden="true">▶</span></span>
          <strong>${esc(it.appTitle)} <em>${esc(it.app)}</em></strong>
          <small>片头 · ${videoTierBadge(it.tier)} · ${fmtBytes(it.bytes)} · ${esc(it.license)}${on ? ' · 已选' : ''}</small>
        </button>`;
      }).join('')
    : '<p class="hint" data-intro-empty>片头视频库正在生成，稍后刷新即可点选。</p>';
  return `
      <section class="block" id="sec-intro" data-intro-library="ready" data-intro-count="${LIBRARY_VIDEOS.length}" data-intro-master-count="${masterCount}">
        <div class="block__head"><h3>电影片头 · 素材库自选</h3><span class="block__val">${selected ? `已选 ${esc(selected.appTitle)} · ${videoTierBadge(selected.tier)} · ${fmtBytes(selected.bytes)}` : '不播放片头（直接进入引擎开场）'} · 库内 ${LIBRARY_VIDEOS.length} 条（轻量 ${fastCount} · 高清 ${masterCount}）</span></div>
        <div class="intro-grid" role="listbox" aria-label="素材库片头视频">
          <button type="button" class="intro-card intro-card--default ${selected === null ? 'is-on' : ''}" data-action="intro" data-intro-id="" role="option" aria-selected="${selected === null}">
            <span class="intro-card__poster intro-card__poster--none" aria-hidden="true">无片头</span>
            <strong>不播放片头</strong>
            <small>直接进入引擎开场（0 额外体积）</small>
          </button>
          ${cards}
        </div>
        <div class="media-preview intro-preview">
          <span class="hint">${selected ? `预览所选片头：<b>${esc(selected.appTitle)}</b> · ${videoTierBadge(selected.tier)} · 导出时打包为 <code>${STUDIO_SELECTED_INTRO_PATH}</code>；开场自动静音播放，可点「跳过开场」/ Esc / 播放完毕淡出，遵守「减少动态效果」偏好，切后台自动暂停。` : '选一条片头视频，导出成品会以它作为全屏开场（静音自动播放、可跳过）；「轻量档」首屏加载更快，「高清母版」1280×592 大屏更清晰；不选则直接进入引擎开场。'}</span>
          ${selected ? `<video controls muted playsinline preload="metadata" poster="${assetUrl(selected.app, 'assets/ui/splash-landscape.webp')}" src="${assetUrl(selected.app, selected.file)}" aria-label="${esc(selected.appTitle)} 片头视频预览"></video>` : ''}
        </div>
      </section>`;
}

type ClipKind = 'outro' | 'transition';

function renderClipLibraryBlock(c: GameConfig, kind: ClipKind): string {
  const isOutro = kind === 'outro';
  const list = isOutro ? LIBRARY_OUTROS : LIBRARY_TRANSITIONS;
  const selectedId = (isOutro ? c.assets?.outro : c.assets?.transition) ?? null;
  const selected = isOutro ? libraryOutroById(selectedId) : libraryTransitionById(selectedId);
  const title = isOutro ? '片尾视频 · 素材库自选' : '开局转场 · 素材库自选';
  const label = isOutro ? '片尾' : '转场';
  const noneText = isOutro ? '不播放片尾' : '不播放转场';
  const action = isOutro ? 'outro' : 'transition';
  const dataAttr = isOutro ? 'data-outro-id' : 'data-transition-id';
  const countAttr = isOutro ? 'data-outro-count' : 'data-transition-count';
  const libAttr = isOutro ? 'data-outro-library' : 'data-transition-library';
  const targetPath = isOutro ? STUDIO_SELECTED_OUTRO_PATH : STUDIO_SELECTED_TRANSITION_PATH;
  const noneHint = isOutro
    ? '选一条片尾视频，导出成品会在结算弹窗出现时自动播放 3 秒致谢片尾（可跳过、不阻塞结算弹窗、遵守「减少动态效果」）；不选则不播放。'
    : '选一条转场视频，导出成品会从菜单进入对局的瞬间叠加一次 2–3 秒流光转场（完全不拦截操作的轻量覆盖层，可跳过）；不选则不播放。';
  const selectedHint = isOutro
    ? `预览所选片尾：<b>${esc(selected?.appTitle ?? '')}</b> · 导出时打包为 <code>${targetPath}</code>；结算弹窗出现时自动静音播放，可点「跳过片尾」/ Esc / 播放完毕收回，切后台自动暂停。`
    : `预览所选转场：<b>${esc(selected?.appTitle ?? '')}</b> · 导出时打包为 <code>${targetPath}</code>；进入对局时叠加播放，不拦截点击与键盘输入，播完自动淡出。`;
  const cards = list.length
    ? list.map((it) => {
        const on = it.id === selectedId;
        const poster = assetUrl(it.app, 'assets/ui/splash-landscape.webp');
        return `<button type="button" class="intro-card intro-card--${kind} ${on ? 'is-on' : ''}" data-action="${action}" ${dataAttr}="${esc(it.id)}" role="option" aria-selected="${on}">
          <span class="intro-card__poster"><img loading="lazy" src="${poster}" alt="${esc(it.appTitle)} ${label}海报" /><span class="intro-card__kind">${label}</span><span class="intro-card__play" aria-hidden="true">▶</span></span>
          <strong>${esc(it.appTitle)} <em>${esc(it.app)}</em></strong>
          <small>${label} · 标准档 832×384 · ${fmtBytes(it.bytes)} · ${esc(it.license)}${on ? ' · 已选' : ''}</small>
        </button>`;
      }).join('')
    : `<p class="hint" ${isOutro ? 'data-outro-empty' : 'data-transition-empty'}>${label}视频库正在生成，稍后刷新即可点选。</p>`;
  return `
      <section class="block" id="${isOutro ? 'sec-outro' : 'sec-transition'}" ${libAttr}="ready" ${countAttr}="${list.length}">
        <div class="block__head"><h3>${title}</h3><span class="block__val">${selected ? `已选 ${esc(selected.appTitle)} · ${fmtBytes(selected.bytes)}` : (isOutro ? '不播放片尾（结算时直接显示弹窗）' : '不播放转场（直接进入对局）')} · 库内 ${list.length} 条</span></div>
        <div class="intro-grid" role="listbox" aria-label="素材库${label}视频">
          <button type="button" class="intro-card intro-card--default ${selected === null ? 'is-on' : ''}" data-action="${action}" ${dataAttr}="" role="option" aria-selected="${selected === null}">
            <span class="intro-card__poster intro-card__poster--none" aria-hidden="true">无${label}</span>
            <strong>${noneText}</strong>
            <small>${isOutro ? '结算时不播放片尾（0 额外体积）' : '进入对局时不播放转场（0 额外体积）'}</small>
          </button>
          ${cards}
        </div>
        <div class="media-preview intro-preview">
          <span class="hint">${selected ? selectedHint : noneHint}</span>
          ${selected ? `<video controls muted playsinline preload="metadata" poster="${assetUrl(selected.app, 'assets/ui/splash-landscape.webp')}" src="${assetUrl(selected.app, selected.file)}" aria-label="${esc(selected.appTitle)} ${label}视频预览"></video>` : ''}
        </div>
      </section>`;
}

function renderThemeTextureLibraryBlock(c: GameConfig): string {
  const selectedId = c.assets?.themeTexture ?? null;
  const selected = libraryThemeTextureById(selectedId);
  const cards = LIBRARY_THEME_TEXTURES.map((it) => {
    const on = it.id === selectedId;
    return `<button type="button" class="appearance-card ${on ? 'is-on' : ''}" data-action="theme-texture" data-theme-texture-id="${esc(it.id)}" role="option" aria-selected="${on}">
      <span class="appearance-card__thumb"><img loading="lazy" src="${assetUrl(it.app, it.file)}" alt="${esc(it.appTitle)} · ${esc(it.label)} 底纹" /></span>
      <strong>${esc(it.label)}</strong>
      <small>${esc(it.appTitle)} · ${esc(it.app)} · ${fmtBytes(it.bytes)}${on ? ' · 已选' : ''}</small>
    </button>`;
  }).join('');
  return `
      <section class="block" id="sec-theme-texture" data-theme-texture-library="ready" data-theme-texture-count="${LIBRARY_THEME_TEXTURES.length}">
        <div class="block__head"><h3>主题底纹 · 弹窗与过场背板</h3><span class="block__val">${selected ? `已选 ${esc(selected.label)} · ${esc(selected.appTitle)}` : '默认暗色渐变背板'} · 库内 ${LIBRARY_THEME_TEXTURES.length} 张</span></div>
        <div class="appearance-grid" role="listbox" aria-label="主题底纹素材">
          <button type="button" class="appearance-card appearance-card--default ${selected === null ? 'is-on' : ''}" data-action="theme-texture" data-theme-texture-id="" role="option" aria-selected="${selected === null}">
            <span class="appearance-card__thumb appearance-card__thumb--none">默认</span>
            <strong>默认背板</strong>
            <small>不替换弹窗 / 过场背景（0 额外体积）</small>
          </button>
          ${cards}
        </div>
        <div class="media-preview appearance-preview">
          <span class="hint">${selected ? `预览：<b>${esc(selected.label)}</b> · 导出为 <code>${STUDIO_SELECTED_THEME_TEXTURE_PATH}</code>；用于开场 / 片尾 / 结算 / 暂停 / 设置弹窗的图片背板（叠加暗色渐变压暗文字区），不改游戏场景 PBR 贴图。` : '选一张底纹，导出成品会在开场、结算、暂停、设置等弹窗背板上使用它；不选则沿用模板暗色渐变背板。'}</span>
          ${selected ? `<img class="appearance-preview__img" src="${assetUrl(selected.app, selected.file)}" alt="${esc(selected.appTitle)} · ${esc(selected.label)} 底纹大图预览" />` : ''}
        </div>
      </section>`;
}

function renderModelLibraryBlock(c: GameConfig): string {
  const selectedId = c.assets?.model ?? null;
  const selected = libraryModelById(selectedId);
  const cards = LIBRARY_MODELS.map((it) => {
    const on = it.id === selectedId;
    return `<button type="button" class="appearance-card model-card ${on ? 'is-on' : ''}" data-action="model" data-model-id="${esc(it.id)}" role="option" aria-selected="${on}">
      <span class="appearance-card__thumb appearance-card__thumb--model"><img loading="lazy" src="${assetUrl(it.app, it.preview)}" alt="${esc(it.label)} 3D 摆件渲染" /></span>
      <strong>${esc(it.label)}</strong>
      <small>${esc(it.appTitle)} · GLB ${fmtBytes(it.bytes)}${on ? ' · 已选' : ''}</small>
    </button>`;
  }).join('');
  return `
      <section class="block" id="sec-model" data-model-library="ready" data-model-count="${LIBRARY_MODELS.length}">
        <div class="block__head"><h3>3D 收藏摆件 · 结算徽章</h3><span class="block__val">${selected ? `已选 ${esc(selected.label)} · ${esc(selected.appTitle)}` : '不附带摆件徽章'} · 库内 ${LIBRARY_MODELS.length} 件</span></div>
        <div class="appearance-grid" role="listbox" aria-label="3D 收藏摆件素材">
          <button type="button" class="appearance-card model-card appearance-card--default ${selected === null ? 'is-on' : ''}" data-action="model" data-model-id="" role="option" aria-selected="${selected === null}">
            <span class="appearance-card__thumb appearance-card__thumb--none">无</span>
            <strong>不附带摆件</strong>
            <small>结算 / 弹窗不显示角标（0 额外体积）</small>
          </button>
          ${cards}
        </div>
        <div class="media-preview appearance-preview">
          <span class="hint">${selected ? `预览：<b>${esc(selected.label)}</b>（${esc(selected.appTitle)}）· 导出附带渲染徽章 <code>${STUDIO_SELECTED_MODEL_PREVIEW_PATH}</code> 与 <code>${STUDIO_SELECTED_MODEL_PATH}</code>（${fmtBytes(selected.bytes)}）；结算 / 暂停 / 设置弹窗与片尾层打开时，右下角会亮起所选 3D 摆件徽章，不遮挡按钮、不拦截点击。` : '选一件 3D 摆件，导出成品会在结算、暂停、设置与片尾层打开时于右下角展示它的渲染徽章，并随包附带 GLB 原模型。'}</span>
          ${selected ? `<span class="appearance-preview__model"><img src="${assetUrl(selected.app, selected.preview)}" alt="${esc(selected.appTitle)} · ${esc(selected.label)} 3D 摆件大图预览" /></span>` : ''}
        </div>
      </section>`;
}

// ---------------------------------------------------------------------------
// Step 4 · 起名 / 合规 / 导出
// ---------------------------------------------------------------------------

function shareUrl(): string {
  const base = `${location.origin}${location.pathname}${location.search}`;
  return `${base}#c=${encodeConfigHash(state.config)}`;
}

function optionSummary(c: GameConfig): string[] {
  const tpl = templateOf(c);
  return tpl.options.map((o) => describeOption(c.template, o.key, c.options[o.key] ?? o.default));
}

function tierLabel(tier: 'ok' | 'warn' | 'fail'): string {
  return tier === 'ok' ? '预算内' : tier === 'warn' ? '接近上限' : '超出硬上限';
}

function renderStepExport(): string {
  const c = state.config;
  const tpl = templateOf(c);
  const theme = STUDIO_THEMES[c.theme];
  const pack = STUDIO_STYLE_PACKS[c.stylePack];
  const nameLen = charLen(c.brand.name);
  const subLen = charLen(c.brand.subtitle);
  const check = validateConfig(c);
  const locked = !state.compliance;
  const busy = state.exporting !== null;
  const libIcon = libraryIconById(c.assets?.icon);
  const libSplash = librarySplashById(c.assets?.splash);
  const libVideo = libraryVideoById(c.assets?.intro);
  const libOutro = libraryOutroById(c.assets?.outro);
  const libTransition = libraryTransitionById(c.assets?.transition);
  const libThemeTexture = libraryThemeTextureById(c.assets?.themeTexture);
  const libModel = libraryModelById(c.assets?.model);
  const le = state.lastExport;
  const exports: Array<{ form: ExportKind; title: string; sub: string; bullets: string[]; icon: string; recommended?: boolean; note?: string }> = [
    {
      form: 'pwa',
      title: 'PWA 安装套件',
      sub: 'ZIP · 首选',
      recommended: true,
      icon: '⬇',
      bullets: ['完整可安装 PWA：manifest + Service Worker + 四尺寸图标', 'Android / iOS / 桌面可添加到主屏，离线可玩', '附 licenses.html / licenses.json / README.txt 与合规文本'],
      note: `软目标 ${UI_EXPORT_LIMITS.zipSoftBytes / 1024 / 1024} MB · 硬上限 ${UI_EXPORT_LIMITS.zipHardBytes / 1024 / 1024} MB`,
    },
    {
      form: 'single',
      title: '单文件 HTML',
      sub: '单个 .html · 双击即玩',
      icon: '◈',
      bullets: ['内联入口 JS / CSS / 全部 3D 模型 / 音频 / 贴图 / 配置', 'file:// 直接打开，不需要服务器或联网', '导出前自动做体积门禁，超出 20 MB 硬上限将拒绝导出'],
      note: `软目标 ${UI_EXPORT_LIMITS.singleSoftBytes / 1024 / 1024} MB · 硬上限 ${UI_EXPORT_LIMITS.singleHardBytes / 1024 / 1024} MB`,
    },
    {
      form: 'static',
      title: '静态站点包',
      sub: 'ZIP · 任意托管',
      icon: '▣',
      bullets: ['与 PWA 套件同结构，移除 Service Worker 并关闭 SW 注册', '适合 GitHub Pages / 对象存储 / CDN 直接解压部署', '保留完整 licenses 与品牌清单'],
      note: `软目标 ${UI_EXPORT_LIMITS.zipSoftBytes / 1024 / 1024} MB · 硬上限 ${UI_EXPORT_LIMITS.zipHardBytes / 1024 / 1024} MB`,
    },
    {
      form: 'json',
      title: '配置 JSON',
      sub: '仅配置 · 可再次导入',
      icon: '{}',
      bullets: ['包含模板、品牌、主题、调色、主色、全部玩法参数与 generator 元信息', '可重新导入 Studio 复原，或交给 CLI / 二次编辑', '不包含图标文件（图标需重新上传）'],
      note: '纯文本 · 约 1 KB',
    },
  ];
  return `
    <div class="step">
      <header class="step__head">
        <div>
          <span class="eyebrow">STEP 04 · BRAND &amp; EXPORT</span>
          <h1>起名、确认合规、导出成品</h1>
          <p>名字最多 20 字、副标题最多 40 字。导出全部在浏览器本地完成，文件直接保存到本机。</p>
        </div>
      </header>

      <section class="block brand-block">
        <div class="brand-preview" style="background:linear-gradient(135deg, ${theme.bg}, ${theme.surface});color:${theme.ink};border-color:${theme.line}">
          <span class="brand-preview__kicker" style="color:${theme.accent}">${esc(tpl.nameEn.toUpperCase())}</span>
          <strong class="brand-preview__name">${esc(c.brand.name || tpl.defaultBrand.name)}</strong>
          <span class="brand-preview__sub">${esc(c.brand.subtitle || tpl.defaultBrand.subtitle)}</span>
          <span class="brand-preview__btn" style="background:${theme.accent};color:${theme.accentInk}">开始游戏</span>
        </div>
        <div class="brand-fields">
          <label class="field">
            <span class="field__label"><b>游戏名称</b><em class="${nameLen > 20 ? 'bad' : ''}">${nameLen} / 20</em></span>
            <input id="inp-brand-name" data-input="brand-name" type="text" value="${esc(c.brand.name)}" maxlength="20" placeholder="${esc(tpl.defaultBrand.name)}" autocomplete="off" />
            <small>运行时覆盖标题、启动屏、PWA 名称与安装名</small>
          </label>
          <label class="field">
            <span class="field__label"><b>副标题 / Tagline</b><em class="${subLen > 40 ? 'bad' : ''}">${subLen} / 40</em></span>
            <input id="inp-brand-subtitle" data-input="brand-subtitle" type="text" value="${esc(c.brand.subtitle)}" maxlength="40" placeholder="${esc(tpl.defaultBrand.subtitle)}" autocomplete="off" />
            <small>显示在菜单品牌副标题、SEO 描述与启动文案</small>
          </label>
          <div class="brand-fields__actions">
            <button type="button" class="btn btn--ghost btn--sm" data-action="brand-defaults">用回模板默认名</button>
            <span class="hint">默认：${esc(tpl.defaultBrand.name)} · ${esc(tpl.defaultBrand.subtitle)}</span>
          </div>
        </div>
      </section>

      <section class="block">
        <div class="block__head"><h3>方案摘要</h3><span class="block__val">指纹 <code>${configDigest(c)}</code> · ${check.ok ? '校验通过' : '校验有误'}</span></div>
        <dl class="summary">
          <div><dt>模板</dt><dd>${esc(tpl.name)} · ${esc(tpl.nameEn)}</dd></div>
          <div><dt>品牌</dt><dd>${esc(c.brand.name)} <span class="dim">/ ${esc(c.brand.subtitle)}</span></dd></div>
          <div><dt>皮肤</dt><dd>${esc(theme.label)} × ${esc(pack.label)} <span class="swatch-dot" style="background:${esc(c.accent)}"></span><code>${esc(c.accent)}</code></dd></div>
          <div><dt>图标</dt><dd>${state.icon ? `自定义 · ${esc(state.icon.sourceName)}（4 张 PNG · 优先）` : libIcon ? `素材库 · ${esc(libIcon.appTitle)}（4 张 PNG）` : '模板原生图标'}</dd></div>
          <div><dt>启动屏</dt><dd>${libSplash ? `素材库 · ${esc(libSplash.appTitle)}（横 + 竖双图）` : '模板原生启动屏'}</dd></div>
          <div><dt>片头视频</dt><dd>${libVideo ? `素材库 · ${esc(libVideo.appTitle)}（${videoTierBadge(libVideo.tier)} · ${fmtBytes(libVideo.bytes)} · 静音开场可跳过）` : '不播放片头（直接进入引擎开场）'}</dd></div>
          <div><dt>片尾视频</dt><dd>${libOutro ? `素材库 · ${esc(libOutro.appTitle)}（${fmtBytes(libOutro.bytes)} · 结算时自动播放可跳过）` : '不播放片尾'}</dd></div>
          <div><dt>开局转场</dt><dd>${libTransition ? `素材库 · ${esc(libTransition.appTitle)}（${fmtBytes(libTransition.bytes)} · 不拦截操作）` : '不播放转场'}</dd></div>
          <div><dt>主题底纹</dt><dd>${libThemeTexture ? `素材库 · ${esc(libThemeTexture.appTitle)} · ${esc(libThemeTexture.label)}（弹窗 / 过场背板）` : '默认暗色渐变背板'}</dd></div>
          <div><dt>3D 摆件</dt><dd>${libModel ? `素材库 · ${esc(libModel.appTitle)} · ${esc(libModel.label)}（徽章 + GLB ${fmtBytes(libModel.bytes)}）` : '不附带摆件徽章'}</dd></div>
          <div class="summary__wide"><dt>玩法</dt><dd><ul class="summary__opts">${optionSummary(c).map((s) => `<li>${esc(s)}</li>`).join('')}</ul></dd></div>
        </dl>
        ${!check.ok ? `<p class="form-error">${check.errors.map((x) => esc(`${x.path}: ${x.message}`)).join('；')}</p>` : ''}
      </section>

      <section class="block compliance ${state.compliance ? 'is-ok' : ''}">
        <label class="check">
          <input id="inp-compliance" data-input="compliance" type="checkbox" ${state.compliance ? 'checked' : ''} />
          <span class="check__box" aria-hidden="true"></span>
          <span class="check__text">
            <strong>我确认并同意合规要求（必选，未勾选禁止导出）</strong>
            <span>导出成品保留 MIT 许可与第三方声明；素材为原创或由本地 <b>Apache-2.0 可免费商用</b>模型（Z-Image-Turbo / Wan2.2 / ACE-Step 等）生成，生成内容无使用限制；自选素材库素材按 CC BY 4.0 / CC0 1.0 署名；不冒充官方、不用于违法用途。</span>
          </span>
        </label>
        <details class="license-details">
          <summary>查看模板许可登记（${esc(tpl.license.code)}）</summary>
          <p><b>素材：</b>${esc(tpl.license.assets)}</p>
          <ul>${tpl.license.models.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
          <p class="dim">导出包内附 <code>licenses.html</code>、<code>licenses.json</code>、<code>README.txt</code>，以及仓库根 <code>LICENSE</code> 与 <code>THIRD_PARTY_NOTICES.md</code>。</p>
        </details>
      </section>

      <section class="block">
        <div class="block__head"><h3>导出成品</h3><span class="block__val">${locked ? '请先勾选合规确认' : '已解锁 · 4 种形态'}</span></div>
        <div class="export-grid">
          ${exports
            .map((ex) => {
              const isBusy = state.exporting === ex.form;
              return `
            <article class="export-card ${ex.recommended ? 'export-card--rec' : ''} ${locked ? 'is-locked' : ''}">
              ${ex.recommended ? '<span class="export-card__badge">首选</span>' : ''}
              <div class="export-card__head"><span class="export-card__icon">${ex.icon}</span><div><h3>${esc(ex.title)}</h3><small>${esc(ex.sub)}</small></div></div>
              <ul>${ex.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
              <p class="export-card__note">${esc(ex.note ?? '')}</p>
              <button type="button" class="btn ${ex.recommended ? 'btn--primary' : 'btn--ghost'} btn--block" data-action="export" data-form="${ex.form}" ${locked || busy ? 'disabled' : ''}>
                ${isBusy ? '正在生成…' : `导出${ex.title.replace('配置 JSON', ' JSON')}`}
              </button>
            </article>`;
            })
            .join('')}
        </div>
        ${le ? `<div class="last-export ${le.error ? 'is-err' : ''}" role="status">
          ${le.error
            ? `<strong>导出失败</strong><span>${esc(le.error)}</span>`
            : `<strong>✓ 上次导出：${esc(le.filename ?? '')}</strong><span>${fmtBytes(le.bytes ?? 0)} · <b class="tier tier--${le.tier ?? 'ok'}">${le.tier ? tierLabel(le.tier) : ''}</b> · ${esc((le.at ?? '').replace('T', ' ').slice(0, 19))} UTC</span>`}
        </div>` : ''}
      </section>

      <section class="block share-block">
        <div class="block__head"><h3>配置分享链接</h3><span class="block__val">#c=… · 只含配置，不含图标文件</span></div>
        <div class="share-row">
          <input id="inp-share" data-input="share" type="text" readonly value="${esc(shareUrl())}" aria-label="配置分享链接" />
          <button type="button" class="btn btn--ghost btn--sm" data-action="copy-share">复制链接</button>
        </div>
        <p class="hint">把链接发给团队或自己：打开 Studio 会自动还原模板、品牌、皮肤与全部玩法参数，再继续微调。</p>
      </section>

      <footer class="step__foot">
        <span class="hint">${locked ? '⚠ 勾选合规确认后即可导出 4 种形态' : '准备就绪 · 导出即在本机生成文件'}</span>
        <div class="step__nav">
          <button type="button" class="btn btn--ghost" data-action="prev">← 上一步</button>
          <button type="button" class="btn btn--primary" data-action="export" data-form="pwa" ${locked || busy ? 'disabled' : ''}>${state.exporting === 'pwa' ? '正在生成…' : '一键导出 PWA 套件（首选）'}</button>
        </div>
      </footer>
    </div>`;
}

// ---------------------------------------------------------------------------
// 总渲染（仅 workspace；预览 iframe 是稳定节点，不随渲染重建）
// ---------------------------------------------------------------------------

function renderWorkspace(preserveFocus = false): void {
  const active = document.activeElement as HTMLElement | null;
  const keepId = preserveFocus && active && $workspace.contains(active) ? active.id : '';
  const selStart = keepId && typeof (active as HTMLInputElement).selectionStart === 'number' ? (active as HTMLInputElement).selectionStart : null;
  const selEnd = keepId && typeof (active as HTMLInputElement).selectionEnd === 'number' ? (active as HTMLInputElement).selectionEnd : null;
  let html = '';
  if (state.step === 0) html = renderStepTemplates();
  else if (state.step === 1) html = renderStepOptions();
  else if (state.step === 2) html = renderStepSkin();
  else html = renderStepExport();
  $workspace.innerHTML = html;
  $workspace.dataset.step = String(state.step);
  if (keepId) {
    const el = document.getElementById(keepId) as HTMLInputElement | null;
    if (el) {
      el.focus({ preventScroll: true });
      if (selStart !== null && selEnd !== null && typeof el.setSelectionRange === 'function' && el.type !== 'checkbox' && el.type !== 'color' && el.type !== 'file') {
        try {
          el.setSelectionRange(selStart, selEnd);
        } catch {
          /* 某些 input 类型不支持选区 */
        }
      }
    }
  }
}

function goStep(step: StepIndex): void {
  state.step = step;
  renderWorkspace(false);
  updateChrome();
  const ws = $workspace;
  if (ws.scrollIntoView) ws.scrollIntoView({ behavior: 'smooth', block: 'start' });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function selectTemplate(slug: TemplateSlug, step?: StepIndex): void {
  if (slug === state.config.template) {
    if (step !== undefined) goStep(step);
    return;
  }
  revokeIconUrls(state.icon?.items ?? null);
  state.icon = null;
  state.iconError = null;
  state.config = createDefaultConfig(slug);
  state.recent = [slug, ...state.recent.filter((s) => s !== slug)].slice(0, 4);
  persist();
  if (step !== undefined) state.step = step;
  renderWorkspace(false);
  updateChrome();
  loadPreview();
}

// ---------------------------------------------------------------------------
// 导出
// ---------------------------------------------------------------------------

async function runExport(form: ExportKind): Promise<LastExport> {
  if (!state.compliance) {
    toast('请先勾选「合规确认」，再导出成品', 'error');
    return { form, error: 'compliance-required' };
  }
  if (state.exporting) return state.lastExport ?? { form, error: 'busy' };
  state.exporting = form;
  state.lastExport = null;
  renderWorkspace(true);
  updateChrome();
  try {
    const cfg = normalizeConfig(state.config);
    const base = exportFileBase(cfg);
    let bytes: Uint8Array;
    let filename: string;
    let blob: Blob;
    let tier: 'ok' | 'warn' | 'fail' = 'ok';
    const exportedAt = new Date().toISOString();
    if (form === 'json') {
      const text = serializeConfig(cfg, { version: STUDIO_VERSION, exportedAt });
      bytes = new TextEncoder().encode(text);
      filename = `${base}.game.config.json`;
      blob = bytesToBlob(bytes, 'application/json');
    } else {
      // 导出内核按需加载：单文件 / zip / 白标文本不进首屏包（首屏 JS gzip ≤64KB）。
      const { buildSingleHtmlFromBundle, buildZipExport, sizeTier, EXPORT_LIMITS } = await import('@games3d/studio-core/export');
      const tpl = templateOf(cfg);
      const [bundle, legal] = await Promise.all([loadBundle(cfg.template), loadLegal()]);
      const replacedFiles = new Map<string, Uint8Array>();
      const fetchAsset = async (app: string, file: string, label: string): Promise<Uint8Array> => {
        const res = await fetch(assetUrl(app, file), { cache: 'no-store' });
        if (!res.ok) throw new Error(`加载${label}失败（HTTP ${res.status}）：${app}/${file}`);
        return new Uint8Array(await res.arrayBuffer());
      };
      if (cfg.assets?.bgm) {
        const item = libraryItemById(cfg.assets.bgm);
        if (!item || item.slot !== 'bgm') throw new Error(`素材库中找不到所选配乐：${cfg.assets.bgm}`);
        replacedFiles.set(STUDIO_SELECTED_BGM_PATH, await fetchAsset(item.app, item.file, '所选配乐'));
      }
      const libraryIcons: IconOverride = {};
      if (cfg.assets?.icon && !state.icon) {
        const set = libraryIconById(cfg.assets.icon);
        if (!set) throw new Error(`素材库中找不到所选图标套组：${cfg.assets.icon}`);
        const [i192, i512, iMask, iApple] = await Promise.all([
          fetchAsset(set.app, set.files.icon192, '图标 192'),
          fetchAsset(set.app, set.files.icon512, '图标 512'),
          fetchAsset(set.app, set.files.maskable512, 'Maskable 图标'),
          fetchAsset(set.app, set.files.appleTouch, 'Apple Touch 图标'),
        ]);
        libraryIcons['icons/icon-192.png'] = i192;
        libraryIcons['icons/icon-512.png'] = i512;
        libraryIcons['icons/icon-maskable-512.png'] = iMask;
        libraryIcons['icons/apple-touch-icon.png'] = iApple;
      }
      if (cfg.assets?.splash) {
        const pair = librarySplashById(cfg.assets.splash);
        if (!pair) throw new Error(`素材库中找不到所选启动屏：${cfg.assets.splash}`);
        const [land, port] = await Promise.all([
          fetchAsset(pair.app, pair.landscape, '横屏启动屏'),
          fetchAsset(pair.app, pair.portrait, '竖屏启动屏'),
        ]);
        replacedFiles.set('assets/ui/splash-landscape.webp', land);
        replacedFiles.set('assets/ui/splash-portrait.webp', port);
      }
      if (cfg.assets?.intro) {
        const video = libraryVideoById(cfg.assets.intro);
        if (!video) throw new Error(`素材库中找不到所选片头视频：${cfg.assets.intro}`);
        replacedFiles.set(STUDIO_SELECTED_INTRO_PATH, await fetchAsset(video.app, video.file, '所选片头视频'));
      }
      if (cfg.assets?.outro) {
        const outro = libraryOutroById(cfg.assets.outro);
        if (!outro) throw new Error(`素材库中找不到所选片尾视频：${cfg.assets.outro}`);
        replacedFiles.set(STUDIO_SELECTED_OUTRO_PATH, await fetchAsset(outro.app, outro.file, '所选片尾视频'));
      }
      if (cfg.assets?.transition) {
        const transition = libraryTransitionById(cfg.assets.transition);
        if (!transition) throw new Error(`素材库中找不到所选转场视频：${cfg.assets.transition}`);
        replacedFiles.set(STUDIO_SELECTED_TRANSITION_PATH, await fetchAsset(transition.app, transition.file, '所选转场视频'));
      }
      if (cfg.assets?.themeTexture) {
        const texture = libraryThemeTextureById(cfg.assets.themeTexture);
        if (!texture) throw new Error(`素材库中找不到所选主题底纹：${cfg.assets.themeTexture}`);
        replacedFiles.set(STUDIO_SELECTED_THEME_TEXTURE_PATH, await fetchAsset(texture.app, texture.file, '所选主题底纹'));
      }
      if (cfg.assets?.model) {
        const model = libraryModelById(cfg.assets.model);
        if (!model) throw new Error(`素材库中找不到所选 3D 摆件：${cfg.assets.model}`);
        const [preview, glb] = await Promise.all([
          fetchAsset(model.app, model.preview, '3D 摆件预览'),
          fetchAsset(model.app, model.file, '3D 摆件模型'),
        ]);
        replacedFiles.set(STUDIO_SELECTED_MODEL_PREVIEW_PATH, preview);
        replacedFiles.set(STUDIO_SELECTED_MODEL_PATH, glb);
      }
      const exportBundle = replacedFiles.size
        ? {
            ...bundle,
            files: [
              ...bundle.files.filter((f) => !replacedFiles.has(f.path.replace(/^\.\//, ''))),
              ...[...replacedFiles.entries()].map(([path, data]) => ({ path, data })),
            ],
          }
        : bundle;
      const effectiveIcons: IconOverride | undefined = state.icon?.icons ?? (Object.keys(libraryIcons).length ? libraryIcons : undefined);
      const opts = {
        version: bundle.version || STUDIO_VERSION,
        exportedAt,
        icons: effectiveIcons,
        legal,
      };
      if (form === 'single') {
        const res = await buildSingleHtmlFromBundle(exportBundle, cfg, opts);
        if (res.bytes > EXPORT_LIMITS.singleHardBytes) {
          throw new Error(`单文件 ${(res.bytes / 1024 / 1024).toFixed(2)} MB 超出 ${EXPORT_LIMITS.singleHardBytes / 1024 / 1024} MB 硬上限，请改用 PWA 套件导出`);
        }
        bytes = new TextEncoder().encode(res.html);
        filename = `${base}-${tpl.slug}-single.html`;
        blob = new Blob([res.html], { type: 'text/html;charset=utf-8' });
        tier = sizeTier(res.bytes, EXPORT_LIMITS.singleSoftBytes, EXPORT_LIMITS.singleHardBytes);
      } else {
        const res = await buildZipExport(exportBundle, cfg, form, opts);
        bytes = res.zip.bytes;
        filename = `${base}-${form}.zip`;
        blob = bytesToBlob(bytes, 'application/zip');
        tier = sizeTier(bytes.byteLength, EXPORT_LIMITS.zipSoftBytes, EXPORT_LIMITS.zipHardBytes);
      }
    }
    state.lastExport = { form, filename, bytes: bytes.byteLength, tier, at: exportedAt };
    triggerDownload(blob, filename);
    toast(`已导出 ${filename}（${fmtBytes(bytes.byteLength)}）`, 'ok');
    return state.lastExport;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    state.lastExport = { form, error: message };
    toast(`导出失败：${message}`, 'error');
    return state.lastExport;
  } finally {
    state.exporting = null;
    renderWorkspace(true);
    updateChrome();
  }
}

// ---------------------------------------------------------------------------
// 事件
// ---------------------------------------------------------------------------

function onAction(action: string, el: HTMLElement): void {
  const c = state.config;
  switch (action) {
    case 'jump': {
      const targetId = el.dataset.target ?? '';
      const targetEl = targetId ? document.getElementById(targetId) : null;
      if (targetEl && targetEl.scrollIntoView) targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      break;
    }
    case 'step': {
      const step = Number(el.dataset.step) as StepIndex;
      if (step >= 0 && step <= 3) goStep(step);
      break;
    }
    case 'next':
      if (state.step < 3) goStep((state.step + 1) as StepIndex);
      break;
    case 'prev':
      if (state.step > 0) goStep((state.step - 1) as StepIndex);
      break;
    case 'bgm': {
      const id = el.dataset.bgmId ?? '';
      if (id && !libraryItemById(id)) {
        toast('素材库中找不到所选配乐', 'error');
        break;
      }
      const nextAssets = { ...(c.assets ?? {}) };
      if (id) nextAssets.bgm = id;
      else delete nextAssets.bgm;
      setConfig({ ...c, assets: nextAssets }, { preview: false });
      renderWorkspace(true);
      toast(id ? `已选配乐：${libraryItemById(id)?.assetId ?? id}（导出后生效）` : '配乐已恢复跟随模板默认', 'ok');
      break;
    }
    case 'icon-lib': {
      const id = el.dataset.iconId ?? '';
      const set = libraryIconById(id);
      if (id && !set) {
        toast('素材库中找不到所选图标套组', 'error');
        break;
      }
      const nextAssets = { ...(c.assets ?? {}) };
      if (id) nextAssets.icon = id;
      else delete nextAssets.icon;
      setConfig({ ...c, assets: nextAssets }, { preview: false });
      renderWorkspace(true);
      toast(id ? `已选素材库图标：${set?.appTitle ?? id}（${state.icon ? '自定义图标优先；' : ''}导出后生效）` : '图标已恢复跟随模板原生', 'ok');
      break;
    }
    case 'icon-lib-clear': {
      const nextAssets = { ...(c.assets ?? {}) };
      delete nextAssets.icon;
      setConfig({ ...c, assets: nextAssets }, { preview: false });
      renderWorkspace(true);
      toast('图标已恢复跟随模板原生', 'ok');
      break;
    }
    case 'splash': {
      const id = el.dataset.splashId ?? '';
      const pair = librarySplashById(id);
      if (id && !pair) {
        toast('素材库中找不到所选启动屏', 'error');
        break;
      }
      const nextAssets = { ...(c.assets ?? {}) };
      if (id) nextAssets.splash = id;
      else delete nextAssets.splash;
      setConfig({ ...c, assets: nextAssets }, { preview: false });
      renderWorkspace(true);
      toast(id ? `已选启动屏：${pair?.appTitle ?? id}（导出后生效）` : '启动屏已恢复跟随模板原生', 'ok');
      break;
    }
    case 'intro': {
      const id = el.dataset.introId ?? '';
      const video = libraryVideoById(id);
      if (id && !video) {
        toast('素材库中找不到所选片头视频', 'error');
        break;
      }
      const nextAssets = { ...(c.assets ?? {}) };
      if (id) nextAssets.intro = id;
      else delete nextAssets.intro;
      setConfig({ ...c, assets: nextAssets }, { preview: false });
      renderWorkspace(true);
      toast(id ? `已选片头视频：${video?.appTitle ?? id}（导出后生效）` : '已取消片头视频，直接进入引擎开场', 'ok');
      break;
    }
    case 'outro':
    case 'transition': {
      const isOutro = action === 'outro';
      const id = (isOutro ? el.dataset.outroId : el.dataset.transitionId) ?? '';
      const video = isOutro ? libraryOutroById(id) : libraryTransitionById(id);
      if (id && !video) {
        toast(`素材库中找不到所选${isOutro ? '片尾' : '转场'}视频`, 'error');
        break;
      }
      const nextAssets = { ...(c.assets ?? {}) };
      if (id) nextAssets[isOutro ? 'outro' : 'transition'] = id;
      else delete nextAssets[isOutro ? 'outro' : 'transition'];
      setConfig({ ...c, assets: nextAssets }, { preview: false });
      renderWorkspace(true);
      toast(id ? `已选${isOutro ? '片尾' : '转场'}视频：${video?.appTitle ?? id}（导出后生效）` : (isOutro ? '已取消片尾视频' : '已取消转场视频'), 'ok');
      break;
    }
    case 'theme-texture': {
      const id = el.dataset.themeTextureId ?? '';
      const texture = libraryThemeTextureById(id);
      if (id && !texture) {
        toast('素材库中找不到所选主题底纹', 'error');
        break;
      }
      const nextAssets = { ...(c.assets ?? {}) };
      if (id) nextAssets.themeTexture = id;
      else delete nextAssets.themeTexture;
      setConfig({ ...c, assets: nextAssets }, { preview: false });
      renderWorkspace(true);
      toast(id ? `已选主题底纹：${texture?.label ?? id}（导出后生效）` : '主题底纹已恢复默认背板', 'ok');
      break;
    }
    case 'model': {
      const id = el.dataset.modelId ?? '';
      const model = libraryModelById(id);
      if (id && !model) {
        toast('素材库中找不到所选 3D 摆件', 'error');
        break;
      }
      const nextAssets = { ...(c.assets ?? {}) };
      if (id) nextAssets.model = id;
      else delete nextAssets.model;
      setConfig({ ...c, assets: nextAssets }, { preview: false });
      renderWorkspace(true);
      toast(id ? `已选 3D 摆件：${model?.label ?? id}（导出后生效）` : '已取消 3D 摆件徽章', 'ok');
      break;
    }
    case 'select-template':
      if (el.dataset.slug) selectTemplate(el.dataset.slug as TemplateSlug);
      break;
    case 'random-template': {
      const pool = TEMPLATES.filter((t) => t.slug !== c.template);
      const pick = pool[Math.floor(Math.random() * pool.length)] ?? TEMPLATES[0]!;
      selectTemplate(pick.slug);
      toast(`随机选中：${pick.name}`);
      break;
    }
    case 'toggle-favorite': {
      const slug = el.dataset.slug ?? '';
      state.favorites = state.favorites.includes(slug) ? state.favorites.filter((s) => s !== slug) : [...state.favorites, slug];
      persist();
      renderWorkspace(true);
      updateChrome();
      break;
    }
    case 'category':
      state.category = (el.dataset.cat as CategoryFilter) ?? 'all';
      renderWorkspace(true);
      break;
    case 'style-category':
      state.styleCategory = (el.dataset.cat as StyleCategory) ?? 'all';
      renderWorkspace(false);
      break;
    case 'clear-filters':
      state.search = '';
      state.category = 'all';
      state.styleCategory = 'all';
      renderWorkspace(false);
      break;
    case 'option-toggle': {
      const key = el.dataset.key ?? '';
      const cur = Boolean(c.options[key]);
      setConfig({ ...c, options: { ...c.options, [key]: !cur } }, { preview: false });
      renderWorkspace(true);
      schedulePreview();
      break;
    }
    case 'option-choice': {
      const key = el.dataset.key ?? '';
      const opt = templateOf(c).options.find((o) => o.key === key);
      let value: OptionValue = el.dataset.value ?? '';
      if (opt && opt.kind === 'choice') {
        const hit = opt.options.find((ch) => String(ch.value) === el.dataset.value);
        if (hit) value = hit.value;
      }
      if (c.options[key] === value) break;
      const next = { ...c, options: { ...c.options, [key]: value } };
      setConfig(next, { preview: false });
      renderWorkspace(true);
      schedulePreview();
      break;
    }
    case 'reset-options':
      setConfig({ ...c, options: createDefaultConfig(c.template).options }, { preview: false });
      renderWorkspace(false);
      schedulePreview();
      toast('已恢复模板默认玩法参数');
      break;
    case 'theme': {
      const theme = el.dataset.theme as ThemeKey;
      if (!THEME_KEYS.includes(theme) || theme === c.theme) break;
      setConfig({ ...c, theme }, { preview: false });
      renderWorkspace(true);
      schedulePreview();
      break;
    }
    case 'style': {
      const sp = el.dataset.style as StylePackKey;
      if (!STYLE_PACK_KEYS.includes(sp) || sp === c.stylePack) break;
      setConfig({ ...c, stylePack: sp }, { preview: false });
      renderWorkspace(true);
      schedulePreview();
      break;
    }
    case 'accent': {
      const hex = normalizeHex(el.dataset.accent);
      if (!hex || hex === c.accent) break;
      setConfig({ ...c, accent: hex }, { preview: false });
      renderWorkspace(true);
      schedulePreview();
      break;
    }
    case 'reset-accent': {
      const base = templateOf(c).accent;
      if (base === c.accent) break;
      setConfig({ ...c, accent: base }, { preview: false });
      renderWorkspace(true);
      schedulePreview();
      break;
    }
    case 'icon-clear':
      revokeIconUrls(state.icon?.items ?? null);
      state.icon = null;
      state.iconError = null;
      renderWorkspace(false);
      break;
    case 'brand-defaults': {
      const def = templateOf(c).defaultBrand;
      state.config = { ...c, brand: { ...def } };
      persist();
      renderWorkspace(false);
      updateChrome();
      schedulePreview();
      break;
    }
    case 'copy-share':
      void copyShare();
      break;
    case 'export':
      if (el.dataset.form) void runExport(el.dataset.form as ExportKind);
      break;
    default:
      break;
  }
}

async function copyShare(): Promise<void> {
  const url = shareUrl();
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      toast('分享链接已复制到剪贴板', 'ok');
      return;
    }
  } catch {
    /* 回退到 execCommand */
  }
  const inp = document.getElementById('inp-share') as HTMLInputElement | null;
  if (inp) {
    inp.select();
    try {
      document.execCommand('copy');
      toast('分享链接已复制到剪贴板', 'ok');
      return;
    } catch {
      /* ignore */
    }
  }
  toast('复制失败，请手动选中链接复制', 'error');
}

async function handleIconFile(file: File | undefined | null): Promise<void> {
  if (!file) return;
  state.iconBusy = true;
  state.iconError = null;
  renderWorkspace(false);
  try {
    const bg = '#' + (STUDIO_THEMES[state.config.theme]?.surface ?? '#111a33').replace('#', '');
    const res = await buildIconsFromFile(file, bg);
    revokeIconUrls(state.icon?.items ?? null);
    state.icon = { icons: res.icons, items: res.items, sourceName: res.source.name, sourceBytes: res.source.bytes, sourceDims: `${res.source.width}×${res.source.height}` };
    toast(`图标已生成：4 张 PNG（${res.items.map((i) => i.size).join(' / ')} px）`, 'ok');
  } catch (err) {
    state.iconError = err instanceof Error ? err.message : String(err);
    toast(state.iconError, 'error');
  } finally {
    state.iconBusy = false;
    renderWorkspace(false);
  }
}

document.addEventListener('click', (ev) => {
  const target = ev.target as HTMLElement | null;
  const el = target?.closest<HTMLElement>('[data-action]');
  if (!el) return;
  // 静态区域按钮由各自监听处理（避免重复）
  if (el.dataset.action === 'pv-reload' || el.dataset.action === 'pv-fullscreen' || el.dataset.action === 'pv-play') return;
  ev.preventDefault();
  onAction(el.dataset.action ?? '', el);
});

$workspace.addEventListener('input', (ev) => {
  const el = ev.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
  if (!el || !el.dataset.input) return;
  const kind = el.dataset.input;
  const c = state.config;
  if (kind === 'search') {
    state.search = el.value;
    renderWorkspace(true);
  } else if (kind === 'brand-name') {
    const value = clampChars(el.value, 20);
    state.config = { ...c, brand: { ...c.brand, name: value } };
    persist();
    updateChrome();
    schedulePreview();
    renderWorkspace(true);
  } else if (kind === 'brand-subtitle') {
    const value = clampChars(el.value, 40);
    state.config = { ...c, brand: { ...c.brand, subtitle: value } };
    persist();
    updateChrome();
    schedulePreview();
    renderWorkspace(true);
  } else if (kind === 'accent-color') {
    const hex = normalizeHex(el.value);
    if (hex && hex !== c.accent) {
      setConfig({ ...c, accent: hex }, { preview: false });
      renderWorkspace(true);
      schedulePreview();
    }
  } else if (kind === 'accent-hex') {
    const hex = normalizeHex(el.value);
    if (hex) {
      if (hex !== c.accent) {
        setConfig({ ...c, accent: hex }, { preview: false });
        schedulePreview();
      }
      // 更新周边衍生色块而不打断输入（完整重绘在 change 时进行）
      const nextAcc = deriveAccent(hex, STUDIO_THEMES[c.theme].bg, STUDIO_THEMES[c.theme].mode);
      const derived = $workspace.querySelectorAll<HTMLElement>('.derived__chip');
      const vals = [nextAcc.base, nextAcc.top, nextAcc.strong, nextAcc.soft, nextAcc.ink];
      derived.forEach((chip, i) => {
        const dot = chip.querySelector<HTMLElement>('span');
        const code = chip.querySelector<HTMLElement>('code');
        if (dot) dot.style.background = vals[i] ?? '';
        if (code) code.textContent = vals[i] ?? '';
      });
    } else {
      el.classList.add('is-invalid');
    }
  }
});

$workspace.addEventListener('change', (ev) => {
  const el = ev.target as HTMLInputElement | null;
  if (!el || !el.dataset.input) return;
  if (el.dataset.input === 'compliance') {
    state.compliance = el.checked;
    renderWorkspace(false);
    updateChrome();
  } else if (el.dataset.input === 'accent-hex') {
    const hex = normalizeHex(el.value) ?? state.config.accent;
    setConfig({ ...state.config, accent: hex }, { preview: false });
    renderWorkspace(true);
    schedulePreview();
  } else if (el.dataset.input === 'icon-file') {
    void handleIconFile(el.files?.[0]);
  }
});

// 顶部静态按钮
document.getElementById('pv-reload')?.addEventListener('click', () => {
  clearBundleCache();
  loadPreview();
  toast('预览已重载');
});
document.getElementById('pv-play')?.addEventListener('click', startPreviewRun);
document.getElementById('pv-fullscreen')?.addEventListener('click', toggleFullscreen);
document.addEventListener('fullscreenchange', updateChrome);
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && document.fullscreenElement) void document.exitFullscreen?.();
});

// 导入配置 JSON
const importBtn = document.getElementById('import-btn');
const importFile = document.getElementById('import-file') as HTMLInputElement | null;
importBtn?.addEventListener('click', () => importFile?.click());
importFile?.addEventListener('change', () => {
  const file = importFile.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const cfg = parseConfigJson(String(reader.result ?? ''));
    if (!cfg) {
      toast('导入失败：不是有效的 Studio 配置 JSON', 'error');
      return;
    }
    state.config = cfg;
    state.step = 3;
    persist();
    renderWorkspace(false);
    updateChrome();
    loadPreview();
    toast(`已导入配置：${cfg.brand.name} · ${getTemplate(cfg.template)?.name ?? cfg.template}`, 'ok');
  };
  reader.readAsText(file);
  importFile.value = '';
});

$frame.addEventListener('load', () => {
  // 具体就绪状态由 watchPreviewReady 轮询调试钩子；这里只处理 about:blank 占位
  if ($frame.src === 'about:blank') return;
});

// ---------------------------------------------------------------------------
// 调试 / e2e 钩子 window.__studio
// ---------------------------------------------------------------------------

interface StudioDebug {
  version: string;
  ready: boolean;
  templates: string[];
  getState(): Record<string, unknown>;
  getConfig(): GameConfig;
  setTemplate(slug: TemplateSlug): void;
  setConfig(patch: Partial<GameConfig>): void;
  setOption(key: string, value: OptionValue): void;
  goStep(step: StepIndex): void;
  reloadPreview(): void;
  waitPreviewReady(timeoutMs?: number): Promise<boolean>;
  setCompliance(v: boolean): void;
  exportForm(form: ExportKind): Promise<LastExport>;
  getLastExport(): LastExport | null;
  getPreviewInfo(): Record<string, unknown>;
  readPreview(): Record<string, unknown> | null;
  resetAll(): void;
}

const debug: StudioDebug = {
  version: STUDIO_VERSION,
  ready: false,
  templates: TEMPLATES.map((t) => t.slug),
  getState() {
    return {
      step: state.step,
      template: state.config.template,
      brand: { ...state.config.brand },
      theme: state.config.theme,
      stylePack: state.config.stylePack,
      accent: state.config.accent,
      options: { ...state.config.options },
      assets: { ...(state.config.assets ?? {}) },
      library: { bgm: LIBRARY_BGM.length, iconSets: LIBRARY_ICONS.length, splashPairs: LIBRARY_SPLASHES.length, videos: LIBRARY_VIDEOS.length, outros: LIBRARY_OUTROS.length, transitions: LIBRARY_TRANSITIONS.length, themeTextures: LIBRARY_THEME_TEXTURES.length, models: LIBRARY_MODELS.length },
      digest: configDigest(state.config),
      favorites: [...state.favorites],
      recent: [...state.recent],
      search: state.search,
      category: state.category,
      styleCategory: state.styleCategory,
      hasIcon: state.icon !== null,
      iconItems: state.icon ? state.icon.items.map((i) => ({ key: i.key, size: i.size, bytes: i.bytes })) : null,
      iconBusy: state.iconBusy,
      iconError: state.iconError,
      compliance: state.compliance,
      exporting: state.exporting,
      lastExport: state.lastExport,
      previewSwitches: state.previewSwitches,
      previewDestroyCalls: state.previewDestroyCalls,
      previewReady: state.previewReady,
      summary: configSummary(state.config),
    };
  },
  getConfig() {
    return cloneConfig(state.config);
  },
  setTemplate(slug) {
    selectTemplate(slug);
  },
  setConfig(patch) {
    const merged = normalizeConfig({ ...state.config, ...patch, options: { ...state.config.options, ...(patch.options ?? {}) } });
    state.config = merged;
    persist();
    renderWorkspace(false);
    updateChrome();
    loadPreview();
  },
  setOption(key, value) {
    const c = state.config;
    state.config = normalizeConfig({ ...c, options: { ...c.options, [key]: value } });
    persist();
    renderWorkspace(false);
    updateChrome();
    loadPreview();
  },
  goStep(step) {
    goStep(step);
  },
  reloadPreview() {
    loadPreview();
  },
  async waitPreviewReady(timeoutMs = 30_000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      if (state.previewReady) return true;
      await new Promise((r) => setTimeout(r, 120));
    }
    return false;
  },
  setCompliance(v) {
    state.compliance = !!v;
    renderWorkspace(false);
    updateChrome();
  },
  exportForm(form) {
    return runExport(form);
  },
  getLastExport() {
    return state.lastExport;
  },
  getPreviewInfo() {
    return {
      url: previewUrl(),
      frameSrc: $frame.src,
      switches: state.previewSwitches,
      destroyCalls: state.previewDestroyCalls,
      ready: state.previewReady,
      status: $pvStatus.dataset.state ?? 'idle',
      errors: Array.from(document.querySelectorAll('.form-error')).map((n) => n.textContent ?? ''),
      width: $frame.clientWidth,
      height: $frame.clientHeight,
    };
  },
  readPreview() {
    const tpl = templateOf(state.config);
    try {
      const win = $frame.contentWindow as unknown as Record<string, unknown> | null;
      const hook = win?.[tpl.debugHook] as
        | {
            ready?: boolean;
            errors?: string[];
            version?: string;
            whitelabel?: () => Record<string, unknown>;
            getState?: () => Record<string, unknown>;
            stageStats?: () => Record<string, unknown>;
          }
        | undefined;
      if (!hook) return null;
      const doc = $frame.contentDocument;
      const wlStyle = doc?.getElementById('g3d-whitelabel');
      return {
        hookName: tpl.debugHook,
        ready: hook.ready === true,
        version: hook.version ?? null,
        errors: [...(hook.errors ?? [])],
        whitelabel: hook.whitelabel ? hook.whitelabel() : null,
        state: hook.getState ? hook.getState() : null,
        appPhase: doc?.getElementById('app')?.dataset.phase ?? null,
        stats: hook.stageStats ? hook.stageStats() : null,
        docTitle: doc?.title ?? null,
        brandTitle: doc?.querySelector('.boot-brand, .lr-menu__title, .tm-brand__title, .wh-brand__title, .hp-brand__title')?.textContent ?? null,
        rootDataset: doc?.documentElement.dataset ? { ...doc.documentElement.dataset } : null,
        hasWhitelabelStyle: !!wlStyle,
        canvasFilter: doc?.querySelector('canvas#gl, canvas.game-canvas') ? getComputedStyle(doc.querySelector('canvas#gl, canvas.game-canvas') as Element).filter : null,
        bodyBg: doc?.body ? getComputedStyle(doc.body).backgroundColor : null,
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  },
  resetAll() {
    revokeIconUrls(state.icon?.items ?? null);
    state.icon = null;
    state.iconBusy = false;
    state.iconError = null;
    state.compliance = false;
    state.lastExport = null;
    state.search = '';
    state.category = 'all';
    state.styleCategory = 'all';
    state.favorites = [];
    state.recent = [];
    state.step = 0;
    state.config = createDefaultConfig('lane-runner');
    persist();
    clearBundleCache();
    renderWorkspace(false);
    updateChrome();
    loadPreview();
  },
};

(window as unknown as { __studio?: StudioDebug }).__studio = debug;

// ---------------------------------------------------------------------------
// 启动
// ---------------------------------------------------------------------------

function boot(): void {
  const v = document.getElementById('top-version');
  if (v) v.textContent = `v${STUDIO_VERSION}`;
  renderWorkspace(false);
  updateChrome();
  loadPreview();
  $app.dataset.ready = '1';
  debug.ready = true;
  if (hashConfig) {
    toast('已从分享链接还原配置', 'ok');
  }
}

boot();

// 页面卸载 / 隐藏时释放预览的 GPU 资源（Studio 自身销毁约定）
window.addEventListener('pagehide', () => {
  destroyPreview();
  revokeIconUrls(state.icon?.items ?? null);
});
declare global {
  interface Window {
    __studio?: StudioDebug;
  }
}