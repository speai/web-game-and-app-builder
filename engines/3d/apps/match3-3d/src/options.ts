// match3-3d 本地选项 / 纪录 / 资产 URL 常量（存储键统一 match3-3d.* 前缀，避免与其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import type { Match3Mode } from '@games3d/kernel-match3-3d';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** Studio 玩法参数：空闲多少秒后自动高亮一组可行交换（0 = 永不提示） */
  hintDelaySec: number;
  /** Studio 玩法参数：限时挑战总时长（秒） */
  timedSeconds: number;
  /** Studio 玩法参数：关卡模式默认起始章节（0/1/2 → 第 1/9/17 关） */
  startChapter: number;
  /** Studio 玩法参数：无尽模式初始步数 */
  endlessMoves: number;
}

export const HINT_DELAY_CHOICES = [0, 3, 6, 10] as const;
export const TIMED_SECONDS_CHOICES = [60, 90, 120] as const;
export const START_CHAPTER_CHOICES = [0, 1, 2] as const;
export const ENDLESS_MOVES_CHOICES = [20, 25, 32] as const;

function pickChoice<T extends number>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'number' && (allowed as readonly number[]).includes(v) ? (v as T) : fallback;
}

export const DEFAULT_OPTIONS: GameOptions = {
  lang: 'zh',
  quality: 'auto',
  haptics: true,
  hintDelaySec: 6,
  timedSeconds: 90,
  startChapter: 0,
  endlessMoves: 25,
};

export const MODEL_IDS = [
  'gem-red',
  'gem-orange',
  'gem-yellow',
  'gem-green',
  'gem-blue',
  'gem-purple',
  'gem-rainbow',
  'gem-ring',
  'tray-candy',
  'tray-ice',
  'tray-night',
  'jar',
  'env-candy',
  'env-ice',
  'env-night',
] as const;
export type ModelId = (typeof MODEL_IDS)[number];

export function modelUrl(id: ModelId): string {
  return `./assets/models/${id}.glb`;
}

export const BGM_URLS = {
  candy: './assets/audio/bgm/bgm-candy.mp3',
  ice: './assets/audio/bgm/bgm-ice.mp3',
  night: './assets/audio/bgm/bgm-night.mp3',
} as const;

/** 1.2.0-β 素材库自选：Studio 导出勾选其它 BGM 时，文件固定打包为 ./assets/audio/bgm/studio-selected.mp3，覆盖三章默认配乐。 */
export const STUDIO_SELECTED_BGM_URL = './assets/audio/bgm/studio-selected.mp3';

/** 章节 → BGM（糖果庭院 / 冰霜工坊 / 星夜甜品台各一首原创循环曲）；传入 overrideUrl 时优先使用素材库自选曲目。 */
export function bgmForChapter(chapter: number, overrideUrl?: string): { id: string; url: string } {
  if (overrideUrl) return { id: 'bgm-studio-selected', url: overrideUrl };
  if (chapter === 1) return { id: 'bgm-ice', url: BGM_URLS.ice };
  if (chapter === 2) return { id: 'bgm-night', url: BGM_URLS.night };
  return { id: 'bgm-candy', url: BGM_URLS.candy };
}

export interface ModeBest {
  score: number;
  stars: number;
  rating: number;
  plays: number;
}

export interface LevelBest {
  score: number;
  stars: number;
  rating: number;
}

export interface BestRecord {
  timed: ModeBest;
  endless: ModeBest & { stage: number };
  /** 各关最佳（下标 = 关卡索引，0..23） */
  levels: LevelBest[];
}

export const MATCH3_LEVEL_COUNT = 24;
const OPTIONS_KEY = 'match3-3d.options.v1';
const BEST_KEY = 'match3-3d.best.v1';

function emptyMode(): ModeBest {
  return { score: 0, stars: 0, rating: 0, plays: 0 };
}

function emptyLevel(): LevelBest {
  return { score: 0, stars: 0, rating: 0 };
}

export function loadOptions(storage: SafeStorage): GameOptions {
  const raw = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
  const merged: GameOptions = { ...DEFAULT_OPTIONS };
  if (raw && typeof raw === 'object') {
    if (raw.lang === 'zh' || raw.lang === 'en') merged.lang = raw.lang;
    if (raw.quality === 'auto' || raw.quality === 'ultra' || raw.quality === 'high' || raw.quality === 'smooth') merged.quality = raw.quality;
    if (typeof raw.haptics === 'boolean') merged.haptics = raw.haptics;
    merged.hintDelaySec = pickChoice(raw.hintDelaySec, HINT_DELAY_CHOICES, merged.hintDelaySec);
    merged.timedSeconds = pickChoice(raw.timedSeconds, TIMED_SECONDS_CHOICES, merged.timedSeconds);
    merged.startChapter = pickChoice(raw.startChapter, START_CHAPTER_CHOICES, merged.startChapter);
    merged.endlessMoves = pickChoice(raw.endlessMoves, ENDLESS_MOVES_CHOICES, merged.endlessMoves);
  }
  return merged;
}

export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg || cfg.template !== 'match3-3d') return base;
  const o = cfg.options;
  return {
    ...base,
    hintDelaySec: pickChoice(o.hintDelay, HINT_DELAY_CHOICES, base.hintDelaySec),
    timedSeconds: pickChoice(o.timedSeconds, TIMED_SECONDS_CHOICES, base.timedSeconds),
    startChapter: pickChoice(o.startChapter, START_CHAPTER_CHOICES, base.startChapter),
    endlessMoves: pickChoice(o.endlessMoves, ENDLESS_MOVES_CHOICES, base.endlessMoves),
  };
}

export function saveOptions(storage: SafeStorage, options: GameOptions): void {
  storage.setJson(OPTIONS_KEY, options);
}

export function loadBests(storage: SafeStorage): BestRecord {
  const raw = storage.getJson<Partial<BestRecord> | null>(BEST_KEY, null);
  const out: BestRecord = {
    timed: emptyMode(),
    endless: { ...emptyMode(), stage: 0 },
    levels: Array.from({ length: MATCH3_LEVEL_COUNT }, emptyLevel),
  };
  if (!raw || typeof raw !== 'object') return out;
  const readMode = (r: Partial<ModeBest> | undefined): ModeBest => ({
    score: Math.max(0, Number(r?.score) || 0),
    stars: Math.max(0, Number(r?.stars) || 0),
    rating: Math.max(0, Math.min(3, Number(r?.rating) || 0)),
    plays: Math.max(0, Number(r?.plays) || 0),
  });
  if (raw.timed && typeof raw.timed === 'object') out.timed = readMode(raw.timed);
  if (raw.endless && typeof raw.endless === 'object') {
    out.endless = { ...readMode(raw.endless), stage: Math.max(0, Math.floor(Number(raw.endless.stage) || 0)) };
  }
  if (Array.isArray(raw.levels)) {
    for (let i = 0; i < MATCH3_LEVEL_COUNT; i += 1) {
      const r = raw.levels[i];
      if (r && typeof r === 'object') {
        out.levels[i] = {
          score: Math.max(0, Number(r.score) || 0),
          stars: Math.max(0, Number(r.stars) || 0),
          rating: Math.max(0, Math.min(3, Number(r.rating) || 0)),
        };
      }
    }
  }
  return out;
}

export function bestFor(bests: BestRecord, mode: Match3Mode): { score: number; stars: number; rating: number } {
  if (mode === 'level') return bests.levels.reduce<LevelBest>((acc, l) => (l.score > acc.score ? l : acc), emptyLevel());
  if (mode === 'endless') return bests.endless;
  return bests.timed;
}

export function totalStars(bests: BestRecord): number {
  return bests.levels.reduce((sum, l) => sum + Math.max(0, Math.min(3, l.rating || 0)), 0);
}

/** 写入一局结果，返回是否刷新最高分。 */
export function recordResult(
  storage: SafeStorage,
  mode: Match3Mode,
  score: number,
  rating: number,
  levelIndex: number,
  stage: number,
): { bests: BestRecord; isNewBest: boolean; best: { score: number; stars: number; rating: number } } {
  const bests = loadBests(storage);
  const s = Math.max(0, Math.round(score));
  const rt = Math.max(0, Math.min(3, Math.round(rating)));
  let isNewBest = false;
  if (mode === 'level') {
    const li = Math.max(0, Math.min(MATCH3_LEVEL_COUNT - 1, levelIndex));
    const prevL = bests.levels[li];
    if (s > prevL.score) bests.levels[li] = { score: s, stars: Math.max(prevL.stars, rt), rating: Math.max(prevL.rating, rt) };
    storage.setJson(BEST_KEY, bests);
    return { bests, isNewBest: s > prevL.score && s > 0, best: bests.levels[li] };
  }
  if (mode === 'endless') {
    const prev = bests.endless;
    isNewBest = s > prev.score && s > 0;
    bests.endless = { score: Math.max(prev.score, s), stars: Math.max(prev.stars, rt), rating: 0, plays: prev.plays + 1, stage: Math.max(prev.stage, stage) };
    storage.setJson(BEST_KEY, bests);
    return { bests, isNewBest, best: bests.endless };
  }
  const prev = bests.timed;
  isNewBest = s > prev.score && s > 0;
  bests.timed = { score: Math.max(prev.score, s), stars: Math.max(prev.stars, rt), rating: Math.max(prev.rating, rt), plays: prev.plays + 1 };
  storage.setJson(BEST_KEY, bests);
  return { bests, isNewBest, best: bests.timed };
}