// kernel-room-decor 分享码：紧凑二进制 + base64url（前缀 "RM1-"）。
// 布局（小端）：
//   [0]      0xE1
//   [1]      flags：bits0-1 wallpaper(0..2) · bits2-3 flooring(0..2) · bit4 time(0=day,1=night) · bits5-6 mode(0=free,1=task,2=daily)
//   [2]      taskIdx：0 无 · 1..ROOM_TASKS.length = ROOM_TASKS[idx-1] · 255 = daily
//   [3..4]   dayNum uint16 LE（仅 daily；自 2024-01-01 起天数）
//   [5]      itemCount 0..MAX_ITEMS
//   [6..]    每件 5 字节：[itemIdx] [x] [z] [rot] [color]
//   [last]   CRC8（前序所有字节求和 + 0x5A 取低 8 位）
// 最大 6 + 40×5 + 1 = 207 字节 → 280 个字符（含前缀），远小于 16KB 存档上限。

import { ROOM_ITEM_INDEX, ROOM_ITEMS } from './catalog.js';
import { placeItem } from './state.js';
import { ROOM_TASKS, dayKeyFromNumber, dayNumber, isValidDayKey, roomTask } from './tasks.js';
import { FLOORINGS, MAX_ITEMS, ROOM_MODES, SAVE_MAX_BYTES, WALLPAPERS, type RoomMode, type RoomState, type TimeOfDay } from './types.js';

export const SHARE_PREFIX = 'RM1-';
const MAGIC = 0xe1;
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++]!;
    const b1 = i < bytes.length ? bytes[i++]! : -1;
    const b2 = i < bytes.length ? bytes[i++]! : -1;
    out += B64[b0 >> 2];
    out += B64[((b0 & 3) << 4) | (b1 < 0 ? 0 : b1 >> 4)];
    if (b1 >= 0) out += B64[((b1 & 15) << 2) | (b2 < 0 ? 0 : b2 >> 6)];
    if (b2 >= 0) out += B64[b2 & 63];
  }
  return out;
}

function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of text) {
    const v = B64.indexOf(ch);
    if (v < 0) return null;
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(out);
}

function crc8(bytes: ArrayLike<number>, end: number): number {
  let sum = 0x5a;
  for (let i = 0; i < end; i += 1) sum = (sum + (bytes[i] ?? 0)) & 0xff;
  return sum;
}

function modeCode(mode: RoomMode): number {
  return Math.max(0, ROOM_MODES.indexOf(mode));
}

export function encodeShareBytes(state: RoomState): Uint8Array {
  const items = state.items.slice(0, MAX_ITEMS);
  const bytes = new Uint8Array(6 + items.length * 5 + 1);
  const mc = modeCode(state.mode);
  bytes[0] = MAGIC;
  bytes[1] = (state.wallpaper & 3) | ((state.flooring & 3) << 2) | ((state.time === 'night' ? 1 : 0) << 4) | ((mc & 3) << 5);
  let taskIdx = 0;
  let dayNum = 0;
  if (state.mode === 'task') {
    const t = state.taskId ? roomTask(state.taskId) : null;
    taskIdx = t ? t.index + 1 : 1;
  } else if (state.mode === 'daily') {
    taskIdx = 255;
    dayNum = dayNumber(state.dayKey ?? '2026-01-01');
  }
  bytes[2] = taskIdx & 0xff;
  bytes[3] = dayNum & 0xff;
  bytes[4] = (dayNum >> 8) & 0xff;
  bytes[5] = items.length;
  let o = 6;
  for (const p of items) {
    bytes[o++] = ROOM_ITEM_INDEX[p.itemId] ?? 0;
    bytes[o++] = p.x & 0xff;
    bytes[o++] = p.z & 0xff;
    bytes[o++] = p.rot & 3;
    bytes[o++] = p.color & 3;
  }
  bytes[o] = crc8(bytes, o);
  return bytes;
}

export function encodeShareCode(state: RoomState): string {
  return SHARE_PREFIX + toBase64Url(encodeShareBytes(state));
}

/** 解析分享码：任何校验失败（前缀 / CRC / 版本 / 任务 / 越界 / 重叠 / 未知物品）都返回 null。 */
export function parseShareCode(input: string): RoomState | null {
  if (typeof input !== 'string') return null;
  let text = input.trim();
  if (text.startsWith(SHARE_PREFIX)) text = text.slice(SHARE_PREFIX.length);
  if (text.length === 0 || text.length > 512) return null;
  const bytes = fromBase64Url(text);
  if (!bytes || bytes.length < 8) return null;
  if (bytes[0] !== MAGIC) return null;
  const end = bytes.length - 1;
  if (crc8(bytes, end) !== bytes[end]) return null;

  const flags = bytes[1]!;
  const wallpaper = flags & 3;
  const flooring = (flags >> 2) & 3;
  const time: TimeOfDay = (flags >> 4) & 1 ? 'night' : 'day';
  const mc = (flags >> 5) & 3;
  if (mc > 2) return null;
  const mode = ROOM_MODES[mc]!;
  if (wallpaper >= WALLPAPERS.length || flooring >= FLOORINGS.length) return null;
  const taskIdx = bytes[2]!;
  const dayNum = bytes[3]! | (bytes[4]! << 8);
  const count = bytes[5]!;
  if (count > MAX_ITEMS) return null;
  if (bytes.length !== 6 + count * 5 + 1) return null;

  // 先构造空房间壳（模式 / 任务 / 日期）
  let state: RoomState;
  const base = {
    wallpaper,
    flooring,
    time,
    items: [] as RoomState['items'],
    selectedUid: null,
    nextUid: 1,
    revision: 0,
    undoStack: [],
    redoStack: [],
  };
  if (mode === 'free') {
    if (taskIdx !== 0) return null;
    state = { ...base, mode: 'free', taskId: null, dayKey: null };
  } else if (mode === 'task') {
    if (taskIdx < 1 || taskIdx > ROOM_TASKS.length) return null;
    const task = ROOM_TASKS[taskIdx - 1]!;
    state = { ...base, mode: 'task', taskId: task.id, dayKey: null };
  } else {
    if (taskIdx !== 255) return null;
    const key = dayKeyFromNumber(dayNum);
    if (!isValidDayKey(key)) return null;
    state = { ...base, mode: 'daily', taskId: `daily-${key}`, dayKey: key };
  }

  let o = 6;
  for (let i = 0; i < count; i += 1) {
    const itemIdx = bytes[o++]!;
    const x = bytes[o++]!;
    const z = bytes[o++]!;
    const rot = bytes[o++]! & 3;
    const color = bytes[o++]! & 3;
    const def = ROOM_ITEMS[itemIdx];
    if (!def) return null;
    if (def.slot === 'wall' && rot !== 0) return null;
    if (color >= def.palette.length) return null;
    const res = placeItem(state, def.id, x, z, rot, color, false);
    if (!res.ok) return null;
  }
  if (bytes.length > SAVE_MAX_BYTES) return null;
  state.selectedUid = null;
  state.undoStack = [];
  state.redoStack = [];
  return state;
}