// Web 应用元信息层：只含清单 / 能力 / 选项解析，不引入任何模板运行时（供工作台主包轻量引用）
import pomodoroManifest from '../templates/pomodoro/manifest.json';
import unitConverterManifest from '../templates/unit-converter/manifest.json';
import flashcardsManifest from '../templates/flashcards/manifest.json';
import eventLandingManifest from '../templates/event-landing/manifest.json';
import whiteNoiseManifest from '../templates/white-noise/manifest.json';
import coverStudioManifest from '../templates/cover-studio/manifest.json';
import countdownManifest from '../templates/countdown/manifest.json';
import quizManifest from '../templates/quiz/manifest.json';
import invitationManifest from '../templates/invitation/manifest.json';
import portfolioManifest from '../templates/portfolio/manifest.json';
import splitBillManifest from '../templates/split-bill/manifest.json';
import colorPaletteManifest from '../templates/color-palette/manifest.json';

import { WEB_THEMES, themeOf } from './kit';

export { WEB_THEMES, themeOf };
export { escapeHtml, jsonForScript } from './kit';

export type WebOptionKind = 'choice' | 'toggle' | 'number' | 'text';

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
  default: string | number | boolean;
  choices?: WebManifestChoice[];
  min?: number;
  max?: number;
  step?: number;
  maxLength?: number;
  unit?: string;
  unitEn?: string;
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

export const WEB_MANIFESTS: readonly WebManifest[] = [
  pomodoroManifest,
  unitConverterManifest,
  flashcardsManifest,
  eventLandingManifest,
  whiteNoiseManifest,
  coverStudioManifest,
  countdownManifest,
  quizManifest,
  invitationManifest,
  portfolioManifest,
  splitBillManifest,
  colorPaletteManifest,
] as unknown as WebManifest[];

export const WEB_TEMPLATE_SLUGS = WEB_MANIFESTS.map((m) => m.slug);

/** 能力字典：工作台按目录里真实出现的 key 动态显示，未使用的 key 不渲染。 */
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
  options: Record<string, string | number | boolean>;
}

export function webManifest(slug: string): WebManifest | undefined {
  return WEB_MANIFESTS.find((m) => m.slug === slug);
}

export function defaultWebOptions(slug: string): Record<string, string | number | boolean> {
  const m = webManifest(slug);
  const out: Record<string, string | number | boolean> = {};
  if (!m) return out;
  for (const o of m.options) out[o.key] = o.default;
  return out;
}

/** 把任意输入收敛到合法选项（非法值回退默认值并夹紧数值范围）。渲染前最后一道防线。 */
export function resolveWebOptions(slug: string, raw: Record<string, unknown> | undefined): Record<string, string | number | boolean> {
  const m = webManifest(slug);
  const out: Record<string, string | number | boolean> = {};
  if (!m) return out;
  for (const o of m.options) {
    const v = raw ? raw[o.key] : undefined;
    if (o.kind === 'toggle') {
      out[o.key] = typeof v === 'boolean' ? v : Boolean(o.default);
    } else if (o.kind === 'number') {
      const n = typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : Number(o.default);
      const min = o.min ?? -Infinity;
      const max = o.max ?? Infinity;
      out[o.key] = Math.min(max, Math.max(min, n));
    } else if (o.kind === 'choice') {
      const choices = o.choices ?? [];
      out[o.key] = typeof v === 'string' && choices.some((c) => c.value === v) ? v : String(o.default);
    } else {
      const s = typeof v === 'string' ? v : String(o.default);
      const maxLen = o.maxLength ?? 120;
      out[o.key] = s.length > maxLen ? s.slice(0, maxLen) : s;
    }
  }
  return out;
}

function num(o: Record<string, string | number | boolean>, key: string, fallback: number): number {
  const v = o[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}
function str(o: Record<string, string | number | boolean>, key: string, fallback: string): string {
  const v = o[key];
  return typeof v === 'string' ? v : fallback;
}
function bool(o: Record<string, string | number | boolean>, key: string, fallback: boolean): boolean {
  const v = o[key];
  return typeof v === 'boolean' ? v : fallback;
}

