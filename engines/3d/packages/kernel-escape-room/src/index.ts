// 旗舰 11 · 密室开门 内核（状态机 + 可解性求解器 + 提示 + 限时链 + 每日谜题）。
// 纯逻辑、确定性、零依赖；浏览器 app 与 Node 单测共用。所有状态变更都可从事件流复现。

import { LEVELS, LEVEL_IDS, getLevel, requireLevel, levelsForTheme } from './levels.js';
import {
  applySolveEffect,
  conditionMet,
  emptySolveState,
  solveLevel,
  solveLevelById,
  solveState,
  solutionEscapes,
  validateLevel,
  type SolveState,
} from './solver.js';
import type {
  Condition,
  Effect,
  EndReason,
  EscapeEvent,
  EscapeMode,
  EscapePhase,
  EscapeResult,
  HintStatus,
  HotspotDef,
  LevelDef,
  LevelValidation,
  SolveAction,
  StartEscapeOptions,
  ThemeId,
} from './types.js';

export * from './types.js';
export { LEVELS, LEVEL_IDS, getLevel, requireLevel, levelsForTheme } from './levels.js';
export {
  emptySolveState,
  solveLevel,
  solveLevelById,
  solveState,
  solutionEscapes,
  validateLevel,
  conditionMet,
} from './solver.js';
export type { SolveState } from './solver.js';

export const DAILY_LIMIT_SECONDS = 180;
export const DEFAULT_TIMED_SECONDS = 90;
export const DEFAULT_BONUS_SECONDS = 20;
export const DEFAULT_HINT_DELAY_SECONDS = 30;
export const THEMES: readonly ThemeId[] = ['study', 'lab', 'cabin'];

export interface EscapeState {
  phase: EscapePhase;
  mode: EscapeMode;
  levelId: string;
  theme: ThemeId;
  /** timed 模式依次逃出的房间队列（12 间打乱后循环） */
  queue: string[];
  queueIndex: number;
  /** 整局累计时间（story/daily 等于本关用时；timed 为整轮用时） */
  elapsedMs: number;
  /** 当前房间用时 */
  roomElapsedMs: number;
  /** >=0 表示倒计时（timed / daily），-1 表示正计时（story） */
  timeLeftMs: number;
  initialTimedMs: number;
  bonusTimeMs: number;
  hintDelayMs: number;
  /** 距离上次有效进度 / 上次提示的停滞时间 */
  sinceProgressMs: number;
  score: number;
  hintsUsed: number;
  roomHintsUsed: number;
  wrongCodes: number;
  roomWrongCodes: number;
  roomsCleared: number;
  inventory: string[];
  examined: string[];
  collected: string[];
  used: string[];
  /** 当前房间已按对的机关 id 进度 */
  solvedSwitches: string[];
  switchSolved: boolean;
  dialSolved: boolean;
  cluesSeen: string[];
  flags: string[];
  seed: number;
  rng: number;
  dateKey: string;
  result: EscapeResult | null;
  events: EscapeEvent[];
}

export function createEscapeState(): EscapeState {
  return {
    phase: 'menu',
    mode: 'story',
    levelId: LEVELS[0]!.id,
    theme: 'study',
    queue: [LEVELS[0]!.id],
    queueIndex: 0,
    elapsedMs: 0,
    roomElapsedMs: 0,
    timeLeftMs: -1,
    initialTimedMs: 0,
    bonusTimeMs: 0,
    hintDelayMs: DEFAULT_HINT_DELAY_SECONDS * 1000,
    sinceProgressMs: 0,
    score: 0,
    hintsUsed: 0,
    roomHintsUsed: 0,
    wrongCodes: 0,
    roomWrongCodes: 0,
    roomsCleared: 0,
    inventory: [],
    examined: [],
    collected: [],
    used: [],
    solvedSwitches: [],
    switchSolved: false,
    dialSolved: false,
    cluesSeen: [],
    flags: [],
    seed: 1,
    rng: 1,
    dateKey: '',
    result: null,
    events: [],
  };
}

// ---------------------------------------------------------------------------
// 随机 / 日期
// ---------------------------------------------------------------------------
function mulberry32(a: number): () => number {
  let t = a >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function nextRandom(st: EscapeState): number {
  const rnd = mulberry32(st.rng);
  const v = rnd();
  st.rng = Math.floor(rnd() * 0xffffffff) >>> 0;
  return v;
}

function shuffledLevelIds(seed: number, avoidFirst?: string): string[] {
  const rnd = mulberry32(seed);
  const arr = [...LEVEL_IDS];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  if (avoidFirst && arr.length > 1 && arr[0] === avoidFirst) {
    const j = 1 + Math.floor(rnd() * (arr.length - 1));
    [arr[0], arr[j]] = [arr[j]!, arr[0]!];
  }
  return arr;
}

/** FNV-1a 32 位哈希：每日谜题按日期键稳定选关。 */
export function dailyLevelId(dateKey: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < dateKey.length; i += 1) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return LEVEL_IDS[h % LEVEL_IDS.length]!;
}

/** 本地日期键 YYYY-MM-DD（东八区等本地时区由运行环境决定；调用方也可显式传入）。 */
export function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// ---------------------------------------------------------------------------
// 事件 / 效果
// ---------------------------------------------------------------------------
export function drainEscapeEvents(st: EscapeState): EscapeEvent[] {
  const out = st.events;
  st.events = [];
  return out;
}

function emit(st: EscapeState, ev: EscapeEvent): void {
  st.events.push(ev);
}

function uniquePush(arr: string[], v: string): void {
  if (!arr.includes(v)) arr.push(v);
}

function removeOne(arr: string[], v: string): void {
  const idx = arr.indexOf(v);
  if (idx >= 0) arr.splice(idx, 1);
}

function applyLiveEffect(st: EscapeState, eff: Effect | undefined): void {
  if (!eff) return;
  if (eff.consume) removeOne(st.inventory, eff.consume);
  if (eff.flags) for (const f of eff.flags) uniquePush(st.flags, f);
  if (eff.clue) uniquePush(st.cluesSeen, eff.clue);
  if (eff.item) uniquePush(st.inventory, eff.item);
}

function activeLevel(st: EscapeState): LevelDef {
  return requireLevel(st.levelId);
}

function findHotspot(level: LevelDef, id: string): HotspotDef | undefined {
  return level.hotspots.find((h) => h.id === id);
}

function condOk(st: EscapeState, cond: Condition | undefined): boolean {
  return conditionMet(cond, new Set(st.flags), new Set(st.inventory));
}

function loadRoom(st: EscapeState, levelId: string): void {
  const lvl = requireLevel(levelId);
  st.levelId = lvl.id;
  st.theme = lvl.theme;
  st.roomElapsedMs = 0;
  st.sinceProgressMs = 0;
  st.inventory = [];
  st.examined = [];
  st.collected = [];
  st.used = [];
  st.solvedSwitches = [];
  st.switchSolved = false;
  st.dialSolved = false;
  st.cluesSeen = [];
  st.flags = [];
  st.roomHintsUsed = 0;
  st.roomWrongCodes = 0;
  emit(st, { type: 'room-start', levelId: lvl.id, theme: lvl.theme });
}

// ---------------------------------------------------------------------------
// 开局
// ---------------------------------------------------------------------------
export function startEscape(st: EscapeState, opts: StartEscapeOptions): EscapeState {
  const mode = opts.mode;
  if (mode !== 'story' && mode !== 'timed' && mode !== 'daily') throw new RangeError(`unknown escape mode: ${String(mode)}`);
  const dateKey = opts.dateKey ?? st.dateKey ?? '';
  const seed = Math.max(1, Math.floor(opts.seed ?? 1));
  const timedSeconds = Math.max(10, Math.min(600, Math.floor(opts.timedSeconds ?? DEFAULT_TIMED_SECONDS)));
  const bonusSeconds = Math.max(0, Math.min(120, Math.floor(opts.bonusSeconds ?? DEFAULT_BONUS_SECONDS)));
  const hintDelaySeconds = opts.hintDelaySeconds === undefined ? DEFAULT_HINT_DELAY_SECONDS : Math.max(0, Math.min(600, opts.hintDelaySeconds));

  st.phase = 'playing';
  st.mode = mode;
  st.elapsedMs = 0;
  st.roomElapsedMs = 0;
  st.hintDelayMs = Math.round(hintDelaySeconds * 1000);
  st.sinceProgressMs = 0;
  st.score = 0;
  st.hintsUsed = 0;
  st.roomHintsUsed = 0;
  st.wrongCodes = 0;
  st.roomWrongCodes = 0;
  st.roomsCleared = 0;
  st.inventory = [];
  st.examined = [];
  st.collected = [];
  st.used = [];
  st.solvedSwitches = [];
  st.switchSolved = false;
  st.dialSolved = false;
  st.cluesSeen = [];
  st.flags = [];
  st.seed = seed;
  st.rng = seed >>> 0;
  st.dateKey = dateKey;
  st.result = null;
  st.events = [];

  if (mode === 'timed') {
    st.queue = shuffledLevelIds(seed);
    st.queueIndex = 0;
    st.timeLeftMs = timedSeconds * 1000;
    st.initialTimedMs = timedSeconds * 1000;
    st.bonusTimeMs = bonusSeconds * 1000;
    st.levelId = st.queue[0]!;
  } else if (mode === 'daily') {
    const levelId = opts.levelId && getLevel(opts.levelId) ? opts.levelId : dailyLevelId(dateKey || '1970-01-01');
    st.queue = [levelId];
    st.queueIndex = 0;
    st.timeLeftMs = DAILY_LIMIT_SECONDS * 1000;
    st.initialTimedMs = DAILY_LIMIT_SECONDS * 1000;
    st.bonusTimeMs = 0;
    st.levelId = levelId;
  } else {
    const levelId = opts.levelId && getLevel(opts.levelId) ? opts.levelId : LEVELS[0]!.id;
    st.queue = [levelId];
    st.queueIndex = 0;
    st.timeLeftMs = -1;
    st.initialTimedMs = 0;
    st.bonusTimeMs = 0;
    st.levelId = levelId;
  }
  loadRoom(st, st.levelId);
  return st;
}

export function toMenu(st: EscapeState): void {
  st.phase = 'menu';
  st.result = null;
  st.events = [];
}

// ---------------------------------------------------------------------------
// 星级 / 计分
// ---------------------------------------------------------------------------
export function escapeStars(level: LevelDef, elapsedMs: number, hintsUsed: number, wrongCodes: number): number {
  const sec = elapsedMs / 1000;
  if (sec <= level.targetSeconds[0] && hintsUsed === 0 && wrongCodes === 0) return 3;
  if (sec <= level.targetSeconds[1] && hintsUsed <= 1) return 2;
  return 1;
}

export function storyScore(elapsedMs: number, hintsUsed: number, wrongCodes: number): number {
  return Math.max(100, 1000 - Math.floor(elapsedMs / 1000) * 4 - hintsUsed * 80 - wrongCodes * 40);
}

function buildResult(st: EscapeState, escaped: boolean, reason: EndReason, stars: number): EscapeResult {
  return {
    mode: st.mode,
    levelId: st.levelId,
    theme: st.theme,
    escaped,
    reason,
    elapsedMs: st.elapsedMs,
    roomsCleared: st.roomsCleared,
    score: st.score,
    stars,
    hintsUsed: st.hintsUsed,
    wrongCodes: st.wrongCodes,
    dateKey: st.dateKey,
  };
}

function finishRun(st: EscapeState, reason: 'time' | 'quit'): void {
  if (st.phase !== 'playing') return;
  const result = buildResult(st, false, reason, 0);
  st.phase = 'failed';
  st.result = result;
  emit(st, { type: 'failed', result, reason });
}

/** 调试 / 主动退出：结束当前对局（timed 提前结算、story 放弃）。 */
export function finishEscape(st: EscapeState, reason: 'time' | 'quit' = 'quit'): EscapeResult | null {
  if (st.phase !== 'playing') return st.result;
  finishRun(st, reason);
  return st.result;
}

function clearRoom(st: EscapeState): boolean {
  const lvl = activeLevel(st);
  const stars = escapeStars(lvl, st.roomElapsedMs, st.roomHintsUsed, st.roomWrongCodes);
  if (st.mode !== 'timed') {
    st.score = storyScore(st.elapsedMs, st.hintsUsed, st.wrongCodes);
    st.roomsCleared = 1;
    const result = buildResult(st, true, 'escaped', stars);
    st.phase = 'escaped';
    st.result = result;
    emit(st, {
      type: 'room-cleared', levelId: lvl.id, nextLevelId: null,
      scoreGain: st.score, stars, elapsedMs: st.roomElapsedMs,
    });
    emit(st, { type: 'escaped', result });
    return true;
  }
  const timeBonusPts = Math.floor(Math.max(0, st.timeLeftMs) / 1000) * 2;
  const cleanBonus = st.roomHintsUsed === 0 && st.roomWrongCodes === 0 ? 100 : 0;
  const scoreGain = 200 + timeBonusPts + cleanBonus;
  st.score += scoreGain;
  st.roomsCleared += 1;
  const capMs = st.initialTimedMs + st.bonusTimeMs * 2;
  st.timeLeftMs = Math.min(capMs, Math.max(0, st.timeLeftMs) + st.bonusTimeMs);
  st.queueIndex += 1;
  if (st.queueIndex >= st.queue.length) {
    const more = shuffledLevelIds(st.rng || (st.seed + st.roomsCleared * 7919), lvl.id);
    st.queue.push(...more);
  }
  const nextId = st.queue[st.queueIndex]!;
  emit(st, {
    type: 'room-cleared', levelId: lvl.id, nextLevelId: nextId,
    scoreGain, stars, elapsedMs: st.roomElapsedMs,
  });
  loadRoom(st, nextId);
  return true;
}

// ---------------------------------------------------------------------------
// 交互
// ---------------------------------------------------------------------------
function blocked(st: EscapeState, hotspotId: string, reason: 'requires' | 'done' | 'unknown' | 'not-in-level' | 'idle'): false {
  emit(st, { type: 'blocked', hotspotId, reason });
  return false;
}

/** 点击 / 使用某个热点。返回是否产生了有效推进（开门成功也算 true）。 */
export function interact(st: EscapeState, hotspotId: string): boolean {
  if (st.phase !== 'playing') return blocked(st, hotspotId, 'idle');
  const lvl = activeLevel(st);
  const h = findHotspot(lvl, hotspotId);
  if (!h) return blocked(st, hotspotId, 'not-in-level');
  const ok = condOk(st, h.requires);

  if (h.kind === 'switch') {
    if (st.switchSolved) return blocked(st, hotspotId, 'done');
    if (!ok) return blocked(st, hotspotId, 'requires');
    const target = lvl.switchOrder[st.solvedSwitches.length];
    st.sinceProgressMs = 0;
    if (hotspotId !== target) {
      st.solvedSwitches = [];
      emit(st, { type: 'switch-wrong', hotspotId });
      return false;
    }
    st.solvedSwitches.push(hotspotId);
    emit(st, { type: 'switch', hotspotId, progress: st.solvedSwitches.length, total: lvl.switchOrder.length });
    if (st.solvedSwitches.length === lvl.switchOrder.length) {
      st.switchSolved = true;
      applyLiveEffect(st, lvl.switchReward);
      emit(st, { type: 'switch-solved', flags: [...(lvl.switchReward.flags ?? [])] });
    }
    return true;
  }

  if (h.kind === 'dial') {
    if (h.id !== lvl.dialId) return blocked(st, hotspotId, 'unknown');
    if (st.dialSolved) return blocked(st, hotspotId, 'done');
    if (!ok) return blocked(st, hotspotId, 'requires');
    emit(st, { type: 'dial-open', hotspotId });
    return true;
  }

  if (h.kind === 'door') {
    if (!ok) {
      emit(st, { type: 'door-locked', hotspotId });
      return false;
    }
    st.sinceProgressMs = 0;
    return clearRoom(st);
  }

  if (h.kind === 'clue') {
    if (!ok) return blocked(st, hotspotId, 'requires');
    const clue = h.grants?.clue ?? hotspotId;
    if (!st.examined.includes(hotspotId)) {
      st.examined.push(hotspotId);
      applyLiveEffect(st, h.grants);
      st.sinceProgressMs = 0;
    }
    emit(st, { type: 'clue', hotspotId, clue });
    return true;
  }

  if (h.kind === 'pickup') {
    if (st.collected.includes(hotspotId)) return blocked(st, hotspotId, 'done');
    if (!ok) return blocked(st, hotspotId, 'requires');
    st.collected.push(hotspotId);
    applyLiveEffect(st, h.grants);
    st.sinceProgressMs = 0;
    emit(st, { type: 'item-picked', hotspotId, item: h.grants?.item ?? '' });
    return true;
  }

  // use
  if (st.used.includes(hotspotId)) return blocked(st, hotspotId, 'done');
  if (!ok) return blocked(st, hotspotId, 'requires');
  st.used.push(hotspotId);
  const usedItem = h.grants?.consume ?? h.requires?.items?.[0] ?? '';
  applyLiveEffect(st, h.grants);
  st.sinceProgressMs = 0;
  emit(st, { type: 'item-used', hotspotId, item: usedItem });
  return true;
}

/** 提交密码盘的三位数字。 */
export function submitCode(st: EscapeState, code: string): boolean {
  if (st.phase !== 'playing') return false;
  const lvl = activeLevel(st);
  const dial = findHotspot(lvl, lvl.dialId);
  if (!dial) return false;
  if (st.dialSolved) return blocked(st, dial.id, 'done');
  if (!condOk(st, dial.requires)) return blocked(st, dial.id, 'requires');
  const clean = String(code).trim();
  if (clean === lvl.code) {
    st.dialSolved = true;
    applyLiveEffect(st, dial.grants);
    st.sinceProgressMs = 0;
    emit(st, { type: 'code-ok', hotspotId: dial.id });
    return true;
  }
  st.wrongCodes += 1;
  st.roomWrongCodes += 1;
  emit(st, { type: 'code-wrong', hotspotId: dial.id });
  return false;
}

// ---------------------------------------------------------------------------
// 时间推进 / 提示
// ---------------------------------------------------------------------------
export function stepEscape(st: EscapeState, dtMs: number): void {
  if (st.phase !== 'playing') return;
  const dt = Math.max(0, Math.min(dtMs, 3_600_000));
  st.elapsedMs += dt;
  st.roomElapsedMs += dt;
  st.sinceProgressMs += dt;
  if (st.timeLeftMs >= 0) {
    st.timeLeftMs -= dt;
    if (st.timeLeftMs <= 0) {
      st.timeLeftMs = 0;
      finishRun(st, 'time');
    }
  }
}

export function liveSolveState(st: EscapeState): SolveState {
  return {
    flags: [...st.flags],
    items: [...st.inventory],
    examined: [...st.examined],
    collected: [...st.collected],
    used: [...st.used],
    switchProgress: [...st.solvedSwitches],
    switchSolved: st.switchSolved,
    dialSolved: st.dialSolved,
  };
}

/** 从当前状态求最短剩余动作序列（自动托管 / 提示用）。 */
export function remainingSolution(st: EscapeState): SolveAction[] | null {
  return solveState(activeLevel(st), liveSolveState(st));
}

export function hintStatus(st: EscapeState): HintStatus {
  if (st.phase !== 'playing') return { available: false, waitMs: 0, hotspotId: null, dial: false };
  if (st.sinceProgressMs < st.hintDelayMs) {
    return { available: false, waitMs: Math.max(0, Math.ceil(st.hintDelayMs - st.sinceProgressMs)), hotspotId: null, dial: false };
  }
  const sol = remainingSolution(st);
  const first = sol?.[0];
  if (!first) return { available: true, waitMs: 0, hotspotId: null, dial: false };
  return { available: true, waitMs: 0, hotspotId: first.hotspotId, dial: first.type === 'dial' };
}

/** 请求一条提示；未到冷却时间返回 null。提示会记入 hintsUsed 并影响评分。 */
export function requestHint(st: EscapeState): HintStatus | null {
  const hs = hintStatus(st);
  if (!hs.available || !hs.hotspotId) return null;
  st.hintsUsed += 1;
  st.roomHintsUsed += 1;
  st.sinceProgressMs = 0;
  emit(st, { type: 'hint', hotspotId: hs.hotspotId, dial: hs.dial });
  return { available: true, waitMs: 0, hotspotId: hs.hotspotId, dial: hs.dial };
}

// ---------------------------------------------------------------------------
// 视图辅助
// ---------------------------------------------------------------------------
export function hotspotDone(st: EscapeState, hotspotId: string): boolean {
  const lvl = activeLevel(st);
  const h = findHotspot(lvl, hotspotId);
  if (!h) return false;
  if (h.kind === 'clue') return st.examined.includes(hotspotId);
  if (h.kind === 'pickup') return st.collected.includes(hotspotId);
  if (h.kind === 'use') return st.used.includes(hotspotId);
  if (h.kind === 'switch') return st.switchSolved;
  if (h.kind === 'dial') return st.dialSolved;
  return st.phase === 'escaped';
}

export function hotspotReady(st: EscapeState, hotspotId: string): boolean {
  const lvl = activeLevel(st);
  const h = findHotspot(lvl, hotspotId);
  if (!h) return false;
  if (hotspotDone(st, hotspotId)) return false;
  if (h.kind === 'switch' && st.switchSolved) return false;
  if (h.kind === 'door') return condOk(st, h.requires);
  return condOk(st, h.requires);
}

export function levelInPlay(st: EscapeState, hotspotId: string): boolean {
  return !!findHotspot(activeLevel(st), hotspotId);
}

/** 全部关卡静态校验 + BFS 可解性。 */
export function validateAllLevels(): { ok: boolean; problems: string[]; levels: Record<string, LevelValidation> } {
  const problems: string[] = [];
  const levels: Record<string, LevelValidation> = {};
  for (const lvl of LEVELS) {
    const v = validateLevel(lvl);
    levels[lvl.id] = v;
    if (!v.ok) problems.push(...v.problems);
  }
  if (LEVELS.length !== 12) problems.push(`expected 12 levels, got ${LEVELS.length}`);
  const seen = new Set<string>();
  for (const lvl of LEVELS) {
    if (seen.has(lvl.id)) problems.push(`duplicate level id: ${lvl.id}`);
    seen.add(lvl.id);
  }
  for (const theme of THEMES) {
    const n = LEVELS.filter((l) => l.theme === theme).length;
    if (n !== 4) problems.push(`theme ${theme} expected 4 chapters, got ${n}`);
  }
  return { ok: problems.length === 0, problems, levels };
}

/** 便于调试：自动给出当前状态下一步动作并执行（含密码提交）。返回动作或 null。 */
export function autoStep(st: EscapeState): SolveAction | null {
  if (st.phase !== 'playing') return null;
  const sol = remainingSolution(st);
  const act = sol?.[0];
  if (!act) return null;
  if (act.type === 'dial') submitCode(st, act.code ?? '');
  else interact(st, act.hotspotId);
  return act;
}