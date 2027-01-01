// 台球清台（pool3d · Pool Clear 3D）旗舰 13 主入口：
// 启动加载（8 个原创 Blender GLB + 43 张贴图 + 3 首 BGM + 15 音效）→ 主菜单（三主题球房实时预览 + 清台 / 限时 / 每日）
// → 游玩（拖动台面瞄准、力度条蓄力、虚线辅助 / 幽灵球 / 目标环、提示与托管、暂停 / 设置 / 结算）
// 玩法与物理全部在 @games3d/kernel-pool3d；3D 只经 scene.ts；UI 只经 ui.ts。

import './style.css';
import { STUDIO_SELECTED_BGM_URL, setStudioSelectedBgmUrl } from './options.js';
import { AssetLoader3D, createStage3D, type LoadedGlb, type Stage3D } from '@games3d/render';
import { createAppFeel, createPlatform, type AppFeel, type WebPlatform } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  BALL_R,
  POOL_MODES,
  POOL_THEMES,
  aimPreview,
  createPoolState,
  cueBall,
  dailySeed,
  drainPoolEvents,
  finishPool,
  localDateKey,
  poolSummary,
  shootPool,
  startPool,
  stepPool,
  suggestShot,
  type PoolEvent,
  type PoolMode,
  type PoolResult,
  type PoolState,
  type ThemeId,
} from '@games3d/kernel-pool3d';
import { createAppAudio, type AppAudio } from './audio.js';
import { translate } from './i18n.js';
import {
  DEFAULT_OPTIONS,
  MODEL_IDS,
  MODE_IDS,
  THEME_IDS,
  bgmForTheme,
  emptyProgress,
  loadOptions,
  loadProgress,
  mergeWhitelabelOptions,
  modelUrl,
  recordRun,
  saveOptions,
  saveProgress,
  type GameOptions,
  type GuideSetting,
  type Lang,
  type ProgressRecord,
  type QualitySetting,
  type RunRecordInput,
} from './options.js';
import { PoolScene } from './scene.js';
import { AppUI, type HudVM, type MenuVM, type PauseVM, type ResultVM } from './ui.js';

const VERSION = '1.1.0';
const wl = createWhitelabelRuntime('pool3d');
const selectedBgmUrl = wl.config?.assets?.bgm ? STUDIO_SELECTED_BGM_URL : undefined;
setStudioSelectedBgmUrl(selectedBgmUrl);
const GOVERNOR_DISABLED = new URLSearchParams(location.search).get('governor') === '0';
const CAPTURE = location.search.includes('capture=1');

type AppPhase = 'boot' | 'menu' | 'playing' | 'paused' | 'result';

const appEl = document.getElementById('app') as HTMLElement;
const canvasEl = document.getElementById('gl') as HTMLCanvasElement;
const stageLayerEl = document.getElementById('stage') as HTMLElement;
const uiRootEl = document.getElementById('ui') as HTMLElement;
const bootEl = document.getElementById('boot') as HTMLElement | null;
const bootBarEl = document.getElementById('boot-bar');
const bootStatusEl = document.getElementById('boot-status');

let destroyed = false;
let phase: AppPhase = 'boot';
let platform: WebPlatform;
let storage: WebPlatform['storage'];
let appFeel: AppFeel | null = null;
let ui: AppUI;
let audio: AppAudio;
let haptics: Haptics;
let stage: Stage3D;
let scene: PoolScene;
let options: GameOptions = { ...DEFAULT_OPTIONS };
let progress: ProgressRecord = emptyProgress();
let reducedMotion = false;
let lastQualityKey = '';

let gameState: PoolState = createPoolState();
let menuTheme: ThemeId = 'classic';
let lastRunOpts: { mode: PoolMode; theme?: ThemeId; dateKey?: string } = { mode: 'clear' };
let aimAngle = 0;
let power = 0.62;
let autoMode = false;
let autoTimer = 0;
let autoFirst = true;
let timeLeftSec = 0;
let timerTotalSec = 0;
let lastTickSec = -1;

let lastResult: PoolResult | null = null;
let newBestFlag = false;
let resultRecorded = false;
let pendingResultTimer = 0;
let settingsFrom: 'menu' | 'pause' | 'none' = 'none';

let viewW = 390;
let viewH = 844;
let resizeQueued = false;
let lastFrameTime = 0;
let rafId = 0;
let loopStarted = false;

let dragPointer: { id: number; active: boolean } | null = null;
let lastBallCueAt = 0;
let lastCushionCueAt = 0;
let lastBallHapticAt = 0;

const hapticLog: number[][] = [];
const errors: string[] = [];

// ---------------------------------------------------------------------------
// 工具
// ---------------------------------------------------------------------------

function t(key: string, params?: Record<string, string | number>): string {
  const brand = wl.brandText(key);
  if (brand !== null) return brand;
  return translate(options?.lang ?? 'zh', key, params);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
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
  if (bootBarEl) bootBarEl.style.width = `${Math.round(clamp(ratio, 0, 1) * 100)}%`;
  if (bootStatusEl && text) bootStatusEl.textContent = text;
}

// ---------------------------------------------------------------------------
// 视口 / 质量 / 数据集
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
  const base = { top: px('--safe-top'), right: px('--safe-right'), bottom: px('--safe-bottom'), left: px('--safe-left') };
  const landscape = viewW > viewH;
  if (phase === 'menu') {
    if (landscape) {
      const top = base.top + Math.min(132, Math.round(viewH * 0.33));
      return { top, right: base.right + Math.min(392, Math.round(viewW * 0.355)), bottom: base.bottom + 8, left: base.left + 14 };
    }
    const top = base.top + Math.min(150, Math.round(viewH * 0.178));
    const bottom = base.bottom + Math.min(302, Math.round(viewH * 0.36));
    return { top, right: base.right + 6, bottom, left: base.left + 6 };
  }
  if (landscape) {
    return { top: base.top + 62, right: base.right + 10, bottom: base.bottom + 106, left: base.left + 10 };
  }
  return { top: base.top + 116, right: base.right + 8, bottom: base.bottom + 204, left: base.left + 8 };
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
    /* ignore */
  }
}

function resizeNow(): void {
  resizeQueued = false;
  viewW = Math.max(1, appEl.clientWidth || window.innerWidth);
  viewH = Math.max(1, appEl.clientHeight || window.innerHeight);
  if (stage) stage.resize(viewW, viewH, readSafeArea());
  if (scene) scene.setViewport(viewW, viewH, phase === 'menu' || phase === 'boot');
  updateViewReport();
}

function setPhase(p: AppPhase): void {
  if (destroyed) return;
  const prev = phase;
  phase = p;
  appEl.dataset.phase = p;
  if (p === 'playing') appEl.dataset.playing = '1';
  else delete appEl.dataset.playing;
  if (p !== 'result') delete appEl.dataset.result;
  if (p === 'paused') appEl.dataset.paused = '1';
  else delete appEl.dataset.paused;
  dragPointer = null;
  if (prev !== p && (prev === 'menu' || p === 'menu' || prev === 'boot' || p === 'boot')) queueResize();
}

function syncDatasets(): void {
  const st = gameState;
  const set = (key: string, val: string): void => {
    if (appEl.dataset[key] !== val) appEl.dataset[key] = val;
  };
  const inMenu = phase === 'menu' || phase === 'boot';
  set('mode', inMenu ? 'menu' : st.mode);
  set('theme', inMenu ? menuTheme : st.theme);
  set('score', String(st.score));
  set('shots', String(st.shotsLeft));
  set('shotCount', String(st.shotCount));
  set('balls', String(st.pocketedCount));
  set('streak', String(st.streak));
  // data-phase 只由 setPhase 写入；若每帧回写会覆盖外部（如 AppFeel 更新条门控探针）对阶段属性的同步
  set('aiming', phase === 'playing' && st.phase === 'aiming' ? '1' : '0');
  set('auto', autoMode ? '1' : '0');
  set('power', String(Math.round(power * 100)));
  if (timerTotalSec > 0) set('timeLeft', String(Math.max(0, Math.ceil(timeLeftSec))));
  else delete appEl.dataset.timeLeft;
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

function duckMusic(amount: number): void {
  try {
    audio.director.duck(amount);
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------
// 主菜单
// ---------------------------------------------------------------------------

function buildMenuVM(): MenuVM {
  return {
    lang: options.lang,
    theme: menuTheme,
    progress,
    options,
    dateKey: localDateKey(new Date()),
    isFullscreen: platform.fullscreen.isFullscreen,
  };
}

function refreshMenu(): void {
  ui.renderMenu(buildMenuVM());
  const brand = wl.config?.brand;
  if (brand) {
    const titleEl = uiRootEl.querySelector('.pool-title');
    const subEl = uiRootEl.querySelector('.pool-sub');
    if (titleEl && brand.name) titleEl.textContent = brand.name;
    if (subEl && brand.subtitle) subEl.textContent = brand.subtitle;
  }
}

function enterMenu(): void {
  if (pendingResultTimer) {
    clearTimeout(pendingResultTimer);
    pendingResultTimer = 0;
  }
  autoMode = false;
  autoTimer = 0;
  lastResult = null;
  resultRecorded = false;
  ui.closeModal();
  gameState = startPool('clear', { theme: menuTheme });
  timeLeftSec = 0;
  timerTotalSec = 0;
  setPhase('menu');
  ui.showHud(false);
  ui.resetHudCache();
  refreshMenu();
  appEl.dataset.theme = menuTheme;
  startMusic(menuTheme);
  duckMusic(0);
  resizeNow();
  syncDatasets();
  updateViewReport();
}

function chooseMenuTheme(next: ThemeId): void {
  if (!THEME_IDS.includes(next)) return;
  menuTheme = next;
  scene.setTheme(next);
  gameState = startPool('clear', { theme: menuTheme });
  refreshMenu();
  appEl.dataset.theme = next;
  startMusic(next);
  updateViewReport();
  cue('ui.tap');
  haptic('selection');
}

// ---------------------------------------------------------------------------
// 开局 / 暂停 / 结算
// ---------------------------------------------------------------------------

function buildHudVM(): HudVM {
  const st = gameState;
  return {
    lang: options.lang,
    mode: st.mode,
    theme: st.theme,
    shotsLeft: st.shotsLeft,
    shotCount: st.shotCount,
    maxShots: st.maxShots,
    score: st.score,
    streak: st.streak,
    pocketedCount: st.pocketedCount,
    totalBalls: 15,
    timeLeftSec,
    timerTotalSec,
    power,
    aiming: phase === 'playing' && st.phase === 'aiming',
    autoMode,
    guideMode: options.guide,
  };
}

function buildPauseVM(): PauseVM {
  return { lang: options.lang, mode: gameState.mode, theme: gameState.theme, score: gameState.score, pocketedCount: gameState.pocketedCount };
}

function startRun(opts: { mode: PoolMode; theme?: ThemeId; dateKey?: string; seed?: number }): void {
  if (pendingResultTimer) {
    clearTimeout(pendingResultTimer);
    pendingResultTimer = 0;
  }
  if (!MODE_IDS.includes(opts.mode)) return;
  ui.closeModal();
  ui.resetHudCache();
  autoMode = false;
  autoTimer = 0;
  autoFirst = true;
  lastResult = null;
  newBestFlag = false;
  resultRecorded = false;
  lastTickSec = -1;
  dragPointer = null;
  const theme = opts.theme && THEME_IDS.includes(opts.theme) ? opts.theme : menuTheme;
  const dateKey = opts.dateKey ?? localDateKey(new Date());
  lastRunOpts = { mode: opts.mode, theme, dateKey: opts.mode === 'daily' ? dateKey : undefined };
  const st = startPool(opts.mode, {
    theme,
    dateKey: opts.mode === 'daily' ? dateKey : undefined,
    seed: opts.mode === 'daily' ? (opts.seed ?? undefined) : opts.seed,
    shotLimit: options.shotLimit,
  });
  gameState = st;
  menuTheme = theme;
  aimAngle = 0;
  power = opts.mode === 'clear' && options.fastBreak ? 0.9 : 0.62;
  timerTotalSec = opts.mode === 'timed' ? options.timedSeconds : 0;
  timeLeftSec = timerTotalSec;
  scene.setTheme(theme);
  setPhase('playing');
  ui.hideMenu();
  ui.showHud(true);
  ui.resetHudCache();
  appEl.dataset.theme = theme;
  resizeNow();
  startMusic(theme);
  duckMusic(0);
  cue('ui.confirm');
  haptic('light');
  syncDatasets();
}

function pauseGame(): void {
  if (phase !== 'playing') return;
  dragPointer = null;
  setPhase('paused');
  ui.renderPause(buildPauseVM());
  duckMusic(0.45);
  haptic('light');
  cue('ui.tap');
}

function resumeGame(): void {
  if (phase !== 'paused') return;
  ui.closeModal();
  setPhase('playing');
  lastFrameTime = performance.now();
  duckMusic(0);
  cue('ui.tap');
}

function restartRun(): void {
  startRun({ mode: lastRunOpts.mode, theme: lastRunOpts.theme, dateKey: lastRunOpts.mode === 'daily' ? localDateKey(new Date()) : undefined });
}

function scheduleResult(delayMs: number): void {
  const res = gameState.result;
  if (!res || resultRecorded) return;
  if (pendingResultTimer) return;
  pendingResultTimer = window.setTimeout(() => {
    pendingResultTimer = 0;
    showResultNow();
  }, delayMs);
}

function buildResultVM(res: PoolResult): ResultVM {
  return {
    lang: options.lang,
    mode: gameState.mode,
    theme: gameState.theme,
    won: res.won,
    stars: res.stars,
    score: res.score,
    ballsPocketed: res.ballsPocketed,
    shotsUsed: res.shotsUsed,
    maxShots: res.maxShots,
    bestStreak: gameState.bestStreak,
    newBest: newBestFlag,
    dateKey: gameState.dateKey || localDateKey(new Date()),
    timedSeconds: timerTotalSec || options.timedSeconds,
  };
}

function showResultNow(): void {
  const res = gameState.result;
  if (!res) return;
  if (pendingResultTimer) {
    clearTimeout(pendingResultTimer);
    pendingResultTimer = 0;
  }
  lastResult = res;
  autoMode = false;
  dragPointer = null;
  if (!resultRecorded) {
    resultRecorded = true;
    const rec: RunRecordInput = {
      mode: gameState.mode,
      theme: gameState.theme,
      dateKey: gameState.dateKey || localDateKey(new Date()),
      won: res.won,
      stars: res.stars,
      score: res.score,
      ballsPocketed: res.ballsPocketed,
    };
    try {
      const r = recordRun(progress, rec);
      newBestFlag = r.newBest;
      saveProgress(storage, progress);
    } catch {
      newBestFlag = false;
    }
    if (newBestFlag) haptic('success');
  }
  setPhase('result');
  appEl.dataset.result = res.won ? 'win' : 'lose';
  ui.renderResult(buildResultVM(res));
  duckMusic(0.4);
  syncDatasets();
}

function forceResultNow(): PoolResult | null {
  if (phase !== 'playing' && phase !== 'paused') return lastResult;
  autoMode = false;
  const res = finishPool(gameState, gameState.pocketedCount >= 15 ? 'cleared' : 'quit');
  processEvents(drainPoolEvents(gameState));
  if (pendingResultTimer) {
    clearTimeout(pendingResultTimer);
    pendingResultTimer = 0;
  }
  showResultNow();
  return res;
}

// ---------------------------------------------------------------------------
// 击球 / 事件处理
// ---------------------------------------------------------------------------

function doShoot(): boolean {
  if (phase !== 'playing' || gameState.phase !== 'aiming') return false;
  const ok = shootPool(gameState, aimAngle, power);
  if (!ok) return false;
  autoTimer = 0;
  autoFirst = false;
  processEvents(drainPoolEvents(gameState));
  return true;
}

function fxOnly(ev: PoolEvent): void {
  scene.handleEventFx(ev);
}

function processEvents(evs: PoolEvent[]): void {
  for (const ev of evs) {
    fxOnly(ev);
    switch (ev.type) {
      case 'shoot': {
        cue(gameState.shotCount <= 1 ? 'break' : 'cue');
        haptic(ev.power > 0.85 ? 'medium' : 'light');
        break;
      }
      case 'ball-hit': {
        const now = performance.now();
        if (ev.speed > 0.35 && now - lastBallCueAt > 45) {
          lastBallCueAt = now;
          cue('ball');
        }
        if (ev.speed > 1.4 && now - lastBallHapticAt > 90) {
          lastBallHapticAt = now;
          haptic('light');
        }
        break;
      }
      case 'cushion': {
        const now = performance.now();
        if (ev.speed > 0.35 && now - lastCushionCueAt > 70) {
          lastCushionCueAt = now;
          cue('cushion');
        }
        break;
      }
      case 'pocket': {
        if (ev.id === 0) break;
        cue('pocket');
        haptic('light');
        ui.toast(t('toast.pocketed', { id: ev.id, pts: ev.points }), 'good', 1200);
        break;
      }
      case 'scratch': {
        cue('scratch');
        haptic('error');
        ui.toast(t('toast.scratch'), 'warn', 1500);
        break;
      }
      case 'turn-end': {
        if (ev.pockets >= 2) {
          cue('combo');
          haptic('medium');
          ui.toast(t('toast.combo', { n: ev.pockets }), 'good', 1400);
        }
        if (phase === 'playing' && gameState.phase === 'aiming') {
          autoTimer = 0;
          autoFirst = false;
        }
        break;
      }
      case 'win': {
        cue('win');
        haptic('success');
        ui.toast(t('toast.cleared'), 'good', 1600);
        scheduleResult(1000);
        break;
      }
      case 'time': {
        cue('win');
        haptic('success');
        ui.toast(t('toast.timeUp'), 'info', 1400);
        scheduleResult(900);
        break;
      }
      case 'lose': {
        cue('lose');
        haptic('warning');
        ui.toast(ev.reason === 'shots' ? t('toast.shotsUp') : t('toast.timeUp'), 'warn', 1400);
        scheduleResult(950);
        break;
      }
      default:
        break;
    }
  }
}

// ---------------------------------------------------------------------------
// 输入：拖动台面瞄准
// ---------------------------------------------------------------------------

function aimFromClient(clientX: number, clientY: number): void {
  if (!scene) return;
  const rect = stageLayerEl.getBoundingClientRect();
  const hit = scene.raycastTable(clientX, clientY, rect);
  if (!hit) return;
  const cb = cueBall(gameState);
  if (!cb.active) return;
  const dx = hit.x - cb.x;
  const dz = hit.z - cb.z;
  if (Math.hypot(dx, dz) < 0.045) return;
  aimAngle = Math.atan2(dz, dx);
}

function onStagePointerDown(e: PointerEvent): void {
  if (phase !== 'playing' || gameState.phase !== 'aiming' || ui.isModalOpen()) return;
  e.preventDefault();
  if (autoMode) {
    autoMode = false;
    ui.toast(t('toast.autoOff'), 'info', 1100);
  }
  dragPointer = { id: e.pointerId, active: true };
  try {
    stageLayerEl.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
  aimFromClient(e.clientX, e.clientY);
  haptic('selection');
}

function onStagePointerMove(e: PointerEvent): void {
  if (!dragPointer || dragPointer.id !== e.pointerId || phase !== 'playing') return;
  if (gameState.phase !== 'aiming') return;
  aimFromClient(e.clientX, e.clientY);
}

function onStagePointerUp(e: PointerEvent): void {
  if (!dragPointer || dragPointer.id !== e.pointerId) return;
  dragPointer = null;
  try {
    stageLayerEl.releasePointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------
// 全屏 / PWA
// ---------------------------------------------------------------------------

function syncFullscreen(on: boolean): void {
  if (on) appEl.dataset.fullscreen = '1';
  else delete appEl.dataset.fullscreen;
  if (ui.isModalOpen() && ui.modalKind() === 'settings') refreshSettingsSheet();
  if (phase === 'menu') refreshMenu();
  queueResize();
}

function toggleFullscreen(): void {
  void audio.unlockAndPreload();
  if (!platform.fullscreen.isSupported) {
    ui.toast(t('toast.fullscreenUnsupported'), 'warn');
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
  const noSw = location.search.includes('nosw=1') || location.search.includes('probe=1') || location.port === '5178';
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
// 设置 / 弹层
// ---------------------------------------------------------------------------

function refreshSettingsSheet(): void {
  if (ui.modalKind() === 'settings') {
    ui.renderSettings({ lang: options.lang, options, from: settingsFrom === 'pause' ? 'pause' : 'menu' });
  }
}

function openSettings(from: 'menu' | 'pause'): void {
  settingsFrom = from;
  ui.renderSettings({ lang: options.lang, options, from });
}

function applyQuality(setting: QualitySetting): void {
  options.quality = setting;
  saveOptions(storage, options);
  try {
    stage.setQuality(setting);
  } catch {
    /* ignore */
  }
  lastQualityKey = stage.qualityPreset.key;
  syncQualityDataset();
  scene.onQualityChanged();
  updateViewReport();
}

function refreshLangUI(): void {
  document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';
  if (phase === 'menu') refreshMenu();
  if (ui.modalKind() === 'settings') refreshSettingsSheet();
  else if (ui.modalKind() === 'howto') ui.renderHowto(options.lang);
  else if (ui.modalKind() === 'credits') ui.renderCredits(options.lang);
  else if (ui.modalKind() === 'pause' && phase === 'paused') ui.renderPause(buildPauseVM());
  else if (ui.modalKind() === 'result' && lastResult) ui.renderResult(buildResultVM(lastResult));
  ui.resetHudCache();
}

function closeModalAction(): void {
  const kind = ui.modalKind();
  if (kind === 'result') return;
  ui.closeModal();
  settingsFrom = 'none';
  cue('ui.cancel');
  if (phase === 'paused') {
    ui.renderPause(buildPauseVM());
  }
}

// ---------------------------------------------------------------------------
// UI 动作
// ---------------------------------------------------------------------------

function toggleAuto(): void {
  if (phase !== 'playing') return;
  autoMode = !autoMode;
  autoTimer = 0;
  autoFirst = true;
  if (autoMode) {
    ui.toast(t('toast.autoOn'), 'info', 1400);
    dragPointer = null;
  } else {
    ui.toast(t('toast.autoOff'), 'info', 1100);
  }
  cue('ui.toggle');
  haptic('light');
}

function useHint(): void {
  if (phase !== 'playing' || gameState.phase !== 'aiming') return;
  const s = suggestShot(gameState);
  if (!s) {
    cue('ui.error');
    ui.toast(t('toast.noHint'), 'warn');
    return;
  }
  aimAngle = s.angle;
  power = clamp(s.power, 0.12, 1);
  cue('ui.confirm');
  haptic('light');
  ui.toast(t('toast.hintReady', { n: s.targetBallId }), 'good', 1400);
}

function handleAct(act: string, val?: string): void {
  void audio?.unlockAndPreload();
  switch (act) {
    case 'theme': {
      if (val) chooseMenuTheme(val as ThemeId);
      break;
    }
    case 'start': {
      if (val && (POOL_MODES as readonly string[]).includes(val)) {
        startRun({ mode: val as PoolMode, theme: menuTheme });
      }
      break;
    }
    case 'howto': {
      cue('ui.tap');
      ui.renderHowto(options.lang);
      break;
    }
    case 'settings': {
      cue('ui.tap');
      openSettings('menu');
      break;
    }
    case 'credits': {
      cue('ui.tap');
      ui.renderCredits(options.lang);
      break;
    }
    case 'fullscreen': {
      toggleFullscreen();
      break;
    }
    case 'modal-close': {
      closeModalAction();
      break;
    }
    case 'modal-back': {
      closeModalAction();
      break;
    }
    case 'pause': {
      if (phase === 'playing') pauseGame();
      break;
    }
    case 'resume': {
      resumeGame();
      break;
    }
    case 'restart': {
      cue('ui.confirm');
      restartRun();
      break;
    }
    case 'to-menu': {
      cue('ui.cancel');
      enterMenu();
      break;
    }
    case 'open-settings': {
      cue('ui.tap');
      const from: 'menu' | 'pause' = phase === 'paused' ? 'pause' : 'menu';
      openSettings(from);
      break;
    }
    case 'power': {
      const n = Number(val);
      if (Number.isFinite(n)) power = clamp(n / 100, 0.08, 1);
      break;
    }
    case 'shoot': {
      if (autoMode) {
        autoMode = false;
      }
      doShoot();
      break;
    }
    case 'hint': {
      useHint();
      break;
    }
    case 'auto': {
      toggleAuto();
      break;
    }
    case 'quality': {
      if (!val) break;
      applyQuality(val as QualitySetting);
      cue('ui.toggle');
      haptic('light');
      refreshSettingsSheet();
      break;
    }
    case 'lang': {
      if (val !== 'zh' && val !== 'en') break;
      options.lang = val as Lang;
      saveOptions(storage, options);
      cue('ui.toggle');
      refreshLangUI();
      break;
    }
    case 'guide': {
      if (val !== 'full' && val !== 'short' && val !== 'off') break;
      options.guide = val as GuideSetting;
      saveOptions(storage, options);
      cue('ui.toggle');
      refreshSettingsSheet();
      break;
    }
    case 'haptics': {
      options.haptics = val !== '0';
      saveOptions(storage, options);
      refreshSettingsSheet();
      cue('ui.toggle');
      haptic('light');
      break;
    }
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// 键盘
// ---------------------------------------------------------------------------

function onKeyDown(e: KeyboardEvent): void {
  if (e.repeat) return;
  if (e.key === 'Escape') {
    if (ui.isModalOpen()) {
      if (ui.modalKind() === 'result') enterMenu();
      else closeModalAction();
    } else if (phase === 'playing') pauseGame();
    else if (phase === 'paused') resumeGame();
    return;
  }
  if (phase !== 'playing' || ui.isModalOpen()) return;
  const step = e.shiftKey ? 0.01 : 0.035;
  if (e.key === 'ArrowLeft') {
    e.preventDefault();
    aimAngle -= step;
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    aimAngle += step;
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    power = clamp(power + 0.04, 0.08, 1);
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    power = clamp(power - 0.04, 0.08, 1);
  } else if (e.code === 'Space') {
    e.preventDefault();
    if (autoMode) autoMode = false;
    doShoot();
  } else if (e.key === 'h' || e.key === 'H') {
    useHint();
  } else if (e.key === 'a' || e.key === 'A') {
    toggleAuto();
  }
}

// ---------------------------------------------------------------------------
// 帧循环
// ---------------------------------------------------------------------------

function handleFrame(now: number): void {
  if (destroyed) return;
  rafId = requestAnimationFrame(handleFrame);
  const dtMs = lastFrameTime > 0 ? Math.max(0, Math.min(250, now - lastFrameTime)) : 16;
  lastFrameTime = now;
  const dtSec = dtMs / 1000;

  if (phase === 'playing') {
    // 限时倒计时（瞄准与滚动中都计时）
    if (gameState.mode === 'timed' && gameState.phase !== 'ended') {
      timeLeftSec = Math.max(0, timeLeftSec - dtSec);
      const sec = Math.ceil(timeLeftSec);
      if (sec !== lastTickSec) {
        lastTickSec = sec;
        if (sec > 0 && sec <= 5) cue('tick');
      }
      if (timeLeftSec <= 0) {
        finishPool(gameState, 'time');
        processEvents(drainPoolEvents(gameState));
      }
    }
    if (gameState.phase === 'moving') {
      const evs = stepPool(gameState, dtSec);
      if (evs.length) processEvents(evs);
    }
    if (gameState.phase === 'aiming' && autoMode && !pendingResultTimer) {
      autoTimer += dtMs;
      const wait = autoFirst ? 300 : 560;
      if (autoTimer >= wait) {
        autoTimer = 0;
        const s = suggestShot(gameState);
        if (s) {
          aimAngle = s.angle;
          power = clamp(s.power, 0.14, 1);
        } else {
          const cb = cueBall(gameState);
          const target = gameState.balls.find((b) => b.id !== 0 && b.active);
          if (cb.active && target) aimAngle = Math.atan2(target.z - cb.z, target.x - cb.x);
          power = 0.7;
        }
        doShoot();
      }
    }
    if (gameState.phase === 'ended' && !pendingResultTimer && !resultRecorded) {
      scheduleResult(620);
    }
  }

  try {
    const aimingNow = phase === 'playing' && gameState.phase === 'aiming' && !autoMode;
    scene.sync(gameState, dtSec, {
      reducedMotion,
      menu: phase === 'menu' || phase === 'boot',
      aiming: aimingNow || (phase === 'playing' && autoMode && gameState.phase === 'aiming'),
      aimAngle,
      power,
      guideMode: options.guide,
      autoMode,
    });
    stage.render(now);
    if (!GOVERNOR_DISABLED) {
      const q = stage.reportFrameMs(dtMs);
      if (q !== lastQualityKey) {
        lastQualityKey = q;
        syncQualityDataset();
        scene.onQualityChanged();
        updateViewReport();
      }
    }
  } catch (err) {
    if (errors.length < 20) errors.push(`frame: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (phase === 'playing' || phase === 'paused') {
    ui.updateHud(buildHudVM());
  }
  syncDatasets();
}

// ---------------------------------------------------------------------------
// 调试 API（验收脚本 / 截图 / Studio e2e）
// ---------------------------------------------------------------------------

function debugState(): Record<string, unknown> {
  const sum = poolSummary(gameState);
  return {
    ...sum,
    phase,
    appPhase: phase,
    dailyKey: gameState.dateKey || localDateKey(new Date()),
    stars: gameState.result?.stars ?? 0,
    paused: phase === 'paused',
    autoMode,
    aimAngle,
    power,
    timeLeftSec,
    timerTotalSec,
  };
}

function debugStart(mode: PoolMode, opts: { theme?: ThemeId; dateKey?: string; seed?: number } = {}): boolean {
  startRun({ mode, ...opts });
  return phase === 'playing';
}

function debugAimAtPoint(wx: number, wz: number): number {
  const cb = cueBall(gameState);
  aimAngle = Math.atan2(wz - cb.z, wx - cb.x);
  return aimAngle;
}

function debugHint(): Record<string, unknown> {
  if (phase !== 'playing' || gameState.phase !== 'aiming') return { ok: false };
  const s = suggestShot(gameState);
  if (!s) return { ok: false };
  aimAngle = s.angle;
  power = clamp(s.power, 0.12, 1);
  return { ok: true, ...s };
}

function debugAutoStep(shots = 1): Record<string, unknown> {
  if (phase !== 'playing') return { ok: false, shots: 0, state: debugState() };
  let done = 0;
  for (let i = 0; i < shots; i += 1) {
    if (gameState.phase === 'ended' || phase !== 'playing') break;
    if (gameState.phase === 'aiming') {
      const s = suggestShot(gameState);
      if (s) {
        aimAngle = s.angle;
        power = clamp(s.power, 0.12, 1);
      } else {
        const cb = cueBall(gameState);
        const target = gameState.balls.find((b) => b.id !== 0 && b.active);
        if (target && cb.active) aimAngle = Math.atan2(target.z - cb.z, target.x - cb.x);
        power = 0.72;
      }
      doShoot();
      done += 1;
    }
    // 推进物理到本杆结束（最多 20 秒）
    let t = 0;
    while (gameState.phase === 'moving' && t < 20) {
      const evs = stepPool(gameState, 0.05);
      t += 0.05;
      if (evs.length) processEvents(evs);
    }
  }
  if (gameState.result) {
    if (pendingResultTimer) {
      clearTimeout(pendingResultTimer);
      pendingResultTimer = 0;
    }
    showResultNow();
  }
  return { ok: true, shots: done, state: debugState() };
}

const debug = {
  version: VERSION,
  ready: false,
  errors,
  getState: debugState,
  get options() {
    return clone(options);
  },
  get progress() {
    return clone(progress);
  },
  get phase(): string {
    return phase;
  },
  get dailyKey(): string {
    return localDateKey(new Date());
  },
  get modes(): readonly PoolMode[] {
    return POOL_MODES;
  },
  get themes(): readonly ThemeId[] {
    return POOL_THEMES;
  },
  start: debugStart,
  startClear(theme?: ThemeId): boolean {
    return debugStart('clear', { theme });
  },
  startTimed(theme?: ThemeId): boolean {
    return debugStart('timed', { theme });
  },
  startDaily(dateKey?: string): boolean {
    return debugStart('daily', { dateKey: dateKey ?? localDateKey(new Date()) });
  },
  setTheme(theme: ThemeId): boolean {
    if (!THEME_IDS.includes(theme)) return false;
    if (phase === 'menu') chooseMenuTheme(theme);
    else {
      scene.setTheme(theme);
      gameState.theme = theme;
      appEl.dataset.theme = theme;
      startMusic(theme);
    }
    return true;
  },
  setAim(angle: number): number {
    aimAngle = Number.isFinite(angle) ? angle : aimAngle;
    return aimAngle;
  },
  aimAt(wx: number, wz: number): number {
    return debugAimAtPoint(wx, wz);
  },
  setPower(p: number): number {
    power = clamp(Number(p) || 0.6, 0.08, 1);
    return power;
  },
  shoot(): boolean {
    return doShoot();
  },
  hint(): Record<string, unknown> {
    return debugHint();
  },
  pause(): boolean {
    pauseGame();
    return phase === 'paused';
  },
  resume(): boolean {
    if (phase !== 'paused') return false;
    resumeGame();
    return true;
  },
  toMenu(): void {
    enterMenu();
  },
  restart(): void {
    restartRun();
  },
  autoPlay(on = true): boolean {
    autoMode = !!on;
    autoTimer = 0;
    autoFirst = true;
    return autoMode;
  },
  autoStep: debugAutoStep,
  skipToResult(): PoolResult | null {
    if (phase !== 'playing' && phase !== 'paused') return lastResult;
    if (phase === 'paused') resumeGame();
    autoMode = false;
    let guard = 0;
    while (gameState.phase !== 'ended' && guard < 90) {
      guard += 1;
      if (gameState.phase === 'aiming') {
        const s = suggestShot(gameState);
        if (s) {
          aimAngle = s.angle;
          power = clamp(s.power, 0.12, 1);
        } else {
          const cb = cueBall(gameState);
          const target = gameState.balls.find((b) => b.id !== 0 && b.active);
          if (target && cb.active) aimAngle = Math.atan2(target.z - cb.z, target.x - cb.x);
          power = 0.72;
        }
        doShoot();
      }
      let t = 0;
      while (gameState.phase === 'moving' && t < 20) {
        const evs = stepPool(gameState, 0.05);
        t += 0.05;
        if (evs.length) processEvents(evs);
      }
    }
    if (!gameState.result) {
      finishPool(gameState, gameState.pocketedCount >= 15 ? 'cleared' : gameState.mode === 'timed' ? 'time' : 'shots');
      processEvents(drainPoolEvents(gameState));
    }
    if (pendingResultTimer) {
      clearTimeout(pendingResultTimer);
      pendingResultTimer = 0;
    }
    showResultNow();
    return lastResult;
  },
  finishWith(reason: 'cleared' | 'shots' | 'time' | 'quit'): PoolResult | null {
    if (phase !== 'playing' && phase !== 'paused') return lastResult;
    autoMode = false;
    finishPool(gameState, reason);
    processEvents(drainPoolEvents(gameState));
    if (pendingResultTimer) {
      clearTimeout(pendingResultTimer);
      pendingResultTimer = 0;
    }
    showResultNow();
    return gameState.result;
  },
  sceneInfo: () => scene.info(),
  isReducedMotion: () => reducedMotion,
  stageStats: () => scene.stageStats(),
  frameReport: () => scene.frameReport(),
  get fullscreen() {
    return platform.fullscreen.isFullscreen;
  },
  toggleFullscreen,
  setQuality(setting: QualitySetting): string {
    applyQuality(setting);
    return stage.qualityPreset.key;
  },
  setLang(lang: Lang): void {
    if (lang !== 'zh' && lang !== 'en') return;
    options.lang = lang;
    saveOptions(storage, options);
    refreshLangUI();
  },
  setGuide(mode: GuideSetting): void {
    if (mode !== 'full' && mode !== 'short' && mode !== 'off') return;
    options.guide = mode;
    saveOptions(storage, options);
  },
  getAudioInfo: () => audio.director.describe(),
  settlementInfo: () => (lastResult ? { ...lastResult, newBest: newBestFlag } : null),
  hittestBall(id: number): { x: number; y: number } | null {
    const b = gameState.balls.find((x) => x.id === id);
    if (!b) return null;
    const p = scene.worldToView(b.x, BALL_R, b.z);
    return { x: p.x, y: p.y };
  },
  projectPoint(x: number, z: number): { x: number; y: number } {
    const p = scene.worldToView(x, BALL_R, z);
    return { x: p.x, y: p.y };
  },
  aimPreview(p = power): Record<string, unknown> {
    const pv = aimPreview(gameState, aimAngle, p);
    return pv as unknown as Record<string, unknown>;
  },
  hudSnapshot(): Record<string, string | undefined> {
    return {
      shots: appEl.dataset.shots,
      score: appEl.dataset.score,
      balls: appEl.dataset.balls,
      phase: appEl.dataset.phase,
      result: appEl.dataset.result,
      theme: appEl.dataset.theme,
      mode: appEl.dataset.mode,
    };
  },
  hittestCenter(): { x: number; y: number } {
    const r = appEl.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  },
  snapshot(): Record<string, unknown> {
    return clone({ state: debugState(), scene: scene.info(), sett: lastResult ? { ...lastResult, newBest: newBestFlag } : null });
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
};

// ---------------------------------------------------------------------------
// 启动
// ---------------------------------------------------------------------------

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
  if (phase === 'playing') pauseGame();
}

async function boot(): Promise<void> {
  setBootProgress(0.03, translate('zh', 'boot.wake'));
  platform = createPlatform();
  platform.attachToApp(appEl);
  storage = platform.storage;
  options = mergeWhitelabelOptions(loadOptions(storage), wl.config);
  progress = loadProgress(storage);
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
      theme: 'cream',
      stylePack: 'natural',
      rig: 'orbit',
      reducedMotion,
      preserveDrawingBuffer: CAPTURE,
      onContextLost: () => {
        if (phase === 'playing') pauseGame();
        ui.toast(t('toast.contextLost'), 'warn');
      },
      onContextRestored: () => {
        ui.toast(t('toast.contextRestored'), 'info');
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

  const loader = new AssetLoader3D({ renderer: stage.renderer });
  let loaded: Map<string, unknown>;
  try {
    const tasks = MODEL_IDS.map((id) => ({ id, url: modelUrl(id), type: 'glb' as const }));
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

  const glb = (id: string): LoadedGlb => {
    const a = loaded.get(id) as LoadedGlb | undefined;
    if (!a) throw new Error(`missing glb: ${id}`);
    return a;
  };
  try {
    scene = new PoolScene(stage, {
      table: glb('table').scene,
      env: { classic: glb('env-classic').scene, neon: glb('env-neon').scene, royal: glb('env-royal').scene },
      cue: glb('cue').scene,
      rack: glb('rack').scene,
      chalk: glb('chalk').scene,
      trophy: glb('trophy').scene,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, translate(options.lang, 'error.boot', { msg }));
    errors.push(`scene: ${msg}`);
    return;
  }
  setBootProgress(0.93, t('boot.loading'));
  await stage.environmentReady.catch(() => undefined);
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
  stageLayerEl.addEventListener('pointercancel', onStagePointerUp, { passive: false });
  window.addEventListener('keydown', onKeyDown);

  platform.fullscreen.subscribe((on) => {
    syncFullscreen(on);
    if (on) void platform.acquireWakeLock().catch(() => {});
  });
  platform.interceptBack(() => {
    if (ui.isModalOpen()) {
      if (ui.modalKind() === 'result') {
        enterMenu();
        return false;
      }
      closeModalAction();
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

  window.addEventListener(
    'pointerdown',
    () => {
      void audio.unlockAndPreload();
    },
    { capture: true, once: true },
  );

  void configurePwa();

  setBootProgress(1, t('boot.ready'));
  debug.ready = true;
  (window as unknown as { __pool3d?: typeof debug }).__pool3d = debug;
  (window as unknown as { __GAME_DESTROY__?: () => void }).__GAME_DESTROY__ = shutdown;
  (window as unknown as { __G3D_DESTROY__?: () => void }).__G3D_DESTROY__ = shutdown;
  appEl.dataset.ready = '1';
  enterMenu();

  const params = new URLSearchParams(location.search);
  const shortcut = params.get('start');
  const qTheme = params.get('theme') as ThemeId | null;
  if (qTheme && THEME_IDS.includes(qTheme)) {
    menuTheme = qTheme;
    scene.setTheme(qTheme);
    gameState = startPool('clear', { theme: qTheme });
    refreshMenu();
  }
  if (shortcut === 'clear' || shortcut === 'timed' || shortcut === 'daily') {
    startRun({ mode: shortcut, theme: menuTheme });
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

// 供调试 / 测试清理
export function shutdown(): void {
  if (destroyed) return;
  destroyed = true;
  cancelAnimationFrame(rafId);
  if (pendingResultTimer) clearTimeout(pendingResultTimer);
  try {
    scene?.dispose();
  } catch {
    /* ignore */
  }
  try {
    stage?.dispose();
  } catch {
    /* ignore */
  }
  try {
    audio?.director.dispose();
  } catch {
    /* ignore */
  }
  appFeel?.dispose?.();
}

void boot().catch((err) => {
  errors.push(`boot: ${err instanceof Error ? err.stack ?? err.message : String(err)}`);
  setBootProgress(1, translate(options.lang, 'error.boot', { msg: String(err) }));
});