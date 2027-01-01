// bowling 本地选项 / 纪录 / 资产 URL 常量（所有存储读写都经 SafeStorage，键统一 bowling.* 前缀，避免与同源其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import type { BowlingGuideKey, BowlingHookKey, BowlingMode, BowlingSpeedKey, BowlingLane } from '@games3d/kernel-bowling';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';
export type ThemeId = 'neon' | 'wood' | 'space';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** Studio 玩法参数（白标运行时注入；设置面板不暴露） */
  timedSeconds: number;
  hook: BowlingHookKey;
  speed: BowlingSpeedKey;
  guide: BowlingGuideKey;
}

export const TIMED_SECONDS_CHOICES = [45, 60, 90] as const;
export const HOOK_CHOICES: readonly BowlingHookKey[] = ['low', 'std', 'high'];
export const SPEED_CHOICES: readonly BowlingSpeedKey[] = ['relaxed', 'std', 'fast'];
export const GUIDE_CHOICES: readonly BowlingGuideKey[] = ['full', 'short', 'off'];

export const DEFAULT_OPTIONS: GameOptions = { lang: 'zh', quality: 'auto', haptics: true, timedSeconds: 60, hook: 'std', speed: 'std', guide: 'full' };

export const MODEL_IDS = ['ball', 'pin', 'guide-dot', 'aim-arrow', 'lane', 'env-neon', 'env-wood', 'env-space'] as const;
export type ModelId = (typeof MODEL_IDS)[number];

export const ENV_MODEL_IDS: readonly ModelId[] = ['env-neon', 'env-wood', 'env-space'];
export const THEME_IDS: readonly ThemeId[] = ['neon', 'wood', 'space'];
export const THEME_SLUGS: readonly string[] = ['neon', 'wood', 'space'];

export function modelUrl(id: ModelId): string {
  return `./assets/models/${id}.glb`;
}

export function laneTextureUrl(theme: ThemeId): string {
  return `./assets/textures/tex-bowling-lane-${theme}.jpg`;
}

export function laneNormalUrl(theme: ThemeId): string {
  return `./assets/textures/tex-bowling-lane-${theme}-normal.jpg`;
}

export const BGM_URLS = {
  neon: './assets/audio/bgm-neon-strike.mp3',
  wood: './assets/audio/bgm-wood-lounge.mp3',
  space: './assets/audio/bgm-space-orbit.mp3',
} as const;

export function themeOfLane(lane: number): ThemeId {
  return lane === 1 ? 'wood' : lane === 2 ? 'space' : 'neon';
}

/** 1.2.0-β/rc 素材库自选配乐：Studio 导出勾选其它 BGM 时，文件固定打包为 ./assets/audio/bgm/studio-selected.mp3。 */
export const STUDIO_SELECTED_BGM_URL = './assets/audio/bgm/studio-selected.mp3';
let studioSelectedBgmUrl: string | undefined;
/** 由 main 在启动时按白标配置 assets.bgm 调用；设置后各 bgmForX 统一返回选中曲目。 */
export function setStudioSelectedBgmUrl(url?: string): void {
  studioSelectedBgmUrl = url;
}

export function bgmForLane(lane: number): { id: string; url: string } {
  if (studioSelectedBgmUrl) return { id: 'bgm-studio-selected', url: studioSelectedBgmUrl };
  const t = themeOfLane(lane);
  return { id: `bgm-${t}`, url: BGM_URLS[t] };
}

export interface ModeBest {
  score: number;
  stars: number;
  strikes: number;
  plays: number;
}

export interface BestRecord {
  classic: ModeBest;
  timed: ModeBest;
  daily: ModeBest & { dateKey: string };
}

const OPTIONS_KEY = 'bowling.options.v1';
const BEST_KEY = 'bowling.best.v1';

function pickChoice<T>(v: unknown, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly unknown[]).includes(v) ? (v as T) : fallback;
}

function emptyMode(): ModeBest {
  return { score: 0, stars: 0, strikes: 0, plays: 0 };
}

export function loadOptions(storage: SafeStorage): GameOptions {
  const raw = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
  const merged: GameOptions = { ...DEFAULT_OPTIONS };
  if (raw && typeof raw === 'object') {
    if (raw.lang === 'zh' || raw.lang === 'en') merged.lang = raw.lang;
    if (raw.quality === 'auto' || raw.quality === 'ultra' || raw.quality === 'high' || raw.quality === 'smooth') merged.quality = raw.quality;
    if (typeof raw.haptics === 'boolean') merged.haptics = raw.haptics;
    merged.timedSeconds = pickChoice(Number(raw.timedSeconds), TIMED_SECONDS_CHOICES, merged.timedSeconds);
    merged.hook = pickChoice(raw.hook, HOOK_CHOICES, merged.hook);
    merged.speed = pickChoice(raw.speed, SPEED_CHOICES, merged.speed);
    merged.guide = pickChoice(raw.guide, GUIDE_CHOICES, merged.guide);
  }
  return merged;
}

export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg || cfg.template !== 'bowling') return base;
  const o = cfg.options;
  return {
    ...base,
    timedSeconds: pickChoice(Number(o.timedSeconds), TIMED_SECONDS_CHOICES, base.timedSeconds),
    hook: pickChoice(o.hook, HOOK_CHOICES, base.hook),
    speed: pickChoice(o.speed, SPEED_CHOICES, base.speed),
    guide: pickChoice(o.guide, GUIDE_CHOICES, base.guide),
  };
}

export function saveOptions(storage: SafeStorage, options: GameOptions): void {
  storage.setJson(OPTIONS_KEY, options);
}

export function loadBests(storage: SafeStorage): BestRecord {
  const raw = storage.getJson<Partial<BestRecord> | null>(BEST_KEY, null);
  const out: BestRecord = { classic: emptyMode(), timed: emptyMode(), daily: { ...emptyMode(), dateKey: '' } };
  if (!raw || typeof raw !== 'object') return out;
  for (const mode of ['classic', 'timed'] as const) {
    const r = raw[mode];
    if (r && typeof r === 'object') {
      out[mode] = {
        score: Math.max(0, Number(r.score) || 0),
        stars: Math.max(0, Math.min(3, Number(r.stars) || 0)),
        strikes: Math.max(0, Number(r.strikes) || 0),
        plays: Math.max(0, Number(r.plays) || 0),
      };
    }
  }
  const d = raw.daily;
  if (d && typeof d === 'object' && typeof d.dateKey === 'string') {
    out.daily = {
      score: Math.max(0, Number(d.score) || 0),
      stars: Math.max(0, Math.min(3, Number(d.stars) || 0)),
      strikes: Math.max(0, Number(d.strikes) || 0),
      plays: Math.max(0, Number(d.plays) || 0),
      dateKey: d.dateKey,
    };
  }
  return out;
}

export function bestFor(bests: BestRecord, mode: BowlingMode, dateKey: string): ModeBest {
  if (mode === 'classic') return bests.classic;
  if (mode === 'timed') return bests.timed;
  return bests.daily.dateKey === dateKey ? bests.daily : emptyMode();
}

export function recordResult(
  storage: SafeStorage,
  mode: BowlingMode,
  score: number,
  stars: number,
  strikes: number,
  dateKey: string,
): { bests: BestRecord; isNewBest: boolean; best: ModeBest } {
  const bests = loadBests(storage);
  const s = Math.max(0, Math.round(score));
  const st = Math.max(0, Math.min(3, Math.round(stars)));
  const sk = Math.max(0, Math.round(strikes));
  let isNewBest = false;
  if (mode === 'classic' || mode === 'timed') {
    const prev = bests[mode];
    isNewBest = prev.plays === 0 ? s > 0 : s > prev.score;
    bests[mode] = { score: Math.max(prev.score, s), stars: Math.max(prev.stars, st), strikes: Math.max(prev.strikes, sk), plays: prev.plays + 1 };
    storage.setJson(BEST_KEY, bests);
    return { bests, isNewBest, best: bests[mode] };
  }
  const prev = bests.daily.dateKey === dateKey ? bests.daily : { ...emptyMode(), dateKey };
  isNewBest = s > prev.score;
  bests.daily = { score: Math.max(prev.score, s), stars: Math.max(prev.stars, st), strikes: Math.max(prev.strikes, sk), plays: prev.plays + 1, dateKey };
  storage.setJson(BEST_KEY, bests);
  return { bests, isNewBest, best: bests.daily };
}

export function laneIndexFromTheme(t: ThemeId): BowlingLane {
  return t === 'wood' ? 1 : t === 'space' ? 2 : 0;
}