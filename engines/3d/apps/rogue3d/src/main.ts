// 迷你肉鸽（Rogue Cubes / rogue3d）主控：启动序列 / 主菜单 / 回合操作 / 自动战斗 / 祝福三选一 / 暂停·设置 / 结算 / 存档 / 调试 API。
// 单文件导出（file://）下所有 GLB / 贴图 / 音频经 assetUrl() 解析为内联 data URI。

import './style.css';
import { AssetLoader3D, createStage3D, type LoadedAsset, type LoadedGlb, type Stage3D } from '@games3d/render';
import { createAppFeel, createPlatform, type AppFeel, type WebPlatform } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  BLESSING_DEFS,
  BUILD_DEFS,
  ENEMY_DEFS,
  MODE_DEFS,
  ROGUE_MODES,
  ROGUE_THEMES,
  SKILL_DEFS,
  SKILL_IDS,
  THEME_DEFS,
  activeBuilds,
  autoFinish,
  autoStep,
  castSkill,
  chooseBlessing,
  createRogue,
  dailyInfo,
  descend,
  heroStats,
  moveHero,
  quitRogue,
  simulateRogue,
  starsForScore,
  waitTurn,
  type RogueEvent,
  type RogueMode,
  type RogueResult,
  type RogueState,
  type SkillId,
  type ThemeId,
} from '@games3d/kernel-rogue3d';
import {
  DEFAULT_OPTIONS,
  MODEL_IDS,
  assetUrl,
  emptySave,
  loadOptions,
  loadSave,
  mergeWhitelabelOptions,
  modelUrl,
  recordResult,
  saveGameSave,
  saveOptions,
  type GameOptions,
  type RogueSave,
} from './options.js';
import { RogueAudio } from './audio.js';
import { translate } from './i18n.js';
import { RogueScene, type SceneView } from './scene.js';
import { RogueUI, type HudContext } from './ui.js';

const VERSION = '1.1.0';
const wl = createWhitelabelRuntime('rogue3d');
const selectedBgmUrl = wl.config?.assets?.bgm ? './assets/audio/bgm/studio-selected.mp3' : null;
const QS = new URLSearchParams(location.search);
const CAPTURE = QS.get('capture') === '1' || QS.has('capture');

type AppPhase = 'boot' | 'menu' | 'playing' | 'paused' | 'result';

const appEl = document.getElementById('app') as HTMLElement;
const canvasEl = document.getElementById('gl') as HTMLCanvasElement;
const uiRootEl = document.getElementById('ui') as HTMLElement;
const bootEl = document.getElementById('boot');
const bootBarEl = document.getElementById('boot-bar');
const bootStatusEl = document.getElementById('boot-status');

let platform: WebPlatform | null = null;
let storage = null as unknown as WebPlatform['storage'];
let options: GameOptions = { ...DEFAULT_OPTIONS };
let save: RogueSave = emptySave();
let ui: RogueUI | null = null;
let audio: RogueAudio | null = null;
let haptics: Haptics | null = null;
let stage: Stage3D | null = null;
let scene: RogueScene | null = null;
let appFeel: AppFeel | null = null;

let phase: AppPhase = 'boot';
let menuMode: RogueMode = 'adventure';
let menuTheme: ThemeId = 'dungeon';
let state: RogueState | null = null;
let lastResult: RogueResult | null = null;
let lastOutcome: { newBest: boolean } | null = null;

let rafId = 0;
let lastTs = 0;
let destroyed = false;
let reducedMotion = false;
let resizeQueued = false;
let viewW = 1;
let viewH = 1;
let resultShown = false;
let recordingResult = false;
let debugAuto = false;
let debugBlessingPreview = false;
let simulating = false;
let acting = false;
let autoAcc = 0;
let runToken = 0;

const errors: string[] = [];
const hapticLog: number[][] = [];
const keyLog: string[] = [];

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

function t(key: string, params?: Record<string, string | number>): string {
  const brand = wl.brandText(key);
  if (brand !== null) return brand;
  return translate(options.lang, key, params);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function todayKey(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function haptic(cue: HapticCue): void {
  if (!options.haptics) return;
  try {
    haptics?.trigger(cue);
  } catch {
    /* ignore */
  }
}

function playCue(cue: string, opts: { volume?: number; rate?: number; throttleMs?: number } = {}): void {
  if (simulating) return;
  try {
    audio?.playCue(cue, opts);
  } catch {
    /* ignore */
  }
}

function guardedVibrate(pattern: readonly number[], _cue?: HapticCue): boolean {
  hapticLog.push([...pattern]);
  if (hapticLog.length > 80) hapticLog.shift();
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
  const activation = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation;
  if (activation && activation.hasBeenActive === false) return false;
  try {
    return navigator.vibrate([...pattern]);
  } catch {
    return false;
  }
}

function unlockAudio(): void {
  if (!audio) return;
  try {
    audio.unlock();
  } catch {
    /* ignore */
  }
  if (phase === 'menu') audio.startBgm(displayTheme());
}

function setBootProgress(ratio: number, status: string): void {
  const pct = `${Math.round(clamp(ratio, 0, 1) * 100)}%`;
  if (bootBarEl) bootBarEl.style.width = pct;
  if (bootStatusEl) bootStatusEl.textContent = status;
}

function readSafeArea(): { top: number; right: number; bottom: number; left: number } {
  try {
    const cs = getComputedStyle(document.documentElement);
    const px = (name: string): number => Number.parseFloat(cs.getPropertyValue(name)) || 0;
    return { top: px('--safe-top'), right: px('--safe-right'), bottom: px('--safe-bottom'), left: px('--safe-left') };
  } catch {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
}

function queueResize(): void {
  if (destroyed || resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    resizeNow();
  });
}

function resizeNow(): void {
  resizeQueued = false;
  viewW = Math.max(1, appEl.clientWidth || window.innerWidth);
  viewH = Math.max(1, appEl.clientHeight || window.innerHeight);
  if (stage) stage.resize(viewW, viewH, readSafeArea());
  if (scene) scene.onResize(viewW, viewH);
}

function syncQualityDataset(override?: string): void {
  if (!stage) return;
  const q = override ?? stage.getStats().quality;
  appEl.dataset.quality = q;
}

function setAppPhase(p: AppPhase): void {
  phase = p;
  appEl.dataset.phase = p;
  appEl.dataset.screen = p;
}

function displayTheme(): ThemeId {
  if (phase !== 'boot' && phase !== 'menu' && state) return state.theme;
  if (menuMode === 'daily') return dailyInfo(todayKey()).theme;
  return menuTheme;
}

function hudCtx(): HudContext {
  return { lang: options.lang, guide: options.guide, auto: debugAuto || options.autoPlay };
}

function canNext(): boolean {
  return phase === 'result' && !!lastResult && lastResult.mode === 'adventure' && lastResult.won;
}

// ---------------------------------------------------------------------------
// 主菜单
// ---------------------------------------------------------------------------

function refreshMenu(): void {
  if (!ui) return;
  const today = todayKey();
  const info = dailyInfo(today);
  const theme = menuMode === 'daily' ? info.theme : menuTheme;
  ui.renderMenu({
    mode: menuMode,
    theme,
    options,
    save,
    version: VERSION,
    todayKey: today,
    dailyTheme: info.theme,
  });
  appEl.dataset.mode = menuMode;
  appEl.dataset.theme = theme;
  appEl.dataset.scene = theme;
}

async function enterMenu(): Promise<void> {
  if (destroyed) return;
  runToken += 1;
  acting = false;
  autoAcc = 0;
  state = null;
  lastResult = null;
  lastOutcome = null;
  debugAuto = false;
  debugBlessingPreview = false;
  recordingResult = false;
  resultShown = false;
  ui?.closeModal();
  setAppPhase('menu');
  ui?.setScreen('menu');
  refreshMenu();
  const th = displayTheme();
  appEl.dataset.theme = th;
  appEl.dataset.scene = th;
  audio?.resumeBgm();
  audio?.startBgm(th);
  await scene?.setMenu(th);
}

function pickMenuMode(mode: RogueMode): void {
  if (!(ROGUE_MODES as readonly string[]).includes(mode)) return;
  menuMode = mode;
  options.mode = mode;
  saveOptions(storage, options);
  playCue('ui-tap', { volume: 0.6 });
  haptic('selection');
  refreshMenu();
  const th = displayTheme();
  audio?.startBgm(th);
  void scene?.setMenu(th);
}

function pickMenuTheme(theme: ThemeId): void {
  if (!(ROGUE_THEMES as readonly string[]).includes(theme)) return;
  if (menuMode === 'daily') {
    const forced = dailyInfo(todayKey()).theme;
    if (theme !== forced) {
      playCue('ui-cancel', { volume: 0.5 });
      ui?.toast(t('toast.dailyLock'), 'info');
      return;
    }
  }
  menuTheme = theme;
  options.theme = theme;
  saveOptions(storage, options);
  playCue('ui-tap', { volume: 0.6 });
  haptic('selection');
  refreshMenu();
  if (menuMode !== 'daily') {
    audio?.startBgm(theme);
    void scene?.setMenu(theme);
  }
}

// ---------------------------------------------------------------------------
// 对局流程
// ---------------------------------------------------------------------------

function prevSnap(): { theme: ThemeId; floor: number; phase: string } {
  return { theme: state?.theme ?? menuTheme, floor: state?.floor ?? 0, phase: state?.phase ?? '' };
}

function handleReject(reason: string | undefined): void {
  if (!state || !ui) return;
  if (reason === 'blocked') {
    playCue('ui-cancel', { volume: 0.45, throttleMs: 80 });
    haptic('light');
    ui.toast(t('toast.blocked'), 'warn');
  } else if (reason === 'cooldown') {
    playCue('ui-cancel', { volume: 0.45, throttleMs: 80 });
    haptic('light');
    ui.toast(t('toast.cooldown'), 'info');
  } else if (reason === 'phase') {
    if (state.phase === 'cleared') {
      playCue('ui-tap', { volume: 0.5 });
      ui.toast(t('toast.cleared'), 'info');
    }
  } else if (reason === 'finished') {
    finishRun();
  }
}

async function startRun(mode: RogueMode, opts: { theme?: ThemeId; dateKey?: string; seed?: number } = {}): Promise<void> {
  if (!ui || !scene) return;
  runToken += 1;
  const token = runToken;
  const info = dailyInfo(todayKey());
  const th: ThemeId = mode === 'daily'
    ? info.theme
    : opts.theme && (ROGUE_THEMES as readonly string[]).includes(opts.theme)
      ? opts.theme
      : menuTheme;
  const created: RogueState = mode === 'daily'
    ? createRogue('daily', th, { dateKey: opts.dateKey ?? info.dateKey })
    : opts.seed !== undefined
      ? createRogue(mode, th, { seed: opts.seed })
      : createRogue(mode, th);
  state = created;
  lastResult = null;
  lastOutcome = null;
  recordingResult = false;
  resultShown = false;
  acting = false;
  autoAcc = 0;
  menuMode = mode;
  if (mode !== 'daily') menuTheme = th;
  ui.closeModal();
  ui.setScreen('play');
  setAppPhase('playing');
  appEl.dataset.mode = mode;
  appEl.dataset.theme = th;
  appEl.dataset.scene = th;
  appEl.dataset.result = '';
  ui.renderPlayShell(created, hudCtx(), 0);
  audio?.resumeBgm();
  audio?.startBgm(th);
  unlockAudio();
  playCue('portal', { volume: 0.5 });
  haptic('medium');
  await scene.syncState(created, { view: 'play', forceRoom: true });
  if (destroyed || token !== runToken || !state || !ui) return;
  ui.updateHud(state, hudCtx());
  ui.liveScore(state, options.lang);
}

function handleEventCues(events: RogueEvent[], fromAuto: boolean): void {
  if (simulating || !ui) return;
  for (const ev of events) {
    switch (ev.type) {
      case 'hero-hit': {
        playCue(ev.crit ? 'crit' : 'hit', { volume: ev.crit ? 0.95 : 0.75, throttleMs: 45 });
        if (ev.crit) haptic('medium');
        break;
      }
      case 'enemy-hit': {
        const absorbed = Number(ev.id ?? 0);
        if (absorbed > 0) {
          playCue('shield', { volume: 0.75, throttleMs: 60 });
        } else {
          playCue('hurt', { volume: 0.85, throttleMs: 70 });
          haptic('heavy');
        }
        break;
      }
      case 'kill': {
        playCue('kill', { volume: 0.8, throttleMs: 50 });
        break;
      }
      case 'skill': {
        playCue(ev.skill ?? 'hit', { volume: 0.95, throttleMs: 70 });
        haptic(ev.skill === 'guard' ? 'medium' : 'heavy');
        break;
      }
      case 'floor-clear': {
        playCue('clear', { volume: 0.9 });
        haptic('success');
        if (!fromAuto) ui.toast(t('toast.cleared'), 'good');
        break;
      }
      case 'floor': {
        playCue('portal', { volume: 0.7 });
        break;
      }
      case 'blessing-picked': {
        playCue('blessing', { volume: 0.9 });
        haptic('selection');
        break;
      }
      case 'victory': {
        playCue('win', { volume: 0.95 });
        break;
      }
      case 'defeat': {
        playCue('lose', { volume: 0.95 });
        break;
      }
      default:
        break;
    }
  }
}

async function commitOutcome(
  events: RogueEvent[],
  prev: { theme: ThemeId; floor: number; phase: string },
  fromAuto: boolean,
): Promise<void> {
  if (!state || !scene || !ui) return;
  const token = runToken;
  const floats = scene.consumeEvents(events, state);
  for (const f of floats) ui.spawnFloater(f);
  handleEventCues(events, fromAuto);
  const view: SceneView = state.finished ? 'result' : 'play';
  await scene.syncState(state, { view });
  if (destroyed || token !== runToken || !state || !ui) return;
  const auto = (debugAuto || options.autoPlay || fromAuto) && !(debugBlessingPreview && state.phase === 'blessing');
  if (state.phase === 'blessing' && auto) {
    if (ui.modalKind() === 'blessing') ui.closeModal();
  } else if (state.phase === 'blessing') {
    if (ui.modalKind() !== 'blessing') ui.renderBlessing(state);
  } else if (ui.modalKind() === 'blessing') {
    ui.closeModal();
  }
  ui.updateHud(state, hudCtx());
  ui.liveScore(state, options.lang);
  if (state.finished) finishRun(true);
  void prev;
}

function finishRun(sceneSynced = false): void {
  if (!state || recordingResult) return;
  recordingResult = true;
  resultShown = true;
  const result = state.result ?? quitRogue(state);
  const outcome = recordResult(save, result);
  save = outcome.save;
  saveGameSave(storage, save);
  lastResult = result;
  lastOutcome = { newBest: outcome.newBest };
  acting = false;
  autoAcc = 0;
  phase = 'result';
  setAppPhase('result');
  appEl.dataset.result = result.reason;
  if (ui) {
    ui.closeModal();
    ui.setScreen('result');
    ui.renderResult(result, save, outcome.newBest, options.lang, canNext());
  }
  playCue(result.won ? 'win' : result.reason === 'quit' ? 'ui-cancel' : 'lose', { volume: 0.95 });
  haptic(result.won ? 'success' : result.reason === 'quit' ? 'light' : 'heavy');
  if (!sceneSynced && scene) {
    void scene.syncState(state, { view: 'result' });
  }
}

async function withActing(fn: () => Promise<void> | void): Promise<void> {
  if (acting) return;
  acting = true;
  try {
    await fn();
  } finally {
    acting = false;
  }
}

function doMove(dx: number, dz: number): Promise<void> {
  return withActing(async () => {
    if (!state || phase !== 'playing' || state.finished) return;
    if (ui?.modalKind()) return;
    if (state.phase !== 'battle') {
      handleReject('phase');
      return;
    }
    const prev = prevSnap();
    const out = moveHero(state, dx, dz);
    if (!out.ok) {
      handleReject(out.reason);
      return;
    }
    playCue('step', { volume: 0.5, throttleMs: 35 });
    haptic('light');
    await commitOutcome(out.events, prev, false);
  });
}

function doWait(): Promise<void> {
  return withActing(async () => {
    if (!state || phase !== 'playing' || state.finished) return;
    if (ui?.modalKind()) return;
    if (state.phase !== 'battle') {
      handleReject('phase');
      return;
    }
    const prev = prevSnap();
    const out = waitTurn(state);
    if (!out.ok) {
      handleReject(out.reason);
      return;
    }
    playCue('step', { volume: 0.4, throttleMs: 35 });
    await commitOutcome(out.events, prev, false);
  });
}

function doSkill(id: SkillId): Promise<void> {
  return withActing(async () => {
    if (!state || phase !== 'playing' || state.finished || !SKILL_IDS.includes(id)) return;
    if (ui?.modalKind()) return;
    if (state.phase !== 'battle') {
      handleReject('phase');
      return;
    }
    const prev = prevSnap();
    const out = castSkill(state, id);
    if (!out.ok) {
      handleReject(out.reason);
      return;
    }
    await commitOutcome(out.events, prev, false);
  });
}

function doDescend(): Promise<void> {
  return withActing(async () => {
    if (!state || phase !== 'playing' || state.finished) return;
    if (ui?.modalKind() && ui.modalKind() !== 'blessing') return;
    if (state.phase !== 'cleared') {
      handleReject('phase');
      return;
    }
    const prev = prevSnap();
    const out = descend(state);
    if (!out.ok) {
      handleReject(out.reason);
      return;
    }
    playCue('portal', { volume: 0.8 });
    haptic('medium');
    await commitOutcome(out.events, prev, false);
  });
}

function doBlessing(id: string): Promise<void> {
  return withActing(async () => {
    if (!state || phase !== 'playing' || state.finished || state.phase !== 'blessing') return;
    const prev = prevSnap();
    const out = chooseBlessing(state, id);
    if (!out.ok) {
      handleReject(out.reason);
      return;
    }
    ui?.closeModal();
    haptic('selection');
    await commitOutcome(out.events, prev, false);
  });
}

async function autoStepAuto(): Promise<void> {
  if (!state || phase !== 'playing' || state.finished) return;
  const token = runToken;
  const prev = prevSnap();
  const ok = autoStep(state);
  if (!ok && !state.finished) {
    if (state.phase === 'cleared') descend(state);
    else if (state.phase === 'battle') waitTurn(state);
  }
  if (destroyed || token !== runToken || !state) return;
  await commitOutcome(state.lastEvents.slice(), prev, true);
}

function pauseRun(): void {
  if (phase !== 'playing' || !state || state.finished || !ui) return;
  setAppPhase('paused');
  ui.openModal('pause', options, state);
  audio?.holdBgm();
  haptic('light');
}

function resumeRun(): void {
  if (phase !== 'paused' || !ui) return;
  ui.closeModal();
  setAppPhase('playing');
  audio?.resumeBgm();
  if (state) ui.updateHud(state, hudCtx());
  haptic('light');
}

function restartRun(): void {
  if (!state) return;
  const mode = state.mode;
  const theme = state.startTheme;
  const dateKey = state.dateKey ?? undefined;
  void startRun(mode, { theme, dateKey });
}

// ---------------------------------------------------------------------------
// 设置 / 全屏 / PWA
// ---------------------------------------------------------------------------

function syncFullscreen(on: boolean): void {
  if (on) appEl.dataset.fullscreen = '1';
  else delete appEl.dataset.fullscreen;
  queueResize();
}

function toggleFullscreen(): void {
  if (!platform) return;
  if (!platform.fullscreen.isSupported) {
    ui?.toast(t('toast.fullscreenUnsupported'), 'warn');
    playCue('ui-cancel', { volume: 0.6 });
    return;
  }
  void platform.toggleFullscreen(appEl).then((ok) => {
    const on = platform!.fullscreen.isFullscreen;
    syncFullscreen(on);
    if (ok && on) void platform!.acquireWakeLock().catch(() => undefined);
    playCue(ok ? 'ui-confirm' : 'ui-cancel', { volume: 0.6 });
  });
}

async function configurePwa(): Promise<void> {
  if (!platform) return;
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
  const noSw = location.search.includes('nosw=1') || location.search.includes('probe=1') || location.port === '5185';
  if (noSw) return;
  try {
    const reg = await platform.registerServiceWorker('./sw.js', './');
    appEl.dataset.sw = reg.registered ? '1' : reg.reason ?? '0';
    if (reg.registered && reg.registration) appFeel?.watchServiceWorker(reg.registration);
  } catch {
    appEl.dataset.sw = '0';
  }
}

function applyOptions(persist: boolean): void {
  if (persist) saveOptions(storage, options);
  document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';
  appEl.dataset.lang = options.lang;
  appEl.dataset.haptics = options.haptics ? '1' : '0';
  appEl.dataset.autotap = options.autoPlay ? '1' : '0';
  appEl.dataset.autofind = options.autoPlay ? '1' : '0';
  appEl.dataset.guide = options.guide ? '1' : '0';
  audio?.setEnabled(options.sound);
  audio?.setVolume(options.volume);
  haptics?.setEnabled(options.haptics);
  if (!ui) return;
  ui.updateSettings(options, options.lang);
  if (phase === 'menu') {
    refreshMenu();
  } else if (phase === 'result' && lastResult) {
    ui.renderResult(lastResult, save, !!lastOutcome?.newBest, options.lang, canNext());
  } else if ((phase === 'playing' || phase === 'paused') && state) {
    if (ui.modalKind() === 'blessing') ui.renderBlessing(state);
    else if (phase === 'paused' && ui.modalKind() === 'pause') ui.openModal('pause', options, state);
    else ui.updateHud(state, hudCtx());
  }
}

// ---------------------------------------------------------------------------
// 动作分发
// ---------------------------------------------------------------------------

function handleAct(act: string, el: HTMLElement): void {
  if (destroyed || !ui) return;
  unlockAudio();
  switch (act) {
    case 'pick-mode': {
      const m = el.dataset.mode as RogueMode | undefined;
      if (m) pickMenuMode(m);
      break;
    }
    case 'pick-theme': {
      const th = el.dataset.theme as ThemeId | undefined;
      if (th) pickMenuTheme(th);
      break;
    }
    case 'start': {
      if (phase !== 'menu') break;
      playCue('ui-confirm', { volume: 0.75 });
      void startRun(menuMode, { theme: displayTheme() });
      break;
    }
    case 'fullscreen': {
      toggleFullscreen();
      break;
    }
    case 'settings':
    case 'open-settings': {
      playCue('ui-tap', { volume: 0.6 });
      ui.openSettings(options, phase === 'paused' ? 'pause' : 'menu');
      break;
    }
    case 'close-modal': {
      const modal = ui.modalKind();
      playCue('ui-cancel', { volume: 0.55 });
      if (phase === 'paused' && state) {
        if (modal === 'pause') {
          // 暂停主弹层：点遮罩保持暂停
        } else if (modal === 'confirm') {
          ui.openModal('pause', options, state);
        } else {
          ui.openModal('pause', options, state);
        }
      } else if (modal === 'blessing') {
        // 必须三选一
      } else {
        ui.closeModal();
      }
      break;
    }
    case 'pause': {
      pauseRun();
      break;
    }
    case 'resume': {
      resumeRun();
      break;
    }
    case 'restart': {
      playCue('ui-confirm', { volume: 0.75 });
      restartRun();
      break;
    }
    case 'quit': {
      playCue('ui-cancel', { volume: 0.65 });
      ui.openModal('confirm-quit');
      break;
    }
    case 'confirm-quit': {
      if (state && !state.finished) {
        quitRogue(state);
        finishRun();
      } else {
        finishRun();
      }
      break;
    }
    case 'move': {
      const dx = Number(el.dataset.dx ?? 0);
      const dz = Number(el.dataset.dz ?? 0);
      if ((dx === -1 || dx === 1 || dx === 0) && (dz === -1 || dz === 1 || dz === 0) && Math.abs(dx) + Math.abs(dz) === 1) {
        void doMove(dx, dz);
      }
      break;
    }
    case 'wait': {
      void doWait();
      break;
    }
    case 'skill': {
      const id = el.dataset.skill as SkillId | undefined;
      if (id) void doSkill(id);
      break;
    }
    case 'descend': {
      void doDescend();
      break;
    }
    case 'blessing': {
      const id = el.dataset.id;
      if (id) void doBlessing(id);
      break;
    }
    case 'again': {
      if (!lastResult) break;
      playCue('ui-confirm', { volume: 0.8 });
      void startRun(lastResult.mode, {
        theme: lastResult.mode === 'daily' ? undefined : lastResult.theme,
        dateKey: lastResult.dateKey ?? undefined,
      });
      break;
    }
    case 'next': {
      if (!lastResult || !canNext()) break;
      playCue('ui-confirm', { volume: 0.8 });
      const idx = ROGUE_THEMES.indexOf(lastResult.theme);
      const nextTheme = ROGUE_THEMES[(idx + 1) % ROGUE_THEMES.length] as ThemeId;
      void startRun('adventure', { theme: nextTheme });
      break;
    }
    case 'menu': {
      playCue('ui-cancel', { volume: 0.65 });
      void enterMenu();
      break;
    }
    case 'toggle-sound': {
      options.sound = !options.sound;
      applyOptions(true);
      break;
    }
    case 'toggle-haptics': {
      options.haptics = !options.haptics;
      applyOptions(true);
      if (options.haptics) haptic('selection');
      break;
    }
    case 'toggle-autotap':
    case 'toggle-auto': {
      options.autoPlay = !options.autoPlay;
      applyOptions(true);
      playCue('ui-tap', { volume: 0.6 });
      if (phase === 'playing') ui.toast(t(options.autoPlay ? 'toast.autoOn' : 'toast.autoOff'), 'info');
      break;
    }
    case 'toggle-guide': {
      options.guide = !options.guide;
      applyOptions(true);
      playCue('ui-tap', { volume: 0.6 });
      break;
    }
    case 'set-quality': {
      const q = el.dataset.value as GameOptions['quality'] | undefined;
      if (q === 'auto' || q === 'ultra' || q === 'high' || q === 'smooth') {
        options.quality = q;
        applyOptions(true);
        try {
          stage?.setQuality(q);
        } catch {
          /* ignore */
        }
        resizeNow();
        syncQualityDataset();
        playCue('ui-tap', { volume: 0.6 });
        ui.updateSettings(options, options.lang);
      }
      break;
    }
    case 'set-lang': {
      const l = el.dataset.value;
      if (l === 'zh' || l === 'en') {
        options.lang = l;
        applyOptions(true);
        playCue('ui-tap', { volume: 0.6 });
      }
      break;
    }
    default:
      break;
  }
}

function onVolumeInput(el: HTMLInputElement): void {
  const v = clamp(Number(el.value) / 100, 0, 1);
  if (!Number.isFinite(v)) return;
  options.volume = v;
  saveOptions(storage, options);
  audio?.setVolume(v);
}

// ---------------------------------------------------------------------------
// 键盘 / 可见性
// ---------------------------------------------------------------------------

function onKeyDown(e: KeyboardEvent): void {
  if (destroyed || !ui) return;
  const code = e.code;
  const target = e.target as HTMLElement | null;
  const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
  if (keyLog.length < 80) keyLog.push(code);
  if (code === 'Escape') {
    const modal = ui.modalKind();
    if (modal === 'blessing') return;
    if (phase === 'paused') {
      if (modal === 'settings' || modal === 'confirm') ui.openModal('pause', options, state);
      else if (modal === 'pause') resumeRun();
      else resumeRun();
      return;
    }
    if (modal) {
      ui.closeModal();
      return;
    }
    if (phase === 'playing') {
      pauseRun();
      return;
    }
    if (phase === 'result') {
      void enterMenu();
      return;
    }
    return;
  }
  if (typing) return;
  if (code === 'Enter' && phase === 'menu' && !ui.modalKind()) {
    if (!(target && target.closest('[data-act]'))) {
      e.preventDefault();
      handleAct('start', appEl);
    }
    return;
  }
  if (phase === 'playing' && !state?.finished) {
    const modal = ui.modalKind();
    if (modal === 'blessing') {
      const n = code === 'Digit1' ? 0 : code === 'Digit2' ? 1 : code === 'Digit3' ? 2 : -1;
      if (n >= 0 && state) {
        const id = state.blessingChoices[n];
        if (id) {
          e.preventDefault();
          void doBlessing(id);
        }
      }
      return;
    }
    if (modal) return;
    if (code === 'ArrowUp' || code === 'KeyW') {
      e.preventDefault();
      void doMove(0, -1);
    } else if (code === 'ArrowDown' || code === 'KeyS') {
      e.preventDefault();
      void doMove(0, 1);
    } else if (code === 'ArrowLeft' || code === 'KeyA') {
      e.preventDefault();
      void doMove(-1, 0);
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      e.preventDefault();
      void doMove(1, 0);
    } else if (code === 'Space' || code === 'KeyE') {
      e.preventDefault();
      if (!e.repeat) void doWait();
    } else if (code === 'Digit1' || code === 'KeyJ') {
      e.preventDefault();
      void doSkill('nova');
    } else if (code === 'Digit2' || code === 'KeyK') {
      e.preventDefault();
      void doSkill('whirl');
    } else if (code === 'Digit3' || code === 'KeyL') {
      e.preventDefault();
      void doSkill('guard');
    } else if (code === 'KeyF' && !e.repeat) {
      e.preventDefault();
      void doDescend();
    } else if (code === 'KeyP') {
      e.preventDefault();
      pauseRun();
    }
  } else if (phase === 'result' && (code === 'Enter' || code === 'KeyR')) {
    if (!(target && target.closest('[data-act]'))) {
      e.preventDefault();
      handleAct('again', appEl);
    }
  }
}

function onVisibilityChange(active: boolean): void {
  if (destroyed) return;
  if (active) {
    lastTs = 0;
    audio?.resume();
    if (stage) syncQualityDataset();
  } else {
    if (phase === 'playing') pauseRun();
    audio?.suspend();
  }
}

// ---------------------------------------------------------------------------
// 调试 / 验收 API（window.__rogue3d）
// ---------------------------------------------------------------------------

function debugSnapshot(): Record<string, unknown> {
  const s = state;
  const w = scene?.debugWorld() ?? {};
  const dstat = scene?.debugStats();
  const stats = s ? heroStats(s) : null;
  return {
    version: VERSION,
    wl: { active: wl.config !== null, source: wl.source },
    phase,
    screen: phase,
    modal: ui?.modalKind() ?? null,
    mode: s?.mode ?? menuMode,
    theme: s?.theme ?? displayTheme(),
    scene: s?.theme ?? displayTheme(),
    auto: debugAuto || options.autoPlay,
    gamePhase: s?.phase ?? null,
    floor: s?.floor ?? 0,
    score: s?.score ?? 0,
    kills: s?.kills ?? 0,
    gold: s?.gold ?? 0,
    turn: s?.turn ?? 0,
    turns: s?.turns ?? 0,
    hp: s?.hero.hp ?? 0,
    maxHp: stats?.maxHp ?? 0,
    shield: s?.hero.shield ?? 0,
    heroPos: s ? { x: s.hero.x, z: s.hero.z } : null,
    enemies: s ? s.enemies.map((e) => ({ uid: e.uid, type: e.type, x: e.x, z: e.z, hp: e.hp, maxHp: e.maxHp, boss: e.boss, ranged: e.ranged })) : [],
    blessings: s ? [...s.blessings] : [],
    builds: s ? activeBuilds(s.blessings).map((b) => b.id) : [],
    blessingChoices: s ? [...s.blessingChoices] : [],
    cooldowns: s ? { ...s.cooldowns } : null,
    options: { ...options },
    stats: (dstat ?? {}) as unknown as Record<string, unknown>,
    world: w,
    stage: {
      calls: Number(dstat?.calls ?? 0),
      triangles: Number(dstat?.triangles ?? 0),
      textures: Number(dstat?.textures ?? 0),
      geometries: Number(dstat?.geometries ?? 0),
      quality: dstat?.quality ?? stage?.getStats().quality ?? '',
      dpr: stage?.getStats().dpr ?? 0,
      postfx: stage?.getStats().postfx ?? false,
      flags: stage?.getStats().postfxState?.flags ?? null,
      theme: s?.theme ?? displayTheme(),
    },
    save: JSON.parse(JSON.stringify(save)) as RogueSave,
    result: lastResult,
    newBest: !!lastOutcome?.newBest,
    resultShown,
    canNext: canNext(),
    daily: dailyInfo(todayKey()),
  };
}

function debugRules(): Record<string, unknown> {
  const mode = state?.mode ?? menuMode;
  const theme = state?.theme ?? displayTheme();
  return {
    mode,
    theme,
    floors: MODE_DEFS[mode].floors,
    scoreMult: MODE_DEFS[mode].scoreMult,
    stars: state ? starsForScore(state.mode, state.score) : 0,
    enemies: Object.keys(ENEMY_DEFS),
    themes: [...ROGUE_THEMES],
    modes: [...ROGUE_MODES],
    skills: SKILL_IDS.map((id) => ({ id, name: SKILL_DEFS[id].name, nameEn: SKILL_DEFS[id].nameEn, cd: SKILL_DEFS[id].cd })),
    blessings: BLESSING_DEFS.map((b) => b.id),
    builds: BUILD_DEFS.map((b) => ({ id: b.id, requires: [...b.requires] })),
    themeNames: ROGUE_THEMES.map((id) => ({ id, name: THEME_DEFS[id].name, nameEn: THEME_DEFS[id].nameEn })),
  };
}

async function debugAutoStep(n = 1): Promise<Record<string, unknown>> {
  const steps = Math.max(1, Math.min(400, Math.floor(n)));
  for (let i = 0; i < steps; i += 1) {
    if (!state || phase !== 'playing' || state.finished) break;
    if (acting) await new Promise<void>((r) => window.setTimeout(r, 20));
    acting = true;
    try {
      if (!state || phase !== 'playing' || state.finished) break;
      const prev = prevSnap();
      const ok = autoStep(state);
      if (!ok && !state.finished) {
        if (state.phase === 'cleared') descend(state);
        else if (state.phase === 'battle') waitTurn(state);
      }
      if (!state) break;
      await commitOutcome(state.lastEvents.slice(), prev, true);
    } finally {
      acting = false;
    }
  }
  return debugSnapshot();
}

const debug = {
  version: VERSION,
  ready: false,
  errors,
  keyLog,
  hapticLog,
  get cueLog(): string[] {
    return audio?.cueLog ?? [];
  },
  get bgmLog(): ThemeId[] {
    return audio?.bgmLog ?? [];
  },
  get phase(): AppPhase {
    return phase;
  },
  get mode(): RogueMode {
    return state?.mode ?? menuMode;
  },
  get theme(): ThemeId {
    return state?.theme ?? displayTheme();
  },
  get scene(): ThemeId {
    return state?.theme ?? displayTheme();
  },
  get auto(): boolean {
    return debugAuto || options.autoPlay;
  },
  setAuto(on: boolean): void {
    debugAuto = on === true;
    appEl.dataset.autotap = this.auto ? '1' : '0';
    appEl.dataset.autofind = this.auto ? '1' : '0';
    if (state && ui && phase === 'playing') ui.updateHud(state, hudCtx());
  },
  setBlessingPreview(on: boolean): void {
    debugBlessingPreview = on === true;
  },
  setVolume(v: number): void {
    options.volume = clamp(v, 0, 1);
    audio?.setVolume(options.volume);
    ui?.updateSettings(options, options.lang);
  },
  setQuality(q: GameOptions['quality']): void {
    options.quality = q;
    applyOptions(true);
    try {
      stage?.setQuality(q);
    } catch {
      /* ignore */
    }
    resizeNow();
    syncQualityDataset();
  },
  snapshot(): Record<string, unknown> {
    return debugSnapshot();
  },
  rules(): Record<string, unknown> {
    return debugRules();
  },
  world(): Record<string, unknown> {
    return scene?.debugWorld() ?? {};
  },
  stats(): Record<string, unknown> {
    return (scene?.debugStats() ?? {}) as unknown as Record<string, unknown>;
  },
  start(mode: RogueMode = 'adventure', theme?: ThemeId): boolean {
    if ((ROGUE_MODES as readonly string[]).includes(mode)) menuMode = mode;
    if (theme && (ROGUE_THEMES as readonly string[]).includes(theme) && mode !== 'daily') {
      menuTheme = theme;
      options.theme = theme;
    }
    void startRun(mode, { theme: theme ?? menuTheme });
    return true;
  },
  async pickMode(mode: RogueMode): Promise<void> {
    pickMenuMode(mode);
  },
  async pickTheme(theme: ThemeId): Promise<void> {
    pickMenuTheme(theme);
  },
  menu(): Promise<void> {
    return enterMenu();
  },
  pause(): void {
    pauseRun();
  },
  resume(): void {
    resumeRun();
  },
  move(dx: number, dz: number): Promise<Record<string, unknown>> {
    return doMove(dx, dz).then(() => debugSnapshot());
  },
  wait(): Promise<Record<string, unknown>> {
    return doWait().then(() => debugSnapshot());
  },
  skill(id: SkillId): Promise<Record<string, unknown>> {
    return doSkill(id).then(() => debugSnapshot());
  },
  descend(): Promise<Record<string, unknown>> {
    return doDescend().then(() => debugSnapshot());
  },
  blessing(id: string): Promise<Record<string, unknown>> {
    return doBlessing(id).then(() => debugSnapshot());
  },
  autoStep(n = 1): Promise<Record<string, unknown>> {
    return debugAutoStep(n);
  },
  autoFinish(maxSteps = 8000): Record<string, unknown> {
    if (!state || phase !== 'playing' || state.finished) return debugSnapshot();
    simulating = true;
    try {
      autoFinish(state, maxSteps);
    } finally {
      simulating = false;
    }
    if (state.finished) {
      finishRun();
    } else if (ui) {
      ui.updateHud(state, hudCtx());
      void scene?.syncState(state, { view: 'play' });
    }
    return debugSnapshot();
  },
  simulate(mode: RogueMode, theme: ThemeId = 'dungeon', opts?: { dateKey?: string; seed?: number }): RogueResult {
    return simulateRogue(mode, theme, opts ?? {});
  },
  dailyInfo,
  starsForScore,
  heroStats,
  activeBuilds,
  rulesList(): unknown {
    return { modes: MODE_DEFS, themes: THEME_DEFS, blessings: BLESSING_DEFS, builds: BUILD_DEFS, skills: SKILL_DEFS, enemyTypes: Object.keys(ENEMY_DEFS) };
  },
};

// ---------------------------------------------------------------------------
// 主循环
// ---------------------------------------------------------------------------

function handleFrame(ts: number): void {
  if (destroyed) return;
  rafId = requestAnimationFrame(handleFrame);
  const dtMs = lastTs > 0 ? Math.min(50, ts - lastTs) : 16.667;
  lastTs = ts;
  const dt = dtMs / 1000;
  const now = ts / 1000;
  if (!scene || !ui || !stage) return;

  if (phase === 'playing' && state) {
    const autoOn = debugAuto || options.autoPlay;
    if (!state.finished && autoOn && !acting) {
      const modal = ui.modalKind();
      if (!modal || modal === 'blessing') {
        autoAcc += dt;
        const interval = debugAuto ? 0.12 : 0.32;
        if (autoAcc >= interval) {
          autoAcc = 0;
          acting = true;
          void autoStepAuto().finally(() => {
            acting = false;
          });
        }
      }
    }
    scene.update(dt, 'play', now);
    ui.syncEnemyBars(scene.getEnemyAnchors(), state.enemies, options.lang);
  } else if (phase === 'paused' && state) {
    scene.update(0, 'play', now);
  } else if (phase === 'result') {
    scene.update(dt, 'result', now);
  } else {
    scene.update(dt, 'menu', now);
  }

  const stats = stage.render(dtMs);
  if (stats.quality !== appEl.dataset.quality) syncQualityDataset(stats.quality);
}

// ---------------------------------------------------------------------------
// 启动 / 关闭
// ---------------------------------------------------------------------------

async function boot(): Promise<void> {
  setBootProgress(0.03, translate('zh', 'boot.wake'));
  platform = createPlatform();
  platform.attachToApp(appEl);
  storage = platform.storage;
  options = mergeWhitelabelOptions(loadOptions(storage), wl.config);
  save = loadSave(storage);
  menuMode = options.mode;
  menuTheme = options.theme;
  appEl.dataset.version = VERSION;
  appEl.dataset.lang = options.lang;
  appEl.dataset.haptics = options.haptics ? '1' : '0';
  appEl.dataset.autotap = options.autoPlay ? '1' : '0';
  appEl.dataset.autofind = options.autoPlay ? '1' : '0';
  appEl.dataset.guide = options.guide ? '1' : '0';
  document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';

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
        scene?.setReducedMotion(reducedMotion);
      });
    } catch {
      /* ignore */
    }
  }

  ui = new RogueUI(
    uiRootEl,
    (key, params) => t(key, params),
    () => options.lang,
  );
  ui.onAction = (act, el) => {
    if (act === 'set-volume') {
      onVolumeInput(el as unknown as HTMLInputElement);
      return;
    }
    handleAct(act, el);
  };
  audio = new RogueAudio();
  audio.selectedBgmUrl = selectedBgmUrl;
  audio.enabled = options.sound;
  audio.volume = options.volume;
  haptics = new Haptics({ enabled: options.haptics, vibrate: guardedVibrate });
  refreshMenu();

  const hints = {
    deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    hardwareConcurrency: typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : undefined,
  };
  viewW = Math.max(1, appEl.clientWidth || window.innerWidth);
  viewH = Math.max(1, appEl.clientHeight || window.innerHeight);
  try {
    stage = createStage3D({
      canvas: canvasEl,
      width: viewW,
      height: viewH,
      quality: options.quality,
      qualityHints: hints,
      theme: 'midnight',
      stylePack: 'natural',
      rig: 'orbit',
      reducedMotion,
      preserveDrawingBuffer: CAPTURE,
      onContextLost: () => {
        ui?.toast(t('toast.contextLost'), 'warn');
      },
      onContextRestored: () => {
        ui?.toast(t('toast.contextRestored'), 'info');
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, t('boot.failed'));
    errors.push(`webgl: ${msg}`);
    return;
  }
  syncQualityDataset();
  setBootProgress(0.1, t('boot.room'));

  const loader = new AssetLoader3D({ renderer: stage.renderer });
  let loaded: Map<string, LoadedAsset>;
  try {
    const tasks = MODEL_IDS.map((id) => ({ id, url: assetUrl(modelUrl(id)), type: 'glb' as const }));
    loaded = await loader.preload(tasks, (p) => {
      setBootProgress(0.12 + p.ratio * 0.64, t('boot.loading', { done: p.loaded, total: p.total }));
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, t('boot.failed'));
    errors.push(`assets: ${msg}`);
    return;
  } finally {
    loader.dispose();
  }

  const glbMap = new Map<string, LoadedGlb>();
  for (const id of MODEL_IDS) {
    const a = loaded.get(id);
    if (a && !(a instanceof Object && 'then' in a) && 'scene' in (a as object)) glbMap.set(id, a as LoadedGlb);
  }
  setBootProgress(0.82, t('boot.hero'));
  try {
    scene = new RogueScene({
      stage,
      assets: glbMap,
      width: viewW,
      height: viewH,
      reducedMotion,
    });
    const initialTheme = displayTheme();
    await scene.setMenu(initialTheme);
    appEl.dataset.theme = initialTheme;
    appEl.dataset.scene = initialTheme;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, t('boot.failed'));
    errors.push(`scene: ${msg}`);
    return;
  }
  setBootProgress(0.9, t('boot.ready'));

  if (CAPTURE) canvasEl.style.touchAction = 'none';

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
  window.addEventListener('keydown', onKeyDown);
  canvasEl.addEventListener('pointerdown', () => unlockAudio());

  platform.fullscreen.subscribe((on) => {
    syncFullscreen(on);
    if (on) void platform?.acquireWakeLock().catch(() => undefined);
  });
  platform.interceptBack(() => {
    const modal = ui?.modalKind();
    if (modal === 'blessing') return false;
    if (modal === 'pause') {
      resumeRun();
      return false;
    }
    if (modal) {
      if (phase === 'paused' && state) ui?.openModal('pause', options, state);
      else ui?.closeModal();
      return false;
    }
    if (phase === 'playing') {
      pauseRun();
      return false;
    }
    if (phase === 'paused') {
      resumeRun();
      return false;
    }
    if (phase === 'result') {
      void enterMenu();
      return false;
    }
    return phase === 'menu';
  });

  window.addEventListener(
    'pointerdown',
    () => {
      unlockAudio();
    },
    { capture: true, once: true },
  );

  void configurePwa();

  setBootProgress(0.94, t('boot.ready'));
  await Promise.race([stage.environmentReady.catch(() => undefined), new Promise<void>((r) => window.setTimeout(r, 2500))]);
  await enterMenu();
  resizeNow();

  const qStart = QS.get('start');
  if (qStart === 'adventure' || qStart === 'daily' || qStart === 'endless') {
    await startRun(qStart, { theme: displayTheme() });
  } else if (qStart === 'auto') {
    await startRun('adventure', { theme: displayTheme() });
    debugAuto = true;
  }

  debug.ready = true;
  (window as unknown as { __rogue3d?: typeof debug }).__rogue3d = debug;
  (window as unknown as { __GAME_DESTROY__?: () => void }).__GAME_DESTROY__ = shutdown;
  (window as unknown as { __G3D_DESTROY__?: () => void }).__G3D_DESTROY__ = shutdown;
  appEl.dataset.ready = '1';

  setBootProgress(1, t('boot.ready'));
  platform.hideSplash();
  if (bootEl) {
    window.setTimeout(() => {
      bootEl.classList.add('is-done');
      window.setTimeout(() => bootEl.remove(), 600);
    }, 80);
  }

  lastTs = 0;
  rafId = requestAnimationFrame(handleFrame);
}

/** 供调试 / 测试清理。 */
function shutdown(): void {
  if (destroyed) return;
  destroyed = true;
  cancelAnimationFrame(rafId);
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
    audio?.dispose();
  } catch {
    /* ignore */
  }
  try {
    appFeel?.dispose();
  } catch {
    /* ignore */
  }
  try {
    ui?.dispose();
  } catch {
    /* ignore */
  }
  delete (window as unknown as { __rogue3d?: unknown }).__rogue3d;
  delete (window as unknown as { __GAME_DESTROY__?: unknown }).__GAME_DESTROY__;
  delete (window as unknown as { __G3D_DESTROY__?: unknown }).__G3D_DESTROY__;
}

window.addEventListener('pagehide', () => {
  try {
    audio?.suspend();
  } catch {
    /* ignore */
  }
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => void boot());
} else {
  void boot();
}
