/**
 * SpecForge 统一工作台（阶段 B 统一工作台 + 阶段 C GameSpec 制作档案 + 阶段 D 素材工坊）。
 * 工作台：左侧 143 个模板库（全部 / 2D / 3D + 分类 + 搜索 + 收藏）｜中间实时预览｜右侧配置与导出｜底部「生成管线」抽屉 + 制作档案弹窗。
 * 素材工坊：1,455 件独立素材（筛选 / 搜索 / 预览 / 署名复制与下载 / 原文件下载 / 跳回来源模板；含 80 条过场视频：20 片头轻量 + 20 片头母版 + 20 片尾 + 20 开局转场）。
 * 所有引擎差异都收在 packages/engine-adapters 后面，这里只认 EngineAdapter 契约与预生成的只读 JSON（GameSpec / AssetCatalog）。
 */
// 2027-01-01 扩容：目录（2D/3D/60 应用）不再内联进入口 JS，而是作为独立数据 chunk 按需加载
// （Vite 自动分包），入口代码只保留 UI / 适配器逻辑；首屏关键路径口径见 audit-bundle 2.0。
// 顶层 await 保证后续同步初始化拿到的仍是完整目录，不改变任何既有调用路径。
import {
  createAdapters,
  fetchAssetCatalog,
  shot3dUrl,
  keyart2dUrl,
  texture2dUrl,
  assetforgeAttributionUrl,
  type AssetCatalog,
  type AssetMode2d,
  type AssetRecord,
  type CatalogEntry,
  type CatalogFile,
  type EngineConfig,
  type ExportForm,
  type ExportResult,
  type GameSpec,
  type GameSpecGate,
  type GameSpecNode,
  type LicenseInfo,
  type OptionValue,
  type SizeTier,
  type ValidateResult,
} from '../../../packages/engine-adapters/src/index';
import { createFetchSource } from '../../../packages/engine-adapters/src/source-fetch';
import { enabledViews } from './view-registry';
import { applyRelay, relayLinksFrom, relayTo, type RelayPayload } from './relay';
import {
  CAPABILITY_LABELS,
  DEFAULT_GAME_ID,
  buildWorkbenchSearch,
  capabilityOptions,
  categoryOptions,
  defaultSelectedForKind,
  entriesForTab,
  entryFamily,
  entryKind,
  filterEntries,
  kindLabel,
  mergePersisted,
  pickInitialState,
  primaryOptions,
  reconcileCategory,
  SCENES,
  tabCounts,
  type KindFilter,
  type PersistedWorkbench,
  type RuntimeFilter,
  type WorkbenchState,
} from './catalog-filter';
import {
  applyDocumentLang,
  applyDocumentTheme,
  getPrefs,
  isEn,
  localizeAttribution,
  setPrefs,
  SITE_RELEASE_YEAR,
  SITE_VERSION,
  startI18nObserver,
  t,
  translateText,
} from './site-i18n';
import './style.css';

applyDocumentTheme();
applyDocumentLang();

const catalog = (await import('../../../catalog/catalog.json')).default as unknown as CatalogFile;
const adapters = createAdapters(catalog);
const entries = catalog.entries;
const entryById = new Map(entries.map((e) => [e.id, e] as const));
const entryBySlug = new Map(entries.map((e) => [e.slug, e] as const));
const source = createFetchSource();

interface ThemeMeta {
  id: string;
  label: string;
  labelEn?: string;
  bg: string;
  accent: string;
  mode?: string;
  dark?: boolean;
  mood?: string;
}
interface StylePackMeta {
  id: string;
  label: string;
  description?: string;
  swatch?: string[];
}
const themes2d = (catalog.engines['2d']!.themes as ThemeMeta[] | undefined) ?? [];
const themes3d = (catalog.engines['3d']!.themes as ThemeMeta[] | undefined) ?? [];
const stylePacks3d = (catalog.engines['3d']!.stylePacks as StylePackMeta[] | undefined) ?? [];
const engineVersions: Record<string, string> = {};
const engineAssetPolicies: Record<string, string> = {};
for (const [id, meta] of Object.entries(catalog.engines ?? {})) {
  engineVersions[id] = String(meta?.version ?? '');
  engineAssetPolicies[id] = String((meta?.assetPolicy as { note?: string } | undefined)?.note ?? '');
}
const engineStatusText = [...Object.entries(engineVersions).map(([id, v]) => `${id.toUpperCase()} ${v}`), `目录 ${catalog.counts.total} 条`].join(' · ');
const kindCounts = tabCounts(entries);

// ---------------------------------------------------------------------------
// 状态
// ---------------------------------------------------------------------------
const STORAGE_KEY = 'specforge:workbench:v1';
type RawStored = Record<string, unknown> & { favorites?: unknown; recent?: unknown };

const rawStored: RawStored | null = (() => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return parsed && typeof parsed === 'object' ? (parsed as RawStored) : null;
  } catch {
    return null;
  }
})();
const persistedFilter: PersistedWorkbench = mergePersisted(rawStored, entries);
const initialResolved = pickInitialState(entries, location.search, { defaultGameId: DEFAULT_GAME_ID, persisted: persistedFilter });

// 兼容旧链接 #t=<id>（未带 ?app= 时生效；随后由 selectEntry 改写成 ?app= 形式）
const legacyTemplateHash = /#t=([^&]+)/.exec(location.hash);
let legacyHashId: string | null = null;
if (legacyTemplateHash && !new URLSearchParams(location.search).has('app')) {
  const hid = decodeURIComponent(legacyTemplateHash[1]!);
  if (entryById.has(hid)) legacyHashId = hid;
}
const initialKind: KindFilter = legacyHashId ? entryKind(entryById.get(legacyHashId)!) : initialResolved.state.kindFilter;
const initialSelectedId: string = legacyHashId ?? initialResolved.selectedId;
const initialPure = initialResolved.state;

const categoryByRuntime: { all: string | null; '2d': string | null; '3d': string | null } = {
  all: persistedFilter.categoryByRuntime.all ?? null,
  '2d': persistedFilter.categoryByRuntime['2d'] ?? null,
  '3d': persistedFilter.categoryByRuntime['3d'] ?? null,
};
if (!legacyHashId && initialPure.kindFilter === 'games') categoryByRuntime[initialPure.runtimeFilter] = initialPure.categoryId;

const state = {
  mode: 'workbench' as 'workbench' | 'assets',
  kindFilter: initialKind,
  runtimeFilter: (legacyHashId ? 'all' : initialPure.runtimeFilter) as RuntimeFilter,
  familyFilter: legacyHashId ? 'all' : initialPure.familyFilter,
  categoryId: legacyHashId ? null : initialPure.categoryId,
  capabilities: legacyHashId ? [] : [...initialPure.capabilities],
  query: legacyHashId ? '' : initialPure.query,
  favOnly: legacyHashId ? false : initialPure.favOnly,
  scene: legacyHashId ? 'all' : (initialPure.scene ?? 'all'),
  categoryByRuntime,
  /** 每个一级标签各自记住的上次选中 */
  selectedByKind: {
    games: initialKind === 'games' ? initialSelectedId : (persistedFilter.lastByTab.games ?? null),
    apps: initialKind === 'apps' ? initialSelectedId : (persistedFilter.lastByTab.apps ?? null),
  } as Record<KindFilter, string | null>,
  favorites: new Set<string>(
    Array.isArray(rawStored?.favorites) ? rawStored.favorites.filter((id): id is string => typeof id === 'string' && entryById.has(id)) : [],
  ),
  recent: Array.isArray(rawStored?.recent) ? rawStored.recent.filter((id): id is string => typeof id === 'string' && entryById.has(id)) : [],
  selectedId: initialSelectedId || null,
  config: null as EngineConfig | null,
  device: 'portrait' as 'portrait' | 'landscape',
  /** 当前选中模板的 GameSpec / AppSpec 制作档案（随选择异步读取；缓存见 specCache） */
  pipeline: null as GameSpec | null,
};

interface PipelineEvent {
  at: number;
  kind: 'select' | 'preview' | 'export' | 'error';
  title: string;
  detail: string;
  status: 'ok' | 'warn' | 'fail';
}
const events: PipelineEvent[] = [];

function savePersisted(): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        favorites: [...state.favorites],
        recent: state.recent,
        lastId: state.selectedId,
        kindFilter: state.kindFilter,
        lastByTab: state.selectedByKind,
        runtimeFilter: state.runtimeFilter,
        familyFilter: state.familyFilter,
        categoryByRuntime: state.categoryByRuntime,
        capabilities: state.capabilities,
        favOnly: state.favOnly,
      }),
    );
  } catch {
    /* 隐私模式等写不进去时忽略 */
  }
}

function pushEvent(ev: Omit<PipelineEvent, 'at'>): void {
  events.unshift({ ...ev, at: Date.now() });
  if (events.length > 40) events.length = 40;
  renderPipeline();
}

// ---------------------------------------------------------------------------
// 工具
// ---------------------------------------------------------------------------
function escapeHtml(value: unknown): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

function fmtTime(at: number): string {
  return new Date(at).toLocaleTimeString('zh-CN', { hour12: false });
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

// 英文模式：目录数据优先用自带 En 字段，缺失时走 site-i18n 映射表
const locTitle = (e: CatalogEntry): string => (isEn() ? e.titleEn || e.title : e.title);
const locTagline = (e: CatalogEntry): string => (isEn() ? e.taglineEn || e.tagline : e.tagline);
const locSummary = (e: CatalogEntry): string => (isEn() ? e.summaryEn || e.summary : e.summary);
const locCategory = (e: CatalogEntry): string => (isEn() ? e.category.labelEn || translateText(e.category.label) : e.category.label);
const locText = (value: string): string => (isEn() ? translateText(value) : value);
const locNote = (value: string | undefined): string => {
  if (!value) return '';
  if (!isEn()) return value;
  const out = translateText(value);
  return out === value && /[\u3400-\u9fff]/.test(out) ? '' : out;
};
function locTheme(th: ThemeMeta): string {
  return isEn() ? th.labelEn || translateText(th.label) : th.label;
}
function locThemeMood(th: ThemeMeta): string {
  return th.mood ? locNote(th.mood) ?? '' : '';
}
function locBadge(entry: CatalogEntry): string {
  const badge = String(entry.engineMeta?.badge ?? '');
  return isEn() ? translateText(badge) : badge;
}
function locOptionLabel(opt: CatalogEntry['options'][number]): string {
  return isEn() ? opt.labelEn || translateText(opt.label) : opt.label;
}
function locOptionHelp(opt: CatalogEntry['options'][number]): string {
  if (!opt.help) return '';
  return isEn() ? opt.helpEn || locNote(opt.help) : opt.help;
}
function locChoiceLabel(c: { label: string; labelEn?: string }): string {
  return isEn() ? c.labelEn || translateText(c.label) : c.label;
}
function locChoiceNote(c: { note?: string }): string {
  return locNote(c.note);
}

// ---------------------------------------------------------------------------
// 骨架
// ---------------------------------------------------------------------------
const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = /* html */ `
<div class="shell">
  <header class="topbar">
    <div class="brand">
      <span class="brand-mark">SF</span>
      <span class="brand-text"><span class="brand-name-line"><strong>SpecForge</strong><span class="beta-badge" data-testid="beta-badge">Beta 测试版</span></span><small>造游工坊 · 统一工作台</small></span>
    </div>
    <div class="mode-tabs" role="tablist" aria-label="视图切换">
      ${enabledViews().map((v, i) => `<button type="button" class="mode-tab${i === 0 ? ' is-active' : ''}" data-mode="${escapeHtml(v.id)}" role="tab" aria-selected="${i === 0}">${escapeHtml(locText(v.label))}${v.badge === 'assets' ? ' <b id="mode-assets-count">…</b>' : ''}</button>`).join('\n      ')}
    </div>
    <div class="kind-tabs" role="tablist" aria-label="${t('应用类型切换', 'Content type')}" data-testid="kind-tabs">
      <button type="button" class="kind-tab" role="tab" data-kind="games" data-testid="kind-tab-games" aria-controls="workbench-workspace" aria-selected="false">${t('游戏', 'Games')} <b>${kindCounts.games}</b></button>
      <button type="button" class="kind-tab" role="tab" data-kind="apps" data-testid="kind-tab-apps" aria-controls="workbench-workspace" aria-selected="false"${kindCounts.apps === 0 ? ' hidden' : ''}>${t('应用', 'Apps')} <b>${kindCounts.apps}</b></button>
    </div>
    <label class="search">
      <span class="search-icon">⌕</span>
      <input id="search" type="search" placeholder="搜索模板 / 标签 / 内核…" autocomplete="off" spellcheck="false" />
    </label>
    <button type="button" id="fav-toggle" class="chip-btn" aria-pressed="false">☆ 只看收藏</button>
    <span class="spacer"></span>
    <span class="engine-status" title="${isEn() ? 'Catalog generated at' : '目录生成时间'} ${escapeHtml(catalog.generatedAt)}">${escapeHtml(isEn() ? engineStatusText.replace(/目录 (\d+) 条/, 'Catalog $1') : engineStatusText)}</span>
    <div class="top-actions" role="toolbar" aria-label="${isEn() ? 'Site toolbar' : '站点工具栏'}">
      <button type="button" id="btn-fullscreen" class="icon-btn" data-testid="btn-fullscreen" aria-label="全屏" title="全屏" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <button type="button" id="btn-sound" class="icon-btn" data-testid="btn-sound" aria-label="界面音效：开（点击关闭）" title="界面音效：开（点击关闭）" aria-pressed="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="ico-speaker" d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path class="ico-wave" d="M16 8.5a5 5 0 0 1 0 7M18.8 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path class="ico-mute" d="M16 9l6 6m0-6l-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
      <button type="button" id="btn-theme" class="icon-btn" data-testid="btn-theme" aria-label="切换为浅色主题" title="切换为浅色主题"><svg viewBox="0 0 24 24" aria-hidden="true"><circle class="ico-sun" cx="12" cy="12" r="4" fill="currentColor"/><g class="ico-sun-rays" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></g><path class="ico-moon" d="M20 14.5A8 8 0 0 1 9.5 4a8.2 8.2 0 1 0 10.5 10.5z" fill="currentColor"/></svg></button>
      <button type="button" id="btn-lang" class="icon-btn icon-btn--lang" data-testid="btn-lang" data-no-i18n aria-label="Switch to English" title="Switch to English">${isEn() ? '中' : 'EN'}</button>
    </div>
  </header>

  <div class="workspace" id="workbench-workspace">
    <aside class="library" aria-label="${t('模板库', 'Template library')}">
      <div class="library-head">
        <span id="library-count" class="library-count" data-testid="library-count" aria-live="polite" aria-atomic="true"></span>
        <button type="button" id="dice-btn" class="dice-btn" data-testid="dice-btn" hidden title="${t('在当前筛选结果里摇一个应用', 'Shake a random app from the current results')}">⚄ <span>${t('摇一个', 'Shake one')}</span></button>
      </div>
      <div id="scene-row" class="scene-row" data-testid="scene-row" hidden></div>
      <div id="curio-shelf" class="curio-shelf" data-testid="curio-shelf" hidden></div>
      <div id="primary-filter" class="primary-filter" role="tablist" aria-label="${t('内容分类', 'Content categories')}" data-testid="primary-filter"></div>
      <div id="category-bar" class="category-bar" data-testid="category-bar"></div>
      <div id="cap-row" class="cap-row" hidden>
        <button type="button" id="cap-filter-btn" class="cap-filter-btn" data-testid="cap-filter-btn" aria-haspopup="dialog" aria-expanded="false" aria-controls="cap-panel">${t('能力筛选', 'Capability filter')} <span id="cap-filter-count" class="cap-filter-count"></span></button>
        <div id="cap-selected" class="cap-selected" data-testid="cap-selected" hidden></div>
      </div>
      <div id="cap-panel" class="cap-panel" role="dialog" aria-modal="false" aria-label="${t('按能力筛选应用', 'Filter apps by capability')}" data-testid="cap-panel" hidden>
        <div class="cap-panel-head"><strong>${t('能力筛选', 'Capability filter')}</strong><small>${t('选中的能力需同时满足（AND）', 'Selected capabilities must all match (AND)')}</small></div>
        <div id="cap-panel-list" class="cap-panel-list"></div>
        <div class="cap-panel-actions">
          <button type="button" class="ghost-btn" id="cap-clear">${t('清空', 'Clear')}</button>
          <span class="spacer"></span>
          <button type="button" class="ghost-btn" id="cap-cancel">${t('取消', 'Cancel')}</button>
          <button type="button" class="ghost-btn cap-apply" id="cap-apply" data-testid="cap-apply">${t('应用筛选', 'Apply filters')}</button>
        </div>
      </div>
      <div id="template-list" class="template-list" data-testid="template-list"></div>
    </aside>

    <main class="stage-col">
      <div id="stage-head" class="stage-head"></div>
      <div id="stage" class="stage">
        <div id="device" class="device" data-device="portrait">
          <iframe id="preview-frame" data-testid="preview-frame" title="游戏实时预览"></iframe>
        </div>
        <div id="stage-empty" class="stage-empty">从左侧模板库选一个模板开始</div>
      </div>
      <div class="stage-foot">
        <div class="seg seg-device">
          <button type="button" class="seg-btn" data-device-mode="portrait">竖屏 390×844</button>
          <button type="button" class="seg-btn" data-device-mode="landscape">横屏 844×390</button>
        </div>
        <button type="button" id="reload-preview" class="ghost-btn">↻ 重新载入预览</button>
        <button type="button" id="open-preview" class="ghost-btn" hidden>↗ 新窗口打开</button>
        <span class="spacer"></span>
        <span id="preview-status" class="preview-status" data-testid="preview-status">未选择模板</span>
      </div>
    </main>

    <aside id="inspector" class="inspector" aria-label="配置与导出"></aside>
  </div>

  <div class="workspace assets-workspace" id="assets-workspace" hidden>
    <aside class="library af-library" aria-label="素材筛选">
      <div class="library-head"><span id="af-count" class="library-count" data-testid="af-count">素材工坊</span></div>
      <div class="af-library-scroll">
        <div id="af-filters" class="af-filters"></div>
        <div id="af-policy" class="af-policy"></div>
      </div>
    </aside>

    <main class="stage-col af-main">
      <div id="af-head" class="stage-head af-head"></div>
      <div class="af-scroll" id="af-scroll">
        <div id="af-grid" class="af-grid" data-testid="af-grid"></div>
        <div class="af-more-row"><button type="button" id="af-more" class="ghost-btn" hidden>显示更多</button></div>
      </div>
    </main>

    <aside id="af-inspector" class="inspector af-inspector" aria-label="素材详情"></aside>
  </div>

  <section id="drawer" class="drawer">
    <button type="button" id="drawer-toggle" class="drawer-handle" aria-expanded="false">
      <span>生成管线</span><span class="drawer-hint" id="drawer-hint">本次会话 0 条 · 正在读取制作档案…</span><span class="drawer-caret">▴</span>
    </button>
    <div id="drawer-body" class="drawer-body" hidden></div>
  </section>

  <footer class="site-footer" id="site-footer" data-testid="site-footer">
    <div class="footer-row">
      <span class="footer-copy">${t(`© ${SITE_RELEASE_YEAR} SpecForge Contributors · 造游工坊`, `© ${SITE_RELEASE_YEAR} SpecForge Contributors`)}</span>
      <span class="footer-version" data-testid="footer-version">${t('Beta 测试版', 'Beta')} · <code>${SITE_VERSION}</code></span>
      <span class="footer-license">${t('代码 MIT · 素材 CC BY 4.0 / CC0 1.0', 'Code MIT · Assets CC BY 4.0 / CC0 1.0')}</span>
      <nav class="footer-links" aria-label="${t('法律信息', 'Legal information')}">
        <button type="button" class="footer-link" data-legal="terms">${t('使用条款', 'Terms of Use')}</button>
        <button type="button" class="footer-link" data-legal="privacy">${t('隐私说明', 'Privacy Notice')}</button>
        <button type="button" class="footer-link" data-legal="disclaimer">${t('免责声明', 'Disclaimer')}</button>
        <button type="button" class="footer-link" data-legal="copyright">${t('版权与许可', 'Copyright & Licenses')}</button>
        <a class="footer-link" href="https://github.com/speai/web-game-and-app-builder" target="_blank" rel="noopener noreferrer">${t('GitHub 仓库', 'GitHub repository')}</a>
      </nav>
    </div>
    <p class="footer-fine">${t('本站为 Beta 测试版，按“现状”提供，不附带任何明示或默示担保；完整条款见使用条款、免责声明与版权与许可。', 'This site is a Beta release provided “as is”, without any express or implied warranty; see Terms of Use, Disclaimer, and Copyright & Licenses for full terms.')}</p>
  </footer>
</div>
<div id="spec-modal" class="spec-modal" hidden role="dialog" aria-modal="true" aria-label="制作档案 GameSpec">
  <div class="spec-sheet" role="document">
    <header class="spec-head" id="spec-head"></header>
    <div class="spec-body" id="spec-body"></div>
  </div>
</div>
<div id="legal-modal" class="spec-modal legal-modal" hidden role="dialog" aria-modal="true" aria-label="法律与版权信息">
  <div class="spec-sheet legal-sheet" role="document">
    <header class="spec-head" id="legal-head"></header>
    <div class="spec-body legal-body" id="legal-body"></div>
  </div>
</div>
<div id="toast" class="toast" hidden></div>
`;

const $ = <T extends Element>(sel: string): T => {
  const el = app.querySelector<T>(sel);
  if (!el) throw new Error(`缺少界面元素：${sel}`);
  return el;
};

const listEl = $<HTMLDivElement>('#template-list');
const diceBtn = $<HTMLButtonElement>('#dice-btn');
const sceneRow = $<HTMLDivElement>('#scene-row');
const curioShelf = $<HTMLDivElement>('#curio-shelf');
const categoryBar = $<HTMLDivElement>('#category-bar');
const primaryFilter = $<HTMLDivElement>('#primary-filter');
const capRow = $<HTMLDivElement>('#cap-row');
const capBtn = $<HTMLButtonElement>('#cap-filter-btn');
const capCountEl = $<HTMLSpanElement>('#cap-filter-count');
const capSelected = $<HTMLDivElement>('#cap-selected');
const capPanel = $<HTMLDivElement>('#cap-panel');
const capPanelList = $<HTMLDivElement>('#cap-panel-list');
const libraryCount = $<HTMLSpanElement>('#library-count');
const stageHead = $<HTMLDivElement>('#stage-head');
const stageEl = $<HTMLDivElement>('#stage');
const deviceEl = $<HTMLDivElement>('#device');
const frame = $<HTMLIFrameElement>('#preview-frame');
const stageEmpty = $<HTMLDivElement>('#stage-empty');
const previewStatus = $<HTMLSpanElement>('#preview-status');
const inspector = $<HTMLElement>('#inspector');
const drawer = $<HTMLElement>('#drawer');
const drawerBody = $<HTMLDivElement>('#drawer-body');
const drawerToggle = $<HTMLButtonElement>('#drawer-toggle');
const toastEl = $<HTMLDivElement>('#toast');
const searchInput = $<HTMLInputElement>('#search');
const favToggle = $<HTMLButtonElement>('#fav-toggle');
const openPreviewBtn = $<HTMLButtonElement>('#open-preview');
const workspaceEl = $<HTMLDivElement>('#workbench-workspace');
const assetsEl = $<HTMLDivElement>('#assets-workspace');
const afCount = $<HTMLSpanElement>('#af-count');
const afFilters = $<HTMLDivElement>('#af-filters');
const afPolicy = $<HTMLDivElement>('#af-policy');
const afHead = $<HTMLDivElement>('#af-head');
const afGrid = $<HTMLDivElement>('#af-grid');
const afMoreBtn = $<HTMLButtonElement>('#af-more');
const afInspector = $<HTMLElement>('#af-inspector');
const specModal = $<HTMLDivElement>('#spec-modal');
const specHead = $<HTMLElement>('#spec-head');
const specBody = $<HTMLElement>('#spec-body');
const legalModal = $<HTMLDivElement>('#legal-modal');
const legalHead = $<HTMLElement>('#legal-head');
const legalBody = $<HTMLElement>('#legal-body');
const btnFullscreen = $<HTMLButtonElement>('#btn-fullscreen');
const btnSound = $<HTMLButtonElement>('#btn-sound');
const btnTheme = $<HTMLButtonElement>('#btn-theme');
const btnLang = $<HTMLButtonElement>('#btn-lang');
const textEncoder = new TextEncoder();

// ---------------------------------------------------------------------------
// 站点工具栏：全屏 / 界面音效 / 明暗主题 / 中英切换 + 底部法律信息
// ---------------------------------------------------------------------------
let audioCtx: AudioContext | null = null;
/** Web Audio 合成轻量 UI 提示音：无外部文件、失败完全静默。 */
function playUiSound(kind: 'tap' | 'ok' | 'error' = 'tap'): void {
  if (!getPrefs().sound) return;
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    audioCtx ??= new Ctor();
    if (audioCtx.state === 'suspended') void audioCtx.resume().catch(() => undefined);
    const now = audioCtx.currentTime;
    const notes: Array<[number, number, number]> = kind === 'ok' ? [[660, 0, 0.06], [990, 0.07, 0.08]] : kind === 'error' ? [[240, 0, 0.08], [180, 0.08, 0.1]] : [[880, 0, 0.035]];
    for (const [freq, offset, dur] of notes) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(kind === 'tap' ? 0.045 : 0.06, now + offset + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.02);
    }
  } catch {
    /* 静默失败：不影响任何功能 */
  }
}

function syncTopControls(): void {
  const fs = Boolean(document.fullscreenElement);
  btnFullscreen.setAttribute('aria-pressed', String(fs));
  btnFullscreen.classList.toggle('is-active', fs);
  btnFullscreen.dataset.state = fs ? 'on' : 'off';
  const fsLabel = t(fs ? '退出全屏' : '全屏', fs ? 'Exit fullscreen' : 'Fullscreen');
  btnFullscreen.setAttribute('aria-label', fsLabel);
  btnFullscreen.title = fsLabel;

  const sound = getPrefs().sound;
  btnSound.setAttribute('aria-pressed', String(sound));
  btnSound.classList.toggle('is-on', sound);
  btnSound.dataset.state = sound ? 'on' : 'off';
  const soundLabel = t(sound ? '界面音效：开（点击关闭）' : '界面音效：关（点击开启）', sound ? 'UI sound: on (click to mute)' : 'UI sound: off (click to unmute)');
  btnSound.setAttribute('aria-label', soundLabel);
  btnSound.title = soundLabel;

  const light = getPrefs().theme === 'light';
  btnTheme.dataset.state = light ? 'light' : 'dark';
  const themeLabel = t(light ? '切换为深色主题' : '切换为浅色主题', light ? 'Switch to dark theme' : 'Switch to light theme');
  btnTheme.setAttribute('aria-label', themeLabel);
  btnTheme.title = themeLabel;

  btnLang.textContent = isEn() ? '中' : 'EN';
  btnLang.dataset.state = isEn() ? 'en' : 'zh';
  const langLabel = isEn() ? 'Switch to Chinese' : 'Switch to English';
  btnLang.setAttribute('aria-label', langLabel);
  btnLang.title = langLabel;
}

btnFullscreen.addEventListener('click', () => {
  playUiSound('tap');
  const run = async (): Promise<void> => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      else toast(t('当前浏览器不支持全屏', 'Fullscreen is not supported in this browser'), 'error');
    } catch {
      toast(t('无法进入全屏（浏览器可能限制）', 'Unable to enter fullscreen (blocked by the browser)'), 'error');
    }
  };
  void run();
});
document.addEventListener('fullscreenchange', () => syncTopControls());

btnSound.addEventListener('click', () => {
  const next = !getPrefs().sound;
  setPrefs({ sound: next });
  if (next) playUiSound('ok');
  syncTopControls();
});

btnTheme.addEventListener('click', () => {
  playUiSound('tap');
  setPrefs({ theme: getPrefs().theme === 'light' ? 'dark' : 'light' });
  applyDocumentTheme();
  syncTopControls();
});

btnLang.addEventListener('click', () => {
  playUiSound('tap');
  setPrefs({ lang: isEn() ? 'zh' : 'en' });
  location.reload();
});

// ---- 法律与版权弹窗 ----
type LegalKind = 'terms' | 'privacy' | 'disclaimer' | 'copyright';

interface LegalSection {
  h: string;
  p: string[];
}

function legalDoc(kind: LegalKind): { title: string; updated: string; sections: LegalSection[] } {
  const en = isEn();
  if (kind === 'terms') {
    return en
      ? {
          title: 'Terms of Use',
          updated: 'Last updated: January 1, 2027',
          sections: [
            { h: '1. The service', p: ['SpecForge (“we”, “us”, “this site”) is a browser-based workspace for exploring templates, configuring options, previewing and exporting web games and apps. Assembly and export run locally in your browser; files are not uploaded to us.'] },
            { h: '2. Beta phase', p: ['The site is a Beta release. Features, templates, assets, URLs and export formats may change, malfunction or be discontinued at any time without notice. Beta versions may contain incomplete features or defects and are provided free of charge for evaluation and production testing.'] },
            { h: '3. Acceptable use', p: ['You agree not to use the site or its exports to create or distribute unlawful, infringing, deceptive, malicious or harmful content, or to interfere with the site, its infrastructure or other users. You are solely responsible for names, text, media and configuration you enter and for any product you publish.'] },
            { h: '4. Licenses', p: ['Template and engine source code is released under the MIT License unless stated otherwise. Assets are released under CC BY 4.0 or CC0 1.0 as marked per asset; exported bundles include the applicable license and attribution files. You must keep attribution notices intact when required.'] },
            { h: '5. Third-party services', p: ['Downloads of asset packs, hosting and links to GitHub or other third-party services are governed by their own terms and privacy policies. We are not responsible for third-party services.'] },
            { h: '6. Changes and termination', p: ['We may modify these terms or suspend any part of the site at any time. Continued use after changes take effect constitutes acceptance of the revised terms.'] },
            { h: '7. General', p: ['If any provision is found unenforceable, the remaining provisions remain in full force. These terms are governed by the applicable laws of your place of residence to the extent required, without limiting mandatory consumer protections.'] },
          ],
        }
      : {
          title: '使用条款',
          updated: '最近更新：2027 年 1 月 1 日',
          sections: [
            { h: '一、服务内容', p: ['SpecForge（“造游工坊”“本站”）是一个在浏览器内探索模板、调整选项、实时预览并导出网页游戏与网页应用的统一工作台。文件组装与导出全部在你的本地浏览器内完成，我们不会把你的工程文件上传到服务器。'] },
            { h: '二、Beta 测试版', p: ['本站目前为 Beta 测试版。功能、模板、素材、链接与导出格式可能随时变更、暂时失效或下线，恕不另行通知；测试版可能存在未完成的功能或缺陷，本站按现状免费提供用于评估与生产测试。'] },
            { h: '三、使用规范', p: ['你同意不利用本站或其导出产物制作、发布违法、侵权、欺诈、恶意或有害内容，也不干扰本站、其基础设施或其他用户的正常使用。你对你输入的名称、文案、媒体、配置以及最终发布的产品独立承担责任。'] },
            { h: '四、开源许可', p: ['除另有说明外，模板与引擎源码以 MIT 许可发布；素材按每件标注的 CC BY 4.0 或 CC0 1.0 许可发布，导出包内随附相应许可与署名文件。需要署名的素材，你在使用、改编或再分发时必须保留署名信息。'] },
            { h: '五、第三方服务', p: ['素材包下载、站点托管以及指向 GitHub 等第三方服务的链接，适用其各自的条款与隐私政策；我们不对第三方服务承担责任。'] },
            { h: '六、变更与中止', p: ['我们可随时修改本条款或暂停站点的任何部分。条款更新后你继续使用本站，即视为接受修订后的条款。'] },
            { h: '七、其他', p: ['若任一条款被认定不可执行，其余条款仍继续有效。在强制性消费者保护规定允许的范围内，本条款适用你所在地的准据法。'] },
          ],
        };
  }
  if (kind === 'privacy') {
    return en
      ? {
          title: 'Privacy Notice',
          updated: 'Last updated: January 1, 2027',
          sections: [
            { h: '1. No account, no uploads', p: ['The workbench does not require an account and does not upload your configuration, names or exported files to us. Preview and export run entirely in your browser.'] },
            { h: '2. Data stored in your browser', p: ['We store your preferences (language, light/dark theme, UI sound), favorites, recent templates and last selection in localStorage on this device. This data stays in your browser and can be removed by clearing site data.'] },
            { h: '3. Network requests', p: ['Loading the page, catalog data, preview assets and GitHub Release downloads requires network requests. Our hosting provider, CDN and GitHub may process standard technical data such as IP address, user agent, request time and requested URL as necessary to deliver content and protect the service.'] },
            { h: '4. No advertising or tracking', p: ['We do not run advertising networks or cross-site behavioral tracking on this site. External links have their own privacy practices.'] },
          ],
        }
      : {
          title: '隐私说明',
          updated: '最近更新：2027 年 1 月 1 日',
          sections: [
            { h: '一、无需账号、不上传作品', p: ['工作台无需注册账号，也不会把你的配置、名称或导出文件上传给我们。预览与导出全部在你的浏览器本地完成。'] },
            { h: '二、保存在本机的数据', p: ['你的偏好设置（语言、明暗主题、界面音效）、收藏、最近使用的模板与上次选择会保存在本设备的 localStorage 中。这些数据只留在你的浏览器里，清除站点数据即可删除。'] },
            { h: '三、网络请求', p: ['加载页面、目录数据、预览素材以及从 GitHub Release 下载素材包时会产生网络请求。我们的托管服务商、CDN 与 GitHub 可能为提供内容与保障服务所需，处理 IP 地址、浏览器标识、请求时间与访问地址等常规技术数据。'] },
            { h: '四、无广告与跨站追踪', p: ['本站不接入广告网络，也不进行跨站行为追踪。外部链接适用其各自的隐私政策。'] },
          ],
        };
  }
  if (kind === 'disclaimer') {
    return en
      ? {
          title: 'Disclaimer',
          updated: 'Last updated: January 1, 2027',
          sections: [
            { h: '1. Provided “as is”', p: ['This site is a Beta test version provided “as is” and “as available”, without warranties of any kind, whether express or implied, including merchantability, fitness for a particular purpose, title, non-infringement, availability, accuracy, completeness, security or uninterrupted operation.'] },
            { h: '2. Generated content and records', p: ['Templates, AI-assisted assets, GameSpec production records, quality gates and preview results are provided for reference only. They may be inaccurate, incomplete or outdated and do not constitute a guarantee of quality, legality or fitness. Please review and test outputs before publishing or commercial use.'] },
            { h: '3. Performance and compatibility', p: ['Preview and export run in your browser; actual performance, audio playback, PWA installation and offline behavior depend on your device, browser and operating system. We do not guarantee compatibility with any specific device or platform.'] },
            { h: '4. Third-party links and downloads', p: ['Links to GitHub, third-party licenses and other external resources are provided for convenience. We do not control and are not responsible for third-party content, availability or security.'] },
            { h: '5. Limitation of liability', p: ['To the maximum extent permitted by law, SpecForge Contributors shall not be liable for any indirect, incidental, special, consequential or punitive damages, or for loss of data, profits, goodwill or business opportunities arising from your use of or inability to use this Beta site.'] },
            { h: '6. Not legal advice', p: ['License summaries and compliance notes on this site are for general information only and are not legal advice. Consult a qualified professional for your specific situation.'] },
          ],
        }
      : {
          title: '免责声明',
          updated: '最近更新：2027 年 1 月 1 日',
          sections: [
            { h: '一、按“现状”提供', p: ['本站为 Beta 测试版，按“现状”和“现有”基础提供，不附带任何明示或默示的担保，包括但不限于适销性、特定用途适用性、权属、不侵权、可用性、准确性、完整性、安全性或持续无故障运行。'] },
            { h: '二、生成内容与档案', p: ['模板、AI 辅助素材、GameSpec 制作档案、门禁结果与预览效果仅供参考，可能存在不准确、不完整或过时之处，不构成对质量、合法性或适用性的保证。发布或商用前请自行审核与测试。'] },
            { h: '三、性能与兼容性', p: ['预览与导出在你的浏览器内运行，实际性能、音频播放、PWA 安装与离线行为取决于你的设备、浏览器与操作系统。本站不保证兼容任何特定设备或平台。'] },
            { h: '四、第三方链接与下载', p: ['指向 GitHub、第三方许可文本及其他外部资源的链接仅为方便而提供。我们无法控制也不对第三方内容、可用性或安全性负责。'] },
            { h: '五、责任限制', p: ['在法律允许的最大范围内，SpecForge Contributors 不对因使用或无法使用本 Beta 站点而产生的任何间接、附带、特殊、后果性或惩罚性损害负责，也不对数据、利润、商誉或商业机会的损失负责。'] },
            { h: '六、不构成法律意见', p: ['本站的许可摘要与合规提示仅为一般信息，不构成法律意见。如涉及具体情形，请咨询具备资质的专业人士。'] },
          ],
        };
  }
  return en
    ? {
        title: 'Copyright & Licenses',
        updated: 'Last updated: January 1, 2027',
        sections: [
          { h: 'Copyright', p: ['© 2027 SpecForge Contributors. All rights reserved except where expressly licensed. “SpecForge” and the SF logo are project marks; no endorsement or trademark license is granted by use of this site.'] },
          { h: 'Source code', p: ['Template and engine source code in the public repository is licensed under the MIT License unless a specific component states otherwise. See the LICENSE and component notices in the repository.'] },
          { h: 'Assets', p: ['AI-generated images, music, cutscene videos and original Blender models are licensed under CC BY 4.0: credit SpecForge Contributors, link to the license and indicate if changes were made. Procedural originals are released under CC0 1.0 and require no attribution. Per-asset attribution is available as a .txt download in Asset Forge and in the bundle ATTRIBUTION files.'] },
          { h: 'Your exports', p: ['You retain rights to original names, text and media you add. Exported bundles combine your content with open-source templates and assets, which remain under their respective licenses; keep the bundled licenses and attribution files with any redistribution.'] },
        ],
      }
    : {
        title: '版权与许可',
        updated: '最近更新：2027 年 1 月 1 日',
        sections: [
          { h: '版权声明', p: ['© 2027 SpecForge Contributors。除明确许可的内容外，保留所有权利。“SpecForge”“造游工坊”及 SF 标志为项目标识，使用本站不构成对项目名义的背书或商标许可。'] },
          { h: '源码许可', p: ['公开仓库中的模板与引擎源码除特定组件另有说明外，均以 MIT 许可发布；具体见仓库内的 LICENSE 与组件声明。'] },
          { h: '素材许可', p: ['AI 生成的图片、音乐、过场视频与原创 Blender 模型采用 CC BY 4.0 许可：请署名 SpecForge Contributors、附许可链接并注明是否改动；纯程序化原创素材采用 CC0 1.0 公有领域贡献，无需署名。每件素材的署名文本可在素材工坊下载 .txt，并随导出包附 ATTRIBUTION 清单。'] },
          { h: '你的导出物', p: ['你自行添加的名称、文案与媒体保留相应权利。导出包将你的内容与开源模板、素材组合在一起，后者仍适用其各自许可；再分发时请保留随包的许可与署名文件。'] },
        ],
      };
}

function renderLegalModal(kind: LegalKind): void {
  const doc = legalDoc(kind);
  legalHead.innerHTML = /* html */ `<div class="spec-head-main">
  <div>
    <h2>${escapeHtml(isEn() ? doc.title : `法律与版权信息 · ${doc.title}`)}</h2>
    <code class="insp-id">${escapeHtml(isEn() ? doc.updated : doc.updated)} · ${escapeHtml(isEn() ? 'SpecForge Beta' : 'SpecForge Beta 测试版')} ${escapeHtml(SITE_VERSION)}</code>
  </div>
  <button type="button" class="ghost-btn" id="legal-close">${escapeHtml(isEn() ? '✕ Close' : '✕ 关闭')}</button>
</div>`;
  legalBody.innerHTML = doc.sections
    .map((s) => `<section class="legal-section"><h3>${escapeHtml(s.h)}</h3>${s.p.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}</section>`)
    .join('');
  legalBody.scrollTop = 0;
}

function openLegalModal(kind: LegalKind): void {
  legalModal.dataset.kind = kind;
  renderLegalModal(kind);
  legalModal.hidden = false;
  document.body.dataset.legalModal = kind;
  legalModal.querySelector<HTMLButtonElement>('#legal-close')?.focus();
}

function closeLegalModal(): void {
  if (legalModal.hidden) return;
  legalModal.hidden = true;
  document.body.dataset.legalModal = 'closed';
}

legalModal.addEventListener('click', (ev) => {
  const target = ev.target as HTMLElement;
  if (target.id === 'legal-close' || target === legalModal) closeLegalModal();
});
$<HTMLElement>('#site-footer').addEventListener('click', (ev) => {
  const target = (ev.target as HTMLElement).closest<HTMLElement>('[data-legal]');
  if (!target) return;
  playUiSound('tap');
  openLegalModal(target.dataset.legal as LegalKind);
});

let toastTimer: number | undefined;
function toast(text: string, kind: 'ok' | 'error' = 'ok'): void {
  toastEl.textContent = text;
  toastEl.dataset.kind = kind;
  toastEl.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true;
  }, 3600);
}

// ---------------------------------------------------------------------------
// 模板库
// ---------------------------------------------------------------------------
function currentEntry(): CatalogEntry | null {
  return state.selectedId ? (entryById.get(state.selectedId) ?? null) : null;
}

function filteredEntries(): CatalogEntry[] {
  return filterEntries(entries, state, { favorites: state.favorites });
}

function syncSearchPlaceholder(): void {
  if (state.mode === 'assets') {
    searchInput.placeholder = t('搜索素材 / 模板 / 提示词 / 上游模型…', 'Search assets, templates, prompts, models…');
    return;
  }
  searchInput.placeholder =
    state.kindFilter === 'apps'
      ? t('搜索应用 / 名称 / 能力…', 'Search apps, names, capabilities…')
      : t('搜索模板 / 标签 / 内核…', 'Search templates, tags, kernels…');
}

/** 把当前筛选状态写回地址栏（只写非默认值；保留 #a= 素材哈希只在素材模式下）。 */
function syncWorkbenchUrl(): void {
  if (state.mode !== 'workbench') return;
  try {
    const url = new URL(location.href);
    url.search = buildWorkbenchSearch(state, state.selectedId, defaultSelectedForKind(entries, state.kindFilter));
    url.hash = '';
    history.replaceState(null, '', url.pathname + url.search);
  } catch {
    /* 某些内嵌环境禁止 history 修改时忽略，不影响功能 */
  }
}

function afterFilterChange(): void {
  savePersisted();
  renderLibrary();
  syncWorkbenchUrl();
}

function renderKindTabs(): void {
  for (const btn of app.querySelectorAll<HTMLButtonElement>('.kind-tab')) {
    const active = btn.dataset.kind === state.kindFilter;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  }
}

function renderPrimaryFilter(): void {
  const kind = state.kindFilter;
  const opts = primaryOptions(entries, kind);
  primaryFilter.dataset.kind = kind;
  primaryFilter.innerHTML = opts
    .map((o) => {
      const active =
        kind === 'games'
          ? o.id === 'all'
            ? state.runtimeFilter === 'all'
            : state.runtimeFilter === o.id
          : o.id === 'all'
            ? state.familyFilter === 'all'
            : state.familyFilter === o.id;
      const attr = kind === 'games' ? `data-runtime="${escapeHtml(o.id)}"` : `data-family="${escapeHtml(o.id)}"`;
      const label = isEn() ? o.labelEn : o.label;
      return `<button type="button" class="primary-chip${active ? ' is-active' : ''}" role="tab" aria-selected="${active}" ${attr} data-primary-id="${escapeHtml(o.id)}">${escapeHtml(label)} <i>${o.count}</i></button>`;
    })
    .join('');
}

function renderCapButton(): void {
  const caps = capabilityOptions(entries);
  capBtn.disabled = caps.length === 0;
  capSelected.innerHTML = state.capabilities
    .map((key) => {
      const label = CAPABILITY_LABELS[key as keyof typeof CAPABILITY_LABELS];
      const text = label ? (isEn() ? label.labelEn : label.label) : key;
      return `<button type="button" class="cap-chip" data-cap-remove="${escapeHtml(key)}" aria-label="${escapeHtml(t(`移除能力筛选：${text}`, `Remove capability filter: ${text}`))}">${escapeHtml(text)} <i aria-hidden="true">×</i></button>`;
    })
    .join('');
  capSelected.hidden = state.capabilities.length === 0;
  const n = state.capabilities.length;
  capCountEl.textContent = n ? t(`已选 ${n} 项`, `${n} selected`) : '';
  capCountEl.hidden = n === 0;
  capBtn.classList.toggle('is-active', n > 0);
  capBtn.setAttribute('aria-expanded', String(capPanelOpen));
  capBtn.dataset.active = String(n);
}

let capDraft: Set<string> = new Set();
let capPanelOpen = false;

function renderCapPanel(): void {
  const opts = capabilityOptions(entries);
  capPanelList.innerHTML = opts
    .map((c) => {
      const checked = capDraft.has(c.key);
      const label = isEn() ? c.labelEn : c.label;
      return `<label class="cap-opt${checked ? ' is-checked' : ''}" data-cap-option="${escapeHtml(c.key)}">
  <input type="checkbox" data-cap-key="${escapeHtml(c.key)}"${checked ? ' checked' : ''} />
  <span class="cap-opt-box" aria-hidden="true">✓</span>
  <span class="cap-opt-label">${escapeHtml(label)}</span>
  <i>${c.count}</i>
</label>`;
    })
    .join('');
}

function openCapPanel(): void {
  if (state.kindFilter !== 'apps' || capabilityOptions(entries).length === 0) return;
  capDraft = new Set(state.capabilities);
  capPanelOpen = true;
  renderCapPanel();
  capPanel.hidden = false;
  capBtn.setAttribute('aria-expanded', 'true');
  document.body.dataset.capPanel = 'open';
  capPanel.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus();
  playUiSound('tap');
}

/** 关闭能力面板：apply=true 才把草稿写入 state.capabilities；取消 / Esc / 点外面都不应用。 */
function closeCapPanel(apply: boolean): void {
  if (!capPanelOpen) return;
  capPanelOpen = false;
  capPanel.hidden = true;
  capBtn.setAttribute('aria-expanded', 'false');
  delete document.body.dataset.capPanel;
  if (apply) {
    const valid = new Set(capabilityOptions(entries).map((c) => c.key));
    state.capabilities = [...capDraft].filter((k) => valid.has(k));
    afterFilterChange();
  } else {
    renderCapButton();
  }
  capBtn.focus();
}

function renderCategories(): void {
  if (state.kindFilter !== 'games') {
    categoryBar.hidden = true;
    categoryBar.innerHTML = '';
    capRow.hidden = false;
    renderCapButton();
    return;
  }
  if (capPanelOpen) closeCapPanel(false);
  capRow.hidden = true;
  const opts = categoryOptions(entries, state.runtimeFilter);
  const reconciled = reconcileCategory(entries, state.runtimeFilter, state.categoryId);
  if (reconciled !== state.categoryId) {
    state.categoryId = reconciled;
    state.categoryByRuntime[state.runtimeFilter] = reconciled;
  }
  const total = opts.reduce((a, c) => a + c.count, 0);
  categoryBar.hidden = false;
  categoryBar.innerHTML =
    `<button type="button" class="cat-chip${state.categoryId === null ? ' is-active' : ''}" data-category="all">${t('全部题材', 'All genres')} <i>${total}</i></button>` +
    opts
      .map((c) => {
        const label = isEn() ? c.labelEn : c.label;
        return `<button type="button" class="cat-chip${state.categoryId === c.id ? ' is-active' : ''}" data-category="${escapeHtml(c.id)}" data-cat-id="${escapeHtml(c.id)}">${escapeHtml(label)} <i>${c.count}</i></button>`;
      })
      .join('');
}

/** 模板角标字形：中文界面用目录自带汉字，英文界面用英文标题首字母，避免英文列表残留汉字；Web 应用使用中性符号字形。 */
function glyphOf(entry: CatalogEntry): string {
  if (entry.engine === 'web') {
    const g = entry.art.kind === 'glyph' ? entry.art.glyph : '✦';
    return isEn() && /[\u3400-\u9fff]/.test(g) ? '✦' : g;
  }
  if (entry.art.kind !== 'glyph') return '?';
  if (!isEn()) return entry.art.glyph;
  return Array.from((entry.titleEn || entry.title || '?').trim())[0]?.toUpperCase() ?? '?';
}

function artOf(entry: CatalogEntry): string {
  if (entry.engine === 'web') {
    const toneA = entry.art.kind === 'glyph' ? entry.art.toneA : '#8aa4ff';
    const toneB = entry.art.kind === 'glyph' ? entry.art.toneB : '#c7d2fe';
    return `<span class="tpl-art tpl-art--glyph tpl-art--app" style="--tile-a:${escapeHtml(toneA)};--tile-b:${escapeHtml(toneB)}" aria-hidden="true">${escapeHtml(glyphOf(entry))}</span>`;
  }
  if (entry.art.kind === 'glyph') {
    // 2D 全面 AI 化：模板库优先展示每款模板的 AI 主视觉，字母字形退化为角标
    return `<span class="tpl-art tpl-art--keyart"><img src="${keyart2dUrl(entry.slug)}" alt="" loading="lazy" decoding="async" /><em class="tpl-art-glyph" aria-hidden="true">${escapeHtml(glyphOf(entry))}</em></span>`;
  }
  return `<img class="tpl-art tpl-art--shot" src="${shot3dUrl(entry.slug)}" alt="" loading="lazy" decoding="async" />`;
}

/** 只在芯片行内部横向滚动，让选中芯片进入可见区（不引起页面纵向滚动）。 */
function scrollActiveChipIntoView(row: HTMLElement): void {
  const el = row.querySelector<HTMLElement>('.is-active');
  if (!el || row.scrollWidth <= row.clientWidth) return;
  const c = row.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  if (r.left < c.left) row.scrollLeft -= c.left - r.left + 8;
  else if (r.right > c.right) row.scrollLeft += r.right - c.right + 8;
}

function renderSceneRow(): void {
  const show = state.kindFilter === 'apps';
  diceBtn.hidden = !show;
  sceneRow.hidden = !show;
  curioShelf.hidden = !show;
  if (!show) {
    sceneRow.innerHTML = '';
    curioShelf.innerHTML = '';
    return;
  }
  const cur = state.scene ?? 'all';
  sceneRow.innerHTML =
    `<span class="scene-label">${t('按心情开始', 'Start by mood')}</span>` +
    `<button type="button" class="scene-chip${cur === 'all' ? ' is-active' : ''}" data-scene="all" aria-pressed="${cur === 'all'}">${t('不限', 'Any')}</button>` +
    SCENES.map((s) => {
      const label = isEn() ? s.labelEn : s.label;
      const on = cur === s.id;
      return `<button type="button" class="scene-chip${on ? ' is-active' : ''}" data-scene="${escapeHtml(s.id)}" aria-pressed="${on}"><i aria-hidden="true">${escapeHtml(s.icon)}</i>${escapeHtml(label)}</button>`;
    }).join('');
  const shelf = entries.filter((e) => e.engine === 'web' && e.flagship === true);
  curioShelf.innerHTML = `<div class="shelf-head"><b>✦ Curio · ${t('奇趣实验室', 'Curio Lab')}</b><span>${t('12 个镇店招牌，点开就能玩', '12 signature curios — tap to play')}</span></div>
  <div class="shelf-scroll" role="list">${shelf
    .map((e) => {
      const on = e.id === state.selectedId;
      const line = isEn() ? e.taglineEn || e.tagline : e.tagline;
      const rawGlyph = e.art?.kind === 'glyph' ? e.art.glyph : '✦';
      const glyph = isEn() && /[\u3400-\u9fff]/.test(rawGlyph) ? '✦' : rawGlyph;
      return `<button type="button" role="listitem" class="shelf-card${on ? ' is-active' : ''}" data-shelf-id="${escapeHtml(e.id)}" title="${escapeHtml(line)}">
    <span class="shelf-glyph" aria-hidden="true">${escapeHtml(glyph)}</span>
    <span class="shelf-text"><strong>${escapeHtml(locTitle(e))}</strong><small>${escapeHtml(line)}</small></span>
    <em class="shelf-curio">Curio</em>
  </button>`;
    })
    .join('')}</div>`;
}

function renderLibrary(): void {
  renderKindTabs();
  renderSceneRow();
  renderPrimaryFilter();
  renderCategories();
  scrollActiveChipIntoView(primaryFilter);
  if (!categoryBar.hidden) scrollActiveChipIntoView(categoryBar);
  if (!capSelected.hidden) scrollActiveChipIntoView(capSelected);
  syncSearchPlaceholder();
  document.body.dataset.kind = state.kindFilter;
  document.body.dataset.kindLabel = kindLabel(state.kindFilter, 'en');
  document.body.dataset.runtimeFilter = state.runtimeFilter;
  document.body.dataset.familyFilter = state.familyFilter;
  document.body.dataset.scene = state.scene ?? 'all';
  document.body.dataset.categoryId = state.categoryId ?? 'all';
  document.body.dataset.capabilities = state.capabilities.join(',');
  const list = filteredEntries();
  const poolTotal = entriesForTab(entries, state.kindFilter).length;
  document.body.dataset.visibleCount = String(list.length);
  document.body.dataset.poolCount = String(poolTotal);
  libraryCount.textContent =
    state.kindFilter === 'games'
      ? t(`${list.length} / ${poolTotal} 个游戏`, `${list.length} / ${poolTotal} games`)
      : t(`${list.length} / ${poolTotal} 个应用`, `${list.length} / ${poolTotal} apps`);
  if (list.length === 0) {
    const isApps = state.kindFilter === 'apps';
    const otherKind: KindFilter = isApps ? 'games' : 'apps';
    const otherState = {
      kindFilter: otherKind,
      runtimeFilter: 'all' as const,
      familyFilter: 'all',
      categoryId: null,
      capabilities: [],
      query: state.query,
      favOnly: state.favOnly,
    };
    const otherMatches = filterEntries(entries, otherState, { favorites: state.favorites });
    let otherHint = '';
    if (otherMatches.length > 0) {
      if (state.favOnly && !state.query.trim()) {
        const label = otherKind === 'apps' ? t('应用', 'Apps') : t('游戏', 'Games');
        otherHint = `<button type="button" class="ghost-btn list-empty-btn list-empty-btn--jump" data-jump-other="favorites" data-testid="cross-tab-fav-hint">${escapeHtml(t(`${label}标签里还有 ${otherMatches.length} 个收藏`, `${otherMatches.length} favorites in ${label}`))} →</button>`;
      } else if (state.query.trim()) {
        const label = otherKind === 'apps' ? t('应用', 'Apps') : t('游戏', 'Games');
        otherHint = `<button type="button" class="ghost-btn list-empty-btn list-empty-btn--jump" data-jump-other="query" data-testid="cross-tab-query-hint">${escapeHtml(t(`${label}里有 ${otherMatches.length} 个匹配结果`, `${otherMatches.length} matches in ${label}`))} →</button>`;
      }
    }
    const famOpt = isApps ? primaryOptions(entries, 'apps').find((o) => o.id === state.familyFilter) : undefined;
    const emptyFamily = Boolean(famOpt && famOpt.id !== 'all' && famOpt.count === 0);
    if (emptyFamily) {
      listEl.innerHTML = `<div class="list-empty" data-testid="list-empty"><strong>${t('这个分类还没有应用。', 'No apps in this category yet.')}</strong><br />${t('先去看看全部已上线的应用，或切换到其他分类。', 'Browse all available apps or switch to another category.')}<br /><button type="button" class="ghost-btn list-empty-btn" data-reset-apps data-testid="reset-apps">${t('查看全部应用', 'View all apps')}</button></div>`;
    } else {
      listEl.innerHTML = `<div class="list-empty" data-testid="list-empty"><strong>${isApps ? t('没有匹配的应用。', 'No matching apps.') : t('没有匹配的游戏。', 'No matching games.')}</strong><br />${t('换个关键词或筛选条件试试。', 'Try another keyword or filter.')}<br /><button type="button" class="ghost-btn list-empty-btn" data-clear-filters data-testid="clear-filters">${t('清除筛选', 'Clear filters')}</button>${otherHint ? `<br />${otherHint}` : ''}</div>`;
    }
    return;
  }
  listEl.innerHTML = list
    .map((e) => {
      const active = e.id === state.selectedId;
      const fav = state.favorites.has(e.id);
      const sub = isEn() ? locCategory(e) : `${e.category.label}${e.titleEn ? ` · ${e.titleEn}` : ''}`;
      const pill = e.engine === 'web' ? t('应用', 'App') : e.engine.toUpperCase();
      const kind = entryKind(e);
      const curioTag =
        e.engine === 'web' && e.curioType
          ? `<em class="curio-tag curio-tag--${e.curioType}">${e.curioType === 'whimsy' ? t('奇想', 'Whimsy') : t('巧用', 'Clever')}</em>`
          : '';
      const flagTag = e.flagship ? `<em class="curio-tag curio-tag--flag">Curio</em>` : '';
      const take = e.takeaway ? ` · ${t('带走', 'Takeaway')}：${isEn() ? e.takeawayEn || e.takeaway : e.takeaway}` : '';
      return /* html */ `
<div class="tpl-row${active ? ' is-active' : ''}" data-row-kind="${kind}">
  <button type="button" class="tpl-card" data-entry-id="${escapeHtml(e.id)}" data-entry-kind="${kind}" aria-current="${active ? 'true' : 'false'}" title="${escapeHtml(locSummary(e) + take)}">
    ${artOf(e)}
    <span class="tpl-text">
      <span class="tpl-title">${escapeHtml(locTitle(e))}<em class="engine-pill engine-pill--${e.engine}">${escapeHtml(pill)}</em>${curioTag}${flagTag}</span>
      <span class="tpl-sub">${escapeHtml(sub)}</span>
    </span>
  </button>
  <button type="button" class="tpl-star${fav ? ' is-on' : ''}" data-star="${escapeHtml(e.id)}" aria-label="${fav ? t('取消收藏', 'Remove from favorites') : t('收藏', 'Add to favorites')}" aria-pressed="${fav}">${fav ? '★' : '☆'}</button>
</div>`;
    })
    .join('');
}

/** 只在指定滚动容器内部滚动，避免在窄屏单列布局下把整页带到页脚。 */
function scrollWithin(container: HTMLElement | null, el: HTMLElement | null): void {
  if (!container || !el) return;
  const c = container.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  if (r.top < c.top) container.scrollTop -= c.top - r.top + 4;
  else if (r.bottom > c.bottom) container.scrollTop += r.bottom - c.bottom + 4;
}

function scrollActiveIntoView(): void {
  scrollWithin(listEl, listEl.querySelector<HTMLElement>('.tpl-row.is-active'));
}

// ---------------------------------------------------------------------------
// 舞台（标题 + 预览）
// ---------------------------------------------------------------------------
let previewSeq = 0;
let previewTimer: number | undefined;
let previewStamp = 0;
let previewState: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
let pendingUrlSeq: number | null = null;

function setPreviewState(next: typeof previewState, text: string): void {
  previewState = next;
  previewStatus.textContent = text;
  previewStatus.dataset.state = next;
  document.body.dataset.previewState = next;
}

function renderStageHead(): void {
  const entry = currentEntry();
  if (!entry) {
    stageHead.innerHTML = '';
    return;
  }
  const em = entry.engineMeta ?? {};
  const extra = entry.engine === '2d' ? locBadge(entry) : isEn() ? '' : String(em.play ?? '');
  const showExtra = extra && !(isEn() && /[\u3400-\u9fff]/.test(extra));
  stageHead.innerHTML = /* html */ `
<div class="stage-titles">
  <h1>${escapeHtml(locTitle(entry))}<span class="engine-pill engine-pill--${entry.engine}">${entry.engine.toUpperCase()}</span><span class="stage-cat">${escapeHtml(locCategory(entry))}</span></h1>
  <p class="stage-tagline">${escapeHtml(locTagline(entry))}${!isEn() && entry.titleEn ? ` <span class="stage-en">${escapeHtml(entry.titleEn)}</span>` : ''}</p>
</div>
${showExtra ? `<div class="stage-extra" title="${escapeHtml(extra)}">${escapeHtml(extra)}</div>` : ''}`;
}

function layoutDevice(): void {
  const pad = 28;
  const availW = Math.max(120, stageEl.clientWidth - pad);
  const availH = Math.max(120, stageEl.clientHeight - pad);
  const size = state.device === 'landscape' ? { w: 844, h: 390 } : { w: 390, h: 844 };
  const scale = Math.min(1, availW / (size.w + 20), availH / (size.h + 20));
  deviceEl.style.width = `${size.w}px`;
  deviceEl.style.height = `${size.h}px`;
  deviceEl.style.transform = `scale(${scale.toFixed(4)})`;
  deviceEl.dataset.device = state.device;
}

function renderDeviceToggle(): void {
  for (const btn of app.querySelectorAll<HTMLButtonElement>('[data-device-mode]')) {
    btn.classList.toggle('is-active', btn.dataset.deviceMode === state.device);
  }
  layoutDevice();
}

function schedulePreview(delay = 320): void {
  window.clearTimeout(previewTimer);
  previewTimer = window.setTimeout(() => void refreshPreview(), delay);
}

/** 3D 各旗舰游戏自带的选项存档键（SafeStorage 前缀固定为 g3d:）；英文站点下预写 lang，让预览里的游戏界面也切到英文。 */
const PREVIEW_LANG_KEYS_3D: Record<string, string> = {
  'lane-runner': 'lane-runner:options',
  'tilt-maze': 'options.v1',
  'whack3d': 'options.v1',
  'td3d': 'td3d.options.v1',
  'rogue3d': 'rogue3d.options.v1',
  'golf3d': 'golf3d.options.v1',
  'kart-lap': 'kartlap.options.v1',
  'cube-turn': 'cube-turn.options.v1',
  'match3-3d': 'match3-3d.options.v1',
  'sokoban3d': 'sokoban3d.options.v1',
  'room-decor': 'roomdecor.options.v1',
  'bowling': 'bowling.options.v1',
  'escape-room': 'escape-room.options.v1',
  'rhythm3d': 'rhythm3d.options.v1',
  'pool3d': 'pool3d.options.v1',
  'diorama': 'diorama.options.v1',
  'idle-mine3d': 'idlemine.options.v1',
  'hop-platform': 'hop-platform.options.v1',
  'hoops': 'hoops.options.v1',
  'hidden3d': 'hidden3d.options.v1',
};

function sync3dPreviewLanguage(slug: string, lang: 'zh' | 'en'): void {
  const key = PREVIEW_LANG_KEYS_3D[slug];
  if (!key) return;
  try {
    const storageKey = `g3d:${key}`;
    const prev = JSON.parse(localStorage.getItem(storageKey) || '{}') as Record<string, unknown> | null;
    const next = prev && typeof prev === 'object' ? { ...prev, lang } : { lang };
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    /* 隐私模式或存储不可用时忽略；预览仍可手动在游戏内切换语言 */
  }
}

async function refreshPreview(): Promise<void> {
  const entry = currentEntry();
  const cfg = state.config;
  if (!entry || !cfg) return;
  const adapter = adapters[entry.engine];
  const seq = ++previewSeq;
  setPreviewState('loading', t('生成预览中…', 'Building preview…'));
  stageEmpty.hidden = true;
  try {
    if (entry.engine === '3d') sync3dPreviewLanguage(entry.slug, isEn() ? 'en' : 'zh');
    const spec = await adapter.buildPreview(entry, cfg, source, { stamp: ++previewStamp });
    if (seq !== previewSeq) return;
    if (spec.kind === 'srcdoc') {
      pendingUrlSeq = null;
      openPreviewBtn.hidden = true;
      frame.removeAttribute('src');
      frame.srcdoc = spec.html;
      setPreviewState('ready', t(`已更新 ${fmtTime(Date.now())} · ${fmtBytes(new Blob([spec.html]).size)}`, `Updated ${fmtTime(Date.now())} · ${fmtBytes(new Blob([spec.html]).size)}`));
    } else {
      pendingUrlSeq = seq;
      frame.removeAttribute('srcdoc');
      frame.src = spec.url;
      openPreviewBtn.hidden = false;
      openPreviewBtn.dataset.url = spec.url;
      setPreviewState('loading', t('3D 旗舰加载中…', 'Loading 3D flagship…'));
    }
    document.body.dataset.previewSeq = String(seq);
    pushEvent({ kind: 'preview', title: t(`生成预览 · ${locTitle(entry)}`, `Build preview · ${locTitle(entry)}`), detail: spec.note ?? '', status: 'ok' });
  } catch (err) {
    if (seq !== previewSeq) return;
    setPreviewState('error', t(`预览失败：${errMsg(err)}`, `Preview failed: ${errMsg(err)}`));
    pushEvent({ kind: 'error', title: t(`预览失败 · ${locTitle(entry)}`, `Preview failed · ${locTitle(entry)}`), detail: errMsg(err), status: 'fail' });
  }
}

let pendingKindFocus: KindFilter | null = null;
let pendingKindFocusTimer = 0;
/** 键盘切换一级标签后，预览 iframe 载入可能把焦点抢进 iframe；若用户尚未做其他操作，把焦点归还刚切到的标签。 */
function restorePendingKindFocus(): void {
  if (!pendingKindFocus) return;
  const want = pendingKindFocus;
  if (state.kindFilter !== want) {
    pendingKindFocus = null;
    return;
  }
  const btn = app.querySelector<HTMLButtonElement>(`.kind-tab[data-kind="${want}"]`);
  if (btn && document.activeElement !== btn) btn.focus();
}

frame.addEventListener('load', () => {
  if (pendingUrlSeq !== null && pendingUrlSeq === previewSeq) {
    pendingUrlSeq = null;
    setPreviewState('ready', t(`3D 旗舰已载入 ${fmtTime(Date.now())}`, `3D flagship ready ${fmtTime(Date.now())}`));
  }
  if (pendingKindFocus) {
    restorePendingKindFocus();
    window.setTimeout(restorePendingKindFocus, 60);
    window.setTimeout(restorePendingKindFocus, 220);
  }
});

// ---------------------------------------------------------------------------
// 右侧：配置 + 导出 + 许可
// ---------------------------------------------------------------------------
let exporting: ExportForm | null = null;
let lastValidation: ValidateResult = { ok: true, errors: [], warnings: [] };

function themeSwatches(engine: string, current: string): string {
  const list = engine === '2d' ? themes2d : engine === '3d' ? themes3d : ((catalog.engines[engine]?.themes as ThemeMeta[] | undefined) ?? []);
  return list
    .map((t) => {
      const dark = Boolean((t as ThemeMeta & { dark?: boolean; mode?: string }).dark || (t as ThemeMeta).mode === 'dark');
      const ink = dark ? 'rgba(255,255,255,.72)' : 'rgba(255,255,255,.86)';
      const card = dark ? 'rgba(255,255,255,.13)' : 'rgba(20,24,34,.10)';
      const label = locTheme(t);
      const mood = locThemeMood(t);
      return /* html */ `<button type="button" class="swatch${t.id === current ? ' is-active' : ''}" data-theme-id="${escapeHtml(t.id)}" title="${escapeHtml(label)}${mood ? ` · ${escapeHtml(mood)}` : ''}" aria-pressed="${t.id === current}">
  <span class="swatch-preview" style="background:${escapeHtml(t.bg)}">
    <i class="sp-card" style="background:${card}"></i>
    <i class="sp-bar" style="background:${escapeHtml(t.accent)}"></i>
    <i class="sp-dot" style="background:${escapeHtml(t.accent)};box-shadow:0 0 0 2px ${ink}33"></i>
  </span>
  <span class="swatch-name">${escapeHtml(label)}</span>
</button>`;
    })
    .join('');
}

function assetTierCards(entry: CatalogEntry, current: AssetMode2d): string {
  const thumb = keyart2dUrl(entry.slug);
  const textureThumb = texture2dUrl(entry.slug);
  const hasTexture = entry.category.id !== 'puzzle';
  const glyphArt = entry.art.kind === 'glyph' ? { ...entry.art, glyph: glyphOf(entry) } : { toneA: '#f5a623', toneB: '#ffd27d', glyph: '?' };
  const tiers: Array<{ id: AssetMode2d; label: string; title: string; meta: string }> = [
    ...(hasTexture ? [{ id: 'rich' as AssetMode2d, label: '典藏', title: '主视觉 + 装饰底纹 + BGM', meta: '约 2.1–2.4 MB' }] : []),
    { id: 'standard', label: '标准', title: '主视觉 + 循环 BGM', meta: '约 1.8–2.3 MB' },
    { id: 'light', label: '轻量', title: '256 小图主视觉', meta: '约 0.63 MB' },
    { id: 'none', label: '极简', title: '纯程序化（无外部素材）', meta: '约 0.62 MB' },
  ];
  return /* html */ `<div class="asset-tier-grid" role="group" aria-label="素材档位">${tiers
    .map(
      (t) => /* html */ `<button type="button" class="asset-tier asset-tier--${t.id}${t.id === current ? ' is-active' : ''}" data-asset-mode="${t.id}" aria-pressed="${t.id === current}" title="${escapeHtml(t.title)}">
  <span class="asset-tier-thumb">
    ${t.id === 'none' ? `<i class="at-glyph" style="--tile-a:${escapeHtml(glyphArt.toneA)};--tile-b:${escapeHtml(glyphArt.toneB)}">${escapeHtml(glyphArt.glyph)}</i>` : `<img src="${t.id === 'rich' ? textureThumb : thumb}" alt="" loading="lazy" decoding="async" />`}
    ${t.id === 'rich' ? `<em class="at-badge at-badge--tex">＋底纹</em>` : ''}
    ${t.id === 'standard' ? `<em class="at-badge at-badge--bgm">♪ BGM</em><em class="at-badge at-badge--top">默认</em>` : ''}
    ${t.id === 'light' ? `<em class="at-badge at-badge--sm">256</em>` : ''}
  </span>
  <span class="asset-tier-text"><strong>${t.label}</strong><small>${t.title}</small><em>${t.meta}</em></span>
</button>`,
    )
    .join('')}</div>
<p class="asset-tier-note">素材独立成库、可单独下载复用；典藏档在标准档之上叠加 L2 装饰底纹（${hasTexture ? '仅作背景暗纹、不参与玩法' : 'grid 品类不加底纹，故不提供'}）；标准档 BGM 跨引擎复用 3D 已入库曲目（CC BY 4.0 随包署名），轻量档只保留 256 小图。</p>`;
}

function stylePackChips(current: string): string {
  return stylePacks3d
    .map(
      (p) => {
        const en = p as StylePackMeta & { labelEn?: string };
        const label = isEn() ? en.labelEn || translateText(p.label) : p.label;
        const desc = isEn() ? locNote(p.description) : p.description ?? '';
        return /* html */ `<button type="button" class="pack-chip${p.id === current ? ' is-active' : ''}" data-stylepack="${escapeHtml(p.id)}" title="${escapeHtml(desc)}">
  <span class="pack-dots">${(p.swatch ?? []).map((c) => `<i style="background:${escapeHtml(c)}"></i>`).join('')}</span>${escapeHtml(label)}
</button>`;
      },
    )
    .join('');
}

function optionControl(opt: CatalogEntry['options'][number], current: OptionValue): string {
  const label = locOptionLabel(opt);
  const help = locOptionHelp(opt);
  const head = `${escapeHtml(label)}${help ? `<small class="opt-help"> ${escapeHtml(help)}</small>` : ''}`;
  if (opt.kind === 'toggle') {
    const on = Boolean(current);
    return /* html */ `<label class="opt-toggle">
  <input type="checkbox" data-opt-toggle="${escapeHtml(opt.key)}" ${on ? 'checked' : ''} />
  <span class="opt-track" aria-hidden="true"></span>
  <span class="opt-label">${escapeHtml(label)}</span>
  ${help ? `<small class="opt-help">${escapeHtml(help)}</small>` : ''}
</label>`;
  }
  if (opt.kind === 'number' || opt.kind === 'range') {
    const unit = isEn() ? opt.unitEn || opt.unit || '' : opt.unit || '';
    const min = opt.min ?? undefined;
    const max = opt.max ?? undefined;
    const step = opt.step ?? 1;
    const numVal = typeof current === 'number' && Number.isFinite(current) ? current : Number(current) || Number(opt.default) || 0;
    if (opt.kind === 'range') {
      return /* html */ `<label class="field opt-range">
  <span class="field-label opt-label">${head} <output data-opt-range-out="${escapeHtml(opt.key)}">${escapeHtml(String(numVal))}${unit ? ` ${escapeHtml(unit)}` : ''}</output></span>
  <input type="range" data-opt-range="${escapeHtml(opt.key)}" value="${escapeHtml(String(numVal))}"${min !== undefined ? ` min="${min}"` : ''}${max !== undefined ? ` max="${max}"` : ''} step="${step}" aria-label="${escapeHtml(label)}" />
</label>`;
    }
    return /* html */ `<div class="opt-number" role="group" aria-label="${escapeHtml(label)}">
  <span class="opt-label">${escapeHtml(label)}${help ? `<small class="opt-help"> ${escapeHtml(help)}</small>` : ''}</span>
  <span class="opt-number-row">
    <input type="number" data-opt-number="${escapeHtml(opt.key)}" value="${escapeHtml(String(numVal))}"${min !== undefined ? ` min="${min}"` : ''}${max !== undefined ? ` max="${max}"` : ''} step="${step}" inputmode="decimal" autocomplete="off" aria-label="${escapeHtml(label)}" />
    ${unit ? `<span class="opt-unit">${escapeHtml(unit)}</span>` : ''}
  </span>
</div>`;
  }
  if (opt.kind === 'text' || opt.kind === 'url') {
    const maxLen = opt.maxLength ?? (opt.kind === 'url' ? 300 : 120);
    const inputType = opt.kind === 'url' ? 'url' : 'text';
    return /* html */ `<label class="field opt-text">
  <span class="field-label opt-label">${head}</span>
  <input type="${inputType}" data-opt-text="${escapeHtml(opt.key)}" maxlength="${maxLen}" autocomplete="off" spellcheck="false" value="${escapeHtml(String(current ?? ''))}"${opt.kind === 'url' ? ' placeholder="https://"' : ''} />
</label>`;
  }
  if (opt.kind === 'textarea') {
    const maxLen = opt.maxLength ?? 600;
    return /* html */ `<label class="field opt-text">
  <span class="field-label opt-label">${head}</span>
  <textarea data-opt-area="${escapeHtml(opt.key)}" rows="3" maxlength="${maxLen}">${escapeHtml(String(current ?? ''))}</textarea>
</label>`;
  }
  if (opt.kind === 'list') {
    const arr = Array.isArray(current) ? current : [];
    return /* html */ `<label class="field opt-text">
  <span class="field-label opt-label">${head}<small class="opt-help"> ${t('每行一条', 'One per line')}</small></span>
  <textarea data-opt-list="${escapeHtml(opt.key)}" rows="3" spellcheck="false">${escapeHtml(arr.join('\n'))}</textarea>
</label>`;
  }
  if (opt.kind === 'color') {
    const hex = /^#[0-9a-f]{6}$/i.test(String(current)) ? String(current) : String(opt.default);
    return /* html */ `<label class="field opt-text opt-color">
  <span class="field-label opt-label">${head}</span>
  <span class="opt-color-row"><input type="color" data-opt-color="${escapeHtml(opt.key)}" value="${escapeHtml(hex)}" aria-label="${escapeHtml(label)}" /><code>${escapeHtml(hex)}</code></span>
</label>`;
  }
  if (opt.kind === 'date' || opt.kind === 'time') {
    const attr = opt.kind === 'date' ? 'data-opt-date' : 'data-opt-time';
    return /* html */ `<label class="field opt-text">
  <span class="field-label opt-label">${head}</span>
  <input type="${opt.kind}" ${attr}="${escapeHtml(opt.key)}" value="${escapeHtml(String(current ?? ''))}" aria-label="${escapeHtml(label)}" />
</label>`;
  }
  if (opt.kind === 'select-multi') {
    const arr = Array.isArray(current) ? current.map(String) : [];
    const choices = opt.choices ?? [];
    return /* html */ `<div class="opt-choice" role="group" aria-label="${escapeHtml(label)}">
  <span class="opt-label">${head}</span>
  <div class="seg seg-wrap">
    ${choices
      .map((c) => {
        const cLabel = locChoiceLabel(c);
        const cNote = locChoiceNote(c);
        const on = arr.includes(String(c.value));
        return `<button type="button" class="seg-btn${on ? ' is-active' : ''}" data-opt-multi="${escapeHtml(opt.key)}" data-opt-value="${escapeHtml(String(c.value))}" aria-pressed="${on}" title="${escapeHtml(cNote || cLabel)}">${escapeHtml(cLabel)}</button>`;
      })
      .join('')}
  </div>
</div>`;
  }
  const choices = opt.choices ?? [];
  return /* html */ `<div class="opt-choice" role="group" aria-label="${escapeHtml(label)}">
  <span class="opt-label">${escapeHtml(label)}${help ? `<small class="opt-help"> ${escapeHtml(help)}</small>` : ''}</span>
  <div class="seg seg-wrap">
    ${choices
      .map((c) => {
        const cLabel = locChoiceLabel(c);
        const cNote = locChoiceNote(c);
        return `<button type="button" class="seg-btn${String(c.value) === String(current) ? ' is-active' : ''}" data-opt-key="${escapeHtml(opt.key)}" data-opt-value="${escapeHtml(String(c.value))}" title="${escapeHtml(cNote || cLabel)}">${escapeHtml(cLabel)}</button>`;
      })
      .join('')}
  </div>
</div>`;
}

const LICENSE_EN: Record<string, { assets: string; models: Record<string, string> }> = {
  '2d': {
    assets:
      'Gameplay elements and SFX are procedural originals (CC0-1.0); L0 key art and L2 decorative textures are AI-generated (Z-Image-Turbo, Apache-2.0; released as CC BY 4.0); L1 looping BGM reuses licensed 3D tracks (AI-generated ACE-Step 1.5 XL Turbo, MIT, released as CC BY 4.0; or procedural originals CC0-1.0). Every asset is indexed independently in Asset Forge. Single-file exports inline attribution; PWA kits ship external assets/ with attribution in README and HTML comments.',
    models: {},
  },
  '3d': {
    assets:
      'Original assets, distributed with the repository under MIT. Textures, icons and splash screens are generated with local ComfyUI (models under Apache-2.0); 3D models are original Blender 5.3 creations; audio is procedurally synthesized. Individual released assets are CC BY 4.0 or CC0 1.0 as marked in Asset Forge.',
    models: {
      '无生成式模型（程序化贴图 / 图标 / 音效 · CC0-1.0 · 输出无使用限制）': 'No generative models (procedural textures / icons / SFX · CC0-1.0 · no output restrictions)',
      'ae.safetensors（Z-Image / FLUX.1 schnell VAE · Apache-2.0）': 'ae.safetensors (Z-Image / FLUX.1 schnell VAE · Apache-2.0)',
      'qwen_3_4b.safetensors（Qwen3-4B 文本编码器 · Apache-2.0）': 'qwen_3_4b.safetensors (Qwen3-4B text encoder · Apache-2.0)',
      'z_image_turbo_int8_convrot.safetensors（Z-Image-Turbo int8 · Apache-2.0 · 输出无限制）': 'z_image_turbo_int8_convrot.safetensors (Z-Image-Turbo int8 · Apache-2.0 · no output restrictions)',
    },
  },
  web: {
    assets:
      'Web app code is MIT-licensed. All interface graphics, glyphs and synthesized sounds are procedural originals generated in the browser (CC0-1.0); no third-party assets, remote fonts or network requests are used. Single-file, PWA and static-bundle exports ship README and ATTRIBUTION files; preview and export run locally in your browser.',
    models: {},
  },
};

/** 各引擎的品牌字段长度上限（与适配器 validateConfig 保持一致）。 */
function fieldLimits(entry: CatalogEntry): { name: number; tagline: number; desc: number } {
  if (entry.engine === 'web') return { name: 28, tagline: 44, desc: 120 };
  if (entry.engine === '3d') return { name: 20, tagline: 40, desc: 0 };
  return { name: 20, tagline: 32, desc: 90 };
}

function licenseHtml(lic: LicenseInfo, engine: string): string {
  const en = isEn();
  const assets = en ? LICENSE_EN[engine]?.assets ?? lic.assets : lic.assets;
  const models = en ? lic.models.map((m) => LICENSE_EN[engine]?.models[m] ?? m.replace(/（/g, ' (').replace(/）/g, ')')) : lic.models;
  return /* html */ `<div class="license">
  <div class="license-row"><span class="license-badge">${escapeHtml(lic.code)}</span><span>${t('代码许可', 'Code license')}</span></div>
  <p>${escapeHtml(assets)}</p>
  ${
    models.length > 0
      ? `<div class="license-models"><strong>${t('上游模型（登记在案）', 'Upstream models (registered)')}</strong><ul>${models.map((m) => `<li>${escapeHtml(m)}</li>`).join('')}</ul></div>`
      : ''
  }
</div>`;
}

function renderInspector(): void {
  const entry = currentEntry();
  const cfg = state.config;
  if (!entry || !cfg) {
    inspector.innerHTML = `<div class="insp-empty">${t('选择模板后，在这里调整名称、外观、玩法选项并导出。', 'Select a template to edit its name, look and gameplay options, then export.')}</div>`;
    return;
  }
  const adapter = adapters[entry.engine];
  const is3d = entry.engine === '3d';
  const isWeb = entry.engine === 'web';
  const is2d = entry.engine === '2d';
  const relayLinks = isWeb ? relayLinksFrom(entry.slug) : [];
  const limits = fieldLimits(entry);
  const lic = adapter.getLicenseInfo(entry);
  const taglineLabel = is2d ? t('标语', 'Tagline') : t('副标题', 'Subtitle');
  const nameLabel = isWeb ? t('应用名称', 'App name') : t('游戏名称', 'Game name');
  const exportNote = isWeb
    ? t('在本地浏览器内组装，不经过服务器；可导出单文件 HTML、PWA 套件与静态站点包（内含 README 与 ATTRIBUTION）。', 'Assembled locally in your browser — no server involved. Export a single HTML file, a PWA kit or a static site bundle (README and ATTRIBUTION included).')
    : t('在本地浏览器内组装，不经过服务器；3D 导出附 licenses.html / licenses.json / README。', 'Assembled locally in your browser — no server involved. 3D exports include licenses.html / licenses.json / README.');
  inspector.innerHTML = /* html */ `
<header class="insp-head">
  <div>
    <h2>${t('配置', 'Configure')}</h2>
    <code class="insp-id">${escapeHtml(entry.id)}</code>
  </div>
  <span class="engine-pill engine-pill--${entry.engine}">${escapeHtml(locText(adapter.label))}</span>
</header>
<div class="insp-scroll">
  <div id="validation" class="validation" hidden></div>

  <section class="insp-block">
    <h3>品牌</h3>
    <label class="field">
      <span class="field-label">${nameLabel} <em id="len-name"></em></span>
      <input id="f-name" type="text" maxlength="${limits.name}" autocomplete="off" spellcheck="false" value="${escapeHtml(cfg.name)}" />
    </label>
    <label class="field">
      <span class="field-label">${taglineLabel} <em id="len-tagline"></em></span>
      <input id="f-tagline" type="text" maxlength="${limits.tagline}" autocomplete="off" spellcheck="false" value="${escapeHtml(cfg.tagline)}" />
    </label>
    ${
      is3d
        ? ''
        : `<label class="field">
      <span class="field-label">简介 <em id="len-desc"></em></span>
      <textarea id="f-desc" rows="2" maxlength="${limits.desc}">${escapeHtml(cfg.description ?? '')}</textarea>
    </label>`
    }
  </section>

  <section class="insp-block">
    <h3>外观 <small>${is3d ? '主题皮肤' : '皮肤'}</small></h3>
    <div class="theme-grid" id="f-theme">${themeSwatches(entry.engine, cfg.theme)}</div>
    ${
      is3d
        ? `<div class="field">
      <span class="field-label">调色预设</span>
      <div class="packs" id="f-stylepack">${stylePackChips(cfg.stylePack ?? '')}</div>
    </div>
    <div class="field accent-field">
      <span class="field-label">品牌主色</span>
      <div class="accent-row">
        <input type="color" id="f-accent" value="${escapeHtml(cfg.accent ?? '#000000')}" aria-label="主色" />
        <input type="text" id="f-accent-hex" maxlength="7" autocomplete="off" spellcheck="false" value="${escapeHtml(cfg.accent ?? '')}" />
      </div>
    </div>`
        : ''
    }
  </section>

  ${
    is2d
      ? `<section class="insp-block" id="asset-tier-block">
    <h3>素材档位 <small>图片 · 音乐模块</small></h3>
    ${assetTierCards(entry, cfg.assetMode ?? 'standard')}
  </section>`
      : ''
  }

  <section class="insp-block">
    <h3>${isWeb ? t('应用选项', 'App options') : t('玩法选项', 'Gameplay options')} <small>${t(`${entry.options.length} 项`, `${entry.options.length} options`)}</small></h3>
    <div class="options">${entry.options.map((opt) => optionControl(opt, cfg.options[opt.key] ?? (isEn() && opt.defaultEn !== undefined ? opt.defaultEn : opt.default))).join('')}</div>
  </section>

  ${
    relayLinks.length
      ? `<section class="insp-block" id="relay-block">
    <h3>${t('应用接力', 'App Relay')} <small>${t('把这份设置递给下一个应用', 'Hand this setting to the next app')}</small></h3>
    <div class="export-btns relay-btns">
      ${relayLinks
        .map(
          (l) =>
            `<button type="button" class="export-btn relay-btn" data-relay-to="${escapeHtml(l.to)}" title="${escapeHtml(isEn() ? l.hintEn : l.hintZh)}">${escapeHtml(isEn() ? l.labelEn : l.labelZh)}<small>${escapeHtml(isEn() ? l.hintEn : l.hintZh)}</small></button>`,
        )
        .join('')}
    </div>
    <p class="export-note">${t('纯本地：配置编码为 4 KB 以内的 App Relay 载荷，写入同源 sfweb:relay 临时槽并自动校验，不上传。', 'Local only: the config is encoded as an App Relay payload under 4 KB, stored in the same-origin sfweb:relay slot and validated — nothing is uploaded.')}</p>
  </section>`
      : ''
  }

  <section class="insp-block">
    <h3>导出</h3>
    <div class="export-btns" id="export-btns">
      ${adapter
        .exportFormats(entry)
        .map((f) => `<button type="button" class="export-btn" data-export="${f.form}">${escapeHtml(locText(f.label))}<small>.${f.ext}</small></button>`)
        .join('')}
    </div>
    <p class="export-note">${exportNote}</p>
    <div id="export-status" class="export-status" data-testid="export-status" hidden></div>
  </section>

  <section class="insp-block">
    <h3>许可</h3>
    ${licenseHtml(lic, entry.engine)}
  </section>

  <section class="insp-block" id="spec-block">
    ${specBlockInner(entry)}
  </section>
</div>`;

  refreshLengths();
  refreshValidation();
}

/** 当前选中模板的 GameSpec（必须与选中项一致，避免切换时串档）。 */
function currentSpec(): GameSpec | null {
  const entry = currentEntry();
  const s = state.pipeline;
  return entry && s && s.id === entry.id ? s : null;
}

function specBlockInner(entry: CatalogEntry): string {
  const s = currentSpec();
  const specName = entry.engine === 'web' ? 'AppSpec' : 'GameSpec';
  if (!s) return `<h3>制作档案 <small>${specName}</small></h3><p class="spec-hint">${t('正在读取制作档案…', 'Loading production record…')}</p>`;
  return /* html */ `<h3>制作档案 <small>${specName} · ${escapeHtml(s.schemaVersion)}</small></h3>
  <div class="spec-stats spec-stats--compact" data-testid="spec-stats">
    <span class="spec-stat spec-stat--ok"><b>${s.stats.verified}</b>${t('已验证节点', 'verified nodes')}</span>
    <span class="spec-stat spec-stat--gap"><b>${s.stats.unverified + s.stats.missing}</b>${t('未验证 / 缺失', 'unverified / missing')}</span>
    <span class="spec-stat"><b>${s.stats.gatesPassed}/${s.stats.gates}</b>${t('门禁通过', 'gates passed')}</span>
    <span class="spec-stat"><b>${s.stats.assets}</b>${t('素材', 'assets')}</span>
  </div>
  <p class="spec-hint">${t(
    `节点 ${s.stats.nodes} 个（verified ${s.stats.verified} · unverified ${s.stats.unverified} · missing ${s.stats.missing}）· 门禁 ${s.stats.gates} 项，通过 ${s.stats.gatesPassed}${s.stats.gatesFailed ? ` / 失败 ${s.stats.gatesFailed}` : ''} · 未验证声明 ${s.unverified.length} 条`,
    `Nodes: ${s.stats.nodes} (verified ${s.stats.verified} · unverified ${s.stats.unverified} · missing ${s.stats.missing}) · Gates: ${s.stats.gates}, passed ${s.stats.gatesPassed}${s.stats.gatesFailed ? ` / failed ${s.stats.gatesFailed}` : ''} · Unverified statements: ${s.unverified.length}`,
  )}</p>
  <div class="spec-actions">
    <button type="button" class="ghost-btn open-gamespec" data-testid="open-gamespec">${t(`查看完整制作档案（${s.nodes.length} 节点）`, `Open full production record (${s.nodes.length} nodes)`)}</button>
    ${entry.engine === '3d' || s.stats.assets > 0 ? `<button type="button" class="ghost-btn" data-open-assets-app="${escapeHtml(entry.slug)}">${t(`在素材工坊查看 ${s.stats.assets} 件素材`, `View ${s.stats.assets} assets in Asset Forge`)}</button>` : ''}
  </div>`;
}

function refreshSpecBlock(): void {
  const entry = currentEntry();
  const el = inspector.querySelector<HTMLElement>('#spec-block');
  if (entry && el) el.innerHTML = specBlockInner(entry);
}

function refreshLengths(): void {
  const cfg = state.config;
  const entry = currentEntry();
  if (!cfg || !entry) return;
  const limits = fieldLimits(entry);
  const set = (id: string, value: string, max: number): void => {
    const el = inspector.querySelector<HTMLElement>(`#${id}`);
    if (el) el.textContent = `${Array.from(value).length}/${max}`;
  };
  set('len-name', cfg.name, limits.name);
  set('len-tagline', cfg.tagline, limits.tagline);
  const desc = inspector.querySelector<HTMLElement>('#len-desc');
  if (desc) desc.textContent = `${Array.from(cfg.description ?? '').length}/${limits.desc}`;
}

function refreshValidation(): void {
  const entry = currentEntry();
  const cfg = state.config;
  if (!entry || !cfg) return;
  lastValidation = adapters[entry.engine].validateConfig(entry, cfg);
  const box = inspector.querySelector<HTMLElement>('#validation');
  if (box) {
    const items = [
      ...lastValidation.errors.map((e) => `<div class="v-item v-item--error">✕ ${escapeHtml(locText(e.message))}</div>`),
      ...lastValidation.warnings.map((e) => `<div class="v-item v-item--warn">! ${escapeHtml(locText(e.message))}</div>`),
    ];
    box.hidden = items.length === 0;
    box.classList.toggle('has-errors', !lastValidation.ok);
    box.innerHTML = items.join('');
  }
  for (const btn of inspector.querySelectorAll<HTMLButtonElement>('[data-export]')) {
    btn.disabled = !lastValidation.ok || exporting !== null;
  }
}

function syncInspectorValues(): void {
  const cfg = state.config;
  if (!cfg) return;
  const nameEl = inspector.querySelector<HTMLInputElement>('#f-name');
  if (nameEl && nameEl.value !== cfg.name) nameEl.value = cfg.name;
  const tagEl = inspector.querySelector<HTMLInputElement>('#f-tagline');
  if (tagEl && tagEl.value !== cfg.tagline) tagEl.value = cfg.tagline;
  const descEl = inspector.querySelector<HTMLTextAreaElement>('#f-desc');
  if (descEl && descEl.value !== (cfg.description ?? '')) descEl.value = cfg.description ?? '';
}

/** 配置变了：刷新校验 + 防抖重出预览。 */
function onConfigChanged(delay = 320): void {
  refreshLengths();
  refreshValidation();
  schedulePreview(delay);
}

function numOrString(entry: CatalogEntry, key: string, raw: string): string | number {
  const opt = entry.options.find((o) => o.key === key);
  const hit = opt?.choices?.find((c) => String(c.value) === raw);
  return hit ? hit.value : raw;
}

inspector.addEventListener('input', (ev) => {
  const target = ev.target as HTMLInputElement | HTMLTextAreaElement | null;
  const cfg = state.config;
  const entry = currentEntry();
  if (!target || !cfg || !entry) return;
  switch (target.id) {
    case 'f-name':
      cfg.name = target.value;
      onConfigChanged(300);
      break;
    case 'f-tagline':
      cfg.tagline = target.value;
      onConfigChanged(300);
      break;
    case 'f-desc':
      cfg.description = target.value;
      onConfigChanged(300);
      break;
    case 'f-accent':
      cfg.accent = target.value;
      {
        const hex = inspector.querySelector<HTMLInputElement>('#f-accent-hex');
        if (hex) hex.value = target.value;
      }
      onConfigChanged(380);
      break;
    case 'f-accent-hex': {
      const v = target.value.trim().toLowerCase();
      if (/^#[0-9a-f]{6}$/.test(v)) {
        cfg.accent = v;
        const picker = inspector.querySelector<HTMLInputElement>('#f-accent');
        if (picker) picker.value = v;
        onConfigChanged(380);
      } else {
        refreshValidation();
      }
      break;
    }
    default:
      if (target instanceof HTMLInputElement && target.dataset.optToggle) {
        cfg.options[target.dataset.optToggle] = target.checked;
        onConfigChanged(300);
      } else if (target instanceof HTMLInputElement && target.dataset.optNumber) {
        const raw = target.value.trim();
        if (raw !== '') {
          const n = Number(raw);
          if (Number.isFinite(n)) {
            cfg.options[target.dataset.optNumber] = n;
            onConfigChanged(300);
          }
        }
      } else if (target instanceof HTMLInputElement && target.dataset.optText) {
        cfg.options[target.dataset.optText] = target.value;
        onConfigChanged(300);
      } else if (target instanceof HTMLInputElement && target.dataset.optRange) {
        const n = Number(target.value);
        if (Number.isFinite(n)) {
          cfg.options[target.dataset.optRange] = n;
          const out = inspector.querySelector<HTMLOutputElement>(`[data-opt-range-out="${CSS.escape(target.dataset.optRange)}"]`);
          if (out) {
            const opt = entry.options.find((o) => o.key === target.dataset.optRange);
            const unit = isEn() ? opt?.unitEn || opt?.unit || '' : opt?.unit || '';
            out.textContent = `${n}${unit ? ` ${unit}` : ''}`;
          }
          onConfigChanged(220);
        }
      } else if (target instanceof HTMLInputElement && (target.dataset.optColor || target.dataset.optDate || target.dataset.optTime)) {
        const key = target.dataset.optColor || target.dataset.optDate || target.dataset.optTime!;
        cfg.options[key] = target.value;
        if (target.dataset.optColor) {
          const code = target.parentElement?.querySelector('code');
          if (code) code.textContent = target.value;
        }
        onConfigChanged(300);
      } else if (target instanceof HTMLTextAreaElement && target.dataset.optArea) {
        cfg.options[target.dataset.optArea] = target.value;
        onConfigChanged(320);
      } else if (target instanceof HTMLTextAreaElement && target.dataset.optList) {
        cfg.options[target.dataset.optList] = target.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        onConfigChanged(320);
      }
  }
});

inspector.addEventListener('click', (ev) => {
  const target = ev.target as HTMLElement;
  const cfg = state.config;
  const entry = currentEntry();
  if (!cfg || !entry) return;
  const themeBtn = target.closest<HTMLButtonElement>('[data-theme-id]');
  if (themeBtn) {
    cfg.theme = themeBtn.dataset.themeId!;
    for (const b of inspector.querySelectorAll<HTMLElement>('[data-theme-id]')) b.classList.toggle('is-active', b === themeBtn);
    onConfigChanged(180);
    return;
  }
  const packBtn = target.closest<HTMLButtonElement>('[data-stylepack]');
  if (packBtn) {
    cfg.stylePack = packBtn.dataset.stylepack!;
    for (const b of inspector.querySelectorAll<HTMLElement>('[data-stylepack]')) b.classList.toggle('is-active', b === packBtn);
    onConfigChanged(260);
    return;
  }
  const tierBtn = target.closest<HTMLButtonElement>('[data-asset-mode]');
  if (tierBtn) {
    const next = tierBtn.dataset.assetMode as AssetMode2d;
    cfg.assetMode = next;
    for (const b of inspector.querySelectorAll<HTMLButtonElement>('[data-asset-mode]')) {
      const on = b === tierBtn;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    document.body.dataset.activeAssetMode = next;
    onConfigChanged(180);
    return;
  }
  const multiBtn = target.closest<HTMLButtonElement>('[data-opt-multi]');
  if (multiBtn) {
    const key = multiBtn.dataset.optMulti!;
    const value = multiBtn.dataset.optValue ?? '';
    const opt = entry.options.find((o) => o.key === key);
    const cur = Array.isArray(cfg.options[key]) ? [...(cfg.options[key] as string[])] : [];
    const next = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
    cfg.options[key] = next;
    for (const b of inspector.querySelectorAll<HTMLButtonElement>(`[data-opt-multi="${CSS.escape(key)}"]`)) {
      const on = next.includes(b.dataset.optValue ?? '');
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    // 至少保留一项，避免 select-multi 全空导致渲染端无法取默认
    if (next.length === 0 && opt) {
      const def = Array.isArray(opt.default) ? opt.default.map(String) : [];
      cfg.options[key] = def;
      for (const b of inspector.querySelectorAll<HTMLButtonElement>(`[data-opt-multi="${CSS.escape(key)}"]`)) {
        const on = def.includes(b.dataset.optValue ?? '');
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      }
      toast(t('至少保留一项', 'Keep at least one option'), 'error');
    }
    onConfigChanged(260);
    return;
  }
  const optBtn = target.closest<HTMLButtonElement>('[data-opt-key]');
  if (optBtn) {
    const key = optBtn.dataset.optKey!;
    cfg.options[key] = numOrString(entry, key, optBtn.dataset.optValue ?? '');
    for (const b of inspector.querySelectorAll<HTMLButtonElement>(`[data-opt-key="${CSS.escape(key)}"]`)) b.classList.toggle('is-active', b === optBtn);
    onConfigChanged(260);
    return;
  }
  const relayBtn = target.closest<HTMLButtonElement>('[data-relay-to]');
  if (relayBtn && entry.engine === 'web') {
    const toSlug = relayBtn.dataset.relayTo ?? '';
    const targetId = `web:${toSlug}`;
    const targetEntry = entryById.get(targetId);
    if (!targetEntry || targetEntry.engine !== 'web') {
      toast(t('接力目标不存在', 'Relay target not found'), 'error');
      return;
    }
    const targetAdapter = adapters[targetEntry.engine];
    const previewCfg = targetAdapter.getDefaultConfig(targetEntry);
    previewCfg.lang = isEn() ? 'en' : 'zh';
    const outcome = relayTo(entry.slug, toSlug, cfg, targetEntry, previewCfg, { en: isEn() });
    if (!outcome.ok || !outcome.payload) {
      toast(t('这次接力没有可用的设置', 'Nothing to relay from this configuration'), 'error');
      return;
    }
    selectEntry(targetId, { relay: outcome.payload });
    toast(t(`已接力到「${locTitle(targetEntry)}」：${outcome.written.join('、')}`, `Relayed to “${locTitle(targetEntry)}”: ${outcome.written.join(', ')}`));
    return;
  }
  const exportBtn = target.closest<HTMLButtonElement>('[data-export]');
  if (exportBtn && !exportBtn.disabled) {
    void runExport(exportBtn.dataset.export as ExportForm);
  }
});

// ---------------------------------------------------------------------------
// 导出
// ---------------------------------------------------------------------------
function tierLabel(tier: SizeTier): string {
  switch (tier) {
    case 'ok':
      return t('达标', 'Within budget');
    case 'warn':
      return t('超软目标（仍可导出）', 'Over soft target (export allowed)');
    case 'fail':
      return t('超出硬上限', 'Over hard limit');
    default:
      return t('无硬性上限', 'No hard limit');
  }
}

function downloadFile(filename: string, bytes: Uint8Array, mime: string): void {
  const blob = new Blob([bytes as unknown as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 15000);
}

function showExportStatus(result: ExportResult | null, error?: string): void {
  const box = inspector.querySelector<HTMLElement>('#export-status');
  if (!box) return;
  if (error) {
    box.hidden = false;
    box.className = 'export-status export-status--error';
    box.innerHTML = `<strong>${t('导出失败', 'Export failed')}</strong><span>${escapeHtml(error)}</span>`;
    return;
  }
  if (!result) {
    box.hidden = false;
    box.className = 'export-status';
    box.innerHTML = `<strong>${t('正在导出…', 'Exporting…')}</strong><span>${t('在本地浏览器内组装文件', 'Assembling files locally in your browser')}</span>`;
    return;
  }
  box.hidden = false;
  box.className = `export-status export-status--${result.tier}`;
  const names = result.files.map((f) => f.filename).join(isEn() ? ', ' : '、');
  box.innerHTML = /* html */ `<strong>${t('已导出', 'Exported')} ${escapeHtml(names)}</strong>
<span>${fmtBytes(result.totalBytes)} · ${t('档位：', 'Tier: ')}${escapeHtml(tierLabel(result.tier))}</span>
${result.budgetNote && (!isEn() || locNote(result.budgetNote)) ? `<small>${escapeHtml(isEn() ? locNote(result.budgetNote) : result.budgetNote)}</small>` : ''}
${(result.notes ?? []).map((n) => (isEn() ? locNote(n) : n)).filter(Boolean).map((n) => `<small>${escapeHtml(n)}</small>`).join('')}`;
}

async function runExport(form: ExportForm): Promise<void> {
  const entry = currentEntry();
  const cfg = state.config;
  if (!entry || !cfg || exporting) return;
  const adapter = adapters[entry.engine];
  if (!adapter.validateConfig(entry, cfg).ok) {
    toast(t('配置有误，先修正校验提示再导出', 'Fix the validation issues before exporting.'), 'error');
    return;
  }
  exporting = form;
  refreshValidation();
  const exportBtns = inspector.querySelectorAll<HTMLButtonElement>('[data-export]');
  exportBtns.forEach((b) => b.classList.toggle('is-busy', b.dataset.export === form));
  showExportStatus(null);
  const t0 = performance.now();
  document.body.dataset.exportState = 'running';
  try {
    // 导出前把 config 归一化一份快照，避免导出过程中输入框继续改到它
    const snapshot: EngineConfig = { ...cfg, options: { ...cfg.options } };
    const result = form === 'single' ? await adapter.exportSingle(entry, snapshot, source) : await adapter.exportZip(entry, snapshot, source, form);
    for (const f of result.files) downloadFile(f.filename, f.bytes, f.mime);
    const ms = Math.round(performance.now() - t0);
    showExportStatus(result);
    document.body.dataset.exportState = 'done';
    document.body.dataset.exportForm = form;
    document.body.dataset.exportBytes = String(result.totalBytes);
    document.body.dataset.exportTier = result.tier;
    document.body.dataset.exportFile = result.files[0]?.filename ?? '';
    const exportLabel = adapter.exportFormats(entry).find((f) => f.form === form)?.label ?? form;
    const fileNameList = result.files.map((f) => f.filename).join(isEn() ? ', ' : '、');
    pushEvent({
      kind: 'export',
      title: t(`导出${locText(exportLabel)} · ${locTitle(entry)}`, `Export ${translateText(exportLabel)} · ${locTitle(entry)}`),
      detail: `${fileNameList} · ${fmtBytes(result.totalBytes)} · ${tierLabel(result.tier)} · ${ms} ms`,
      status: result.tier === 'fail' ? 'fail' : result.tier === 'warn' ? 'warn' : 'ok',
    });
    playUiSound('ok');
    toast(t(`已导出 ${fileNameList}（${fmtBytes(result.totalBytes)}）`, `Exported ${fileNameList} (${fmtBytes(result.totalBytes)})`));
  } catch (err) {
    const message = errMsg(err);
    showExportStatus(null, message);
    document.body.dataset.exportState = 'error';
    playUiSound('error');
    pushEvent({ kind: 'error', title: t(`导出失败 · ${locTitle(entry)}`, `Export failed · ${locTitle(entry)}`), detail: message, status: 'fail' });
    toast(t(`导出失败：${message}`, `Export failed: ${message}`), 'error');
  } finally {
    exporting = null;
    exportBtns.forEach((b) => b.classList.remove('is-busy'));
    refreshValidation();
  }
}

// ---------------------------------------------------------------------------
// 底部：生成管线抽屉
// ---------------------------------------------------------------------------
function factsFor(entry: CatalogEntry): Array<[string, string]> {
  const em = entry.engineMeta ?? {};
  const eng = catalog.engines[entry.engine] ?? {};
  const en = isEn();
  const rows: Array<[string, string]> = [
    [t('引擎', 'Engine'), `${entry.engine.toUpperCase()} ${String(eng.version ?? '')} · ${String(eng.packageName ?? '')}`],
  ];
  if (entry.engine === '2d') {
    rows.push([t('内核', 'Kernel'), `${String(em.kernelFamily ?? '—')} · ${en ? locBadge(entry) : String(em.badge ?? '')}`]);
    rows.push([t('运行时', 'Runtime'), entry.runtime ?? '—']);
    rows.push([t('官方示例', 'Official example'), entry.example ?? '—']);
    rows.push([t('素材路线', 'Asset pipeline'), en ? 'Standalone Asset Forge library · 2D / 3D shared · CC BY 4.0 / CC0 1.0' : String(eng.assetPolicy ? engineAssetPolicies['2d'] || '程序化原创' : '—')]);
  } else if (entry.engine === '3d') {
    const form = en ? translateText(String(em.form ?? '')) : String(em.form ?? '');
    rows.push([t('内核', 'Kernel'), `${String(em.kernel ?? '—')} · ${String(em.cat ?? '')}${em.wave ? ` · ${String(em.wave)}` : ''}${form ? ` · ${form}` : ''}`]);
    rows.push([t('镜头 / 钩子', 'Camera / hook'), en ? String(em.camera ?? '—') : `${String(em.camera ?? '—')} · ${String(em.hook ?? '—')}`]);
    rows.push([t('调试钩子', 'Debug hook'), String(em.debugHook ?? '—')]);
    rows.push([t('导出产物', 'Artifacts'), `.studio-bundles/${entry.slug}（app.js + app.css + manifest） + apps/${entry.slug}/dist`]);
  } else if (entry.engine === 'web') {
    const capLabels = (entry.capabilities ?? []).map((c) => {
      const lab = CAPABILITY_LABELS[c];
      return lab ? (en ? lab.labelEn : lab.label) : c;
    });
    rows.push([t('应用分类', 'App family'), locCategory(entry)]);
    rows.push([t('能力', 'Capabilities'), capLabels.join(en ? ' · ' : ' · ') || '—']);
    rows.push([t('导出产物', 'Artifacts'), t('单文件 HTML · PWA 安装套件 ZIP · 静态站点包 ZIP', 'Single-file HTML · PWA install kit ZIP · static site bundle ZIP')]);
    rows.push([t('运行时', 'Runtime'), t('纯前端程序化生成，无远程请求', 'Pure front-end procedural runtime, no remote requests')]);
    rows.push([t('素材路线', 'Asset pipeline'), en ? 'Procedural originals (CC0-1.0) generated in the browser · no external assets' : '浏览器内程序化原创（CC0-1.0）· 不使用外部素材']);
  } else {
    // 后续扩展产线：通用兜底，仅展示目录里已有的元数据，不假设引擎内部结构
    const extra = Object.entries(em).filter(([, v]) => typeof v === 'string' || typeof v === 'number').slice(0, 4);
    for (const [k, v] of extra) rows.push([k, String(v)]);
    rows.push([t('素材路线', 'Asset pipeline'), en ? 'See Asset Forge' : engineAssetPolicies[entry.engine] || '—']);
  }
  rows.push([t('许可', 'License'), en ? 'Code MIT · assets CC BY 4.0 / CC0 1.0' : entry.license ? `代码 ${entry.license.code} · ${entry.license.assets}` : '代码 MIT · 程序化原创']);
  const spec = currentSpec();
  rows.push(
    spec
      ? [
          t('制作档案', 'Production record'),
          t(
            `节点 ${spec.stats.nodes}（verified ${spec.stats.verified} / unverified ${spec.stats.unverified} / missing ${spec.stats.missing}）· 门禁 ${spec.stats.gatesPassed}/${spec.stats.gates} 通过 · 素材 ${spec.stats.assets} 件 · 未验证声明 ${spec.unverified.length} 条`,
            `Nodes ${spec.stats.nodes} (verified ${spec.stats.verified} / unverified ${spec.stats.unverified} / missing ${spec.stats.missing}) · Gates passed ${spec.stats.gatesPassed}/${spec.stats.gates} · Assets ${spec.stats.assets} · Unverified statements ${spec.unverified.length}`,
          ),
        ]
      : [t('制作档案', 'Production record'), t('读取中…', 'Loading…')],
  );
  return rows;
}

function gateNameFor(g: GameSpecGate): string {
  if (!isEn()) return g.name;
  if (g.nameEn) return g.nameEn;
  const byKind: Record<string, string> = {
    unit: 'Unit tests',
    audit: 'Catalog sync',
    example: 'Example file',
    probe: 'Automated checks',
    budget: 'Size budget',
  };
  return byKind[g.kind] ?? `Gate · ${g.id}`;
}

function gateDetailFor(g: GameSpecGate): string {
  if (!isEn()) return g.detail;
  if (g.detailEn) return g.detailEn;
  const translated = locNote(g.detail);
  if (translated) return translated;
  return g.status === 'pass' ? 'Passed — archived details in the full record' : g.status === 'fail' ? 'Failed — archived details in the full record' : 'Not replayed — archived details in the full record';
}

function gateMiniHtml(g: GameSpecGate): string {
  const tone = g.status === 'pass' ? 'ok' : g.status === 'fail' ? 'bad' : 'gap';
  return `<li class="gate-mini__item gate-mini__item--${tone}" data-gate-id="${escapeHtml(g.id)}"><i></i><b>${escapeHtml(gateNameFor(g))}</b><span>${escapeHtml(gateDetailFor(g))}</span></li>`;
}

function renderPipeline(): void {
  const entry = currentEntry();
  const spec = currentSpec();
  const hint = $<HTMLSpanElement>('#drawer-hint');
  hint.textContent = t(
    `本次会话 ${events.length} 条 · ${entry ? locTitle(entry) : '未选择模板'} · ${
      spec ? `GameSpec 节点 ${spec.stats.nodes} · 门禁 ${spec.stats.gatesPassed}/${spec.stats.gates} · 未验证 ${spec.unverified.length} 条` : '制作档案读取中…'
    }`,
    `${events.length} events this session · ${entry ? locTitle(entry) : 'No template selected'} · ${
      spec ? `GameSpec nodes ${spec.stats.nodes} · gates ${spec.stats.gatesPassed}/${spec.stats.gates} · unverified ${spec.unverified.length}` : 'Loading production record…'
    }`,
  );
  if (drawerBody.hidden) return;
  const eventsHtml =
    events.length === 0
      ? `<li class="ev ev--empty">${t('还没有事件：选模板、改配置、导出都会记录在这里。', 'No events yet — selecting templates, changing options and exporting will be logged here.')}</li>`
      : events
          .map((ev) => {
            const detail = isEn() ? locNote(ev.detail) : ev.detail;
            return `<li class="ev ev--${ev.status}"><span class="ev-time">${fmtTime(ev.at)}</span><span class="ev-dot"></span><span class="ev-body"><strong>${escapeHtml(ev.title)}</strong>${detail ? `<small>${escapeHtml(detail)}</small>` : ''}</span></li>`;
          })
          .join('');
  const factsHtml = entry
    ? factsFor(entry)
        .map(([k, v]) => `<div class="fact"><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`)
        .join('')
    : `<div class="fact"><dt>${t('提示', 'Tip')}</dt><dd>${t('选择模板后显示该模板的目录事实（内核 / 运行时 / 许可 / 产物路径）与制作档案摘要。', 'Select a template to see its catalog facts (kernel / runtime / license / output paths) and production-record summary.')}</dd></div>`;
  const specHtml = !entry
    ? ''
    : spec
      ? /* html */ `<div class="drawer-spec" id="drawer-spec" data-testid="drawer-spec">
    <h4>制作档案 <small>GameSpec · ${escapeHtml(spec.id)}@${escapeHtml(spec.version)}</small></h4>
    <div class="spec-stats spec-stats--compact">
      <span class="spec-stat spec-stat--ok"><b>${spec.stats.verified}</b>${t('已验证', 'verified')}</span>
      <span class="spec-stat spec-stat--gap"><b>${spec.stats.unverified + spec.stats.missing}</b>${t('未验证 / 缺失', 'unverified / missing')}</span>
      <span class="spec-stat"><b>${spec.stats.gatesPassed}/${spec.stats.gates}</b>${t('门禁通过', 'gates passed')}</span>
      <span class="spec-stat"><b>${spec.stats.assets}</b>${t('素材', 'assets')}</span>
    </div>
    <ul class="gate-mini">${spec.gates.map(gateMiniHtml).join('')}</ul>
    <div class="spec-actions">
      <button type="button" class="ghost-btn open-gamespec">${t('查看完整制作档案', 'Open full production record')}</button>
      ${spec.engine === '3d' || spec.stats.assets > 0 ? `<button type="button" class="ghost-btn" data-open-assets-app="${escapeHtml(spec.slug)}">${t(`在素材工坊查看 ${spec.stats.assets} 件素材`, `View ${spec.stats.assets} assets in Asset Forge`)}</button>` : ''}
    </div>
  </div>`
      : /* html */ `<div class="drawer-spec" id="drawer-spec" data-testid="drawer-spec"><h4>制作档案 <small>GameSpec</small></h4><p class="spec-hint">${t('正在读取制作档案…', 'Loading production record…')}</p></div>`;
  drawerBody.innerHTML = /* html */ `
<div class="drawer-cols">
  <div class="drawer-col">
    <h4>本次会话事件</h4>
    <ol class="events" id="pipeline-events">${eventsHtml}</ol>
  </div>
  <div class="drawer-col">
    <h4>模板事实 <small>来自 catalog/catalog.json 与预生成的 GameSpec</small></h4>
    <dl class="facts">${factsHtml}</dl>
    ${specHtml}
  </div>
</div>`;
}

drawerToggle.addEventListener('click', () => {
  const open = drawerBody.hidden;
  drawerBody.hidden = !open;
  drawer.classList.toggle('is-open', open);
  drawerToggle.setAttribute('aria-expanded', String(open));
  $<HTMLSpanElement>('.drawer-caret').textContent = open ? '▾' : '▴';
  renderPipeline();
});

// ---------------------------------------------------------------------------
// 制作档案（GameSpec）：异步读取 + 抽屉摘要 + 弹窗全览
// ---------------------------------------------------------------------------
const specCache = new Map<string, GameSpec | null>();
let pipelineSeq = 0;

const SPEC_STAGE_ORDER = ['brief', 'spec', 'kernel', 'model', 'texture', 'audio', 'video', 'assembly', 'adapt', 'export', 'gate', 'doc'];
const SPEC_STAGE_LABEL: Record<string, string> = {
  brief: '设定',
  spec: '规格',
  kernel: '内核',
  model: '建模',
  texture: '贴图 / 图像',
  audio: '音频',
  video: '视频',
  assembly: '组装',
  adapt: '适配',
  export: '导出',
  gate: '门禁',
  doc: '文档',
};
const SPEC_STATUS_LABEL: Record<string, string> = { verified: '已验证', unverified: '未验证', missing: '缺失' };
const GATE_STATUS_LABEL: Record<string, string> = { pass: '通过', fail: '失败', unknown: '未回放', missing: '缺失' };
const GATE_KIND_LABEL: Record<string, string> = { unit: '单测', probe: '探测', budget: '预算', e2e: '端到端', audit: '审计', example: '示例', manual: '人工' };

const SPEC_STATUS_LABEL_EN: Record<string, string> = { verified: 'Verified', unverified: 'Unverified', missing: 'Missing' };
const GATE_STATUS_LABEL_EN: Record<string, string> = { pass: 'Passed', fail: 'Failed', unknown: 'Not replayed', missing: 'Missing' };
const GATE_KIND_LABEL_EN: Record<string, string> = { unit: 'Unit test', probe: 'Probe', budget: 'Budget', e2e: 'End-to-end', audit: 'Audit', example: 'Example', manual: 'Manual' };
const SPEC_STAGE_LABEL_EN: Record<string, string> = {
  brief: 'Brief',
  spec: 'Spec',
  kernel: 'Kernel',
  model: 'Modeling',
  texture: 'Texture / image',
  audio: 'Audio',
  video: 'Video',
  assembly: 'Assembly',
  adapt: 'Adapt',
  export: 'Export',
  gate: 'Gate',
  doc: 'Docs',
};

/** 英文界面里的中文文档名用英文文献引用显示（仓库真实路径保持中文原名，不改文件）。 */
const EN_DOC_REFERENCES: Record<string, string> = {
  'docs/03-2D全面AI化方案.md': 'docs/03 · 2D AI overhaul plan',
  'engines/3d/docs/20-1.2.0-视频与素材库计划.md': 'engines/3d/docs/20 · v1.2.0 video & asset library plan',
};
function displayPath(p: string): string {
  return isEn() ? EN_DOC_REFERENCES[p] ?? p : p;
}

async function loadPipeline(entry: CatalogEntry): Promise<void> {
  const seq = ++pipelineSeq;
  document.body.dataset.specState = 'loading';
  document.body.dataset.specNodes = '';
  document.body.dataset.specGatesPassed = '';
  let spec = specCache.get(entry.id) ?? null;
  if (!specCache.has(entry.id)) {
    spec = await adapters[entry.engine].getPipeline(entry, source);
    specCache.set(entry.id, spec);
  }
  if (seq !== pipelineSeq || state.selectedId !== entry.id) return;
  state.pipeline = spec;
  document.body.dataset.specState = spec ? 'ready' : 'error';
  document.body.dataset.specNodes = String(spec?.nodes.length ?? 0);
  document.body.dataset.specGatesPassed = String(spec?.stats.gatesPassed ?? 0);
  refreshSpecBlock();
  renderPipeline();
  if (!specModal.hidden) renderSpecModal();
}

function gateRowHtml(g: GameSpecGate): string {
  const pill = g.status === 'pass' ? 'ok' : g.status === 'fail' ? 'bad' : 'gap';
  return `<tr class="spec-gate spec-gate--${g.status}" data-gate-id="${escapeHtml(g.id)}" data-gate-status="${g.status}">
  <td><b>${escapeHtml(gateNameFor(g))}</b><code>${escapeHtml(g.id)}</code></td>
  <td>${escapeHtml((isEn() ? GATE_KIND_LABEL_EN : GATE_KIND_LABEL)[g.kind] ?? g.kind)}</td>
  <td><span class="status-pill status-pill--${pill}">${escapeHtml((isEn() ? GATE_STATUS_LABEL_EN : GATE_STATUS_LABEL)[g.status] ?? g.status)}</span></td>
  <td class="spec-gate-detail">${escapeHtml(gateDetailFor(g))}</td>
  <td><code class="spec-ev">${escapeHtml(displayPath(g.evidence))}</code>${g.date ? `<small>${escapeHtml(g.date)}</small>` : ''}</td>
</tr>`;
}

function nodeCardHtml(n: GameSpecNode): string {
  const en = isEn();
  const meta: string[] = [];
  const toolText = en ? n.toolEn ?? n.tool : n.tool;
  if (toolText) meta.push(t(`工具 ${toolText}`, `Tool ${toolText}`));
  if (n.model) meta.push(t(`模型 ${n.model}`, `Model ${n.model}`));
  if (n.seed !== null && n.seed !== undefined) meta.push(`seed ${n.seed}`);
  if (n.durationMs !== null) meta.push(t(`耗时 ${n.durationMs.toLocaleString('en-US')} ms`, `Duration ${n.durationMs.toLocaleString('en-US')} ms`));
  const licText = en ? n.licenseEn ?? (n.license && !/[\u3400-\u9fff]/.test(n.license) ? n.license : null) : n.license;
  if (licText) meta.push(t(`许可 ${licText}`, `License ${licText}`));
  const promptChars = n.prompt ? Array.from(n.prompt).length : 0;
  const promptText = en
    ? n.promptEn ?? (n.prompt ? `The verbatim generation prompt is archived in Chinese in the canonical production record (${promptChars} characters); no paraphrased translation is shown.` : null)
    : n.prompt;
  const prompt = promptText ? `<details class="spec-details spec-prompt"><summary>${t(`提示词 / 描述（${Array.from(promptText).length} 字）`, `Prompt / description (${Array.from(promptText).length} chars)`)}</summary><pre>${escapeHtml(promptText)}</pre></details>` : '';
  const outputs = n.outputs.length
    ? `<details class="spec-details"><summary>${t(`产物 ${n.outputs.length} 件`, `Outputs (${n.outputs.length})`)}</summary><ul class="spec-outs">${n.outputs
        .map((o) => {
          const outNote = en ? o.noteEn ?? (o.note && !/[\u3400-\u9fff]/.test(o.note) ? o.note : null) : o.note;
          return `<li><code>${escapeHtml(displayPath(o.path))}</code><small>${fmtBytes(o.bytes)}${o.sha256 ? ` · sha256 ${o.sha256.slice(0, 12)}…` : ''}${outNote ? ` · ${escapeHtml(outNote)}` : ''}</small></li>`;
        })
        .join('')}</ul></details>`
    : '';
  const evidence = n.evidence.length ? `<div class="spec-node-ev">${t('证据：', 'Evidence: ')}${n.evidence.map((e) => `<code>${escapeHtml(displayPath(e))}</code>`).join(' ')}</div>` : '';
  const nodeTitle = en && n.titleEn ? n.titleEn : n.title;
  const nodeNote = en ? n.noteEn ?? n.note : n.note;
  return `<article class="spec-node spec-node--${n.status}" data-node-id="${escapeHtml(n.id)}" data-stage="${n.stage}" data-status="${n.status}">
  <header class="spec-node-head"><span class="spec-node-title">${escapeHtml(nodeTitle)}</span><span class="status-pill status-pill--${n.status === 'verified' ? 'ok' : 'gap'}">${escapeHtml((en ? SPEC_STATUS_LABEL_EN : SPEC_STATUS_LABEL)[n.status] ?? n.status)}</span></header>
  <div class="spec-node-meta">${meta.map((m) => `<span>${escapeHtml(m)}</span>`).join('')}</div>
  ${nodeNote ? `<p class="spec-node-note">${escapeHtml(nodeNote)}</p>` : ''}
  ${prompt}${outputs}${evidence}
</article>`;
}

function renderSpecModal(): void {
  const spec = currentSpec();
  if (!spec) {
    closeSpecModal();
    return;
  }
  const stats = spec.stats;
  const en = isEn();
  const entry = currentEntry();
  const specTitle = en ? spec.titleEn || locTitle(entry ?? entries[0]!) : spec.title;
  const specSummary = en && entry?.id === spec.id ? locSummary(entry) : spec.summary;
  const locale = en ? 'en-US' : 'zh-CN';
  specHead.innerHTML = /* html */ `
<div class="spec-head-main">
  <div>
    <h2>${t('制作档案', 'Production Record')} · ${escapeHtml(specTitle)} <span class="engine-pill engine-pill--${spec.engine}">${spec.engine.toUpperCase()}</span></h2>
    <code class="insp-id">${escapeHtml(spec.id)} · v${escapeHtml(spec.version)} · ${t('引擎', 'Engine')} ${escapeHtml(spec.engineVersion)} · ${t(`${escapeHtml(new Date(spec.generatedAt).toLocaleString(locale, { hour12: false }))} 生成`, `Generated ${escapeHtml(new Date(spec.generatedAt).toLocaleString(locale, { hour12: false }))}`)}</code>
  </div>
  <div class="spec-stats" data-testid="spec-modal-stats">
    <span class="spec-stat spec-stat--ok"><b>${stats.verified}</b>${t('已验证节点', 'verified nodes')}</span>
    <span class="spec-stat spec-stat--gap"><b>${stats.unverified}</b>${t('未验证节点', 'unverified nodes')}</span>
    <span class="spec-stat spec-stat--gap"><b>${stats.missing}</b>${t('缺失节点', 'missing nodes')}</span>
    <span class="spec-stat"><b>${stats.gatesPassed}/${stats.gates}</b>${t('门禁通过', 'gates passed')}${stats.gatesFailed ? t(` · 失败 ${stats.gatesFailed}`, ` · failed ${stats.gatesFailed}`) : ''}</span>
    <span class="spec-stat"><b>${stats.assets}</b>${t('素材', 'assets')}${stats.assets ? ` · ${fmtBytes(stats.assetsBytes)}` : ''}</span>
  </div>
  <button type="button" class="ghost-btn" id="spec-close">${t('✕ 关闭', '✕ Close')}</button>
</div>`;
  const byStage = SPEC_STAGE_ORDER.map((stage) => ({ stage, nodes: spec.nodes.filter((n) => n.stage === stage) })).filter((g) => g.nodes.length);
  const modelsHtml = spec.licenseSummary.models.length
    ? `<div class="spec-models"><h4>${t('上游模型（零附加条件准入）', 'Upstream models (zero-conditions admission)')}</h4><ul>${spec.licenseSummary.models
        .map(
          (m) =>
            `<li><b>${escapeHtml(m.name)}</b> <code>${escapeHtml(m.token)}</code> · ${escapeHtml(m.license)} · <span class="status-pill status-pill--${m.decision === 'approved' ? 'ok' : 'gap'}">${m.decision === 'approved' ? t('已批准', 'Approved') : escapeHtml(m.decision)}</span>${m.commercialUse ? ` · ${t('商用', 'Commercial')} ${escapeHtml(m.commercialUse)}` : ''}${m.outputTerms ? ` · ${t('输出', 'Output')} ${escapeHtml(m.outputTerms)}` : ''}</li>`,
        )
        .join('')}</ul></div>`
    : '';
  const licenseAssets = en
    ? spec.licenseSummary.assetsEn ?? LICENSE_EN[spec.engine]?.assets ?? spec.licenseSummary.assets
    : spec.licenseSummary.assets;
  const outbound = en
    ? spec.licenseSummary.outboundEn ?? 'Code MIT; assets CC BY 4.0 or CC0 1.0 as marked per asset in Asset Forge. Keep bundled attribution and license files with any redistribution.'
    : spec.licenseSummary.outbound;
  const unverifiedList = en && spec.unverifiedEn?.length ? spec.unverifiedEn : spec.unverified;
  specBody.innerHTML = /* html */ `
${en && !spec.localizedEn ? `<p class="spec-lang-note">This page shows the production record of this template. Section labels and summary are in English; archived gate findings, node notes, source notes and unverified statements are kept in their original language.</p>` : ''}
<section class="spec-section">
  <h3>${t('摘要与许可', 'Summary & license')}</h3>
  <p class="spec-summary">${escapeHtml(specSummary)}</p>
  <dl class="facts spec-license-facts">
    <div class="fact"><dt>${t('代码许可', 'Code license')}</dt><dd>${escapeHtml(spec.licenseSummary.code)}</dd></div>
    <div class="fact"><dt>${t('素材许可', 'Asset license')}</dt><dd>${escapeHtml(licenseAssets)}</dd></div>
    <div class="fact"><dt>${t('对外口径', 'Public-use terms')}</dt><dd>${escapeHtml(outbound)}</dd></div>
  </dl>
  ${modelsHtml}
</section>
<section class="spec-section spec-unverified">
  <h3>${t('未验证边界 / 如实声明', 'Unverified boundaries / disclosures')} <small>${t(`${spec.unverified.length} 条`, `${spec.unverified.length} items`)}</small></h3>
  <ul>${unverifiedList.map((u) => `<li>${escapeHtml(u)}</li>`).join('')}</ul>
</section>
<section class="spec-section">
  <h3>${t('门禁（gates）', 'Gates')} <small>${t(`${spec.gates.length} 项 · 通过 ${stats.gatesPassed} · 失败 ${stats.gatesFailed} · 未回放 ${spec.gates.filter((g) => g.status === 'unknown').length}`, `${spec.gates.length} gates · ${stats.gatesPassed} passed · ${stats.gatesFailed} failed · ${spec.gates.filter((g) => g.status === 'unknown').length} not replayed`)}</small></h3>
  <div class="spec-table-wrap"><table class="spec-table">
    <thead><tr><th>${t('门禁', 'Gate')}</th><th>${t('类型', 'Type')}</th><th>${t('状态', 'Status')}</th><th>${t('结果说明', 'Findings')}</th><th>${t('证据 / 日期', 'Evidence / date')}</th></tr></thead>
    <tbody>${spec.gates.map(gateRowHtml).join('')}</tbody>
  </table></div>
</section>
<section class="spec-section">
  <h3>${t('制作节点（nodes）', 'Production nodes')} <small>${t(`${spec.nodes.length} 个 · 按阶段排序`, `${spec.nodes.length} nodes · ordered by stage`)}</small></h3>
  ${byStage.map((g) => `<div class="spec-stage"><h4>${escapeHtml((en ? SPEC_STAGE_LABEL_EN : SPEC_STAGE_LABEL)[g.stage] ?? g.stage)} <small>${escapeHtml(g.stage)} · ${t(`${g.nodes.length} 个`, `${g.nodes.length} nodes`)}</small></h4><div class="spec-stage-grid">${g.nodes.map(nodeCardHtml).join('')}</div></div>`).join('')}
</section>
<section class="spec-section">
  <h3>${t('数据来源', 'Data sources')} <small>${t(`${spec.sources.length} 个事实源`, `${spec.sources.length} sources`)}</small></h3>
  <ul class="spec-sources">${spec.sources.map((s) => `<li><span class="spec-src-role">${escapeHtml(s.role)}</span><code>${escapeHtml(displayPath(s.path))}</code>${(en && s.noteEn) || s.note ? `<small>${escapeHtml(en ? s.noteEn ?? (/[\u3400-\u9fff]/.test(s.note ?? '') ? '' : s.note ?? '') : s.note ?? '')}</small>` : ''}</li>`).join('')}</ul>
</section>`;
}

function openSpecModal(): void {
  const spec = currentSpec();
  if (!spec) {
    toast('制作档案读取中，请稍候再试');
    return;
  }
  specModal.hidden = false;
  document.body.dataset.specModal = 'open';
  renderSpecModal();
  specBody.scrollTop = 0;
  specModal.querySelector<HTMLButtonElement>('#spec-close')?.focus();
}

function closeSpecModal(): void {
  if (specModal.hidden) return;
  specModal.hidden = true;
  document.body.dataset.specModal = 'closed';
}

specModal.addEventListener('click', (ev) => {
  const t = ev.target as HTMLElement;
  if (t.id === 'spec-close' || t === specModal) closeSpecModal();
});
window.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    if (capPanelOpen) closeCapPanel(false);
    else if (!legalModal.hidden) closeLegalModal();
    else if (!specModal.hidden) closeSpecModal();
    return;
  }
  // 能力筛选面板：Tab 焦点圈定在面板内（输入 → 清空/取消/应用 → 回到第一个）
  if (capPanelOpen && ev.key === 'Tab') {
    const focusables = Array.from(capPanel.querySelectorAll<HTMLElement>('input, button:not([disabled])')).filter(
      (el) => !el.hidden && el.offsetParent !== null,
    );
    if (focusables.length) {
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement as HTMLElement | null;
      if (ev.shiftKey && (active === first || !capPanel.contains(active))) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && (active === last || !capPanel.contains(active))) {
        ev.preventDefault();
        first.focus();
      }
    }
    return;
  }
  // 一级标签：左右方向键切换并移动焦点（role=tab 标准交互）
  const kindBtn = (ev.target as HTMLElement | null)?.closest?.<HTMLButtonElement>('.kind-tab');
  if (kindBtn && (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft')) {
    ev.preventDefault();
    const next: KindFilter = kindBtn.dataset.kind === 'games' ? 'apps' : 'games';
    pendingKindFocus = next;
    window.clearTimeout(pendingKindFocusTimer);
    window.setTimeout(() => {
      pendingKindFocus = null;
    }, 1500);
    setKind(next);
    app.querySelector<HTMLButtonElement>(`.kind-tab[data-kind="${next}"]`)?.focus();
  }
});

/** 芯片行横向溢出时：鼠标滚轮转为横向滚动（仅确实溢出才拦截，避免影响页面纵向滚动）。 */
for (const row of [primaryFilter, categoryBar, capSelected]) {
  row.addEventListener(
    'wheel',
    (ev) => {
      if (row.scrollWidth <= row.clientWidth) return;
      if (Math.abs(ev.deltaY) <= Math.abs(ev.deltaX)) return;
      row.scrollLeft += ev.deltaY;
      ev.preventDefault();
    },
    { passive: false },
  );
}

// ---------------------------------------------------------------------------
// 选择模板 / 应用（选中与筛选解耦：筛选不改选中；卡片点击 / 跨标签跳转才换选中）
// ---------------------------------------------------------------------------
function syncFavToggle(): void {
  favToggle.classList.toggle('is-active', state.favOnly);
  favToggle.setAttribute('aria-pressed', String(state.favOnly));
  favToggle.textContent = state.favOnly ? t('★ 只看收藏', '★ Favorites only') : t('☆ 只看收藏', '☆ Favorites only');
}

/** 顶部一级标签切换：重置该标签下的筛选，恢复该标签上次选中（否则默认选中）。 */
function setKind(kind: KindFilter): void {
  if (state.kindFilter === kind) return;
  if (kind === 'apps' && kindCounts.apps === 0) return;
  state.kindFilter = kind;
  if (kind === 'games') {
    state.familyFilter = 'all';
    state.capabilities = [];
    state.scene = 'all';
    state.runtimeFilter = 'all';
    state.categoryId = reconcileCategory(entries, 'all', state.categoryByRuntime.all);
    state.categoryByRuntime.all = state.categoryId;
  } else {
    state.runtimeFilter = 'all';
    state.categoryId = null;
    state.familyFilter = 'all';
    state.capabilities = [];
    state.scene = 'all';
  }
  syncFavToggle();
  const remembered = state.selectedByKind[kind];
  const pool = entriesForTab(entries, kind);
  const nextId = remembered && pool.some((e) => e.id === remembered) ? remembered : defaultSelectedForKind(entries, kind);
  if (nextId) selectEntry(nextId);
  else renderLibrary();
}

/** 卡片点击 / 跨标签跳转 / 素材工坊回跳 / #t= 兼容：必要时切换标签并松开遮挡筛选，确保目标可见且被选中。 */
function goToEntry(id: string, opts: { silent?: boolean; reason?: string } = {}): void {
  const entry = entryById.get(id);
  if (!entry) return;
  const kind = entryKind(entry);
  if (state.kindFilter !== kind) {
    state.kindFilter = kind;
    if (kind === 'games') {
      state.familyFilter = 'all';
      state.capabilities = [];
      state.scene = 'all';
      state.runtimeFilter = 'all';
      state.categoryId = reconcileCategory(entries, 'all', state.categoryByRuntime.all);
      state.categoryByRuntime.all = state.categoryId;
    } else {
      state.runtimeFilter = 'all';
      state.categoryId = null;
      state.familyFilter = 'all';
      state.capabilities = [];
      state.scene = 'all';
    }
    state.query = '';
    searchInput.value = '';
  }
  const visible = (): boolean => filteredEntries().some((e) => e.id === id);
  if (!visible() && state.favOnly && !state.favorites.has(id)) {
    state.favOnly = false;
    syncFavToggle();
  }
  if (!visible() && kind === 'games') {
    if (state.runtimeFilter !== 'all' && entry.engine !== state.runtimeFilter) state.runtimeFilter = 'all';
    if (state.categoryId && (entry.category?.id ?? '') !== state.categoryId) state.categoryId = null;
    state.categoryByRuntime[state.runtimeFilter] = state.categoryId;
  }
  if (!visible() && kind === 'apps') {
    if (state.familyFilter !== 'all' && entryFamily(entry) !== state.familyFilter) state.familyFilter = 'all';
    if (state.scene && state.scene !== 'all') state.scene = 'all';
    const caps = new Set(entry.capabilities ?? []);
    if (state.capabilities.length && !state.capabilities.every((c) => caps.has(c))) state.capabilities = [];
  }
  if (!visible() && state.query) {
    state.query = '';
    searchInput.value = '';
  }
  if (id === state.selectedId) {
    // 仅放宽了筛选：保持预览不重载，只刷新列表与 URL / 持久化
    afterFilterChange();
    return;
  }
  selectEntry(id, { silent: opts.silent });
}

function selectEntry(id: string, opts: { silent?: boolean; relay?: RelayPayload } = {}): void {
  const entry = entryById.get(id);
  if (!entry) return;
  const adapter = adapters[entry.engine];
  state.selectedId = id;
  state.selectedByKind[entryKind(entry)] = id;
  state.config = adapter.getDefaultConfig(entry);
  if (state.config) state.config.lang = isEn() ? 'en' : 'zh';
  if (isEn() && state.config) {
    if (entry.engine === '2d') {
      state.config.name = entry.titleEn || entry.title;
      state.config.tagline = entry.taglineEn || entry.tagline;
      state.config.description = entry.summaryEn || state.config.description;
    } else if (entry.engine === '3d') {
      state.config.name = String(entry.engineMeta?.sheetNameEn || entry.titleEn || entry.title);
      if (/[\u3400-\u9fff]/.test(state.config.tagline)) state.config.tagline = 'Neon Dusk · High-Speed Chase';
    } else if (entry.engine === 'web') {
      state.config.name = entry.titleEn || entry.title;
      state.config.tagline = entry.taglineEn || entry.tagline;
      state.config.description = entry.summaryEn || state.config.description;
      // 英文默认内容（文本 / 列表选项）：仅替换仍等于中文默认值且仍使用中文默认的实例值
      for (const opt of entry.options ?? []) {
        if (opt.defaultEn !== undefined && JSON.stringify(state.config.options[opt.key]) === JSON.stringify(opt.default)) {
          state.config.options[opt.key] = JSON.parse(JSON.stringify(opt.defaultEn)) as typeof opt.default;
        }
      }
    }
  }
  // 应用接力（App Relay）：只接受已校验的载荷；不适用时静默保留目标默认配置
  if (opts.relay && entry.engine === 'web' && state.config) applyRelay(entry, state.config, opts.relay, isEn());
  if (entry.engine === '2d') document.body.dataset.activeAssetMode = state.config.assetMode ?? 'standard';
  else delete document.body.dataset.activeAssetMode;
  state.pipeline = null;
  if (!specModal.hidden) closeSpecModal();
  state.recent = [id, ...state.recent.filter((x) => x !== id)].slice(0, 8);
  savePersisted();
  renderLibrary();
  scrollActiveIntoView();
  renderStageHead();
  renderInspector();
  stageEmpty.hidden = true;
  renderDeviceToggle();
  frame.title = entry.engine === 'web' ? t('应用实时预览', 'Live app preview') : t('游戏实时预览', 'Live game preview');
  syncWorkbenchUrl();
  void refreshPreview();
  void loadPipeline(entry);
  pushEvent({
    kind: 'select',
    title: t(`选择模板 · ${locTitle(entry)}`, `Select template · ${locTitle(entry)}`),
    detail: `${entry.id} · ${locText(adapter.label)} · ${t('默认配置已载入', 'default configuration loaded')}`,
    status: 'ok',
  });
  document.body.dataset.selectedId = id;
  document.body.dataset.selectedKind = entryKind(entry);
}

// ---------------------------------------------------------------------------
// 素材工坊（Asset Forge）：1,455 件独立素材 · 筛选 / 搜索 / 预览 / 署名 / 下载
// ---------------------------------------------------------------------------
const AF_PAGE = 36;
const AF_ORIGIN_LABEL: Record<string, string> = { ai: 'AI 生成', blender: 'Blender 原创建模', procedural: '程序化原创' };
const AF_KIND_FILTER_EN: Record<string, string> = { image: 'Images', model: '3D models', audio: 'Music & SFX', video: 'Cutscene videos' };
const AF_KIND_EN: Record<string, string> = { image: 'Image', model: '3D model', audio: 'Audio', video: 'Video' };
const AF_TYPE_EN: Record<string, string> = { texture: 'Texture', icon: 'Icon', splash: 'Splash', model: '3D model', sfx: 'SFX', bgm: 'Background music', video: 'Cutscene video', keyart: '2D key art' };
const AF_TYPE_PLURAL_EN: Record<string, string> = { texture: 'Textures', icon: 'Icons', splash: 'Splash screens', model: '3D models', sfx: 'SFX', bgm: 'Background music', video: 'Cutscene videos', keyart: '2D key art' };
const AF_ORIGIN_EN: Record<string, string> = {
  '程序化原创合成': 'Procedural original synthesis',
  'AI 生成 · ACE-Step 1.5 XL Turbo': 'AI generated · ACE-Step 1.5 XL Turbo',
  'AI 生成 · Wan2.2 I2V-A14B': 'AI generated · Wan2.2 I2V-A14B',
  'AI 生成 · Z-Image-Turbo': 'AI generated · Z-Image-Turbo',
  'Blender 原创建模': 'Original Blender modeling',
};
const AF_SLOT_TITLE_EN: Record<string, string> = { intro: 'Intro video', 'intro-master': 'Intro master (1280×592)', outro: 'Outro video', transition: 'Opening transition' };

function afAppTitle(slug: string, fallback: string): string {
  if (!isEn()) return fallback;
  const entry = entryBySlug.get(slug) ?? entryById.get(slug);
  if (entry) return locTitle(entry);
  const app = afState.catalog?.apps[slug];
  return app ? locText(app.title) : fallback;
}
function afAssetTitle(a: AssetRecord): string {
  if (!isEn()) return a.title;
  if (a.type === 'video') return `${afAppTitle(a.app, a.appTitle)} · ${AF_SLOT_TITLE_EN[a.sourceId] ?? 'Cutscene video'}`;
  return a.title;
}
function afKindLabel(a: AssetRecord): string {
  return isEn() ? AF_KIND_EN[a.kind] ?? a.kind : a.kindLabel;
}
function afTypeLabel(a: AssetRecord): string {
  return isEn() ? AF_TYPE_EN[a.type] ?? a.type : a.typeLabel;
}
function afOriginLabel(a: AssetRecord): string {
  return isEn() ? AF_ORIGIN_EN[a.originLabel] ?? locText(a.originLabel) : a.originLabel;
}
/** 英文模式下的素材英文摘要（原始中文生产备注保留在 assetforge/catalog.json 档案中）。 */
function afEnglishNote(a: AssetRecord): string {
  const parts: string[] = [];
  if (a.type === 'video') {
    const slot = AF_SLOT_TITLE_EN[a.sourceId] ?? 'Cutscene video';
    parts.push(`${slot} · ${a.engine === '3d' ? '3D' : '2D'} template ${afAppTitle(a.app, a.appTitle)}`);
    parts.push(a.sourceId === 'intro-master' ? '1280×592 H.264 MP4 · 16 fps · no audio track' : '832×384 H.264 MP4 · 16 fps · no audio track');
    if (a.aiModels.length) parts.push(`AI video model: ${a.aiModels.map((m) => `${m.name} (${m.license})`).join(', ')}`);
  } else if (a.origin === 'ai') {
    parts.push(`${AF_TYPE_EN[a.type] ?? a.type} · generated locally with ${a.tool}`);
    if (a.aiModels.length) parts.push(`models: ${a.aiModels.map((m) => `${m.name} (${m.license})`).join(', ')}`);
  } else if (a.origin === 'blender') {
    parts.push(`${AF_TYPE_EN[a.type] ?? a.type} · original Blender model created with ${a.tool}`);
    if (a.file.endsWith('.glb')) parts.push('glTF binary (.glb)');
  } else {
    parts.push(`${AF_TYPE_EN[a.type] ?? a.type} · procedural original synthesis (${a.tool})`);
  }
  parts.push(isEn() ? `Source: ${a.engine.toUpperCase()} template ${afAppTitle(a.app, a.appTitle)} · ${fmtBytes(a.bytes)}` : `来源模板 ${afAppTitle(a.app, a.appTitle)} · ${fmtBytes(a.bytes)}`);
  return parts.join(' · ');
}
/** 英文署名：按结构化字段生成标准 CC BY 4.0 / CC0 1.0 文本，保证可直接对外使用。 */
function afAttributionText(a: AssetRecord): string {
  if (!isEn()) return a.attribution;
  const lic = a.license === 'CC-BY-4.0'
    ? 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)'
    : 'CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/)';
  const origin = a.origin === 'ai'
    ? `AI-generated with ${a.tool}${a.aiModels.length ? ` · upstream models: ${a.aiModels.map((m) => `${m.name} (${m.license})`).join(' + ')}` : ''}`
    : a.origin === 'blender'
      ? 'Original Blender model (no external generative model)'
      : 'Pure procedural original synthesis (no external model)';
  const head = a.license === 'CC-BY-4.0' ? `“${afAssetTitle(a)}” © SpecForge Contributors` : `“${afAssetTitle(a)}” dedicated to the public domain by SpecForge Contributors`;
  return `${head} · ${lic} · Source: SpecForge Asset Forge (${a.id}) · Unmodified · ${origin}`;
}

const afState = {
  catalog: null as AssetCatalog | null,
  loadError: false,
  kind: 'all',
  type: 'all',
  license: 'all',
  origin: 'all',
  app: 'all',
  videoSlot: 'all',
  query: '',
  selectedId: null as string | null,
  limit: AF_PAGE,
};
let afLoadPromise: Promise<void> | null = null;

const licShort = (lic: string): string => (lic === 'CC-BY-4.0' ? 'CC BY 4.0' : 'CC0 1.0');

function ensureAssetCatalog(): Promise<void> {
  if (afState.catalog || afState.loadError) return Promise.resolve();
  if (!afLoadPromise) {
    afLoadPromise = (async () => {
      const cat = await fetchAssetCatalog(source);
      if (cat) {
        afState.catalog = cat;
        document.body.dataset.afCount = String(cat.counts.published);
        document.body.dataset.afState = 'ready';
        const badge = app.querySelector<HTMLElement>('#mode-assets-count');
        if (badge) badge.textContent = cat.counts.published.toLocaleString('en-US');
      } else {
        afState.loadError = true;
        document.body.dataset.afState = 'error';
      }
      if (state.mode === 'assets') renderAfAll();
    })();
  }
  return afLoadPromise;
}

function filteredAssets(): AssetRecord[] {
  const cat = afState.catalog;
  if (!cat) return [];
  const q = afState.query.trim().toLowerCase();
  return cat.assets.filter((a) => {
    if (afState.kind !== 'all' && a.kind !== afState.kind) return false;
    if (afState.type !== 'all' && a.type !== afState.type) return false;
    if (afState.license !== 'all' && a.license !== afState.license) return false;
    if (afState.origin !== 'all' && a.origin !== afState.origin) return false;
    if (afState.videoSlot !== 'all' && !(a.type === 'video' && a.sourceId === afState.videoSlot)) return false;
    if (afState.app !== 'all') {
      const sel = entryBySlug.get(afState.app);
      if (a.app !== afState.app && !(sel && a.usedBy.includes(sel.id))) return false;
    }
    if (q) {
      const hay = [a.id, a.appTitle, a.app, a.typeLabel, a.kindLabel, a.originLabel, a.license, a.tool, a.model ?? '', ...a.aiModels.map((m) => m.name), a.prompt ?? '', a.note, a.workflow ?? '']
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

const AF_VIDEO_SLOTS: Array<{ id: string; label: string }> = [
  { id: 'intro', label: '片头 · 轻量 832×384' },
  { id: 'intro-master', label: '片头 · 母版 1280×592' },
  { id: 'outro', label: '片尾' },
  { id: 'transition', label: '开局转场' },
];

function afChip(group: 'kind' | 'type' | 'license' | 'origin' | 'videoSlot', value: string, label: string, count: number): string {
  return `<button type="button" class="cat-chip af-chip${afState[group] === value ? ' is-active' : ''}" data-af-filter="${group}" data-af-value="${escapeHtml(value)}">${escapeHtml(label)} <i>${count.toLocaleString('en-US')}</i></button>`;
}

function renderAfPolicy(): void {
  const cat = afState.catalog;
  if (!cat) {
    afPolicy.innerHTML = '';
    return;
  }
  afPolicy.innerHTML = /* html */ `<div class="af-policy-card">
    <h4>${t('素材独立成库', 'Standalone asset library')}</h4>
    <p>${t('不挂在某个模板下：2D / 3D 共用、可单独下载。AI 生成与原创建模 <b>CC BY 4.0</b>（署名 SpecForge Contributors、注明是否改动）；程序化原创 <b>CC0 1.0</b>。', 'Not tied to a single template: shared across 2D / 3D and downloadable on its own. AI-generated and original modeled assets are <b>CC BY 4.0</b> (credit SpecForge Contributors and indicate changes); procedural originals are <b>CC0 1.0</b>.')}</p>
    <p class="spec-hint">${t(
      `上游 ${cat.upstreamModels.length} 个模型全部零附加条件（无营收门槛 / 欧美可用 / 无输出限制）；已排除 ${cat.policy.excludedModels.length} 个模型：${cat.policy.excludedModels.map((m) => escapeHtml(m.name)).join('、')}。`,
      `${cat.upstreamModels.length} upstream models, all zero-conditions (no revenue threshold / available in US & EU / no output restrictions); ${cat.policy.excludedModels.length} models excluded: ${cat.policy.excludedModels.map((m) => escapeHtml(m.name)).join(', ')}.`,
    )}</p>
    <a class="ghost-btn af-attrib-all" href="${assetforgeAttributionUrl()}" download="SpecForge-ATTRIBUTION.md">${t('↓ 全库署名清单 ATTRIBUTION.md', '↓ Full attribution list ATTRIBUTION.md')}</a>
  </div>`;
}

function renderAfFilters(): void {
  const cat = afState.catalog;
  if (!cat) {
    afFilters.innerHTML = '';
    return;
  }
  const c = cat.counts;
  const en = isEn();
  const kindLabel = (id: string, fallback: string): string => (en ? AF_KIND_FILTER_EN[id] ?? fallback : fallback);
  const typeLabel = (id: string, fallback: string): string => (en ? AF_TYPE_PLURAL_EN[id] ?? fallback : fallback);
  const licLabel = (id: string, fallback: string): string => (en ? (id === 'CC-BY-4.0' ? 'CC BY 4.0 · attribution required' : 'CC0 1.0 · no attribution required') : fallback);
  const originLabel = (id: string): string => (en ? (id === 'ai' ? 'AI generated' : id === 'blender' ? 'Original Blender model' : 'Procedural original') : AF_ORIGIN_LABEL[id]!);
  const groups: string[] = [];
  groups.push(`<div class="af-filter-group"><h4>${t('类别', 'Category')}</h4><div class="af-chips">${afChip('kind', 'all', t('全部', 'All'), c.published)}${cat.kinds.map((k) => afChip('kind', k.id, kindLabel(k.id, k.label), c.byKind[k.id] ?? 0)).join('')}</div></div>`);
  groups.push(
    `<div class="af-filter-group"><h4>${t('类型', 'Type')}</h4><div class="af-chips">${afChip('type', 'all', t('全部类型', 'All types'), c.published)}${cat.types
      .filter((tt) => (c.byType[tt.id] ?? 0) > 0)
      .map((tt) => afChip('type', tt.id, typeLabel(tt.id, tt.label), c.byType[tt.id] ?? 0))
      .join('')}</div></div>`,
  );
  const videoAssets = cat.assets.filter((a) => a.type === 'video');
  if (videoAssets.length > 0) {
    const slotCount = (id: string): number => videoAssets.filter((a) => a.sourceId === id).length;
    groups.push(`<div class="af-filter-group"><h4>${t('过场视频槽位', 'Cutscene video slots')}</h4><div class="af-chips">${afChip('videoSlot', 'all', t('全部视频', 'All videos'), videoAssets.length)}${AF_VIDEO_SLOTS.filter((sl) => slotCount(sl.id) > 0).map((sl) => afChip('videoSlot', sl.id, en ? translateText(sl.label) : sl.label, slotCount(sl.id))).join('')}</div></div>`);
  }
  groups.push(`<div class="af-filter-group"><h4>${t('对外许可', 'Public license')}</h4><div class="af-chips">${afChip('license', 'all', t('全部', 'All'), c.published)}${Object.values(cat.licenses).map((l) => afChip('license', l.id, licLabel(l.id, l.label), c.byLicense[l.id] ?? 0)).join('')}</div></div>`);
  groups.push(
    `<div class="af-filter-group"><h4>${t('来源', 'Origin')}</h4><div class="af-chips">${afChip('origin', 'all', t('全部', 'All'), c.published)}${['ai', 'blender', 'procedural'].map((o) => afChip('origin', o, originLabel(o), c.byOrigin[o] ?? 0)).join('')}</div></div>`,
  );
  const afAppCount = (slug: string): number => {
    const sel = entryBySlug.get(slug);
    return Object.values(cat.assets).filter((a) => a.app === slug || (sel && a.usedBy.includes(sel.id))).length;
  };
  const appOpts = [
    `<option value="all">${t(`全部模板（${Object.keys(cat.apps).length} 个）`, `All templates (${Object.keys(cat.apps).length})`)}</option>`,
    ...Object.values(cat.apps).map((ap) => `<option value="${escapeHtml(ap.slug)}"${afState.app === ap.slug ? ' selected' : ''}>${escapeHtml(afAppTitle(ap.slug, ap.title))} (${afAppCount(ap.slug)})</option>`),
  ].join('');
  groups.push(`<div class="af-filter-group"><h4>${t('来源模板', 'Source template')}</h4><select id="af-app-select" class="af-select" aria-label="${t('按来源模板筛选', 'Filter by source template')}">${appOpts}</select></div>`);
  afFilters.innerHTML = groups.join('');
  renderAfPolicy();
}

function renderAfHead(): void {
  const cat = afState.catalog;
  const countPart = cat
    ? t(`${cat.counts.published.toLocaleString('en-US')} 件 / ${fmtBytes(cat.counts.bytes)}`, `${cat.counts.published.toLocaleString('en-US')} assets / ${fmtBytes(cat.counts.bytes)}`)
    : t('读取目录中…', 'Loading catalog…');
  afHead.innerHTML = /* html */ `<div class="stage-titles">
  <h1>${t('素材工坊', 'Asset Forge')}<span class="stage-cat">Asset Forge</span></h1>
  <p class="stage-tagline">${t(`独立素材库 · 2D / 3D 共用 · 可单独下载 · ${countPart}`, `Standalone asset library · shared by 2D / 3D · individual downloads · ${countPart}`)}</p>
</div>${
    cat
      ? `<div class="stage-extra" title="${t('对外许可口径', 'Public license terms')}">${t(`CC BY 4.0 ${cat.counts.byLicense['CC-BY-4.0'] ?? 0} 件 · CC0 1.0 ${cat.counts.byLicense['CC0-1.0'] ?? 0} 件`, `CC BY 4.0: ${cat.counts.byLicense['CC-BY-4.0'] ?? 0} · CC0 1.0: ${cat.counts.byLicense['CC0-1.0'] ?? 0}`)}</div>`
      : ''
  }`;
}

function afThumbHtml(a: AssetRecord): string {
  if (a.kind === 'image') return `<img src="${escapeHtml(a.url)}" alt="" loading="lazy" decoding="async" />`;
  if (a.kind === 'audio') return `<span class="af-glyph" aria-hidden="true">${a.type === 'bgm' ? '♫' : '♪'}</span>`;
  if (a.kind === 'video') return `<span class="af-glyph" aria-hidden="true">▶</span>`;
  return `<span class="af-glyph" aria-hidden="true">◆</span>`;
}

function afCardHtml(a: AssetRecord): string {
  const active = a.id === afState.selectedId;
  const note = isEn() ? afEnglishNote(a) : a.note;
  const title = afAssetTitle(a);
  return `<button type="button" class="af-card${active ? ' is-active' : ''}" data-asset-id="${escapeHtml(a.id)}" data-kind="${a.kind}" data-type="${a.type}" data-video-slot="${a.type === 'video' ? escapeHtml(a.sourceId) : ''}" title="${escapeHtml(note.slice(0, 180))}">
  <span class="af-thumb af-thumb--${a.kind}">${afThumbHtml(a)}</span>
  <span class="af-card-text">
    <span class="af-card-title">${escapeHtml(title)}</span>
    <span class="af-card-meta"><i class="af-type">${escapeHtml(afTypeLabel(a))}</i><span class="af-lic af-lic--${a.license === 'CC-BY-4.0' ? 'by' : 'cc0'}">${licShort(a.license)}</span><span>${fmtBytes(a.bytes)}</span></span>
  </span>
</button>`;
}

function renderAfGrid(): void {
  const cat = afState.catalog;
  renderAfHead();
  if (!cat) {
    afCount.textContent = afState.loadError ? t('素材目录读取失败', 'Failed to load asset catalog') : t('素材工坊 · 读取中…', 'Asset Forge · loading…');
    afGrid.innerHTML = `<div class="list-empty af-empty">${afState.loadError ? t('素材目录读取失败：确认已运行 npm run assetforge:build，并通过 vite dev / preview 打开。', 'Failed to load asset catalog: make sure `npm run assetforge:build` has run and open via vite dev / preview.') : t('正在读取素材工坊目录…', 'Loading Asset Forge catalog…')}</div>`;
    afMoreBtn.hidden = true;
    return;
  }
  const list = filteredAssets();
  afCount.textContent = t(`${list.length.toLocaleString('en-US')} / ${cat.counts.published.toLocaleString('en-US')} 件素材`, `${list.length.toLocaleString('en-US')} / ${cat.counts.published.toLocaleString('en-US')} assets`);
  document.body.dataset.afFiltered = String(list.length);
  document.body.dataset.afApp = afState.app === 'all' ? '' : afState.app;
  if (list.length === 0) {
    afGrid.innerHTML = `<div class="list-empty af-empty">${t('没有匹配的素材。', 'No matching assets.')}<br />${t('换个关键词，或清空筛选。', 'Try another keyword or clear the filters.')}</div>`;
    afGrid.dataset.shown = '0';
    afMoreBtn.hidden = true;
    return;
  }
  const shown = list.slice(0, afState.limit);
  afGrid.innerHTML = shown.map(afCardHtml).join('');
  afGrid.dataset.shown = String(shown.length);
  afMoreBtn.hidden = list.length <= afState.limit;
  const rest = (list.length - afState.limit).toLocaleString('en-US');
  afMoreBtn.textContent = t(`显示更多（还有 ${rest} 件）`, `Show more (${rest} remaining)`);
}

function afLicenseBadge(a: AssetRecord): string {
  if (a.license === 'CC-BY-4.0') return `<span class="af-lic af-lic--by">${t('CC BY 4.0 · 需署名', 'CC BY 4.0 · attribution required')}</span>`;
  return `<span class="af-lic af-lic--cc0">${t('CC0 1.0 · 无需署名', 'CC0 1.0 · no attribution required')}</span>`;
}

function afPreviewHtml(a: AssetRecord): string {
  const title = afAssetTitle(a);
  if (a.kind === 'image') return `<div class="af-preview af-preview--image"><img src="${escapeHtml(a.url)}" alt="${escapeHtml(title)}" decoding="async" /></div>`;
  if (a.kind === 'audio') {
    return `<div class="af-preview af-preview--audio"><span class="af-preview-glyph">${a.type === 'bgm' ? '♫' : '♪'}</span><audio controls preload="metadata" src="${escapeHtml(a.url)}"></audio><small>${a.type === 'bgm' ? t('背景音乐（MP3）', 'Background music (MP3)') : t('程序化音效（MP3）', 'Procedural SFX (MP3)')} · ${t('点击播放', 'click to play')}</small></div>`;
  }
  if (a.kind === 'video') {
    const videoLabel =
      a.sourceId === 'intro-master'
        ? t('片头高清母版（MP4 · H.264 1280×592 · 无音轨）', 'Intro master (MP4 · H.264 1280×592 · no audio)')
        : a.sourceId === 'outro'
          ? t('片尾视频（MP4 · H.264 832×384 · 无音轨）', 'Outro video (MP4 · H.264 832×384 · no audio)')
          : a.sourceId === 'transition'
            ? t('开局转场视频（MP4 · H.264 832×384 · 无音轨）', 'Opening transition (MP4 · H.264 832×384 · no audio)')
            : t('片头视频（MP4 · H.264 832×384 · 无音轨）', 'Intro video (MP4 · H.264 832×384 · no audio)');
    return `<div class="af-preview af-preview--video"><video controls muted playsinline preload="metadata" src="${escapeHtml(a.url)}"></video><small>${videoLabel} · ${t('点击播放', 'click to play')}</small></div>`;
  }
  return `<div class="af-preview af-preview--model"><span class="af-preview-glyph">◆</span><strong>${escapeHtml(title)}.glb</strong><small>${t('3D 模型原文件 · glTF 二进制', 'Original 3D model · glTF binary')}（${fmtBytes(a.bytes)}）</small><button type="button" class="ghost-btn" data-open-template="${escapeHtml(a.usedBy[0] ?? `3d:${a.app}`)}">${t('到 3D 模板查看渲染效果 →', 'Open the 3D template to see it rendered →')}</button></div>`;
}

function renderAfInspector(): void {
  const cat = afState.catalog;
  if (!cat) {
    afInspector.innerHTML = `<div class="insp-empty">${afState.loadError ? t('素材目录读取失败。', 'Failed to load asset catalog.') : t('正在读取素材工坊目录…', 'Loading Asset Forge catalog…')}</div>`;
    return;
  }
  const a = afState.selectedId ? cat.assets.find((x) => x.id === afState.selectedId) : undefined;
  if (!a) {
    afInspector.innerHTML = /* html */ `<div class="insp-empty af-insp-empty">
  <h2>${t('素材工坊', 'Asset Forge')}</h2>
  <p>${t(
    `${cat.counts.published.toLocaleString('en-US')} 件素材已独立成库：图片 ${cat.counts.byKind.image ?? 0} · 3D 模型 ${cat.counts.byKind.model ?? 0} · 音乐与音效 ${cat.counts.byKind.audio ?? 0} · 过场视频 ${cat.counts.byKind.video ?? 0}（片头轻量 / 片头母版 / 片尾 / 开局转场）。`,
    `${cat.counts.published.toLocaleString('en-US')} assets in a standalone library: images ${cat.counts.byKind.image ?? 0} · 3D models ${cat.counts.byKind.model ?? 0} · music & SFX ${cat.counts.byKind.audio ?? 0} · cutscene videos ${cat.counts.byKind.video ?? 0} (intro fast / intro master / outro / opening transition).`,
  )}</p>
  <p>${t('点中间任意素材卡片查看大图 / 试听、上游模型与提示词，并下载原文件与署名文本。', 'Pick any asset card in the middle to preview images or play audio, inspect upstream models and prompts, and download the original file with its attribution text.')}</p>
  <ul class="af-legend">${Object.values(cat.licenses).map((l) => `<li><b>${escapeHtml(l.label)}</b> ${escapeHtml(locText(l.summary))}</li>`).join('')}</ul>
</div>`;
    return;
  }
  const tokens = a.aiModels.map((m) => `<span class="af-token" title="${escapeHtml(m.token)}">${escapeHtml(m.name)} <em>${escapeHtml(m.license)}</em></span>`).join('');
  const afTitle = afAssetTitle(a);
  const appTitle = afAppTitle(a.app, a.appTitle);
  const en = isEn();
  afInspector.innerHTML = /* html */ `
<header class="insp-head">
  <div>
    <h2>${escapeHtml(afTitle)}</h2>
    <code class="insp-id">${escapeHtml(a.id)}</code>
  </div>
  <div class="af-head-pills">${afLicenseBadge(a)}<span class="engine-pill engine-pill--${a.engine}">${a.engine === '2d' ? '2D' : '3D'}</span></div>
</header>
<div class="insp-scroll">
  ${afPreviewHtml(a)}
  <p class="af-note">${escapeHtml(en ? afEnglishNote(a) : a.note)}</p>
  <div class="af-downloads">
    <a class="export-btn af-download" href="${escapeHtml(a.url)}" download="${escapeHtml(a.file.split('/').pop() ?? afTitle)}" data-testid="af-download">${t('↓ 下载原文件', '↓ Download original')}<small>${fmtBytes(a.bytes)}</small></a>
    ${a.loop2d ? `<a class="export-btn af-download" href="${escapeHtml(a.loop2d.url)}" download="${escapeHtml(a.loop2d.file.split('/').pop() ?? afTitle)}" data-testid="af-download-loop2d">${t('↓ 下载 2D 循环母带', '↓ Download 2D loop master')}<small>${fmtBytes(a.loop2d.bytes)} · ${t('派生', 'derived')}</small></a>` : ''}
    <button type="button" class="ghost-btn" data-af-action="download-attrib">${t('↓ 下载署名 .txt', '↓ Download attribution .txt')}</button>
  </div>

  <section class="insp-block">
    <h3>${t('署名文本', 'Attribution text')} <small>${a.license === 'CC-BY-4.0' ? t('使用时请保留', 'Keep this when you publish') : t('无需署名，欢迎自愿保留', 'Not required — you may keep it voluntarily')}</small></h3>
    <textarea id="af-attribution" class="af-attrib" rows="4" readonly>${escapeHtml(afAttributionText(a))}</textarea>
    <div class="spec-actions"><button type="button" class="ghost-btn" data-af-action="copy-attrib">${t('复制署名', 'Copy attribution')}</button></div>
  </section>

  <section class="insp-block">
    <h3>${t('元信息', 'Metadata')}</h3>
    <dl class="facts af-facts">
      <div class="fact"><dt>${t('类型', 'Type')}</dt><dd>${escapeHtml(afKindLabel(a))} · ${escapeHtml(afTypeLabel(a))}</dd></div>
      <div class="fact"><dt>${t('来源模板', 'Source template')}</dt><dd>${escapeHtml(appTitle)}（${escapeHtml(a.engine)}:${escapeHtml(a.app)}）</dd></div>
      <div class="fact"><dt>${t('创作方式', 'Creation method')}</dt><dd>${escapeHtml(afOriginLabel(a))}</dd></div>
      <div class="fact"><dt>${t('工具', 'Tool')}</dt><dd>${escapeHtml(a.tool)}</dd></div>
      ${a.model ? `<div class="fact"><dt>${a.origin === 'blender' ? t('源文件', 'Source file') : t('模型', 'Model')}</dt><dd>${escapeHtml(a.model)}</dd></div>` : ''}
      <div class="fact"><dt>${t('对外许可', 'Public license')}</dt><dd>${escapeHtml(cat.licenses[a.license].label)} · ${escapeHtml(a.licenseUrl)}</dd></div>
      <div class="fact"><dt>${t('上游许可', 'Upstream license')}</dt><dd>${escapeHtml(a.upstreamLicense)}${t('（零附加条件）', ' (zero additional conditions)')}</dd></div>
      <div class="fact"><dt>${t('文件', 'File')}</dt><dd><code>${escapeHtml(a.file)}</code></dd></div>
      <div class="fact"><dt>${t('大小', 'Size')}</dt><dd>${a.bytes.toLocaleString('en-US')} ${t('字节', 'bytes')} · ${fmtBytes(a.bytes)}</dd></div>
      <div class="fact"><dt>sha256</dt><dd><code>${escapeHtml(a.sha256)}</code></dd></div>
      ${a.loop2d ? `<div class="fact"><dt>${t('2D 循环母带', '2D loop master')}</dt><dd>${fmtBytes(a.loop2d.bytes)} · ${a.loop2d.crossfadeSec}s ${t('等功率交叠', 'equal-power crossfade')} · <code>${escapeHtml(a.loop2d.file)}</code><br>${escapeHtml(en ? locNote(a.loop2d.attributionNote) || 'Derived 2D loop master; attribution of the original track applies.' : a.loop2d.attributionNote)}</dd></div>` : ''}
      ${a.createdAt ? `<div class="fact"><dt>${t('创建日期', 'Created')}</dt><dd>${escapeHtml(a.createdAt)}</dd></div>` : ''}
    </dl>
  </section>

  ${a.aiModels.length ? `<section class="insp-block"><h3>${t('上游模型', 'Upstream models')} <small>${t('均为零附加条件许可', 'All under zero-conditions licenses')}</small></h3><div class="af-tokens">${tokens}</div></section>` : ''}
  ${en
    ? (a.prompt || a.workflow ? `<section class="insp-block"><h3>${t('提示词', 'Prompt')} <small>${a.seed !== null ? `seed ${a.seed}` : ''}</small></h3><p class="spec-hint">${t('生成提示词以原始中文归档于素材目录（assetforge/catalog.json）；切回中文界面可查看完整原文。', 'The original generation prompt is archived in its original language in the asset catalog (assetforge/catalog.json). Switch the site language to Chinese to read the full text.')}</p></section>` : '')
    : (a.prompt ? `<section class="insp-block"><h3>提示词 <small>${a.seed !== null ? `seed ${a.seed}` : ''}</small></h3><pre class="af-prompt">${escapeHtml(a.prompt)}</pre></section>` : '')
  }
  ${a.workflow ? `<section class="insp-block"><h3>${t('工作流 / 脚本', 'Workflow / script')}</h3><code class="af-path">${escapeHtml(a.workflow)}</code></section>` : ''}

  <section class="insp-block">
    <h3>${t('使用方', 'Used by')}</h3>
    <p class="spec-hint">${t(`当前被以下模板引用：${a.usedBy.map((u) => `<code>${escapeHtml(u)}</code>`).join(' ')}。2D / 3D 共用同一素材库，后续新增产线只需在 usedBy 追加。`, `Referenced by these templates: ${a.usedBy.map((u) => `<code>${escapeHtml(u)}</code>`).join(' ')}. 2D / 3D share this library; future pipelines only need to append to usedBy.`)}</p>
    <div class="spec-actions"><button type="button" class="ghost-btn" data-open-template="${escapeHtml(a.usedBy[0] ?? `${a.engine}:${a.app}`)}">${t(`在 ${a.engine === '2d' ? '2D' : '3D'} 模板中打开「${escapeHtml(afAppTitle(a.app, a.appTitle))}」→`, `Open in ${a.engine === '2d' ? '2D' : '3D'} template: “${escapeHtml(appTitle)}” →`)}</button></div>
  </section>
</div>`;
}

function attributionTxt(a: AssetRecord): string {
  if (isEn()) {
    const licText = a.license === 'CC-BY-4.0'
      ? 'CC BY 4.0 — attribution required (credit SpecForge Contributors; indicate changes)'
      : 'CC0 1.0 — no attribution required (public-domain dedication; voluntary credit welcome)';
    const originText = a.origin === 'ai'
      ? `Upstream models: ${a.aiModels.map((m) => `${m.name} (${m.license})`).join(', ')} (all zero-conditions licenses)`
      : a.origin === 'blender'
        ? 'Creation method: original Blender model (no external generative model)'
        : 'Creation method: pure procedural original synthesis (no external model)';
    return [
      afAttributionText(a),
      '',
      `Asset: ${a.id} (${afAppTitle(a.app, a.appTitle)} · ${afTypeLabel(a)} · ${afEngineLabel(a)})`,
      `Public license: ${licText}`,
      `License URL: ${a.licenseUrl}`,
      'Source: SpecForge Asset Forge (assetforge/catalog.json)',
      originText,
      `Original file: ${a.file}`,
      `Size / checksum: ${a.bytes} bytes · sha256 ${a.sha256}`,
      ...(a.loop2d ? [`2D loop master (derived): ${a.loop2d.file}`, `Master size / checksum: ${a.loop2d.bytes} bytes · sha256 ${a.loop2d.sha256}`] : []),
      '',
    ].join('\n');
  }
  const licText = a.license === 'CC-BY-4.0' ? 'CC BY 4.0 — 需署名（作者 SpecForge Contributors，须注明是否改动）' : 'CC0 1.0 — 无需署名（公有领域贡献，欢迎自愿署名）';
  const originText = a.aiModels.length
    ? `上游模型：${a.aiModels.map((m) => `${m.name}（${m.license}）`).join('、')}（均为零附加条件许可）`
    : a.origin === 'blender'
      ? '创作方式：Blender 原创建模（原创，无外部生成模型）'
      : '创作方式：纯程序化原创合成（无外部模型）';
  return (
    [
      a.attribution,
      '',
      `素材：${a.id}（${a.appTitle} · ${a.typeLabel}）`,
      `对外许可：${licText}`,
      `许可链接：${a.licenseUrl}`,
      '来源：SpecForge 素材工坊（assetforge/catalog.json）',
      originText,
      `原始文件：${a.file}`,
      `大小 / 校验：${a.bytes} 字节 · sha256 ${a.sha256}`,
      ...(a.loop2d ? [`2D 循环母带（派生）：${a.loop2d.file}`, `母带大小 / 校验：${a.loop2d.bytes} 字节 · sha256 ${a.loop2d.sha256}`, a.loop2d.attributionNote] : []),
      '',
    ].join('\n')
  );
}

function afEngineLabel(a: AssetRecord): string {
  return a.engine === '2d' ? '2D' : '3D';
}

async function handleAfAction(action: string): Promise<void> {
  const a = afState.catalog?.assets.find((x) => x.id === afState.selectedId);
  if (!a) return;
  if (action === 'download-attrib') {
    const name = `${a.app}-${a.sourceId}-LICENSE.txt`;
    downloadFile(name, textEncoder.encode(attributionTxt(a)), 'text/plain;charset=utf-8');
    toast(t(`已下载署名文本 ${name}`, `Downloaded attribution ${name}`));
  } else if (action === 'copy-attrib') {
    try {
      await navigator.clipboard.writeText(afAttributionText(a));
      document.body.dataset.afCopy = 'clipboard';
      toast(t('署名文本已复制', 'Attribution copied'));
    } catch {
      const ta = afInspector.querySelector<HTMLTextAreaElement>('#af-attribution');
      let ok = false;
      if (ta) {
        ta.focus();
        ta.select();
        try {
          ok = document.execCommand('copy');
        } catch {
          ok = false;
        }
      }
      document.body.dataset.afCopy = ok ? 'execCommand' : 'failed';
      toast(ok ? t('署名文本已复制', 'Attribution copied') : t('复制失败：请手动选择文本框内容复制', 'Copy failed — select the text and copy manually'), ok ? 'ok' : 'error');
    }
  }
}

function selectAsset(id: string, opts: { silent?: boolean } = {}): void {
  const a = afState.catalog?.assets.find((x) => x.id === id);
  if (!a) return;
  afState.selectedId = id;
  document.body.dataset.afSelected = id;
  for (const el of afGrid.querySelectorAll<HTMLElement>('.af-card')) el.classList.toggle('is-active', el.dataset.assetId === id);
  renderAfInspector();
  if (!opts.silent) history.replaceState(null, '', `#a=${encodeURIComponent(id)}`);
  scrollWithin(afGrid.parentElement, afGrid.querySelector<HTMLElement>('.af-card.is-active'));
  pushEvent({ kind: 'select', title: t(`素材 · ${afAssetTitle(a)}`, `Asset · ${afAssetTitle(a)}`), detail: `${a.id} · ${afTypeLabel(a)} · ${licShort(a.license)} · ${fmtBytes(a.bytes)}`, status: 'ok' });
}

function afterAfFilterChange(): void {
  afState.limit = AF_PAGE;
  const sel = afState.selectedId ? afState.catalog?.assets.find((x) => x.id === afState.selectedId) : undefined;
  if (sel && !filteredAssets().some((x) => x.id === sel.id)) {
    afState.selectedId = null;
    document.body.dataset.afSelected = '';
  }
  renderAfFilters();
  renderAfGrid();
  renderAfInspector();
}

function renderAfAll(): void {
  renderAfFilters();
  renderAfGrid();
  renderAfInspector();
}

function setMode(mode: 'workbench' | 'assets', opts: { silent?: boolean } = {}): void {
  const changed = state.mode !== mode;
  state.mode = mode;
  document.body.dataset.mode = mode;
  workspaceEl.hidden = mode !== 'workbench';
  assetsEl.hidden = mode !== 'assets';
  drawer.hidden = mode !== 'workbench';
  for (const b of app.querySelectorAll<HTMLButtonElement>('.mode-tab')) {
    const on = b.dataset.mode === mode;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-selected', String(on));
  }
  for (const sel of ['.kind-tabs', '#fav-toggle']) {
    const el = app.querySelector<HTMLElement>(sel);
    if (el) el.hidden = mode !== 'workbench';
  }
  if (changed) {
    searchInput.value = mode === 'assets' ? afState.query : state.query;
    window.clearTimeout(searchTimer);
  }
  syncSearchPlaceholder();
  if (mode === 'assets') {
    if (!opts.silent) history.replaceState(null, '', afState.selectedId ? `#a=${encodeURIComponent(afState.selectedId)}` : '#assets');
    void ensureAssetCatalog().then(() => {
      if (state.mode === 'assets') renderAfAll();
    });
    renderAfAll();
  } else {
    syncWorkbenchUrl();
    if (changed) renderLibrary();
  }
}

/** 从模板跳进素材工坊：按来源模板筛选并选中第一件。 */
function openAssetsForApp(slug: string): void {
  afState.kind = 'all';
  afState.type = 'all';
  afState.license = 'all';
  afState.origin = 'all';
  afState.app = slug;
  afState.videoSlot = 'all';
  afState.query = '';
  afState.limit = AF_PAGE;
  afState.selectedId = null;
  document.body.dataset.afSelected = '';
  setMode('assets', { silent: true });
  searchInput.value = '';
  void ensureAssetCatalog().then(() => {
    if (state.mode !== 'assets') return;
    renderAfFilters();
    renderAfGrid();
    renderAfInspector();
    const list = filteredAssets();
    // 2D 模板优先进主视觉（keyart），没有主视觉再退回第一件（如 3D 模型/BGM）
    const first = list.find((a) => a.app === slug && a.type === 'keyart') ?? list.find((a) => a.app === slug) ?? list[0];
    if (first) {
      selectAsset(first.id);
      const url = `#a=${encodeURIComponent(first.id)}`;
      if (location.hash !== url) history.replaceState(null, '', url);
    } else {
      history.replaceState(null, '', '#assets');
    }
  });
}

// ---------------------------------------------------------------------------
// 事件绑定
// ---------------------------------------------------------------------------
app.addEventListener('click', (ev) => {
  pendingKindFocus = null;
  const target = ev.target as HTMLElement;
  if (
    target.closest(
      '.mode-tab, .tpl-card, .cat-chip, .kind-tab, .primary-chip, .cap-filter-btn, #cap-panel .ghost-btn, .ghost-btn, .seg-btn, .export-btn, .af-card, [data-star], .swatch, .pack-chip, .asset-tier, .drawer-handle, [data-af-filter], [data-open-template], [data-open-assets-app], .open-gamespec, [data-reset-apps], [data-clear-filters]',
    )
  )
    playUiSound('tap');
  const modeTab = target.closest<HTMLButtonElement>('.mode-tab');
  if (modeTab) {
    setMode(modeTab.dataset.mode === 'assets' ? 'assets' : 'workbench');
    return;
  }
  if (target.closest('.open-gamespec')) {
    openSpecModal();
    return;
  }
  const openAssetsBtn = target.closest<HTMLElement>('[data-open-assets-app]');
  if (openAssetsBtn) {
    openAssetsForApp(openAssetsBtn.dataset.openAssetsApp!);
    return;
  }
  const openTplBtn = target.closest<HTMLElement>('[data-open-template]');
  if (openTplBtn) {
    const id = openTplBtn.dataset.openTemplate!;
    if (entryById.has(id)) {
      if (state.mode !== 'workbench') setMode('workbench', { silent: true });
      goToEntry(id);
    }
    return;
  }
  const afFilter = target.closest<HTMLButtonElement>('[data-af-filter]');
  if (afFilter) {
    const group = afFilter.dataset.afFilter as 'kind' | 'type' | 'license' | 'origin' | 'videoSlot';
    afState[group] = afFilter.dataset.afValue ?? 'all';
    afterAfFilterChange();
    return;
  }
  if (target.closest('#af-more')) {
    afState.limit += AF_PAGE;
    renderAfGrid();
    return;
  }
  const afCard = target.closest<HTMLButtonElement>('.af-card[data-asset-id]');
  if (afCard) {
    selectAsset(afCard.dataset.assetId!);
    return;
  }
  const afAction = target.closest<HTMLButtonElement>('[data-af-action]');
  if (afAction) {
    void handleAfAction(afAction.dataset.afAction!);
    return;
  }
  // ---- 顶部一级标签：游戏 / 应用 ----
  const kindTab = target.closest<HTMLButtonElement>('.kind-tab');
  if (kindTab) {
    setKind(kindTab.dataset.kind === 'apps' ? 'apps' : 'games');
    return;
  }
  // ---- 场景入口（奇趣应用）：按心情开始 ----
  const sceneChip = target.closest<HTMLButtonElement>('.scene-chip[data-scene]');
  if (sceneChip) {
    const next = sceneChip.dataset.scene || 'all';
    if (next !== (state.scene ?? 'all')) {
      state.scene = next;
      afterFilterChange();
    }
    return;
  }
  // ---- 摇一个：在当前可见应用里随机抽一个未选中的 ----
  if (target.closest('#dice-btn')) {
    const pool = filteredEntries();
    if (pool.length === 0) {
      toast(t('当前筛选没有应用，先松开筛选再摇。', 'No apps match the current filters — loosen them first.'), 'error');
      return;
    }
    const candidates = pool.length > 1 ? pool.filter((e) => e.id !== state.selectedId) : pool;
    const arr = typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto.getRandomValues(new Uint32Array(1)) : null;
    const idx = arr ? arr[0]! % candidates.length : Math.floor(Math.random() * candidates.length);
    const pick = candidates[idx]!;
    diceBtn.classList.remove('is-rolling');
    void diceBtn.offsetWidth;
    diceBtn.classList.add('is-rolling');
    goToEntry(pick.id);
    toast(t(`摇到了「${locTitle(pick)}」`, `Shook out “${locTitle(pick)}”`));
    return;
  }
  // ---- 奇趣实验室货架：点卡片直接打开 ----
  const shelfCard = target.closest<HTMLButtonElement>('[data-shelf-id]');
  if (shelfCard) {
    goToEntry(shelfCard.dataset.shelfId!);
    return;
  }
  // ---- 左侧第一级：游戏（全部 / 2D / 3D 旗舰）或应用（全部 + 10 类） ----
  const primaryBtn = target.closest<HTMLButtonElement>('[data-runtime], [data-family]');
  if (primaryBtn) {
    const rt = primaryBtn.dataset.runtime;
    const fam = primaryBtn.dataset.family;
    if (rt !== undefined) {
      const next = rt === '2d' || rt === '3d' ? rt : 'all';
      if (next !== state.runtimeFilter) {
        state.runtimeFilter = next;
        state.categoryId = reconcileCategory(entries, next, state.categoryByRuntime[next]);
        state.categoryByRuntime[next] = state.categoryId;
        afterFilterChange();
      }
      return;
    }
    if (fam !== undefined) {
      const next = fam === 'all' ? 'all' : fam;
      if (next !== state.familyFilter) {
        state.familyFilter = next;
        afterFilterChange();
      }
      return;
    }
  }
  // ---- 左侧第二级：题材（游戏） ----
  const catChip = target.closest<HTMLButtonElement>('.cat-chip');
  if (catChip) {
    const id = catChip.dataset.category ?? 'all';
    const next = id === 'all' ? null : id;
    if (next !== state.categoryId) {
      state.categoryId = next;
      state.categoryByRuntime[state.runtimeFilter] = next;
      afterFilterChange();
    }
    return;
  }
  // ---- 应用：能力筛选面板 / 清空 / 取消 / 应用 ----
  if (target.closest('#cap-filter-btn')) {
    if (capPanelOpen) closeCapPanel(false);
    else openCapPanel();
    return;
  }
  if (target.closest('#cap-apply')) {
    closeCapPanel(true);
    return;
  }
  if (target.closest('#cap-cancel')) {
    closeCapPanel(false);
    return;
  }
  if (target.closest('#cap-clear')) {
    capDraft = new Set();
    renderCapPanel();
    return;
  }
  // ---- 已选能力 chips：单个 × 移除 ----
  const capRemove = target.closest<HTMLButtonElement>('[data-cap-remove]');
  if (capRemove) {
    const key = capRemove.dataset.capRemove!;
    state.capabilities = state.capabilities.filter((k) => k !== key);
    afterFilterChange();
    return;
  }
  // ---- 跨标签提示：切到另一标签并保留搜索词 / 收藏筛选 ----
  const jumpOther = target.closest<HTMLButtonElement>('[data-jump-other]');
  if (jumpOther) {
    const targetKind: KindFilter = state.kindFilter === 'games' ? 'apps' : 'games';
    state.kindFilter = targetKind;
    state.runtimeFilter = 'all';
    state.categoryId = null;
    state.categoryByRuntime[state.runtimeFilter] = null;
    state.familyFilter = 'all';
    state.capabilities = [];
    state.scene = 'all';
    const list = filterEntries(entries, state, { favorites: state.favorites });
    const first = list[0];
    if (first) {
      selectEntry(first.id);
    } else {
      afterFilterChange();
    }
    return;
  }
  // ---- 空状态按钮 ----
  if (target.closest('[data-reset-apps]')) {
    state.familyFilter = 'all';
    state.capabilities = [];
    state.scene = 'all';
    state.query = '';
    searchInput.value = '';
    afterFilterChange();
    return;
  }
  if (target.closest('[data-clear-filters]')) {
    if (state.kindFilter === 'games') {
      state.runtimeFilter = 'all';
      state.categoryId = null;
      state.categoryByRuntime.all = null;
    } else {
      state.familyFilter = 'all';
      state.capabilities = [];
      state.scene = 'all';
    }
    state.query = '';
    if (state.favOnly) {
      state.favOnly = false;
      syncFavToggle();
    }
    searchInput.value = '';
    afterFilterChange();
    return;
  }
  const star = target.closest<HTMLButtonElement>('[data-star]');
  if (star) {
    const id = star.dataset.star!;
    if (state.favorites.has(id)) state.favorites.delete(id);
    else state.favorites.add(id);
    savePersisted();
    renderLibrary();
    return;
  }
  const card = target.closest<HTMLButtonElement>('[data-entry-id]');
  if (card) {
    const id = card.dataset.entryId!;
    goToEntry(id);
    return;
  }
  const deviceBtn = target.closest<HTMLButtonElement>('[data-device-mode]');
  if (deviceBtn) {
    state.device = deviceBtn.dataset.deviceMode as 'portrait' | 'landscape';
    renderDeviceToggle();
    return;
  }
});

favToggle.addEventListener('click', () => {
  state.favOnly = !state.favOnly;
  syncFavToggle();
  afterFilterChange();
});

let searchTimer: number | undefined;
searchInput.addEventListener('input', () => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => {
    if (state.mode === 'assets') {
      afState.query = searchInput.value;
      afState.limit = AF_PAGE;
      renderAfGrid();
      return;
    }
    state.query = searchInput.value;
    renderLibrary();
    syncWorkbenchUrl();
  }, 120);
});

// 能力筛选面板：勾选只改草稿；点“应用筛选”才写入 state（取消 / Esc / 点外面均不应用）
capPanel.addEventListener('change', (ev) => {
  const target = ev.target as HTMLInputElement | null;
  if (!target || !(target instanceof HTMLInputElement) || !target.dataset.capKey) return;
  if (target.checked) capDraft.add(target.dataset.capKey);
  else capDraft.delete(target.dataset.capKey);
  target.closest('.cap-opt')?.classList.toggle('is-checked', target.checked);
});
document.addEventListener('pointerdown', (ev) => {
  if (!capPanelOpen) return;
  const t = ev.target as Node | null;
  if (t && (capPanel.contains(t) || capBtn.contains(t))) return;
  closeCapPanel(false);
});

afFilters.addEventListener('change', (ev) => {
  const t = ev.target as HTMLElement;
  if (t instanceof HTMLSelectElement && t.id === 'af-app-select') {
    afState.app = t.value;
    afterAfFilterChange();
  }
});

$<HTMLButtonElement>('#reload-preview').addEventListener('click', () => {
  void refreshPreview();
});

openPreviewBtn.addEventListener('click', () => {
  const url = openPreviewBtn.dataset.url;
  if (url) window.open(url, '_blank', 'noopener');
});

window.addEventListener('hashchange', () => {
  const hash = location.hash;
  if (hash === '#assets' || hash.startsWith('#a=')) {
    if (state.mode !== 'assets') setMode('assets', { silent: true });
    const m = /^#a=(.+)$/.exec(hash);
    if (!m) return;
    const id = decodeURIComponent(m[1]!);
    void ensureAssetCatalog().then(() => {
      if (state.mode === 'assets' && afState.catalog && afState.catalog.assets.some((a) => a.id === id) && afState.selectedId !== id) selectAsset(id, { silent: true });
    });
    return;
  }
  const m = /#t=([^&]+)/.exec(hash);
  if (!m) return;
  const id = decodeURIComponent(m[1]!);
  if (state.mode !== 'workbench') setMode('workbench', { silent: true });
  if (entryById.has(id)) goToEntry(id);
});

// 预览 iframe 自适应缩放
new ResizeObserver(() => layoutDevice()).observe(stageEl);

// ---------------------------------------------------------------------------
// 启动
// ---------------------------------------------------------------------------
document.body.dataset.ready = '1';
document.body.dataset.catalogCount = String(entries.length);
syncTopControls();
startI18nObserver();
syncFavToggle();
renderDeviceToggle();
renderPipeline();
// 顶栏「素材工坊」徽标预取：本地 2 MB 目录，进素材工坊即可秒开
void ensureAssetCatalog();

const assetHashMatch = /^#a=(.+)$/.exec(location.hash);
if (location.hash === '#assets' || assetHashMatch) {
  setMode('assets', { silent: true });
  selectEntry(initialSelectedId, { silent: true });
  if (assetHashMatch) {
    const assetId = decodeURIComponent(assetHashMatch[1]!);
    void ensureAssetCatalog().then(() => {
      if (afState.catalog?.assets.some((a) => a.id === assetId)) selectAsset(assetId, { silent: true });
    });
  }
} else {
  document.body.dataset.mode = 'workbench';
  selectEntry(initialSelectedId, { silent: true });
}

// 供 e2e / 调试读取（只读快照）
declare global {
  interface Window {
    __SPECFORGE__?: {
      catalogCounts: CatalogFile['counts'];
      snapshot: () => {
        selectedId: string | null;
        selectedKind: string | null;
        kind: string;
        runtimeFilter: string;
        familyFilter: string;
        categoryId: string | null;
        capabilities: string[];
        visibleCount: number;
        poolCount: number;
        capPanel: string | null;
        previewState: string;
        exportState: string | null;
        events: number;
        mode: string;
        specState: string | null;
        specNodes: number;
        specGatesPassed: number;
        specModal: string | null;
        afState: string | null;
        afCount: number;
        afFiltered: number | null;
        afSelected: string | null;
        afCopy: string | null;
        afApp: string | null;
      };
    };
  }
}
window.__SPECFORGE__ = {
  catalogCounts: catalog.counts,
  snapshot: () => ({
    selectedId: state.selectedId,
    selectedKind: document.body.dataset.selectedKind ?? null,
    kind: state.kindFilter,
    runtimeFilter: state.runtimeFilter,
    familyFilter: state.familyFilter,
    categoryId: state.categoryId,
    capabilities: [...state.capabilities],
    visibleCount: Number(document.body.dataset.visibleCount || 0),
    poolCount: Number(document.body.dataset.poolCount || 0),
    capPanel: document.body.dataset.capPanel ?? null,
    previewState,
    exportState: document.body.dataset.exportState ?? null,
    events: events.length,
    mode: state.mode,
    specState: document.body.dataset.specState ?? null,
    specNodes: Number(document.body.dataset.specNodes || 0),
    specGatesPassed: Number(document.body.dataset.specGatesPassed || 0),
    specModal: document.body.dataset.specModal ?? null,
    afState: document.body.dataset.afState ?? null,
    afCount: Number(document.body.dataset.afCount || 0),
    afFiltered: document.body.dataset.afFiltered ? Number(document.body.dataset.afFiltered) : null,
    afSelected: document.body.dataset.afSelected || null,
    afCopy: document.body.dataset.afCopy ?? null,
    afApp: afState.app === 'all' ? null : afState.app,
  }),
};
