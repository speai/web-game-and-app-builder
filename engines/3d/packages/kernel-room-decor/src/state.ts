// kernel-room-decor 状态机：槽位摆放 / 旋转 / 换色 / 删除 / 撤销重做 / 模式切换 / 起始样板间。
// 全部操作确定性纯数据变更（不读时钟、不随机），调用方持有 RoomState 引用。

import { ROOM_ITEM_MAP, roomItem } from './catalog.js';
import { ROOM_TASKS, dailyTaskFor, roomTask } from './tasks.js';
import {
  FLOORINGS,
  GRID_D,
  GRID_W,
  MAX_ITEMS,
  MAX_UNDO,
  SAVE_VERSION,
  WALL_COLS,
  WALL_TIERS,
  WALLPAPERS,
  type ItemDef,
  type LayoutSnapshot,
  type PlacedItem,
  type RoomMode,
  type RoomState,
  type RoomTask,
  type TimeOfDay,
} from './types.js';

export type PlaceFail = 'unknown' | 'bounds' | 'blocked' | 'limit' | 'notfound' | 'wall-rot' | 'not-floor';

export interface PlaceResult {
  ok: boolean;
  uid?: number;
  reason?: PlaceFail;
  x?: number;
  z?: number;
  w?: number;
  d?: number;
}

export interface PlaceCheck {
  ok: boolean;
  reason?: PlaceFail;
  x: number;
  z: number;
  rot: 0 | 1 | 2 | 3;
  w: number;
  d: number;
}

function normRot(rot: number): 0 | 1 | 2 | 3 {
  return (((Math.round(rot) % 4) + 4) % 4) as 0 | 1 | 2 | 3;
}

/** 物品在给定旋转下的占地宽深（墙面物品不旋转）。 */
export function footprintOf(def: ItemDef, rot: number): { w: number; d: number } {
  if (def.slot !== 'wall' && normRot(rot) % 2 === 1) return { w: def.d, d: def.w };
  return { w: def.w, d: def.d };
}

function overlaps(
  a: { slot: ItemDef['slot']; x: number; z: number; w: number; d: number },
  b: { slot: ItemDef['slot']; x: number; z: number; w: number; d: number },
): boolean {
  if (a.slot !== b.slot) return false;
  if (a.slot === 'wall') {
    if (a.z !== b.z) return false;
    return a.x < b.x + b.w && b.x < a.x + a.w;
  }
  return a.x < b.x + b.w && b.x < a.x + a.w && a.z < b.z + b.d && b.z < a.z + a.d;
}

/** 检查某件物品能否放在 (x,z,rot)：越界 / 冲突 / 数量上限。 */
export function canPlace(
  state: RoomState,
  itemId: string,
  x: number,
  z: number,
  rot = 0,
  ignoreUid: number | null = null,
): PlaceCheck {
  const def = roomItem(itemId);
  if (!def) return { ok: false, reason: 'unknown', x, z, rot: 0, w: 0, d: 0 };
  const rr = def.slot === 'wall' ? 0 : normRot(rot);
  const { w, d } = footprintOf(def, rr);
  const px = Math.round(x);
  const pz = def.slot === 'wall' ? (def.tier ?? 0) : Math.round(z);
  const base: PlaceCheck = { ok: false, x: px, z: pz, rot: rr, w, d };

  if (def.slot === 'wall') {
    if (px < 0 || px + w > WALL_COLS || pz < 0 || pz >= WALL_TIERS) return { ...base, reason: 'bounds' };
  } else if (px < 0 || pz < 0 || px + w > GRID_W || pz + d > GRID_D) {
    return { ...base, reason: 'bounds' };
  }

  if (ignoreUid === null && state.items.length >= MAX_ITEMS) return { ...base, reason: 'limit' };
  const cur = { slot: def.slot, x: px, z: pz, w, d };
  for (const p of state.items) {
    if (p.uid === ignoreUid) continue;
    const q = ROOM_ITEM_MAP[p.itemId];
    if (!q || q.slot !== def.slot) continue;
    const f = footprintOf(q, p.rot);
    if (overlaps(cur, { slot: q.slot, x: p.x, z: p.z, w: f.w, d: f.d })) return { ...base, reason: 'blocked' };
  }
  return { ...base, ok: true };
}

function snapshot(state: RoomState): LayoutSnapshot {
  return {
    wallpaper: state.wallpaper,
    flooring: state.flooring,
    time: state.time,
    items: state.items.map((p) => ({ ...p })),
  };
}

function pushHistory(state: RoomState): void {
  state.undoStack.push(snapshot(state));
  if (state.undoStack.length > MAX_UNDO) state.undoStack.splice(0, state.undoStack.length - MAX_UNDO);
  state.redoStack = [];
}

function restore(state: RoomState, snap: LayoutSnapshot): void {
  state.wallpaper = snap.wallpaper;
  state.flooring = snap.flooring;
  state.time = snap.time;
  state.items = snap.items.map((p) => ({ ...p }));
  if (state.selectedUid !== null && !state.items.some((p) => p.uid === state.selectedUid)) state.selectedUid = null;
  state.revision += 1;
}

export function createRoomState(mode: RoomMode = 'free', taskId: string | null = null, dayKey: string | null = null): RoomState {
  const task = mode === 'task' && taskId ? roomTask(taskId) : mode === 'daily' && dayKey ? dailyTaskFor(dayKey) : null;
  return {
    mode,
    taskId: mode === 'task' ? (task ? task.id : (ROOM_TASKS[0]?.id ?? null)) : mode === 'daily' ? (task ? task.id : null) : null,
    dayKey: mode === 'daily' ? (dayKey ?? null) : null,
    wallpaper: task ? task.wallpaper : 0,
    flooring: task ? task.flooring : 0,
    time: task ? task.time : 'day',
    items: [],
    selectedUid: null,
    nextUid: 1,
    revision: 0,
    undoStack: [],
    redoStack: [],
  };
}

export function currentTask(state: RoomState): RoomTask | null {
  if (state.mode === 'task' && state.taskId) return roomTask(state.taskId);
  if (state.mode === 'daily' && state.dayKey) return dailyTaskFor(state.dayKey);
  return null;
}

/** 自由装修起始样板间（首次进入时展示的 10 件示例布置，可在自由模式里随意改）。 */
export function starterRoom(): RoomState {
  const state = createRoomState('free');
  const layout: Array<[string, number, number, number, number]> = [
    ['rug-round', 2, 1, 0, 0],
    ['sofa-cozy', 2, 0, 0, 0],
    ['coffee-table', 3, 1, 0, 0],
    ['armchair', 4, 2, 3, 1],
    ['floor-lamp', 0, 0, 0, 0],
    ['monstera', 5, 0, 0, 0],
    ['painting-a', 2, 0, 0, 0],
    ['painting-c', 3, 0, 0, 0],
    ['wall-shelf', 4, 1, 0, 0],
    ['string-lights', 0, 1, 0, 0],
  ];
  for (const [id, x, z, rot, color] of layout) {
    const res = placeItem(state, id, x, z, rot, color, false);
    if (!res.ok) throw new Error(`starter layout invalid: ${id} (${x},${z}) ${res.reason}`);
  }
  state.selectedUid = null;
  state.undoStack = [];
  state.redoStack = [];
  return state;
}

export function placeItem(
  state: RoomState,
  itemId: string,
  x: number,
  z: number,
  rot = 0,
  color = 0,
  recordUndo = true,
): PlaceResult {
  const def = roomItem(itemId);
  if (!def) return { ok: false, reason: 'unknown' };
  if (def.slot === 'wall' && normRot(rot) !== 0) return { ok: false, reason: 'wall-rot' };
  const chk = canPlace(state, itemId, x, z, rot);
  if (!chk.ok) return { ok: false, reason: chk.reason };
  if (recordUndo) pushHistory(state);
  const uid = state.nextUid++;
  const item: PlacedItem = {
    uid,
    itemId,
    x: chk.x,
    z: chk.z,
    rot: chk.rot,
    color: Math.max(0, Math.min(def.palette.length - 1, Math.round(color))),
  };
  state.items.push(item);
  state.selectedUid = uid;
  state.revision += 1;
  return { ok: true, uid, x: chk.x, z: chk.z, w: chk.w, d: chk.d };
}

export function findItem(state: RoomState, uid: number): PlacedItem | null {
  return state.items.find((p) => p.uid === uid) ?? null;
}

export function moveItem(state: RoomState, uid: number, x: number, z: number, rot?: number): PlaceResult {
  const p = findItem(state, uid);
  if (!p) return { ok: false, reason: 'notfound' };
  const def = roomItem(p.itemId)!;
  const ifWall = def.slot === 'wall' ? 0 : (rot ?? p.rot);
  const chk = canPlace(state, p.itemId, x, z, ifWall, uid);
  if (!chk.ok) return { ok: false, reason: chk.reason };
  if (chk.x === p.x && chk.z === p.z && chk.rot === p.rot) return { ok: true, uid, x: p.x, z: p.z, w: chk.w, d: chk.d };
  pushHistory(state);
  p.x = chk.x;
  p.z = chk.z;
  p.rot = chk.rot;
  state.revision += 1;
  return { ok: true, uid, x: chk.x, z: chk.z, w: chk.w, d: chk.d };
}

export function rotateItem(state: RoomState, uid: number): PlaceResult {
  const p = findItem(state, uid);
  if (!p) return { ok: false, reason: 'notfound' };
  const def = roomItem(p.itemId)!;
  if (def.slot === 'wall') return { ok: false, reason: 'wall-rot' };
  return moveItem(state, uid, p.x, p.z, (p.rot + 1) % 4);
}

export function setItemColor(state: RoomState, uid: number, color: number): boolean {
  const p = findItem(state, uid);
  if (!p) return false;
  const def = roomItem(p.itemId)!;
  const c = Math.max(0, Math.min(def.palette.length - 1, Math.round(color)));
  if (p.color === c) return true;
  pushHistory(state);
  p.color = c;
  state.revision += 1;
  return true;
}

export function removeItem(state: RoomState, uid: number): boolean {
  const idx = state.items.findIndex((p) => p.uid === uid);
  if (idx < 0) return false;
  pushHistory(state);
  state.items.splice(idx, 1);
  if (state.selectedUid === uid) state.selectedUid = null;
  state.revision += 1;
  return true;
}

export function clearItems(state: RoomState): void {
  if (state.items.length === 0) return;
  pushHistory(state);
  state.items = [];
  state.selectedUid = null;
  state.revision += 1;
}

/** 清空整间房（含壁纸 / 地板 / 时段）回到当前模式的初始状态（任务模式保留任务与建议壁纸）。 */
export function resetRoom(state: RoomState): void {
  pushHistory(state);
  const base = createRoomState(state.mode, state.mode === 'task' ? state.taskId : null, state.dayKey);
  state.wallpaper = base.wallpaper;
  state.flooring = base.flooring;
  state.time = base.time;
  state.items = [];
  state.selectedUid = null;
  state.revision += 1;
}

export function selectItem(state: RoomState, uid: number | null): void {
  if (uid !== null && !state.items.some((p) => p.uid === uid)) return;
  state.selectedUid = uid;
}

export function setWallpaper(state: RoomState, index: number, recordUndo = true): boolean {
  const v = Math.max(0, Math.min(WALLPAPERS.length - 1, Math.round(index)));
  if (v === state.wallpaper) return false;
  if (recordUndo) pushHistory(state);
  state.wallpaper = v;
  state.revision += 1;
  return true;
}

export function setFlooring(state: RoomState, index: number, recordUndo = true): boolean {
  const v = Math.max(0, Math.min(FLOORINGS.length - 1, Math.round(index)));
  if (v === state.flooring) return false;
  if (recordUndo) pushHistory(state);
  state.flooring = v;
  state.revision += 1;
  return true;
}

export function setTime(state: RoomState, time: TimeOfDay, recordUndo = true): boolean {
  if (time !== 'day' && time !== 'night') return false;
  if (time === state.time) return false;
  if (recordUndo) pushHistory(state);
  state.time = time;
  state.revision += 1;
  return true;
}

export function toggleTime(state: RoomState): TimeOfDay {
  const next: TimeOfDay = state.time === 'day' ? 'night' : 'day';
  setTime(state, next);
  return next;
}

/** 进入主题任务：清空布置，套用任务建议的壁纸 / 地板 / 时段，预算从 0 开始。 */
export function startTask(state: RoomState, taskId: string): RoomTask | null {
  const task = roomTask(taskId);
  if (!task) return null;
  state.mode = 'task';
  state.taskId = task.id;
  state.dayKey = null;
  state.wallpaper = task.wallpaper;
  state.flooring = task.flooring;
  state.time = task.time;
  state.items = [];
  state.selectedUid = null;
  state.undoStack = [];
  state.redoStack = [];
  state.revision += 1;
  return task;
}

/** 进入每日挑战：按日期键确定任务（同一天同题）。 */
export function startDaily(state: RoomState, dayKey: string): RoomTask {
  const task = dailyTaskFor(dayKey);
  state.mode = 'daily';
  state.taskId = task.id;
  state.dayKey = dayKey;
  state.wallpaper = task.wallpaper;
  state.flooring = task.flooring;
  state.time = task.time;
  state.items = [];
  state.selectedUid = null;
  state.undoStack = [];
  state.redoStack = [];
  state.revision += 1;
  return task;
}

/** 回到自由装修；keepLayout=true 保留当前房间布置。 */
export function startFree(state: RoomState, keepLayout = true): void {
  if (!keepLayout) {
    const base = createRoomState('free');
    state.wallpaper = base.wallpaper;
    state.flooring = base.flooring;
    state.time = base.time;
    state.items = [];
    state.selectedUid = null;
    state.undoStack = [];
    state.redoStack = [];
  }
  state.mode = 'free';
  state.taskId = null;
  state.dayKey = null;
  state.revision += 1;
}

export function undo(state: RoomState): boolean {
  const snap = state.undoStack.pop();
  if (!snap) return false;
  state.redoStack.push(snapshot(state));
  if (state.redoStack.length > MAX_UNDO) state.redoStack.splice(0, state.redoStack.length - MAX_UNDO);
  restore(state, snap);
  return true;
}

export function redo(state: RoomState): boolean {
  const snap = state.redoStack.pop();
  if (!snap) return false;
  state.undoStack.push(snapshot(state));
  if (state.undoStack.length > MAX_UNDO) state.undoStack.splice(0, state.undoStack.length - MAX_UNDO);
  restore(state, snap);
  return true;
}

export function totalBudgetSpent(state: RoomState): number {
  let sum = 0;
  for (const p of state.items) sum += roomItem(p.itemId)?.budget ?? 0;
  return sum;
}

/** 存档序列化（JSON，≤16KB）：仅保存布局与模式，不含撤销栈与选区。 */
export function serializeSave(state: RoomState): string {
  const payload = {
    v: SAVE_VERSION,
    mode: state.mode,
    taskId: state.mode === 'task' ? state.taskId : null,
    dayKey: state.mode === 'daily' ? state.dayKey : null,
    wallpaper: state.wallpaper,
    flooring: state.flooring,
    time: state.time,
    nextUid: state.nextUid,
    items: state.items.map((p) => [p.itemId, p.x, p.z, p.rot, p.color]),
  };
  return JSON.stringify(payload);
}

interface SavePayload {
  v?: number;
  mode?: string;
  taskId?: string | null;
  dayKey?: string | null;
  wallpaper?: number;
  flooring?: number;
  time?: string;
  nextUid?: number;
  items?: unknown[];
}

/** 从 JSON 存档恢复；任何一项校验不通过（未知物品 / 越界 / 重叠 / 超限）都返回 null，不产生半成品。 */
export function deserializeSave(text: string): RoomState | null {
  if (typeof text !== 'string' || text.length === 0 || text.length > 16384) return null;
  let raw: SavePayload;
  try {
    raw = JSON.parse(text) as SavePayload;
  } catch {
    return null;
  }
  if (!raw || raw.v !== SAVE_VERSION) return null;
  const mode: RoomMode = raw.mode === 'task' || raw.mode === 'daily' ? raw.mode : 'free';
  let state: RoomState;
  if (mode === 'task') {
    if (typeof raw.taskId !== 'string' || !roomTask(raw.taskId)) return null;
    state = createRoomState('task', raw.taskId);
  } else if (mode === 'daily') {
    if (typeof raw.dayKey !== 'string') return null;
    state = createRoomState('daily', null, raw.dayKey);
    state.taskId = dailyTaskFor(raw.dayKey).id;
  } else {
    state = createRoomState('free');
  }
  state.wallpaper = Math.max(0, Math.min(WALLPAPERS.length - 1, Math.round(Number(raw.wallpaper) || 0)));
  state.flooring = Math.max(0, Math.min(FLOORINGS.length - 1, Math.round(Number(raw.flooring) || 0)));
  state.time = raw.time === 'night' ? 'night' : 'day';
  if (!Array.isArray(raw.items)) return null;
  for (const it of raw.items) {
    if (!Array.isArray(it) || it.length < 5) return null;
    const [id, x, z, rot, color] = it as [unknown, unknown, unknown, unknown, unknown];
    if (typeof id !== 'string') return null;
    const res = placeItem(state, id, Number(x), Number(z), Number(rot), Number(color), false);
    if (!res.ok) return null;
  }
  state.nextUid = Math.max(state.nextUid, Math.round(Number(raw.nextUid) || 0));
  state.selectedUid = null;
  state.undoStack = [];
  state.redoStack = [];
  return state;
}