// kernel-room-decor 评分：目标进度 / 风格契合 / 灯光氛围 / 绿植生机 / 空间层次 / 预算纪律 六维，
// 总分 0–1000，任务模式 0–3 星（达标 + 分数线），自由模式按综合舒适度给 0–3 星。

import { ROOM_ITEM_MAP } from './catalog.js';
import { currentTask, totalBudgetSpent } from './state.js';
import { goalLabel } from './tasks.js';
import {
  CATEGORY_LABELS,
  STYLE_TAGS,
  type GoalProgress,
  type ItemDef,
  type RoomEvaluation,
  type RoomGoal,
  type RoomState,
  type RoomTask,
  type StyleTag,
} from './types.js';

export const SCORE_MAX = Object.freeze({ goals: 420, style: 180, light: 120, green: 90, layout: 150, budget: 40 });
export const MAX_SCORE = 1000;
export const FREE_RICHNESS_CAP = 16;

function goalHave(state: RoomState, goal: RoomGoal): number {
  const items = state.items;
  switch (goal.kind) {
    case 'item':
      return items.filter((p) => p.itemId === goal.key).length;
    case 'category':
      return items.filter((p) => ROOM_ITEM_MAP[p.itemId]?.cat === goal.key).length;
    case 'tag':
      return items.filter((p) => ROOM_ITEM_MAP[p.itemId]?.tags.includes(goal.key as StyleTag)).length;
    case 'wallpaper':
      return state.wallpaper === Number(goal.key) ? 1 : 0;
    case 'flooring':
      return state.flooring === Number(goal.key) ? 1 : 0;
    case 'time':
      return state.time === goal.key ? 1 : 0;
    case 'light':
      return items.filter((p) => Boolean(ROOM_ITEM_MAP[p.itemId]?.light)).length;
    case 'total':
      return items.length;
    case 'wall':
      return items.filter((p) => ROOM_ITEM_MAP[p.itemId]?.slot === 'wall').length;
    case 'plant':
      return items.filter((p) => ROOM_ITEM_MAP[p.itemId]?.cat === 'plant').length;
    case 'rug':
      return items.filter((p) => ROOM_ITEM_MAP[p.itemId]?.slot === 'rug').length;
    default:
      return 0;
  }
}

export function evaluateGoals(state: RoomState, goals: readonly RoomGoal[]): GoalProgress[] {
  return goals.map((goal) => {
    const have = goalHave(state, goal);
    const need = Math.max(1, goal.count);
    const done = have >= need;
    return { goal, have: Math.min(have, need), need, done, ratio: done ? 1 : Math.min(1, have / need) };
  });
}

function dominantStyleOf(items: readonly { itemId: string }[]): { style: StyleTag; matches: number } {
  const counts: Record<StyleTag, number> = { cozy: 0, natural: 0, modern: 0, retro: 0 };
  for (const p of items) {
    const def = ROOM_ITEM_MAP[p.itemId];
    if (!def) continue;
    for (const t of def.tags) counts[t] += 1;
  }
  let best: StyleTag = STYLE_TAGS[0]!;
  for (const t of STYLE_TAGS) {
    if (counts[t] > counts[best]) best = t;
  }
  const matches = items.filter((p) => ROOM_ITEM_MAP[p.itemId]?.tags.includes(best)).length;
  return { style: best, matches };
}

function lightScore(count: number, time: 'day' | 'night'): number {
  if (count <= 0) return 0;
  if (time === 'night') return count === 1 ? 100 : count === 2 ? 115 : 120;
  return count === 1 ? 60 : count === 2 ? 85 : 100;
}

export function evaluateRoom(state: RoomState, taskOverride?: RoomTask | null): RoomEvaluation {
  const task = taskOverride !== undefined ? taskOverride : currentTask(state);
  const items = state.items;
  const defs = items.map((p) => ROOM_ITEM_MAP[p.itemId]).filter((d): d is ItemDef => Boolean(d));
  const itemCount = items.length;

  const lightCount = defs.filter((d) => Boolean(d.light)).length;
  const plantCount = defs.filter((d) => d.cat === 'plant').length;
  const wallCount = defs.filter((d) => d.slot === 'wall').length;
  const rugCount = defs.filter((d) => d.slot === 'rug').length;
  const categoryCount = new Set(defs.map((d) => d.cat)).size;

  const spent = totalBudgetSpent(state);
  const budget = task ? task.budget : 0;
  const overBudget = Boolean(task) && spent > budget;

  // 1) 目标进度（任务 / 每日）或丰富度（自由）
  const goals = task ? evaluateGoals(state, task.goals) : [];
  let goalsPts = 0;
  if (task) {
    if (goals.length > 0) {
      const avg = goals.reduce((a, g) => a + g.ratio, 0) / goals.length;
      goalsPts = Math.round(SCORE_MAX.goals * avg);
    } else {
      goalsPts = SCORE_MAX.goals;
    }
  } else {
    goalsPts = Math.round((SCORE_MAX.goals * Math.min(itemCount, FREE_RICHNESS_CAP)) / FREE_RICHNESS_CAP);
  }

  // 2) 风格契合
  const targetStyle: StyleTag = task ? task.style : dominantStyleOf(items).style;
  const styleMatches = items.filter((p) => ROOM_ITEM_MAP[p.itemId]?.tags.includes(targetStyle)).length;
  const coverage = Math.min(1, itemCount / 6);
  const matchRatio = itemCount > 0 ? Math.min(1, styleMatches / itemCount / 0.8) : 0;
  const stylePts = Math.round(SCORE_MAX.style * matchRatio * coverage);

  // 3) 灯光氛围
  const lightPts = lightScore(lightCount, state.time);

  // 4) 绿植生机
  const greenPts = Math.round((SCORE_MAX.green * Math.min(plantCount, 3)) / 3);

  // 5) 空间层次：墙面装饰(50) + 地毯(40) + 品类广度(60)
  const wallPts = Math.round((50 * Math.min(wallCount, 4)) / 4);
  const rugPts = rugCount >= 1 ? 40 : 0;
  const catPts = Math.round((60 * Math.min(categoryCount, 6)) / 6);
  const layoutPts = wallPts + rugPts + catPts;

  // 6) 预算纪律
  const budgetPts = overBudget ? 0 : SCORE_MAX.budget;

  const score = Math.max(0, Math.min(MAX_SCORE, goalsPts + stylePts + lightPts + greenPts + layoutPts + budgetPts));
  const allGoalsDone = goals.every((g) => g.done);
  const passed = task ? allGoalsDone && !overBudget : true;

  let stars = 0;
  if (task) {
    if (passed) stars = score >= task.par ? 3 : score >= Math.round(task.par * 0.8) ? 2 : 1;
  } else if (itemCount >= 3) {
    stars = score >= 870 ? 3 : score >= 700 ? 2 : 1;
  }

  const suggestions: string[] = [];
  if (task) {
    for (const g of goals) {
      if (!g.done && suggestions.length < 2) {
        suggestions.push(`还差：${goalLabel(g.goal, 'zh')}（${g.have}/${g.need}）`);
      }
    }
    if (overBudget) suggestions.push(`预算超支 ${spent - budget}，换掉或删掉一件大件吧`);
  }
  if (itemCount === 0) {
    suggestions.push('点击下方家具，从第一件开始布置你的小房间');
  } else {
    if (state.time === 'night' && lightCount === 0) suggestions.push('夜色已深，点亮一盏灯具会更有氛围');
    if (plantCount === 0) suggestions.push('添一盆绿植，让房间多一点生机');
    if (wallCount === 0) suggestions.push('墙面还空着，挂一幅画或装个壁钟吧');
    if (state.time === 'night' && lightCount === 1 && suggestions.length < 4) suggestions.push('再加一盏灯，夜晚的光会更有层次');
  }

  return {
    score,
    stars,
    passed,
    breakdown: {
      goals: goalsPts,
      style: stylePts,
      light: lightPts,
      green: greenPts,
      layout: layoutPts,
      budget: budgetPts,
    },
    maxBreakdown: { ...SCORE_MAX },
    goals,
    spent,
    budget,
    overBudget,
    dominantStyle: targetStyle,
    styleMatches,
    itemCount,
    lightCount,
    plantCount,
    wallCount,
    rugCount,
    categoryCount,
    suggestions: suggestions.slice(0, 4),
  };
}

/** 给 UI 的维度中文名（评分明细面板用）。 */
export const BREAKDOWN_LABELS: Readonly<Record<keyof RoomEvaluation['breakdown'], { zh: string; en: string }>> = {
  goals: { zh: '目标进度', en: 'Goals' },
  style: { zh: '风格契合', en: 'Style' },
  light: { zh: '灯光氛围', en: 'Lighting' },
  green: { zh: '绿植生机', en: 'Greenery' },
  layout: { zh: '空间层次', en: 'Layout' },
  budget: { zh: '预算纪律', en: 'Budget' },
};

export function categoryLabel(key: ItemDef['cat']): string {
  return CATEGORY_LABELS[key]?.zh ?? key;
}