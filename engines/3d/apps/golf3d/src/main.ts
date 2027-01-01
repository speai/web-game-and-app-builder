// 迷你高尔夫（golf3d · Mini Golf 3D）旗舰 14 主入口：
// 启动加载（14 个原创 Blender GLB + 25 张世界贴图 + 球法线 + 3 首 BGM + 16 音效）→ 主菜单（三世界实时预览 + 18 洞巡回 / 每日一洞 / 一杆挑战）
// → 游玩（拖动球道瞄准、力度条蓄力、真实物理预测球路 / 方向箭头 / 落点环、提示与托管、风车 / 移动光墙 / 弹力柱 / 沙坑 / 水池 / 加速带）
// → 暂停 / 设置 / 结算。玩法与物理全部在 @games3d/kernel-golf3d；3D 只经 scene.ts；UI 只经 ui.ts。

import './style.css';
import { STUDIO_SELECTED_BGM_URL, setStudioSelectedBgmUrl } from './options.js';
import { AssetLoader3D, createStage3D, type LoadedGlb, type Stage3D } from '@games3d/render';
import { createAppFeel, createPlatform, type AppFeel, type WebPlatform } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  BALL_R,
  GOLF_MODES,
  GOLF_WORLDS,
  HOLES,
  advanceGolf,
  angleBetween,
  createGolfState,
  dailyHoleIndex,
  drainGolfEvents,
  finishGolf,
  golfSummary,
  localDateKey,
  previewShotGolf,
  shootGolf,
  stepGolf,
  suggestShot,
  type GolfEvent,
  type GolfMode,
  type GolfResult,
  type GolfState,
  type GolfWorld,
} from '@games3d/kernel-golf3d';
import { createAppAudio, type AppAudio } from './audio.js';
import { translate } from './i18n.js';
import {
  DEFAULT_OPTIONS,
  MODEL_IDS,
  MODE_IDS,
  WORLD_IDS,
  bgmForWorld,
  emptyProgress,
  loadOptions,
  loadProgress,
  mergeWhitelabelOptions,
  modelUrl,
  preloadArtUrls,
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
import { GolfScene } from './scene.js';
import { GolfUI, type HudVM, type MenuVM, type PauseVM, type ResultVM } from './ui.js';

const VERSION = '1.1.0';
const wl = createWhitelabelRuntime('golf3d');
const selectedBgmUrl = wl.config?.assets?.bgm ? STUDIO_SELECTED_BGM_URL : undefined;
setStudioSelectedBgmUrl(selectedBgmUrl);
const GOVERNOR_DISABLED = new URLSearchParams(location.search).get('governor') === '0';
const CAPTURE = location.search.includes('capture=1');

type AppPhase = 'boot' | 'menu' | 'playing' | 'paused' | 'result';

const SHOWCASE_HOLES: Record<GolfWorld, string> = { garden: 'garden-1', island: 'island-1', space: 'space-1' };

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
let ui: GolfUI;
let audio: AppAudio;
let haptics: Haptics;
let stage: Stage3D;
let scene: GolfScene;
let options: GameOptions = { ...DEFAULT_OPTIONS };
let progress: ProgressRecord = emptyProgress();
let reducedMotion = false;
let lastQualityKey = '';

let gameState: GolfState = createGolfState('tour', { holes: [SHOWCASE_HOLES.garden] });
let menuWorld: GolfWorld = 'garden';
let lastRunOpts: { mode: GolfMode; world?: GolfWorld; dateKey?: string } = { mode: 'tour' };
let aimAngle = 0;
let power = 0.55;
let autoMode = false;
let autoTimer = 0;
let autoFirst = true;
let advanceTimerMs = 0;
let lastHoleResultText = '';
let lastResult: GolfResult | null = null;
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
let lastWallCueAt = 0;
let lastBumperCueAt = 0;
let lastSandCueAt = 0;
let lastBumperHapticAt = 0;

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

function holeName(hole: { name: string; nameEn: string }): string {
  return options.lang === 'en' ? hole.nameEn : hole.name;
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
  if (phase === 'menu' || phase === 'boot') {
    if (landscape) {
      return { top: base.top + 10, right: base.right + Math.min(420, Math.round(viewW * 0.46)), bottom: base.bottom + 10, left: base.left + 14 };
    }
    const top = base.top + Math.min(150, Math.round(viewH * 0.17));
    const bottom = base.bottom + Math.min(360, Math.round(viewH * 0.425));
    return { top, right: base.right + 8, bottom, left: base.left + 8 };
  }
  if (landscape) {
    return { top: base.top + 54, right: base.right + 12, bottom: base.bottom + 92, left: base.left + 12 };
  }
  return { top: base.top + 108, right: base.right + 10, bottom: base.bottom + 182, left: base.left + 10 };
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
  if (scene) {
    scene.setViewport(viewW, viewH, phase === 'menu' || phase === 'boot');
    // fitCamera 是异步的（await 后才落位）：在下一帧报告一次视口
    requestAnimationFrame(() => updateViewReport());
  }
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
  const world = inMenu ? menuWorld : st.hole.world;
  set('mode', inMenu ? 'menu' : st.mode);
  set('theme', world);
  set('world', world);
  set('score', String(st.score));
  set('strokes', String(st.strokes));
  set('hole', String(st.holeIndex + 1));
  set('holes', String(st.holes.length));
  set('par', String(st.hole.par));
  set('totalToPar', String(st.totalStrokes - st.parPlayed));
  set('aces', String(st.aces));
  set('shotCount', String(st.shotsFired));
  // data-phase 只由 setPhase 写入；若每帧回写会覆盖外部（如 AppFeel 更新条门控探针）对阶段属性的同步
  set('aiming', phase === 'playing' && st.phase === 'aiming' ? '1' : '0');
  set('rolling', phase === 'playing' && st.phase === 'rolling' ? '1' : '0');
  set('auto', autoMode ? '1' : '0');
  set('power', String(Math.round(power * 100)));
}

// ---------------------------------------------------------------------------
// 音乐
// ---------------------------------------------------------------------------

function startMusic(world: GolfWorld): void {
  try {
    const bgm = bgmForWorld(world);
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

function tourParFor(holes: number): number {
  return HOLES.slice(0, holes).reduce((a, h) => a + h.par, 0);
}

function buildMenuVM(): MenuVM {
  const dateKey = localDateKey(new Date());
  const dh = HOLES[dailyHoleIndex(dateKey)] ?? HOLES[0]!;
  const wanted = options.tourHoles === 9 ? 9 : 18;
  return {
    lang: options.lang,
    world: menuWorld,
    progress,
    options,
    dateKey,
    isFullscreen: platform.fullscreen.isFullscreen,
    tourPar: tourParFor(wanted),
    dailyHoleName: holeName(dh),
    dailyPar: dh.par,
  };
}

function refreshMenu(): void {
  ui.renderMenu(buildMenuVM());
  const brand = wl.config?.brand;
  if (brand) {
    const titleEl = uiRootEl.querySelector('.golf-title');
    const subEl = uiRootEl.querySelector('.golf-sub');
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
  advanceTimerMs = 0;
  lastHoleResultText = '';
  lastResult = null;
  resultRecorded = false;
  ui.closeModal();
  menuStateRefresh();
  setPhase('menu');
  ui.showHud(false);
  ui.resetHudCache();
  refreshMenu();
  appEl.dataset.theme = menuWorld;
  startMusic(menuWorld);
  duckMusic(0);
  resizeNow();
  syncDatasets();
  updateViewReport();
}

function menuStateRefresh(): void {
  const st = createGolfState('tour', { holes: [SHOWCASE_HOLES[menuWorld]] });
  gameState = st;
  aimAngle = st.aimAngle;
  power = st.power;
  scene.setHole(st.hole, menuWorld);
}

function chooseMenuWorld(next: GolfWorld): void {
  if (!WORLD_IDS.includes(next)) return;
  menuWorld = next;
  menuStateRefresh();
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
    world: st.hole.world,
    holeIndex: st.holeIndex,
    holeTotal: st.holes.length,
    holeName: holeName(st.hole),
    par: st.hole.par,
    strokes: st.strokes,
    maxStrokes: 0,
    totalToPar: st.totalStrokes - st.parPlayed,
    score: st.score,
    aces: st.aces,
    power,
    phase: st.phase,
    autoMode,
    wind: st.hole.wind,
    inSand: st.inSand,
    showNext: st.phase === 'holed' && !options.autoAdvance,
    lastHoleText: lastHoleResultText,
  };
}

function buildPauseVM(): PauseVM {
  const st = gameState;
  return {
    lang: options.lang,
    mode: st.mode,
    world: st.hole.world,
    holeIndex: st.holeIndex,
    holeTotal: st.holes.length,
    holeName: holeName(st.hole),
    par: st.hole.par,
    strokes: st.strokes,
  };
}

function applyHoleState(): void {
  const st = gameState;
  scene.setHole(st.hole, st.hole.world);
  aimAngle = st.aimAngle;
  power = clamp(st.power, 0.08, 1);
  advanceTimerMs = 0;
  lastHoleResultText = '';
  dragPointer = null;
  appEl.dataset.theme = st.hole.world;
  startMusic(st.hole.world);
  resizeNow();
  updateViewReport();
}

function startRun(opts: { mode: GolfMode; world?: GolfWorld; dateKey?: string }): void {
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
  advanceTimerMs = 0;
  lastHoleResultText = '';
  lastResult = null;
  newBestFlag = false;
  resultRecorded = false;
  dragPointer = null;
  const world = opts.world && WORLD_IDS.includes(opts.world) ? opts.world : menuWorld;
  const dateKey = opts.dateKey ?? localDateKey(new Date());
  lastRunOpts = { mode: opts.mode, world, dateKey: opts.mode === 'daily' ? dateKey : undefined };
  let holes: string[] | undefined;
  if (opts.mode === 'tour' && options.tourHoles === 9) holes = HOLES.slice(0, 9).map((h) => h.id);
  const st = createGolfState(opts.mode, {
    dateKey: opts.mode === 'daily' ? dateKey : undefined,
    holes,
  });
  gameState = st;
  if (opts.mode === 'tour') menuWorld = world;
  aimAngle = st.aimAngle;
  power = clamp(st.power, 0.08, 1);
  scene.setHole(st.hole, st.hole.world);
  setPhase('playing');
  ui.hideMenu();
  ui.showHud(true);
  ui.resetHudCache();
  appEl.dataset.theme = st.hole.world;
  resizeNow();
  startMusic(st.hole.world);
  duckMusic(0);
  cue('ui.confirm');
  haptic('light');
  syncDatasets();
  updateViewReport();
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
  startRun({ mode: lastRunOpts.mode, world: lastRunOpts.world, dateKey: lastRunOpts.mode === 'daily' ? localDateKey(new Date()) : undefined });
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

function buildResultVM(res: GolfResult): ResultVM {
  return {
    lang: options.lang,
    mode: gameState.mode,
    world: gameState.hole.world,
    won: res.won,
    quit: res.quit,
    stars: res.stars,
    score: res.score,
    res,
    newBest: newBestFlag,
    dateKey: gameState.dateKey || localDateKey(new Date()),
    holeName: holeName(gameState.hole),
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
      dateKey: gameState.dateKey || localDateKey(new Date()),
      holeId: gameState.holes[0] ?? gameState.hole.id,
      won: res.won,
      stars: res.stars,
      score: res.score,
      toPar: res.toPar,
      strokes: res.totalStrokes,
      aces: res.aces,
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

function forceResultNow(): GolfResult | null {
  if (phase !== 'playing' && phase !== 'paused') return lastResult;
  autoMode = false;
  finishGolf(gameState);
  processEvents(drainGolfEvents(gameState));
  if (pendingResultTimer) {
    clearTimeout(pendingResultTimer);
    pendingResultTimer = 0;
  }
  showResultNow();
  return gameState.result;
}

// ---------------------------------------------------------------------------
// 击球 / 进洞 / 事件处理
// ---------------------------------------------------------------------------

function doShoot(): boolean {
  if (phase !== 'playing' || gameState.phase !== 'aiming') return false;
  shootGolf(gameState, aimAngle, power);
  autoTimer = 0;
  autoFirst = false;
  advanceTimerMs = 0;
  lastHoleResultText = '';
  processEvents(drainGolfEvents(gameState));
  syncDatasets();
  return true;
}

function advanceHole(): boolean {
  if (phase !== 'playing' || gameState.phase !== 'holed') return false;
  advanceGolf(gameState);
  processEvents(drainGolfEvents(gameState));
  return true;
}

function scoreLabel(strokes: number, par: number, ace: boolean, pickedUp: boolean): string {
  if (ace) return t('score.ace');
  if (pickedUp) return t('score.picked');
  const diff = par - strokes;
  if (diff >= 2) return t('score.eagle');
  if (diff === 1) return t('score.birdie');
  if (diff === 0) return t('score.par');
  if (diff === -1) return t('score.bogey');
  if (diff === -2) return t('score.double');
  if (diff === -3) return t('score.triple');
  return t('score.worse');
}

function processEvents(evs: GolfEvent[]): void {
  for (const ev of evs) {
    scene?.handleEventFx(ev);
    const now = performance.now();
    switch (ev.type) {
      case 'shot': {
        cue('putt');
        haptic(ev.power > 0.8 ? 'medium' : 'light');
        break;
      }
      case 'wall': {
        if (ev.speed > 0.45 && now - lastWallCueAt > 70) {
          lastWallCueAt = now;
          cue('wall');
        }
        break;
      }
      case 'windmill': {
        if (now - lastWallCueAt > 80) {
          lastWallCueAt = now;
          cue('wall');
        }
        break;
      }
      case 'mover': {
        if (now - lastWallCueAt > 80) {
          lastWallCueAt = now;
          cue('wall');
        }
        break;
      }
      case 'bumper': {
        if (now - lastBumperCueAt > 70) {
          lastBumperCueAt = now;
          cue('bumper');
        }
        if (now - lastBumperHapticAt > 110) {
          lastBumperHapticAt = now;
          haptic('medium');
        }
        break;
      }
      case 'sand': {
        if (now - lastSandCueAt > 180) {
          lastSandCueAt = now;
          cue('sand');
          haptic('light');
        }
        break;
      }
      case 'water': {
        cue('water');
        haptic('error');
        ui.toast(t('toast.water'), 'warn', 1500);
        break;
      }
      case 'boost': {
        cue('boost');
        haptic('light');
        break;
      }
      case 'cup': {
        // 音效与触感统一由随后的 holed 事件按成绩触发
        break;
      }
      case 'stopped': {
        break;
      }
      case 'holed': {
        advanceTimerMs = 0;
        const label = scoreLabel(ev.strokes, ev.par, ev.ace, ev.pickedUp);
        const pts = ev.score > 0 ? `  +${ev.score}` : '';
        lastHoleResultText = `${label}${pts}`;
        if (ev.ace) {
          cue('ace');
          haptic('success');
          ui.toast(t('toast.aceBanner'), 'good', 1700);
        } else if (ev.holed && ev.strokes <= ev.par - 1) {
          cue('birdie');
          haptic('success');
          ui.toast(`${label}${pts}`, 'good', 1400);
        } else {
          cue('cup');
          haptic(ev.holed ? 'light' : 'warning');
          ui.toast(`${label}${pts}`, ev.holed ? 'good' : 'warn', 1400);
        }
        break;
      }
      case 'advance': {
        applyHoleState();
        cue('ui.tap');
        haptic('light');
        break;
      }
      case 'done': {
        cue(ev.result.won ? 'win' : 'lose');
        haptic(ev.result.won ? 'success' : 'warning');
        scheduleResult(700);
        break;
      }
      default:
        break;
    }
  }
  syncDatasets();
}

// ---------------------------------------------------------------------------
// 输入：拖动球道瞄准
// ---------------------------------------------------------------------------

function aimFromClient(clientX: number, clientY: number): void {
  if (!scene) return;
  const rect = stageLayerEl.getBoundingClientRect();
  const hit = scene.raycastGround(clientX, clientY, rect);
  if (!hit) return;
  const b = gameState.ball;
  const dx = hit.x - b.x;
  const dz = hit.z - b.z;
  if (Math.hypot(dx, dz) < 0.08) return;
  aimAngle = Math.atan2(dx, -dz);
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
  const noSw = location.search.includes('nosw=1') || location.search.includes('probe=1') || location.port === '5179';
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
  power = clamp(s.power, 0.08, 1);
  cue('ui.confirm');
  haptic('light');
  ui.toast(t('toast.hintReady', { p: Math.round(power * 100) }), 'good', 1400);
}

function handleAct(act: string, val?: string): void {
  void audio?.unlockAndPreload();
  switch (act) {
    case 'world': {
      if (val && phase === 'menu' && (WORLD_IDS as readonly string[]).includes(val)) chooseMenuWorld(val as GolfWorld);
      break;
    }
    case 'start': {
      if (val && (GOLF_MODES as readonly string[]).includes(val)) {
        startRun({ mode: val as GolfMode, world: menuWorld });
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
      if (autoMode) autoMode = false;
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
    case 'advance': {
      if (advanceHole()) {
        cue('ui.tap');
        haptic('light');
      }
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
      haptics.setEnabled(options.haptics);
      refreshSettingsSheet();
      cue('ui.toggle');
      haptic('light');
      break;
    }
    case 'tourHoles': {
      const n = Number(val);
      if (n !== 9 && n !== 18) break;
      options.tourHoles = n;
      saveOptions(storage, options);
      cue('ui.toggle');
      refreshSettingsSheet();
      if (phase === 'menu') refreshMenu();
      break;
    }
    case 'autoAdvance': {
      options.autoAdvance = val !== '0';
      saveOptions(storage, options);
      cue('ui.toggle');
      refreshSettingsSheet();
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
  const step = e.shiftKey ? 0.012 : 0.04;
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
  } else if (e.key === 'Enter' && gameState.phase === 'holed') {
    e.preventDefault();
    advanceHole();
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
    if (gameState.phase === 'rolling') {
      stepGolf(gameState, dtSec);
      const evs = drainGolfEvents(gameState);
      if (evs.length) processEvents(evs);
    } else if (gameState.phase === 'holed') {
      if (options.autoAdvance) {
        advanceTimerMs += dtMs;
        if (advanceTimerMs >= 1600) {
          advanceTimerMs = 0;
          advanceHole();
        }
      }
    }
    if (gameState.phase === 'aiming' && autoMode && !pendingResultTimer) {
      autoTimer += dtMs;
      const wait = autoFirst ? 280 : 520;
      if (autoTimer >= wait) {
        autoTimer = 0;
        const s = suggestShot(gameState);
        if (s) {
          aimAngle = s.angle;
          power = clamp(s.power, 0.08, 1);
        } else {
          aimAngle = angleBetween(gameState.ball, gameState.hole.hole);
          power = 0.62;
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
  const sum = golfSummary(gameState);
  return {
    ...sum,
    holeNameLocal: holeName(gameState.hole),
    appPhase: phase,
    paused: phase === 'paused',
    autoMode,
    aimAngle,
    power,
    dailyKey: gameState.dateKey || localDateKey(new Date()),
    stars: gameState.result?.stars ?? 0,
    shotsFired: gameState.shotsFired,
    lastHoleText: lastHoleResultText,
    totalToPar: gameState.totalStrokes - gameState.parPlayed,
    holeCount: gameState.holes.length,
  };
}

function debugStart(mode: GolfMode, opts: { world?: GolfWorld; dateKey?: string } = {}): boolean {
  startRun({ mode, ...opts });
  return phase === 'playing';
}

function debugAimAtPoint(wx: number, wz: number): number {
  aimAngle = angleBetween(gameState.ball, { x: wx, z: wz });
  return aimAngle;
}

function debugHint(): Record<string, unknown> {
  if (phase !== 'playing' || gameState.phase !== 'aiming') return { ok: false };
  const s = suggestShot(gameState);
  if (!s) return { ok: false };
  aimAngle = s.angle;
  power = clamp(s.power, 0.08, 1);
  return { ok: true, ...s };
}

function debugAutoStep(shots = 1): Record<string, unknown> {
  if (phase !== 'playing') return { ok: false, shots: 0, state: debugState() };
  let done = 0;
  for (let i = 0; i < shots; i += 1) {
    if (gameState.result || phase !== 'playing') break;
    if (gameState.phase === 'aiming') {
      const s = suggestShot(gameState);
      if (s) {
        aimAngle = s.angle;
        power = clamp(s.power, 0.08, 1);
      } else {
        aimAngle = angleBetween(gameState.ball, gameState.hole.hole);
        power = 0.62;
      }
      doShoot();
      done += 1;
    }
    let t = 0;
    while (gameState.phase === 'rolling' && t < 26) {
      stepGolf(gameState, 0.05);
      t += 0.05;
      const evs = drainGolfEvents(gameState);
      if (evs.length) processEvents(evs);
    }
    if (gameState.phase === 'holed') advanceHole();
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

function debugSkipToResult(): GolfResult | null {
  if (phase !== 'playing' && phase !== 'paused') return lastResult;
  if (phase === 'paused') resumeGame();
  autoMode = false;
  let guard = 0;
  while (!gameState.result && guard < 400) {
    guard += 1;
    if (gameState.phase === 'aiming') {
      const s = suggestShot(gameState);
      if (s) {
        aimAngle = s.angle;
        power = clamp(s.power, 0.08, 1);
      } else {
        aimAngle = angleBetween(gameState.ball, gameState.hole.hole);
        power = 0.62;
      }
      doShoot();
    }
    let t = 0;
    while (gameState.phase === 'rolling' && t < 26) {
      stepGolf(gameState, 0.05);
      t += 0.05;
      const evs = drainGolfEvents(gameState);
      if (evs.length) processEvents(evs);
    }
    if (gameState.phase === 'holed') advanceHole();
  }
  if (!gameState.result) {
    finishGolf(gameState);
    processEvents(drainGolfEvents(gameState));
  }
  if (pendingResultTimer) {
    clearTimeout(pendingResultTimer);
    pendingResultTimer = 0;
  }
  showResultNow();
  return lastResult;
}

function debugHoleInfo(): Record<string, unknown> {
  const h = gameState.hole;
  return {
    id: h.id,
    index: h.index,
    world: h.world,
    name: h.name,
    nameEn: h.nameEn,
    par: h.par,
    width: h.width,
    height: h.height,
    tee: h.tee,
    hole: h.hole,
    wind: h.wind,
    walls: h.walls.length,
    sands: h.sands.length,
    waters: h.waters.length,
    slopes: h.slopes.length,
    boosts: h.boosts.length,
    bumpers: h.bumpers.length,
    movers: h.movers.length,
    windmills: h.windmills.length,
    holeIndex: gameState.holeIndex,
    holeTotal: gameState.holes.length,
  };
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
  get modes(): readonly GolfMode[] {
    return GOLF_MODES;
  },
  get worlds(): readonly GolfWorld[] {
    return GOLF_WORLDS;
  },
  start: debugStart,
  startTour(world?: GolfWorld): boolean {
    return debugStart('tour', { world });
  },
  startDaily(dateKey?: string, world?: GolfWorld): boolean {
    return debugStart('daily', { dateKey: dateKey ?? localDateKey(new Date()), world });
  },
  startAce(world?: GolfWorld): boolean {
    return debugStart('ace', { world });
  },
  setWorld(world: GolfWorld): boolean {
    if (!WORLD_IDS.includes(world)) return false;
    if (phase === 'menu') chooseMenuWorld(world);
    else {
      menuWorld = world;
      scene.setWorld(world);
      startMusic(world);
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
  aimAtHole(): number {
    return debugAimAtPoint(gameState.hole.hole.x, gameState.hole.hole.z);
  },
  setPower(p: number): number {
    power = clamp(Number(p) || 0.55, 0.08, 1);
    return power;
  },
  shoot(): boolean {
    return doShoot();
  },
  hint(): Record<string, unknown> {
    return debugHint();
  },
  advance(): boolean {
    return advanceHole();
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
  skipToResult: debugSkipToResult,
  finishWith(reason: 'quit' | 'complete' | 'ace-run' = 'quit'): GolfResult | null {
    if (reason === 'quit') {
      if (phase !== 'playing' && phase !== 'paused') return lastResult;
      autoMode = false;
      finishGolf(gameState);
      processEvents(drainGolfEvents(gameState));
      if (pendingResultTimer) {
        clearTimeout(pendingResultTimer);
        pendingResultTimer = 0;
      }
      showResultNow();
      return gameState.result;
    }
    return debugSkipToResult();
  },
  sceneInfo: () => scene.info(),
  holeInfo: debugHoleInfo,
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
  setAutoAdvance(on: boolean): boolean {
    options.autoAdvance = !!on;
    saveOptions(storage, options);
    return options.autoAdvance;
  },
  setTourHoles(n: number): number {
    options.tourHoles = n === 9 ? 9 : 18;
    saveOptions(storage, options);
    if (phase === 'menu') refreshMenu();
    return options.tourHoles;
  },
  getAudioInfo: () => audio.director.describe(),
  settlementInfo: () => (lastResult ? { ...lastResult, newBest: newBestFlag } : null),
  hittestBall(): { x: number; y: number } {
    return scene.worldToView(gameState.ball.x, BALL_VIS_Y, gameState.ball.z);
  },
  hittestHole(): { x: number; y: number } {
    return scene.worldToView(gameState.hole.hole.x, 0.02, gameState.hole.hole.z);
  },
  projectPoint(x: number, z: number): { x: number; y: number } {
    return scene.worldToView(x, BALL_VIS_Y, z);
  },
  aimPreview(p = power): Record<string, unknown> {
    try {
      return previewShotGolf(gameState, aimAngle, p) as unknown as Record<string, unknown>;
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  },
  hudSnapshot(): Record<string, string | undefined> {
    return {
      strokes: appEl.dataset.strokes,
      hole: appEl.dataset.hole,
      holes: appEl.dataset.holes,
      par: appEl.dataset.par,
      score: appEl.dataset.score,
      totalToPar: appEl.dataset.totalToPar,
      aces: appEl.dataset.aces,
      phase: appEl.dataset.phase,
      result: appEl.dataset.result,
      theme: appEl.dataset.theme,
      world: appEl.dataset.world,
      mode: appEl.dataset.mode,
      aiming: appEl.dataset.aiming,
      power: appEl.dataset.power,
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

const BALL_VIS_Y = BALL_R;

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
  ui = new GolfUI(uiRootEl, handleAct);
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
      theme: 'mint',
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
      setBootProgress(0.1 + p.ratio * 0.78, `${t('boot.assets')} ${p.loaded}/${p.total}`);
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
    const models: Record<string, import('three').Group> = {};
    for (const id of MODEL_IDS) models[id] = glb(id).scene;
    scene = new GolfScene(stage, { models });
    await scene.ready.catch(() => undefined);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, translate(options.lang, 'error.boot', { msg }));
    errors.push(`scene: ${msg}`);
    return;
  }
  setBootProgress(0.94, t('boot.loading'));
  await stage.environmentReady.catch(() => undefined);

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
  (window as unknown as { __golf3d?: typeof debug }).__golf3d = debug;
  (window as unknown as { __GAME_DESTROY__?: () => void }).__GAME_DESTROY__ = shutdown;
  (window as unknown as { __G3D_DESTROY__?: () => void }).__G3D_DESTROY__ = shutdown;
  appEl.dataset.ready = '1';

  const params = new URLSearchParams(location.search);
  const qWorld = params.get('world') as GolfWorld | null;
  if (qWorld && (WORLD_IDS as readonly string[]).includes(qWorld)) menuWorld = qWorld;
  await preloadArtUrls();
  enterMenu();
  resizeNow();
  scene.onQualityChanged();
  updateViewReport();
  const shortcut = params.get('start');
  if (shortcut === 'tour' || shortcut === 'daily' || shortcut === 'ace') {
    startRun({ mode: shortcut as GolfMode, world: menuWorld });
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