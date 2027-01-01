// 0.11.0 平台跳跃关卡层（高空跳台 hop-platform 使用）：ASCII 关卡解析 + 可解性 BFS + 12 关关卡包（3 世界 × 4 关）。
// 坐标约定：列 col 0..W-1 → x = (col - (W-1)/2) * CELL；行 r 自底向上 → 平台顶面 y = r * ROW_H。
// 字符：`.` 空 / `#` 实体平台 / `P` 起点（实体）/ `S` 弹簧（实体，自动弹起）/ `M` 横向移动平台（连续 ≥2 格）
//       `*` 星星（悬空采集）/ `G` 终点信标（悬空触碰过关）。

export const PLATFORM_KERNEL_VERSION = '0.12.0';
export const PLATFORM_CELL = 1.6;
export const PLATFORM_ROW_H = 1.2;
export const PLATFORM_WIDTH_MIN = 5;
export const PLATFORM_WIDTH_MAX = 15;
export const PLATFORM_ROWS_MIN = 4;
export const PLATFORM_ROWS_MAX = 24;
export const PLATFORM_MAX_STARS = 8;
export const PLATFORM_MOVE_AMP_CELLS = 1.25;
export const PLATFORM_MOVE_AMP = PLATFORM_MOVE_AMP_CELLS * PLATFORM_CELL;
export const PLATFORM_JUMP_V = 10.0;
export const PLATFORM_SPRING_V = 15.8;
export const PLATFORM_DOUBLE_V = 9.2;
export const PLATFORM_GRAVITY = 30.0;
export const PLATFORM_MOVE_SPEED = 5.2;
export const PLATFORM_GOAL_R = 0.85;

export type PlatformKind = 'solid' | 'spring' | 'moving';
export type PlatformWorld = 0 | 1 | 2;

export interface PlatformDef {
  id: string;
  kind: PlatformKind;
  /** 平台中心 x（moving 为摆动中心） */
  x: number;
  /** 平台顶面 y */
  y: number;
  w: number;
  row: number;
  col: number;
  /** moving 摆动幅度（m）与角速度（rad/s）、初相 */
  amp: number;
  omega: number;
  phase: number;
}

export interface PlatformStar {
  id: string;
  col: number;
  row: number;
  x: number;
  y: number;
}

export interface PlatformLevelSource {
  id: string;
  world: PlatformWorld;
  nameZh: string;
  nameEn: string;
  parMs: number;
  rows: string[];
}

export interface ParsedPlatformLevel {
  id: string;
  world: PlatformWorld;
  nameZh: string;
  nameEn: string;
  parMs: number;
  width: number;
  height: number;
  rows: string[];
  start: { col: number; row: number; x: number; y: number; platformId: string };
  goal: { col: number; row: number; x: number; y: number };
  platforms: PlatformDef[];
  stars: PlatformStar[];
}

export function platformColX(col: number, width: number): number {
  return (col - (width - 1) / 2) * PLATFORM_CELL;
}

export function platformRowY(row: number): number {
  return row * PLATFORM_ROW_H;
}

function isSolidChar(ch: string): boolean {
  return ch === '#' || ch === 'P' || ch === 'S' || ch === 'M';
}

/** 解析 ASCII 行（top→bottom）为平台关卡；不做可解性校验，非法字符抛错。 */
export function parsePlatformLevel(src: PlatformLevelSource): ParsedPlatformLevel {
  const rows = src.rows.map((r) => String(r));
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const platforms: PlatformDef[] = [];
  const stars: PlatformStar[] = [];
  let start: ParsedPlatformLevel['start'] | null = null;
  let goal: ParsedPlatformLevel['goal'] | null = null;
  let moveIdx = 0;
  for (let r = 0; r < height; r += 1) {
    const line = rows[height - 1 - r]!;
    let c = 0;
    while (c < width) {
      const ch = line[c]!;
      if (ch === '#') {
        let end = c;
        while (end + 1 < width && (line[end + 1] === '#' || line[end + 1] === 'P')) end += 1;
        const w = end - c + 1;
        const run = line.slice(c, end + 1);
        const centerCol = (c + end) / 2;
        const id = `p-${r}-${c}`;
        platforms.push({ id, kind: 'solid', x: platformColX(centerCol, width), y: platformRowY(r), w: w * PLATFORM_CELL, row: r, col: c, amp: 0, omega: 0, phase: 0 });
        const pAt = run.indexOf('P');
        if (pAt >= 0 && !start) start = { col: c + pAt, row: r, x: platformColX(c + pAt, width), y: platformRowY(r) + 0.06, platformId: id };
        c = end + 1;
        continue;
      }
      if (ch === 'P') {
        // P 与右侧 # / P 合并为同一平台（起点平台）
        let end = c;
        while (end + 1 < width && (line[end + 1] === '#' || line[end + 1] === 'P')) end += 1;
        const w = end - c + 1;
        const centerCol = (c + end) / 2;
        const id = `p-${r}-${c}`;
        platforms.push({ id, kind: 'solid', x: platformColX(centerCol, width), y: platformRowY(r), w: w * PLATFORM_CELL, row: r, col: c, amp: 0, omega: 0, phase: 0 });
        if (!start) start = { col: c, row: r, x: platformColX(c, width), y: platformRowY(r) + 0.06, platformId: id };
        c = end + 1;
        continue;
      }
      if (ch === 'S') {
        const id = `s-${r}-${c}`;
        platforms.push({ id, kind: 'spring', x: platformColX(c, width), y: platformRowY(r), w: PLATFORM_CELL, row: r, col: c, amp: 0, omega: 0, phase: 0 });
        c += 1;
        continue;
      }
      if (ch === 'M') {
        let end = c;
        while (end + 1 < width && line[end + 1] === 'M') end += 1;
        const w = end - c + 1;
        const centerCol = (c + end) / 2;
        const id = `m-${r}-${c}`;
        platforms.push({
          id,
          kind: 'moving',
          x: platformColX(centerCol, width),
          y: platformRowY(r),
          w: w * PLATFORM_CELL,
          row: r,
          col: c,
          amp: PLATFORM_MOVE_AMP,
          omega: 1.05 + (moveIdx % 3) * 0.16,
          phase: moveIdx * 1.7,
        });
        moveIdx += 1;
        c = end + 1;
        continue;
      }
      if (ch === '*') {
        stars.push({ id: `star-${r}-${c}`, col: c, row: r, x: platformColX(c, width), y: platformRowY(r) + 0.85 });
        c += 1;
        continue;
      }
      if (ch === 'G') {
        if (!goal) goal = { col: c, row: r, x: platformColX(c, width), y: platformRowY(r) + 0.85 };
        c += 1;
        continue;
      }
      if (ch === '.') {
        c += 1;
        continue;
      }
      throw new Error(`invalid platform tile "${ch}" at row ${r} col ${c} (${src.id})`);
    }
  }
  if (!start) throw new Error(`level ${src.id}: missing start P`);
  if (!goal) throw new Error(`level ${src.id}: missing goal G`);
  return { ...src, rows, width, height, start, goal, platforms, stars };
}

export interface PlatformValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export interface PlatformAnalysis {
  ok: boolean;
  reachablePlatforms: string[];
  unreachablePlatforms: string[];
  starsReachable: boolean[];
  goalReachable: boolean;
  /** 从起点 BFS 到终点所在平台的最短跳数路径（平台 id） */
  path: string[];
}

function jumpApex(v0: number): number {
  return (v0 * v0) / (2 * PLATFORM_GRAVITY);
}

/** 从平台 A 跳到平台 B 的保守可达性（含弹簧与二段跳余量；moving 平台按最大摆幅扩展）。 */
function canJumpPlatform(a: PlatformDef, b: PlatformDef): boolean {
  const dy = b.y - a.y;
  const aV = a.kind === 'spring' ? PLATFORM_SPRING_V : PLATFORM_JUMP_V;
  const aApex = jumpApex(aV);
  let apex = aApex;
  // 二段跳：主跳顶点后再叠一段（保守按 70% 计）
  if (dy <= aApex + jumpApex(PLATFORM_DOUBLE_V) * 0.7) apex = aApex + jumpApex(PLATFORM_DOUBLE_V) * 0.7;
  if (dy > apex) return false;
  let reach: number;
  if (dy <= aV * aV / (2 * PLATFORM_GRAVITY) && dy >= -aApex) {
    // 单跳能到达该高度：取上升或下降交叉时刻的较大水平时间
    const disc = Math.max(0, aV * aV - 2 * PLATFORM_GRAVITY * dy);
    const tDown = (aV + Math.sqrt(disc)) / PLATFORM_GRAVITY;
    reach = PLATFORM_MOVE_SPEED * tDown + 0.7;
  } else {
    // 需要二段跳
    reach = PLATFORM_MOVE_SPEED * 1.05 + 1.4;
  }
  if (a.kind === 'spring') reach += 0.8;
  const aHalf = a.w / 2 + (a.kind === 'moving' ? a.amp : 0) + 0.32;
  const bHalf = b.w / 2 + (b.kind === 'moving' ? b.amp : 0) + 0.32;
  const gap = Math.max(0, Math.abs(b.x - a.x) - aHalf - bHalf);
  return gap <= reach;
}

/** 可解性 BFS：返回从起点平台可达的平台 / 星星 / 终点与最短路径。 */
export function analyzePlatformLevel(level: ParsedPlatformLevel): PlatformAnalysis {
  const byId = new Map(level.platforms.map((p) => [p.id, p]));
  const startPlat = byId.get(level.start.platformId);
  const reach = new Set<string>();
  const parent = new Map<string, string | null>();
  if (startPlat) {
    reach.add(startPlat.id);
    parent.set(startPlat.id, null);
  }
  const queue: string[] = startPlat ? [startPlat.id] : [];
  for (let head = 0; head < queue.length; head += 1) {
    const a = byId.get(queue[head]!)!;
    for (const b of level.platforms) {
      if (reach.has(b.id)) continue;
      if (canJumpPlatform(a, b)) {
        reach.add(b.id);
        parent.set(b.id, a.id);
        queue.push(b.id);
      }
    }
  }
  const starsReachable = level.stars.map((s) => {
    for (const pid of reach) {
      const p = byId.get(pid)!;
      const dy = s.y - p.y;
      const apex = (p.kind === 'spring' ? jumpApex(PLATFORM_SPRING_V) : jumpApex(PLATFORM_JUMP_V)) + jumpApex(PLATFORM_DOUBLE_V) * 0.7;
      if (dy > apex + 0.55 || dy < -0.6) continue;
      const half = p.w / 2 + (p.kind === 'moving' ? p.amp : 0) + 0.5;
      const gap = Math.max(0, Math.abs(s.x - p.x) - half);
      const maxReach = PLATFORM_MOVE_SPEED * 1.45 + 1.2;
      if (gap <= maxReach) return true;
    }
    return false;
  });
  let goalReachable = false;
  let goalFrom: string | null = null;
  const goal = level.goal;
  for (const pid of reach) {
    const p = byId.get(pid)!;
    const dy = goal.y - p.y;
    const apex = (p.kind === 'spring' ? jumpApex(PLATFORM_SPRING_V) : jumpApex(PLATFORM_JUMP_V)) + 1.7;
    if (dy > apex || dy < -0.9) continue;
    const half = p.w / 2 + (p.kind === 'moving' ? p.amp : 0) + 0.45;
    const gap = Math.max(0, Math.abs(goal.x - p.x) - half);
    // 站在平台正下方起跳可直接触碰；横向跳跃额外给 1.6m 余量
    const allowed = dy <= 1.75 ? 0.95 : 1.8;
    if (gap <= allowed) {
      goalReachable = true;
      // 取可达路径最短的终点平台
      if (!goalFrom || (parent.get(pid) !== undefined && depthOf(parent, pid) < depthOf(parent, goalFrom))) goalFrom = pid;
    }
  }
  let path: string[] = [];
  if (goalFrom) {
    let cur: string | null | undefined = goalFrom;
    while (cur) {
      path.push(cur);
      cur = parent.get(cur) ?? null;
    }
    path.reverse();
  }
  const unreachable = level.platforms.filter((p) => !reach.has(p.id)).map((p) => p.id);
  return {
    ok: !!startPlat && goalReachable && unreachable.length === 0 && starsReachable.every(Boolean),
    reachablePlatforms: level.platforms.filter((p) => reach.has(p.id)).map((p) => p.id),
    unreachablePlatforms: unreachable,
    starsReachable,
    goalReachable,
    path,
  };
}

function depthOf(parent: Map<string, string | null>, id: string): number {
  let d = 0;
  let cur: string | null | undefined = id;
  while (cur) {
    d += 1;
    cur = parent.get(cur) ?? null;
  }
  return d;
}

export function validatePlatformLevel(src: PlatformLevelSource, opts: { requireSolvable?: boolean } = {}): PlatformValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!src.id || !src.id.trim()) errors.push('id 不能为空');
  if (src.world !== 0 && src.world !== 1 && src.world !== 2) errors.push('world 必须为 0 / 1 / 2');
  if (!(src.parMs > 0)) errors.push('parMs 必须为正数');
  if (!Array.isArray(src.rows) || src.rows.length < PLATFORM_ROWS_MIN || src.rows.length > PLATFORM_ROWS_MAX) {
    errors.push(`rows 行数必须在 ${PLATFORM_ROWS_MIN}..${PLATFORM_ROWS_MAX} 之间（当前 ${src.rows?.length ?? 0}）`);
    return { ok: false, errors, warnings };
  }
  const width = src.rows[0]!.length;
  if (width < PLATFORM_WIDTH_MIN || width > PLATFORM_WIDTH_MAX) errors.push(`行宽必须在 ${PLATFORM_WIDTH_MIN}..${PLATFORM_WIDTH_MAX} 之间（当前 ${width}）`);
  src.rows.forEach((r, i) => {
    if (r.length !== width) errors.push(`第 ${i} 行宽度 ${r.length} ≠ ${width}`);
  });
  const allowed = /^[.#PSM*G]+$/;
  src.rows.forEach((r, i) => {
    if (!allowed.test(r)) errors.push(`第 ${i} 行含非法字符`);
  });
  let parsed: ParsedPlatformLevel;
  try {
    parsed = parsePlatformLevel(src);
  } catch (err) {
    errors.push(String((err as Error).message));
    return { ok: false, errors, warnings };
  }
  const pCount = src.rows.join('').split('').filter((c) => c === 'P').length;
  const gCount = src.rows.join('').split('').filter((c) => c === 'G').length;
  if (pCount !== 1) errors.push(`起点 P 必须恰好 1 个（当前 ${pCount}）`);
  if (gCount !== 1) errors.push(`终点 G 必须恰好 1 个（当前 ${gCount}）`);
  if (parsed.stars.length > PLATFORM_MAX_STARS) errors.push(`星星数量超过上限 ${PLATFORM_MAX_STARS}`);
  if (parsed.stars.length < 1) errors.push('至少需要 1 颗星星');
  if (parsed.platforms.filter((p) => p.kind === 'solid' || p.kind === 'spring').length < 2) errors.push('至少需要 2 个平台');
  const goalUnder = parsed.platforms.some((p) => p.row === parsed.goal.row - 1 && Math.abs(p.x - parsed.goal.x) <= p.w / 2 + 0.5);
  if (!goalUnder) warnings.push('终点下方没有紧邻平台（依赖空中跳跃触碰）');
  if (opts.requireSolvable !== false && errors.length === 0) {
    const analysis = analyzePlatformLevel(parsed);
    if (!analysis.goalReachable) errors.push('终点不可达（BFS）');
    if (analysis.unreachablePlatforms.length > 0) errors.push(`存在不可达平台：${analysis.unreachablePlatforms.join(',')}`);
    analysis.starsReachable.forEach((ok, i) => {
      if (!ok) errors.push(`第 ${i + 1} 颗星星不可达`);
    });
  }
  return { ok: errors.length === 0, errors, warnings };
}

// ---------------------------------------------------------------------------
// 关卡包：3 世界 × 4 关 = 12 关。用紧凑 spec 编译成 ASCII rows（保留可读可校验的 ASCII 关卡格式）。
// ---------------------------------------------------------------------------

interface PlatSpec {
  row: number;
  col: number;
  w: number;
  kind?: PlatformKind;
}

export interface LevelSpec {
  id: string;
  world: PlatformWorld;
  nameZh: string;
  nameEn: string;
  parMs: number;
  rows: number;
  platforms: PlatSpec[];
  stars: Array<[number, number]>;
  goal: [number, number];
  start: [number, number];
}

export const PLATFORM_LEVEL_WIDTH = 13;

/** 把紧凑 spec 编译成 ASCII 关卡源（top→bottom）。起点 P 写在 start 所在格；同平台其余格写 #。 */
export function compilePlatformLevel(spec: LevelSpec): PlatformLevelSource {
  const grid: string[][] = Array.from({ length: spec.rows }, () => Array.from({ length: PLATFORM_LEVEL_WIDTH }, () => '.'));
  for (const p of spec.platforms) {
    const kind = p.kind ?? 'solid';
    const ch = kind === 'spring' ? 'S' : kind === 'moving' ? 'M' : '#';
    for (let i = 0; i < p.w; i += 1) {
      const c = p.col + i;
      if (c < 0 || c >= PLATFORM_LEVEL_WIDTH) throw new Error(`platform out of range in ${spec.id}`);
      grid[p.row]![c] = ch;
    }
  }
  const [sr, sc] = spec.start;
  if (grid[sr]![sc] !== '#' && grid[sr]![sc] !== 'P') throw new Error(`start must sit on a solid platform in ${spec.id}`);
  grid[sr]![sc] = 'P';
  const [gr, gc] = spec.goal;
  if (grid[gr]![gc] !== '.') throw new Error(`goal cell must be empty in ${spec.id}`);
  grid[gr]![gc] = 'G';
  for (const [r, c] of spec.stars) {
    // 星星写在指定位置；若落在平台上则自动上浮一格（悬空在平台正上方）
    let rr = r;
    let cc = c;
    const rowArr = grid[rr];
    const cell = rowArr?.[cc];
    if (cell !== undefined && cell !== '.') {
      if (grid[rr + 1]?.[cc] === '.') rr += 1;
      else if (grid[rr - 1]?.[cc] === '.') rr -= 1;
      else throw new Error(`star cell occupied in ${spec.id}`);
    }
    const targetRow = grid[rr];
    if (!targetRow) throw new Error(`star row out of range in ${spec.id}`);
    targetRow[cc] = '*';
  }
  const rows: string[] = [];
  for (let r = spec.rows - 1; r >= 0; r -= 1) rows.push(grid[r]!.join(''));
  return { id: spec.id, world: spec.world, nameZh: spec.nameZh, nameEn: spec.nameEn, parMs: spec.parMs, rows };
}

const LEVEL_SPECS: readonly LevelSpec[] = [
  // ===== 世界 0 · 花园 =====
  {
    id: 'garden-1', world: 0, nameZh: '初芽台阶', nameEn: 'First Sprouts', parMs: 22_000, rows: 8,
    platforms: [
      { row: 0, col: 2, w: 3 },
      { row: 1, col: 5, w: 3 },
      { row: 2, col: 8, w: 3 },
      { row: 3, col: 6, w: 3 },
      { row: 4, col: 3, w: 3 },
      { row: 5, col: 1, w: 3 },
      { row: 6, col: 4, w: 3 },
    ],
    stars: [[1, 6], [2, 9], [4, 4]],
    goal: [7, 5],
    start: [0, 2],
  },
  {
    id: 'garden-2', world: 0, nameZh: '藤蔓弹跳', nameEn: 'Vine Bounce', parMs: 28_000, rows: 11,
    platforms: [
      { row: 0, col: 2, w: 3 },
      { row: 1, col: 6, w: 3 },
      { row: 2, col: 6, w: 1, kind: 'spring' },
      { row: 5, col: 5, w: 3 },
      { row: 6, col: 8, w: 3 },
      { row: 7, col: 5, w: 3 },
      { row: 8, col: 2, w: 3 },
      { row: 9, col: 4, w: 3 },
    ],
    stars: [[1, 6], [5, 6], [7, 5], [8, 2]],
    goal: [10, 5],
    start: [0, 2],
  },
  {
    id: 'garden-3', world: 0, nameZh: '风车浮板', nameEn: 'Pinwheel Drift', parMs: 34_000, rows: 12,
    platforms: [
      { row: 0, col: 2, w: 3 },
      { row: 1, col: 5, w: 3 },
      { row: 2, col: 8, w: 2, kind: 'moving' },
      { row: 3, col: 4, w: 3 },
      { row: 4, col: 1, w: 3 },
      { row: 5, col: 2, w: 1, kind: 'spring' },
      { row: 8, col: 2, w: 3 },
      { row: 9, col: 5, w: 3 },
      { row: 10, col: 8, w: 3 },
    ],
    stars: [[1, 6], [3, 5], [8, 3], [9, 6]],
    goal: [11, 8],
    start: [0, 2],
  },
  {
    id: 'garden-4', world: 0, nameZh: '花冠之巅', nameEn: 'Blossom Crown', parMs: 42_000, rows: 14,
    platforms: [
      { row: 0, col: 3, w: 3 },
      { row: 1, col: 6, w: 3 },
      { row: 2, col: 9, w: 2, kind: 'moving' },
      { row: 3, col: 6, w: 3 },
      { row: 4, col: 3, w: 1, kind: 'spring' },
      { row: 7, col: 7, w: 3 },
      { row: 8, col: 4, w: 2, kind: 'moving' },
      { row: 9, col: 1, w: 3 },
      { row: 10, col: 4, w: 3 },
      { row: 11, col: 7, w: 3 },
      { row: 12, col: 9, w: 3 },
    ],
    stars: [[1, 7], [3, 7], [7, 8], [9, 2], [10, 5], [11, 8]],
    goal: [13, 10],
    start: [0, 4],
  },
  // ===== 世界 1 · 云海 =====
  {
    id: 'cloud-1', world: 1, nameZh: '云梯初见', nameEn: 'Cloud Steps', parMs: 30_000, rows: 11,
    platforms: [
      { row: 0, col: 2, w: 3 },
      { row: 1, col: 5, w: 2, kind: 'moving' },
      { row: 2, col: 8, w: 3 },
      { row: 3, col: 5, w: 3 },
      { row: 4, col: 2, w: 3 },
      { row: 5, col: 5, w: 2, kind: 'moving' },
      { row: 6, col: 8, w: 3 },
      { row: 7, col: 5, w: 3 },
      { row: 8, col: 2, w: 3 },
      { row: 9, col: 4, w: 3 },
    ],
    stars: [[1, 6], [3, 6], [5, 5], [7, 6], [8, 3]],
    goal: [10, 5],
    start: [0, 3],
  },
  {
    id: 'cloud-2', world: 1, nameZh: '云桥弹跳', nameEn: 'Cloudbridge Bounce', parMs: 36_000, rows: 14,
    platforms: [
      { row: 0, col: 2, w: 3 },
      { row: 1, col: 5, w: 3 },
      { row: 2, col: 8, w: 1, kind: 'spring' },
      { row: 5, col: 8, w: 3 },
      { row: 6, col: 5, w: 2, kind: 'moving' },
      { row: 7, col: 2, w: 3 },
      { row: 8, col: 4, w: 1, kind: 'spring' },
      { row: 11, col: 4, w: 3 },
      { row: 12, col: 7, w: 3 },
    ],
    stars: [[1, 6], [2, 9], [5, 9], [7, 3], [9, 5], [11, 5]],
    goal: [13, 8],
    start: [0, 3],
  },
  {
    id: 'cloud-3', world: 1, nameZh: '流云滑板', nameEn: 'Drifting Boards', parMs: 40_000, rows: 14,
    platforms: [
      { row: 0, col: 3, w: 3 },
      { row: 1, col: 6, w: 3 },
      { row: 2, col: 9, w: 2, kind: 'moving' },
      { row: 3, col: 6, w: 2, kind: 'moving' },
      { row: 4, col: 3, w: 3 },
      { row: 5, col: 1, w: 1, kind: 'spring' },
      { row: 8, col: 1, w: 3 },
      { row: 9, col: 4, w: 2, kind: 'moving' },
      { row: 10, col: 7, w: 3 },
      { row: 11, col: 4, w: 3 },
      { row: 12, col: 1, w: 3 },
    ],
    stars: [[1, 7], [4, 4], [5, 4], [8, 2], [10, 8], [12, 2]],
    goal: [13, 2],
    start: [0, 4],
  },
  {
    id: 'cloud-4', world: 1, nameZh: '云端王座', nameEn: 'Cloud Throne', parMs: 48_000, rows: 16,
    platforms: [
      { row: 0, col: 3, w: 3 },
      { row: 1, col: 6, w: 2, kind: 'moving' },
      { row: 2, col: 9, w: 3 },
      { row: 3, col: 6, w: 1, kind: 'spring' },
      { row: 6, col: 5, w: 3 },
      { row: 7, col: 8, w: 2, kind: 'moving' },
      { row: 8, col: 5, w: 3 },
      { row: 9, col: 2, w: 3 },
      { row: 10, col: 4, w: 2, kind: 'moving' },
      { row: 11, col: 7, w: 1, kind: 'spring' },
      { row: 14, col: 6, w: 3 },
    ],
    stars: [[1, 7], [2, 10], [6, 6], [8, 6], [9, 3], [12, 7]],
    goal: [15, 7],
    start: [0, 4],
  },
  // ===== 世界 2 · 星夜 =====
  {
    id: 'night-1', world: 2, nameZh: '星尘起步', nameEn: 'Stardust Ascent', parMs: 38_000, rows: 13,
    platforms: [
      { row: 0, col: 2, w: 3 },
      { row: 1, col: 5, w: 2, kind: 'moving' },
      { row: 2, col: 8, w: 3 },
      { row: 3, col: 5, w: 1, kind: 'spring' },
      { row: 6, col: 5, w: 3 },
      { row: 7, col: 2, w: 2, kind: 'moving' },
      { row: 8, col: 4, w: 3 },
      { row: 9, col: 7, w: 3 },
      { row: 10, col: 4, w: 2, kind: 'moving' },
      { row: 11, col: 1, w: 3 },
    ],
    stars: [[1, 6], [2, 9], [6, 6], [8, 5], [9, 8], [11, 2]],
    goal: [12, 2],
    start: [0, 3],
  },
  {
    id: 'night-2', world: 2, nameZh: '流星捷径', nameEn: 'Meteor Shortcut', parMs: 44_000, rows: 15,
    platforms: [
      { row: 0, col: 3, w: 3 },
      { row: 1, col: 6, w: 3 },
      { row: 2, col: 9, w: 1, kind: 'spring' },
      { row: 5, col: 9, w: 2, kind: 'moving' },
      { row: 6, col: 6, w: 3 },
      { row: 7, col: 3, w: 1, kind: 'spring' },
      { row: 10, col: 3, w: 3 },
      { row: 11, col: 6, w: 2, kind: 'moving' },
      { row: 12, col: 9, w: 3 },
      { row: 13, col: 6, w: 3 },
    ],
    stars: [[1, 7], [5, 9], [6, 7], [10, 4], [12, 10], [13, 7]],
    goal: [14, 7],
    start: [0, 4],
  },
  {
    id: 'night-3', world: 2, nameZh: '银河回廊', nameEn: 'Galaxy Gallery', parMs: 50_000, rows: 16,
    platforms: [
      { row: 0, col: 2, w: 3 },
      { row: 1, col: 5, w: 2, kind: 'moving' },
      { row: 2, col: 8, w: 3 },
      { row: 3, col: 5, w: 2, kind: 'moving' },
      { row: 4, col: 2, w: 3 },
      { row: 5, col: 1, w: 1, kind: 'spring' },
      { row: 8, col: 1, w: 3 },
      { row: 9, col: 4, w: 2, kind: 'moving' },
      { row: 10, col: 7, w: 3 },
      { row: 11, col: 10, w: 1, kind: 'spring' },
      { row: 14, col: 10, w: 3 },
    ],
    stars: [[1, 6], [2, 9], [4, 3], [8, 2], [10, 8], [12, 10], [14, 11]],
    goal: [15, 11],
    start: [0, 3],
  },
  {
    id: 'night-4', world: 2, nameZh: '天穹之冠', nameEn: 'Crown of the Sky', parMs: 58_000, rows: 18,
    platforms: [
      { row: 0, col: 3, w: 3 },
      { row: 1, col: 6, w: 2, kind: 'moving' },
      { row: 2, col: 9, w: 3 },
      { row: 3, col: 6, w: 1, kind: 'spring' },
      { row: 6, col: 6, w: 3 },
      { row: 7, col: 3, w: 2, kind: 'moving' },
      { row: 8, col: 1, w: 3 },
      { row: 9, col: 4, w: 1, kind: 'spring' },
      { row: 12, col: 4, w: 2, kind: 'moving' },
      { row: 13, col: 7, w: 3 },
      { row: 14, col: 4, w: 2, kind: 'moving' },
      { row: 15, col: 1, w: 3 },
      { row: 16, col: 3, w: 3 },
    ],
    stars: [[1, 7], [2, 10], [6, 7], [7, 3], [8, 2], [10, 5], [13, 8], [16, 4]],
    goal: [17, 4],
    start: [0, 4],
  },
];

export const PLATFORM_LEVEL_PACK: readonly PlatformLevelSource[] = LEVEL_SPECS.map(compilePlatformLevel);

export const PLATFORM_WORLD_NAMES: readonly { zh: string; en: string }[] = [
  { zh: '花园', en: 'Garden' },
  { zh: '云海', en: 'Cloudsea' },
  { zh: '星夜', en: 'Starry Night' },
];

export function getPlatformLevelSource(index: number): PlatformLevelSource {
  const lv = PLATFORM_LEVEL_PACK[index];
  if (!lv) throw new RangeError(`platform level index out of range: ${index}`);
  return lv;
}

export function validatePlatformPack(pack: readonly PlatformLevelSource[] = PLATFORM_LEVEL_PACK): PlatformValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (pack.length < 12) errors.push(`关卡包至少需要 12 关（当前 ${pack.length}）`);
  const ids = new Set<string>();
  const perWorld: number[] = [0, 0, 0];
  for (const lv of pack) {
    if (ids.has(lv.id)) errors.push(`关卡 id 重复：${lv.id}`);
    ids.add(lv.id);
    if (lv.world === 0 || lv.world === 1 || lv.world === 2) perWorld[lv.world] = (perWorld[lv.world] ?? 0) + 1;
    const res = validatePlatformLevel(lv, { requireSolvable: true });
    for (const e of res.errors) errors.push(`${lv.id}: ${e}`);
    for (const w of res.warnings) warnings.push(`${lv.id}: ${w}`);
  }
  for (let w = 0; w < 3; w += 1) {
    const count = perWorld[w] ?? 0;
    if (count < 4) errors.push(`世界 ${w} 至少需要 4 关（当前 ${count}）`);
  }
  return { ok: errors.length === 0, errors, warnings };
}