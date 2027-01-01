// escape-room 本地选项 / 进度 / 资产 URL 常量（所有存储读写都经 SafeStorage，键统一 escape-room.* 前缀，避免与同源其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import { LEVELS, LEVEL_IDS, type EscapeMode, type ThemeId } from '@games3d/kernel-escape-room';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';
export type ClueMode = 'marked' | 'subtle' | 'minimal';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** Studio 玩法参数（白标运行时注入；设置面板不暴露时长类，仅暴露 clueMode / hintDelaySeconds 作为热搜点强度的参考） */
  timedSeconds: number;
  bonusSeconds: number;
  hintDelaySeconds: number;
  clueMode: ClueMode;
}

export const TIMED_SECONDS_CHOICES = [60, 90, 120] as const;
export const BONUS_SECONDS_CHOICES = [15, 20, 30] as const;
export const HINT_DELAY_CHOICES = [10, 30, 45] as const;
export const CLUE_MODE_CHOICES: readonly ClueMode[] = ['marked', 'subtle', 'minimal'];

export const DEFAULT_OPTIONS: GameOptions = {
  lang: 'zh',
  quality: 'auto',
  haptics: true,
  timedSeconds: 90,
  bonusSeconds: 20,
  hintDelaySeconds: 30,
  clueMode: 'marked',
};

export const THEME_IDS: readonly ThemeId[] = ['study', 'lab', 'cabin'];

export const THEME_MODEL: Record<ThemeId, string> = {
  study: 'room-study',
  lab: 'room-lab',
  cabin: 'room-cabin',
};

export const MODEL_IDS = ['room-study', 'room-lab', 'room-cabin'] as const;
export type ModelId = (typeof MODEL_IDS)[number];

export function modelUrl(id: ModelId): string {
  return `./assets/models/${id}.glb`;
}

export interface ThemeTextures {
  wallBase: string;
  wallNormal: string;
  floorBase: string;
  floorNormal: string;
}

export const THEME_TEXTURES: Record<ThemeId, ThemeTextures> = {
  study: {
    wallBase: './assets/textures/tex-escape-study-wall.jpg',
    wallNormal: './assets/textures/tex-escape-study-wall-normal.png',
    floorBase: './assets/textures/tex-escape-study-floor.jpg',
    floorNormal: './assets/textures/tex-escape-study-floor-normal.png',
  },
  lab: {
    wallBase: './assets/textures/tex-escape-lab-wall.jpg',
    wallNormal: './assets/textures/tex-escape-lab-wall-normal.png',
    floorBase: './assets/textures/tex-escape-lab-floor.jpg',
    floorNormal: './assets/textures/tex-escape-lab-floor-normal.png',
  },
  cabin: {
    wallBase: './assets/textures/tex-escape-cabin-wall.jpg',
    wallNormal: './assets/textures/tex-escape-cabin-wall-normal.png',
    floorBase: './assets/textures/tex-escape-cabin-floor.jpg',
    floorNormal: './assets/textures/tex-escape-cabin-floor-normal.png',
  },
};

/** GLB 中需要运行时绑定贴图的材质名（其余为 Blender 纯色 / 自发光材质）。 */
export const MATERIAL_BINDINGS: Record<ThemeId, { wall: string[]; floor: string[]; rug?: string[] }> = {
  study: { wall: ['StudyWallPaper'], floor: ['StudyFloor'], rug: ['StudyRug'] },
  lab: { wall: ['LabWallPanel'], floor: ['LabFloor'] },
  cabin: { wall: ['CabinWall'], floor: ['CabinFloor'] },
};

export const BGM_URLS: Record<ThemeId, string> = {
  study: './assets/audio/bgm-study.mp3',
  lab: './assets/audio/bgm-lab.mp3',
  cabin: './assets/audio/bgm-cabin.mp3',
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

export interface LevelBest {
  timeMs: number;
  stars: number;
  score: number;
  plays: number;
}

export interface TimedBest {
  score: number;
  roomsCleared: number;
  plays: number;
}

export interface DailyBest {
  dateKey: string;
  score: number;
  stars: number;
  roomsCleared: number;
  plays: number;
}

export interface ProgressRecord {
  levels: Record<string, LevelBest>;
  timed: TimedBest;
  daily: DailyBest;
}

const OPTIONS_KEY = 'escape-room.options.v1';
const PROGRESS_KEY = 'escape-room.progress.v1';

function pickChoice<T>(v: unknown, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly unknown[]).includes(v) ? (v as T) : fallback;
}

export function loadOptions(storage: SafeStorage): GameOptions {
  const raw = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
  const merged: GameOptions = { ...DEFAULT_OPTIONS };
  if (raw && typeof raw === 'object') {
    if (raw.lang === 'zh' || raw.lang === 'en') merged.lang = raw.lang;
    if (raw.quality === 'auto' || raw.quality === 'ultra' || raw.quality === 'high' || raw.quality === 'smooth') merged.quality = raw.quality;
    if (typeof raw.haptics === 'boolean') merged.haptics = raw.haptics;
    merged.timedSeconds = pickChoice(Number(raw.timedSeconds), TIMED_SECONDS_CHOICES, merged.timedSeconds);
    merged.bonusSeconds = pickChoice(Number(raw.bonusSeconds), BONUS_SECONDS_CHOICES, merged.bonusSeconds);
    merged.hintDelaySeconds = pickChoice(Number(raw.hintDelaySeconds), HINT_DELAY_CHOICES, merged.hintDelaySeconds);
    merged.clueMode = pickChoice(raw.clueMode, CLUE_MODE_CHOICES, merged.clueMode);
  }
  return merged;
}

export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg || cfg.template !== 'escape-room') return base;
  const o = cfg.options;
  return {
    ...base,
    timedSeconds: pickChoice(Number(o.timedSeconds), TIMED_SECONDS_CHOICES, base.timedSeconds),
    bonusSeconds: pickChoice(Number(o.bonusSeconds), BONUS_SECONDS_CHOICES, base.bonusSeconds),
    hintDelaySeconds: pickChoice(Number(o.hintDelaySeconds), HINT_DELAY_CHOICES, base.hintDelaySeconds),
    clueMode: pickChoice(o.clueMode, CLUE_MODE_CHOICES, base.clueMode),
  };
}

export function saveOptions(storage: SafeStorage, options: GameOptions): void {
  storage.setJson(OPTIONS_KEY, options);
}

export function emptyProgress(): ProgressRecord {
  return {
    levels: {},
    timed: { score: 0, roomsCleared: 0, plays: 0 },
    daily: { dateKey: '', score: 0, stars: 0, roomsCleared: 0, plays: 0 },
  };
}

export function loadProgress(storage: SafeStorage): ProgressRecord {
  const raw = storage.getJson<Partial<ProgressRecord> | null>(PROGRESS_KEY, null);
  const out = emptyProgress();
  if (!raw || typeof raw !== 'object') return out;
  if (raw.levels && typeof raw.levels === 'object') {
    for (const id of LEVEL_IDS) {
      const r = raw.levels[id];
      if (r && typeof r === 'object') {
        out.levels[id] = {
          timeMs: Math.max(0, Number(r.timeMs) || 0),
          stars: Math.max(0, Math.min(3, Number(r.stars) || 0)),
          score: Math.max(0, Number(r.score) || 0),
          plays: Math.max(0, Number(r.plays) || 0),
        };
      }
    }
  }
  if (raw.timed && typeof raw.timed === 'object') {
    out.timed = {
      score: Math.max(0, Number(raw.timed.score) || 0),
      roomsCleared: Math.max(0, Number(raw.timed.roomsCleared) || 0),
      plays: Math.max(0, Number(raw.timed.plays) || 0),
    };
  }
  if (raw.daily && typeof raw.daily === 'object' && typeof raw.daily.dateKey === 'string') {
    out.daily = {
      dateKey: raw.daily.dateKey,
      score: Math.max(0, Number(raw.daily.score) || 0),
      stars: Math.max(0, Math.min(3, Number(raw.daily.stars) || 0)),
      roomsCleared: Math.max(0, Number(raw.daily.roomsCleared) || 0),
      plays: Math.max(0, Number(raw.daily.plays) || 0),
    };
  }
  return out;
}

export function levelBest(progress: ProgressRecord, levelId: string): LevelBest | null {
  return progress.levels[levelId] ?? null;
}

/** 连续通关解锁：故事模式按 LEVELS 顺序，前一关有通关记录才解锁下一关；第一关永远解锁。 */
export function isLevelUnlocked(progress: ProgressRecord, levelId: string): boolean {
  const idx = LEVEL_IDS.indexOf(levelId);
  if (idx <= 0) return idx === 0;
  const prev = LEVEL_IDS[idx - 1]!;
  return (progress.levels[prev]?.plays ?? 0) > 0;
}

export function clearedCount(progress: ProgressRecord): number {
  return LEVEL_IDS.filter((id) => (progress.levels[id]?.plays ?? 0) > 0).length;
}

export function dailyBestFor(progress: ProgressRecord, dateKey: string): DailyBest | null {
  return progress.daily.dateKey === dateKey && progress.daily.plays > 0 ? progress.daily : null;
}

export interface RecordOutcome {
  progress: ProgressRecord;
  isNewBest: boolean;
}

export function recordRun(
  storage: SafeStorage,
  mode: EscapeMode,
  levelId: string,
  outcome: { score: number; stars: number; timeMs: number; roomsCleared: number; escaped: boolean; dateKey: string },
): RecordOutcome {
  const progress = loadProgress(storage);
  const score = Math.max(0, Math.round(outcome.score));
  const stars = Math.max(0, Math.min(3, Math.round(outcome.stars)));
  const roomsCleared = Math.max(0, Math.round(outcome.roomsCleared));
  let isNewBest = false;
  if (mode === 'story') {
    if (!outcome.escaped) return { progress, isNewBest: false };
    const prev = progress.levels[levelId];
    if (!prev) {
      progress.levels[levelId] = { timeMs: Math.round(outcome.timeMs), stars, score, plays: 1 };
      isNewBest = true;
    } else {
      isNewBest = score > prev.score;
      progress.levels[levelId] = {
        timeMs: prev.timeMs > 0 ? Math.min(prev.timeMs, Math.round(outcome.timeMs)) : Math.round(outcome.timeMs),
        stars: Math.max(prev.stars, stars),
        score: Math.max(prev.score, score),
        plays: prev.plays + 1,
      };
    }
    storage.setJson(PROGRESS_KEY, progress);
    return { progress, isNewBest };
  }
  if (mode === 'timed') {
    const prev = progress.timed;
    isNewBest = prev.plays === 0 ? score > 0 : score > prev.score;
    progress.timed = { score: Math.max(prev.score, score), roomsCleared: Math.max(prev.roomsCleared, roomsCleared), plays: prev.plays + 1 };
    storage.setJson(PROGRESS_KEY, progress);
    return { progress, isNewBest };
  }
  const prev = progress.daily.dateKey === outcome.dateKey ? progress.daily : { dateKey: outcome.dateKey, score: 0, stars: 0, roomsCleared: 0, plays: 0 };
  isNewBest = outcome.escaped && score > prev.score;
  progress.daily = {
    dateKey: outcome.dateKey,
    score: Math.max(prev.score, score),
    stars: Math.max(prev.stars, stars),
    roomsCleared: Math.max(prev.roomsCleared, roomsCleared),
    plays: prev.plays + 1,
  };
  storage.setJson(PROGRESS_KEY, progress);
  return { progress, isNewBest };
}

/** 章节目标检查：所有 12 关是否都已逃出（结果页全通关文案用）。 */
export function allCleared(progress: ProgressRecord): boolean {
  return clearedCount(progress) >= LEVELS.length;
}