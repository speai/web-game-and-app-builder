// hoops 本地选项 / 纪录 / 资产 URL 常量（所有存储读写都经 SafeStorage，键统一 hoops.* 前缀，避免与同源其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import type { HoopsMode } from '@games3d/kernel-hoops';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** Studio 玩法参数（白标运行时注入；设置面板不暴露） */
  moving: boolean;
  classicSeconds: number;
  streakLives: number;
  goldenEvery: number;
}

export const CLASSIC_SECONDS_CHOICES = [30, 45, 60, 90] as const;
export const STREAK_LIVES_CHOICES = [2, 3, 5] as const;
export const GOLDEN_EVERY_CHOICES = [0, 3, 5, 7] as const;

function pickChoice<T extends number>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'number' && (allowed as readonly number[]).includes(v) ? (v as T) : fallback;
}

export const DEFAULT_OPTIONS: GameOptions = { lang: 'zh', quality: 'auto', haptics: true, moving: true, classicSeconds: 60, streakLives: 3, goldenEvery: 5 };

export const MODEL_IDS = ['ball', 'guide-dot', 'target-ring', 'hoop', 'env-street', 'env-park', 'env-beach'] as const;
export type ModelId = (typeof MODEL_IDS)[number];

/** 三场景 id（数组下标 = 内核里的 court 0..2）。 */
export const ENV_MODEL_IDS: readonly ModelId[] = ['env-street', 'env-park', 'env-beach'];

export function modelUrl(id: ModelId): string {
  return `./assets/models/${id}.glb`;
}

export const BGM_URLS = {
  street: './assets/audio/bgm-street-neon.mp3',
  park: './assets/audio/bgm-park-carnival.mp3',
  beach: './assets/audio/bgm-beach-sunset.mp3',
} as const;

/** 场地 → BGM（街头霓虹 / 游乐园嘉年华 / 海滩日落各一首原创循环曲）。 */
/** 1.2.0-β/rc 素材库自选配乐：Studio 导出勾选其它 BGM 时，文件固定打包为 ./assets/audio/bgm/studio-selected.mp3。 */
export const STUDIO_SELECTED_BGM_URL = './assets/audio/bgm/studio-selected.mp3';
let studioSelectedBgmUrl: string | undefined;
/** 由 main 在启动时按白标配置 assets.bgm 调用；设置后各 bgmForX 统一返回选中曲目。 */
export function setStudioSelectedBgmUrl(url?: string): void {
  studioSelectedBgmUrl = url;
}

export function bgmForCourt(court: number): { id: string; url: string } {
  if (studioSelectedBgmUrl) return { id: 'bgm-studio-selected', url: studioSelectedBgmUrl };
  if (court === 1) return { id: 'bgm-park-carnival', url: BGM_URLS.park };
  if (court === 2) return { id: 'bgm-beach-sunset', url: BGM_URLS.beach };
  return { id: 'bgm-street-neon', url: BGM_URLS.street };
}

export interface ModeBest {
  score: number;
  stars: number;
  combo: number;
  plays: number;
}

export interface BestRecord {
  classic: ModeBest;
  streak: ModeBest;
  daily: ModeBest & { dateKey: string };
}

const OPTIONS_KEY = 'hoops.options.v1';
const BEST_KEY = 'hoops.best.v1';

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
    if (typeof raw.moving === 'boolean') merged.moving = raw.moving;
    merged.classicSeconds = pickChoice(raw.classicSeconds, CLASSIC_SECONDS_CHOICES, merged.classicSeconds);
    merged.streakLives = pickChoice(raw.streakLives, STREAK_LIVES_CHOICES, merged.streakLives);
    merged.goldenEvery = pickChoice(raw.goldenEvery, GOLDEN_EVERY_CHOICES, merged.goldenEvery);
  }
  return merged;
}

export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg || cfg.template !== 'hoops') return base;
  const o = cfg.options;
  return {
    ...base,
    moving: typeof o.moving === 'boolean' ? o.moving : base.moving,
    classicSeconds: pickChoice(o.classicSeconds, CLASSIC_SECONDS_CHOICES, base.classicSeconds),
    streakLives: pickChoice(o.streakLives, STREAK_LIVES_CHOICES, base.streakLives),
    goldenEvery: pickChoice(o.goldenEvery, GOLDEN_EVERY_CHOICES, base.goldenEvery),
  };
}

export function saveOptions(storage: SafeStorage, options: GameOptions): void {
  storage.setJson(OPTIONS_KEY, options);
}

export function loadBests(storage: SafeStorage): BestRecord {
  const raw = storage.getJson<Partial<BestRecord> | null>(BEST_KEY, null);
  const out: BestRecord = { classic: emptyMode(), streak: emptyMode(), daily: { ...emptyMode(), dateKey: '' } };
  if (!raw || typeof raw !== 'object') return out;
  for (const mode of ['classic', 'streak'] as const) {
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
export function bestFor(bests: BestRecord, mode: HoopsMode, dateKey: string): ModeBest {
  if (mode === 'classic') return bests.classic;
  if (mode === 'streak') return bests.streak;
  return bests.daily.dateKey === dateKey ? bests.daily : emptyMode();
}

/** 写入一局结果，返回是否刷新最高分。 */
export function recordResult(
  storage: SafeStorage,
  mode: HoopsMode,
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
  if (mode === 'classic' || mode === 'streak') {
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