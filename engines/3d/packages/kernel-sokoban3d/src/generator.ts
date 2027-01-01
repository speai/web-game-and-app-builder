// 逆向拉动生成器：从「箱子全部在目标点上」的已解局面出发，反复做合法的逆向拉动（pull），
// 得到的新起点天然可解（把 pull 序列倒过来就是一条完整解）。
// 输出 rows；任何箱子仍留在目标点上的残局会被拒绝（返回 null），由调用方换种子重试。

import { DIR_DELTA, OPPOSITE, type Dir } from './types.js';
import { buildNeighbors, reachableRegion } from './board.js';

export interface PuzzleSpec {
  width: number;
  height: number;
  /** 室内墙坐标 [x, y]（绝对坐标；外圈墙自动生成） */
  walls?: readonly (readonly [number, number])[];
  boxes: number;
  pulls: number;
  seed: number;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash32(text: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function reversePullGenerate(spec: PuzzleSpec): string[] | null {
  const { width, height, boxes: boxCount, pulls } = spec;
  if (width < 4 || height < 4 || width * height > 64) return null;
  const n = width * height;
  const wall = new Uint8Array(n);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) wall[y * width + x] = 1;
    }
  }
  for (const [wx, wy] of spec.walls ?? []) {
    if (wx > 0 && wy > 0 && wx < width - 1 && wy < height - 1) wall[wy * width + wx] = 1;
  }
  const nb = buildNeighbors(width, height, wall);
  // 取从第一个地板格出发的最大连通区；不连通的地板格直接补成墙（房间不留孤岛）
  let firstFloor = -1;
  for (let c = 0; c < n; c += 1) {
    if (!wall[c]) {
      firstFloor = c;
      break;
    }
  }
  if (firstFloor < 0) return null;
  let bestRegion = reachableRegion(nb, n, firstFloor, []).region;
  for (let c = 0; c < n; c += 1) {
    if (wall[c] || bestRegion[c]) continue;
    const r = reachableRegion(nb, n, c, []).region;
    let size = 0;
    let bestSize = 0;
    for (let i = 0; i < n; i += 1) {
      if (r[i]) size += 1;
      if (bestRegion[i]) bestSize += 1;
    }
    if (size > bestSize) bestRegion = r;
  }
  const cells: number[] = [];
  for (let c = 0; c < n; c += 1) {
    if (!wall[c] && bestRegion[c]) cells.push(c);
    else wall[c] = 1;
  }
  if (cells.length < boxCount * 2 + 2 || pulls < 1) return null;

  const rng = mulberry32(spec.seed);
  // 洗牌
  for (let i = cells.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const t = cells[i] as number;
    cells[i] = cells[j] as number;
    cells[j] = t;
  }
  // 目标点只从「至少能向一个方向做逆向拉动」的格子中选（两格纵深），否则开局就拉不动
  const pullable = cells.filter((c) => {
    for (let d = 0; d < 4; d += 1) {
      const c1 = nb[c * 4 + d] as number;
      if (c1 < 0) continue;
      const c2 = nb[c1 * 4 + d] as number;
      if (c2 >= 0) return true;
    }
    return false;
  });
  if (pullable.length < boxCount) return null;
  const goalCells = pullable.slice(0, boxCount).sort((a, b) => a - b);
  const boxes = [...goalCells];
  let player = cells.find((c) => !goalCells.includes(c)) as number;
  // 每个箱子走过的格子：优先不回头（避免「拉出去又拉回来」的无效往返）
  const visited: Set<number>[] = goalCells.map((g) => new Set<number>([g]));
  let effective = 0;

  for (let step = 0; step < pulls; step += 1) {
    const { region } = reachableRegion(nb, n, player, boxes);
    const fresh: { bi: number; dir: Dir; c1: number; c2: number }[] = [];
    const stale: { bi: number; dir: Dir; c1: number; c2: number }[] = [];
    for (let bi = 0; bi < boxCount; bi += 1) {
      const b = boxes[bi] as number;
      for (let d = 0 as Dir; d < 4; d = (d + 1) as Dir) {
        const c1 = nb[b * 4 + d] as number;
        if (c1 < 0 || !region[c1] || boxes.includes(c1)) continue;
        const c2 = nb[c1 * 4 + d] as number;
        if (c2 < 0 || boxes.includes(c2)) continue;
        const opt = { bi, dir: d, c1, c2 };
        if ((visited[bi] as Set<number>).has(c1)) stale.push(opt);
        else fresh.push(opt);
      }
    }
    const options = fresh.length > 0 ? fresh : stale;
    if (options.length === 0) break;
    const pick = options[Math.floor(rng() * options.length)] as { bi: number; dir: Dir; c1: number; c2: number };
    boxes[pick.bi] = pick.c1;
    (visited[pick.bi] as Set<number>).add(pick.c1);
    player = pick.c2;
    effective += 1;
  }
  if (effective < Math.min(pulls, Math.ceil(pulls * 0.6))) return null;

  // 任何箱子仍在目标点上 → 残局（开局即归位，不好玩）拒绝
  for (const b of boxes) if (goalCells.includes(b)) return null;
  // 开局死局拒绝：未归位箱子不能已在非目标墙角 / 贴墙且该行（列）无任何目标点
  const isWall = (cx: number, cy: number): boolean => cx < 0 || cy < 0 || cx >= width || cy >= height || wall[cy * width + cx] === 1;
  for (const b of boxes) {
    const bx = b % width;
    const by = Math.floor(b / width);
    const up = isWall(bx, by - 1);
    const down = isWall(bx, by + 1);
    const left = isWall(bx - 1, by);
    const right = isWall(bx + 1, by);
    if ((up || down) && (left || right)) return null;
    if (up || down) {
      let anyGoal = false;
      for (let xx = 0; xx < width; xx += 1) if (goalCells.includes(by * width + xx)) anyGoal = true;
      if (!anyGoal) return null;
    }
    if (left || right) {
      let anyGoal = false;
      for (let yy = 0; yy < height; yy += 1) if (goalCells.includes(yy * width + bx)) anyGoal = true;
      if (!anyGoal) return null;
    }
  }
  // 箱子必须在连通区内
  boxes.sort((a, b) => a - b);

  const rows: string[] = [];
  for (let y = 0; y < height; y += 1) {
    let row = '';
    for (let x = 0; x < width; x += 1) {
      const cell = y * width + x;
      if (wall[cell]) row += '#';
      else if (cell === player) row += goalCells.includes(cell) ? '+' : '@';
      else if (boxes.includes(cell)) row += goalCells.includes(cell) ? '*' : '$';
      else row += goalCells.includes(cell) ? '.' : ' ';
    }
    rows.push(row);
  }
  return rows;
}

/** 逆向拉动中一步合法拉动方向的调试用导出（测试用）。 */
export const PULL_DIRS: readonly Dir[] = [0, 1, 2, 3].map((d) => OPPOSITE[d] as Dir);
export const PULL_DELTA = DIR_DELTA;