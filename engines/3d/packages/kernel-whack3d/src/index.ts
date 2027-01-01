// whack3d 内核（地鼠三洞 · Whack 3D）：确定性限时点击玩法。
// 纯状态机：不依赖 DOM / 时钟 / 随机数 / 存储 / 网络；只做整数与线性运算（无三角函数），
// 同一 seed + 同一串输入 ⇒ 永远得到同一份状态（每日挑战、回放、单测全部依赖这一点）。

export const WHACK_KERNEL_VERSION = '0.12.0';

export type WhackMode = 'classic' | 'survival' | 'daily';
export type WhackTheme = 0 | 1 | 2;
export type WhackHoleKind = 'none' | 'mole' | 'golden' | 'bomb' | 'freeze' | 'double' | 'hammer';
export type WhackEndReason = 'time' | 'lives' | null;

/** 3×3 九洞；数组下标即洞号（0 左上 → 8 右下）。 */
export const WHACK_HOLES = 9;
export const WHACK_GRID = 3;
/** 洞位间距（世界单位）；场景按此把 9 个洞摆成 3×3。 */
export const WHACK_HOLE_SPACING = 2.35;
/** 9 个洞的中心坐标（X 向右、Z 向下，与屏幕映射一致）。 */
export const WHACK_HOLE_LAYOUT: readonly { x: number; z: number }[] = Object.freeze(
  Array.from({ length: WHACK_HOLES }, (_, i) => ({
    x: ((i % WHACK_GRID) - 1) * WHACK_HOLE_SPACING,
    z: (Math.floor(i / WHACK_GRID) - 1) * WHACK_HOLE_SPACING,
  })),
);

/** 6 个原创 Q 版角色；每个场景（主题）固定占 2 个。 */
export const WHACK_CHAR_COUNT = 6;
export const WHACK_CHARS_PER_THEME = 2;

export const CLASSIC_MS = 60_000;
export const DAILY_MS = 45_000;
export const SURVIVAL_LIVES = 3;
export const WHACK_START_DELAY_MS = 650;
export const WHACK_HIT_ANIM_MS = 520;
export const WHACK_FREEZE_MS = 4_500;
export const WHACK_DOUBLE_MS = 8_000;
export const WHACK_HAMMER_MS = 7_000;
export const WHACK_THEME_SPAN_MS = 20_000;
export const WHACK_MAX_COMBO_BONUS = 15;

/** 三星阈值：[1 星, 2 星, 3 星]。 */
export const WHACK_STAR_THRESHOLDS: Readonly<Record<WhackMode, readonly [number, number, number]>> = Object.freeze({
  classic: [350, 750, 1300] as const,
  survival: [320, 800, 1500] as const,
  daily: [300, 700, 1250] as const,
});

export interface WhackHole {
  /** 当前冒出的东西；'none' 为空洞。 */
  kind: WhackHoleKind;
  /** 0..5；非角色时为 -1。 */
  char: number;
  /** 已冒出时长。 */
  ageMs: number;
  /** 本次可被击中的总时长。 */
  upMs: number;
  /** 已被击中：命中动画已播放时长；未击中为 -1。 */
  hitMs: number;
  /** 命中记分（仅用于场景飘字 / 探针）。 */
  hitScore: number;
  /** 每次被敲击自增（含空敲），场景据此触发锤子挥击。 */
  strikeSeq: number;
  /** 最近一次被敲时的戳类型：'hit' | 'miss'。 */
  lastStrike: 'none' | 'hit' | 'miss';
}

export interface WhackEvent {
  type:
    | 'start'
    | 'spawn'
    | 'hit'
    | 'golden'
    | 'bomb'
    | 'miss'
    | 'escape'
    | 'item'
    | 'freeze'
    | 'double'
    | 'hammer'
    | 'combo'
    | 'end';
  hole: number;
  kind: WhackHoleKind;
  char: number;
  /** 本次事件带来的分数变化（可为负）。 */
  value: number;
  combo: number;
  x: number;
  z: number;
}

export interface WhackState {
  phase: 'idle' | 'playing' | 'ended';
  mode: WhackMode;
  dateKey: string;
  seed: number;
  rng: number;
  theme: WhackTheme;
  /** 炸弹概率倍率（1 = 标准；0.5 轻松 / 1.6 密集），来自 Studio 玩法参数 */
  hazardScale: number;
  /** 场景轮换间隔（ms，默认 20s） */
  themeSpanMs: number;
  score: number;
  combo: number;
  bestCombo: number;
  lives: number;
  maxLives: number;
  hits: number;
  goldenHits: number;
  bombsHit: number;
  misses: number;
  escaped: number;
  strikes: number;
  timeLimitMs: number;
  timeLeftMs: number;
  elapsedMs: number;
  freezeMs: number;
  doubleMs: number;
  hammerMs: number;
  holes: WhackHole[];
  /** 距离下一次冒头的倒计时。 */
  spawnInMs: number;
  endReason: WhackEndReason;
  /** 事件队列（由 drainWhackEvents 取走）。 */
  events: WhackEvent[];
}

export interface StartOptions {
  mode: WhackMode;
  /** daily 必填：YYYY-MM-DD（设备本地日期）。 */
  dateKey?: string;
  /** 指定 seed（测试 / 回放）；不传时 daily 用 dailySeed(dateKey)，classic/survival 沿用 base state.seed（真实随机种子由 app 层注入）。 */
  seed?: number;
  /** 自定义经典 / 每日时长（ms，15–180 秒；生存模式忽略） */
  durationMs?: number;
  /** 生存模式命数（1–9；缺省 3） */
  lives?: number;
  /** 炸弹概率倍率（0.25–2；缺省 1） */
  hazardScale?: number;
  /** 场景轮换间隔（ms，5–60 秒；缺省 20 秒） */
  themeSpanMs?: number;
}

// ---------------------------------------------------------------------------
// 日期与随机
// ---------------------------------------------------------------------------

/** 本地日期键 YYYY-MM-DD（按传入 Date 的本地时区；Date 由调用方 / app 层创建，内核不读时钟）。 */
export function localDateKey(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 每日挑战种子：dateKey → 确定性 32 位非零整数（FNV-1a）。 */
export function dailySeed(dateKey: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < dateKey.length; i += 1) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) || 1;
}

function nextUnit(state: WhackState): number {
  // 线性同余（数值序列对 2^32 取模）：只做整数乘加，跨平台完全确定
  state.rng = (Math.imul(state.rng, 1664525) + 1013904223) >>> 0;
  return state.rng / 4294967296;
}

function randRange(state: WhackState, lo: number, hi: number): number {
  return lo + (hi - lo) * nextUnit(state);
}

function randInt(state: WhackState, n: number): number {
  return Math.floor(nextUnit(state) * n) % n;
}

// ---------------------------------------------------------------------------
// 模式参数
// ---------------------------------------------------------------------------

export function modeDurationMs(mode: WhackMode): number {
  if (mode === 'classic') return CLASSIC_MS;
  if (mode === 'daily') return DAILY_MS;
  return 0; // survival：不限时
}

/** 星级阈值（按经典 / 每日的时长等比缩放；生存与默认时长返回原阈值）。 */
export function whackStarThresholds(mode: WhackMode, durationMs?: number): readonly [number, number, number] {
  const base = WHACK_STAR_THRESHOLDS[mode];
  const baseMs = modeDurationMs(mode);
  if (baseMs <= 0 || durationMs === undefined || !Number.isFinite(durationMs) || durationMs <= 0) return base;
  const k = durationMs / baseMs;
  if (k === 1) return base;
  return [Math.max(1, Math.round(base[0] * k)), Math.max(1, Math.round(base[1] * k)), Math.max(1, Math.round(base[2] * k))];
}

export function whackStars(mode: WhackMode, score: number, durationMs?: number): number {
  const th = whackStarThresholds(mode, durationMs);
  if (score >= th[2]) return 3;
  if (score >= th[1]) return 2;
  if (score >= th[0]) return 1;
  return 0;
}

/** 场景（主题）随游戏进程轮换：花园 → 厨房 → 工坊。 */
export function themeForElapsed(elapsedMs: number, spanMs: number = WHACK_THEME_SPAN_MS): WhackTheme {
  const span = Number.isFinite(spanMs) && spanMs > 0 ? spanMs : WHACK_THEME_SPAN_MS;
  const idx = Math.floor(Math.max(0, elapsedMs) / span) % 3;
  return idx as WhackTheme;
}

/** 进度 0..1：经典 / 每日按总时长（可传自定义 timeLimitMs），生存按 45 秒爬坡后封顶。 */
export function difficultyAt(mode: WhackMode, elapsedMs: number, timeLimitMs?: number): number {
  const span = mode === 'survival' ? 45_000 : timeLimitMs !== undefined && Number.isFinite(timeLimitMs) && timeLimitMs > 0 ? timeLimitMs : mode === 'classic' ? CLASSIC_MS : DAILY_MS;
  const t = Math.max(0, Math.min(1, elapsedMs / span));
  return t;
}

// ---------------------------------------------------------------------------
// 状态构造 / 开局
// ---------------------------------------------------------------------------

function mkHole(): WhackHole {
  return { kind: 'none', char: -1, ageMs: 0, upMs: 0, hitMs: -1, hitScore: 0, strikeSeq: 0, lastStrike: 'none' };
}

export function createWhackState(seed = 1): WhackState {
  return {
    phase: 'idle',
    mode: 'classic',
    dateKey: '',
    seed: seed >>> 0 || 1,
    rng: seed >>> 0 || 1,
    theme: 0,
    hazardScale: 1,
    themeSpanMs: WHACK_THEME_SPAN_MS,
    score: 0,
    combo: 0,
    bestCombo: 0,
    lives: SURVIVAL_LIVES,
    maxLives: SURVIVAL_LIVES,
    hits: 0,
    goldenHits: 0,
    bombsHit: 0,
    misses: 0,
    escaped: 0,
    strikes: 0,
    timeLimitMs: CLASSIC_MS,
    timeLeftMs: CLASSIC_MS,
    elapsedMs: 0,
    freezeMs: 0,
    doubleMs: 0,
    hammerMs: 0,
    holes: Array.from({ length: WHACK_HOLES }, mkHole),
    spawnInMs: 0,
    endReason: null,
    events: [],
  };
}

export function startWhack(state: WhackState, opts: StartOptions): WhackState {
  const mode = opts.mode;
  const dateKey = opts.dateKey ?? state.dateKey ?? '';
  let seed: number;
  if (typeof opts.seed === 'number') seed = opts.seed >>> 0 || 1;
  else if (mode === 'daily') seed = dailySeed(dateKey);
  else seed = state.seed >>> 0 || 1; // 不读时钟：真实游玩种子由 app 用 Date.now() 注入，内核只认传入值

  const hasDuration = opts.durationMs !== undefined && Number.isFinite(opts.durationMs);
  const limit = mode === 'survival' ? 0 : hasDuration ? Math.max(15_000, Math.min(180_000, Math.round(opts.durationMs as number))) : modeDurationMs(mode);
  const lives = mode === 'survival' && opts.lives !== undefined && Number.isFinite(opts.lives) ? Math.max(1, Math.min(9, Math.round(opts.lives))) : SURVIVAL_LIVES;
  const hazardScale = opts.hazardScale !== undefined && Number.isFinite(opts.hazardScale) ? Math.max(0.25, Math.min(2, opts.hazardScale)) : 1;
  const themeSpanMs = opts.themeSpanMs !== undefined && Number.isFinite(opts.themeSpanMs) ? Math.max(5_000, Math.min(60_000, Math.round(opts.themeSpanMs))) : WHACK_THEME_SPAN_MS;
  state.phase = 'playing';
  state.mode = mode;
  state.dateKey = dateKey;
  state.seed = seed;
  state.rng = seed;
  state.theme = 0;
  state.hazardScale = hazardScale;
  state.themeSpanMs = themeSpanMs;
  state.score = 0;
  state.combo = 0;
  state.bestCombo = 0;
  state.maxLives = lives;
  state.lives = lives;
  state.hits = 0;
  state.goldenHits = 0;
  state.bombsHit = 0;
  state.misses = 0;
  state.escaped = 0;
  state.strikes = 0;
  state.timeLimitMs = limit;
  state.timeLeftMs = limit;
  state.elapsedMs = 0;
  state.freezeMs = 0;
  state.doubleMs = 0;
  state.hammerMs = 0;
  state.holes = Array.from({ length: WHACK_HOLES }, mkHole);
  state.spawnInMs = WHACK_START_DELAY_MS;
  state.endReason = null;
  state.events = [];
  emit(state, 'start', -1, 'none', -1, 0);
  return state;
}

function emit(state: WhackState, type: WhackEvent['type'], hole: number, kind: WhackHoleKind, char: number, value: number): void {
  const pos = hole >= 0 && hole < WHACK_HOLES ? WHACK_HOLE_LAYOUT[hole]! : { x: 0, z: 0 };
  state.events.push({ type, hole, kind, char, value, combo: state.combo, x: pos.x, z: pos.z });
  if (state.events.length > 64) state.events.splice(0, state.events.length - 64);
}

/** 取走并清空事件队列。 */
export function drainWhackEvents(state: WhackState): WhackEvent[] {
  if (state.events.length === 0) return [];
  const out = state.events;
  state.events = [];
  return out;
}

// ---------------------------------------------------------------------------
// 生成节奏
// ---------------------------------------------------------------------------

function spawnIntervalMs(state: WhackState, progress: number): number {
  const base = 880 - 480 * progress; // 880 → 400 ms
  const tight = state.mode === 'daily' ? 0.94 : 1;
  return Math.round(base * tight * randRange(state, 0.82, 1.18));
}

function maxConcurrent(progress: number): number {
  return 1 + Math.floor(progress * 2.2); // 1 → 3
}

function chooseSpawn(state: WhackState, progress: number): { hole: number; kind: WhackHoleKind; char: number; upMs: number } | null {
  const free: number[] = [];
  for (let i = 0; i < WHACK_HOLES; i += 1) {
    const h = state.holes[i]!;
    // 正在冒头 / 命中动画尚未结束的洞不参与
    if (h.kind !== 'none') continue;
    free.push(i);
  }
  const active = state.holes.reduce((n, h) => n + (h.kind !== 'none' ? 1 : 0), 0);
  if (free.length === 0 || active >= maxConcurrent(progress)) return null;
  const hole = free[randInt(state, free.length)]!;

  const r = nextUnit(state);
  const allowSpecial = state.elapsedMs >= 3_000;
  const bombChance = allowSpecial ? Math.min(0.36, (0.07 + 0.17 * progress) * state.hazardScale) : 0;
  const itemChance = allowSpecial ? 0.065 : 0;
  const goldenChance = 0.075;

  let kind: WhackHoleKind = 'mole';
  if (allowSpecial && r < bombChance) kind = 'bomb';
  else if (allowSpecial && r < bombChance + itemChance) {
    const it = randInt(state, 3);
    kind = it === 0 ? 'freeze' : it === 1 ? 'double' : 'hammer';
  } else if (r > 1 - goldenChance) kind = 'golden';

  let char = -1;
  if (kind === 'mole' || kind === 'golden') {
    // 当前场景的两个角色更常出现（80%），其余 4 个各占 5%
    const pair = state.theme * WHACK_CHARS_PER_THEME;
    if (nextUnit(state) < 0.8) char = pair + randInt(state, WHACK_CHARS_PER_THEME);
    else {
      const off = 1 + randInt(state, WHACK_CHARS_PER_THEME);
      char = (pair + off) % WHACK_CHAR_COUNT;
    }
  }

  const upBase = 1620 - 760 * progress; // 1620 → 860 ms
  let upMs = Math.round(upBase * randRange(state, 0.88, 1.12));
  if (kind === 'golden') upMs = Math.round(upMs * 0.62);
  else if (kind === 'bomb') upMs = Math.round(1100 - 200 * progress);
  else if (kind === 'freeze' || kind === 'double' || kind === 'hammer') upMs = 1900;
  return { hole, kind, char, upMs };
}

function trySpawn(state: WhackState, progress: number): void {
  const pick = chooseSpawn(state, progress);
  if (!pick) return;
  const h = state.holes[pick.hole]!;
  h.kind = pick.kind;
  h.char = pick.char;
  h.ageMs = 0;
  h.upMs = pick.upMs;
  h.hitMs = -1;
  h.hitScore = 0;
  h.lastStrike = 'none';
  emit(state, 'spawn', pick.hole, pick.kind, pick.char, 0);
}

// ---------------------------------------------------------------------------
// 敲击结算
// ---------------------------------------------------------------------------

function comboMultiplier(combo: number): number {
  return 1 + Math.min(combo, WHACK_MAX_COMBO_BONUS) * 0.1;
}

function multiplierFor(state: WhackState): number {
  let mul = comboMultiplier(state.combo);
  if (state.doubleMs > 0) mul *= 2;
  if (state.hammerMs > 0) mul *= 1.5;
  return mul;
}

function endWhack(state: WhackState, reason: WhackEndReason): void {
  if (state.phase !== 'playing') return;
  state.phase = 'ended';
  state.endReason = reason;
  state.freezeMs = 0;
  emit(state, 'end', -1, 'none', -1, 0);
}

/**
 * 玩家敲击 0..8 号洞（只认「此刻」洞里的东西，时间基准是内核自己的 elapsedMs）。
 * 返回本次敲击带来的分数变化（空敲为 0）。
 */
export function strikeWhack(state: WhackState, holeIndex: number): number {
  if (state.phase !== 'playing') return 0;
  if (!Number.isInteger(holeIndex) || holeIndex < 0 || holeIndex >= WHACK_HOLES) return 0;
  const h = state.holes[holeIndex]!;
  h.strikeSeq += 1;
  state.strikes += 1;

  // 空敲 / 敲已经打中的目标：断连击，不加不减分
  if (h.kind === 'none' || h.hitMs >= 0) {
    h.lastStrike = 'miss';
    state.misses += 1;
    const had = state.combo;
    state.combo = 0;
    emit(state, 'miss', holeIndex, 'none', -1, 0);
    if (had > 0) emit(state, 'combo', holeIndex, 'none', -1, 0);
    return 0;
  }

  h.lastStrike = 'hit';
  const kind = h.kind;
  let delta = 0;

  if (kind === 'bomb') {
    state.bombsHit += 1;
    if (state.hammerMs > 0) {
      // 重锤生效期间：徒手砸哑炸弹，加 10 分且不断连击
      delta = Math.round(10 * multiplierFor(state));
      state.score += delta;
      state.combo += 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      emit(state, 'bomb', holeIndex, kind, h.char, delta);
      h.hitMs = 0;
      h.hitScore = delta;
      return delta;
    }
    const had = state.combo;
    state.combo = 0;
    emit(state, 'bomb', holeIndex, kind, h.char, 0);
    if (had > 0) emit(state, 'combo', holeIndex, 'none', -1, 0);
    if (state.mode === 'survival') {
      state.lives = Math.max(0, state.lives - 1);
      if (state.lives <= 0) endWhack(state, 'lives');
    } else if (state.mode === 'classic') {
      state.score = Math.max(0, state.score - 20);
      state.timeLeftMs = Math.max(0, state.timeLeftMs - 3_000);
      if (state.timeLeftMs <= 0) endWhack(state, 'time');
    } else {
      state.score = Math.max(0, state.score - 15);
      state.timeLeftMs = Math.max(0, state.timeLeftMs - 2_000);
      if (state.timeLeftMs <= 0) endWhack(state, 'time');
    }
    h.hitMs = 0;
    h.hitScore = 0;
    return 0;
  }

  if (kind === 'freeze' || kind === 'double' || kind === 'hammer') {
    if (kind === 'freeze') {
      state.freezeMs = Math.max(state.freezeMs, WHACK_FREEZE_MS);
      emit(state, 'freeze', holeIndex, kind, h.char, 0);
    } else if (kind === 'double') {
      state.doubleMs = Math.max(state.doubleMs, WHACK_DOUBLE_MS);
      emit(state, 'double', holeIndex, kind, h.char, 0);
    } else {
      state.hammerMs = Math.max(state.hammerMs, WHACK_HAMMER_MS);
      emit(state, 'hammer', holeIndex, kind, h.char, 0);
    }
    delta = 3;
    state.score += delta;
    emit(state, 'item', holeIndex, kind, h.char, delta);
    h.hitMs = 0;
    h.hitScore = delta;
    return delta;
  }

  // 普通角色 / 金角色
  const base = kind === 'golden' ? 30 : 10;
  delta = Math.round(base * multiplierFor(state));
  state.score += delta;
  state.hits += 1;
  if (kind === 'golden') {
    state.goldenHits += 1;
    // 金角色额外奖励 1.5 秒（不限时的生存模式无效果）
    if (state.timeLimitMs > 0) state.timeLeftMs = Math.min(state.timeLimitMs, state.timeLeftMs + 1_500);
  }
  state.combo += 1;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  emit(state, kind === 'golden' ? 'golden' : 'hit', holeIndex, kind, h.char, delta);
  if (state.combo >= 2) emit(state, 'combo', holeIndex, kind, h.char, state.combo);
  h.hitMs = 0;
  h.hitScore = delta;
  return delta;
}

// ---------------------------------------------------------------------------
// 推进
// ---------------------------------------------------------------------------

function stepSlice(state: WhackState, sdt: number): void {
  if (state.phase !== 'playing') return;
  state.elapsedMs += sdt;
  state.theme = themeForElapsed(state.elapsedMs, state.themeSpanMs);

  const frozen = state.freezeMs > 0;
  if (state.freezeMs > 0) state.freezeMs = Math.max(0, state.freezeMs - sdt);
  if (state.doubleMs > 0) state.doubleMs = Math.max(0, state.doubleMs - sdt);
  if (state.hammerMs > 0) state.hammerMs = Math.max(0, state.hammerMs - sdt);

  if (state.timeLimitMs > 0 && !frozen) {
    state.timeLeftMs -= sdt;
    if (state.timeLeftMs <= 0) {
      state.timeLeftMs = 0;
      // 结束前仍要把本 slice 里已命中的动画时间走完
      endWhack(state, 'time');
      return;
    }
  }

  const progress = difficultyAt(state.mode, state.elapsedMs, state.timeLimitMs);

  for (let i = 0; i < WHACK_HOLES; i += 1) {
    const h = state.holes[i]!;
    if (h.kind === 'none') continue;
    if (h.hitMs >= 0) {
      h.hitMs += sdt;
      if (h.hitMs >= WHACK_HIT_ANIM_MS) {
        h.kind = 'none';
        h.char = -1;
        h.hitMs = -1;
        h.ageMs = 0;
        h.upMs = 0;
      }
      continue;
    }
    if (frozen) continue;
    h.ageMs += sdt;
    if (h.ageMs >= h.upMs) {
      // 漏掉
      const kind = h.kind;
      const ch = h.char;
      h.kind = 'none';
      h.char = -1;
      h.ageMs = 0;
      h.upMs = 0;
      if (kind === 'mole' || kind === 'golden') {
        state.escaped += 1;
        const had = state.combo;
        state.combo = 0;
        emit(state, 'escape', i, kind, ch, 0);
        if (had > 0) emit(state, 'combo', i, 'none', -1, 0);
        if (state.mode === 'survival') {
          state.lives = Math.max(0, state.lives - 1);
          if (state.lives <= 0) {
            endWhack(state, 'lives');
            return;
          }
        }
      }
    }
  }

  // 生成器：冻结期间暂停倒计时
  if (!frozen) {
    state.spawnInMs -= sdt;
    if (state.spawnInMs <= 0) {
      // 同一时刻最多补两只（避免一次补满 3 个洞）
      trySpawn(state, progress);
      trySpawn(state, progress);
      state.spawnInMs = spawnIntervalMs(state, progress);
    }
  }
}

/** 推进 dtMs 毫秒（内部按 ≤50ms 切片积分；冻结期间洞里目标与生成器静止，但道具计时继续）。 */
export function stepWhack(state: WhackState, dtMs: number): void {
  if (state.phase !== 'playing') return;
  let remain = Math.max(0, Math.min(2_000, dtMs));
  while (remain > 1e-6 && state.phase === 'playing') {
    const slice = Math.min(50, remain);
    stepSlice(state, slice);
    remain -= slice;
  }
}

/** 立即结束（退出 / 强制结算用）。 */
export function finishWhack(state: WhackState, reason: WhackEndReason = 'time'): void {
  endWhack(state, reason);
}

// ---------------------------------------------------------------------------
// 场景侧读取用的纯函数
// ---------------------------------------------------------------------------

/**
 * 冒头姿态：0=完全缩在地下，>1 表示带过冲的弹起；缩回前 160ms 会平滑回落。
 * 不依赖时间源，只读 hole.ageMs / upMs / hitMs。
 */
export function holePose(hole: WhackHole): { visible: boolean; rise: number; recoil: number } {
  if (hole.kind === 'none') return { visible: false, rise: 0, recoil: 0 };
  if (hole.hitMs >= 0) {
    const t = Math.min(1, hole.hitMs / WHACK_HIT_ANIM_MS);
    return { visible: t < 1, rise: 1 - t * 0.9, recoil: Math.min(1, t * 3) * (1 - t) };
  }
  const age = hole.ageMs;
  const up = Math.max(1, hole.upMs);
  let rise: number;
  if (age < 150) {
    const t = age / 150;
    // easeOutBack 近似：1 + 2.2*(t-1)^3 + 1.2*(t-1)^2
    const u = t - 1;
    rise = 1 + 2.2 * u * u * u + 1.2 * u * u;
  } else if (age > up - 170) {
    const t = Math.max(0, Math.min(1, (up - age) / 170));
    rise = t * t;
  } else {
    rise = 1;
  }
  // 炸弹带轻微抖动（线性三角波，不使用三角函数）
  let recoil = 0;
  if (hole.kind === 'bomb' && rise > 0.5) {
    const cyc = (age % 180) / 180;
    recoil = (cyc < 0.5 ? cyc : 1 - cyc) * 2 * 0.5;
  }
  return { visible: rise > 0.01, rise, recoil };
}

/** 调试 / 探针：当前活动（尚未被击中）的目标洞号。 */
export function activeHoles(state: WhackState): number[] {
  const out: number[] = [];
  for (let i = 0; i < WHACK_HOLES; i += 1) {
    const h = state.holes[i]!;
    if (h.kind !== 'none' && h.hitMs < 0) out.push(i);
  }
  return out;
}