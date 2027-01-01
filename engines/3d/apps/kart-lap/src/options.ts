// kart-lap 本地选项 / 存档 / 资产 URL 常量（存储键统一 kartlap.* 前缀，避免与同源其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import type { KartMode, KartTrackId, RaceResult } from '@games3d/kernel-kart-lap';
import { KART_TRACKS } from '@games3d/kernel-kart-lap';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** 转向辅助：松开方向键时轻微回正，并放宽入弯转向（Studio 白标可关）。 */
  assist: boolean;
  /** 主菜单默认模式（Studio「起始模式」）。 */
  mode: KartMode;
  /** 主菜单默认选中的赛道（Studio「默认赛道」）。 */
  track: KartTrackId;
  sound: boolean;
  volume: number;
}

export const DEFAULT_OPTIONS: GameOptions = {
  lang: 'zh',
  quality: 'auto',
  haptics: true,
  assist: true,
  mode: 'time',
  track: 'coast',
  sound: true,
  volume: 0.8,
};

export const MODE_IDS: readonly KartMode[] = ['time', 'cup', 'daily'];
export const QUALITY_IDS: readonly QualitySetting[] = ['auto', 'ultra', 'high', 'smooth'];
export const MODEL_IDS: readonly string[] = [
  'kart', 'start-arch', 'grandstand', 'palm', 'lighthouse', 'beach-umbrella', 'surfboard', 'cone', 'tire-stack',
  'neon-tower-a', 'neon-tower-b', 'neon-arch', 'streetlight', 'holo-sign',
  'snow-pine', 'snow-rock', 'snow-crystal', 'snow-lodge', 'snowman', 'flag', 'billboard', 'mountain',
];

export const TRACK_IDS: readonly KartTrackId[] = KART_TRACKS;

export function modelUrl(id: string): string {
  return `./assets/models/${id}.glb`;
}

export function skyTextureUrl(theme: KartTrackId): string {
  return `./assets/textures/tex-kartlap-sky-${theme}.jpg`;
}

export function roadTextureUrl(theme: KartTrackId): string {
  return `./assets/textures/tex-kartlap-road-${theme}.jpg`;
}

export function roadNormalUrl(theme: KartTrackId): string {
  return `./assets/textures/tex-kartlap-road-${theme}-normal.jpg`;
}

export function bannerTextureUrl(theme: KartTrackId): string {
  return `./assets/textures/tex-kartlap-banner-${theme}.jpg`;
}

/** 单文件导出（file://）下，把 ./assets/** 图片 / 音频路径解析成内联 data URI；普通部署原样返回。 */
export function assetUrl(url: string): string {
  const fn = typeof window !== 'undefined'
    ? (window as unknown as { __G3D_SINGLE_ASSET_URI__?: (u: string) => string }).__G3D_SINGLE_ASSET_URI__
    : undefined;
  if (typeof fn !== 'function') return url;
  try {
    return fn(url) || url;
  } catch {
    return url;
  }
}

export const BGM_BY_TRACK: Record<KartTrackId, string> = {
  coast: 'bgm-coast-breeze',
  neon: 'bgm-neon-pulse',
  snow: 'bgm-frost-drift',
};

export function bgmUrl(track: KartTrackId): string {
  return `./assets/audio/${BGM_BY_TRACK[track]}.mp3`;
}

export const CUE_FILES: Record<string, string> = {
  countdown: './assets/audio/sfx-countdown.mp3',
  go: './assets/audio/sfx-go.mp3',
  lap: './assets/audio/sfx-lap.mp3',
  'final-lap': './assets/audio/sfx-final-lap.mp3',
  boost: './assets/audio/sfx-boost.mp3',
  drift: './assets/audio/sfx-drift.mp3',
  'drift-boost': './assets/audio/sfx-drift-boost.mp3',
  wall: './assets/audio/sfx-wall.mp3',
  bump: './assets/audio/sfx-bump.mp3',
  engine: './assets/audio/sfx-engine.mp3',
  win: './assets/audio/sfx-win.mp3',
  lose: './assets/audio/sfx-lose.mp3',
  'ui-tap': './assets/audio/sfx-ui-tap.mp3',
  'ui-confirm': './assets/audio/sfx-ui-confirm.mp3',
  'ui-cancel': './assets/audio/sfx-ui-cancel.mp3',
  star: './assets/audio/sfx-star.mp3',
};

// ---------------------------------------------------------------------------- 选项 / 存档

const OPTIONS_KEY = 'kartlap.options.v1';
const SAVE_KEY = 'kartlap.save.v1';

export function loadOptions(storage: SafeStorage): GameOptions {
  try {
    const p = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
    if (!p || typeof p !== 'object') return { ...DEFAULT_OPTIONS };
    return {
      lang: p.lang === 'en' ? 'en' : 'zh',
      quality: QUALITY_IDS.includes(p.quality as QualitySetting) ? (p.quality as QualitySetting) : 'auto',
      haptics: p.haptics !== false,
      assist: p.assist !== false,
      mode: MODE_IDS.includes(p.mode as KartMode) ? (p.mode as KartMode) : 'time',
      track: TRACK_IDS.includes(p.track as KartTrackId) ? (p.track as KartTrackId) : 'coast',
      sound: p.sound !== false,
      volume: typeof p.volume === 'number' && Number.isFinite(p.volume) ? Math.max(0, Math.min(1, p.volume)) : 0.8,
    };
  } catch {
    return { ...DEFAULT_OPTIONS };
  }
}

export function saveOptions(storage: SafeStorage, opts: GameOptions): void {
  try {
    storage.setJson(OPTIONS_KEY, opts);
  } catch {
    /* ignore */
  }
}

/** 白标配置覆盖：模板选项只覆盖显式给出的字段（mode / track / haptics / assist）。 */
export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg) return base;
  const o = cfg.options ?? {};
  const out: GameOptions = { ...base };
  if (MODE_IDS.includes(o.mode as KartMode)) out.mode = o.mode as KartMode;
  if (TRACK_IDS.includes(o.track as KartTrackId)) out.track = o.track as KartTrackId;
  if (typeof o.haptics === 'boolean') out.haptics = o.haptics;
  if (typeof o.assist === 'boolean') out.assist = o.assist;
  return out;
}

export interface TrackRecord {
  bestTime: number;
  bestLap: number;
  stars: number;
  score: number;
}

export interface KartSave {
  tracks: Partial<Record<KartTrackId, TrackRecord>>;
  cup: { points: number; stars: number; score: number } | null;
  daily: { dateKey: string; trackId: KartTrackId; stars: number; score: number; time: number } | null;
  plays: number;
}

export function emptySave(): KartSave {
  return { tracks: {}, cup: null, daily: null, plays: 0 };
}

export function loadSave(storage: SafeStorage): KartSave {
  try {
    const p = storage.getJson<Partial<KartSave>>(SAVE_KEY, {});
    if (!p || typeof p !== 'object') return emptySave();
    const tracks: Partial<Record<KartTrackId, TrackRecord>> = {};
    for (const id of TRACK_IDS) {
      const r = p.tracks?.[id];
      if (r && Number.isFinite(r.bestTime) && r.bestTime > 0) {
        tracks[id] = {
          bestTime: r.bestTime,
          bestLap: Number.isFinite(r.bestLap) ? r.bestLap : r.bestTime,
          stars: Math.max(0, Math.min(3, Math.round(r.stars || 0))),
          score: Math.round(r.score || 0),
        };
      }
    }
    return {
      tracks,
      cup: p.cup && Number.isFinite(p.cup.points) ? { points: p.cup.points, stars: p.cup.stars || 0, score: p.cup.score || 0 } : null,
      daily: p.daily && typeof p.daily.dateKey === 'string' ? p.daily : null,
      plays: typeof p.plays === 'number' && p.plays >= 0 ? Math.floor(p.plays) : 0,
    };
  } catch {
    return emptySave();
  }
}

export function saveProgress(storage: SafeStorage, save: KartSave): void {
  try {
    // 紧凑结构，≤ 4KB
    storage.setJson(SAVE_KEY, { v: 1, tracks: save.tracks, cup: save.cup, daily: save.daily, plays: save.plays });
  } catch {
    /* ignore */
  }
}

export interface RecordOutcome {
  save: KartSave;
  newBestTime: boolean;
  newBestLap: boolean;
  newBestCup: boolean;
  newDailyBest: boolean;
}

/** 把一场结算写入存档（不修改入参，返回新存档与破纪录标记）。 */
export function recordResult(prev: KartSave, result: RaceResult): RecordOutcome {
  const save: KartSave = {
    tracks: { ...prev.tracks },
    cup: prev.cup ? { ...prev.cup } : null,
    daily: prev.daily ? { ...prev.daily } : null,
    plays: prev.plays + 1,
  };
  let newBestTime = false;
  let newBestLap = false;
  let newBestCup = false;
  let newDailyBest = false;
  if (!result.quit) {
    const old = save.tracks[result.trackId];
    if (result.mode === 'time') {
      if (!old || result.totalTime < old.bestTime) {
        newBestTime = true;
        save.tracks[result.trackId] = {
          bestTime: result.totalTime,
          bestLap: old ? Math.min(old.bestLap, result.bestLap || result.totalTime) : result.bestLap || result.totalTime,
          stars: Math.max(old?.stars ?? 0, result.stars),
          score: Math.max(old?.score ?? 0, result.score),
        };
      } else if (result.bestLap > 0 && result.bestLap < old.bestLap) {
        newBestLap = true;
        save.tracks[result.trackId] = { ...old, bestLap: result.bestLap, stars: Math.max(old.stars, result.stars), score: Math.max(old.score, result.score) };
      } else {
        save.tracks[result.trackId] = { ...old, stars: Math.max(old.stars, result.stars), score: Math.max(old.score, result.score) };
      }
    }
    if (result.mode === 'cup' && result.cupDone) {
      const c = save.cup;
      if (!c || result.cupTotal! > c.points || (result.cupTotal === c.points && result.score > c.score)) {
        newBestCup = true;
        save.cup = { points: result.cupTotal ?? 0, stars: result.stars, score: result.score };
      }
    }
    if (result.mode === 'daily' && result.dateKey) {
      const d = save.daily;
      if (!d || d.dateKey !== result.dateKey || result.score > d.score) {
        newDailyBest = true;
        save.daily = { dateKey: result.dateKey, trackId: result.trackId, stars: result.stars, score: result.score, time: result.totalTime };
      }
    }
  }
  return { save, newBestTime, newBestLap, newBestCup, newDailyBest };
}

export function starsRuleText(lang: Lang): string {
  return lang === 'zh' ? '漂移蓄力 · 松手小喷 · 踩加速带' : 'Hold drift to charge · release to boost · hit boost pads';
}