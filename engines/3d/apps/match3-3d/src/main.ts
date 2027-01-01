// 宝石三消（match3-3d · Gem Match 3D）app 主入口：
// 启动加载 → 主菜单（自动托管演示 + 三模式卡 + 3 章 24 关选择）→ 倒计时 → 7×7 立体棋盘交换消除（连锁 / 直线火箭 / 炸弹 / 彩虹 / 重排）→ 结算 → 下一关。
// 3D 只依赖 @games3d/render；玩法全部在 @games3d/kernel-match3-3d。

import './style.css';
import { AssetLoader3D, createStage3D, type LoadedAsset, type LoadedGlb, type Stage3D } from '@games3d/render';
import { createAppFeel, createPlatform, type AppFeel, type WebPlatform } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  MATCH3_LEVELS,
  MATCH3_LEVEL_COUNT,
  MATCH3_SIZE,
  autoSwapMatch3,
  createMatch3State,
  drainMatch3Events,
  forceFinishMatch3,
  hintMatch3,
  startMatch3,
  stepMatch3,
  swapMatch3,
  type Coord,
  type Match3Event,
  type Match3Mode,
  type Match3State,
  type SwapResult,
} from '@games3d/kernel-match3-3d';
import { createAppAudio, type AppAudio } from './audio.js';
import { translate } from './i18n.js';
import {
  MODEL_IDS,
  bestFor,
  bgmForChapter,
  STUDIO_SELECTED_BGM_URL,
  loadBests,
  loadOptions,
  mergeWhitelabelOptions,
  modelUrl,
  recordResult,
  saveOptions,
  totalStars,
  type GameOptions,
  type Lang,
  type ModelId,
  type QualitySetting,
} from './options.js';
import { Match3Scene, type Match3Assets } from './scene.js';
import { AppUI, type AppPhase, type LevelCardInfo, type MenuInfo, type ResultInfo, type SheetKind } from './ui.js';

const VERSION = '1.1.0';
const wl = createWhitelabelRuntime('match3-3d');
/** 1.2.0-β：素材库自选配乐（Studio 导出时把所选曲目打包为 studio-selected.mp3）；未选则走模板三章默认 BGM。 */
const selectedBgmUrl = wl.config?.assets?.bgm ? STUDIO_SELECTED_BGM_URL : undefined;
const GOVERNOR_DISABLED = new URLSearchParams(location.search).get('governor') === '0';
const CAPTURE = location.search.includes('capture=1');

const appEl = document.getElementById('app') as HTMLElement;
const canvasEl = document.getElementById('gl') as HTMLCanvasElement;
const bootEl = document.getElementById('boot') as HTMLElement | null;
const bootBarEl = document.getElementById('boot-bar');
const bootStatusEl = document.getElementById('boot-status');

const COUNTDOWN_BEAT_MS = 540;
const LAST_LEVEL_KEY = 'match3-3d.lastLevel.v1';

let destroyed = false;
let platform: WebPlatform;
let appFeel: AppFeel | null = null;
let storage: WebPlatform['storage'];
let audio: AppAudio;
let haptics: Haptics;
let stage: Stage3D;
let scene: Match3Scene;
let ui: AppUI;

let phase: AppPhase = 'boot';
let options: GameOptions;
let reducedMotion = false;
let mode: Match3Mode = 'level';
let levelIndex = 0;
let runSeed: number | undefined;
let gameState: Match3State | null = null;
let attractState: Match3State | null = null;
let attractTimer = 0;
let attractChapter = 0;
let lastResult: ResultInfo | null = null;
let sheetReturn: 'none' | 'pause' | 'menu' = 'none';
let countdownMs = 0;
let countdownShown = -1;
let goHideAt = 0;
let lastChapter = 0;
let lastMovesLeft = 0;
let selected: Coord | null = null;
let autoInput = false;
let autoSwapTimer = 0;
let lastActionAt = 0;
let hintShownAt = -1;
let forceReason: 'moves' | 'timeout' = 'moves';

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

function matchText(key: string, raw: string, _lang: Lang): string {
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

function levelDef(i: number): (typeof MATCH3_LEVELS)[number] {
  return MATCH3_LEVELS[clamp(Math.round(i), 0, MATCH3_LEVEL_COUNT - 1)] ?? MATCH3_LEVELS[0];
}

function levelName(i: number): string {
  const lv = levelDef(i);
  return options?.lang === 'en' ? lv.nameEn : lv.nameZh;
}

function chapterName(ch: number): string {
  return t(`menu.chapter.${ch === 1 ? 'ice' : ch === 2 ? 'night' : 'candy'}`);
}

function levelLabel(state: Match3State): string {
  if (state.mode === 'level') return levelName(state.levelIndex);
  if (state.mode === 'timed') return t('mode.timed');
  return `${t('mode.endless')} · ${t('hud.stage')} ${state.stage}`;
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

function defaultStartLevel(): number {
  return clamp(options.startChapter * 8, 0, MATCH3_LEVEL_COUNT - 1);
}

function savedStartLevel(): number {
  const saved = storage.getJson<{ level: number; chapter: number } | number | null>(LAST_LEVEL_KEY, null);
  const fallback = defaultStartLevel();
  if (typeof saved === 'number' && Number.isFinite(saved)) return clamp(Math.round(saved), 0, MATCH3_LEVEL_COUNT - 1);
  if (saved && typeof saved === 'object' && typeof saved.level === 'number' && Number.isFinite(saved.level)) {
    if (saved.chapter === options.startChapter) return clamp(Math.round(saved.level), 0, MATCH3_LEVEL_COUNT - 1);
  }
  return fallback;
}

function buildMenuInfo(): MenuInfo {
  const bests = loadBests(storage);
  const levels: LevelCardInfo[] = MATCH3_LEVELS.map((lv, index) => ({
    index,
    name: t('menu.levelN', { n: index + 1 }),
    chapter: lv.chapter,
    target: lv.target,
    moves: lv.moves,
    best: bests.levels[index] ?? { score: 0, stars: 0, rating: 0 },
  }));
  return {
    levels,
    bests,
    timedSeconds: options.timedSeconds,
    endlessMoves: options.endlessMoves,
    startLevel: savedStartLevel(),
    starsTotal: totalStars(bests),
    starsMax: MATCH3_LEVEL_COUNT * 3,
  };
}

function refreshMenu(): void {
  if (!ui) return;
  ui.renderMenu(buildMenuInfo());
}

function makeAttract(chapter: number): Match3State {
  const st = createMatch3State(1);
  const lvl = clamp(chapter * 8, 0, MATCH3_LEVEL_COUNT - 1);
  startMatch3(st, { mode: 'level', levelIndex: lvl, seed: 0x51f0 + lvl });
  drainMatch3Events(st);
  return st;
}

function startMusic(chapter: number): void {
  try {
    const bgm = bgmForChapter(chapter, selectedBgmUrl);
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

function setSelected(sel: Coord | null): void {
  selected = sel ? { row: sel.row, col: sel.col } : null;
  scene.setSelected(selected);
  const v = selected ? `${selected.row},${selected.col}` : '';
  if (v) appEl.dataset.selected = v;
  else delete appEl.dataset.selected;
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
  setSelected(null);
  scene.reset();
  scene.setMenuMode(true);
  attractChapter = options.startChapter;
  attractState = makeAttract(attractChapter);
  attractTimer = 0;
  scene.setViewport(viewW, viewH, true);
  scene.sync(attractState, 0, { reducedMotion });
  setPhase('menu');
  for (const k of ['mode', 'result', 'score', 'lastScore', 'moves', 'level', 'time', 'stage', 'combo', 'target']) delete appEl.dataset[k];
  refreshMenu();
  try {
    audio?.director.unduck();
    startMusic(attractChapter);
  } catch {
    /* ignore */
  }
}

function beginRun(m: Match3Mode, opts: { level?: number; skipCountdown?: boolean; seed?: number; startChapter?: number } = {}): void {
  void audio.unlockAndPreload();
  mode = m;
  const wantedChapter = typeof opts.startChapter === 'number' ? opts.startChapter : options.startChapter;
  const fallbackLevel = clamp(Math.round(opts.level ?? wantedChapter * 8), 0, MATCH3_LEVEL_COUNT - 1);
  levelIndex = clamp(Math.round(opts.level ?? (opts.startChapter !== undefined ? fallbackLevel : defaultStartLevel())), 0, MATCH3_LEVEL_COUNT - 1);
  runSeed = opts.seed;
  forceReason = 'moves';
  sheetReturn = 'none';
  ui.showSheet(null);
  ui.clearPopups();
  ui.showCountdown(null);
  autoInput = false;
  autoSwapTimer = 0;
  lastResult = null;
  goHideAt = 0;
  attractState = null;
  setSelected(null);

  const st = createMatch3State(1);
  startMatch3(st, { mode: m, levelIndex, seed: opts.seed });
  if (m === 'timed') {
    st.timeLimitMs = options.timedSeconds * 1000;
    st.timeLeftMs = st.timeLimitMs;
  } else if (m === 'endless') {
    st.movesLeft = options.endlessMoves;
    st.movesTotal = options.endlessMoves;
  }
  gameState = st;
  lastChapter = st.chapter;
  lastMovesLeft = st.movesLeft;
  scene.reset();
  scene.setMenuMode(false);
  scene.setViewport(viewW, viewH, false);
  scene.sync(st, 0, { reducedMotion });
  appEl.dataset.mode = m;
  appEl.dataset.level = String(levelIndex);
  appEl.dataset.chapter = String(st.chapter);
  appEl.dataset.score = '0';
  appEl.dataset.moves = String(st.movesLeft);
  appEl.dataset.target = String(m === 'endless' ? st.endlessTarget : st.target);
  ui.updateHud(st, levelLabel(st));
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
  const events = drainMatch3Events(gameState);
  for (const ev of events) {
    scene.onEvent(ev, reducedMotion);
    handleEvent(ev);
  }
}

function handleEvent(ev: Match3Event): void {
  if (!gameState) return;
  switch (ev.type) {
    case 'start':
      ui.announce(t('live.ready'));
      break;
    case 'swap':
      cue('game.jump');
      break;
    case 'swapBack':
      cue('game.combo-break');
      haptic('light');
      ui.popup(t('pop.invalid'), 'danger');
      break;
    case 'clear':
      if (ev.chain >= 2) {
        cue(ev.chain >= 3 ? 'game.combo' : 'obj.glass-break');
        ui.popup(t('pop.combo', { n: ev.chain }), 'gold');
        ui.announce(t('live.chain', { n: ev.chain }));
        haptic('medium');
      } else {
        cue('game.score');
        haptic('light');
      }
      ui.popup(`+${ev.points}`, ev.chain >= 2 ? 'gold' : 'star');
      break;
    case 'specialCreate':
      if (ev.kind === 'rainbow') {
        cue('game.powerup');
        ui.popup(t('pop.specialRainbow'), 'gold');
      } else if (ev.kind === 'bomb') {
        cue('obj.bomb');
        ui.popup(t('pop.specialBomb'), 'gold');
      } else {
        cue('game.dash');
        ui.popup(t('pop.specialRow'), 'gold');
      }
      haptic('medium');
      break;
    case 'special':
      if (ev.kind === 'bomb') cue('obj.explosion');
      else if (ev.kind === 'rainbow') cue('game.powerup');
      else cue('game.dash');
      break;
    case 'shuffle':
      cue('game.slide');
      ui.toast(t('toast.shuffle'));
      ui.popup(t('pop.shuffle'), 'info');
      break;
    case 'endlessUp':
      cue('ui.unlock');
      haptic('success');
      ui.popup(t('pop.endlessUp', { n: ev.bonusMoves }), 'gold');
      ui.toast(t('toast.endlessUp', { stage: ev.stage, bonus: ev.bonusMoves }));
      ui.announce(t('toast.endlessUp', { stage: ev.stage, bonus: ev.bonusMoves }));
      break;
    case 'turnEnd':
      haptic('light');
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
  set('moves', String(Math.max(0, st.movesLeft)));
  set('target', String(st.mode === 'endless' ? st.endlessTarget : st.target));
  set('mode', st.mode);
  set('level', String(st.levelIndex));
  set('chapter', String(st.chapter));
  set('combo', String(st.combo));
  if (st.mode === 'timed') set('time', String(Math.ceil(Math.max(0, st.timeLeftMs) / 1000)));
  else delete appEl.dataset.time;
  if (st.mode === 'endless') set('stage', String(st.stage));
  else delete appEl.dataset.stage;
}

function isEnded(st: Match3State): boolean {
  return (st.phase as string) === 'ended';
}

function finishRun(reason: string): void {
  if (!gameState || phase === 'result') return;
  const st = gameState;
  const cleared = reason === 'clear';
  if (st.mode === 'level') {
    if (cleared) {
      if (st.levelIndex + 1 < MATCH3_LEVEL_COUNT) storage.setJson(LAST_LEVEL_KEY, { level: st.levelIndex + 1, chapter: options.startChapter });
      else storage.setJson(LAST_LEVEL_KEY, { level: 0, chapter: options.startChapter });
    }
  }
  let isNewBest = false;
  if (cleared || st.mode !== 'level') {
    const rec = recordResult(storage, st.mode, st.score, st.rating, st.levelIndex, st.stage);
    isNewBest = rec.isNewBest;
  }
  const name =
    st.mode === 'level'
      ? `${levelDef(st.levelIndex).id} ${levelName(st.levelIndex)}`
      : st.mode === 'timed'
        ? `${t('result.timed')} · ${options.timedSeconds}s`
        : `${t('result.endless')} · ${t('hud.stage')} ${st.stage}`;
  const info: ResultInfo = {
    mode: st.mode,
    cleared,
    reason,
    score: st.score,
    target: st.mode === 'endless' ? st.endlessTarget : st.target,
    rating: st.rating,
    movesLeft: st.movesLeft,
    stage: st.stage,
    maxChain: st.bestChain,
    timeMs: st.elapsedMs,
    levelIndex: st.levelIndex,
    levelName: name,
    isNewBest,
    canNext: cleared && st.mode === 'level' && st.levelIndex + 1 < MATCH3_LEVEL_COUNT,
  };
  lastResult = info;
  releaseWakeLock();
  setPhase('result');
  for (const k of ['selected']) delete appEl.dataset[k];
  setSelected(null);
  appEl.dataset.result = cleared ? 'clear' : reason;
  appEl.dataset.lastScore = String(st.score);
  appEl.dataset.score = String(st.score);
  ui.renderResult(info);
  ui.showSheet('result');
  if (cleared) {
    cue('ui.win');
    haptic('success');
    ui.announce(t('live.clear', { score: st.score }));
  } else if (st.mode === 'level') {
    cue('ui.lose');
    haptic('error');
    ui.announce(t('live.fail', { reason: t('result.moves') }));
  } else {
    cue(st.mode === 'timed' ? 'obj.spring' : 'ui.lose');
    haptic('success');
    ui.announce(t('live.fail', { reason: t(st.mode === 'timed' ? 'result.timeout' : 'result.moves') }));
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
  syncDatasets();
  refreshMenu();
}

// ---------------------------------------------------------------------------
// 输入：屏幕点选 3D 宝石（投影最近格）
// ---------------------------------------------------------------------------

function cellSpacingPx(): number {
  const a = scene.projectCell(3, 2);
  const b = scene.projectCell(3, 3);
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pickCell(clientX: number, clientY: number): Coord | null {
  const rect = canvasEl.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const spacing = Math.max(12, cellSpacingPx());
  const limit = spacing * 0.62;
  let best: Coord | null = null;
  let bestD = limit;
  for (let r = 0; r < MATCH3_SIZE; r += 1) {
    for (let c = 0; c < MATCH3_SIZE; c += 1) {
      const p = scene.projectCell(r, c);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = { row: r, col: c };
      }
    }
  }
  return best;
}

function selectOrSwap(row: number, col: number): boolean {
  if (!gameState || phase !== 'playing' || gameState.phase !== 'playing') return false;
  lastActionAt = performance.now();
  hintShownAt = -1;
  const at: Coord = { row, col };
  if (!selected) {
    setSelected(at);
    scene.clearHint();
    scene.spark(at, 0xfff3d0, 6, 1.6);
    cue('game.land');
    haptic('light');
    return false;
  }
  if (selected.row === row && selected.col === col) {
    setSelected(null);
    cue('ui.tap');
    return false;
  }
  const dist = Math.abs(selected.row - row) + Math.abs(selected.col - col);
  if (dist === 1) {
    const a = selected;
    setSelected(null);
    return doSwap(a, at).ok;
  }
  setSelected(at);
  scene.spark(at, 0xfff3d0, 6, 1.6);
  cue('game.land');
  haptic('light');
  return false;
}

function doSwap(a: Coord, b: Coord): SwapResult {
  if (!gameState) return { ok: false };
  scene.clearHint();
  const res: SwapResult = swapMatch3(gameState, a.row, a.col, b.row, b.col);
  processEvents();
  syncDatasets();
  return res;
}

function showHintNow(auto: boolean): { a: Coord; b: Coord } | null {
  if (!gameState || gameState.phase !== 'playing') return null;
  const h = hintMatch3(gameState);
  if (!h) return null;
  scene.showHint(h.a, h.b, auto ? 2800 : 3400);
  if (!auto) {
    cue('game.shield');
    haptic('light');
  }
  ui.popup(t('pop.hint'), 'info');
  return h;
}

let pointerStart: { id: number; x: number; y: number; t: number } | null = null;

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
  if (phase !== 'playing') return;
  const moved = Math.hypot(ev.clientX - s.x, ev.clientY - s.y);
  if (moved > 16 || performance.now() - s.t > 650) return;
  void audio?.unlockAndPreload();
  const cell = pickCell(ev.clientX, ev.clientY);
  if (cell) selectOrSwap(cell.row, cell.col);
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
      const m = (data.mode === 'timed' || data.mode === 'endless' ? data.mode : 'level') as Match3Mode;
      cue('ui.confirm');
      if (m === 'level') beginRun(m, { level: Number(data.level ?? defaultStartLevel()) || 0 });
      else beginRun(m);
    } else if (action === 'pause') {
      pause();
    } else if (action === 'resume') {
      cue('ui.tap');
      resume();
    } else if (action === 'restart') {
      cue('ui.confirm');
      beginRun(mode, { level: levelIndex });
    } else if (action === 'hint') {
      showHintNow(false);
      lastActionAt = performance.now();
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
      attractTimer += frameMs;
      if (attractState.phase === 'playing' && attractTimer >= 1700) {
        attractTimer = 0;
        const res = autoSwapMatch3(attractState);
        if (!res.ok) attractTimer = 1200;
        const evs = drainMatch3Events(attractState);
        for (const ev of evs) scene.onEvent(ev, reducedMotion);
        if (isEnded(attractState)) {
          attractState = makeAttract(attractChapter);
          attractTimer = 0;
          scene.reset();
          drainMatch3Events(attractState);
        }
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
    stepMatch3(gameState, frameMs);
    if (autoInput && gameState.phase === 'playing') {
      autoSwapTimer -= frameMs;
      if (autoSwapTimer <= 0) {
        autoSwapTimer = 130;
        const h = hintMatch3(gameState);
        if (h) doSwap(h.a, h.b);
      }
    } else if (options.hintDelaySec > 0 && !selected && gameState.phase === 'playing' && !gameState.endlessTarget) {
      if (now - lastActionAt >= options.hintDelaySec * 1000 && hintShownAt !== lastActionAt) {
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
    lastMovesLeft = gameState.movesLeft;
    scene.sync(gameState, frameMs, { reducedMotion });
    ui.updateHud(gameState, levelLabel(gameState));
    syncDatasets();
    if (isEnded(gameState)) finishRun(gameState.endReason ?? forceReason);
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
// 调试 / 验收 API（window.__match3）
// ---------------------------------------------------------------------------

const debug = {
  version: VERSION,
  ready: false,
  errors,
  start(m: Match3Mode, opts: { level?: number; skipCountdown?: boolean; seed?: number; startChapter?: number } = {}): boolean {
    beginRun(m, { level: opts.level ?? levelIndex, skipCountdown: opts.skipCountdown, seed: opts.seed, startChapter: opts.startChapter });
    return true;
  },
  setLevel(index: number, skipCountdown = true): boolean {
    beginRun('level', { level: index, skipCountdown });
    return true;
  },
  getState(): Match3State | null {
    return gameState ? (JSON.parse(JSON.stringify(gameState)) as Match3State) : null;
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
  forceFinish(reason: 'moves' | 'timeout' = 'moves'): ResultInfo | null {
    if (gameState && (phase === 'playing' || phase === 'paused') && gameState.phase === 'playing') {
      forceReason = reason;
      forceFinishMatch3(gameState, reason);
      if (ui.sheetKind) ui.showSheet(null);
      finishRun(reason);
    }
    return lastResult;
  },
  skipCountdown(): void {
    if (phase === 'countdown') startPlayingNow(true);
  },
  autoInput(on = true): boolean {
    autoInput = !!on;
    autoSwapTimer = 0;
    return autoInput;
  },
  setAutoInput(on = true): boolean {
    autoInput = !!on;
    autoSwapTimer = 0;
    return autoInput;
  },
  tapCell(row: number, col: number): boolean {
    return selectOrSwap(row, col);
  },
  trySwap(r1: number, c1: number, r2: number, c2: number): SwapResult {
    if (!gameState) return { ok: false };
    setSelected(null);
    return doSwap({ row: r1, col: c1 }, { row: r2, col: c2 });
  },
  hint(): { a: Coord; b: Coord } | null {
    return showHintNow(false);
  },
  selected(): Coord | null {
    return selected ? { ...selected } : null;
  },
  projectCell(row: number, col: number): { x: number; y: number; visible: boolean } {
    return scene.projectCell(row, col);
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
  renderInfo(): { quality: string; stats: ReturnType<Stage3D['getStats']>; scene: ReturnType<Match3Scene['info']>; frame: ReturnType<Match3Scene['frameReport']> } {
    return { quality: stage.qualityPreset.key, stats: stage.getStats(), scene: scene.info(), frame: scene.frameReport() };
  },
  hapticLog(): number[][] {
    return hapticLog.map((p) => [...p]);
  },
  sceneGeo(): ReturnType<Match3Scene['info']> {
    return scene.info();
  },
  projectWorld(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    return scene.projectWorld(x, y, z);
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
  attract(): { phase: string; levelIndex: number; chapter: number; score: number } | null {
    return attractState ? { phase: attractState.phase, levelIndex: attractState.levelIndex, chapter: attractState.chapter, score: attractState.score } : null;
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
  mode(): Match3Mode {
    return mode;
  },
  level(): number {
    return levelIndex;
  },
  startLevel(): number {
    return savedStartLevel();
  },
  whitelabel(): { active: boolean; source: string; template: string | null; brand: string | null; sw: boolean } {
    return { active: wl.config !== null, source: wl.source, template: wl.config?.template ?? null, brand: wl.config?.brand.name ?? null, sw: wl.pwaAllowed() };
  },
};

declare global {
  interface Window {
    __match3?: typeof debug;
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

  ui = new AppUI(document.getElementById('ui') as HTMLElement, uiActions, matchText, () => (wl.config ? `${wl.config.brand.name} · ${wl.config.brand.subtitle}` : null));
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

  const assets: Match3Assets = {
    gems: [
      lookupAsset(loaded, 'gem-red'),
      lookupAsset(loaded, 'gem-orange'),
      lookupAsset(loaded, 'gem-yellow'),
      lookupAsset(loaded, 'gem-green'),
      lookupAsset(loaded, 'gem-blue'),
      lookupAsset(loaded, 'gem-purple'),
    ],
    rainbow: lookupAsset(loaded, 'gem-rainbow'),
    ring: lookupAsset(loaded, 'gem-ring'),
    trays: [lookupAsset(loaded, 'tray-candy'), lookupAsset(loaded, 'tray-ice'), lookupAsset(loaded, 'tray-night')],
    envs: [lookupAsset(loaded, 'env-candy'), lookupAsset(loaded, 'env-ice'), lookupAsset(loaded, 'env-night')],
    jar: lookupAsset(loaded, 'jar'),
  };

  scene = new Match3Scene(stage, assets);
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
  window.__match3 = debug;
  appEl.dataset.ready = '1';
  appEl.dataset.version = VERSION;
  setPhase('boot');
  enterMenu();

  // PWA 快捷方式：?start=level / timed / endless
  const shortcut = new URLSearchParams(location.search).get('start');
  if (shortcut === 'level' || shortcut === 'timed' || shortcut === 'endless') beginRun(shortcut, { level: defaultStartLevel() });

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