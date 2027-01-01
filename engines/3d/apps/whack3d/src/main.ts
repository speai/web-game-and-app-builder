// 地鼠三洞（whack3d）app 主入口：启动加载 → 主菜单（实时 3D 自动演示背景）→ 3-2-1 倒计时 → 对局（射线拾取 + 骨骼动画 + DOM 投影飘字）→ 结算。
// 3D 只依赖 @games3d/render（不直接 import three）；玩法规则全部在 @games3d/kernel-whack3d。
import { STUDIO_SELECTED_BGM_URL, setStudioSelectedBgmUrl } from './options.js';

import './style.css';
import { AssetLoader3D, createStage3D, type LoadedAsset, type LoadedGlb, type Stage3D } from '@games3d/render';
import { WebPlatform, createAppFeel, createPlatform, type AppFeel } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  WHACK_HOLES,
  createWhackState,
  drainWhackEvents,
  finishWhack,
  holePose,
  localDateKey,
  startWhack,
  stepWhack,
  strikeWhack,
  whackStars,
  type WhackEvent,
  type WhackMode,
  type WhackState,
  type WhackTheme,
} from '@games3d/kernel-whack3d';
import { createAppAudio, type AppAudio } from './audio.js';
import { translate } from './i18n.js';
import {
  CHAR_MODEL_IDS,
  ENV_MODEL_IDS,
  MODEL_IDS,
  HAZARD_SCALE,
  bgmForTheme,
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
import { WhackScene, type WhackAssets } from './scene.js';
import { AppUI, type ResultInfo, type SheetKind, type UIActions } from './ui.js';

const VERSION = '1.1.0';
// 验收 / 截图专用：?governor=0 关闭帧率自动降档，让无头环境也能持续按所选画质（如 ultra）出帧
const GOVERNOR_DISABLED = new URLSearchParams(location.search).get('governor') === '0';
const CAPTURE = location.search.includes('capture=1');

const appEl = document.getElementById('app') as HTMLElement;
const canvasEl = document.getElementById('gl') as HTMLCanvasElement;
const stageLayerEl = document.getElementById('stage') as HTMLElement;
const bootEl = document.getElementById('boot') as HTMLElement | null;
const bootBarEl = document.getElementById('boot-bar');
const bootStatusEl = document.getElementById('boot-status');

type AppPhase = 'boot' | 'menu' | 'countdown' | 'playing' | 'paused' | 'result';
type AutoMode = 'smart' | 'win' | null;

const COUNTDOWN_BEAT_MS = 650;
const ATTRACT_SEED = 20261227;
// Studio 白标运行时：window.__GAME_CONFIG__（导出包）> URL #c=（预览）> 原生默认
const wl = createWhitelabelRuntime('whack3d');
const selectedBgmUrl = wl.config?.assets?.bgm ? STUDIO_SELECTED_BGM_URL : undefined;
setStudioSelectedBgmUrl(selectedBgmUrl);
let destroyed = false;

// ---------------------------------------------------------------------------
// 运行期单例（boot 后填充）
// ---------------------------------------------------------------------------

let platform: WebPlatform;
let appFeel: AppFeel | null = null;
let storage: WebPlatform['storage'];
let audio: AppAudio;
let haptics: Haptics;
let stage: Stage3D;
let scene: WhackScene;
let ui: AppUI;

let phase: AppPhase = 'boot';
let options: GameOptions;
let reducedMotion = false;

let mode: WhackMode = 'classic';
let runDateKey = '';
let gameState: WhackState | null = null;
const emptyState: WhackState = createWhackState(1);
let lastResult: ResultInfo | null = null;
let sheetReturn: 'none' | 'pause' = 'none';

let countdownMs = 0;
let countdownBeat = 3;
let pendingSeed: number | undefined;
let goHideAt = 0;
let lastTheme: WhackTheme = 0;
let starsAwarded = 0;
const comboMilestones = new Set<number>();
let lastQualityKey = '';

// 主菜单背景：自动演示（活着的 3D 场景：角色不断冒头、被敲、出粒子、每 20 秒换场景）
let attractState: WhackState | null = null;
let attractNextStrikeMs = 420;
let attractTheme = -1;

// 自动托管（验收探针 / 挂机演示用）：smart = 只敲非炸弹目标，win = 更快的安全打击
let autoMode: AutoMode = null;
let autoCooldown = 0;
let autoStrikes = 0;

const errors: string[] = [];
let rafId = 0;
let lastFrameTime = 0;
let fpsEstimate = 60;
let loopStarted = false;
let wakeLockHeld = false;
let resizeQueued = false;
let viewW = 390;
let viewH = 844;
/** 触觉调用记录（adapt:smoke 校验「可在设置关闭」） */
const hapticLog: number[][] = [];

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

function t(key: string, params?: Record<string, string | number>): string {
  const brand = wl.brandText(key);
  if (brand !== null) return brand;
  return translate(options?.lang ?? 'zh', key, params);
}

/** UI 文案钩子：品牌覆盖 + 玩法参数联动文案（经典时长 / 生存命数）。 */
function whackText(key: string, raw: string, lang: Lang): string {
  const brand = wl.brandText(key);
  if (brand !== null) return brand;
  if (!options) return raw;
  const sec = options.classicSeconds;
  if (key === 'menu.classic' || key === 'mode.classic') return lang === 'zh' ? `经典 ${sec} 秒` : `Classic ${sec}s`;
  if (key === 'menu.classicDesc') return raw.replace(/60\s*秒/, `${sec} 秒`).replace(/60 seconds/, `${sec} seconds`);
  if (key === 'menu.survivalDesc') return raw.replace(/3\s*条命/, `${options.survivalLives} 条命`).replace(/3 lives/, `${options.survivalLives} lives`);
  return raw;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function setBootProgress(ratio: number, text: string): void {
  if (bootBarEl) bootBarEl.style.width = `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`;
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
  // 0.11.0：优先走平台层（原生壳 → Capacitor Haptics；Web → navigator.vibrate 带用户手势守卫）
  if (platform) {
    try {
      if (platform.vibrate([...pattern])) return true;
      if (platform.isNative) return false;
    } catch {
      /* 回退到 Web 路径 */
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

function applyLang(lang: Lang): void {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  ui.applyTexts(lang);
  refreshMenu();
}

function applyOptionsPatch(patch: Partial<GameOptions>, withCue = false): void {
  const prev = options;
  options = { ...options, ...patch };
  saveOptions(storage, options);
  if (options.lang !== prev.lang) applyLang(options.lang);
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

function refreshMenu(): void {
  if (!ui) return;
  ui.renderMenu(loadBests(storage), localDateKey(new Date()));
}

// ---------------------------------------------------------------------------
// 视口 / 安全区 / 取景探针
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
  if (stage) appEl.dataset.quality = stage.qualityPreset.key;
}

/** 同步取景探针结果到 dataset（验收脚本会独立复算投影，不信任这里的自报值） */
function updateViewReport(): void {
  if (!scene || !stage) return;
  try {
    const r = scene.frameReport();
    appEl.dataset.vframe = `${Math.round(r.safe.x)},${Math.round(r.safe.y)},${Math.round(r.safe.width)},${Math.round(r.safe.height)}`;
    appEl.dataset.vfit = r.ok ? 'ok' : 'fail';
  } catch {
    /* 场景未就绪时忽略 */
  }
}

function resizeNow(): void {
  resizeQueued = false;
  viewW = Math.max(1, appEl.clientWidth || window.innerWidth);
  viewH = Math.max(1, appEl.clientHeight || window.innerHeight);
  if (stage) stage.resize(viewW, viewH, readSafeArea());
  if (scene) scene.setViewport(viewW, viewH, phase === 'menu');
  updateViewReport();
}

// ---------------------------------------------------------------------------
// 阶段切换 / 数据属性
// ---------------------------------------------------------------------------

function setPhase(p: AppPhase): void {
  if (destroyed) return;
  phase = p;
  ui.setPhase(p);
  appEl.dataset.phase = p;
  if (p === 'playing') appEl.dataset.playing = '1';
  else delete appEl.dataset.playing;
  if (p !== 'result') delete appEl.dataset.result;
}

function syncDatasets(): void {
  if (!gameState) return;
  const st = gameState;
  const set = (key: string, val: string): void => {
    if (appEl.dataset[key] !== val) appEl.dataset[key] = val;
  };
  set('score', String(st.score));
  set('combo', String(st.combo));
  set('lives', String(st.lives));
  set('theme', String(st.theme));
  const timeMs = st.mode === 'survival' ? st.elapsedMs : st.timeLeftMs;
  set('time', String(Math.round(timeMs / 1000)));
}

// ---------------------------------------------------------------------------
// 音乐
// ---------------------------------------------------------------------------

function startMusic(theme: number): void {
  try {
    const bgm = bgmForTheme(theme);
    if (audio.director.currentMusic !== bgm.id) {
      audio.director.playMusic(bgm.id, { url: bgm.url, loop: true, volume: 1 });
    }
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------
// 主菜单 / 开始 / 倒计时 / 对局
// ---------------------------------------------------------------------------

function enterMenu(): void {
  if (ui.sheetKind) ui.showSheet(null);
  sheetReturn = 'none';
  gameState = null;
  autoMode = null;
  lastResult = null;
  goHideAt = 0;
  releaseWakeLock();
  ui.showCountdown(null);
  ui.clearPopups();
  scene.reset();
  scene.setTheme(0, true);
  setPhase('menu');
  scene.setMenuMode(true);
  scene.setViewport(viewW, viewH, true);
  attractState = null;
  attractNextStrikeMs = 420;
  attractTheme = -1;
  for (const k of ['mode', 'result', 'score', 'combo', 'lives', 'theme', 'time', 'date']) delete appEl.dataset[k];
  refreshMenu();
  try {
    audio.director.unduck();
    audio.director.stopMusic();
    startMusic(0);
  } catch {
    /* ignore */
  }
}

function beginRun(m: WhackMode, opts: { skipCountdown?: boolean; dateKey?: string; seed?: number } = {}): void {
  void audio.unlockAndPreload();
  mode = m;
  runDateKey = opts.dateKey ?? localDateKey(new Date());
  pendingSeed = opts.seed;
  sheetReturn = 'none';
  ui.showSheet(null);
  ui.showCountdown(null);
  ui.clearPopups();
  gameState = null;
  autoMode = null;
  autoCooldown = 0;
  autoStrikes = 0;
  lastResult = null;
  starsAwarded = 0;
  comboMilestones.clear();
  goHideAt = 0;
  lastTheme = 0;
  scene.reset();
  scene.setMenuMode(false);
  scene.setTheme(0, true);
  appEl.dataset.mode = mode;
  appEl.dataset.date = runDateKey;

  if (opts.skipCountdown) {
    startWhackNow();
    return;
  }
  setPhase('countdown');
  scene.setViewport(viewW, viewH, false);
  countdownMs = COUNTDOWN_BEAT_MS * 3;
  countdownBeat = 3;
  ui.showCountdown(3, mode);
  cue('ui.countdown');
  haptic('light');
}

function startWhackNow(): void {
  // 内核不读时钟：classic / survival 的真实随机种子在 app 层用 Date.now() 生成后注入；daily 固定由 dateKey 推导（不传 seed）
  const seed = pendingSeed ?? (mode === 'daily' ? undefined : ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0) || 1);
  pendingSeed = undefined;
  const base = createWhackState(seed ?? 1);
  gameState = startWhack(base, {
    mode,
    dateKey: runDateKey,
    ...(seed !== undefined ? { seed } : {}),
    ...(mode === 'classic' ? { durationMs: options.classicSeconds * 1000 } : mode === 'daily' && options.classicSeconds !== 60 ? { durationMs: options.classicSeconds * 1000 } : {}),
    ...(mode === 'survival' ? { lives: options.survivalLives } : {}),
    hazardScale: HAZARD_SCALE[options.hazards],
    themeSpanMs: options.themeSpanSec * 1000,
  });
  drainWhackEvents(gameState); // 丢弃 'start' 事件
  lastTheme = 0;
  starsAwarded = 0;
  comboMilestones.clear();
  setPhase('playing');
  appEl.dataset.mode = mode;
  ui.showCountdown(0, mode);
  goHideAt = performance.now() + 560;
  cue('ui.go');
  haptic('medium');
  acquireWakeLock();
  startMusic(0);
  ui.updateHud(gameState);
  syncDatasets();
}

function pause(): void {
  if (destroyed || phase !== 'playing') return;
  setPhase('paused');
  ui.showSheet('pause');
  ui.showCountdown(null);
  goHideAt = 0;
  releaseWakeLock();
  try {
    audio.director.duck(0.35);
  } catch {
    /* ignore */
  }
  cue('ui.cancel');
  haptic('light');
}

function resume(): void {
  if (phase !== 'paused') return;
  sheetReturn = 'none';
  ui.showSheet(null);
  setPhase('playing');
  acquireWakeLock();
  try {
    audio.director.unduck();
  } catch {
    /* ignore */
  }
  lastFrameTime = 0;
  cue('ui.confirm');
  haptic('light');
}

function togglePause(): void {
  if (ui.sheetKind) {
    handleCloseSheet();
    return;
  }
  if (phase === 'playing') pause();
  else if (phase === 'paused') resume();
}

function openSheetSettings(): void {
  sheetReturn = phase === 'paused' ? 'pause' : 'none';
  syncSettingsUi();
  ui.showSheet('settings');
  cue('ui.tap');
}

function handleCloseSheet(): void {
  const kind: SheetKind = ui.sheetKind;
  if (kind === null) return;
  if (kind === 'result') return; // 结算必须选再来一局 / 主菜单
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
  ui.showSheet(null);
  cue('ui.cancel');
}

function finishRun(reason: 'time' | 'lives'): void {
  if (!gameState) return;
  if (phase === 'result') return;
  const st = gameState;
  const finalStars = whackStars(st.mode, st.score, st.timeLimitMs);
  const rec = recordResult(storage, st.mode, st.score, finalStars, st.bestCombo, st.dateKey || runDateKey);
  const accuracy = st.strikes > 0 ? st.hits / st.strikes : 0;
  lastResult = {
    mode: st.mode,
    reason,
    score: st.score,
    stars: finalStars,
    isNewBest: rec.isNewBest,
    best: rec.best.score,
    bestCombo: st.bestCombo,
    hits: st.hits,
    goldenHits: st.goldenHits,
    bombsHit: st.bombsHit,
    accuracy,
    nextStar: AppUI.nextStarGap(st.mode, st.score),
  };
  autoMode = null;
  goHideAt = 0;
  ui.showCountdown(null);
  ui.clearPopups();
  setPhase('result');
  appEl.dataset.result = reason;
  appEl.dataset.score = String(st.score);
  releaseWakeLock();
  try {
    audio.director.unduck();
    audio.director.stopMusic();
  } catch {
    /* ignore */
  }
  cue(reason === 'lives' ? 'ui.lose' : 'ui.win');
  haptic(reason === 'lives' ? 'warning' : 'success');
  ui.renderResult(lastResult);
  ui.showSheet('result');
  ui.announce(t('a11y.result', { score: st.score, combo: st.bestCombo }));
  refreshMenu();
}

// ---------------------------------------------------------------------------
// 敲击 / 自动托管
// ---------------------------------------------------------------------------

function pickAutoTarget(st: WhackState, kind: 'smart' | 'win'): number {
  let fallback = -1;
  for (let i = 0; i < WHACK_HOLES; i += 1) {
    const h = st.holes[i]!;
    if (h.kind === 'none' || h.hitMs >= 0) continue;
    if (h.kind === 'bomb') {
      if (kind === 'win' && st.hammerMs > 0) return i;
      continue;
    }
    if (h.kind === 'golden' || h.kind === 'freeze' || h.kind === 'double' || h.kind === 'hammer') return i;
    if (fallback < 0) fallback = i;
  }
  return fallback;
}

function stateEnded(st: WhackState): boolean {
  return (st.phase as string) === 'ended';
}

function tapHole(i: number): number {
  if (phase !== 'playing' || !gameState || gameState.phase !== 'playing') return 0;
  const st = gameState;
  const delta = strikeWhack(st, i);
  processEvents();
  if (stateEnded(st)) finishRun(st.endReason === 'lives' ? 'lives' : 'time');
  return delta;
}

function tickAuto(frameMs: number): void {
  if (!autoMode || !gameState) return;
  autoCooldown -= frameMs;
  if (autoCooldown > 0) return;
  if (gameState.phase !== 'playing') return;
  const target = pickAutoTarget(gameState, autoMode);
  if (target >= 0) {
    autoStrikes += 1;
    tapHole(target);
    autoCooldown = autoMode === 'win' ? 70 : 130;
  } else {
    autoCooldown = 40;
  }
}

// ---------------------------------------------------------------------------
// 事件 → 音效 / 触感 / 飘字 / 提示
// ---------------------------------------------------------------------------

function popupAt(ev: WhackEvent, text: string, variant: 'normal' | 'gold' | 'bomb' | 'buff' | 'miss'): void {
  if (ev.hole < 0) return;
  const p = scene.projectHoleTop(ev.hole, 1);
  if (!p.visible) return;
  ui.popup({
    text,
    x: clamp(p.x, 20, viewW - 20),
    y: clamp(p.y, 96, viewH - 48),
    variant,
    reduced: reducedMotion,
  });
}

function checkStars(): void {
  if (!gameState) return;
  const s = whackStars(gameState.mode, gameState.score, gameState.timeLimitMs);
  if (s > starsAwarded) {
    starsAwarded = s;
    const key = s === 1 ? 'toast.star1' : s === 2 ? 'toast.star2' : 'toast.star3';
    ui.toast(t(key));
    cue('ui.unlock');
    haptic('success');
    ui.announce(t(key));
  }
}

function handleEvent(ev: WhackEvent): void {
  scene.onEvent(ev);
  switch (ev.type) {
    case 'hit':
      cue('game.hit');
      haptic('light');
      popupAt(ev, `+${ev.value}`, 'normal');
      checkStars();
      break;
    case 'golden':
      cue('game.coin');
      haptic('success');
      popupAt(ev, t('popup.golden', { v: ev.value }), 'gold');
      checkStars();
      break;
    case 'bomb': {
      cue('obj.bomb');
      if (ev.value > 0) {
        // 重锤生效期间砸哑炸弹：正分且不断连击
        haptic('medium');
        popupAt(ev, t('popup.bombSafe', { v: ev.value }), 'normal');
      } else {
        haptic('error');
        const txt = gameState?.mode === 'survival' ? t('popup.bombLife') : t('popup.bombPenalty', { v: gameState?.mode === 'daily' ? 15 : 20 });
        popupAt(ev, txt, 'bomb');
      }
      checkStars();
      break;
    }
    case 'miss':
      cue('ui.tap');
      haptic('light');
      popupAt(ev, t('popup.miss'), 'miss');
      break;
    case 'escape':
      cue('game.hurt');
      haptic('warning');
      popupAt(ev, t('popup.escape'), 'miss');
      break;
    case 'freeze':
      cue('game.freeze');
      haptic('success');
      popupAt(ev, t('popup.freeze', { s: '4.5' }), 'buff');
      break;
    case 'double':
      cue('game.powerup');
      haptic('success');
      popupAt(ev, t('popup.double', { s: '8' }), 'buff');
      break;
    case 'hammer':
      cue('game.powerup');
      haptic('success');
      popupAt(ev, t('popup.hammer', { s: '7' }), 'buff');
      break;
    case 'item':
      cue('game.score');
      popupAt(ev, `+${ev.value}`, 'buff');
      checkStars();
      break;
    case 'combo':
      if (ev.combo >= 2) {
        cue('game.combo');
        if (ev.combo % 5 === 0 && !comboMilestones.has(ev.combo)) {
          comboMilestones.add(ev.combo);
          haptic('success');
          const text = t('popup.comboMilestone', { n: ev.combo });
          ui.toast(text);
          ui.announce(text);
        }
      } else {
        cue('game.combo-break');
      }
      break;
    default:
      break;
  }
}

function processEvents(): void {
  if (!gameState) return;
  const evs = drainWhackEvents(gameState);
  for (const ev of evs) handleEvent(ev);
}

// ---------------------------------------------------------------------------
// 主菜单自动演示（3D 背景）
// ---------------------------------------------------------------------------

function tickAttract(frameMs: number, dt: number): void {
  if (!attractState || attractState.phase !== 'playing') {
    attractState = startWhack(createWhackState(ATTRACT_SEED), { mode: 'classic', seed: ATTRACT_SEED });
    drainWhackEvents(attractState);
    attractNextStrikeMs = 520;
    attractTheme = -1;
    scene.reset();
  }
  const st = attractState;
  stepWhack(st, frameMs);
  attractNextStrikeMs -= frameMs;
  if (attractNextStrikeMs <= 0) {
    const target = pickAutoTarget(st, 'smart');
    if (target >= 0) {
      strikeWhack(st, target);
      attractNextStrikeMs = 430;
    } else {
      attractNextStrikeMs = 90;
    }
  }
  const evs = drainWhackEvents(st);
  for (const ev of evs) {
    if (ev.type === 'hit' || ev.type === 'golden' || ev.type === 'bomb' || ev.type === 'miss' || ev.type === 'escape' || ev.type === 'freeze' || ev.type === 'double' || ev.type === 'hammer' || ev.type === 'item') {
      scene.onEvent(ev);
    }
  }
  if (st.theme !== attractTheme) {
    attractTheme = st.theme;
    scene.setTheme(st.theme);
  }
  if (st.phase === 'ended') {
    attractState = null;
    scene.sync(emptyState, dt, { reducedMotion });
    return;
  }
  scene.sync(st, dt, { reducedMotion });
}

// ---------------------------------------------------------------------------
// 输入：触摸 / 点击 → 射线拾取洞口
// ---------------------------------------------------------------------------

function onStagePointerDown(ev: PointerEvent): void {
  if (phase !== 'playing' || !gameState) return;
  if (ev.pointerType === 'mouse' && ev.button !== 0) return;
  ev.preventDefault();
  void audio.unlockAndPreload();
  if (ui.sheetKind) return;
  const hole = scene.pickHoleAt(ev.clientX, ev.clientY);
  if (hole !== null) tapHole(hole);
}

function onKeyDown(ev: KeyboardEvent): void {
  if (ev.repeat) return;
  if (ui.sheetKind) return;
  if (ev.key === 'Escape' || ev.key === 'p' || ev.key === 'P') {
    if (phase === 'playing' || phase === 'paused') {
      ev.preventDefault();
      togglePause();
    }
    return;
  }
  if (phase === 'playing' && /^[1-9]$/.test(ev.key)) {
    ev.preventDefault();
    tapHole(Number(ev.key) - 1);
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

// ---------------------------------------------------------------------------
// 音频解锁 / PWA / 全屏
// ---------------------------------------------------------------------------

let unlockBound = false;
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

async function configurePwa(): Promise<void> {
  if (platform.isNative) {
    // 原生壳：资源随 App 打包，不注册 Service Worker、不做安装引导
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
  const noSw = location.search.includes('nosw=1') || location.search.includes('probe=1') || location.port === '5173';
  if (noSw) return;
  try {
    const reg = await platform.registerServiceWorker('./sw.js', './');
    appEl.dataset.sw = reg.registered ? '1' : reg.reason ?? '0';
    if (reg.registered && reg.registration) appFeel?.watchServiceWorker(reg.registration);
  } catch {
    appEl.dataset.sw = '0';
  }
}

function syncFullscreen(on: boolean): void {
  if (on) appEl.dataset.fullscreen = '1';
  else delete appEl.dataset.fullscreen;
  syncSettingsUi();
  queueResize();
}

function toggleFullscreen(): void {
  void audio.unlockAndPreload();
  if (!platform.fullscreen.isSupported) {
    ui.toast(t('toast.fullscreenUnsupported'));
    cue('ui.error');
    return;
  }
  void platform.toggleFullscreen(appEl).then((ok) => {
    const on = platform.fullscreen.isFullscreen;
    syncFullscreen(on);
    if (ok && on) acquireWakeLock();
    cue(ok ? 'ui.confirm' : 'ui.error');
  });
}

// ---------------------------------------------------------------------------
// UI 动作装配
// ---------------------------------------------------------------------------

function buildUIActions(): UIActions {
  return {
    start(m) {
      void audio.unlockAndPreload();
      cue('ui.confirm');
      haptic('light');
      beginRun(m);
    },
    pause() {
      pause();
    },
    resume() {
      resume();
    },
    restart() {
      void audio.unlockAndPreload();
      cue('ui.confirm');
      haptic('light');
      beginRun(mode);
    },
    quit() {
      cue('ui.cancel');
      haptic('light');
      enterMenu();
    },
    openSettings() {
      openSheetSettings();
    },
    openHowto() {
      ui.showSheet('howto');
      cue('ui.tap');
    },
    closeSheet() {
      handleCloseSheet();
    },
    setQuality(q: QualitySetting) {
      applyOptionsPatch({ quality: q }, true);
    },
    setLang(l: Lang) {
      if (options.lang === l) return;
      applyOptionsPatch({ lang: l });
      cue('ui.tap');
    },
    toggleHaptics() {
      applyOptionsPatch({ haptics: !options.haptics }, true);
      haptic('light');
    },
    toggleMute() {
      audio.director.toggleMuted();
      syncSettingsUi();
      cue('ui.tap');
    },
    fullscreen() {
      toggleFullscreen();
    },
    setMusic(v: number) {
      audio.director.setMusicVolume(v);
      syncSettingsUi();
    },
    setSfx(v: number) {
      audio.director.setSfxVolume(v);
      syncSettingsUi();
      cue('ui.tap');
    },
  };
}

// ---------------------------------------------------------------------------
// 主循环
// ---------------------------------------------------------------------------

function handleFrame(now: number): void {
  if (destroyed) return;
  rafId = requestAnimationFrame(handleFrame);
  const rawMs = lastFrameTime > 0 ? now - lastFrameTime : 1000 / 60;
  lastFrameTime = now;
  const frameMs = clamp(rawMs, 0.1, 250);
  const dt = Math.min(0.1, frameMs / 1000);
  if (rawMs > 0 && rawMs < 400) fpsEstimate = fpsEstimate * 0.9 + (1000 / Math.max(1, rawMs)) * 0.1;

  if (phase === 'menu') {
    tickAttract(frameMs, dt);
  } else if (phase === 'countdown') {
    countdownMs -= frameMs;
    const beat = Math.max(1, Math.ceil(countdownMs / COUNTDOWN_BEAT_MS));
    if (countdownMs > 0 && beat !== countdownBeat) {
      countdownBeat = beat;
      ui.showCountdown(beat, mode);
      cue('ui.countdown');
      haptic('light');
    }
    if (countdownMs <= 0) startWhackNow();
    else scene.sync(emptyState, dt, { reducedMotion });
  } else if (phase === 'playing') {
    if (gameState) {
      stepWhack(gameState, frameMs);
      processEvents();
      if (gameState.phase === 'ended') finishRun(gameState.endReason === 'lives' ? 'lives' : 'time');
    }
    if (phase === 'playing' && gameState) {
      tickAuto(frameMs);
      if (gameState.phase === 'ended') finishRun(gameState.endReason === 'lives' ? 'lives' : 'time');
    }
    if (phase === 'playing' && gameState) {
      if (goHideAt && now >= goHideAt) {
        goHideAt = 0;
        ui.showCountdown(null);
      }
      if (gameState.theme !== lastTheme) {
        lastTheme = gameState.theme;
        scene.setTheme(lastTheme);
        startMusic(lastTheme);
      }
      scene.sync(gameState, dt, { reducedMotion });
      ui.updateHud(gameState);
      syncDatasets();
    }
  } else if (phase === 'paused') {
    if (gameState) {
      scene.sync(gameState, 0, { reducedMotion });
      ui.updateHud(gameState);
    }
  } else if (phase === 'result') {
    if (gameState) scene.sync(gameState, dt, { reducedMotion });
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
    if (prev) ui.toast(t('toast.quality', { label: qualityLabel(qk) }));
    syncSettingsUi();
  }
}

// ---------------------------------------------------------------------------
// 调试 / 验收 API（window.__whack3d）
// ---------------------------------------------------------------------------

const debug = {
  version: VERSION,
  ready: false,
  errors,
  start(m: WhackMode, opts: { skipCountdown?: boolean; dateKey?: string; seed?: number } = {}): boolean {
    beginRun(m, { skipCountdown: opts.skipCountdown, dateKey: opts.dateKey, seed: opts.seed });
    return true;
  },
  getState(): WhackState | null {
    return gameState ? (JSON.parse(JSON.stringify(gameState)) as WhackState) : null;
  },
  targetHoles(): Array<{ hole: number; kind: string; char: number; x: number; y: number; screenX: number; screenY: number; rise: number; visible: boolean; ageMs: number; upMs: number }> {
    if (!gameState) return [];
    const out: Array<{ hole: number; kind: string; char: number; x: number; y: number; screenX: number; screenY: number; rise: number; visible: boolean; ageMs: number; upMs: number }> = [];
    for (let i = 0; i < WHACK_HOLES; i += 1) {
      const h = gameState.holes[i]!;
      if (h.kind === 'none' || h.hitMs >= 0) continue;
      const pose = holePose(h);
      if (!pose.visible) continue;
      const p = scene.projectHole(i, 0.9);
      out.push({ hole: i, kind: h.kind, char: h.char, x: p.x, y: p.y, screenX: p.x, screenY: p.y, rise: pose.rise, visible: p.visible, ageMs: h.ageMs, upMs: h.upMs });
    }
    return out;
  },
  tapHole(i: number): number {
    return tapHole(i);
  },
  clickAt(x: number, y: number): { hole: number | null; delta: number } {
    const hole = scene.pickHoleAt(x, y);
    const delta = hole === null ? 0 : tapHole(hole);
    return { hole, delta };
  },
  pickAt(x: number, y: number): number | null {
    return scene.pickHoleAt(x, y);
  },
  autoInput(m: AutoMode): AutoMode {
    autoMode = m;
    autoCooldown = 0;
    autoStrikes = 0;
    return autoMode;
  },
  autoStats(): { mode: AutoMode; strikes: number } {
    return { mode: autoMode, strikes: autoStrikes };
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
    beginRun(mode);
  },
  retry(): void {
    beginRun(mode);
  },
  toMenu(): void {
    enterMenu();
  },
  forceFinish(reason: 'time' | 'lives' = 'time'): ResultInfo | null {
    if (gameState && (phase === 'playing' || phase === 'paused')) {
      if (ui.sheetKind) ui.showSheet(null);
      finishWhack(gameState, reason);
      finishRun(reason);
    }
    return lastResult;
  },
  skipCountdown(): void {
    if (phase === 'countdown') startWhackNow();
  },
  openSheet(kind: Exclude<SheetKind, null>): void {
    if (kind === 'settings') openSheetSettings();
    else if (kind === 'howto') ui.showSheet('howto');
    else if (kind === 'pause') {
      if (phase === 'playing') pause();
    } else if (kind === 'result' && lastResult) {
      ui.showSheet('result');
    }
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
  renderInfo(): { quality: string; stats: ReturnType<Stage3D['getStats']>; scene: ReturnType<WhackScene['info']>; frame: ReturnType<WhackScene['frameReport']> } {
    return { quality: stage.qualityPreset.key, stats: stage.getStats(), scene: scene.info(), frame: scene.frameReport() };
  },
  hapticLog(): number[][] {
    return hapticLog.map((p) => [...p]);
  },
  sceneGeo(): ReturnType<WhackScene['info']> {
    return scene.info();
  },
  skeletonStats(): { skinnedMeshes: number; bones: number; clipNames: string[]; anim: string } {
    const info = scene.info();
    return { skinnedMeshes: info.skinnedMeshes, bones: info.bones, clipNames: info.clipNames, anim: gameState ? scene.charAnimOf(0, 0) : '' };
  },
  charAnim(i: number, c: number): string {
    return scene.charAnimOf(i, c);
  },
  projectHole(i: number): { x: number; y: number; visible: boolean } {
    return scene.projectHole(i);
  },
  projectHoleTop(i: number, rise = 1): { x: number; y: number; visible: boolean } {
    return scene.projectHoleTop(i, rise);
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
  attract(): { phase: string; theme: number; score: number } | null {
    return attractState ? { phase: attractState.phase, theme: attractState.theme, score: attractState.score } : null;
  },
  /** 验收 / 截图探针：只切场景视觉主题（立即生效，不改玩法状态）。 */
  setTheme(t: WhackTheme): WhackTheme {
    scene.setTheme(t, true);
    return t;
  },
  popupCount(): number {
    return ui.popupCount;
  },
  fullscreen(): boolean {
    return platform.fullscreen.isFullscreen;
  },
  /** WebGL 上下文是否处于丢失状态（Stage3D.isContextLost；丢失期间 getStats() 不会刷新，因此单列） */
  contextLost(): boolean {
    return stage.isContextLost;
  },
  enterFullscreen(): boolean {
    toggleFullscreen();
    return platform.fullscreen.isFullscreen;
  },
  mode(): WhackMode {
    return mode;
  },
  whitelabel(): { active: boolean; source: string; template: string | null; brand: string | null; sw: boolean } {
    return { active: wl.config !== null, source: wl.source, template: wl.config?.template ?? null, brand: wl.config?.brand.name ?? null, sw: wl.pwaAllowed() };
  },
};

declare global {
  interface Window {
    __whack3d?: typeof debug;
  }
}

// ---------------------------------------------------------------------------
// 启动
// ---------------------------------------------------------------------------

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
  // AppFeel 2.0：PWA 安装引导 + Service Worker 新版本更新提示（仅 Web PWA 且在主菜单显示）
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

  ui = new AppUI(document.getElementById('ui') as HTMLElement, buildUIActions(), whackText, () => (wl.config ? `${wl.config.brand.name} · ${wl.config.brand.subtitle}` : null));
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

  // 资产加载：15 个 GLB（角色 → 道具 → 场景台），顺序加载避免移动端瞬时解码压力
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

  const assets: WhackAssets = {
    chars: CHAR_MODEL_IDS.map((id) => lookupAsset(loaded, id)),
    hole: lookupAsset(loaded, 'hole'),
    hammer: lookupAsset(loaded, 'hammer'),
    bomb: lookupAsset(loaded, 'bomb'),
    items: {
      freeze: lookupAsset(loaded, 'item-freeze'),
      double: lookupAsset(loaded, 'item-double'),
      hammer: lookupAsset(loaded, 'item-hammer'),
    },
    envs: ENV_MODEL_IDS.map((id) => lookupAsset(loaded, id)),
  };

  scene = new WhackScene(stage, assets);
  try {
    await scene.initBackdrop();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(`backdrop: ${msg}`);
  }
  resizeNow();
  scene.onQualityChanged();
  syncSettingsUi();

  // 全局监听
  window.addEventListener('error', (e) => {
    errors.push(`window.error: ${e.message}`);
  });
  window.addEventListener('unhandledrejection', (e) => {
    errors.push(`unhandledrejection: ${String(e.reason)}`);
  });
  window.addEventListener('resize', queueResize);
  window.addEventListener('orientationchange', queueResize);
  window.visualViewport?.addEventListener('resize', queueResize);
  // 前后台：原生壳 → App.appStateChange，Web → visibilitychange（统一走平台层）
  platform.onAppStateChange((active) => onVisibilityChange(active));
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  stageLayerEl.addEventListener('pointerdown', onStagePointerDown, { passive: false });
  window.addEventListener('keydown', onKeyDown);

  platform.fullscreen.subscribe((on) => {
    syncFullscreen(on);
    if (on) acquireWakeLock();
  });

  // 返回键：面板 → 暂停 / 恢复 → 结算回主菜单；主菜单放行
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

  // 首次手势解锁音频（捕获阶段，早于按钮 click）
  window.addEventListener('pointerdown', onFirstGesture, true);
  window.addEventListener('keydown', onFirstGesture, true);
  unlockBound = true;

  void configurePwa();

  // 就绪
  setBootProgress(1, t('boot.ready'));
  debug.ready = true;
  window.__whack3d = debug;
  appEl.dataset.ready = '1';
  appEl.dataset.version = VERSION;
  enterMenu();

  // PWA 快捷方式（manifest shortcuts）：?start=classic / ?start=daily
  const shortcut = new URLSearchParams(location.search).get('start');
  if (shortcut === 'classic' || shortcut === 'survival' || shortcut === 'daily') beginRun(shortcut);

  // 隐藏启动屏（原生壳内同时隐藏 Capacitor SplashScreen）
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

// 启动（失败则把错误写到启动屏，不静默失败）
boot().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  errors.push(`boot: ${msg}`);
  setBootProgress(1, translate(options?.lang ?? 'zh', 'error.boot', { msg }));
});

// 供调试/测试清理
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