// 放置小矿核心状态机：三主题 / 三模式 / 层数推进 / 点击暴击 / 自动产出 / 离线收益 / 结算星级。
// 零 Date / 零 Math.random：暴击与每日主题由 FNV-1a 哈希驱动，可完整复现。

import {
  UPGRADE_IDS,
  cloneUpgrades,
  emptyUpgrades,
  upgradeCost,
  type UpgradeId,
  type UpgradeLevels,
} from './upgrades.js';

export type MineTheme = 'crystal' | 'gold' | 'lava';
export type MineMode = 'mine' | 'rush' | 'daily';

export const MINE_THEMES: readonly MineTheme[] = ['crystal', 'gold', 'lava'];
export const MINE_MODES: readonly MineMode[] = ['mine', 'rush', 'daily'];

export interface MineThemeDef {
  id: MineTheme;
  name: string;
  nameEn: string;
  blurb: string;
  blurbEn: string;
  oreName: string;
  oreNameEn: string;
  accent: string;
  accent2: string;
}

export const THEME_DEFS: Record<MineTheme, MineThemeDef> = {
  crystal: {
    id: 'crystal',
    name: '幽蓝水晶洞',
    nameEn: 'Crystal Cavern',
    blurb: '紫蓝晶簇与冰蓝矿灯，冷冽通透的地下晶洞',
    blurbEn: 'Violet crystal clusters and cool blue lanterns',
    oreName: '水晶矿石',
    oreNameEn: 'Crystal Ore',
    accent: '#7be0ff',
    accent2: '#b06bff',
  },
  gold: {
    id: 'gold',
    name: '落日金矿谷',
    nameEn: 'Gold Gulch',
    blurb: '暖金矿脉与木质矿道，加州淘金热的落日余温',
    blurbEn: 'Warm golden veins and timber shafts in sunset light',
    oreName: '金矿石',
    oreNameEn: 'Gold Ore',
    accent: '#ffc94a',
    accent2: '#ff7a2f',
  },
  lava: {
    id: 'lava',
    name: '熔岩深井',
    nameEn: 'Magma Deep',
    blurb: '黑曜岩壁与赤红熔流，地心深处的炽热矿脉',
    blurbEn: 'Obsidian walls and glowing lava veins in the deep',
    oreName: '熔岩矿石',
    oreNameEn: 'Magma Ore',
    accent: '#ff6a3d',
    accent2: '#ff2f6d',
  },
};

// ---------------------------------------------------------------------------
// 数值常量
// ---------------------------------------------------------------------------

export const START_ORE = 0;
export const BASE_CLICK = 10;
export const CLICK_GROWTH = 1.16;
export const AUTO_BASE = 5;
export const CART_MULT = 0.25;
export const CRIT_MULT = 3;
export const BASE_CRIT = 0.05;
export const LAMP_CRIT = 0.02;
export const MAX_CRIT = 0.5;
export const LAYER_GOAL_BASE = 60;
export const LAYER_GROWTH = 1.6;
export const LAYER_MULT_STEP = 0.04;

export const RUSH_SECONDS = 60;
export const DAILY_SECONDS = 75;
export const MAX_OFFLINE_SECONDS = 8 * 3600;

/** 三模式三星门槛（冲刺按总矿石；每日按总矿石；主矿洞按到达层数）。 */
export const RUSH_STARS: readonly [number, number, number] = [60000, 130000, 200000];
export const DAILY_STARS: readonly [number, number, number] = [350000, 750000, 1200000];
export const MINE_STARS: readonly [number, number, number] = [4, 9, 15];

// ---------------------------------------------------------------------------
// 哈希 / 工具
// ---------------------------------------------------------------------------

export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** 确定性 [0,1) 哈希（seed 与序号混合，避免相邻点击同分布）。 */
export function hash01(seed: number, n: number): number {
  let h = (seed >>> 0) ^ Math.imul((n + 1) | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

// ---------------------------------------------------------------------------
// 每日矿脉 / 层数公式
// ---------------------------------------------------------------------------

export function dailySeed(dateKey: string): number {
  return fnv1a(`idle-mine3d:${dateKey}`);
}

export function dailyTheme(dateKey: string): MineTheme {
  const i = dailySeed(dateKey) % MINE_THEMES.length;
  return MINE_THEMES[i] ?? 'crystal';
}

export interface DailyInfo {
  dateKey: string;
  seed: number;
  theme: MineTheme;
  oreMult: number;
  critBonus: number;
}

export function dailyInfo(dateKey: string): DailyInfo {
  return { dateKey, seed: dailySeed(dateKey), theme: dailyTheme(dateKey), oreMult: 1.2, critBonus: 0.1 };
}

export function layerGoalFor(depth: number): number {
  const d = Math.max(1, Math.floor(depth));
  return Math.round(LAYER_GOAL_BASE * Math.pow(LAYER_GROWTH, d - 1));
}

export function layerMult(depth: number): number {
  const d = Math.max(1, Math.floor(depth));
  return 1 + LAYER_MULT_STEP * (d - 1);
}

export function modeDuration(mode: MineMode): number | null {
  if (mode === 'rush') return RUSH_SECONDS;
  if (mode === 'daily') return DAILY_SECONDS;
  return null;
}

// ---------------------------------------------------------------------------
// 状态
// ---------------------------------------------------------------------------

export interface MineResult {
  mode: MineMode;
  theme: MineTheme;
  dateKey: string | null;
  depth: number;
  totalOre: number;
  clicks: number;
  crits: number;
  stars: number;
  score: number;
  duration: number;
  quit: boolean;
  won: boolean;
}

export interface MineState {
  mode: MineMode;
  theme: MineTheme;
  dateKey: string | null;
  seed: number;
  oreMult: number;
  critBonus: number;
  elapsed: number;
  timeLeft: number | null;
  ore: number;
  totalOre: number;
  clicks: number;
  crits: number;
  depth: number;
  layerMined: number;
  layerGoal: number;
  upgrades: UpgradeLevels;
  layersDescended: number;
  finished: boolean;
  result: MineResult | null;
}

export interface CreateMineOptions {
  mode: MineMode;
  theme?: MineTheme;
  dateKey?: string;
  seed?: number;
}

export function createMine(opts: CreateMineOptions): MineState {
  const mode = opts.mode;
  let theme: MineTheme = opts.theme ?? 'crystal';
  let dateKey: string | null = null;
  let seed = (opts.seed ?? 1337) >>> 0;
  let oreMult = 1;
  let critBonus = 0;
  if (mode === 'daily') {
    dateKey = opts.dateKey ?? '2026-01-01';
    const info = dailyInfo(dateKey);
    theme = info.theme;
    seed = opts.seed ?? info.seed;
    oreMult = info.oreMult;
    critBonus = info.critBonus;
  } else if (!MINE_THEMES.includes(theme)) {
    theme = 'crystal';
  }
  const dur = modeDuration(mode);
  return {
    mode,
    theme,
    dateKey,
    seed,
    oreMult,
    critBonus,
    elapsed: 0,
    timeLeft: dur,
    ore: START_ORE,
    totalOre: 0,
    clicks: 0,
    crits: 0,
    depth: 1,
    layerMined: 0,
    layerGoal: layerGoalFor(1),
    upgrades: emptyUpgrades(),
    layersDescended: 0,
    finished: false,
    result: null,
  };
}

// ---------------------------------------------------------------------------
// 产出公式
// ---------------------------------------------------------------------------

export function cartFactor(state: Pick<MineState, 'upgrades'>): number {
  return 1 + CART_MULT * state.upgrades.cart;
}

export function clickPower(state: MineState): number {
  const base = BASE_CLICK * Math.pow(CLICK_GROWTH, state.upgrades.pick) * cartFactor(state) * layerMult(state.depth);
  return base * state.oreMult;
}

export function autoRate(state: MineState): number {
  const lv = state.upgrades.miner;
  if (lv <= 0) return 0;
  return AUTO_BASE * lv * cartFactor(state) * layerMult(state.depth) * state.oreMult;
}

export function critChance(state: MineState): number {
  return clamp(BASE_CRIT + LAMP_CRIT * state.upgrades.lamp + state.critBonus, 0, MAX_CRIT);
}

export function canBuy(state: MineState, id: UpgradeId): boolean {
  if (state.finished) return false;
  return state.ore >= upgradeCost(id, state.upgrades[id]);
}

export function buyUpgrade(state: MineState, id: UpgradeId): boolean {
  if (!canBuy(state, id)) return false;
  const cost = upgradeCost(id, state.upgrades[id]);
  state.ore = Math.max(0, state.ore - cost);
  state.upgrades[id] += 1;
  return true;
}

/** 当前可用矿石（展示用整数）。 */
export function oreInt(state: MineState): number {
  return Math.floor(state.ore);
}

export function totalOreInt(state: MineState): number {
  return Math.floor(state.totalOre);
}

function advanceLayers(state: MineState, mined: number): { layers: number; bonus: number } {
  state.layerMined += mined;
  let layers = 0;
  let bonus = 0;
  let guard = 0;
  while (state.layerMined >= state.layerGoal && guard < 10000) {
    guard += 1;
    state.layerMined -= state.layerGoal;
    const finishedDepth = state.depth;
    state.depth += 1;
    state.layerGoal = layerGoalFor(state.depth);
    state.layersDescended += 1;
    layers += 1;
    // 贯通奖励：固定象征性小奖（不随层数指数放大，避免经济失控）
    const reward = 5 * finishedDepth;
    state.ore += reward;
    state.totalOre += reward;
    bonus += reward;
  }
  return { layers, bonus };
}

export interface TapResult {
  gain: number;
  crit: boolean;
  bonus: number;
  layers: number;
  depth: number;
  finished: boolean;
}

export function tap(state: MineState): TapResult {
  if (state.finished) return { gain: 0, crit: false, bonus: 0, layers: 0, depth: state.depth, finished: true };
  state.clicks += 1;
  const crit = hash01((state.seed ^ 0x51ed270b) >>> 0, state.clicks) < critChance(state);
  const base = clickPower(state);
  const gain = Math.round(base * (crit ? CRIT_MULT : 1));
  state.ore += gain;
  state.totalOre += gain;
  if (crit) state.crits += 1;
  const adv = advanceLayers(state, gain);
  return { gain, crit, bonus: adv.bonus, layers: adv.layers, depth: state.depth, finished: state.finished };
}

export interface StepResult {
  gain: number;
  bonus: number;
  layers: number;
  depth: number;
  finished: boolean;
}

/** 推进 dt 秒（自动产出 + 倒计时）；调用方负责在后台保持计时冻结。 */
export function stepMine(state: MineState, dt: number): StepResult {
  if (state.finished || !(dt > 0)) {
    return { gain: 0, bonus: 0, layers: 0, depth: state.depth, finished: state.finished };
  }
  const step = Math.min(dt, 1);
  state.elapsed += step;
  let gain = 0;
  let bonus = 0;
  let layers = 0;
  const rate = autoRate(state);
  if (rate > 0) {
    gain = rate * step;
    state.ore += gain;
    state.totalOre += gain;
    const adv = advanceLayers(state, gain);
    layers += adv.layers;
    bonus += adv.bonus;
  }
  if (state.timeLeft !== null) {
    state.timeLeft = Math.max(0, state.timeLeft - step);
    if (state.timeLeft <= 0) {
      finishMine(state);
      return { gain, bonus, layers, depth: state.depth, finished: true };
    }
  }
  return { gain, bonus, layers, depth: state.depth, finished: state.finished };
}

export function starsFor(mode: MineMode, depth: number, totalOre: number, won: boolean): number {
  if (mode === 'mine') {
    if (depth >= (MINE_STARS[2] ?? 10)) return 3;
    if (depth >= (MINE_STARS[1] ?? 6)) return 2;
    if (depth >= (MINE_STARS[0] ?? 3)) return 1;
    return 0;
  }
  const table = mode === 'rush' ? RUSH_STARS : DAILY_STARS;
  const score = Math.floor(totalOre);
  let stars = 0;
  for (const t of table) if (score >= t) stars += 1;
  if (stars === 3 && !won) stars = 2;
  return stars;
}

export function finishMine(state: MineState, quit = false): MineResult {
  if (state.result) return state.result;
  state.finished = true;
  if (state.timeLeft !== null) state.timeLeft = 0;
  const total = Math.floor(state.totalOre);
  const won = state.mode === 'mine' ? state.depth >= (MINE_STARS[0] ?? 3) : true;
  const result: MineResult = {
    mode: state.mode,
    theme: state.theme,
    dateKey: state.dateKey,
    depth: state.depth,
    totalOre: total,
    clicks: state.clicks,
    crits: state.crits,
    stars: starsFor(state.mode, state.depth, total, won),
    score: total,
    duration: Math.round(state.elapsed * 10) / 10,
    quit,
    won,
  };
  state.result = result;
  return result;
}

// ---------------------------------------------------------------------------
// 主矿洞进度存档 / 离线收益
// ---------------------------------------------------------------------------

export interface MineProgress {
  theme: MineTheme;
  ore: number;
  totalOre: number;
  clicks: number;
  crits: number;
  depth: number;
  layerMined: number;
  layerGoal: number;
  upgrades: UpgradeLevels;
  elapsed: number;
  layersDescended: number;
  seed: number;
}

export function progressOf(state: MineState): MineProgress {
  return {
    theme: state.theme,
    ore: state.ore,
    totalOre: state.totalOre,
    clicks: state.clicks,
    crits: state.crits,
    depth: state.depth,
    layerMined: state.layerMined,
    layerGoal: state.layerGoal,
    upgrades: cloneUpgrades(state.upgrades),
    elapsed: state.elapsed,
    layersDescended: state.layersDescended,
    seed: state.seed,
  };
}

export function restoreMine(progress: MineProgress): MineState {
  const theme = MINE_THEMES.includes(progress.theme) ? progress.theme : 'crystal';
  const depth = Math.max(1, Math.floor(progress.depth || 1));
  const goal = layerGoalFor(depth);
  const upgrades = emptyUpgrades();
  for (const id of UPGRADE_IDS) {
    const lv = progress.upgrades?.[id];
    upgrades[id] = typeof lv === 'number' && Number.isFinite(lv) && lv > 0 ? Math.floor(lv) : 0;
  }
  const layerMined = clamp(Number.isFinite(progress.layerMined) ? progress.layerMined : 0, 0, Math.max(0, goal - 1));
  return {
    mode: 'mine',
    theme,
    dateKey: null,
    seed: (progress.seed ?? 1337) >>> 0,
    oreMult: 1,
    critBonus: 0,
    elapsed: Number.isFinite(progress.elapsed) ? Math.max(0, progress.elapsed) : 0,
    timeLeft: null,
    ore: Number.isFinite(progress.ore) ? Math.max(0, progress.ore) : 0,
    totalOre: Number.isFinite(progress.totalOre) ? Math.max(0, progress.totalOre) : 0,
    clicks: Number.isFinite(progress.clicks) ? Math.max(0, Math.floor(progress.clicks)) : 0,
    crits: Number.isFinite(progress.crits) ? Math.max(0, Math.floor(progress.crits)) : 0,
    depth,
    layerMined,
    layerGoal: goal,
    upgrades,
    layersDescended: Number.isFinite(progress.layersDescended) ? Math.max(0, Math.floor(progress.layersDescended)) : Math.max(0, depth - 1),
    finished: false,
    result: null,
  };
}

export interface OfflineGain {
  seconds: number;
  cappedSeconds: number;
  rate: number;
  ore: number;
  capped: boolean;
}

/** 离线收益纯函数：按主矿洞当前自动产率 × 离线秒数（上限 8 小时），只产矿不推进层数。 */
export function offlineGain(progress: MineProgress, elapsedSec: number): OfflineGain {
  const raw = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  const capped = raw > MAX_OFFLINE_SECONDS;
  const seconds = Math.min(raw, MAX_OFFLINE_SECONDS);
  const state = restoreMine(progress);
  const rate = autoRate(state);
  return { seconds, cappedSeconds: Math.round(seconds), rate, ore: Math.floor(rate * seconds), capped };
}

// ---------------------------------------------------------------------------
// 自动托管（测试 / 验收 / 调试模拟；不依赖 DOM）
// ---------------------------------------------------------------------------

/** 贪心购买策略：优先矿工（自动产率），其次矿镐，再矿车 / 矿灯。 */
export function buyBest(state: MineState): UpgradeId | null {
  const order: UpgradeId[] = ['miner', 'pick', 'cart', 'lamp'];
  let best: UpgradeId | null = null;
  for (const id of order) {
    if (canBuy(state, id)) {
      best = id;
      break;
    }
  }
  if (best) buyUpgrade(state, best);
  return best;
}

/** 自动敲击 + 贪心升级，把一局推进到结算（冲刺 / 每日）或指定最大秒数（主矿洞）。 */
export function autoPlayMine(state: MineState, maxSeconds = 120, tapEvery = 0.35): MineState {
  const dt = 0.1;
  let tapAcc = 0;
  let steps = 0;
  const limit = state.timeLeft !== null ? Math.ceil((state.timeLeft ?? 0) / dt) : Math.ceil(maxSeconds / dt);
  while (!state.finished && steps < limit) {
    steps += 1;
    tapAcc += dt;
    if (tapAcc >= tapEvery) {
      tapAcc = 0;
      tap(state);
    }
    // 每 0.2s 尝试购买
    if (steps % 2 === 0) {
      let guard = 0;
      while (buyBest(state) && guard < 20) guard += 1;
    }
    stepMine(state, dt);
  }
  if (!state.finished && state.mode !== 'mine') finishMine(state);
  return state;
}

/** 纯内核预演：按模式起一局并自动托管到结算（只返回结算结果）。 */
export function simulateRun(mode: MineMode, theme: MineTheme = 'crystal', dateKey = '2026-01-01'): MineResult {
  const state = createMine({ mode, theme, dateKey });
  autoPlayMine(state, 120);
  return state.result ?? finishMine(state);
}
