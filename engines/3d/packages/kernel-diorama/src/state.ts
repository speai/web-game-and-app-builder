// kernel-diorama 状态机：创建沙盘 / 摆放 / 收起 / 旋转 / 撤销重做 / 天气 / 时间 / 每日主题。
// 全部同步纯函数式变更（返回 boolean 表示是否发生变更），不读全局时钟。

import {
  DIORAMA_DAILY_SIZE,
  DIORAMA_DEFAULT_SEED,
  DIORAMA_ITEMS,
  DIORAMA_MAX_UNDO,
  DIORAMA_SIZES,
  DIORAMA_WEATHERS,
  itemDef,
  maxItemsFor,
  type DioramaMode,
  type DioramaSnapshot,
  type DioramaState,
  type PlaceCheck,
  type PlacedItem,
  type Weather,
} from './types.js';
import { dailyKeyFor, generateDailyTheme, generateTerrain } from './terrain.js';
import { themeGoalStatus } from './score.js';

/** 自动昼夜循环速度：现实 1 秒 = 0.25 游戏小时（一整天 96 秒） */
export const DIORAMA_HOURS_PER_SEC = 0.25;

export interface CreateDioramaOptions {
  mode?: DioramaMode;
  /** 7 / 9 / 11；每日主题固定 9 */
  size?: number;
  seed?: number;
  /** 每日主题的日期键（YYYY-MM-DD）；不传时用 now 推导 */
  dayKey?: string;
  /** 仅用于推导本地日期键（dailyKeyFor） */
  now?: Date;
  /** 初始天气（默认 clear） */
  weather?: Weather;
  /** 初始时刻 0..24（默认 9.5 = 上午） */
  timeOfDay?: number;
}

function cloneItems(items: readonly PlacedItem[]): PlacedItem[] {
  return items.map((it) => ({ ...it }));
}

function normalizeSize(size: number | undefined): number {
  if (size === undefined) return DIORAMA_DAILY_SIZE;
  if (!DIORAMA_SIZES.includes(size)) throw new RangeError(`diorama size must be one of ${DIORAMA_SIZES.join('/')}, got ${size}`);
  return size;
}

function normalizeWeather(w: Weather | undefined): Weather {
  return w && DIORAMA_WEATHERS.includes(w) ? w : 'clear';
}

function normalizeTime(t: number | undefined): number {
  if (t === undefined || !Number.isFinite(t)) return 9.5;
  return ((t % 24) + 24) % 24;
}

/** 新建沙盘 */
export function createDiorama(opts: CreateDioramaOptions = {}): DioramaState {
  const mode: DioramaMode = opts.mode ?? 'free';
  let size: number;
  let seed: number;
  let theme = null as DioramaState['theme'];
  let dayKey: string | null = null;
  if (mode === 'daily') {
    dayKey = opts.dayKey ?? (opts.now ? dailyKeyFor(opts.now) : null);
    if (!dayKey) throw new Error('daily mode requires dayKey or now');
    theme = generateDailyTheme(dayKey);
    size = DIORAMA_DAILY_SIZE;
    seed = theme.seed;
  } else {
    size = normalizeSize(opts.size);
    seed = (opts.seed ?? DIORAMA_DEFAULT_SEED) >>> 0;
  }
  return {
    mode,
    size,
    seed,
    terrain: generateTerrain(size, seed),
    items: [],
    nextId: 1,
    weather: normalizeWeather(opts.weather),
    timeOfDay: normalizeTime(opts.timeOfDay),
    autoCycle: mode === 'daily',
    dayKey,
    theme,
    events: [],
    undoStack: [],
    redoStack: [],
    themeCompleteAnnounced: false,
  };
}

function takeSnapshot(state: DioramaState): DioramaSnapshot {
  return { items: cloneItems(state.items), weather: state.weather, timeOfDay: state.timeOfDay };
}

function pushUndo(state: DioramaState): void {
  state.undoStack.push(takeSnapshot(state));
  if (state.undoStack.length > DIORAMA_MAX_UNDO) state.undoStack.splice(0, state.undoStack.length - DIORAMA_MAX_UNDO);
  state.redoStack.length = 0;
}

function restore(state: DioramaState, snap: DioramaSnapshot): void {
  state.items = cloneItems(snap.items);
  // nextId 必须始终大于现存最大 id，否则撤销/重做后新摆放会撞 id
  state.nextId = state.items.reduce((m, it) => Math.max(m, it.id), 0) + 1;
  state.weather = snap.weather;
  state.timeOfDay = snap.timeOfDay;
}

export function canUndo(state: Pick<DioramaState, 'undoStack'>): boolean {
  return state.undoStack.length > 0;
}

export function canRedo(state: Pick<DioramaState, 'redoStack'>): boolean {
  return state.redoStack.length > 0;
}

/** 地形允许性 + 边界 + 占用 + 上限 */
export function canPlace(state: DioramaState, itemId: string, x: number, y: number): PlaceCheck {
  const def = itemDef(itemId);
  if (!def) return { ok: false, reason: 'unknown-item' };
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= state.size || y >= state.size) {
    return { ok: false, reason: 'out-of-bounds' };
  }
  const t = state.terrain[y * state.size + x];
  if (!t || !def.terrain.includes(t)) return { ok: false, reason: 'terrain' };
  if (state.items.some((it) => it.x === x && it.y === y)) return { ok: false, reason: 'occupied' };
  if (state.items.length >= maxItemsFor(state.size)) return { ok: false, reason: 'limit' };
  return { ok: true };
}

/** 该格当前摆放的物品（没有则 null） */
export function selectItemAt(state: Pick<DioramaState, 'items'>, x: number, y: number): PlacedItem | null {
  return state.items.find((it) => it.x === x && it.y === y) ?? null;
}

function isThemeDone(state: DioramaState): boolean {
  const st = themeGoalStatus(state);
  return st.length > 0 && st.every((g) => g.met);
}

/** 摆放一件物品（成功返回 true 并写入事件；失败不改状态） */
export function placeItem(state: DioramaState, itemId: string, x: number, y: number, rot = 0): boolean {
  if (!canPlace(state, itemId, x, y).ok) return false;
  const wasDone = state.themeCompleteAnnounced;
  pushUndo(state);
  const id = state.nextId;
  state.nextId += 1;
  const r = ((Math.trunc(rot) % 4) + 4) % 4;
  state.items.push({ id, item: itemId, x, y, rot: r });
  state.events.push({ type: 'place', item: itemId, x, y, rot: r, id });
  if (state.theme && !wasDone && isThemeDone(state)) {
    state.themeCompleteAnnounced = true;
    state.events.push({ type: 'themeComplete', themeId: state.theme.id });
  }
  return true;
}

/** 收起（移除）一件物品 */
export function removeItem(state: DioramaState, id: number): boolean {
  const idx = state.items.findIndex((it) => it.id === id);
  if (idx < 0) return false;
  const it = state.items[idx]!;
  pushUndo(state);
  state.items.splice(idx, 1);
  state.events.push({ type: 'remove', item: it.item, x: it.x, y: it.y, id: it.id });
  return true;
}

/** 旋转一件物品 90°（0→1→2→3→0） */
export function rotateItem(state: DioramaState, id: number): boolean {
  const it = state.items.find((o) => o.id === id);
  if (!it) return false;
  pushUndo(state);
  it.rot = (it.rot + 1) % 4;
  state.events.push({ type: 'rotate', item: it.item, x: it.x, y: it.y, id: it.id, rot: it.rot });
  return true;
}

export function undoDiorama(state: DioramaState): boolean {
  const snap = state.undoStack.pop();
  if (!snap) return false;
  state.redoStack.push(takeSnapshot(state));
  if (state.redoStack.length > DIORAMA_MAX_UNDO) state.redoStack.splice(0, state.redoStack.length - DIORAMA_MAX_UNDO);
  restore(state, snap);
  state.events.push({ type: 'undo' });
  return true;
}

export function redoDiorama(state: DioramaState): boolean {
  const snap = state.redoStack.pop();
  if (!snap) return false;
  state.undoStack.push(takeSnapshot(state));
  restore(state, snap);
  state.events.push({ type: 'redo' });
  return true;
}

/** 切换天气（record=true 时进入撤销栈） */
export function setWeather(state: DioramaState, weather: Weather, record = true): boolean {
  if (!DIORAMA_WEATHERS.includes(weather) || state.weather === weather) return false;
  if (record) pushUndo(state);
  state.weather = weather;
  state.events.push({ type: 'weather', weather });
  return true;
}

/** 设置时刻 0..24（自动折返；record=true 时进入撤销栈） */
export function setTimeOfDay(state: DioramaState, timeOfDay: number, record = true): boolean {
  if (!Number.isFinite(timeOfDay)) return false;
  const t = ((timeOfDay % 24) + 24) % 24;
  if (Math.abs(t - state.timeOfDay) < 0.001) return false;
  if (record) pushUndo(state);
  state.timeOfDay = t;
  state.events.push({ type: 'time', timeOfDay: t });
  return true;
}

export function setAutoCycle(state: DioramaState, on: boolean): void {
  state.autoCycle = !!on;
}

/** 推进昼夜循环（仅 autoCycle 时生效；不记撤销、不发事件，UI 轮询 timeOfDay） */
export function tickDiorama(state: DioramaState, dtMs: number): number {
  if (!state.autoCycle || !Number.isFinite(dtMs) || dtMs <= 0) return 0;
  const dh = Math.min(dtMs, 1000) / 1000 * DIORAMA_HOURS_PER_SEC;
  state.timeOfDay = (state.timeOfDay + dh) % 24;
  return dh;
}

/** 清空小岛（保留地形与模式；可撤销） */
export function resetIsland(state: DioramaState): boolean {
  if (state.items.length === 0) return false;
  pushUndo(state);
  state.items = [];
  state.nextId = 1;
  state.themeCompleteAnnounced = false;
  state.events.push({ type: 'reset' });
  return true;
}

/** 取回事件队列并清空 */
export function drainDioramaEvents(state: DioramaState): DioramaState['events'] {
  const out = state.events.slice();
  state.events.length = 0;
  return out;
}

/** 物品目录里某品类的数量（UI 用） */
export function itemCount(cat: string): number {
  return DIORAMA_ITEMS.filter((d) => d.cat === cat).length;
}

/** 用一份外部快照状态覆盖当前沙盘（读档 / 导入分享码；不改 terrain/seed/mode） */
export function applyLoadedSnapshot(
  state: DioramaState,
  snap: Pick<DioramaState, 'items' | 'weather' | 'timeOfDay' | 'autoCycle'>,
): void {
  state.items = cloneItems(snap.items);
  state.nextId = state.items.reduce((m, it) => Math.max(m, it.id), 0) + 1;
  state.weather = normalizeWeather(snap.weather);
  state.timeOfDay = normalizeTime(snap.timeOfDay);
  state.autoCycle = !!snap.autoCycle;
  state.undoStack.length = 0;
  state.redoStack.length = 0;
  state.themeCompleteAnnounced = state.theme ? isThemeDone(state) : false;
  state.events.push({ type: 'import' });
}