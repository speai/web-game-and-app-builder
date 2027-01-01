// idle-mine3d 本地选项 / 存档 / 资产 URL 常量（存储键统一 idlemine.* 前缀，避免与同源其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import type { MineMode, MineProgress, MineResult, MineTheme } from '@games3d/kernel-idle-mine3d';
import { MINE_MODES, MINE_THEMES } from '@games3d/kernel-idle-mine3d';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** 辅助连点：游戏内自动按节奏敲击矿脉（Studio 白标可开，默认关）。 */
  autoTap: boolean;
  /** 主菜单默认模式。 */
  mode: MineMode;
  /** 主菜单默认主题（daily 模式由日期决定）。 */
  theme: MineTheme;
  sound: boolean;
  volume: number;
}

export const DEFAULT_OPTIONS: GameOptions = {
  lang: 'zh',
  quality: 'auto',
  haptics: true,
  autoTap: false,
  mode: 'mine',
  theme: 'crystal',
  sound: true,
  volume: 0.8,
};

export const MODE_IDS: readonly MineMode[] = MINE_MODES;
export const THEME_IDS: readonly MineTheme[] = MINE_THEMES;
export const QUALITY_IDS: readonly QualitySetting[] = ['auto', 'ultra', 'high', 'smooth'];
export const MODEL_IDS: readonly string[] = [
  'mine-cart', 'rail-segment', 'pickaxe', 'miner', 'crystal-cluster',
  'ore-vein-crystal', 'ore-vein-gold', 'ore-vein-lava', 'support-frame', 'lantern',
  'crate', 'barrel', 'stalagmite', 'rock-a', 'rock-b', 'ladder', 'signpost', 'track-stop',
  'lift', 'gold-pile', 'torch', 'cave-post',
];

export function modelUrl(id: string): string {
  return `./assets/models/${id}.glb`;
}

export function caveTextureUrl(theme: MineTheme): string {
  return `./assets/textures/tex-idlemine-cave-${theme}.jpg`;
}

export function wallTextureUrl(theme: MineTheme): string {
  return `./assets/textures/tex-idlemine-wall-${theme}.jpg`;
}

export function wallNormalUrl(theme: MineTheme): string {
  return `./assets/textures/tex-idlemine-wall-${theme}-normal.jpg`;
}

export function gemTextureUrl(theme: MineTheme): string {
  return `./assets/textures/tex-idlemine-gem-${theme}.jpg`;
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

export const BGM_BY_THEME: Record<MineTheme, string> = {
  crystal: 'bgm-crystal-cavern',
  gold: 'bgm-gold-gulch',
  lava: 'bgm-magma-deep',
};

export function bgmUrl(theme: MineTheme): string {
  return `./assets/audio/${BGM_BY_THEME[theme]}.mp3`;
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

const OPTIONS_KEY = 'idlemine.options.v1';
const SAVE_KEY = 'idlemine.save.v1';

export function loadOptions(storage: SafeStorage): GameOptions {
  try {
    const p = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
    if (!p || typeof p !== 'object') return { ...DEFAULT_OPTIONS };
    return {
      lang: p.lang === 'en' ? 'en' : 'zh',
      quality: QUALITY_IDS.includes(p.quality as QualitySetting) ? (p.quality as QualitySetting) : 'auto',
      haptics: p.haptics !== false,
      autoTap: p.autoTap === true,
      mode: MODE_IDS.includes(p.mode as MineMode) ? (p.mode as MineMode) : 'mine',
      theme: THEME_IDS.includes(p.theme as MineTheme) ? (p.theme as MineTheme) : 'crystal',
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

/** 白标配置覆盖：模板选项只覆盖显式给出的字段（mode / theme / haptics / autoTap）。 */
export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg) return base;
  const o = cfg.options ?? {};
  const out: GameOptions = { ...base };
  if (MODE_IDS.includes(o.mode as MineMode)) out.mode = o.mode as MineMode;
  if (THEME_IDS.includes(o.theme as MineTheme)) out.theme = o.theme as MineTheme;
  if (typeof o.haptics === 'boolean') out.haptics = o.haptics;
  if (typeof o.autoTap === 'boolean') out.autoTap = o.autoTap;
  return out;
}

export interface IdleSave {
  /** 主矿洞（经典放置）进度；首次进入为 null。 */
  progress: MineProgress | null;
  bestDepth: number;
  bestOre: number;
  rushBest: number;
  rushStars: number;
  dailyDate: string | null;
  dailyBest: number;
  dailyStars: number;
  plays: number;
  /** 上次离开时间（epoch ms），仅用于离线收益；0 表示无记录。 */
  lastSeenAt: number;
}

export function emptySave(): IdleSave {
  return {
    progress: null,
    bestDepth: 0,
    bestOre: 0,
    rushBest: 0,
    rushStars: 0,
    dailyDate: null,
    dailyBest: 0,
    dailyStars: 0,
    plays: 0,
    lastSeenAt: 0,
  };
}

function sanitizeProgress(p: MineProgress | null | undefined): MineProgress | null {
  if (!p || typeof p !== 'object') return null;
  if (!THEME_IDS.includes(p.theme as MineTheme)) return null;
  const depth = Number.isFinite(p.depth) ? Math.max(1, Math.floor(p.depth)) : 1;
  const up = p.upgrades ?? ({} as MineProgress['upgrades']);
  return {
    theme: p.theme,
    ore: Number.isFinite(p.ore) ? Math.max(0, p.ore) : 0,
    totalOre: Number.isFinite(p.totalOre) ? Math.max(0, p.totalOre) : 0,
    clicks: Number.isFinite(p.clicks) ? Math.max(0, Math.floor(p.clicks)) : 0,
    crits: Number.isFinite(p.crits) ? Math.max(0, Math.floor(p.crits)) : 0,
    depth,
    layerMined: Number.isFinite(p.layerMined) ? Math.max(0, p.layerMined) : 0,
    layerGoal: Number.isFinite(p.layerGoal) ? Math.max(1, p.layerGoal) : 60,
    upgrades: {
      pick: Math.max(0, Math.floor(Number(up.pick) || 0)),
      miner: Math.max(0, Math.floor(Number(up.miner) || 0)),
      cart: Math.max(0, Math.floor(Number(up.cart) || 0)),
      lamp: Math.max(0, Math.floor(Number(up.lamp) || 0)),
    },
    elapsed: Number.isFinite(p.elapsed) ? Math.max(0, p.elapsed) : 0,
    layersDescended: Number.isFinite(p.layersDescended) ? Math.max(0, Math.floor(p.layersDescended)) : Math.max(0, depth - 1),
    seed: Number.isFinite(p.seed) ? Math.floor(p.seed) : 1337,
  };
}

export function loadSave(storage: SafeStorage): IdleSave {
  try {
    const p = storage.getJson<Partial<IdleSave>>(SAVE_KEY, {});
    if (!p || typeof p !== 'object') return emptySave();
    const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
    return {
      progress: sanitizeProgress(p.progress),
      bestDepth: Math.floor(num(p.bestDepth)),
      bestOre: Math.floor(num(p.bestOre)),
      rushBest: Math.floor(num(p.rushBest)),
      rushStars: Math.min(3, Math.max(0, Math.floor(num(p.rushStars)))),
      dailyDate: typeof p.dailyDate === 'string' ? p.dailyDate : null,
      dailyBest: Math.floor(num(p.dailyBest)),
      dailyStars: Math.min(3, Math.max(0, Math.floor(num(p.dailyStars)))),
      plays: Math.floor(num(p.plays)),
      lastSeenAt: Math.floor(num(p.lastSeenAt)),
    };
  } catch {
    return emptySave();
  }
}

export function saveData(storage: SafeStorage, save: IdleSave): void {
  try {
    storage.setJson(SAVE_KEY, {
      v: 1,
      progress: save.progress,
      bestDepth: save.bestDepth,
      bestOre: save.bestOre,
      rushBest: save.rushBest,
      rushStars: save.rushStars,
      dailyDate: save.dailyDate,
      dailyBest: save.dailyBest,
      dailyStars: save.dailyStars,
      plays: save.plays,
      lastSeenAt: save.lastSeenAt,
    });
  } catch {
    /* ignore */
  }
}

export interface RecordOutcome {
  save: IdleSave;
  newBestDepth: boolean;
  newBestOre: boolean;
  newBestRush: boolean;
  newDailyBest: boolean;
}

/** 把一局结算写入存档（不修改入参，返回新存档与破纪录标记）。主矿洞进度由 main 另行保存。 */
export function recordResult(prev: IdleSave, result: MineResult): RecordOutcome {
  const save: IdleSave = { ...prev, progress: prev.progress };
  let newBestDepth = false;
  let newBestOre = false;
  let newBestRush = false;
  let newDailyBest = false;
  if (!result.quit) {
    save.plays = prev.plays + 1;
    if (result.mode === 'mine') {
      if (result.depth > save.bestDepth) {
        save.bestDepth = result.depth;
        newBestDepth = true;
      }
      if (result.totalOre > save.bestOre) {
        save.bestOre = result.totalOre;
        newBestOre = true;
      }
    } else if (result.mode === 'rush') {
      if (result.score > save.rushBest) {
        save.rushBest = result.score;
        save.rushStars = result.stars;
        newBestRush = true;
      }
    } else if (result.mode === 'daily' && result.dateKey) {
      if (save.dailyDate !== result.dateKey || result.score > save.dailyBest) {
        save.dailyDate = result.dateKey;
        save.dailyBest = result.score;
        save.dailyStars = result.stars;
        newDailyBest = true;
      }
    }
  }
  return { save, newBestDepth, newBestOre, newBestRush, newDailyBest };
}

export function starsRuleText(lang: Lang): string {
  return lang === 'zh' ? '敲击矿脉 · 暴击 ×3 · 升级矿工与矿车自动开采' : 'Tap the vein · Crit ×3 · Hire miners & carts to auto-mine';
}