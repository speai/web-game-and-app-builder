// kernel-diorama 地形与每日主题生成：纯确定性，无全局时钟。
// 岛的形态 = 中心衰减 + 两八度值噪声；岩石在中腹草地上稀疏点缀；从岛心向正南方向海岸刻一条 1 格宽小路（若可行）。

import { DIORAMA_DAILY_SIZE, DIORAMA_THEME_COUNT, DIORAMA_THEMES, type DailyTheme, type Terrain } from './types.js';

/** FNV-1a 32bit 字符串哈希（无符号） */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32 PRNG，返回 [0,1) */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 2D 格点哈希 → [0,1) */
function hash2D(x: number, y: number, seed: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** 平滑值噪声，返回 [0,1) */
function valueNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smooth(x - x0);
  const fy = smooth(y - y0);
  const a = hash2D(x0, y0, seed);
  const b = hash2D(x0 + 1, y0, seed);
  const c = hash2D(x0, y0 + 1, seed);
  const d = hash2D(x0 + 1, y0 + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export function terrainAt(terrain: ArrayLike<Terrain>, size: number, x: number, y: number): Terrain | null {
  if (x < 0 || y < 0 || x >= size || y >= size) return null;
  return terrain[y * size + x] ?? null;
}

export function countTerrain(terrain: readonly Terrain[], kind: Terrain): number {
  let n = 0;
  for (const t of terrain) if (t === kind) n += 1;
  return n;
}

/** 岛心格（奇数尺寸正中） */
export function islandCenter(size: number): { x: number; y: number } {
  const c = Math.floor(size / 2);
  return { x: c, y: c };
}

export interface GenerateTerrainOptions {
  /** 跳过小路雕刻（单测用） */
  noPath?: boolean;
}

/**
 * 生成一座尺寸为 size×size 的小岛地形（行优先，index = y*size + x）。
 * 尺寸 7/9/11 均可用；同一 (size, seed) 结果完全一致。
 */
export function generateTerrain(size: number, seed: number, opts: GenerateTerrainOptions = {}): Terrain[] {
  if (!Number.isInteger(size) || size < 5 || size > 15 || size % 2 === 0) {
    throw new RangeError(`diorama terrain size must be an odd integer in 5..15, got ${size}`);
  }
  const half = (size - 1) / 2;
  const denom = half + 0.55;
  const s = seed >>> 0;
  const ox = ((s % 97) + 1) * 0.37;
  const oy = (((s >>> 5) % 89) + 1) * 0.41;
  const terrain: Terrain[] = new Array<Terrain>(size * size);
  const waterLine = 0.24;
  const sandLine = 0.36;
  const minLand = Math.ceil(size * size * 0.32);
  const minWater = Math.max(6, Math.floor(size * size * 0.14));

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const shift = -attempt * 0.04;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const nx = (x - half) / denom;
        const ny = (y - half) / denom;
        const d = Math.sqrt(nx * nx + ny * ny);
        const n =
          (valueNoise((x + ox) * 0.52, (y + oy) * 0.52, s) - 0.5) * 0.42 +
          (valueNoise((x + ox) * 1.14, (y + oy) * 1.14, s ^ 0x51ed270b) - 0.5) * 0.16;
        const e = 1.02 - d + n + shift;
        terrain[y * size + x] = e < waterLine ? 'water' : e < sandLine ? 'sand' : 'grass';
      }
    }
    const land = size * size - countTerrain(terrain, 'water');
    const water = countTerrain(terrain, 'water');
    if (land >= minLand && water >= minWater) break;
  }

  // ---- 岩石：在中腹草地上按种子选 2..4 格（邻域草地足够多才选） ----
  const rng = mulberry32((s ^ 0x9e3779b9) >>> 0);
  const rockTarget = size <= 7 ? 2 : size <= 9 ? 3 : 4;
  const candidates: Array<{ x: number; y: number }> = [];
  for (let y = 1; y < size - 1; y += 1) {
    for (let x = 1; x < size - 1; x += 1) {
      if (terrain[y * size + x] !== 'grass') continue;
      const nx = (x - half) / denom;
      const ny = (y - half) / denom;
      const d = Math.sqrt(nx * nx + ny * ny);
      if (d > 0.55) continue;
      let grassNeighbors = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          if (terrain[(y + dy) * size + (x + dx)] === 'grass') grassNeighbors += 1;
        }
      }
      if (grassNeighbors >= 6) candidates.push({ x, y });
    }
  }
  // Fisher–Yates 洗牌（确定性）
  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = candidates[i]!;
    candidates[i] = candidates[j]!;
    candidates[j] = tmp;
  }
  // 岩石彼此不相邻（避免连成一片挡路）
  const rocks: Array<{ x: number; y: number }> = [];
  for (const c of candidates) {
    if (rocks.length >= rockTarget) break;
    if (rocks.some((r) => Math.abs(r.x - c.x) <= 1 && Math.abs(r.y - c.y) <= 1)) continue;
    if (c.x === half && c.y === half) continue; // 岛心保留给路径起点
    rocks.push(c);
  }
  for (const r of rocks) terrain[r.y * size + r.x] = 'rock';

  // ---- 小路：从岛心向正南穿过草地/沙地到海岸（不跨水、不压岩石） ----
  if (!opts.noPath) {
    let sx = half;
    let sy = half;
    if (terrain[sy * size + sx] !== 'grass') {
      // 岛心被扰动时不长草：就近找一格草
      let best: { x: number; y: number; d: number } | null = null;
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          if (terrain[y * size + x] !== 'grass') continue;
          const d = Math.abs(x - half) + Math.abs(y - half);
          if (!best || d < best.d) best = { x, y, d };
        }
      }
      if (best) {
        sx = best.x;
        sy = best.y;
      }
    }
    const trail: Array<{ x: number; y: number }> = [];
    let cy = sy;
    while (cy + 1 < size) {
      const below = terrain[(cy + 1) * size + sx];
      if (below === 'grass' || below === 'sand') {
        cy += 1;
        trail.push({ x: sx, y: cy });
      } else {
        break;
      }
    }
    // 只有真的走到岸边（下一格是水）且路径 ≥ 2 格才刻路
    const endsAtShore = cy + 1 < size && terrain[(cy + 1) * size + sx] === 'water';
    if (endsAtShore && trail.length >= 2) {
      for (const t of trail) {
        const idx = t.y * size + t.x;
        if (terrain[idx] === 'grass' || terrain[idx] === 'sand') terrain[idx] = 'path';
      }
    }
  }

  return terrain;
}

/** 本地日期键 YYYY-MM-DD（由调用方传入 Date，内核不读时钟） */
export function dailyKeyFor(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 日期键 → 主题模板下标 0..11 */
export function dailyThemeIndex(dayKey: string): number {
  return hashString(`diorama-theme:${dayKey}`) % DIORAMA_THEME_COUNT;
}

/** 日期键 → 每日主题（模板 + 该日专属岛形种子） */
export function generateDailyTheme(dayKey: string): DailyTheme {
  const index = dailyThemeIndex(dayKey);
  const tpl = DIORAMA_THEMES[index]!;
  const seed = ((hashString(`diorama-seed:${dayKey}`) ^ Math.imul(tpl.seed, 2654435761)) >>> 0) % 1000000007;
  return {
    index,
    id: tpl.id,
    title: tpl.title,
    titleEn: tpl.titleEn,
    desc: tpl.desc,
    descEn: tpl.descEn,
    seed,
    goals: tpl.goals,
  };
}

/** 按模板下标还原主题（存档里只写 1 字节 index + 4 字节 seed） */
export function themeByIndex(index: number, seed: number): DailyTheme {
  const norm = ((Math.trunc(index) % DIORAMA_THEME_COUNT) + DIORAMA_THEME_COUNT) % DIORAMA_THEME_COUNT;
  const tpl = DIORAMA_THEMES[norm]!;
  return { index: norm, id: tpl.id, title: tpl.title, titleEn: tpl.titleEn, desc: tpl.desc, descEn: tpl.descEn, seed: seed >>> 0, goals: tpl.goals };
}

export const DAILY_DEFAULT_SIZE = DIORAMA_DAILY_SIZE;