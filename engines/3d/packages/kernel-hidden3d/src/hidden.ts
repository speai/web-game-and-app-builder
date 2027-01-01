// hidden3d 内核：三场景 30 件物品定义 / 三模式规则 / 找物状态机 / 提示冷却 / 计分星级 / 每日清单 / 自动模拟。
// 状态为可变对象（与 kernel-idle-mine3d 同风格）：调用方持有 state，通过 findItem / tapMiss / useHint / stepHidden 推进。

export const HIDDEN_SCENES = ['attic', 'toys', 'sub'] as const;
export type SceneId = (typeof HIDDEN_SCENES)[number];

export const HIDDEN_MODES = ['timed', 'zen', 'daily'] as const;
export type HiddenMode = (typeof HIDDEN_MODES)[number];

export type HiddenEndReason = 'complete' | 'timeout' | 'quit';

export interface SceneDef {
  id: SceneId;
  name: string;
  nameEn: string;
  tagline: string;
  taglineEn: string;
}

export const SCENE_DEFS: Record<SceneId, SceneDef> = {
  attic: { id: 'attic', name: '魔法阁楼', nameEn: 'Enchanted Attic', tagline: '月光下的旧阁楼，魔法小物藏在书堆与烛光之间', taglineEn: 'A moonlit attic where charms hide among books and candlelight' },
  toys: { id: 'toys', name: '玩具店', nameEn: 'Toy Emporium', tagline: '打烊后的玩具店，橱窗里的伙伴们悄悄换了位置', taglineEn: 'After closing time the toys reshuffle the shelves' },
  sub: { id: 'sub', name: '海底舱', nameEn: 'Undersea Pod', tagline: '深蓝海底的观景舱，海洋宝藏散落在气泡与灯光里', taglineEn: 'A deep-sea observation pod strewn with ocean treasures' },
};

export interface ItemDef {
  id: string;
  scene: SceneId;
  name: string;
  nameEn: string;
}

/** 每场景 10 件隐藏目标（与 Blender 原创 GLB 同名一一对应）。 */
export const ITEM_DEFS: readonly ItemDef[] = [
  // 魔法阁楼
  { id: 'spellbook', scene: 'attic', name: '魔法书', nameEn: 'Spellbook' },
  { id: 'crystal-ball', scene: 'attic', name: '水晶球', nameEn: 'Crystal Ball' },
  { id: 'owl', scene: 'attic', name: '猫头鹰摆件', nameEn: 'Owl Figurine' },
  { id: 'potion', scene: 'attic', name: '魔药瓶', nameEn: 'Potion Bottle' },
  { id: 'candle', scene: 'attic', name: '烛台', nameEn: 'Candle Holder' },
  { id: 'key', scene: 'attic', name: '黄铜钥匙', nameEn: 'Brass Key' },
  { id: 'pocket-watch', scene: 'attic', name: '怀表', nameEn: 'Pocket Watch' },
  { id: 'mushroom', scene: 'attic', name: '发光蘑菇', nameEn: 'Glow Mushroom' },
  { id: 'teapot', scene: 'attic', name: '花纹茶壶', nameEn: 'Teapot' },
  { id: 'wand', scene: 'attic', name: '魔杖', nameEn: 'Magic Wand' },
  // 玩具店
  { id: 'teddy', scene: 'toys', name: '泰迪熊', nameEn: 'Teddy Bear' },
  { id: 'robot', scene: 'toys', name: '铁皮机器人', nameEn: 'Tin Robot' },
  { id: 'rocket', scene: 'toys', name: '玩具火箭', nameEn: 'Toy Rocket' },
  { id: 'blocks', scene: 'toys', name: '字母积木', nameEn: 'Letter Blocks' },
  { id: 'drum', scene: 'toys', name: '小军鼓', nameEn: 'Toy Drum' },
  { id: 'top', scene: 'toys', name: '陀螺', nameEn: 'Spinning Top' },
  { id: 'train', scene: 'toys', name: '发条小火车', nameEn: 'Wind-up Train' },
  { id: 'kite', scene: 'toys', name: '菱形风筝', nameEn: 'Kite' },
  { id: 'ball', scene: 'toys', name: '彩纹皮球', nameEn: 'Striped Ball' },
  { id: 'dino', scene: 'toys', name: '恐龙玩偶', nameEn: 'Dino Plush' },
  // 海底舱
  { id: 'dive-helmet', scene: 'sub', name: '潜水头盔', nameEn: 'Dive Helmet' },
  { id: 'shell', scene: 'sub', name: '海螺', nameEn: 'Conch Shell' },
  { id: 'starfish', scene: 'sub', name: '海星', nameEn: 'Starfish' },
  { id: 'pearl', scene: 'sub', name: '发光珍珠', nameEn: 'Glow Pearl' },
  { id: 'anchor', scene: 'sub', name: '船锚', nameEn: 'Anchor' },
  { id: 'compass', scene: 'sub', name: '航海罗盘', nameEn: 'Compass' },
  { id: 'message-bottle', scene: 'sub', name: '漂流瓶', nameEn: 'Message Bottle' },
  { id: 'octopus', scene: 'sub', name: '小章鱼', nameEn: 'Octopus' },
  { id: 'seahorse', scene: 'sub', name: '海马', nameEn: 'Seahorse' },
  { id: 'bubble-lamp', scene: 'sub', name: '气泡灯', nameEn: 'Bubble Lamp' },
];

const ITEM_BY_ID = new Map<string, ItemDef>(ITEM_DEFS.map((d) => [d.id, d]));

export function itemDef(id: string): ItemDef | undefined {
  return ITEM_BY_ID.get(id);
}

export function sceneItems(scene: SceneId): ItemDef[] {
  return ITEM_DEFS.filter((d) => d.scene === scene);
}

// ---------------------------------------------------------------------------- 规则常量

export const TIMED_SECONDS = 90;
export const DAILY_SECONDS = 75;
export const TIMED_TARGETS = 7;
export const ZEN_TARGETS = 10;
export const DAILY_TARGETS = 7;
export const DAILY_SCORE_MULT = 1.2;

export const FIND_BASE = 100;
export const SPEED_WINDOW = 30;
export const SPEED_MAX = 30;
export const STREAK_STEP = 25;
export const STREAK_CAP = 4;

export const WRONG_PENALTY_SCORE = 40;
export const WRONG_PENALTY_TIME = 3;

export const HINTS_MAX = 3;
export const HINT_COOLDOWN = 12;
export const HINT_SHOW = 3;
export const HINT_PENALTY = 30;

export const DAILY_SCORE_MULT_NUM = DAILY_SCORE_MULT;

export interface ModeDef {
  id: HiddenMode;
  name: string;
  nameEn: string;
  seconds: number;
  targetCount: number;
  scoreMult: number;
}

export const MODE_DEFS: Record<HiddenMode, ModeDef> = {
  timed: { id: 'timed', name: '限时找物', nameEn: 'Timed Hunt', seconds: TIMED_SECONDS, targetCount: TIMED_TARGETS, scoreMult: 1 },
  zen: { id: 'zen', name: '悠闲找物', nameEn: 'Zen Browse', seconds: 0, targetCount: ZEN_TARGETS, scoreMult: 1 },
  daily: { id: 'daily', name: '每日清单', nameEn: 'Daily List', seconds: DAILY_SECONDS, targetCount: DAILY_TARGETS, scoreMult: DAILY_SCORE_MULT },
};

export const STAR_THRESHOLDS: Record<HiddenMode, readonly [number, number, number]> = {
  timed: [800, 1050, 1300],
  zen: [1000, 1250, 1500],
  daily: [1000, 1350, 1600],
};

export function starsForScore(mode: HiddenMode, score: number): number {
  const th = STAR_THRESHOLDS[mode];
  if (score >= th[2]) return 3;
  if (score >= th[1]) return 2;
  if (score >= th[0]) return 1;
  return 0;
}

// ---------------------------------------------------------------------------- 确定性哈希 / 洗牌

export function fnv1a(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function hash01(seed: number): number {
  let h = (seed >>> 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function shuffle<T>(arr: readonly T[], seed: number): T[] {
  const out = arr.slice();
  let s = (seed >>> 0) || 1;
  for (let i = out.length - 1; i > 0; i -= 1) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const a = out[i] as T;
    const b = out[j] as T;
    out[i] = b;
    out[j] = a;
  }
  return out;
}

// ---------------------------------------------------------------------------- 每日清单

export interface DailyInfo {
  dateKey: string;
  seed: number;
  scene: SceneId;
  itemIds: string[];
  timeLimit: number;
  scoreMult: number;
}

export function dailySeed(dateKey: string): number {
  return fnv1a(`hidden3d-daily:${dateKey}`);
}

export function dailyInfo(dateKey: string): DailyInfo {
  const seed = dailySeed(dateKey);
  const scene = HIDDEN_SCENES[seed % HIDDEN_SCENES.length] as SceneId;
  const itemIds = shuffle(sceneItems(scene), seed ^ 0x5bd1e995).slice(0, DAILY_TARGETS).map((d) => d.id);
  return { dateKey, seed, scene, itemIds, timeLimit: DAILY_SECONDS, scoreMult: DAILY_SCORE_MULT };
}

// ---------------------------------------------------------------------------- 状态机

export interface HiddenTarget {
  id: string;
  name: string;
  nameEn: string;
  found: boolean;
}

export interface HiddenResult {
  mode: HiddenMode;
  scene: SceneId;
  dateKey: string | null;
  score: number;
  stars: number;
  found: number;
  total: number;
  misses: number;
  maxCombo: number;
  hintsUsed: number;
  elapsed: number;
  timeLeft: number;
  won: boolean;
  reason: HiddenEndReason;
  remaining: string[];
}

export interface HiddenState {
  mode: HiddenMode;
  scene: SceneId;
  dateKey: string | null;
  seed: number;
  scoreMult: number;
  targets: HiddenTarget[];
  foundOrder: string[];
  score: number;
  combo: number;
  maxCombo: number;
  misses: number;
  hintsLeft: number;
  hintsUsed: number;
  hintCooldown: number;
  hintShow: number;
  hintTargetId: string | null;
  timeLimit: number;
  timeLeft: number;
  elapsed: number;
  lastFindAt: number;
  finished: boolean;
  result: HiddenResult | null;
}

export interface CreateHiddenOptions {
  seed?: number;
  dateKey?: string;
}

export function createHidden(mode: HiddenMode, scene: SceneId, opts: CreateHiddenOptions = {}): HiddenState {
  let useScene: SceneId = scene;
  let itemIds: string[];
  let seed: number;
  let dateKey: string | null = null;
  let timeLimit: number;
  let scoreMult: number;
  if (mode === 'daily') {
    const dk = opts.dateKey ?? '1970-01-01';
    const info = dailyInfo(dk);
    useScene = info.scene;
    itemIds = info.itemIds;
    seed = info.seed;
    dateKey = dk;
    timeLimit = info.timeLimit;
    scoreMult = info.scoreMult;
  } else {
    const def = MODE_DEFS[mode];
    seed = (opts.seed ?? (fnv1a(`${mode}:${scene}`) >>> 0)) >>> 0;
    itemIds = shuffle(sceneItems(useScene), seed).slice(0, def.targetCount).map((d) => d.id);
    timeLimit = def.seconds;
    scoreMult = def.scoreMult;
  }
  const targets: HiddenTarget[] = itemIds.map((id) => {
    const def = ITEM_BY_ID.get(id);
    return { id, name: def?.name ?? id, nameEn: def?.nameEn ?? id, found: false };
  });
  return {
    mode,
    scene: useScene,
    dateKey,
    seed,
    scoreMult,
    targets,
    foundOrder: [],
    score: 0,
    combo: 0,
    maxCombo: 0,
    misses: 0,
    hintsLeft: HINTS_MAX,
    hintsUsed: 0,
    hintCooldown: 0,
    hintShow: 0,
    hintTargetId: null,
    timeLimit,
    timeLeft: timeLimit,
    elapsed: 0,
    lastFindAt: 0,
    finished: false,
    result: null,
  };
}

export function remainingTargets(state: HiddenState): HiddenTarget[] {
  return state.targets.filter((t) => !t.found);
}

export function foundCount(state: HiddenState): number {
  return state.targets.reduce((n, t) => n + (t.found ? 1 : 0), 0);
}

export function perfectRun(state: HiddenState): boolean {
  return state.misses === 0 && state.hintsUsed === 0 && state.targets.every((t) => t.found);
}

export interface FindOutcome {
  ok: boolean;
  hit: 'found' | 'duplicate' | 'wrong' | 'inactive';
  id?: string;
  points?: number;
  speed?: number;
  streak?: number;
  finished?: boolean;
}

/** 射线命中某件物品：若在清单且未找到 → 得分；已找到 → duplicate（不扣分）；不在清单 → wrong（扣分扣时）。 */
export function findItem(state: HiddenState, itemId: string | null | undefined): FindOutcome {
  if (state.finished) return { ok: false, hit: 'inactive' };
  if (!itemId) return tapMiss(state, undefined);
  const target = state.targets.find((t) => t.id === itemId);
  if (!target) return tapMiss(state, itemId);
  if (target.found) return { ok: false, hit: 'duplicate', id: itemId };
  const comboBefore = state.combo;
  state.combo = comboBefore + 1;
  if (state.combo > state.maxCombo) state.maxCombo = state.combo;
  const since = state.elapsed - state.lastFindAt;
  const speed = Math.max(0, Math.min(SPEED_MAX, Math.round(SPEED_WINDOW - since)));
  const streak = STREAK_STEP * Math.min(comboBefore, STREAK_CAP);
  const points = Math.round((FIND_BASE + speed + streak) * state.scoreMult);
  state.score += points;
  target.found = true;
  state.foundOrder.push(itemId);
  state.lastFindAt = state.elapsed;
  if (state.hintTargetId === itemId) {
    state.hintTargetId = null;
    state.hintShow = 0;
  }
  let finished = false;
  if (state.targets.every((t) => t.found)) {
    finishHidden(state, 'complete');
    finished = true;
  }
  return { ok: true, hit: 'found', id: itemId, points, speed, streak, finished };
}

/** 误点（非清单物体 / 背景 / 空指针）：扣分、断连击；限时与每日模式额外扣时（归零即超时结算）。 */
export function tapMiss(state: HiddenState, itemId?: string): FindOutcome {
  if (state.finished) return { ok: false, hit: 'inactive' };
  state.misses += 1;
  state.combo = 0;
  state.score = Math.max(0, state.score - WRONG_PENALTY_SCORE);
  let finished = false;
  if (state.timeLimit > 0) {
    state.timeLeft = Math.max(0, state.timeLeft - WRONG_PENALTY_TIME);
    if (state.timeLeft <= 0) {
      finishHidden(state, 'timeout');
      finished = true;
    }
  }
  return { ok: true, hit: 'wrong', id: itemId, points: -WRONG_PENALTY_SCORE, finished };
}

export interface HintOutcome {
  ok: boolean;
  targetId?: string;
  hintsLeft?: number;
  cooldown?: number;
  reason?: 'finished' | 'empty' | 'cooldown' | 'no-target';
}

/** 使用提示：高亮一件未找到的目标 3 秒，冷却 12 秒，扣 30 分并断连击；每局 3 次。 */
export function useHint(state: HiddenState): HintOutcome {
  if (state.finished) return { ok: false, reason: 'finished' };
  if (state.hintsLeft <= 0) return { ok: false, reason: 'empty' };
  if (state.hintCooldown > 0) return { ok: false, reason: 'cooldown', cooldown: state.hintCooldown };
  const next = state.targets.find((t) => !t.found);
  if (!next) return { ok: false, reason: 'no-target' };
  state.hintsLeft -= 1;
  state.hintsUsed += 1;
  state.hintTargetId = next.id;
  state.hintShow = HINT_SHOW;
  state.hintCooldown = HINT_COOLDOWN;
  state.score = Math.max(0, state.score - HINT_PENALTY);
  state.combo = 0;
  return { ok: true, targetId: next.id, hintsLeft: state.hintsLeft, cooldown: HINT_COOLDOWN };
}

export interface StepOutcome {
  timeUp: boolean;
  hintExpired: boolean;
}

/** 推进时钟：限时 / 每日扣倒计时（归零即超时结算），提示展示与冷却同步衰减。 */
export function stepHidden(state: HiddenState, dt: number): StepOutcome {
  const out: StepOutcome = { timeUp: false, hintExpired: false };
  if (state.finished || !(dt > 0)) return out;
  state.elapsed += dt;
  if (state.timeLimit > 0) {
    state.timeLeft = Math.max(0, state.timeLeft - dt);
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      finishHidden(state, 'timeout');
      out.timeUp = true;
    }
  }
  if (state.hintShow > 0) {
    state.hintShow = Math.max(0, state.hintShow - dt);
    if (state.hintShow === 0) {
      state.hintTargetId = null;
      out.hintExpired = true;
    }
  }
  if (state.hintCooldown > 0) state.hintCooldown = Math.max(0, state.hintCooldown - dt);
  return out;
}

export function finishHidden(state: HiddenState, reason: HiddenEndReason = 'quit'): HiddenResult {
  if (state.result) return state.result;
  const remaining = state.targets.filter((t) => !t.found).map((t) => t.id);
  const found = state.targets.length - remaining.length;
  const stars = reason === 'quit' ? 0 : starsForScore(state.mode, state.score);
  const result: HiddenResult = {
    mode: state.mode,
    scene: state.scene,
    dateKey: state.dateKey,
    score: state.score,
    stars,
    found,
    total: state.targets.length,
    misses: state.misses,
    maxCombo: state.maxCombo,
    hintsUsed: state.hintsUsed,
    elapsed: Math.round(state.elapsed * 10) / 10,
    timeLeft: state.timeLeft,
    won: reason === 'complete',
    reason,
    remaining,
  };
  state.finished = true;
  state.result = result;
  return result;
}

/** 完美自动通关（每件间隔 1 秒找齐，零误点零提示）：测试 / 调试 / 基线用。 */
export function simulateHidden(mode: HiddenMode, scene: SceneId, opts: CreateHiddenOptions = {}): HiddenResult {
  const state = createHidden(mode, scene, opts);
  let guard = 0;
  while (!state.finished && guard < 64) {
    guard += 1;
    const next = state.targets.find((t) => !t.found);
    if (!next) break;
    stepHidden(state, 1);
    if (state.finished) break;
    findItem(state, next.id);
  }
  if (!state.finished) finishHidden(state, state.targets.every((t) => t.found) ? 'complete' : 'timeout');
  return state.result as HiddenResult;
}