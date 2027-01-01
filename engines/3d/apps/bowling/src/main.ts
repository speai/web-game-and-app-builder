// 保龄球道（bowling · Strike Lane 3D）app 主入口：启动加载 → 主菜单（实时 3D 自动演示 + 三球馆主题切换）→ 3-2-1 倒计时
// → 对局（拖拽瞄准 / 下拉蓄力 / 旋转三键 / 真实 10 瓶物理）→ 结算。
// 3D 只依赖 @games3d/render（场景层）与 three 基础加载器；玩法全部在 @games3d/kernel-bowling。

import './style.css';
import { STUDIO_SELECTED_BGM_URL, setStudioSelectedBgmUrl } from './options.js';
import { AssetLoader3D, createStage3D, type LoadedAsset, type LoadedGlb, type Stage3D } from '@games3d/render';
import { WebPlatform, createAppFeel, createPlatform, type AppFeel } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  BOWLING_GUIDE_POINTS,
  BOWLING_MAX_SPIN,
  BOWLING_MAX_YAW,
  BOWLING_STAR_THRESHOLDS,
  clearAim,
  createBowlingState,
  drainBowlingEvents,
  finishBowling,
  localDateKey,
  nextStarGap,
  previewGuide,
  setAim,
  startBowling,
  stepBowling,
  suggestThrow,
  throwBall,
  type BowlingEvent,
  type BowlingMode,
  type BowlingState,
  type ThrowSolution,
} from '@games3d/kernel-bowling';
import { createAppAudio, type AppAudio } from './audio.js';
import { translate } from './i18n.js';
import {
  ENV_MODEL_IDS,
  MODEL_IDS,
  bestFor,
  bgmForLane,
  laneIndexFromTheme,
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
  type ThemeId,
} from './options.js';
import { BowlingScene, type BowlingAssets } from './scene.js';
import { AppUI, type ResultInfo, type SheetKind, type SpinChoice, type UIActions } from './ui.js';

const VERSION = '1.1.0';
// Studio 白标运行时：window.__GAME_CONFIG__（导出包）> URL #c=（预览）> 原生默认
const wl = createWhitelabelRuntime('bowling');
const selectedBgmUrl = wl.config?.assets?.bgm ? STUDIO_SELECTED_BGM_URL : undefined;
setStudioSelectedBgmUrl(selectedBgmUrl);
let destroyed = false;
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
type AutoMode = 'smart' | null;

const COUNTDOWN_BEAT_MS = 650;
const ATTRACT_SEED = 20261229;
const AIM_BASE_POWER = 0.56;
const THEME_LIST: readonly ThemeId[] = ['neon', 'wood', 'space'];

// ---------------------------------------------------------------------------
// 运行期单例（boot 后填充）
// ---------------------------------------------------------------------------

let platform: WebPlatform;
let appFeel: AppFeel | null = null;
let storage: WebPlatform['storage'];
let audio: AppAudio;
let haptics: Haptics;
let stage: Stage3D;
let scene: BowlingScene;
let ui: AppUI;

let phase: AppPhase = 'boot';
let options: GameOptions;
let reducedMotion = false;

let mode: BowlingMode = 'classic';
let runDateKey = '';
let theme: ThemeId = 'neon';
let gameState: BowlingState | null = null;
const emptyState: BowlingState = createBowlingState(1);
let lastResult: ResultInfo | null = null;
let sheetReturn: 'none' | 'pause' = 'none';

let countdownMs = 0;
let countdownBeat = 3;
let pendingSeed: number | undefined;
let goHideAt = 0;
let starsAwarded = 0;
let lastCombo = 0;
let lastQualityKey = '';

// 主菜单背景：自动演示（自动求解 → 引导线 / 瞄准箭头 → 出手 → 倒瓶粒子）
let attractState: BowlingState | null = null;
let attractAimMs = 320;
let attractSol: ThrowSolution | null = null;
let attractAiming = false;

// 自动托管（验收探针 / 挂机演示用）
let autoMode: AutoMode = null;
let autoCooldown = 0;
let autoShots = 0;

// 触摸 / 鼠标拖拽瞄准
interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  baseYaw: number;
  basePower: number;
  yaw: number;
  power: number;
  moved: boolean;
}
let drag: DragState | null = null;
// 键盘 / 无拖拽调试瞄准
let aimYaw = 0;
let aimPower = AIM_BASE_POWER;
let aimSpin: SpinChoice = 0;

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

/** 菜单 / 倒计时等 UI 文案钩子：品牌覆盖 + 玩法参数联动文案（限时时长）。 */
function bowlingText(key: string, raw: string, lang: Lang): string {
  const brand = wl.brandText(key);
  if (brand !== null) return brand;
  if (!options) return raw;
  const sec = options.timedSeconds;
  if (key === 'menu.timed' || key === 'mode.timed') return lang === 'zh' ? `限时 ${sec} 秒` : `Timed ${sec}s`;
  if (key === 'menu.timedDesc') return raw.replace(/60\s*秒/, `${sec} 秒`).replace(/60s\b/, `${sec}s`);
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
  // 优先走平台层（原生壳 → Capacitor Haptics；Web → navigator.vibrate 带用户手势守卫）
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

function spinValue(): number {
  return aimSpin * BOWLING_MAX_SPIN;
}

function standingCount(st: BowlingState): number {
  let n = 0;
  for (const p of st.pins) if (!p.down) n += 1;
  return n;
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
  if ((options.guide !== prev.guide || options.hook !== prev.hook || options.speed !== prev.speed) && phase === 'playing' && gameState) {
    refreshGuidance(true);
  }
  syncSettingsUi();
  if (withCue) cue('ui.toggle');
}

function refreshMenu(): void {
  if (!ui) return;
  ui.renderMenu(loadBests(storage), localDateKey(new Date()), theme);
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
  if (p !== 'playing') drag = null;
}

function syncDatasets(): void {
  if (!gameState) return;
  const st = gameState;
  const set = (key: string, val: string): void => {
    if (appEl.dataset[key] !== val) appEl.dataset[key] = val;
  };
  set('score', String(st.score));
  set('combo', String(st.strikeRun));
  set('frame', String(Math.min(10, st.frame)));
  set('ball', String(st.ballInFrame));
  set('time', String(Math.ceil(Math.max(0, st.timeLeftMs) / 1000)));
  set('pins', String(standingCount(st)));
  set('theme', theme);
  set('mode', st.mode);
}

// ---------------------------------------------------------------------------
// 音乐
// ---------------------------------------------------------------------------

function startMusic(themeId: ThemeId): void {
  try {
    const bgm = bgmForLane(laneIndexFromTheme(themeId));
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
  drag = null;
  releaseWakeLock();
  ui.showCountdown(null);
  ui.clearPopups();
  scene.setGuide(null);
  scene.reset();
  scene.setTheme(theme);
  setPhase('menu');
  scene.setMenuMode(true);
  scene.setViewport(viewW, viewH, true);
  attractState = null;
  attractSol = null;
  attractAiming = false;
  attractAimMs = 320;
  appEl.dataset.theme = theme;
  for (const k of ['score', 'combo', 'frame', 'ball', 'time', 'pins', 'result', 'mode', 'date']) delete appEl.dataset[k];
  refreshMenu();
  try {
    audio.director.unduck();
    audio.director.stopMusic();
    startMusic(theme);
  } catch {
    /* ignore */
  }
}

function beginRun(m: BowlingMode, opts: { skipCountdown?: boolean; dateKey?: string; seed?: number } = {}): void {
  void audio.unlockAndPreload();
  mode = m;
  runDateKey = opts.dateKey ?? localDateKey(new Date());
  pendingSeed = opts.seed;
  sheetReturn = 'none';
  drag = null;
  ui.showSheet(null);
  ui.showCountdown(null);
  ui.clearPopups();
  scene.setGuide(null);
  scene.setTheme(theme);
  gameState = null;
  autoMode = null;
  autoCooldown = 0;
  autoShots = 0;
  lastResult = null;
  starsAwarded = 0;
  lastCombo = 0;
  goHideAt = 0;
  aimYaw = 0;
  aimPower = AIM_BASE_POWER;
  aimSpin = 0;
  scene.reset();
  scene.setMenuMode(false);
  appEl.dataset.mode = mode;
  appEl.dataset.date = runDateKey;
  appEl.dataset.theme = theme;

  if (opts.skipCountdown) {
    startBowlingNow();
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

function startBowlingNow(): void {
  // 内核不读时钟：classic / timed 的真实随机种子在 app 层用 Date.now() 生成后注入；daily 固定由 dateKey 推导（不传 seed）
  const seed = pendingSeed ?? (mode === 'daily' ? undefined : ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0) || 1);
  pendingSeed = undefined;
  const base = createBowlingState(seed ?? 1);
  gameState = startBowling(base, {
    mode,
    dateKey: runDateKey,
    ...(seed !== undefined ? { seed } : {}),
    rules: {
      timedSeconds: options.timedSeconds,
      hook: options.hook,
      speed: options.speed,
      guide: options.guide,
    },
  });
  drainBowlingEvents(gameState); // 丢弃 'start' 事件
  starsAwarded = 0;
  lastCombo = 0;
  aimYaw = 0;
  aimPower = AIM_BASE_POWER;
  aimSpin = 0;
  scene.setGuide(null);
  setPhase('playing');
  appEl.dataset.mode = mode;
  appEl.dataset.theme = theme;
  ui.showCountdown(0, mode);
  goHideAt = performance.now() + 560;
  cue('ui.go');
  haptic('medium');
  acquireWakeLock();
  startMusic(theme);
  refreshGuidance(true);
  ui.updateHud(gameState, theme, aimSpin);
  syncDatasets();
}

function pause(): void {
  if (destroyed || phase !== 'playing') return;
  drag = null;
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

function finishRun(reason: 'time' | 'done' | 'quit'): void {
  if (!gameState) return;
  if (phase === 'result') return;
  const st = gameState;
  const finalStars = starsFor(st);
  const rec = recordResult(storage, st.mode, st.score, finalStars, st.strikes, st.dateKey || runDateKey);
  const pins = st.rolls.reduce((a, b) => a + b, 0);
  const accuracy = st.ballsThrown > 0 ? Math.min(1, pins / (st.ballsThrown * 10)) : 0;
  lastResult = {
    mode: st.mode,
    reason,
    score: st.score,
    stars: finalStars,
    isNewBest: rec.isNewBest,
    best: rec.best.score,
    strikes: st.strikes,
    spares: st.spares,
    bestCombo: st.bestStrikeRun,
    balls: st.ballsThrown,
    pins,
    accuracy,
    nextStar: nextStarGap(st.mode, st.score),
  };
  autoMode = null;
  drag = null;
  goHideAt = 0;
  scene.setGuide(null);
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
  cue(reason === 'quit' ? 'ui.cancel' : 'ui.win');
  if (reason !== 'quit') cue('sport.crowd-cheer');
  haptic(reason === 'quit' ? 'light' : 'success');
  ui.renderResult(lastResult);
  ui.showSheet('result');
  ui.announce(t('a11y.result', { score: st.score, strikes: st.strikes, combo: st.bestStrikeRun }));
  refreshMenu();
}

function starsFor(st: BowlingState): number {
  const th = BOWLING_STAR_THRESHOLDS[st.mode];
  if (st.score >= th[2]) return 3;
  if (st.score >= th[1]) return 2;
  if (st.score >= th[0]) return 1;
  return 0;
}

// ---------------------------------------------------------------------------
// 瞄准 / 出手 / 自动托管
// ---------------------------------------------------------------------------

function refreshGuidance(show = true): void {
  if (!gameState || gameState.phase !== 'playing' || gameState.ball.phase !== 'ready') {
    scene.setGuide(null);
    return;
  }
  setAim(gameState, aimYaw, aimPower, spinValue());
  if (show) scene.setGuide(previewGuide(gameState, aimYaw, aimPower, spinValue(), BOWLING_GUIDE_POINTS));
}

function fireThrow(yaw: number, power: number, spin = spinValue()): boolean {
  if (!gameState || phase !== 'playing' || gameState.phase !== 'playing') return false;
  const ok = throwBall(gameState, yaw, power, spin);
  if (ok) {
    const cy = clamp(yaw, -BOWLING_MAX_YAW, BOWLING_MAX_YAW);
    const cp = clamp(power, 0, 1);
    aimYaw = cy;
    aimPower = cp;
    gameState.aimYaw = cy;
    gameState.aimPower = cp;
    gameState.aimSpin = clamp(spin, -BOWLING_MAX_SPIN, BOWLING_MAX_SPIN);
    scene.setGuide(null);
  }
  if (ok) processEvents();
  return ok;
}

function tickAuto(frameMs: number): void {
  if (!autoMode || !gameState || phase !== 'playing') return;
  if (gameState.phase !== 'playing' || gameState.ball.phase !== 'ready') return;
  autoCooldown -= frameMs;
  if (autoCooldown > 0) return;
  const sol = suggestThrow(gameState);
  if (sol) {
    autoShots += 1;
    aimSpin = sol.spin > 0 ? 1 : sol.spin < 0 ? -1 : 0;
    aimYaw = clamp(sol.yaw, -BOWLING_MAX_YAW, BOWLING_MAX_YAW);
    aimPower = clamp(sol.power, 0, 1);
    fireThrow(sol.yaw, sol.power, sol.spin);
    autoCooldown = 120;
  } else {
    autoCooldown = 120;
  }
}

// ---------------------------------------------------------------------------
// 事件 → 音效 / 触感 / 飘字 / 提示
// ---------------------------------------------------------------------------

function popupAtWorld(x: number, y: number, z: number, text: string, variant: 'normal' | 'gold' | 'bomb' | 'buff' | 'miss'): void {
  const p = scene.projectWorld(x, y, z);
  if (!p.visible) return;
  ui.popup({ text, x: clamp(p.x, 24, viewW - 24), y: clamp(p.y, 110, viewH - 64), variant, reduced: reducedMotion });
}

function checkStars(): void {
  if (!gameState) return;
  const s = starsFor(gameState);
  if (s > starsAwarded) {
    starsAwarded = s;
    const key = s === 1 ? 'toast.star1' : s === 2 ? 'toast.star2' : 'toast.star3';
    ui.toast(t(key));
    cue('ui.unlock');
    haptic('success');
    ui.announce(t(key));
  }
}

function handleEvent(ev: BowlingEvent): void {
  scene.onEvent(ev);
  switch (ev.type) {
    case 'throw':
      cue('game.jump');
      haptic('light');
      break;
    case 'hit': {
      cue('game.hit');
      break;
    }
    case 'roll': {
      if (ev.strike) {
        popupAtWorld(0, 0.55, -18.3, t('popup.strike'), 'gold');
        cue('sport.strike');
        haptic('success');
      } else if (ev.spare) {
        popupAtWorld(ev.x / 1000, 0.45, Math.min(-17.8, ev.z / 1000), t('popup.spare'), 'buff');
        cue('sport.spare');
        haptic('medium');
      } else if (ev.gutter) {
        popupAtWorld(ev.x / 1000, 0.2, clamp(ev.z / 1000, -19.2, -10), t('popup.gutter'), 'miss');
        cue('game.hurt');
        haptic('light');
      } else {
        if (ev.pins > 0) {
          popupAtWorld(ev.x / 1000, 0.45, Math.min(-17.5, ev.z / 1000), t('popup.pins', { n: ev.pins }), 'normal');
          cue('sport.ball-rim');
          haptic('medium');
        } else {
          popupAtWorld(ev.x / 1000, 0.25, clamp(ev.z / 1000, -19.2, -10), t('popup.gutter'), 'miss');
          cue('game.hurt');
          haptic('light');
        }
      }
      if (gameState && gameState.mode === 'timed' && ev.combo >= 3 && ev.combo > lastCombo) {
        const m = ev.multiplier;
        if (m > 1) {
          cue('game.combo');
          const msg = t('popup.comboUp', { m });
          ui.toast(msg);
          ui.announce(msg);
        }
      }
      lastCombo = ev.combo;
      checkStars();
      // 新一球就绪：瞄准归位并重算剩余瓶位引导线
      if (gameState && gameState.phase === 'playing' && gameState.ball.phase === 'ready' && phase === 'playing') {
        aimYaw = 0;
        aimPower = AIM_BASE_POWER;
        refreshGuidance(true);
      }
      break;
    }
    default:
      break;
  }
}

function processEvents(): void {
  if (!gameState) return;
  const evs = drainBowlingEvents(gameState);
  for (const ev of evs) handleEvent(ev);
}

// ---------------------------------------------------------------------------
// 主菜单自动演示（3D 背景）
// ---------------------------------------------------------------------------

function tickAttract(frameMs: number, dt: number): void {
  if (!attractState || attractState.phase !== 'playing' || attractState.mode !== 'classic') {
    attractState = startBowling(createBowlingState(ATTRACT_SEED), { mode: 'classic', seed: ATTRACT_SEED });
    drainBowlingEvents(attractState);
    attractAimMs = 360;
    attractSol = null;
    attractAiming = false;
    scene.setGuide(null);
    scene.reset();
    scene.setTheme(theme);
  }
  const st = attractState;
  stepBowling(st, frameMs);
  if (st.ball.phase === 'ready' && st.phase === 'playing') {
    if (!attractSol && attractAimMs <= 0) {
      attractSol = suggestThrow(st) ?? { yaw: 0.016, power: 0.6, spin: 600, pins: 0 };
      attractAiming = true;
      setAim(st, attractSol.yaw, attractSol.power, attractSol.spin);
      scene.setGuide(previewGuide(st, attractSol.yaw, attractSol.power, attractSol.spin, BOWLING_GUIDE_POINTS));
      attractAimMs = 520;
    } else if (attractSol && attractAimMs <= 0) {
      throwBall(st, attractSol.yaw, attractSol.power, attractSol.spin);
      attractAiming = false;
      attractSol = null;
      scene.setGuide(null);
      attractAimMs = 260;
    }
    attractAimMs -= frameMs;
  } else {
    attractSol = null;
    attractAiming = false;
  }
  const evs = drainBowlingEvents(st);
  for (const ev of evs) {
    if (ev.type === 'hit' || ev.type === 'roll' || ev.type === 'throw') scene.onEvent(ev);
  }
  if (st.phase === 'ended') {
    attractState = null;
    scene.setGuide(null);
    scene.sync(emptyState, dt, { reducedMotion });
    return;
  }
  scene.sync(st, dt, { reducedMotion, aiming: attractAiming && st.ball.phase === 'ready', power: st.aimPower });
}

// ---------------------------------------------------------------------------
// 输入：拖拽瞄准 / 键盘
// ---------------------------------------------------------------------------

function applyDragAim(d: DragState, dx: number, dy: number): void {
  const yawSpan = Math.max(120, Math.min(viewW, 620) * 0.36);
  const powerSpan = Math.max(150, viewH * 0.26);
  const yaw = clamp(d.baseYaw + (dx / yawSpan) * BOWLING_MAX_YAW, -BOWLING_MAX_YAW, BOWLING_MAX_YAW);
  const power = clamp(d.basePower + (dy / powerSpan) * 0.9, 0, 1);
  d.yaw = yaw;
  d.power = power;
  aimYaw = yaw;
  aimPower = power;
  refreshGuidance(true);
}

function onStagePointerDown(ev: PointerEvent): void {
  if (phase !== 'playing' || !gameState || gameState.phase !== 'playing') return;
  if (ev.pointerType === 'mouse' && ev.button !== 0) return;
  if (ui.sheetKind) return;
  if (gameState.ball.phase !== 'ready') return;
  ev.preventDefault();
  void audio.unlockAndPreload();
  drag = {
    pointerId: ev.pointerId,
    startX: ev.clientX,
    startY: ev.clientY,
    baseYaw: aimYaw,
    basePower: aimPower,
    yaw: aimYaw,
    power: aimPower,
    moved: false,
  };
  try {
    stageLayerEl.setPointerCapture?.(ev.pointerId);
  } catch {
    /* ignore */
  }
  ui.setAimHint(false);
  refreshGuidance(true);
}

function onStagePointerMove(ev: PointerEvent): void {
  if (!drag || phase !== 'playing' || !gameState) return;
  if (ev.pointerId !== drag.pointerId) return;
  const dx = ev.clientX - drag.startX;
  const dy = ev.clientY - drag.startY;
  if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
  if (drag.moved) applyDragAim(drag, dx, dy);
}

function onStagePointerUp(ev: PointerEvent): void {
  if (!drag || ev.pointerId !== drag.pointerId) return;
  const d = drag;
  drag = null;
  try {
    stageLayerEl.releasePointerCapture?.(ev.pointerId);
  } catch {
    /* ignore */
  }
  if (phase !== 'playing' || !gameState) return;
  if (!d.moved) {
    // 轻点不算出手：保持当前瞄准
    refreshGuidance(true);
    return;
  }
  fireThrow(d.yaw, d.power);
}

function onStagePointerCancel(ev: PointerEvent): void {
  if (!drag || ev.pointerId !== drag.pointerId) return;
  drag = null;
  refreshGuidance(true);
}

function setSpinChoice(spin: SpinChoice, withCue = true): void {
  aimSpin = spin;
  if (withCue) cue('ui.toggle');
  if (gameState && phase === 'playing') {
    refreshGuidance(true);
    ui.setSpinDock(spin);
  }
}

function onKeyDown(ev: KeyboardEvent): void {
  if (ev.repeat && !/^Arrow/.test(ev.key)) return;
  if (ui.sheetKind) return;
  if (ev.key === 'Escape' || ev.key === 'p' || ev.key === 'P') {
    if (phase === 'playing' || phase === 'paused') {
      ev.preventDefault();
      togglePause();
    }
    return;
  }
  if (phase !== 'playing' || !gameState || gameState.phase !== 'playing') return;
  const ready = gameState.ball.phase === 'ready';
  const key = ev.key.toLowerCase();
  if (key === 'a' || key === 'q') {
    ev.preventDefault();
    if (ready) setSpinChoice(-1);
    return;
  }
  if (key === 's' || key === 'w') {
    ev.preventDefault();
    if (ready) setSpinChoice(0);
    return;
  }
  if (key === 'd' || key === 'e') {
    ev.preventDefault();
    if (ready) setSpinChoice(1);
    return;
  }
  if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight' || ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
    ev.preventDefault();
    if (!ready) return;
    if (ev.key === 'ArrowLeft') aimYaw = clamp(aimYaw - 0.006, -BOWLING_MAX_YAW, BOWLING_MAX_YAW);
    else if (ev.key === 'ArrowRight') aimYaw = clamp(aimYaw + 0.006, -BOWLING_MAX_YAW, BOWLING_MAX_YAW);
    else if (ev.key === 'ArrowUp') aimPower = clamp(aimPower + 0.04, 0, 1);
    else aimPower = clamp(aimPower - 0.04, 0, 1);
    refreshGuidance(true);
    return;
  }
  if ((ev.key === ' ' || ev.key === 'Enter') && !ev.repeat) {
    ev.preventDefault();
    if (!ready) return;
    void audio.unlockAndPreload();
    fireThrow(aimYaw, aimPower);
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
      if (phase === 'menu') startMusic(theme);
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

function chooseTheme(next: ThemeId): void {
  if (!THEME_LIST.includes(next) || next === theme) return;
  theme = next;
  scene.setTheme(theme);
  appEl.dataset.theme = theme;
  refreshMenu();
  cue('ui.toggle');
  if (phase === 'menu') startMusic(theme);
}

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
    setSpin(spin: SpinChoice) {
      if (phase !== 'playing') return;
      setSpinChoice(spin);
      haptic('light');
    },
    setTheme(next: ThemeId) {
      if (phase !== 'menu') return;
      chooseTheme(next);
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
    if (countdownMs <= 0) startBowlingNow();
    else scene.sync(emptyState, dt, { reducedMotion, aiming: false });
  } else if (phase === 'playing') {
    if (gameState) {
      const prevReady = gameState.ball.phase;
      stepBowling(gameState, frameMs);
      processEvents();
      if (gameState.phase === 'ended') {
        const reason: 'time' | 'done' | 'quit' = gameState.endReason === 'time' ? 'time' : gameState.endReason === 'quit' ? 'quit' : 'done';
        finishRun(reason);
      } else {
        // 球回到就绪：重置瞄准并刷新引导线
        if (prevReady !== 'ready' && gameState.ball.phase === 'ready') {
          aimYaw = 0;
          aimPower = AIM_BASE_POWER;
          refreshGuidance(true);
        }
      }
    }
    if (phase === 'playing' && gameState) {
      tickAuto(frameMs);
      if (gameState.phase === 'ended') {
        const reason: 'time' | 'done' | 'quit' = gameState.endReason === 'time' ? 'time' : gameState.endReason === 'quit' ? 'quit' : 'done';
        finishRun(reason);
      }
    }
    if (phase === 'playing' && gameState) {
      if (goHideAt && now >= goHideAt) {
        goHideAt = 0;
        ui.showCountdown(null);
      }
      const ready = gameState.ball.phase === 'ready' && gameState.phase === 'playing';
      ui.setAimHint(ready && gameState.ballsThrown === 0 && !drag);
      scene.sync(gameState, dt, { reducedMotion, aiming: ready, power: aimPower });
      ui.updateHud(gameState, theme, aimSpin);
      syncDatasets();
    }
  } else if (phase === 'paused') {
    if (gameState) {
      scene.sync(gameState, 0, { reducedMotion, aiming: false, power: aimPower });
      ui.updateHud(gameState, theme, aimSpin);
    }
  } else if (phase === 'result') {
    if (gameState) scene.sync(gameState, dt, { reducedMotion, aiming: gameState.ball.phase === 'ready' && gameState.phase === 'playing', power: aimPower });
    ui.setAimHint(false);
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
// 调试 / 验收 API（window.__bowling）
// ---------------------------------------------------------------------------

const debug = {
  version: VERSION,
  ready: false,
  errors,
  start(m: BowlingMode, opts: { skipCountdown?: boolean; dateKey?: string; seed?: number } = {}): boolean {
    beginRun(m, { skipCountdown: opts.skipCountdown, dateKey: opts.dateKey, seed: opts.seed });
    return true;
  },
  getState(): BowlingState | null {
    return gameState ? (JSON.parse(JSON.stringify(gameState)) as BowlingState) : null;
  },
  /** 求解并立即出手一球（返回本次求解结果；不在可出手状态返回 null） */
  suggestAndThrow(): { yaw: number; power: number; spin: number; pins: number; fired: boolean } | null {
    if (phase !== 'playing' || !gameState || gameState.phase !== 'playing' || gameState.ball.phase !== 'ready') return null;
    const sol = suggestThrow(gameState);
    if (!sol) return null;
    aimSpin = sol.spin > 0 ? 1 : sol.spin < 0 ? -1 : 0;
    aimYaw = clamp(sol.yaw, -BOWLING_MAX_YAW, BOWLING_MAX_YAW);
    aimPower = clamp(sol.power, 0, 1);
    const fired = fireThrow(sol.yaw, sol.power, sol.spin);
    return { ...sol, fired };
  },
  /** 显示指定瞄准的引导线（不改变计时） */
  aimTo(yaw: number, power: number, spin?: number): number {
    if (!gameState || phase !== 'playing' || gameState.phase !== 'playing' || gameState.ball.phase !== 'ready') return 0;
    aimYaw = clamp(yaw, -BOWLING_MAX_YAW, BOWLING_MAX_YAW);
    aimPower = clamp(power, 0, 1);
    if (spin !== undefined) aimSpin = spin > 0 ? 1 : spin < 0 ? -1 : 0;
    refreshGuidance(true);
    scene.sync(gameState, 0, { reducedMotion, aiming: true, power: aimPower });
    return scene.guideCount();
  },
  /** 用当前瞄准出手（aimTo / 键盘设定的 yaw + power + spin） */
  release(): boolean {
    if (phase !== 'playing' || !gameState) return false;
    return fireThrow(aimYaw, aimPower);
  },
  shotInfo(): {
    phase: string;
    x: number;
    z: number;
    vx: number;
    vz: number;
    spin: number;
    inGutter: boolean;
    rollMs: number;
    screenX: number;
    screenY: number;
    visible: boolean;
    guideDots: number;
    pinsStanding: number;
  } | null {
    if (!gameState) return null;
    const b = gameState.ball;
    const p = scene.projectBall();
    return {
      phase: b.phase,
      x: b.x,
      z: b.z,
      vx: b.vx,
      vz: b.vz,
      spin: b.spin,
      inGutter: b.inGutter,
      rollMs: b.rollMs,
      screenX: p.x,
      screenY: p.y,
      visible: p.visible,
      guideDots: scene.guideCount(),
      pinsStanding: standingCount(gameState),
    };
  },
  guideCount(): number {
    return scene.guideCount();
  },
  autoInput(m: AutoMode): AutoMode {
    autoMode = m;
    autoCooldown = 0;
    autoShots = 0;
    return autoMode;
  },
  autoStats(): { mode: AutoMode; shots: number } {
    return { mode: autoMode, shots: autoShots };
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
  forceFinish(reason: 'time' | 'done' | 'quit' = 'done'): ResultInfo | null {
    if (gameState && (phase === 'playing' || phase === 'paused')) {
      if (ui.sheetKind) ui.showSheet(null);
      finishBowling(gameState, reason);
      processEvents();
      finishRun(reason);
    }
    return lastResult;
  },
  skipCountdown(): void {
    if (phase === 'countdown') startBowlingNow();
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
  renderInfo(): { quality: string; stats: ReturnType<Stage3D['getStats']>; scene: ReturnType<BowlingScene['info']>; frame: ReturnType<BowlingScene['frameReport']> } {
    return { quality: stage.qualityPreset.key, stats: stage.getStats(), scene: scene.info(), frame: scene.frameReport() };
  },
  hapticLog(): number[][] {
    return hapticLog.map((p) => [...p]);
  },
  sceneGeo(): ReturnType<BowlingScene['info']> {
    return scene.info();
  },
  projectBall(): { x: number; y: number; visible: boolean } {
    return scene.projectBall();
  },
  projectHeadPin(): { x: number; y: number; visible: boolean } {
    return scene.projectHeadPin();
  },
  projectFoul(): { x: number; y: number; visible: boolean } {
    return scene.projectFoul();
  },
  projectPin(i: number): { x: number; y: number; visible: boolean } {
    return scene.projectPin(i);
  },
  setTheme(next: ThemeId): ThemeId {
    chooseTheme(next);
    return theme;
  },
  theme(): ThemeId {
    return theme;
  },
  setSpin(choice: SpinChoice): number {
    setSpinChoice(choice, false);
    return aimSpin;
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
  bestFor(m: BowlingMode): number {
    return bestFor(loadBests(storage), m, localDateKey(new Date())).score;
  },
  audioState(): ReturnType<AppAudio['director']['describe']> {
    return audio.director.describe();
  },
  lastResult(): ResultInfo | null {
    return lastResult;
  },
  attract(): { phase: string; frame: number; score: number; theme: ThemeId; elapsedMs: number } | null {
    return attractState ? { phase: attractState.phase, frame: attractState.frame, score: attractState.score, theme, elapsedMs: attractState.elapsedMs } : null;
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
  mode(): BowlingMode {
    return mode;
  },
  whitelabel(): { active: boolean; source: string; template: string | null; brand: string | null; sw: boolean } {
    return { active: wl.config !== null, source: wl.source, template: wl.config?.template ?? null, brand: wl.config?.brand.name ?? null, sw: wl.pwaAllowed() };
  },
};

declare global {
  interface Window {
    __bowling?: typeof debug;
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

  ui = new AppUI(document.getElementById('ui') as HTMLElement, buildUIActions(), bowlingText, () => (wl.config ? `${wl.config.brand.name} · ${wl.config.brand.subtitle}` : null));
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

  // 资产加载：8 个 GLB（球 → 球瓶 → 引导点 → 瞄准箭头 → 球道 → 三套球馆环境），顺序加载避免移动端瞬时解码压力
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

  const assets: BowlingAssets = {
    ball: lookupAsset(loaded, 'ball'),
    pin: lookupAsset(loaded, 'pin'),
    guideDot: lookupAsset(loaded, 'guide-dot'),
    aimArrow: lookupAsset(loaded, 'aim-arrow'),
    lane: lookupAsset(loaded, 'lane'),
    envs: ENV_MODEL_IDS.map((id) => lookupAsset(loaded, id)),
  };

  scene = new BowlingScene(stage, assets);
  await scene.initBackdrop();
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
  stageLayerEl.addEventListener('pointermove', onStagePointerMove, { passive: false });
  stageLayerEl.addEventListener('pointerup', onStagePointerUp, { passive: false });
  stageLayerEl.addEventListener('pointercancel', onStagePointerCancel);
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
  window.__bowling = debug;
  appEl.dataset.ready = '1';
  appEl.dataset.version = VERSION;
  enterMenu();

  // PWA 快捷方式（manifest shortcuts）：?start=classic / ?start=timed / ?start=daily
  const shortcut = new URLSearchParams(location.search).get('start');
  if (shortcut === 'classic' || shortcut === 'timed' || shortcut === 'daily') beginRun(shortcut);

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
  audio?.driver.dispose?.();
}