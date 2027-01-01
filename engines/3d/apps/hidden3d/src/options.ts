// hidden3d 本地选项 / 存档 / 资产 URL 常量（存储键统一 hidden3d.* 前缀，避免与同源其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import type { HiddenMode, HiddenResult, SceneId } from '@games3d/kernel-hidden3d';
import { HIDDEN_MODES, HIDDEN_SCENES } from '@games3d/kernel-hidden3d';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** 辅助找物（Studio 白标可开，默认关）：自动按节奏点亮并找出清单目标。 */
  autoFind: boolean;
  /** 进入对局默认开启放大镜（2 倍近景观察）。 */
  magnifier: boolean;
  /** 主菜单默认模式。 */
  mode: HiddenMode;
  /** 主菜单默认场景（daily 模式由日期决定）。 */
  scene: SceneId;
  sound: boolean;
  volume: number;
}

export const DEFAULT_OPTIONS: GameOptions = {
  lang: 'zh',
  quality: 'auto',
  haptics: true,
  autoFind: false,
  magnifier: false,
  mode: 'timed',
  scene: 'attic',
  sound: true,
  volume: 0.8,
};

export const MODE_IDS: readonly HiddenMode[] = HIDDEN_MODES;
export const SCENE_IDS: readonly SceneId[] = HIDDEN_SCENES;
export const QUALITY_IDS: readonly QualitySetting[] = ['auto', 'ultra', 'high', 'smooth'];

export const FURNITURE_IDS: readonly string[] = ['shelf', 'rug', 'chest', 'floor-lamp', 'cushion', 'crate'];
export const SHELL_IDS: Record<SceneId, string> = { attic: 'attic-shell', toys: 'toys-shell', sub: 'sub-shell' };
export const SCENE_ITEMS: Record<SceneId, readonly string[]> = {
  attic: ['spellbook', 'crystal-ball', 'owl', 'potion', 'candle', 'key', 'pocket-watch', 'mushroom', 'teapot', 'wand'],
  toys: ['teddy', 'robot', 'rocket', 'blocks', 'drum', 'top', 'train', 'kite', 'ball', 'dino'],
  sub: ['dive-helmet', 'shell', 'starfish', 'pearl', 'anchor', 'compass', 'message-bottle', 'octopus', 'seahorse', 'bubble-lamp'],
};
/** 39 个原创 GLB 全量清单（启动预加载 / 单文件内联 / 清单一致性）。 */
export const MODEL_IDS: readonly string[] = [
  'attic-shell', 'toys-shell', 'sub-shell',
  'shelf', 'rug', 'chest', 'floor-lamp', 'cushion', 'crate',
  ...SCENE_ITEMS.attic,
  ...SCENE_ITEMS.toys,
  ...SCENE_ITEMS.sub,
];

export function modelUrl(id: string): string {
  return `./assets/models/${id}.glb`;
}

export function muralTextureUrl(scene: SceneId): string {
  return `./assets/textures/tex-hidden-${scene}-mural.jpg`;
}

export function wallTextureUrl(scene: SceneId): string {
  return `./assets/textures/tex-hidden-${scene}-wall.jpg`;
}

export function wallNormalUrl(scene: SceneId): string {
  return `./assets/textures/tex-hidden-${scene}-wall-normal.jpg`;
}

export function floorTextureUrl(scene: SceneId): string {
  return `./assets/textures/tex-hidden-${scene}-floor.jpg`;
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

export const BGM_BY_SCENE: Record<SceneId, string> = {
  attic: 'bgm-attic-musicbox',
  toys: 'bgm-toys-march',
  sub: 'bgm-sub-dive',
};

export function bgmUrl(scene: SceneId): string {
  return `./assets/audio/${BGM_BY_SCENE[scene]}.mp3`;
}

export const CUE_FILES: Record<string, string> = {
  tap: './assets/audio/sfx-tap.mp3',
  crit: './assets/audio/sfx-crit.mp3',
  break: './assets/audio/sfx-break.mp3',
  layer: './assets/audio/sfx-layer.mp3',
  buy: './assets/audio/sfx-buy.mp3',
  deny: './assets/audio/sfx-deny.mp3',
  cart: './assets/audio/sfx-cart.mp3',
  gem: './assets/audio/sfx-gem.mp3',
  offline: './assets/audio/sfx-offline.mp3',
  timeup: './assets/audio/sfx-timeup.mp3',
  win: './assets/audio/sfx-win.mp3',
  lose: './assets/audio/sfx-lose.mp3',
  'ui-tap': './assets/audio/sfx-ui-tap.mp3',
  'ui-confirm': './assets/audio/sfx-ui-confirm.mp3',
  'ui-cancel': './assets/audio/sfx-ui-cancel.mp3',
  star: './assets/audio/sfx-star.mp3',
};

// ---------------------------------------------------------------------------- 选项 / 存档

const OPTIONS_KEY = 'hidden3d.options.v1';
const SAVE_KEY = 'hidden3d.save.v1';

export function loadOptions(storage: SafeStorage): GameOptions {
  try {
    const p = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
    if (!p || typeof p !== 'object') return { ...DEFAULT_OPTIONS };
    return {
      lang: p.lang === 'en' ? 'en' : 'zh',
      quality: QUALITY_IDS.includes(p.quality as QualitySetting) ? (p.quality as QualitySetting) : 'auto',
      haptics: p.haptics !== false,
      autoFind: p.autoFind === true,
      magnifier: p.magnifier === true,
      mode: MODE_IDS.includes(p.mode as HiddenMode) ? (p.mode as HiddenMode) : 'timed',
      scene: SCENE_IDS.includes(p.scene as SceneId) ? (p.scene as SceneId) : 'attic',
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

/** 白标配置覆盖：模板选项只覆盖显式给出的字段（mode / scene / haptics / autoFind / magnifier）。 */
export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg) return base;
  const o = cfg.options ?? {};
  const out: GameOptions = { ...base };
  if (MODE_IDS.includes(o.mode as HiddenMode)) out.mode = o.mode as HiddenMode;
  if (SCENE_IDS.includes(o.scene as SceneId)) out.scene = o.scene as SceneId;
  if (typeof o.haptics === 'boolean') out.haptics = o.haptics;
  if (typeof o.autoFind === 'boolean') out.autoFind = o.autoFind;
  if (typeof o.magnifier === 'boolean') out.magnifier = o.magnifier;
  return out;
}

export type BestTable = Record<HiddenMode, Record<SceneId, number>>;
export type StarTable = Record<HiddenMode, Record<SceneId, number>>;

export interface HiddenSave {
  best: BestTable;
  stars: StarTable;
  dailyDate: string | null;
  dailyBest: number;
  dailyStars: number;
  dailyScene: SceneId | null;
  plays: number;
  foundTotal: number;
  lastScene: SceneId | null;
  lastMode: HiddenMode | null;
}

function zeroTable(): Record<SceneId, number> {
  return { attic: 0, toys: 0, sub: 0 };
}

export function emptySave(): HiddenSave {
  return {
    best: { timed: zeroTable(), zen: zeroTable(), daily: zeroTable() },
    stars: { timed: zeroTable(), zen: zeroTable(), daily: zeroTable() },
    dailyDate: null,
    dailyBest: 0,
    dailyStars: 0,
    dailyScene: null,
    plays: 0,
    foundTotal: 0,
    lastScene: null,
    lastMode: null,
  };
}

export function loadSave(storage: SafeStorage): HiddenSave {
  try {
    const p = storage.getJson<Partial<HiddenSave>>(SAVE_KEY, {});
    if (!p || typeof p !== 'object') return emptySave();
    const base = emptySave();
    const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
    for (const m of HIDDEN_MODES) {
      for (const s of HIDDEN_SCENES) {
        base.best[m][s] = num(p.best?.[m]?.[s]);
        base.stars[m][s] = Math.min(3, num(p.stars?.[m]?.[s]));
      }
    }
    base.dailyDate = typeof p.dailyDate === 'string' ? p.dailyDate : null;
    base.dailyBest = num(p.dailyBest);
    base.dailyStars = Math.min(3, num(p.dailyStars));
    base.dailyScene = SCENE_IDS.includes(p.dailyScene as SceneId) ? (p.dailyScene as SceneId) : null;
    base.plays = num(p.plays);
    base.foundTotal = num(p.foundTotal);
    base.lastScene = SCENE_IDS.includes(p.lastScene as SceneId) ? (p.lastScene as SceneId) : null;
    base.lastMode = MODE_IDS.includes(p.lastMode as HiddenMode) ? (p.lastMode as HiddenMode) : null;
    return base;
  } catch {
    return emptySave();
  }
}

export function saveData(storage: SafeStorage, save: HiddenSave): void {
  try {
    storage.setJson(SAVE_KEY, { v: 1, ...save });
  } catch {
    /* ignore */
  }
}

export interface RecordOutcome {
  save: HiddenSave;
  newBest: boolean;
}

/** 把一局结算写入存档（不修改入参，返回新存档与破纪录标记）。quit 不记纪录也不计场次。 */
export function recordResult(prev: HiddenSave, result: HiddenResult): RecordOutcome {
  const save: HiddenSave = {
    ...prev,
    best: { timed: { ...prev.best.timed }, zen: { ...prev.best.zen }, daily: { ...prev.best.daily } },
    stars: { timed: { ...prev.stars.timed }, zen: { ...prev.stars.zen }, daily: { ...prev.stars.daily } },
  };
  let newBest = false;
  if (result.reason === 'quit') return { save, newBest };
  save.plays = prev.plays + 1;
  save.foundTotal = prev.foundTotal + result.found;
  save.lastScene = result.scene;
  save.lastMode = result.mode;
  if (result.mode === 'daily' && result.dateKey) {
    if (save.dailyDate !== result.dateKey || result.score > save.dailyBest) {
      save.dailyDate = result.dateKey;
      save.dailyBest = result.score;
      save.dailyStars = result.stars;
      save.dailyScene = result.scene;
      newBest = result.score > 0;
    }
    if (result.score > save.best.daily[result.scene]) save.best.daily[result.scene] = result.score;
  } else {
    const m = result.mode;
    if (result.score > save.best[m][result.scene]) {
      save.best[m][result.scene] = result.score;
      save.stars[m][result.scene] = result.stars;
      newBest = result.score > 0;
    }
  }
  return { save, newBest };
}

export function bestOf(save: HiddenSave, mode: HiddenMode, scene: SceneId): number {
  if (mode === 'daily') return save.best.daily[scene];
  return save.best[mode][scene];
}

export function starsOf(save: HiddenSave, mode: HiddenMode, scene: SceneId): number {
  if (mode === 'daily') return save.stars.daily[scene];
  return save.stars[mode][scene];
}