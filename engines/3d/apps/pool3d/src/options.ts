// pool3d 本地选项 / 进度 / 资产 URL 常量（存储键统一 pool3d.* 前缀，避免与同源其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import { POOL_THEMES, type PoolMode, type ThemeId } from '@games3d/kernel-pool3d';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';
export type GuideSetting = 'full' | 'short' | 'off';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** Studio 白标玩法参数（createWhitelabelRuntime / Studio 导出注入）。 */
  timedSeconds: number;
  shotLimit: number;
  guide: GuideSetting;
  fastBreak: boolean;
}

export const DEFAULT_OPTIONS: GameOptions = {
  lang: 'zh',
  quality: 'auto',
  haptics: true,
  timedSeconds: 90,
  shotLimit: 24,
  guide: 'full',
  fastBreak: false,
};

export const THEME_IDS: readonly ThemeId[] = POOL_THEMES;
export const MODE_IDS: readonly PoolMode[] = ['clear', 'timed', 'daily'];

export const MODEL_IDS: readonly string[] = ['table', 'env-classic', 'env-neon', 'env-royal', 'cue', 'rack', 'chalk', 'trophy'];

export function modelUrl(id: string): string {
  return `./assets/models/${id}.glb`;
}

export function ballTextureUrl(id: number): string {
  return `./assets/textures/ball-${id}.png`;
}

export interface ThemeTextures {
  cloth: string;
  clothNormal: string;
  wood: string;
  woodNormal: string;
  floor: string;
  floorNormal: string;
  wall: string;
  wallNormal: string;
  art: string;
}

export const THEME_TEXTURES: Record<ThemeId, ThemeTextures> = {
  classic: tx('classic'),
  neon: tx('neon'),
  royal: tx('royal'),
};

function tx(theme: ThemeId): ThemeTextures {
  const base = `./assets/textures/tex-pool3d-${theme}`;
  return {
    cloth: `${base}-cloth.jpg`,
    clothNormal: `${base}-cloth-normal.jpg`,
    wood: `${base}-wood.jpg`,
    woodNormal: `${base}-wood-normal.jpg`,
    floor: `${base}-floor.jpg`,
    floorNormal: `${base}-floor-normal.jpg`,
    wall: `${base}-wall.jpg`,
    wallNormal: `${base}-wall-normal.jpg`,
    art: `./assets/textures/tex-pool3d-art-${theme}.jpg`,
  };
}

export const BGM_URLS: Record<ThemeId, string> = {
  classic: './assets/audio/bgm-classic.mp3',
  neon: './assets/audio/bgm-neon.mp3',
  royal: './assets/audio/bgm-royal.mp3',
};

/** 1.2.0-β/rc 素材库自选配乐：Studio 导出勾选其它 BGM 时，文件固定打包为 ./assets/audio/bgm/studio-selected.mp3。 */
export const STUDIO_SELECTED_BGM_URL = './assets/audio/bgm/studio-selected.mp3';
let studioSelectedBgmUrl: string | undefined;
/** 由 main 在启动时按白标配置 assets.bgm 调用；设置后各 bgmForX 统一返回选中曲目。 */
export function setStudioSelectedBgmUrl(url?: string): void {
  studioSelectedBgmUrl = url;
}

export function bgmForTheme(theme: ThemeId): { id: string; url: string } {
  if (studioSelectedBgmUrl) return { id: 'bgm-studio-selected', url: studioSelectedBgmUrl };
  return { id: `bgm-${theme}`, url: BGM_URLS[theme] };
}

export interface ModeBest {
  stars: number;
  score: number;
  plays: number;
}

export interface TimedBest {
  score: number;
  balls: number;
  plays: number;
}

export interface DailyBest {
  dateKey: string;
  balls: number;
  score: number;
  stars: number;
  plays: number;
}

export interface ProgressRecord {
  clear: ModeBest;
  timed: TimedBest;
  daily: DailyBest;
}

export function emptyProgress(): ProgressRecord {
  return {
    clear: { stars: 0, score: 0, plays: 0 },
    timed: { score: 0, balls: 0, plays: 0 },
    daily: { dateKey: '', balls: 0, score: 0, stars: 0, plays: 0 },
  };
}

const OPTIONS_KEY = 'pool3d.options.v1';
const PROGRESS_KEY = 'pool3d.progress.v1';

export function loadOptions(storage: SafeStorage): GameOptions {
  const raw = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
  const merged: GameOptions = { ...DEFAULT_OPTIONS };
  if (raw && typeof raw === 'object') {
    if (raw.lang === 'zh' || raw.lang === 'en') merged.lang = raw.lang;
    if (raw.quality === 'auto' || raw.quality === 'ultra' || raw.quality === 'high' || raw.quality === 'smooth') merged.quality = raw.quality;
    if (typeof raw.haptics === 'boolean') merged.haptics = raw.haptics;
    const rawGuide = (raw as Record<string, unknown>).guide;
    if (rawGuide === 'full' || rawGuide === 'short' || rawGuide === 'off') merged.guide = rawGuide;
  }
  return merged;
}

export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg || cfg.template !== 'pool3d') return base;
  const o = cfg.options as Record<string, unknown>;
  const timed = Number(o.timedSeconds);
  const limit = Number(o.shotLimit);
  const guide = o.guide;
  return {
    ...base,
    timedSeconds: [60, 75, 90, 120].includes(timed) ? timed : base.timedSeconds,
    shotLimit: [16, 20, 24, 30].includes(limit) ? limit : base.shotLimit,
    guide: guide === 'full' || guide === 'short' || guide === 'off' ? guide : base.guide,
    fastBreak: typeof o.fastBreak === 'boolean' ? o.fastBreak : base.fastBreak,
  };
}

export function saveOptions(storage: SafeStorage, options: GameOptions): void {
  storage.setJson(OPTIONS_KEY, options);
}

export function loadProgress(storage: SafeStorage): ProgressRecord {
  const raw = storage.getJson<Partial<ProgressRecord>>(PROGRESS_KEY, {});
  const out = emptyProgress();
  if (raw && typeof raw === 'object') {
    if (raw.clear && typeof raw.clear === 'object') {
      const b = raw.clear as Partial<ModeBest>;
      out.clear = {
        stars: Math.max(0, Math.min(3, Math.round(Number(b.stars) || 0))),
        score: Math.max(0, Math.round(Number(b.score) || 0)),
        plays: Math.max(0, Math.round(Number(b.plays) || 0)),
      };
    }
    if (raw.timed && typeof raw.timed === 'object') {
      const b = raw.timed as Partial<TimedBest>;
      out.timed = {
        score: Math.max(0, Math.round(Number(b.score) || 0)),
        balls: Math.max(0, Math.round(Number(b.balls) || 0)),
        plays: Math.max(0, Math.round(Number(b.plays) || 0)),
      };
    }
    if (raw.daily && typeof raw.daily === 'object') {
      const d = raw.daily as Partial<DailyBest>;
      out.daily = {
        dateKey: typeof d.dateKey === 'string' ? d.dateKey : '',
        balls: Math.max(0, Math.round(Number(d.balls) || 0)),
        score: Math.max(0, Math.round(Number(d.score) || 0)),
        stars: Math.max(0, Math.min(3, Math.round(Number(d.stars) || 0))),
        plays: Math.max(0, Math.round(Number(d.plays) || 0)),
      };
    }
  }
  return out;
}

export function saveProgress(storage: SafeStorage, progress: ProgressRecord): void {
  storage.setJson(PROGRESS_KEY, progress);
}

export interface RunRecordInput {
  mode: PoolMode;
  theme: ThemeId;
  dateKey?: string | null;
  won: boolean;
  stars: number;
  score: number;
  ballsPocketed: number;
}

/** 写回最佳成绩：清台记录最高星级/分数；限时记录最高分/进球数；每日按 dateKey 记录当日最佳。 */
export function recordRun(progress: ProgressRecord, run: RunRecordInput): { newBest: boolean } {
  let newBest = false;
  if (run.mode === 'clear' || run.mode === 'daily') {
    if (run.mode === 'clear') {
      const cur = progress.clear;
      if ((run.won && (run.stars > cur.stars || run.score > cur.score)) || (!cur.plays && run.score > cur.score)) newBest = true;
      if (run.won) {
        cur.stars = Math.max(cur.stars, run.stars);
        cur.score = Math.max(cur.score, run.score);
      }
      cur.plays += 1;
    } else {
      const key = run.dateKey ?? '';
      const cur = progress.daily.dateKey === key ? progress.daily : { dateKey: key, balls: 0, score: 0, stars: 0, plays: 0 };
      if (run.score > cur.score || (run.won && run.stars > cur.stars) || (run.won && cur.stars === 0)) newBest = true;
      cur.score = Math.max(cur.score, run.score);
      cur.balls = Math.max(cur.balls, run.ballsPocketed);
      if (run.won) cur.stars = Math.max(cur.stars, run.stars);
      cur.plays += 1;
      progress.daily = cur;
    }
  } else {
    const cur = progress.timed;
    if (run.score > cur.score || run.ballsPocketed > cur.balls) newBest = true;
    cur.score = Math.max(cur.score, run.score);
    cur.balls = Math.max(cur.balls, run.ballsPocketed);
    cur.plays += 1;
  }
  return { newBest };
}
