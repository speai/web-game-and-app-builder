// kernel-diorama 评分：多样性 / 密度 / 三品类齐全 / 邻接协同 / 每日主题目标。
// 纯函数：由 state 现算，不写回 state。

import {
  DIORAMA_ITEM_MAP,
  type DioramaState,
  type ItemCategory,
  type PlacedItem,
  type ThemeGoal,
} from './types.js';

const TREE_IDS = new Set(['tree-pine', 'tree-oak', 'tree-sakura', 'tree-palm', 'tree-birch']);

export interface SynergyHit {
  key: string;
  label: string;
  labelEn: string;
  count: number;
  points: number;
}

export interface ThemeGoalStatus {
  goal: ThemeGoal;
  have: number;
  met: boolean;
}

export interface DioramaScore {
  score: number;
  rating: 0 | 1 | 2 | 3;
  breakdown: {
    variety: number;
    density: number;
    category: number;
    harmony: number;
    theme: number;
    themeBonus: number;
  };
  synergies: SynergyHit[];
  themeGoals: ThemeGoalStatus[];
  themeComplete: boolean;
  counts: { total: number; building: number; plant: number; prop: number; distinct: number };
}

export const RATING_THRESHOLDS: readonly [number, number, number] = [800, 450, 150];

const DIRS4: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

interface Grid {
  size: number;
  at: Map<number, PlacedItem>;
}

function buildGrid(state: Pick<DioramaState, 'size' | 'items'>): Grid {
  const at = new Map<number, PlacedItem>();
  for (const it of state.items) at.set(it.y * state.size + it.x, it);
  return { size: state.size, at };
}

function neighbors(grid: Grid, it: PlacedItem): PlacedItem[] {
  const out: PlacedItem[] = [];
  for (const [dx, dy] of DIRS4) {
    const hit = grid.at.get((it.y + dy) * grid.size + (it.x + dx));
    if (hit) out.push(hit);
  }
  return out;
}

function nearTerrain(state: Pick<DioramaState, 'size' | 'terrain'>, it: PlacedItem, pred: (t: string) => boolean): boolean {
  for (const [dx, dy] of DIRS4) {
    const x = it.x + dx;
    const y = it.y + dy;
    if (x < 0 || y < 0 || x >= state.size || y >= state.size) continue;
    if (pred(state.terrain[y * state.size + x] ?? '')) return true;
  }
  return false;
}

function cap(hits: SynergyHit[], key: string, label: string, labelEn: string, count: number, per: number, max: number): void {
  const points = Math.min(max, count * per);
  if (points > 0) hits.push({ key, label, labelEn, count, points });
}

/** 统计某物品 / 品类的已摆放数量 */
export function countPlaced(items: readonly PlacedItem[], goal: ThemeGoal): number {
  if (goal.kind === 'category') {
    let n = 0;
    for (const it of items) if (DIORAMA_ITEM_MAP[it.item]?.cat === goal.key) n += 1;
    return n;
  }
  let n = 0;
  for (const it of items) if (it.item === goal.key) n += 1;
  return n;
}

export function themeGoalStatus(state: Pick<DioramaState, 'theme' | 'items'>): ThemeGoalStatus[] {
  if (!state.theme) return [];
  return state.theme.goals.map((goal) => {
    const have = countPlaced(state.items, goal);
    return { goal, have, met: have >= goal.count };
  });
}

export function evaluateDiorama(state: Pick<DioramaState, 'size' | 'items' | 'terrain' | 'theme'>): DioramaScore {
  const grid = buildGrid(state);
  const byCat: Record<ItemCategory, number> = { building: 0, plant: 0, prop: 0 };
  const distinct = new Set<string>();
  for (const it of state.items) {
    const def = DIORAMA_ITEM_MAP[it.item];
    if (def) byCat[def.cat] += 1;
    distinct.add(it.item);
  }

  // 多样性：每件不同物品 8 分（上限 24 种）
  const variety = Math.min(24, distinct.size) * 8;
  // 密度：每件 6 分（上限 24 件）
  const density = Math.min(24, state.items.length) * 6;
  // 品类齐全：三品类各 60
  const category = (byCat.building > 0 ? 60 : 0) + (byCat.plant > 0 ? 60 : 0) + (byCat.prop > 0 ? 60 : 0);

  // ---- 邻接协同 ----
  const hits: SynergyHit[] = [];
  let lighthouse = 0;
  let dockShore = 0;
  let boatDock = 0;
  let wellBuilding = 0;
  let benchGreen = 0;
  let lampPath = 0;
  let flowersBuilding = 0;
  let grovePairs = 0;
  const seenGrove = new Set<string>();
  for (const it of state.items) {
    const nb = neighbors(grid, it);
    if (it.item === 'lighthouse' && nearTerrain(state, it, (t) => t === 'water')) lighthouse += 1;
    if (it.item === 'dock' && nearTerrain(state, it, (t) => t === 'grass' || t === 'sand' || t === 'rock' || t === 'path')) dockShore += 1;
    if (it.item === 'boat' && nb.some((o) => o.item === 'dock')) boatDock += 1;
    if (it.item === 'well' && nb.some((o) => DIORAMA_ITEM_MAP[o.item]?.cat === 'building')) wellBuilding += 1;
    if (it.item === 'bench' && nb.some((o) => DIORAMA_ITEM_MAP[o.item]?.cat === 'plant')) benchGreen += 1;
    if (it.item === 'lamp') {
      const nearBuilding = nb.some((o) => DIORAMA_ITEM_MAP[o.item]?.cat === 'building');
      if (nearBuilding || nearTerrain(state, it, (t) => t === 'path')) lampPath += 1;
    }
    if (it.item === 'flowers' && nb.some((o) => DIORAMA_ITEM_MAP[o.item]?.cat === 'building')) flowersBuilding += 1;
    if (TREE_IDS.has(it.item)) {
      for (const o of nb) {
        if (!TREE_IDS.has(o.item)) continue;
        const a = Math.min(it.id, o.id);
        const b = Math.max(it.id, o.id);
        const key = `${a}:${b}`;
        if (!seenGrove.has(key)) {
          seenGrove.add(key);
          grovePairs += 1;
        }
      }
    }
  }
  cap(hits, 'lighthouse', '灯塔临水', 'Lighthouse by water', lighthouse, 50, 100);
  cap(hits, 'dock', '栈桥接岸', 'Dock meets shore', dockShore, 30, 60);
  cap(hits, 'boat', '帆船泊桥', 'Boat beside dock', boatDock, 30, 60);
  cap(hits, 'well', '水井邻屋', 'Well beside a building', wellBuilding, 25, 50);
  cap(hits, 'bench', '长椅伴绿', 'Bench among greenery', benchGreen, 20, 40);
  cap(hits, 'lamp', '路灯照路', 'Lamp lights the way', lampPath, 15, 45);
  cap(hits, 'flowers', '花丛映屋', 'Flowers by a building', flowersBuilding, 15, 30);
  cap(hits, 'grove', '树影成林', 'Grove of trees', grovePairs, 8, 40);
  const harmony = hits.reduce((a, h) => a + h.points, 0);

  // ---- 每日主题 ----
  const goalStatus = themeGoalStatus(state);
  let theme = 0;
  let themeBonus = 0;
  let themeComplete = false;
  if (goalStatus.length > 0) {
    const met = goalStatus.filter((g) => g.met).length;
    theme = Math.floor((300 * met) / goalStatus.length);
    themeComplete = met === goalStatus.length;
    if (themeComplete) themeBonus = 100;
  }

  const score = variety + density + category + harmony + theme + themeBonus;
  const rating: 0 | 1 | 2 | 3 = score >= RATING_THRESHOLDS[0] ? 3 : score >= RATING_THRESHOLDS[1] ? 2 : score >= RATING_THRESHOLDS[2] ? 1 : 0;
  return {
    score,
    rating,
    breakdown: { variety, density, category, harmony, theme, themeBonus },
    synergies: hits,
    themeGoals: goalStatus,
    themeComplete,
    counts: { total: state.items.length, building: byCat.building, plant: byCat.plant, prop: byCat.prop, distinct: distinct.size },
  };
}