// 棋盘解析 / 序列化 / 邻接表与连通性工具。

import type { ParsedBoard } from './types.js';

export function parseRows(rows: readonly string[]): ParsedBoard {
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('sokoban: empty level rows');
  const height = rows.length;
  const width = Math.max(...rows.map((r) => r.length));
  if (width < 3 || height < 3) throw new Error('sokoban: level too small');
  if (width > 10 || height > 10 || width * height > 64) throw new Error(`sokoban: board ${width}x${height} exceeds 64-cell solver budget`);
  const n = width * height;
  const walls: number[] = new Array(n).fill(0);
  const goalMask: number[] = new Array(n).fill(0);
  const goals: number[] = [];
  const boxes: number[] = [];
  let player = -1;
  for (let y = 0; y < height; y += 1) {
    const row = rows[y] ?? '';
    for (let x = 0; x < width; x += 1) {
      const ch = row[x] ?? ' ';
      const cell = y * width + x;
      const border = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      switch (ch) {
        case '#':
          walls[cell] = 1;
          break;
        case '.':
          goalMask[cell] = 1;
          goals.push(cell);
          break;
        case '$':
          boxes.push(cell);
          break;
        case '*':
          goalMask[cell] = 1;
          goals.push(cell);
          boxes.push(cell);
          break;
        case '@':
          if (player >= 0) throw new Error('sokoban: multiple players');
          player = cell;
          break;
        case '+':
          if (player >= 0) throw new Error('sokoban: multiple players');
          player = cell;
          goalMask[cell] = 1;
          goals.push(cell);
          break;
        case ' ':
        case '-':
        case '_':
          if (border) walls[cell] = 1;
          break;
        default:
          throw new Error(`sokoban: unknown cell char ${JSON.stringify(ch)}`);
      }
    }
  }
  if (player < 0) throw new Error('sokoban: level has no player');
  if (boxes.length === 0) throw new Error('sokoban: level has no boxes');
  if (boxes.length !== goals.length) throw new Error(`sokoban: ${boxes.length} boxes vs ${goals.length} goals`);
  if (player >= 0 && walls[player]) throw new Error('sokoban: player inside wall');
  for (const b of boxes) if (walls[b]) throw new Error('sokoban: box inside wall');
  return { width, height, walls, goals, goalMask, boxes, player };
}

/** 把解析后的棋盘格式化成 rows（调试 / 生成器使用）。 */
export function rowsFromBoard(board: ParsedBoard): string[] {
  const rows: string[] = [];
  for (let y = 0; y < board.height; y += 1) {
    let row = '';
    for (let x = 0; x < board.width; x += 1) {
      const cell = y * board.width + x;
      if (board.walls[cell]) row += '#';
      else if (board.player === cell) row += board.goalMask[cell] ? '+' : '@';
      else if (board.boxes.includes(cell)) row += board.goalMask[cell] ? '*' : '$';
      else row += board.goalMask[cell] ? '.' : ' ';
    }
    rows.push(row);
  }
  return rows;
}

/** 四向邻接表：nb[cell * 4 + dir] = 邻格（-1 = 墙 / 越界）。 */
export function buildNeighbors(width: number, height: number, walls: ArrayLike<number>): Int16Array {
  const n = width * height;
  const nb = new Int16Array(n * 4).fill(-1);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const cell = y * width + x;
      if (walls[cell]) continue;
      for (let d = 0; d < 4; d += 1) {
        const dx = d === 1 ? 1 : d === 3 ? -1 : 0;
        const dy = d === 0 ? -1 : d === 2 ? 1 : 0;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const nc = ny * width + nx;
        if (walls[nc]) continue;
        nb[cell * 4 + d] = nc;
      }
    }
  }
  return nb;
}

/** 从 start 出发、避开 boxes（与墙）能走到的格子集合。 */
export function reachableRegion(nb: Int16Array, n: number, start: number, boxes: ArrayLike<number>): { region: Uint8Array; min: number; count: number } {
  const region = new Uint8Array(n);
  const stack: number[] = [start];
  region[start] = 1;
  let min = start;
  let count = 0;
  while (stack.length > 0) {
    const cur = stack.pop() as number;
    count += 1;
    if (cur < min) min = cur;
    const base = cur * 4;
    for (let d = 0; d < 4; d += 1) {
      const nx = nb[base + d] as number;
      if (nx < 0 || region[nx]) continue;
      let blocked = false;
      for (let i = 0; i < boxes.length; i += 1) {
        if (boxes[i] === nx) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      region[nx] = 1;
      stack.push(nx);
    }
  }
  return { region, min, count };
}