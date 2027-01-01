// 找物房间（Find It 3D / hidden3d）主控：启动序列 / 主菜单 / 游玩循环 / 拾取判定 / 提示 / 暂停·设置弹层 / 结算 / 存档 / 调试 API。
// 单文件导出（file://）下所有 GLB / 贴图 / 音频经 assetUrl() 解析为内联 data URI。

import './style.css';
import { AssetLoader3D, createStage3D, type LoadedAsset, type LoadedGlb, type Stage3D } from '@games3d/render';
import { createAppFeel, createPlatform, type AppFeel, type WebPlatform } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  HIDDEN_SCENES,
  HINT_SHOW,
  WRONG_PENALTY_SCORE,
  WRONG_PENALTY_TIME,
  createHidden,
  dailyInfo,
  findItem,
  finishHidden,
  foundCount,
  itemDef,
  remainingTargets,
  simulateHidden,
  starsForScore,
  stepHidden,
  useHint,
  type HiddenMode,
  type HiddenResult,
  type HiddenState,
  type SceneId,
} from '@games3d/kernel-hidden3d';
import {
  DEFAULT_OPTIONS,
  MODEL_IDS,
  assetUrl,
  bgmUrl,
  emptySave,
  loadOptions,
  loadSave,
  mergeWhitelabelOptions,
  modelUrl,
  muralTextureUrl,
  recordResult,
  saveData,
  saveOptions,
  type GameOptions,
  type HiddenSave,
} from './options.js';
import { HiddenAudio } from './audio.js';
import { translate } from './i18n.js';
import { HiddenScene, type PickHit } from './scene.js';
import { HiddenUI, type HudModel, type MenuModel, type ResultVM, type TargetVM } from './ui.js';

const VERSION = '1.1.0';
const wl = createWhitelabelRuntime('hidden3d');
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
let save: HiddenSave = emptySave();
let ui: HiddenUI | null = null;
let audio: HiddenAudio | null = null;
let haptics: Haptics | null = null;
let stage: Stage3D | null = null;
let scene: HiddenScene | null = null;
let appFeel: AppFeel | null = null;

let phase: AppPhase = 'boot';
let menuMode: HiddenMode = 'timed';
let menuScene: SceneId = 'attic';
let state: HiddenState | null = null;
let lastResult: HiddenResult | null = null;
let lastOutcome: { newBest: boolean } | null = null;

let rafId = 0;
let lastTs = 0;
let destroyed = false;
let reducedMotion = false;
let resizeQueued = false;
let viewW = 1;
let viewH = 1;
let resultShown = false;
let resultPending = false;
let resultTimer = 0;
let debugAuto = false;
let simulating = false;
let autoFindAcc = 0;
let runToken = 0;
let lastChipKey = '';
let recordingResult = false;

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

function itemName(id: string): string {
  const def = itemDef(id);
  if (!def) return id;
  return options.lang === 'en' ? def.nameEn : def.name;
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
  if (phase === 'menu') audio.startBgm(displayScene());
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
  if (p !== 'result') delete appEl.dataset.result;
}

function displayScene(): SceneId {
  if (phase !== 'boot' && phase !== 'menu' && state) return state.scene;
  if (menuMode === 'daily') return dailyInfo(todayKey()).scene;
  return menuScene;
}

// ---------------------------------------------------------------------------
// 主菜单
// ---------------------------------------------------------------------------

function refreshMenu(): void {
  if (!ui) return;
  const today = todayKey();
  const dInfo = dailyInfo(today);
  const recScene: SceneId = menuMode === 'daily' ? dInfo.scene : menuScene;
  const bestTimed = save.best.timed[recScene];
  const bestZen = save.best.zen[recScene];
  const dailyOk = save.dailyDate === today && save.dailyBest > 0;
  const rec = {
    timed: bestTimed > 0 ? String(bestTimed) : t('rec.none'),
    zen: bestZen > 0 ? String(bestZen) : t('rec.none'),
    daily: dailyOk ? String(save.dailyBest) : t('rec.none'),
    found: `${save.foundTotal} ${t('result.foundUnit')}`.trim(),
  };
  const muralUrls = {
    attic: new URL(assetUrl(muralTextureUrl('attic')), location.href).href,
    toys: new URL(assetUrl(muralTextureUrl('toys')), location.href).href,
    sub: new URL(assetUrl(muralTextureUrl('sub')), location.href).href,
  } as Record<SceneId, string>;
  const model: MenuModel = {
    mode: menuMode,
    scene: menuMode === 'daily' ? dInfo.scene : menuScene,
    dailyScene: dInfo.scene,
    records: rec,
    muralUrls,
  };
  ui.renderMenu(model);
  const sc = displayScene();
  appEl.dataset.mode = menuMode;
  appEl.dataset.scene = sc;
  appEl.dataset.theme = sc;
}

async function ensureScene(sc: SceneId): Promise<void> {
  if (!scene) return;
  await scene.setScene(sc);
}

async function enterMenu(): Promise<void> {
  if (destroyed) return;
  runToken += 1;
  window.clearTimeout(resultTimer);
  resultPending = false;
  resultShown = false;
  recordingResult = false;
  state = null;
  lastResult = null;
  lastOutcome = null;
  debugAuto = false;
  autoFindAcc = 0;
  ui?.setPaused(false);
  ui?.closeModal();
  setAppPhase('menu');
  refreshMenu();
  audio?.resumeBgm();
  const sc = displayScene();
  audio?.startBgm(sc);
  await ensureScene(sc);
  scene?.setTargets(null);
  scene?.setHint(null);
  scene?.setMagnifier(false);
  scene?.resetView();
}

function pickMenuMode(mode: HiddenMode): void {
  if (!( ['timed', 'zen', 'daily'] as readonly string[]).includes(mode)) return;
  menuMode = mode;
  options.mode = mode;
  saveOptions(storage, options);
  playCue('ui-tap', { volume: 0.6 });
  haptic('selection');
  const sc = displayScene();
  void ensureScene(sc).then(() => {
    if (phase === 'menu') {
      refreshMenu();
      audio?.startBgm(sc);
    }
  });
  if (ui) {
    refreshMenu();
  }
}

function pickMenuScene(sc: SceneId): void {
  if (!HIDDEN_SCENES.includes(sc)) return;
  if (menuMode === 'daily') {
    ui?.toast(t('scene.dailyLock'), 'info');
    return;
  }
  menuScene = sc;
  options.scene = sc;
  saveOptions(storage, options);
  playCue('ui-tap', { volume: 0.6 });
  haptic('selection');
  void ensureScene(sc).then(() => {
    if (phase === 'menu') {
      refreshMenu();
      audio?.startBgm(sc);
    }
  });
  if (ui) refreshMenu();
}

// ---------------------------------------------------------------------------
// 游玩生命周期
// ---------------------------------------------------------------------------

function startRun(mode: HiddenMode, opts: { scene?: SceneId } = {}): boolean {
  if (destroyed || !ui) return false;
  runToken += 1;
  const token = runToken;
  window.clearTimeout(resultTimer);
  resultPending = false;
  resultShown = false;
  recordingResult = false;
  lastResult = null;
  lastOutcome = null;
  debugAuto = false;
  autoFindAcc = 0;
  lastChipKey = '';
  ui.setPaused(false);
  ui.closeModal();

  const today = todayKey();
  const useScene: SceneId = mode === 'daily' ? dailyInfo(today).scene : opts.scene && HIDDEN_SCENES.includes(opts.scene) ? opts.scene : menuScene;
  const next = createHidden(mode, useScene, mode === 'daily' ? { dateKey: today } : {});
  state = next;
  setAppPhase('playing');
  ui.renderPlayShell();
  const vm: TargetVM[] = next.targets.map((tg) => ({ id: tg.id, name: itemName(tg.id), found: tg.found }));
  ui.renderTargets(vm, null);
  lastChipKey = `|`;
  appEl.dataset.mode = next.mode;
  appEl.dataset.scene = next.scene;
  appEl.dataset.theme = next.scene;
  audio?.resumeBgm();
  audio?.startBgm(next.scene);
  updateHud(true);
  playCue('ui-confirm', { volume: 0.8 });
  haptic('light');

  void (async () => {
    if (!scene) return;
    await scene.setScene(next.scene);
    if (destroyed || token !== runToken || state !== next || !scene) return;
    scene.setMagnifier(options.magnifier);
    scene.resetView();
    scene.setTargets(next.targets);
    if (next.hintTargetId) scene.setHint(next.hintTargetId, next.hintShow);
    updateHud(true);
  })();
  return true;
}

function pauseRun(): void {
  if (phase !== 'playing' || !state || state.finished || !ui) return;
  setAppPhase('paused');
  ui.setPaused(true);
  playCue('ui-tap', { volume: 0.6 });
  haptic('selection');
}

function resumeRun(): void {
  if (phase !== 'paused' || !ui) return;
  ui.setPaused(false);
  ui.closeModal();
  setAppPhase('playing');
  playCue('ui-tap', { volume: 0.6 });
}

function restartRun(): void {
  if (!state) return;
  startRun(state.mode, { scene: state.scene });
}

function quitToResult(): void {
  if (!state || state.finished || (phase !== 'playing' && phase !== 'paused')) return;
  const r = finishHidden(state, 'quit');
  completeRun(r);
}

function completeRun(result: HiddenResult): void {
  if (recordingResult) return;
  recordingResult = true;
  const rec = recordResult(save, result);
  save = rec.save;
  saveData(storage, save);
  lastOutcome = { newBest: rec.newBest };
  lastResult = result;
  debugAuto = false;
  scene?.setHint(null);
  if (result.reason === 'complete') {
    playCue('win', { volume: 0.9 });
    haptic('success');
  } else if (result.reason === 'timeout') {
    playCue('timeup', { volume: 0.85 });
    playCue('lose', { volume: 0.6 });
    haptic('error');
  } else {
    playCue('ui-cancel', { volume: 0.7 });
  }
  scheduleResult(result);
}

function scheduleResult(result: HiddenResult): void {
  resultPending = true;
  window.clearTimeout(resultTimer);
  const delay = result.reason === 'quit' ? 260 : 820;
  resultTimer = window.setTimeout(() => {
    if (destroyed || !resultPending) return;
    showResult(result);
  }, delay);
}

function resultRows(r: HiddenResult): { label: string; value: string }[] {
  return [
    { label: t('result.score'), value: String(r.score) },
    { label: t('result.found'), value: `${r.found} / ${r.total}` },
    { label: t('result.time'), value: `${r.elapsed.toFixed(1)}${t('result.timeUnit')}` },
    { label: t('result.combo'), value: `${r.maxCombo}${t('result.times')}` },
    { label: t('result.miss'), value: `${r.misses}${t('result.times')}` },
    { label: t('result.hints'), value: `${r.hintsUsed}${t('result.times')}` },
  ];
}

function buildResultVM(r: HiddenResult): ResultVM {
  const won = r.reason === 'complete' && r.won;
  const kicker = r.reason === 'complete' ? t('result.kickerWin') : r.reason === 'timeout' ? t('result.kickerTimeout') : t('result.kickerQuit');
  const title = r.reason === 'complete' ? t('result.titleWin') : r.reason === 'timeout' ? t('result.titleTimeout') : t('result.titleQuit');
  return {
    mode: r.mode,
    scene: r.scene,
    kicker,
    title,
    stars: r.reason === 'quit' ? 0 : r.stars,
    rows: resultRows(r),
    newBest: !!lastOutcome?.newBest,
    newBestLabel: t('result.newBest'),
    canNext: won && r.mode !== 'daily',
    won,
    reason: r.reason,
  };
}

function showResult(r: HiddenResult): void {
  if (!ui) return;
  resultPending = false;
  resultShown = true;
  setAppPhase('result');
  appEl.dataset.result = r.reason;
  const vm = buildResultVM(r);
  ui.showResult(vm);
  scene?.setHint(null);
  scene?.setMagnifier(false);
  if (vm.stars > 0) playCue('star', { volume: 0.7 });
  const msg = `${vm.title} ${t('result.score')} ${r.score} · ${t('a11y.stars', { n: vm.stars })}`;
  ui.announce(msg);
  playCue('ui-confirm', { volume: 0.5 });
}

// ---------------------------------------------------------------------------
// 拾取 / 提示 / 失误
// ---------------------------------------------------------------------------

function pickReasonText(reason: string | undefined): string {
  if (reason === 'empty' || reason === 'no-target') return t('toast.hintEmpty');
  return t('toast.hintCooldown', { s: 1 });
}

function markHintCleared(): void {
  scene?.setHint(null);
  if (state) ui?.syncTargets(state.targets, state.hintTargetId);
  lastChipKey = '';
}

function resolvePick(hit: PickHit | null, clientX: number, clientY: number): void {
  if (destroyed || !ui || !state || phase !== 'playing' || state.finished) return;
  if (ui.modalKind()) return;
  const s = state;
  if (!hit) {
    const out = findItem(s, null);
    afterMiss(!!out.finished, clientX, clientY, false);
    return;
  }
  const out = findItem(s, hit.itemId);
  if (out.ok && out.hit === 'found' && out.id) {
    const id = out.id;
    scene?.markFound(id, true);
    const anchor = scene?.projectItem(id) ?? { x: clientX, y: clientY, visible: true };
    ui.syncTargets(s.targets, s.hintTargetId);
    lastChipKey = `${s.foundOrder.join(',')}|${s.hintTargetId ?? ''}`;
    if (s.hintTargetId === null) scene?.setHint(null);
    const pts = out.points ?? 0;
    ui.floatText(anchor.x, anchor.y - 14, t('float.found', { n: pts }), 'found');
    if ((out.streak ?? 0) > 0) {
      ui.floatText(anchor.x, anchor.y - 44, t('float.combo', { n: Math.min(s.combo, 5) }), 'combo');
    }
    playCue('gem', { volume: 0.85 });
    if ((out.streak ?? 0) > 0) playCue('crit', { volume: 0.7 });
    haptic(out.streak && out.streak > 0 ? 'success' : 'light');
    ui.announce(`${t('hud.found')} ${itemName(id)} · ${s.score}`);
    updateHud(true);
    if (out.finished) {
      completeRun(s.result ?? finishHidden(s, 'complete'));
    }
  } else if (out.hit === 'duplicate') {
    playCue('deny', { volume: 0.45 });
    ui.floatText(clientX, clientY - 22, t('float.dup'), 'combo');
  } else if (out.hit === 'wrong') {
    afterMiss(!!out.finished, clientX, clientY, true);
  }
}

function afterMiss(finished: boolean, x: number, y: number, _itemHit: boolean): void {
  if (!ui || !state) return;
  const s = state;
  scene?.wrongFeedback(x, y);
  ui.syncTargets(s.targets, s.hintTargetId);
  lastChipKey = `${s.foundOrder.join(',')}|${s.hintTargetId ?? ''}`;
  ui.floatText(x, y - 14, t('float.miss', { n: WRONG_PENALTY_SCORE }), 'miss');
  if (s.timeLimit > 0) ui.floatText(x, y - 44, t('float.time', { s: WRONG_PENALTY_TIME }), 'miss');
  playCue('deny', { volume: 0.7 });
  haptic('error');
  ui.announce(t('float.miss', { n: WRONG_PENALTY_SCORE }));
  updateHud(true);
  if (finished) completeRun(s.result ?? finishHidden(s, 'timeout'));
}

function doHint(): void {
  if (!ui || !state || phase !== 'playing' || state.finished || ui.modalKind()) return;
  const s = state;
  const out = useHint(s);
  if (!out.ok) {
    ui.pulseHintDeny();
    playCue('deny', { volume: 0.5 });
    if (out.reason === 'cooldown' && typeof out.cooldown === 'number') {
      ui.toast(t('toast.hintCooldown', { s: Math.ceil(out.cooldown) }), 'warn');
    } else {
      ui.toast(pickReasonText(out.reason), 'warn');
    }
    return;
  }
  const id = out.targetId ?? null;
  scene?.setHint(id, HINT_SHOW);
  ui.syncTargets(s.targets, s.hintTargetId);
  lastChipKey = `${s.foundOrder.join(',')}|${s.hintTargetId ?? ''}`;
  if (id) {
    const anchor = scene?.projectItem(id);
    if (anchor) ui.floatText(anchor.x, anchor.y - 26, t('float.hint'), 'hint');
    ui.announce(t('a11y.hintPop', { name: itemName(id) }));
  }
  ui.toast(t('toast.hintUsed'), 'info');
  playCue('layer', { volume: 0.8 });
  haptic('light');
  updateHud(true);
}

function setHudMagnifier(on: boolean): void {
  if (!scene) return;
  scene.setMagnifier(on);
  playCue('ui-tap', { volume: 0.6 });
  haptic('selection');
  updateHud(true);
}

function updateHud(force = false): void {
  if (!ui || !state) return;
  const s = state;
  const chipKey = `${s.foundOrder.join(',')}|${s.hintTargetId ?? ''}`;
  if (force || chipKey !== lastChipKey) {
    lastChipKey = chipKey;
    ui.syncTargets(s.targets, s.hintTargetId);
  }
  const timeLeft = s.timeLimit > 0 ? s.timeLeft : null;
  const timeText = timeLeft === null
    ? `${Math.floor(s.elapsed / 60)}:${String(Math.floor(s.elapsed % 60)).padStart(2, '0')}`
    : timeLeft <= 10
      ? timeLeft.toFixed(1)
      : String(Math.ceil(timeLeft));
  const m: HudModel = {
    mode: s.mode,
    sceneLabel: t(`scene.${s.scene}.name`),
    score: s.score,
    combo: s.combo,
    timeLeft,
    timeText,
    elapsed: s.elapsed,
    found: foundCount(s),
    total: s.targets.length,
    hintsLeft: s.hintsLeft,
    hintCooldown: s.hintCooldown,
    hintShow: s.hintShow,
    magnifier: scene?.isMagnifier() ?? false,
    autoFind: debugAuto || options.autoFind,
  };
  ui.updateHud(m);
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
  const noSw = location.search.includes('nosw=1') || location.search.includes('probe=1') || location.port === '5184';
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
// 动作分发
// ---------------------------------------------------------------------------

function handleAct(act: string, el: HTMLElement): void {
  if (destroyed || !ui) return;
  unlockAudio();
  switch (act) {
    case 'pick-mode': {
      const m = el.dataset.mode as HiddenMode | undefined;
      if (m === 'timed' || m === 'zen' || m === 'daily') pickMenuMode(m);
      break;
    }
    case 'pick-scene': {
      const sc = el.dataset.scene as SceneId | undefined;
      if (sc) pickMenuScene(sc);
      break;
    }
    case 'start': {
      if (phase !== 'menu') break;
      startRun(menuMode, { scene: displayScene() });
      break;
    }
    case 'fullscreen': {
      toggleFullscreen();
      break;
    }
    case 'settings': {
      playCue('ui-tap', { volume: 0.6 });
      ui.openModal('settings');
      break;
    }
    case 'open-settings': {
      playCue('ui-tap', { volume: 0.6 });
      ui.openModal('settings');
      break;
    }
    case 'close-modal': {
      playCue('ui-cancel', { volume: 0.6 });
      if (phase === 'paused') ui.openModal('pause');
      else ui.closeModal();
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
      playCue('ui-cancel', { volume: 0.7 });
      quitToResult();
      break;
    }
    case 'hint': {
      doHint();
      break;
    }
    case 'toggle-magnifier': {
      const inSettings = !!el.closest('[data-modal="settings"]');
      if (inSettings) {
        options.magnifier = !options.magnifier;
        applyOptions(true);
        playCue('ui-tap', { volume: 0.6 });
      } else if (phase === 'playing' && state && !state.finished) {
        setHudMagnifier(!(scene?.isMagnifier() ?? false));
      }
      break;
    }
    case 'next': {
      if (phase !== 'result' || !lastResult) break;
      playCue('ui-confirm', { volume: 0.8 });
      const idx = HIDDEN_SCENES.indexOf(lastResult.scene);
      const nextScene = HIDDEN_SCENES[(idx + 1) % HIDDEN_SCENES.length] ?? 'attic';
      const nextMode: HiddenMode = lastResult.mode === 'daily' ? 'timed' : lastResult.mode;
      startRun(nextMode, { scene: nextScene });
      break;
    }
    case 'again': {
      if (phase !== 'result' || !lastResult) break;
      playCue('ui-confirm', { volume: 0.8 });
      startRun(lastResult.mode, { scene: lastResult.scene });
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
    case 'toggle-autotap': {
      options.autoFind = !options.autoFind;
      applyOptions(true);
      playCue('ui-tap', { volume: 0.6 });
      if (phase === 'playing') ui.toast(t(options.autoFind ? 'toast.autoOn' : 'toast.autoOff'), 'info');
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
        if (ui) ui.updateSettings(options);
      }
      break;
    }
    case 'set-lang': {
      const l = el.dataset.value;
      if (l === 'zh' || l === 'en') {
        const changed = options.lang !== l;
        options.lang = l;
        applyOptions(true);
        if (changed && phase === 'playing' && state && ui) {
          ui.renderPlayShell();
          const vm: TargetVM[] = state.targets.map((tg) => ({ id: tg.id, name: itemName(tg.id), found: tg.found }));
          ui.renderTargets(vm, state.hintTargetId);
          lastChipKey = '';
          updateHud(true);
        }
        playCue('ui-tap', { volume: 0.6 });
      }
      break;
    }
    default:
      break;
  }
}

function applyOptions(persist: boolean): void {
  if (!ui) return;
  if (persist) saveOptions(storage, options);
  document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';
  appEl.dataset.lang = options.lang;
  appEl.dataset.haptics = options.haptics ? '1' : '0';
  appEl.dataset.autotap = options.autoFind ? '1' : '0';
  appEl.dataset.autofind = options.autoFind ? '1' : '0';
  audio?.setEnabled(options.sound);
  audio?.setVolume(options.volume);
  haptics?.setEnabled(options.haptics);
  ui.updateSettings(options);
  if (phase === 'menu') refreshMenu();
  else if (phase === 'result' && lastResult) showResult(lastResult);
  else if (phase === 'playing' || phase === 'paused') updateHud(true);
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
    if (phase === 'paused') {
      if (modal === 'settings') ui.openModal('pause');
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
  if ((code === 'Space' || code === 'KeyH') && phase === 'playing' && !ui.modalKind()) {
    e.preventDefault();
    if (!e.repeat) doHint();
    return;
  }
  if (code === 'KeyM' && phase === 'playing' && !ui.modalKind()) {
    e.preventDefault();
    if (!e.repeat) setHudMagnifier(!(scene?.isMagnifier() ?? false));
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
// 调试 / 验收 API（window.__hidden3d）
// ---------------------------------------------------------------------------

function debugSnapshot(): Record<string, unknown> {
  const s = state;
  const w = scene?.debugWorld() ?? {};
  const dstat = scene?.debugStats();
  return {
    version: VERSION,
    wl: { active: wl.config !== null, source: wl.source },
    phase,
    screen: phase,
    modal: ui?.modalKind() ?? null,
    mode: s?.mode ?? menuMode,
    scene: s?.scene ?? displayScene(),
    auto: debugAuto || options.autoFind,
    magnifier: scene?.isMagnifier() ?? false,
    targets: s ? s.targets.map((tg) => ({ id: tg.id, name: itemName(tg.id), found: tg.found })) : [],
    found: s ? foundCount(s) : 0,
    total: s?.targets.length ?? 0,
    score: s?.score ?? 0,
    combo: s?.combo ?? 0,
    maxCombo: s?.maxCombo ?? 0,
    misses: s?.misses ?? 0,
    timeLeft: s?.timeLeft ?? 0,
    elapsed: s?.elapsed ?? 0,
    hintCooldown: s?.hintCooldown ?? 0,
    hintShow: s?.hintShow ?? 0,
    hintTargetId: s?.hintTargetId ?? null,
    hintsLeft: s?.hintsLeft ?? 0,
    options: { ...options },
    stats: (scene?.debugStats() ?? {}) as unknown as Record<string, unknown>,
    world: w,
    stage: {
      calls: Number(dstat?.calls ?? (w as { calls?: number }).calls ?? 0),
      triangles: Number(dstat?.triangles ?? (w as { triangles?: number }).triangles ?? 0),
      textures: Number(dstat?.textures ?? (w as { textures?: number }).textures ?? 0),
      geometries: Number(dstat?.geometries ?? 0),
      quality: dstat?.quality ?? stage?.getStats().quality ?? '',
      dpr: stage?.getStats().dpr ?? 0,
      postfx: stage?.getStats().postfx ?? false,
      flags: stage?.getStats().postfxState?.flags ?? null,
      theme: s?.scene ?? displayScene(),
    },
    save: JSON.parse(JSON.stringify(save)) as HiddenSave,
    result: lastResult,
    newBest: !!lastOutcome?.newBest,
    resultShown,
    canNext: phase === 'result' && !!lastResult && lastResult.reason === 'complete' && lastResult.won && lastResult.mode !== 'daily',
  };
}

function debugAutoFind(maxSteps = 30): Record<string, unknown> {
  if (!state || !ui || phase !== 'playing' || state.finished) return debugSnapshot();
  const sceneId = state.scene;
  const w = scene?.debugWorld() as { scene?: string; instances?: number } | undefined;
  if (!w || w.scene !== sceneId || (w.instances ?? 0) <= 0) return debugSnapshot();
  const steps = Math.max(1, Math.min(60, Math.floor(maxSteps)));
  for (let i = 0; i < steps; i += 1) {
    if (!state || state.finished || phase !== 'playing') break;
    const rem = remainingTargets(state);
    const next = rem[0];
    if (!next) break;
    const anchor = scene?.projectItem(next.id) ?? { x: viewW / 2, y: viewH / 2, visible: true };
    const hit: PickHit = { itemId: next.id, x: anchor.x, y: anchor.y, point: [0, 0, 0] };
    state.elapsed += 0.2;
    resolvePick(hit, anchor.x, anchor.y);
  }
  return debugSnapshot();
}

function debugRules(): Record<string, unknown> {
  return {
    mode: state?.mode ?? menuMode,
    scene: state?.scene ?? displayScene(),
    timeLimit: state?.timeLimit ?? 0,
    scoreMult: state?.scoreMult ?? 1,
    targets: state?.targets.map((tg) => tg.id) ?? [],
    stars: state ? starsForScore(state.mode, state.score) : 0,
    hintShow: HINT_SHOW,
  };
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
  get bgmLog(): SceneId[] {
    return audio?.bgmLog ?? [];
  },
  get phase(): AppPhase {
    return phase;
  },
  get mode(): HiddenMode {
    return state?.mode ?? menuMode;
  },
  get scene(): SceneId {
    return state?.scene ?? displayScene();
  },
  get auto(): boolean {
    return debugAuto || options.autoFind;
  },
  setAuto(on: boolean): void {
    debugAuto = on === true;
    appEl.dataset.autotap = this.auto ? '1' : '0';
  },
  setVolume(v: number): void {
    options.volume = clamp(v, 0, 1);
    audio?.setVolume(options.volume);
    ui?.updateSettings(options);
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
  start(mode: HiddenMode = 'timed', sc?: SceneId): boolean {
    if ((['timed', 'zen', 'daily'] as readonly string[]).includes(mode)) menuMode = mode;
    if (sc && HIDDEN_SCENES.includes(sc) && mode !== 'daily') menuScene = sc;
    return startRun(mode, { scene: sc ?? menuScene });
  },
  async pickMode(mode: HiddenMode): Promise<void> {
    pickMenuMode(mode);
  },
  async pickScene(sc: SceneId): Promise<void> {
    pickMenuScene(sc);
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
  find(itemId: string): Record<string, unknown> {
    const anchor = scene?.projectItem(itemId) ?? { x: viewW / 2, y: viewH / 2, visible: true };
    resolvePick({ itemId, x: anchor.x, y: anchor.y, point: [0, 0, 0] }, anchor.x, anchor.y);
    return debugSnapshot();
  },
  miss(): Record<string, unknown> {
    resolvePick(null, Math.round(viewW * 0.5), Math.round(viewH * 0.42));
    return debugSnapshot();
  },
  hint(): Record<string, unknown> {
    doHint();
    return debugSnapshot();
  },
  setMagnifier(on: boolean): void {
    setHudMagnifier(on === true);
  },
  autoFind(maxSteps = 30): Record<string, unknown> {
    return debugAutoFind(maxSteps);
  },
  simulate(mode: HiddenMode, sc: SceneId = 'attic', dateKey?: string): HiddenResult {
    return simulateHidden(mode, sc, dateKey ? { dateKey } : {});
  },
  dailyInfo,
  starsForScore,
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
    const s = state;
    if (!s.finished) {
      const auto = debugAuto || options.autoFind;
      if (auto && !ui.modalKind()) {
        autoFindAcc += dt;
        let guard = 0;
        while (autoFindAcc >= 0.55 && guard < 3 && !s.finished && phase === 'playing') {
          guard += 1;
          autoFindAcc -= 0.55;
          const next = remainingTargets(s)[0];
          if (!next) break;
          const anchor = scene.projectItem(next.id) ?? { x: viewW / 2, y: viewH / 2, visible: true };
          resolvePick({ itemId: next.id, x: anchor.x, y: anchor.y, point: [0, 0, 0] }, anchor.x, anchor.y);
        }
      }
      if (!s.finished) {
        const st = stepHidden(s, dt);
        if (st.hintExpired) {
          markHintCleared();
          updateHud(true);
        }
        if (st.timeUp) {
          completeRun(s.result ?? finishHidden(s, 'timeout'));
        }
      }
      updateHud();
    }
    scene.update(dt, 'play', now);
  } else if (phase === 'paused' && state) {
    scene.update(0, 'play', now);
  } else if (phase === 'result' && state) {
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
  menuScene = options.scene;
  appEl.dataset.version = VERSION;
  appEl.dataset.lang = options.lang;
  appEl.dataset.haptics = options.haptics ? '1' : '0';
  appEl.dataset.autotap = options.autoFind ? '1' : '0';
  appEl.dataset.autofind = options.autoFind ? '1' : '0';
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

  ui = new HiddenUI(uiRootEl, {
    t: (key, params) => t(key, params),
    lang: () => options.lang,
    onAct: (act, el) => handleAct(act, el),
    assetUrl: (u) => assetUrl(u),
  });
  audio = new HiddenAudio();
  audio.selectedBgmUrl = selectedBgmUrl;
  audio.enabled = options.sound;
  audio.volume = options.volume;
  haptics = new Haptics({ enabled: options.haptics, vibrate: guardedVibrate });
  ui.updateSettings(options);
  refreshMenu();

  uiRootEl.addEventListener('input', (e) => {
    const target = e.target as HTMLInputElement | null;
    if (!target || target.dataset.set !== 'volume') return;
    options.volume = clamp(Number(target.value) / 100, 0, 1);
    saveOptions(storage, options);
    audio?.setVolume(options.volume);
  });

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
    setBootProgress(1, translate(options.lang, 'error.webgl'));
    errors.push(`webgl: ${msg}`);
    return;
  }
  syncQualityDataset();
  setBootProgress(0.1, t('boot.loading'));

  const loader = new AssetLoader3D({ renderer: stage.renderer });
  let loaded: Map<string, LoadedAsset>;
  try {
    const tasks = MODEL_IDS.map((id) => ({ id, url: assetUrl(modelUrl(id)), type: 'glb' as const }));
    loaded = await loader.preload(tasks, (p) => {
      setBootProgress(0.1 + p.ratio * 0.66, t('boot.assets', { done: p.loaded, total: p.total }));
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, t('boot.error', { msg }));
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
  try {
    scene = new HiddenScene({
      stage,
      assets: glbMap,
      width: viewW,
      height: viewH,
      reducedMotion,
    });
    scene.onPick = (hit, x, y) => {
      unlockAudio();
      resolvePick(hit, x, y);
    };
    const initialScene = displayScene();
    await scene.setScene(initialScene, true);
    appEl.dataset.theme = initialScene;
    appEl.dataset.scene = initialScene;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, t('boot.error', { msg }));
    errors.push(`scene: ${msg}`);
    return;
  }
  setBootProgress(0.86, t('boot.loading'));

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
    if (ui?.modalKind() === 'pause') {
      resumeRun();
      return false;
    }
    if (ui?.modalKind()) {
      if (phase === 'paused') ui.openModal('pause');
      else ui.closeModal();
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
  if (qStart === 'timed' || qStart === 'zen' || qStart === 'daily') {
    startRun(qStart, { scene: menuScene });
  } else if (qStart === 'auto') {
    startRun('timed', { scene: menuScene });
    debugAuto = true;
  }

  debug.ready = true;
  (window as unknown as { __hidden3d?: typeof debug }).__hidden3d = debug;
  (window as unknown as { __GAME_DESTROY__?: () => void }).__GAME_DESTROY__ = shutdown;
  (window as unknown as { __G3D_DESTROY__?: () => void }).__G3D_DESTROY__ = shutdown;
  appEl.dataset.ready = '1';

  setBootProgress(1, t('boot.ready'));
  platform.hideSplash();
  if (bootEl) {
    setTimeout(() => {
      bootEl.classList.add('is-done');
      setTimeout(() => bootEl.remove(), 600);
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
  window.clearTimeout(resultTimer);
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
  delete (window as unknown as { __hidden3d?: unknown }).__hidden3d;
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