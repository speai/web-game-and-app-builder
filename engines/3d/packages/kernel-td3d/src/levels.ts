// 立体塔防内核：地图 / 关卡 / 塔与怪数值表（全部确定性常量，零时钟）。

import {
  CELL_COUNT,
  COLS,
  ROWS,
  type EnemyDef,
  type EnemyType,
  type LevelDef,
  type MapDef,
  type ThemeId,
  type TowerDef,
  type TowerStats,
  type TowerType,
  type WaveDef,
  type WaveEntryDef,
} from './types';

export const THEME_IDS: readonly ThemeId[] = ['grass', 'snow', 'lava'];
export const TOWER_TYPES: readonly TowerType[] = ['arrow', 'cannon', 'frost', 'tesla', 'flame'];
export const ENEMY_TYPES: readonly EnemyType[] = ['slime', 'runner', 'brute', 'shield', 'wisp', 'splitter', 'shaman', 'titan'];

const GRID_GRASS: readonly string[] = [
  'S............',
  '.##..#....#..',
  '.#.....##...#',
  '....##....#..',
  '.#..#..##.#..',
  '.#.....#....#',
  '...##...##...',
  '.#..#......#.',
  '.........#..G',
];
const GRID_SNOW: readonly string[] = [
  'S..#...#.....',
  '.#.#.#.#..##.',
  '.#...#...##..',
  '.....#.#....#',
  '###..#.#.##..',
  '...#.....#...',
  '.#.#.###.#.#.',
  '.#.......#...',
  '.....##....#G',
];
const GRID_LAVA: readonly string[] = [
  'S.....#....#.',
  '.##.#.#.##...',
  '....#...#..#.',
  '.##.....#....',
  '..#..##...#..',
  '....#....##..',
  '.##...#....#.',
  '.#..#...#....',
  '....#..##...G',
];

function makeMap(id: ThemeId, nameZh: string, nameEn: string, grid: readonly string[]): MapDef {
  let spawnCol = 0;
  let spawnRow = 0;
  let goalCol = COLS - 1;
  let goalRow = ROWS - 1;
  for (let r = 0; r < ROWS; r += 1) {
    const row = grid[r] ?? '';
    for (let c = 0; c < COLS; c += 1) {
      const ch = row[c];
      if (ch === 'S') {
        spawnCol = c;
        spawnRow = r;
      } else if (ch === 'G') {
        goalCol = c;
        goalRow = r;
      }
    }
  }
  return Object.freeze({ id, cols: COLS, rows: ROWS, theme: id, nameZh, nameEn, grid: Object.freeze([...grid]), spawnCol, spawnRow, goalCol, goalRow });
}

export const MAPS: Readonly<Record<ThemeId, MapDef>> = Object.freeze({
  grass: makeMap('grass', '翠风草原', 'Verdant Meadow', GRID_GRASS),
  snow: makeMap('snow', '霜峰雪原', 'Frostpeak Tundra', GRID_SNOW),
  lava: makeMap('lava', '熔心火山', 'Ember Caldera', GRID_LAVA),
});
export const MAP_IDS = THEME_IDS;

export const TOWER_DEFS: Readonly<Record<TowerType, TowerDef>> = Object.freeze({
  arrow: { type: 'arrow', nameZh: '穿云箭塔', nameEn: 'Skybolt Spire', cost: 60, descZh: '高速单体狙击，优先点杀最接近终点的敌人。', fx: 'orb', glyph: '箭' },
  cannon: { type: 'cannon', nameZh: '震地炮台', nameEn: 'Quake Mortar', cost: 110, descZh: '炮弹落点范围溅射，专治密集怪群。', fx: 'orb', glyph: '炮' },
  frost: { type: 'frost', nameZh: '霜华冰塔', nameEn: 'Frost Crystal', cost: 90, descZh: '冰霜新星减速并伤害小范围敌人。', fx: 'pulse', glyph: '霜' },
  tesla: { type: 'tesla', nameZh: '雷霆线圈', nameEn: 'Storm Coil', cost: 140, descZh: '连锁闪电在敌群中弹跳，穿透护甲压力小。', fx: 'chain', glyph: '雷' },
  flame: { type: 'flame', nameZh: '烈焰熔炉', nameEn: 'Pyre Furnace', cost: 80, descZh: '持续灼烧射程内所有敌人，并附加点燃。', fx: 'flame', glyph: '焰' },
});

export const ENEMY_DEFS: Readonly<Record<EnemyType, EnemyDef>> = Object.freeze({
  slime: { type: 'slime', nameZh: '青团史莱姆', nameEn: 'Mint Slime', hp: 40, speed: 1.15, armor: 0, gold: 6, leak: 1, flying: false, scale: 0.72, descZh: '最基础的软泥怪。' },
  runner: { type: 'runner', nameZh: '疾影幼狼', nameEn: 'Swift Pup', hp: 28, speed: 2.1, armor: 0, gold: 6, leak: 1, flying: false, scale: 0.7, descZh: '速度极快，容易漏怪。' },
  brute: { type: 'brute', nameZh: '岩甲巨像', nameEn: 'Stone Brute', hp: 130, speed: 0.8, armor: 2, gold: 14, leak: 2, flying: false, scale: 1.05, descZh: '厚血重甲，漏掉扣 2 命。' },
  shield: { type: 'shield', nameZh: '铁盾卫士', nameEn: 'Shield Guard', hp: 95, speed: 0.95, armor: 5, gold: 13, leak: 2, flying: false, scale: 0.95, descZh: '高护甲，烈焰效果打折。' },
  wisp: { type: 'wisp', nameZh: '幽光精灵', nameEn: 'Sky Wisp', hp: 50, speed: 1.55, armor: 0, gold: 10, leak: 1, flying: true, scale: 0.8, descZh: '飞行单位，直线穿越地形与塔阵。' },
  splitter: { type: 'splitter', nameZh: '裂变凝胶', nameEn: 'Split Ooze', hp: 85, speed: 1.05, armor: 0, gold: 12, leak: 1, flying: false, scale: 0.95, descZh: '死亡时分裂出两只小史莱姆。' },
  shaman: { type: 'shaman', nameZh: '萨满祭司', nameEn: 'Moss Shaman', hp: 80, speed: 0.95, armor: 0, gold: 16, leak: 1, flying: false, scale: 0.9, descZh: '周期性治疗周围友军。' },
  titan: { type: 'titan', nameZh: '远古泰坦', nameEn: 'Ancient Titan', hp: 520, speed: 0.58, armor: 4, gold: 60, leak: 5, flying: false, scale: 1.55, descZh: '章节首领，漏掉扣 5 命。' },
});

export function towerStats(type: TowerType, level: number): TowerStats {
  const lv = Math.max(1, Math.min(3, Math.floor(level)));
  const k = lv - 1;
  if (type === 'arrow') {
    return {
      range: 3.3 + 0.15 * k,
      damage: 14 * Math.pow(1.5, k),
      fireMs: 420 * Math.pow(0.9, k),
      splash: 0, slowFactor: 1, slowMs: 0, chain: 0, chainRange: 0, chainFalloff: 0, burnDps: 0, burnMs: 0,
    };
  }
  if (type === 'cannon') {
    return {
      range: 2.9 + 0.15 * k,
      damage: 32 * Math.pow(1.45, k),
      fireMs: 1250 * Math.pow(0.92, k),
      splash: 1.15 + 0.12 * k,
      slowFactor: 1, slowMs: 0, chain: 0, chainRange: 0, chainFalloff: 0, burnDps: 0, burnMs: 0,
    };
  }
  if (type === 'frost') {
    return {
      range: 3.0 + 0.15 * k,
      damage: 8 * Math.pow(1.4, k),
      fireMs: 900 * Math.pow(0.92, k),
      splash: 1.25,
      slowFactor: 0.58 - 0.06 * k,
      slowMs: 1700,
      chain: 0, chainRange: 0, chainFalloff: 0, burnDps: 0, burnMs: 0,
    };
  }
  if (type === 'tesla') {
    return {
      range: 3.1 + 0.15 * k,
      damage: 22 * Math.pow(1.45, k),
      fireMs: 850 * Math.pow(0.92, k),
      splash: 0, slowFactor: 1, slowMs: 0,
      chain: 3 + k,
      chainRange: 1.9,
      chainFalloff: 0.72,
      burnDps: 0, burnMs: 0,
    };
  }
  return {
    range: 2.3 + 0.15 * k,
    damage: 5.2 * Math.pow(1.4, k),
    fireMs: 180,
    splash: 0, slowFactor: 1, slowMs: 0, chain: 0, chainRange: 0, chainFalloff: 0,
    burnDps: 7 * Math.pow(1.4, k),
    burnMs: 1600,
  };
}

export function upgradeCost(type: TowerType, currentLevel: number): number {
  return Math.round(TOWER_DEFS[type].cost * 0.75 * Math.max(1, Math.min(2, currentLevel)));
}

export function sellValue(spent: number): number {
  return Math.floor(spent * 0.7);
}

function w(entries: Array<[EnemyType, number, number?, number?]>): WaveDef {
  const list: WaveEntryDef[] = entries.map(([enemy, count, intervalMs, delayMs]) => ({
    enemy,
    count,
    intervalMs: intervalMs ?? 650,
    delayMs: delayMs ?? 0,
  }));
  return { entries: Object.freeze(list) };
}

function chapterWaves(chapter: number): WaveDef[] {
  const base: WaveDef[][] = [
    // 第一章：认识五种基础怪与飞行怪
    [
      w([['slime', 5, 720]]),
      w([['slime', 6, 650], ['runner', 3, 520, 4200]]),
      w([['slime', 6, 600], ['runner', 5, 480, 3800], ['wisp', 2, 1200, 7600]]),
      w([['slime', 8, 560], ['brute', 2, 2400, 4800]]),
      w([['wisp', 4, 900], ['runner', 8, 430, 3200], ['slime', 6, 600, 7000]]),
      w([['brute', 2, 2600, 0], ['shield', 2, 2000, 3000], ['splitter', 2, 1800, 6200], ['slime', 8, 520, 9000]]),
    ],
    // 第二章：加入萨满，波次更密集
    [
      w([['slime', 6, 640], ['runner', 4, 480, 4000]]),
      w([['slime', 8, 560], ['wisp', 3, 1000, 5000]]),
      w([['runner', 8, 420], ['brute', 2, 2400, 4200], ['slime', 6, 560, 7600]]),
      w([['shield', 3, 1700], ['splitter', 3, 1500, 5400], ['slime', 8, 520, 9000]]),
      w([['wisp', 5, 900], ['shaman', 1, 0, 2600], ['brute', 2, 2400, 5400], ['runner', 8, 420, 8400]]),
      w([['shaman', 2, 3000, 0], ['shield', 3, 1600, 2600], ['splitter', 3, 1500, 7600], ['slime', 10, 480, 11000]]),
      w([['brute', 3, 2200, 0], ['shaman', 2, 3200, 3200], ['wisp', 4, 900, 6600], ['splitter', 3, 1500, 10000], ['runner', 6, 420, 13600]]),
    ],
    // 第三章：全怪种 + 末波小泰坦
    [
      w([['slime', 8, 560], ['runner', 5, 450, 4200]]),
      w([['wisp', 4, 900], ['shield', 2, 1800, 3800], ['splitter', 3, 1500, 7200]]),
      w([['shaman', 1, 0, 1200], ['brute', 3, 2200, 3600], ['runner', 8, 400, 8200]]),
      w([['splitter', 4, 1400], ['shield', 3, 1600, 5200], ['wisp', 4, 850, 9000]]),
      w([['shaman', 2, 3000, 1200], ['brute', 3, 2100, 4200], ['slime', 10, 460, 9000], ['runner', 8, 400, 12600]]),
      w([['shield', 4, 1500], ['splitter', 4, 1400, 6000], ['shaman', 2, 3000, 10000], ['wisp', 5, 820, 13000]]),
      w([['brute', 4, 2000, 0], ['shaman', 2, 3000, 4800], ['runner', 10, 380, 8600], ['splitter', 4, 1400, 12000], ['wisp', 4, 850, 16000]]),
      w([['titan', 1, 0, 0], ['shield', 3, 1600, 4200], ['shaman', 2, 3000, 8200], ['splitter', 3, 1500, 12000], ['wisp', 4, 850, 15200]]),
    ],
    // 第四章：高压终章，双泰坦压阵
    [
      w([['runner', 8, 420], ['slime', 8, 540, 3600], ['wisp', 3, 900, 7200]]),
      w([['shield', 3, 1600], ['splitter', 4, 1400, 5000], ['brute', 2, 2200, 9000]]),
      w([['shaman', 2, 3000, 1000], ['runner', 10, 380, 4200], ['brute', 3, 2100, 8200], ['wisp', 4, 820, 12000]]),
      w([['splitter', 5, 1300], ['shield', 4, 1500, 5600], ['shaman', 2, 3000, 9800], ['wisp', 5, 800, 13200]]),
      w([['brute', 4, 2000, 0], ['runner', 12, 360, 5000], ['splitter', 4, 1400, 9800], ['shaman', 2, 3000, 13600]]),
      w([['shield', 5, 1400], ['wisp', 6, 760, 5200], ['splitter', 4, 1400, 9000], ['shaman', 2, 3000, 12400], ['runner', 10, 380, 15200]]),
      w([['titan', 1, 0, 0], ['brute', 3, 2000, 4000], ['shaman', 2, 3000, 8200], ['wisp', 4, 820, 11600], ['splitter', 4, 1400, 14400]]),
      w([['brute', 4, 1900, 0], ['shield', 4, 1500, 4200], ['shaman', 3, 2800, 8600], ['splitter', 5, 1300, 12200], ['wisp', 5, 800, 15400]]),
      w([['titan', 2, 5200, 0], ['shaman', 3, 2800, 5600], ['brute', 4, 1900, 9200], ['shield', 4, 1500, 13200], ['wisp', 6, 760, 16400], ['runner', 10, 380, 19000]]),
    ],
  ];
  return base[Math.max(0, Math.min(3, chapter - 1))] ?? [];
}

const CHAPTER_NAMES: readonly (readonly [string, string])[] = [
  ['翠风前哨', 'Verdant Outpost'],
  ['霜峰哨站', 'Frostpeak Watch'],
  ['熔心裂谷', 'Ember Rift'],
  ['终焉王座', 'Final Throne'],
];

const THEME_NAMES: Readonly<Record<ThemeId, readonly [string, string]>> = {
  grass: ['翠风草原', 'Verdant Meadow'],
  snow: ['霜峰雪原', 'Frostpeak Tundra'],
  lava: ['熔心火山', 'Ember Caldera'],
};

const LEVEL_TUNING: Record<ThemeId, { gold: number[]; hp: number[] }> = {
  grass: { gold: [230, 240, 250, 270], hp: [0.9, 1.15, 1.45, 1.8] },
  snow: { gold: [240, 250, 260, 280], hp: [1.0, 1.25, 1.55, 1.95] },
  lava: { gold: [250, 260, 270, 290], hp: [1.05, 1.35, 1.7, 2.1] },
};

function makeLevels(): LevelDef[] {
  const out: LevelDef[] = [];
  for (const theme of THEME_IDS) {
    const tune = LEVEL_TUNING[theme];
    for (let ch = 1; ch <= 4; ch += 1) {
      const cn = CHAPTER_NAMES[ch - 1] ?? ['章节', 'Chapter'];
      const tn = THEME_NAMES[theme];
      out.push(
        Object.freeze({
          id: `${theme}-${ch}`,
          theme,
          chapter: ch,
          nameZh: `${tn[0]} · ${cn[0]}`,
          nameEn: `${tn[1]} · ${cn[1]}`,
          mapId: theme,
          startGold: tune.gold[ch - 1] ?? 240,
          lives: 20,
          hpScale: tune.hp[ch - 1] ?? 1,
          waveHpStep: 0.07,
          waves: Object.freeze(chapterWaves(ch)),
        }),
      );
    }
  }
  return out;
}

export const LEVELS: readonly LevelDef[] = Object.freeze(makeLevels());
export const LEVEL_IDS: readonly string[] = Object.freeze(LEVELS.map((l) => l.id));

export function getLevelDef(levelId: string): LevelDef | undefined {
  return LEVELS.find((l) => l.id === levelId);
}

export function chapterForTheme(theme: ThemeId): LevelDef[] {
  return LEVELS.filter((l) => l.theme === theme);
}

/** 关卡数据自检：尺寸、出生/终点、无塔可达性、波次条目与首领覆盖。 */
export function validateAllLevels(): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (LEVELS.length !== 12) errors.push(`expected 12 levels, got ${LEVELS.length}`);
  const seenThemes = new Set<ThemeId>();
  for (const lvl of LEVELS) {
    seenThemes.add(lvl.theme);
    const map = MAPS[lvl.mapId];
    if (!map) {
      errors.push(`${lvl.id}: missing map ${lvl.mapId}`);
      continue;
    }
    if (map.grid.length !== ROWS) errors.push(`${lvl.id}: map rows ${map.grid.length}`);
    for (const row of map.grid) if (row.length !== COLS) errors.push(`${lvl.id}: bad row width ${row.length}`);
    const dist = new Int16Array(CELL_COUNT).fill(-1);
    const spawn = map.spawnRow * COLS + map.spawnCol;
    const goal = map.goalRow * COLS + map.goalCol;
    const q: number[] = [goal];
    dist[goal] = 0;
    for (let h = 0; h < q.length; h += 1) {
      const cur = q[h] ?? 0;
      const c = cur % COLS;
      const r = Math.floor(cur / COLS);
      for (const [dc, dr] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
        const ni = nr * COLS + nc;
        if (dist[ni] !== -1) continue;
        if (map.grid[nr]?.[nc] === '#') continue;
        dist[ni] = (dist[cur] ?? 0) + 1;
        q.push(ni);
      }
    }
    if ((dist[spawn] ?? -1) < 0) errors.push(`${lvl.id}: spawn cannot reach goal on ${map.id}`);
    if (lvl.waves.length < 6) errors.push(`${lvl.id}: too few waves ${lvl.waves.length}`);
    for (let wi = 0; wi < lvl.waves.length; wi += 1) {
      const wave = lvl.waves[wi];
      if (!wave || wave.entries.length === 0) {
        errors.push(`${lvl.id}: wave ${wi + 1} empty`);
        continue;
      }
      for (const e of wave.entries) {
        if (!ENEMY_DEFS[e.enemy]) errors.push(`${lvl.id}: wave ${wi + 1} unknown enemy ${e.enemy}`);
        if (!(e.count > 0) || !(e.intervalMs > 0 || (e.count === 1 && e.intervalMs === 0)) || !(e.delayMs >= 0)) errors.push(`${lvl.id}: wave ${wi + 1} bad entry`);
      }
    }
    const last = lvl.waves[lvl.waves.length - 1];
    if (lvl.chapter === 3 || lvl.chapter === 4) {
      if (!last?.entries.some((e) => e.enemy === 'titan')) errors.push(`${lvl.id}: final wave missing titan`);
    }
  }
  if (seenThemes.size !== 3) errors.push(`expected 3 themes, got ${seenThemes.size}`);
  return { ok: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// 种子与每日挑战
// ---------------------------------------------------------------------------

export function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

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

/** 本地日期键 YYYY-MM-DD（必须传入 Date，内核不读系统时钟）。 */
export function localDateKey(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface DailySetup {
  dateKey: string;
  seed: number;
  theme: ThemeId;
  startGold: number;
  lives: number;
  hpScale: number;
  waveHpStep: number;
  waves: WaveDef[];
}

function seededWave(rand: () => number, tier: number, boss: boolean): WaveDef {
  const entries: WaveEntryDef[] = [];
  const pick = Math.floor(rand() * 5);
  const bump = Math.floor(tier * 0.9);
  entries.push({ enemy: 'slime', count: 5 + bump + Math.floor(rand() * 3), intervalMs: 620 - Math.min(220, tier * 6), delayMs: 0 });
  entries.push({ enemy: 'runner', count: 2 + Math.floor(tier * 0.7) + Math.floor(rand() * 3), intervalMs: 470, delayMs: 2200 });
  if (tier >= 2) entries.push({ enemy: 'wisp', count: 2 + Math.floor(tier / 2), intervalMs: 900, delayMs: 5200 });
  if (tier >= 3) entries.push({ enemy: pick % 2 === 0 ? 'shield' : 'brute', count: 1 + Math.floor(tier / 3), intervalMs: 1900, delayMs: 7600 });
  if (tier >= 4) entries.push({ enemy: 'splitter', count: 1 + Math.floor(tier / 4), intervalMs: 1500, delayMs: 10800 });
  if (tier >= 5) entries.push({ enemy: 'shaman', count: 1 + Math.floor((tier - 5) / 4), intervalMs: 3000, delayMs: 13200 });
  if (boss) entries.unshift({ enemy: 'titan', count: 1 + Math.floor(tier / 12), intervalMs: 5200, delayMs: 0 });
  return { entries };
}

export function makeDailyWaves(seed: number): WaveDef[] {
  const rand = mulberry32(seed);
  const waves: WaveDef[] = [];
  for (let i = 0; i < 12; i += 1) {
    const boss = i === 11 || i === 5;
    waves.push(seededWave(rand, i, boss));
  }
  return waves;
}

export function getDailySetup(dateKey: string): DailySetup {
  const seed = hashString(`td3d-daily:${dateKey}`);
  const theme = THEME_IDS[seed % 3] ?? 'grass';
  return {
    dateKey,
    seed,
    theme,
    startGold: 260,
    lives: 20,
    hpScale: 1.35,
    waveHpStep: 0.085,
    waves: makeDailyWaves(seed),
  };
}

export function makeEndlessWave(index: number, seed: number): WaveDef {
  const rand = mulberry32((seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0);
  const entries: WaveEntryDef[] = [];
  const n = index + 1;
  entries.push({ enemy: 'slime', count: 5 + n, intervalMs: Math.max(260, 650 - n * 10), delayMs: 0 });
  entries.push({ enemy: 'runner', count: 2 + Math.floor(n * 0.6), intervalMs: Math.max(240, 470 - n * 6), delayMs: 2400 });
  if (n >= 2) entries.push({ enemy: 'wisp', count: 1 + Math.floor(n * 0.4), intervalMs: 900, delayMs: 5200 });
  if (n >= 3) entries.push({ enemy: 'brute', count: 1 + Math.floor(n / 3), intervalMs: 2000, delayMs: 7600 });
  if (n >= 4) entries.push({ enemy: 'shield', count: 1 + Math.floor((n - 4) / 3), intervalMs: 1700, delayMs: 10200 });
  if (n >= 5) entries.push({ enemy: 'splitter', count: 1 + Math.floor((n - 5) / 3), intervalMs: 1450, delayMs: 12600 });
  if (n >= 6) entries.push({ enemy: 'shaman', count: 1 + Math.floor((n - 6) / 4), intervalMs: 3000, delayMs: 14600 });
  if (n % 8 === 0) entries.push({ enemy: 'titan', count: Math.floor(n / 8), intervalMs: 5200, delayMs: 1600 });
  if (n >= 10 && rand() < 0.5) entries.push({ enemy: 'runner', count: 4 + Math.floor(n * 0.3), intervalMs: 420, delayMs: 16600 });
  return { entries };
}

/** 仅测试/校验用：解析地图字符并返回崩溃安全访问。 */
export function cellChar(map: MapDef, col: number, row: number): string {
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return '#';
  return map.grid[row]?.[col] ?? '#';
}

export function cellIndex(col: number, row: number): number {
  return row * COLS + col;
}

export function indexCol(cell: number): number {
  return cell % COLS;
}

export function indexRow(cell: number): number {
  return Math.floor(cell / COLS);
}

export { CELL_COUNT };