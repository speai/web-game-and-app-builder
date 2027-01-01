// tilt-maze 本地选项 / 纪录 / 模型与音频 URL 常量（所有存储读写都经 SafeStorage，键统一 tm.* 前缀）。

import type { SafeStorage } from '@games3d/platform';
import type { TiltMazeMode } from '@games3d/kernel-tilt-maze';

export type Lang = 'zh' | 'en';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'smooth';
export type Scheme = 'drag' | 'pad' | 'both';

export interface GameOptions {
  lang: Lang;
  quality: QualitySetting;
  scheme: Scheme;
  haptics: boolean;
  /** 倾斜力度倍率（0.75 柔和 / 1 标准 / 1.3 灵敏） */
  tiltPower: number;
  /** 限时挑战初始秒数（30 / 45 / 60） */
  timeAttackSec: number;
  /** 限时挑战过关加时秒数（3 / 6 / 9） */
  timeBonusSec: number;
  /** 战役起始关（0 表示从最高解锁关继续；4 / 8 强制从第 5 / 9 关开始） */
  campaignStart: number;
}

export const DEFAULT_OPTIONS: GameOptions = {
  lang: 'zh',
  quality: 'auto',
  scheme: 'both',
  haptics: true,
  tiltPower: 1,
  timeAttackSec: 45,
  timeBonusSec: 6,
  campaignStart: 0,
};

export const TILT_POWER_CHOICES = [0.75, 1, 1.3] as const;
export const TIME_ATTACK_SEC_CHOICES = [30, 45, 60] as const;
export const TIME_BONUS_SEC_CHOICES = [3, 6, 9] as const;
export const CAMPAIGN_START_CHOICES = [0, 4, 8] as const;

export interface WhitelabelOptionsLike {
  options?: Record<string, string | number | boolean>;
}

/** 把 Studio 白标配置里的玩法参数合并进本地选项（未知/非法值忽略） */
export function mergeWhitelabelOptions(base: GameOptions, cfg: WhitelabelOptionsLike | null | undefined): GameOptions {
  const o = cfg?.options;
  if (!o || typeof o !== 'object') return { ...base };
  const next: GameOptions = { ...base };
  const tp = Number(o.tiltPower);
  if (Number.isFinite(tp) && (TILT_POWER_CHOICES as readonly number[]).includes(tp)) next.tiltPower = tp;
  const ta = Number(o.timeAttackSec);
  if (Number.isFinite(ta) && (TIME_ATTACK_SEC_CHOICES as readonly number[]).includes(ta)) next.timeAttackSec = ta;
  const tb = Number(o.timeBonusSec);
  if (Number.isFinite(tb) && (TIME_BONUS_SEC_CHOICES as readonly number[]).includes(tb)) next.timeBonusSec = tb;
  const cs = Number(o.campaignStart);
  if (Number.isFinite(cs) && (CAMPAIGN_START_CHOICES as readonly number[]).includes(cs)) next.campaignStart = cs;
  return next;
}

export const MODEL_IDS = [
  'tile-floor',
  'tile-wall',
  'tile-pit',
  'tile-flipper',
  'tile-conveyor',
  'tile-goal',
  'star',
  'ball',
  'mover',
  'env-garden',
  'env-machine',
  'env-celestial',
] as const;
export type ModelId = (typeof MODEL_IDS)[number];

export function modelUrl(id: ModelId): string {
  return `./assets/models/${id}.glb`;
}

export const BGM_URLS = {
  garden: './assets/audio/bgm-garden-waltz.mp3',
  cosmic: './assets/audio/bgm-cosmic-drift.mp3',
} as const;

/** 主题 → BGM（0 garden → 圆舞曲；1/2 → 星海漂移） */
/** 1.2.0-β/rc 素材库自选配乐：Studio 导出勾选其它 BGM 时，文件固定打包为 ./assets/audio/bgm/studio-selected.mp3。 */
export const STUDIO_SELECTED_BGM_URL = './assets/audio/bgm/studio-selected.mp3';
let studioSelectedBgmUrl: string | undefined;
/** 由 main 在启动时按白标配置 assets.bgm 调用；设置后各 bgmForX 统一返回选中曲目。 */
export function setStudioSelectedBgmUrl(url?: string): void {
  studioSelectedBgmUrl = url;
}

export function bgmForTheme(theme: number): { id: string; url: string } {
  if (studioSelectedBgmUrl) return { id: 'bgm-studio-selected', url: studioSelectedBgmUrl };
  return theme === 0 ? { id: 'bgm-garden-waltz', url: BGM_URLS.garden } : { id: 'bgm-cosmic-drift', url: BGM_URLS.cosmic };
}

const OPTIONS_KEY = 'options.v1';
const CAMPAIGN_KEY = 'campaign.v1';
const DAILY_KEY = 'daily.v1';
const TIME_KEY = 'timeattack.v1';

export interface LevelRecord {
  stars: number;
  bestMs: number;
  bestScore: number;
}

export interface CampaignRecord {
  levels: Record<string, LevelRecord>;
}

export interface DailyRecord {
  dateKey: string;
  score: number;
  stars: number;
}

export interface TimeRecord {
  bestScore: number;
  bestLevels: number;
}

export function loadOptions(storage: SafeStorage): GameOptions {
  const raw = storage.getJson<Partial<GameOptions>>(OPTIONS_KEY, {});
  const merged: GameOptions = { ...DEFAULT_OPTIONS };
  if (raw && typeof raw === 'object') {
    if (raw.lang === 'zh' || raw.lang === 'en') merged.lang = raw.lang;
    if (raw.quality === 'auto' || raw.quality === 'ultra' || raw.quality === 'high' || raw.quality === 'smooth') merged.quality = raw.quality;
    if (raw.scheme === 'drag' || raw.scheme === 'pad' || raw.scheme === 'both') merged.scheme = raw.scheme;
    if (typeof raw.haptics === 'boolean') merged.haptics = raw.haptics;
    const tp = Number(raw.tiltPower);
    if (Number.isFinite(tp) && (TILT_POWER_CHOICES as readonly number[]).includes(tp)) merged.tiltPower = tp;
    const ta = Number(raw.timeAttackSec);
    if (Number.isFinite(ta) && (TIME_ATTACK_SEC_CHOICES as readonly number[]).includes(ta)) merged.timeAttackSec = ta;
    const tb = Number(raw.timeBonusSec);
    if (Number.isFinite(tb) && (TIME_BONUS_SEC_CHOICES as readonly number[]).includes(tb)) merged.timeBonusSec = tb;
    const cs = Number(raw.campaignStart);
    if (Number.isFinite(cs) && (CAMPAIGN_START_CHOICES as readonly number[]).includes(cs)) merged.campaignStart = cs;
  }
  return merged;
}

export function saveOptions(storage: SafeStorage, options: GameOptions): void {
  storage.setJson(OPTIONS_KEY, options);
}

export function loadCampaign(storage: SafeStorage): CampaignRecord {
  const raw = storage.getJson<CampaignRecord>(CAMPAIGN_KEY, { levels: {} });
  if (!raw || typeof raw !== 'object' || !raw.levels || typeof raw.levels !== 'object') return { levels: {} };
  return raw;
}

/** 第 index 关是否已解锁：第 1 关永远解锁；其余要求前一关已有通过记录（stars ≥ 1） */
export function isLevelUnlocked(record: CampaignRecord, index: number, levelIds: readonly string[]): boolean {
  if (index <= 0) return true;
  const prevId = levelIds[index - 1];
  if (!prevId) return false;
  const prev = record.levels[prevId];
  return !!prev && prev.stars >= 1;
}

/** 返回当前可挑战的最高关索引（已解锁的最大关） */
export function highestUnlocked(record: CampaignRecord, levelIds: readonly string[]): number {
  let idx = 0;
  for (let i = 0; i < levelIds.length; i += 1) {
    if (isLevelUnlocked(record, i, levelIds)) idx = i;
  }
  return idx;
}

export function totalCampaignStars(record: CampaignRecord): number {
  let n = 0;
  for (const k of Object.keys(record.levels)) n += record.levels[k]?.stars ?? 0;
  return n;
}

/** 记录一次战役过关结果，返回是否刷新了该关最佳（分数或时间） */
export function saveCampaignResult(storage: SafeStorage, levelId: string, stars: number, ms: number, score: number): { record: CampaignRecord; isNewBest: boolean } {
  const record = loadCampaign(storage);
  const prev = record.levels[levelId];
  const isNewBest = !prev || score > prev.bestScore || ms < prev.bestMs;
  const next: LevelRecord = prev
    ? { stars: Math.max(prev.stars, stars), bestMs: Math.min(prev.bestMs, ms), bestScore: Math.max(prev.bestScore, score) }
    : { stars, bestMs: ms, bestScore: score };
  record.levels[levelId] = next;
  storage.setJson(CAMPAIGN_KEY, record);
  return { record, isNewBest };
}

export function loadDaily(storage: SafeStorage): DailyRecord | null {
  const raw = storage.getJson<DailyRecord | null>(DAILY_KEY, null);
  if (!raw || typeof raw !== 'object' || typeof raw.dateKey !== 'string') return null;
  return raw;
}

export function saveDailyResult(storage: SafeStorage, dateKey: string, score: number, stars: number): { best: DailyRecord; isNewBest: boolean } {
  const prev = loadDaily(storage);
  let best: DailyRecord;
  let isNewBest = false;
  if (prev && prev.dateKey === dateKey) {
    isNewBest = score > prev.score;
    best = { dateKey, score: Math.max(prev.score, score), stars: Math.max(prev.stars, stars) };
  } else {
    best = { dateKey, score, stars };
    isNewBest = score > 0;
  }
  storage.setJson(DAILY_KEY, best);
  return { best, isNewBest };
}

export function loadTimeAttack(storage: SafeStorage): TimeRecord {
  const raw = storage.getJson<TimeRecord>(TIME_KEY, { bestScore: 0, bestLevels: 0 });
  if (!raw || typeof raw !== 'object') return { bestScore: 0, bestLevels: 0 };
  return { bestScore: Number(raw.bestScore) || 0, bestLevels: Number(raw.bestLevels) || 0 };
}

export function saveTimeAttackResult(storage: SafeStorage, score: number, levelsCleared: number): { best: TimeRecord; isNewBest: boolean } {
  const prev = loadTimeAttack(storage);
  const isNewBest = score > prev.bestScore;
  const best: TimeRecord = { bestScore: Math.max(prev.bestScore, score), bestLevels: Math.max(prev.bestLevels, levelsCleared) };
  storage.setJson(TIME_KEY, best);
  return { best, isNewBest };
}

/** 本地日期键 YYYY-MM-DD（按设备本地时区） */
export function localDailyKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 每日挑战种子：dateKey → 确定性 32 位整数（FNV-1a） */
export function dailySeed(dateKey: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < dateKey.length; i += 1) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) || 1;
}

export function modeLabelKey(mode: TiltMazeMode): string {
  return mode === 'campaign' ? 'mode.campaign' : mode === 'daily' ? 'mode.daily' : 'mode.time';
}
