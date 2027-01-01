// sokoban3d 本地选项 / 纪录 / 资产 URL 常量（存储键统一 sokoban3d.* 前缀，避免与其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import type { SokobanMode } from '@games3d/kernel-sokoban3d';
import { SOKOBAN_LEVEL_COUNT } from '@games3d/kernel-sokoban3d';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** Studio 玩法参数：空闲多少秒后自动给出提示（0 = 永不提示） */
  hintDelaySec: number;
  /** Studio 玩法参数：限步挑战额外步数余量（正数更宽松，-2 更严苛） */
  moveSlack: number;
  /** Studio 玩法参数：关卡模式默认起始章节（0/1/2 → 第 1/9/17 关） */
  startChapter: number;
  /** Studio 玩法参数：每关可撤销次数（99 = 不限，0 = 禁用撤销） */
  undoLimit: number;
}

export const HINT_DELAY_CHOICES = [0, 5, 10, 15] as const;
export const MOVE_SLACK_CHOICES = [-2, 0, 3] as const;
export const START_CHAPTER_CHOICES = [0, 1, 2] as const;
export const UNDO_LIMIT_CHOICES = [0, 5, 99] as const;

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
  hintDelaySec: 10,
  moveSlack: 0,
  startChapter: 0,
  undoLimit: 99,
};

export const MODEL_IDS = [
  'hero',
  'crate',
  'crate-gold',
  'goal-pad',
  'arrow-tile',
  'plinth',
  'floor-cabin',
  'wall-cabin',
  'fireplace',
  'bookshelf',
  'armchair',
  'lantern',
  'rug',
  'floor-garden',
  'wall-garden',
  'fountain',
  'bench',
  'lantern-post',
  'planter',
  'floor-ice',
  'wall-ice',
  'ice-crystal',
  'snow-pile',
  'ice-lantern',
  'igloo-dome',
] as const;
export type ModelId = (typeof MODEL_IDS)[number];

export function modelUrl(id: ModelId): string {
  return `./assets/models/${id}.glb`;
}

export const BGM_URLS = {
  cabin: './assets/audio/bgm/bgm-cabin.mp3',
  garden: './assets/audio/bgm/bgm-garden.mp3',
  igloo: './assets/audio/bgm/bgm-igloo.mp3',
} as const;

/** 章节 → BGM（炉火木屋 / 苔石庭院 / 极光冰屋各一首原创循环曲）。 */
/** 1.2.0-β/rc 素材库自选配乐：Studio 导出勾选其它 BGM 时，文件固定打包为 ./assets/audio/bgm/studio-selected.mp3。 */
export const STUDIO_SELECTED_BGM_URL = './assets/audio/bgm/studio-selected.mp3';
let studioSelectedBgmUrl: string | undefined;
/** 由 main 在启动时按白标配置 assets.bgm 调用；设置后各 bgmForX 统一返回选中曲目。 */
export function setStudioSelectedBgmUrl(url?: string): void {
  studioSelectedBgmUrl = url;
}

export function bgmForChapter(chapter: number): { id: string; url: string } {
  if (studioSelectedBgmUrl) return { id: 'bgm-studio-selected', url: studioSelectedBgmUrl };
  if (chapter === 1) return { id: 'bgm-garden', url: BGM_URLS.garden };
  if (chapter === 2) return { id: 'bgm-igloo', url: BGM_URLS.igloo };
  return { id: 'bgm-cabin', url: BGM_URLS.cabin };
}

export interface LevelBest {
  score: number;
  stars: number;
  rating: number;
  bestMoves: number;
  bestPushes: number;
}

export interface DailyBest {
  /** 最近一次通关的每日一关日期键（YYYY-MM-DD） */
  lastDay: string;
  streak: number;
  bestStreak: number;
  done: number;
  bestScore: number;
}

export interface MovesBest {
  completed: number;
  bestScore: number;
}

export interface BestRecord {
  /** 各关最佳（下标 = 关卡索引，0..23） */
  levels: LevelBest[];
  daily: DailyBest;
  moves: MovesBest;
}

export { SOKOBAN_LEVEL_COUNT };
const OPTIONS_KEY = 'sokoban3d.options.v1';
const BEST_KEY = 'sokoban3d.best.v1';
const LAST_LEVEL_KEY = 'sokoban3d.lastLevel.v1';

function emptyLevel(): LevelBest {
  return { score: 0, stars: 0, rating: 0, bestMoves: 0, bestPushes: 0 };
}

function emptyDaily(): DailyBest {
  return { lastDay: '', streak: 0, bestStreak: 0, done: 0, bestScore: 0 };
}

export function loadOptions(storage: SafeStorage): GameOptions {
  const raw = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
  const merged: GameOptions = { ...DEFAULT_OPTIONS };
  if (raw && typeof raw === 'object') {
    if (raw.lang === 'zh' || raw.lang === 'en') merged.lang = raw.lang;
    if (raw.quality === 'auto' || raw.quality === 'ultra' || raw.quality === 'high' || raw.quality === 'smooth') merged.quality = raw.quality;
    merged.haptics = pickBool(raw.haptics, merged.haptics);
    merged.hintDelaySec = pickChoice(raw.hintDelaySec, HINT_DELAY_CHOICES, merged.hintDelaySec);
    merged.moveSlack = pickChoice(raw.moveSlack, MOVE_SLACK_CHOICES, merged.moveSlack);
    merged.startChapter = pickChoice(raw.startChapter, START_CHAPTER_CHOICES, merged.startChapter);
    merged.undoLimit = pickChoice(raw.undoLimit, UNDO_LIMIT_CHOICES, merged.undoLimit);
  }
  return merged;
}

export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg || cfg.template !== 'sokoban3d') return base;
  const o = cfg.options;
  return {
    ...base,
    hintDelaySec: pickChoice(o.hintDelay, HINT_DELAY_CHOICES, base.hintDelaySec),
    moveSlack: pickChoice(o.moveSlack, MOVE_SLACK_CHOICES, base.moveSlack),
    startChapter: pickChoice(o.startChapter, START_CHAPTER_CHOICES, base.startChapter),
    undoLimit: pickChoice(o.undoLimit, UNDO_LIMIT_CHOICES, base.undoLimit),
  };
}

export function saveOptions(storage: SafeStorage, options: GameOptions): void {
  storage.setJson(OPTIONS_KEY, options);
}

export function loadBests(storage: SafeStorage): BestRecord {
  const raw = storage.getJson<Partial<BestRecord> | null>(BEST_KEY, null);
  const out: BestRecord = {
    levels: Array.from({ length: SOKOBAN_LEVEL_COUNT }, emptyLevel),
    daily: emptyDaily(),
    moves: { completed: 0, bestScore: 0 },
  };
  if (!raw || typeof raw !== 'object') return out;
  if (Array.isArray(raw.levels)) {
    for (let i = 0; i < SOKOBAN_LEVEL_COUNT; i += 1) {
      const r = raw.levels[i];
      if (r && typeof r === 'object') {
        out.levels[i] = {
          score: Math.max(0, Math.round(Number(r.score) || 0)),
          stars: Math.max(0, Number(r.stars) || 0),
          rating: Math.max(0, Math.min(3, Number(r.rating) || 0)),
          bestMoves: Math.max(0, Number(r.bestMoves) || 0),
          bestPushes: Math.max(0, Number(r.bestPushes) || 0),
        };
      }
    }
  }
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
  if (raw.moves && typeof raw.moves === 'object') {
    out.moves = {
      completed: Math.max(0, Math.floor(Number(raw.moves.completed) || 0)),
      bestScore: Math.max(0, Math.round(Number(raw.moves.bestScore) || 0)),
    };
  }
  return out;
}

/** 关卡是否已解锁：第 1 关默认解锁；章内顺序解锁；前一章最后一关通关（≥1 星）解锁下一章；起始章节选项之后的所有章节直接解锁。 */
export function isLevelUnlocked(bests: BestRecord, index: number, startChapter: number): boolean {
  const i = Math.max(0, Math.min(SOKOBAN_LEVEL_COUNT - 1, Math.round(index)));
  const chapter = Math.floor(i / 8);
  if (chapter <= startChapter) {
    if (i % 8 === 0) return true;
    return (bests.levels[i - 1]?.stars ?? 0) >= 1;
  }
  if (i % 8 !== 0) return (bests.levels[i - 1]?.stars ?? 0) >= 1;
  return (bests.levels[chapter * 8 - 1]?.stars ?? 0) >= 1;
}

export function totalStars(bests: BestRecord): number {
  return bests.levels.reduce((sum, l) => sum + Math.max(0, Math.min(3, l.rating || 0)), 0);
}

export function clearedCount(bests: BestRecord): number {
  return bests.levels.reduce((sum, l) => sum + (l.stars >= 1 ? 1 : 0), 0);
}

export function saveLastLevel(storage: SafeStorage, level: number): void {
  storage.setJson(LAST_LEVEL_KEY, Math.max(0, Math.min(SOKOBAN_LEVEL_COUNT - 1, Math.round(level))));
}

export function loadLastLevel(storage: SafeStorage, startChapter: number): number {
  const saved = storage.getJson<number | null>(LAST_LEVEL_KEY, null);
  if (typeof saved === 'number' && Number.isFinite(saved)) return Math.max(0, Math.min(SOKOBAN_LEVEL_COUNT - 1, Math.round(saved)));
  return Math.max(0, Math.min(SOKOBAN_LEVEL_COUNT - 1, startChapter * 8));
}

function prevDayKey(dayKey: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!m) return '';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface RecordInput {
  mode: SokobanMode;
  cleared: boolean;
  score: number;
  rating: number;
  levelIndex: number;
  moves: number;
  pushes: number;
  dayKey: string;
}

/** 写入一局结果，返回是否刷新最佳（关卡：最高分或首次 3 星；每日：连续天数 / 最高分；限步：首次通关或最高分）。 */
export function recordResult(storage: SafeStorage, input: RecordInput): { bests: BestRecord; isNewBest: boolean; streak: number } {
  const bests = loadBests(storage);
  let isNewBest = false;
  let streak = 0;
  const s = Math.max(0, Math.round(input.score));
  const rt = Math.max(0, Math.min(3, Math.round(input.rating)));
  const moves = Math.max(0, Math.round(input.moves));
  const pushes = Math.max(0, Math.round(input.pushes));
  if (input.mode === 'level' && input.cleared) {
    const li = Math.max(0, Math.min(SOKOBAN_LEVEL_COUNT - 1, input.levelIndex));
    const prev = bests.levels[li];
    const firstWin = prev.stars === 0;
    isNewBest = firstWin || s > prev.score || rt > prev.rating;
    const betterMoves = moves > 0 && (prev.bestMoves === 0 || moves < prev.bestMoves);
    bests.levels[li] = {
      score: Math.max(prev.score, s),
      stars: Math.max(prev.stars, rt),
      rating: Math.max(prev.rating, rt),
      bestMoves: betterMoves ? moves : prev.bestMoves,
      bestPushes: pushes > 0 && (prev.bestPushes === 0 || pushes < prev.bestPushes) ? pushes : prev.bestPushes,
    };
    storage.setJson(BEST_KEY, bests);
    return { bests, isNewBest, streak: 0 };
  }
  if (input.mode === 'daily' && input.cleared) {
    const d = bests.daily;
    if (d.lastDay === input.dayKey) {
      streak = d.streak || 1;
    } else if (d.lastDay && d.lastDay === prevDayKey(input.dayKey)) {
      streak = d.streak + 1;
    } else {
      streak = 1;
    }
    isNewBest = d.lastDay !== input.dayKey || s > d.bestScore;
    bests.daily = {
      lastDay: input.dayKey,
      streak,
      bestStreak: Math.max(d.bestStreak, streak),
      done: d.lastDay === input.dayKey ? Math.max(1, d.done) : d.done + 1,
      bestScore: Math.max(d.bestScore, s),
    };
    storage.setJson(BEST_KEY, bests);
    return { bests, isNewBest, streak };
  }
  if (input.mode === 'moves' && input.cleared) {
    const m = bests.moves;
    isNewBest = s > m.bestScore || m.completed === 0;
    bests.moves = { completed: m.completed + 1, bestScore: Math.max(m.bestScore, s) };
    storage.setJson(BEST_KEY, bests);
    return { bests, isNewBest, streak: 0 };
  }
  return { bests, isNewBest, streak };
}