// room-decor 本地选项 / 进度 / 资产 URL 常量（存储键统一 roomdecor.* 前缀，避免与同源其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import {
  FLOORINGS,
  FLOORINGS as FLOORS,
  PAINTING_TEXTURE,
  ROOM_ITEM_IDS,
  ROOM_ITEMS,
  WALLPAPERS,
  type ItemCategory,
  type ItemDef,
  type RoomMode,
  type TimeOfDay,
} from '@games3d/kernel-room-decor';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** 自由装修首次进入时载入 10 件起始样板间（Studio 白标可关，变成空房间起步）。 */
  starter: boolean;
  /** 拍照 / 观赏时启用移轴景深（高画质档位生效）。 */
  photoTilt: boolean;
  /** 主菜单默认选中的模式（Studio 白标「起始模式」）。 */
  defaultMode: RoomMode;
}

export const DEFAULT_OPTIONS: GameOptions = {
  lang: 'zh',
  quality: 'auto',
  haptics: true,
  starter: true,
  photoTilt: true,
  defaultMode: 'free',
};

export const MODE_IDS: readonly RoomMode[] = ['free', 'task', 'daily'];
export const CATEGORY_TABS: readonly (ItemCategory | 'all')[] = ['all', 'seating', 'table', 'storage', 'bed', 'rug', 'plant', 'light', 'wall'];
export const ITEM_LIST: readonly ItemDef[] = ROOM_ITEMS;
export const SHELL_ID = 'room-shell';
export const MODEL_IDS: readonly string[] = [SHELL_ID, ...ROOM_ITEM_IDS];

export function modelUrl(id: string): string {
  return `./assets/models/${id}.glb`;
}

export interface WallpaperTexture {
  base: string;
  normal: string;
}
export interface FloorTexture {
  base: string;
  normal: string;
}

const WALL_IDS = ['cream', 'sage', 'dusk'] as const;
const FLOOR_IDS = ['oak', 'terrazzo', 'walnut'] as const;

export const WALLPAPER_TEXTURES: readonly WallpaperTexture[] = WALL_IDS.map((id) => ({
  base: `./assets/textures/tex-roomdecor-wall-${id}.jpg`,
  normal: `./assets/textures/tex-roomdecor-wall-${id}-normal.jpg`,
}));

export const FLOOR_TEXTURES: readonly FloorTexture[] = FLOOR_IDS.map((id) => ({
  base: `./assets/textures/tex-roomdecor-floor-${id}.jpg`,
  normal: `./assets/textures/tex-roomdecor-floor-${id}-normal.jpg`,
}));

export function artTextureUrl(itemId: string): string | null {
  const f = PAINTING_TEXTURE[itemId];
  return f ? `./assets/textures/${f}` : null;
}

/** 单文件导出（file://）下，把 ./assets/** 图片路径解析成内联 data URI；普通部署原样返回。 */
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

export const BGM_IDS = ['bgm-cream-morning', 'bgm-sage-garden', 'bgm-dusk-lounge'] as const;
export type BgmId = (typeof BGM_IDS)[number];

export function bgmForWallpaper(index: number): BgmId {
  return BGM_IDS[Math.max(0, Math.min(BGM_IDS.length - 1, index))] ?? BGM_IDS[0]!;
}

export function bgmUrl(id: BgmId): string {
  return `./assets/audio/${id}.mp3`;
}

export const CUE_FILES: Record<string, string> = {
  place: './assets/audio/sfx-place.mp3',
  pick: './assets/audio/sfx-pick.mp3',
  rotate: './assets/audio/sfx-rotate.mp3',
  delete: './assets/audio/sfx-delete.mp3',
  color: './assets/audio/sfx-color.mp3',
  wallpaper: './assets/audio/sfx-wallpaper.mp3',
  floor: './assets/audio/sfx-floor.mp3',
  daynight: './assets/audio/sfx-daynight.mp3',
  'ui-tap': './assets/audio/sfx-ui-tap.mp3',
  'ui-toggle': './assets/audio/sfx-ui-toggle.mp3',
  'ui-confirm': './assets/audio/sfx-ui-confirm.mp3',
  'ui-cancel': './assets/audio/sfx-ui-cancel.mp3',
  'task-complete': './assets/audio/sfx-task-complete.mp3',
  star: './assets/audio/sfx-star.mp3',
  photo: './assets/audio/sfx-photo.mp3',
  error: './assets/audio/sfx-error.mp3',
};
export type CueName = keyof typeof CUE_FILES;

export function wallpaperName(i: number, lang: Lang): string {
  const w = WALLPAPERS[i] ?? WALLPAPERS[0]!;
  return lang === 'en' ? w.nameEn : w.name;
}
export function flooringName(i: number, lang: Lang): string {
  const f = FLOORINGS[i] ?? FLOORS[0]!;
  return lang === 'en' ? f.nameEn : f.name;
}
export function itemName(def: ItemDef, lang: Lang): string {
  return lang === 'en' ? def.nameEn : def.name;
}
export function timeLabel(t: TimeOfDay, lang: Lang): string {
  if (t === 'night') return lang === 'en' ? 'Night' : '夜晚';
  return lang === 'en' ? 'Day' : '白天';
}

// ---------------------------------------------------------------------------
// 进度（主题最佳 / 每日最佳 / 自由最佳）
// ---------------------------------------------------------------------------

export interface TaskBest {
  best: number;
  stars: number;
}

export interface ProgressRecord {
  tasks: Record<string, TaskBest>;
  daily: { dayKey: string; taskId: string; best: number; stars: number };
  freeBest: number;
  plays: number;
}

export function emptyProgress(): ProgressRecord {
  return { tasks: {}, daily: { dayKey: '', taskId: '', best: 0, stars: 0 }, freeBest: 0, plays: 0 };
}

export interface RunRecordInput {
  mode: RoomMode;
  taskId: string | null;
  dayKey?: string | null;
  score: number;
  stars: number;
}

export function recordRun(progress: ProgressRecord, run: RunRecordInput): { newBest: boolean } {
  let newBest = false;
  if (run.mode === 'task' && run.taskId) {
    const cur = progress.tasks[run.taskId] ?? { best: 0, stars: 0 };
    if (run.score > cur.best || run.stars > cur.stars) newBest = true;
    progress.tasks[run.taskId] = { best: Math.max(cur.best, run.score), stars: Math.max(cur.stars, run.stars) };
  } else if (run.mode === 'daily' && run.dayKey) {
    const cur = progress.daily.dayKey === run.dayKey ? progress.daily : { dayKey: run.dayKey, taskId: run.taskId ?? '', best: 0, stars: 0 };
    if (run.score > cur.best || run.stars > cur.stars) newBest = true;
    progress.daily = { dayKey: run.dayKey, taskId: run.taskId ?? cur.taskId, best: Math.max(cur.best, run.score), stars: Math.max(cur.stars, run.stars) };
  } else if (run.mode === 'free') {
    if (run.score > progress.freeBest) {
      progress.freeBest = run.score;
      newBest = progress.freeBest > 0;
    }
  }
  progress.plays += 1;
  return { newBest };
}

const OPTIONS_KEY = 'roomdecor.options.v1';
const PROGRESS_KEY = 'roomdecor.progress.v1';

export function loadOptions(storage: SafeStorage): GameOptions {
  const raw = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
  const merged: GameOptions = { ...DEFAULT_OPTIONS };
  if (raw && typeof raw === 'object') {
    if (raw.lang === 'zh' || raw.lang === 'en') merged.lang = raw.lang;
    if (raw.quality === 'auto' || raw.quality === 'ultra' || raw.quality === 'high' || raw.quality === 'smooth') merged.quality = raw.quality;
    if (typeof raw.haptics === 'boolean') merged.haptics = raw.haptics;
    if (typeof raw.starter === 'boolean') merged.starter = raw.starter;
    if (typeof raw.photoTilt === 'boolean') merged.photoTilt = raw.photoTilt;
    if (raw.defaultMode === 'free' || raw.defaultMode === 'task' || raw.defaultMode === 'daily') merged.defaultMode = raw.defaultMode;
  }
  return merged;
}

export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg || cfg.template !== 'room-decor') return base;
  const o = cfg.options as Record<string, unknown>;
  const mode = o.mode;
  return {
    ...base,
    defaultMode: mode === 'free' || mode === 'task' || mode === 'daily' ? mode : base.defaultMode,
    starter: typeof o.starter === 'boolean' ? o.starter : base.starter,
    haptics: typeof o.haptics === 'boolean' ? o.haptics : base.haptics,
    photoTilt: typeof o.photoTilt === 'boolean' ? o.photoTilt : base.photoTilt,
  };
}

export function saveOptions(storage: SafeStorage, options: GameOptions): void {
  storage.setJson(OPTIONS_KEY, options);
}

export function loadProgress(storage: SafeStorage): ProgressRecord {
  const raw = storage.getJson<Partial<ProgressRecord>>(PROGRESS_KEY, {});
  const out = emptyProgress();
  if (raw && typeof raw === 'object') {
    if (raw.tasks && typeof raw.tasks === 'object') {
      for (const [k, v] of Object.entries(raw.tasks)) {
        const best = Math.max(0, Math.min(1000, Math.round(Number(v?.best) || 0)));
        const stars = Math.max(0, Math.min(3, Math.round(Number(v?.stars) || 0)));
        if (best > 0 || stars > 0) out.tasks[k] = { best, stars };
      }
    }
    const d = raw.daily;
    if (d && typeof d === 'object') {
      out.daily = {
        dayKey: typeof d.dayKey === 'string' ? d.dayKey : '',
        taskId: typeof d.taskId === 'string' ? d.taskId : '',
        best: Math.max(0, Math.min(1000, Math.round(Number(d.best) || 0))),
        stars: Math.max(0, Math.min(3, Math.round(Number(d.stars) || 0))),
      };
    }
    out.freeBest = Math.max(0, Math.min(1000, Math.round(Number(raw.freeBest) || 0)));
    out.plays = Math.max(0, Math.round(Number(raw.plays) || 0));
  }
  return out;
}

export function saveProgress(storage: SafeStorage, progress: ProgressRecord): void {
  storage.setJson(PROGRESS_KEY, progress);
}

export const SAVE_KEY = 'roomdecor.save.v1';