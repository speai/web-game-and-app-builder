// 放置小矿（Idle Mine 3D）主控：启动序列 / 主菜单 / 游玩循环 / 升级 / 暂停·设置·离线弹层 / 结算 / 存档 / 调试 API。
// 单文件导出（file://）下所有 GLB / 贴图 / 音频经 assetUrl() 解析为内联 data URI。

import './style.css';
import { AssetLoader3D, createStage3D, type LoadedAsset, type LoadedGlb, type Stage3D } from '@games3d/render';
import { createAppFeel, createPlatform, type AppFeel, type WebPlatform } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  MINE_THEMES,
  UPGRADES,
  UPGRADE_IDS,
  autoRate,
  buyBest,
  buyUpgrade,
  canBuy,
  clickPower,
  createMine,
  critChance,
  dailyTheme,
  finishMine,
  offlineGain,
  progressOf,
  restoreMine,
  simulateRun,
  starsFor,
  stepMine,
  tap,
  upgradeCost,
  type MineMode,
  type MineProgress,
  type MineResult,
  type MineState,
  type MineTheme,
  type UpgradeId,
} from '@games3d/kernel-idle-mine3d';
import {
  DEFAULT_OPTIONS,
  MODEL_IDS,
  assetUrl,
  caveTextureUrl,
  emptySave,
  gemTextureUrl,
  loadOptions,
  loadSave,
  mergeWhitelabelOptions,
  modelUrl,
  recordResult,
  saveData,
  saveOptions,
  wallNormalUrl,
  wallTextureUrl,
  type GameOptions,
  type IdleSave,
} from './options.js';
import { MineAudio } from './audio.js';
import { translate } from './i18n.js';
import { MineScene } from './scene.js';
import { MineUI, type HudModel, type MenuModel, type OfflineVM, type ResultVM, type UpgradeVM } from './ui.js';

const VERSION = '1.1.0';
const wl = createWhitelabelRuntime('idle-mine3d');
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
let save: IdleSave = emptySave();
let ui: MineUI | null = null;
let audio: MineAudio | null = null;
let haptics: Haptics | null = null;
let stage: Stage3D | null = null;
let scene: MineScene | null = null;
let appFeel: AppFeel | null = null;

let phase: AppPhase = 'boot';
let menuMode: MineMode = 'mine';
let menuTheme: MineTheme = 'crystal';
let state: MineState | null = null;
let lastResult: MineResult | null = null;
let lastOutcome: { newBestDepth: boolean; newBestOre: boolean; newBestRush: boolean; newDailyBest: boolean } | null = null;
let pendingOffline: { gain: ReturnType<typeof offlineGain>; progress: MineProgress } | null = null;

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
let autoTapAcc = 0;
let saveAcc = 0;
let runToken = 0;
let themeSeq = 0;
let lastDepthShown = 0;
let lastUpgradeToast = '';
let offlineChecked = false;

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

const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

function fmt(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const v = Math.max(0, n);
  if (v < 1000) return String(Math.floor(v));
  const tier = Math.min(SUFFIX.length - 1, Math.floor(Math.log10(v) / 3));
  const scaled = v / Math.pow(1000, tier);
  const digits = scaled < 10 ? 2 : scaled < 100 ? 1 : 0;
  return `${scaled.toFixed(digits)}${SUFFIX[tier]}`;
}

function fmtDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return t('offline.hours', { h, m });
  if (m > 0) return t('offline.minutes', { m });
  return t('offline.seconds', { s });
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
  const th = displayTheme();
  if (phase === 'menu') audio.startBgm(th);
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

function displayTheme(): MineTheme {
  if (phase !== 'boot' && phase !== 'menu' && state) return state.theme;
  if (menuMode === 'daily') return dailyTheme(todayKey());
  return menuTheme;
}

function stampLastSeen(): void {
  save.lastSeenAt = Date.now();
  saveData(storage, save);
}

// ---------------------------------------------------------------------------
// 主题切换
// ---------------------------------------------------------------------------

async function ensureTheme(theme: MineTheme): Promise<void> {
  if (!scene) return;
  const seq = ++themeSeq;
  appEl.dataset.theme = theme;
  try {
    await scene.setTheme(theme);
  } catch (err) {
    errors.push(`theme: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (seq !== themeSeq) return;
  if (phase === 'menu') audio?.startBgm(displayTheme());
}

// ---------------------------------------------------------------------------
// 主菜单
// ---------------------------------------------------------------------------

function refreshMenu(): void {
  if (!ui) return;
  const today = todayKey();
  const shownTheme: MineTheme = menuMode === 'daily' ? dailyTheme(today) : menuTheme;
  const rec = {
    bestDepth: save.bestDepth > 0 ? `${save.bestDepth} ${t('result.depthUnit')}` : t('menu.noRecord'),
    bestOre: save.bestOre > 0 ? fmt(save.bestOre) : t('menu.noRecord'),
    rushBest: save.rushBest > 0 ? fmt(save.rushBest) : t('menu.noRecord'),
    dailyBest: save.dailyDate === today && save.dailyBest > 0 ? fmt(save.dailyBest) : t('menu.noRecord'),
  };
  const model: MenuModel = {
    mode: menuMode,
    theme: shownTheme,
    hasProgress: save.progress !== null,
    records: rec,
    gemUrls: {
      crystal: new URL(assetUrl(gemTextureUrl('crystal')), location.href).href,
      gold: new URL(assetUrl(gemTextureUrl('gold')), location.href).href,
      lava: new URL(assetUrl(gemTextureUrl('lava')), location.href).href,
    },
  };
  ui.renderMenu(model);
  appEl.dataset.mode = menuMode;
  appEl.dataset.theme = shownTheme;
}

async function enterMenu(): Promise<void> {
  if (destroyed) return;
  runToken += 1;
  window.clearTimeout(resultTimer);
  resultPending = false;
  resultShown = false;
  state = null;
  lastResult = null;
  lastOutcome = null;
  debugAuto = false;
  autoTapAcc = 0;
  ui?.setPaused(false);
  ui?.closeModal();
  setAppPhase('menu');
  refreshMenu();
  audio?.resumeBgm();
  audio?.startBgm(displayTheme());
  await ensureTheme(displayTheme());
}

async function pickMenuMode(mode: MineMode): Promise<void> {
  if (!(MINE_THEMES as readonly string[]).includes(mode) && !['mine', 'rush', 'daily'].includes(mode)) return;
  menuMode = mode;
  playCue('ui-tap', { volume: 0.6 });
  haptic('selection');
  const th = displayTheme();
  await ensureTheme(th);
  if (phase === 'menu') {
    refreshMenu();
    audio?.startBgm(th);
  }
}

async function pickMenuTheme(theme: MineTheme): Promise<void> {
  if (!MINE_THEMES.includes(theme)) return;
  if (menuMode === 'daily') {
    ui?.toast(t('mode.daily.short'), 'info');
    return;
  }
  menuTheme = theme;
  options.theme = theme;
  saveOptions(storage, options);
  playCue('ui-tap', { volume: 0.6 });
  haptic('selection');
  await ensureTheme(theme);
  refreshMenu();
}

// ---------------------------------------------------------------------------
// 游玩生命周期
// ---------------------------------------------------------------------------

function startRun(mode: MineMode, opts: { fresh?: boolean; theme?: MineTheme } = {}): boolean {
  if (destroyed || !ui) return false;
  runToken += 1;
  window.clearTimeout(resultTimer);
  resultPending = false;
  resultShown = false;
  lastResult = null;
  lastOutcome = null;
  debugAuto = false;
  autoTapAcc = 0;
  saveAcc = 0;
  lastUpgradeToast = '';
  ui.setPaused(false);
  ui.closeModal();

  let next: MineState;
  let theme: MineTheme;
  if (mode === 'mine') {
    if (opts.fresh) {
      save.progress = null;
    }
    if (save.progress) {
      if (opts.theme && opts.theme !== save.progress.theme && MINE_THEMES.includes(opts.theme)) {
        save.progress = { ...save.progress, theme: opts.theme };
      }
      next = restoreMine(save.progress);
    } else {
      theme = opts.theme && MINE_THEMES.includes(opts.theme) ? opts.theme : menuTheme;
      next = createMine({ mode: 'mine', theme });
    }
    save.progress = progressOf(next);
    saveData(storage, save);
  } else if (mode === 'rush') {
    theme = opts.theme && MINE_THEMES.includes(opts.theme) ? opts.theme : menuTheme;
    next = createMine({ mode: 'rush', theme });
  } else {
    next = createMine({ mode: 'daily', dateKey: todayKey() });
  }
  state = next;
  lastDepthShown = next.depth;
  setAppPhase('playing');
  ui.renderPlayShell();
  appEl.dataset.mode = next.mode;
  appEl.dataset.theme = next.theme;
  audio?.resumeBgm();
  audio?.startBgm(next.theme);
  void ensureTheme(next.theme);
  updateHud(true);
  playCue('ui-confirm', { volume: 0.8 });
  haptic('light');
  return true;
}

function pauseRun(): void {
  if (phase !== 'playing' || !state || !ui) return;
  setAppPhase('paused');
  ui.setPaused(true);
  audio?.holdBgm();
  if (state.mode === 'mine') {
    save.progress = progressOf(state);
  }
  stampLastSeen();
  haptic('selection');
}

function resumeRun(): void {
  if (phase !== 'paused' || !ui) return;
  ui.setPaused(false);
  ui.closeModal();
  setAppPhase('playing');
  audio?.resumeBgm();
  lastTs = 0;
  playCue('ui-confirm', { volume: 0.7 });
  haptic('selection');
}

function restartRun(): void {
  if (!state) return;
  const mode = state.mode;
  if (mode === 'mine') {
    save.progress = null;
    saveData(storage, save);
    startRun('mine', { fresh: true, theme: state.theme });
  } else {
    startRun(mode, { theme: state.theme });
  }
}

function quitToResult(): void {
  if (!state || !ui) return;
  if (state.mode === 'mine' && !state.finished) save.progress = progressOf(state);
  const result = finishMine(state, true);
  completeRun(result, true);
}

function completeRun(result?: MineResult | null, alreadyRecorded = false): void {
  if (!state || !ui) return;
  const r = result ?? state.result ?? finishMine(state);
  if (alreadyRecorded) {
    lastResult = r;
  } else {
    if (r.mode === 'mine' && !r.quit) {
      save.progress = progressOf(state);
    }
    const outcome = recordResult(save, r);
    save = outcome.save;
    lastOutcome = {
      newBestDepth: outcome.newBestDepth,
      newBestOre: outcome.newBestOre,
      newBestRush: outcome.newBestRush,
      newDailyBest: outcome.newDailyBest,
    };
    save.lastSeenAt = Date.now();
    saveData(storage, save);
    lastResult = r;
  }
  if (alreadyRecorded) {
    // quit 路径：保存进度与 lastSeenAt，不写纪录
    save.lastSeenAt = Date.now();
    saveData(storage, save);
    lastOutcome = { newBestDepth: false, newBestOre: false, newBestRush: false, newDailyBest: false };
  }
  resultShown = true;
  resultPending = false;
  setAppPhase('result');
  audio?.holdBgm();
  if (!simulating) {
    if (r.quit) playCue('ui-cancel', { volume: 0.7 });
    else {
      playCue(r.won ? 'win' : 'lose', { volume: 0.85 });
      if (r.stars > 0) window.setTimeout(() => playCue('star', { volume: 0.8 }), 260);
    }
    haptic(r.won && !r.quit ? 'success' : 'medium');
  }
  showResult(r);
}

function scheduleResult(result: MineResult): void {
  if (!state || resultShown || resultPending) return;
  resultPending = true;
  const target = state;
  resultTimer = window.setTimeout(() => {
    resultPending = false;
    if (state === target && phase === 'playing' && !resultShown) completeRun(target.result);
  }, simulating ? 0 : 420);
}

function resultRows(r: MineResult): { label: string; value: string }[] {
  return [
    { label: t('result.depth'), value: `${r.depth} ${t('result.depthUnit')}` },
    { label: t('result.ore'), value: fmt(r.totalOre) },
    { label: t('result.clicks'), value: fmt(r.clicks) },
    { label: t('result.crits'), value: fmt(r.crits) },
    { label: t('result.duration'), value: fmtDuration(r.duration) },
  ];
}

function buildResultVM(r: MineResult): ResultVM {
  const kicker =
    r.mode === 'daily'
      ? t('result.dailyKicker', { date: r.dateKey ?? todayKey() })
      : t(`result.${r.mode}Kicker`);
  const title = r.quit ? t('result.quitTitle') : r.won ? t('result.titleWin') : t('result.titleLose');
  const o = lastOutcome;
  const newBest = !!(o && (o.newBestDepth || o.newBestOre || o.newBestRush || o.newDailyBest));
  return {
    mode: r.mode,
    theme: r.theme,
    kicker,
    title,
    stars: r.stars,
    rows: resultRows(r),
    newBest,
    newBestLabel: t('result.newBest'),
    canNext: r.mode === 'mine',
    won: r.won && !r.quit,
  };
}

function showResult(r: MineResult): void {
  if (!ui) return;
  ui.showResult(buildResultVM(r));
  appEl.dataset.mode = r.mode;
  appEl.dataset.theme = r.theme;
}

// ---------------------------------------------------------------------------
// 敲击 / 升级 / HUD
// ---------------------------------------------------------------------------

function tapPoint(clientX?: number, clientY?: number): { x: number; y: number } {
  if (typeof clientX === 'number' && typeof clientY === 'number') {
    return { x: clamp(clientX, 30, viewW - 30), y: clamp(clientY, 60, viewH - 60) };
  }
  const p = scene?.projectVein();
  if (p && p.visible) return { x: clamp(p.x, 40, viewW - 40), y: clamp(p.y, 90, viewH - 90) };
  return { x: viewW * 0.5, y: viewH * 0.45 };
}

function doTap(clientX?: number, clientY?: number): void {
  if (!state || !ui || phase !== 'playing' || state.finished) return;
  if (ui.modalKind()) return;
  const res = tap(state);
  if (res.gain <= 0 && !res.finished) return;
  const pt = tapPoint(clientX, clientY);
  const jitter = Math.sin(state.clicks * 2.399) * 16;
  scene?.tapBurst(res.crit);
  scene?.minerStrike();
  ui.floatText(pt.x + jitter, pt.y - 6, `+${fmt(res.gain)}`, res.crit ? 'crit' : 'normal');
  if (!simulating) {
    if (res.crit) {
      playCue('crit', { volume: 0.9, rate: 1, throttleMs: 60 });
      haptic('medium');
    } else {
      playCue('tap', { volume: 0.55, rate: 0.94 + (state.clicks % 5) * 0.03, throttleMs: 35 });
      haptic('light');
    }
  }
  if (res.bonus > 0 || res.layers > 0) {
    const vp = tapPoint();
    ui.floatText(vp.x, vp.y - 54, `+${fmt(res.bonus)}`, 'bonus');
    handleLayerUp(res.depth, res.layers);
  }
  updateHud();
  if (res.finished || state.finished) {
    const r = state.result ?? finishMine(state);
    scheduleResult(r);
  }
}

function handleLayerUp(depth: number, layers: number): void {
  if (!ui || layers <= 0) return;
  if (depth > lastDepthShown) {
    lastDepthShown = depth;
    if (!simulating) {
      ui.toast(t('toast.layerUp', { depth }), 'ok');
      playCue('layer', { volume: 0.85 });
      playCue('break', { volume: 0.6, throttleMs: 120 });
      haptic('success');
    }
  }
}

function buyUpgradeAction(id: UpgradeId | null): void {
  if (!state || !ui || phase !== 'playing' || state.finished) return;
  let bought: UpgradeId | null = null;
  if (id) {
    if (buyUpgrade(state, id)) bought = id;
  } else {
    bought = buyBest(state);
  }
  if (bought) {
    playCue('buy', { volume: 0.85 });
    haptic('selection');
    lastUpgradeToast = bought;
    updateHud(true);
    if (state.mode === 'mine') {
      save.progress = progressOf(state);
      saveData(storage, save);
    }
  } else if (id) {
    ui.pulseUpgradeDeny(id);
    playCue('deny', { volume: 0.7, throttleMs: 180 });
    haptic('warning');
    if (lastUpgradeToast !== `deny:${id}`) {
      lastUpgradeToast = `deny:${id}`;
    }
  }
}

function buildHud(): HudModel {
  const s = state;
  if (!s) {
    return {
      mode: 'mine',
      theme: 'crystal',
      oreText: '0',
      rateText: '0',
      totalText: '0',
      depth: 1,
      layerPct: 0,
      layerLabel: '0 / 60',
      timeLeft: null,
      timeText: '',
      critPct: 0.05,
      autoTap: false,
      upgrades: [],
    };
  }
  const upgrades: UpgradeVM[] = UPGRADE_IDS.map((id) => {
    const lv = s.upgrades[id];
    const cost = upgradeCost(id, lv);
    return {
      id,
      name: t(`up.${id}.name`),
      desc: t(`up.${id}.desc`),
      lv: t('up.lv', { lv }),
      cost: fmt(cost),
      affordable: canBuy(s, id),
    };
  });
  return {
    mode: s.mode,
    theme: s.theme,
    oreText: fmt(Math.floor(s.ore)),
    rateText: fmt(autoRate(s)),
    totalText: fmt(Math.floor(s.totalOre)),
    depth: s.depth,
    layerPct: s.layerGoal > 0 ? clamp(s.layerMined / s.layerGoal, 0, 1) : 0,
    layerLabel: `${fmt(Math.floor(s.layerMined))} / ${fmt(s.layerGoal)}`,
    timeLeft: s.timeLeft,
    timeText: s.timeLeft === null ? '' : `${Math.ceil(s.timeLeft)}s`,
    critPct: critChance(s),
    autoTap: options.autoTap || debugAuto,
    upgrades,
  };
}

function updateHud(force = false): void {
  if (!ui || !state) return;
  if (force && ui.screenName() !== 'play') return;
  ui.updateHud(buildHud());
  appEl.dataset.ore = String(Math.floor(state.ore));
  appEl.dataset.depth = String(state.depth);
}

// ---------------------------------------------------------------------------
// 全屏 / PWA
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
  const noSw = location.search.includes('nosw=1') || location.search.includes('probe=1') || location.port === '5183';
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
// 离线收益
// ---------------------------------------------------------------------------

function checkOffline(): void {
  if (offlineChecked || !ui) return;
  offlineChecked = true;
  if (!save.progress || !save.lastSeenAt) return;
  const elapsedSec = (Date.now() - save.lastSeenAt) / 1000;
  if (elapsedSec < 60) return;
  const gain = offlineGain(save.progress, elapsedSec);
  if (gain.ore < 1) return;
  pendingOffline = { gain, progress: save.progress };
  const vm: OfflineVM = { timeText: fmtDuration(gain.seconds), oreText: fmt(gain.ore), capped: gain.capped };
  ui.showOffline(vm);
  playCue('offline', { volume: 0.85 });
  haptic('success');
}

function claimOffline(): void {
  if (!ui) return;
  if (pendingOffline && save.progress) {
    const { gain, progress } = pendingOffline;
    save.progress = {
      ...progress,
      ore: progress.ore + gain.ore,
      totalOre: progress.totalOre + gain.ore,
    };
    save.lastSeenAt = Date.now();
    saveData(storage, save);
    pendingOffline = null;
    ui.closeModal();
    refreshMenu();
    playCue('ui-confirm', { volume: 0.8 });
    playCue('gem', { volume: 0.7 });
    haptic('success');
    ui.toast(t('toast.offline', { n: fmt(gain.ore) }), 'ok');
  } else {
    pendingOffline = null;
    ui.closeModal();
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
      const m = el.dataset.mode as MineMode | undefined;
      if (m === 'mine' || m === 'rush' || m === 'daily') void pickMenuMode(m);
      break;
    }
    case 'pick-theme': {
      const th = el.dataset.theme as MineTheme | undefined;
      if (th) void pickMenuTheme(th);
      break;
    }
    case 'start': {
      if (phase !== 'menu') break;
      startRun(menuMode);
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
    case 'claim-offline': {
      claimOffline();
      break;
    }
    case 'next': {
      if (phase !== 'result' || !lastResult) break;
      playCue('ui-confirm', { volume: 0.8 });
      startRun('mine', { theme: lastResult.theme });
      break;
    }
    case 'again': {
      if (phase !== 'result' || !lastResult) break;
      playCue('ui-confirm', { volume: 0.8 });
      if (lastResult.mode === 'mine') startRun('mine', { fresh: true, theme: lastResult.theme });
      else startRun(lastResult.mode, { theme: lastResult.theme });
      break;
    }
    case 'menu': {
      playCue('ui-cancel', { volume: 0.65 });
      void enterMenu();
      break;
    }
    case 'buy': {
      const id = el.dataset.up as UpgradeId | undefined;
      if (id && (UPGRADE_IDS as readonly string[]).includes(id)) buyUpgradeAction(id);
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
      options.autoTap = !options.autoTap;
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
        if (ui) ui.updateSettings(options);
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

function applyOptions(persist: boolean): void {
  if (!ui) return;
  if (persist) saveOptions(storage, options);
  document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';
  appEl.dataset.lang = options.lang;
  appEl.dataset.haptics = options.haptics ? '1' : '0';
  appEl.dataset.autotap = options.autoTap ? '1' : '0';
  audio?.setEnabled(options.sound);
  audio?.setVolume(options.volume);
  haptics?.setEnabled(options.haptics);
  ui.updateSettings(options);
  if (phase === 'menu') refreshMenu();
  else if (phase === 'result' && lastResult) showResult(lastResult);
  else if (phase === 'playing' || phase === 'paused') updateHud(true);
}

// ---------------------------------------------------------------------------
// 键盘 / 触控 / 可见性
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
  if ((code === 'Space' || code === 'Enter') && phase === 'playing' && !ui.modalKind()) {
    e.preventDefault();
    if (!e.repeat) doTap();
    return;
  }
  if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3' || code === 'Digit4') {
    if (phase === 'playing' && !ui.modalKind()) {
      const idx = Number(code.slice(-1)) - 1;
      const id = UPGRADE_IDS[idx];
      if (id) buyUpgradeAction(id);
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
    if (phase !== 'boot') stampLastSeen();
  }
}

// ---------------------------------------------------------------------------
// 调试 / 验收 API（window.__idleMine3d）
// ---------------------------------------------------------------------------

function rulesForDebug(): Record<string, unknown> {
  return {
    startOre: 0,
    layerGoal: state?.layerGoal ?? null,
    clickPower: state ? clickPower(state) : null,
    autoRate: state ? autoRate(state) : null,
    critChance: state ? critChance(state) : null,
    upgradeCosts: state
      ? Object.fromEntries(UPGRADE_IDS.map((id) => [id, upgradeCost(id, state!.upgrades[id])]))
      : null,
  };
}

function debugSnapshot(): Record<string, unknown> {
  const s = state;
  return {
    version: VERSION,
    phase,
    screen: ui?.screenName() ?? null,
    modal: ui?.modalKind() ?? null,
    mode: s?.mode ?? menuMode,
    theme: s?.theme ?? displayTheme(),
    menuMode,
    menuTheme,
    ore: s ? Math.floor(s.ore) : 0,
    oreExact: s?.ore ?? 0,
    totalOre: s ? Math.floor(s.totalOre) : 0,
    depth: s?.depth ?? 0,
    layerMined: s?.layerMined ?? 0,
    layerGoal: s?.layerGoal ?? 0,
    layerPct: s && s.layerGoal > 0 ? s.layerMined / s.layerGoal : 0,
    timeLeft: s?.timeLeft ?? null,
    elapsed: s?.elapsed ?? 0,
    clicks: s?.clicks ?? 0,
    crits: s?.crits ?? 0,
    upgrades: s ? { ...s.upgrades } : null,
    finished: s?.finished ?? false,
    rules: rulesForDebug(),
    result: lastResult ? { ...lastResult } : null,
    outcome: lastOutcome ? { ...lastOutcome } : null,
    canNext: !!(lastResult && lastResult.mode === 'mine'),
    save: {
      hasProgress: save.progress !== null,
      progressTheme: save.progress?.theme ?? null,
      progressDepth: save.progress?.depth ?? null,
      progressOre: save.progress ? Math.floor(save.progress.ore) : null,
      bestDepth: save.bestDepth,
      bestOre: save.bestOre,
      rushBest: save.rushBest,
      rushStars: save.rushStars,
      dailyDate: save.dailyDate,
      dailyBest: save.dailyBest,
      dailyStars: save.dailyStars,
      plays: save.plays,
      lastSeenAt: save.lastSeenAt,
    },
    options: { ...options },
    auto: debugAuto || options.autoTap,
    debugAuto,
    stats: scene?.debugStats() ?? null,
    stage: stage?.getStats() ?? null,
    scene: {
      ready: scene?.isReady() ?? false,
      theme: scene?.currentTheme() ?? null,
      world: scene?.debugWorld() ?? {},
    },
    wl: { active: wl.config !== null, source: wl.source, brand: wl.config?.brand?.name ?? null, sw: wl.pwaAllowed() },
  };
}

function debugAutoFinish(maxSeconds = 120): Record<string, unknown> | null {
  if (!state || !ui) return null;
  const s = state;
  simulating = true;
  try {
    const dt = 1 / 30;
    let steps = 0;
    const limit = Math.ceil(maxSeconds / dt) + 4;
    while (!s.finished && steps < limit) {
      steps += 1;
      if (s.timeLeft !== null && steps % 9 === 0) {
        const res = tap(s);
        if (res.layers > 0) handleLayerUp(res.depth, res.layers);
        if (s.finished) break;
      }
      if (steps % 6 === 0) {
        let guard = 0;
        while (buyBest(s) && guard < 12) guard += 1;
      }
      const step = stepMine(s, dt);
      if (step.layers > 0) handleLayerUp(step.depth, step.layers);
    }
    if (!s.finished) finishMine(s);
    completeRun(s.result);
  } finally {
    simulating = false;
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
  get bgmLog(): MineTheme[] {
    return audio?.bgmLog ?? [];
  },
  get phase(): AppPhase {
    return phase;
  },
  get mode(): MineMode {
    return state?.mode ?? menuMode;
  },
  get theme(): MineTheme {
    return state?.theme ?? displayTheme();
  },
  get auto(): boolean {
    return debugAuto || options.autoTap;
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
  world(): Record<string, unknown> {
    return scene?.debugWorld() ?? {};
  },
  stats(): Record<string, unknown> {
    return (scene?.debugStats() ?? {}) as unknown as Record<string, unknown>;
  },
  start(mode: MineMode = 'mine', theme?: MineTheme, fresh = false): boolean {
    menuMode = mode;
    if (theme && MINE_THEMES.includes(theme)) menuTheme = theme;
    return startRun(mode, { theme, fresh });
  },
  async pickMode(mode: MineMode): Promise<void> {
    await pickMenuMode(mode);
  },
  async pickTheme(theme: MineTheme): Promise<void> {
    await pickMenuTheme(theme);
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
  tap(n = 1, x?: number, y?: number): Record<string, unknown> {
    const count = Math.max(1, Math.min(500, Math.floor(n)));
    for (let i = 0; i < count; i += 1) {
      if (!state || state.finished || phase !== 'playing') break;
      doTap(x, y);
    }
    return debugSnapshot();
  },
  buy(id?: UpgradeId): Record<string, unknown> {
    buyUpgradeAction(id ?? null);
    return debugSnapshot();
  },
  claimOffline(): void {
    claimOffline();
  },
  offlinePreview(elapsedSec: number): ReturnType<typeof offlineGain> | null {
    return save.progress ? offlineGain(save.progress, elapsedSec) : null;
  },
  autoFinish(maxSeconds = 120): Record<string, unknown> | null {
    return debugAutoFinish(maxSeconds);
  },
  simulate(mode: MineMode, theme: MineTheme = 'crystal', dateKey?: string): MineResult {
    return simulateRun(mode, theme, dateKey ?? todayKey());
  },
  starsFor,
  UPGRADES,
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
      const auto = debugAuto || options.autoTap;
      if (auto && !ui.modalKind()) {
        autoTapAcc += dt;
        let guard = 0;
        while (autoTapAcc >= 0.3 && guard < 4 && !s.finished) {
          guard += 1;
          autoTapAcc -= 0.3;
          doTap();
        }
        if (s.finished) {
          const r = s.result ?? finishMine(s);
          scheduleResult(r);
        }
      }
      if (!s.finished) {
        const st = stepMine(s, dt);
        if (st.layers > 0) handleLayerUp(st.depth, st.layers);
        if (st.finished) {
          const r = s.result ?? finishMine(s);
          playCue(s.mode === 'rush' || s.mode === 'daily' ? 'timeup' : 'ui-confirm', { volume: 0.8 });
          scheduleResult(r);
        }
      }
      updateHud();
      if (s.mode === 'mine') {
        saveAcc += dt;
        if (saveAcc >= 2.5) {
          saveAcc = 0;
          if (!s.finished) {
            save.progress = progressOf(s);
            save.lastSeenAt = Date.now();
            saveData(storage, save);
          }
        }
      }
    }
    scene.update(dt, { theme: s.theme, depth: s.depth, layerPct: s.layerGoal > 0 ? s.layerMined / s.layerGoal : 0, mode: s.mode }, 'play', now);
  } else if (phase === 'paused' && state) {
    scene.update(0, { theme: state.theme, depth: state.depth, layerPct: state.layerGoal > 0 ? state.layerMined / state.layerGoal : 0, mode: state.mode }, 'play', now);
  } else if (phase === 'result' && state) {
    scene.update(dt, { theme: state.theme, depth: state.depth, layerPct: state.layerGoal > 0 ? state.layerMined / state.layerGoal : 0, mode: state.mode }, 'result', now);
  } else {
    const th = displayTheme();
    scene.update(dt, { theme: th, depth: Math.max(1, save.bestDepth || 1), layerPct: 0, mode: menuMode }, 'menu', now);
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
  if (save.progress) menuTheme = save.progress.theme;
  appEl.dataset.version = VERSION;
  appEl.dataset.lang = options.lang;
  appEl.dataset.haptics = options.haptics ? '1' : '0';
  appEl.dataset.autotap = options.autoTap ? '1' : '0';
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

  ui = new MineUI(uiRootEl, {
    t: (key, params) => t(key, params),
    lang: () => options.lang,
    onAct: (act, el) => handleAct(act, el),
    onTap: (x, y) => {
      unlockAudio();
      doTap(x, y);
    },
    assetUrl: (u) => assetUrl(u),
  });
  audio = new MineAudio();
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
    scene = new MineScene({
      stage,
      assets: glbMap,
      width: viewW,
      height: viewH,
      reducedMotion,
    });
    const initialTheme = displayTheme();
    await scene.setTheme(initialTheme, true);
    appEl.dataset.theme = initialTheme;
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
  window.addEventListener('blur', () => undefined);
  canvasEl.addEventListener('pointerdown', () => unlockAudio());

  platform.fullscreen.subscribe((on) => {
    syncFullscreen(on);
    if (on) void platform?.acquireWakeLock().catch(() => undefined);
  });
  platform.interceptBack(() => {
    if (ui?.modalKind() === 'offline') {
      claimOffline();
      return false;
    }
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
  checkOffline();

  const qStart = QS.get('start');
  if (qStart === 'mine' || qStart === 'rush' || qStart === 'daily') {
    startRun(qStart);
  } else if (qStart === 'auto') {
    startRun('mine');
    debugAuto = true;
  }

  debug.ready = true;
  (window as unknown as { __idleMine3d?: typeof debug }).__idleMine3d = debug;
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
  delete (window as unknown as { __idleMine3d?: unknown }).__idleMine3d;
  delete (window as unknown as { __GAME_DESTROY__?: unknown }).__GAME_DESTROY__;
  delete (window as unknown as { __G3D_DESTROY__?: unknown }).__G3D_DESTROY__;
}

window.addEventListener('pagehide', () => {
  try {
    audio?.suspend();
  } catch {
    /* ignore */
  }
  if (state && phase === 'playing' && state.mode === 'mine') {
    save.progress = progressOf(state);
    stampLastSeen();
  }
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => void boot());
} else {
  void boot();
}