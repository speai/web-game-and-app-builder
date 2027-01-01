// golf3d 本地选项 / 进度 / 资产 URL 常量（存储键统一 golf3d.* 前缀，避免与同源其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import { GOLF_MODES, GOLF_WORLDS, type GolfMode, type GolfWorld } from '@games3d/kernel-golf3d';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';
export type GuideSetting = 'full' | 'short' | 'off';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** Studio 白标玩法参数（createWhitelabelRuntime / Studio 导出注入）。 */
  tourHoles: number;
  guide: GuideSetting;
  autoAdvance: boolean;
}

export const DEFAULT_OPTIONS: GameOptions = {
  lang: 'zh',
  quality: 'auto',
  haptics: true,
  tourHoles: 18,
  guide: 'full',
  autoAdvance: true,
};

export const WORLD_IDS: readonly GolfWorld[] = GOLF_WORLDS;
export const MODE_IDS: readonly GolfMode[] = GOLF_MODES;

export const MODEL_IDS: readonly string[] = [
  'green',
  'rail',
  'corner',
  'windmill',
  'mover',
  'bumper',
  'boost',
  'cup-flag',
  'ball',
  'putter',
  'trophy',
  'env-garden',
  'env-island',
  'env-space',
];

export function modelUrl(id: string): string {
  return `./assets/models/${id}.glb`;
}

export function ballNormalUrl(): string {
  return './assets/textures/golf-ball-normal.jpg';
}

export interface WorldTextures {
  fairway: string;
  fairwayNormal: string;
  rail: string;
  railNormal: string;
  ground: string;
  groundNormal: string;
  sand: string;
  sandNormal: string;
  art: string;
}

export const WORLD_TEXTURES: Record<GolfWorld, WorldTextures> = {
  garden: tx('garden'),
  island: tx('island'),
  space: tx('space'),
};

function tx(world: GolfWorld): WorldTextures {
  const base = `./assets/textures/tex-golf3d-${world}`;
  return {
    fairway: `${base}-fairway.jpg`,
    fairwayNormal: `${base}-fairway-normal.jpg`,
    rail: `${base}-rail.jpg`,
    railNormal: `${base}-rail-normal.jpg`,
    ground: `${base}-ground.jpg`,
    groundNormal: `${base}-ground-normal.jpg`,
    sand: `${base}-sand.jpg`,
    sandNormal: `${base}-sand-normal.jpg`,
    art: `./assets/textures/tex-golf3d-art-${world}.jpg`,
  };
}

// 主菜单三世界缩略图：初始化指向静态路径；启动时经 fetch → blob URL 解析（单文件 file:// 下 fetch shim 也能命中内联资产）
export const ART_URLS: Record<GolfWorld, string> = {
  garden: WORLD_TEXTURES.garden.art,
  island: WORLD_TEXTURES.island.art,
  space: WORLD_TEXTURES.space.art,
};

export async function preloadArtUrls(): Promise<void> {
  await Promise.all(
    GOLF_WORLDS.map(async (w) => {
      try {
        const res = await fetch(WORLD_TEXTURES[w].art);
        if (!res.ok) return;
        const blob = await res.blob();
        ART_URLS[w] = URL.createObjectURL(blob);
      } catch {
        /* 保持静态路径兜底 */
      }
    }),
  );
}

export const BGM_URLS: Record<GolfWorld, string> = {
  garden: './assets/audio/bgm-garden.mp3',
  island: './assets/audio/bgm-island.mp3',
  space: './assets/audio/bgm-space.mp3',
};

/** 1.2.0-β/rc 素材库自选配乐：Studio 导出勾选其它 BGM 时，文件固定打包为 ./assets/audio/bgm/studio-selected.mp3。 */
export const STUDIO_SELECTED_BGM_URL = './assets/audio/bgm/studio-selected.mp3';
let studioSelectedBgmUrl: string | undefined;
/** 由 main 在启动时按白标配置 assets.bgm 调用；设置后各 bgmForX 统一返回选中曲目。 */
export function setStudioSelectedBgmUrl(url?: string): void {
  studioSelectedBgmUrl = url;
}

export function bgmForWorld(world: GolfWorld): { id: string; url: string } {
  if (studioSelectedBgmUrl) return { id: 'bgm-studio-selected', url: studioSelectedBgmUrl };
  return { id: `bgm-${world}`, url: BGM_URLS[world] };
}

export interface TourBest {
  stars: number;
  score: number;
  bestToPar: number;
  aces: number;
  plays: number;
}

export interface DailyBest {
  dateKey: string;
  holeId: string;
  stars: number;
  score: number;
  bestStrokes: number;
  plays: number;
}

export interface AceBest {
  stars: number;
  bestAces: number;
  score: number;
  plays: number;
}

export interface ProgressRecord {
  tour: TourBest;
  daily: DailyBest;
  ace: AceBest;
}

export function emptyProgress(): ProgressRecord {
  return {
    tour: { stars: 0, score: 0, bestToPar: 0, aces: 0, plays: 0 },
    daily: { dateKey: '', holeId: '', stars: 0, score: 0, bestStrokes: 0, plays: 0 },
    ace: { stars: 0, bestAces: 0, score: 0, plays: 0 },
  };
}

const OPTIONS_KEY = 'golf3d.options.v1';
const PROGRESS_KEY = 'golf3d.progress.v1';

export function loadOptions(storage: SafeStorage): GameOptions {
  const raw = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
  const merged: GameOptions = { ...DEFAULT_OPTIONS };
  if (raw && typeof raw === 'object') {
    if (raw.lang === 'zh' || raw.lang === 'en') merged.lang = raw.lang;
    if (raw.quality === 'auto' || raw.quality === 'ultra' || raw.quality === 'high' || raw.quality === 'smooth') merged.quality = raw.quality;
    if (typeof raw.haptics === 'boolean') merged.haptics = raw.haptics;
    const rawGuide = (raw as Record<string, unknown>).guide;
    if (rawGuide === 'full' || rawGuide === 'short' || rawGuide === 'off') merged.guide = rawGuide;
    const rawHoles = Number((raw as Record<string, unknown>).tourHoles);
    if (rawHoles === 9 || rawHoles === 18) merged.tourHoles = rawHoles;
    const rawAuto = (raw as Record<string, unknown>).autoAdvance;
    if (typeof rawAuto === 'boolean') merged.autoAdvance = rawAuto;
  }
  return merged;
}

export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg || cfg.template !== 'golf3d') return base;
  const o = cfg.options as Record<string, unknown>;
  const holes = Number(o.tourHoles);
  const guide = o.guide;
  return {
    ...base,
    tourHoles: holes === 9 || holes === 18 ? holes : base.tourHoles,
    guide: guide === 'full' || guide === 'short' || guide === 'off' ? guide : base.guide,
    autoAdvance: typeof o.autoAdvance === 'boolean' ? o.autoAdvance : base.autoAdvance,
    haptics: typeof o.haptics === 'boolean' ? o.haptics : base.haptics,
  };
}

export function saveOptions(storage: SafeStorage, options: GameOptions): void {
  storage.setJson(OPTIONS_KEY, options);
}

export function loadProgress(storage: SafeStorage): ProgressRecord {
  const raw = storage.getJson<Partial<ProgressRecord>>(PROGRESS_KEY, {});
  const out = emptyProgress();
  if (raw && typeof raw === 'object') {
    if (raw.tour && typeof raw.tour === 'object') {
      const b = raw.tour as Partial<TourBest>;
      out.tour = {
        stars: Math.max(0, Math.min(3, Math.round(Number(b.stars) || 0))),
        score: Math.max(0, Math.round(Number(b.score) || 0)),
        bestToPar: Math.max(-20, Math.min(30, Math.round(Number(b.bestToPar) || 0))),
        aces: Math.max(0, Math.round(Number(b.aces) || 0)),
        plays: Math.max(0, Math.round(Number(b.plays) || 0)),
      };
    }
    if (raw.daily && typeof raw.daily === 'object') {
      const d = raw.daily as Partial<DailyBest>;
      out.daily = {
        dateKey: typeof d.dateKey === 'string' ? d.dateKey : '',
        holeId: typeof d.holeId === 'string' ? d.holeId : '',
        stars: Math.max(0, Math.min(3, Math.round(Number(d.stars) || 0))),
        score: Math.max(0, Math.round(Number(d.score) || 0)),
        bestStrokes: Math.max(0, Math.round(Number(d.bestStrokes) || 0)),
        plays: Math.max(0, Math.round(Number(d.plays) || 0)),
      };
    }
    if (raw.ace && typeof raw.ace === 'object') {
      const a = raw.ace as Partial<AceBest>;
      out.ace = {
        stars: Math.max(0, Math.min(3, Math.round(Number(a.stars) || 0))),
        bestAces: Math.max(0, Math.round(Number(a.bestAces) || 0)),
        score: Math.max(0, Math.round(Number(a.score) || 0)),
        plays: Math.max(0, Math.round(Number(a.plays) || 0)),
      };
    }
  }
  return out;
}

export function saveProgress(storage: SafeStorage, progress: ProgressRecord): void {
  storage.setJson(PROGRESS_KEY, progress);
}

export interface RunRecordInput {
  mode: GolfMode;
  dateKey?: string | null;
  holeId?: string;
  won: boolean;
  stars: number;
  score: number;
  toPar: number;
  strokes: number;
  aces: number;
}

/** 写回最佳成绩：巡回记录最高星级/分数与最佳低于标准杆；每日按 dateKey 记录当日最佳；一杆挑战记录最多一杆洞。 */
export function recordRun(progress: ProgressRecord, run: RunRecordInput): { newBest: boolean } {
  let newBest = false;
  if (run.mode === 'tour') {
    const cur = progress.tour;
    const firstWin = run.won && cur.stars === 0;
    const betterPar = run.won && (cur.plays === 0 || run.toPar < cur.bestToPar);
    if ((run.won && (run.stars > cur.stars || run.score > cur.score)) || betterPar) newBest = true;
    if (run.won) {
      cur.stars = Math.max(cur.stars, run.stars);
      cur.score = Math.max(cur.score, run.score);
      cur.bestToPar = cur.plays === 0 || firstWin || run.toPar < cur.bestToPar ? run.toPar : cur.bestToPar;
      cur.aces = Math.max(cur.aces, run.aces);
    }
    cur.plays += 1;
  } else if (run.mode === 'daily') {
    const key = run.dateKey ?? '';
    const cur = progress.daily.dateKey === key ? progress.daily : { dateKey: key, holeId: run.holeId ?? '', stars: 0, score: 0, bestStrokes: 0, plays: 0 };
    const betterStrokes = run.won && (cur.bestStrokes === 0 || run.strokes < cur.bestStrokes);
    if (run.score > cur.score || (run.won && run.stars > cur.stars) || betterStrokes) newBest = true;
    cur.holeId = run.holeId ?? cur.holeId;
    cur.score = Math.max(cur.score, run.score);
    if (run.won) {
      cur.stars = Math.max(cur.stars, run.stars);
      cur.bestStrokes = cur.bestStrokes === 0 || betterStrokes ? run.strokes : cur.bestStrokes;
    }
    cur.plays += 1;
    progress.daily = cur;
  } else {
    const cur = progress.ace;
    if (run.aces > cur.bestAces || run.score > cur.score || (run.won && run.stars > cur.stars)) newBest = true;
    cur.bestAces = Math.max(cur.bestAces, run.aces);
    cur.score = Math.max(cur.score, run.score);
    if (run.won) cur.stars = Math.max(cur.stars, run.stars);
    cur.plays += 1;
  }
  return { newBest };
}