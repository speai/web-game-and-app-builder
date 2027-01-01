// 立体推箱（sokoban3d · Box Push 3D）app 主入口：
// 启动加载 → 主菜单（自动托管演示 + 三模式卡 + 3 章 24 关选择）→ 倒计时 → 点格寻路 / 滑动 / 方向键推箱 → 撤销 / 提示 / 重置 → 结算 → 下一关。
// 3D 只依赖 @games3d/render；玩法全部在 @games3d/kernel-sokoban3d。

import './style.css';
import { STUDIO_SELECTED_BGM_URL, setStudioSelectedBgmUrl } from './options.js';
import { AssetLoader3D, applySharedTextures, createStage3D, type LoadedAsset, type LoadedGlb, type SharedTextureMaterialBinding, type SharedTextureSet, type Stage3D } from '@games3d/render';
import { createAppFeel, createPlatform, type AppFeel, type WebPlatform } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  CHAR_DIR,
  DIR_CHARS,
  DIR_DELTA,
  SOKOBAN_LEVELS,
  SOKOBAN_LEVEL_COUNT,
  budgetFor,
  buildNeighbors,
  canUndo,
  clearDailyCache,
  createSokoban,
  dailyKeyFor,
  drainSokobanEvents,
  generateDailyBoard,
  hintSokoban,
  isDeadlocked,
  resetSokoban,
  solveHint,
  stateToBoard,
  tickSokoban,
  tryMove,
  undoSokoban,
  walkPath,
  type Dir,
  type SokobanBoardDef,
  type SokobanEvent,
  type SokobanMode,
  type SokobanState,
} from '@games3d/kernel-sokoban3d';
import { createAppAudio, type AppAudio } from './audio.js';
import { translate } from './i18n.js';
import {
  MODEL_IDS,
  bgmForChapter,
  clearedCount,
  isLevelUnlocked,
  loadBests,
  loadOptions,
  mergeWhitelabelOptions,
  modelUrl,
  recordResult,
  saveLastLevel,
  saveOptions,
  totalStars,
  type GameOptions,
  type Lang,
  type ModelId,
  type QualitySetting,
} from './options.js';
import { SokobanScene, type SokobanAssetMap } from './scene.js';
import { AppUI, type AppPhase, type LevelCardInfo, type MenuInfo, type ResultInfo, type SheetKind } from './ui.js';

const VERSION = '1.1.0';
const wl = createWhitelabelRuntime('sokoban3d');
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
const STEP_INTERVAL_MS = 105;
const AUTOPLAY_STEP_MS = 170;
const WIN_TO_RESULT_MS = 720;
const ATTRACT_START_MS = 900;

let destroyed = false;
let platform: WebPlatform;
let appFeel: AppFeel | null = null;
let storage: WebPlatform['storage'];
let audio: AppAudio;
let haptics: Haptics;
let stage: Stage3D;
let scene: SokobanScene;
// 0.16.0 视觉升级：GLB 只导出几何 + 材质名，1024² 基色 / 512² 法线贴图运行时按材质名共享绑定（见 @games3d/render applySharedTextures）
let sharedTextureSet: SharedTextureSet | null = null;
const SHARED_TEXTURE_BINDINGS: SharedTextureMaterialBinding[] = [
  { material: 'CrateFace', file: 'tex-sokoban3d-wood-crate.jpg', normal: true },
  { material: 'FloorCabin', file: 'tex-sokoban3d-wood-planks.jpg', normal: true },
  { material: 'WallCabin', file: 'tex-sokoban3d-cabin-wall.jpg', normal: true },
  { material: 'FireplaceStone', file: 'tex-sokoban3d-stone-hearth.jpg', normal: true },
  { material: 'ShelfWood', file: 'tex-sokoban3d-wood-planks.jpg', normal: true },
  { material: 'RugWeave', file: 'tex-sokoban3d-rug-weave.jpg', normal: true },
  { material: 'FloorGarden', file: 'tex-sokoban3d-stone-cobble.jpg', normal: true },
  { material: 'WallGarden', file: 'tex-sokoban3d-hedge-leaf.jpg', normal: true },
  { material: 'FountainStoneTex', file: 'tex-sokoban3d-stone-cobble.jpg', normal: true },
  { material: 'FloorIce', file: 'tex-sokoban3d-ice-slab.jpg', normal: true, emissive: 0.16 },
  { material: 'WallIce', file: 'tex-sokoban3d-ice-block.jpg', normal: true, emissive: 0.14 },
];
let ui: AppUI;

let phase: AppPhase = 'boot';
let options: GameOptions;
let reducedMotion = false;
let mode: SokobanMode = 'level';
let levelIndex = 0;
let runDayKey = '';
let gameState: SokobanState | null = null;
let attractState: SokobanState | null = null;
let attractLevel = 0;
let attractChapter = 0;
let attractTimer = 0;
let attractWait = 0;
let lastResult: ResultInfo | null = null;
let sheetReturn: 'none' | 'pause' | 'menu' = 'none';
let countdownMs = 0;
let countdownShown = -1;
let goHideAt = 0;
let lastChapter = 0;
let autoInput = false;
let autoStepTimer = 0;
let moveQueue: Dir[] = [];
let nextQueueAt = 0;
let lastActionAt = 0;
let hintShownAt = -1;
let winAt = 0;
let movesWarned = false;
let undosUsed = 0;
let forceReason: 'won' | 'moves' = 'moves';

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

function wlText(key: string, raw: string, _lang: Lang): string {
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

function levelDef(i: number): SokobanBoardDef {
  return SOKOBAN_LEVELS[clamp(Math.round(i), 0, SOKOBAN_LEVEL_COUNT - 1)] ?? SOKOBAN_LEVELS[0];
}

function levelName(i: number): string {
  const lv = levelDef(i);
  return options?.lang === 'en' ? lv.nameEn : lv.name;
}

function chapterName(ch: number): string {
  return t(`menu.chapter.${ch === 1 ? 'garden' : ch === 2 ? 'igloo' : 'cabin'}`);
}

function todayKey(): string {
  return dailyKeyFor(new Date());
}

function levelLabel(state: SokobanState): string {
  if (state.mode === 'level') return t('hud.levelLabel', { n: state.levelIndex + 1, name: levelName(state.levelIndex) });
  if (state.mode === 'daily') return t('hud.dailyTitle', { day: state.dayKey });
  return t('hud.movesTitleN', { n: state.levelIndex + 1 });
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
    refreshResultTexts();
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
  syncSettingsUi();
  if (withCue) cue('ui.toggle');
}

function refreshResultTexts(): void {
  if (ui.sheetKind === 'result' && lastResult) {
    const lr = lastResult;
    const name = lr.mode === 'level' ? levelName(lr.levelIndex) : lr.levelName;
    ui.renderResult({ ...lr, levelName: name });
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

function resizeNow(): void {
  resizeQueued = false;
  viewW = Math.max(1, appEl.clientWidth || window.innerWidth);
  viewH = Math.max(1, appEl.clientHeight || window.innerHeight);
  if (stage) stage.resize(viewW, viewH, readSafeArea());
  if (scene) scene.setViewport(viewW, viewH, phase === 'menu');
  updateViewReport();
}

function defaultStartLevel(): number {
  return clamp(options.startChapter * 8, 0, SOKOBAN_LEVEL_COUNT - 1);
}

function savedStartLevel(): number {
  const base = defaultStartLevel();
  const last = storage.getJson<number | null>('sokoban3d.lastLevel.v1', null);
  if (typeof last !== 'number' || !Number.isFinite(last)) return base;
  const idx = clamp(Math.round(last), 0, SOKOBAN_LEVEL_COUNT - 1);
  const bests = loadBests(storage);
  if (Math.floor(idx / 8) < options.startChapter) return base;
  // 起始章节内的关卡直接可进；之后的关卡必须已解锁
  if (Math.floor(idx / 8) === options.startChapter) return idx;
  return isLevelUnlocked(bests, idx, options.startChapter) ? idx : base;
}

function buildMenuInfo(): MenuInfo {
  const bests = loadBests(storage);
  const levels: LevelCardInfo[] = SOKOBAN_LEVELS.map((lv, index) => ({
    index,
    name: options.lang === 'en' ? lv.nameEn : lv.name,
    chapter: lv.chapter,
    unlocked: isLevelUnlocked(bests, index, options.startChapter),
    stars: bests.levels[index]?.stars ?? 0,
    score: bests.levels[index]?.score ?? 0,
    bestMoves: bests.levels[index]?.bestMoves ?? 0,
  }));
  const dayKey = todayKey();
  const dailyDoneToday = bests.daily.lastDay === dayKey;
  const streak = dailyDoneToday ? Math.max(1, bests.daily.streak) : 0;
  return {
    levels,
    bests,
    startLevel: savedStartLevel(),
    starsTotal: totalStars(bests),
    starsMax: SOKOBAN_LEVEL_COUNT * 3,
    dayKey,
    dailyDoneToday,
    dailyStreak: streak,
    dailyBestScore: bests.daily.bestScore,
    movesCompleted: bests.moves.completed,
    movesBestScore: bests.moves.bestScore,
    cleared: clearedCount(bests),
  };
}

function refreshMenu(): void {
  if (!ui) return;
  ui.renderMenu(buildMenuInfo());
}

function makeAttract(chapter: number): SokobanState {
  const ch = clamp(Math.round(chapter), 0, 2);
  // 每章挑本章第一关带 ≥2 个箱子的关卡做自动演示（单箱太冷清；演示舞台要有箱子与目标垫的互动）
  const chapterStart = clamp(ch * 8, 0, SOKOBAN_LEVEL_COUNT - 1);
  let base = clamp(ch * 8 + 1, 0, SOKOBAN_LEVEL_COUNT - 1);
  for (let i = 0; i < 8 && chapterStart + i < SOKOBAN_LEVEL_COUNT; i += 1) {
    const def = SOKOBAN_LEVELS[chapterStart + i];
    const boxes = def.rows.reduce((n, row) => n + (row.match(/[$*]/g)?.length ?? 0), 0);
    if (boxes >= 2) {
      base = chapterStart + i;
      break;
    }
  }
  attractLevel = base;
  const st = createSokoban(SOKOBAN_LEVELS[base], { mode: 'level', levelIndex: base });
  drainSokobanEvents(st);
  return st;
}

function startMusic(chapter: number): void {
  try {
    const bgm = bgmForChapter(chapter);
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
}

function clearRunDatasets(): void {
  for (const k of ['mode', 'result', 'score', 'lastScore', 'moves', 'level', 'chapter', 'time', 'par', 'budget', 'boxes', 'goal', 'dayKey']) delete appEl.dataset[k];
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
  moveQueue = [];
  goHideAt = 0;
  winAt = 0;
  releaseWakeLock();
  scene.clearHint();
  scene.reset();
  scene.setMenuMode(true);
  attractChapter = options.startChapter;
  attractState = makeAttract(attractChapter);
  attractTimer = 0;
  attractWait = 600;
  scene.setViewport(viewW, viewH, true);
  scene.sync(attractState, 0, { reducedMotion });
  updateViewReport();
  setPhase('menu');
  clearRunDatasets();
  refreshMenu();
  try {
    audio?.director.unduck();
    startMusic(attractChapter);
  } catch {
    /* ignore */
  }
}

function beginRun(m: SokobanMode, opts: { level?: number; skipCountdown?: boolean; dayKey?: string } = {}): void {
  void audio.unlockAndPreload();
  mode = m;
  let def: SokobanBoardDef;
  let st: SokobanState;
  clearDailyCache();
  if (m === 'daily') {
    runDayKey = opts.dayKey ?? todayKey();
    def = generateDailyBoard(runDayKey);
    levelIndex = -1;
    st = createSokoban(def, { mode: 'daily', levelIndex: -1, budget: 0 });
  } else {
    levelIndex = clamp(Math.round(opts.level ?? defaultStartLevel()), 0, SOKOBAN_LEVEL_COUNT - 1);
    def = levelDef(levelIndex);
    if (m === 'moves') {
      const budget = budgetFor(def.par, options.moveSlack);
      st = createSokoban(def, { mode: 'moves', levelIndex, budget });
    } else {
      st = createSokoban(def, { mode: 'level', levelIndex, budget: 0 });
    }
  }
  forceReason = 'moves';
  sheetReturn = 'none';
  ui.showSheet(null);
  ui.clearPopups();
  ui.showCountdown(null);
  autoInput = false;
  autoStepTimer = 0;
  moveQueue = [];
  nextQueueAt = 0;
  lastResult = null;
  goHideAt = 0;
  winAt = 0;
  movesWarned = false;
  undosUsed = 0;
  attractState = null;
  scene.clearHint();

  gameState = st;
  lastChapter = st.chapter;
  scene.reset();
  scene.setMenuMode(false);
  scene.setViewport(viewW, viewH, false);
  scene.sync(st, 0, { reducedMotion });
  updateViewReport();
  appEl.dataset.mode = m;
  appEl.dataset.level = String(levelIndex);
  appEl.dataset.chapter = String(st.chapter);
  appEl.dataset.score = '0';
  appEl.dataset.moves = '0';
  appEl.dataset.par = String(st.par);
  appEl.dataset.budget = String(st.budget);
  appEl.dataset.boxes = String(st.boxes.length);
  appEl.dataset.goal = String(st.boxesOnGoal);
  if (m === 'daily') appEl.dataset.dayKey = runDayKey;
  else delete appEl.dataset.dayKey;
  ui.updateHud(st, levelLabel(st), undoLeftNow());
  processEvents();
  syncDatasets();
  startMusic(st.chapter);
  lastActionAt = performance.now();
  hintShownAt = -1;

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
  lastActionAt = performance.now();
  hintShownAt = -1;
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
  sheetReturn = 'none';
  moveQueue = [];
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
// 事件 → 音频 / 粒子 / 飘字 / 播报
// ---------------------------------------------------------------------------

function processEvents(): void {
  if (!gameState) return;
  const events = drainSokobanEvents(gameState);
  if (events.length === 0) return;
  scene.onEvents(events, gameState, reducedMotion);
  for (const ev of events) handleEvent(ev);
}

function handleEvent(ev: SokobanEvent): void {
  if (!gameState) return;
  switch (ev.type) {
    case 'move':
      if (ev.boxId >= 0) {
        cue('game.slide');
        haptic('light');
      } else {
        cue('game.land');
      }
      if (gameState.mode === 'moves' && gameState.budget > 0 && gameState.phase === 'playing') {
        const left = gameState.budget - gameState.moves;
        if (left <= 3 && !movesWarned) {
          movesWarned = true;
          ui.toast(t('toast.movesWarn'));
          ui.popup(t('pop.stepsLeft', { n: left }), 'danger');
        }
        if (left === 3) cue('game.hurt');
      }
      break;
    case 'blocked':
      if (ev.reason !== 'ended') {
        cue('game.bounce');
        haptic('light');
      }
      break;
    case 'place': {
      const total = gameState.boxes.length;
      if (ev.on) {
        cue('game.score');
        haptic('medium');
        if (gameState.boxesOnGoal >= total) ui.popup(t('pop.placeAll'), 'star');
        else ui.popup(t('pop.place'), 'gold');
        ui.announce(t('live.place', { n: gameState.boxesOnGoal, total }));
      } else {
        cue('game.powerdown');
      }
      break;
    }
    case 'undo':
      cue('game.powerdown');
      haptic('light');
      ui.popup(t('pop.undo'), 'info');
      break;
    case 'reset':
      cue('game.powerdown');
      ui.popup(t('pop.reset'), 'info');
      moveQueue = [];
      break;
    case 'hint':
      cue('game.shield');
      haptic('light');
      ui.popup(t('pop.hint'), 'info');
      ui.announce(t('live.hint'));
      break;
    case 'won':
      winAt = performance.now();
      cue('ui.win');
      haptic('success');
      ui.announce(t('live.clear', { score: ev.score }));
      break;
    case 'failed':
      winAt = 0;
      cue('ui.lose');
      haptic('error');
      ui.announce(t('live.fail', { reason: t('result.moves') }));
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
  set('moves', String(st.moves));
  set('par', String(st.par));
  set('budget', String(st.budget));
  set('mode', st.mode);
  set('level', String(st.levelIndex));
  set('chapter', String(st.chapter));
  set('boxes', String(st.boxes.length));
  set('goal', String(st.boxesOnGoal));
  set('time', String(Math.floor(st.timeMs / 1000)));
  if (st.mode === 'daily') set('dayKey', st.dayKey);
}

function finishRun(reason: 'won' | 'moves'): void {
  if (!gameState || phase === 'result') return;
  const st = gameState;
  const cleared = reason === 'won' || st.phase === 'won';
  const bestsBefore = loadBests(storage);
  const dayKey = st.mode === 'daily' ? st.dayKey || runDayKey || todayKey() : '';
  let isNewBest = false;
  let streak = 0;
  if (cleared) {
    const firstWin = st.mode === 'level' ? (bestsBefore.levels[st.levelIndex]?.stars ?? 0) === 0 : false;
    const rec = recordResult(storage, {
      mode: st.mode,
      cleared: true,
      score: st.score,
      rating: st.rating,
      levelIndex: st.levelIndex,
      moves: st.moves,
      pushes: st.pushes,
      dayKey,
    });
    isNewBest = rec.isNewBest || firstWin;
    streak = rec.streak;
    if (st.mode === 'level') {
      if (st.levelIndex + 1 < SOKOBAN_LEVEL_COUNT) saveLastLevel(storage, st.levelIndex + 1);
      else saveLastLevel(storage, 0);
    }
  }
  const name = st.mode === 'level' ? levelName(st.levelIndex) : st.mode === 'daily' ? t('mode.daily') : levelName(st.levelIndex);
  const info: ResultInfo = {
    mode: st.mode,
    cleared,
    reason,
    score: cleared ? st.score : 0,
    rating: cleared ? st.rating : 0,
    moves: st.moves,
    pushes: st.pushes,
    par: st.par,
    budget: st.budget,
    timeMs: st.timeMs,
    levelIndex: st.levelIndex,
    levelName: name,
    isNewBest,
    canNext: cleared && st.mode === 'level' && st.levelIndex + 1 < SOKOBAN_LEVEL_COUNT,
    dayKey,
    streak,
  };
  lastResult = info;
  releaseWakeLock();
  moveQueue = [];
  winAt = 0;
  setPhase('result');
  appEl.dataset.result = cleared ? 'clear' : reason;
  appEl.dataset.lastScore = String(st.score);
  appEl.dataset.score = String(st.score);
  ui.renderResult(info);
  ui.showSheet('result');
  if (!cleared) {
    ui.announce(t('live.fail', { reason: t('result.moves') }));
  }
  if (isNewBest && cleared) {
    window.setTimeout(() => cue('game.combo'), 320);
    ui.toast(st.mode === 'daily' && streak > 0 ? t('toast.dailyDone', { n: streak }) : t('toast.newBest'));
  } else if (cleared && st.mode === 'daily' && streak > 0) {
    ui.toast(t('toast.dailyDone', { n: streak }));
  }
  if (cleared && st.mode === 'level' && st.levelIndex + 1 < SOKOBAN_LEVEL_COUNT) {
    const nextChapter = levelDef(st.levelIndex + 1).chapter;
    if (nextChapter !== st.chapter) window.setTimeout(() => ui.toast(t('toast.chapterShift', { name: chapterName(nextChapter) })), 1500);
  }
  try {
    audio?.director.unduck();
  } catch {
    /* ignore */
  }
  syncDatasets();
  refreshMenu();
}

// ---------------------------------------------------------------------------
// 走子队列 / 寻路
// ---------------------------------------------------------------------------

function enqueueDirs(dirs: Dir[]): void {
  if (!gameState || dirs.length === 0) return;
  moveQueue = dirs.slice(0, 64);
  nextQueueAt = performance.now();
}

function stepDir(dir: Dir): boolean {
  if (!gameState || phase !== 'playing' || gameState.phase !== 'playing') return false;
  lastActionAt = performance.now();
  hintShownAt = -1;
  scene.clearHint();
  const res = tryMove(gameState, dir);
  processEvents();
  syncDatasets();
  return res.ok;
}

function cellCol(cell: number): number {
  return gameState ? cell % gameState.width : 0;
}

function cellRow(cell: number): number {
  return gameState ? Math.floor(cell / gameState.width) : 0;
}

function dirBetween(fr: number, fc: number, tr: number, tc: number): Dir | null {
  if (tr === fr && tc === fc + 1) return 1;
  if (tr === fr && tc === fc - 1) return 3;
  if (tc === fc && tr === fr - 1) return 0;
  if (tc === fc && tr === fr + 1) return 2;
  return null;
}

/** 点格：点空地板 → BFS 寻路走过去；点木箱 → 走到推位把它往前推一格；点墙 → 忽略。 */
function tapCell(row: number, col: number): boolean {
  if (!gameState || phase !== 'playing' || gameState.phase !== 'playing') return false;
  const st = gameState;
  const W = st.width;
  const H = st.height;
  if (row < 0 || col < 0 || row >= H || col >= W) return false;
  const cell = row * W + col;
  if (st.walls[cell] === 1) {
    return false;
  }
  if (cell === st.player) return false;
  lastActionAt = performance.now();
  hintShownAt = -1;
  scene.clearHint();
  const nb = buildNeighbors(W, H, st.walls);
  const pr = cellRow(st.player);
  const pc = cellCol(st.player);
  const boxIdx = st.boxes.indexOf(cell);
  if (boxIdx < 0) {
    const path = walkPath(nb, W * H, st.player, cell, st.boxes);
    if (!path || path.length === 0) return false;
    enqueueDirs(path);
    return true;
  }
  // 点木箱：确定推的方向（优先沿主角→箱子连线的主轴）
  const dr = row - pr;
  const dc = col - pc;
  let pushDir: Dir | null = null;
  if (dr === 0 || dc === 0) {
    pushDir = dirBetween(pr, pc, row, col);
    if (!pushDir) {
      // 同一直线但不相邻：取朝向
      pushDir = dr === 0 ? (dc > 0 ? 1 : 3) : dr > 0 ? 2 : 0;
    }
  } else if (Math.abs(dc) >= Math.abs(dr)) {
    pushDir = dc > 0 ? 1 : 3;
  } else {
    pushDir = dr > 0 ? 2 : 0;
  }
  const [dx, dz] = DIR_DELTA[pushDir];
  const ar = row - dz;
  const ac = col - dx;
  if (ar < 0 || ac < 0 || ar >= H || ac >= W) return false;
  const approach = ar * W + ac;
  if (st.walls[approach] === 1 || st.boxes.includes(approach)) return false;
  const path = walkPath(nb, W * H, st.player, approach, st.boxes);
  if (!path) return false;
  // 若推位被另一个箱子占住或推不动，walkPath 仍能到但推会 blocked —— 由内核给出 blocked 反馈
  const seq: Dir[] = [...path];
  if (seq.length < 64) seq.push(pushDir);
  enqueueDirs(seq);
  return true;
}

let pointerStart: { id: number; x: number; y: number; t: number } | null = null;

function pickCell(clientX: number, clientY: number): { row: number; col: number } | null {
  if (!gameState) return null;
  const rect = canvasEl.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const a = scene.projectCell(0, 0, 0.1);
  const b = scene.projectCell(0, 1, 0.1);
  const spacing = Math.max(14, Math.hypot(a.x - b.x, a.y - b.y));
  const limit = spacing * 0.58;
  let best: { row: number; col: number } | null = null;
  let bestD = limit;
  for (let r = 0; r < gameState.height; r += 1) {
    for (let c = 0; c < gameState.width; c += 1) {
      const p = scene.projectCell(r, c, 0.1);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = { row: r, col: c };
      }
    }
  }
  return best;
}

function onPointerDown(ev: PointerEvent): void {
  if (ev.button !== undefined && ev.button !== 0) return;
  const target = ev.target as HTMLElement | null;
  if (target?.closest?.('[data-action], input, button, .hop-sheet')) return;
  pointerStart = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: performance.now() };
}

function onPointerUp(ev: PointerEvent): void {
  const s = pointerStart;
  if (!s || s.id !== ev.pointerId) return;
  pointerStart = null;
  if (phase !== 'playing' || !gameState || gameState.phase !== 'playing') return;
  const dx = ev.clientX - s.x;
  const dy = ev.clientY - s.y;
  const dist = Math.hypot(dx, dy);
  void audio?.unlockAndPreload();
  if (dist >= 28 && performance.now() - s.t <= 900) {
    // 滑动：沿主轴走一步（清空队列，避免与点选寻路打架）
    moveQueue = [];
    const dir: Dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
    stepDir(dir);
    return;
  }
  if (dist > 16 || performance.now() - s.t > 650) return;
  const cell = pickCell(ev.clientX, ev.clientY);
  if (cell) tapCell(cell.row, cell.col);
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
  if (phase !== 'playing' || !gameState) return;
  const k = ev.key.toLowerCase();
  let dir: Dir | null = null;
  if (k === 'arrowup' || k === 'w') dir = 0;
  else if (k === 'arrowright' || k === 'd') dir = 1;
  else if (k === 'arrowdown' || k === 's') dir = 2;
  else if (k === 'arrowleft' || k === 'a') dir = 3;
  if (dir !== null) {
    ev.preventDefault();
    moveQueue = [];
    stepDir(dir);
    return;
  }
  if (k === 'z') {
    ev.preventDefault();
    doUndo();
    return;
  }
  if (k === 'r') {
    ev.preventDefault();
    doReset();
    return;
  }
  if (k === 'h') {
    ev.preventDefault();
    showHintNow(false);
  }
}

function undoLeftNow(): number {
  if (options.undoLimit >= 99) return Number.POSITIVE_INFINITY;
  return Math.max(0, options.undoLimit - undosUsed);
}

function doUndo(): boolean {
  if (!gameState || phase !== 'playing') return false;
  if (!canUndo(gameState)) return false;
  if (undoLeftNow() <= 0) {
    ui.toast(t('toast.undoLimit'));
    haptic('error');
    return false;
  }
  lastActionAt = performance.now();
  hintShownAt = -1;
  moveQueue = [];
  scene.clearHint();
  const ok = undoSokoban(gameState);
  if (ok) undosUsed += 1;
  processEvents();
  syncDatasets();
  return ok;
}

function doReset(): boolean {
  if (!gameState || phase !== 'playing') return false;
  lastActionAt = performance.now();
  hintShownAt = -1;
  moveQueue = [];
  scene.clearHint();
  winAt = 0;
  movesWarned = false;
  resetSokoban(gameState);
  attractWait = 0;
  processEvents();
  syncDatasets();
  return true;
}

interface HintArrow {
  row: number;
  col: number;
  dir: number;
}

function arrowsForSequence(st: SokobanState, sequence: string, count = 3): HintArrow[] {
  const out: HintArrow[] = [];
  let cell = st.player;
  const W = st.width;
  for (let i = 0; i < sequence.length && out.length < count; i += 1) {
    const d = CHAR_DIR[sequence[i]];
    if (d === undefined) break;
    const [dx, dz] = DIR_DELTA[d];
    const r = Math.floor(cell / W) + dz;
    const c = (cell % W) + dx;
    if (r < 0 || c < 0 || r >= st.height || c >= W) break;
    out.push({ row: r, col: c, dir: d });
    cell = r * W + c;
  }
  return out;
}

function showHintNow(auto: boolean): { dir: Dir; sequence: string; steps: number; method: 'push' | 'moves' } | null {
  if (!gameState || gameState.phase !== 'playing') return null;
  const st = gameState;
  if (auto) {
    const res = solveHint(stateToBoard(st), { maxStates: 40000, maxMs: 160, now: () => performance.now() });
    if (!res) return null;
    scene.showHintArrows(arrowsForSequence(st, res.sequence), 3000);
    return res;
  }
  const h = hintSokoban(st, { maxStates: 120000, maxMs: 420, now: () => performance.now() });
  if (!h) return null;
  scene.showHintArrows(arrowsForSequence(st, h.sequence), 3600);
  processEvents();
  return h;
}

function autoNextDir(st: SokobanState): Dir | null {
  if (st.phase !== 'playing') return null;
  if (st.optimal && st.moves >= 0 && st.moves < st.optimal.length) {
    const d = CHAR_DIR[st.optimal[st.moves]];
    if (d !== undefined) return d;
  }
  const res = solveHint(stateToBoard(st), { maxStates: 30000, maxMs: 90, now: () => performance.now() });
  return res ? res.dir : null;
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
      if (phase === 'menu') startMusic(attractChapter);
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
      const m = (data.mode === 'daily' || data.mode === 'moves' ? data.mode : 'level') as SokobanMode;
      cue('ui.confirm');
      if (m === 'level') {
        const lv = Number(data.level);
        const target = Number.isFinite(lv) ? lv : defaultStartLevel();
        const bests = loadBests(storage);
        if (!isLevelUnlocked(bests, target, options.startChapter)) {
          ui.toast(t('toast.locked'));
          cue('ui.error');
          return;
        }
        beginRun(m, { level: target });
      } else if (m === 'moves') {
        beginRun(m, { level: Number(data.level ?? startMovesLevel()) });
      } else {
        beginRun(m);
      }
    } else if (action === 'step') {
      const d = Number(data.dir);
      if (d === 0 || d === 1 || d === 2 || d === 3) {
        moveQueue = [];
        stepDir(d as Dir);
      }
    } else if (action === 'undo') {
      if (doUndo()) cue('ui.tap');
    } else if (action === 'hint') {
      showHintNow(false);
      lastActionAt = performance.now();
    } else if (action === 'reset') {
      if (doReset()) cue('ui.confirm');
    } else if (action === 'pause') {
      pause();
    } else if (action === 'resume') {
      cue('ui.tap');
      resume();
    } else if (action === 'restart') {
      cue('ui.confirm');
      if (mode === 'daily') beginRun(mode, { dayKey: runDayKey });
      else beginRun(mode, { level: levelIndex });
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

function startMovesLevel(): number {
  const bests = loadBests(storage);
  const saved = savedStartLevel();
  if (isLevelUnlocked(bests, saved, options.startChapter)) return saved;
  return defaultStartLevel();
}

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
      attractTimer += frameMs;
      if (attractWait > 0) {
        attractWait -= frameMs;
      } else if (attractState.phase === 'playing' && attractTimer >= AUTOPLAY_STEP_MS) {
        attractTimer = 0;
        const dir = autoNextDir(attractState);
        if (dir !== null) {
          tryMove(attractState, dir);
          const evs = drainSokobanEvents(attractState);
          scene.onEvents(evs, attractState, reducedMotion);
        } else {
          attractWait = 500;
        }
      } else if (attractState.phase !== 'playing') {
        // 演示通关后停一会再换一关重来
        attractWait = 1700;
        drainSokobanEvents(attractState);
        const next = (attractLevel + 1) % SOKOBAN_LEVEL_COUNT;
        attractLevel = next;
        attractState = createSokoban(SOKOBAN_LEVELS[next], { mode: 'level', levelIndex: next });
        drainSokobanEvents(attractState);
      }
      scene.sync(attractState, frameMs, { reducedMotion });
      if (attractState.chapter !== attractChapter) {
        attractChapter = attractState.chapter;
        startMusic(attractChapter);
      }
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
    ui.updateHud(gameState, levelLabel(gameState), undoLeftNow());
    if (countdownMs <= 0) startPlayingNow();
  } else if (phase === 'playing' && gameState) {
    if (goHideAt && now >= goHideAt) {
      goHideAt = 0;
      ui.showCountdown(null);
    }
    if (gameState.phase === 'playing') tickSokoban(gameState, frameMs);
    if (autoInput && gameState.phase === 'playing') {
      autoStepTimer -= frameMs;
      if (autoStepTimer <= 0) {
        autoStepTimer = AUTOPLAY_STEP_MS;
        const dir = autoNextDir(gameState);
        if (dir !== null) {
          scene.clearHint();
          tryMove(gameState, dir);
        }
      }
    } else if (gameState.phase === 'playing') {
      if (moveQueue.length > 0 && now >= nextQueueAt) {
        const dir = moveQueue.shift() as Dir;
        nextQueueAt = now + STEP_INTERVAL_MS;
        const before = gameState.phase;
        const res = tryMove(gameState, dir);
        if (!res.ok) moveQueue = [];
        void before;
      } else if (
        moveQueue.length === 0 &&
        options.hintDelaySec > 0 &&
        now - lastActionAt >= options.hintDelaySec * 1000 &&
        hintShownAt !== lastActionAt &&
        gameState.phase === 'playing'
      ) {
        hintShownAt = lastActionAt;
        showHintNow(true);
      }
    }
    processEvents();
    if (gameState.chapter !== lastChapter) {
      lastChapter = gameState.chapter;
      startMusic(lastChapter);
      ui.toast(t('toast.chapterShift', { name: chapterName(lastChapter) }));
      ui.popup(chapterName(lastChapter), 'gold');
      ui.announce(t('live.chapter', { name: chapterName(lastChapter) }));
    }
    scene.sync(gameState, frameMs, { reducedMotion });
    ui.updateHud(gameState, levelLabel(gameState), undoLeftNow());
    syncDatasets();
    if (gameState.phase === 'won' && winAt > 0 && now - winAt >= WIN_TO_RESULT_MS) {
      finishRun('won');
    } else if (gameState.phase === 'failed') {
      finishRun('moves');
    }
  } else if (phase === 'paused' && gameState) {
    scene.sync(gameState, 0, { reducedMotion });
    ui.updateHud(gameState, levelLabel(gameState), undoLeftNow());
  } else if (phase === 'result' && gameState) {
    scene.sync(gameState, frameMs, { reducedMotion });
    ui.updateHud(gameState, levelLabel(gameState), undoLeftNow());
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
// 调试 / 验收 API（window.__sokoban）
// ---------------------------------------------------------------------------

const debug = {
  version: VERSION,
  ready: false,
  errors,
  start(m: SokobanMode, opts: { level?: number; skipCountdown?: boolean; dayKey?: string } = {}): boolean {
    const lv = opts.level ?? (m === 'level' ? levelIndex >= 0 ? levelIndex : defaultStartLevel() : mode === 'moves' && levelIndex >= 0 ? levelIndex : startMovesLevel());
    beginRun(m, { level: lv, skipCountdown: opts.skipCountdown, dayKey: opts.dayKey });
    return true;
  },
  setLevel(index: number, skipCountdown = true): boolean {
    beginRun('level', { level: index, skipCountdown });
    return true;
  },
  getState(): SokobanState | null {
    return gameState ? (JSON.parse(JSON.stringify(gameState)) as SokobanState) : null;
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
    if (mode === 'daily') beginRun(mode, { dayKey: runDayKey });
    else beginRun(mode, { level: levelIndex });
  },
  retry(): void {
    if (mode === 'daily') beginRun(mode, { dayKey: runDayKey });
    else beginRun(mode, { level: levelIndex });
  },
  toMenu(): void {
    enterMenu();
  },
  forceFinish(reason: 'won' | 'moves' = 'moves'): ResultInfo | null {
    if (gameState && (phase === 'playing' || phase === 'paused') && gameState.phase === 'playing') {
      forceReason = reason;
      if (ui.sheetKind) ui.showSheet(null);
      if (phase === 'paused') setPhase('playing');
      finishRun(forceReason);
    }
    return lastResult;
  },
  skipCountdown(): void {
    if (phase === 'countdown') startPlayingNow(true);
  },
  autoInput(on = true): boolean {
    autoInput = !!on;
    autoStepTimer = 0;
    return autoInput;
  },
  setAutoInput(on = true): boolean {
    autoInput = !!on;
    autoStepTimer = 0;
    return autoInput;
  },
  tapCell(row: number, col: number): boolean {
    return tapCell(row, col);
  },
  step(dir: number): boolean {
    moveQueue = [];
    if (dir !== 0 && dir !== 1 && dir !== 2 && dir !== 3) return false;
    return stepDir(dir as Dir);
  },
  trySwap(r1: number, c1: number, r2: number, c2: number): boolean {
    // 兼容旧验收脚本：把两点间的一步映射为方向步进
    const d = dirBetween(r1, c1, r2, c2);
    if (d === null) return false;
    return stepDir(d);
  },
  undo(): boolean {
    return doUndo();
  },
  reset(): boolean {
    return doReset();
  },
  hint(): { dir: Dir; sequence: string; steps: number; method: 'push' | 'moves' } | null {
    return showHintNow(false);
  },
  optimal(): string {
    return gameState?.optimal ?? '';
  },
  movesLeft(): number {
    if (!gameState || gameState.mode !== 'moves') return -1;
    return Math.max(0, gameState.budget - gameState.moves);
  },
  deadlocked(): boolean {
    return gameState ? isDeadlocked(gameState) : false;
  },
  projectCell(row: number, col: number, lift = 0.2): { x: number; y: number; visible: boolean } {
    return scene.projectCell(row, col, lift);
  },
  projectWorld(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    return scene.projectWorld(x, y, z);
  },
  cellRect(): { left: number; top: number; width: number; height: number } {
    const r = canvasEl.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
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
  renderInfo(): { quality: string; stats: ReturnType<Stage3D['getStats']>; scene: ReturnType<SokobanScene['info']>; frame: ReturnType<SokobanScene['frameReport']> } {
    return { quality: stage.qualityPreset.key, stats: stage.getStats(), scene: scene.info(), frame: scene.frameReport() };
  },
  hapticLog(): number[][] {
    return hapticLog.map((p) => [...p]);
  },
  sceneGeo(): ReturnType<SokobanScene['info']> {
    return scene.info();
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
  unlocked(index: number): boolean {
    return isLevelUnlocked(loadBests(storage), index, options.startChapter);
  },
  wiped(): void {
    storage.setJson('sokoban3d.best.v1', null);
    refreshMenu();
  },
  audioState(): ReturnType<AppAudio['director']['describe']> {
    return audio.director.describe();
  },
  lastResult(): ResultInfo | null {
    return lastResult;
  },
  attract(): { phase: string; level: number; chapter: number; moves: number; boxesOnGoal: number } | null {
    return attractState
      ? { phase: attractState.phase, level: attractLevel, chapter: attractState.chapter, moves: attractState.moves, boxesOnGoal: attractState.boxesOnGoal }
      : null;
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
  mode(): SokobanMode {
    return mode;
  },
  level(): number {
    return levelIndex;
  },
  startLevel(): number {
    return savedStartLevel();
  },
  dailyKey(): string {
    return todayKey();
  },
  hintShown(): boolean {
    return hintShownAt >= 0;
  },
  clearHint(): void {
    scene.clearHint();
  },
  whitelabel(): { active: boolean; source: string; template: string | null; brand: string | null; sw: boolean } {
    return { active: wl.config !== null, source: wl.source, template: wl.config?.template ?? null, brand: wl.config?.brand.name ?? null, sw: wl.pwaAllowed() };
  },
};

declare global {
  interface Window {
    __sokoban?: typeof debug;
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

  ui = new AppUI(document.getElementById('ui') as HTMLElement, uiActions, wlText, () => (wl.config ? `${wl.config.brand.name} · ${wl.config.brand.subtitle}` : null));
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
      theme: 'ember',
      stylePack: 'natural',
      rig: 'topdown',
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

  const assets: Record<string, LoadedGlb> = {};
  for (const id of MODEL_IDS) assets[id] = lookupAsset(loaded, id);
  const assetMap: SokobanAssetMap = assets;

  try {
    sharedTextureSet = await applySharedTextures(Object.values(assets), SHARED_TEXTURE_BINDINGS);
    scene = new SokobanScene(stage, assetMap);
    await scene.initBackdrop();
  } catch (err) {
    const st = err instanceof Error ? err.stack ?? err.message : String(err);
    setBootProgress(1, `scene: ${st}`);
    errors.push(`scene: ${st}`);
    return;
  }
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
  window.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('pointercancel', () => {
    pointerStart = null;
  });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('blur', () => {
    pointerStart = null;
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
  window.__sokoban = debug;
  appEl.dataset.ready = '1';
  appEl.dataset.version = VERSION;
  setPhase('boot');
  enterMenu();

  // PWA 快捷方式：?start=level / daily / moves
  const shortcut = new URLSearchParams(location.search).get('start');
  if (shortcut === 'level' || shortcut === 'daily' || shortcut === 'moves') {
    beginRun(shortcut, { level: shortcut === 'level' ? defaultStartLevel() : startMovesLevel() });
  }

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
  sharedTextureSet?.dispose();
  sharedTextureSet = null;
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
