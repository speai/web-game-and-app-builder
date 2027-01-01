// 立体音轨（rhythm3d · Beat Lane）旗舰 15 主入口：
// 启动加载（13 个原创 Blender GLB + 21 张 ComfyUI 贴图 + 3 首原创曲目与 16 个音效）→ 主菜单（三模式：曲目挑战 / 每日曲目 / 无尽冲分 + 三主题舞台）
// → 倒计时 3-2-1 → 演奏（三轨落线点击；音频时钟为主时钟；判定 / 连击 / 命数 / 金音符 / 霓虹灯光 / 粒子 / 相机震动）
// → 暂停 / 设置 / 结算。玩法与计分全部在 @games3d/kernel-rhythm3d；3D 只经 scene.ts；UI 只经 ui.ts；音频只经 audio.ts。

import './style.css';
import { AssetLoader3D, createStage3D, type LoadedAsset, type Stage3D } from '@games3d/render';
import { createAppFeel, createPlatform, type AppFeel, type WebPlatform } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  COUNTDOWN_MS,
  ENDLESS_MS,
  OFFSET_LIMIT_MS,
  SONG_IDS,
  autoFinishRhythm,
  beatPhase,
  createRhythmState,
  dailyInfo,
  drainRhythmEvents,
  generateDailyChart,
  generateEndlessChart,
  getSong,
  localDateKey,
  noteTravelMs,
  provisionalGrade,
  quitRhythm,
  setAutoPlay,
  startRhythm,
  stepRhythm,
  tapRhythm,
  type JudgePreset,
  type RhythmEvent,
  type RhythmMode,
  type RhythmResult,
  type RhythmState,
  type SongId,
  type StageTheme,
} from '@games3d/kernel-rhythm3d';
import { RhythmAudio, type CueName } from './audio.js';
import { translate } from './i18n.js';
import {
  DEFAULT_OPTIONS,
  ENDLESS_SONG,
  MODEL_IDS,
  SONG_BY_THEME,
  THEME_BY_SONG,
  emptyProgress,
  loadOptions,
  loadProgress,
  mergeWhitelabelOptions,
  modelUrl,
  preloadArtUrls,
  recordRun,
  saveOptions,
  saveProgress,
  themeForSong,
  type GameOptions,
  type Lang,
  type ProgressRecord,
  type QualitySetting,
} from './options.js';
import { JUDGE_Z, LANE_X, NOTE_SPAWN_Z, NOTE_Y, RhythmScene } from './scene.js';
import { RhythmUI, type HudVM, type MenuVM, type PauseVM, type ResultVM } from './ui.js';

const VERSION = '1.1.0';
const wl = createWhitelabelRuntime('rhythm3d');
const selectedBgmUrl = wl.config?.assets?.bgm ? './assets/audio/bgm/studio-selected.mp3' : null;
const GOVERNOR_DISABLED = new URLSearchParams(location.search).get('governor') === '0';
const CAPTURE = location.search.includes('capture=1');

type AppPhase = 'boot' | 'menu' | 'playing' | 'paused' | 'result';
type RunPhase = 'countdown' | 'playing';
interface RunMeta {
  mode: RhythmMode;
  songId: SongId;
  dateKey?: string | null;
  seed?: number | null;
}

const appEl = document.getElementById('app') as HTMLElement;
const canvasEl = document.getElementById('gl') as HTMLCanvasElement;
const uiRootEl = document.getElementById('ui') as HTMLElement;
const bootEl = document.getElementById('boot') as HTMLElement | null;
const bootBarEl = document.getElementById('boot-bar');
const bootStatusEl = document.getElementById('boot-status');

let destroyed = false;
let phase: AppPhase = 'boot';
let platform: WebPlatform;
let storage: WebPlatform['storage'];
let appFeel: AppFeel | null = null;
let ui: RhythmUI;
let audio: RhythmAudio;
let haptics: Haptics;
let stage: Stage3D;
let scene: RhythmScene;
let options: GameOptions = { ...DEFAULT_OPTIONS };
let progress: ProgressRecord = emptyProgress();
let reducedMotion = false;
let lastQualityKey = '';
let settingsFrom: 'menu' | 'pause' = 'menu';

let menuMode: RhythmMode = 'stage';
let menuSong: SongId = 'neon-pulse';
let lastRunMeta: RunMeta = { mode: 'stage', songId: 'neon-pulse' };

let st: RhythmState | null = null;
let runPhase: RunPhase = 'countdown';
let countdownStartMs = 0;
let lastCountdownNum = -1;
let pausedAudioMs = 0;
let timeOffsetMs = 0;
let autoMode = false;
let lastResult: RhythmResult | null = null;
let newBestFlag = false;
let resultRecorded = false;
let lastKnownLives = -1;
let freezeClock = false;

let viewW = 390;
let viewH = 844;
let resizeQueued = false;
let lastFrameTime = 0;
let rafId = 0;
let loopStarted = false;
let frameTick = 0;

const hapticLog: number[][] = [];
const cueLog: string[] = [];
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

function songNameFor(id: SongId): string {
  const s = getSong(id);
  return options.lang === 'en' ? s.titleEn : s.title;
}

function playCue(name: CueName, opts?: { vol?: number; rate?: number; throttleMs?: number }): void {
  try {
    cueLog.push(name);
    if (cueLog.length > 80) cueLog.shift();
    audio?.playCue(name, opts);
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

/** 用户手势里调用：解锁 AudioContext，并让菜单 BGM 在解锁后响起。 */
function unlockAudio(): void {
  try {
    void audio
      .unlock()
      .then((ok) => {
        if (ok) refreshMenuBgm();
      })
      .catch(() => undefined);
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
  return { top: px('--safe-top'), right: px('--safe-right'), bottom: px('--safe-bottom'), left: px('--safe-left') };
}

function syncQualityDataset(): void {
  if (stage) appEl.dataset.quality = stage.getStats().quality;
}

interface LayoutReport {
  w: number;
  h: number;
  aspect: number;
  camera: { pos: number[]; target: number[]; fov: number };
  edgeL: number;
  edgeR: number;
  spawnEdgeL: number;
  spawnEdgeR: number;
  centerX: number;
  judgeY: number;
  spawnY: number;
  topY: number;
  ok: boolean;
}

function layoutReport(): LayoutReport {
  const w = viewW;
  const h = viewH;
  const edgeL = scene.projectPoint(-1.72, NOTE_Y, JUDGE_Z);
  const edgeR = scene.projectPoint(1.72, NOTE_Y, JUDGE_Z);
  const spL = scene.projectPoint(-1.72, NOTE_Y, NOTE_SPAWN_Z);
  const spR = scene.projectPoint(1.72, NOTE_Y, NOTE_SPAWN_Z);
  const c = scene.projectPoint(0, NOTE_Y, JUDGE_Z);
  const top = scene.projectPoint(0, 3.2, -6.0);
  const stats = scene.getStats() as { camera?: { pos: number[]; target: number[]; fov: number } };
  const cam = stats.camera ?? { pos: [0, 0, 0], target: [0, 0, 0], fov: 50 };
  const judgeY = c.y;
  const spawnY = edgesMid(spL.y, spR.y);
  const ok =
    edgeL.x >= -1 &&
    edgeR.x <= w + 1 &&
    judgeY > h * 0.5 &&
    judgeY < h * 0.86 &&
    (spawnY > judgeY || h < w) &&
    top.visible;
  return {
    w,
    h,
    aspect: w / Math.max(1, h),
    camera: cam,
    edgeL: Number(edgeL.x.toFixed(1)),
    edgeR: Number(edgeR.x.toFixed(1)),
    spawnEdgeL: Number(spL.x.toFixed(1)),
    spawnEdgeR: Number(spR.x.toFixed(1)),
    centerX: Number(c.x.toFixed(1)),
    judgeY: Number(judgeY.toFixed(1)),
    spawnY: Number(spawnY.toFixed(1)),
    topY: Number(top.y.toFixed(1)),
    ok,
  };
}

function edgesMid(a: number, b: number): number {
  return (a + b) / 2;
}

function updateViewReport(): void {
  if (!scene || !stage) return;
  try {
    if (phase === 'menu' || phase === 'boot') {
      // 菜单 / 启动是观赏机位，不适用「三轨取景」审计
      appEl.dataset.vfit = 'menu';
      delete appEl.dataset.vframe;
      return;
    }
    if (phase === 'result') {
      appEl.dataset.vfit = 'result';
      delete appEl.dataset.vframe;
      return;
    }
    const r = layoutReport();
    appEl.dataset.vframe = `${Math.round(r.judgeY)},${Math.round(r.spawnY)},${Math.round(r.edgeL)},${Math.round(r.edgeR)}`;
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
  requestAnimationFrame(() => updateViewReport());
  updateViewReport();
}

function setPhase(p: AppPhase): void {
  if (destroyed) return;
  const prev = phase;
  phase = p;
  appEl.dataset.phase = p;
  if (p === 'playing') appEl.dataset.playing = '1';
  else delete appEl.dataset.playing;
  if (p === 'paused') appEl.dataset.paused = '1';
  else delete appEl.dataset.paused;
  if (p !== 'result') delete appEl.dataset.result;
  updateViewReport();
}

function syncDatasets(): void {
  const set = (key: string, val: string): void => {
    if (appEl.dataset[key] !== val) appEl.dataset[key] = val;
  };
  const inMenu = phase === 'menu' || phase === 'boot';
  const mode = inMenu ? menuMode : (st?.mode ?? lastRunMeta.mode);
  const song = inMenu ? menuSongForMode() : (st?.songId ?? lastRunMeta.songId);
  set('mode', mode);
  set('song', song);
  set('theme', THEME_BY_SONG[song]);
  if (!st) {
    delete appEl.dataset.score;
    delete appEl.dataset.combo;
    delete appEl.dataset.acc;
    return;
  }
  set('score', String(st.score));
  set('acc', st.accuracy.toFixed(4));
  set('combo', String(st.combo));
  set('maxCombo', String(st.maxCombo));
  set('judged', String(st.judged));
  set('total', String(st.notes.length));
  set('lives', String(st.livesLeft));
  set('runPhase', runPhase);
  set('auto', autoMode || st.autoPlay ? '1' : '0');
  if (inMenu) return;
  set('progress', String(Math.max(0, Math.min(1, st.timeMs / Math.max(1, st.durationMs))).toFixed(3)));
}

// ---------------------------------------------------------------------------
// 菜单
// ---------------------------------------------------------------------------

function todayKey(): string {
  return localDateKey(new Date());
}

function songOfMenuMode(): SongId {
  if (menuMode === 'stage') return menuSong;
  if (menuMode === 'daily') return dailyInfo(todayKey()).songId;
  return ENDLESS_SONG;
}

function menuSongForMode(): SongId {
  return songOfMenuMode();
}

function menuTheme(): StageTheme {
  return themeForSong(songOfMenuMode());
}

function applyMenuTheme(): void {
  if (!scene) return;
  const theme = menuTheme();
  scene.setTheme(theme);
  appEl.dataset.theme = theme;
}

function endlessLivesLabel(): string {
  if (options.lives === 0) return translate(options.lang, 'settings.livesInf');
  return String(options.lives);
}

function buildMenuVM(): MenuVM {
  const dateKey = todayKey();
  const daily = dailyInfo(dateKey);
  const dailyChart = generateDailyChart(daily.song, daily.seed);
  const endlessSong = getSong(ENDLESS_SONG);
  const endlessChart = generateEndlessChart(endlessSong, 0x3d7a1).filter((n) => n.timeMs <= Math.min(ENDLESS_MS, endlessSong.durationMs * 2));
  const brandCfg = wl.config?.brand;
  const brand = {
    title: brandCfg?.name || wl.brandText('brand.title') || translate(options.lang, 'brand.title'),
    sub: brandCfg?.subtitle || wl.brandText('brand.sub') || translate(options.lang, 'brand.sub'),
    tagline: translate(options.lang, 'brand.tagline'),
  };
  return {
    lang: options.lang,
    mode: menuMode,
    songId: menuSong,
    daily: { dateKey, songId: daily.songId, seed: daily.seed, notes: dailyChart.length },
    endless: { songId: ENDLESS_SONG, notes: endlessChart.length, durationMs: ENDLESS_MS, livesLabel: endlessLivesLabel() },
    progress,
    brand,
    isFullscreen: platform.fullscreen.isFullscreen,
  };
}

function refreshMenu(): void {
  ui.renderMenu(buildMenuVM());
  // 白标品牌覆盖（与 golf3d 一致：i18n 已拦截 title/sub，这里同步启动后的 DOM 兜底）
  const brandCfg = wl.config?.brand;
  if (brandCfg) {
    const titleEl = uiRootEl.querySelector('.brand-title');
    const subEl = uiRootEl.querySelector('.brand-sub');
    if (titleEl && brandCfg.name) titleEl.textContent = brandCfg.name;
    if (subEl && brandCfg.subtitle) subEl.textContent = brandCfg.subtitle;
  }
  syncDatasets();
}

function refreshMenuBgm(): void {
  if (phase !== 'menu') return;
  try {
    audio.playMenuLoop(songOfMenuMode(), 0.42);
  } catch {
    /* ignore */
  }
}

function enterMenu(): void {
  audio.stopSong();
  audio.stopMenuLoop();
  countdownDone();
  st = null;
  runPhase = 'countdown';
  timeOffsetMs = 0;
  lastCountdownNum = -1;
  ui.closeModal();
  ui.hideCountdown();
  ui.setScreen('menu');
  setPhase('menu');
  scene.setChart(null);
  scene.hideAllNotes();
  applyMenuTheme();
  refreshMenu();
  refreshMenuBgm();
  delete appEl.dataset.result;
}

// ---------------------------------------------------------------------------
// 演奏流程
// ---------------------------------------------------------------------------

function currentRunOptions(): GameOptions {
  return { ...options };
}

function startRun(meta: RunMeta): void {
  const dateKey = todayKey();
  const mode = meta.mode;
  const songId: SongId = mode === 'daily' ? dailyInfo(dateKey).songId : mode === 'endless' ? ENDLESS_SONG : (meta.songId ?? menuSong);
  lastRunMeta = { mode, songId, dateKey, seed: meta.seed ?? null };
  resultRecorded = false;
  newBestFlag = false;
  lastResult = null;
  timeOffsetMs = 0;
  autoMode = false;
  const next = createRhythmState({
    mode,
    options: {
      speed: options.speed,
      judge: options.judge,
      lives: options.lives,
      haptics: options.haptics,
      offsetMs: options.offsetMs,
    },
    songId,
    dateKey,
    seed: meta.seed ?? undefined,
    autoPlay: false,
  });
  st = next;
  lastKnownLives = next.livesLeft;
  const theme = themeForSong(songId);
  scene.setTheme(theme);
  appEl.dataset.theme = theme;
  scene.setChart({ bpm: next.bpm, notes: next.notes.map((n) => ({ lane: n.lane, timeMs: n.timeMs, gold: n.gold })) });
  audio.stopMenuLoop();
  audio.stopSong();
  runPhase = 'countdown';
  countdownStartMs = performance.now();
  lastCountdownNum = -1;
  ui.closeModal();
  ui.setScreen('hud');
  ui.showHudShell(hudVM());
  ui.updateHud(hudVM());
  setPhase('playing');
  syncDatasets();
  tickCountdown(true);
}

function beginPlayback(): void {
  if (!st) return;
  runPhase = 'playing';
  countdownDone();
  audio.startSong(st.songId, { fromMs: 0 });
  startRhythm(st);
  playCue('go', { vol: 0.85 });
  syncDatasets();
}

function countdownDone(): void {
  ui.hideCountdown();
  lastCountdownNum = -1;
}

function tickCountdown(force = false): void {
  const elapsed = performance.now() - countdownStartMs;
  if (elapsed >= COUNTDOWN_MS) {
    if (runPhase === 'countdown') beginPlayback();
    return;
  }
  const num = Math.max(1, Math.ceil((COUNTDOWN_MS - elapsed) / 1000));
  if (num !== lastCountdownNum || force) {
    lastCountdownNum = num;
    ui.showCountdown(String(num), t('countdown.ready'), false);
    playCue('count', { vol: 0.8 });
  }
}

function songTimeMs(): number {
  if (!st) return 0;
  if (runPhase === 'countdown') return 0 + timeOffsetMs;
  if (phase === 'paused') return pausedAudioMs + timeOffsetMs;
  if (freezeClock) return (st.timeMs - st.options.offsetMs) + timeOffsetMs;
  return audio.getTimeMs() + timeOffsetMs;
}

function judgeTimeNow(): number {
  return songTimeMs() + (st?.options.offsetMs ?? 0);
}

function hudVM(): HudVM {
  const s = st;
  const songId = s?.songId ?? lastRunMeta.songId;
  const song = getSong(songId);
  return {
    lang: options.lang,
    score: s?.score ?? 0,
    accuracy: s?.accuracy ?? 1,
    combo: s?.combo ?? 0,
    livesLeft: s?.livesLeft ?? 0,
    livesMax: s?.livesMax ?? 0,
    progress: s ? clamp(s.timeMs / Math.max(1, s.durationMs), 0, 1) : 0,
    mode: s?.mode ?? lastRunMeta.mode,
    songTitle: songNameFor(songId),
    judge: (s?.options.judge ?? options.judge) as JudgePreset,
    speed: s?.options.speed ?? options.speed,
    timeMs: s?.timeMs ?? 0,
    durationMs: s?.durationMs ?? song.durationMs,
  };
}

function judgeKey(j: 'perfect' | 'great' | 'good' | 'miss' | 'empty'): string {
  return `judge.${j}`;
}

function handleEvents(events: RhythmEvent[]): void {
  if (!st) return;
  for (const ev of events) {
    if (ev.type === 'hit') {
      scene.hideNote(ev.noteId);
      scene.triggerHit(ev.lane, ev.judgment, ev.gold);
      ui.pop(ev.judgment, t(judgeKey(ev.judgment)), ev.lane, `+${ev.gain}`);
      playCue(ev.judgment === 'perfect' ? 'hit-perfect' : ev.judgment === 'great' ? 'hit-great' : 'hit-good', {
        vol: 0.62,
        throttleMs: 30,
      });
      if (ev.gold) {
        playCue('gold', { vol: 0.8 });
        ui.pop('gold', `${t('hud.gold')} +500`, ev.lane);
      }
      if (ev.combo > 0 && ev.combo % 25 === 0) {
        playCue('combo', { vol: 0.85 });
        ui.pop('combo', `${ev.combo} ${t('hud.combo')}`);
        haptic('medium');
      } else if (ev.judgment === 'perfect') {
        haptic('light');
      }
    } else if (ev.type === 'miss') {
      scene.hideNote(ev.noteId);
      scene.triggerMiss(ev.lane);
      ui.pop('miss', t(judgeKey('miss')), ev.lane);
      playCue('miss', { vol: 0.55, throttleMs: 40 });
      const lostLife = st.livesMax > 0 && lastKnownLives >= 0 && ev.livesLeft < lastKnownLives;
      lastKnownLives = ev.livesLeft;
      if (lostLife) playCue('life-lost', { vol: 0.8 });
      haptic('error');
    } else if (ev.type === 'empty') {
      ui.pop('empty', t(judgeKey('empty')), ev.lane);
      playCue('empty', { vol: 0.35, throttleMs: 50 });
      haptic('warning');
    } else if (ev.type === 'end') {
      finalizeRun(ev.result);
    }
  }
  syncDatasets();
}

function finalizeRun(result: RhythmResult): void {
  if (!st) return;
  if (resultRecorded) return;
  resultRecorded = true;
  lastResult = result;
  audio.stopSong();
  audio.stopMenuLoop();
  countdownDone();
  playCue(result.passed ? 'win' : 'fail', { vol: 0.85 });
  const rec = recordRun(progress, {
    mode: result.mode,
    songId: result.songId,
    dateKey: result.dateKey,
    passed: result.passed,
    score: result.score,
    accuracy: result.accuracy,
    maxCombo: result.maxCombo,
    grade: result.grade,
    stars: result.stars,
  });
  newBestFlag = rec.newBest;
  if (result.passed) saveProgress(storage, progress);
  scene.hideAllNotes();
  setPhase('result');
  appEl.dataset.result = result.passed ? 'win' : 'lose';
  ui.setScreen('result');
  ui.renderResult(buildResultVM(result));
  if (newBestFlag) ui.toast(t('toast.newBest'));
  syncDatasets();
}

function nextSongAfter(id: SongId): SongId {
  const i = SONG_IDS.indexOf(id);
  return SONG_IDS[(i + 1) % SONG_IDS.length]!;
}

function buildResultVM(result: RhythmResult): ResultVM {
  return {
    lang: options.lang,
    result,
    songTitle: songNameFor(result.songId),
    newBest: newBestFlag,
    nextSongId: result.mode === 'stage' ? nextSongAfter(result.songId) : null,
  };
}

function tap(lane: number): void {
  if (destroyed || phase !== 'playing' || runPhase !== 'playing' || !st || st.phase !== 'playing') return;
  if (ui.isModalOpen()) return;
  const nowMs = Math.max(st.timeMs, songTimeMs());
  stepRhythm(st, nowMs);
  if (st.phase === 'playing') tapRhythm(st, lane, nowMs);
  handleEvents(drainRhythmEvents(st));
  ui.updateHud(hudVM());
}

function pauseRun(): void {
  if (phase !== 'playing' || !st) return;
  pausedAudioMs = audio.getTimeMs();
  audio.pauseSong();
  setPhase('paused');
  const vm: PauseVM = {
    lang: options.lang,
    mode: st.mode,
    songTitle: songNameFor(st.songId),
    score: st.score,
    accuracy: st.accuracy,
    combo: st.combo,
  };
  ui.renderPause(vm);
  syncDatasets();
}

function resumeRun(): void {
  if (phase !== 'paused' || !st) return;
  ui.closeModal();
  if (runPhase === 'countdown') {
    countdownStartMs = performance.now();
    lastCountdownNum = -1;
    tickCountdown(true);
  } else {
    audio.resumeSong();
  }
  setPhase('playing');
  lastFrameTime = performance.now();
}

function restartRun(): void {
  const meta = { ...lastRunMeta };
  if (!meta.songId) meta.songId = menuSong;
  startRun(meta);
}

function quitToMenu(): void {
  enterMenu();
}

function onVisibilityChange(active: boolean): void {
  if (active) {
    lastFrameTime = performance.now();
    if (phase === 'playing') audio.resume();
    return;
  }
  if (phase === 'playing') pauseRun();
}

// ---------------------------------------------------------------------------
// 设置 / 弹层
// ---------------------------------------------------------------------------

function refreshSettingsModal(): void {
  if (ui.modalKindNow() === 'settings') {
    ui.renderSettings({ lang: options.lang, options, from: settingsFrom });
  }
}

function applyOptionsChange(patch: Partial<GameOptions>): void {
  options = { ...options, ...patch };
  if (options.offsetMs !== undefined) options.offsetMs = clamp(Math.round(options.offsetMs), -OFFSET_LIMIT_MS, OFFSET_LIMIT_MS);
  saveOptions(storage, options);
  if (st) {
    st.options.speed = options.speed;
    st.options.judge = options.judge;
    st.options.lives = options.lives;
    st.options.haptics = options.haptics;
    st.options.offsetMs = options.offsetMs;
  }
  haptics.setEnabled(options.haptics);
}

function applyQuality(setting: QualitySetting): void {
  options.quality = setting;
  saveOptions(storage, options);
  try {
    stage.setQuality(setting);
  } catch {
    /* ignore */
  }
  lastQualityKey = stage.getStats().quality;
  syncQualityDataset();
  scene.onQualityChanged();
}

function applyLang(): void {
  document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';
  if (phase === 'menu') refreshMenu();
  if (lastResult && phase === 'result') ui.renderResult(buildResultVM(lastResult));
}

function openSettings(from: 'menu' | 'pause'): void {
  settingsFrom = from;
  playCue('ui-tap', { vol: 0.6 });
  ui.renderSettings({ lang: options.lang, options, from });
}

function closeSettingsOrModal(): void {
  playCue('ui-cancel', { vol: 0.6 });
  if (settingsFrom === 'pause' && phase === 'paused' && ui.modalKindNow() === 'settings' && st) {
    ui.renderPause({
      lang: options.lang,
      mode: st.mode,
      songTitle: songNameFor(st.songId),
      score: st.score,
      accuracy: st.accuracy,
      combo: st.combo,
    });
    return;
  }
  ui.closeModal();
}

function handleSettingAction(act: string, el: HTMLElement): boolean {
  const v = el.dataset.v ?? '';
  switch (act) {
    case 'set-lang':
      if (v === 'zh' || v === 'en') {
        applyOptionsChange({ lang: v as Lang });
        applyLang();
        document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';
        ui.toast(t('toast.lang'));
        refreshSettingsModal();
        if (phase === 'paused' && st) ui.showHudShell(hudVM());
      }
      return true;
    case 'set-quality':
      if (v === 'auto' || v === 'ultra' || v === 'high' || v === 'smooth') {
        applyQuality(v as QualitySetting);
        playCue('ui-toggle', { vol: 0.6 });
        refreshSettingsModal();
      }
      return true;
    case 'set-speed':
      applyOptionsChange({ speed: clamp(Number(v) || 2, 1, 4) });
      playCue('ui-toggle', { vol: 0.6 });
      refreshSettingsModal();
      return true;
    case 'set-judge':
      if (v === 'strict' || v === 'normal' || v === 'relaxed') {
        applyOptionsChange({ judge: v as JudgePreset });
        playCue('ui-toggle', { vol: 0.6 });
        refreshSettingsModal();
      }
      return true;
    case 'set-lives':
      applyOptionsChange({ lives: Number(v) === 0 ? 0 : Number(v) >= 4 ? 5 : 3 });
      playCue('ui-toggle', { vol: 0.6 });
      refreshSettingsModal();
      if (phase === 'menu') refreshMenu();
      return true;
    case 'toggle-haptics':
      applyOptionsChange({ haptics: !options.haptics });
      playCue('ui-toggle', { vol: 0.6 });
      refreshSettingsModal();
      return true;
    case 'offset-dec':
      applyOptionsChange({ offsetMs: options.offsetMs - Math.abs(Number(v) || 1) });
      ui.toast(t('toast.offset', { n: options.offsetMs > 0 ? `+${options.offsetMs}` : options.offsetMs }));
      refreshSettingsModal();
      return true;
    case 'offset-inc':
      applyOptionsChange({ offsetMs: options.offsetMs + Math.abs(Number(v) || 1) });
      ui.toast(t('toast.offset', { n: options.offsetMs > 0 ? `+${options.offsetMs}` : options.offsetMs }));
      refreshSettingsModal();
      return true;
    case 'reset-options': {
      const keepLang = options.lang;
      const keepQuality = options.quality;
      options = { ...DEFAULT_OPTIONS, lang: keepLang, quality: keepQuality };
      saveOptions(storage, options);
      applyOptionsChange({});
      playCue('ui-confirm', { vol: 0.6 });
      ui.toast(t('toast.reset'));
      refreshSettingsModal();
      if (phase === 'menu') refreshMenu();
      return true;
    }
    default:
      return false;
  }
}

// ---------------------------------------------------------------------------
// 全屏 / PWA
// ---------------------------------------------------------------------------

function syncFullscreen(on: boolean): void {
  if (on) appEl.dataset.fullscreen = '1';
  else delete appEl.dataset.fullscreen;
  if (phase === 'menu' && ui) refreshMenu();
  queueResize();
}

function toggleFullscreen(): void {
  unlockAudio();
  if (!platform.fullscreen.isSupported) {
    ui.toast(t('toast.fullscreen'), 'warn');
    return;
  }
  void platform.toggleFullscreen(appEl).then((ok) => {
    const on = platform.fullscreen.isFullscreen;
    syncFullscreen(on);
    if (ok && on) void platform.acquireWakeLock().catch(() => undefined);
    playCue(ok ? 'ui-confirm' : 'ui-cancel', { vol: 0.6 });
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
  const noSw = location.search.includes('nosw=1') || location.search.includes('probe=1') || location.port === '5180';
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
// 输入
// ---------------------------------------------------------------------------

function handleAct(act: string, el: HTMLElement): void {
  if (destroyed) return;
  if (handleSettingAction(act, el)) return;
  unlockAudio();
  switch (act) {
    case 'mode': {
      const m = el.dataset.mode as RhythmMode | undefined;
      if (m === 'stage' || m === 'daily' || m === 'endless') {
        menuMode = m;
        playCue('ui-toggle', { vol: 0.55 });
        applyMenuTheme();
        refreshMenu();
        refreshMenuBgm();
      }
      break;
    }
    case 'song': {
      const id = el.dataset.song as SongId | undefined;
      if (id && (SONG_IDS as readonly string[]).includes(id)) {
        menuSong = id;
        playCue('ui-tap', { vol: 0.55 });
        applyMenuTheme();
        refreshMenu();
        refreshMenuBgm();
      }
      break;
    }
    case 'start': {
      playCue('ui-confirm', { vol: 0.75 });
      startRun({ mode: menuMode, songId: menuSong });
      break;
    }
    case 'howto':
      playCue('ui-tap', { vol: 0.6 });
      ui.renderHowto(options.lang);
      break;
    case 'settings':
      if (phase === 'paused') {
        settingsFrom = 'pause';
        playCue('ui-tap', { vol: 0.6 });
        ui.renderSettings({ lang: options.lang, options, from: 'pause' });
      } else {
        openSettings('menu');
      }
      break;
    case 'close-modal':
      closeSettingsOrModal();
      break;
    case 'fullscreen':
      toggleFullscreen();
      break;
    case 'pause':
      playCue('ui-tap', { vol: 0.6 });
      pauseRun();
      break;
    case 'resume':
      playCue('ui-confirm', { vol: 0.65 });
      resumeRun();
      break;
    case 'restart':
      playCue('ui-confirm', { vol: 0.65 });
      restartRun();
      break;
    case 'quit':
      playCue('ui-cancel', { vol: 0.65 });
      if (st && phase !== 'menu') {
        if (st.phase !== 'ended') quitRhythm(st);
        drainRhythmEvents(st);
      }
      quitToMenu();
      break;
    case 'retry':
      playCue('ui-confirm', { vol: 0.65 });
      restartRun();
      break;
    case 'next': {
      const nx = (el.dataset.next as SongId | undefined) ?? nextSongAfter(lastRunMeta.songId);
      menuSong = nx;
      playCue('ui-confirm', { vol: 0.65 });
      startRun({ mode: 'stage', songId: nx });
      break;
    }
    case 'menu':
      playCue('ui-cancel', { vol: 0.65 });
      quitToMenu();
      break;
    default:
      break;
  }
}

function handleLane(lane: number): void {
  if (destroyed) return;
  tap(lane);
}

function onKeyDown(e: KeyboardEvent): void {
  if (destroyed) return;
  const key = e.key;
  if (ui.modalKindNow() === 'settings' || ui.modalKindNow() === 'howto') {
    if (key === 'Escape') {
      e.preventDefault();
      closeSettingsOrModal();
    }
    return;
  }
  if (ui.modalKindNow() === 'pause') {
    if (key === 'Escape' || key === 'p' || key === 'P') {
      e.preventDefault();
      resumeRun();
    }
    return;
  }
  if (phase === 'playing') {
    if (key === 'Escape' || key === 'p' || key === 'P') {
      e.preventDefault();
      pauseRun();
      return;
    }
    if (e.repeat) return;
    if (key === 'a' || key === 'A' || key === '1' || key === 'ArrowLeft') {
      e.preventDefault();
      tap(0);
    } else if (key === 's' || key === 'S' || key === '2' || key === 'ArrowDown' || key === ' ') {
      e.preventDefault();
      tap(1);
    } else if (key === 'd' || key === 'D' || key === '3' || key === 'ArrowRight') {
      e.preventDefault();
      tap(2);
    }
    return;
  }
  if (phase === 'menu' && key === 'Enter') {
    e.preventDefault();
    startRun({ mode: menuMode, songId: menuSong });
  } else if (phase === 'result' && key === 'Enter') {
    e.preventDefault();
    restartRun();
  }
}

// ---------------------------------------------------------------------------
// 主循环
// ---------------------------------------------------------------------------

function updateScene(dtMs: number, nowMs: number): void {
  if (!scene) return;
  const phaseOut: 'menu' | 'playing' | 'paused' | 'result' | 'boot' = phase === 'boot' ? 'boot' : phase;
  let energy = 0.55;
  let bp = ((nowMs * 120) / 60000) % 1;
  if (phase === 'playing') {
    energy = runPhase === 'countdown' ? 0.72 : 1.0;
    if (st) bp = beatPhase(st, Math.max(0, judgeTimeNow())) % 1;
  } else if (phase === 'paused') {
    energy = 0.22;
    if (st) bp = beatPhase(st, Math.max(0, judgeTimeNow())) % 1;
  } else if (phase === 'result') {
    energy = 0.5;
  }
  scene.sync({
    dtMs,
    phase: phaseOut,
    judgeTimeMs: judgeTimeNow(),
    noteTravelMs: noteTravelMs(options.speed),
    beatPhase: bp,
    energy,
    reduced: reducedMotion,
  });
}

function handleFrame(now: number): void {
  if (destroyed) return;
  rafId = requestAnimationFrame(handleFrame);
  const dtMs = lastFrameTime > 0 ? Math.min(100, Math.max(0, now - lastFrameTime)) : 16.7;
  lastFrameTime = now;

  audio.syncClock();

  if (phase === 'playing' && st) {
    if (runPhase === 'countdown') {
      tickCountdown();
    } else if (st.phase === 'playing' && !freezeClock) {
      stepRhythm(st, songTimeMs());
      const events = drainRhythmEvents(st);
      if (events.length > 0) handleEvents(events);
    }
  }

  updateScene(dtMs, now);

  if (phase === 'playing' && st) {
    ui.updateHud(hudVM());
    syncDatasets();
    if (frameTick % 12 === 0) updateViewReport();
  }
  frameTick += 1;

  stage.render(dtMs);
  if (appEl.dataset.quality !== stage.getStats().quality) syncQualityDataset();

  if (!GOVERNOR_DISABLED) {
    const q = stage.reportFrameMs(dtMs);
    if (q !== lastQualityKey) {
      lastQualityKey = q;
      syncQualityDataset();
      scene.onQualityChanged();
      updateViewReport();
    }
  }
}

// ---------------------------------------------------------------------------
// 调试 / 探针 API（window.__rhythm3d）
// ---------------------------------------------------------------------------

function debugStart(mode: RhythmMode, songId?: SongId, seed?: number): void {
  startRun({ mode, songId: songId ?? menuSong, seed: seed ?? null });
}

const debug = {
  version: VERSION,
  ready: false,
  errors,
  cueLog,
  hapticLog,
  get phase(): string {
    return appEl.dataset.phase ?? phase;
  },
  getState(): Record<string, unknown> {
    const s = st;
    const g = s ? provisionalGrade(s) : null;
    const lay = scene ? layoutReport() : null;
    return {
      appPhase: phase,
      runPhase,
      phase: s?.phase ?? null,
      mode: s?.mode ?? lastRunMeta.mode,
      songId: s?.songId ?? lastRunMeta.songId,
      theme: scene ? scene.currentTheme() : menuTheme(),
      timeMs: s ? Math.round(s.timeMs) : 0,
      durationMs: s?.durationMs ?? 0,
      finishAtMs: s?.finishAtMs ?? 0,
      bpm: s?.bpm ?? 0,
      score: s?.score ?? 0,
      accuracy: s?.accuracy ?? 0,
      combo: s?.combo ?? 0,
      maxCombo: s?.maxCombo ?? 0,
      judged: s?.judged ?? 0,
      totalNotes: s?.notes.length ?? 0,
      counts: s ? { ...s.counts } : null,
      livesLeft: s?.livesLeft ?? 0,
      livesMax: s?.livesMax ?? 0,
      goldTotal: s?.goldTotal ?? 0,
      progress: s ? clamp(s.timeMs / Math.max(1, s.durationMs), 0, 1) : 0,
      grade: g?.grade ?? null,
      stars: g?.stars ?? 0,
      ended: s?.ended ?? false,
      passed: s?.passed ?? false,
      reason: s?.reason ?? null,
      autoPlay: s?.autoPlay ?? false,
      options: s ? { ...s.options } : { ...options },
      settings: { ...options },
      menuMode,
      menuSong,
      dailyKey: todayKey(),
      result: s?.result ?? lastResult ?? null,
      newBest: newBestFlag,
      audioUnlocked: audio ? audio.unlocked : false,
      clockUsingCtx: audio ? audio.clockUsingCtx : false,
      decodeAvailable: audio ? audio.decodeAvailable : false,
      quality: stage ? stage.getStats().quality : '',
      qualitySetting: options.quality,
      qualityKey: lastQualityKey,
      view: { w: viewW, h: viewH },
      layout: lay,
      scene: scene ? scene.getStats() : null,
      cues: cueLog.length,
      lastCue: cueLog[cueLog.length - 1] ?? '',
      haptics: hapticLog.length,
      whitelabel: {
        active: wl.config !== null,
        source: wl.source,
        template: wl.config?.template ?? null,
        brand: wl.config?.brand?.name ?? null,
        sw: wl.pwaAllowed(),
      },
    };
  },
  getLayout(): LayoutReport | null {
    return scene ? layoutReport() : null;
  },
  // ---- 流程控制 ----
  start(): void {
    debugStart(menuMode, menuSong);
  },
  startStage(songId?: SongId): void {
    startRun({ mode: 'stage', songId: songId ?? menuSong });
  },
  startDaily(): void {
    const dateKey = todayKey();
    startRun({ mode: 'daily', songId: dailyInfo(dateKey).songId, dateKey });
  },
  startEndless(songId?: SongId, seed?: number): void {
    startRun({ mode: 'endless', songId: songId ?? ENDLESS_SONG, seed: seed ?? null });
  },
  /** 跳过 3-2-1 倒计时直接开始（探针用）。 */
  advance(): void {
    if (phase === 'playing' && runPhase === 'countdown') beginPlayback();
  },
  setAutoPlay(on: boolean): void {
    autoMode = on;
    if (st) setAutoPlay(st, on);
    syncDatasets();
  },
  /** 把当前曲目时间跳到 ms（自动关闭倒计时） */
  seekTo(ms: number): void {
    if (!st) return;
    if (runPhase === 'countdown') beginPlayback();
    const cur = songTimeMs();
    timeOffsetMs += ms - cur;
  },
  tapLane(lane: number): void {
    tap(lane);
  },
  /** 托管打完余下音符并结算 */
  skipToResult(): RhythmResult | null {
    if (!st) debugStart(menuMode, menuSong);
    if (!st) return null;
    if (phase !== 'playing') {
      ui.closeModal();
      setPhase('playing');
    }
    if (runPhase === 'countdown') beginPlayback();
    if (!st.result) autoFinishRhythm(st);
    handleEvents(drainRhythmEvents(st));
    if (!resultRecorded && st.result) finalizeRun(st.result);
    return st.result;
  },
  freeze(on: boolean): void {
    freezeClock = on;
  },
  pause(): void {
    pauseRun();
  },
  resume(): void {
    resumeRun();
  },
  restart(): void {
    restartRun();
  },
  quit(): void {
    if (st && st.phase !== 'ended') quitRhythm(st);
    if (st) drainRhythmEvents(st);
    enterMenu();
  },
  enterMenu(): void {
    enterMenu();
  },
  setMenuMode(mode: RhythmMode): void {
    if (mode === 'stage' || mode === 'daily' || mode === 'endless') menuMode = mode;
    applyMenuTheme();
    if (phase === 'menu') refreshMenu();
    refreshMenuBgm();
  },
  setSong(id: SongId): void {
    if ((SONG_IDS as readonly string[]).includes(id)) menuSong = id;
    applyMenuTheme();
    if (phase === 'menu') refreshMenu();
    refreshMenuBgm();
  },
  setTheme(theme: StageTheme): void {
    const id = SONG_BY_THEME[theme];
    if (!id) return;
    menuSong = id;
    scene.setTheme(theme);
    appEl.dataset.theme = theme;
    if (phase === 'menu') refreshMenu();
  },
  setOptions(patch: Partial<GameOptions>): void {
    applyOptionsChange(patch);
    if (phase === 'menu') refreshMenu();
    if (ui.modalKindNow() === 'settings') refreshSettingsModal();
  },
  openSettings(from: 'menu' | 'pause' = 'menu'): void {
    openSettings(from);
  },
  openHowto(): void {
    ui.renderHowto(options.lang);
  },
  closeModal(): void {
    closeSettingsOrModal();
  },
  toggleFullscreen(): void {
    toggleFullscreen();
  },
  /** 截图 / 取景调试机位；传 null 恢复自动机位 */
  setCamera(cam: { pos: [number, number, number]; target: [number, number, number]; fov?: number } | null): void {
    scene.setDebugCamera(cam);
  },
  hapticsEnabled(on: boolean): void {
    applyOptionsChange({ haptics: on });
  },
  getProgress(): ProgressRecord {
    return JSON.parse(JSON.stringify(progress)) as ProgressRecord;
  },
  resetProgress(): void {
    progress = emptyProgress();
    saveProgress(storage, progress);
  },
};

// ---------------------------------------------------------------------------
// 启动 / 关闭
// ---------------------------------------------------------------------------

async function boot(): Promise<void> {
  setBootProgress(0.03, translate('zh', 'boot.wake'));
  platform = createPlatform();
  platform.attachToApp(appEl);
  storage = platform.storage;
  options = mergeWhitelabelOptions(loadOptions(storage), wl.config);
  progress = loadProgress(storage);
  document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';
  appEl.dataset.version = VERSION;
  appEl.dataset.theme = 'neon';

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
  ui = new RhythmUI(uiRootEl, { onLane: handleLane, onAct: handleAct });
  audio = new RhythmAudio();
  audio.selectedBgmUrl = selectedBgmUrl;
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
      stylePack: 'neon',
      rig: 'orbit',
      reducedMotion,
      preserveDrawingBuffer: CAPTURE,
      onContextLost: () => {
        if (phase === 'playing') pauseRun();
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
  lastQualityKey = stage.getStats().quality;
  syncQualityDataset();
  setBootProgress(0.1, t('boot.loading'));

  const loader = new AssetLoader3D({ renderer: stage.renderer });
  let loaded: Map<string, LoadedAsset>;
  try {
    const tasks = MODEL_IDS.map((id) => ({ id, url: modelUrl(id), type: 'glb' as const }));
    loaded = await loader.preload(tasks, (p) => {
      setBootProgress(0.1 + p.ratio * 0.72, `${t('boot.assets')} ${p.loaded}/${p.total}`);
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, translate(options.lang, 'error.boot', { msg }));
    errors.push(`assets: ${msg}`);
    return;
  } finally {
    loader.dispose();
  }

  try {
    scene = new RhythmScene(stage, loaded);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, translate(options.lang, 'error.boot', { msg }));
    errors.push(`scene: ${msg}`);
    return;
  }
  setBootProgress(0.84, t('boot.loading'));

  // 音频预取（16 SFX + 3 曲目），不阻塞首屏：并行推进进度条；完成后让菜单 BGM 接手
  void audio
    .preloadAll((done, total) => {
      setBootProgress(0.84 + (done / Math.max(1, total)) * 0.12, t('boot.loading'));
    })
    .then(() => {
      if (phase === 'menu') refreshMenuBgm();
    })
    .catch(() => undefined);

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
  window.addEventListener('keydown', onKeyDown);

  platform.fullscreen.subscribe((on) => {
    syncFullscreen(on);
    if (on) void platform.acquireWakeLock().catch(() => undefined);
  });
  platform.interceptBack(() => {
    if (ui.isModalOpen()) {
      closeSettingsOrModal();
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
      enterMenu();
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

  setBootProgress(0.97, t('boot.ready'));
  debug.ready = true;
  (window as unknown as { __rhythm3d?: typeof debug }).__rhythm3d = debug;
  (window as unknown as { __GAME_DESTROY__?: () => void }).__GAME_DESTROY__ = shutdown;
  (window as unknown as { __G3D_DESTROY__?: () => void }).__G3D_DESTROY__ = shutdown;
  appEl.dataset.ready = '1';

  const params = new URLSearchParams(location.search);
  const qSong = params.get('song') as SongId | null;
  if (qSong && (SONG_IDS as readonly string[]).includes(qSong)) menuSong = qSong;
  const qMode = params.get('mode') as RhythmMode | null;
  if (qMode === 'stage' || qMode === 'daily' || qMode === 'endless') menuMode = qMode;
  const qCam = params.get('cam');
  if (qCam === 'menu' || qCam === 'play' || qCam === 'result') {
    const CAMERAS: Record<string, { pos: [number, number, number]; target: [number, number, number]; fov: number }> = {
      menu: { pos: [0, 3.4, 8.6], target: [0, 1.9, -3.4], fov: 52 },
      play: { pos: [0, 5.0, 8.2], target: [0, 1.0, 1.0], fov: 58 },
      result: { pos: [0, 2.6, 4.4], target: [0, 1.3, 0.5], fov: 46 },
    };
    scene.setDebugCamera(CAMERAS[qCam] ?? null);
  }

  await Promise.all([preloadArtUrls(), Promise.resolve()]);
  enterMenu();
  resizeNow();
  scene.onQualityChanged();
  updateViewReport();

  const shortcut = params.get('start');
  if (shortcut === 'stage' || shortcut === 'daily' || shortcut === 'endless') {
    startRun({ mode: shortcut, songId: menuSong });
  }

  setBootProgress(1, t('boot.ready'));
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

/** 供调试 / 测试清理 */
export function shutdown(): void {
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
  delete (window as unknown as { __rhythm3d?: unknown }).__rhythm3d;
}

window.addEventListener('pagehide', () => {
  try {
    audio?.stopSong();
  } catch {
    /* ignore */
  }
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => void boot());
} else {
  void boot();
}