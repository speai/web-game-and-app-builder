// kernel-diorama 存档与分享码：紧凑二进制 + base64url。
// 布局（小端）：
//   [0]      0xD0 | version(1) = 0xD1
//   [1]      flags：bits0-1 sizeIdx(0=7,1=9,2=11) · bits2-4 mode(0=free,1=daily,2=photo) · bits5-6 weather(0..3)
//   [2..5]   seed uint32 LE
//   [6]      timeSlot 0..47（半小时一档，0 = 00:00）
//   [7]      themeIdx + 1（0 = 无主题；1..12 = 每日主题模板）
//   [8]      itemCount 0..48
//   [9..]    每件 3 字节：[itemIdx] [x<<4 | y] [rot]
//   [last]   CRC8（前面所有字节求和 + 0x5A 取低 8 位）
// 最大 9 + 48*3 + 1 = 154 字节 → 206 个 base64url 字符（加前缀 "TI1-" 共 210 字符），远小于 16KB 上限。

import {
  DIORAMA_DAILY_SIZE,
  DIORAMA_ITEM_INDEX,
  DIORAMA_ITEMS,
  DIORAMA_MODES,
  DIORAMA_SAVE_MAX_BYTES,
  DIORAMA_SAVE_VERSION,
  DIORAMA_SIZES,
  DIORAMA_WEATHERS,
  type DioramaMode,
  type DioramaState,
  type Weather,
} from './types.js';
import { createDiorama } from './state.js';
import { generateTerrain, themeByIndex } from './terrain.js';

export const SHARE_PREFIX = 'TI1-';
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++]!;
    const b1 = i < bytes.length ? bytes[i++]! : -1;
    const b2 = i < bytes.length ? bytes[i++]! : -1;
    out += B64[b0 >> 2];
    out += B64[((b0 & 3) << 4) | ((b1 < 0 ? 0 : b1) >> 4)];
    if (b1 >= 0) out += B64[((b1 & 15) << 2) | ((b2 < 0 ? 0 : b2) >> 6)];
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

export type EncodableState = Pick<DioramaState, 'size' | 'mode' | 'seed' | 'weather' | 'timeOfDay' | 'theme' | 'items'>;

export interface SavePayload {
  size: number;
  mode: DioramaMode;
  seed: number;
  weather: Weather;
  timeOfDay: number;
  themeIndex: number | null;
  items: Array<{ item: string; x: number; y: number; rot: number }>;
}

/** 二进制字节数（校验 ≤ 16KB 用） */
export function saveSizeBytes(state: Pick<DioramaState, 'items'>): number {
  return 9 + Math.max(0, Math.min(48, state.items.length)) * 3 + 1;
}

export interface EncodeResult {
  code: string;
  bytes: number;
}

/** 编码为分享码（"TI1-…"）；状态非法时抛错（尺寸 / 物品越界） */
export function encodeShareCodeDetailed(state: EncodableState): EncodeResult {
  const sizeIdx = DIORAMA_SIZES.indexOf(state.size);
  if (sizeIdx < 0) throw new RangeError(`unsupported size ${state.size}`);
  const modeIdx = DIORAMA_MODES.indexOf(state.mode);
  const weatherIdx = Math.max(0, DIORAMA_WEATHERS.indexOf(state.weather));
  const themeIdx = state.mode === 'daily' && state.theme ? ((state.theme.index % 12) + 12) % 12 : -1;
  const slot = ((Math.round(state.timeOfDay * 2) % 48) + 48) % 48;
  const items = state.items.slice(0, 48);
  const bytes = new Uint8Array(9 + items.length * 3 + 1);
  bytes[0] = 0xd0 | DIORAMA_SAVE_VERSION;
  bytes[1] = (sizeIdx & 3) | ((Math.max(0, modeIdx) & 7) << 2) | ((weatherIdx & 3) << 5);
  const seed = state.seed >>> 0;
  bytes[2] = seed & 0xff;
  bytes[3] = (seed >>> 8) & 0xff;
  bytes[4] = (seed >>> 16) & 0xff;
  bytes[5] = (seed >>> 24) & 0xff;
  bytes[6] = slot;
  bytes[7] = themeIdx + 1;
  bytes[8] = items.length;
  let p = 9;
  for (const it of items) {
    const idx = DIORAMA_ITEM_INDEX[it.item];
    if (idx === undefined) throw new RangeError(`unknown item ${it.item}`);
    if (it.x < 0 || it.y < 0 || it.x >= state.size || it.y >= state.size) throw new RangeError(`item out of bounds ${it.x},${it.y}`);
    bytes[p++] = idx & 0xff;
    bytes[p++] = ((it.x & 15) << 4) | (it.y & 15);
    bytes[p++] = it.rot & 3;
  }
  bytes[p] = crc8(bytes, p);
  const code = SHARE_PREFIX + toBase64Url(bytes);
  return { code, bytes: bytes.length };
}

export function encodeShareCode(state: EncodableState): string {
  return encodeShareCodeDetailed(state).code;
}

export type DecodeResult = { ok: true; payload: SavePayload } | { ok: false; error: string };

/** 解码分享码：任何非法输入都返回 { ok:false, error }，不抛错 */
export function decodeShareCode(raw: string): DecodeResult {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text.startsWith(SHARE_PREFIX)) return { ok: false, error: 'prefix' };
  const body = text.slice(SHARE_PREFIX.length);
  const bytes = fromBase64Url(body);
  if (!bytes) return { ok: false, error: 'base64' };
  if (bytes.length < 10) return { ok: false, error: 'short' };
  if ((bytes[0]! & 0xf0) !== 0xd0) return { ok: false, error: 'magic' };
  if ((bytes[0]! & 0x0f) !== DIORAMA_SAVE_VERSION) return { ok: false, error: 'version' };
  // 先做结构长度校验（count 字节 + 总长），再校验 CRC：截断/追加能报出更准确的错误
  const count = bytes[8]!;
  if (count > 48) return { ok: false, error: 'count' };
  if (bytes.length !== 10 + count * 3) return { ok: false, error: 'length' };
  if (crc8(bytes, bytes.length - 1) !== bytes[bytes.length - 1]) return { ok: false, error: 'crc' };
  const flags = bytes[1]!;
  const sizeIdx = flags & 3;
  const size = DIORAMA_SIZES[sizeIdx];
  if (!size) return { ok: false, error: 'size' };
  const mode = DIORAMA_MODES[(flags >> 2) & 7] ?? 'free';
  const weather = DIORAMA_WEATHERS[(flags >> 5) & 3] ?? 'clear';
  const seed = ((bytes[2]! | (bytes[3]! << 8) | (bytes[4]! << 16) | (bytes[5]! << 24)) >>> 0) >>> 0;
  const timeOfDay = (bytes[6]! % 48) / 2;
  const themePlus = bytes[7]!;
  const themeIndex = themePlus >= 1 && themePlus <= 12 ? themePlus - 1 : null;
  const effSize = mode === 'daily' ? DIORAMA_DAILY_SIZE : size;
  const items: SavePayload['items'] = [];
  const used = new Set<number>();
  for (let i = 0; i < count; i += 1) {
    const p = 9 + i * 3;
    const def = DIORAMA_ITEMS[bytes[p]!];
    if (!def) return { ok: false, error: 'item' };
    const x = (bytes[p + 1]! >> 4) & 15;
    const y = bytes[p + 1]! & 15;
    const rot = bytes[p + 2]! & 3;
    if (x >= effSize || y >= effSize) return { ok: false, error: 'bounds' };
    const key = y * effSize + x;
    if (used.has(key)) return { ok: false, error: 'overlap' };
    used.add(key);
    items.push({ item: def.id, x, y, rot });
  }
  return { ok: true, payload: { size: effSize, mode, seed, weather, timeOfDay, themeIndex: mode === 'daily' ? themeIndex : null, items } };
}

export type RestoreResult = { ok: true; state: DioramaState } | { ok: false; error: string };

/** 解码分享码并直接构造一份可用的 DioramaState（空撤销栈） */
export function restoreFromShareCode(raw: string): RestoreResult {
  const res = decodeShareCode(raw);
  if (!res.ok) return res;
  const p = res.payload;
  const state = createDiorama({ mode: p.mode === 'daily' ? 'daily' : 'free', size: p.size, seed: p.seed, dayKey: p.mode === 'daily' ? 'restore' : undefined });
  if (p.mode === 'daily') {
    state.theme = themeByIndex(p.themeIndex ?? 0, p.seed);
    state.seed = p.seed;
    state.size = DIORAMA_DAILY_SIZE;
    state.terrain = generateTerrain(DIORAMA_DAILY_SIZE, p.seed);
  }
  state.mode = p.mode;
  state.weather = p.weather;
  state.timeOfDay = p.timeOfDay;
  state.autoCycle = false;
  state.dayKey = null;
  state.items = p.items.map((it, i) => ({ id: i + 1, item: it.item, x: it.x, y: it.y, rot: it.rot }));
  state.nextId = state.items.length + 1;
  state.undoStack = [];
  state.redoStack = [];
  state.events = [];
  state.themeCompleteAnnounced = false;
  return { ok: true, state };
}

/** 分享码字符数是否在 16KB 上限内（永远为真，门禁用） */
export function isSaveWithinLimit(state: EncodableState): boolean {
  const { code, bytes } = encodeShareCodeDetailed(state);
  return bytes <= DIORAMA_SAVE_MAX_BYTES && code.length <= DIORAMA_SAVE_MAX_BYTES;
}

