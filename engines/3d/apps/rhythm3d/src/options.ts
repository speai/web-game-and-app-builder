// rhythm3d 本地选项 / 进度 / 资产 URL 常量（存储键统一 rhythm3d.* 前缀，避免与同源其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import {
  DEFAULT_ENDLESS_SONG,
  JUDGE_PRESET_LIST,
  RHYTHM_MODES,
  SONG_IDS,
  getSong,
  type JudgePreset,
  type RhythmMode,
  type SongId,
  type StageTheme,
} from '@games3d/kernel-rhythm3d';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** Studio 白标玩法参数 / 本地进度：音符流速 1–4、判定严苛度、无尽命数（0/3/5）、音频偏移校准。 */
  speed: number;
  judge: JudgePreset;
  lives: number;
  offsetMs: number;
}

export const DEFAULT_OPTIONS: GameOptions = {
  lang: 'zh',
  quality: 'auto',
  haptics: true,
  speed: 2,
  judge: 'normal',
  lives: 5,
  offsetMs: 0,
};

export const MODE_IDS: readonly RhythmMode[] = RHYTHM_MODES;
export const SONG_LIST: readonly SongId[] = SONG_IDS;
export const JUDGE_LIST: readonly JudgePreset[] = JUDGE_PRESET_LIST;

export const THEME_BY_SONG: Record<SongId, StageTheme> = {
  'neon-pulse': 'neon',
  'cyber-drift': 'cyber',
  'starlight-rush': 'cosmic',
};

export const SONG_BY_THEME: Record<StageTheme, SongId> = {
  neon: 'neon-pulse',
  cyber: 'cyber-drift',
  cosmic: 'starlight-rush',
};

export function themeForSong(id: SongId): StageTheme {
  return THEME_BY_SONG[id] ?? THEME_BY_SONG[getSong(id).id];
}

export const MODEL_IDS: readonly string[] = [
  'stage',
  'lane',
  'judge-line',
  'note',
  'gold-note',
  'speaker',
  'truss',
  'eq-bar',
  'ring',
  'trophy',
  'env-neon',
  'env-cyber',
  'env-cosmic',
];

export function modelUrl(id: string): string {
  return `./assets/models/${id}.glb`;
}

export interface ThemeTextures {
  floor: string;
  floorNormal: string;
  lane: string;
  laneNormal: string;
  wall: string;
  wallNormal: string;
  art: string;
}

function tx(theme: StageTheme): ThemeTextures {
  const base = `./assets/textures/tex-rhythm3d-${theme}`;
  return {
    floor: `${base}-floor.jpg`,
    floorNormal: `${base}-floor-normal.jpg`,
    lane: `${base}-lane.jpg`,
    laneNormal: `${base}-lane-normal.jpg`,
    wall: `${base}-wall.jpg`,
    wallNormal: `${base}-wall-normal.jpg`,
    art: `./assets/textures/tex-rhythm3d-art-${theme}.jpg`,
  };
}

export const THEME_TEXTURES: Record<StageTheme, ThemeTextures> = {
  neon: tx('neon'),
  cyber: tx('cyber'),
  cosmic: tx('cosmic'),
};

// 主菜单三主题缩略图：初始化指向静态路径；启动时经 fetch → blob URL 解析（单文件 file:// 下 fetch shim 也能命中内联资产）
export const ART_URLS: Record<StageTheme, string> = {
  neon: THEME_TEXTURES.neon.art,
  cyber: THEME_TEXTURES.cyber.art,
  cosmic: THEME_TEXTURES.cosmic.art,
};

export async function preloadArtUrls(): Promise<void> {
  await Promise.all(
    (['neon', 'cyber', 'cosmic'] as const).map(async (theme) => {
      try {
        const res = await fetch(THEME_TEXTURES[theme].art);
        if (!res.ok) return;
        const blob = await res.blob();
        ART_URLS[theme] = URL.createObjectURL(blob);
      } catch {
        /* 保持静态路径兜底 */
      }
    }),
  );
}

export function bgmUrl(id: SongId): string {
  return `./assets/audio/bgm-${id}.mp3`;
}

export const ENDLESS_SONG: SongId = DEFAULT_ENDLESS_SONG;

export interface SongBest {
  score: number;
  accuracy: number;
  maxCombo: number;
  grade: string;
  stars: number;
  plays: number;
}

export interface DailyBest {
  dateKey: string;
  songId: string;
  score: number;
  accuracy: number;
  maxCombo: number;
  grade: string;
  stars: number;
  plays: number;
}

export interface EndlessBest {
  score: number;
  accuracy: number;
  maxCombo: number;
  grade: string;
  stars: number;
  plays: number;
}

export interface ProgressRecord {
  songs: Record<SongId, SongBest>;
  daily: DailyBest;
  endless: EndlessBest;
}

function emptySongBest(): SongBest {
  return { score: 0, accuracy: 0, maxCombo: 0, grade: '', stars: 0, plays: 0 };
}

export function emptyProgress(): ProgressRecord {
  return {
    songs: {
      'neon-pulse': emptySongBest(),
      'cyber-drift': emptySongBest(),
      'starlight-rush': emptySongBest(),
    },
    daily: { dateKey: '', songId: '', score: 0, accuracy: 0, maxCombo: 0, grade: '', stars: 0, plays: 0 },
    endless: { score: 0, accuracy: 0, maxCombo: 0, grade: '', stars: 0, plays: 0 },
  };
}

const OPTIONS_KEY = 'rhythm3d.options.v1';
const PROGRESS_KEY = 'rhythm3d.progress.v1';

export function loadOptions(storage: SafeStorage): GameOptions {
  const raw = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
  const merged: GameOptions = { ...DEFAULT_OPTIONS };
  if (raw && typeof raw === 'object') {
    if (raw.lang === 'zh' || raw.lang === 'en') merged.lang = raw.lang;
    if (raw.quality === 'auto' || raw.quality === 'ultra' || raw.quality === 'high' || raw.quality === 'smooth') merged.quality = raw.quality;
    if (typeof raw.haptics === 'boolean') merged.haptics = raw.haptics;
    const speed = Math.round(Number((raw as Record<string, unknown>).speed));
    if (speed >= 1 && speed <= 4) merged.speed = speed;
    const judge = (raw as Record<string, unknown>).judge;
    if (judge === 'strict' || judge === 'normal' || judge === 'relaxed') merged.judge = judge;
    const lives = Number((raw as Record<string, unknown>).lives);
    if (lives === 0 || lives === 3 || lives === 5) merged.lives = lives;
    const offset = Number((raw as Record<string, unknown>).offsetMs);
    if (Number.isFinite(offset)) merged.offsetMs = Math.max(-200, Math.min(200, Math.round(offset)));
  }
  return merged;
}

export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg || cfg.template !== 'rhythm3d') return base;
  const o = cfg.options as Record<string, unknown>;
  const speed = Math.round(Number(o.speed));
  const lives = Number(o.lives);
  const judge = o.judge;
  return {
    ...base,
    speed: speed >= 1 && speed <= 4 ? speed : base.speed,
    judge: judge === 'strict' || judge === 'normal' || judge === 'relaxed' ? judge : base.judge,
    lives: lives === 0 || lives === 3 || lives === 5 ? lives : base.lives,
    haptics: typeof o.haptics === 'boolean' ? o.haptics : base.haptics,
  };
}

export function saveOptions(storage: SafeStorage, options: GameOptions): void {
  storage.setJson(OPTIONS_KEY, options);
}

function normBest(b: Partial<SongBest> | undefined): SongBest {
  return {
    score: Math.max(0, Math.round(Number(b?.score) || 0)),
    accuracy: Math.max(0, Math.min(1, Number(b?.accuracy) || 0)),
    maxCombo: Math.max(0, Math.round(Number(b?.maxCombo) || 0)),
    grade: typeof b?.grade === 'string' ? b.grade : '',
    stars: Math.max(0, Math.min(3, Math.round(Number(b?.stars) || 0))),
    plays: Math.max(0, Math.round(Number(b?.plays) || 0)),
  };
}

export function loadProgress(storage: SafeStorage): ProgressRecord {
  const raw = storage.getJson<Partial<ProgressRecord>>(PROGRESS_KEY, {});
  const out = emptyProgress();
  if (raw && typeof raw === 'object') {
    const songs = raw.songs as Partial<Record<SongId, Partial<SongBest>>> | undefined;
    if (songs && typeof songs === 'object') {
      for (const id of SONG_IDS) out.songs[id] = normBest(songs[id]);
    }
    if (raw.daily && typeof raw.daily === 'object') {
      const d = raw.daily;
      out.daily = {
        dateKey: typeof d.dateKey === 'string' ? d.dateKey : '',
        songId: typeof d.songId === 'string' ? d.songId : '',
        ...normBest(d),
      };
    }
    if (raw.endless && typeof raw.endless === 'object') {
      out.endless = normBest(raw.endless);
    }
  }
  return out;
}

export function saveProgress(storage: SafeStorage, progress: ProgressRecord): void {
  storage.setJson(PROGRESS_KEY, progress);
}

export interface RunRecordInput {
  mode: RhythmMode;
  songId: SongId;
  dateKey?: string | null;
  passed: boolean;
  score: number;
  accuracy: number;
  maxCombo: number;
  grade: string;
  stars: number;
}

/** 写回最佳成绩；返回是否刷新纪录。未通关（无尽耗尽命数 / 中途退出）不计入最佳。 */
export function recordRun(progress: ProgressRecord, run: RunRecordInput): { newBest: boolean } {
  if (!run.passed) return { newBest: false };
  let newBest = false;
  const better = (cur: { score: number; accuracy: number; stars: number }): boolean =>
    run.score > cur.score || run.stars > cur.stars || (run.score === cur.score && run.accuracy > cur.accuracy);
  if (run.mode === 'stage') {
    const cur = progress.songs[run.songId];
    if (better(cur)) newBest = true;
    if (run.score > cur.score) cur.score = run.score;
    if (run.stars > cur.stars) cur.stars = run.stars;
    if (run.accuracy > cur.accuracy) cur.accuracy = run.accuracy;
    cur.maxCombo = Math.max(cur.maxCombo, run.maxCombo);
    if (run.grade && (cur.grade === '' || run.score >= cur.score)) cur.grade = run.grade;
    cur.plays += 1;
  } else if (run.mode === 'daily') {
    const key = run.dateKey ?? '';
    const cur = progress.daily.dateKey === key ? progress.daily : { dateKey: key, songId: run.songId, score: 0, accuracy: 0, maxCombo: 0, grade: '', stars: 0, plays: 0 };
    if (better(cur)) newBest = true;
    cur.songId = run.songId;
    cur.score = Math.max(cur.score, run.score);
    cur.stars = Math.max(cur.stars, run.stars);
    cur.accuracy = Math.max(cur.accuracy, run.accuracy);
    cur.maxCombo = Math.max(cur.maxCombo, run.maxCombo);
    if (run.grade && (cur.grade === '' || run.score >= cur.score)) cur.grade = run.grade;
    cur.plays += 1;
    progress.daily = cur;
  } else {
    const cur = progress.endless;
    if (better(cur)) newBest = true;
    if (run.score > cur.score) {
      cur.score = run.score;
      cur.grade = run.grade;
      cur.accuracy = run.accuracy;
    }
    cur.stars = Math.max(cur.stars, run.stars);
    cur.maxCombo = Math.max(cur.maxCombo, run.maxCombo);
    cur.plays += 1;
  }
  return { newBest };
}
