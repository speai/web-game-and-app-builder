// @games3d/level — 网格关卡通用层：ASCII 关卡解析 + 结构校验 + 连通性/可解性证明（BFS 带星星掩码）+ 评星与计分 + 每日程序化关卡。
// 所有函数纯函数、确定性；不碰 DOM / 时钟 / 随机（每日生成只用 @games3d/core 的种子 RNG）。

import { fnv1a32, nextInt, type RngState } from '@games3d/core';

export * from './platformer.js';
export const LEVEL_VERSION = '0.12.0';

export type LevelTheme = 0 | 1 | 2;

export interface Cell {
  col: number;
  row: number;
}

export interface MoverDef {
  /** 起始格（往返的一个端点） */
  col: number;
  row: number;
  /** 移动轴：'x' 水平（列），'z' 垂直（行） */
  axis: 'x' | 'z';
  /** 从起点沿 +轴 方向的格数（>= 1） */
  range: number;
  /** 往返一个周期的毫秒数 */
  periodMs: number;
  /** 相位偏移毫秒 */
  phaseMs?: number;
}

export interface ResolvedMover extends Cell {
  axis: 'x' | 'z';
  range: number;
  periodMs: number;
  phaseMs: number;
}

export interface LevelSource {
  id: string;
  nameZh: string;
  nameEn: string;
  theme: LevelTheme;
  /** ASCII 网格，每行等宽；row 0 在最上方（世界 z = row） */
  grid: readonly string[];
  movers?: readonly MoverDef[];
  flipper?: { periodMs: number; phaseMs?: number };
  /** 三星时间基准（毫秒）；超时不再加时加分 */
  parMs?: number;
  hintZh?: string;
  hintEn?: string;
}

export interface ParsedLevel {
  id: string;
  nameZh: string;
  nameEn: string;
  theme: LevelTheme;
  width: number;
  height: number;
  /** 行数组的不可变副本；字符含义见 TILE 常量 */
  tiles: readonly string[];
  start: Cell;
  goal: Cell;
  stars: readonly Cell[];
  pits: readonly Cell[];
  conveyors: readonly { col: number; row: number; dx: number; dz: number }[];
  flippers: readonly Cell[];
  walls: readonly Cell[];
  movers: readonly ResolvedMover[];
  /** 所有移动挡板扫过的格子（含起点与终点），这些格在可解性证明里按「不可通行」保守处理 */
  moverCells: readonly Cell[];
  flipperPeriodMs: number;
  flipperPhaseMs: number;
  parMs: number;
  hintZh: string;
  hintEn: string;
}

export const TILE = {
  wall: '#',
  floor: '.',
  pit: 'O',
  start: 'S',
  goal: 'G',
  star: '*',
  convRight: '>',
  convLeft: '<',
  convUp: '^',
  convDown: 'v',
  flipper: 'F',
} as const;

export const LEVEL_DEFAULT_PAR_MS = 30_000;
export const LEVEL_MIN_SIZE = 5;
export const LEVEL_MAX_STARS = 8;

export interface LevelValidationResult {
  ok: boolean;
  errors: string[];
  level?: ParsedLevel;
}

const ID_RE = /^[a-z0-9][a-z0-9-]{1,31}$/;

function cellKey(col: number, row: number): string {
  return `${col},${row}`;
}

/** 解析 + 结构校验。任何一条不满足都返回 ok=false 与中文错误列表。 */
export function validateLevel(src: LevelSource, opts: { requireSolvable?: boolean } = {}): LevelValidationResult {
  const errors: string[] = [];
  if (!ID_RE.test(src.id ?? '')) errors.push(`id 非法（需小写 a-z0-9-，2..32 字符）: ${String(src.id)}`);
  if (!src.nameZh || !src.nameEn) errors.push('缺少 nameZh / nameEn');
  if (src.theme !== 0 && src.theme !== 1 && src.theme !== 2) errors.push(`theme 必须为 0/1/2，收到 ${String(src.theme)}`);
  if (!Array.isArray(src.grid) || src.grid.length < LEVEL_MIN_SIZE) {
    errors.push(`网格行数不足（至少 ${LEVEL_MIN_SIZE} 行）`);
    return { ok: false, errors };
  }
  const height = src.grid.length;
  const width = (src.grid[0] ?? '').length;
  if (width < LEVEL_MIN_SIZE) errors.push(`网格宽度不足（至少 ${LEVEL_MIN_SIZE} 列）`);
  const tiles = src.grid.map((row) => String(row));
  for (let r = 0; r < height; r += 1) {
    if (tiles[r]!.length !== width) errors.push(`第 ${r} 行宽度 ${tiles[r]!.length} ≠ ${width}`);
  }
  if (errors.length) return { ok: false, errors };

  const starts: Cell[] = [];
  const goals: Cell[] = [];
  const stars: Cell[] = [];
  const pits: Cell[] = [];
  const walls: Cell[] = [];
  const flippers: Cell[] = [];
  const conveyors: Array<{ col: number; row: number; dx: number; dz: number }> = [];
  const allowed = new Set<string>(Object.values(TILE));
  for (let r = 0; r < height; r += 1) {
    for (let c = 0; c < width; c += 1) {
      const ch = tiles[r]![c]!;
      if (!allowed.has(ch)) {
        errors.push(`未知字符 '${ch}' @ (${c},${r})`);
        continue;
      }
      const onEdge = r === 0 || r === height - 1 || c === 0 || c === width - 1;
      if (onEdge && ch !== TILE.wall) errors.push(`外圈必须全是墙 '#' @ (${c},${r}) 是 '${ch}'`);
      if (ch === TILE.start) starts.push({ col: c, row: r });
      else if (ch === TILE.goal) goals.push({ col: c, row: r });
      else if (ch === TILE.star) stars.push({ col: c, row: r });
      else if (ch === TILE.pit) pits.push({ col: c, row: r });
      else if (ch === TILE.wall) walls.push({ col: c, row: r });
      else if (ch === TILE.flipper) flippers.push({ col: c, row: r });
      else if (ch === TILE.convRight) conveyors.push({ col: c, row: r, dx: 1, dz: 0 });
      else if (ch === TILE.convLeft) conveyors.push({ col: c, row: r, dx: -1, dz: 0 });
      else if (ch === TILE.convUp) conveyors.push({ col: c, row: r, dx: 0, dz: -1 });
      else if (ch === TILE.convDown) conveyors.push({ col: c, row: r, dx: 0, dz: 1 });
    }
  }
  if (starts.length !== 1) errors.push(`必须恰有 1 个起点 S，收到 ${starts.length}`);
  if (goals.length !== 1) errors.push(`必须恰有 1 个终点 G，收到 ${goals.length}`);
  if (stars.length < 1) errors.push('至少需要 1 颗星 *');
  if (stars.length > LEVEL_MAX_STARS) errors.push(`星星数量 ${stars.length} 超过上限 ${LEVEL_MAX_STARS}（位掩码）`);

  // 移动挡板校验
  const movers: ResolvedMover[] = [];
  const moverCells = new Map<string, Cell>();
  const sources = src.movers ?? [];
  for (let i = 0; i < sources.length; i += 1) {
    const m = sources[i]!;
    const tag = `mover[${i}]`;
    if (m.axis !== 'x' && m.axis !== 'z') {
      errors.push(`${tag} axis 必须是 x 或 z`);
      continue;
    }
    if (!Number.isInteger(m.range) || m.range < 1 || m.range > 8) {
      errors.push(`${tag} range 必须是 1..8 的整数`);
      continue;
    }
    if (!(m.periodMs >= 800) || !Number.isFinite(m.periodMs)) {
      errors.push(`${tag} periodMs 必须 >= 800`);
      continue;
    }
    if (!Number.isInteger(m.col) || !Number.isInteger(m.row) || m.col < 0 || m.row < 0 || m.col >= width || m.row >= height) {
      errors.push(`${tag} 起点越界 (${m.col},${m.row})`);
      continue;
    }
    const phaseMs = Math.max(0, m.phaseMs ?? 0);
    movers.push({ col: m.col, row: m.row, axis: m.axis, range: m.range, periodMs: m.periodMs, phaseMs });
    for (let k = 0; k <= m.range; k += 1) {
      const cc = m.col + (m.axis === 'x' ? k : 0);
      const rr = m.row + (m.axis === 'z' ? k : 0);
      if (cc < 1 || cc > width - 2 || rr < 1 || rr > height - 2) {
        errors.push(`${tag} 扫掠路径越出内圈 @ (${cc},${rr})`);
        continue;
      }
      const ch = tiles[rr]![cc]!;
      if (ch !== TILE.floor) errors.push(`${tag} 扫掠格 (${cc},${rr}) 必须是空地板 '.'，收到 '${ch}'`);
      const key = cellKey(cc, rr);
      if (!moverCells.has(key)) moverCells.set(key, { col: cc, row: rr });
    }
  }

  const flipperPeriodMs = src.flipper?.periodMs ?? 3600;
  const flipperPhaseMs = Math.max(0, src.flipper?.phaseMs ?? 0);
  if (flippers.length > 0 && !(flipperPeriodMs >= 800 && Number.isFinite(flipperPeriodMs))) {
    errors.push('flipper.periodMs 必须 >= 800');
  }
  const parMs = src.parMs ?? LEVEL_DEFAULT_PAR_MS;
  if (!(parMs >= 3000) || !Number.isFinite(parMs)) errors.push('parMs 必须 >= 3000');

  if (errors.length) return { ok: false, errors };

  const level: ParsedLevel = {
    id: src.id,
    nameZh: src.nameZh,
    nameEn: src.nameEn,
    theme: src.theme,
    width,
    height,
    tiles,
    start: starts[0]!,
    goal: goals[0]!,
    stars,
    pits,
    conveyors,
    flippers,
    walls,
    movers,
    moverCells: [...moverCells.values()].sort((a, b) => a.row - b.row || a.col - b.col),
    flipperPeriodMs,
    flipperPhaseMs,
    parMs,
    hintZh: src.hintZh ?? '',
    hintEn: src.hintEn ?? '',
  };

  if (opts.requireSolvable) {
    const reach = bfsReachable(level);
    if (!reach.goalReachable) errors.push('终点不可达（静态连通性）');
    if (reach.unreachableStars.length) errors.push(`有 ${reach.unreachableStars.length} 颗星不可达: ${reach.unreachableStars.map((i) => `#${i}`).join(',')}`);
    const proof = proveSolvable(level);
    if (!proof.solvable) errors.push(`不存在「集齐全部星星并到达终点」的路径（状态空间 ${proof.statesExplored} 已穷尽）`);
  }
  return errors.length ? { ok: false, errors } : { ok: true, errors: [], level };
}

/** 保底解析：校验通过返回 level，否则抛错（关卡集在模块加载/单测中调用）。 */
export function parseLevel(src: LevelSource, opts: { requireSolvable?: boolean } = { requireSolvable: true }): ParsedLevel {
  const res = validateLevel(src, opts);
  if (!res.ok || !res.level) throw new Error(`invalid level ${src.id}: ${res.errors.join('; ')}`);
  return res.level;
}

function isPassableChar(ch: string): boolean {
  return ch !== TILE.wall && ch !== TILE.pit;
}

/**
 * 静态连通性：从起点 BFS。移动挡板扫掠格按障碍保守处理；翻板（桥面闭合时）、传送带视为可通行。
 */
export function bfsReachable(level: ParsedLevel): {
  passableCount: number;
  reachedCount: number;
  goalReachable: boolean;
  starsReachable: number[];
  unreachableStars: number[];
} {
  const { width, height } = level;
  const blocked = new Set<string>();
  for (const w of level.walls) blocked.add(cellKey(w.col, w.row));
  for (const p of level.pits) blocked.add(cellKey(p.col, p.row));
  for (const m of level.moverCells) blocked.add(cellKey(m.col, m.row));
  const starAt = new Map<string, number>();
  level.stars.forEach((s, i) => starAt.set(cellKey(s.col, s.row), i));
  let passableCount = 0;
  for (let r = 0; r < height; r += 1) {
    for (let c = 0; c < width; c += 1) {
      if (!blocked.has(cellKey(c, r)) && isPassableChar(level.tiles[r]![c]!)) passableCount += 1;
    }
  }
  const seen = new Uint8Array(width * height);
  const queue: number[] = [level.start.row * width + level.start.col];
  seen[queue[0]!] = 1;
  let head = 0;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;
  while (head < queue.length) {
    const cur = queue[head++]!;
    const c = cur % width;
    const r = (cur - c) / width;
    for (const [dc, dr] of dirs) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= width || nr >= height) continue;
      const idx = nr * width + nc;
      if (seen[idx]) continue;
      if (blocked.has(cellKey(nc, nr))) continue;
      if (!isPassableChar(level.tiles[nr]![nc]!)) continue;
      seen[idx] = 1;
      queue.push(idx);
    }
  }
  const starsReachable: number[] = [];
  const unreachableStars: number[] = [];
  level.stars.forEach((s, i) => {
    if (seen[s.row * width + s.col]) starsReachable.push(i);
    else unreachableStars.push(i);
  });
  return {
    passableCount,
    reachedCount: queue.length,
    goalReachable: !!seen[level.goal.row * width + level.goal.col],
    starsReachable,
    unreachableStars,
  };
}

export interface SolvabilityProof {
  solvable: boolean;
  /** 是否在「集齐全部星星」状态下到达终点 */
  fullMaskAtGoal: boolean;
  fullMask: number;
  starTotal: number;
  statesExplored: number;
  /** 最短步数（格步）：从起点到「集齐全部星星并到达终点」的最少移动次数；不可解为 -1 */
  minSteps: number;
}

/**
 * 可解性证明：在 (cell, starMask) 状态空间上做 BFS。
 * 假设球可以在可通行格间任意移动（玩家可以极慢地控制倾斜），移动挡板扫掠格按障碍保守处理，
 * 翻板（桥面）可通行但实际通关可能需要等相位 —— 证明给出的是「不依赖动态机关」的充分条件。
 */
export function proveSolvable(level: ParsedLevel): SolvabilityProof {
  const { width, height } = level;
  const starTotal = level.stars.length;
  const fullMask = (1 << starTotal) - 1;
  const blocked = new Set<string>();
  for (const w of level.walls) blocked.add(cellKey(w.col, w.row));
  for (const p of level.pits) blocked.add(cellKey(p.col, p.row));
  for (const m of level.moverCells) blocked.add(cellKey(m.col, m.row));
  const bitAt = new Map<number, number>();
  level.stars.forEach((s, i) => bitAt.set(s.row * width + s.col, 1 << i));
  const startIdx = level.start.row * width + level.start.col;
  const goalIdx = level.goal.row * width + level.goal.col;
  const maskCount = 1 << starTotal;
  const visited = new Uint8Array(width * height * maskCount);
  const startState = startIdx * maskCount + 0;
  visited[startState] = 1;
  const queue: number[] = [startState];
  const dist: number[] = [0];
  let head = 0;
  let statesExplored = 0;
  let fullMaskAtGoal = false;
  let minSteps = -1;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;
  while (head < queue.length) {
    const cur = queue[head]!;
    const d = dist[head]!;
    head += 1;
    statesExplored += 1;
    const cell = Math.floor(cur / maskCount);
    const mask = cur - cell * maskCount;
    if (cell === goalIdx && mask === fullMask) {
      fullMaskAtGoal = true;
      if (minSteps < 0) minSteps = d;
      break;
    }
    const c = cell % width;
    const r = (cell - c) / width;
    for (const [dc, dr] of dirs) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= width || nr >= height) continue;
      if (blocked.has(cellKey(nc, nr))) continue;
      if (!isPassableChar(level.tiles[nr]![nc]!)) continue;
      const nIdx = nr * width + nc;
      const nMmask = mask | (bitAt.get(nIdx) ?? 0);
      const state = nIdx * maskCount + nMmask;
      if (visited[state]) continue;
      visited[state] = 1;
      queue.push(state);
      dist.push(d + 1);
    }
  }
  return { solvable: fullMaskAtGoal, fullMaskAtGoal, fullMask, starTotal, statesExplored, minSteps };
}

// ---------------------------------------------------------------------------
// 评星与计分
// ---------------------------------------------------------------------------

export const BASE_CLEAR_SCORE = 1000;
export const STAR_PICKUP_SCORE = 250;
export const TIME_BONUS_PER_SEC = 15;
export const TIME_BONUS_MAX_SEC = 60;

/** 通关评星：收集 0–1 颗 → 1 星，2 颗 → 2 星，3 颗及以上 → 3 星 */
export function starsForCollected(collected: number): 1 | 2 | 3 {
  if (collected >= 3) return 3;
  if (collected === 2) return 2;
  return 1;
}

/** 通关时的加时奖励（整数）：(parMs - elapsedMs) 按整秒折算，上限 60 秒，下限 0 */
export function timeBonusScore(parMs: number, elapsedMs: number): number {
  const remainSec = Math.floor((parMs - elapsedMs) / 1000);
  const capped = remainSec < 0 ? 0 : remainSec > TIME_BONUS_MAX_SEC ? TIME_BONUS_MAX_SEC : remainSec;
  return capped * TIME_BONUS_PER_SEC;
}

// ---------------------------------------------------------------------------
// 每日关卡（确定性程序化生成：完美迷宫 + 星星 + 终点）
// ---------------------------------------------------------------------------

export function dailySeed(dateKey: string): RngState {
  return fnv1a32(`tilt-maze:daily:${dateKey}`) >>> 0;
}

/**
 * 每日谜题：9×9 网格上的 4×4 完美迷宫（随机 DFS 生成，天然连通），
 * 起点在左上角迷宫格，终点为离起点最远的迷宫格，3 颗星取 3 个不同的非起终点格。
 * 同 dateKey → 逐字节同一关卡；结果已通过 validateLevel(requireSolvable)。
 */
export function generateDailyLevel(dateKey: string): LevelSource {
  const W = 9;
  const H = 9;
  const CW = 4; // 迷宫单元数：奇坐标 1,3,5,7
  const CH = 4;
  const grid: string[][] = [];
  // 先全部填墙，再挖通
  const cellPos = (cx: number, cy: number): [number, number] => [1 + cx * 2, 1 + cy * 2];
  for (let r = 0; r < H; r += 1) grid.push(new Array<string>(W).fill(TILE.wall));
  for (let cy = 0; cy < CH; cy += 1) for (let cx = 0; cx < CW; cx += 1) grid[cellPos(cx, cy)[1]]![cellPos(cx, cy)[0]] = TILE.floor;

  let rng: RngState = dailySeed(dateKey);
  const visited = new Uint8Array(CW * CH);
  const stack: Array<[number, number]> = [[0, 0]];
  visited[0] = 1;
  const dirs: ReadonlyArray<readonly [number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (stack.length) {
    const top = stack[stack.length - 1]!;
    const [cx, cy] = top;
    const cands: Array<[number, number]> = [];
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= CW || ny >= CH) continue;
      if (visited[ny * CW + nx]) continue;
      cands.push([nx, ny]);
    }
    if (!cands.length) {
      stack.pop();
      continue;
    }
    const pick = nextInt(rng, cands.length);
    rng = pick.state;
    const [nx, ny] = cands[pick.value]!;
    const [wx, wy] = cellPos(cx, cy);
    const [nwx, nwy] = cellPos(nx, ny);
    grid[(wy + nwy) / 2]![(wx + nwx) / 2] = TILE.floor;
    visited[ny * CW + nx] = 1;
    stack.push([nx, ny]);
  }

  // 迷宫上的 BFS 距离（用于挑最远终点与星星候选）
  const dist = new Int16Array(CW * CH).fill(-1);
  dist[0] = 0;
  const q: number[] = [0];
  for (let head = 0; head < q.length; head += 1) {
    const cur = q[head]!;
    const cx = cur % CW;
    const cy = (cur - cx) / CW;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= CW || ny >= CH) continue;
      const nIdx = ny * CW + nx;
      if (dist[nIdx] !== -1) continue;
      // 两个单元之间的墙被挖开才算连通
      const [ax, ay] = cellPos(cx, cy);
      const [bx, by] = cellPos(nx, ny);
      if (grid[(ay + by) / 2]![(ax + bx) / 2] !== TILE.floor) continue;
      dist[nIdx] = dist[cur]! + 1;
      q.push(nIdx);
    }
  }
  let goalCell = 0;
  for (let i = 1; i < CW * CH; i += 1) if (dist[i]! > dist[goalCell]!) goalCell = i;
  const order = Array.from({ length: CW * CH }, (_, i) => i).filter((i) => i !== 0 && i !== goalCell);
  // 洗牌（Fisher–Yates）
  for (let i = order.length - 1; i > 0; i -= 1) {
    const step = nextInt(rng, i + 1);
    rng = step.state;
    const j = step.value;
    const tmp = order[i]!;
    order[i] = order[j]!;
    order[j] = tmp;
  }
  const starCells = order.slice(0, 3);
  const place = (cell: number, ch: string): void => {
    const cx = cell % CW;
    const cy = (cell - cx) / CW;
    const [wx, wy] = cellPos(cx, cy);
    grid[wy]![wx] = ch;
  };
  place(0, TILE.start);
  place(goalCell, TILE.goal);
  for (const s of starCells) place(s, TILE.star);

  const themePick = nextInt(rng, 3);
  rng = themePick.state;
  const rows = grid.map((row) => row.join(''));
  return {
    id: `daily-${dateKey}`,
    nameZh: `每日谜题 · ${dateKey}`,
    nameEn: `Daily Puzzle · ${dateKey}`,
    theme: themePick.value as LevelTheme,
    grid: rows,
    parMs: 45_000,
    hintZh: '每日一图：同一天所有玩家同一座迷宫',
    hintEn: 'One maze for everyone, every day',
  };
}