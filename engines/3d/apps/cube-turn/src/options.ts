// cube-turn 本地选项 / 纪录 / 资产 URL 常量（存储键统一 cube-turn.* 前缀，避免与其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import type { CubeMode } from '@games3d/kernel-cube-turn';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';
export type CubeThemeId = 'gold' | 'wood' | 'crystal';

export const CUBE_THEMES: readonly CubeThemeId[] = ['gold', 'wood', 'crystal'];

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  theme: CubeThemeId;
  /** Studio 玩法参数：空闲多少秒后自动亮起提示光环（0 = 永不自动提示） */
  hintDelaySec: number;
  /** Studio 玩法参数：限时复原总时长（秒） */
  timedSeconds: number;
  /** Studio 玩法参数：步数挑战预算步数 */
  movesBudget: number;
  /** Studio 玩法参数：限时 / 步数模式的打乱深度（步）；每日打乱固定 CUBE_SCRAMBLE_DEPTH.daily 保证全网同题 */
  scrambleDepth: number;
}

export const HINT_DELAY_CHOICES = [0, 5, 8, 12] as const;
export const TIMED_SECONDS_CHOICES = [60, 90, 120] as const;
export const MOVES_BUDGET_CHOICES = [24, 28, 34] as const;
export const SCRAMBLE_DEPTH_CHOICES = [8, 12, 16] as const;

function pickChoice<T extends number>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'number' && (allowed as readonly number[]).includes(v) ? (v as T) : fallback;
}

function pickTheme(v: unknown, fallback: CubeThemeId): CubeThemeId {
  return v === 'gold' || v === 'wood' || v === 'crystal' ? v : fallback;
}

export const DEFAULT_OPTIONS: GameOptions = {
  lang: 'zh',
  quality: 'auto',
  haptics: true,
  theme: 'gold',
  hintDelaySec: 8,
  timedSeconds: 90,
  movesBudget: 28,
  scrambleDepth: 12,
};

export const MODEL_IDS = [
  'cubie',
  'sticker',
  'plinth-gold',
  'plinth-wood',
  'plinth-crystal',
  'crown',
  'sprout',
  'crystal-a',
  'crystal-b',
  'ring',
] as const;
export type ModelId = (typeof MODEL_IDS)[number];

export function modelUrl(id: ModelId): string {
  return `./assets/models/${id}.glb`;
}

export const BGM_URLS = {
  gold: './assets/audio/bgm/bgm-gold.mp3',
  wood: './assets/audio/bgm/bgm-wood.mp3',
  crystal: './assets/audio/bgm/bgm-crystal.mp3',
} as const;

/** 主题 → BGM（金 / 木 / 水晶各一首原创循环曲）。 */
/** 1.2.0-β/rc 素材库自选配乐：Studio 导出勾选其它 BGM 时，文件固定打包为 ./assets/audio/bgm/studio-selected.mp3。 */
export const STUDIO_SELECTED_BGM_URL = './assets/audio/bgm/studio-selected.mp3';
let studioSelectedBgmUrl: string | undefined;
/** 由 main 在启动时按白标配置 assets.bgm 调用；设置后各 bgmForX 统一返回选中曲目。 */
export function setStudioSelectedBgmUrl(url?: string): void {
  studioSelectedBgmUrl = url;
}

export function bgmForTheme(theme: CubeThemeId): { id: string; url: string } {
  if (studioSelectedBgmUrl) return { id: 'bgm-studio-selected', url: studioSelectedBgmUrl };
  if (theme === 'wood') return { id: 'bgm-wood', url: BGM_URLS.wood };
  if (theme === 'crystal') return { id: 'bgm-crystal', url: BGM_URLS.crystal };
  return { id: 'bgm-gold', url: BGM_URLS.gold };
}

export interface ModeBest {
  score: number;
  stars: number;
  rating: number;
  plays: number;
}

export interface BestRecord {
  timed: ModeBest;
  moves: ModeBest;
  daily: ModeBest & { dayKey: string };
}

const OPTIONS_KEY = 'cube-turn.options.v1';
const BEST_KEY = 'cube-turn.best.v1';

function emptyMode(): ModeBest {
  return { score: 0, stars: 0, rating: 0, plays: 0 };
}

export function loadOptions(storage: SafeStorage): GameOptions {
  const raw = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
  const merged: GameOptions = { ...DEFAULT_OPTIONS };
  if (raw && typeof raw === 'object') {
    if (raw.lang === 'zh' || raw.lang === 'en') merged.lang = raw.lang;
    if (raw.quality === 'auto' || raw.quality === 'ultra' || raw.quality === 'high' || raw.quality === 'smooth') merged.quality = raw.quality;
    if (typeof raw.haptics === 'boolean') merged.haptics = raw.haptics;
    merged.theme = pickTheme(raw.theme, merged.theme);
    merged.hintDelaySec = pickChoice(raw.hintDelaySec, HINT_DELAY_CHOICES, merged.hintDelaySec);
    merged.timedSeconds = pickChoice(raw.timedSeconds, TIMED_SECONDS_CHOICES, merged.timedSeconds);
    merged.movesBudget = pickChoice(raw.movesBudget, MOVES_BUDGET_CHOICES, merged.movesBudget);
    merged.scrambleDepth = pickChoice(raw.scrambleDepth, SCRAMBLE_DEPTH_CHOICES, merged.scrambleDepth);
  }
  return merged;
}

export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg || cfg.template !== 'cube-turn') return base;
  const o = cfg.options;
  return {
    ...base,
    hintDelaySec: pickChoice(o.hintDelay, HINT_DELAY_CHOICES, base.hintDelaySec),
    timedSeconds: pickChoice(o.timedSeconds, TIMED_SECONDS_CHOICES, base.timedSeconds),
    movesBudget: pickChoice(o.movesBudget, MOVES_BUDGET_CHOICES, base.movesBudget),
    scrambleDepth: pickChoice(o.scrambleDepth, SCRAMBLE_DEPTH_CHOICES, base.scrambleDepth),
  };
}

export function saveOptions(storage: SafeStorage, options: GameOptions): void {
  storage.setJson(OPTIONS_KEY, options);
}

export function loadBests(storage: SafeStorage): BestRecord {
  const raw = storage.getJson<Partial<BestRecord> | null>(BEST_KEY, null);
  const out: BestRecord = {
    timed: emptyMode(),
    moves: emptyMode(),
    daily: { ...emptyMode(), dayKey: '' },
  };
  if (!raw || typeof raw !== 'object') return out;
  const readMode = (r: Partial<ModeBest> | undefined): ModeBest => ({
    score: Math.max(0, Number(r?.score) || 0),
    stars: Math.max(0, Number(r?.stars) || 0),
    rating: Math.max(0, Math.min(3, Number(r?.rating) || 0)),
    plays: Math.max(0, Number(r?.plays) || 0),
  });
  if (raw.timed && typeof raw.timed === 'object') out.timed = readMode(raw.timed);
  if (raw.moves && typeof raw.moves === 'object') out.moves = readMode(raw.moves);
  if (raw.daily && typeof raw.daily === 'object') {
    out.daily = { ...readMode(raw.daily), dayKey: typeof raw.daily.dayKey === 'string' ? raw.daily.dayKey : '' };
  }
  return out;
}

export function bestFor(bests: BestRecord, mode: CubeMode): { score: number; stars: number; rating: number } {
  if (mode === 'moves') return bests.moves;
  if (mode === 'daily') return bests.daily;
  return bests.timed;
}

/**
 * 写入一局结果，返回是否刷新最高分。
 * daily 只比较「同一天」的纪录：dayKey 变了先清零当日最高分。
 */
export function recordResult(
  storage: SafeStorage,
  mode: CubeMode,
  score: number,
  rating: number,
  dayKey: string,
): { bests: BestRecord; isNewBest: boolean; best: { score: number; stars: number; rating: number } } {
  const bests = loadBests(storage);
  const s = Math.max(0, Math.round(score));
  const rt = Math.max(0, Math.min(3, Math.round(rating)));
  if (mode === 'daily') {
    const prev = bests.daily.dayKey === dayKey ? bests.daily : { ...emptyMode(), dayKey };
    const isNewBest = s > prev.score && s > 0;
    bests.daily = { score: Math.max(prev.score, s), stars: Math.max(prev.stars, rt), rating: Math.max(prev.rating, rt), plays: prev.plays + 1, dayKey };
    storage.setJson(BEST_KEY, bests);
    return { bests, isNewBest, best: bests.daily };
  }
  const prev = mode === 'moves' ? bests.moves : bests.timed;
  const isNewBest = s > prev.score && s > 0;
  const next: ModeBest = { score: Math.max(prev.score, s), stars: Math.max(prev.stars, rt), rating: Math.max(prev.rating, rt), plays: prev.plays + 1 };
  if (mode === 'moves') bests.moves = next;
  else bests.timed = next;
  storage.setJson(BEST_KEY, bests);
  return { bests, isNewBest, best: next };
}