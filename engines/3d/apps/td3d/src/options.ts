// td3d 本地选项 / 进度 / 资产 URL 常量（存储键统一 td3d.* 前缀，避免与同源其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import {
  ENEMY_TYPES,
  LEVEL_IDS,
  TOWER_TYPES,
  type EnemyType,
  type ThemeId,
  type TowerType,
} from '@games3d/kernel-td3d';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** Studio 白标玩法参数（createWhitelabelRuntime / Studio 导出注入）。 */
  startGoldBonus: number;
  extraLives: number;
  startSpeed: number;
  fastPrep: boolean;
}

export const DEFAULT_OPTIONS: GameOptions = {
  lang: 'zh',
  quality: 'auto',
  haptics: true,
  startGoldBonus: 0,
  extraLives: 0,
  startSpeed: 1,
  fastPrep: false,
};

export const THEME_IDS: readonly ThemeId[] = ['grass', 'snow', 'lava'];
export const ENEMY_MODEL_IDS: readonly EnemyType[] = ENEMY_TYPES;
export const TOWER_MODEL_IDS: readonly TowerType[] = TOWER_TYPES;

export type EnvModelId = `env-${ThemeId}`;
export type TowerModelId = `tower-${TowerType}`;
export type EnemyModelId = `enemy-${EnemyType}`;

export const MODEL_IDS: readonly string[] = [
  ...THEME_IDS.map((t) => `env-${t}`),
  ...TOWER_TYPES.map((t) => `tower-${t}`),
  ...ENEMY_TYPES.map((e) => `enemy-${e}`),
];

export function modelUrl(id: string): string {
  return `./assets/models/${id}.glb`;
}

export interface ThemeTextures {
  groundBase: string;
  groundNormal: string;
  pathBase: string;
  pathNormal: string;
}

export const THEME_TEXTURES: Record<ThemeId, ThemeTextures> = {
  grass: {
    groundBase: './assets/textures/tex-td3d-grass-ground.jpg',
    groundNormal: './assets/textures/tex-td3d-grass-ground-normal.jpg',
    pathBase: './assets/textures/tex-td3d-grass-path.jpg',
    pathNormal: './assets/textures/tex-td3d-grass-path-normal.jpg',
  },
  snow: {
    groundBase: './assets/textures/tex-td3d-snow-ground.jpg',
    groundNormal: './assets/textures/tex-td3d-snow-ground-normal.jpg',
    pathBase: './assets/textures/tex-td3d-snow-path.jpg',
    pathNormal: './assets/textures/tex-td3d-snow-path-normal.jpg',
  },
  lava: {
    groundBase: './assets/textures/tex-td3d-lava-ground.jpg',
    groundNormal: './assets/textures/tex-td3d-lava-ground-normal.jpg',
    pathBase: './assets/textures/tex-td3d-lava-path.jpg',
    pathNormal: './assets/textures/tex-td3d-lava-path-normal.jpg',
  },
};

export const BGM_URLS: Record<ThemeId, string> = {
  grass: './assets/audio/bgm-grass.mp3',
  snow: './assets/audio/bgm-snow.mp3',
  lava: './assets/audio/bgm-lava.mp3',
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
  stars: number;
  score: number;
  plays: number;
}

export interface EndlessBest {
  waves: number;
  score: number;
  plays: number;
}

export interface DailyBest {
  dateKey: string;
  waves: number;
  score: number;
  stars: number;
  plays: number;
}

export interface ProgressRecord {
  levels: Record<string, LevelBest>;
  endless: Record<string, EndlessBest>;
  daily: DailyBest;
}

export function emptyProgress(): ProgressRecord {
  return { levels: {}, endless: {}, daily: { dateKey: '', waves: 0, score: 0, stars: 0, plays: 0 } };
}

const OPTIONS_KEY = 'td3d.options.v1';
const PROGRESS_KEY = 'td3d.progress.v1';

export function loadOptions(storage: SafeStorage): GameOptions {
  const raw = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
  const merged: GameOptions = { ...DEFAULT_OPTIONS };
  if (raw && typeof raw === 'object') {
    if (raw.lang === 'zh' || raw.lang === 'en') merged.lang = raw.lang;
    if (raw.quality === 'auto' || raw.quality === 'ultra' || raw.quality === 'high' || raw.quality === 'smooth') merged.quality = raw.quality;
    if (typeof raw.haptics === 'boolean') merged.haptics = raw.haptics;
  }
  return merged;
}

export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg || cfg.template !== 'td3d') return base;
  const o = cfg.options as Record<string, unknown>;
  const bonus = Number(o.startGoldBonus);
  const lives = Number(o.extraLives);
  const speed = Number(o.startSpeed);
  return {
    ...base,
    startGoldBonus: Number.isFinite(bonus) ? Math.max(0, Math.min(300, Math.round(bonus))) : base.startGoldBonus,
    extraLives: Number.isFinite(lives) ? Math.max(0, Math.min(10, Math.round(lives))) : base.extraLives,
    startSpeed: speed === 2 || speed === 3 ? speed : 1,
    fastPrep: typeof o.fastPrep === 'boolean' ? o.fastPrep : base.fastPrep,
  };
}

export function saveOptions(storage: SafeStorage, options: GameOptions): void {
  storage.setJson(OPTIONS_KEY, options);
}

export function loadProgress(storage: SafeStorage): ProgressRecord {
  const raw = storage.getJson<Partial<ProgressRecord>>(PROGRESS_KEY, {});
  const out = emptyProgress();
  if (raw && typeof raw === 'object') {
    if (raw.levels && typeof raw.levels === 'object') {
      for (const id of LEVEL_IDS) {
        const b = (raw.levels as Record<string, Partial<LevelBest>>)[id];
        if (b && typeof b === 'object') {
          out.levels[id] = { stars: Math.max(0, Math.min(3, Math.round(Number(b.stars) || 0))), score: Math.max(0, Math.round(Number(b.score) || 0)), plays: Math.max(0, Math.round(Number(b.plays) || 0)) };
        }
      }
    }
    if (raw.endless && typeof raw.endless === 'object') {
      for (const t of THEME_IDS) {
        const b = (raw.endless as Record<string, Partial<EndlessBest>>)[t];
        if (b && typeof b === 'object') out.endless[t] = { waves: Math.max(0, Math.round(Number(b.waves) || 0)), score: Math.max(0, Math.round(Number(b.score) || 0)), plays: Math.max(0, Math.round(Number(b.plays) || 0)) };
      }
    }
    if (raw.daily && typeof raw.daily === 'object') {
      const d = raw.daily as Partial<DailyBest>;
      out.daily = {
        dateKey: typeof d.dateKey === 'string' ? d.dateKey : '',
        waves: Math.max(0, Math.round(Number(d.waves) || 0)),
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

export function isLevelUnlocked(progress: ProgressRecord, levelId: string): boolean {
  const idx = LEVEL_IDS.indexOf(levelId);
  if (idx <= 0) return idx === 0;
  const prev = LEVEL_IDS[idx - 1];
  return Boolean(prev && progress.levels[prev] && progress.levels[prev]!.stars > 0);
}

export function allCleared(progress: ProgressRecord): boolean {
  return LEVEL_IDS.every((id) => (progress.levels[id]?.stars ?? 0) > 0);
}

export interface RunRecordInput {
  mode: 'campaign' | 'endless' | 'daily';
  levelId: string;
  theme: ThemeId;
  dateKey?: string | null;
  won: boolean;
  stars: number;
  score: number;
  wavesCleared: number;
}

/** 写回最佳成绩（仅胜利计入战役星级 / 解锁；无尽与每日记录最高波数与分数）。 */
export function recordRun(progress: ProgressRecord, run: RunRecordInput): { newBest: boolean } {
  let newBest = false;
  if (run.mode === 'campaign') {
    const cur = progress.levels[run.levelId] ?? { stars: 0, score: 0, plays: 0 };
    if (run.won) {
      if (run.stars > cur.stars || run.score > cur.score) newBest = true;
      cur.stars = Math.max(cur.stars, run.stars);
      cur.score = Math.max(cur.score, run.score);
    }
    cur.plays += 1;
    progress.levels[run.levelId] = cur;
  } else if (run.mode === 'endless') {
    const cur = progress.endless[run.theme] ?? { waves: 0, score: 0, plays: 0 };
    if (run.wavesCleared > cur.waves || run.score > cur.score) newBest = true;
    cur.waves = Math.max(cur.waves, run.wavesCleared);
    cur.score = Math.max(cur.score, run.score);
    cur.plays += 1;
    progress.endless[run.theme] = cur;
  } else if (run.mode === 'daily') {
    const key = run.dateKey ?? '';
    const cur = progress.daily.dateKey === key ? progress.daily : { dateKey: key, waves: 0, score: 0, stars: 0, plays: 0 };
    if (run.won) {
      cur.stars = Math.max(cur.stars, run.stars);
      cur.score = Math.max(cur.score, run.score);
      cur.waves = Math.max(cur.waves, run.wavesCleared);
      newBest = true;
    }
    cur.plays += 1;
    progress.daily = cur;
  }
  return { newBest };
}