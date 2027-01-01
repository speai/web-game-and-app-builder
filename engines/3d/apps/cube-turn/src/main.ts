// 方块转面（cube-turn · Cube Turn 3D · 旗舰 09）app 主入口：
// 启动加载 → 主菜单（三主题展台 + 三模式卡：限时复原 / 步数挑战 / 每日打乱）→ 倒数 3-2-1 → 打乱动画 → 转层复原（点击贴纸 / 六面 Dock / 键盘 U D L R F B + Shift 逆时针 / 拖拽轨道相机 / 滚轮与捏合缩放 / 提示光环）→ 结算。
// 3D 只依赖 @games3d/render；玩法全部在 @games3d/kernel-cube-turn。

import './style.css';
import { STUDIO_SELECTED_BGM_URL, setStudioSelectedBgmUrl } from './options.js';
import { AssetLoader3D, createStage3D, type LoadedAsset, type LoadedGlb, type Stage3D } from '@games3d/render';
import { createAppFeel, createPlatform, type AppFeel, type WebPlatform } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  COLOR_OF_FACE,
  CUBE_FACES,
  CUBE_MOVES,
  CUBE_SCRAMBLE_DEPTH,
  applyCubeMove,
  createCubeState,
  dailyKeyFor,
  faceNameOfVector,
  forceFailCubeTurn,
  hintCubeTurn,
  mat3Apply,
  parseMove,
  solvedFaceCount,
  startCubeTurn,
  stepCubeTurn,
  type CubeCubie,
  type CubeFace,
  type CubeMode,
  type CubeMove,
  type CubeTurnState,
} from '@games3d/kernel-cube-turn';
import { createAppAudio, type AppAudio } from './audio.js';
import { translate } from './i18n.js';
import {
  CUBE_THEMES,
  MODEL_IDS,
  bgmForTheme,
  loadBests,
  loadOptions,
  mergeWhitelabelOptions,
  modelUrl,
  recordResult,
  saveOptions,
  type CubeThemeId,
  type GameOptions,
  type Lang,
  type ModelId,
  type QualitySetting,
} from './options.js';
import { CubeTurnScene, type CubeTurnAssets } from './scene.js';
import { AppUI, type AppPhase, type MenuInfo, type ResultInfo, type SheetKind } from './ui.js';

const VERSION = '1.1.0';
const wl = createWhitelabelRuntime('cube-turn');
const selectedBgmUrl = wl.config?.assets?.bgm ? STUDIO_SELECTED_BGM_URL : undefined;
setStudioSelectedBgmUrl(selectedBgmUrl);
const GOVERNOR_DISABLED = new URLSearchParams(location.search).get('governor') === '0';
const CAPTURE = location.search.includes('capture=1');

const appEl = document.getElementById('app') as HTMLElement;
const canvasEl = document.getElementById('gl') as HTMLCanvasElement;
const bootEl = document.getElementById('boot') as HTMLElement | null;
const bootBarEl = document.getElementById('boot-bar');
const bootStatusEl = document.getElementById('boot-status');

const COUNTDOWN_BEAT_MS = 540;

let destroyed = false;
let platform: WebPlatform;
let appFeel: AppFeel | null = null;
let storage: WebPlatform['storage'];
let audio: AppAudio;
let haptics: Haptics;
let stage: Stage3D;
let scene: CubeTurnScene;
let ui: AppUI;

let phase: AppPhase = 'boot';
let options: GameOptions;
let reducedMotion = false;
let mode: CubeMode = 'timed';
let themeId: CubeThemeId = 'gold';
let gameState: CubeTurnState | null = null;
let attractState: CubeTurnState | null = null;
let lastResult: ResultInfo | null = null;
let sheetReturn: 'none' | 'pause' | 'menu' = 'none';
let countdownMs = 0;
let countdownShown = -1;
let goHideAt = 0;
let autoInput = false;
let autoTurnTimer = 0;
let lastActionAt = 0;
let hintShownAt = -1;
let scrambleStarted = false;
let finishQueued: 'solved' | 'timeout' | 'moves' | null = null;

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

function t(key: string, params?: Record<string, string | number>): string {
  const brand = wl.brandText(key);
  if (brand !== null) return brand;
  return translate(options?.lang ?? 'zh', key, params);
}

function cubeText(key: string, raw: string, _lang: Lang): string {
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

function formatDay(key: string): string {
  if (key.length !== 8) return key;
  return `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}`;
}

function faceLabel(face: CubeFace): string {
  return t(`face.${face}`);
}

function moveLabel(move: string): string {
  const { face, prime } = parseMove(move as CubeMove);
  return `${faceLabel(face)}${prime ? ' ↺' : ' ↻'}`;
}

const todayKey = (): string => dailyKeyFor(new Date());

function modeLabel(st: CubeTurnState): string {
  if (st.mode === 'moves') return t('mode.moves');
  if (st.mode === 'daily') return `${t('mode.daily')} · ${formatDay(st.dayKey ?? todayKey())}`;
  return t('mode.timed');
}

function snapshotCubies(st: CubeTurnState): CubeCubie[] {
  return st.cubies.map((c) => ({ id: c.id, home: [...c.home] as [number, number, number], pos: [...c.pos] as [number, number, number], rot: [...c.rot] as CubeCubie['rot'] }));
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
  if (options.hintDelaySec !== prev.hintDelaySec) lastActionAt = performance.now();
  if (options.haptics !== prev.haptics) haptics.setEnabled(options.haptics);
  if (options.theme !== prev.theme) applyTheme(options.theme, false);
  syncSettingsUi();
  if (withCue) cue('ui.toggle');
}

function applyTheme(id: CubeThemeId, announce: boolean): void {
  const next = CUBE_THEMES.includes(id) ? id : 'gold';
  const changed = next !== themeId;
  themeId = next;
  if (options.theme !== next) {
    options = { ...options, theme: next };
    if (storage) saveOptions(storage, options);
  }
  appEl.dataset.theme = next;
  if (scene) scene.setTheme(next);
  if (phase === 'menu' || phase === 'playing' || phase === 'paused' || phase === 'countdown' || phase === 'result') startMusic(next);
  refreshMenu();
  if (announce && changed) {
    cue('ui.toggle');
    ui.toast(t('toast.theme', { name: t(`theme.${next}`) }));
  }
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

/**
 * 主界面 DOM 实测让位（px）：取景带据此避开 HUD / Dock / 主菜单卡片，而不是写死百分比。
 * 元素隐藏时返回 0，由场景按机型方向回退到内置估值。
 */
function readChrome(menu: boolean): { hudBottom: number; dockTop: number; menuLeft: number; menuHeroBottom: number; menuCardsTop: number } {
  const H = viewH;
  const rectOf = (el: Element | null): DOMRect | null => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? r : null;
  };
  if (menu) {
    const hero = rectOf(document.querySelector('#menu .hop-menu-hero'));
    const modes = rectOf(document.querySelector('#menu .hop-modes'));
    const body = rectOf(document.querySelector('#menu .hop-menu-body'));
    return {
      hudBottom: 0,
      dockTop: 0,
      menuLeft: viewW > H && body ? Math.round(body.left) : 0,
      menuHeroBottom: hero ? Math.round(hero.bottom) : 0,
      menuCardsTop: modes ? Math.round(modes.top) : 0,
    };
  }
  const hud = rectOf(document.querySelector('#hud'));
  const dock = rectOf(document.querySelector('#controls'));
  return {
    hudBottom: hud ? Math.round(hud.bottom) : 0,
    dockTop: dock ? Math.round(dock.top) : 0,
    menuLeft: 0,
    menuHeroBottom: 0,
    menuCardsTop: 0,
  };
}

/** 按当前阶段（主菜单 / 游玩）同步场景视口：实测安全区 + 主界面让位 → 取景。 */
function syncSceneViewport(): void {
  if (!scene) return;
  const menu = phase === 'menu';
  scene.setViewport(viewW, viewH, menu, readSafeArea(), readChrome(menu));
  updateViewReport();
}

function resizeNow(): void {
  resizeQueued = false;
  viewW = Math.max(1, appEl.clientWidth || window.innerWidth);
  viewH = Math.max(1, appEl.clientHeight || window.innerHeight);
  const insets = readSafeArea();
  if (stage) stage.resize(viewW, viewH, insets);
  syncSceneViewport();
}

function buildMenuInfo(): MenuInfo {
  return {
    bests: loadBests(storage),
    timedSeconds: options.timedSeconds,
    movesBudget: options.movesBudget,
    theme: themeId,
    dailyKey: todayKey(),
    depthTimed: options.scrambleDepth,
    depthMoves: options.scrambleDepth,
    depthDaily: CUBE_SCRAMBLE_DEPTH.daily,
  };
}

function refreshMenu(): void {
  if (!ui) return;
  ui.renderMenu(buildMenuInfo());
}

function makeAttract(): CubeTurnState {
  const st = createCubeState();
  startCubeTurn(st, { mode: 'timed', seed: 0x51f0 });
  let guard = 0;
  while (st.phase === 'scrambling' && guard < 64) {
    guard += 1;
    const mv = st.scramble[st.scramble.length - st.scrambleLeft];
    if (!mv) break;
    applyCubeMove(st, mv, 'scramble');
  }
  return st;
}

function startMusic(theme: CubeThemeId): void {
  try {
    const bgm = bgmForTheme(theme);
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
  // HUD / Dock 的显隐刚随阶段切换 → 立即按实测让位重取景（暂停 / 倒计时期间 Dock 隐藏按回退值）
  if (scene && (p === 'playing' || p === 'countdown' || p === 'paused')) syncSceneViewport();
}

function enterMenu(): void {
  if (!ui) return;
  sheetReturn = 'none';
  ui.showSheet(null);
  ui.showCountdown(null);
  ui.clearPopups();
  ui.setBanner(null);
  gameState = null;
  lastResult = null;
  autoInput = false;
  finishQueued = null;
  goHideAt = 0;
  releaseWakeLock();
  scene.stopCelebrate();
  scene.clearHint();
  scene.skipAnimations(createCubeState().cubies);
  scene.setTheme(themeId);
  scene.setMenuMode(true);
  attractState = makeAttract();
  scene.sync(attractState, 0, { reducedMotion });
  for (const k of ['mode', 'result', 'score', 'lastScore', 'moves', 'movesLeft', 'time', 'faces', 'scramble', 'dayKey', 'selected']) delete appEl.dataset[k];
  setPhase('menu');
  // 先渲染主菜单再取景：标题底边 / 首张卡片顶边 / 菜单主体左缘按真实 DOM 实测
  refreshMenu();
  syncSceneViewport();
  try {
    audio?.director.unduck();
    startMusic(themeId);
  } catch {
    /* ignore */
  }
}

function beginRun(m: CubeMode, opts: { skipCountdown?: boolean; seed?: number; dayKey?: string; theme?: CubeThemeId } = {}): void {
  if (!ui || !scene) return;
  void audio.unlockAndPreload();
  mode = m;
  if (opts.theme) applyTheme(opts.theme, false);
  sheetReturn = 'none';
  ui.showSheet(null);
  ui.clearPopups();
  ui.showCountdown(null);
  ui.setBanner(null);
  ui.setDir(false);
  autoInput = false;
  autoTurnTimer = 0;
  lastResult = null;
  finishQueued = null;
  goHideAt = 0;
  attractState = null;
  scrambleStarted = false;

  const st = createCubeState();
  startCubeTurn(st, {
    mode: m,
    seed: opts.seed,
    dayKey: m === 'daily' ? (opts.dayKey ?? todayKey()) : undefined,
    timedSeconds: options.timedSeconds,
    moveLimit: options.movesBudget,
    scrambleDepth: m === 'daily' ? undefined : options.scrambleDepth,
  });
  gameState = st;
  scene.stopCelebrate();
  scene.clearHint();
  scene.skipAnimations(st.cubies);
  scene.setTheme(themeId);
  scene.setMenuMode(false);
  scene.sync(st, 0, { reducedMotion });
  updateViewReport();
  appEl.dataset.mode = m;
  appEl.dataset.theme = themeId;
  appEl.dataset.score = '0';
  appEl.dataset.moves = '0';
  appEl.dataset.faces = '6';
  if (m === 'daily') appEl.dataset.dayKey = st.dayKey ?? '';
  else delete appEl.dataset.dayKey;
  ui.updateHud(st, modeLabel(st));
  syncDatasets();
  startMusic(themeId);
  lastActionAt = performance.now();
  hintShownAt = -1;

  if (opts.skipCountdown) {
    startPlayingNow();
    return;
  }
  countdownMs = COUNTDOWN_BEAT_MS * 3;
  countdownShown = -1;
  setPhase('countdown');
}

function startPlayingNow(): void {
  if (!gameState) return;
  ui.showCountdown(null);
  setPhase('playing');
  lastActionAt = performance.now();
  hintShownAt = -1;
  acquireWakeLock();
}

function onScrambleDone(): void {
  if (!gameState) return;
  ui.showCountdown(0);
  goHideAt = performance.now() + 620;
  cue('ui.go');
  haptic('medium');
  ui.announce(t('live.go'));
  lastActionAt = performance.now();
  hintShownAt = -1;
}

function pause(): void {
  if (phase !== 'playing' || !gameState) return;
  setPhase('paused');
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
  lastActionAt = performance.now();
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
// 玩法：打乱 → 转层 → 提示 → 结算
// ---------------------------------------------------------------------------

interface TurnOutcome {
  ok: boolean;
  solved: boolean;
  phase: string;
  reason?: string;
}

function applyScrambleStep(): void {
  const st = gameState;
  if (!st || st.phase !== 'scrambling') return;
  const mv = st.scramble[st.scramble.length - st.scrambleLeft];
  if (!mv) return;
  const before = snapshotCubies(st);
  const res = applyCubeMove(st, mv, 'scramble');
  const after = snapshotCubies(st);
  if (!res.ok) return;
  scene.animateMove(mv, before, after, { reducedMotion, scramble: true });
  cue('game.land');
  if (res.phase === 'playing') onScrambleDone();
}

function doTurn(face: CubeFace, prime: boolean, source: 'user' | 'auto' = 'user'): TurnOutcome {
  if (!gameState || phase !== 'playing') return { ok: false, solved: false, phase: phase, reason: 'phase' };
  const st = gameState;
  if (st.phase !== 'playing' || scene.isAnimating()) return { ok: false, solved: false, phase: st.phase, reason: 'busy' };
  const move = `${face}${prime ? "'" : ''}` as CubeMove;
  if (!CUBE_MOVES.includes(move)) return { ok: false, solved: false, phase: st.phase, reason: 'invalid' };
  const facesBefore = solvedFaceCount(st);
  const before = snapshotCubies(st);
  const res = applyCubeMove(st, move, 'user');
  const after = snapshotCubies(st);
  if (!res.ok) return { ok: false, solved: false, phase: st.phase, reason: 'invalid' };
  scene.clearHint();
  scene.animateMove(move, before, after, { reducedMotion });
  lastActionAt = performance.now();
  hintShownAt = -1;
  if (source === 'user') {
    cue('game.jump');
    haptic('light');
    ui.popup(moveLabel(move), prime ? 'info' : 'star');
  }
  const facesAfter = solvedFaceCount(st);
  if (facesAfter > facesBefore) {
    cue('game.combo');
    haptic('medium');
    ui.popup(t('pop.faceDone', { face: faceLabel(face) }), 'gold');
    ui.announce(t('live.face', { face: faceLabel(face) }));
  }
  if (res.solved) {
    ui.popup(t('pop.solved'), 'gold');
    finishQueued = 'solved';
  }
  ui.updateHud(st, modeLabel(st));
  syncDatasets();
  return { ok: true, solved: res.solved, phase: res.phase };
}

function showHintNow(auto: boolean): CubeMove | null {
  if (!gameState || gameState.phase !== 'playing') return null;
  const mv = hintCubeTurn(gameState);
  if (!mv) return null;
  scene.showHint(mv, auto ? 2800 : 3600);
  if (!auto) {
    cue('game.shield');
    haptic('light');
  }
  ui.popup(t('pop.hint', { move: moveLabel(mv) }), 'info');
  return mv;
}

function finishRun(reason: 'solved' | 'timeout' | 'moves'): void {
  if (!gameState || phase === 'result') return;
  const st = gameState;
  finishQueued = null;
  const cleared = reason === 'solved';
  const dayKey = st.dayKey ?? todayKey();
  const rec = recordResult(storage, st.mode, cleared ? st.score : 0, cleared ? st.rating : 0, dayKey);
  const isNewBest = cleared && rec.isNewBest;
  const info: ResultInfo = {
    mode: st.mode,
    cleared,
    reason,
    score: cleared ? st.score : 0,
    rating: cleared ? st.rating : 0,
    timeMs: st.elapsedMs,
    moves: st.moves,
    depth: st.scrambleDepth,
    dayKey,
    isNewBest,
  };
  lastResult = info;
  releaseWakeLock();
  setPhase('result');
  appEl.dataset.result = cleared ? 'clear' : reason;
  appEl.dataset.lastScore = String(info.score);
  appEl.dataset.score = String(info.score);
  appEl.dataset.faces = String(solvedFaceCount(st));
  scene.stopCelebrate();
  if (cleared) scene.celebrate(reducedMotion);
  ui.renderResult(info);
  ui.showSheet('result');
  if (cleared) {
    cue('ui.win');
    haptic('success');
    ui.announce(t('live.clear', { score: info.score }));
  } else {
    cue(reason === 'timeout' ? 'sport.whistle' : 'ui.lose');
    haptic('error');
    ui.announce(t('live.fail', { reason: t(reason === 'timeout' ? 'result.timeout' : 'result.moves') }));
  }
  if (isNewBest) {
    window.setTimeout(() => cue('game.combo'), 320);
    ui.toast(t('toast.newBest'));
    ui.popup(t('pop.best'), 'gold');
  }
  try {
    audio?.director.unduck();
  } catch {
    /* ignore */
  }
  syncDatasets();
  refreshMenu();
}

function syncDatasets(): void {
  if (!gameState) return;
  const st = gameState;
  const set = (key: string, val: string): void => {
    if (appEl.dataset[key] !== val) appEl.dataset[key] = val;
  };
  set('score', String(st.score > 0 ? st.score : solvedFaceCount(st) * 120));
  set('moves', String(st.moves));
  set('movesLeft', String(Math.max(0, st.movesLeft)));
  set('faces', String(solvedFaceCount(st)));
  set('scramble', String(st.scrambleLeft));
  set('mode', st.mode);
  set('theme', themeId);
  set('anim', scene.isAnimating() ? '1' : '0');
  if (st.timeLimitMs > 0) set('time', String(Math.ceil(Math.max(0, st.timeLeftMs) / 1000)));
  else delete appEl.dataset.time;
  if (st.mode === 'daily') set('dayKey', st.dayKey ?? '');
  else delete appEl.dataset.dayKey;
}

function updateBanner(): void {
  const st = gameState;
  if (!st) {
    ui.setBanner(null);
    return;
  }
  if (st.phase === 'scrambling') {
    ui.setBanner(`${t('pop.scramble')} ${st.scrambleLeft}`, 'info');
  } else if (st.phase === 'playing' && scene.hintFace()) {
    const mv = scene.hintMove();
    ui.setBanner(mv ? t('pop.hint', { move: moveLabel(mv) }) : null, 'hint');
  } else {
    ui.setBanner(null);
  }
}

// ---------------------------------------------------------------------------
// 输入：拖拽轨道相机 / 双指捏合 / 点击贴纸转面 / 键盘
// ---------------------------------------------------------------------------

const pointers = new Map<number, { x: number; y: number }>();
let dragState: { id: number; lastX: number; lastY: number; startX: number; startY: number; moved: number; t: number } | null = null;
let pinchPrev = 0;
let pinched = false;

function pointerBlocked(ev: PointerEvent): boolean {
  const target = ev.target as HTMLElement | null;
  return !!target?.closest?.('[data-action], input, button, .hop-sheet, #hud, #controls, #menu');
}

function pinchDistance(): number {
  const pts = [...pointers.values()];
  if (pts.length < 2) return 0;
  return Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
}

function onPointerDown(ev: PointerEvent): void {
  if (ev.pointerType === 'mouse' && ev.button !== 0) return;
  if (pointerBlocked(ev)) return;
  pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (pointers.size === 1) {
    dragState = { id: ev.pointerId, lastX: ev.clientX, lastY: ev.clientY, startX: ev.clientX, startY: ev.clientY, moved: 0, t: performance.now() };
    pinched = false;
    pinchPrev = 0;
  } else if (pointers.size === 2) {
    pinchPrev = pinchDistance();
    pinched = true;
  }
}

function onPointerMove(ev: PointerEvent): void {
  const p = pointers.get(ev.pointerId);
  if (!p) return;
  p.x = ev.clientX;
  p.y = ev.clientY;
  if (pointers.size >= 2) {
    const d = pinchDistance();
    if (pinchPrev > 0 && d > 0) scene?.zoomBy(d / pinchPrev);
    pinchPrev = d;
    return;
  }
  if (!dragState || dragState.id !== ev.pointerId) return;
  const dx = ev.clientX - dragState.lastX;
  const dy = ev.clientY - dragState.lastY;
  dragState.lastX = ev.clientX;
  dragState.lastY = ev.clientY;
  dragState.moved += Math.abs(dx) + Math.abs(dy);
  if (phase === 'playing' && dragState.moved > 8) scene.orbitBy(dx, dy);
}

function onPointerUp(ev: PointerEvent): void {
  const had = pointers.delete(ev.pointerId);
  if (!had) return;
  if (pointers.size === 0) {
    pinchPrev = 0;
  } else if (pointers.size === 1) {
    // 双指松开一指：用剩下那指重新开始拖拽，不再视为点击
    const rest = [...pointers.entries()][0];
    if (rest) dragState = { id: rest[0], lastX: rest[1].x, lastY: rest[1].y, startX: rest[1].x, startY: rest[1].y, moved: 99, t: performance.now() };
    pinchPrev = 0;
    return;
  }
  const s = dragState;
  dragState = null;
  if (!s || s.id !== ev.pointerId) return;
  if (phase !== 'playing' || pinched) return;
  const moved = Math.hypot(ev.clientX - s.startX, ev.clientY - s.startY);
  if (moved > 12 || performance.now() - s.t > 520) return;
  if (pointerBlocked(ev)) return;
  if (!gameState || gameState.phase !== 'playing') return;
  void audio?.unlockAndPreload();
  const rect = canvasEl.getBoundingClientRect();
  const face = scene.pickFaceAt(ev.clientX - rect.left, ev.clientY - rect.top);
  if (face) {
    doTurn(face, ui.dirIsPrime, 'user');
  }
}

function onWheel(ev: WheelEvent): void {
  if (phase !== 'playing' && phase !== 'paused') return;
  ev.preventDefault();
  scene?.zoomBy(ev.deltaY > 0 ? 1.06 : 1 / 1.06);
}

function onKeyDown(ev: KeyboardEvent): void {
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
  if (ev.key === 'h' || ev.key === 'H') {
    ev.preventDefault();
    showHintNow(false);
    lastActionAt = performance.now();
    return;
  }
  const upper = ev.key.length === 1 ? ev.key.toUpperCase() : '';
  if ((CUBE_FACES as readonly string[]).includes(upper)) {
    ev.preventDefault();
    const base = ev.getModifierState?.('CapsLock') ?? false;
    const shift = ev.shiftKey;
    // 默认与 Dock 当前转向一致；Shift / CapsLock 取反
    doTurn(upper as CubeFace, shift !== base ? !ui.dirIsPrime : ui.dirIsPrime, 'user');
    lastActionAt = performance.now();
  }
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
      if (phase === 'menu') startMusic(themeId);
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
      const m: CubeMode = data.mode === 'moves' || data.mode === 'daily' ? data.mode : 'timed';
      cue('ui.confirm');
      beginRun(m);
    } else if (action === 'turn') {
      const f = data.face as CubeFace;
      if ((CUBE_FACES as readonly string[]).includes(f)) {
        doTurn(f, ui.dirIsPrime, 'user');
        lastActionAt = performance.now();
      }
    } else if (action === 'toggle-dir') {
      ui.setDir(!ui.dirIsPrime);
      cue('ui.tap');
      haptic('light');
    } else if (action === 'set-theme') {
      const id = data.theme as CubeThemeId;
      if (CUBE_THEMES.includes(id)) applyTheme(id, true);
    } else if (action === 'pause') {
      pause();
    } else if (action === 'resume') {
      cue('ui.tap');
      resume();
    } else if (action === 'restart') {
      cue('ui.confirm');
      beginRun(mode);
    } else if (action === 'hint') {
      showHintNow(false);
      lastActionAt = performance.now();
      hintShownAt = lastActionAt;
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
    if (attractState) scene.sync(attractState, frameMs, { reducedMotion });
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
    ui.updateHud(gameState, modeLabel(gameState));
    if (countdownMs <= 0) startPlayingNow();
  } else if (phase === 'playing' && gameState) {
    const st = gameState;
    if (goHideAt && now >= goHideAt) {
      goHideAt = 0;
      ui.showCountdown(null);
    }
    // 1) 打乱编排：上一转动画结束就立刻转下一层
    if (st.phase === 'scrambling') {
      if (!scrambleStarted) {
        scrambleStarted = true;
        scrambleStarted = true;
        ui.toast(t('toast.scramble'));
        ui.announce(t('live.scramble'));
        cue('game.slide');
      }
      if (!scene.isAnimating()) applyScrambleStep();
    } else {
      // 2) 计时 / 判定推进（仅 kernel playing 生效）
      stepCubeTurn(st, frameMs);
      // 3) 自动托管（验收 / 演示）：沿提示路径自动走
      if (autoInput && st.phase === 'playing' && !scene.isAnimating()) {
        autoTurnTimer -= frameMs;
        if (autoTurnTimer <= 0) {
          autoTurnTimer = 120;
          const mv = hintCubeTurn(st);
          if (mv) {
            const p = parseMove(mv);
            doTurn(p.face, p.prime, 'auto');
          }
        }
      } else if (!autoInput && options.hintDelaySec > 0 && st.phase === 'playing' && !scene.isAnimating()) {
        // 4) 空闲自动提示
        if (now - lastActionAt >= options.hintDelaySec * 1000 && hintShownAt !== lastActionAt) {
          hintShownAt = lastActionAt;
          showHintNow(true);
        }
      }
      // 5) 终局判定（等转层动画落定再弹结算）
      if (st.phase === 'solved') finishQueued = 'solved';
      else if (st.phase === 'failed') finishQueued = st.failReason ?? 'timeout';
      if (finishQueued && !scene.isAnimating()) {
        finishRun(finishQueued);
      }
    }
    if (phase === 'playing') {
      scene.sync(st, frameMs, { reducedMotion });
      ui.updateHud(st, modeLabel(st));
      updateBanner();
      syncDatasets();
    }
  } else if (phase === 'paused' && gameState) {
    scene.sync(gameState, 0, { reducedMotion });
    ui.updateHud(gameState, modeLabel(gameState));
  } else if (phase === 'result' && gameState) {
    scene.sync(gameState, frameMs, { reducedMotion });
    ui.updateHud(gameState, modeLabel(gameState));
    updateBanner();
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
// 调试 / 验收 API（window.__cubeTurn）
// ---------------------------------------------------------------------------

const debug = {
  version: VERSION,
  ready: false,
  errors,
  start(m: CubeMode = 'timed', opts: { skipCountdown?: boolean; seed?: number; dayKey?: string; theme?: CubeThemeId } = {}): string {
    if (!['timed', 'moves', 'daily'].includes(m)) throw new Error(`bad mode: ${m}`);
    beginRun(m, opts);
    return phase;
  },
  menu(): void {
    enterMenu();
  },
  restart(): void {
    beginRun(mode);
  },
  retry(): void {
    beginRun(mode, { skipCountdown: true });
  },
  skipCountdown(): boolean {
    if (phase !== 'countdown') return false;
    countdownMs = 0;
    startPlayingNow();
    return true;
  },
  finishScramble(): boolean {
    if (!gameState) return false;
    const st = gameState;
    if (st.phase !== 'scrambling') return st.phase === 'playing';
    let guard = 0;
    while (st.phase === 'scrambling' && guard < 64) {
      guard += 1;
      const mv = st.scramble[st.scramble.length - st.scrambleLeft];
      if (!mv) break;
      applyCubeMove(st, mv, 'scramble');
    }
    scene.skipAnimations(st.cubies);
    if ((st.phase as string) === 'playing') onScrambleDone();
    syncDatasets();
    ui.updateHud(st, modeLabel(st));
    return true;
  },
  turn(face: CubeFace, prime = false): TurnOutcome {
    return doTurn(face, !!prime, 'user');
  },
  turnMove(move: CubeMove): TurnOutcome {
    const p = parseMove(move);
    return doTurn(p.face, p.prime, 'user');
  },
  hint(): string | null {
    return showHintNow(false);
  },
  autoInput(on: boolean): void {
    autoInput = !!on;
    autoTurnTimer = 0;
  },
  isAnimating(): boolean {
    return !!scene?.isAnimating();
  },
  finishAnimations(): void {
    if (gameState) scene.skipAnimations(gameState.cubies);
  },
  forceFail(reason: 'timeout' | 'moves' = 'timeout'): boolean {
    if (!gameState || phase !== 'playing' || gameState.phase !== 'playing') return false;
    forceFailCubeTurn(gameState, reason);
    scene.skipAnimations(gameState.cubies);
    finishRun(reason);
    return true;
  },
  forceFinish(reason: 'solved' | 'timeout' | 'moves' = 'solved'): boolean {
    if (!gameState || phase !== 'playing') return false;
    if (reason === 'solved' && gameState.phase === 'playing') {
      gameState.score = 1234;
      gameState.rating = 3;
    }
    scene.skipAnimations(gameState.cubies);
    finishRun(reason);
    return true;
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
  openSheet(kind: Exclude<SheetKind, null>): string | null {
    if (kind === 'settings') {
      sheetReturn = phase === 'paused' ? 'pause' : 'menu';
      syncSettingsUi();
    }
    ui.showSheet(kind);
    return ui.sheetKind;
  },
  closeSheet(): void {
    ui.showSheet(null);
  },
  sheetKind(): SheetKind {
    return ui.sheetKind;
  },
  phase(): AppPhase {
    return phase;
  },
  mode(): CubeMode {
    return mode;
  },
  theme(): CubeThemeId {
    return themeId;
  },
  setTheme(id: CubeThemeId): void {
    applyTheme(id, true);
  },
  dir(): boolean {
    return ui.dirIsPrime;
  },
  setDir(prime: boolean): void {
    ui.setDir(!!prime);
  },
  getState(): Record<string, unknown> | null {
    const st = gameState;
    if (!st) return null;
    return {
      mode: st.mode,
      phase: st.phase,
      failReason: st.failReason,
      moves: st.moves,
      moveLimit: st.moveLimit,
      movesLeft: st.movesLeft,
      timeLimitMs: st.timeLimitMs,
      timeLeftMs: round1(st.timeLeftMs),
      elapsedMs: round1(st.elapsedMs),
      scramble: [...st.scramble],
      scrambleLeft: st.scrambleLeft,
      scrambleDepth: st.scrambleDepth,
      plan: [...st.plan],
      planLen: st.plan.length,
      history: [...st.history],
      seed: st.seed,
      dayKey: st.dayKey,
      score: st.score,
      rating: st.rating,
      faces: solvedFaceCount(st),
      cubies: st.cubies.length,
      solved: st.phase === 'solved',
    };
  },
  options(): GameOptions {
    return { ...options };
  },
  setOptions(patch: Partial<GameOptions>): void {
    applyOptionsPatch(patch, false);
  },
  bests(): ReturnType<typeof loadBests> {
    return loadBests(storage);
  },
  lastResult(): ResultInfo | null {
    return lastResult;
  },
  popupCount(): number {
    return ui.popupCount;
  },
  hapticLog(): number[][] {
    return hapticLog.map((h) => [...h]);
  },
  reducedMotion(): boolean {
    return reducedMotion;
  },
  frameReport(): ReturnType<CubeTurnScene['frameReport']> | null {
    try {
      return scene.frameReport();
    } catch {
      return null;
    }
  },
  info(): Record<string, unknown> {
    return { ...scene.info(), phase, mode, theme: themeId, quality: stage.qualityPreset.key, fps: Math.round(fpsEstimate), ...debug.vfit() };
  },
  vfit(): { vfit: string; vframe: string } {
    return { vfit: appEl.dataset.vfit ?? '', vframe: appEl.dataset.vframe ?? '' };
  },
  canvasRect(): { left: number; top: number; width: number; height: number } {
    const r = canvasEl.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  },
  projectFace(face: CubeFace): { x: number; y: number; visible: boolean } {
    return scene.projectFace(face);
  },
  projectWorld(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    return scene.projectWorld(x, y, z);
  },
  pickAt(clientX: number, clientY: number): CubeFace | null {
    const r = canvasEl.getBoundingClientRect();
    return scene.pickFaceAt(clientX - r.left, clientY - r.top);
  },
  stageStats(): ReturnType<Stage3D['getStats']> {
    return stage.getStats();
  },
  audioState(): { unlocked: boolean; muted: boolean; music: string | null } {
    return { unlocked: audio.director.unlocked, muted: audio.director.muted, music: audio.director.currentMusic };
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
  whitelabel(): { active: boolean; source: string; template: string | null; brand: string | null; sw: boolean } {
    return { active: wl.config !== null, source: wl.source, template: wl.config?.template ?? null, brand: wl.config?.brand.name ?? null, sw: wl.pwaAllowed() };
  },
};

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

// 把面统计与着色索引暴露给单测式调试（确保 COLOR_OF_FACE 与贴纸朝向勾稽）
export function debugStickerCheck(cubies: readonly CubeCubie[]): { ok: boolean; bad: number } {
  let bad = 0;
  for (const c of cubies) {
    for (const axis of [0, 1, 2] as const) {
      const h = c.home[axis] ?? 0;
      if (h === 0) continue;
      const v: [number, number, number] = [0, 0, 0];
      v[axis] = h;
      const n = mat3Apply(c.rot as unknown as [number, number, number, number, number, number, number, number, number], v[0], v[1], v[2]);
      const cur = faceNameOfVector(n[0], n[1], n[2]);
      if (COLOR_OF_FACE[cur] < 0) bad += 1;
    }
  }
  return { ok: bad === 0, bad };
}

declare global {
  interface Window {
    __cubeTurn?: typeof debug;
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
  themeId = options.theme;
  appEl.dataset.theme = themeId;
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

  ui = new AppUI(document.getElementById('ui') as HTMLElement, uiActions, cubeText, () => (wl.config ? `${wl.config.brand.name} · ${wl.config.brand.subtitle}` : null));
  ui.applyTexts(options.lang);
  document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';
  ui.setDir(false);
  refreshMenu();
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

  let stickerUrl = './assets/textures/tex-cube-sticker.jpg';
  try {
    const res = await fetch(stickerUrl);
    if (res.ok) {
      stickerUrl = URL.createObjectURL(await res.blob());
    }
  } catch {
    /* 回退到直接 URL */
  }
  let stickerNormalUrl: string | undefined = './assets/textures/tex-cube-sticker-normal.jpg';
  try {
    const res = await fetch(stickerNormalUrl);
    if (res.ok) {
      stickerNormalUrl = URL.createObjectURL(await res.blob());
    }
  } catch {
    stickerNormalUrl = undefined;
  }

  const assets: CubeTurnAssets = {
    cubie: lookupAsset(loaded, 'cubie'),
    sticker: lookupAsset(loaded, 'sticker'),
    plinths: [lookupAsset(loaded, 'plinth-gold'), lookupAsset(loaded, 'plinth-wood'), lookupAsset(loaded, 'plinth-crystal')],
    ornaments: {
      gold: lookupAsset(loaded, 'crown'),
      wood: lookupAsset(loaded, 'sprout'),
      crystalA: lookupAsset(loaded, 'crystal-a'),
      crystalB: lookupAsset(loaded, 'crystal-b'),
    },
    ring: lookupAsset(loaded, 'ring'),
    stickerUrl,
    stickerNormalUrl,
  };

  scene = new CubeTurnScene(stage, assets);
  scene.setTheme(themeId);
  resizeNow();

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
  window.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('pointercancel', onPointerUp, { passive: true });
  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('blur', () => {
    pointers.clear();
    dragState = null;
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
  window.__cubeTurn = debug;
  appEl.dataset.ready = '1';
  appEl.dataset.version = VERSION;
  setPhase('boot');
  enterMenu();

  // PWA 快捷方式：?start=timed / moves / daily
  const shortcut = new URLSearchParams(location.search).get('start');
  if (shortcut === 'timed' || shortcut === 'moves' || shortcut === 'daily') beginRun(shortcut);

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

// 防止未使用告警：调试辅助在验收期由 window.__cubeTurn 调用
void debugStickerCheck;