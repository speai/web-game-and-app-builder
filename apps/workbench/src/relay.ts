/**
 * 应用接力 App Relay（计划 docs/09 §3.5）
 *
 * 协议载荷固定为 `{ v: 1, from, kind, data }`，JSON → base64url；在浏览器内写入同源临时槽
 * `sfweb:relay`（localStorage），不上传、不联网。接收方（工作台）再校验 schema、长度 ≤ 4 KB、
 * 逐项夹紧后映射为目标应用自己的合法选项；非法载荷静默回退，不写入任何状态。
 */
import type { CatalogEntry, EngineConfig, OptionValue } from '../../../packages/engine-adapters/src/types';

export const RELAY_SCHEMA_VERSION = 1;
export const RELAY_SLOT_KEY = 'sfweb:relay';
export const RELAY_MAX_BYTES = 4096;

export type RelayKind = 'color' | 'sound' | 'deck' | 'mood' | 'date';

export interface RelayPayload {
  v: 1;
  from: string;
  kind: RelayKind;
  data: Record<string, unknown>;
}

export interface RelayLink {
  from: string;
  to: string;
  labelZh: string;
  labelEn: string;
  hintZh: string;
  hintEn: string;
}

/** 逐条验证后才加入的接力链（工作台右侧「应用接力」按钮按此渲染）。 */
export const RELAY_LINKS: readonly RelayLink[] = [
  { from: 'color-palette', to: 'monster-tailor', labelZh: '配色 → 怪兽裁缝铺', labelEn: 'Palette → Monster Tailor', hintZh: '把主色递给怪兽当新肤色', hintEn: 'Hand your base color to the monster as body color' },
  { from: 'sound-garden', to: 'marble-records', labelZh: '旋律 → 弹珠唱片店', labelEn: 'Garden → Marble Records', hintZh: '把调式与速度变成弹珠音阶和 BPM', hintEn: 'Turn scale and tempo into marble scale and BPM' },
  { from: 'sound-garden', to: 'beat-blocks', labelZh: '旋律 → 鼓点积木', labelEn: 'Garden → Beat Blocks', hintZh: '把花园速度递给鼓点轨道', hintEn: 'Pass the garden tempo to the beat track' },
  { from: 'flashcards', to: 'memory-palace', labelZh: '牌组 → 记忆宫殿', labelEn: 'Deck → Memory Palace', hintZh: '把这一副词卡摆进六个房间', hintEn: 'Hang this deck’s words in the six rooms' },
  { from: 'mood-weather', to: 'today-cinema', labelZh: '心情 → 今日放映厅', labelEn: 'Mood → Today’s Cinema', hintZh: '按今天的心情换一场电影', hintEn: 'Program tonight’s film from today’s mood' },
  { from: 'countdown', to: 'invitation', labelZh: '纪念日 → 电子邀请函', labelEn: 'Countdown → Invitation', hintZh: '把日期与标题写进邀请函', hintEn: 'Write the date and title into the invitation' },
];

export function relayLinksFrom(slug: string): RelayLink[] {
  return RELAY_LINKS.filter((l) => l.from === slug);
}

const HEX = /^#[0-9a-f]{6}$/i;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** JSON → base64url（UTF-8 安全，无 `=` 填充）；用于 URL hash 或临时槽。 */
export function encodeRelay(payload: RelayPayload): string {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/** 校验 schema / 长度 / 字段类型；任何异常或越界返回 null（调用方静默回退默认值）。 */
export function decodeRelay(token: unknown): RelayPayload | null {
  if (typeof token !== 'string' || !token || token.length > RELAY_MAX_BYTES * 2) return null;
  try {
    const b64 = token.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
    const bin = atob(b64 + pad);
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    if (bytes.byteLength > RELAY_MAX_BYTES) return null;
    const raw = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
    if (!isPlainObject(raw)) return null;
    if (raw.v !== RELAY_SCHEMA_VERSION) return null;
    if (typeof raw.from !== 'string' || !raw.from || raw.from.length > 64) return null;
    if (typeof raw.kind !== 'string' || !['color', 'sound', 'deck', 'mood', 'date'].includes(raw.kind)) return null;
    if (!isPlainObject(raw.data)) return null;
    return { v: 1, from: raw.from, kind: raw.kind as RelayKind, data: raw.data };
  } catch {
    return null;
  }
}

/** 从来源应用当前配置生成接力载荷（只带目标真正需要的字段）。 */
export function buildRelay(slug: string, cfg: EngineConfig): RelayPayload | null {
  const o = cfg.options;
  if (slug === 'color-palette') {
    const baseColor = String(o.baseColor ?? '');
    if (!HEX.test(baseColor)) return null;
    return { v: 1, from: slug, kind: 'color', data: { baseColor: baseColor.toLowerCase(), harmony: String(o.harmony ?? 'analogous') } };
  }
  if (slug === 'sound-garden') {
    const tempo = Number(o.tempo);
    if (!Number.isFinite(tempo)) return null;
    return { v: 1, from: slug, kind: 'sound', data: { scale: String(o.scale ?? 'pentatonic'), tempo: Math.round(tempo) } };
  }
  if (slug === 'flashcards') {
    return { v: 1, from: slug, kind: 'deck', data: { deck: String(o.deck ?? 'web') } };
  }
  if (slug === 'mood-weather') {
    return { v: 1, from: slug, kind: 'mood', data: { mood: String(o.mood ?? 'cloudy'), intensity: Math.round(Number(o.intensity) || 0) } };
  }
  if (slug === 'countdown') {
    const targetDate = String(o.targetDate ?? '');
    const label = String(o.label ?? '').slice(0, 40);
    if (!targetDate) return null;
    return { v: 1, from: slug, kind: 'date', data: { label, targetDate } };
  }
  return null;
}

/** 同源临时槽：接收方只接受能通过 decodeRelay 的令牌。 */
export function writeRelaySlot(payload: RelayPayload, storage: Pick<Storage, 'setItem'> = localStorage): string | null {
  const token = encodeRelay(payload);
  if (token.length > RELAY_MAX_BYTES * 2) return null;
  try {
    storage.setItem(RELAY_SLOT_KEY, JSON.stringify({ token, at: Date.now() }));
  } catch {
    return null;
  }
  return token;
}

export function readRelaySlot(storage: Pick<Storage, 'getItem' | 'removeItem'> = localStorage): RelayPayload | null {
  try {
    const raw = storage.getItem(RELAY_SLOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: unknown };
    const payload = decodeRelay(parsed?.token);
    if (payload) return payload;
  } catch {
    /* ignore */
  }
  return null;
}

const SCALE = new Set(['pentatonic', 'major', 'minor']);
const CINEMA_MOOD: Record<string, string> = { sunny: 'brave', cloudy: 'soft', rainy: 'calm', storm: 'restless', snow: 'soft' };

const DECKS: Record<string, { zh: string[]; en: string[] }> = {
  web: { zh: ['标签', '样式表', '脚本', '链接', '按钮', '表单'], en: ['Label', 'Stylesheet', 'Script', 'Link', 'Button', 'Form'] },
  words: { zh: ['小满', '惊蛰', '白露', '霜降', '谷雨', '清明'], en: ['Grain Buds', 'Awakening', 'White Dew', 'Frost', 'Grain Rain', 'Clear Bright'] },
  capitals: { zh: ['东京', '巴黎', '开罗', '渥太华', '堪培拉', '巴西利亚'], en: ['Tokyo', 'Paris', 'Cairo', 'Ottawa', 'Canberra', 'Brasília'] },
};

function clampStep(n: number, min: number, max: number, step: number): number {
  const c = Math.min(max, Math.max(min, n));
  return Math.round((c - min) / step) * step + min;
}

/**
 * 把已校验的接力载荷映射到目标应用配置（只动目标 manifest 里真实存在、类型合法的选项）。
 * 返回实际写入的选项 key 列表；空数组表示不适用（调用方保留目标默认配置）。
 */
export function applyRelay(entry: CatalogEntry, cfg: EngineConfig, payload: RelayPayload, en = false): string[] {
  if (cfg.engine !== 'web' || entry.engine !== 'web') return [];
  const has = (key: string) => (entry.options ?? []).some((o) => o.key === key);
  const set = (key: string, value: OptionValue, written: string[]) => {
    if (!has(key)) return;
    cfg.options[key] = value;
    written.push(key);
  };
  const written: string[] = [];

  if (payload.kind === 'color' && payload.from === 'color-palette' && entry.slug === 'monster-tailor') {
    const color = String(payload.data.baseColor ?? '').toLowerCase();
    if (HEX.test(color)) set('body', color, written);
  }

  if (payload.kind === 'sound' && payload.from === 'sound-garden') {
    const rawTempo = Number(payload.data.tempo);
    const tempo = Number.isFinite(rawTempo) ? rawTempo : 96;
    const scale = String(payload.data.scale ?? 'pentatonic');
    if (entry.slug === 'marble-records') {
      set('scale', SCALE.has(scale) ? scale : 'pentatonic', written);
      set('bpm', clampStep(tempo, 70, 140, 5), written);
    } else if (entry.slug === 'beat-blocks') {
      set('bpm', clampStep(tempo, 70, 150, 2), written);
    }
  }

  if (payload.kind === 'deck' && payload.from === 'flashcards' && entry.slug === 'memory-palace') {
    const deck = String(payload.data.deck ?? 'web');
    const list = (DECKS[deck] ?? DECKS.web)[en ? 'en' : 'zh'].slice(0, 8);
    set('items', list, written);
  }

  if (payload.kind === 'mood' && payload.from === 'mood-weather' && entry.slug === 'today-cinema') {
    const mood = String(payload.data.mood ?? 'cloudy');
    set('mood', CINEMA_MOOD[mood] ?? 'soft', written);
  }

  if (payload.kind === 'date' && payload.from === 'countdown' && entry.slug === 'invitation') {
    const m = String(payload.data.targetDate ?? '').match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
    if (m) set('eventDate', `${m[1]}T${m[2]}`, written);
    const label = String(payload.data.label ?? '').trim().slice(0, 40);
    if (label) set('message', en ? `You’re invited: ${label}` : `诚挚邀请：${label}`, written);
  }

  return written;
}

export interface RelayOutcome {
  ok: boolean;
  targetId: string;
  payload: RelayPayload | null;
  written: string[];
}

/** 工作台点击接力按钮的纯逻辑部分：构造 → 编码 → 写入临时槽 → 读回校验 → 映射到目标配置。 */
export function relayTo(
  fromSlug: string,
  toSlug: string,
  fromCfg: EngineConfig,
  target: CatalogEntry,
  targetCfg: EngineConfig,
  opts: { en?: boolean; storage?: Pick<Storage, 'setItem' | 'getItem' | 'removeItem'> } = {},
): RelayOutcome {
  const targetId = `web:${toSlug}`;
  const payload = buildRelay(fromSlug, fromCfg);
  if (!payload || payload.from !== fromSlug) return { ok: false, targetId, payload: null, written: [] };
  const token = writeRelaySlot(payload, opts.storage ?? localStorage);
  if (!token) return { ok: false, targetId, payload, written: [] };
  const received = readRelaySlot(opts.storage ?? localStorage);
  if (!received || received.from !== payload.from || received.kind !== payload.kind) return { ok: false, targetId, payload, written: [] };
  const written = applyRelay(target, targetCfg, received, !!opts.en);
  return { ok: written.length > 0, targetId, payload: received, written };
}
