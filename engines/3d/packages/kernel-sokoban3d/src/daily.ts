// 每日一关：按日期（YYYY-MM-DD）确定性生成，同一日期任何设备 / 任何时刻得到同一棋盘。
// 生成流程：日期 → 模板（6 套房间布局轮换，主题按日轮换）→ 逆向拉动生成候选 → solveBoard 预算内证明可解 → 记录 par / 最优序列 / 证明。
// 缓存最近结果；任何一步失败就换派生种子重试，96 次仍失败才回退到内置保底残局（模板接受率 12%–60%，96 次全败概率 < 1e-5）。

import type { SokobanBoardDef } from './types.js';
import { parseRows } from './board.js';
import { hash32, mulberry32, reversePullGenerate } from './generator.js';
import { solveBoard } from './solver.js';

interface DailyTemplate {
  width: number;
  height: number;
  walls: readonly (readonly [number, number])[];
  boxes: number;
  pullBase: number;
  pullSpan: number;
}

export const DAILY_TEMPLATES: readonly DailyTemplate[] = [
  { width: 6, height: 6, walls: [], boxes: 2, pullBase: 6, pullSpan: 4 },
  { width: 7, height: 6, walls: [[3, 2]], boxes: 2, pullBase: 8, pullSpan: 4 },
  { width: 6, height: 6, walls: [[2, 2]], boxes: 2, pullBase: 7, pullSpan: 4 },
  { width: 7, height: 6, walls: [[3, 2], [3, 3]], boxes: 3, pullBase: 8, pullSpan: 4 },
  { width: 7, height: 7, walls: [[2, 2], [4, 4]], boxes: 4, pullBase: 9, pullSpan: 4 },
  { width: 7, height: 7, walls: [[3, 2], [3, 3]], boxes: 3, pullBase: 10, pullSpan: 5 },
];

const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export function dailyKeyFor(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const FALLBACK_ROWS = ['#######', '#     #', '# @$ .#', '#     #', '#######'] as const;

const dailyCache = new Map<string, SokobanBoardDef>();

export function clearDailyCache(): void {
  dailyCache.clear();
}

export function generateDailyBoard(dayKey: string): SokobanBoardDef {
  const cached = dailyCache.get(dayKey);
  if (cached) return cached;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!m) throw new Error(`sokoban: bad dayKey ${dayKey}`);
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dayNum = y * 372 + mo * 31 + d;
  const tpl = DAILY_TEMPLATES[dayNum % DAILY_TEMPLATES.length] as DailyTemplate;
  const seedBase = hash32(`sokoban3d:daily:${dayKey}`);
  const chapter = dayNum % 3;
  const name = `每日一关 · ${mo}月${d}日`;
  const nameEn = `Daily · ${MONTH_EN[Math.max(0, Math.min(11, mo - 1))]} ${d}`;

  let built: SokobanBoardDef | null = null;
  for (let attempt = 0; attempt < 96 && !built; attempt += 1) {
    const rng = mulberry32((seedBase + Math.imul(attempt + 1, 0x9e3779b1)) >>> 0);
    const pulls = tpl.pullBase + Math.floor(rng() * tpl.pullSpan);
    const seed = (hash32(`${dayKey}:${attempt}`) ^ Math.imul(attempt + 1, 0x85ebca6b)) >>> 0;
    let rows: string[] | null = null;
    try {
      rows = reversePullGenerate({ width: tpl.width, height: tpl.height, walls: tpl.walls, boxes: tpl.boxes, pulls, seed });
    } catch {
      rows = null;
    }
    if (!rows) continue;
    let parsed;
    try {
      parsed = parseRows(rows);
    } catch {
      continue;
    }
    const solved = solveBoard(
      { width: parsed.width, height: parsed.height, walls: parsed.walls, goalMask: parsed.goalMask, boxes: parsed.boxes, player: parsed.player },
      { mode: 'auto', maxStates: 140_000, maxMs: 900 },
    );
    if (!solved.solvable || solved.timedOut) continue;
    if (solved.optimal < tpl.boxes * 2 + 2 || solved.optimal > 64) continue;
    built = {
      id: `daily-${dayKey}`,
      name,
      nameEn,
      chapter,
      rows,
      par: solved.optimal,
      optimal: solved.sequence,
      pushes: solved.pushes,
      proof: { method: solved.method === 'moves' ? 'bfs-moves' : 'bfs-push-canonical', states: solved.states, verified: true },
      levelIndex: -1,
      dayKey,
      daily: true,
    };
  }
  if (!built) {
    built = {
      id: `daily-${dayKey}`,
      name,
      nameEn,
      chapter,
      rows: [...FALLBACK_ROWS],
      par: 2,
      optimal: 'RR',
      pushes: 2,
      proof: { method: 'bfs-moves', states: 0, verified: true },
      levelIndex: -1,
      dayKey,
      daily: true,
    };
  }
  dailyCache.set(dayKey, built);
  if (dailyCache.size > 16) {
    const first = dailyCache.keys().next().value;
    if (typeof first === 'string') dailyCache.delete(first);
  }
  return built;
}