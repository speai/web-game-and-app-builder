/**
 * 应用工坊工作台：目录筛选 / 顶部一级标签 / 左侧两级筛选 / URL 与持久化状态 的纯函数层。
 * 不依赖 DOM，供 main.ts 与 vitest 单测共用。
 */
import type { AppFamily, CatalogEntry, CatalogFile } from '../../../packages/engine-adapters/src/types';

export type KindFilter = 'games' | 'apps';
export type RuntimeFilter = 'all' | '2d' | '3d';

export const APP_FAMILY_ORDER: readonly AppFamily[] = ['tool', 'learning', 'marketing', 'showcase', 'creative', 'data', 'generator', 'play', 'ritual', 'sim'];
export const APP_FAMILY_FALLBACK: Record<string, { label: string; labelEn: string }> = {
  tool: { label: '工具', labelEn: 'Tools' },
  learning: { label: '学习', labelEn: 'Learning' },
  marketing: { label: '活动与营销', labelEn: 'Events & Marketing' },
  showcase: { label: '展示', labelEn: 'Showcase' },
  creative: { label: '创意生活', labelEn: 'Creative & Life' },
  data: { label: '数据', labelEn: 'Data' },
  generator: { label: '生成器', labelEn: 'Generators' },
  play: { label: '奇趣互动', labelEn: 'Curio Play' },
  ritual: { label: '生活仪式', labelEn: 'Daily Ritual' },
  sim: { label: '模拟沙盘', labelEn: 'Sandbox & Sim' },
};
export const CAPABILITY_ORDER: readonly string[] = [
  'offline',
  'pwa',
  'audio',
  'image-export',
  'svg-export',
  'audio-export',
  'storage',
  'share-link',
  'csv-export',
  'json-export',
  'json-import',
  'file-import',
  'webm-export',
  'midi-export',
  'print',
];
export const CAPABILITY_LABELS: Record<string, { label: string; labelEn: string }> = {
  offline: { label: '可离线', labelEn: 'Works offline' },
  pwa: { label: 'PWA 安装', labelEn: 'Installable PWA' },
  audio: { label: '声音', labelEn: 'Audio' },
  'image-export': { label: '可导出图片', labelEn: 'Image export' },
  'svg-export': { label: '可导出 SVG', labelEn: 'SVG export' },
  'audio-export': { label: '可导出音频', labelEn: 'Audio export' },
  storage: { label: '本地存储', labelEn: 'Local storage' },
  'share-link': { label: '分享链接', labelEn: 'Share link' },
  'csv-export': { label: '可导出 CSV', labelEn: 'CSV export' },
  'json-export': { label: '可导出 JSON', labelEn: 'JSON export' },
  'json-import': { label: '可导入 JSON', labelEn: 'JSON import' },
  'file-import': { label: '可导入本地文件', labelEn: 'File import' },
  'webm-export': { label: '可导出视频（WebM）', labelEn: 'WebM video export' },
  'midi-export': { label: '可导出 MIDI', labelEn: 'MIDI export' },
  print: { label: '可打印 / 导出 PDF', labelEn: 'Print / PDF' },
};

/** 按心情 / 场景开始的快捷入口：映射到家族与标签（数据驱动，不硬编码条目列表）。 */
export interface SceneOption {
  id: string;
  label: string;
  labelEn: string;
  icon: string;
  families: string[];
  tags: string[];
  caps: string[];
}
export const SCENES: readonly SceneOption[] = [
  { id: 'zone-out', label: '想发呆', labelEn: 'Zone out', icon: '☁', families: ['ritual', 'sim', 'play'], tags: ['放松', '墨', '呼吸', '声波', '梦境'], caps: [] },
  { id: 'create', label: '想搞点创作', labelEn: 'Make something', icon: '✎', families: ['creative', 'generator'], tags: ['创作', '绘图', '生成', '文字'], caps: [] },
  { id: 'learn', label: '想学点东西', labelEn: 'Learn a thing', icon: '◈', families: ['learning'], tags: [], caps: [] },
  { id: 'mischief', label: '想整点活', labelEn: 'Cause mischief', icon: '✺', families: ['play'], tags: ['幽默', '派对', '造词', '社死', '怪兽', '整活'], caps: [] },
  { id: 'record', label: '记录今天', labelEn: 'Log today', icon: '◷', families: ['ritual', 'data'], tags: ['今天', '心情', '愿望', '句子', '成分表', '电影票'], caps: [] },
  { id: 'meeting', label: '开个会', labelEn: 'Run a meeting', icon: '▤', families: ['tool'], tags: ['会议', '日程', '决策', '公文'], caps: [] },
  { id: 'party', label: '办一场聚会', labelEn: 'Throw a party', icon: '❂', families: ['marketing'], tags: ['派对', '邀请', '活动', '徽章'], caps: [] },
  { id: 'promo', label: '给游戏做宣传', labelEn: 'Promote a game', icon: '▣', families: ['marketing', 'showcase'], tags: ['press kit', '媒体包', '宣传', '展示', '封面'], caps: [] },
];
export const SCENE_MAP = new Map(SCENES.map((s) => [s.id, s] as const));
export function matchesScene(e: CatalogEntry, sceneId: string): boolean {
  if (!sceneId || sceneId === 'all') return true;
  const s = SCENE_MAP.get(sceneId);
  if (!s) return true;
  if (s.families.includes(entryFamily(e))) return true;
  const hay = `${e.title} ${e.tags?.join(' ') ?? ''} ${e.summary}`.toLowerCase();
  return s.tags.some((t) => hay.includes(t.toLowerCase()));
}

export const DEFAULT_GAME_ID = '2d:2048';

export interface WorkbenchState {
  kindFilter: KindFilter;
  runtimeFilter: RuntimeFilter;
  familyFilter: string;
  categoryId: string | null;
  capabilities: string[];
  query: string;
  favOnly: boolean;
  /** 场景入口（想发呆 / 想整点活…），空或 all 表示不限。 */
  scene?: string;
}

export interface PrimaryOption {
  id: string;
  label: string;
  labelEn: string;
  count: number;
}
export interface CategoryOption {
  id: string;
  label: string;
  labelEn: string;
  count: number;
}
export interface CapabilityOption {
  key: string;
  label: string;
  labelEn: string;
  count: number;
}

export interface PersistedWorkbench {
  kindFilter: KindFilter;
  lastByTab: { games?: string; apps?: string };
  runtimeFilter: RuntimeFilter;
  familyFilter: string;
  categoryByRuntime: { all?: string | null; '2d'?: string | null; '3d'?: string | null };
  capabilities: string[];
  favOnly: boolean;
}

export interface ParsedWorkbenchUrl {
  explicitTab: boolean;
  kindFilter: KindFilter;
  runtimeFilter: RuntimeFilter;
  familyFilter: string;
  categoryId: string | null;
  capabilities: string[];
  query: string;
  favOnly: boolean;
  selectedId: string | null;
}

export function entryKind(e: Pick<CatalogEntry, 'engine' | 'appKind'>): KindFilter {
  if (e.appKind === 'app') return 'apps';
  if (e.appKind === 'game') return 'games';
  return e.engine === '2d' || e.engine === '3d' ? 'games' : 'apps';
}

export function entryFamily(e: CatalogEntry): string {
  if (e.appFamily) return e.appFamily;
  return entryKind(e) === 'games' ? 'game' : 'tool';
}

export function entryCapabilities(e: CatalogEntry): string[] {
  return Array.isArray(e.capabilities) ? e.capabilities : [];
}

export function tabCounts(entries: readonly CatalogEntry[]): { games: number; apps: number } {
  const out = { games: 0, apps: 0 };
  for (const e of entries) out[entryKind(e)] += 1;
  return out;
}

export function kindLabel(kind: KindFilter, lang: 'zh' | 'en'): string {
  if (lang === 'en') return kind === 'games' ? 'Games' : 'Apps';
  return kind === 'games' ? '游戏' : '应用';
}

export function entriesForTab(entries: readonly CatalogEntry[], kind: KindFilter): CatalogEntry[] {
  return entries.filter((e) => entryKind(e) === kind);
}

/** 左侧第一级：游戏 = 全部游戏 / 2D / 3D 旗舰；应用 = 全部应用 + 10 个家族（计数为 0 也保留，用于空态引导）。 */
export function primaryOptions(entries: readonly CatalogEntry[], kind: KindFilter): PrimaryOption[] {
  const pool = entriesForTab(entries, kind);
  if (kind === 'games') {
    return [
      { id: 'all', label: '全部游戏', labelEn: 'All games', count: pool.length },
      { id: '2d', label: '2D', labelEn: '2D', count: pool.filter((e) => e.engine === '2d').length },
      { id: '3d', label: '3D 旗舰', labelEn: '3D Flagship', count: pool.filter((e) => e.engine === '3d').length },
    ];
  }
  const counts = new Map<string, number>();
  for (const e of pool) {
    const f = entryFamily(e);
    counts.set(f, (counts.get(f) ?? 0) + 1);
  }
  const opts: PrimaryOption[] = [{ id: 'all', label: '全部应用', labelEn: 'All apps', count: pool.length }];
  for (const f of APP_FAMILY_ORDER) {
    const fb = APP_FAMILY_FALLBACK[f] ?? { label: f, labelEn: f };
    opts.push({ id: f, label: fb.label, labelEn: fb.labelEn, count: counts.get(f) ?? 0 });
  }
  return opts;
}

/** 左侧第二级（游戏）：题材芯片，按当前 runtime 过滤后的池子分组；键为稳定 category.id。 */
export function categoryOptions(entries: readonly CatalogEntry[], runtimeFilter: RuntimeFilter = 'all'): CategoryOption[] {
  const pool = entriesForTab(entries, 'games').filter((e) => runtimeFilter === 'all' || e.engine === runtimeFilter);
  const map = new Map<string, CategoryOption>();
  for (const e of pool) {
    const id = e.category?.id ?? '';
    if (!id) continue;
    const hit = map.get(id);
    if (hit) hit.count += 1;
    else map.set(id, { id, label: e.category.label, labelEn: e.category.labelEn ?? e.category.label, count: 1 });
  }
  return [...map.values()];
}

/** 应用能力筛选：只列目录中真实出现过的能力；按固定顺序。 */
export function capabilityOptions(entries: readonly CatalogEntry[]): CapabilityOption[] {
  const pool = entriesForTab(entries, 'apps');
  const counts = new Map<string, number>();
  for (const e of pool) {
    for (const cap of entryCapabilities(e)) counts.set(cap, (counts.get(cap) ?? 0) + 1);
  }
  const known = CAPABILITY_ORDER.filter((k) => counts.has(k));
  const extras = [...counts.keys()].filter((k) => !CAPABILITY_ORDER.includes(k)).sort();
  return [...known, ...extras].map((key) => {
    const lab = CAPABILITY_LABELS[key] ?? { label: key, labelEn: key };
    return { key, label: lab.label, labelEn: lab.labelEn, count: counts.get(key) ?? 0 };
  });
}

function haystack(e: CatalogEntry): string {
  const extras: string[] = [];
  if ((e.tags ?? []).some((t) => ['放松', '墨', '流体', '声波', '呼吸'].includes(t)) || e.slug === 'ink-observatory' || e.slug === 'cymatics-sand' || e.slug === 'breath-conductor') extras.push('解压 放松');
  if ((e.tags ?? []).some((t) => ['音乐', '声音', '声波', '节拍', '鼓机'].includes(t))) extras.push('声音 音乐');
  if (e.curioType === 'whimsy') extras.push('奇想 奇趣 怪 奇 好玩 curious whimsy');
  else if (e.curioType === 'clever') extras.push('巧用 巧思 clever');
  if (e.flagship) extras.push('招牌 镇店 flagship signature');
  return [
    e.title,
    e.titleEn ?? '',
    e.tagline,
    e.taglineEn ?? '',
    e.summary,
    e.summaryEn ?? '',
    e.slug,
    e.engine,
    e.category?.label ?? '',
    e.category?.labelEn ?? '',
    entryFamily(e),
    ...(Array.isArray(e.tags) ? e.tags : []),
    ...entryCapabilities(e),
    ...extras,
  ]
    .join('\n')
    .toLowerCase();
}

export function matchesQuery(e: CatalogEntry, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = haystack(e);
  return q.split(/\s+/).every((token) => hay.includes(token));
}

export interface FilterOptions {
  favorites?: ReadonlySet<string> | readonly string[];
}

/** 只负责“当前标签下哪些卡片可见”；不改变当前选中项。 */
export function filterEntries(entries: readonly CatalogEntry[], state: WorkbenchState, opts: FilterOptions = {}): CatalogEntry[] {
  const favSet = opts.favorites ? (opts.favorites instanceof Set ? opts.favorites : new Set(opts.favorites)) : null;
  const pool = entriesForTab(entries, state.kindFilter);
  return pool.filter((e) => {
    if (state.kindFilter === 'games') {
      if (state.runtimeFilter !== 'all' && e.engine !== state.runtimeFilter) return false;
      if (state.categoryId && (e.category?.id ?? '') !== state.categoryId) return false;
    } else {
      if (state.familyFilter !== 'all' && entryFamily(e) !== state.familyFilter) return false;
      if (state.scene && state.scene !== 'all' && !matchesScene(e, state.scene)) return false;
      if (state.capabilities.length) {
        const caps = new Set(entryCapabilities(e));
        if (!state.capabilities.every((c) => caps.has(c))) return false;
      }
    }
    if (state.favOnly && favSet && !favSet.has(e.id)) return false;
    if (!matchesQuery(e, state.query)) return false;
    return true;
  });
}

function isRuntime(v: unknown): v is RuntimeFilter {
  return v === 'all' || v === '2d' || v === '3d';
}
function isValidFamily(v: unknown): v is string {
  return typeof v === 'string' && APP_FAMILY_ORDER.includes(v as AppFamily);
}

/** 解析工作台 URL 查询参数；非法值静默回退，不信任外部输入。 */
export function parseWorkbenchUrl(search: string, entries: readonly CatalogEntry[]): ParsedWorkbenchUrl {
  const p = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const counts = tabCounts(entries);
  let explicitTab = false;
  let kindFilter: KindFilter = 'games';
  const rawTab = p.get('tab');
  if (rawTab === 'apps' && counts.apps > 0) {
    kindFilter = 'apps';
    explicitTab = true;
  } else if (rawTab === 'games') {
    kindFilter = 'games';
    explicitTab = true;
  }

  let runtimeFilter: RuntimeFilter = 'all';
  const rawRuntime = p.get('runtime');
  if (isRuntime(rawRuntime) && rawRuntime !== 'all') runtimeFilter = rawRuntime;

  let familyFilter = 'all';
  const rawFamily = p.get('family');
  if (isValidFamily(rawFamily)) familyFilter = rawFamily;

  const validCategories = new Set(categoryOptions(entries, 'all').map((c) => c.id));
  let categoryId: string | null = null;
  const rawCat = p.get('cat');
  if (rawCat && validCategories.has(rawCat)) categoryId = rawCat;

  const validCaps = new Set(capabilityOptions(entries).map((c) => c.key));
  const capabilities: string[] = [];
  const rawCap = p.get('cap');
  if (rawCap) {
    for (const part of rawCap.split(',')) {
      const k = part.trim();
      if (k && validCaps.has(k) && !capabilities.includes(k)) capabilities.push(k);
    }
  }

  let query = '';
  const rawQ = p.get('q');
  if (rawQ) query = Array.from(rawQ.replace(/\s+/g, ' ').trim()).slice(0, 80).join('');

  const favOnly = p.get('fav') === '1';

  let selectedId: string | null = null;
  const rawApp = p.get('app');
  if (rawApp) {
    const hit = entries.find((e) => e.id === rawApp);
    if (hit) {
      const k = entryKind(hit);
      if (!explicitTab) {
        if (k === 'apps' && counts.apps > 0) kindFilter = 'apps';
        else if (k === 'games') kindFilter = 'games';
      }
      if (k === kindFilter) selectedId = rawApp;
    }
  }

  // 标签与筛选互斥字段归一化：游戏只保留 runtime/cat，应用只保留 family/capabilities
  if (kindFilter === 'games') {
    familyFilter = 'all';
    capabilities.length = 0;
  } else {
    runtimeFilter = 'all';
    categoryId = null;
  }

  return { explicitTab, kindFilter, runtimeFilter, familyFilter, categoryId, capabilities, query, favOnly, selectedId };
}

/** 生成 URL 查询串（不带前导 ?）；只输出非默认值，保证默认工作台 URL 干净。 */
export function buildWorkbenchSearch(state: WorkbenchState, selectedId?: string | null, defaultSelectedId?: string | null): string {
  const p = new URLSearchParams();
  if (state.kindFilter === 'apps') p.set('tab', 'apps');
  if (state.kindFilter === 'games') {
    if (state.runtimeFilter !== 'all') p.set('runtime', state.runtimeFilter);
    if (state.categoryId) p.set('cat', state.categoryId);
  } else {
    if (state.familyFilter !== 'all') p.set('family', state.familyFilter);
    if (state.scene && state.scene !== 'all') p.set('scene', state.scene);
    if (state.capabilities.length) p.set('cap', state.capabilities.join(','));
  }
  const q = state.query.trim();
  if (q) p.set('q', q);
  if (state.favOnly) p.set('fav', '1');
  if (selectedId && selectedId !== defaultSelectedId) p.set('app', selectedId);
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** 清洗 localStorage 中的旧 / 新工作台状态；不抛异常、不信任字段类型。 */
export function mergePersisted(raw: unknown, entries: readonly CatalogEntry[]): PersistedWorkbench {
  const base: PersistedWorkbench = {
    kindFilter: 'games',
    lastByTab: {},
    runtimeFilter: 'all',
    familyFilter: 'all',
    categoryByRuntime: {},
    capabilities: [],
    favOnly: false,
  };
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const counts = tabCounts(entries);
  if (r.kindFilter === 'apps' && counts.apps > 0) base.kindFilter = 'apps';
  else if (r.kindFilter === 'games') base.kindFilter = 'games';
  if (isRuntime(r.runtimeFilter)) base.runtimeFilter = r.runtimeFilter;
  if (isValidFamily(r.familyFilter)) base.familyFilter = r.familyFilter;
  if (Array.isArray(r.capabilities)) {
    const validCaps = new Set(capabilityOptions(entries).map((c) => c.key));
    base.capabilities = r.capabilities.filter((c): c is string => typeof c === 'string' && validCaps.has(c));
    base.capabilities = [...new Set(base.capabilities)];
  }
  base.favOnly = r.favOnly === true;

  const lastByTab: { games?: string; apps?: string } = {};
  if (r.lastByTab && typeof r.lastByTab === 'object') {
    const lt = r.lastByTab as Record<string, unknown>;
    for (const k of ['games', 'apps'] as const) {
      const id = lt[k];
      if (typeof id === 'string') {
        const hit = entries.find((e) => e.id === id);
        if (hit && entryKind(hit) === k) lastByTab[k] = id;
      }
    }
  }
  // 旧版本只有 lastId → 迁移到对应标签
  if (typeof r.lastId === 'string') {
    const hit = entries.find((e) => e.id === r.lastId);
    if (hit) {
      const k = entryKind(hit);
      if (!lastByTab[k]) lastByTab[k] = hit.id;
    }
  }
  base.lastByTab = lastByTab;

  const catBy: { all?: string | null; '2d'?: string | null; '3d'?: string | null } = {};
  const validCatAll = new Set(categoryOptions(entries, 'all').map((c) => c.id));
  const rawCatBy = r.categoryByRuntime && typeof r.categoryByRuntime === 'object' ? (r.categoryByRuntime as Record<string, unknown>) : null;
  if (rawCatBy) {
    for (const k of ['all', '2d', '3d'] as const) {
      const v = rawCatBy[k];
      if (v === null) catBy[k] = null;
      else if (typeof v === 'string' && validCatAll.has(v)) {
        if (k === 'all' || categoryOptions(entries, k).some((c) => c.id === v)) catBy[k] = v;
      }
    }
  } else if (typeof r.categoryId === 'string' && validCatAll.has(r.categoryId)) {
    catBy.all = r.categoryId;
  } else if (r.categoryId === null) {
    catBy.all = null;
  }
  base.categoryByRuntime = catBy;
  return base;
}

export interface InitialStateResult {
  state: WorkbenchState;
  selectedId: string;
}

export interface PickInitialOptions {
  defaultGameId?: string;
  persisted?: PersistedWorkbench;
}

/** 启动 / 刷新时合并 URL → localStorage → 默认值，并选出与标签一致的当前条目。 */
export function pickInitialState(entries: readonly CatalogEntry[], search: string, opts: PickInitialOptions = {}): InitialStateResult {
  const parsed = parseWorkbenchUrl(search, entries);
  const persisted = opts.persisted ?? mergePersisted(null, entries);
  const defaultGameId = opts.defaultGameId ?? DEFAULT_GAME_ID;
  const counts = tabCounts(entries);
  const p = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const urlDriven = ['tab', 'app', 'runtime', 'family', 'cat', 'cap', 'scene'].some((k) => p.has(k));
  const usePersisted = !urlDriven;
  let kindFilter: KindFilter = urlDriven ? parsed.kindFilter : persisted.kindFilter;
  if (kindFilter === 'apps' && counts.apps === 0) kindFilter = 'games';
  // 场景入口只对应用有意义：仅带 ?scene= 打开时自动切到应用标签（显式 tab / 游戏参数优先）。
  if (!p.has('tab') && !p.has('app') && !p.has('runtime') && !p.has('cat') && p.has('scene') && counts.apps > 0) kindFilter = 'apps';

  // 游戏筛选
  let runtimeFilter: RuntimeFilter = 'all';
  if (kindFilter === 'games') {
    if (p.has('runtime') && isRuntime(p.get('runtime'))) runtimeFilter = p.get('runtime') as RuntimeFilter;
    else if (usePersisted && persisted.runtimeFilter !== 'all') runtimeFilter = persisted.runtimeFilter;
  }
  const catsForRuntime = categoryOptions(entries, runtimeFilter);
  const validCatForRuntime = new Set(catsForRuntime.map((c) => c.id));
  let categoryId: string | null = null;
  if (kindFilter === 'games') {
    if (p.has('cat')) {
      const c = p.get('cat');
      categoryId = c && validCatForRuntime.has(c) ? c : null;
    } else if (usePersisted) {
      const stored = runtimeFilter === 'all' ? persisted.categoryByRuntime.all : persisted.categoryByRuntime[runtimeFilter];
      categoryId = stored && validCatForRuntime.has(stored) ? stored : null;
    }
  }

  // 应用筛选
  let familyFilter = 'all';
  let capabilities: string[] = [];
  if (kindFilter === 'apps') {
    if (p.has('family') && isValidFamily(p.get('family'))) familyFilter = p.get('family') as string;
    else if (usePersisted && persisted.familyFilter !== 'all') familyFilter = persisted.familyFilter;
    const validCaps = new Set(capabilityOptions(entries).map((c) => c.key));
    if (p.has('cap')) {
      capabilities = parsed.capabilities.filter((c) => validCaps.has(c));
    } else if (usePersisted && persisted.capabilities.length) {
      capabilities = persisted.capabilities.filter((c) => validCaps.has(c));
    }
  }

  const rawScene = p.get('scene');
  const scene = rawScene && SCENE_MAP.has(rawScene) ? rawScene : 'all';
  const query = parsed.query;
  const favOnly = parsed.favOnly;
  const state: WorkbenchState = { kindFilter, runtimeFilter, familyFilter, categoryId, capabilities, query, favOnly, scene: kindFilter === 'apps' ? scene : 'all' };
  const selectedScene = state.scene ?? 'all';

  // 当前选中：URL app > 该标签上次选中 > 默认游戏 / 该标签第一个条目
  const pool = entriesForTab(entries, kindFilter);
  let selectedId = '';
  if (parsed.selectedId) {
    const hit = entries.find((e) => e.id === parsed.selectedId);
    if (hit && entryKind(hit) === kindFilter) selectedId = hit.id;
  }
  if (!selectedId) {
    const last = kindFilter === 'games' ? persisted.lastByTab.games : persisted.lastByTab.apps;
    if (last && pool.some((e) => e.id === last)) selectedId = last;
  }
  if (!selectedId && kindFilter === 'games' && pool.some((e) => e.id === defaultGameId)) selectedId = defaultGameId;
  if (!selectedId) selectedId = pool[0]?.id ?? '';
  return { state, selectedId };
}

/** 切换游戏运行筛选时，校验并保留 / 清理题材选择。 */
export function reconcileCategory(entries: readonly CatalogEntry[], runtimeFilter: RuntimeFilter, categoryId: string | null): string | null {
  if (!categoryId) return null;
  return categoryOptions(entries, runtimeFilter).some((c) => c.id === categoryId) ? categoryId : null;
}

/** 当前标签的默认选中 id：游戏为 2D:2048，应用为首个应用。 */
export function defaultSelectedForKind(entries: readonly CatalogEntry[], kind: KindFilter, defaultGameId = DEFAULT_GAME_ID): string {
  const pool = entriesForTab(entries, kind);
  if (kind === 'games' && pool.some((e) => e.id === defaultGameId)) return defaultGameId;
  return pool[0]?.id ?? '';
}

/** 读目录文件生成纯函数所需条目数组。 */
export function entriesOfCatalog(catalog: CatalogFile): CatalogEntry[] {
  return catalog.entries;
}
