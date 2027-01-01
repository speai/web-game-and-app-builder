// diorama 本地选项 / 纪录 / 资产 URL 常量（存储键统一 diorama.* 前缀，避免与其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import { DIORAMA_ITEMS, DIORAMA_SIZES, DIORAMA_THEME_COUNT } from '@games3d/kernel-diorama';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** Studio 玩法参数：昼夜是否自动流转（现实 96 秒 = 一天） */
  autoCycle: boolean;
  /** Studio 玩法参数：移轴景深（让沙盘看起来像微缩模型） */
  tiltShift: boolean;
  /** Studio 玩法参数：自由沙盘 / 主题挑战的格子边长 7 / 9 / 11 */
  gridSize: number;
  /** Studio 玩法参数：新开一局时的起始时刻（小时，0..24） */
  startTime: number;
}

export const GRID_SIZE_CHOICES = [7, 9, 11] as const;
export const START_TIME_CHOICES = [9.5, 15, 20] as const;

function pickChoice<T extends number>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'number' && (allowed as readonly number[]).includes(v) ? (v as T) : fallback;
}

function pickBool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

export const DEFAULT_OPTIONS: GameOptions = {
  lang: 'zh',
  quality: 'auto',
  haptics: true,
  autoCycle: true,
  tiltShift: true,
  gridSize: 9,
  startTime: 9.5,
};

export const MODEL_IDS = [
  'base-island',
  'tile-grass',
  'tile-sand',
  'tile-water',
  'tile-rock',
  'tile-path',
  ...DIORAMA_ITEMS.map((d) => d.id),
] as const;
export type ModelId = (typeof MODEL_IDS)[number];

export function modelUrl(id: ModelId): string {
  return `./assets/models/${id}.glb`;
}

export const BGM_URLS = {
  isle: './assets/audio/bgm/bgm-isle.mp3',
  dusk: './assets/audio/bgm/bgm-dusk.mp3',
  daily: './assets/audio/bgm/bgm-daily.mp3',
} as const;

/** 模式 → BGM：自由沙盘（白天）用 bgm-isle、傍晚/入夜切 bgm-dusk、每日主题与主题挑战用 bgm-daily。 */
/** 1.2.0-β/rc 素材库自选配乐：Studio 导出勾选其它 BGM 时，文件固定打包为 ./assets/audio/bgm/studio-selected.mp3。 */
export const STUDIO_SELECTED_BGM_URL = './assets/audio/bgm/studio-selected.mp3';
let studioSelectedBgmUrl: string | undefined;
/** 由 main 在启动时按白标配置 assets.bgm 调用；设置后各 bgmForX 统一返回选中曲目。 */
export function setStudioSelectedBgmUrl(url?: string): void {
  studioSelectedBgmUrl = url;
}

export function bgmFor(mode: 'free' | 'daily' | 'theme', timeOfDay: number): { id: string; url: string } {
  if (studioSelectedBgmUrl) return { id: 'bgm-studio-selected', url: studioSelectedBgmUrl };
  if (mode === 'daily' || mode === 'theme') return { id: 'bgm-daily', url: BGM_URLS.daily };
  const night = timeOfDay >= 18.5 || timeOfDay < 5.5;
  return night ? { id: 'bgm-dusk', url: BGM_URLS.dusk } : { id: 'bgm-isle', url: BGM_URLS.isle };
}

export interface DailyBest {
  /** 最近一次达标的每日主题日期键（YYYY-MM-DD） */
  lastDay: string;
  streak: number;
  bestStreak: number;
  done: number;
  bestScore: number;
}

export interface BestRecord {
  daily: DailyBest;
  /** 12 个主题模板各自的最好成绩（下标 = 模板下标） */
  themes: number[];
  /** 自由沙盘的历史最高评分 */
  freeBest: number;
}

export { DIORAMA_SIZES, DIORAMA_THEME_COUNT };

const OPTIONS_KEY = 'diorama.options.v1';
const BEST_KEY = 'diorama.best.v1';
export const SAVE_KEY = 'diorama.save.v1';
export const PHOTO_WATERMARK_KEY = 'diorama.watermark.v1';

export function loadOptions(storage: SafeStorage): GameOptions {
  const raw = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
  const merged: GameOptions = { ...DEFAULT_OPTIONS };
  if (raw && typeof raw === 'object') {
    if (raw.lang === 'zh' || raw.lang === 'en') merged.lang = raw.lang;
    if (raw.quality === 'auto' || raw.quality === 'ultra' || raw.quality === 'high' || raw.quality === 'smooth') merged.quality = raw.quality;
    merged.haptics = pickBool(raw.haptics, merged.haptics);
    merged.autoCycle = pickBool(raw.autoCycle, merged.autoCycle);
    merged.tiltShift = pickBool(raw.tiltShift, merged.tiltShift);
    merged.gridSize = pickChoice(raw.gridSize, GRID_SIZE_CHOICES, merged.gridSize);
    merged.startTime = pickChoice(raw.startTime, START_TIME_CHOICES, merged.startTime);
  }
  return merged;
}

export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg || cfg.template !== 'diorama') return base;
  const o = cfg.options;
  return {
    ...base,
    autoCycle: typeof o.autoCycle === 'boolean' ? o.autoCycle : base.autoCycle,
    tiltShift: typeof o.tiltShift === 'boolean' ? o.tiltShift : base.tiltShift,
    gridSize: pickChoice(o.gridSize, GRID_SIZE_CHOICES, base.gridSize),
    startTime: pickChoice(o.startTime, START_TIME_CHOICES, base.startTime),
  };
}

export function saveOptions(storage: SafeStorage, options: GameOptions): void {
  storage.setJson(OPTIONS_KEY, options);
}

function emptyDaily(): DailyBest {
  return { lastDay: '', streak: 0, bestStreak: 0, done: 0, bestScore: 0 };
}

export function loadBests(storage: SafeStorage): BestRecord {
  const raw = storage.getJson<Partial<BestRecord> | null>(BEST_KEY, null);
  const out: BestRecord = {
    daily: emptyDaily(),
    themes: Array.from({ length: DIORAMA_THEME_COUNT }, () => 0),
    freeBest: 0,
  };
  if (!raw || typeof raw !== 'object') return out;
  if (raw.daily && typeof raw.daily === 'object') {
    const d = raw.daily;
    out.daily = {
      lastDay: typeof d.lastDay === 'string' ? d.lastDay : '',
      streak: Math.max(0, Math.floor(Number(d.streak) || 0)),
      bestStreak: Math.max(0, Math.floor(Number(d.bestStreak) || 0)),
      done: Math.max(0, Math.floor(Number(d.done) || 0)),
      bestScore: Math.max(0, Math.round(Number(d.bestScore) || 0)),
    };
  }
  if (Array.isArray(raw.themes)) {
    for (let i = 0; i < DIORAMA_THEME_COUNT; i += 1) {
      out.themes[i] = Math.max(0, Math.round(Number(raw.themes[i]) || 0));
    }
  }
  out.freeBest = Math.max(0, Math.round(Number(raw.freeBest) || 0));
  return out;
}

function prevDayKey(dayKey: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!m) return '';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface RecordInput {
  mode: 'free' | 'daily' | 'theme';
  dayKey: string;
  /** 每日主题的模板下标（0..11）；free / 无主题时为 -1 */
  themeIndex: number;
  score: number;
  /** 主题是否全部达成 */
  themeComplete: boolean;
}

/** 写入一次评分结果：每日主题达标（全部 goal 完成）才记连续天数；主题挑战记模板最好成绩；自由沙盘记历史最高。 */
export function recordResult(storage: SafeStorage, input: RecordInput): { bests: BestRecord; isNewBest: boolean; streak: number; dailyCompleted: boolean } {
  const bests = loadBests(storage);
  let isNewBest = false;
  let streak = 0;
  let dailyCompleted = false;
  const s = Math.max(0, Math.round(input.score));
  if (input.mode === 'daily' && input.dayKey) {
    dailyCompleted = input.themeComplete;
    if (dailyCompleted) {
      const d = bests.daily;
      if (d.lastDay === input.dayKey) streak = Math.max(1, d.streak || 1);
      else if (d.lastDay && d.lastDay === prevDayKey(input.dayKey)) streak = d.streak + 1;
      else streak = 1;
      isNewBest = d.lastDay !== input.dayKey || s > d.bestScore;
      bests.daily = {
        lastDay: input.dayKey,
        streak,
        bestStreak: Math.max(d.bestStreak, streak),
        done: d.lastDay === input.dayKey ? Math.max(1, d.done) : d.done + 1,
        bestScore: Math.max(d.bestScore, s),
      };
      storage.setJson(BEST_KEY, bests);
    }
    return { bests, isNewBest, streak, dailyCompleted };
  }
  if (input.themeIndex >= 0 && input.themeIndex < DIORAMA_THEME_COUNT) {
    const prev = bests.themes[input.themeIndex] ?? 0;
    isNewBest = s > prev;
    if (isNewBest) bests.themes[input.themeIndex] = s;
    storage.setJson(BEST_KEY, bests);
    return { bests, isNewBest, streak: 0, dailyCompleted: false };
  }
  isNewBest = s > bests.freeBest;
  if (isNewBest) bests.freeBest = s;
  storage.setJson(BEST_KEY, bests);
  return { bests, isNewBest, streak: 0, dailyCompleted: false };
}

export function totalThemeScore(bests: BestRecord): number {
  return bests.themes.reduce((a, b) => a + Math.max(0, b), 0);
}
