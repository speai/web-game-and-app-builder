// 高空跳台（hop-platform · Sky Hopper）app 主入口：
// 启动加载 → 主菜单（自动托管实时演示 + 三模式卡 + 12 关选择）→ 倒计时 → 平台跳跃（左右 + 跳跃 / 二段跳 / 弹簧 / 移动平台 / 星星 / 星门）→ 结算 → 下一关。
// 3D 只依赖 @games3d/render；玩法全部在 @games3d/kernel-hop-platform；关卡在 @games3d/level。

import './style.css';
import { STUDIO_SELECTED_BGM_URL, setStudioSelectedBgmUrl } from './options.js';
import { AssetLoader3D, createStage3D, type LoadedAsset, type LoadedGlb, type Stage3D } from '@games3d/render';
import { createAppFeel, createPlatform, type AppFeel, type WebPlatform } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  createHopState,
  drainHopEvents,
  hopAutoInput,
  startHopPlatform,
  stepHopPlatform,
  type HopEvent,
  type HopInput,
  type HopMode,
  type HopState,
} from '@games3d/kernel-hop-platform';
import { PLATFORM_LEVEL_PACK, PLATFORM_WORLD_NAMES } from '@games3d/level';
import { createAppAudio, type AppAudio } from './audio.js';
import { translate } from './i18n.js';
import {
  MODEL_IDS,
  PLATFORM_LEVEL_COUNT,
  bestFor,
  bgmForWorld,
  loadBests,
  loadOptions,
  mergeWhitelabelOptions,
  modelUrl,
  recordResult,
  saveOptions,
  type GameOptions,
  type Lang,
  type ModelId,
  type QualitySetting,
} from './options.js';
import { HopScene, type HopAssets } from './scene.js';
import { AppUI, type AppPhase, type LevelCardInfo, type MenuInfo, type ResultInfo, type SheetKind } from './ui.js';

const VERSION = '1.1.0';
const wl = createWhitelabelRuntime('hop-platform');
const selectedBgmUrl = wl.config?.assets?.bgm ? STUDIO_SELECTED_BGM_URL : undefined;
setStudioSelectedBgmUrl(selectedBgmUrl);
const GOVERNOR_DISABLED = new URLSearchParams(location.search).get('governor') === '0';
const CAPTURE = location.search.includes('capture=1');

const appEl = document.getElementById('app') as HTMLElement;
const canvasEl = document.getElementById('gl') as HTMLCanvasElement;
const stageLayerEl = document.getElementById('stage') as HTMLElement;
const bootEl = document.getElementById('boot') as HTMLElement | null;
const bootBarEl = document.getElementById('boot-bar');
const bootStatusEl = document.getElementById('boot-status');

const COUNTDOWN_BEAT_MS = 560;
const LAST_LEVEL_KEY = 'hop-platform.lastLevel.v1';
const ATTRACT_LIVES = 3;

let destroyed = false;
let platform: WebPlatform;
let appFeel: AppFeel | null = null;
let storage: WebPlatform['storage'];
let audio: AppAudio;
let haptics: Haptics;
let stage: Stage3D;
let scene: HopScene;
let ui: AppUI;

let phase: AppPhase = 'boot';
let options: GameOptions;
let reducedMotion = false;
let mode: HopMode = 'level';
let levelIndex = 0;
let runDateKey = '';
let runSeed: number | undefined;
let gameState: HopState | null = null;
let attractState: HopState | null = null;
let attractSeed = 20261228;
let lastResult: ResultInfo | null = null;
let sheetReturn: 'none' | 'pause' | 'menu' = 'none';
let countdownMs = 0;
let countdownShown = -1;
let goHideAt = 0;
let lastWorld = 0;
let lastLives = 0;
let autoInput = false;
let forceReason: 'time' | 'lives' = 'time';

let rafId = 0;
let lastFrameTime = 0;
let loopStarted = false;
let fpsEstimate = 60;
let lastQualityKey = '';
let wakeLockHeld = false;
let resizeQueued = false;
let unlockBound = false;
let viewW = 390;
let viewH = 844;

const errors: string[] = [];
const hapticLog: number[][] = [];
const emptyState: HopState = createHopState(1);

const keysDown = new Set<string>();
const touchDown = new Map<number, 'left' | 'right' | 'jump'>();
let touchState: HopInput = { left: false, right: false, jump: false };

function t(key: string, params?: Record<string, string | number>): string {
  const brand = wl.brandText(key);
  if (brand !== null) return brand;
  return translate(options?.lang ?? 'zh', key, params);
}

function hopText(key: string, raw: string, lang: Lang): string {
  const brand = wl.brandText(key);
  if (brand !== null) return brand;
  return raw;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function setBootProgress(ratio: number, text: string): void {
  if (bootBarEl) bootBarEl.style.width = `${Math.round(clamp(ratio, 0, 1) * 100)}%`;
  if (bootStatusEl && text) bootStatusEl.textContent = text;
}

function cue(name: Parameters<AppAudio['director']['playCue']>[0]): void {
  try {
    audio?.director.playCue(name);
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

function guardedVibrate(pattern: readonly number[]): boolean {
  hapticLog.push([...pattern]);
  if (hapticLog.length > 80) hapticLog.shift();
  if (platform) {
    try {
      if (platform.vibrate([...pattern])) return true;
      if (platform.isNative) return false;
    } catch {
      /* 回退 Web */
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

function lookupAsset(map: Map<string, LoadedAsset>, id: ModelId): LoadedGlb {
  const asset = map.get(id);
  if (!asset || !('scene' in asset)) throw new Error(`missing GLB asset: ${id}`);
  return asset;
}

function qualityLabel(key: string): string {
  if (key === 'ultra') return t('settings.qualityUltra');
  if (key === 'high') return t('settings.qualityHigh');
  return t('settings.qualitySmooth');
}

function levelName(i: number): string {
  const lv = PLATFORM_LEVEL_PACK[i] ?? PLATFORM_LEVEL_PACK[0];
  return options?.lang === 'en' ? lv.nameEn : lv.nameZh;
}

function worldName(w: number): string {
  const row = PLATFORM_WORLD_NAMES[w] ?? PLATFORM_WORLD_NAMES[0];
  return options?.lang === 'en' ? row.en : row.zh;
}

function levelLabel(state: HopState): string {
  if (state.mode === 'level') return `${state.levelIndex + 1}-${(state.levelIndex % 4) + 1} ${levelName(state.levelIndex)}`;
  if (state.mode === 'daily') return t('mode.daily');
  return `${t('mode.endless')} · ${Math.round(state.maxHeightM)}m`;
}

function acquireWakeLock(): void {
  if (wakeLockHeld) return;
  wakeLockHeld = true;
  void platform.acquireWakeLock().catch(() => {
    /* 不支持就算了 */
  });
}

function releaseWakeLock(): void {
  if (!wakeLockHeld) return;
  wakeLockHeld = false;
  void platform.releaseWakeLock().catch(() => {
    /* ignore */
  });
}

// ---------------------------------------------------------------------------
// 选项 / 设置同步
// ---------------------------------------------------------------------------

function syncSettingsUi(): void {
  if (!ui || !audio) return;
  ui.renderSettings({
    options,
    muted: audio.director.muted,
    musicVolume: audio.director.musicVolume,
    sfxVolume: audio.director.sfxVolume,
    fullscreen: appEl.dataset.fullscreen === '1',
  });
}

function syncQualityDataset(): void {
  if (stage) appEl.dataset.quality = stage.qualityPreset.key;
}

function updateViewReport(): void {
  if (!scene || !stage) return;
  try {
    const r = scene.frameReport();
    appEl.dataset.vframe = `${r.safe.x},${r.safe.y},${r.safe.width},${r.safe.height}`;
    appEl.dataset.vfit = r.ok ? 'ok' : 'fail';
  } catch {
    /* 场景未就绪 */
  }
}

function applyOptionsPatch(patch: Partial<GameOptions>, withCue = false): void {
  const prev = options;
  options = { ...options, ...patch };
  saveOptions(storage, options);
  if (options.lang !== prev.lang) {
    document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';
    ui.applyTexts(options.lang);
    refreshMenu();
  }
  if (options.quality !== prev.quality) {
    stage.setQuality(options.quality);
    lastQualityKey = stage.qualityPreset.key;
    scene.onQualityChanged();
    syncQualityDataset();
    updateViewReport();
  }
  if (options.haptics !== prev.haptics) haptics.setEnabled(options.haptics);
  syncSettingsUi();
  if (withCue) cue('ui.toggle');
}

// ---------------------------------------------------------------------------
// 视口 / 菜单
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

function resizeNow(): void {
  resizeQueued = false;
  viewW = Math.max(1, appEl.clientWidth || window.innerWidth);
  viewH = Math.max(1, appEl.clientHeight || window.innerHeight);
  if (stage) stage.resize(viewW, viewH, readSafeArea());
  if (scene) scene.setViewport(viewW, viewH, phase === 'menu');
  updateViewReport();
}

function buildMenuInfo(): MenuInfo {
  const bests = loadBests(storage);
  const dateKey = new Date().toLocaleDateString('sv-SE');
  const levels: LevelCardInfo[] = PLATFORM_LEVEL_PACK.map((lv, index) => ({
    index,
    name: options.lang === 'en' ? lv.nameEn : lv.nameZh,
    world: lv.world,
    parMs: lv.parMs,
    stars: 0,
    best: bests.levels[index] ?? { score: 0, stars: 0, rating: 0, timeMs: 0 },
  }));
  const savedLast = storage.getJson<number>(LAST_LEVEL_KEY, 0);
  const sw = options.startWorld >= 1 && options.startWorld <= 2 ? options.startWorld : 0;
  const lastLevel = clamp(Number.isFinite(savedLast) ? Math.round(savedLast) : sw * 4, 0, PLATFORM_LEVEL_COUNT - 1);
  return { levels, bests, dateKey, dailyBest: bestFor(bests, 'daily', dateKey).score, lastLevel };
}

function refreshMenu(): void {
  if (!ui) return;
  ui.renderMenu(buildMenuInfo());
}

function makeAttract(seed: number): HopState {
  const st = createHopState(1);
  startHopPlatform(st, { mode: 'level', levelIndex: seed % 3, seed, allowDoubleJump: options?.doubleJump ?? true, movingEnabled: options?.movingPlatforms ?? true });
  return st;
}

function startMusic(world: number): void {
  try {
    const bgm = bgmForWorld(world);
    if (audio.director.currentMusic !== bgm.id) audio.director.playMusic(bgm.id, { url: bgm.url, loop: true, volume: 1 });
  } catch {
    /* ignore */
  }
}

function setPhase(p: AppPhase): void {
  if (destroyed) return;
  phase = p;
  ui.setPhase(p);
  appEl.dataset.phase = p;
  if (p === 'playing') appEl.dataset.playing = '1';
  else delete appEl.dataset.playing;
  if (p !== 'result') {
    delete appEl.dataset.result;
    delete appEl.dataset.lastScore;
  }
  if (p !== 'playing') {
    for (const id of [...touchDown.keys()]) touchDown.delete(id);
    touchState = { left: false, right: false, jump: false };
  }
}

function enterMenu(): void {
  if (!ui) return;
  sheetReturn = 'none';
  ui.showSheet(null);
  ui.showCountdown(null);
  ui.clearPopups();
  gameState = null;
  lastResult = null;
  autoInput = false;
  goHideAt = 0;
  releaseWakeLock();
  attractSeed = 20261228 + (Date.now() % 5);
  attractState = makeAttract(attractSeed);
  scene.reset(attractState.highestY + 0.8);
  scene.setMenuMode(true);
  scene.setViewport(viewW, viewH, true);
  setPhase('menu');
  for (const k of ['mode', 'result', 'score', 'lastScore', 'stars', 'world', 'level', 'time', 'lives']) delete appEl.dataset[k];
  refreshMenu();
  try {
    audio?.director.unduck();
    audio?.director.stopMusic();
    startMusic(0);
  } catch {
    /* ignore */
  }
}

function beginRun(m: HopMode, opts: { level?: number; skipCountdown?: boolean; seed?: number; dateKey?: string } = {}): void {
  void audio.unlockAndPreload();
  mode = m;
  const startWorld = options.startWorld >= 1 && options.startWorld <= 2 ? options.startWorld : 0;
  levelIndex = clamp(Math.round(opts.level ?? startWorld * 4), 0, PLATFORM_LEVEL_COUNT - 1);
  runDateKey = opts.dateKey ?? new Date().toLocaleDateString('sv-SE');
  runSeed = opts.seed;
  forceReason = 'time';
  sheetReturn = 'none';
  ui.showSheet(null);
  ui.clearPopups();
  ui.showCountdown(null);
  autoInput = false;
  lastResult = null;
  goHideAt = 0;
  attractState = null;

  const st = createHopState(1);
  startHopPlatform(st, {
    mode: m,
    levelIndex,
    seed: opts.seed,
    dateKey: runDateKey,
    lives: m === 'level' ? 1 : options.endlessLives,
    allowDoubleJump: options.doubleJump,
    movingEnabled: options.movingPlatforms,
  });
  gameState = st;
  lastWorld = st.world;
  lastLives = st.lives;
  scene.setMenuMode(false);
  scene.reset(st.highestY + 0.8);
  scene.setViewport(viewW, viewH, false);
  scene.sync(st, 0, { reducedMotion });
  appEl.dataset.mode = m;
  appEl.dataset.level = String(levelIndex);
  appEl.dataset.world = String(st.world);
  appEl.dataset.score = '0';
  appEl.dataset.stars = `0/${st.totalStars}`;
  ui.updateHud(st, levelLabel(st));
  processEvents();
  startMusic(st.world);

  if (opts.skipCountdown) {
    startPlayingNow(true);
    return;
  }
  countdownMs = COUNTDOWN_BEAT_MS * 3;
  countdownShown = -1;
  setPhase('countdown');
}

function startPlayingNow(skipGo = false): void {
  if (!gameState) return;
  ui.showCountdown(null);
  setPhase('playing');
  if (!skipGo) {
    ui.showCountdown(0);
    goHideAt = performance.now() + 480;
    cue('ui.go');
    haptic('medium');
  }
  acquireWakeLock();
}

function pause(): void {
  if (phase !== 'playing' || !gameState) return;
  setPhase('paused');
  scene.setMenuMode(false);
  sheetReturn = 'none';
  ui.showSheet('pause');
  try {
    audio?.director.duck(0.25);
  } catch {
    /* ignore */
  }
  cue('ui.toggle');
  releaseWakeLock();
}

function resume(): void {
  if (phase !== 'paused') return;
  ui.showSheet(null);
  sheetReturn = 'none';
  setPhase('playing');
  try {
    audio?.director.unduck();
  } catch {
    /* ignore */
  }
  acquireWakeLock();
}

function togglePause(): void {
  if (phase === 'playing') pause();
  else if (phase === 'paused') resume();
}

function handleCloseSheet(): void {
  const kind: SheetKind = ui.sheetKind;
  if (kind === null) return;
  if (kind === 'result') return;
  if (kind === 'settings' && sheetReturn === 'pause') {
    sheetReturn = 'none';
    ui.showSheet('pause');
    cue('ui.cancel');
    return;
  }
  if (kind === 'pause' && phase === 'paused') {
    resume();
    return;
  }
  sheetReturn = 'none';
  ui.showSheet(null);
  cue('ui.cancel');
}

function openSheetSettings(): void {
  sheetReturn = phase === 'paused' ? 'pause' : 'menu';
  syncSettingsUi();
  ui.showSheet('settings');
  cue('ui.tap');
}

// ---------------------------------------------------------------------------
// 事件 → 音频 / 粒子 / 飘字 / 播报
// ---------------------------------------------------------------------------

function processEvents(): void {
  if (!gameState) return;
  const events = drainHopEvents(gameState);
  for (const ev of events) {
    scene.onEvent(ev, reducedMotion);
    handleEvent(ev);
  }
}

function handleEvent(ev: HopEvent): void {
  if (!gameState) return;
  switch (ev.type) {
    case 'levelStart':
      ui.announce(t('live.ready'));
      break;
    case 'jump':
      cue(ev.double ? 'game.dash' : 'game.jump');
      if (ev.double) ui.popup(options.lang === 'en' ? 'DOUBLE!' : '二段跳!', 'info');
      haptic(ev.double ? 'light' : 'light');
      break;
    case 'land':
      cue('game.land');
      if (ev.impact > 12) haptic('light');
      break;
    case 'spring':
      cue('obj.spring');
      haptic('medium');
      ui.popup(options.lang === 'en' ? 'BOING!' : '弹飞!', 'gold');
      break;
    case 'star':
      cue('game.coin');
      ui.popup(`+${(ev.index + 1 === ev.total ? 100 : 50)} ★`, 'star');
      ui.announce(t('live.star', { n: ev.index + 1, total: ev.total }));
      if (ev.index + 1 === ev.total) {
        cue('ui.unlock');
        ui.popup(options.lang === 'en' ? 'ALL STARS!' : '全星收集!', 'gold');
      }
      break;
    case 'goal':
      cue('ui.win');
      break;
    case 'fall':
      cue('game.hurt');
      ui.popup(t('live.life', { n: ev.livesLeft }), 'life');
      haptic('heavy');
      ui.announce(t('live.life', { n: ev.livesLeft }));
      break;
    case 'respawn':
      cue('game.powerup');
      ui.popup(options.lang === 'en' ? 'TRY AGAIN!' : '再来!', 'info');
      break;
    case 'finish':
      // finishRun 由帧循环统一触发
      break;
    default:
      break;
  }
}

function syncDatasets(): void {
  if (!gameState) return;
  const st = gameState;
  const set = (key: string, val: string): void => {
    if (appEl.dataset[key] !== val) appEl.dataset[key] = val;
  };
  set('score', String(st.score));
  set('stars', `${st.collectedStars}/${st.totalStars}`);
  set('world', String(st.world));
  set('lives', String(st.lives));
  set('mode', st.mode);
  set('level', String(st.levelIndex));
  if (st.timeLimitMs > 0) set('time', String(Math.ceil(Math.max(0, st.timeLeftMs) / 1000)));
  else delete appEl.dataset.time;
}

function finishRun(reason: string): void {
  if (!gameState || phase === 'result') return;
  const st = gameState;
  const cleared = reason === 'clear';
  if (cleared && st.mode === 'level') storage.setJson(LAST_LEVEL_KEY, Math.min(PLATFORM_LEVEL_COUNT - 1, st.levelIndex + 1));
  let isNewBest = false;
  if (cleared || st.mode !== 'level') {
    const rec = recordResult(storage, st.mode, st.score, st.collectedStars, st.rating, st.elapsedMs, st.levelIndex, runDateKey);
    isNewBest = rec.isNewBest && st.score > 0;
  }
  const info: ResultInfo = {
    mode: st.mode,
    cleared,
    reason,
    score: st.score,
    rating: st.rating,
    stars: st.collectedStars,
    totalStars: st.totalStars,
    timeMs: st.elapsedMs,
    parMs: st.parMs,
    maxHeightM: st.maxHeightM,
    levelIndex: st.levelIndex,
    levelName: st.mode === 'level' ? levelName(st.levelIndex) : `${worldName(st.world)} · ${levelLabel(st)}`,
    isNewBest,
    canNext: cleared && st.mode === 'level' && st.levelIndex + 1 < PLATFORM_LEVEL_COUNT,
    dateKey: runDateKey,
  };
  lastResult = info;
  releaseWakeLock();
  setPhase('result');
  appEl.dataset.result = cleared ? 'clear' : reason;
  appEl.dataset.lastScore = String(st.score);
  appEl.dataset.score = String(st.score);
  ui.renderResult(info);
  ui.showSheet('result');
  if (cleared) {
    cue('ui.win');
    haptic('success');
    ui.announce(t('live.clear', { score: st.score }));
  } else {
    cue('ui.lose');
    haptic('error');
    ui.announce(t('live.fail', { reason: t(`result.${reason === 'timeout' ? 'timeout' : reason === 'lives' ? 'lives' : 'fail'}`) }));
  }
  if (isNewBest) {
    window.setTimeout(() => cue('game.combo'), 320);
    ui.toast(t('toast.newBest'));
  }
  try {
    audio?.director.unduck();
  } catch {
    /* ignore */
  }
  refreshMenu();
}

// ---------------------------------------------------------------------------
// 输入
// ---------------------------------------------------------------------------

function currentInput(): HopInput {
  if (!gameState) return { left: false, right: false, jump: false };
  if (autoInput) return hopAutoInput(gameState);
  const left = keysDown.has('ArrowLeft') || keysDown.has('KeyA') || touchState.left;
  const right = keysDown.has('ArrowRight') || keysDown.has('KeyD') || touchState.right;
  const jump = keysDown.has('Space') || keysDown.has('ArrowUp') || keysDown.has('KeyW') || touchState.jump;
  return { left, right, jump };
}

function refreshTouch(): void {
  const next: HopInput = { left: false, right: false, jump: false };
  for (const v of touchDown.values()) next[v] = true;
  touchState = next;
}

function onKeyDown(ev: KeyboardEvent): void {
  if (ev.repeat && !/^Arrow/.test(ev.key)) return;
  if (ui.sheetKind) {
    if (ev.key === 'Escape' && ui.sheetKind !== 'result') {
      ev.preventDefault();
      handleCloseSheet();
    }
    return;
  }
  if (ev.key === 'Escape' || ev.key === 'p' || ev.key === 'P') {
    if (phase === 'playing' || phase === 'paused') {
      ev.preventDefault();
      togglePause();
    }
    return;
  }
  if (phase !== 'playing') return;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space', 'KeyA', 'KeyD', 'KeyW'].includes(ev.code)) {
    ev.preventDefault();
    keysDown.add(ev.code);
  }
}

function onKeyUp(ev: KeyboardEvent): void {
  keysDown.delete(ev.code);
}

function onTouchDown(ev: PointerEvent): void {
  const target = (ev.target as HTMLElement | null)?.closest?.('[data-touch]') as HTMLElement | null;
  if (!target) return;
  if (phase !== 'playing') return;
  ev.preventDefault();
  void audio?.unlockAndPreload();
  const dir = target.dataset.touch as 'left' | 'right' | 'jump';
  touchDown.set(ev.pointerId, dir);
  refreshTouch();
  try {
    target.setPointerCapture?.(ev.pointerId);
  } catch {
    /* ignore */
  }
}

function onTouchUp(ev: PointerEvent): void {
  if (!touchDown.has(ev.pointerId)) return;
  touchDown.delete(ev.pointerId);
  refreshTouch();
}

function onVisibilityChange(active?: boolean): void {
  if (destroyed) return;
  const hidden = active === undefined ? document.visibilityState === 'hidden' : !active;
  try {
    audio?.director.handleVisibility(hidden);
  } catch {
    /* ignore */
  }
  if (hidden && phase === 'playing') pause();
  if (!hidden) appFeel?.refresh();
}

function onFirstGesture(): void {
  if (!audio) return;
  void audio.unlockAndPreload().then((ok) => {
    if (ok && unlockBound) {
      unlockBound = false;
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
      if (phase === 'menu') startMusic(0);
    }
  });
}

function syncFullscreen(on: boolean): void {
  if (on) appEl.dataset.fullscreen = '1';
  else delete appEl.dataset.fullscreen;
  syncSettingsUi();
  queueResize();
}

function toggleFullscreen(): void {
  void audio?.unlockAndPreload();
  if (!platform.fullscreen.isSupported) {
    ui.toast(t('toast.fullscreenFail'));
    cue('ui.error');
    return;
  }
  void platform.toggleFullscreen(appEl).then((ok) => {
    const on = platform.fullscreen.isFullscreen;
    syncFullscreen(on);
    if (ok && on) acquireWakeLock();
  });
}

// ---------------------------------------------------------------------------
// UI 动作
// ---------------------------------------------------------------------------

const uiActions = {
  onAction(action: string, data: Record<string, string>, value?: string): void {
    if (action === 'start') {
      const m = (data.mode === 'endless' || data.mode === 'daily' ? data.mode : 'level') as HopMode;
      cue('ui.confirm');
      beginRun(m, { level: Number(data.level ?? 0) || 0 });
    } else if (action === 'pause') {
      pause();
    } else if (action === 'resume') {
      cue('ui.tap');
      resume();
    } else if (action === 'restart') {
      cue('ui.confirm');
      beginRun(mode, { level: levelIndex });
    } else if (action === 'next') {
      cue('ui.confirm');
      if (lastResult?.canNext) beginRun('level', { level: levelIndex + 1 });
    } else if (action === 'menu') {
      cue('ui.cancel');
      enterMenu();
    } else if (action === 'close-sheet') {
      handleCloseSheet();
    } else if (action === 'sheet') {
      const k = data.kind;
      if (k === 'settings') openSheetSettings();
      else if (k === 'howto') {
        sheetReturn = phase === 'paused' ? 'pause' : 'menu';
        cue('ui.tap');
        ui.showSheet('howto');
      }
    } else if (action === 'set-quality') {
      const q = data.value as QualitySetting;
      if (['auto', 'ultra', 'high', 'smooth'].includes(q)) applyOptionsPatch({ quality: q }, true);
    } else if (action === 'toggle-lang') {
      applyOptionsPatch({ lang: options.lang === 'zh' ? 'en' : 'zh' }, true);
    } else if (action === 'toggle-haptics') {
      applyOptionsPatch({ haptics: !options.haptics }, true);
    } else if (action === 'toggle-mute') {
      audio.director.setMuted(!audio.director.muted);
      syncSettingsUi();
      cue('ui.toggle');
    } else if (action === 'toggle-fullscreen') {
      toggleFullscreen();
    } else if (action === 'music-volume' && value !== undefined) {
      audio.director.setMusicVolume(clamp(Number(value) / 100, 0, 1));
      syncSettingsUi();
    } else if (action === 'sfx-volume' && value !== undefined) {
      audio.director.setSfxVolume(clamp(Number(value) / 100, 0, 1));
      syncSettingsUi();
    }
  },
};

// ---------------------------------------------------------------------------
// 主循环
// ---------------------------------------------------------------------------

function handleFrame(now: number): void {
  if (destroyed) return;
  rafId = requestAnimationFrame(handleFrame);
  const rawMs = lastFrameTime ? now - lastFrameTime : 16.7;
  lastFrameTime = now;
  const frameMs = Math.min(50, Math.max(0, rawMs));
  const dt = frameMs / 1000;
  fpsEstimate = fpsEstimate * 0.92 + (dt > 0 ? 1 / dt : 60) * 0.08;

  if (phase === 'menu') {
    if (attractState) {
      if (attractState.phase === 'playing') {
        stepHopPlatform(attractState, frameMs, hopAutoInput(attractState));
        drainHopEvents(attractState);
        if ((attractState.phase as string) === 'ended') attractSeed += 1;
      }
      if (attractState.phase === 'ended') {
        attractState = makeAttract(attractSeed);
        scene.reset(attractState.highestY + 0.8);
      }
      scene.sync(attractState, frameMs, { reducedMotion });
    }
  } else if (phase === 'countdown' && gameState) {
    countdownMs -= frameMs;
    const beat = Math.max(0, Math.ceil(countdownMs / COUNTDOWN_BEAT_MS));
    if (beat !== countdownShown) {
      countdownShown = beat;
      ui.showCountdown(Math.max(1, beat));
      cue('ui.countdown');
      haptic('light');
    }
    scene.sync(gameState, 0, { reducedMotion });
    ui.updateHud(gameState, levelLabel(gameState));
    if (countdownMs <= 0) startPlayingNow();
  } else if (phase === 'playing' && gameState) {
    if (goHideAt && now >= goHideAt) {
      goHideAt = 0;
      ui.showCountdown(null);
    }
    stepHopPlatform(gameState, frameMs, currentInput());
    processEvents();
    if (gameState.world !== lastWorld) {
      lastWorld = gameState.world;
      scene.onEvent({ type: 'levelStart', mode: gameState.mode, levelIndex: gameState.levelIndex, world: gameState.world }, reducedMotion);
      startMusic(lastWorld);
      cue('obj.door-open');
      ui.toast(t('toast.worldShift', { name: worldName(lastWorld) }));
      ui.popup(worldName(lastWorld), 'gold');
      ui.announce(t('live.world', { name: worldName(lastWorld) }));
    }
    if (gameState.lives !== lastLives && gameState.lives > 0) lastLives = gameState.lives;
    scene.sync(gameState, frameMs, { reducedMotion });
    ui.updateHud(gameState, levelLabel(gameState));
    syncDatasets();
    if ((gameState.phase as string) === 'ended') {
      const reason = gameState.endReason ?? forceReason;
      finishRun(reason);
    }
  } else if (phase === 'paused' && gameState) {
    scene.sync(gameState, 0, { reducedMotion });
    ui.updateHud(gameState, levelLabel(gameState));
  } else if (phase === 'result' && gameState) {
    scene.sync(gameState, frameMs, { reducedMotion });
    ui.updateHud(gameState, levelLabel(gameState));
  }

  stage.render(frameMs);
  if (!GOVERNOR_DISABLED) stage.reportFrameMs(frameMs);
  const qk = stage.qualityPreset.key;
  if (qk !== lastQualityKey) {
    const prev = lastQualityKey;
    lastQualityKey = qk;
    scene.onQualityChanged();
    syncQualityDataset();
    updateViewReport();
    if (prev) ui?.toast(t('toast.quality', { label: qualityLabel(qk) }));
    syncSettingsUi();
  }
}

// ---------------------------------------------------------------------------
// 调试 / 验收 API（window.__hopPlatform）
// ---------------------------------------------------------------------------

const debug = {
  version: VERSION,
  ready: false,
  errors,
  start(m: HopMode, opts: { level?: number; skipCountdown?: boolean; seed?: number; dateKey?: string; startTheme?: number | string } = {}): boolean {
    beginRun(m, { level: opts.level ?? levelIndex, skipCountdown: opts.skipCountdown, seed: opts.seed, dateKey: opts.dateKey });
    return true;
  },
  setLevel(index: number, skipCountdown = true): boolean {
    beginRun('level', { level: index, skipCountdown });
    return true;
  },
  getState(): HopState | null {
    return gameState ? (JSON.parse(JSON.stringify(gameState)) as HopState) : null;
  },
  pause(): void {
    pause();
  },
  resume(): void {
    resume();
  },
  togglePause(): void {
    togglePause();
  },
  restart(): void {
    beginRun(mode, { level: levelIndex });
  },
  retry(): void {
    beginRun(mode, { level: levelIndex });
  },
  toMenu(): void {
    enterMenu();
  },
  forceFinish(reason: 'time' | 'lives' = 'time'): ResultInfo | null {
    if (gameState && (phase === 'playing' || phase === 'paused') && gameState.phase === 'playing') {
      forceReason = reason;
      if (reason === 'lives') gameState.lives = 0;
      gameState.phase = 'ended';
      gameState.endReason = reason === 'lives' ? 'lives' : 'timeout';
      if (ui.sheetKind) ui.showSheet(null);
      finishRun(reason === 'lives' ? 'lives' : 'timeout');
    }
    return lastResult;
  },
  skipCountdown(): void {
    if (phase === 'countdown') startPlayingNow(true);
  },
  autoInput(on = true): boolean {
    autoInput = !!on;
    return autoInput;
  },
  setAutoInput(on = true): boolean {
    autoInput = !!on;
    return autoInput;
  },
  openSheet(kind: Exclude<SheetKind, null>): void {
    if (kind === 'settings') openSheetSettings();
    else if (kind === 'howto') {
      sheetReturn = phase === 'paused' ? 'pause' : 'menu';
      ui.showSheet('howto');
    } else if (kind === 'pause') pause();
    else if (kind === 'result' && lastResult) ui.showSheet('result');
  },
  closeSheet(): void {
    handleCloseSheet();
  },
  stageStats(): ReturnType<Stage3D['getStats']> {
    return stage.getStats();
  },
  frame(): { fps: number; phase: AppPhase; view: { width: number; height: number }; vfit: string; vframe: string; dpr: number } {
    return { fps: fpsEstimate, phase, view: { width: viewW, height: viewH }, vfit: appEl.dataset.vfit ?? '', vframe: appEl.dataset.vframe ?? '', dpr: stage.getStats().dpr };
  },
  setQuality(q: QualitySetting): string {
    applyOptionsPatch({ quality: q });
    return lastQualityKey;
  },
  renderInfo(): { quality: string; stats: ReturnType<Stage3D['getStats']>; scene: ReturnType<HopScene['info']>; frame: ReturnType<HopScene['frameReport']> } {
    return { quality: stage.qualityPreset.key, stats: stage.getStats(), scene: scene.info(), frame: scene.frameReport() };
  },
  hapticLog(): number[][] {
    return hapticLog.map((p) => [...p]);
  },
  sceneGeo(): ReturnType<HopScene['info']> {
    return scene.info();
  },
  projectPlayer(): { x: number; y: number; visible: boolean } {
    const st = gameState ?? attractState;
    if (!st) return { x: 0, y: 0, visible: false };
    return scene.projectWorld(st.player.x, st.player.y + 0.5, 0.45);
  },
  projectWorld(x: number, y: number): { x: number; y: number; visible: boolean } {
    return scene.projectWorld(x, y, 0);
  },
  setHaptics(on: boolean): boolean {
    applyOptionsPatch({ haptics: !!on });
    return options.haptics;
  },
  setOptions(patch: Partial<GameOptions>): GameOptions {
    applyOptionsPatch(patch);
    return { ...options };
  },
  options(): GameOptions {
    return { ...options };
  },
  isReducedMotion(): boolean {
    return reducedMotion;
  },
  bests(): ReturnType<typeof loadBests> {
    return loadBests(storage);
  },
  audioState(): ReturnType<AppAudio['director']['describe']> {
    return audio.director.describe();
  },
  lastResult(): ResultInfo | null {
    return lastResult;
  },
  attract(): { phase: string; levelIndex: number; world: number; score: number; elapsedMs: number; playerY: number } | null {
    return attractState ? { phase: attractState.phase, levelIndex: attractState.levelIndex, world: attractState.world, score: attractState.score, elapsedMs: attractState.elapsedMs, playerY: attractState.player.y } : null;
  },
  popupCount(): number {
    return ui.popupCount;
  },
  fullscreen(): boolean {
    return platform.fullscreen.isFullscreen;
  },
  contextLost(): boolean {
    return stage.isContextLost;
  },
  enterFullscreen(): boolean {
    toggleFullscreen();
    return platform.fullscreen.isFullscreen;
  },
  mode(): HopMode {
    return mode;
  },
  level(): number {
    return levelIndex;
  },
  whitelabel(): { active: boolean; source: string; template: string | null; brand: string | null; sw: boolean } {
    return { active: wl.config !== null, source: wl.source, template: wl.config?.template ?? null, brand: wl.config?.brand.name ?? null, sw: wl.pwaAllowed() };
  },
};

declare global {
  interface Window {
    __hopPlatform?: typeof debug;
  }
}

// ---------------------------------------------------------------------------
// PWA / 启动
// ---------------------------------------------------------------------------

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
  const noSw = CAPTURE || location.search.includes('nosw=1') || location.search.includes('probe=1') || location.port === '5173';
  if (noSw) return;
  try {
    const reg = await platform.registerServiceWorker('./sw.js', './');
    appEl.dataset.sw = reg.registered ? '1' : reg.reason ?? '0';
    if (reg.registered && reg.registration) appFeel?.watchServiceWorker(reg.registration);
  } catch {
    appEl.dataset.sw = '0';
  }
}

async function boot(): Promise<void> {
  setBootProgress(0.03, t('boot.wake'));
  platform = createPlatform();
  platform.attachToApp(appEl);
  storage = platform.storage;
  if (typeof window.matchMedia === 'function') {
    try {
      const mdq = window.matchMedia('(display-mode: standalone)');
      mdq.addEventListener?.('change', () => {
        appEl.dataset.standalone = platform.isStandalone ? '1' : '0';
      });
    } catch {
      /* ignore */
    }
  }
  options = mergeWhitelabelOptions(loadOptions(storage), wl.config);
  appFeel = createAppFeel({ appEl, platform, storage, pwaAllowed: () => wl.pwaAllowed(), lang: () => options.lang });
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

  ui = new AppUI(document.getElementById('ui') as HTMLElement, uiActions, hopText, () => (wl.config ? `${wl.config.brand.name} · ${wl.config.brand.subtitle}` : null));
  ui.applyTexts(options.lang);
  document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';
  setBootProgress(0.06, t('boot.wake'));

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
        if (phase === 'playing') pause();
        ui.toast(t('toast.contextLost'));
      },
      onContextRestored: () => {
        ui.toast(t('toast.contextRestored'));
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, t('error.webgl'));
    errors.push(`webgl: ${msg}`);
    return;
  }
  lastQualityKey = stage.qualityPreset.key;
  syncQualityDataset();
  setBootProgress(0.1, t('boot.loading'));

  const loader = new AssetLoader3D({ renderer: stage.renderer });
  let loaded: Map<string, LoadedAsset>;
  try {
    const tasks = MODEL_IDS.map((id) => ({ id, url: modelUrl(id), type: 'glb' as const }));
    loaded = await loader.preload(tasks, (p) => {
      setBootProgress(0.1 + p.ratio * 0.84, `${t('boot.assets')} ${p.loaded}/${p.total}`);
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, t('error.boot', { msg }));
    errors.push(`assets: ${msg}`);
    return;
  } finally {
    loader.dispose();
  }

  const assets: HopAssets = {
    player: lookupAsset(loaded, 'player'),
    platforms: [lookupAsset(loaded, 'platform-garden'), lookupAsset(loaded, 'platform-cloud'), lookupAsset(loaded, 'platform-night')],
    spring: lookupAsset(loaded, 'spring'),
    star: lookupAsset(loaded, 'star'),
    goal: lookupAsset(loaded, 'goal'),
    envs: [lookupAsset(loaded, 'env-garden'), lookupAsset(loaded, 'env-cloud'), lookupAsset(loaded, 'env-night')],
  };

  scene = new HopScene(stage, assets);
  await scene.initBackdrop();
  resizeNow();
  scene.onQualityChanged();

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
  const uiRoot = document.getElementById('ui') as HTMLElement;
  uiRoot.addEventListener('pointerdown', onTouchDown, { passive: false });
  window.addEventListener('pointerup', onTouchUp);
  window.addEventListener('pointercancel', onTouchUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => {
    keysDown.clear();
    touchDown.clear();
    refreshTouch();
  });

  platform.fullscreen.subscribe((on) => {
    syncFullscreen(on);
    if (on) acquireWakeLock();
  });

  platform.interceptBack(() => {
    if (ui.sheetKind) {
      handleCloseSheet();
      return false;
    }
    if (phase === 'paused') {
      resume();
      return false;
    }
    if (phase === 'countdown') return false;
    if (phase === 'playing') {
      pause();
      return false;
    }
    if (phase === 'result') {
      enterMenu();
      return false;
    }
    return phase === 'menu';
  });

  window.addEventListener('pointerdown', onFirstGesture, true);
  window.addEventListener('keydown', onFirstGesture, true);
  unlockBound = true;

  void configurePwa();

  setBootProgress(1, t('boot.ready'));
  debug.ready = true;
  window.__hopPlatform = debug;
  appEl.dataset.ready = '1';
  appEl.dataset.version = VERSION;
  setPhase('boot');
  enterMenu();

  // PWA 快捷方式：?start=level / endless / daily
  const shortcut = new URLSearchParams(location.search).get('start');
  if (shortcut === 'level' || shortcut === 'endless' || shortcut === 'daily') beginRun(shortcut, { level: 0 });

  platform.hideSplash();
  if (bootEl) {
    window.setTimeout(() => {
      bootEl.classList.add('is-done');
      window.setTimeout(() => bootEl.remove(), 600);
    }, 80);
  }

  if (!loopStarted) {
    loopStarted = true;
    lastFrameTime = 0;
    rafId = requestAnimationFrame(handleFrame);
  }
}

boot().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  errors.push(`boot: ${msg}`);
  setBootProgress(1, translate(options?.lang ?? 'zh', 'error.boot', { msg }));
});

export function shutdown(): void {
  if (destroyed) return;
  destroyed = true;
  cancelAnimationFrame(rafId);
  if (scene) scene.dispose();
  if (ui) ui.rootEl.replaceChildren();
  stage?.dispose();
  appFeel?.dispose();
  appFeel = null;
  audio?.director.dispose();
  platform?.dispose();
  wl.dispose();
}

declare global {
  interface Window {
    __GAME_DESTROY__?: () => void;
  }
}
window.__GAME_DESTROY__ = shutdown;
void emptyState;