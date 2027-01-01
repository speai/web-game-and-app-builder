// Web 应用元信息层（App Kit 2.0）：只含清单类型 / 能力字典 / 富选项解析。
// 不再静态 import 任何 manifest JSON：工作台直接使用 catalog 里的紧凑条目，渲染层按 slug 动态分包。
import { WEB_THEMES, themeOf } from './kit';
import type { CatalogOption, OptionValue, WebOptionKind } from '../../../packages/engine-adapters/src/types';

export { WEB_THEMES, themeOf };
export { escapeHtml, jsonForScript } from './kit';

export type { OptionValue, WebOptionKind };
export type WebOptionKindLegacy = WebOptionKind;

export interface WebManifestChoice {
  value: string;
  label: string;
  labelEn: string;
}
export interface WebManifestOption {
  key: string;
  kind: WebOptionKind;
  label: string;
  labelEn: string;
  help?: string;
  helpEn?: string;
  default: OptionValue;
  choices?: WebManifestChoice[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  unitEn?: string;
  maxLength?: number;
  maxItems?: number;
}
export interface WebManifest {
  slug: string;
  title: string;
  titleEn: string;
  tagline: string;
  taglineEn: string;
  summary: string;
  summaryEn: string;
  appFamily: string;
  capabilities: string[];
  tags: string[];
  glyph: string;
  tone: [string, string];
  version: string;
  license: { code: string; assets: string; assetsEn: string; models: string[] };
  options: WebManifestOption[];
}

/** 能力字典：15 项（旧 9 项 + 导出/导入/打印 6 项）。未在目录中出现的 key 不渲染给用户。 */
export const WEB_CAPABILITIES: readonly { key: string; label: string; labelEn: string }[] = [
  { key: 'offline', label: '可离线', labelEn: 'Works offline' },
  { key: 'pwa', label: 'PWA 安装', labelEn: 'Installable PWA' },
  { key: 'audio', label: '声音', labelEn: 'Audio' },
  { key: 'image-export', label: '可导出图片', labelEn: 'Image export' },
  { key: 'svg-export', label: '可导出 SVG', labelEn: 'SVG export' },
  { key: 'audio-export', label: '可导出音频', labelEn: 'Audio export' },
  { key: 'storage', label: '本地存储', labelEn: 'Local storage' },
  { key: 'share-link', label: '分享链接', labelEn: 'Share link' },
  { key: 'csv-export', label: '可导出 CSV', labelEn: 'CSV export' },
  { key: 'json-export', label: '可导出 JSON', labelEn: 'JSON export' },
  { key: 'json-import', label: '可导入 JSON', labelEn: 'JSON import' },
  { key: 'file-import', label: '可导入本地文件', labelEn: 'File import' },
  { key: 'webm-export', label: '可导出视频（WebM）', labelEn: 'WebM video export' },
  { key: 'midi-export', label: '可导出 MIDI', labelEn: 'MIDI export' },
  { key: 'print', label: '可打印 / 导出 PDF', labelEn: 'Print / PDF' },
];

export function webCapabilityLabel(key: string, lang: 'zh' | 'en'): string {
  const hit = WEB_CAPABILITIES.find((c) => c.key === key);
  if (!hit) return key;
  return lang === 'en' ? hit.labelEn : hit.label;
}

export interface WebAppConfig {
  name: string;
  tagline: string;
  description: string;
  theme: string;
  lang: 'zh' | 'en';
  options: Record<string, OptionValue>;
}

/** 旧接口保留：接受选项 schema 而不是 slug（渲染端不再持有 60 份 manifest）。 */
export function defaultWebOptions(options: readonly (CatalogOption | WebManifestOption)[]): Record<string, OptionValue> {
  const out: Record<string, OptionValue> = {};
  for (const o of options) out[o.key] = Array.isArray(o.default) ? [...o.default] : o.default;
  return out;
}

const HEX = /^#[0-9a-f]{6}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function clampNum(n: number, o: CatalogOption | WebManifestOption, fallback: number): number {
  const base = Number.isFinite(n) ? n : fallback;
  const min = o.min ?? -Infinity;
  const max = o.max ?? Infinity;
  return Math.min(max, Math.max(min, base));
}

function stringsOf(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string');
  if (typeof v === 'string') return v.split(/\r?\n|\|/g);
  return [];
}

/** 把单个原始值收敛到合法 OptionValue：富字段逐类校验，非法值静默回退默认值并夹紧。 */
export function resolveWebOptionValue(o: CatalogOption | WebManifestOption, v: unknown): OptionValue {
  const kind = o.kind;
  if (kind === 'toggle') return typeof v === 'boolean' ? v : Boolean(o.default);
  if (kind === 'number' || kind === 'range') {
    const n =
      typeof v === 'number' && Number.isFinite(v)
        ? v
        : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))
          ? Number(v)
          : Number(o.default);
    return clampNum(n, o, Number(o.default) || 0);
  }
  if (kind === 'choice') {
    const choices = o.choices ?? [];
    return typeof v === 'string' && choices.some((c) => c.value === v) ? v : String(o.default);
  }
  if (kind === 'select-multi') {
    const choices = new Set((o.choices ?? []).map((c) => c.value));
    const def = Array.isArray(o.default) ? o.default.filter((x): x is string => typeof x === 'string') : [];
    const arr = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && choices.has(x)) : [];
    return Array.from(new Set(arr.length ? arr : def.filter((x) => choices.has(x))));
  }
  if (kind === 'list') {
    const maxItems = Math.min(50, Math.max(1, o.maxItems ?? 20));
    const itemMax = Math.min(200, Math.max(8, o.maxLength ?? 80));
    const raw = stringsOf(v).map((s) => s.trim()).filter(Boolean);
    const def = Array.isArray(o.default) ? o.default : stringsOf(o.default);
    const src = raw.length ? raw : def;
    return src.slice(0, maxItems).map((s) => s.slice(0, itemMax));
  }
  if (kind === 'color') {
    return typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : String(o.default);
  }
  if (kind === 'date') {
    if (typeof v === 'string' && DATE.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00'))) return v;
    return String(o.default);
  }
  if (kind === 'time') {
    return typeof v === 'string' && TIME.test(v) ? v : String(o.default);
  }
  if (kind === 'url') {
    const s = typeof v === 'string' ? v.trim() : String(o.default);
    const maxLen = o.maxLength ?? 300;
    if (!s) return '';
    return /^https?:\/\//i.test(s) ? s.slice(0, maxLen) : String(o.default);
  }
  // text / textarea
  const s = typeof v === 'string' ? v : String(o.default);
  const maxLen = o.maxLength ?? (kind === 'textarea' ? 600 : 120);
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

/** 按 schema 解析整组配置（渲染 / 导出前最后一道防线）。 */
export function resolveWebOptions(
  schema: readonly (CatalogOption | WebManifestOption)[],
  raw: Record<string, unknown> | undefined,
): Record<string, OptionValue> {
  const out: Record<string, OptionValue> = {};
  for (const o of schema) out[o.key] = resolveWebOptionValue(o, raw ? raw[o.key] : undefined);
  return out;
}

/** 旧版 slug 形式保留为显式报错，避免误把 60 份 manifest 重新塞进主包。 */
export function resolveLegacyWebOptionsBySlug(_slug: string, _raw?: Record<string, unknown>): never {
  throw new Error('resolveWebOptions 需传入 entry.options（App Kit 2.0 已移除静态 manifest 注册表）');
}

export function numOpt(o: Record<string, OptionValue>, key: string, fallback: number): number {
  const v = o[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}
export function strOpt(o: Record<string, OptionValue>, key: string, fallback: string): string {
  const v = o[key];
  return typeof v === 'string' ? v : fallback;
}
export function boolOpt(o: Record<string, OptionValue>, key: string, fallback: boolean): boolean {
  const v = o[key];
  return typeof v === 'boolean' ? v : fallback;
}
export function listOpt(o: Record<string, OptionValue>, key: string, fallback: string[] = []): string[] {
  const v = o[key];
  return Array.isArray(v) ? [...v] : fallback;
}
