// whack3d 本地选项 / 纪录 / 资产 URL 常量（所有存储读写都经 SafeStorage，键统一 wh.* 前缀）。

import type { SafeStorage } from '@games3d/platform';
import type { WhackMode } from '@games3d/kernel-whack3d';
import type { GameConfig } from '@games3d/studio-core';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';
export type HazardsSetting = 'low' | 'standard' | 'high';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** Studio 玩法参数（白标运行时注入；设置面板不暴露） */
  classicSeconds: number;
  survivalLives: number;
  hazards: HazardsSetting;
  themeSpanSec: number;
}

export const CLASSIC_SECONDS_CHOICES = [30, 60, 90] as const;
export const SURVIVAL_LIVES_CHOICES = [2, 3, 5] as const;
export const HAZARDS_CHOICES = ['low', 'standard', 'high'] as const;
export const THEME_SPAN_CHOICES = [10, 20, 30] as const;

/** Studio hazards → 内核炸弹倍率 */
export const HAZARD_SCALE: Record<HazardsSetting, number> = { low: 0.5, standard: 1, high: 1.6 };

function pickChoice<T>(v: unknown, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly unknown[]).includes(v) ? (v as T) : fallback;
}

export const DEFAULT_OPTIONS: GameOptions = { lang: 'zh', quality: 'auto', haptics: true, classicSeconds: 60, survivalLives: 3, hazards: 'standard', themeSpanSec: 20 };

export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg || cfg.template !== 'whack3d') return base;
  const o = cfg.options;
  return {
    ...base,
    classicSeconds: pickChoice(o.classicSeconds, CLASSIC_SECONDS_CHOICES, base.classicSeconds),
    survivalLives: pickChoice(o.survivalLives, SURVIVAL_LIVES_CHOICES, base.survivalLives),
    hazards: pickChoice(o.hazards, HAZARDS_CHOICES, base.hazards),
    themeSpanSec: pickChoice(o.themeSpanSec, THEME_SPAN_CHOICES, base.themeSpanSec),
  };
}

export const MODEL_IDS = [
  'char-mole',
  'char-sprout',
  'char-bun',
  'char-pepper',
  'char-bolt',
  'char-spark',
  'hole',
  'hammer',
  'bomb',
  'item-freeze',
  'item-double',
  'item-hammer',
  'env-garden',
  'env-kitchen',
  'env-workshop',
] as const;
export type ModelId = (typeof MODEL_IDS)[number];

/** 角色模型 id（数组下标 = 内核里的 char 0..5）。 */
export const CHAR_MODEL_IDS: readonly ModelId[] = ['char-mole', 'char-sprout', 'char-bun', 'char-pepper', 'char-bolt', 'char-spark'];
export const ENV_MODEL_IDS: readonly ModelId[] = ['env-garden', 'env-kitchen', 'env-workshop'];

export function modelUrl(id: ModelId): string {
  return `./assets/models/${id}.glb`;
}

export const BGM_URLS = {
  garden: './assets/audio/bgm-garden-bounce.mp3',
  kitchen: './assets/audio/bgm-kitchen-swing.mp3',
  workshop: './assets/audio/bgm-workshop-groove.mp3',
} as const;

/** 主题 → BGM（花园 / 厨房 / 工坊各一首原创循环曲）。 */
/** 1.2.0-β/rc 素材库自选配乐：Studio 导出勾选其它 BGM 时，文件固定打包为 ./assets/audio/bgm/studio-selected.mp3。 */
export const STUDIO_SELECTED_BGM_URL = './assets/audio/bgm/studio-selected.mp3';
let studioSelectedBgmUrl: string | undefined;
/** 由 main 在启动时按白标配置 assets.bgm 调用；设置后各 bgmForX 统一返回选中曲目。 */
export function setStudioSelectedBgmUrl(url?: string): void {
  studioSelectedBgmUrl = url;
}

export function bgmForTheme(theme: number): { id: string; url: string } {
  if (studioSelectedBgmUrl) return { id: 'bgm-studio-selected', url: studioSelectedBgmUrl };
  if (theme === 1) return { id: 'bgm-kitchen-swing', url: BGM_URLS.kitchen };
  if (theme === 2) return { id: 'bgm-workshop-groove', url: BGM_URLS.workshop };
  return { id: 'bgm-garden-bounce', url: BGM_URLS.garden };
}

export interface ModeBest {
  score: number;
  stars: number;
  combo: number;
  plays: number;
}

export interface BestRecord {
  classic: ModeBest;
  survival: ModeBest;
  daily: ModeBest & { dateKey: string };
}

const OPTIONS_KEY = 'options.v1';
const BEST_KEY = 'best.v1';

function emptyMode(): ModeBest {
  return { score: 0, stars: 0, combo: 0, plays: 0 };
}

export function loadOptions(storage: SafeStorage): GameOptions {
  const raw = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
  const merged: GameOptions = { ...DEFAULT_OPTIONS };
  if (raw && typeof raw === 'object') {
    if (raw.lang === 'zh' || raw.lang === 'en') merged.lang = raw.lang;
    if (raw.quality === 'auto' || raw.quality === 'ultra' || raw.quality === 'high' || raw.quality === 'smooth') merged.quality = raw.quality;
    if (typeof raw.haptics === 'boolean') merged.haptics = raw.haptics;
    merged.classicSeconds = pickChoice(raw.classicSeconds, CLASSIC_SECONDS_CHOICES, merged.classicSeconds);
    merged.survivalLives = pickChoice(raw.survivalLives, SURVIVAL_LIVES_CHOICES, merged.survivalLives);
    merged.hazards = pickChoice(raw.hazards, HAZARDS_CHOICES, merged.hazards);
    merged.themeSpanSec = pickChoice(raw.themeSpanSec, THEME_SPAN_CHOICES, merged.themeSpanSec);
  }
  return merged;
}

export function saveOptions(storage: SafeStorage, options: GameOptions): void {
  storage.setJson(OPTIONS_KEY, options);
}

export function loadBests(storage: SafeStorage): BestRecord {
  const raw = storage.getJson<Partial<BestRecord> | null>(BEST_KEY, null);
  const out: BestRecord = { classic: emptyMode(), survival: emptyMode(), daily: { ...emptyMode(), dateKey: '' } };
  if (!raw || typeof raw !== 'object') return out;
  for (const mode of ['classic', 'survival'] as const) {
    const r = raw[mode];
    if (r && typeof r === 'object') {
      out[mode] = {
        score: Math.max(0, Number(r.score) || 0),
        stars: Math.max(0, Math.min(3, Number(r.stars) || 0)),
        combo: Math.max(0, Number(r.combo) || 0),
        plays: Math.max(0, Number(r.plays) || 0),
      };
    }
  }
  const d = raw.daily;
  if (d && typeof d === 'object' && typeof d.dateKey === 'string') {
    out.daily = {
      score: Math.max(0, Number(d.score) || 0),
      stars: Math.max(0, Math.min(3, Number(d.stars) || 0)),
      combo: Math.max(0, Number(d.combo) || 0),
      plays: Math.max(0, Number(d.plays) || 0),
      dateKey: d.dateKey,
    };
  }
  return out;
}

/** 某模式当前有效的最佳纪录（每日挑战只认今天的日期键）。 */
export function bestFor(bests: BestRecord, mode: WhackMode, dateKey: string): ModeBest {
  if (mode === 'classic') return bests.classic;
  if (mode === 'survival') return bests.survival;
  return bests.daily.dateKey === dateKey ? bests.daily : emptyMode();
}

/** 写入一局结果，返回是否刷新最高分。 */
export function recordResult(
  storage: SafeStorage,
  mode: WhackMode,
  score: number,
  stars: number,
  combo: number,
  dateKey: string,
): { bests: BestRecord; isNewBest: boolean; best: ModeBest } {
  const bests = loadBests(storage);
  const s = Math.max(0, Math.round(score));
  const st = Math.max(0, Math.min(3, Math.round(stars)));
  const cb = Math.max(0, Math.round(combo));
  let isNewBest = false;
  if (mode === 'classic' || mode === 'survival') {
    const prev = bests[mode];
    isNewBest = prev.plays === 0 ? s > 0 : s > prev.score;
    bests[mode] = {
      score: Math.max(prev.score, s),
      stars: Math.max(prev.stars, st),
      combo: Math.max(prev.combo, cb),
      plays: prev.plays + 1,
    };
    storage.setJson(BEST_KEY, bests);
    return { bests, isNewBest, best: bests[mode] };
  }
  const prev = bests.daily.dateKey === dateKey ? bests.daily : { ...emptyMode(), dateKey };
  isNewBest = s > prev.score;
  bests.daily = {
    score: Math.max(prev.score, s),
    stars: Math.max(prev.stars, st),
    combo: Math.max(prev.combo, cb),
    plays: prev.plays + 1,
    dateKey,
  };
  storage.setJson(BEST_KEY, bests);
  return { bests, isNewBest, best: bests.daily };
}