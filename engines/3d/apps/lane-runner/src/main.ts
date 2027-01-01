// 车道疾跑（lane-runner）app 主入口：启动加载 → 主菜单吸引模式 → 倒计时 → 游戏循环（固定 60Hz 内核步进）→ 暂停 / 结算。
// 3D 只依赖 @games3d/render（不直接 import three）；玩法规则全部在 @games3d/kernel-lane-runner。
import { STUDIO_SELECTED_BGM_URL, setStudioSelectedBgmUrl } from './options.js';

import '@games3d/ui/tokens.css';
import './style.css';
import {
  AssetLoader3D,
  createStage3D,
  type LoadedAsset,
  type LoadedGlb,
  type Stage3D,
} from '@games3d/render';
import { WebPlatform, createAppFeel, createPlatform, type AppFeel } from '@games3d/platform';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import {
  MODE_PARAMS,
  TICK_MS,
  createInitialState,
  dispatchCommand,
  multiplier,
  tickState,
  totalScore,
  type LaneIndex,
  type LaneRunnerCommand,
  type LaneRunnerDifficulty,
  type LaneRunnerEvent,
  type LaneRunnerMode,
  type LaneRunnerState,
  type ThemeIndex,
} from '@games3d/kernel-lane-runner';
import { createAppAudio, type AppAudio } from './audio.js';
import { translate, formatScore, type Lang } from './i18n.js';
import { InputController, type ControlSource, type GameCommand } from './input.js';
import {
  BGM_URLS,
  MODEL_IDS,
  dailySeed,
  loadBest,
  loadDailyBest,
  loadOptions,
  localDailyKey,
  mergeWhitelabelOptions,
  modelUrl,
  randomSeed,
  saveOptions,
  saveRunResult,
  type GameOptions,
  type ModelId,
} from './options.js';
import { LaneScene, type LaneAssets } from './scene.js';
import { AppUI, type BestsView, type HudView, type Phase, type RunSummary } from './ui.js';

const VERSION = '1.1.0';
// 白标运行时（Studio 导出包 / 预览 iframe 注入配置；原生打开时为空配置）
const wl = createWhitelabelRuntime('lane-runner');
const selectedBgmUrl = wl.config?.assets?.bgm ? STUDIO_SELECTED_BGM_URL : undefined;
setStudioSelectedBgmUrl(selectedBgmUrl);
let destroyed = false;
// 验收 / 截图专用：?governor=0 关闭帧率自动降档，让无头环境也能持续按所选画质（如 ultra）出帧
const GOVERNOR_DISABLED = new URLSearchParams(location.search).get('governor') === '0';
const appEl = document.getElementById('app') as HTMLElement;
const canvasEl = document.getElementById('gl') as HTMLCanvasElement;
const stageLayerEl = document.getElementById('stage') as HTMLElement;
const bootEl = document.getElementById('boot') as HTMLElement | null;
const bootBarEl = document.getElementById('boot-bar');
const bootStatusEl = document.getElementById('boot-status');

// ---------------------------------------------------------------------------
// 运行期单例（boot 后填充）
// ---------------------------------------------------------------------------

let platform: WebPlatform;
let appFeel: AppFeel | null = null;
let storage: WebPlatform['storage'];
let audio: AppAudio;
let haptics: Haptics;
let stage: Stage3D;
let scene: LaneScene;
let ui: AppUI;
let input: InputController;

let phase: Phase = 'boot';
let options: GameOptions;
let reducedMotion = false;

let mode: LaneRunnerMode = 'endless';
let dailyKey = '';
let seed = 1;
let state: LaneRunnerState | null = null;
let runStartBest = 0;
let lastSummary: RunSummary | null = null;

let countdownMs = 0;
let countdownStage = -1;
let dyingMs = 0;
let accumulatorMs = 0;
let warned10s = false;
let recordToastShown = false;
let lastQualityKey = '';
let lastHudBest = 0;

// 吸引模式（主菜单背景 = 自动驾驶的真实对局）
let attractState: LaneRunnerState | null = null;
let attractMs = 0;
let attractAccumulatorMs = 0;
let attractCmdMs = 0;

// 自动托管（菜单吸引模式 / 探针验收）
let autoPilotEnabled = false;
let autoPilotTimerMs = 0;
let autoReplay = false;

const errors: string[] = [];
let rafId = 0;
let lastFrameTime = 0;
let fpsEstimate = 60;
let loopStarted = false;
let wakeLockHeld = false;
let resizeQueued = false;
let goHideTimer: ReturnType<typeof setTimeout> | null = null;
let viewW = 390;
let viewH = 844;
/** 触觉调用记录（n=次数 / 最后一次模式）；adapt:smoke 校验「可在设置关闭」 */
const hapticLog: number[][] = [];

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

function t(key: string, params?: Record<string, string | number>): string {
  const brand = wl.brandText(key);
  if (brand !== null) return brand;
  return translate(options?.lang ?? 'zh', key, params);
}

/** AppUI 文案钩子：品牌覆盖 */
function laneText(key: string, translated: string, _lang: string): string {
  const brand = wl.brandText(key);
  if (brand !== null) return brand;
  return translated;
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
  // 没有用户激活时跳过，避免无手势环境（无头浏览器）产生 intervention 日志
  if (activation && activation.hasBeenActive === false) return false;
  try {
    return navigator.vibrate([...pattern]);
  } catch {
    return false;
  }
}

function formatDailyDate(lang: Lang, key: string): string {
  const parts = key.split('-');
  const m = Number(parts[1] ?? 0);
  const d = Number(parts[2] ?? 0);
  if (lang === 'zh') return `${m}月${d}日`;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[Math.max(0, Math.min(11, m - 1))]} ${d}`;
}

function applyLang(lang: Lang): void {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  ui.setLang(lang);
}

function refreshBests(): void {
  dailyKey = localDailyKey();
  const bests: BestsView = {
    endless: loadBest(storage, 'endless'),
    timeRush: loadBest(storage, 'time-rush'),
    daily: loadDailyBest(storage, dailyKey),
  };
  ui.setBests(bests, formatDailyDate(options.lang, dailyKey), MODE_PARAMS['time-rush'].rushSeconds);
}

function syncAudioUi(): void {
  const d = audio.director;
  ui.setAudioState({ muted: d.muted, musicVolume: d.musicVolume, sfxVolume: d.sfxVolume });
}

function startBgmForTheme(theme: ThemeIndex): void {
  if (selectedBgmUrl) audio.director.playMusic('bgm-studio-selected', { url: selectedBgmUrl, loop: true, volume: 0.82 });
  else audio.director.playMusic(`bgm-lane-${theme}`, { url: BGM_URLS[theme], loop: true, volume: 0.82 });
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
// 自动托管：只读取内核状态并派发合法指令（不修改状态），菜单吸引模式与验收探针共用
// ---------------------------------------------------------------------------

function laneSafeUntil(st: LaneRunnerState, lane: LaneIndex, untilRel: number): boolean {
  for (const o of st.obstacles) {
    if (o.resolved || o.lane !== lane) continue;
    const rel = o.at - st.dist;
    if (rel < -1.2 || rel > Math.max(untilRel, 3) + 1.6) continue;
    if (o.kind === 'block') return false;
  }
  return true;
}

function autoPilotCommand(st: LaneRunnerState): LaneRunnerCommand | null {
  if (st.over) return null;
  const dist = st.dist;
  const look = 10.5 + st.speed * 0.12;
  const inLane = st.obstacles
    .filter((o) => !o.resolved && o.lane === st.lane && o.at + 0.8 >= dist && o.at - dist <= look)
    .sort((a, b) => a.at - b.at);
  if (st.surgeMs <= 0) {
    for (const ob of inLane) {
      const rel = ob.at - dist;
      if (ob.kind === 'hurdle') {
        if (rel < 5.4 + st.speed * 0.06 && rel > 0.5 && st.grounded && st.y <= 0.01) return { type: 'jump' };
        continue;
      }
      if (ob.kind === 'beam') {
        if (rel < 4.6 + st.speed * 0.05 && rel > 0.2 && !st.sliding) return { type: 'slide' };
        continue;
      }
      // block：选一条在它前后窗口内没有实心路障的相邻车道
      const dirs: LaneIndex[] = [];
      if (st.lane > 0) dirs.push((st.lane - 1) as LaneIndex);
      if (st.lane < 2) dirs.push((st.lane + 1) as LaneIndex);
      const scoreLane = (l: LaneIndex): number => {
        let bad = 0;
        for (const o of st.obstacles) {
          if (o.resolved || o.lane !== l) continue;
          const r = o.at - dist;
          if (r < -1.5 || r > Math.max(rel, 8) + 8) continue;
          if (o.kind === 'block') bad += 10;
          else bad += 1;
        }
        return bad;
      };
      dirs.sort((a, b) => scoreLane(a) - scoreLane(b));
      const target = dirs[0];
      if (target !== undefined && scoreLane(target) < 10 && rel < 9) {
        return { type: target < st.lane ? 'lane-left' : 'lane-right' };
      }
      if (rel < 4 && st.grounded) return { type: 'jump' };
    }
  }
  // 顺路吃道具 / 金币（目标车道安全时才换道）
  const power = st.powerItems
    .filter((p) => p.at > dist + 0.6 && p.at - dist < 26)
    .sort((a, b) => a.at - b.at)[0];
  if (power && power.lane !== st.lane) {
    const rel = power.at - dist;
    if (rel > 3 && rel < 22 && laneSafeUntil(st, power.lane, rel + 2)) {
      return { type: power.lane < st.lane ? 'lane-left' : 'lane-right' };
    }
  }
  const coin = st.coinItems
    .filter((c) => c.at > dist + 2.5 && c.at - dist < 15 && c.lane !== st.lane && c.y < 0.4)
    .sort((a, b) => a.at - b.at)[0];
  if (coin) {
    const rel = coin.at - dist;
    if (rel > 3 && rel < 13 && laneSafeUntil(st, coin.lane, rel + 1.5)) {
      // 金币所在车道若有矮栏/横梁就不过去（避免站位不好）
      const laneClear = !st.obstacles.some((o) => !o.resolved && o.lane === coin.lane && o.at > dist - 0.5 && o.at - dist < rel + 3);
      if (laneClear) return { type: coin.lane < st.lane ? 'lane-left' : 'lane-right' };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// 事件处理（内核事件 → 画面特效 / 音效 / HUD 提示 / 震动）
// ---------------------------------------------------------------------------

function handleEvents(events: readonly LaneRunnerEvent[], ctx: 'play' | 'attract'): void {
  for (const ev of events) {
    scene.onEvent(ev);
    if (ctx !== 'play') continue;
    const data = ev.data ?? {};
    switch (ev.type) {
      case 'jump':
        cue('game.jump');
        haptic('light');
        break;
      case 'land':
        cue('game.land');
        break;
      case 'slide':
        cue('game.slide');
        haptic('light');
        break;
      case 'lane':
        haptic('selection');
        break;
      case 'coin':
        cue('game.coin');
        break;
      case 'combo-milestone': {
        const combo = Number(data.combo ?? 0);
        const mult = Number(data.multiplier ?? 1);
        cue('game.combo');
        ui.toast(t('toast.combo', { n: combo, mult }), 'gold');
        haptic('light');
        break;
      }
      case 'near-miss': {
        const gained = Number(data.score ?? 15);
        cue('game.score');
        ui.toast(t('toast.nearMiss', { score: formatScore(gained) }), 'info');
        haptic('medium');
        break;
      }
      case 'smash': {
        const gained = Number(data.score ?? 60);
        cue('obj.metal-hit');
        ui.toast(t('toast.smash', { score: formatScore(gained) }), 'gold');
        haptic('heavy');
        break;
      }
      case 'shield-gain': {
        cue('game.powerup');
        const shieldNow = state?.shield ?? 1;
        ui.toast(shieldNow >= 2 ? t('toast.shieldMax') : t('toast.shieldGain'), 'info');
        ui.announce(t('announce.shield', { n: shieldNow }));
        haptic('success');
        break;
      }
      case 'shield-break':
        cue('game.shield');
        ui.toast(t('toast.shieldBreak'), 'warn');
        ui.flashHit();
        haptic('error');
        break;
      case 'magnet-start':
        cue('obj.magnet');
        ui.toast(t('toast.magnet'), 'info');
        ui.announce(t('announce.magnet'));
        haptic('success');
        break;
      case 'magnet-end':
        cue('game.powerdown');
        break;
      case 'surge-start':
        cue('game.dash');
        ui.toast(t('toast.surge'), 'gold');
        ui.announce(t('announce.surge'));
        haptic('heavy');
        break;
      case 'surge-end':
        cue('game.powerdown');
        break;
      case 'theme': {
        const themeIdx = (Number(data.theme ?? 0) % 3) as ThemeIndex;
        ui.toast(t(`toast.theme.${themeIdx}`), 'info');
        ui.announce(t('announce.theme', { name: t(`theme.${themeIdx}.name`) }));
        startBgmForTheme(themeIdx);
        break;
      }
      case 'time-warning':
        if (!warned10s) {
          warned10s = true;
          cue('sport.whistle');
          ui.toast(t('toast.timeWarning'), 'warn');
          haptic('warning');
        }
        break;
      case 'hit':
        cue('game.hit');
        ui.flashHit();
        haptic('error');
        break;
      default:
        break;
    }
  }
}

function dispatch(cmd: LaneRunnerCommand, source: ControlSource | 'auto'): void {
  if (phase !== 'playing' || !state || state.over) return;
  const res = dispatchCommand(state, cmd);
  state = res.state;
  handleEvents(res.events, 'play');
  if (source === 'key' || source === 'button') haptic('selection');
  updateHud();
}

function onCommand(cmd: GameCommand, source: ControlSource): void {
  if (phase !== 'playing') return;
  dispatch({ type: cmd }, source);
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------

let lastHudMark = -1;

function updateHud(): void {
  if (!state) return;
  const score = totalScore(state);
  lastHudBest = Math.max(runStartBest, score);
  const view: HudView = {
    mode: state.config.mode,
    score,
    best: lastHudBest,
    combo: state.combo,
    mult: multiplier(state),
    dist: state.dist,
    coins: state.coins,
    surge01: state.surge,
    surgeMs: state.surgeMs,
    shield: state.shield,
    magnetMs: state.magnetMs,
    timeMs: state.timeLeftMs >= 0 ? state.timeLeftMs : null,
    speed: state.speed,
  };
  ui.updateHud(view);
  const scoreInt = Math.round(score);
  if (scoreInt !== lastHudMark) {
    lastHudMark = scoreInt;
    appEl.dataset.score = String(scoreInt);
  }
}

// ---------------------------------------------------------------------------
// 运行流程
// ---------------------------------------------------------------------------

function pushCountdownStage(idx: number): void {
  if (idx === countdownStage) return;
  countdownStage = idx;
  if (idx === 0) {
    ui.showCountdown({ kind: 'ready', text: t('countdown.ready') });
    cue('ui.tap');
  } else if (idx >= 1 && idx <= 3) {
    const n = 4 - idx; // 3, 2, 1
    ui.showCountdown({ kind: 'num', text: String(n) });
    ui.announce(t('announce.countdown', { n }));
    cue('ui.countdown');
    haptic('light');
  } else if (idx === 4) {
    ui.showCountdown({ kind: 'go', text: t('countdown.go') });
    ui.announce(t('announce.go'));
    cue('ui.go');
    haptic('medium');
    if (goHideTimer !== null) clearTimeout(goHideTimer);
    goHideTimer = setTimeout(() => {
      goHideTimer = null;
      if (phase === 'playing') ui.showCountdown(null);
    }, 720);
  }
}

function beginRun(runMode: LaneRunnerMode, opts: { seed?: number; startTheme?: ThemeIndex; skipCountdown?: boolean; difficulty?: LaneRunnerDifficulty } = {}): void {
  const dailyKeyNow = localDailyKey();
  dailyKey = dailyKeyNow;
  mode = runMode;
  seed = opts.seed ?? (runMode === 'daily' ? dailySeed(dailyKeyNow) : randomSeed());
  const startTheme: ThemeIndex = runMode === 'daily' ? 0 : opts.startTheme ?? (options.startTheme === -1 ? (Math.floor(Math.random() * 3) as ThemeIndex) : options.startTheme);
  const runState = createInitialState(seed, {
    mode: runMode,
    difficulty: opts.difficulty ?? options.difficulty,
    startTheme,
    powerUps: options.powerUps,
    nearMiss: options.nearMiss,
    rushSeconds: runMode === 'time-rush' ? options.rushSeconds : undefined,
    assistShield: options.assistShield,
    dailyKey: runMode === 'daily' ? dailyKeyNow : '',
  });
  state = runState;
  const prev = runMode === 'daily' ? loadDailyBest(storage, dailyKeyNow) : loadBest(storage, runMode);
  runStartBest = prev?.score ?? 0;
  lastHudBest = runStartBest;
  warned10s = false;
  recordToastShown = false;
  dyingMs = 0;
  accumulatorMs = 0;
  autoPilotTimerMs = 0;
  countdownStage = -1;
  lastHudMark = -1;
  delete appEl.dataset.result;

  scene.setThemeLenOverride(null);
  scene.setMenuMode(false);
  scene.reset();
  scene.snapTheme(startTheme);
  updateViewReport();
  ui.closeSheet(false);
  ui.resetHudCache();
  updateHud();

  // 开机即尝试解锁 / 预解码音频：菜单点击、键盘重开、调试入口都应保证声音就绪（unlockAndPreload 幂等）
  void audio.unlockAndPreload();
  audio.director.unduck();
  startBgmForTheme(startTheme);
  acquireWakeLock();

  if (opts.skipCountdown) {
    enterPlaying();
    return;
  }
  phase = 'starting';
  appEl.dataset.phase = 'starting';
  countdownMs = 3200;
  ui.setPhase('starting');
  input.setEnabled(false);
  pushCountdownStage(0);
}

function enterPlaying(): void {
  phase = 'playing';
  appEl.dataset.phase = 'playing';
  appEl.dataset.playing = '1';
  delete appEl.dataset.result;
  ui.setPhase('playing');
  input.setEnabled(true);
  accumulatorMs = 0;
  pushCountdownStage(4);
}

function tickCountdown(dt: number): void {
  countdownMs -= dt * 1000;
  if (countdownMs > 2400) pushCountdownStage(0);
  else if (countdownMs > 1600) pushCountdownStage(1);
  else if (countdownMs > 800) pushCountdownStage(2);
  else if (countdownMs > 0) pushCountdownStage(3);
  else {
    enterPlaying();
    return;
  }
  if (state) scene.sync(state, dt, { reducedMotion });
}

function enterDying(): void {
  phase = 'dying';
  appEl.dataset.phase = 'dying';
  delete appEl.dataset.playing;
  dyingMs = 0;
  input.setEnabled(false);
  ui.setPhase('dying');
  releaseWakeLock();
  const timeUp = state?.endReason === 'time';
  if (timeUp) cue('sport.whistle');
  else cue('ui.lose');
}

function tickDying(dt: number): void {
  dyingMs += dt * 1000;
  if (state) scene.sync(state, dt, { reducedMotion });
  if (dyingMs >= 950) finishRun();
}

function finishRun(): void {
  if (!state) return;
  const st = state;
  const score = Math.round(totalScore(st));
  const stats = { score, dist: Math.floor(st.dist), coins: st.coins };
  const saved = saveRunResult(storage, st.config.mode, st.config.dailyKey || dailyKey, stats);
  const summary: RunSummary = {
    mode: st.config.mode,
    dailyKey: st.config.dailyKey || dailyKey,
    score,
    best: saved.newBest,
    previousBest: saved.previousBest,
    isNewRecord: saved.isNewRecord && score > 0,
    dist: stats.dist,
    coins: st.coins,
    bestCombo: st.bestCombo,
    nearMiss: st.nearMisses,
    dashes: st.dashes,
    dodges: st.dodges,
    timeUp: st.endReason === 'time',
  };
  lastSummary = summary;
  runStartBest = saved.newBest;
  refreshBests();
  phase = 'result';
  appEl.dataset.phase = 'result';
  appEl.dataset.result = '1';
  appEl.dataset.lastScore = String(score);
  delete appEl.dataset.playing;
  ui.setPhase('result');
  ui.showResult(summary);
  audio.director.duck(0.5);
  if (summary.isNewRecord) {
    cue('ui.win');
    ui.announce(t('announce.newRecord', { score: formatScore(score) }));
    haptic('success');
  } else if (summary.timeUp) {
    cue('game.score');
    ui.announce(t('announce.gameover', { score: formatScore(score) }));
  } else {
    ui.announce(t('announce.gameover', { score: formatScore(score) }));
  }
}

function tickPlaying(dt: number): void {
  if (!state) return;
  if (autoPilotEnabled) {
    autoPilotTimerMs += dt * 1000;
    if (autoPilotTimerMs >= 42) {
      autoPilotTimerMs = 0;
      const cmd = autoPilotCommand(state);
      if (cmd) {
        const res = dispatchCommand(state, cmd);
        state = res.state;
        handleEvents(res.events, 'play');
      }
    }
  }
  accumulatorMs += dt * 1000;
  let steps = 0;
  while (accumulatorMs >= TICK_MS && steps < 5 && state && !state.over) {
    const res = tickState(state, TICK_MS);
    state = res.state;
    handleEvents(res.events, 'play');
    accumulatorMs -= TICK_MS;
    steps += 1;
  }
  if (steps >= 5) accumulatorMs = 0;
  if (state.over) {
    enterDying();
    return;
  }

  const score = totalScore(state);
  // 10 秒倒计时警告（若内核未发 time-warning 事件也兜底）
  if (!warned10s && state.timeLeftMs >= 0 && state.timeLeftMs <= 10000) {
    warned10s = true;
    cue('sport.whistle');
    ui.toast(t('toast.timeWarning'), 'warn');
    haptic('warning');
  }
  // 实时刷新纪录提示
  if (!recordToastShown && runStartBest > 0 && score > runStartBest) {
    recordToastShown = true;
    ui.toast(t('toast.newRecord'), 'gold');
    cue('ui.win');
    haptic('success');
  }
  scene.sync(state, dt, { reducedMotion });
  updateHud();
}

function pause(): void {
  if (destroyed || phase !== 'playing' || !state) return;
  phase = 'paused';
  appEl.dataset.phase = 'paused';
  delete appEl.dataset.playing;
  input.setEnabled(false);
  ui.setPauseStats({ score: Math.round(totalScore(state)), dist: state.dist, coins: state.coins, best: runStartBest });
  ui.setPhase('paused');
  audio.director.duck(0.6);
  cue('ui.tap');
  ui.announce(t('announce.paused'));
  releaseWakeLock();
}

function resume(): void {
  if (phase !== 'paused') return;
  phase = 'playing';
  appEl.dataset.phase = 'playing';
  appEl.dataset.playing = '1';
  accumulatorMs = 0;
  autoPilotTimerMs = 0;
  ui.setPhase('playing');
  input.setEnabled(true);
  audio.director.unduck();
  cue('ui.tap');
  ui.announce(t('announce.resumed'));
  acquireWakeLock();
}

function togglePause(): void {
  if (ui.isSheetOpen()) {
    ui.closeSheet();
    return;
  }
  if (ui.sheetClosedRecently()) return;
  if (phase === 'playing') pause();
  else if (phase === 'paused') resume();
}

function restartRun(): void {
  if (phase === 'boot' || phase === 'menu') return;
  ui.closeSheet(false);
  cue('ui.confirm');
  // 每日挑战固定使用当天种子；其它模式每局重新随机（或由 options.startTheme 决定起始世界）
  beginRun(mode);
}

// ---------------------------------------------------------------------------
// 吸引模式（主菜单背景）
// ---------------------------------------------------------------------------

function startAttract(): void {
  attractState = createInitialState(20261227, {
    mode: 'endless',
    difficulty: 'relaxed',
    startTheme: 0,
    powerUps: true,
    nearMiss: true,
  });
  attractMs = 0;
  attractAccumulatorMs = 0;
  attractCmdMs = 0;
  scene.setThemeLenOverride(null);
  scene.reset();
  scene.snapTheme(0);
}

function tickAttract(dt: number): void {
  if (!attractState) startAttract();
  let st = attractState!;
  attractMs += dt * 1000;
  attractCmdMs += dt * 1000;
  if (attractCmdMs >= 42) {
    attractCmdMs = 0;
    const cmd = autoPilotCommand(st);
    if (cmd) {
      const res = dispatchCommand(st, cmd);
      st = res.state;
      attractState = st;
      handleEvents(res.events, 'attract');
    }
  }
  attractAccumulatorMs += dt * 1000;
  let steps = 0;
  while (attractAccumulatorMs >= TICK_MS && steps < 5 && !st.over) {
    const res = tickState(st, TICK_MS);
    st = res.state;
    attractState = st;
    handleEvents(res.events, 'attract');
    attractAccumulatorMs -= TICK_MS;
    steps += 1;
  }
  if (steps >= 5) attractAccumulatorMs = 0;
  if (st.over || attractMs > 46000) {
    startAttract();
    st = attractState!;
  }
  scene.sync(st, dt, { reducedMotion });
}

function enterMenu(): void {
  phase = 'menu';
  appEl.dataset.phase = 'menu';
  delete appEl.dataset.playing;
  delete appEl.dataset.result;
  state = null;
  autoPilotEnabled = autoReplay;
  autoPilotTimerMs = 0;
  releaseWakeLock();
  input.setEnabled(false);
  ui.closeSheet(false);
  ui.resetHudCache();
  surfaceOrHide();
  ui.setPhase('menu');
  refreshBests();
  scene.setMenuMode(true);
  updateViewReport();
  audio.director.unduck();
  if (selectedBgmUrl) audio.director.playMusic('bgm-studio-selected', { url: selectedBgmUrl, loop: true, volume: 0.85 });
  else audio.director.playMusic('bgm-menu', { url: BGM_URLS[0], loop: true, volume: 0.85 });
  startAttract();
}

function surfaceOrHide(): void {
  // 刷新菜单时保持当前进度/面板状态
  if (goHideTimer !== null) {
    clearTimeout(goHideTimer);
    goHideTimer = null;
  }
  ui.showCountdown(null);
}

// ---------------------------------------------------------------------------
// 主循环
// ---------------------------------------------------------------------------

function handleFrame(now: number): void {
  rafId = requestAnimationFrame(handleFrame);
  if (destroyed) return;
  const rawMs = lastFrameTime > 0 ? now - lastFrameTime : 1000 / 60;
  lastFrameTime = now;
  const frameMs = Math.max(0.1, Math.min(250, rawMs));
  const dt = Math.min(0.1, frameMs / 1000);
  fpsEstimate = fpsEstimate * 0.92 + (1000 / frameMs) * 0.08;

  input.poll();

  let shouldRender = true;
  switch (phase) {
    case 'menu':
      tickAttract(dt);
      break;
    case 'starting':
      tickCountdown(dt);
      break;
    case 'playing':
      tickPlaying(dt);
      break;
    case 'dying':
      tickDying(dt);
      break;
    case 'paused':
      shouldRender = false;
      break;
    case 'result':
      if (state) scene.sync(state, 0, { reducedMotion });
      break;
    default:
      shouldRender = false;
      break;
  }

  if (shouldRender) {
    stage.render(frameMs);
    if (!GOVERNOR_DISABLED) stage.reportFrameMs(frameMs);
    const qKey = stage.qualityPreset.key;
    if (qKey !== lastQualityKey) {
      const prev = lastQualityKey;
      lastQualityKey = qKey;
      scene.onQualityChanged();
      syncQualityDataset();
      updateViewReport();
      if (prev && prev !== qKey) ui.toast(`${t('settings.quality')}: ${stage.qualityPreset.label}`, 'info');
    }
  }
}

// ---------------------------------------------------------------------------
// 尺寸 / 全屏 / 可见性 / 手势解锁 / PWA
// ---------------------------------------------------------------------------

function resizeNow(): void {
  resizeQueued = false;
  viewW = Math.max(1, appEl.clientWidth || window.innerWidth);
  viewH = Math.max(1, appEl.clientHeight || window.innerHeight);
  stage.resize(viewW, viewH, readSafeArea());
  scene.setViewport(viewW, viewH, phase === 'menu');
  updateViewReport();
}

/** 从 CSS 变量读四向安全区（#app 里定义为 env(safe-area-inset-*)；探针 / 刘海模拟通过覆盖这几个变量注入） */
function readSafeArea(): { top: number; right: number; bottom: number; left: number } {
  const cs = getComputedStyle(appEl);
  const px = (name: string): number => {
    const v = parseFloat(cs.getPropertyValue(name));
    return Number.isFinite(v) && v > 0 ? v : 0;
  };
  return { top: px('--safe-top'), right: px('--safe-right'), bottom: px('--safe-bottom'), left: px('--safe-left') };
}

/** 同步取景探针结果到 dataset（adapt:smoke 另行独立复算 8 角投影，不信任这里的自报值） */
function updateViewReport(): void {
  if (!scene || !stage || !phase) return;
  try {
    const r = scene.frameReport();
    appEl.dataset.vframe = `${Math.round(r.safe.x)},${Math.round(r.safe.y)},${Math.round(r.safe.width)},${Math.round(r.safe.height)}`;
    appEl.dataset.vfit = r.ok ? 'ok' : 'fail';
  } catch {
    /* 场景未就绪时忽略 */
  }
}

function syncQualityDataset(): void {
  if (stage) appEl.dataset.quality = stage.qualityPreset.key;
}

/** 设置项统一变更路径（设置面板与调试 API 共用）：写选项 + 落盘 + 同步渲染 / 输入 / 触觉 / 语言 */
function applyOptionsPatch(patch: Partial<GameOptions>, withCue = false): void {
  const prev = options;
  options = { ...options, ...patch };
  saveOptions(storage, options);
  ui.setOptions(options);
  if (options.lang !== prev.lang) applyLang(options.lang);
  if (options.quality !== prev.quality) {
    stage.setQuality(options.quality);
    lastQualityKey = stage.qualityPreset.key;
    scene.onQualityChanged();
    syncQualityDataset();
    updateViewReport();
  }
  if (options.haptics !== prev.haptics) haptics.setEnabled(options.haptics);
  if (options.scheme !== prev.scheme) input.setScheme(options.scheme);
  if (withCue) cue('ui.toggle');
}

function queueResize(): void {
  if (destroyed || resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(resizeNow);
}

let unlockBound = false;
function onFirstGesture(): void {
  if (!audio) return;
  void audio.unlockAndPreload().then((ok) => {
    if (ok && unlockBound) {
      unlockBound = false;
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
      if (phase === 'menu') refreshAudioAfterUnlock();
    }
  });
}

function refreshAudioAfterUnlock(): void {
  // 解锁后 AudioDirector 会自动补播之前请求的 BGM
  syncAudioUi();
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

function buildUIActions(): ConstructorParameters<typeof AppUI>[0]['actions'] {
  return {
    onStartMode: (m) => {
      void audio.unlockAndPreload();
      ui.closeSheet(false);
      cue('ui.confirm');
      haptic('light');
      beginRun(m);
    },
    onResume: () => {
      resume();
    },
    onRestart: () => {
      if (phase === 'result' || phase === 'paused') restartRun();
    },
    onExitToMenu: () => {
      cue('ui.cancel');
      enterMenu();
    },
    onOptionsChanged: (patch) => {
      applyOptionsPatch(patch, true);
    },
    onToggleMute: () => {
      void audio.unlockAndPreload();
      audio.director.toggleMuted();
      syncAudioUi();
      if (!audio.director.muted) cue('ui.confirm');
    },
    onSetMusicVolume: (v) => {
      void audio.unlockAndPreload();
      audio.director.setMusicVolume(v);
      ui.setAudioState({ muted: audio.director.muted, musicVolume: audio.director.musicVolume, sfxVolume: audio.director.sfxVolume });
    },
    onSetSfxVolume: (v) => {
      void audio.unlockAndPreload();
      audio.director.setSfxVolume(v);
      ui.setAudioState({ muted: audio.director.muted, musicVolume: audio.director.musicVolume, sfxVolume: audio.director.sfxVolume });
      cue('game.coin');
    },
    onToggleFullscreen: () => {
      void audio.unlockAndPreload();
      if (!platform.fullscreen.isSupported) {
        ui.toast(t('toast.fullscreenUnsupported'), 'warn');
        cue('ui.error');
        return;
      }
      void platform.toggleFullscreen(appEl).then((ok) => {
        ui.setFullscreen(platform.fullscreen.isFullscreen);
        if (ok && platform.fullscreen.isFullscreen) acquireWakeLock();
        cue(ok ? 'ui.confirm' : 'ui.error');
      });
    },
    onLangToggle: () => {
      const next: Lang = options.lang === 'zh' ? 'en' : 'zh';
      options = { ...options, lang: next };
      saveOptions(storage, options);
      applyLang(next);
      ui.setOptions(options);
      cue('ui.tap');
    },
    onHudPause: () => {
      pause();
    },
  };
}

// ---------------------------------------------------------------------------
// 调试 / 验收钩子 window.__laneRunner
// ---------------------------------------------------------------------------

interface DebugStartOptions {
  skipCountdown?: boolean;
  seed?: number;
  startTheme?: ThemeIndex;
  difficulty?: LaneRunnerDifficulty;
}

const debug = {
  version: VERSION,
  ready: false,
  errors,
  start(modeName: LaneRunnerMode = 'endless', opts: DebugStartOptions = {}): void {
    beginRun(modeName, opts);
    if (opts.skipCountdown && phase === 'starting') enterPlaying();
  },
  cmd(type: GameCommand): void {
    if (phase === 'playing') dispatch({ type }, 'auto');
  },
  pause,
  resume,
  restart: restartRun,
  toMenu: enterMenu,
  skipCountdown(): void {
    if (phase === 'starting') enterPlaying();
  },
  setAutoInput(enabled: boolean): void {
    autoReplay = enabled;
    autoPilotEnabled = enabled;
  },
  openSheet(kind: 'settings' | 'howto'): void {
    ui.openSheet(kind);
  },
  closeSheet(): void {
    ui.closeSheet();
  },
  togglePause,
  forceFinish(): void {
    if (phase === 'playing' && state) {
      state = { ...state, over: true, endReason: state.endReason || 'hit' };
      enterDying();
    }
  },
  getState(): Record<string, unknown> {
    const st = state ?? attractState;
    const inRun = phase === 'playing' || phase === 'paused' || phase === 'dying' || phase === 'result' || phase === 'starting';
    return {
      phase,
      mode: inRun && state ? state.config.mode : null,
      score: inRun && state ? Math.round(totalScore(state)) : 0,
      best: lastHudBest,
      dist: inRun && state ? Math.floor(state.dist) : 0,
      lane: st?.lane ?? 1,
      y: st?.y ?? 0,
      grounded: st?.grounded ?? true,
      sliding: st?.sliding ?? false,
      combo: inRun && state ? state.combo : 0,
      mult: inRun && state ? multiplier(state) : 1,
      speed: st?.speed ?? 0,
      theme: st?.theme ?? 0,
      coins: inRun && state ? state.coins : 0,
      shield: inRun && state ? state.shield : 0,
      surge: inRun && state ? state.surge : 0,
      surgeMs: inRun && state ? state.surgeMs : 0,
      magnetMs: inRun && state ? state.magnetMs : 0,
      timeLeftMs: inRun && state ? state.timeLeftMs : -1,
      over: inRun && state ? state.over : false,
      endReason: inRun && state ? state.endReason : '',
      scoreAttr: appEl.dataset.score ?? null,
      phaseAttr: appEl.dataset.phase ?? null,
      resultAttr: appEl.dataset.result ?? null,
      readyAttr: appEl.dataset.ready ?? null,
      quality: stage?.qualityPreset.key ?? null,
      qualitySetting: options?.quality ?? null,
      fps: Math.round(fpsEstimate),
      isNewRecord: lastSummary?.isNewRecord ?? false,
      summary: lastSummary,
      sheet: ui?.isSheetOpen() ?? false,
      sheetClosedRecently: ui?.sheetClosedRecently() ?? false,
      lastAnnouncement: ui?.lastAnnouncement ?? null,
      audio: audio
        ? {
            unlocked: audio.director.unlocked,
            muted: audio.director.muted,
            music: audio.director.currentMusic,
            decoded: audio.driver.decodedCount,
            stats: { ...audio.driver.stats },
          }
        : null,
      fullscreen: platform?.fullscreen.isFullscreen ?? false,
      standalone: platform?.isStandalone ?? false,
      capabilities: platform?.capabilities ?? null,
      modelCount: MODEL_IDS.length,
    };
  },
  stageStats(): unknown {
    return stage?.getStats() ?? null;
  },
  slots(): unknown {
    const st = state ?? attractState;
    return st && scene ? scene.slotReport(st.dist) : null;
  },
  /** 取景探针：玩法包围盒 8 角投影 + 安全矩形（adapt:smoke 独立复核，不读 data-vfit） */
  frame(): unknown {
    return scene && stage ? scene.frameReport() : null;
  },
  /** 切换画质档（与设置面板走同一路径：写选项 + 切渲染档位） */
  setQuality(q: 'auto' | 'ultra' | 'high' | 'smooth'): void {
    applyOptionsPatch({ quality: q });
  },
  /** renderer.info.memory + 丢失状态（dispose / contextlost 探针用） */
  renderInfo(): { geometries: number; textures: number; programs: number; contextLost: boolean; disposed: boolean } | null {
    if (!stage) return null;
    const mem = stage.renderer.info.memory;
    return {
      geometries: mem.geometries,
      textures: mem.textures,
      programs: stage.renderer.info.programs?.length ?? 0,
      contextLost: stage.isContextLost,
      disposed: stage.isDisposed,
    };
  },
  /** 触觉调用记录（受限震屏 / 设置开关探针用） */
  hapticLog(): { count: number; last: number[] | null } {
    return { count: hapticLog.length, last: hapticLog.length ? hapticLog[hapticLog.length - 1]! : null };
  },
  /** 场景内带几何体的对象清单（dispose 探针定位「一次性懒分配」来源用） */
  sceneGeo(): Array<{ name: string; type: string; uuid: string }> {
    if (!stage) return [];
    const list: Array<{ name: string; type: string; uuid: string }> = [];
    stage.scene.traverse((o) => {
      const mesh = o as unknown as { geometry?: { type?: string; uuid?: string } };
      if (mesh.geometry?.uuid) list.push({ name: o.name || o.type, type: mesh.geometry.type ?? '', uuid: mesh.geometry.uuid });
    });
    return list;
  },
  /** draw call 归因：当前可见的几何对象数（主通道）与投影体数（阴影通道），截图指标 / 性能调优用 */
  renderBreakdown(): { meshes: number; instanced: number; points: number; sprites: number; casters: number; shadowEnabled: boolean; shadowAutoUpdate: boolean; postfx: boolean } | null {
    if (!stage) return null;
    let meshes = 0; let instanced = 0; let points = 0; let sprites = 0; let casters = 0;
    stage.scene.traverseVisible((o) => {
      const any = o as unknown as { isMesh?: boolean; isInstancedMesh?: boolean; isPoints?: boolean; isSprite?: boolean; castShadow?: boolean };
      if (any.isInstancedMesh) instanced += 1; else if (any.isMesh) meshes += 1;
      if (any.isPoints) points += 1;
      if (any.isSprite) sprites += 1;
      if (any.castShadow && (any.isMesh || any.isInstancedMesh)) casters += 1;
    });
    const r = stage.renderer;
    return { meshes, instanced, points, sprites, casters, shadowEnabled: r.shadowMap.enabled, shadowAutoUpdate: r.shadowMap.autoUpdate, postfx: !!stage.getStats().postfxState?.active };
  },
  /** 调试切换震动开关（与设置面板同一路径） */
  setHaptics(enabled: boolean): void {
    applyOptionsPatch({ haptics: enabled });
  },
  /** 当前是否处于 prefers-reduced-motion */
  isReducedMotion(): boolean {
    return reducedMotion;
  },
  whitelabel(): { active: boolean; source: string; template: string | null; brand: string | null; sw: boolean } {
    return { active: wl.config !== null, source: wl.source, template: wl.config?.template ?? null, brand: wl.config?.brand.name ?? null, sw: wl.pwaAllowed() };
  },
};

(window as unknown as { __laneRunner: typeof debug }).__laneRunner = debug;

// ---------------------------------------------------------------------------
// 启动
// ---------------------------------------------------------------------------

function lookupAsset(map: Map<string, LoadedAsset>, id: ModelId): LoadedGlb {
  const asset = map.get(id);
  if (!asset || !('scene' in asset)) throw new Error(`missing GLB asset: ${id}`);
  return asset;
}

async function boot(): Promise<void> {
  setBootProgress(0.03, '');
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

  ui = new AppUI({ app: appEl, stage: stageLayerEl, actions: buildUIActions(), textHook: laneText });
  ui.setOptions(options);
  applyLang(options.lang);

  audio = createAppAudio(storage, selectedBgmUrl);
  syncAudioUi();

  haptics = new Haptics({ enabled: options.haptics, vibrate: guardedVibrate });

  ui.setBests({ endless: null, timeRush: null, daily: null }, formatDailyDate(options.lang, localDailyKey()), MODE_PARAMS['time-rush'].rushSeconds);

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
      preserveDrawingBuffer: location.search.includes('capture=1'),
      onContextLost: () => {
        if (phase === 'playing') pause();
        ui.toast('图形上下文丢失，已暂停', 'warn');
      },
      onContextRestored: () => {
        ui.toast('图形已恢复', 'info');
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

  input = new InputController(stageLayerEl, {
    onCommand,
    onPause: togglePause,
    onRestart: () => {
      if (phase === 'playing' || phase === 'paused' || phase === 'result' || phase === 'dying') restartRun();
    },
  });
  input.setScheme(options.scheme);
  input.setEnabled(false);

  setBootProgress(0.08, t('boot.loading'));

  // 资产加载（10 个 GLB，顺序加载避免移动端瞬时解码压力）
  const loader = new AssetLoader3D({ renderer: stage.renderer });
  let loaded: Map<string, LoadedAsset>;
  try {
    const tasks = MODEL_IDS.map((id) => ({ id, url: modelUrl(id), type: 'glb' as const }));
    loaded = await loader.preload(tasks, (p) => {
      setBootProgress(0.08 + p.ratio * 0.86, `${t('boot.assets')} ${p.loaded}/${p.total}`);
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, t('error.boot', { msg }));
    errors.push(`assets: ${msg}`);
    return;
  } finally {
    loader.dispose();
  }

  const assets: LaneAssets = {
    char: lookupAsset(loaded, 'char-runner'),
    block: lookupAsset(loaded, 'obstacle-block'),
    hurdle: lookupAsset(loaded, 'obstacle-hurdle'),
    beam: lookupAsset(loaded, 'obstacle-beam'),
    coin: lookupAsset(loaded, 'pickup-coin'),
    shield: lookupAsset(loaded, 'pickup-shield'),
    magnet: lookupAsset(loaded, 'pickup-magnet'),
    env: [lookupAsset(loaded, 'env-city'), lookupAsset(loaded, 'env-canyon'), lookupAsset(loaded, 'env-snow')],
  };

  scene = new LaneScene(stage, assets);
  resizeNow();
  scene.onQualityChanged(); // 初始档位同步：smooth 不开主角实时投影 / 粒子上限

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
  // 原生 App 观感：屏蔽长按 / 右键菜单与 iOS 双指缩放手势
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  platform.fullscreen.subscribe((on) => {
    ui.setFullscreen(on);
    if (on) appEl.dataset.fullscreen = '1';
    else delete appEl.dataset.fullscreen;
    if (on) acquireWakeLock();
  });

  // 返回键：面板 → 暂停 → 结算 → 主菜单；主菜单放行
  platform.interceptBack(() => {
    if (ui.isSheetOpen()) {
      ui.closeSheet();
      return false;
    }
    if (phase === 'paused') {
      resume();
      return false;
    }
    if (phase === 'playing' || phase === 'starting') {
      if (phase === 'playing') pause();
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

  // PWA：manifest 字段自检 + Service Worker 注册（开发帧服 / 探针可关闭）
  void configurePwa();

  // 就绪
  setBootProgress(1, t('boot.ready'));
  debug.ready = true;
  appEl.dataset.ready = '1';
  appEl.dataset.version = VERSION;
  enterMenu();
  // PWA 快捷方式（manifest shortcuts）：?start=endless / ?start=daily / ?start=time-rush 直接开局
  const shortcutMode = new URLSearchParams(location.search).get('start');
  if (shortcutMode === 'endless' || shortcutMode === 'daily' || shortcutMode === 'time-rush') {
    beginRun(shortcutMode);
  }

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

// 启动（失败则把错误写到启动屏，不静默失败）
boot().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  errors.push(`boot: ${msg}`);
  setBootProgress(1, `启动失败：${msg}`);
});

// 供调试/测试清理
export function shutdown(): void {
  if (destroyed) return;
  destroyed = true;
  cancelAnimationFrame(rafId);
  if (goHideTimer !== null) clearTimeout(goHideTimer);
  input?.dispose();
  ui?.dispose();
  scene?.dispose();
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