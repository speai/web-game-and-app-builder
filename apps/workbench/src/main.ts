/**
 * SpecForge 统一工作台（阶段 B 统一工作台 + 阶段 C GameSpec 制作档案 + 阶段 D 素材工坊）。
 * 工作台：左侧 143 个模板库（全部 / 2D / 3D + 分类 + 搜索 + 收藏）｜中间实时预览｜右侧配置与导出｜底部「生成管线」抽屉 + 制作档案弹窗。
 * 素材工坊：1,455 件独立素材（筛选 / 搜索 / 预览 / 署名复制与下载 / 原文件下载 / 跳回来源模板；含 80 条过场视频：20 片头轻量 + 20 片头母版 + 20 片尾 + 20 开局转场）。
 * 所有引擎差异都收在 packages/engine-adapters 后面，这里只认 EngineAdapter 契约与预生成的只读 JSON（GameSpec / AssetCatalog）。
 */
import catalogText from '../../../catalog/catalog.json?raw';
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
  type SizeTier,
  type ValidateResult,
} from '../../../packages/engine-adapters/src/index';
import { createFetchSource } from '../../../packages/engine-adapters/src/source-fetch';
import { enabledViews } from './view-registry';
import './style.css';

const catalog = JSON.parse(catalogText) as CatalogFile;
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
const engineTabs: Array<{ id: string; short: string; count: number }> = [];
for (const [id, meta] of Object.entries(catalog.engines ?? {})) {
  engineVersions[id] = String(meta?.version ?? '');
  engineAssetPolicies[id] = String((meta?.assetPolicy as { note?: string } | undefined)?.note ?? '');
  engineTabs.push({ id, short: String(meta?.label ?? id).replace(/引擎$/, '') || id.toUpperCase(), count: catalog.counts.byEngine[id] ?? 0 });
}
const engineStatusText = [...Object.entries(engineVersions).map(([id, v]) => `${id.toUpperCase()} ${v}`), `目录 ${catalog.counts.total} 条`].join(' · ');

// ---------------------------------------------------------------------------
// 状态
// ---------------------------------------------------------------------------
type EngineFilter = 'all' | (string & {});

interface Persisted {
  favorites: string[];
  recent: string[];
  lastId: string | null;
}

const STORAGE_KEY = 'specforge:workbench:v1';

function loadPersisted(): Persisted {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Persisted> | null;
    return {
      favorites: Array.isArray(raw?.favorites) ? raw.favorites.filter((id): id is string => typeof id === 'string' && entryById.has(id)) : [],
      recent: Array.isArray(raw?.recent) ? raw.recent.filter((id): id is string => typeof id === 'string' && entryById.has(id)) : [],
      lastId: typeof raw?.lastId === 'string' && entryById.has(raw.lastId) ? raw.lastId : null,
    };
  } catch {
    return { favorites: [], recent: [], lastId: null };
  }
}

const persisted = loadPersisted();

const state = {
  mode: 'workbench' as 'workbench' | 'assets',
  engineFilter: 'all' as EngineFilter,
  category: 'all',
  query: '',
  favOnly: false,
  favorites: new Set<string>(persisted.favorites),
  recent: [...persisted.recent],
  selectedId: null as string | null,
  config: null as EngineConfig | null,
  device: 'portrait' as 'portrait' | 'landscape',
  /** 当前选中模板的 GameSpec 制作档案（随选择异步读取；缓存见 specCache） */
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
      JSON.stringify({ favorites: [...state.favorites], recent: state.recent, lastId: state.selectedId } satisfies Persisted),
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

// ---------------------------------------------------------------------------
// 骨架
// ---------------------------------------------------------------------------
const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = /* html */ `
<div class="shell">
  <header class="topbar">
    <div class="brand">
      <span class="brand-mark">SF</span>
      <span class="brand-text"><strong>SpecForge</strong><small>造游工坊 · 统一工作台</small></span>
    </div>
    <div class="mode-tabs" role="tablist" aria-label="视图切换">
      ${enabledViews().map((v, i) => `<button type="button" class="mode-tab${i === 0 ? ' is-active' : ''}" data-mode="${escapeHtml(v.id)}" role="tab" aria-selected="${i === 0}">${escapeHtml(v.label)}${v.badge === 'assets' ? ' <b id="mode-assets-count">…</b>' : ''}</button>`).join('\n      ')}
    </div>
    <div class="engine-tabs" role="tablist" aria-label="引擎筛选">
      <button type="button" class="engine-tab" data-engine="all">全部 <b>${catalog.counts.total}</b></button>
      ${engineTabs.map((t) => `<button type="button" class="engine-tab" data-engine="${escapeHtml(t.id)}">${escapeHtml(t.short)} <b>${t.count}</b></button>`).join('\n      ')}
    </div>
    <label class="search">
      <span class="search-icon">⌕</span>
      <input id="search" type="search" placeholder="搜索模板 / 标签 / 内核…" autocomplete="off" spellcheck="false" />
    </label>
    <button type="button" id="fav-toggle" class="chip-btn" aria-pressed="false">☆ 只看收藏</button>
    <span class="spacer"></span>
    <span class="engine-status" title="目录生成时间 ${escapeHtml(catalog.generatedAt)}">${escapeHtml(engineStatusText)}</span>
  </header>

  <div class="workspace" id="workbench-workspace">
    <aside class="library" aria-label="模板库">
      <div class="library-head">
        <span id="library-count" class="library-count"></span>
      </div>
      <div id="category-bar" class="category-bar"></div>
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
</div>
<div id="spec-modal" class="spec-modal" hidden role="dialog" aria-modal="true" aria-label="制作档案 GameSpec">
  <div class="spec-sheet" role="document">
    <header class="spec-head" id="spec-head"></header>
    <div class="spec-body" id="spec-body"></div>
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
const categoryBar = $<HTMLDivElement>('#category-bar');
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
const textEncoder = new TextEncoder();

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
  const q = state.query.trim().toLowerCase();
  return entries.filter((e) => {
    if (state.engineFilter !== 'all' && e.engine !== state.engineFilter) return false;
    if (state.engineFilter !== 'all' && state.category !== 'all' && e.category.label !== state.category) return false;
    if (state.favOnly && !state.favorites.has(e.id)) return false;
    if (q) {
      const hay = [
        e.title,
        e.titleEn ?? '',
        e.slug,
        e.summary,
        e.category.label,
        ...(e.tags ?? []),
        String(e.engineMeta?.kernelFamily ?? ''),
        String(e.engineMeta?.kernel ?? ''),
        String(e.engineMeta?.badge ?? ''),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderEngineTabs(): void {
  for (const btn of app.querySelectorAll<HTMLButtonElement>('.engine-tab')) {
    const active = btn.dataset.engine === state.engineFilter;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  }
}

function renderCategories(): void {
  if (state.engineFilter === 'all') {
    categoryBar.innerHTML = '';
    categoryBar.hidden = true;
    return;
  }
  const pool = entries.filter((e) => e.engine === state.engineFilter);
  const seen: Array<{ label: string; count: number }> = [];
  for (const e of pool) {
    const hit = seen.find((c) => c.label === e.category.label);
    if (hit) hit.count += 1;
    else seen.push({ label: e.category.label, count: 1 });
  }
  if (!seen.some((c) => c.label === state.category)) state.category = 'all';
  categoryBar.hidden = false;
  categoryBar.innerHTML =
    `<button type="button" class="cat-chip${state.category === 'all' ? ' is-active' : ''}" data-category="all">全部题材 <i>${pool.length}</i></button>` +
    seen.map((c) => `<button type="button" class="cat-chip${state.category === c.label ? ' is-active' : ''}" data-category="${escapeHtml(c.label)}">${escapeHtml(c.label)} <i>${c.count}</i></button>`).join('');
}

function artOf(entry: CatalogEntry): string {
  if (entry.art.kind === 'glyph') {
    // 2D 全面 AI 化：模板库优先展示每款模板的 AI 主视觉，字母字形退化为角标
    return `<span class="tpl-art tpl-art--keyart"><img src="${keyart2dUrl(entry.slug)}" alt="" loading="lazy" decoding="async" /><em class="tpl-art-glyph" aria-hidden="true">${escapeHtml(entry.art.glyph)}</em></span>`;
  }
  return `<img class="tpl-art tpl-art--shot" src="${shot3dUrl(entry.slug)}" alt="" loading="lazy" decoding="async" />`;
}

function renderLibrary(): void {
  renderEngineTabs();
  renderCategories();
  const list = filteredEntries();
  libraryCount.textContent = `${list.length} / ${entries.length} 个模板`;
  if (list.length === 0) {
    listEl.innerHTML = `<div class="list-empty">没有匹配的模板。<br />换个关键词，或切回「全部」。</div>`;
    return;
  }
  listEl.innerHTML = list
    .map((e) => {
      const active = e.id === state.selectedId;
      const fav = state.favorites.has(e.id);
      return /* html */ `
<div class="tpl-row${active ? ' is-active' : ''}">
  <button type="button" class="tpl-card" data-entry-id="${escapeHtml(e.id)}" aria-current="${active ? 'true' : 'false'}" title="${escapeHtml(e.summary)}">
    ${artOf(e)}
    <span class="tpl-text">
      <span class="tpl-title">${escapeHtml(e.title)}<em class="engine-pill engine-pill--${e.engine}">${e.engine.toUpperCase()}</em></span>
      <span class="tpl-sub">${escapeHtml(e.category.label)}${e.titleEn ? ` · ${escapeHtml(e.titleEn)}` : ''}</span>
    </span>
  </button>
  <button type="button" class="tpl-star${fav ? ' is-on' : ''}" data-star="${escapeHtml(e.id)}" aria-label="${fav ? '取消收藏' : '收藏'}" aria-pressed="${fav}">${fav ? '★' : '☆'}</button>
</div>`;
    })
    .join('');
}

function scrollActiveIntoView(): void {
  const el = listEl.querySelector<HTMLElement>('.tpl-row.is-active');
  el?.scrollIntoView({ block: 'nearest' });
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
  const extra = entry.engine === '2d' ? String(em.badge ?? '') : String(em.play ?? '');
  stageHead.innerHTML = /* html */ `
<div class="stage-titles">
  <h1>${escapeHtml(entry.title)}<span class="engine-pill engine-pill--${entry.engine}">${entry.engine.toUpperCase()}</span><span class="stage-cat">${escapeHtml(entry.category.label)}</span></h1>
  <p class="stage-tagline">${escapeHtml(entry.tagline)}${entry.titleEn ? ` <span class="stage-en">${escapeHtml(entry.titleEn)}</span>` : ''}</p>
</div>
${extra ? `<div class="stage-extra" title="${escapeHtml(extra)}">${escapeHtml(extra)}</div>` : ''}`;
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

async function refreshPreview(): Promise<void> {
  const entry = currentEntry();
  const cfg = state.config;
  if (!entry || !cfg) return;
  const adapter = adapters[entry.engine];
  const seq = ++previewSeq;
  setPreviewState('loading', '生成预览中…');
  stageEmpty.hidden = true;
  try {
    const spec = await adapter.buildPreview(entry, cfg, source, { stamp: ++previewStamp });
    if (seq !== previewSeq) return;
    if (spec.kind === 'srcdoc') {
      pendingUrlSeq = null;
      openPreviewBtn.hidden = true;
      frame.removeAttribute('src');
      frame.srcdoc = spec.html;
      setPreviewState('ready', `已更新 ${fmtTime(Date.now())} · ${fmtBytes(new Blob([spec.html]).size)}`);
    } else {
      pendingUrlSeq = seq;
      frame.removeAttribute('srcdoc');
      frame.src = spec.url;
      openPreviewBtn.hidden = false;
      openPreviewBtn.dataset.url = spec.url;
      setPreviewState('loading', '3D 旗舰加载中…');
    }
    document.body.dataset.previewSeq = String(seq);
    pushEvent({ kind: 'preview', title: `生成预览 · ${entry.title}`, detail: spec.note ?? '', status: 'ok' });
  } catch (err) {
    if (seq !== previewSeq) return;
    setPreviewState('error', `预览失败：${errMsg(err)}`);
    pushEvent({ kind: 'error', title: `预览失败 · ${entry.title}`, detail: errMsg(err), status: 'fail' });
  }
}

frame.addEventListener('load', () => {
  if (pendingUrlSeq !== null && pendingUrlSeq === previewSeq) {
    pendingUrlSeq = null;
    setPreviewState('ready', `3D 旗舰已载入 ${fmtTime(Date.now())}`);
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
      return /* html */ `<button type="button" class="swatch${t.id === current ? ' is-active' : ''}" data-theme-id="${escapeHtml(t.id)}" title="${escapeHtml(t.label)}${t.mood ? ` · ${escapeHtml(t.mood)}` : ''}" aria-pressed="${t.id === current}">
  <span class="swatch-preview" style="background:${escapeHtml(t.bg)}">
    <i class="sp-card" style="background:${card}"></i>
    <i class="sp-bar" style="background:${escapeHtml(t.accent)}"></i>
    <i class="sp-dot" style="background:${escapeHtml(t.accent)};box-shadow:0 0 0 2px ${ink}33"></i>
  </span>
  <span class="swatch-name">${escapeHtml(t.label)}</span>
</button>`;
    })
    .join('');
}

function assetTierCards(entry: CatalogEntry, current: AssetMode2d): string {
  const thumb = keyart2dUrl(entry.slug);
  const textureThumb = texture2dUrl(entry.slug);
  const hasTexture = entry.category.id !== 'puzzle';
  const glyphArt = entry.art.kind === 'glyph' ? entry.art : { toneA: '#f5a623', toneB: '#ffd27d', glyph: '?' };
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
      (p) => /* html */ `<button type="button" class="pack-chip${p.id === current ? ' is-active' : ''}" data-stylepack="${escapeHtml(p.id)}" title="${escapeHtml(p.description ?? '')}">
  <span class="pack-dots">${(p.swatch ?? []).map((c) => `<i style="background:${escapeHtml(c)}"></i>`).join('')}</span>${escapeHtml(p.label)}
</button>`,
    )
    .join('');
}

function optionControl(opt: CatalogEntry['options'][number], current: string | number | boolean): string {
  if (opt.kind === 'toggle') {
    const on = Boolean(current);
    return /* html */ `<label class="opt-toggle">
  <input type="checkbox" data-opt-toggle="${escapeHtml(opt.key)}" ${on ? 'checked' : ''} />
  <span class="opt-track" aria-hidden="true"></span>
  <span class="opt-label">${escapeHtml(opt.label)}</span>
  ${opt.help ? `<small class="opt-help">${escapeHtml(opt.help)}</small>` : ''}
</label>`;
  }
  const choices = opt.choices ?? [];
  return /* html */ `<div class="opt-choice" role="group" aria-label="${escapeHtml(opt.label)}">
  <span class="opt-label">${escapeHtml(opt.label)}${opt.help ? `<small class="opt-help"> ${escapeHtml(opt.help)}</small>` : ''}</span>
  <div class="seg seg-wrap">
    ${choices
      .map(
        (c) => `<button type="button" class="seg-btn${String(c.value) === String(current) ? ' is-active' : ''}" data-opt-key="${escapeHtml(opt.key)}" data-opt-value="${escapeHtml(String(c.value))}" title="${escapeHtml(c.note ?? c.label)}">${escapeHtml(c.label)}</button>`,
      )
      .join('')}
  </div>
</div>`;
}

function licenseHtml(lic: LicenseInfo): string {
  return /* html */ `<div class="license">
  <div class="license-row"><span class="license-badge">${escapeHtml(lic.code)}</span><span>代码许可</span></div>
  <p>${escapeHtml(lic.assets)}</p>
  ${
    lic.models.length > 0
      ? `<div class="license-models"><strong>上游模型（登记在案）</strong><ul>${lic.models.map((m) => `<li>${escapeHtml(m)}</li>`).join('')}</ul></div>`
      : ''
  }
</div>`;
}

function renderInspector(): void {
  const entry = currentEntry();
  const cfg = state.config;
  if (!entry || !cfg) {
    inspector.innerHTML = `<div class="insp-empty">选择模板后，在这里调整名称、外观、玩法选项并导出。</div>`;
    return;
  }
  const adapter = adapters[entry.engine];
  const is3d = entry.engine === '3d';
  const lic = adapter.getLicenseInfo(entry);
  const taglineMax = is3d ? 40 : 32;
  const taglineLabel = is3d ? '副标题' : '标语';
  inspector.innerHTML = /* html */ `
<header class="insp-head">
  <div>
    <h2>配置</h2>
    <code class="insp-id">${escapeHtml(entry.id)}</code>
  </div>
  <span class="engine-pill engine-pill--${entry.engine}">${escapeHtml(adapter.label)}</span>
</header>
<div class="insp-scroll">
  <div id="validation" class="validation" hidden></div>

  <section class="insp-block">
    <h3>品牌</h3>
    <label class="field">
      <span class="field-label">游戏名称 <em id="len-name"></em></span>
      <input id="f-name" type="text" maxlength="20" autocomplete="off" spellcheck="false" value="${escapeHtml(cfg.name)}" />
    </label>
    <label class="field">
      <span class="field-label">${taglineLabel} <em id="len-tagline"></em></span>
      <input id="f-tagline" type="text" maxlength="${taglineMax}" autocomplete="off" spellcheck="false" value="${escapeHtml(cfg.tagline)}" />
    </label>
    ${
      is3d
        ? ''
        : `<label class="field">
      <span class="field-label">简介 <em id="len-desc"></em></span>
      <textarea id="f-desc" rows="2" maxlength="90">${escapeHtml(cfg.description ?? '')}</textarea>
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
    is3d
      ? ''
      : `<section class="insp-block" id="asset-tier-block">
    <h3>素材档位 <small>图片 · 音乐模块</small></h3>
    ${assetTierCards(entry, cfg.assetMode ?? 'standard')}
  </section>`
  }

  <section class="insp-block">
    <h3>玩法选项 <small>${entry.options.length} 项</small></h3>
    <div class="options">${entry.options.map((opt) => optionControl(opt, cfg.options[opt.key] ?? opt.default)).join('')}</div>
  </section>

  <section class="insp-block">
    <h3>导出</h3>
    <div class="export-btns" id="export-btns">
      ${adapter
        .exportFormats(entry)
        .map((f) => `<button type="button" class="export-btn" data-export="${f.form}">${escapeHtml(f.label)}<small>.${f.ext}</small></button>`)
        .join('')}
    </div>
    <p class="export-note">在本地浏览器内组装，不经过服务器；3D 导出附 licenses.html / licenses.json / README。</p>
    <div id="export-status" class="export-status" data-testid="export-status" hidden></div>
  </section>

  <section class="insp-block">
    <h3>许可</h3>
    ${licenseHtml(lic)}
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
  if (!s) return `<h3>制作档案 <small>GameSpec</small></h3><p class="spec-hint">正在读取制作档案…</p>`;
  return /* html */ `<h3>制作档案 <small>GameSpec · ${escapeHtml(s.schemaVersion)}</small></h3>
  <div class="spec-stats spec-stats--compact" data-testid="spec-stats">
    <span class="spec-stat spec-stat--ok"><b>${s.stats.verified}</b>已验证节点</span>
    <span class="spec-stat spec-stat--gap"><b>${s.stats.unverified + s.stats.missing}</b>未验证 / 缺失</span>
    <span class="spec-stat"><b>${s.stats.gatesPassed}/${s.stats.gates}</b>门禁通过</span>
    <span class="spec-stat"><b>${s.stats.assets}</b>素材</span>
  </div>
  <p class="spec-hint">节点 ${s.stats.nodes} 个（verified ${s.stats.verified} · unverified ${s.stats.unverified} · missing ${s.stats.missing}）· 门禁 ${s.stats.gates} 项，通过 ${s.stats.gatesPassed}${s.stats.gatesFailed ? ` / 失败 ${s.stats.gatesFailed}` : ''} · 未验证声明 ${s.unverified.length} 条</p>
  <div class="spec-actions">
    <button type="button" class="ghost-btn open-gamespec" data-testid="open-gamespec">查看完整制作档案（${s.nodes.length} 节点）</button>
    ${entry.engine === '3d' || s.stats.assets > 0 ? `<button type="button" class="ghost-btn" data-open-assets-app="${escapeHtml(entry.slug)}">在素材工坊查看 ${s.stats.assets} 件素材</button>` : ''}
  </div>`;
}

function refreshSpecBlock(): void {
  const entry = currentEntry();
  const el = inspector.querySelector<HTMLElement>('#spec-block');
  if (entry && el) el.innerHTML = specBlockInner(entry);
}

function refreshLengths(): void {
  const cfg = state.config;
  if (!cfg) return;
  const set = (id: string, value: string, max: number): void => {
    const el = inspector.querySelector<HTMLElement>(`#${id}`);
    if (el) el.textContent = `${Array.from(value).length}/${max}`;
  };
  set('len-name', cfg.name, 20);
  set('len-tagline', cfg.tagline, cfg.engine === '3d' ? 40 : 32);
  const desc = inspector.querySelector<HTMLElement>('#len-desc');
  if (desc) desc.textContent = `${Array.from(cfg.description ?? '').length}/90`;
}

function refreshValidation(): void {
  const entry = currentEntry();
  const cfg = state.config;
  if (!entry || !cfg) return;
  lastValidation = adapters[entry.engine].validateConfig(entry, cfg);
  const box = inspector.querySelector<HTMLElement>('#validation');
  if (box) {
    const items = [
      ...lastValidation.errors.map((e) => `<div class="v-item v-item--error">✕ ${escapeHtml(e.message)}</div>`),
      ...lastValidation.warnings.map((e) => `<div class="v-item v-item--warn">! ${escapeHtml(e.message)}</div>`),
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
  const optBtn = target.closest<HTMLButtonElement>('[data-opt-key]');
  if (optBtn) {
    const key = optBtn.dataset.optKey!;
    cfg.options[key] = numOrString(entry, key, optBtn.dataset.optValue ?? '');
    for (const b of inspector.querySelectorAll<HTMLButtonElement>(`[data-opt-key="${CSS.escape(key)}"]`)) b.classList.toggle('is-active', b === optBtn);
    onConfigChanged(260);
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
      return '达标';
    case 'warn':
      return '超软目标（仍可导出）';
    case 'fail':
      return '超出硬上限';
    default:
      return '无硬性上限';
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
    box.innerHTML = `<strong>导出失败</strong><span>${escapeHtml(error)}</span>`;
    return;
  }
  if (!result) {
    box.hidden = false;
    box.className = 'export-status';
    box.innerHTML = `<strong>正在导出…</strong><span>在本地浏览器内组装文件</span>`;
    return;
  }
  box.hidden = false;
  box.className = `export-status export-status--${result.tier}`;
  const names = result.files.map((f) => f.filename).join('、');
  box.innerHTML = /* html */ `<strong>已导出 ${escapeHtml(names)}</strong>
<span>${fmtBytes(result.totalBytes)} · 档位：${tierLabel(result.tier)}</span>
${result.budgetNote ? `<small>${escapeHtml(result.budgetNote)}</small>` : ''}
${(result.notes ?? []).map((n) => `<small>${escapeHtml(n)}</small>`).join('')}`;
}

async function runExport(form: ExportForm): Promise<void> {
  const entry = currentEntry();
  const cfg = state.config;
  if (!entry || !cfg || exporting) return;
  const adapter = adapters[entry.engine];
  if (!adapter.validateConfig(entry, cfg).ok) {
    toast('配置有误，先修正校验提示再导出', 'error');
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
    pushEvent({
      kind: 'export',
      title: `导出${adapter.exportFormats(entry).find((f) => f.form === form)?.label ?? form} · ${entry.title}`,
      detail: `${result.files.map((f) => f.filename).join('、')} · ${fmtBytes(result.totalBytes)} · ${tierLabel(result.tier)} · ${ms} ms`,
      status: result.tier === 'fail' ? 'fail' : result.tier === 'warn' ? 'warn' : 'ok',
    });
    toast(`已导出 ${result.files.map((f) => f.filename).join('、')}（${fmtBytes(result.totalBytes)}）`);
  } catch (err) {
    const message = errMsg(err);
    showExportStatus(null, message);
    document.body.dataset.exportState = 'error';
    pushEvent({ kind: 'error', title: `导出失败 · ${entry.title}`, detail: message, status: 'fail' });
    toast(`导出失败：${message}`, 'error');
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
  const rows: Array<[string, string]> = [['引擎', `${entry.engine.toUpperCase()} ${String(eng.version ?? '')} · ${String(eng.packageName ?? '')}`]];
  if (entry.engine === '2d') {
    rows.push(['内核', `${String(em.kernelFamily ?? '—')} · ${String(em.badge ?? '')}`]);
    rows.push(['运行时', entry.runtime ?? '—']);
    rows.push(['官方示例', entry.example ?? '—']);
    rows.push(['素材路线', String(eng.assetPolicy ? engineAssetPolicies['2d'] || '程序化原创' : '—')]);
  } else if (entry.engine === '3d') {
    rows.push(['内核', `${String(em.kernel ?? '—')} · ${String(em.cat ?? '')}${em.wave ? ` · ${String(em.wave)}` : ''} · ${String(em.form ?? '')}`]);
    rows.push(['镜头 / 钩子', `${String(em.camera ?? '—')} · ${String(em.hook ?? '—')}`]);
    rows.push(['调试钩子', String(em.debugHook ?? '—')]);
    rows.push(['导出产物', `.studio-bundles/${entry.slug}（app.js + app.css + manifest） + apps/${entry.slug}/dist`]);
  } else {
    // 后续扩展产线：通用兜底，仅展示目录里已有的元数据，不假设引擎内部结构
    const extra = Object.entries(em).filter(([, v]) => typeof v === 'string' || typeof v === 'number').slice(0, 4);
    for (const [k, v] of extra) rows.push([k, String(v)]);
    rows.push(['素材路线', engineAssetPolicies[entry.engine] || '—']);
  }
  rows.push(['许可', entry.license ? `代码 ${entry.license.code} · ${entry.license.assets}` : '代码 MIT · 程序化原创']);
  const spec = currentSpec();
  rows.push(
    spec
      ? ['制作档案', `节点 ${spec.stats.nodes}（verified ${spec.stats.verified} / unverified ${spec.stats.unverified} / missing ${spec.stats.missing}）· 门禁 ${spec.stats.gatesPassed}/${spec.stats.gates} 通过 · 素材 ${spec.stats.assets} 件 · 未验证声明 ${spec.unverified.length} 条`]
      : ['制作档案', '读取中…'],
  );
  return rows;
}

function gateMiniHtml(g: GameSpecGate): string {
  const tone = g.status === 'pass' ? 'ok' : g.status === 'fail' ? 'bad' : 'gap';
  return `<li class="gate-mini__item gate-mini__item--${tone}" data-gate-id="${escapeHtml(g.id)}"><i></i><b>${escapeHtml(g.name)}</b><span>${escapeHtml(g.detail)}</span></li>`;
}

function renderPipeline(): void {
  const entry = currentEntry();
  const spec = currentSpec();
  const hint = $<HTMLSpanElement>('#drawer-hint');
  hint.textContent = `本次会话 ${events.length} 条 · ${entry ? entry.title : '未选择模板'} · ${
    spec ? `GameSpec 节点 ${spec.stats.nodes} · 门禁 ${spec.stats.gatesPassed}/${spec.stats.gates} · 未验证 ${spec.unverified.length} 条` : '制作档案读取中…'
  }`;
  if (drawerBody.hidden) return;
  const eventsHtml =
    events.length === 0
      ? '<li class="ev ev--empty">还没有事件：选模板、改配置、导出都会记录在这里。</li>'
      : events
          .map(
            (ev) => `<li class="ev ev--${ev.status}"><span class="ev-time">${fmtTime(ev.at)}</span><span class="ev-dot"></span><span class="ev-body"><strong>${escapeHtml(ev.title)}</strong>${ev.detail ? `<small>${escapeHtml(ev.detail)}</small>` : ''}</span></li>`,
          )
          .join('');
  const factsHtml = entry
    ? factsFor(entry)
        .map(([k, v]) => `<div class="fact"><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`)
        .join('')
    : '<div class="fact"><dt>提示</dt><dd>选择模板后显示该模板的目录事实（内核 / 运行时 / 许可 / 产物路径）与制作档案摘要。</dd></div>';
  const specHtml = !entry
    ? ''
    : spec
      ? /* html */ `<div class="drawer-spec" id="drawer-spec" data-testid="drawer-spec">
    <h4>制作档案 <small>GameSpec · ${escapeHtml(spec.id)}@${escapeHtml(spec.version)}</small></h4>
    <div class="spec-stats spec-stats--compact">
      <span class="spec-stat spec-stat--ok"><b>${spec.stats.verified}</b>已验证</span>
      <span class="spec-stat spec-stat--gap"><b>${spec.stats.unverified + spec.stats.missing}</b>未验证 / 缺失</span>
      <span class="spec-stat"><b>${spec.stats.gatesPassed}/${spec.stats.gates}</b>门禁通过</span>
      <span class="spec-stat"><b>${spec.stats.assets}</b>素材</span>
    </div>
    <ul class="gate-mini">${spec.gates.map(gateMiniHtml).join('')}</ul>
    <div class="spec-actions">
      <button type="button" class="ghost-btn open-gamespec">查看完整制作档案</button>
      ${spec.engine === '3d' || spec.stats.assets > 0 ? `<button type="button" class="ghost-btn" data-open-assets-app="${escapeHtml(spec.slug)}">在素材工坊查看 ${spec.stats.assets} 件素材</button>` : ''}
    </div>
  </div>`
      : /* html */ `<div class="drawer-spec" id="drawer-spec" data-testid="drawer-spec"><h4>制作档案 <small>GameSpec</small></h4><p class="spec-hint">正在读取制作档案…</p></div>`;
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
  <td><b>${escapeHtml(g.name)}</b><code>${escapeHtml(g.id)}</code></td>
  <td>${escapeHtml(GATE_KIND_LABEL[g.kind] ?? g.kind)}</td>
  <td><span class="status-pill status-pill--${pill}">${GATE_STATUS_LABEL[g.status] ?? g.status}</span></td>
  <td class="spec-gate-detail">${escapeHtml(g.detail)}</td>
  <td><code class="spec-ev">${escapeHtml(g.evidence)}</code>${g.date ? `<small>${escapeHtml(g.date)}</small>` : ''}</td>
</tr>`;
}

function nodeCardHtml(n: GameSpecNode): string {
  const meta: string[] = [];
  if (n.tool) meta.push(`工具 ${n.tool}`);
  if (n.model) meta.push(`模型 ${n.model}`);
  if (n.seed !== null && n.seed !== undefined) meta.push(`seed ${n.seed}`);
  if (n.durationMs !== null) meta.push(`耗时 ${n.durationMs.toLocaleString('en-US')} ms`);
  if (n.license) meta.push(`许可 ${n.license}`);
  const prompt = n.prompt ? `<details class="spec-details spec-prompt"><summary>提示词 / 描述（${Array.from(n.prompt).length} 字）</summary><pre>${escapeHtml(n.prompt)}</pre></details>` : '';
  const outputs = n.outputs.length
    ? `<details class="spec-details"><summary>产物 ${n.outputs.length} 件</summary><ul class="spec-outs">${n.outputs
        .map((o) => `<li><code>${escapeHtml(o.path)}</code><small>${fmtBytes(o.bytes)}${o.sha256 ? ` · sha256 ${o.sha256.slice(0, 12)}…` : ''}${o.note ? ` · ${escapeHtml(o.note)}` : ''}</small></li>`)
        .join('')}</ul></details>`
    : '';
  const evidence = n.evidence.length ? `<div class="spec-node-ev">证据：${n.evidence.map((e) => `<code>${escapeHtml(e)}</code>`).join(' ')}</div>` : '';
  return `<article class="spec-node spec-node--${n.status}" data-node-id="${escapeHtml(n.id)}" data-stage="${n.stage}" data-status="${n.status}">
  <header class="spec-node-head"><span class="spec-node-title">${escapeHtml(n.title)}</span><span class="status-pill status-pill--${n.status === 'verified' ? 'ok' : 'gap'}">${SPEC_STATUS_LABEL[n.status] ?? n.status}</span></header>
  <div class="spec-node-meta">${meta.map((m) => `<span>${escapeHtml(m)}</span>`).join('')}</div>
  ${n.note ? `<p class="spec-node-note">${escapeHtml(n.note)}</p>` : ''}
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
  specHead.innerHTML = /* html */ `
<div class="spec-head-main">
  <div>
    <h2>制作档案 · ${escapeHtml(spec.title)} <span class="engine-pill engine-pill--${spec.engine}">${spec.engine.toUpperCase()}</span></h2>
    <code class="insp-id">${escapeHtml(spec.id)} · v${escapeHtml(spec.version)} · 引擎 ${escapeHtml(spec.engineVersion)} · ${escapeHtml(new Date(spec.generatedAt).toLocaleString('zh-CN', { hour12: false }))} 生成</code>
  </div>
  <div class="spec-stats" data-testid="spec-modal-stats">
    <span class="spec-stat spec-stat--ok"><b>${stats.verified}</b>已验证节点</span>
    <span class="spec-stat spec-stat--gap"><b>${stats.unverified}</b>未验证节点</span>
    <span class="spec-stat spec-stat--gap"><b>${stats.missing}</b>缺失节点</span>
    <span class="spec-stat"><b>${stats.gatesPassed}/${stats.gates}</b>门禁通过${stats.gatesFailed ? ` · 失败 ${stats.gatesFailed}` : ''}</span>
    <span class="spec-stat"><b>${stats.assets}</b>素材${stats.assets ? ` · ${fmtBytes(stats.assetsBytes)}` : ''}</span>
  </div>
  <button type="button" class="ghost-btn" id="spec-close">✕ 关闭</button>
</div>`;
  const byStage = SPEC_STAGE_ORDER.map((stage) => ({ stage, nodes: spec.nodes.filter((n) => n.stage === stage) })).filter((g) => g.nodes.length);
  const modelsHtml = spec.licenseSummary.models.length
    ? `<div class="spec-models"><h4>上游模型（零附加条件准入）</h4><ul>${spec.licenseSummary.models
        .map(
          (m) =>
            `<li><b>${escapeHtml(m.name)}</b> <code>${escapeHtml(m.token)}</code> · ${escapeHtml(m.license)} · <span class="status-pill status-pill--${m.decision === 'approved' ? 'ok' : 'gap'}">${m.decision === 'approved' ? '已批准' : escapeHtml(m.decision)}</span>${m.commercialUse ? ` · 商用 ${escapeHtml(m.commercialUse)}` : ''}${m.outputTerms ? ` · 输出 ${escapeHtml(m.outputTerms)}` : ''}</li>`,
        )
        .join('')}</ul></div>`
    : '';
  specBody.innerHTML = /* html */ `
<section class="spec-section">
  <h3>摘要与许可</h3>
  <p class="spec-summary">${escapeHtml(spec.summary)}</p>
  <dl class="facts spec-license-facts">
    <div class="fact"><dt>代码许可</dt><dd>${escapeHtml(spec.licenseSummary.code)}</dd></div>
    <div class="fact"><dt>素材许可</dt><dd>${escapeHtml(spec.licenseSummary.assets)}</dd></div>
    <div class="fact"><dt>对外口径</dt><dd>${escapeHtml(spec.licenseSummary.outbound)}</dd></div>
  </dl>
  ${modelsHtml}
</section>
<section class="spec-section spec-unverified">
  <h3>未验证边界 / 如实声明 <small>${spec.unverified.length} 条</small></h3>
  <ul>${spec.unverified.map((u) => `<li>${escapeHtml(u)}</li>`).join('')}</ul>
</section>
<section class="spec-section">
  <h3>门禁（gates） <small>${spec.gates.length} 项 · 通过 ${stats.gatesPassed} · 失败 ${stats.gatesFailed} · 未回放 ${spec.gates.filter((g) => g.status === 'unknown').length}</small></h3>
  <div class="spec-table-wrap"><table class="spec-table">
    <thead><tr><th>门禁</th><th>类型</th><th>状态</th><th>结果说明</th><th>证据 / 日期</th></tr></thead>
    <tbody>${spec.gates.map(gateRowHtml).join('')}</tbody>
  </table></div>
</section>
<section class="spec-section">
  <h3>制作节点（nodes） <small>${spec.nodes.length} 个 · 按阶段排序</small></h3>
  ${byStage.map((g) => `<div class="spec-stage"><h4>${escapeHtml(SPEC_STAGE_LABEL[g.stage] ?? g.stage)} <small>${escapeHtml(g.stage)} · ${g.nodes.length} 个</small></h4><div class="spec-stage-grid">${g.nodes.map(nodeCardHtml).join('')}</div></div>`).join('')}
</section>
<section class="spec-section">
  <h3>数据来源 <small>${spec.sources.length} 个事实源</small></h3>
  <ul class="spec-sources">${spec.sources.map((s) => `<li><span class="spec-src-role">${escapeHtml(s.role)}</span><code>${escapeHtml(s.path)}</code>${s.note ? `<small>${escapeHtml(s.note)}</small>` : ''}</li>`).join('')}</ul>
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
  if (ev.key === 'Escape' && !specModal.hidden) closeSpecModal();
});

// ---------------------------------------------------------------------------
// 选择模板
// ---------------------------------------------------------------------------
function selectEntry(id: string, opts: { silent?: boolean } = {}): void {
  const entry = entryById.get(id);
  if (!entry) return;
  const adapter = adapters[entry.engine];
  state.selectedId = id;
  state.config = adapter.getDefaultConfig(entry);
  if (entry.engine === '2d') document.body.dataset.activeAssetMode = state.config.assetMode ?? 'standard';
  else delete document.body.dataset.activeAssetMode;
  state.pipeline = null;
  if (!specModal.hidden) closeSpecModal();
  state.recent = [id, ...state.recent.filter((x) => x !== id)].slice(0, 8);
  savePersisted();
  // 如果当前筛选条件下看不到它，放宽筛选（例如从最近里点进来）
  if (!filteredEntries().some((e) => e.id === id)) {
    if (state.favOnly && !state.favorites.has(id)) state.favOnly = false;
    if (state.engineFilter !== 'all' && state.engineFilter !== entry.engine) state.engineFilter = 'all';
    state.category = 'all';
    state.query = '';
    searchInput.value = '';
  }
  renderEngineTabs();
  renderCategories();
  renderLibrary();
  scrollActiveIntoView();
  renderStageHead();
  renderInspector();
  stageEmpty.hidden = true;
  renderDeviceToggle();
  if (state.mode === 'workbench') history.replaceState(null, '', `#t=${encodeURIComponent(id)}`);
  void refreshPreview();
  void loadPipeline(entry);
  pushEvent({
    kind: 'select',
    title: `选择模板 · ${entry.title}`,
    detail: `${entry.id} · ${adapter.label} · 默认配置已载入`,
    status: 'ok',
  });
  if (!opts.silent) document.body.dataset.selectedId = id;
  document.body.dataset.selectedId = id;
}

// ---------------------------------------------------------------------------
// 素材工坊（Asset Forge）：1,455 件独立素材 · 筛选 / 搜索 / 预览 / 署名 / 下载
// ---------------------------------------------------------------------------
const AF_PAGE = 36;
const AF_ORIGIN_LABEL: Record<string, string> = { ai: 'AI 生成', blender: 'Blender 原创建模', procedural: '程序化原创' };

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
    <h4>素材独立成库</h4>
    <p>不挂在某个模板下：2D / 3D 共用、可单独下载。AI 生成与原创建模 <b>CC BY 4.0</b>（署名 SpecForge Contributors、注明是否改动）；程序化原创 <b>CC0 1.0</b>。</p>
    <p class="spec-hint">上游 ${cat.upstreamModels.length} 个模型全部零附加条件（无营收门槛 / 欧美可用 / 无输出限制）；已排除 ${cat.policy.excludedModels.length} 个模型：${cat.policy.excludedModels.map((m) => escapeHtml(m.name)).join('、')}。</p>
    <a class="ghost-btn af-attrib-all" href="${assetforgeAttributionUrl()}" download="SpecForge-ATTRIBUTION.md">↓ 全库署名清单 ATTRIBUTION.md</a>
  </div>`;
}

function renderAfFilters(): void {
  const cat = afState.catalog;
  if (!cat) {
    afFilters.innerHTML = '';
    return;
  }
  const c = cat.counts;
  const groups: string[] = [];
  groups.push(`<div class="af-filter-group"><h4>类别</h4><div class="af-chips">${afChip('kind', 'all', '全部', c.published)}${cat.kinds.map((k) => afChip('kind', k.id, k.label, c.byKind[k.id] ?? 0)).join('')}</div></div>`);
  groups.push(
    `<div class="af-filter-group"><h4>类型</h4><div class="af-chips">${afChip('type', 'all', '全部类型', c.published)}${cat.types
      .filter((t) => (c.byType[t.id] ?? 0) > 0)
      .map((t) => afChip('type', t.id, t.label, c.byType[t.id] ?? 0))
      .join('')}</div></div>`,
  );
  const videoAssets = cat.assets.filter((a) => a.type === 'video');
  if (videoAssets.length > 0) {
    const slotCount = (id: string): number => videoAssets.filter((a) => a.sourceId === id).length;
    groups.push(`<div class="af-filter-group"><h4>过场视频槽位</h4><div class="af-chips">${afChip('videoSlot', 'all', '全部视频', videoAssets.length)}${AF_VIDEO_SLOTS.filter((sl) => slotCount(sl.id) > 0).map((sl) => afChip('videoSlot', sl.id, sl.label, slotCount(sl.id))).join('')}</div></div>`);
  }
  groups.push(`<div class="af-filter-group"><h4>对外许可</h4><div class="af-chips">${afChip('license', 'all', '全部', c.published)}${Object.values(cat.licenses).map((l) => afChip('license', l.id, l.label, c.byLicense[l.id] ?? 0)).join('')}</div></div>`);
  groups.push(
    `<div class="af-filter-group"><h4>来源</h4><div class="af-chips">${afChip('origin', 'all', '全部', c.published)}${['ai', 'blender', 'procedural'].map((o) => afChip('origin', o, AF_ORIGIN_LABEL[o]!, c.byOrigin[o] ?? 0)).join('')}</div></div>`,
  );
  const afAppCount = (slug: string): number => {
    const sel = entryBySlug.get(slug);
    return Object.values(cat.assets).filter((a) => a.app === slug || (sel && a.usedBy.includes(sel.id))).length;
  };
  const appOpts = [`<option value="all">全部模板（${Object.keys(cat.apps).length} 个）</option>`, ...Object.values(cat.apps).map((ap) => `<option value="${escapeHtml(ap.slug)}"${afState.app === ap.slug ? ' selected' : ''}>${escapeHtml(ap.title)}（${afAppCount(ap.slug)}）</option>`)].join('');
  groups.push(`<div class="af-filter-group"><h4>来源模板</h4><select id="af-app-select" class="af-select" aria-label="按来源模板筛选">${appOpts}</select></div>`);
  afFilters.innerHTML = groups.join('');
  renderAfPolicy();
}

function renderAfHead(): void {
  const cat = afState.catalog;
  afHead.innerHTML = /* html */ `<div class="stage-titles">
  <h1>素材工坊<span class="stage-cat">Asset Forge</span></h1>
  <p class="stage-tagline">独立素材库 · 2D / 3D 共用 · 可单独下载 · ${cat ? `${cat.counts.published.toLocaleString('en-US')} 件 / ${fmtBytes(cat.counts.bytes)}` : '读取目录中…'}</p>
</div>${
    cat
      ? `<div class="stage-extra" title="对外许可口径">CC BY 4.0 ${cat.counts.byLicense['CC-BY-4.0'] ?? 0} 件 · CC0 1.0 ${cat.counts.byLicense['CC0-1.0'] ?? 0} 件</div>`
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
  return `<button type="button" class="af-card${active ? ' is-active' : ''}" data-asset-id="${escapeHtml(a.id)}" data-kind="${a.kind}" data-type="${a.type}" data-video-slot="${a.type === 'video' ? escapeHtml(a.sourceId) : ''}" title="${escapeHtml(a.note.slice(0, 180))}">
  <span class="af-thumb af-thumb--${a.kind}">${afThumbHtml(a)}</span>
  <span class="af-card-text">
    <span class="af-card-title">${escapeHtml(a.title)}</span>
    <span class="af-card-meta"><i class="af-type">${escapeHtml(a.typeLabel)}</i><span class="af-lic af-lic--${a.license === 'CC-BY-4.0' ? 'by' : 'cc0'}">${licShort(a.license)}</span><span>${fmtBytes(a.bytes)}</span></span>
  </span>
</button>`;
}

function renderAfGrid(): void {
  const cat = afState.catalog;
  renderAfHead();
  if (!cat) {
    afCount.textContent = afState.loadError ? '素材目录读取失败' : '素材工坊 · 读取中…';
    afGrid.innerHTML = `<div class="list-empty af-empty">${afState.loadError ? '素材目录读取失败：确认已运行 npm run assetforge:build，并通过 vite dev / preview 打开。' : '正在读取素材工坊目录…'}</div>`;
    afMoreBtn.hidden = true;
    return;
  }
  const list = filteredAssets();
  afCount.textContent = `${list.length.toLocaleString('en-US')} / ${cat.counts.published.toLocaleString('en-US')} 件素材`;
  document.body.dataset.afFiltered = String(list.length);
  document.body.dataset.afApp = afState.app === 'all' ? '' : afState.app;
  if (list.length === 0) {
    afGrid.innerHTML = `<div class="list-empty af-empty">没有匹配的素材。<br />换个关键词，或清空筛选。</div>`;
    afGrid.dataset.shown = '0';
    afMoreBtn.hidden = true;
    return;
  }
  const shown = list.slice(0, afState.limit);
  afGrid.innerHTML = shown.map(afCardHtml).join('');
  afGrid.dataset.shown = String(shown.length);
  afMoreBtn.hidden = list.length <= afState.limit;
  afMoreBtn.textContent = `显示更多（还有 ${(list.length - afState.limit).toLocaleString('en-US')} 件）`;
}

function afLicenseBadge(a: AssetRecord): string {
  return a.license === 'CC-BY-4.0' ? '<span class="af-lic af-lic--by">CC BY 4.0 · 需署名</span>' : '<span class="af-lic af-lic--cc0">CC0 1.0 · 无需署名</span>';
}

function afPreviewHtml(a: AssetRecord): string {
  if (a.kind === 'image') return `<div class="af-preview af-preview--image"><img src="${escapeHtml(a.url)}" alt="${escapeHtml(a.title)}" decoding="async" /></div>`;
  if (a.kind === 'audio') {
    return `<div class="af-preview af-preview--audio"><span class="af-preview-glyph">${a.type === 'bgm' ? '♫' : '♪'}</span><audio controls preload="metadata" src="${escapeHtml(a.url)}"></audio><small>${a.type === 'bgm' ? '背景音乐（MP3）' : '程序化音效（MP3）'} · 点击播放</small></div>`;
  }
  if (a.kind === 'video') {
    const videoLabel =
      a.sourceId === 'intro-master'
        ? '片头高清母版（MP4 · H.264 1280×592 · 无音轨）'
        : a.sourceId === 'outro'
          ? '片尾视频（MP4 · H.264 832×384 · 无音轨）'
          : a.sourceId === 'transition'
            ? '开局转场视频（MP4 · H.264 832×384 · 无音轨）'
            : '片头视频（MP4 · H.264 832×384 · 无音轨）';
    return `<div class="af-preview af-preview--video"><video controls muted playsinline preload="metadata" src="${escapeHtml(a.url)}"></video><small>${videoLabel} · 点击播放</small></div>`;
  }
  return `<div class="af-preview af-preview--model"><span class="af-preview-glyph">◆</span><strong>${escapeHtml(a.title)}.glb</strong><small>3D 模型原文件 · glTF 二进制（${fmtBytes(a.bytes)}）</small><button type="button" class="ghost-btn" data-open-template="${escapeHtml(a.usedBy[0] ?? `3d:${a.app}`)}">到 3D 模板查看渲染效果 →</button></div>`;
}

function renderAfInspector(): void {
  const cat = afState.catalog;
  if (!cat) {
    afInspector.innerHTML = `<div class="insp-empty">${afState.loadError ? '素材目录读取失败。' : '正在读取素材工坊目录…'}</div>`;
    return;
  }
  const a = afState.selectedId ? cat.assets.find((x) => x.id === afState.selectedId) : undefined;
  if (!a) {
    afInspector.innerHTML = /* html */ `<div class="insp-empty af-insp-empty">
  <h2>素材工坊</h2>
  <p>${cat.counts.published.toLocaleString('en-US')} 件素材已独立成库：图片 ${cat.counts.byKind.image ?? 0} · 3D 模型 ${cat.counts.byKind.model ?? 0} · 音乐与音效 ${cat.counts.byKind.audio ?? 0} · 过场视频 ${cat.counts.byKind.video ?? 0}（片头轻量 / 片头母版 / 片尾 / 开局转场）。</p>
  <p>点中间任意素材卡片查看大图 / 试听、上游模型与提示词，并下载原文件与署名文本。</p>
  <ul class="af-legend">${Object.values(cat.licenses).map((l) => `<li><b>${escapeHtml(l.label)}</b> ${escapeHtml(l.summary)}</li>`).join('')}</ul>
</div>`;
    return;
  }
  const tokens = a.aiModels.map((m) => `<span class="af-token" title="${escapeHtml(m.token)}">${escapeHtml(m.name)} <em>${escapeHtml(m.license)}</em></span>`).join('');
  afInspector.innerHTML = /* html */ `
<header class="insp-head">
  <div>
    <h2>${escapeHtml(a.title)}</h2>
    <code class="insp-id">${escapeHtml(a.id)}</code>
  </div>
  <div class="af-head-pills">${afLicenseBadge(a)}<span class="engine-pill engine-pill--${a.engine}">${a.engine === '2d' ? '2D' : '3D'}</span></div>
</header>
<div class="insp-scroll">
  ${afPreviewHtml(a)}
  <p class="af-note">${escapeHtml(a.note)}</p>
  <div class="af-downloads">
    <a class="export-btn af-download" href="${escapeHtml(a.url)}" download="${escapeHtml(a.file.split('/').pop() ?? a.title)}" data-testid="af-download">↓ 下载原文件<small>${fmtBytes(a.bytes)}</small></a>
    ${a.loop2d ? `<a class="export-btn af-download" href="${escapeHtml(a.loop2d.url)}" download="${escapeHtml(a.loop2d.file.split('/').pop() ?? a.title)}" data-testid="af-download-loop2d">↓ 下载 2D 循环母带<small>${fmtBytes(a.loop2d.bytes)} · 派生</small></a>` : ''}
    <button type="button" class="ghost-btn" data-af-action="download-attrib">↓ 下载署名 .txt</button>
  </div>

  <section class="insp-block">
    <h3>署名文本 <small>${a.license === 'CC-BY-4.0' ? '使用时请保留' : '无需署名，欢迎自愿保留'}</small></h3>
    <textarea id="af-attribution" class="af-attrib" rows="4" readonly>${escapeHtml(a.attribution)}</textarea>
    <div class="spec-actions"><button type="button" class="ghost-btn" data-af-action="copy-attrib">复制署名</button></div>
  </section>

  <section class="insp-block">
    <h3>元信息</h3>
    <dl class="facts af-facts">
      <div class="fact"><dt>类型</dt><dd>${escapeHtml(a.kindLabel)} · ${escapeHtml(a.typeLabel)}</dd></div>
      <div class="fact"><dt>来源模板</dt><dd>${escapeHtml(a.appTitle)}（${escapeHtml(a.engine)}:${escapeHtml(a.app)}）</dd></div>
      <div class="fact"><dt>创作方式</dt><dd>${escapeHtml(a.originLabel)}</dd></div>
      <div class="fact"><dt>工具</dt><dd>${escapeHtml(a.tool)}</dd></div>
      ${a.model ? `<div class="fact"><dt>${a.origin === 'blender' ? '源文件' : '模型'}</dt><dd>${escapeHtml(a.model)}</dd></div>` : ''}
      <div class="fact"><dt>对外许可</dt><dd>${escapeHtml(cat.licenses[a.license].label)} · ${escapeHtml(a.licenseUrl)}</dd></div>
      <div class="fact"><dt>上游许可</dt><dd>${escapeHtml(a.upstreamLicense)}（零附加条件）</dd></div>
      <div class="fact"><dt>文件</dt><dd><code>${escapeHtml(a.file)}</code></dd></div>
      <div class="fact"><dt>大小</dt><dd>${a.bytes.toLocaleString('en-US')} 字节 · ${fmtBytes(a.bytes)}</dd></div>
      <div class="fact"><dt>sha256</dt><dd><code>${escapeHtml(a.sha256)}</code></dd></div>
      ${a.loop2d ? `<div class="fact"><dt>2D 循环母带</dt><dd>${fmtBytes(a.loop2d.bytes)} · ${a.loop2d.crossfadeSec}s 等功率交叠 · <code>${escapeHtml(a.loop2d.file)}</code><br>${escapeHtml(a.loop2d.attributionNote)}</dd></div>` : ''}
      ${a.createdAt ? `<div class="fact"><dt>创建日期</dt><dd>${escapeHtml(a.createdAt)}</dd></div>` : ''}
    </dl>
  </section>

  ${a.aiModels.length ? `<section class="insp-block"><h3>上游模型 <small>均为零附加条件许可</small></h3><div class="af-tokens">${tokens}</div></section>` : ''}
  ${a.prompt ? `<section class="insp-block"><h3>提示词 <small>${a.seed !== null ? `seed ${a.seed}` : ''}</small></h3><pre class="af-prompt">${escapeHtml(a.prompt)}</pre></section>` : ''}
  ${a.workflow ? `<section class="insp-block"><h3>工作流 / 脚本</h3><code class="af-path">${escapeHtml(a.workflow)}</code></section>` : ''}

  <section class="insp-block">
    <h3>使用方</h3>
    <p class="spec-hint">当前被以下模板引用：${a.usedBy.map((u) => `<code>${escapeHtml(u)}</code>`).join(' ')}。2D / 3D 共用同一素材库，后续新增产线只需在 usedBy 追加。</p>
    <div class="spec-actions"><button type="button" class="ghost-btn" data-open-template="${escapeHtml(a.usedBy[0] ?? `${a.engine}:${a.app}`)}">在 ${a.engine === '2d' ? '2D' : '3D'} 模板中打开「${escapeHtml(a.appTitle)}」→</button></div>
  </section>
</div>`;
}

function attributionTxt(a: AssetRecord): string {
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

async function handleAfAction(action: string): Promise<void> {
  const a = afState.catalog?.assets.find((x) => x.id === afState.selectedId);
  if (!a) return;
  if (action === 'download-attrib') {
    const name = `${a.app}-${a.sourceId}-LICENSE.txt`;
    downloadFile(name, textEncoder.encode(attributionTxt(a)), 'text/plain;charset=utf-8');
    toast(`已下载署名文本 ${name}`);
  } else if (action === 'copy-attrib') {
    try {
      await navigator.clipboard.writeText(a.attribution);
      document.body.dataset.afCopy = 'clipboard';
      toast('署名文本已复制');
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
      toast(ok ? '署名文本已复制' : '复制失败：请手动选择文本框内容复制', ok ? 'ok' : 'error');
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
  afGrid.querySelector<HTMLElement>('.af-card.is-active')?.scrollIntoView({ block: 'nearest' });
  pushEvent({ kind: 'select', title: `素材 · ${a.title}`, detail: `${a.id} · ${a.typeLabel} · ${licShort(a.license)} · ${fmtBytes(a.bytes)}`, status: 'ok' });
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
  for (const sel of ['.engine-tabs', '#fav-toggle']) {
    const el = app.querySelector<HTMLElement>(sel);
    if (el) el.hidden = mode !== 'workbench';
  }
  if (changed) {
    searchInput.value = mode === 'assets' ? afState.query : state.query;
    searchInput.placeholder = mode === 'assets' ? '搜索素材 / 模板 / 提示词 / 上游模型…' : '搜索模板 / 标签 / 内核…';
    window.clearTimeout(searchTimer);
  }
  if (mode === 'assets') {
    if (!opts.silent) history.replaceState(null, '', afState.selectedId ? `#a=${encodeURIComponent(afState.selectedId)}` : '#assets');
    void ensureAssetCatalog().then(() => {
      if (state.mode === 'assets') renderAfAll();
    });
    renderAfAll();
  } else {
    if (!opts.silent) history.replaceState(null, '', state.selectedId ? `#t=${encodeURIComponent(state.selectedId)}` : '#');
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
  const target = ev.target as HTMLElement;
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
      setMode('workbench');
      if (id !== state.selectedId) selectEntry(id);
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
  const engineTab = target.closest<HTMLButtonElement>('.engine-tab');
  if (engineTab) {
    state.engineFilter = engineTab.dataset.engine as EngineFilter;
    state.category = 'all';
    renderLibrary();
    return;
  }
  const catChip = target.closest<HTMLButtonElement>('.cat-chip');
  if (catChip) {
    state.category = catChip.dataset.category ?? 'all';
    renderLibrary();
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
    if (id !== state.selectedId) selectEntry(id);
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
  favToggle.classList.toggle('is-active', state.favOnly);
  favToggle.setAttribute('aria-pressed', String(state.favOnly));
  favToggle.textContent = state.favOnly ? '★ 只看收藏' : '☆ 只看收藏';
  renderLibrary();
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
  }, 120);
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
  if (id !== state.selectedId && entryById.has(id)) selectEntry(id);
});

// 预览 iframe 自适应缩放
new ResizeObserver(() => layoutDevice()).observe(stageEl);

// ---------------------------------------------------------------------------
// 启动
// ---------------------------------------------------------------------------
document.body.dataset.ready = '1';
document.body.dataset.catalogCount = String(entries.length);
renderEngineTabs();
renderLibrary();
renderDeviceToggle();
renderPipeline();
// 顶栏「素材工坊」徽标预取：本地 2 MB 目录，进素材工坊即可秒开
void ensureAssetCatalog();

const assetHashMatch = /^#a=(.+)$/.exec(location.hash);
const templateHashMatch = /#t=([^&]+)/.exec(location.hash);
const initialId = (templateHashMatch && entryById.has(decodeURIComponent(templateHashMatch[1]!)) ? decodeURIComponent(templateHashMatch[1]!) : null) ?? persisted.lastId ?? entries[0]!.id;
if (location.hash === '#assets' || assetHashMatch) {
  setMode('assets', { silent: true });
  renderLibrary();
  selectEntry(initialId, { silent: true });
  if (assetHashMatch) {
    const assetId = decodeURIComponent(assetHashMatch[1]!);
    void ensureAssetCatalog().then(() => {
      if (afState.catalog?.assets.some((a) => a.id === assetId)) selectAsset(assetId, { silent: true });
    });
  }
} else {
  document.body.dataset.mode = 'workbench';
  selectEntry(initialId, { silent: true });
}

// 供 e2e / 调试读取（只读快照）
declare global {
  interface Window {
    __SPECFORGE__?: {
      catalogCounts: CatalogFile['counts'];
      snapshot: () => {
        selectedId: string | null;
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
