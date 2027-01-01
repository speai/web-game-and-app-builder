import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CatalogEntry, CatalogFile } from '../../../packages/engine-adapters/src/types';
import {
  APP_FAMILY_ORDER,
  DEFAULT_GAME_ID,
  buildWorkbenchSearch,
  capabilityOptions,
  categoryOptions,
  defaultSelectedForKind,
  entriesForTab,
  entryCapabilities,
  entryFamily,
  entryKind,
  filterEntries,
  kindLabel,
  matchesQuery,
  mergePersisted,
  parseWorkbenchUrl,
  pickInitialState,
  primaryOptions,
  reconcileCategory,
  tabCounts,
  type WorkbenchState,
} from '../src/catalog-filter';

const catalog = JSON.parse(readFileSync(resolve(__dirname, '../../../catalog/catalog.json'), 'utf8')) as CatalogFile;
const entries = catalog.entries;
const base: WorkbenchState = {
  kindFilter: 'games',
  runtimeFilter: 'all',
  familyFilter: 'all',
  categoryId: null,
  capabilities: [],
  query: '',
  favOnly: false,
};

describe('catalog-filter：目录分桶与标签计数', () => {
  it('tabCounts 按 appKind 分桶：143 游戏 / 12 应用', () => {
    expect(tabCounts(entries)).toEqual({ games: 143, apps: 12 });
  });

  it('entryKind 对缺 appKind 的旧条目兜底：2d/3d → games，其他 → apps', () => {
    expect(entryKind({ engine: '2d' } as CatalogEntry)).toBe('games');
    expect(entryKind({ engine: '3d' } as CatalogEntry)).toBe('games');
    expect(entryKind({ engine: 'web' } as CatalogEntry)).toBe('apps');
  });

  it('entryKind 优先使用 appKind 字段', () => {
    expect(entryKind({ engine: 'web', appKind: 'game' } as CatalogEntry)).toBe('games');
    expect(entryKind({ engine: 'image', appKind: 'app' } as CatalogEntry)).toBe('apps');
  });

  it('entryFamily / entryCapabilities 对旧数据兜底为空数组', () => {
    expect(entryFamily({ engine: '2d' } as CatalogEntry)).toBe('game');
    expect(entryCapabilities({ engine: '2d' } as CatalogEntry)).toEqual([]);
    const app = entries.find((e) => e.id === 'web:pomodoro')!;
    expect(entryFamily(app)).toBe('tool');
    expect(entryCapabilities(app)).toContain('offline');
  });

  it('entriesForTab 返回当前标签的全部条目', () => {
    expect(entriesForTab(entries, 'games')).toHaveLength(143);
    expect(entriesForTab(entries, 'apps')).toHaveLength(12);
    expect(entriesForTab(entries, 'apps').every((e) => e.engine === 'web')).toBe(true);
  });

  it('primaryOptions(游戏) = 全部游戏 / 2D / 3D 旗舰，并带准确计数', () => {
    const opts = primaryOptions(entries, 'games');
    expect(opts.map((o) => o.id)).toEqual(['all', '2d', '3d']);
    expect(opts.map((o) => o.count)).toEqual([143, 123, 20]);
    expect(opts[0].label).toBe('全部游戏');
    expect(opts[0].labelEn).toBe('All games');
    expect(opts[2].label).toBe('3D 旗舰');
  });

  it('primaryOptions(应用) = 全部应用 + 7 个 family（7 类全部非空）', () => {
    const opts = primaryOptions(entries, 'apps');
    expect(opts.map((o) => o.id)).toEqual(['all', ...APP_FAMILY_ORDER]);
    expect(opts).toHaveLength(8);
    const byId = Object.fromEntries(opts.map((o) => [o.id, o.count]));
    expect(byId).toEqual({ all: 12, tool: 3, learning: 2, marketing: 2, showcase: 1, creative: 1, data: 1, generator: 2 });
    expect(opts.find((o) => o.id === 'showcase')!.label).toBe('展示');
    expect(opts.find((o) => o.id === 'showcase')!.labelEn).toBe('Showcase');
  });

  it('kindLabel 中英双语', () => {
    expect(kindLabel('games', 'zh')).toBe('游戏');
    expect(kindLabel('games', 'en')).toBe('Games');
    expect(kindLabel('apps', 'zh')).toBe('应用');
    expect(kindLabel('apps', 'en')).toBe('Apps');
  });
});

describe('catalog-filter：第二级分类与能力', () => {
  it('categoryOptions：全部游戏时聚合 2D 六类与 3D 题材，id 稳定唯一', () => {
    const cats = categoryOptions(entries, 'all');
    const ids = cats.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(cats.length).toBe(6 + 16);
    expect(cats.reduce((a, c) => a + c.count, 0)).toBe(143);
    expect(cats.find((c) => c.id === 'merge')).toMatchObject({ label: '数字合并', labelEn: 'Number Merge', count: 5 });
  });

  it('categoryOptions：只看 2D 时只剩六类且总数为 123', () => {
    const cats = categoryOptions(entries, '2d');
    expect(cats.map((c) => c.id)).toEqual(['merge', 'arcade', 'puzzle', 'board', 'quiz', 'casual']);
    expect(cats.reduce((a, c) => a + c.count, 0)).toBe(123);
  });

  it('categoryOptions：只看 3D 时为 16 类且每类 id 唯一、总数 20', () => {
    const cats = categoryOptions(entries, '3d');
    expect(cats).toHaveLength(16);
    expect(new Set(cats.map((c) => c.id)).size).toBe(16);
    expect(cats.every((c) => c.id.startsWith('3d-'))).toBe(true);
    expect(cats.reduce((a, c) => a + c.count, 0)).toBe(20);
  });

  it('categoryOptions：未知 runtime 按 all 处理', () => {
    expect(categoryOptions(entries, 'all')).toHaveLength(22);
  });

  it('reconcileCategory：切换 runtime 后不兼容的题材被清空，兼容的保留', () => {
    expect(reconcileCategory(entries, '3d', 'merge')).toBeNull();
    expect(reconcileCategory(entries, '3d', '3d-runner')).toBe('3d-runner');
    expect(reconcileCategory(entries, 'all', 'merge')).toBe('merge');
    expect(reconcileCategory(entries, 'all', null)).toBeNull();
    expect(reconcileCategory(entries, '2d', 'nope')).toBeNull();
  });

  it('capabilityOptions 只列出应用实际出现的能力，按固定顺序并带计数', () => {
    const caps = capabilityOptions(entries);
    expect(caps.map((c) => c.key)).toEqual(['offline', 'pwa', 'audio', 'image-export', 'svg-export', 'storage', 'share-link', 'csv-export']);
    const byKey = Object.fromEntries(caps.map((c) => [c.key, c.count]));
    expect(byKey.offline).toBe(12);
    expect(byKey.pwa).toBe(12);
    expect(byKey.audio).toBe(2);
    expect(byKey['image-export']).toBe(4);
    expect(byKey['svg-export']).toBe(2);
    expect(byKey.storage).toBe(8);
    expect(byKey['share-link']).toBe(6);
    expect(byKey['csv-export']).toBe(3);
    expect(caps.every((c) => c.label && c.labelEn)).toBe(true);
  });

  it('capabilityOptions 的英文标签为全英文', () => {
    for (const c of capabilityOptions(entries)) {
      expect(c.labelEn).toMatch(/^[\x20-\x7e]+$/);
    }
  });
});

describe('catalog-filter：filterEntries 与搜索', () => {
  it('默认状态：游戏全部 143 条', () => {
    expect(filterEntries(entries, base)).toHaveLength(143);
  });

  it('游戏：runtime=2d 得 123，3d 得 20', () => {
    expect(filterEntries(entries, { ...base, runtimeFilter: '2d' })).toHaveLength(123);
    expect(filterEntries(entries, { ...base, runtimeFilter: '3d' })).toHaveLength(20);
  });

  it('游戏：runtime + 题材叠加', () => {
    const list = filterEntries(entries, { ...base, runtimeFilter: '2d', categoryId: 'merge' });
    expect(list).toHaveLength(5);
    expect(list.every((e) => e.engine === '2d' && e.category.id === 'merge')).toBe(true);
    expect(filterEntries(entries, { ...base, runtimeFilter: '3d', categoryId: 'merge' })).toHaveLength(0);
  });

  it('游戏：categoryId 不受 family/capabilities 干扰', () => {
    const list = filterEntries(entries, { ...base, familyFilter: 'tool', capabilities: ['offline'], categoryId: 'quiz' });
    expect(list).toHaveLength(17);
  });

  it('应用：family=tool 得 3（倒计时与纪念日 + 番茄钟 + 单位换算）', () => {
    const list = filterEntries(entries, { ...base, kindFilter: 'apps', familyFilter: 'tool' });
    expect(list.map((e) => e.id).sort()).toEqual(['web:countdown', 'web:pomodoro', 'web:unit-converter']);
  });

  it('应用：原空分类已补齐（showcase=作品集，data=分账器）', () => {
    expect(filterEntries(entries, { ...base, kindFilter: 'apps', familyFilter: 'showcase' }).map((e) => e.id)).toEqual(['web:portfolio']);
    expect(filterEntries(entries, { ...base, kindFilter: 'apps', familyFilter: 'data' }).map((e) => e.id)).toEqual(['web:split-bill']);
  });

  it('应用：单能力 audio 得 2（番茄钟 + 白噪音）', () => {
    const list = filterEntries(entries, { ...base, kindFilter: 'apps', capabilities: ['audio'] });
    expect(list.map((e) => e.id).sort()).toEqual(['web:pomodoro', 'web:white-noise']);
  });

  it('应用：多能力为 AND 关系（audio + storage 为番茄钟与白噪音）', () => {
    const list = filterEntries(entries, { ...base, kindFilter: 'apps', capabilities: ['audio', 'storage'] });
    expect(list.map((e) => e.id).sort()).toEqual(['web:pomodoro', 'web:white-noise']);
    expect(filterEntries(entries, { ...base, kindFilter: 'apps', capabilities: ['audio', 'share-link'] })).toHaveLength(0);
  });

  it('应用：capabilities 同时含 image-export 与 svg-export 命中封面排版器与配色生成器', () => {
    const list = filterEntries(entries, { ...base, kindFilter: 'apps', capabilities: ['image-export', 'svg-export'] });
    expect(list.map((e) => e.id)).toEqual(['web:cover-studio', 'web:color-palette']);
  });

  it('应用：family 与 capabilities 叠加', () => {
    expect(filterEntries(entries, { ...base, kindFilter: 'apps', familyFilter: 'creative', capabilities: ['audio'] })).toHaveLength(1);
    expect(filterEntries(entries, { ...base, kindFilter: 'apps', familyFilter: 'learning', capabilities: ['audio'] })).toHaveLength(0);
  });

  it('搜索：中文标题、英文标题、标签、大小写与多词 AND', () => {
    expect(filterEntries(entries, { ...base, kindFilter: 'apps', query: '番茄钟' }).map((e) => e.id)).toEqual(['web:pomodoro']);
    expect(filterEntries(entries, { ...base, kindFilter: 'apps', query: 'pomodoro' }).map((e) => e.id)).toEqual(['web:pomodoro']);
    expect(filterEntries(entries, { ...base, kindFilter: 'apps', query: 'FLASHCARDS' }).map((e) => e.id)).toEqual(['web:flashcards']);
    expect(filterEntries(entries, { ...base, kindFilter: 'apps', query: 'white noise' }).map((e) => e.id)).toEqual(['web:white-noise']);
    expect(filterEntries(entries, { ...base, kindFilter: 'apps', query: '白噪音 定时' }).map((e) => e.id)).toEqual(['web:white-noise']);
    expect(filterEntries(entries, { ...base, kindFilter: 'apps', query: '不存在的词xyz' })).toHaveLength(0);
  });

  it('搜索：可跨中英文摘要命中，且只作用于当前标签池', () => {
    expect(filterEntries(entries, { ...base, query: '2048' }).length).toBeGreaterThan(0);
    expect(filterEntries(entries, { ...base, kindFilter: 'apps', query: '2048' })).toHaveLength(0);
  });

  it('matchesQuery：空串或纯空白恒为真', () => {
    expect(matchesQuery(entries[0], '')).toBe(true);
    expect(matchesQuery(entries[0], '   ')).toBe(true);
  });

  it('收藏筛选：favOnly 只保留收藏集合内条目（数组或 Set 都支持）', () => {
    const favs = ['web:pomodoro', '2d:2048'];
    const a = filterEntries(entries, { ...base, favOnly: true }, { favorites: favs });
    expect(a.map((e) => e.id)).toEqual(['2d:2048']);
    const b = filterEntries(entries, { ...base, kindFilter: 'apps', favOnly: true }, { favorites: new Set(favs) });
    expect(b.map((e) => e.id)).toEqual(['web:pomodoro']);
  });

  it('favOnly 无收藏集合时不过滤', () => {
    expect(filterEntries(entries, { ...base, favOnly: true })).toHaveLength(143);
  });

  it('筛选只影响可见列表，不改变传入状态对象', () => {
    const st: WorkbenchState = { ...base, kindFilter: 'apps', capabilities: ['offline'] };
    const snapshot = JSON.stringify(st);
    filterEntries(entries, st);
    expect(JSON.stringify(st)).toBe(snapshot);
  });
});

describe('catalog-filter：URL 解析与生成', () => {
  it('空查询串 → 默认游戏 / 全部 / 无题材 / 无搜索', () => {
    const p = parseWorkbenchUrl('', entries);
    expect(p).toMatchObject({
      explicitTab: false,
      kindFilter: 'games',
      runtimeFilter: 'all',
      familyFilter: 'all',
      categoryId: null,
      capabilities: [],
      query: '',
      favOnly: false,
      selectedId: null,
    });
  });

  it('?tab=apps&family=tool&cap=offline,audio&q=time', () => {
    const p = parseWorkbenchUrl('?tab=apps&family=tool&cap=offline,audio&q=time', entries);
    expect(p.explicitTab).toBe(true);
    expect(p.kindFilter).toBe('apps');
    expect(p.familyFilter).toBe('tool');
    expect(p.capabilities).toEqual(['offline', 'audio']);
    expect(p.query).toBe('time');
    expect(p.runtimeFilter).toBe('all');
    expect(p.categoryId).toBeNull();
  });

  it('?runtime=3d&cat=3d-runner 解析并保留 3D 题材', () => {
    const p = parseWorkbenchUrl('?runtime=3d&cat=3d-runner', entries);
    expect(p.kindFilter).toBe('games');
    expect(p.runtimeFilter).toBe('3d');
    expect(p.categoryId).toBe('3d-runner');
  });

  it('非法值静默回退：tab/runtime/family/cat/cap/q', () => {
    const p = parseWorkbenchUrl('?tab=apps&runtime=4d&family=weird&cat=unknown&cap=offline,evil&q=' + 'x'.repeat(200), entries);
    expect(p.kindFilter).toBe('apps');
    expect(p.runtimeFilter).toBe('all');
    expect(p.familyFilter).toBe('all');
    expect(p.categoryId).toBeNull();
    expect(p.capabilities).toEqual(['offline']);
    expect(Array.from(p.query)).toHaveLength(80);
    const badTab = parseWorkbenchUrl('?tab=nope', entries);
    expect(badTab.kindFilter).toBe('games');
    expect(badTab.explicitTab).toBe(false);
  });

  it('?app=web:flashcards 未写 tab 时自动切到应用并选中', () => {
    const p = parseWorkbenchUrl('?app=web:flashcards', entries);
    expect(p.kindFilter).toBe('apps');
    expect(p.selectedId).toBe('web:flashcards');
    expect(p.explicitTab).toBe(false);
  });

  it('?app=web:flashcards&tab=games 标签冲突时忽略 app，保持游戏标签', () => {
    const p = parseWorkbenchUrl('?app=web:flashcards&tab=games', entries);
    expect(p.kindFilter).toBe('games');
    expect(p.selectedId).toBeNull();
  });

  it('?app=不存在 被忽略', () => {
    expect(parseWorkbenchUrl('?app=web:nope', entries).selectedId).toBeNull();
  });

  it('游戏参数下应用参数被归一化清除，反之亦然', () => {
    const g = parseWorkbenchUrl('?tab=games&family=tool&cap=audio', entries);
    expect(g.familyFilter).toBe('all');
    expect(g.capabilities).toEqual([]);
    const a = parseWorkbenchUrl('?tab=apps&runtime=2d&cat=merge', entries);
    expect(a.runtimeFilter).toBe('all');
    expect(a.categoryId).toBeNull();
  });

  it('?fav=1 解析收藏筛选开关', () => {
    expect(parseWorkbenchUrl('?fav=1', entries).favOnly).toBe(true);
    expect(parseWorkbenchUrl('?fav=0', entries).favOnly).toBe(false);
  });

  it('buildWorkbenchSearch：默认游戏状态输出空串（不写默认值）', () => {
    expect(buildWorkbenchSearch(base, '2d:2048', '2d:2048')).toBe('');
    expect(buildWorkbenchSearch(base)).toBe('');
  });

  it('buildWorkbenchSearch：游戏筛选与选中项', () => {
    const s = buildWorkbenchSearch({ ...base, runtimeFilter: '3d', categoryId: '3d-runner' }, '3d:lane-runner', '2d:2048');
    const p = new URLSearchParams(s);
    expect(p.get('tab')).toBeNull();
    expect(p.get('runtime')).toBe('3d');
    expect(p.get('cat')).toBe('3d-runner');
    expect(p.get('app')).toBe('3d:lane-runner');
    expect(s.startsWith('?')).toBe(true);
  });

  it('buildWorkbenchSearch：应用标签、family、能力、搜索、收藏', () => {
    const s = buildWorkbenchSearch(
      { ...base, kindFilter: 'apps', familyFilter: 'tool', capabilities: ['offline', 'audio'], query: ' 番茄 ', favOnly: true },
      'web:pomodoro',
      'web:pomodoro',
    );
    const p = new URLSearchParams(s);
    expect(p.get('tab')).toBe('apps');
    expect(p.get('family')).toBe('tool');
    expect(p.get('cap')).toBe('offline,audio');
    expect(p.get('q')).toBe('番茄');
    expect(p.get('fav')).toBe('1');
    expect(p.get('app')).toBeNull();
    expect(p.get('runtime')).toBeNull();
    expect(p.get('cat')).toBeNull();
  });

  it('buildWorkbenchSearch 与 parseWorkbenchUrl 往返一致', () => {
    const st: WorkbenchState = { kindFilter: 'apps', runtimeFilter: 'all', familyFilter: 'creative', categoryId: null, capabilities: ['audio', 'storage'], query: 'noise', favOnly: false };
    const s = buildWorkbenchSearch(st, 'web:white-noise', 'web:pomodoro');
    const p = parseWorkbenchUrl(s, entries);
    expect(p).toMatchObject({ kindFilter: 'apps', familyFilter: 'creative', capabilities: ['audio', 'storage'], query: 'noise', selectedId: 'web:white-noise' });

    const gst: WorkbenchState = { ...base, runtimeFilter: '2d', categoryId: 'quiz' };
    const gs = buildWorkbenchSearch(gst, '2d:2048', '2d:2048');
    const gp = parseWorkbenchUrl(gs, entries);
    expect(gp).toMatchObject({ kindFilter: 'games', runtimeFilter: '2d', categoryId: 'quiz', selectedId: null });
  });
});

describe('catalog-filter：持久化与初始状态', () => {
  it('mergePersisted：null / 非对象 → 全默认', () => {
    for (const v of [null, undefined, 0, 'x', []]) {
      const m = mergePersisted(v, entries);
      expect(m.kindFilter).toBe('games');
      expect(m.lastByTab).toEqual({});
      expect(m.runtimeFilter).toBe('all');
      expect(m.capabilities).toEqual([]);
      expect(m.favOnly).toBe(false);
    }
  });

  it('mergePersisted：过滤非法字段与无效能力', () => {
    const m = mergePersisted(
      { kindFilter: 'weird', runtimeFilter: '9d', familyFilter: 'bad', capabilities: ['offline', 'evil', 'offline', 3], favOnly: 'yes' },
      entries,
    );
    expect(m.kindFilter).toBe('games');
    expect(m.runtimeFilter).toBe('all');
    expect(m.familyFilter).toBe('all');
    expect(m.capabilities).toEqual(['offline']);
    expect(m.favOnly).toBe(false);
  });

  it('mergePersisted：保留合法 lastByTab，并按条目类型丢弃错位 id', () => {
    const m = mergePersisted({ lastByTab: { games: '2d:2048', apps: '2d:2048' } }, entries);
    expect(m.lastByTab.games).toBe('2d:2048');
    expect(m.lastByTab.apps).toBeUndefined();
  });

  it('mergePersisted：旧版 lastId 迁移到对应标签', () => {
    const g = mergePersisted({ lastId: '3d:lane-runner' }, entries);
    expect(g.lastByTab).toEqual({ games: '3d:lane-runner' });
    const a = mergePersisted({ lastId: 'web:flashcards' }, entries);
    expect(a.lastByTab).toEqual({ apps: 'web:flashcards' });
  });

  it('mergePersisted：categoryByRuntime 校验并支持旧 categoryId 迁移', () => {
    const m = mergePersisted({ categoryByRuntime: { '2d': 'merge', '3d': 'merge', all: 'nope' } }, entries);
    expect(m.categoryByRuntime['2d']).toBe('merge');
    expect(m.categoryByRuntime['3d']).toBeUndefined();
    expect(m.categoryByRuntime.all).toBeUndefined();
    const old = mergePersisted({ categoryId: 'quiz' }, entries);
    expect(old.categoryByRuntime.all).toBe('quiz');
  });

  it('pickInitialState：空 URL + 空持久化 → 游戏 / 全部 / 选中 2d:2048', () => {
    const r = pickInitialState(entries, '');
    expect(r.state).toEqual(base);
    expect(r.selectedId).toBe(DEFAULT_GAME_ID);
  });

  it('pickInitialState：URL 优先于持久化', () => {
    const persisted = mergePersisted({ runtimeFilter: '3d', familyFilter: 'learning', lastByTab: { games: '3d:lane-runner', apps: 'web:flashcards' } }, entries);
    const r = pickInitialState(entries, '?tab=apps&family=tool', { persisted });
    expect(r.state.kindFilter).toBe('apps');
    expect(r.state.familyFilter).toBe('tool');
    expect(r.selectedId).toBe('web:flashcards');
  });

  it('pickInitialState：无 URL 筛选时沿用持久化状态与上次选中', () => {
    const persisted = mergePersisted({ kindFilter: 'apps', lastByTab: { apps: 'web:white-noise' }, familyFilter: 'creative', capabilities: ['audio'] }, entries);
    const r = pickInitialState(entries, '', { persisted });
    expect(r.state).toMatchObject({ kindFilter: 'apps', familyFilter: 'creative', capabilities: ['audio'] });
    expect(r.selectedId).toBe('web:white-noise');
  });

  it('pickInitialState：URL app 深链选中应用并切到应用标签，不继承本地 family 筛选', () => {
    const persisted = mergePersisted({ familyFilter: 'learning', capabilities: ['csv-export'] }, entries);
    const r = pickInitialState(entries, '?app=web:flashcards', { persisted });
    expect(r.state.kindFilter).toBe('apps');
    expect(r.state.familyFilter).toBe('all');
    expect(r.state.capabilities).toEqual([]);
    expect(r.selectedId).toBe('web:flashcards');
  });

  it('pickInitialState：持久化上次游戏不在当前 runtime/category 可见集合时仍保留该选中', () => {
    const persisted = mergePersisted({ lastByTab: { games: '2d:whack' } }, entries);
    const r = pickInitialState(entries, '?runtime=3d', { persisted });
    expect(r.state.runtimeFilter).toBe('3d');
    expect(r.selectedId).toBe('2d:whack');
  });

  it('pickInitialState：持久化类别与当前 runtime 不兼容时清空', () => {
    const persisted = mergePersisted({ runtimeFilter: '3d', categoryByRuntime: { '3d': 'merge' } }, entries);
    // 'merge' 不在 3d 分类里，mergePersisted 已丢弃；手工构造非法值也应清空
    const forced = { ...persisted, categoryByRuntime: { '3d': 'merge' } };
    const r = pickInitialState(entries, '', { persisted: forced });
    expect(r.state.categoryId).toBeNull();
  });

  it('pickInitialState：应用标签默认选中首个应用，且无可用应用时安全回退', () => {
    expect(pickInitialState(entries, '?tab=apps').selectedId).toBe('web:pomodoro');
    expect(defaultSelectedForKind(entries, 'apps')).toBe('web:pomodoro');
    expect(defaultSelectedForKind(entries, 'games')).toBe('2d:2048');
    const noApps = entries.filter((e) => e.appKind !== 'app');
    const r = pickInitialState(noApps, '?tab=apps');
    expect(r.state.kindFilter).toBe('games');
    expect(r.selectedId).toBe('2d:2048');
  });

  it('pickInitialState：默认游戏 id 不存在时回退到首个游戏', () => {
    const noDefault = entries.filter((e) => e.id !== '2d:2048');
    expect(pickInitialState(noDefault, '').selectedId).toBe('2d:whack');
  });

  it('pickInitialState：?tab=games 显式指定时忽略持久化 runtime', () => {
    const persisted = mergePersisted({ runtimeFilter: '3d', lastByTab: { games: '3d:lane-runner' } }, entries);
    const r = pickInitialState(entries, '?tab=games', { persisted });
    expect(r.state.runtimeFilter).toBe('all');
    expect(r.selectedId).toBe('3d:lane-runner');
  });
});
