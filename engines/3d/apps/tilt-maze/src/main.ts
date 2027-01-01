// 倾斜迷宫（tilt-maze）app 主入口：启动加载 → 主菜单（实时 3D 棋盘背景）→ 倒计时 → 60Hz 固定步长对局 → 过关 / 暂停 / 结算。
// 3D 只依赖 @games3d/render（不直接 import three）；玩法规则全部在 @games3d/kernel-tilt-maze。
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
import { starsForCollected, timeBonusScore } from '@games3d/level';
import {
  CAMPAIGN_LEVEL_COUNT,
  CAMPAIGN_LEVEL_META,
  TILT_ACCEL,
  TILT_TICK_MS,
  advanceTiltMaze,
  collectedCount,
  createTiltMaze,
  elapsedMs,
  flipperBridgeRemainMs,
  isFlipperHole,
  makeTiltCommand,
  potentialStars,
  retryTiltMaze,
  stepTiltMaze,
  type ParsedLevel,
  type TiltMazeEvent,
  type TiltMazeMode,
  type TiltMazeState,
} from '@games3d/kernel-tilt-maze';
import { createAppAudio, type AppAudio } from './audio.js';
import { formatDate, formatScore, formatTime, translate } from './i18n.js';
import { InputController } from './input.js';
import {
  MODEL_IDS,
  bgmForTheme,
  highestUnlocked,
  isLevelUnlocked,
  loadCampaign,
  loadDaily,
  loadOptions,
  loadTimeAttack,
  localDailyKey,
  mergeWhitelabelOptions,
  modelUrl,
  saveCampaignResult,
  saveDailyResult,
  saveOptions,
  saveTimeAttackResult,
  totalCampaignStars,
  type CampaignRecord,
  type GameOptions,
  type Lang,
  type ModelId,
} from './options.js';
import { TiltScene, type TiltAssets } from './scene.js';
import {
  AppUI,
  type ClearView,
  type HudView,
  type LevelCell,
  type MenuView,
  type Phase,
  type ResultView,
} from './ui.js';

const VERSION = '1.1.0';
// 白标运行时（Studio 导出包 / 预览 iframe 注入配置；原生打开时为空配置）
const wl = createWhitelabelRuntime('tilt-maze');
const selectedBgmUrl = wl.config?.assets?.bgm ? STUDIO_SELECTED_BGM_URL : undefined;
setStudioSelectedBgmUrl(selectedBgmUrl);
let destroyed = false;
// 验收 / 截图专用：?governor=0 关闭帧率自动降档，让无头环境也能持续按所选画质（如 ultra）出帧
const GOVERNOR_DISABLED = new URLSearchParams(location.search).get('governor') === '0';
const appEl = document.getElementById('app') as HTMLElement;
const canvasEl = document.getElementById('gl') as HTMLCanvasElement;
const stageLayerEl = document.getElementById('stage') as HTMLElement;
const padEl = document.getElementById('tiltpad') as HTMLElement | null;
const indicatorEl = document.getElementById('tiltind') as HTMLElement | null;
const bootEl = document.getElementById('boot') as HTMLElement | null;
const bootBarEl = document.getElementById('boot-bar');
const bootStatusEl = document.getElementById('boot-status');

const LEVEL_IDS: readonly string[] = CAMPAIGN_LEVEL_META.map((m) => m.id);

// ---------------------------------------------------------------------------
// 运行期单例（boot 后填充）
// ---------------------------------------------------------------------------

let platform: WebPlatform;
let appFeel: AppFeel | null = null;
let storage: WebPlatform['storage'];
let audio: AppAudio;
let haptics: Haptics;
let stage: Stage3D;
let scene: TiltScene;
let ui: AppUI;
let input: InputController;

let phase: Phase = 'boot';
let options: GameOptions;
let reducedMotion = false;

/** 0.11.0：phase 变更统一写 data-phase（供 AppFeel 判定只在主菜单展示提示，探针可读） */
function setPhase(p: Phase): void {
  phase = p;
  appEl.dataset.phase = p;
}

let mode: TiltMazeMode = 'campaign';
let dailyKey = '';
let state: TiltMazeState | null = null;
let levelStartScore = 0;
let runStartBest = 0;
let hudBest = 0;
let runStars = 0;
let runFalls = 0;
let lastResult: ResultView | null = null;

let countdownMs = 0;
let countdownStage = -1;
let accumulatorMs = 0;
let warned10s = false;
let recordToastShown = false;
let lastQualityKey = '';
let lastScoreAttr = '';
let clearMs = 0;

// 主菜单背景：静态展示当前最高解锁关，轻摇镜头（scene 的 menuMode）并让星星 / 翻板 / 挡板自然动起来
let attractState: TiltMazeState | null = null;

// 自动托管（验收探针用）：按 PD 控制把弹珠滚向最近的星星 / 终点
type AutoSteerMode = 'star' | 'goal' | 'win';
let autoSteer: AutoSteerMode | null = null;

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

/** AppUI 文案钩子：品牌覆盖 + 玩法参数联动文案 */
function tiltText(key: string, translated: string, _lang: string): string {
  const brand = wl.brandText(key);
  if (brand !== null) return brand;
  if (key === 'mode.time.desc') {
    const base = options?.timeAttackSec ?? 45;
    const bonus = options?.timeBonusSec ?? 6;
    const zh = options?.lang !== 'en';
    return zh
      ? `${base} 秒起步 · 过关 +${bonus} 秒 · 落坑扣时`
      : `${base}s to start · +${bonus}s per level · pits cost time`;
  }
  return translated;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function levelNameOf(lv: ParsedLevel): string {
  const zh = options?.lang !== 'en';
  const name = zh ? lv.nameZh : lv.nameEn;
  return name || lv.id || (zh ? '迷宫' : 'Maze');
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
  if (activation && activation.hasBeenActive === false) return false;
  try {
    return navigator.vibrate([...pattern]);
  } catch {
    return false;
  }
}

function applyLang(lang: Lang): void {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  ui.setLang(lang);
  refreshBests();
  updateHud();
  if (state && (phase === 'paused' || phase === 'clear' || phase === 'result')) {
    // 重新渲染当前屏文案
    if (phase === 'result' && lastResult) ui.showResult(lastResult);
  }
}

function bestScoreForLevel(index: number): number {
  const rec = loadCampaign(storage);
  const meta = CAMPAIGN_LEVEL_META[index];
  if (!meta) return 0;
  return rec.levels[meta.id]?.bestScore ?? 0;
}

function refreshLevels(rec?: CampaignRecord): void {
  const record = rec ?? loadCampaign(storage);
  const cells: LevelCell[] = CAMPAIGN_LEVEL_META.map((m, i) => {
    const r = record.levels[m.id];
    return {
      index: i,
      name: options.lang === 'zh' ? m.nameZh : m.nameEn,
      theme: m.theme,
      unlocked: isLevelUnlocked(record, i, LEVEL_IDS),
      stars: r?.stars ?? 0,
      bestScore: r?.bestScore ?? 0,
    };
  });
  ui.setLevels(cells);
}

function refreshBests(): void {
  dailyKey = localDailyKey();
  const rec = loadCampaign(storage);
  const hi = highestUnlocked(rec, LEVEL_IDS);
  const meta = CAMPAIGN_LEVEL_META[hi] ?? CAMPAIGN_LEVEL_META[0]!;
  const daily = loadDaily(storage);
  const time = loadTimeAttack(storage);
  const view: MenuView = {
    campaignLevel: hi,
    campaignLevelName: options.lang === 'zh' ? meta.nameZh : meta.nameEn,
    campaignStars: totalCampaignStars(rec),
    totalStars: CAMPAIGN_LEVEL_COUNT * 3,
    totalLevels: CAMPAIGN_LEVEL_COUNT,
    dailyDate: formatDate(options.lang, dailyKey),
    dailyScore: daily && daily.dateKey === dailyKey ? daily.score : 0,
    timeBest: time.bestScore,
    timeLevels: time.bestLevels,
  };
  ui.setMenu(view);
  refreshLevels(rec);
}

function syncAudioUi(): void {
  const d = audio.director;
  ui.setAudioState({ muted: d.muted, musicVolume: d.musicVolume, sfxVolume: d.sfxVolume });
}

function startBgmForTheme(theme: number): void {
  const bgm = bgmForTheme(theme);
  audio.director.playMusic(bgm.id, { url: bgm.url, loop: true, volume: 0.82 });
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

function updatePadVisibility(): void {
  if (!padEl) return;
  const scheme = options?.scheme ?? 'both';
  padEl.dataset.show = scheme === 'pad' && phase === 'playing' ? '1' : '0';
}

// ---------------------------------------------------------------------------
// 自动托管（只读内核状态，输出合法倾斜向量；验收探针用）
// ---------------------------------------------------------------------------

function blockedCell(lv: ParsedLevel, col: number, row: number, ms: number): boolean {
  const c = Math.round(col);
  const r = Math.round(row);
  if (r < 0 || r >= lv.height || c < 0 || c >= lv.width) return true;
  const ch = lv.tiles[r]?.[c] ?? '#';
  if (ch === '#') return true;
  if (ch === 'O') return true;
  if (ch === 'F') return isFlipperHole(lv, ms);
  return false;
}

function autoSteerVector(st: TiltMazeState): { x: number; z: number } {
  const lv = st.level;
  const ms = elapsedMs(st);
  let tx = lv.goal.col;
  let tz = lv.goal.row;
  let best = Infinity;
  if (autoSteer !== 'goal') {
    for (let i = 0; i < lv.stars.length; i += 1) {
      if ((st.collected & (1 << i)) !== 0) continue;
      const s = lv.stars[i]!;
      const d = Math.hypot(s.col - st.ball.x, s.row - st.ball.z);
      if (d < best) {
        best = d;
        tx = s.col;
        tz = s.row;
      }
    }
  }
  const dx = tx - st.ball.x;
  const dz = tz - st.ball.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.04) return { x: 0, z: 0 };
  const ux = dx / dist;
  const uz = dz / dist;
  // 视线避障：直行方向被墙 / 坑 / 翻洞挡住时，按 ±角度偏转找一条可通行方向
  let ax = ux;
  let az = uz;
  let found = false;
  for (const ang of [0, 0.65, -0.65, 1.3, -1.3, 2.0, -2.0]) {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const vx = ux * c - uz * s;
    const vz = ux * s + uz * c;
    if (
      !blockedCell(lv, st.ball.x + vx * 0.75, st.ball.z + vz * 0.75, ms) &&
      !blockedCell(lv, st.ball.x + vx * 1.35, st.ball.z + vz * 1.35, ms)
    ) {
      ax = vx;
      az = vz;
      found = true;
      break;
    }
  }
  if (!found) {
    ax = ux;
    az = uz;
  }
  const speedDes = Math.min(5.6, dist * 2.4 + 0.7);
  const wantVx = ax * speedDes;
  const wantVz = az * speedDes;
  let tiltX = ((wantVx - st.ball.vx) * 2.6) / TILT_ACCEL;
  let tiltZ = ((wantVz - st.ball.vz) * 2.6) / TILT_ACCEL;
  tiltX = clamp(tiltX, -1, 1);
  tiltZ = clamp(tiltZ, -1, 1);
  const len = Math.hypot(tiltX, tiltZ);
  if (len > 1) {
    tiltX /= len;
    tiltZ /= len;
  }
  return { x: tiltX, z: tiltZ };
}

// ---------------------------------------------------------------------------
// 事件 → 音效 / 触觉 / 粒子 / 播报
// ---------------------------------------------------------------------------

let lastBounceCue = 0;
let lastHitCue = 0;
let lastFlipCue = 0;

function handleEvents(events: readonly TiltMazeEvent[]): void {
  if (!scene) return;
  const now = performance.now();
  for (const ev of events) {
    scene.onEvent(ev);
    switch (ev.type) {
      case 'star': {
        cue('game.score');
        haptic('light');
        if (state) {
          ui.announce(t('announce.star', { n: collectedCount(state), total: state.level.stars.length }));
        }
        break;
      }
      case 'bounce': {
        if ((ev.value ?? 0) > 1.05 && now - lastBounceCue > 110) {
          lastBounceCue = now;
          cue('game.bounce');
          if ((ev.value ?? 0) > 2.2) haptic('light');
        }
        break;
      }
      case 'mover-hit': {
        if (now - lastHitCue > 120) {
          lastHitCue = now;
          cue('game.hit');
          haptic('medium');
          ui.flashHit();
        }
        break;
      }
      case 'fall': {
        cue('game.splash');
        haptic('heavy');
        ui.flashHit();
        break;
      }
      case 'goal': {
        cue('game.combo');
        break;
      }
      case 'flipper-toggle': {
        if (now - lastFlipCue > 180) {
          lastFlipCue = now;
          cue('game.jump');
        }
        break;
      }
      case 'time-up': {
        cue('sport.whistle');
        haptic('warning');
        break;
      }
      case 'level-clear':
      default:
        break;
    }
  }
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------

function updateHud(): void {
  if (!ui || !state) return;
  const st = state;
  const lv = st.level;
  hudBest = Math.max(hudBest, st.score);
  const view: HudView = {
    mode: st.mode,
    levelIndex: st.levelIndex,
    totalLevels: CAMPAIGN_LEVEL_COUNT,
    levelName: levelNameOf(lv),
    dateText: formatDate(options.lang, dailyKey || localDailyKey()),
    score: st.score,
    best: hudBest,
    starsGot: collectedCount(st),
    starsTotal: lv.stars.length,
    potentialStars: potentialStars(st),
    timeLeftMs: st.mode === 'time-attack' ? Math.max(0, st.timeLeftMs) : null,
    falls: st.falls,
    flipperRemainMs: lv.flippers.length > 0 ? flipperBridgeRemainMs(lv, elapsedMs(st)) : null,
  };
  ui.updateHud(view);
  const scoreAttr = String(Math.round(st.score));
  if (scoreAttr !== lastScoreAttr) {
    lastScoreAttr = scoreAttr;
    appEl.dataset.score = scoreAttr;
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
    const n = 4 - idx;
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

function syncSceneLevel(st: TiltMazeState, snapTheme: boolean): void {
  if (!scene) return;
  if (snapTheme) scene.snapTheme(st.level.theme);
  else scene.setTheme(st.level.theme);
  scene.setMenuMode(false);
  scene.reset();
  scene.setLevel(st.level);
  ui.resetHudCache();
  updateHud();
  updateViewReport();
  startBgmForTheme(st.level.theme);
}

function enterStarting(durationMs = 3200): void {
  setPhase('starting');
  countdownMs = durationMs;
  countdownStage = -1;
  ui.setPhase('starting');
  input.setEnabled(false);
  updatePadVisibility();
  pushCountdownStage(0);
}

interface BeginOptions {
  levelIndex?: number;
  skipCountdown?: boolean;
  dateKey?: string;
}

function beginRun(runMode: TiltMazeMode, opts: BeginOptions = {}): void {
  const todayKey = localDailyKey();
  dailyKey = runMode === 'daily' ? opts.dateKey ?? todayKey : todayKey;
  mode = runMode;
  const rec = loadCampaign(storage);
  const startIndex =
    runMode === 'campaign'
      ? Math.max(
          0,
          Math.min(
            CAMPAIGN_LEVEL_COUNT - 1,
            Math.trunc(opts.levelIndex ?? (options.campaignStart > 0 ? options.campaignStart : highestUnlocked(rec, LEVEL_IDS))),
          ),
        )
      : 0;
  const st = createTiltMaze({
    mode: runMode,
    levelIndex: startIndex,
    dateKey: runMode === 'daily' ? dailyKey : undefined,
    tiltPower: options.tiltPower,
    timeBaseMs: options.timeAttackSec * 1000,
    timeBonusMs: options.timeBonusSec * 1000,
  });
  state = st;
  levelStartScore = 0;
  runStars = 0;
  runFalls = 0;
  lastResult = null;
  if (runMode === 'campaign') {
    const meta = CAMPAIGN_LEVEL_META[st.levelIndex];
    runStartBest = meta ? rec.levels[meta.id]?.bestScore ?? 0 : 0;
  } else if (runMode === 'daily') {
    const d = loadDaily(storage);
    runStartBest = d && d.dateKey === dailyKey ? d.score : 0;
  } else {
    runStartBest = loadTimeAttack(storage).bestScore;
  }
  hudBest = runStartBest;
  warned10s = false;
  recordToastShown = false;
  accumulatorMs = 0;
  lastScoreAttr = '';
  delete appEl.dataset.result;
  appEl.dataset.mode = runMode;
  appEl.dataset.level = String(st.levelIndex);

  ui.closeSheet(false);
  ui.resetHudCache();
  ui.showCountdown(null);
  syncSceneLevel(st, true);
  updateHud();

  void audio.unlockAndPreload();
  audio.director.unduck();
  acquireWakeLock();

  if (opts.skipCountdown) {
    enterPlaying();
    return;
  }
  enterStarting(3200);
}

function enterPlaying(): void {
  setPhase('playing');
  appEl.dataset.playing = '1';
  delete appEl.dataset.result;
  ui.setPhase('playing');
  input.setEnabled(true);
  updatePadVisibility();
  accumulatorMs = 0;
  clearMs = 0;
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

function onLevelWon(): void {
  if (!state) return;
  const st = state;
  const lv = st.level;
  const elapsed = elapsedMs(st);
  const stars = starsForCollected(collectedCount(st));
  const bonus = timeBonusScore(lv.parMs, elapsed);
  const delta = st.score - levelStartScore;
  runStars += collectedCount(st);
  runFalls = st.falls;

  if (st.mode === 'time-attack') {
    // 无缝续关：内核给下一关 +6 秒（上限 60 秒），分数与星星累计
    const next = advanceTiltMaze(st);
    state = next;
    levelStartScore = next.score;
    const themeChanged = next.level.theme !== lv.theme;
    scene.setLevel(next.level);
    if (themeChanged) scene.setTheme(next.level.theme);
    scene.reset();
    appEl.dataset.level = String(next.levelIndex);
    ui.resetHudCache();
    updateHud();
    updateViewReport();
    startBgmForTheme(next.level.theme);
    if (themeChanged) {
      ui.toast(t('announce.theme', { name: t(`theme.${next.level.theme}`) }), 'gold');
    }
    ui.announce(t('announce.levelClear', { stars, score: formatScore(next.score) }));
    cue('ui.win');
    haptic('success');
    return;
  }

  if (st.mode === 'daily') {
    const saved = saveDailyResult(storage, st.dateKey || dailyKey, st.score, stars);
    ui.toast(t('toast.dailyDone'), 'gold');
    finishRun('daily', {
      score: st.score,
      best: saved.best.score,
      isNewRecord: saved.isNewBest && st.score > 0,
    });
    return;
  }

  // 战役：记录本关成绩并展示过关面板
  const meta = CAMPAIGN_LEVEL_META[st.levelIndex];
  const levelId = meta?.id ?? lv.id;
  const saved = saveCampaignResult(storage, levelId, stars, elapsed, st.score);
  const prevStars = 0;
  void prevStars;
  runStartBest = saved.record.levels[levelId]?.bestScore ?? st.score;
  hudBest = Math.max(hudBest, runStartBest);
  const isFinal = st.levelIndex + 1 >= CAMPAIGN_LEVEL_COUNT;
  const view: ClearView = {
    levelName: levelNameOf(lv),
    levelIndex: st.levelIndex,
    totalLevels: CAMPAIGN_LEVEL_COUNT,
    stars,
    potentialStars: potentialStars(st),
    scoreDelta: delta,
    totalScore: st.score,
    elapsedMs: elapsed,
    parMs: lv.parMs,
    timeBonus: bonus,
    isFinal,
    isNewBest: saved.isNewBest && st.score > 0,
  };
  setPhase('clear');
  clearMs = 0;
  updateHud();
  input.setEnabled(false);
  updatePadVisibility();
  ui.setPhase('clear');
  ui.showClear(view);
  audio.director.duck(0.55);
  cue('ui.win');
  haptic('success');
  ui.announce(t('announce.levelClear', { stars, score: formatScore(st.score) }));
  refreshBests();
}

function goNextLevel(): void {
  if (!state || phase !== 'clear') return;
  const st = state;
  if (st.mode === 'campaign') {
    const next = advanceTiltMaze(st);
    state = next;
    if (next.phase === 'cleared') {
      finishRun('allClear', { score: next.score, best: Math.max(runStartBest, next.score), isNewRecord: true });
      return;
    }
    levelStartScore = next.score;
    runStartBest = bestScoreForLevel(next.levelIndex);
    hudBest = Math.max(hudBest, runStartBest);
    delete appEl.dataset.result;
    appEl.dataset.level = String(next.levelIndex);
    ui.closeSheet(false);
    ui.showCountdown(null);
    syncSceneLevel(next, false);
    cue('ui.confirm');
    haptic('light');
    audio.director.unduck();
    void audio.unlockAndPreload();
    acquireWakeLock();
    enterStarting(1900);
  }
}

function retryLevel(): void {
  if (!state) return;
  if (phase !== 'clear' && phase !== 'paused') return;
  cue('ui.confirm');
  const idx = state.mode === 'campaign' ? state.levelIndex : undefined;
  beginRun(state.mode, idx === undefined ? {} : { levelIndex: idx });
}

function retryRun(): void {
  if (phase === 'boot' || phase === 'menu') return;
  ui.closeSheet(false);
  cue('ui.confirm');
  const idx = state && mode === 'campaign' ? state.levelIndex : undefined;
  beginRun(mode, idx === undefined ? {} : { levelIndex: idx });
}

function finishRun(reason: 'timeup' | 'over' | 'allClear' | 'daily', override?: { score: number; best: number; isNewRecord: boolean }): void {
  if (!state) return;
  const st = state;
  const score = override ? override.score : Math.round(st.score);
  let best = override ? override.best : hudBest;
  let isNewRecord = override ? override.isNewRecord : false;
  if (st.mode === 'time-attack' && !override) {
    const saved = saveTimeAttackResult(storage, score, st.levelsCleared);
    best = saved.best.bestScore;
    isNewRecord = saved.isNewBest && score > 0;
  } else if (st.mode === 'campaign' && !override) {
    best = Math.max(best, score);
  }
  const starsTotal = runStars + collectedCount(st);
  const view: ResultView = {
    mode: st.mode,
    reason: reason === 'daily' ? 'daily' : reason,
    score,
    best,
    isNewRecord,
    levelsCleared: st.levelsCleared,
    stars: starsTotal,
    falls: st.falls,
    timeMs: elapsedMs(st),
    dateText: formatDate(options.lang, dailyKey || localDailyKey()),
  };
  lastResult = view;
  setPhase('result');
  appEl.dataset.result = '1';
  appEl.dataset.lastScore = String(score);
  lastScoreAttr = String(score);
  appEl.dataset.score = lastScoreAttr;
  delete appEl.dataset.playing;
  input.setEnabled(false);
  updatePadVisibility();
  ui.showCountdown(null);
  ui.setPhase('result');
  ui.showResult(view);
  audio.director.duck(0.5);
  releaseWakeLock();
  refreshBests();

  if (reason === 'allClear') {
    cue('sport.crowd-cheer');
    ui.toast(t('toast.allClear'), 'gold');
    ui.announce(t('announce.allClear', { score: formatScore(score) }));
    haptic('success');
  } else if (reason === 'timeup') {
    ui.toast(t('toast.timeUp'), 'warn');
    ui.announce(t('announce.timeUp', { score: formatScore(score) }));
  } else if (reason === 'daily') {
    cue('sport.spare');
    haptic('success');
    if (isNewRecord) ui.toast(t('toast.newRecord'), 'gold');
    ui.announce(t('announce.dailyDone', { score: formatScore(score) }));
  } else {
    cue('ui.lose');
    haptic('heavy');
    if (isNewRecord) {
      cue('ui.win');
      ui.toast(t('toast.newRecord'), 'gold');
      ui.announce(t('announce.newRecord', { score: formatScore(score) }));
    } else {
      ui.announce(t('announce.gameover', { score: formatScore(score) }));
    }
  }
}

function onRunLost(reason: TiltMazeState['endReason']): void {
  if (!state) return;
  if (reason === 'timeup') {
    finishRun('timeup');
    return;
  }
  // 战役 / 每日落坑：结算（中途分数）
  cue('ui.lose');
  finishRun('over');
}

function tickPlaying(dt: number): void {
  if (!state) return;
  accumulatorMs += dt * 1000;
  let steps = 0;
  while (accumulatorMs >= TILT_TICK_MS && steps < 6 && state && state.phase === 'playing') {
    const tv = autoSteer ? autoSteerVector(state) : input.tilt();
    const res = stepTiltMaze(state, [makeTiltCommand(tv.x, tv.z)]);
    const prevFalls = state.falls;
    state = res.state;
    handleEvents(res.events);
    accumulatorMs -= TILT_TICK_MS;
    steps += 1;
    if (state.falls > prevFalls && state.phase === 'playing') {
      // 限时模式落坑重生
      ui.toast(t('hud.falls') + ` -4s`, 'warn');
      ui.announce(t('announce.fall'));
    }
    if (state.phase === 'won' && state.endReason === 'goal') {
      onLevelWon();
      return;
    }
    if (state.phase === 'lost') {
      onRunLost(state.endReason);
      return;
    }
  }
  if (steps >= 6) accumulatorMs = 0;
  if (!state || state.phase !== 'playing') return;

  // 限时模式 10 秒警告
  if (!warned10s && state.mode === 'time-attack' && state.timeLeftMs <= 10000) {
    warned10s = true;
    ui.toast(t('toast.timeWarn'), 'warn');
    haptic('warning');
  }
  // 实时刷新纪录提示
  if (!recordToastShown && runStartBest > 0 && state.score > runStartBest) {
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
  setPhase('paused');
  delete appEl.dataset.playing;
  input.setEnabled(false);
  updatePadVisibility();
  ui.setPauseStats({
    levelName: levelNameOf(state.level),
    score: Math.round(state.score),
    starsGot: collectedCount(state),
    starsTotal: state.level.stars.length,
    falls: state.falls,
  });
  ui.setPhase('paused');
  audio.director.duck(0.6);
  cue('ui.tap');
  ui.announce(t('announce.paused'));
  releaseWakeLock();
}

function resume(): void {
  if (phase !== 'paused') return;
  setPhase('playing');
  appEl.dataset.playing = '1';
  accumulatorMs = 0;
  ui.setPhase('playing');
  input.setEnabled(true);
  updatePadVisibility();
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
  if (phase === 'clear') {
    retryLevel();
    return;
  }
  retryRun();
}

// ---------------------------------------------------------------------------
// 主菜单背景（3D 棋盘展示）
// ---------------------------------------------------------------------------

function startAttract(): void {
  const rec = loadCampaign(storage);
  const hi = highestUnlocked(rec, LEVEL_IDS);
  const st = createTiltMaze({ mode: 'campaign', levelIndex: hi });
  attractState = st;
  if (!scene) return;
  scene.setMenuMode(true);
  scene.snapTheme(st.level.theme);
  scene.setLevel(st.level);
  scene.reset();
  scene.sync(st, 0, { reducedMotion: true });
}

function tickAttract(dt: number): void {
  if (!attractState) startAttract();
  if (!attractState) return;
  scene.sync(attractState, dt, { reducedMotion });
}

function enterMenu(): void {
  setPhase('menu');
  delete appEl.dataset.playing;
  delete appEl.dataset.result;
  delete appEl.dataset.mode;
  delete appEl.dataset.level;
  state = null;
  autoSteer = null;
  releaseWakeLock();
  input.setEnabled(false);
  updatePadVisibility();
  ui.closeSheet(false);
  ui.resetHudCache();
  if (goHideTimer !== null) {
    clearTimeout(goHideTimer);
    goHideTimer = null;
  }
  ui.showCountdown(null);
  ui.setPhase('menu');
  refreshBests();
  audio.director.unduck();
  startAttract();
  if (attractState) {
    const bgm = bgmForTheme(attractState.level.theme);
    audio.director.playMusic(bgm.id, { url: bgm.url, loop: true, volume: 0.85 });
  }
  updateViewReport();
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

  input?.poll();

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
    case 'paused':
      shouldRender = false;
      break;
    case 'clear':
      clearMs += frameMs;
      if (state) {
        scene.sync(state, dt, { reducedMotion: true });
      }
      break;
    case 'result':
      if (state) scene.sync(state, 0, { reducedMotion });
      break;
    default:
      shouldRender = false;
      break;
  }

  if (shouldRender && stage && scene) {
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
  if (stage) stage.resize(viewW, viewH, readSafeArea());
  if (scene) scene.setViewport(viewW, viewH, phase === 'menu');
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
  if (!scene || !stage) return;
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
  if (options.scheme !== prev.scheme) {
    input.setScheme(options.scheme);
    updatePadVisibility();
  }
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
      if (phase === 'menu') syncAudioUi();
    }
  });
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
    onContinue: () => {
      void audio.unlockAndPreload();
      ui.closeSheet(false);
      cue('ui.confirm');
      haptic('light');
      beginRun('campaign');
    },
    onStartMode: (m) => {
      void audio.unlockAndPreload();
      ui.closeSheet(false);
      cue('ui.confirm');
      haptic('light');
      beginRun(m);
    },
    onSelectLevel: (index) => {
      void audio.unlockAndPreload();
      cue('ui.confirm');
      haptic('light');
      beginRun('campaign', { levelIndex: index });
    },
    onNextLevel: () => {
      goNextLevel();
    },
    onRetryLevel: () => {
      retryLevel();
    },
    onRetryRun: () => {
      retryRun();
    },
    onResume: () => {
      resume();
    },
    onRestart: () => {
      if (phase === 'playing' || phase === 'paused' || phase === 'result') restartRun();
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
      cue('game.score');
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
// 调试 / 验收钩子 window.__tiltMaze
// ---------------------------------------------------------------------------

interface DebugStartOptions {
  skipCountdown?: boolean;
  levelIndex?: number;
  dateKey?: string;
}

const debug = {
  version: VERSION,
  ready: false,
  errors,
  start(modeName: TiltMazeMode = 'campaign', opts: DebugStartOptions = {}): void {
    beginRun(modeName, opts);
    if (opts.skipCountdown && phase === 'starting') enterPlaying();
  },
  /** 注入倾斜向量（归一化 -1..1；active=false 松开） */
  tilt(x: number, z: number, active = true): void {
    input?.injectPointer(x, z, active);
  },
  /** 自动托管开关：true → 'win'（先吃星再到终点）；false 关闭 */
  setAutoInput(enabled: boolean | AutoSteerMode): void {
    autoSteer = enabled === false ? null : enabled === true ? 'win' : enabled;
  },
  pause,
  resume,
  togglePause,
  restart: restartRun,
  retryLevel,
  nextLevel(): void {
    if (phase === 'clear') goNextLevel();
  },
  retryRun,
  toMenu: enterMenu,
  skipCountdown(): void {
    if (phase === 'starting') enterPlaying();
  },
  openSheet(kind: 'settings' | 'howto' | 'levels'): void {
    ui.openSheet(kind);
  },
  closeSheet(): void {
    ui.closeSheet();
  },
  /** 强制结束本局（探针用）：正常走 finishRun 结算流程 */
  forceFinish(): void {
    if ((phase === 'playing' || phase === 'starting') && state) {
      if (phase === 'starting') enterPlaying();
      finishRun('over');
    }
  },
  getState(): Record<string, unknown> {
    const st = state ?? attractState;
    const inRun = phase === 'playing' || phase === 'paused' || phase === 'starting' || phase === 'clear' || phase === 'result';
    const run = inRun ? state : null;
    return {
      phase,
      mode: run ? run.mode : null,
      levelIndex: st?.levelIndex ?? 0,
      levelId: st?.level.id ?? null,
      levelName: st ? (options?.lang === 'en' ? st.level.nameEn : st.level.nameZh) : null,
      theme: st?.level.theme ?? 0,
      score: run ? Math.round(run.score) : 0,
      best: hudBest,
      starsGot: run ? collectedCount(run) : 0,
      starsTotal: st?.level.stars.length ?? 0,
      potentialStars: run ? potentialStars(run) : 1,
      collected: run ? run.collected : 0,
      falls: run ? run.falls : 0,
      timeLeftMs: run ? run.timeLeftMs : -1,
      elapsedMs: run ? elapsedMs(run) : 0,
      levelsCleared: run ? run.levelsCleared : 0,
      levelPhase: st?.phase ?? null,
      endReason: st?.endReason ?? '',
      ball: st ? { x: st.ball.x, z: st.ball.z, vx: st.ball.vx, vz: st.ball.vz } : null,
      tilt: st ? { x: st.tilt.x, z: st.tilt.z } : null,
      autoSteer,
      scoreAttr: appEl.dataset.score ?? null,
      phaseAttr: appEl.dataset.phase ?? null,
      modeAttr: appEl.dataset.mode ?? null,
      resultAttr: appEl.dataset.result ?? null,
      readyAttr: appEl.dataset.ready ?? null,
      quality: stage?.qualityPreset.key ?? null,
      qualitySetting: options?.quality ?? null,
      fps: Math.round(fpsEstimate),
      sheet: ui?.isSheetOpen() ?? false,
      sheetClosedRecently: ui?.sheetClosedRecently() ?? false,
      lastAnnouncement: ui?.lastAnnouncement ?? null,
      summary: lastResult,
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
  /** 取景探针：棋盘包围盒 8 角投影 + 安全矩形 */
  frame(): unknown {
    return scene && stage ? scene.frameReport() : null;
  },
  board(): unknown {
    return scene ? scene.boardMetrics() : null;
  },
  setQuality(q: 'auto' | 'ultra' | 'high' | 'smooth'): void {
    applyOptionsPatch({ quality: q });
  },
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
  hapticLog(): { count: number; last: number[] | null } {
    return { count: hapticLog.length, last: hapticLog.length ? hapticLog[hapticLog.length - 1]! : null };
  },
  sceneGeo(): Array<{ name: string; type: string; uuid: string }> {
    if (!stage) return [];
    const list: Array<{ name: string; type: string; uuid: string }> = [];
    stage.scene.traverse((o) => {
      const mesh = o as unknown as { geometry?: { type?: string; uuid?: string } };
      if (mesh.geometry?.uuid) list.push({ name: o.name || o.type, type: mesh.geometry.type ?? '', uuid: mesh.geometry.uuid });
    });
    return list;
  },
  renderBreakdown(): { meshes: number; instanced: number; points: number; sprites: number; casters: number; shadowEnabled: boolean; shadowAutoUpdate: boolean; postfx: boolean } | null {
    if (!stage) return null;
    let meshes = 0;
    let instanced = 0;
    let points = 0;
    let sprites = 0;
    let casters = 0;
    stage.scene.traverseVisible((o) => {
      const any = o as unknown as { isMesh?: boolean; isInstancedMesh?: boolean; isPoints?: boolean; isSprite?: boolean; castShadow?: boolean };
      if (any.isInstancedMesh) instanced += 1;
      else if (any.isMesh) meshes += 1;
      if (any.isPoints) points += 1;
      if (any.isSprite) sprites += 1;
      if (any.castShadow && (any.isMesh || any.isInstancedMesh)) casters += 1;
    });
    const r = stage.renderer;
    return {
      meshes,
      instanced,
      points,
      sprites,
      casters,
      shadowEnabled: r.shadowMap.enabled,
      shadowAutoUpdate: r.shadowMap.autoUpdate,
      postfx: !!stage.getStats().postfxState?.active,
    };
  },
  control(): { scheme: string; tilt: { x: number; z: number }; visual: unknown; indicator: string | null } | null {
    if (!input) return null;
    return {
      scheme: input.getScheme(),
      tilt: input.tilt(),
      visual: input.visual(),
      indicator: indicatorEl?.dataset.active ?? null,
    };
  },
  setHaptics(enabled: boolean): void {
    applyOptionsPatch({ haptics: enabled });
  },
  setOptions(patch: Partial<GameOptions>): void {
    applyOptionsPatch(patch, false);
  },
  whitelabel(): { active: boolean; source: string; template: string | null; brand: string | null; sw: boolean } {
    return { active: wl.config !== null, source: wl.source, template: wl.config?.template ?? null, brand: wl.config?.brand.name ?? null, sw: wl.pwaAllowed() };
  },
  isReducedMotion(): boolean {
    return reducedMotion;
  },
};

(window as unknown as { __tiltMaze: typeof debug }).__tiltMaze = debug;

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

  ui = new AppUI({ app: appEl, stageEl: stageLayerEl, actions: buildUIActions(), textHook: tiltText });
  ui.setOptions(options);
  ui.setLang(options.lang);
  document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';

  audio = createAppAudio(storage, selectedBgmUrl);
  syncAudioUi();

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
    onPause: togglePause,
    onRestart: () => {
      if (phase === 'playing' || phase === 'paused' || phase === 'result' || phase === 'clear') restartRun();
    },
    indicator: indicatorEl,
    padZone: padEl,
  });
  input.setScheme(options.scheme);
  input.setEnabled(false);

  setBootProgress(0.08, t('boot.loading'));

  // 资产加载（12 个 GLB，顺序加载避免移动端瞬时解码压力）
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

  const assets: TiltAssets = {
    floor: lookupAsset(loaded, 'tile-floor'),
    wall: lookupAsset(loaded, 'tile-wall'),
    pit: lookupAsset(loaded, 'tile-pit'),
    flipper: lookupAsset(loaded, 'tile-flipper'),
    conveyor: lookupAsset(loaded, 'tile-conveyor'),
    goal: lookupAsset(loaded, 'tile-goal'),
    star: lookupAsset(loaded, 'star'),
    ball: lookupAsset(loaded, 'ball'),
    mover: lookupAsset(loaded, 'mover'),
    env: [lookupAsset(loaded, 'env-garden'), lookupAsset(loaded, 'env-machine'), lookupAsset(loaded, 'env-celestial')],
  };

  scene = new TiltScene(stage, assets);
  await scene.initBackdrop();
  resizeNow();
  scene.onQualityChanged();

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
  platform.fullscreen.subscribe((on) => {
    ui.setFullscreen(on);
    if (on) appEl.dataset.fullscreen = '1';
    else delete appEl.dataset.fullscreen;
    if (on) acquireWakeLock();
    queueResize();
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
    if (phase === 'starting') {
      return false;
    }
    if (phase === 'playing') {
      pause();
      return false;
    }
    if (phase === 'result') {
      enterMenu();
      return false;
    }
    if (phase === 'clear') {
      goNextLevel();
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
  // PWA 快捷方式（manifest shortcuts）：?start=campaign / ?start=daily / ?start=time
  const shortcut = new URLSearchParams(location.search).get('start');
  if (shortcut === 'campaign' || shortcut === 'daily' || shortcut === 'time-attack' || shortcut === 'time') {
    beginRun(shortcut === 'time' ? 'time-attack' : shortcut);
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