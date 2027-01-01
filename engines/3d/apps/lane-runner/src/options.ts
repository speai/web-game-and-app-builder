// 玩家选项、最佳成绩与每日挑战：全部经 SafeStorage 持久化（键前缀 g3d:lane-runner:）。

import { fnv1a32 } from '@games3d/core';
import type { AudioCue } from '@games3d/audio';
import type { LaneRunnerDifficulty, LaneRunnerMode } from '@games3d/kernel-lane-runner';
import type { SafeStorage } from '@games3d/platform';
import type { QualitySetting } from '@games3d/render';
import type { Lang } from './i18n.js';

export type ControlScheme = 'both' | 'swipe' | 'buttons';
/** -1 表示每局随机起始主题 */
export type StartThemeOption = -1 | 0 | 1 | 2;

export type RushSeconds = 30 | 60 | 90;
export const RUSH_SECONDS_CHOICES = [30, 60, 90] as const;

export interface GameOptions {
  difficulty: LaneRunnerDifficulty;
  scheme: ControlScheme;
  startTheme: StartThemeOption;
  powerUps: boolean;
  nearMiss: boolean;
  assistShield: boolean;
  /** 计时冲刺时长（秒）：30 / 60 / 90 */
  rushSeconds: RushSeconds;
  quality: QualitySetting;
  lang: Lang;
  haptics: boolean;
}

export const DEFAULT_OPTIONS: GameOptions = {
  difficulty: 'standard',
  scheme: 'both',
  startTheme: -1,
  powerUps: true,
  nearMiss: true,
  assistShield: false,
  rushSeconds: 60,
  quality: 'auto',
  lang: 'zh',
  haptics: true,
};

export interface WhitelabelOptionsLike {
  options?: Record<string, string | number | boolean>;
}

/** 把 Studio 白标配置里的玩法参数合并进本地选项（未知/非法值忽略） */
export function mergeWhitelabelOptions(base: GameOptions, cfg: WhitelabelOptionsLike | null | undefined): GameOptions {
  const o = cfg?.options;
  if (!o || typeof o !== 'object') return { ...base };
  const next: GameOptions = { ...base };
  if (o.difficulty === 'relaxed' || o.difficulty === 'standard' || o.difficulty === 'intense') next.difficulty = o.difficulty;
  const st = Number(o.startTheme);
  if (Number.isFinite(st) && ([-1, 0, 1, 2] as const).includes(st as StartThemeOption)) next.startTheme = st as StartThemeOption;
  if (typeof o.powerUps === 'boolean') next.powerUps = o.powerUps;
  if (typeof o.nearMiss === 'boolean') next.nearMiss = o.nearMiss;
  if (typeof o.assistShield === 'boolean') next.assistShield = o.assistShield;
  const rs = Number(o.rushSeconds);
  if (Number.isFinite(rs) && (RUSH_SECONDS_CHOICES as readonly number[]).includes(rs)) next.rushSeconds = rs as RushSeconds;
  return next;
}

const OPTIONS_KEY = 'lane-runner:options';

export function loadOptions(storage: SafeStorage): GameOptions {
  const raw = storage.getJson<Partial<GameOptions> | null>(OPTIONS_KEY, null);
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_OPTIONS };
  const pick = <K extends keyof GameOptions>(key: K, allowed: readonly GameOptions[K][]): GameOptions[K] => {
    const v = raw[key];
    return allowed.includes(v as GameOptions[K]) ? (v as GameOptions[K]) : DEFAULT_OPTIONS[key];
  };
  const bool = (key: 'powerUps' | 'nearMiss' | 'assistShield' | 'haptics'): boolean => (typeof raw[key] === 'boolean' ? (raw[key] as boolean) : DEFAULT_OPTIONS[key]);
  return {
    difficulty: pick('difficulty', ['relaxed', 'standard', 'intense']),
    scheme: pick('scheme', ['both', 'swipe', 'buttons']),
    startTheme: pick('startTheme', [-1, 0, 1, 2]),
    powerUps: bool('powerUps'),
    nearMiss: bool('nearMiss'),
    assistShield: bool('assistShield'),
    rushSeconds: pick('rushSeconds', RUSH_SECONDS_CHOICES),
    quality: pick('quality', ['auto', 'ultra', 'high', 'smooth']),
    lang: pick('lang', ['zh', 'en']),
    haptics: bool('haptics'),
  };
}

export function saveOptions(storage: SafeStorage, options: GameOptions): void {
  storage.setJson(OPTIONS_KEY, options);
}

// ---------------------------------------------------------------------------
// 最佳成绩
// ---------------------------------------------------------------------------

export interface RunStats {
  score: number;
  dist: number;
  coins: number;
}

export interface DailyBest extends RunStats {
  dailyKey: string;
}

const BEST_KEYS: Record<LaneRunnerMode, string> = {
  endless: 'lane-runner:best:endless',
  'time-rush': 'lane-runner:best:time-rush',
  daily: 'lane-runner:best:daily',
};

export function loadBest(storage: SafeStorage, mode: LaneRunnerMode): RunStats | null {
  const raw = storage.getJson<RunStats | null>(BEST_KEYS[mode], null);
  if (!raw || typeof raw.score !== 'number' || !Number.isFinite(raw.score)) return null;
  return { score: raw.score, dist: Number(raw.dist) || 0, coins: Number(raw.coins) || 0 };
}

export function loadDailyBest(storage: SafeStorage, dailyKey: string): RunStats | null {
  const raw = storage.getJson<DailyBest | null>(BEST_KEYS.daily, null);
  if (!raw || raw.dailyKey !== dailyKey || typeof raw.score !== 'number') return null;
  return { score: raw.score, dist: Number(raw.dist) || 0, coins: Number(raw.coins) || 0 };
}

export interface SaveRunResult {
  previousBest: number;
  newBest: number;
  isNewRecord: boolean;
}

/** 保存一局成绩：仅当高于历史最佳时覆盖；返回新旧最佳 */
export function saveRunResult(storage: SafeStorage, mode: LaneRunnerMode, dailyKey: string, stats: RunStats): SaveRunResult {
  const prev = mode === 'daily' ? loadDailyBest(storage, dailyKey) : loadBest(storage, mode);
  const previousBest = prev?.score ?? 0;
  if (stats.score > previousBest || !prev) {
    const isNewRecord = stats.score > previousBest;
    if (mode === 'daily') storage.setJson(BEST_KEYS.daily, { ...stats, dailyKey } satisfies DailyBest);
    else storage.setJson(BEST_KEYS[mode], stats);
    return { previousBest, newBest: stats.score, isNewRecord };
  }
  return { previousBest, newBest: previousBest, isNewRecord: false };
}

// ---------------------------------------------------------------------------
// 每日挑战种子（本地日期 YYYY-MM-DD）
// ---------------------------------------------------------------------------

export function localDailyKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function dailySeed(dailyKey: string): number {
  const seed = fnv1a32(`lane-runner-daily-${dailyKey}`) >>> 0;
  return seed === 0 ? 1 : seed;
}

/** 每局随机种子：用 crypto 可用随机数（只用于选种子，不参与内核确定性） */
export function randomSeed(): number {
  try {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return (arr[0] ?? 1) >>> 0 || 1;
  } catch {
    return ((Date.now() ^ (Math.floor(Math.random() * 0xffffffff))) >>> 0) || 1;
  }
}

// ---------------------------------------------------------------------------
// 资产路径与音频映射
// ---------------------------------------------------------------------------

export const MODEL_IDS = [
  'char-runner',
  'obstacle-block',
  'obstacle-hurdle',
  'obstacle-beam',
  'pickup-coin',
  'pickup-shield',
  'pickup-magnet',
  'env-city',
  'env-canyon',
  'env-snow',
] as const;

export type ModelId = (typeof MODEL_IDS)[number];

export function modelUrl(id: ModelId): string {
  return `./assets/models/${id}.glb`;
}

/** 1.2.0-β/rc 素材库自选配乐：Studio 导出勾选其它 BGM 时，文件固定打包为 ./assets/audio/bgm/studio-selected.mp3。 */
export const STUDIO_SELECTED_BGM_URL = './assets/audio/bgm/studio-selected.mp3';
let studioSelectedBgmUrl: string | undefined;
/** 由 main 在启动时按白标配置 assets.bgm 调用；设置后各 bgmForX 统一返回选中曲目。 */
export function setStudioSelectedBgmUrl(url?: string): void {
  studioSelectedBgmUrl = url;
}

export const BGM_URLS: readonly [string, string, string] = [
  './assets/audio/bgm-neon-drive.mp3',
  './assets/audio/bgm-canyon-pulse.mp3',
  './assets/audio/bgm-neon-drive.mp3',
];

export const CUE_URLS: Record<AudioCue, string> = {
  'ui.tap': './assets/audio/sfx-ui-tap.mp3',
  'ui.confirm': './assets/audio/sfx-ui-confirm.mp3',
  'ui.cancel': './assets/audio/sfx-ui-cancel.mp3',
  'ui.toggle': './assets/audio/sfx-ui-toggle.mp3',
  'ui.error': './assets/audio/sfx-ui-error.mp3',
  'ui.countdown': './assets/audio/sfx-ui-countdown.mp3',
  'ui.go': './assets/audio/sfx-ui-go.mp3',
  'ui.win': './assets/audio/sfx-ui-win.mp3',
  'ui.lose': './assets/audio/sfx-ui-lose.mp3',
  'ui.unlock': './assets/audio/sfx-ui-toggle.mp3',
  'game.score': './assets/audio/sfx-game-score.mp3',
  'game.combo': './assets/audio/sfx-game-combo.mp3',
  'game.combo-break': './assets/audio/sfx-game-combo-break.mp3',
  'game.coin': './assets/audio/sfx-game-coin.mp3',
  'game.jump': './assets/audio/sfx-game-jump.mp3',
  'game.land': './assets/audio/sfx-game-land.mp3',
  'game.slide': './assets/audio/sfx-game-slide.mp3',
  'game.dash': './assets/audio/sfx-game-dash.mp3',
  'game.hit': './assets/audio/sfx-game-hit.mp3',
  'game.hurt': './assets/audio/sfx-game-hit.mp3',
  'game.shield': './assets/audio/sfx-game-shield.mp3',
  'game.powerup': './assets/audio/sfx-game-powerup.mp3',
  'game.powerdown': './assets/audio/sfx-game-powerdown.mp3',
  'game.freeze': './assets/audio/sfx-game-powerdown.mp3',
  'game.bounce': './assets/audio/sfx-game-land.mp3',
  'game.splash': './assets/audio/sfx-game-hit.mp3',
  'obj.wood-hit': './assets/audio/sfx-obj-metal-hit.mp3',
  'obj.wood-break': './assets/audio/sfx-obj-metal-hit.mp3',
  'obj.glass-hit': './assets/audio/sfx-obj-metal-hit.mp3',
  'obj.glass-break': './assets/audio/sfx-obj-metal-hit.mp3',
  'obj.metal-hit': './assets/audio/sfx-obj-metal-hit.mp3',
  'obj.bomb': './assets/audio/sfx-game-hit.mp3',
  'obj.explosion': './assets/audio/sfx-game-hit.mp3',
  'obj.magnet': './assets/audio/sfx-obj-magnet.mp3',
  'obj.spring': './assets/audio/sfx-game-jump.mp3',
  'obj.switch': './assets/audio/sfx-ui-toggle.mp3',
  'obj.door-open': './assets/audio/sfx-ui-confirm.mp3',
  'obj.door-close': './assets/audio/sfx-ui-cancel.mp3',
  'sport.whistle': './assets/audio/sfx-sport-whistle.mp3',
  'sport.crowd-cheer': './assets/audio/sfx-ui-win.mp3',
  'sport.air-horn': './assets/audio/sfx-sport-whistle.mp3',
  'sport.ball-swish': './assets/audio/sfx-game-coin.mp3',
  'sport.ball-rim': './assets/audio/sfx-obj-metal-hit.mp3',
  'sport.strike': './assets/audio/sfx-game-combo.mp3',
  'sport.spare': './assets/audio/sfx-game-score.mp3',
  'beat.perfect': './assets/audio/sfx-game-combo.mp3',
  'beat.good': './assets/audio/sfx-game-coin.mp3',
  'beat.miss': './assets/audio/sfx-game-hit.mp3',
};

/** 去重后的全部音频 URL（用于预热解码） */
export function allAudioUrls(): string[] {
  const set = new Set<string>([...BGM_URLS, ...Object.values(CUE_URLS)]);
  return [...set];
}