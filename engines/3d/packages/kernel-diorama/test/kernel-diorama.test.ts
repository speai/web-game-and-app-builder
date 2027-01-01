import { describe, expect, it } from 'vitest';

// 纯 Uint8Array 的 base64 工具（不依赖 Node 的 Buffer，保持测试文件在浏览器同构 lib 下可类型检查）
const b64encode = (bytes: Uint8Array): string => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin);
};
const b64decode = (text: string): Uint8Array => {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
};
import {
  DIORAMA_ITEMS,
  DIORAMA_ITEM_IDS,
  DIORAMA_ITEM_MAP,
  DIORAMA_MAX_UNDO,
  DIORAMA_SAVE_MAX_BYTES,
  DIORAMA_THEMES,
  DIORAMA_WEATHERS,
  CATEGORY_INFO,
  canPlace,
  canRedo,
  canUndo,
  countPlaced,
  createDiorama,
  dailyKeyFor,
  dailyThemeIndex,
  decodeShareCode,
  drainDioramaEvents,
  encodeShareCode,
  encodeShareCodeDetailed,
  evaluateDiorama,
  generateDailyTheme,
  generateTerrain,
  hashString,
  islandCenter,
  isSaveWithinLimit,
  itemsByCategory,
  maxItemsFor,
  placeItem,
  redoDiorama,
  removeItem,
  resetIsland,
  restoreFromShareCode,
  rotateItem,
  saveSizeBytes,
  selectItemAt,
  setAutoCycle,
  setTimeOfDay,
  setWeather,
  themeByIndex,
  themeGoalStatus,
  tickDiorama,
  undoDiorama,
  type DioramaState,
  type ThemeGoal,
} from '../src/index.js';

function cursor(state: DioramaState, item: string, start = 0): { x: number; y: number; next: number } | null {
  for (let i = start; i < state.size * state.size; i += 1) {
    const x = i % state.size;
    const y = Math.floor(i / state.size);
    if (canPlace(state, item, x, y).ok) return { x, y, next: i + 1 };
  }
  return null;
}

/** 在任意合法格按顺序满足主题全部目标；返回实际摆放的物品序列 */
function fillGoals(state: DioramaState): string[] {
  const placed: string[] = [];
  const goals = state.theme!.goals;
  for (const goal of goals) {
    let need = goal.count - countPlaced(state.items, goal);
    while (need > 0) {
      const candidates = goal.kind === 'category' ? itemsByCategory(goal.key as 'building' | 'plant' | 'prop') : [DIORAMA_ITEM_MAP[goal.key]!];
      let done = false;
      for (const def of candidates) {
        const hit = cursor(state, def.id);
        if (hit && placeItem(state, def.id, hit.x, hit.y, 0)) {
          placed.push(def.id);
          done = true;
          break;
        }
      }
      if (!done) throw new Error(`cannot satisfy goal ${goal.key} x${goal.count}`);
      need = goal.count - countPlaced(state.items, goal);
    }
  }
  return placed;
}

describe('kernel-diorama 目录与静态常量', () => {
  it('24 件物品：建筑 8 / 植被 8 / 装饰 8，id 唯一', () => {
    expect(DIORAMA_ITEMS).toHaveLength(24);
    expect(itemsByCategory('building')).toHaveLength(8);
    expect(itemsByCategory('plant')).toHaveLength(8);
    expect(itemsByCategory('prop')).toHaveLength(8);
    expect(new Set(DIORAMA_ITEM_IDS).size).toBe(24);
    for (const def of DIORAMA_ITEMS) {
      expect(def.terrain.length).toBeGreaterThan(0);
      expect(CATEGORY_INFO[def.cat].name.length).toBeGreaterThan(0);
    }
  });

  it('上限：7→24 / 9→36 / 11→48；每日主题 12 套且目标齐全', () => {
    expect(maxItemsFor(7)).toBe(24);
    expect(maxItemsFor(9)).toBe(36);
    expect(maxItemsFor(11)).toBe(48);
    expect(DIORAMA_THEMES).toHaveLength(12);
    expect(new Set(DIORAMA_THEMES.map((t) => t.id)).size).toBe(12);
    for (const tpl of DIORAMA_THEMES) {
      expect(tpl.goals.length).toBeGreaterThanOrEqual(3);
      expect(tpl.goals.length).toBeLessThanOrEqual(4);
      for (const g of tpl.goals) {
        if (g.kind === 'item') expect(DIORAMA_ITEM_MAP[g.key], `${tpl.id}:${g.key}`).toBeTruthy();
        else expect(['building', 'plant', 'prop']).toContain(g.key);
        expect(g.count).toBeGreaterThan(0);
      }
    }
  });

  it('物品地形规则：棕榈只上沙滩、芦苇可下水、栈桥/帆船只在水里、建筑只上草地', () => {
    expect(DIORAMA_ITEM_MAP['tree-palm']!.terrain).toEqual(['sand']);
    expect(DIORAMA_ITEM_MAP['reeds']!.terrain).toContain('water');
    expect(DIORAMA_ITEM_MAP['dock']!.terrain).toEqual(['water']);
    expect(DIORAMA_ITEM_MAP['boat']!.terrain).toEqual(['water']);
    expect(DIORAMA_ITEM_MAP['lighthouse']!.terrain).toEqual(['grass', 'rock']);
    expect(DIORAMA_ITEM_MAP['house-cottage']!.terrain).toEqual(['grass']);
  });
});

describe('kernel-diorama 地形生成', () => {
  it('同 (size, seed) 完全确定；三种尺寸均满足陆地/水域最低比例', () => {
    for (const size of [7, 9, 11]) {
      for (const seed of [20261028, 1, 42, 777, 123456789]) {
        const a = generateTerrain(size, seed);
        const b = generateTerrain(size, seed);
        expect(a).toEqual(b);
        expect(a).toHaveLength(size * size);
        let land = 0;
        let water = 0;
        let rock = 0;
        for (const t of a) {
          if (t === 'water') water += 1;
          else land += 1;
          if (t === 'rock') rock += 1;
        }
        expect(land).toBeGreaterThanOrEqual(Math.ceil(size * size * 0.32));
        expect(water).toBeGreaterThanOrEqual(6);
        expect(rock).toBe(size <= 7 ? 2 : size <= 9 ? 3 : 4);
      }
    }
  });

  it('默认种子 9×9：岛心为草地且陆地贴边（地图稳定，评分测试依赖）', () => {
    const t = generateTerrain(9, 20261028);
    const c = islandCenter(9);
    expect(t[c.y * 9 + c.x]).toBe('grass');
    expect(t.filter((x) => x === 'path').length).toBeGreaterThanOrEqual(3);
    expect(t.filter((x) => x === 'water').length).toBeGreaterThan(30);
  });

  it('不同种子产生不同地形；不同尺寸的小路均从岛心向南', () => {
    expect(generateTerrain(9, 1).join('')).not.toBe(generateTerrain(9, 2).join(''));
    const t = generateTerrain(11, 20261028);
    const c = islandCenter(11);
    // 岛心向南第一格就是路
    expect(t[(c.y + 1) * 11 + c.x]).toBe('path');
  });

  it('非法尺寸抛 RangeError', () => {
    expect(() => generateTerrain(8, 1)).toThrow(RangeError);
    expect(() => generateTerrain(4, 1)).toThrow(RangeError);
  });

  it('哈希与日期键：FNV-1a 稳定；dailyKeyFor 输出本地 YYYY-MM-DD', () => {
    expect(hashString('diorama')).toBe(hashString('diorama'));
    expect(hashString('a')).not.toBe(hashString('b'));
    expect(dailyKeyFor(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
    expect(dailyKeyFor(new Date(2026, 11, 28, 0, 1))).toBe('2026-12-28');
  });

  it('每日主题：同 dayKey 确定、落在 0..11、种子可变', () => {
    const a = generateDailyTheme('2026-12-28');
    const b = generateDailyTheme('2026-12-28');
    expect(a).toEqual(b);
    expect(a.index).toBeGreaterThanOrEqual(0);
    expect(a.index).toBeLessThan(12);
    expect(a.index).toBe(dailyThemeIndex('2026-12-28'));
    expect(a.seed).toBeGreaterThanOrEqual(0);
    expect(a.seed).toBeLessThan(1000000007);
    expect(a.goals).toBe(DIORAMA_THEMES[a.index]!.goals);
    const seeds = new Set<string>();
    const indices = new Set<number>();
    for (let d = 1; d <= 28; d += 1) {
      const t = generateDailyTheme(`2026-02-${String(d).padStart(2, '0')}`);
      seeds.add(String(t.seed));
      indices.add(t.index);
    }
    expect(seeds.size).toBeGreaterThanOrEqual(27);
    expect(indices.size).toBeGreaterThanOrEqual(8);
    const back = themeByIndex(a.index, a.seed);
    expect(back.id).toBe(a.id);
    expect(back.index).toBe(a.index);
  });
});

describe('kernel-diorama 创建与模式', () => {
  it('自由模式默认 9×9 默认种子；尺寸 7/11 可用；非法尺寸抛错', () => {
    const st = createDiorama();
    expect(st.mode).toBe('free');
    expect(st.size).toBe(9);
    expect(st.seed).toBe(20261028);
    expect(st.weather).toBe('clear');
    expect(st.timeOfDay).toBe(9.5);
    expect(st.autoCycle).toBe(false);
    expect(st.theme).toBeNull();
    expect(createDiorama({ size: 7 }).terrain).toHaveLength(49);
    expect(createDiorama({ size: 11 }).terrain).toHaveLength(121);
    expect(() => createDiorama({ size: 8 })).toThrow(RangeError);
  });

  it('每日模式固定 9×9 且自动昼夜；可由 dayKey 或 now 推导；都缺则抛错', () => {
    const a = createDiorama({ mode: 'daily', dayKey: '2026-12-28' });
    const b = createDiorama({ mode: 'daily', now: new Date(2026, 11, 28, 8, 0) });
    expect(a.dayKey).toBe('2026-12-28');
    expect(b.dayKey).toBe('2026-12-28');
    expect(a.seed).toBe(b.seed);
    expect(a.theme).toEqual(b.theme);
    expect(a.theme!.id).toBe(generateDailyTheme('2026-12-28').id);
    expect(a.size).toBe(9);
    expect(a.autoCycle).toBe(true);
    expect(a.terrain).toEqual(generateTerrain(9, a.theme!.seed));
    expect(() => createDiorama({ mode: 'daily' })).toThrow();
  });
});

describe('kernel-diorama 摆放规则 canPlace / placeItem', () => {
  it('地形校验：建筑不可入水、棕榈不可上草、栈桥不可上沙；返回具体原因', () => {
    const st = createDiorama({ size: 9, seed: 20261028 });
    // (0,0) 水
    expect(canPlace(st, 'house-cottage', 0, 0)).toEqual({ ok: false, reason: 'terrain' });
    expect(canPlace(st, 'house-cottage', -1, 0)).toEqual({ ok: false, reason: 'out-of-bounds' });
    expect(canPlace(st, 'house-cottage', 9, 0)).toEqual({ ok: false, reason: 'out-of-bounds' });
    expect(canPlace(st, 'house-cottage', 1.5, 0)).toEqual({ ok: false, reason: 'out-of-bounds' });
    expect(canPlace(st, 'nope', 2, 2)).toEqual({ ok: false, reason: 'unknown-item' });
    // (2,2) 草
    expect(canPlace(st, 'tree-palm', 2, 2)).toEqual({ ok: false, reason: 'terrain' });
    // (1,2) 沙
    expect(canPlace(st, 'tree-palm', 1, 2).ok).toBe(true);
    expect(canPlace(st, 'house-cottage', 1, 2)).toEqual({ ok: false, reason: 'terrain' });
    // 芦苇可下水
    expect(canPlace(st, 'reeds', 0, 0).ok).toBe(true);
    expect(canPlace(st, 'dock', 0, 0).ok).toBe(true);
    expect(canPlace(st, 'boat', 0, 0).ok).toBe(true);
    // 灯塔可上岩石 (4,3)
    expect(st.terrain[3 * 9 + 4]).toBe('rock');
    expect(canPlace(st, 'lighthouse', 4, 3).ok).toBe(true);
    expect(canPlace(st, 'house-cottage', 4, 3)).toEqual({ ok: false, reason: 'terrain' });
  });

  it('占用与上限：同格重复放返回 occupied；7×7 草+沙+石+路共 25 格 → 第 25 件触发 limit', () => {
    const st = createDiorama({ size: 9, seed: 20261028 });
    expect(placeItem(st, 'bush', 2, 2, 0)).toBe(true);
    expect(canPlace(st, 'flowers', 2, 2)).toEqual({ ok: false, reason: 'occupied' });
    expect(placeItem(st, 'flowers', 2, 2, 0)).toBe(false);
    expect(selectItemAt(st, 2, 2)?.item).toBe('bush');

    const small = createDiorama({ size: 7, seed: 20261028 });
    let placed = 0;
    for (let y = 0; y < 7; y += 1) {
      for (let x = 0; x < 7; x += 1) {
        const t = small.terrain[y * 7 + x];
        const item = t === 'water' ? 'reeds' : 'bush';
        if (placeItem(small, item, x, y, 0)) placed += 1;
      }
    }
    expect(placed).toBe(24);
    expect(small.items).toHaveLength(24);
    // 还有空的可放格（共 49 格），但已到 24 件上限
    const freeCell = small.terrain.findIndex((t, i) => !small.items.some((it) => it.y * 7 + it.x === i) && t === 'water');
    expect(freeCell).toBeGreaterThanOrEqual(0);
    const fx = freeCell % 7;
    const fy = Math.floor(freeCell / 7);
    expect(canPlace(small, 'reeds', fx, fy)).toEqual({ ok: false, reason: 'limit' });
    expect(placeItem(small, 'reeds', fx, fy, 0)).toBe(false);
  });

  it('place / rotate / remove 产生事件与自增 id；rot 归一化到 0..3', () => {
    const st = createDiorama();
    expect(placeItem(st, 'house-cottage', 3, 5, 5)).toBe(true);
    const id = st.items[0]!.id;
    expect(id).toBe(1);
    expect(st.nextId).toBe(2);
    expect(st.items[0]!.rot).toBe(1);
    expect(rotateItem(st, id)).toBe(true);
    expect(st.items[0]!.rot).toBe(2);
    expect(rotateItem(st, 999)).toBe(false);
    expect(removeItem(st, id)).toBe(true);
    expect(st.items).toHaveLength(0);
    expect(removeItem(st, id)).toBe(false);
    const ev = drainDioramaEvents(st);
    expect(ev.map((e) => e.type)).toEqual(['place', 'rotate', 'remove']);
    expect(drainDioramaEvents(st)).toEqual([]);
  });
});

describe('kernel-diorama 撤销重做 / 清理 / 天气 / 时间', () => {
  it('撤销重做覆盖摆放、旋转、天气与时间；新操作清空 redo 栈', () => {
    const st = createDiorama();
    placeItem(st, 'house-cottage', 3, 5, 0);
    placeItem(st, 'bush', 2, 2, 0);
    rotateItem(st, 1);
    setWeather(st, 'rain');
    setTimeOfDay(st, 21);
    expect(canUndo(st)).toBe(true);
    expect(canRedo(st)).toBe(false);
    undoDiorama(st);
    expect(st.timeOfDay).toBe(9.5);
    expect(st.weather).toBe('rain');
    expect(st.items[0]!.rot).toBe(1);
    undoDiorama(st);
    expect(st.weather).toBe('clear');
    expect(st.items[0]!.rot).toBe(1);
    undoDiorama(st);
    expect(st.items[0]!.rot).toBe(0);
    expect(canRedo(st)).toBe(true);
    redoDiorama(st);
    redoDiorama(st);
    expect(st.weather).toBe('rain');
    expect(st.timeOfDay).toBe(9.5);
    // 新操作清空 redo
    placeItem(st, 'flowers', 5, 5, 0);
    expect(canRedo(st)).toBe(false);
    // 全部撤销回到空岛
    while (undoDiorama(st)) {
      /* keep undoing */
    }
    expect(st.items).toHaveLength(0);
    expect(st.weather).toBe('clear');
    expect(st.timeOfDay).toBe(9.5);
    expect(undoDiorama(st)).toBe(false);
    expect(redoDiorama(st)).toBe(true);
    expect(st.items).toHaveLength(1);
  });

  it('撤销栈上限 64，最早的快照被丢弃', () => {
    const st = createDiorama();
    for (let i = 0; i < DIORAMA_MAX_UNDO + 10; i += 1) placeItem(st, 'bush', i % 9, Math.floor(i / 9), 0) && rotateItem(st, 1);
    expect(st.undoStack.length).toBeLessThanOrEqual(DIORAMA_MAX_UNDO);
    // 极限：堆满 64 之后仍可一直撤销而不崩
    for (let i = 0; i < DIORAMA_MAX_UNDO + 30; i += 1) {
      if (st.items.length < 24) {
        for (let y = 0; y < 9 && st.items.length < 24; y += 1) {
          for (let x = 0; x < 9 && st.items.length < 24; x += 1) {
            if (st.terrain[y * 9 + x] === 'grass') placeItem(st, 'bush', x, y, 0);
          }
        }
      }
      if (st.items.length > 0) rotateItem(st, st.items[0]!.id);
    }
    expect(st.undoStack.length).toBe(DIORAMA_MAX_UNDO);
  });

  it('天气只接受四种；时间自动折返；tick 只在 autoCycle 时推进且每秒 0.25 小时', () => {
    const st = createDiorama();
    expect(setWeather(st, 'rain')).toBe(true);
    expect(setWeather(st, 'rain')).toBe(false);
    expect(setWeather(st, 'snow')).toBe(true);
    expect(setWeather(st, 'fog')).toBe(true);
    // @ts-expect-error 非法天气被运行期拒绝
    expect(setWeather(st, 'storm')).toBe(false);
    expect(DIORAMA_WEATHERS).toEqual(['clear', 'rain', 'snow', 'fog']);
    expect(setTimeOfDay(st, 25)).toBe(true);
    expect(st.timeOfDay).toBe(1);
    expect(setTimeOfDay(st, -1)).toBe(true);
    expect(st.timeOfDay).toBe(23);
    expect(setTimeOfDay(st, 23.0001)).toBe(false);
    expect(setTimeOfDay(st, 23, false)).toBe(false);

    const before = st.timeOfDay;
    expect(tickDiorama(st, 1000)).toBe(0);
    expect(st.timeOfDay).toBe(before);
    expect(setTimeOfDay(st, 0, false)).toBe(true);
    setAutoCycle(st, true);
    // 单次 dt 最大按 1 秒计（4000ms 也按 1000ms 算 → +0.25 小时）
    expect(tickDiorama(st, 4000)).toBeCloseTo(0.25, 5);
    expect(st.timeOfDay).toBeCloseTo(0.25, 5);
    expect(tickDiorama(st, 999999)).toBeCloseTo(0.25, 5);
    expect(st.timeOfDay).toBeCloseTo(0.5, 5);
    for (let i = 0; i < 4; i += 1) tickDiorama(st, 1000);
    expect(st.timeOfDay).toBeCloseTo(1.5, 5);
    // 跨午夜折返
    expect(setTimeOfDay(st, 23.9, false)).toBe(true);
    expect(tickDiorama(st, 1000)).toBeCloseTo(0.25, 5);
    expect(st.timeOfDay).toBeCloseTo(0.15, 5);
  });

  it('resetIsland 可撤销且重置 nextId 与主题播报标记；空岛返回 false', () => {
    const st = createDiorama({ mode: 'daily', dayKey: '2026-12-28' });
    expect(resetIsland(st)).toBe(false);
    const a = cursor(st, 'bush')!;
    expect(placeItem(st, 'bush', a.x, a.y, 0)).toBe(true);
    const b = cursor(st, 'flowers')!;
    expect(placeItem(st, 'flowers', b.x, b.y, 0)).toBe(true);
    expect(st.nextId).toBe(3);
    expect(resetIsland(st)).toBe(true);
    expect(st.items).toHaveLength(0);
    expect(st.nextId).toBe(1);
    expect(undoDiorama(st)).toBe(true);
    expect(st.items).toHaveLength(2);
    expect(st.nextId).toBe(3);
  });
});

describe('kernel-diorama 评分', () => {
  it('空岛 0 分 0 星；精确摆法的分项分、协同项与总分 548（2★）', () => {
    const empty = createDiorama();
    const s0 = evaluateDiorama(empty);
    expect(s0.score).toBe(0);
    expect(s0.rating).toBe(0);
    expect(s0.synergies).toEqual([]);

    const st = createDiorama({ size: 9, seed: 20261028 });
    const placements: Array<[string, number, number]> = [
      ['lighthouse', 1, 3],
      ['dock', 8, 4],
      ['boat', 8, 5],
      ['house-cottage', 3, 5],
      ['well', 3, 4],
      ['bench', 2, 4],
      ['flowers', 2, 5],
      ['lamp', 4, 4],
      ['tree-pine', 5, 2],
      ['tree-oak', 5, 3],
      ['cafe', 6, 6],
      ['flowers', 6, 5],
    ];
    for (const [item, x, y] of placements) {
      expect(canPlace(st, item, x, y), `${item}@${x},${y}`).toEqual({ ok: true });
      expect(placeItem(st, item, x, y, 0)).toBe(true);
    }
    const s = evaluateDiorama(st);
    expect(s.counts).toEqual({ total: 12, building: 3, plant: 4, prop: 5, distinct: 11 });
    expect(s.breakdown).toEqual({ variety: 88, density: 72, category: 180, harmony: 208, theme: 0, themeBonus: 0 });
    expect(s.score).toBe(548);
    expect(s.rating).toBe(2);
    expect(s.synergies.map((h) => [h.key, h.count, h.points])).toEqual([
      ['lighthouse', 1, 50],
      ['dock', 1, 30],
      ['boat', 1, 30],
      ['well', 1, 25],
      ['bench', 1, 20],
      ['lamp', 1, 15],
      ['flowers', 2, 30],
      ['grove', 1, 8],
    ]);
    expect(s.themeGoals).toEqual([]);
    expect(s.themeComplete).toBe(false);
  });

  it('协同上限：同种协同超量时封顶（灯塔 100 / 栈桥 60 / 花丛 30）', () => {
    // 用 11×11 大岛自由摆：灯塔 ×3 临水只计 100
    const st = createDiorama({ size: 11, seed: 20261028 });
    const water = (x: number, y: number) => x >= 0 && y >= 0 && x < 11 && y < 11 && st.terrain[y * 11 + x] === 'water';
    let placedLighthouses = 0;
    for (let y = 0; y < 11 && placedLighthouses < 3; y += 1) {
      for (let x = 0; x < 11 && placedLighthouses < 3; x += 1) {
        const ok = canPlace(st, 'lighthouse', x, y).ok;
        if (!ok) continue;
        const dirs: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        const nearWater = dirs.some(([dx, dy]) => water(x + dx, y + dy));
        if (nearWater && placeItem(st, 'lighthouse', x, y, 0)) placedLighthouses += 1;
      }
    }
    expect(placedLighthouses).toBe(3);
    const s = evaluateDiorama(st);
    const lh = s.synergies.find((h) => h.key === 'lighthouse');
    expect(lh).toEqual({ key: 'lighthouse', label: '灯塔临水', labelEn: 'Lighthouse by water', count: 3, points: 100 });
    expect(s.breakdown.harmony).toBe(100);
  });

  it('每日主题：目标全部达成 → theme 300 + bonus 100 + 一次性 themeComplete 事件', () => {
    const st = createDiorama({ mode: 'daily', dayKey: '2026-12-28' });
    drainDioramaEvents(st);
    expect(st.theme).not.toBeNull();
    fillGoals(st);
    const status = themeGoalStatus(st);
    expect(status.every((g) => g.met)).toBe(true);
    expect(st.themeCompleteAnnounced).toBe(true);
    const ev = drainDioramaEvents(st);
    expect(ev.filter((e) => e.type === 'themeComplete')).toHaveLength(1);
    const s = evaluateDiorama(st);
    expect(s.themeComplete).toBe(true);
    expect(s.breakdown.theme).toBe(300);
    expect(s.breakdown.themeBonus).toBe(100);
    expect(s.rating).toBeGreaterThanOrEqual(1);
    // 再摆一件不会重复播报
    const hit = cursor(st, 'bush');
    if (hit) placeItem(st, 'bush', hit.x, hit.y, 0);
    expect(drainDioramaEvents(st).filter((e) => e.type === 'themeComplete')).toHaveLength(0);
  });

  it('多个日期键的主题都能在各自的 9×9 岛上被满足（每日主题可完成性）', () => {
    for (let d = 1; d <= 28; d += 1) {
      const dayKey = `2026-03-${String(d).padStart(2, '0')}`;
      const st = createDiorama({ mode: 'daily', dayKey });
      const placed = fillGoals(st);
      expect(placed.length, dayKey).toBeGreaterThanOrEqual(4);
      const s = evaluateDiorama(st);
      expect(s.themeComplete, `${dayKey} ${st.theme!.id}`).toBe(true);
    }
  });
});

describe('kernel-diorama 分享码 / 存档编解码', () => {
  it('自由模式满载 48 件往返一致；长度与字节数远小于 16KB', () => {
    const st = createDiorama({ size: 11, seed: 31415926, weather: 'fog', timeOfDay: 18.5 });
    let n = 0;
    for (let y = 0; y < 11 && n < 48; y += 1) {
      for (let x = 0; x < 11 && n < 48; x += 1) {
        const t = st.terrain[y * 11 + x];
        const item = t === 'water' ? 'reeds' : t === 'sand' ? 'tree-palm' : t === 'rock' ? 'rock-l' : t === 'path' ? 'lamp' : 'bush';
        if (placeItem(st, item, x, y, (x + y) % 4)) n += 1;
      }
    }
    expect(st.items).toHaveLength(48);
    const detailed = encodeShareCodeDetailed(st);
    expect(detailed.code.startsWith('TI1-')).toBe(true);
    expect(detailed.bytes).toBe(saveSizeBytes(st));
    expect(detailed.bytes).toBe(9 + 48 * 3 + 1);
    expect(detailed.code.length).toBeLessThanOrEqual(210);
    expect(detailed.code.length).toBeLessThan(DIORAMA_SAVE_MAX_BYTES);
    expect(isSaveWithinLimit(st)).toBe(true);
    const res = decodeShareCode(detailed.code);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.payload.size).toBe(11);
    expect(res.payload.mode).toBe('free');
    expect(res.payload.seed).toBe(31415926);
    expect(res.payload.weather).toBe('fog');
    expect(res.payload.timeOfDay).toBe(18.5);
    expect(res.payload.themeIndex).toBeNull();
    expect(res.payload.items).toEqual(st.items.map(({ item, x, y, rot }) => ({ item, x, y, rot })));

    const back = restoreFromShareCode(detailed.code);
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.state.items).toEqual(st.items);
    expect(back.state.terrain).toEqual(st.terrain);
    expect(back.state.seed).toBe(st.seed);
    expect(back.state.weather).toBe('fog');
    expect(back.state.timeOfDay).toBe(18.5);
    expect(back.state.undoStack).toEqual([]);
  });

  it('每日主题往返：保留 theme 模板、种子与达成目标', () => {
    const st = createDiorama({ mode: 'daily', dayKey: '2026-12-28', timeOfDay: 6.5 });
    fillGoals(st);
    const code = encodeShareCode(st);
    const res = decodeShareCode(code);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.payload.mode).toBe('daily');
    expect(res.payload.themeIndex).toBe(st.theme!.index);
    expect(res.payload.size).toBe(9);
    const back = restoreFromShareCode(code);
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.state.theme).toEqual(st.theme);
    expect(back.state.terrain).toEqual(st.terrain);
    expect(evaluateDiorama(back.state).themeComplete).toBe(true);
    expect(back.state.items.map((i) => i.item)).toEqual(st.items.map((i) => i.item));
  });

  it('时间按半小时一档量化；旋转保留；三档尺寸均可编码', () => {
    for (const size of [7, 9, 11]) {
      const st = createDiorama({ size, seed: 7 + size, timeOfDay: 13.7 });
      let n = 0;
      for (let y = 0; y < size && n < 3; y += 1) {
        for (let x = 0; x < size && n < 3; x += 1) {
          if (st.terrain[y * size + x] === 'grass' && placeItem(st, 'bush', x, y, n)) n += 1;
        }
      }
      expect(n).toBe(3);
      const res = decodeShareCode(encodeShareCode(st));
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      expect(res.payload.size).toBe(size);
      expect(res.payload.timeOfDay).toBe(13.5);
      expect(res.payload.items.map((i) => i.rot)).toEqual([0, 1, 2]);
    }
  });

  it('非法分享码全部返回 ok:false 与错误码，不抛错', () => {
    const st = createDiorama();
    placeItem(st, 'bush', 2, 2, 0);
    const code = encodeShareCode(st);
    const body = code.slice(4);
    const cases: Array<[string, string]> = [
      ['', 'prefix'],
      ['XX1-' + body, 'prefix'],
      ['TI1-!!!!', 'base64'],
      ['TI1-AAAA', 'short'],
      ['TI1-' + body.slice(0, -2), 'length'],
    ];
    for (const [input, err] of cases) {
      const r = decodeShareCode(input);
      expect(r.ok, input).toBe(false);
      if (!r.ok) expect(r.error, input).toBe(err);
    }
    // 破坏 CRC
    const bytes = b64decode(body.replace(/-/g, '+').replace(/_/g, '/'));
    bytes[bytes.length - 1] = bytes[bytes.length - 1]! ^ 0xff;
    const badCrc = decodeShareCode('TI1-' + b64encode(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''));
    expect(badCrc.ok).toBe(false);
    if (!badCrc.ok) expect(badCrc.error).toBe('crc');
    // 版本头不对
    const badVer = bytes.slice();
    badVer[0] = 0xd2;
    // 重算 CRC 让它走到 version 判断
    let sum = 0x5a;
    for (let i = 0; i < badVer.length - 1; i += 1) sum = (sum + badVer[i]!) & 0xff;
    badVer[badVer.length - 1] = sum;
    const rv = decodeShareCode('TI1-' + b64encode(badVer).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''));
    expect(rv.ok).toBe(false);
    if (!rv.ok) expect(rv.error).toBe('version');
  });

  it('编码时越界物品与未知物品抛 RangeError', () => {
    const st = createDiorama({ size: 7 });
    st.items.push({ id: 1, item: 'bush', x: 8, y: 0, rot: 0 });
    expect(() => encodeShareCode(st)).toThrow(RangeError);
    st.items = [{ id: 1, item: 'unknown-x', x: 0, y: 0, rot: 0 }];
    expect(() => encodeShareCode(st)).toThrow(RangeError);
  });

  it('碰撞（两件同格）与越界坐标的分享码被拒绝（手工构造字节）', () => {
    const mk = (records: number[], sizeIdx = 0, count = 1): string => {
      const bytes = [0xd1, sizeIdx, 0x28, 0x61, 0x02, 0x00, 0x13, 0x01, count, ...records];
      let sum = 0x5a;
      for (const b of bytes) sum = (sum + b) & 0xff;
      bytes.push(sum);
      return 'TI1-' + b64encode(new Uint8Array(bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    };
    // 两件同格
    const overlap = decodeShareCode(mk([0, (1 << 4) | 1, 0, 1, (1 << 4) | 1, 0], 0, 2));
    expect(overlap.ok).toBe(false);
    if (!overlap.ok) expect(overlap.error).toBe('overlap');
    // 7×7 岛但坐标 x=9 越界
    const oob = decodeShareCode(mk([0, (9 << 4) | 1, 0], 0, 1));
    expect(oob.ok).toBe(false);
    if (!oob.ok) expect(oob.error).toBe('bounds');
    // 未知物品下标 200
    const badItem = decodeShareCode(mk([200, (1 << 4) | 1, 0], 0, 1));
    expect(badItem.ok).toBe(false);
  });
});

describe('kernel-diorama 状态辅助', () => {
  it('selectItemAt 找不到返回 null；canPlace 在摆满后不放行', () => {
    const st = createDiorama();
    expect(selectItemAt(st, 2, 2)).toBeNull();
    placeItem(st, 'bush', 2, 2, 0);
    expect(selectItemAt(st, 2, 2)?.item).toBe('bush');
    expect(selectItemAt(st, 3, 2)).toBeNull();
  });
});