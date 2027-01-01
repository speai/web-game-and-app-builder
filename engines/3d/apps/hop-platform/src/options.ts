// hop-platform 本地选项 / 纪录 / 资产 URL 常量（存储键统一 hop-platform.* 前缀，避免与其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import type { HopMode } from '@games3d/kernel-hop-platform';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** Studio 玩法参数（白标运行时注入；设置面板不暴露） */
  movingPlatforms: boolean;
  doubleJump: boolean;
  endlessLives: number;
  /** Studio 玩法参数：起始世界（-1 = 花园默认，0/1/2 对应三世界第 1 关） */
  startWorld: number;
}

export const ENDLESS_LIVES_CHOICES = [2, 3, 5] as const;

function pickChoice<T extends number>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'number' && (allowed as readonly number[]).includes(v) ? (v as T) : fallback;
}

export const DEFAULT_OPTIONS: GameOptions = { lang: 'zh', quality: 'auto', haptics: true, movingPlatforms: true, doubleJump: true, endlessLives: 3, startWorld: -1 };

export const MODEL_IDS = ['player', 'platform-garden', 'platform-cloud', 'platform-night', 'spring', 'star', 'goal', 'env-garden', 'env-cloud', 'env-night'] as const;
export type ModelId = (typeof MODEL_IDS)[number];

export function modelUrl(id: ModelId): string {
  return `./assets/models/${id}.glb`;
}

export const BGM_URLS = {
  garden: './assets/audio/bgm/bgm-garden.mp3',
  cloud: './assets/audio/bgm/bgm-cloud.mp3',
  night: './assets/audio/bgm/bgm-night.mp3',
} as const;

/** 世界 → BGM（花园 / 云海 / 星夜各一首原创循环曲）。 */
/** 1.2.0-β/rc 素材库自选配乐：Studio 导出勾选其它 BGM 时，文件固定打包为 ./assets/audio/bgm/studio-selected.mp3。 */
export const STUDIO_SELECTED_BGM_URL = './assets/audio/bgm/studio-selected.mp3';
let studioSelectedBgmUrl: string | undefined;
/** 由 main 在启动时按白标配置 assets.bgm 调用；设置后各 bgmForX 统一返回选中曲目。 */
export function setStudioSelectedBgmUrl(url?: string): void {
  studioSelectedBgmUrl = url;
}

export function bgmForWorld(world: number): { id: string; url: string } {
  if (studioSelectedBgmUrl) return { id: 'bgm-studio-selected', url: studioSelectedBgmUrl };
  if (world === 1) return { id: 'bgm-cloud', url: BGM_URLS.cloud };
  if (world === 2) return { id: 'bgm-night', url: BGM_URLS.night };
  return { id: 'bgm-garden', url: BGM_URLS.garden };
}

export interface ModeBest {
  score: number;
  stars: number;
  rating: number;
  plays: number;
}

export interface BestRecord {
  level: ModeBest;
  endless: ModeBest;
  daily: ModeBest & { dateKey: string };
  /** 各关最佳（下标 = 关卡索引，0..11） */
  levels: { score: number; stars: number; rating: number; timeMs: number }[];
}

export const PLATFORM_LEVEL_COUNT = 12;
const OPTIONS_KEY = 'hop-platform.options.v1';
const BEST_KEY = 'hop-platform.best.v1';

function emptyMode(): ModeBest {
  return { score: 0, stars: 0, rating: 0, plays: 0 };
}

function emptyLevel(): { score: number; stars: number; rating: number; timeMs: number } {
  return { score: 0, stars: 0, rating: 0, timeMs: 0 };
}

export function loadOptions(storage: SafeStorage): GameOptions {
  const raw = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
  const merged: GameOptions = { ...DEFAULT_OPTIONS };
  if (raw && typeof raw === 'object') {
    if (raw.lang === 'zh' || raw.lang === 'en') merged.lang = raw.lang;
    if (raw.quality === 'auto' || raw.quality === 'ultra' || raw.quality === 'high' || raw.quality === 'smooth') merged.quality = raw.quality;
    if (typeof raw.haptics === 'boolean') merged.haptics = raw.haptics;
    if (typeof raw.movingPlatforms === 'boolean') merged.movingPlatforms = raw.movingPlatforms;
    if (typeof raw.doubleJump === 'boolean') merged.doubleJump = raw.doubleJump;
    merged.endlessLives = pickChoice(raw.endlessLives, ENDLESS_LIVES_CHOICES, merged.endlessLives);
    if (typeof raw.startWorld === 'number' && Number.isFinite(raw.startWorld)) merged.startWorld = raw.startWorld;
  }
  return merged;
}

export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg || cfg.template !== 'hop-platform') return base;
  const o = cfg.options;
  return {
    ...base,
    movingPlatforms: typeof o.movingPlatforms === 'boolean' ? o.movingPlatforms : base.movingPlatforms,
    doubleJump: typeof o.doubleJump === 'boolean' ? o.doubleJump : base.doubleJump,
    endlessLives: pickChoice(o.endlessLives, ENDLESS_LIVES_CHOICES, base.endlessLives),
    startWorld: typeof o.startWorld === 'number' && Number.isFinite(o.startWorld) ? o.startWorld : base.startWorld,
  };
}

export function saveOptions(storage: SafeStorage, options: GameOptions): void {
  storage.setJson(OPTIONS_KEY, options);
}

export function loadBests(storage: SafeStorage): BestRecord {
  const raw = storage.getJson<Partial<BestRecord> | null>(BEST_KEY, null);
  const out: BestRecord = { level: emptyMode(), endless: emptyMode(), daily: { ...emptyMode(), dateKey: '' }, levels: Array.from({ length: PLATFORM_LEVEL_COUNT }, emptyLevel) };
  if (!raw || typeof raw !== 'object') return out;
  for (const mode of ['level', 'endless'] as const) {
    const r = raw[mode];
    if (r && typeof r === 'object') {
      out[mode] = {
        score: Math.max(0, Number(r.score) || 0),
        stars: Math.max(0, Number(r.stars) || 0),
        rating: Math.max(0, Math.min(3, Number(r.rating) || 0)),
        plays: Math.max(0, Number(r.plays) || 0),
      };
    }
  }
  const d = raw.daily;
  if (d && typeof d === 'object' && typeof d.dateKey === 'string') {
    out.daily = {
      score: Math.max(0, Number(d.score) || 0),
      stars: Math.max(0, Number(d.stars) || 0),
      rating: 0,
      plays: Math.max(0, Number(d.plays) || 0),
      dateKey: d.dateKey,
    };
  }
  if (Array.isArray(raw.levels)) {
    for (let i = 0; i < PLATFORM_LEVEL_COUNT; i += 1) {
      const r = raw.levels[i];
      if (r && typeof r === 'object') {
        out.levels[i] = {
          score: Math.max(0, Number(r.score) || 0),
          stars: Math.max(0, Number(r.stars) || 0),
          rating: Math.max(0, Math.min(3, Number(r.rating) || 0)),
          timeMs: Math.max(0, Number(r.timeMs) || 0),
        };
      }
    }
  }
  return out;
}

export function bestFor(bests: BestRecord, mode: HopMode, dateKey: string): ModeBest {
  if (mode === 'level') return bests.level;
  if (mode === 'endless') return bests.endless;
  return bests.daily.dateKey === dateKey ? bests.daily : emptyMode();
}

/** 写入一局结果，返回是否刷新最高分。 */
export function recordResult(
  storage: SafeStorage,
  mode: HopMode,
  score: number,
  stars: number,
  rating: number,
  timeMs: number,
  levelIndex: number,
  dateKey: string,
): { bests: BestRecord; isNewBest: boolean; best: ModeBest } {
  const bests = loadBests(storage);
  const s = Math.max(0, Math.round(score));
  const st = Math.max(0, Math.round(stars));
  const rt = Math.max(0, Math.min(3, Math.round(rating)));
  let isNewBest = false;
  if (mode === 'level') {
    const li = Math.max(0, Math.min(PLATFORM_LEVEL_COUNT - 1, levelIndex));
    const prevL = bests.levels[li];
    const improved = s > prevL.score;
    if (improved) bests.levels[li] = { score: s, stars: Math.max(prevL.stars, st), rating: Math.max(prevL.rating, rt), timeMs: prevL.timeMs > 0 && prevL.timeMs < timeMs ? prevL.timeMs : timeMs };
    const prev = bests.level;
    isNewBest = s > prev.score;
    bests.level = { score: Math.max(prev.score, s), stars: Math.max(prev.stars, st), rating: Math.max(prev.rating, rt), plays: prev.plays + 1 };
    storage.setJson(BEST_KEY, bests);
    return { bests, isNewBest, best: bests.level };
  }
  if (mode === 'endless') {
    const prev = bests.endless;
    isNewBest = s > prev.score;
    bests.endless = { score: Math.max(prev.score, s), stars: Math.max(prev.stars, st), rating: 0, plays: prev.plays + 1 };
    storage.setJson(BEST_KEY, bests);
    return { bests, isNewBest, best: bests.endless };
  }
  const prev = bests.daily.dateKey === dateKey ? bests.daily : { ...emptyMode(), dateKey };
  isNewBest = s > prev.score;
  bests.daily = { score: Math.max(prev.score, s), stars: Math.max(prev.stars, st), rating: 0, plays: prev.plays + 1, dateKey };
  storage.setJson(BEST_KEY, bests);
  return { bests, isNewBest, best: bests.daily };
}