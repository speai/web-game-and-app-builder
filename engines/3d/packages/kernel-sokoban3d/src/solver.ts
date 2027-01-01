// kernel-sokoban3d 求解器：
// 1) bfsMoves —— 以「步数」为层数的完整 BFS（状态 = 玩家格 + 箱子有序格集，6 bit/格紧凑打包）。
//    不超预算时穷举完毕即可同时证明「可解 / 不可解」，并给出理论最少步数与一条最优解。
// 2) bfsPush —— 以「推动次数」为层数的 BFS，玩家位置规范化为可达区最小格（push-optimal，状态空间小、适合提示与较大棋盘）。
//    返回推动序列后再展开成完整行走 + 推动序列。
// solveBoard(auto) 先 bfsMoves，预算内未收敛（timedOut）再退回 bfsPush；两者都超限才标记 timedOut。

import { DIR_CHARS, DIR_DELTA, OPPOSITE, type Dir } from './types.js';
import { buildNeighbors, reachableRegion } from './board.js';

const POW64: number[] = [1];
for (let i = 1; i <= 9; i += 1) POW64.push((POW64[i - 1] as number) * 64);

export interface SolveBoard {
  width: number;
  height: number;
  walls: ArrayLike<number>;
  goalMask: ArrayLike<number>;
  boxes: number[];
  player: number;
}

export interface SolveOptions {
  /** moves = 只做步数 BFS；push = 只做推动 BFS；auto（默认）= 先 moves，超限再 push */
  mode?: 'moves' | 'push' | 'auto';
  maxStates?: number;
  maxMs?: number;
  /**
   * 可选时钟注入（内核自身不读全局时钟）：不传时忽略 maxMs、只按 maxStates 限预算（纯确定性，适合构建期 / 单测）；
   * 交互提示（hintSokoban / 实时求解）由调用方传入 `() => performance.now()` 以启用毫秒级截止。
   */
  now?: () => number;
}

export interface SolveResult {
  solvable: boolean;
  method: 'moves' | 'push' | 'none';
  /** 返回序列的长度（moves 法 = 理论最少步数；push 法 = 一条可行序列长度） */
  optimal: number;
  /** 序列中的推动次数 */
  pushes: number;
  /** 移动序列 U/R/D/L */
  sequence: string;
  /** 展开搜索过的状态数（moves 法为当前层出队数；两法叠加时为合计） */
  states: number;
  /** true = 预算内没穷举完（结论可能不完整） */
  timedOut: boolean;
}


interface MoveSearch {
  solved: boolean;
  timedOut: boolean;
  states: number;
  dirs: Dir[];
}

function bfsMoves(
  width: number,
  height: number,
  walls: ArrayLike<number>,
  goalMask: ArrayLike<number>,
  boxes0: number[],
  player0: number,
  maxStates: number,
  deadline: number,
  now: () => number,
): MoveSearch {
  const boxCount = boxes0.length;
  if (boxCount === 0) return { solved: true, timedOut: false, states: 0, dirs: [] };
  const nb = buildNeighbors(width, height, walls);
  const pw = POW64;
  const pack = (player: number, boxes: number[]): number => {
    let k = player;
    for (let i = 0; i < boxCount; i += 1) k += (boxes[i] as number) * (pw[i + 1] as number);
    return k;
  };
  const sorted0 = [...boxes0].sort((a, b) => a - b);
  const startKey = pack(player0, sorted0);
  const index = new Map<number, number>();
  const keys: number[] = [startKey];
  const parents: number[] = [-1];
  const pmoves: number[] = [-1];
  index.set(startKey, 0);
  let head = 0;
  let timedOut = false;
  let solvedIdx = -1;

  outer: while (head < keys.length) {
    if ((head & 1023) === 0 && now() > deadline) {
      timedOut = true;
      break;
    }
    const key = keys[head] as number;
    const player = key % 64;
    const boxes: number[] = new Array<number>(boxCount);
    let rest = Math.floor(key / 64);
    for (let i = 0; i < boxCount; i += 1) {
      boxes[i] = rest % 64;
      rest = Math.floor(rest / 64);
    }
    const base = player * 4;
    for (let d = 0 as Dir; d < 4; d = (d + 1) as Dir) {
      const next = nb[base + d] as number;
      if (next < 0) continue;
      let bi = -1;
      for (let i = 0; i < boxCount; i += 1) {
        if (boxes[i] === next) {
          bi = i;
          break;
        }
      }
      let key2: number;
      let won = false;
      if (bi >= 0) {
        const dest = nb[next * 4 + d] as number;
        if (dest < 0) continue;
        let occupied = false;
        for (let i = 0; i < boxCount; i += 1) if (boxes[i] === dest) occupied = true;
        if (occupied) continue;
        const nb2 = boxes.slice();
        nb2[bi] = dest;
        nb2.sort((a, b) => a - b);
        let on = 0;
        for (let i = 0; i < boxCount; i += 1) if (goalMask[nb2[i] as number]) on += 1;
        won = on === boxCount;
        key2 = pack(next, nb2);
      } else {
        key2 = key - player + next;
      }
      if (index.has(key2)) continue;
      const idx2 = keys.length;
      index.set(key2, idx2);
      keys.push(key2);
      parents.push(head);
      pmoves.push(d);
      if (won) {
        solvedIdx = idx2;
        break outer;
      }
      if (keys.length > maxStates) {
        timedOut = true;
        break outer;
      }
    }
    head += 1;
  }

  if (solvedIdx < 0) return { solved: false, timedOut, states: keys.length, dirs: [] };
  const dirs: Dir[] = [];
  let cur = solvedIdx;
  while (cur > 0) {
    dirs.push((pmoves[cur] as number) as Dir);
    cur = parents[cur] as number;
  }
  dirs.reverse();
  return { solved: true, timedOut: false, states: keys.length, dirs };
}

interface PushSearch {
  solved: boolean;
  timedOut: boolean;
  states: number;
  pushes: { box: number; dir: Dir }[];
}

function bfsPush(
  width: number,
  height: number,
  walls: ArrayLike<number>,
  goalMask: ArrayLike<number>,
  boxes0: number[],
  player0: number,
  maxStates: number,
  deadline: number,
  now: () => number,
): PushSearch {
  const boxCount = boxes0.length;
  if (boxCount === 0) return { solved: true, timedOut: false, states: 0, pushes: [] };
  const n = width * height;
  const nb = buildNeighbors(width, height, walls);
  const pw = POW64;
  const pack = (player: number, boxes: number[]): number => {
    let k = player;
    for (let i = 0; i < boxCount; i += 1) k += (boxes[i] as number) * (pw[i + 1] as number);
    return k;
  };
  const sorted0 = [...boxes0].sort((a, b) => a - b);
  const startCanon = reachableRegion(nb, n, player0, sorted0).min;
  const startKey = pack(startCanon, sorted0);
  const index = new Map<number, number>();
  const keys: number[] = [startKey];
  const parents: number[] = [-1];
  const pBox: number[] = [-1];
  const pDir: number[] = [-1];
  index.set(startKey, 0);
  let head = 0;
  let timedOut = false;
  let solvedIdx = -1;

  outer: while (head < keys.length) {
    if ((head & 255) === 0 && now() > deadline) {
      timedOut = true;
      break;
    }
    const key = keys[head] as number;
    const canon = key % 64;
    const boxes: number[] = new Array<number>(boxCount);
    let rest = Math.floor(key / 64);
    for (let i = 0; i < boxCount; i += 1) {
      boxes[i] = rest % 64;
      rest = Math.floor(rest / 64);
    }
    const { region } = reachableRegion(nb, n, canon, boxes);
    for (let i = 0; i < boxCount; i += 1) {
      const box = boxes[i] as number;
      for (let d = 0 as Dir; d < 4; d = (d + 1) as Dir) {
        const stand = nb[box * 4 + (OPPOSITE[d] as Dir)] as number;
        if (stand < 0 || !region[stand]) continue;
        const dest = nb[box * 4 + d] as number;
        if (dest < 0) continue;
        let occupied = false;
        for (let j = 0; j < boxCount; j += 1) if (boxes[j] === dest) occupied = true;
        if (occupied) continue;
        const nb2 = boxes.slice();
        nb2[i] = dest;
        nb2.sort((a, b) => a - b);
        let on = 0;
        for (let j = 0; j < boxCount; j += 1) if (goalMask[nb2[j] as number]) on += 1;
        const canon2 = on === boxCount ? box : reachableRegion(nb, n, box, nb2).min;
        const key2 = pack(canon2, nb2);
        if (index.has(key2)) continue;
        const idx2 = keys.length;
        index.set(key2, idx2);
        keys.push(key2);
        parents.push(head);
        pBox.push(box);
        pDir.push(d);
        if (on === boxCount) {
          solvedIdx = idx2;
          break outer;
        }
        if (keys.length > maxStates) {
          timedOut = true;
          break outer;
        }
      }
    }
    head += 1;
  }

  if (solvedIdx < 0) return { solved: false, timedOut, states: keys.length, pushes: [] };
  const pushes: { box: number; dir: Dir }[] = [];
  let cur = solvedIdx;
  while (cur > 0) {
    pushes.push({ box: pBox[cur] as number, dir: (pDir[cur] as number) as Dir });
    cur = parents[cur] as number;
  }
  pushes.reverse();
  return { solved: true, timedOut: false, states: keys.length, pushes };
}

/** 玩家从 start 走到 target 的最短路径（避开墙与箱子），返回方向序列；不可达返回 null。 */
export function walkPath(nb: Int16Array, n: number, start: number, target: number, boxes: ArrayLike<number>): Dir[] | null {
  if (start === target) return [];
  const prev = new Int32Array(n).fill(-2);
  const prevDir = new Int8Array(n).fill(-1);
  prev[start] = -1;
  const queue: number[] = [start];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head] as number;
    head += 1;
    const base = cur * 4;
    for (let d = 0 as Dir; d < 4; d = (d + 1) as Dir) {
      const nx = nb[base + d] as number;
      if (nx < 0 || prev[nx] !== -2) continue;
      let blocked = false;
      for (let i = 0; i < boxes.length; i += 1) {
        if (boxes[i] === nx) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      prev[nx] = cur;
      prevDir[nx] = d;
      if (nx === target) {
        const dirs: Dir[] = [];
        let c = target;
        while (c !== start) {
          dirs.push((prevDir[c] as number) as Dir);
          c = prev[c] as number;
        }
        dirs.reverse();
        return dirs;
      }
      queue.push(nx);
    }
  }
  return null;
}

/** 把推动序列展开成真实可执行的行走 + 推动序列。 */
export function expandPushes(
  width: number,
  height: number,
  walls: ArrayLike<number>,
  boxes0: number[],
  player0: number,
  pushes: readonly { box: number; dir: Dir }[],
): { sequence: string; pushes: number; valid: boolean } {
  const n = width * height;
  const nb = buildNeighbors(width, height, walls);
  const boxes = [...boxes0];
  let player = player0;
  const parts: string[] = [];
  let pushCount = 0;
  for (const p of pushes) {
    const d = p.dir;
    const stand = nb[p.box * 4 + (OPPOSITE[d] as Dir)] as number;
    if (stand < 0) return { sequence: '', pushes: 0, valid: false };
    const path = walkPath(nb, n, player, stand, boxes);
    if (!path) return { sequence: '', pushes: 0, valid: false };
    for (const dd of path) parts.push(DIR_CHARS[dd] as string);
    player = stand;
    const dest = nb[p.box * 4 + d] as number;
    if (dest < 0) return { sequence: '', pushes: 0, valid: false };
    const bi = boxes.indexOf(p.box);
    if (bi < 0 || boxes.includes(dest)) return { sequence: '', pushes: 0, valid: false };
    boxes[bi] = dest;
    player = p.box;
    parts.push(DIR_CHARS[d] as string);
    pushCount += 1;
  }
  return { sequence: parts.join(''), pushes: pushCount, valid: true };
}

/** 完整求解：见文件头注释。 */
export function solveBoard(board: SolveBoard, opts: SolveOptions = {}): SolveResult {
  const mode = opts.mode ?? 'auto';
  const maxStates = opts.maxStates ?? 600_000;
  const maxMs = opts.maxMs ?? 1500;
  const clock = opts.now;
  const now: () => number = clock ?? (() => 0);
  const deadline = clock ? clock() + maxMs : Number.POSITIVE_INFINITY;
  let states = 0;

  if (mode === 'moves' || mode === 'auto') {
    const m = bfsMoves(board.width, board.height, board.walls, board.goalMask, board.boxes, board.player, maxStates, deadline, now);
    states += m.states;
    if (m.solved) {
      return {
        solvable: true,
        method: 'moves',
        optimal: m.dirs.length,
        pushes: countPushes(board, m.dirs),
        sequence: m.dirs.map((d) => DIR_CHARS[d] as string).join(''),
        states,
        timedOut: false,
      };
    }
    if (!m.timedOut) {
      return { solvable: false, method: 'none', optimal: 0, pushes: 0, sequence: '', states, timedOut: false };
    }
    if (mode === 'moves') return { solvable: false, method: 'none', optimal: 0, pushes: 0, sequence: '', states, timedOut: true };
  }

  const p = bfsPush(board.width, board.height, board.walls, board.goalMask, board.boxes, board.player, maxStates, clock ? Math.max(deadline, clock() + Math.floor(maxMs / 2)) : Number.POSITIVE_INFINITY, now);
  states += p.states;
  if (!p.solved) {
    return { solvable: false, method: 'none', optimal: 0, pushes: 0, sequence: '', states, timedOut: p.timedOut };
  }
  const ex = expandPushes(board.width, board.height, board.walls, board.boxes, board.player, p.pushes);
  if (!ex.valid) {
    // 理论上不会发生；保守标记为未验证
    return { solvable: false, method: 'none', optimal: 0, pushes: 0, sequence: '', states, timedOut: true };
  }
  return {
    solvable: true,
    method: 'push',
    optimal: ex.sequence.length,
    pushes: ex.pushes,
    sequence: ex.sequence,
    states,
    timedOut: false,
  };
}

function countPushes(board: SolveBoard, dirs: readonly Dir[]): number {
  const boxes = [...board.boxes];
  let player = board.player;
  let pushes = 0;
  const w = board.width;
  for (const d of dirs) {
    const [dx, dy] = DIR_DELTA[d] as readonly [number, number];
    const nx = (player % w) + dx;
    const ny = Math.floor(player / w) + dy;
    const nc = ny * w + nx;
    const bi = boxes.indexOf(nc);
    if (bi >= 0) {
      boxes[bi] = nc + dy * w + dx;
      pushes += 1;
    }
    player = nc;
  }
  return pushes;
}

/** 单向一步提示专用：直接走推动 BFS（快），返回完整剩余序列。 */
export function solveHint(board: SolveBoard, opts: SolveOptions = {}): { dir: Dir; sequence: string; steps: number; method: 'push' | 'moves' } | null {
  const maxStates = opts.maxStates ?? 200_000;
  const maxMs = opts.maxMs ?? 600;
  const clock = opts.now;
  const now: () => number = clock ?? (() => 0);
  const deadline = clock ? clock() + maxMs : Number.POSITIVE_INFINITY;
  const p = bfsPush(board.width, board.height, board.walls, board.goalMask, board.boxes, board.player, maxStates, deadline, now);
  if (p.solved) {
    const ex = expandPushes(board.width, board.height, board.walls, board.boxes, board.player, p.pushes);
    if (ex.valid && ex.sequence.length > 0) {
      const first = DIR_CHARS.indexOf(ex.sequence[0] as string) as Dir;
      return { dir: first, sequence: ex.sequence, steps: ex.sequence.length, method: 'push' };
    }
  }
  const m = bfsMoves(board.width, board.height, board.walls, board.goalMask, board.boxes, board.player, maxStates, deadline, now);
  if (m.solved && m.dirs.length > 0) {
    return {
      dir: m.dirs[0] as Dir,
      sequence: m.dirs.map((d) => DIR_CHARS[d] as string).join(''),
      steps: m.dirs.length,
      method: 'moves',
    };
  }
  return null;
}