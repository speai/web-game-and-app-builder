// rogue3d 本地选项 / 存档 / 资产 URL 常量（存储键统一 rogue3d.* 前缀，避免与同源其它旗舰串档）。

import type { SafeStorage } from '@games3d/platform';
import type { GameConfig } from '@games3d/studio-core';
import type { RogueMode, RogueResult, ThemeId } from '@games3d/kernel-rogue3d';
import { ROGUE_MODES, ROGUE_THEMES } from '@games3d/kernel-rogue3d';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  haptics: boolean;
  /** 自动战斗（Studio 白标可开，默认关）：按最优策略自动走位、放技能、选祝福。 */
  autoPlay: boolean;
  /** 新手提示：显示移动说明、技能冷却、敌人特性提示。 */
  guide: boolean;
  /** 主菜单默认模式。 */
  mode: RogueMode;
  /** 主菜单默认主题。 */
  theme: ThemeId;
  sound: boolean;
  volume: number;
}

export const DEFAULT_OPTIONS: GameOptions = {
  lang: 'zh',
  quality: 'auto',
  haptics: true,
  autoPlay: false,
  guide: true,
  mode: 'adventure',
  theme: 'dungeon',
  sound: true,
  volume: 0.8,
};

export const MODE_IDS: readonly RogueMode[] = ROGUE_MODES;
export const THEME_IDS: readonly ThemeId[] = ROGUE_THEMES;
export const QUALITY_IDS: readonly QualitySetting[] = ['auto', 'ultra', 'high', 'smooth'];

export const FLOOR_MODEL: Record<ThemeId, string> = {
  dungeon: 'floor-dungeon',
  ice: 'floor-ice',
  library: 'floor-library',
};
export const WALL_MODEL: Record<ThemeId, string> = {
  dungeon: 'wall-stone',
  ice: 'wall-ice',
  library: 'wall-bookcase',
};
export const CHAR_MODEL: Record<string, string> = {
  hero: 'hero',
  slime: 'slime',
  bat: 'bat',
  skeleton: 'skeleton',
  imp: 'imp',
  golem: 'golem',
  wraith: 'wraith',
  mage: 'mage',
  'boss-cube': 'boss-cube',
};
export const DECOR_IDS: readonly string[] = [
  'pillar', 'torch', 'brazier', 'crystal-lamp', 'candles', 'portal', 'chest', 'altar', 'spike-trap',
  'banner', 'barrel', 'crate', 'bones', 'ice-crystal', 'statue', 'cauldron', 'books',
];

/** 32 个原创 GLB 全量清单（启动预加载 / 单文件内联 / 清单一致性）。 */
export const MODEL_IDS: readonly string[] = [
  'hero', 'slime', 'bat', 'skeleton', 'imp', 'golem', 'wraith', 'mage', 'boss-cube',
  'floor-dungeon', 'floor-ice', 'floor-library',
  'wall-stone', 'wall-ice', 'wall-bookcase',
  ...DECOR_IDS,
];

export function modelUrl(id: string): string {
  return `./assets/models/${id}.glb`;
}

export function muralTextureUrl(theme: ThemeId): string {
  return `./assets/textures/tex-rogue-${theme}-mural.jpg`;
}

export function wallTextureUrl(theme: ThemeId): string {
  return `./assets/textures/tex-rogue-${theme}-wall.jpg`;
}

export function wallNormalUrl(theme: ThemeId): string {
  return `./assets/textures/tex-rogue-${theme}-wall-normal.jpg`;
}

export function floorTextureUrl(theme: ThemeId): string {
  return `./assets/textures/tex-rogue-${theme}-floor.jpg`;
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

export const BGM_BY_THEME: Record<ThemeId, string> = {
  dungeon: 'bgm-dungeon-march',
  ice: 'bgm-ice-chimes',
  library: 'bgm-library-secrets',
};

export function bgmUrl(theme: ThemeId): string {
  return `./assets/audio/${BGM_BY_THEME[theme]}.mp3`;
}

export const CUE_FILES: Record<string, string> = {
  step: './assets/audio/sfx-step.mp3',
  hit: './assets/audio/sfx-hit.mp3',
  crit: './assets/audio/sfx-crit.mp3',
  hurt: './assets/audio/sfx-hurt.mp3',
  shield: './assets/audio/sfx-shield.mp3',
  nova: './assets/audio/sfx-nova.mp3',
  whirl: './assets/audio/sfx-whirl.mp3',
  guard: './assets/audio/sfx-guard.mp3',
  kill: './assets/audio/sfx-kill.mp3',
  coin: './assets/audio/sfx-coin.mp3',
  clear: './assets/audio/sfx-clear.mp3',
  portal: './assets/audio/sfx-portal.mp3',
  blessing: './assets/audio/sfx-blessing.mp3',
  select: './assets/audio/sfx-select.mp3',
  win: './assets/audio/sfx-win.mp3',
  lose: './assets/audio/sfx-lose.mp3',
  'ui-tap': './assets/audio/sfx-select.mp3',
  'ui-confirm': './assets/audio/sfx-blessing.mp3',
  'ui-cancel': './assets/audio/sfx-step.mp3',
  star: './assets/audio/sfx-coin.mp3',
};

const OPTIONS_KEY = 'rogue3d.options.v1';
const SAVE_KEY = 'rogue3d.save.v1';

export function loadOptions(storage: SafeStorage): GameOptions {
  try {
    const p = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
    if (!p || typeof p !== 'object') return { ...DEFAULT_OPTIONS };
    return {
      lang: p.lang === 'en' ? 'en' : 'zh',
      quality: QUALITY_IDS.includes(p.quality as QualitySetting) ? (p.quality as QualitySetting) : 'auto',
      haptics: p.haptics !== false,
      autoPlay: p.autoPlay === true,
      guide: p.guide !== false,
      mode: MODE_IDS.includes(p.mode as RogueMode) ? (p.mode as RogueMode) : 'adventure',
      theme: THEME_IDS.includes(p.theme as ThemeId) ? (p.theme as ThemeId) : 'dungeon',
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

export function mergeWhitelabelOptions(base: GameOptions, cfg: GameConfig | null): GameOptions {
  if (!cfg) return base;
  const o = cfg.options ?? {};
  const out: GameOptions = { ...base };
  if (MODE_IDS.includes(o.mode as RogueMode)) out.mode = o.mode as RogueMode;
  if (THEME_IDS.includes(o.theme as ThemeId)) out.theme = o.theme as ThemeId;
  if (typeof o.haptics === 'boolean') out.haptics = o.haptics;
  if (typeof o.autoPlay === 'boolean') out.autoPlay = o.autoPlay;
  if (typeof o.guide === 'boolean') out.guide = o.guide;
  return out;
}

export interface RogueBestEntry {
  score: number;
  stars: number;
  floor: number;
}

export interface RogueSave {
  /** 冒险模式：按主题记录历史最高分与星数。 */
  adventure: Record<ThemeId, RogueBestEntry>;
  dailyDate: string | null;
  dailyBest: RogueBestEntry;
  endlessBest: RogueBestEntry;
  plays: number;
  wins: number;
  killsTotal: number;
  floorsTotal: number;
  buildsFound: string[];
  lastMode: RogueMode | null;
  lastTheme: ThemeId | null;
}

export interface RecordOutcome {
  save: RogueSave;
  newBest: boolean;
}

function zeroEntry(): RogueBestEntry {
  return { score: 0, stars: 0, floor: 0 };
}

export function emptySave(): RogueSave {
  return {
    adventure: { dungeon: zeroEntry(), ice: zeroEntry(), library: zeroEntry() },
    dailyDate: null,
    dailyBest: zeroEntry(),
    endlessBest: zeroEntry(),
    plays: 0,
    wins: 0,
    killsTotal: 0,
    floorsTotal: 0,
    buildsFound: [],
    lastMode: null,
    lastTheme: null,
  };
}

function readEntry(v: unknown): RogueBestEntry {
  const o = (v ?? {}) as Partial<RogueBestEntry>;
  const num = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? Math.floor(x) : 0);
  return { score: num(o.score), stars: Math.min(3, num(o.stars)), floor: num(o.floor) };
}

export function loadSave(storage: SafeStorage): RogueSave {
  try {
    const p = storage.getJson<Partial<RogueSave>>(SAVE_KEY, {});
    if (!p || typeof p !== 'object') return emptySave();
    const base = emptySave();
    const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
    for (const t of ROGUE_THEMES) base.adventure[t] = readEntry(p.adventure?.[t]);
    base.dailyDate = typeof p.dailyDate === 'string' ? p.dailyDate : null;
    base.dailyBest = readEntry(p.dailyBest);
    base.endlessBest = readEntry(p.endlessBest);
    base.plays = num(p.plays);
    base.wins = num(p.wins);
    base.killsTotal = num(p.killsTotal);
    base.floorsTotal = num(p.floorsTotal);
    base.buildsFound = Array.isArray(p.buildsFound) ? p.buildsFound.filter((x): x is string => typeof x === 'string').slice(0, 32) : [];
    base.lastMode = MODE_IDS.includes(p.lastMode as RogueMode) ? (p.lastMode as RogueMode) : null;
    base.lastTheme = THEME_IDS.includes(p.lastTheme as ThemeId) ? (p.lastTheme as ThemeId) : null;
    return base;
  } catch {
    return emptySave();
  }
}

export function saveGameSave(storage: SafeStorage, save: RogueSave): void {
  try {
    storage.setJson(SAVE_KEY, save);
  } catch {
    /* ignore */
  }
}

function betterEntry(prev: RogueBestEntry, result: RogueResult): boolean {
  if (prev.score === 0) return true;
  if (result.score !== prev.score) return result.score > prev.score;
  return result.floor > prev.floor;
}

export function recordResult(prev: RogueSave, result: RogueResult): RecordOutcome {
  const save: RogueSave = {
    ...prev,
    adventure: { dungeon: { ...prev.adventure.dungeon }, ice: { ...prev.adventure.ice }, library: { ...prev.adventure.library } },
    dailyBest: { ...prev.dailyBest },
    endlessBest: { ...prev.endlessBest },
    buildsFound: [...prev.buildsFound],
  };
  let newBest = false;
  if (result.reason === 'quit') return { save, newBest };
  save.plays = prev.plays + 1;
  if (result.won) save.wins = prev.wins + 1;
  save.killsTotal = prev.killsTotal + result.kills;
  save.floorsTotal = prev.floorsTotal + result.floorsCleared;
  save.lastMode = result.mode;
  save.lastTheme = result.theme;
  for (const b of result.builds) if (!save.buildsFound.includes(b)) save.buildsFound.push(b);
  if (result.mode === 'daily') {
    const key = result.dateKey ?? '';
    if (save.dailyDate !== key) {
      if (key) {
        save.dailyDate = key;
        save.dailyBest = { score: result.score, stars: result.stars, floor: result.floor };
        newBest = result.score > 0;
      }
    } else if (betterEntry(save.dailyBest, result)) {
      save.dailyBest = { score: result.score, stars: result.stars, floor: result.floor };
      newBest = result.score > 0;
    }
  } else if (result.mode === 'endless') {
    if (betterEntry(save.endlessBest, result)) {
      save.endlessBest = { score: result.score, stars: result.stars, floor: result.floor };
      newBest = true;
    }
  } else {
    const cur = save.adventure[result.theme];
    if (betterEntry(cur, result)) {
      save.adventure[result.theme] = { score: result.score, stars: result.stars, floor: result.floor };
      newBest = true;
    }
  }
  return { save, newBest };
}

export function bestFor(save: RogueSave, mode: RogueMode, theme: ThemeId, todayKey?: string): RogueBestEntry {
  if (mode === 'daily') return save.dailyBest;
  if (mode === 'endless') return save.endlessBest;
  void todayKey;
  return save.adventure[theme];
}
