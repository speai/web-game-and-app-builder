// 密室开门（escape-room · One Room Out 3D）app 主入口：
// 启动加载（三间 Blender 密室 GLB + 6 张 ComfyUI 贴图 + 25 音效 / 3 BGM）→ 主菜单（实时 3D 环视 + 三主题预览）
// → 章节逃脱 / 限时逃脱 / 每日谜题（拖拽环视 + 点击热点调查 + 线索卡 + 三位密码盘 + 机关顺序 + 开门逃脱）→ 结算。
// 玩法全部在 @games3d/kernel-escape-room；3D 只依赖 @games3d/render（scene.ts 封装）。

import './style.css';
import { STUDIO_SELECTED_BGM_URL, setStudioSelectedBgmUrl } from './options.js';
import { AssetLoader3D, createStage3D, type LoadedAsset, type LoadedGlb, type Stage3D } from '@games3d/render';
import { createAppFeel, createPlatform, type AppFeel, type WebPlatform } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  LEVELS,
  LEVEL_IDS,
  autoStep,
  createEscapeState,
  dailyLevelId,
  drainEscapeEvents,
  finishEscape,
  getLevel,
  hintStatus,
  hotspotReady,
  interact,
  localDateKey,
  requestHint,
  startEscape,
  stepEscape,
  submitCode,
  toMenu,
  type EscapeEvent,
  type EscapeMode,
  type EscapeResult,
  type EscapeState,
  type LevelDef,
  type ThemeId,
} from '@games3d/kernel-escape-room';
import { createAppAudio, type AppAudio } from './audio.js';
import { ordinalDigit, translate } from './i18n.js';
import {
  MODEL_IDS,
  allCleared,
  bgmForTheme,
  emptyProgress,
  isLevelUnlocked,
  loadOptions,
  loadProgress,
  mergeWhitelabelOptions,
  modelUrl,
  recordRun,
  saveOptions,
  type ClueMode,
  type GameOptions,
  type Lang,
  type ModelId,
  type ProgressRecord,
  type QualitySetting,
} from './options.js';
import { EscapeScene } from './scene.js';
import {
  AppUI,
  type ClueEntryVM,
  type HudVM,
  type InspectVM,
  type MenuVM,
  type ResultVM,
  type SheetContent,
  type UIAction,
} from './ui.js';

const VERSION = '1.1.0';
const wl = createWhitelabelRuntime('escape-room');
const selectedBgmUrl = wl.config?.assets?.bgm ? STUDIO_SELECTED_BGM_URL : undefined;
setStudioSelectedBgmUrl(selectedBgmUrl);
const GOVERNOR_DISABLED = new URLSearchParams(location.search).get('governor') === '0';
const CAPTURE = location.search.includes('capture=1');
const MODEL_LOAD_IDS: readonly ModelId[] = MODEL_IDS;

const appEl = document.getElementById('app') as HTMLElement;
const canvasEl = document.getElementById('gl') as HTMLCanvasElement;
const stageLayerEl = document.getElementById('stage') as HTMLElement;
const uiRootEl = document.getElementById('ui') as HTMLElement;
const bootEl = document.getElementById('boot') as HTMLElement | null;
const bootBarEl = document.getElementById('boot-bar');
const bootStatusEl = document.getElementById('boot-status');

type AppPhase = 'boot' | 'menu' | 'playing' | 'paused' | 'result';
type SheetReturn = 'none' | 'pause';

let destroyed = false;
let phase: AppPhase = 'boot';
let platform: WebPlatform;
let storage: WebPlatform['storage'];
let appFeel: AppFeel | null = null;
let ui: AppUI;
let audio: AppAudio;
let haptics: Haptics;
let stage: Stage3D;
let scene: EscapeScene;
let options: GameOptions = loadOptions(emptyStorage());
let reducedMotion = false;
let lastQualityKey = '';

let gameState: EscapeState = createEscapeState();
let lastResult: EscapeResult | null = null;
let lastOutcome = { escaped: false, timeMs: 0, score: 0, stars: 0, roomsCleared: 0 };
let pendingResult: EscapeResult | null = null;
let pendingResultTimer = 0;
let resultRecorded = false;
let runSeed = 1;
let runDateKey = '';
let settingsReturn: SheetReturn = 'none';
let creditsFrom: 'menu' | 'settings' = 'menu';
let sheetPausesClock = false;

let viewW = 390;
let viewH = 844;
let resizeQueued = false;
let lastFrameTime = 0;
let rafId = 0;
let loopStarted = false;
let guideUntil = 0;

let dialDigits: [number, number, number] = [0, 0, 0];
let dialWrong = false;

// 环视拖拽
let lookYaw = 0;
let lookPitch = 0;
interface DragState {
  id: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  startYaw: number;
  startPitch: number;
  moved: boolean;
  startTime: number;
}
let drag: DragState | null = null;

let hintGlowId: string | null = null;
let hintGlowUntil = 0;
let lastClueNoticeCount = 0;

const hapticLog: number[][] = [];
const errors: string[] = [];

// ---------------------------------------------------------------------------
// 文案 / 工具
// ---------------------------------------------------------------------------

function t(key: string, params?: Record<string, string | number>): string {
  const brand = wl.brandText(key);
  if (brand !== null) return brand;
  return translate(options?.lang ?? 'zh', key, params);
}

function emptyStorage(): WebPlatform['storage'] {
  const mem = new Map<string, string>();
  return {
    getString: (k: string): string | null => mem.get(k) ?? null,
    setString: (k: string, v: string): void => {
      mem.set(k, v);
    },
    getJson: <T,>(k: string, fallback: T): T => {
      const raw = mem.get(k);
      if (!raw) return fallback;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return fallback;
      }
    },
    setJson: (k: string, v: unknown): void => {
      mem.set(k, JSON.stringify(v));
    },
    remove: (k: string): void => {
      mem.delete(k);
    },
  } as unknown as WebPlatform['storage'];
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function cue(name: string): void {
  try {
    audio?.director.playCue(name as Parameters<AppAudio['director']['playCue']>[0]);
  } catch {
    /* 音频失败不影响游戏 */
  }
}

function haptic(c: HapticCue): void {
  try {
    haptics?.trigger(c);
  } catch {
    /* ignore */
  }
}

function guardedVibrate(pattern: readonly number[], _cue?: HapticCue): boolean {
  hapticLog.push([...pattern]);
  if (hapticLog.length > 80) hapticLog.shift();
  if (platform) {
    try {
      if (platform.vibrate([...pattern])) return true;
      if (platform.isNative) return false;
    } catch {
      /* fallback */
    }
  }
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
  const activation = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation;
  if (activation && activation.hasBeenActive === false) return false;
  try {
    return navigator.vibrate([...pattern]);
  } catch {
    return false;
  }
}

function setBootProgress(ratio: number, text: string): void {
  if (bootBarEl) bootBarEl.style.width = `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`;
  if (bootStatusEl && text) bootStatusEl.textContent = text;
}

function levelTitle(levelId: string): string {
  return t(`level.${levelId}.title`);
}

function requireLevelDef(levelId: string): LevelDef {
  const lvl = getLevel(levelId);
  if (!lvl) throw new Error(`unknown level: ${levelId}`);
  return lvl;
}

function lookupRoom(map: Map<string, LoadedAsset>, id: ModelId): LoadedGlb {
  const asset = map.get(id);
  if (!asset || !('scene' in asset)) throw new Error(`missing GLB asset: ${id}`);
  return asset as LoadedGlb;
}

function isOrderClue(clueId: string): boolean {
  return clueId.endsWith('-drawer') || clueId.endsWith('-console') || clueId.endsWith('-strongbox');
}

function orderTextFor(level: LevelDef): string {
  const part = (id: string): string => {
    const suffix = id.slice(-1);
    return t(`order.${suffix}`);
  };
  return level.switchOrder.map(part).join(' → ');
}

function clueParams(level: LevelDef, clueId: string): { digitIndex: number | null; codeDigit: string | null; params: Record<string, string | number> } {
  const prefix = `${level.theme}-`;
  const hotspotKey = clueId.startsWith(prefix) ? clueId.slice(prefix.length) : clueId;
  const digitIndex = level.clueDigits[hotspotKey];
  const hasDigit = digitIndex !== undefined;
  const codeDigit = hasDigit ? level.code[digitIndex]! : null;
  const params: Record<string, string | number> = {
    d: hasDigit ? digitIndex + 1 : 0,
    pos: codeDigit ?? '',
    ord: hasDigit ? ordinalDigit(options.lang, digitIndex).ord : '',
    order: orderTextFor(level),
  };
  return { digitIndex: hasDigit ? digitIndex : null, codeDigit, params };
}

function buildClueEntry(level: LevelDef, clueId: string): ClueEntryVM {
  const { digitIndex, codeDigit, params } = clueParams(level, clueId);
  const orderText = isOrderClue(clueId) ? orderTextFor(level) : null;
  return {
    clueId,
    title: t(`clue.${clueId}.title`),
    text: t(`clue.${clueId}.text`, params),
    digitIndex,
    codeDigit,
    orderText,
    extra: digitIndex === null,
  };
}

function buildInspect(clueId: string): InspectVM {
  const level = requireLevelDef(gameState.levelId);
  const e = buildClueEntry(level, clueId);
  return { lang: options.lang, ...e };
}

// ---------------------------------------------------------------------------
// 视口 / 安全区
// ---------------------------------------------------------------------------

function queueResize(): void {
  if (destroyed || resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(resizeNow);
}

function readSafeArea(): { top: number; right: number; bottom: number; left: number } {
  const cs = getComputedStyle(appEl);
  const px = (name: string): number => {
    const v = parseFloat(cs.getPropertyValue(name));
    return Number.isFinite(v) && v > 0 ? v : 0;
  };
  return { top: px('--safe-top'), right: px('--safe-right'), bottom: px('--safe-bottom'), left: px('--safe-left') };
}

function syncQualityDataset(): void {
  if (stage) appEl.dataset.quality = stage.qualityPreset.key;
}

function updateViewReport(): void {
  if (!scene || !stage) return;
  try {
    const r = scene.frameReport();
    appEl.dataset.vframe = `${Math.round(r.safe.x)},${Math.round(r.safe.y)},${Math.round(r.safe.width)},${Math.round(r.safe.height)}`;
    appEl.dataset.vfit = r.ok ? 'ok' : 'fail';
  } catch {
    /* 场景未就绪时忽略 */
  }
}

function resizeNow(): void {
  resizeQueued = false;
  viewW = Math.max(1, appEl.clientWidth || window.innerWidth);
  viewH = Math.max(1, appEl.clientHeight || window.innerHeight);
  if (stage) stage.resize(viewW, viewH, readSafeArea());
  if (scene) {
    scene.setViewport(viewW, viewH, phase === 'menu');
    scene.setLook(lookYaw, lookPitch);
  }
  updateViewReport();
}

// ---------------------------------------------------------------------------
// 阶段 / 数据集
// ---------------------------------------------------------------------------

function setPhase(p: AppPhase): void {
  if (destroyed) return;
  phase = p;
  appEl.dataset.phase = p;
  if (p === 'playing') appEl.dataset.playing = '1';
  else delete appEl.dataset.playing;
  if (p !== 'result') delete appEl.dataset.result;
  if (p !== 'playing') drag = null;
}

function syncDatasets(): void {
  const st = gameState;
  if (!st) return;
  const set = (key: string, val: string): void => {
    if (appEl.dataset[key] !== val) appEl.dataset[key] = val;
  };
  set('mode', st.phase === 'menu' ? 'menu' : st.mode);
  set('theme', scene ? scene.info().theme : st.theme);
  set('level', st.phase === 'menu' ? 'menu' : st.levelId);
  set('time', String(Math.max(0, Math.ceil(st.timeLeftMs / 1000))));
  set('score', String(st.score));
  set('rooms', String(st.roomsCleared));
}

// ---------------------------------------------------------------------------
// 音乐
// ---------------------------------------------------------------------------

function startMusic(theme: ThemeId): void {
  try {
    const bgm = bgmForTheme(theme);
    if (audio.director.currentMusic !== bgm.id) {
      audio.director.playMusic(bgm.id, { url: bgm.url, loop: true, volume: 1 });
    }
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------
// 菜单 VM / HUD VM / 设置
// ---------------------------------------------------------------------------

let menuThemeVar: ThemeId = 'study';

function menuThemeChoice(): ThemeId {
  return menuThemeVar;
}

function menuVM(): MenuVM {
  return {
    progress: loadProgress(storage),
    theme: menuThemeChoice(),
    lang: options.lang,
    todayKey: localDateKey(new Date()),
  };
}

function objectiveKeyFor(st: EscapeState, level: LevelDef): string {
  if (hotspotReady(st, 'door')) return 'objective.door';
  if (st.switchSolved) {
    if (!st.dialSolved) return 'objective.dial';
    return 'objective.tool';
  }
  const switchReady = level.hotspots.some((h) => h.kind === 'switch' && hotspotReady(st, h.id));
  if (switchReady) return 'objective.switch';
  const cluesExamined = level.hotspots.filter((h) => h.kind === 'clue' && st.examined.includes(h.id)).length;
  if (cluesExamined >= 3) return 'objective.tool';
  return 'objective.clue';
}

function hudVM(): HudVM {
  const st = gameState;
  const level = requireLevelDef(st.levelId);
  const hs = hintStatus(st);
  return {
    lang: options.lang,
    mode: st.mode,
    theme: st.theme,
    levelId: st.levelId,
    levelTitle: levelTitle(st.levelId),
    chapter: level.chapter,
    elapsedMs: st.elapsedMs,
    timeLeftMs: st.timeLeftMs,
    hintAvailable: hs.available && !!hs.hotspotId,
    hintWaitMs: hs.waitMs,
    hintsUsed: st.hintsUsed,
    objectiveKey: objectiveKeyFor(st, level),
    inventory: [...st.inventory],
    cluesCount: st.cluesSeen.length,
    cluesTotal: 3,
    guideVisible: phase === 'playing' && performance.now() < guideUntil && st.elapsedMs < 6500,
  };
}

function settingsVM(): { options: GameOptions; muted: boolean; musicVol: number; sfxVol: number } {
  return {
    options: { ...options },
    muted: audio.director.muted,
    musicVol: Math.round(audio.director.musicVolume * 100),
    sfxVol: Math.round(audio.director.sfxVolume * 100),
  };
}

function openSettings(fromPause: boolean): void {
  settingsReturn = fromPause ? 'pause' : 'none';
  cue('ui.tap');
  ui.openSheet({ kind: 'settings', vm: settingsVM(), fromPause });
}

function refreshSettingsSheet(): void {
  if (ui.currentSheet() !== 'settings') return;
  ui.openSheet({ kind: 'settings', vm: settingsVM(), fromPause: settingsReturn === 'pause' });
}

function openCredits(from: 'menu' | 'settings'): void {
  creditsFrom = from;
  cue('ui.tap');
  ui.openSheet({ kind: 'credits', lang: options.lang });
}

function closeCredits(): void {
  cue('ui.cancel');
  if (creditsFrom === 'settings') {
    ui.openSheet({ kind: 'settings', vm: settingsVM(), fromPause: settingsReturn === 'pause' });
  } else {
    ui.closeSheet();
  }
}

function closeSettings(): void {
  cue('ui.cancel');
  if (settingsReturn === 'pause' && phase === 'paused') {
    ui.openSheet({ kind: 'pause', lang: options.lang, levelTitle: levelTitle(gameState.levelId) });
  } else {
    ui.closeSheet();
  }
}

function openClues(): void {
  if (phase !== 'playing' && phase !== 'paused') return;
  cue('ui.tap');
  const level = requireLevelDef(gameState.levelId);
  const entries = gameState.cluesSeen.map((id) => buildClueEntry(level, id));
  sheetPausesClock = true;
  audio.director.duck(0.6);
  ui.openSheet({ kind: 'clues', lang: options.lang, entries });
}

function patchOptions(patch: Partial<GameOptions>, withCue = false): void {
  const prev = options;
  options = { ...options, ...patch };
  saveOptions(storage, options);
  if (options.quality !== prev.quality) {
    stage.setQuality(options.quality);
    lastQualityKey = stage.qualityPreset.key;
    scene.onQualityChanged();
    syncQualityDataset();
    updateViewReport();
    if (withCue) ui.toast(t('toast.quality', { label: qualityLabel(lastQualityKey) }));
  }
  if (options.haptics !== prev.haptics) haptics.setEnabled(options.haptics);
  if (options.lang !== prev.lang) {
    document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';
    ui.setBrand(wl.config?.brand.name ?? null, wl.config?.brand.subtitle ?? null);
    if (phase === 'menu') refreshMenu();
    else if (phase === 'playing' || phase === 'paused') ui.updateHud(hudVM());
  }
  if (options.clueMode !== prev.clueMode) {
    /* 场景每帧从 options 读取 clueMode */
  }
  refreshSettingsSheet();
  if (withCue) cue('ui.toggle');
}

function qualityLabel(key: string): string {
  if (key === 'ultra') return t('settings.qualityUltra');
  if (key === 'high') return t('settings.qualityHigh');
  return t('settings.qualitySmooth');
}

// ---------------------------------------------------------------------------
// 主菜单
// ---------------------------------------------------------------------------

function refreshMenu(): void {
  if (!ui) return;
  const theme = menuThemeChoice();
  ui.showMenu(menuVM());
  ui.setBrand(wl.config?.brand.name ?? null, wl.config?.brand.subtitle ?? null);
  appEl.dataset.theme = theme;
}

function chooseMenuTheme(next: ThemeId): void {
  if (phase !== 'menu') return;
  if (next !== 'study' && next !== 'lab' && next !== 'cabin') return;
  if (next === menuThemeVar) return;
  menuThemeVar = next;
  scene.setTheme(next);
  appEl.dataset.theme = next;
  refreshMenu();
  startMusic(next);
  cue('ui.tap');
}

function enterMenu(): void {
  if (ui.currentSheet()) ui.closeSheet(true);
  audio.director.unduck();
  toMenu(gameState);
  pendingResult = null;
  if (pendingResultTimer) {
    clearTimeout(pendingResultTimer);
    pendingResultTimer = 0;
  }
  lookYaw = 0;
  lookPitch = 0;
  scene.resetLook();
  scene.setMenuMode(true);
  scene.setTheme(menuThemeChoice());
  appEl.dataset.theme = menuThemeChoice();
  setPhase('menu');
  ui.hideGame();
  refreshMenu();
  setMusicForMenu();
  syncDatasets();
}

function setMusicForMenu(): void {
  startMusic(menuThemeChoice());
}

// ---------------------------------------------------------------------------
// 对局控制
// ---------------------------------------------------------------------------

function startRun(mode: EscapeMode, opts: { levelId?: string; dateKey?: string; seed?: number } = {}): void {
  void audio.unlockAndPreload();
  if (ui.currentSheet()) ui.closeSheet(true);
  if (pendingResultTimer) {
    clearTimeout(pendingResultTimer);
    pendingResultTimer = 0;
  }
  pendingResult = null;
  lastResult = null;
  resultRecorded = false;
  sheetPausesClock = false;
  audio.director.unduck();
  dialDigits = [0, 0, 0];
  dialWrong = false;
  lookYaw = 0;
  lookPitch = 0;
  scene.resetLook();
  hintGlowId = null;

  const today = localDateKey(new Date());
  runDateKey = opts.dateKey ?? today;
  runSeed = opts.seed ?? (mode === 'timed' ? ((Date.now() & 0x7fffffff) || 7919) : 1);
  const levelId = opts.levelId ?? (mode === 'daily' ? dailyLevelId(runDateKey) : undefined);

  startEscape(gameState, {
    mode,
    levelId,
    dateKey: runDateKey,
    seed: runSeed,
    timedSeconds: options.timedSeconds,
    bonusSeconds: options.bonusSeconds,
    hintDelaySeconds: options.hintDelaySeconds,
  });
  scene.setMenuMode(false);
  scene.setTheme(gameState.theme);
  guideUntil = performance.now() + 5200;
  setPhase('playing');
  ui.showGame(hudVM());
  ui.showGuideOnce();
  startMusic(gameState.theme);
  syncDatasets();
  drainEvents(true);
}

function pauseGame(): void {
  if (phase !== 'playing') return;
  setPhase('paused');
  audio.director.duck(0.5);
  sheetPausesClock = false;
  cue('ui.tap');
  ui.openSheet({ kind: 'pause', lang: options.lang, levelTitle: levelTitle(gameState.levelId) });
}

function resumeGame(): void {
  if (phase !== 'paused') return;
  ui.closeSheet();
  audio.director.unduck();
  lastFrameTime = performance.now();
  setPhase('playing');
  cue('ui.tap');
}

function restartRun(): void {
  const mode = gameState.mode;
  const levelId = mode === 'story' ? gameState.levelId : undefined;
  const seed = mode === 'timed' ? runSeed : 1;
  cue('ui.confirm');
  startRun(mode, { levelId, seed, dateKey: runDateKey });
}

function goMenu(): void {
  cue('ui.cancel');
  enterMenu();
}

function nextLevelAction(): void {
  if (!lastResult || lastResult.mode !== 'story') {
    retryAction();
    return;
  }
  const idx = LEVEL_IDS.indexOf(lastResult.levelId);
  const nextId = idx >= 0 && idx + 1 < LEVEL_IDS.length ? LEVEL_IDS[idx + 1]! : null;
  if (nextId) {
    cue('ui.confirm');
    startRun('story', { levelId: nextId });
  } else {
    goMenu();
  }
}

function retryAction(): void {
  if (!lastResult) {
    goMenu();
    return;
  }
  cue('ui.confirm');
  const mode = lastResult.mode;
  if (mode === 'story') startRun('story', { levelId: lastResult.levelId });
  else if (mode === 'daily') startRun('daily', { dateKey: lastResult.dateKey || localDateKey(new Date()) });
  else startRun('timed', { seed: ((Date.now() & 0x7fffffff) || 1) });
}

function pickLevel(levelId: string): void {
  const progress = loadProgress(storage);
  if (!isLevelUnlocked(progress, levelId)) {
    ui.toast(t('toast.levelLocked'), 'warn');
    cue('ui.error');
    haptic('warning');
    return;
  }
  cue('ui.confirm');
  haptic('light');
  startRun('story', { levelId });
}

// ---------------------------------------------------------------------------
// 事件处理
// ---------------------------------------------------------------------------

function hintTextFor(hotspotId: string, dial: boolean): string {
  if (dial) return t('hint.dial');
  const isSwitch = /^(candle|breaker|valve)-/.test(hotspotId);
  if (isSwitch) {
    return t('hint.switch', { name: t(`hotspot.switch.${hotspotId}`) });
  }
  const mapped = hotspotId === 'crank-slot' ? 'crankSlot' : hotspotId;
  const key = `hint.${mapped}`;
  const text = t(key);
  if (text !== key) return text;
  if (/^(note|clock|painting|terminal|whiteboard|reactor|logbook|map|compass)$/.test(hotspotId)) {
    return t('hint.clueHotspot', { name: hotspotLabel(hotspotId) });
  }
  return t('hint.blocked');
}

function hotspotLabel(hotspotId: string): string {
  const level = requireLevelDef(gameState.levelId);
  const h = level.hotspots.find((x) => x.id === hotspotId);
  return h ? t(h.labelKey) : hotspotId;
}

function hintEventText(hotspotId: string, dial: boolean): string {
  if (dial) return t('hint.dial');
  if (/^(candle|breaker|valve)-/.test(hotspotId)) {
    return t('hint.switch', { name: t(`hotspot.switch.${hotspotId}`) });
  }
  const mapped = hotspotId === 'crank-slot' ? 'crankSlot' : hotspotId;
  const key = `hint.${mapped}`;
  const text = t(key);
  return text !== key ? text : hintTextFor(hotspotId, dial);
}

function handleEvent(ev: EscapeEvent): void {
  scene.onEvent(ev);
  switch (ev.type) {
    case 'room-start': {
      dialDigits = [0, 0, 0];
      dialWrong = false;
      lookYaw = 0;
      lookPitch = 0;
      scene.resetLook();
      hintGlowId = null;
      guideUntil = performance.now() + 5200;
      startMusic(ev.theme);
      if (phase === 'playing' && gameState.elapsedMs > 50) {
        ui.showGame(hudVM());
        ui.showGuideOnce();
        ui.toast(t('toast.newRoom', { name: levelTitle(ev.levelId) }), 'info');
      }
      break;
    }
    case 'clue': {
      cue('game.clue');
      haptic('light');
      const level = requireLevelDef(gameState.levelId);
      const wasExamined = gameState.examined.includes(ev.hotspotId);
      void wasExamined;
      if (phase === 'playing' || phase === 'paused') {
        sheetPausesClock = true;
        audio.director.duck(0.6);
        ui.openSheet({ kind: 'inspect', vm: buildInspect(ev.clue) });
      }
      break;
    }
    case 'item-picked': {
      cue('game.pickup');
      haptic('medium');
      ui.toast(t('toast.pickup', { item: t(`item.${ev.item}`) }), 'good');
      break;
    }
    case 'item-used': {
      cue('game.use');
      haptic('medium');
      if (ev.item) ui.toast(t('toast.use', { item: t(`item.${ev.item}`) }), 'good');
      else ui.toast(t('toast.useItem'), 'good');
      break;
    }
    case 'switch': {
      cue('game.switch');
      haptic('light');
      ui.toast(t('toast.switch', { n: ev.progress, total: ev.total }), 'info');
      break;
    }
    case 'switch-wrong': {
      cue('game.switch-wrong');
      haptic('error');
      ui.toast(t('toast.switchWrong'), 'bad');
      break;
    }
    case 'switch-solved': {
      cue('game.switch-solved');
      haptic('success');
      ui.toast(t('toast.switchSolved'), 'good');
      break;
    }
    case 'dial-open': {
      cue('game.dial-tick');
      haptic('light');
      openDialSheet();
      break;
    }
    case 'code-ok': {
      if (ui.currentSheet() === 'dial') ui.closeSheet();
      sheetPausesClock = false;
      audio.director.unduck();
      cue('game.dial-ok');
      haptic('success');
      ui.toast(t('toast.dialOpen'), 'good');
      break;
    }
    case 'code-wrong': {
      dialWrong = true;
      cue('game.dial-wrong');
      haptic('error');
      ui.updateDial(dialDigits, true, false);
      break;
    }
    case 'door-locked': {
      cue('game.door-locked');
      haptic('warning');
      ui.toast(t('toast.doorLocked'), 'warn');
      break;
    }
    case 'blocked': {
      if (ev.reason === 'done') {
        cue('ui.tap');
        ui.toast(t('toast.done'), 'info');
      } else if (ev.reason === 'requires') {
        cue('game.blocked');
        haptic('warning');
        ui.toast(t('toast.blocked'), 'warn');
      }
      break;
    }
    case 'hint': {
      cue('game.hint');
      haptic('light');
      const text = hintEventText(ev.hotspotId, ev.dial);
      ui.toast(`${t('hud.hint')}：${text}`, 'warn');
      hintGlowId = ev.hotspotId;
      hintGlowUntil = performance.now() + 3600;
      // 若提示指向热点且当前在游玩，轻转视角对准它
      if (phase === 'playing' && !ev.dial) aimLookAtHotspot(ev.hotspotId);
      break;
    }
    case 'room-cleared': {
      cue('game.door-open');
      haptic('heavy');
      if (gameState.mode === 'timed') {
        ui.toast(t('toast.bonusTime', { s: Math.round(gameState.bonusTimeMs / 1000) }), 'good');
      }
      break;
    }
    case 'escaped': {
      pendingResult = ev.result;
      scheduleResult(950);
      break;
    }
    case 'failed': {
      pendingResult = ev.result;
      if (ui.currentSheet()) ui.closeSheet();
      sheetPausesClock = false;
      audio.director.unduck();
      if (ev.reason === 'time') {
        cue('game.lose');
        haptic('error');
        ui.toast(t('toast.timeUp'), 'bad');
      }
      scheduleResult(ev.reason === 'time' ? 650 : 120);
      break;
    }
    default:
      break;
  }
}

function scheduleResult(delayMs: number): void {
  if (pendingResultTimer) clearTimeout(pendingResultTimer);
  pendingResultTimer = window.setTimeout(() => {
    pendingResultTimer = 0;
    showResultNow();
  }, delayMs);
}

function drainEvents(silentClue = false): void {
  const evs = drainEscapeEvents(gameState);
  if (evs.length === 0) return;
  const prevClues = lastClueNoticeCount;
  for (const ev of evs) {
    if (silentClue && ev.type === 'clue') {
      scene.onEvent(ev);
      cue('game.clue');
      ui.openSheet({ kind: 'inspect', vm: buildInspect(ev.clue) });
      sheetPausesClock = true;
      audio.director.duck(0.6);
      continue;
    }
    handleEvent(ev);
  }
  // 机关/道具/开锁带来的新线索（抽屉、保险箱、控制台、强密码箱）：事件流里没有 clue 事件，比较 cluesSeen
  if (!silentClue && gameState.cluesSeen.length > prevClues) {
    const newest = gameState.cluesSeen[gameState.cluesSeen.length - 1]!;
    if (ui.currentSheet() === null && (phase === 'playing' || phase === 'paused') && gameState.phase === 'playing') {
      sheetPausesClock = true;
      audio.director.duck(0.6);
      ui.openSheet({ kind: 'inspect', vm: buildInspect(newest) });
      cue('game.clue');
      haptic('light');
    }
  }
  lastClueNoticeCount = gameState.cluesSeen.length;
  // 结算前若还有暂停中的弹层，先收掉
  if (gameState.phase !== 'playing' && ui.currentSheet() === 'dial') ui.closeSheet();
}

function aimLookAtHotspot(id: string): void {
  const scr = scene.projectHotspot(id);
  if (!scr.visible) return;
  const dx = scr.x - viewW / 2;
  const dy = scr.y - viewH / 2;
  const fovRad = (viewH / Math.max(1, viewW) < 1.25 ? 86 : viewH / Math.max(1, viewW) < 1.6 ? 74 : 60) * (Math.PI / 180);
  const focal = (viewH / 2) / Math.tan(fovRad / 2);
  lookYaw = clamp(lookYaw + dx / focal, -0.62, 0.62);
  lookPitch = clamp(lookPitch - dy / focal, -0.3, 0.3);
  scene.setLook(lookYaw, lookPitch);
}

// ---------------------------------------------------------------------------
// 结算
// ---------------------------------------------------------------------------

function showResultNow(): void {
  if (!pendingResult) return;
  if (pendingResultTimer) {
    clearTimeout(pendingResultTimer);
    pendingResultTimer = 0;
  }
  const res = pendingResult;
  pendingResult = null;
  lastResult = res;
  const level = requireLevelDef(res.levelId);
  let isNewBest = false;
  let progress: ProgressRecord = loadProgress(storage);
  if (!resultRecorded) {
    resultRecorded = true;
    const out = recordRun(storage, res.mode, res.levelId, {
      score: res.score,
      stars: res.stars,
      timeMs: res.elapsedMs,
      roomsCleared: res.roomsCleared,
      escaped: res.escaped,
      dateKey: res.dateKey || runDateKey,
    });
    isNewBest = out.isNewBest;
    progress = out.progress;
  }
  let bestScore = res.score;
  if (res.mode === 'story') bestScore = progress.levels[res.levelId]?.score ?? res.score;
  else if (res.mode === 'timed') bestScore = progress.timed.score;
  else if (progress.daily.dateKey === res.dateKey) bestScore = progress.daily.score;

  const idx = LEVEL_IDS.indexOf(res.levelId);
  const nextLevelId = res.mode === 'story' && res.escaped && idx >= 0 && idx + 1 < LEVEL_IDS.length ? LEVEL_IDS[idx + 1]! : null;
  const vm: ResultVM = {
    lang: options.lang,
    mode: res.mode,
    escaped: res.escaped,
    reason: res.reason,
    stars: res.stars,
    score: res.score,
    timeMs: res.elapsedMs,
    hintsUsed: res.hintsUsed,
    wrongCodes: res.wrongCodes,
    roomsCleared: res.roomsCleared,
    levelId: res.levelId,
    levelTitle: levelTitle(res.levelId),
    theme: level.theme,
    chapter: level.chapter,
    isNewBest,
    isAllClear: res.mode === 'story' && res.escaped && allCleared(progress),
    targetSec: level.targetSeconds[0],
    nextLevelId,
    dateKey: res.dateKey || runDateKey,
    bestScore,
  };
  lastOutcome = {
    escaped: res.escaped,
    timeMs: res.elapsedMs,
    score: res.score,
    stars: res.stars,
    roomsCleared: res.roomsCleared,
  };
  sheetPausesClock = false;
  audio.director.duck(0.45);
  setPhase('result');
  appEl.dataset.result = res.escaped ? 'escaped' : res.reason === 'time' ? 'time' : 'quit';
  ui.openSheet({ kind: 'result', vm });
  if (res.escaped) {
    cue('game.win');
    haptic('success');
  } else if (res.reason === 'time') {
    cue('ui.lose');
  }
  syncDatasets();
}

// ---------------------------------------------------------------------------
// 密码盘
// ---------------------------------------------------------------------------

function openDialSheet(): void {
  dialDigits = [0, 0, 0];
  dialWrong = false;
  sheetPausesClock = false;
  ui.openSheet({
    kind: 'dial',
    lang: options.lang,
    digits: [0, 0, 0],
    wrong: false,
    locked: false,
    title: t('dial.title'),
  });
}

function adjustDial(idx: number, delta: number): void {
  if (ui.currentSheet() !== 'dial') return;
  if (!Number.isInteger(idx) || idx < 0 || idx > 2) return;
  dialDigits[idx] = ((dialDigits[idx] ?? 0) + delta + 10) % 10;
  dialWrong = false;
  cue('game.dial-tick');
  haptic('selection');
  ui.updateDial([...dialDigits] as [number, number, number], false, false);
}

function submitDial(): boolean {
  if (ui.currentSheet() !== 'dial') return false;
  return submitDialCode(dialDigits.join(''));
}

function submitDialCode(code: string): boolean {
  if (gameState.phase !== 'playing') return false;
  const prevClues = lastClueNoticeCount;
  const ok = submitCode(gameState, code);
  drainEvents();
  if (!ok) {
    dialWrong = true;
    ui.updateDial([...dialDigits] as [number, number, number], true, false);
  } else {
    dialWrong = false;
  }
  // 开锁可能附带新线索卡（如保险箱已开）
  if (ok && gameState.cluesSeen.length > prevClues && ui.currentSheet() === null && gameState.phase === 'playing') {
    const newest = gameState.cluesSeen[gameState.cluesSeen.length - 1]!;
    sheetPausesClock = true;
    audio.director.duck(0.6);
    ui.openSheet({ kind: 'inspect', vm: buildInspect(newest) });
  }
  return ok;
}

function closeDial(): void {
  if (ui.currentSheet() !== 'dial') return;
  cue('ui.cancel');
  ui.closeSheet();
}

// ---------------------------------------------------------------------------
// 交互 / 提示
// ---------------------------------------------------------------------------

function doInteract(hotspotId: string): boolean {
  if (phase !== 'playing') return false;
  if (ui.currentSheet() === 'dial') return false;
  const prevClues = lastClueNoticeCount;
  const ok = interact(gameState, hotspotId);
  drainEvents();
  if (gameState.cluesSeen.length > prevClues && ui.currentSheet() === null && gameState.phase === 'playing') {
    const newest = gameState.cluesSeen[gameState.cluesSeen.length - 1]!;
    sheetPausesClock = true;
    audio.director.duck(0.6);
    ui.openSheet({ kind: 'inspect', vm: buildInspect(newest) });
  }
  return ok;
}

function requestHintNow(): { hotspotId: string | null; dial: boolean } | null {
  if (phase !== 'playing') return null;
  const prevClues = lastClueNoticeCount;
  const hs = requestHint(gameState);
  if (!hs) {
    const st = hintStatus(gameState);
    ui.toast(t('hint.unavailable'), 'info');
    void st;
    cue('game.blocked');
    return null;
  }
  drainEvents();
  void prevClues;
  return { hotspotId: hs.hotspotId, dial: hs.dial };
}

function requestHintFromUi(): void {
  if (phase !== 'playing') return;
  const st = hintStatus(gameState);
  if (!st.available || !st.hotspotId) {
    ui.toast(t('hint.unavailable'), 'info');
    cue('game.blocked');
    return;
  }
  requestHintNow();
}

// ---------------------------------------------------------------------------
// 全屏 / PWA
// ---------------------------------------------------------------------------

function syncFullscreen(on: boolean): void {
  if (on) appEl.dataset.fullscreen = '1';
  else delete appEl.dataset.fullscreen;
  refreshSettingsSheet();
  queueResize();
}

function toggleFullscreen(): void {
  void audio.unlockAndPreload();
  if (!platform.fullscreen.isSupported) {
    ui.toast(t('toast.fullscreenUnsupported'));
    cue('ui.error');
    return;
  }
  void platform.toggleFullscreen(appEl).then((ok) => {
    const on = platform.fullscreen.isFullscreen;
    syncFullscreen(on);
    if (ok && on) void platform.acquireWakeLock().catch(() => {});
    cue(ok ? 'ui.confirm' : 'ui.error');
  });
}

async function configurePwa(): Promise<void> {
  if (platform.isNative) {
    appEl.dataset.sw = 'native';
    return;
  }
  try {
    const res = await fetch('./manifest.webmanifest', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`manifest HTTP ${res.status}`);
    const manifest = (await res.json()) as Record<string, unknown>;
    const check = platform.validateManifest(manifest);
    appEl.dataset.manifestOk = check.ok ? '1' : '0';
    if (!check.ok) errors.push(`manifest: ${check.errors.join('; ')}`);
  } catch (err) {
    errors.push(`manifest: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (!wl.pwaAllowed()) {
    appEl.dataset.sw = 'off';
    return;
  }
  const noSw = location.search.includes('nosw=1') || location.search.includes('probe=1') || location.port === '5173';
  if (noSw) return;
  try {
    const reg = await platform.registerServiceWorker('./sw.js', './');
    appEl.dataset.sw = reg.registered ? '1' : reg.reason ?? '0';
    if (reg.registered && reg.registration) appFeel?.watchServiceWorker(reg.registration);
  } catch {
    appEl.dataset.sw = '0';
  }
}

// ---------------------------------------------------------------------------
// UI 动作
// ---------------------------------------------------------------------------

function handleAct(act: UIAction, val?: string): void {
  void audio?.unlockAndPreload();
  switch (act) {
    case 'menu-story': {
      if (phase !== 'menu') break;
      cue('ui.confirm');
      haptic('light');
      ui.openSheet({ kind: 'levels', vm: menuVM() });
      break;
    }
    case 'menu-timed': {
      if (phase !== 'menu') break;
      cue('ui.confirm');
      haptic('light');
      startRun('timed');
      break;
    }
    case 'menu-daily': {
      if (phase !== 'menu') break;
      cue('ui.confirm');
      haptic('light');
      startRun('daily');
      break;
    }
    case 'menu-theme': {
      if (val) chooseMenuTheme(val as ThemeId);
      break;
    }
    case 'menu-settings': {
      openSettings(false);
      break;
    }
    case 'menu-howto': {
      cue('ui.tap');
      ui.openSheet({ kind: 'howto' });
      break;
    }
    case 'menu-credits': {
      openCredits('menu');
      break;
    }
    case 'menu-fullscreen':
    case 'opt-fullscreen': {
      toggleFullscreen();
      break;
    }
    case 'hud-hint': {
      requestHintFromUi();
      break;
    }
    case 'hud-pause': {
      pauseGame();
      break;
    }
    case 'hud-clues': {
      openClues();
      break;
    }
    case 'sheet-close': {
      cue('ui.cancel');
      sheetPausesClock = false;
      ui.closeSheet();
      break;
    }
    case 'inspect-close': {
      if (ui.currentSheet() !== 'inspect') break;
      cue('ui.tap');
      ui.closeSheet();
      sheetPausesClock = false;
      if (phase === 'playing') audio.director.unduck();
      break;
    }
    case 'clues-close': {
      if (ui.currentSheet() !== 'clues') break;
      cue('ui.tap');
      ui.closeSheet();
      sheetPausesClock = false;
      if (phase === 'playing') audio.director.unduck();
      break;
    }
    case 'levels-close': {
      cue('ui.cancel');
      ui.closeSheet();
      break;
    }
    case 'level-pick': {
      if (val && phase === 'menu') pickLevel(val);
      break;
    }
    case 'dial-inc': {
      adjustDial(Number(val), 1);
      break;
    }
    case 'dial-dec': {
      adjustDial(Number(val), -1);
      break;
    }
    case 'dial-submit': {
      submitDial();
      break;
    }
    case 'dial-close': {
      closeDial();
      break;
    }
    case 'pause-resume': {
      resumeGame();
      break;
    }
    case 'pause-restart': {
      restartRun();
      break;
    }
    case 'pause-settings': {
      openSettings(true);
      break;
    }
    case 'pause-quit': {
      quitToMenu();
      break;
    }
    case 'result-next': {
      nextLevelAction();
      break;
    }
    case 'result-retry': {
      retryAction();
      break;
    }
    case 'result-menu': {
      goMenu();
      break;
    }
    case 'settings-close': {
      closeSettings();
      break;
    }
    case 'howto-close': {
      cue('ui.cancel');
      ui.closeSheet();
      break;
    }
    case 'credits-close': {
      closeCredits();
      break;
    }
    case 'opt-quality': {
      if (val === 'auto' || val === 'ultra' || val === 'high' || val === 'smooth') {
        patchOptions({ quality: val as QualitySetting }, true);
      }
      break;
    }
    case 'opt-lang': {
      if (val === 'zh' || val === 'en') patchOptions({ lang: val as Lang }, true);
      break;
    }
    case 'opt-haptics': {
      patchOptions({ haptics: val === 'true' }, true);
      break;
    }
    case 'opt-mute': {
      const mute = val === 'true';
      audio.director.setMuted(mute);
      refreshSettingsSheet();
      cue('ui.toggle');
      break;
    }
    case 'opt-clue-mode': {
      if (val === 'marked' || val === 'subtle' || val === 'minimal') {
        patchOptions({ clueMode: val as ClueMode }, true);
      }
      break;
    }
    case 'opt-music': {
      const n = Number(val);
      if (Number.isFinite(n)) {
        audio.director.setMusicVolume(clamp(n / 100, 0, 1));
        refreshSettingsSheet();
      }
      break;
    }
    case 'opt-sfx': {
      const n = Number(val);
      if (Number.isFinite(n)) {
        audio.director.setSfxVolume(clamp(n / 100, 0, 1));
        refreshSettingsSheet();
      }
      break;
    }
    default:
      break;
  }
}

function quitToMenu(): void {
  if (phase === 'playing' || phase === 'paused') {
    if (gameState.mode === 'story' || gameState.mode === 'daily') {
      // story / daily：放弃直接回主菜单（不记成绩）
      enterMenu();
    } else {
      finishEscape(gameState, 'quit');
      drainEvents();
      showResultNow();
    }
  } else if (phase === 'result') {
    enterMenu();
  }
}

function closeCurrentSheet(): void {
  const kind = ui.currentSheet();
  if (!kind) return;
  switch (kind) {
    case 'pause':
      resumeGame();
      break;
    case 'settings':
      closeSettings();
      break;
    case 'howto':
      handleAct('howto-close');
      break;
    case 'credits':
      closeCredits();
      break;
    case 'inspect':
      handleAct('inspect-close');
      break;
    case 'clues':
      handleAct('clues-close');
      break;
    case 'levels':
      handleAct('levels-close');
      break;
    case 'dial':
      closeDial();
      break;
    case 'result':
      // 结算页只能通过按钮离开
      break;
    default:
      ui.closeSheet();
      break;
  }
}

// ---------------------------------------------------------------------------
// 触控：拖拽环视 / 点击拾取
// ---------------------------------------------------------------------------

function stagePoint(e: PointerEvent): { x: number; y: number } {
  const rect = stageLayerEl.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function onStagePointerDown(e: PointerEvent): void {
  if (phase !== 'playing' || ui.currentSheet() !== null) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const p = stagePoint(e);
  drag = {
    id: e.pointerId,
    startX: p.x,
    startY: p.y,
    lastX: p.x,
    lastY: p.y,
    startYaw: lookYaw,
    startPitch: lookPitch,
    moved: false,
    startTime: performance.now(),
  };
  try {
    stageLayerEl.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
  e.preventDefault();
}

function onStagePointerMove(e: PointerEvent): void {
  if (!drag || e.pointerId !== drag.id) return;
  const p = stagePoint(e);
  const dx = p.x - drag.startX;
  const dy = p.y - drag.startY;
  if (!drag.moved && Math.hypot(dx, dy) > 8) drag.moved = true;
  if (drag.moved) {
    lookYaw = clamp(drag.startYaw - (dx / Math.max(1, viewW)) * 1.25, -0.62, 0.62);
    lookPitch = clamp(drag.startPitch + (dy / Math.max(1, viewH)) * 0.72, -0.3, 0.3);
    scene.setLook(lookYaw, lookPitch);
  }
  drag.lastX = p.x;
  drag.lastY = p.y;
  e.preventDefault();
}

function onStagePointerUp(e: PointerEvent): void {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  try {
    stageLayerEl.releasePointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
  const p = stagePoint(e);
  const dt = performance.now() - d.startTime;
  if (!d.moved && dt < 700) {
    handleTap(p.x, p.y);
  }
  e.preventDefault();
}

function onStagePointerCancel(e: PointerEvent): void {
  if (drag && e.pointerId === drag.id) drag = null;
}

function handleTap(x: number, y: number): void {
  if (phase !== 'playing' || ui.currentSheet() !== null) return;
  let id = scene.pickHotspot(x, y);
  if (!id) {
    // 放宽：最近可见热点 46px 内吸附
    let best = 46;
    for (const hs of scene.hotspotScreens()) {
      if (!hs.visible) continue;
      const dist = Math.hypot(hs.x - x, hs.y - y);
      if (dist <= best) {
        best = dist;
        id = hs.id;
      }
    }
  }
  if (!id) return;
  if (hintGlowId === id) hintGlowId = null;
  doInteract(id);
}

// ---------------------------------------------------------------------------
// 键盘
// ---------------------------------------------------------------------------

function onKeyDown(e: KeyboardEvent): void {
  if (destroyed) return;
  const key = e.key;
  if (key === 'Escape') {
    if (ui.currentSheet()) {
      closeCurrentSheet();
      e.preventDefault();
    } else if (phase === 'playing') {
      pauseGame();
      e.preventDefault();
    } else if (phase === 'paused') {
      resumeGame();
      e.preventDefault();
    }
    return;
  }
  if (phase !== 'playing' || ui.currentSheet() !== null) return;
  if (key === 'h' || key === 'H') {
    requestHintFromUi();
    e.preventDefault();
    return;
  }
  if (key === 'Enter' && ui.currentSheet() === 'dial') {
    submitDial();
    e.preventDefault();
    return;
  }
  if (/^[1-9]$/.test(key)) {
    const level = requireLevelDef(gameState.levelId);
    const idx = Number(key) - 1;
    const h = level.hotspots[idx];
    if (h) {
      doInteract(h.id);
      e.preventDefault();
    }
  }
}

// ---------------------------------------------------------------------------
// 主循环
// ---------------------------------------------------------------------------

function handleFrame(now: number): void {
  if (destroyed) return;
  rafId = requestAnimationFrame(handleFrame);
  const dtMs = lastFrameTime > 0 ? Math.max(0, Math.min(250, now - lastFrameTime)) : 16;
  lastFrameTime = now;
  const dtSec = dtMs / 1000;

  if (phase === 'playing' && !sheetPausesClock) {
    stepEscape(gameState, dtMs);
    drainEvents();
    if (hintGlowId && now > hintGlowUntil) hintGlowId = null;
  }
  if (phase === 'result' && pendingResult && !pendingResultTimer) {
    // 保底
  }

  try {
    scene.sync(gameState, dtSec, {
      reducedMotion,
      clueMode: options.clueMode,
      menu: phase === 'menu',
    });
    if (stage) {
      stage.render(now);
      if (!GOVERNOR_DISABLED) {
        const q = stage.reportFrameMs(dtMs);
        if (q !== lastQualityKey) {
          lastQualityKey = q;
          syncQualityDataset();
        }
      }
    }
  } catch (err) {
    if (errors.length < 20) errors.push(`frame: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (phase === 'playing' || phase === 'paused') {
    ui.updateHud(hudVM());
  }
  syncDatasets();
}

// ---------------------------------------------------------------------------
// 调试 API（验收脚本 / 截图）
// ---------------------------------------------------------------------------

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function debugState() {
  const st = gameState;
  const hs = hintStatus(st);
  return {
    phase: st.phase,
    appPhase: phase,
    mode: st.mode,
    levelId: st.levelId,
    theme: st.theme,
    elapsedMs: st.elapsedMs,
    roomElapsedMs: st.roomElapsedMs,
    timeLeftMs: st.timeLeftMs,
    score: st.score,
    hintsUsed: st.hintsUsed,
    roomHintsUsed: st.roomHintsUsed,
    wrongCodes: st.wrongCodes,
    roomWrongCodes: st.roomWrongCodes,
    inventory: [...st.inventory],
    examined: [...st.examined],
    collected: [...st.collected],
    used: [...st.used],
    solvedSwitches: [...st.solvedSwitches],
    switchSolved: st.switchSolved,
    dialSolved: st.dialSolved,
    cluesSeen: [...st.cluesSeen],
    flags: [...st.flags],
    roomsCleared: st.roomsCleared,
    result: st.result ? clone(st.result) : null,
    sinceProgressMs: st.sinceProgressMs,
    hintDelayMs: st.hintDelayMs,
    hintAvailable: hs.available,
    hintWaitMs: hs.waitMs,
    hintHotspotId: hs.hotspotId,
    hintDial: hs.dial,
    sheet: ui?.currentSheet() ?? null,
    dialDigits: [...dialDigits],
    sheetPausesClock,
    lastClueNoticeCount,
    nextLevelId: (() => {
      const idx = LEVEL_IDS.indexOf(st.levelId);
      return idx >= 0 && idx + 1 < LEVEL_IDS.length ? LEVEL_IDS[idx + 1]! : null;
    })(),
  };
}

function forceResultNow(): void {
  if (pendingResult) showResultNow();
}

const debug = {
  version: VERSION,
  ready: false,
  errors,
  getState: debugState,
  getLevel(id?: string) {
    const lvl = id ? getLevel(id) : getLevel(gameState.levelId);
    return lvl ? clone(lvl) : null;
  },
  get levels() {
    return LEVELS.map((l) => ({ id: l.id, theme: l.theme, chapter: l.chapter, code: l.code, targetSeconds: [...l.targetSeconds], switchOrder: [...l.switchOrder] }));
  },
  dailyLevelId(dateKey: string) {
    return dailyLevelId(dateKey);
  },
  start(mode: EscapeMode, opts: { levelId?: string; dateKey?: string; seed?: number; timedSeconds?: number; bonusSeconds?: number; hintDelaySeconds?: number } = {}) {
    startRun(mode, { levelId: opts.levelId, dateKey: opts.dateKey, seed: opts.seed });
    return debugState();
  },
  interact(id: string) {
    const ok = doInteract(id);
    return { ok, state: debugState() };
  },
  submitCode(code: string) {
    return submitDialCode(String(code));
  },
  hint() {
    const r = requestHintNow();
    return { ok: !!r, ...(r ?? { hotspotId: null, dial: false }), state: debugState() };
  },
  forceHint() {
    gameState.sinceProgressMs = gameState.hintDelayMs + 1;
    return debug.hint();
  },
  setSinceProgress(ms: number) {
    gameState.sinceProgressMs = Math.max(0, Math.floor(ms));
    return gameState.sinceProgressMs;
  },
  autoStep() {
    if (gameState.phase !== 'playing') return null;
    const act = autoStep(gameState);
    drainEvents();
    return act;
  },
  autoSolve(room = true) {
    const startRooms = gameState.roomsCleared;
    let steps = 0;
    const maxSteps = room && gameState.mode === 'timed' ? 220 : 120;
    while (gameState.phase === 'playing' && steps < maxSteps) {
      const beforeRooms = gameState.roomsCleared;
      const act = autoStep(gameState);
      if (!act) break;
      steps += 1;
      drainEvents();
      if (gameState.mode === 'timed' && room && gameState.roomsCleared > beforeRooms) break;
      if (gameState.phase !== 'playing') break;
    }
    if (pendingResultTimer) {
      clearTimeout(pendingResultTimer);
      pendingResultTimer = 0;
    }
    if (pendingResult) showResultNow();
    return {
      steps,
      phase: gameState.phase,
      appPhase: phase,
      roomsCleared: gameState.roomsCleared,
      gainedRooms: gameState.roomsCleared - startRooms,
      result: gameState.result ? clone(gameState.result) : null,
      state: debugState(),
    };
  },
  pause() {
    pauseGame();
    return phase;
  },
  resume() {
    resumeGame();
    return phase;
  },
  restart() {
    restartRun();
    return debugState();
  },
  retry() {
    retryAction();
    return debugState();
  },
  toMenu() {
    enterMenu();
    return debugState();
  },
  nextLevel() {
    nextLevelAction();
    return debugState();
  },
  forceFinish(reason: 'time' | 'quit' = 'quit') {
    if (gameState.phase === 'playing') {
      finishEscape(gameState, reason);
      drainEvents();
    }
    if (pendingResultTimer) {
      clearTimeout(pendingResultTimer);
      pendingResultTimer = 0;
    }
    showResultNow();
    return debugState();
  },
  advanceMs(ms: number) {
    if (gameState.phase === 'playing') {
      stepEscape(gameState, Math.max(0, ms));
      drainEvents();
    }
    if (pendingResult && !pendingResultTimer) showResultNow();
    return debugState();
  },
  projectHotspot(id: string) {
    return scene.projectHotspot(id);
  },
  hotspotScreens() {
    return scene.hotspotScreens();
  },
  pickHotspotAt(x: number, y: number) {
    return scene.pickHotspot(x, y);
  },
  tapAt(x: number, y: number) {
    handleTap(x, y);
    return debugState();
  },
  stageStats() {
    return clone(stage.getStats());
  },
  sceneInfo() {
    return clone(scene.info());
  },
  setQuality(q: QualitySetting) {
    patchOptions({ quality: q }, true);
    return stage.qualityPreset.key;
  },
  setOptions(partial: Partial<GameOptions>) {
    patchOptions(partial, false);
    return { ...options };
  },
  options() {
    return { ...options };
  },
  bests() {
    return clone(loadProgress(storage));
  },
  bestsFor(levelId: string) {
    return clone(loadProgress(storage).levels[levelId] ?? null);
  },
  lastResult() {
    return lastResult ? clone(lastResult) : null;
  },
  lastOutcome() {
    return { ...lastOutcome };
  },
  openSheet(kind: 'settings' | 'howto' | 'credits' | 'clues' | 'levels' | 'pause') {
    if (kind === 'settings') openSettings(phase === 'paused');
    else if (kind === 'howto') ui.openSheet({ kind: 'howto' });
    else if (kind === 'credits') openCredits(phase === 'menu' ? 'menu' : 'settings');
    else if (kind === 'clues') openClues();
    else if (kind === 'levels') ui.openSheet({ kind: 'levels', vm: menuVM() });
    else if (kind === 'pause') pauseGame();
    return ui.currentSheet();
  },
  closeSheet() {
    closeCurrentSheet();
    return ui.currentSheet();
  },
  enterFullscreen() {
    toggleFullscreen();
    return platform.fullscreen.isSupported;
  },
  fullscreen() {
    return platform.fullscreen.isFullscreen;
  },
  setTheme(theme: ThemeId) {
    if (phase === 'menu') chooseMenuTheme(theme);
    return menuThemeChoice();
  },
  setLook(yaw: number, pitch: number) {
    lookYaw = clamp(yaw, -0.62, 0.62);
    lookPitch = clamp(pitch, -0.3, 0.3);
    scene.setLook(lookYaw, lookPitch);
    return { ...scene.getLook() };
  },
  resetLook() {
    lookYaw = 0;
    lookPitch = 0;
    scene.resetLook();
    return { ...scene.getLook() };
  },
  look() {
    return { ...scene.getLook() };
  },
  isReducedMotion() {
    return reducedMotion;
  },
  hapticLog() {
    return hapticLog.map((p) => [...p]);
  },
  whitelabel() {
    return {
      active: wl.config !== null,
      source: wl.source,
      template: wl.config?.template ?? null,
      brand: wl.config?.brand.name ?? null,
      sw: wl.pwaAllowed(),
    };
  },
  viewport() {
    return { w: viewW, h: viewH };
  },
};

declare global {
  interface Window {
    __escape?: typeof debug;
    __GAME_DESTROY__?: () => void;
    __G3D_DESTROY__?: () => void;
  }
}

// ---------------------------------------------------------------------------
// 启动
// ---------------------------------------------------------------------------

async function boot(): Promise<void> {
  setBootProgress(0.03, translate('zh', 'boot.wake'));
  platform = createPlatform();
  platform.attachToApp(appEl);
  storage = platform.storage;
  options = mergeWhitelabelOptions(loadOptions(storage), wl.config);
  document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';
  appEl.dataset.version = VERSION;

  appFeel = createAppFeel({
    appEl,
    platform,
    storage,
    pwaAllowed: () => wl.pwaAllowed(),
    lang: () => options.lang,
  });
  reducedMotion = prefersReducedMotion();
  if (typeof window.matchMedia === 'function') {
    try {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      mq.addEventListener?.('change', (e) => {
        reducedMotion = e.matches;
      });
    } catch {
      /* ignore */
    }
  }
  setBootProgress(0.06, t('boot.wake'));
  ui = new AppUI(uiRootEl, handleAct);
  audio = createAppAudio(storage, selectedBgmUrl);
  haptics = new Haptics({ enabled: options.haptics, vibrate: guardedVibrate });

  const hints = {
    deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    hardwareConcurrency: typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : undefined,
  };
  try {
    stage = createStage3D({
      canvas: canvasEl,
      width: Math.max(1, appEl.clientWidth || window.innerWidth),
      height: Math.max(1, appEl.clientHeight || window.innerHeight),
      quality: options.quality,
      qualityHints: hints,
      theme: 'midnight',
      stylePack: 'dusk',
      rig: 'follow',
      reducedMotion,
      preserveDrawingBuffer: CAPTURE,
      onContextLost: () => {
        if (phase === 'playing') pauseGame();
        ui.toast(t('toast.contextLost'));
      },
      onContextRestored: () => {
        ui.toast(t('toast.contextRestored'));
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, translate(options.lang, 'error.webgl'));
    errors.push(`webgl: ${msg}`);
    return;
  }
  lastQualityKey = stage.qualityPreset.key;
  syncQualityDataset();
  setBootProgress(0.1, t('boot.loading'));

  // 三间密室 GLB：顺序加载，避免移动端瞬时解码压力
  const loader = new AssetLoader3D({ renderer: stage.renderer });
  let loaded: Map<string, LoadedAsset>;
  try {
    const tasks = MODEL_LOAD_IDS.map((id) => ({ id, url: modelUrl(id), type: 'glb' as const }));
    loaded = await loader.preload(tasks, (p) => {
      setBootProgress(0.1 + p.ratio * 0.8, `${t('boot.assets')} ${p.loaded}/${p.total}`);
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, translate(options.lang, 'error.boot', { msg }));
    errors.push(`assets: ${msg}`);
    return;
  } finally {
    loader.dispose();
  }

  scene = new EscapeScene(stage, {
    rooms: {
      study: lookupRoom(loaded, 'room-study'),
      lab: lookupRoom(loaded, 'room-lab'),
      cabin: lookupRoom(loaded, 'room-cabin'),
    },
  });
  setBootProgress(0.92, t('boot.loading'));
  await scene.initBackdrop();
  resizeNow();
  scene.onQualityChanged();
  updateViewReport();

  window.addEventListener('error', (e) => {
    errors.push(`window.error: ${e.message}`);
  });
  window.addEventListener('unhandledrejection', (e) => {
    errors.push(`unhandledrejection: ${String(e.reason)}`);
  });
  window.addEventListener('resize', queueResize);
  window.addEventListener('orientationchange', queueResize);
  window.visualViewport?.addEventListener('resize', queueResize);
  platform.onAppStateChange((active) => onVisibilityChange(active));
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  stageLayerEl.addEventListener('pointerdown', onStagePointerDown, { passive: false });
  stageLayerEl.addEventListener('pointermove', onStagePointerMove, { passive: false });
  stageLayerEl.addEventListener('pointerup', onStagePointerUp, { passive: false });
  stageLayerEl.addEventListener('pointercancel', onStagePointerCancel);
  window.addEventListener('keydown', onKeyDown);

  platform.fullscreen.subscribe((on) => {
    syncFullscreen(on);
    if (on) void platform.acquireWakeLock().catch(() => {});
  });
  platform.interceptBack(() => {
    if (ui.currentSheet()) {
      closeCurrentSheet();
      return false;
    }
    if (phase === 'playing') {
      pauseGame();
      return false;
    }
    if (phase === 'paused') {
      resumeGame();
      return false;
    }
    if (phase === 'result') {
      enterMenu();
      return false;
    }
    return phase === 'menu';
  });

  // 首次手势解锁音频
  window.addEventListener(
    'pointerdown',
    () => {
      void audio.unlockAndPreload();
    },
    { capture: true, once: true },
  );

  void configurePwa();

  // 就绪
  setBootProgress(1, t('boot.ready'));
  debug.ready = true;
  window.__escape = debug;
  window.__GAME_DESTROY__ = shutdown;
  window.__G3D_DESTROY__ = shutdown;
  appEl.dataset.ready = '1';
  enterMenu();

  // PWA 快捷方式（manifest shortcuts）：?start=story / ?start=timed / ?start=daily
  const shortcut = new URLSearchParams(location.search).get('start');
  if (shortcut === 'story' || shortcut === 'timed' || shortcut === 'daily') {
    startRun(shortcut);
  }

  platform.hideSplash();
  if (bootEl) {
    setTimeout(() => {
      bootEl.classList.add('is-done');
      setTimeout(() => bootEl.remove(), 600);
    }, 80);
  }

  if (!loopStarted) {
    loopStarted = true;
    lastFrameTime = 0;
    rafId = requestAnimationFrame(handleFrame);
  }
}

function onVisibilityChange(active: boolean): void {
  try {
    audio?.director.handleVisibility(!active);
  } catch {
    /* ignore */
  }
  if (active) {
    lastFrameTime = performance.now();
    return;
  }
  if (phase === 'playing') {
    if (ui.currentSheet() === null || ui.currentSheet() === 'dial') pauseGame();
  }
}

// 供调试/测试清理
export function shutdown(): void {
  if (destroyed) return;
  destroyed = true;
  cancelAnimationFrame(rafId);
  if (pendingResultTimer) clearTimeout(pendingResultTimer);
  window.removeEventListener('resize', queueResize);
  window.removeEventListener('orientationchange', queueResize);
  window.removeEventListener('keydown', onKeyDown);
  stageLayerEl.removeEventListener('pointerdown', onStagePointerDown);
  stageLayerEl.removeEventListener('pointermove', onStagePointerMove);
  stageLayerEl.removeEventListener('pointerup', onStagePointerUp);
  stageLayerEl.removeEventListener('pointercancel', onStagePointerCancel);
  if (scene) scene.dispose();
  if (ui) uiRootEl.replaceChildren();
  stage?.dispose();
  appFeel?.dispose();
  appFeel = null;
  audio?.driver.dispose?.();
}

boot().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  errors.push(`boot: ${msg}`);
  setBootProgress(1, translate(options?.lang ?? 'zh', 'error.boot', { msg }));
});

// 暴露给外部类型检查（仅调试 API 用到）
export type { EscapeResult, SheetContent, InspectVM };