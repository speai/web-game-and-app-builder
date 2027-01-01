// 立体塔防（td3d · Tower Defense 3D）app 主入口：
// 启动加载（16 个原创 Blender GLB + 12 张 ComfyUI 贴图 + 25 段原创音频）→ 主菜单（浮岛三主题预览 + 战役 / 无尽 / 每日）
// → 关卡选择 → 游玩（13×9 格子浮岛：5 塔 / 8 怪 / 流场寻路 / 射线拾取建塔 / 塔详情升级出售 / 1×-3× 速度 / 暂停）
// → 结算（星级 / 得分 / 新纪录）→ 重试 / 下一关 / 回主菜单。玩法全部在 @games3d/kernel-td3d；3D 只经 scene.ts。

import './style.css';
import { STUDIO_SELECTED_BGM_URL, setStudioSelectedBgmUrl } from './options.js';
import { AssetLoader3D, createStage3D, type LoadedGlb, type Stage3D } from '@games3d/render';
import { createAppFeel, createPlatform, type AppFeel, type WebPlatform } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  COLS,
  DAILY_WAVES,
  LEVELS,
  LEVEL_IDS,
  TOWER_DEFS,
  TOWER_TYPES,
  autoDecide,
  autoPlay,
  buildTower,
  cellToWorld,
  createTdState,
  drainTdEvents,
  finishTd,
  getDailySetup,
  localDateKey,
  sellTower,
  startTd,
  stepTd,
  tdSummary,
  totalWaves,
  towerAtCell,
  towerStats,
  upgradeCost,
  upgradeTower,
  type EnemyType,
  type LevelDef,
  type TdEvent,
  type TdMode,
  type TdResult,
  type TdState,
  type ThemeId,
  type TowerType,
} from '@games3d/kernel-td3d';
import { createAppAudio, type AppAudio } from './audio.js';
import { translate } from './i18n.js';
import {
  ENEMY_MODEL_IDS,
  MODEL_IDS,
  THEME_IDS,
  THEME_TEXTURES,
  allCleared,
  bgmForTheme,
  emptyProgress,
  isLevelUnlocked,
  loadOptions,
  loadProgress,
  mergeWhitelabelOptions,
  modelUrl,
  recordRun,
  saveOptions,
  saveProgress,
  type GameOptions,
  type Lang,
  type QualitySetting,
  type RunRecordInput,
} from './options.js';
import { TdScene } from './scene.js';
import {
  AppUI,
  specialText,
  themeName,
  towerName,
  type HudVM,
  type MenuVM,
  type ResultVM,
  type ShopVM,
  type TowerPanelVM,
} from './ui.js';

const VERSION = '1.1.0';
const wl = createWhitelabelRuntime('td3d');
const selectedBgmUrl = wl.config?.assets?.bgm ? STUDIO_SELECTED_BGM_URL : undefined;
setStudioSelectedBgmUrl(selectedBgmUrl);
const GOVERNOR_DISABLED = new URLSearchParams(location.search).get('governor') === '0';
const CAPTURE = location.search.includes('capture=1');

type AppPhase = 'boot' | 'menu' | 'playing' | 'paused' | 'result';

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
let ui: AppUI;
let audio: AppAudio;
let haptics: Haptics;
let stage: Stage3D;
let scene: TdScene;
let options: GameOptions = loadOptions(emptyStorage());
let progress = emptyProgress();
let reducedMotion = false;
let lastQualityKey = '';

let gameState: TdState = createTdState();
let lastRunOpts: { mode: TdMode; levelId?: string; theme?: ThemeId; dateKey?: string } = { mode: 'campaign', levelId: 'grass-1' };
let menuTheme: ThemeId = 'grass';
let selectedType: TowerType | null = null;
let selectedTowerId: number | null = null;
let gameSpeed = 1;
let autoMode = false;
let autoTimer = 0;

let lastResult: TdResult | null = null;
let newBestFlag = false;
let resultRecorded = false;
let pendingResultTimer = 0;
let settingsFrom: 'menu' | 'pause' | 'none' = 'none';
let lastHealToastAt = 0;
let lastGoldCueAt = 0;
let lastWaveBoss = false;

let viewW = 390;
let viewH = 844;
let resizeQueued = false;
let lastFrameTime = 0;
let rafId = 0;
let loopStarted = false;

let pointerDown: { id: number; x: number; y: number; t: number } | null = null;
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

function emptyStorage(): WebPlatform['storage'] {
  const mem = new Map<string, string>();
  return {
    getString: (k: string): string | null => mem.get(k) ?? null,
    setString: (k: string, v: string): void => {
      mem.set(k, v);
    },
    getJson: <T,>(k: string, fallback: T): T => {
      const raw = mem.get(k);
      if (!raw) return fallback;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return fallback;
      }
    },
    setJson: (k: string, v: unknown): void => {
      mem.set(k, JSON.stringify(v));
    },
    remove: (k: string): void => {
      mem.delete(k);
    },
  } as unknown as WebPlatform['storage'];
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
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

function levelDef(levelId: string): LevelDef | undefined {
  return LEVELS.find((l) => l.id === levelId);
}

function levelTitle(levelId: string): string {
  if (levelId.startsWith('daily-')) return t('level.dailyTitle');
  if (levelId.startsWith('endless-')) {
    const th = levelId.replace('endless-', '') as ThemeId;
    return `${themeName(options.lang, th)} · ${t('menu.endless')}`;
  }
  const l = levelDef(levelId);
  if (!l) return levelId;
  return options.lang === 'zh' ? l.nameZh : l.nameEn;
}

function nextLevelId(levelId: string): string | null {
  const idx = LEVEL_IDS.indexOf(levelId);
  if (idx < 0 || idx + 1 >= LEVEL_IDS.length) return null;
  return LEVEL_IDS[idx + 1] ?? null;
}

function liveScore(st: TdState): number {
  if (st.result) return st.result.score;
  return st.kills * 20 + st.wavesCleared * 150 + st.lives * 50;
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
  if (phase === 'menu') {
    if (landscape) return { top: base.top + 10, right: base.right + 10, bottom: base.bottom + 10, left: base.left + 10 };
    const top = base.top + Math.min(116, Math.round(viewH * 0.15));
    const bottom = base.bottom + Math.min(236, Math.round(viewH * 0.3));
    return { top, right: base.right + 8, bottom, left: base.left + 8 };
  }
  if (landscape) {
    return { top: base.top + 54, right: base.right + 94, bottom: base.bottom + 8, left: base.left + 6 };
  }
  return { top: base.top + 104, right: base.right + 8, bottom: base.bottom + 98, left: base.left + 8 };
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
  if (scene) scene.setViewport(viewW, viewH, phase === 'menu');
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
  pointerDown = null;
  if (prev !== p && (prev === 'menu' || p === 'menu' || prev === 'boot' || p === 'boot')) {
    queueResize();
  }
}

function syncDatasets(): void {
  const st = gameState;
  const set = (key: string, val: string): void => {
    if (appEl.dataset[key] !== val) appEl.dataset[key] = val;
  };
  const inMenu = phase === 'menu' || phase === 'boot';
  set('mode', inMenu ? 'menu' : st.mode);
  set('theme', inMenu ? menuTheme : st.theme);
  set('level', inMenu ? 'menu' : st.levelId);
  set('lives', String(st.lives));
  set('gold', String(st.gold));
  set('wave', String(Math.min(st.waveIndex + 1, totalWaves(st) ?? 999)));
  set('wavePhase', st.wavePhase);
  set('speed', String(gameSpeed));
  set('score', String(liveScore(st)));
  set('towers', String(st.towers.length));
  set('enemies', String(st.enemies.filter((e) => e.alive).length));
}

// ---------------------------------------------------------------------------
// 音乐
// ---------------------------------------------------------------------------

function startMusic(theme: ThemeId): void {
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
// 菜单 / 关卡选择
// ---------------------------------------------------------------------------

function buildMenuVM(): MenuVM {
  const dateKey = localDateKey(new Date());
  const setup = getDailySetup(dateKey);
  return {
    lang: options.lang,
    version: VERSION,
    theme: menuTheme,
    dateKey,
    dailyTheme: setup.theme,
    progress,
    brandName: wl.config?.brand.name ?? null,
    brandSub: wl.config?.brand.subtitle ?? null,
  };
}

function refreshMenu(): void {
  ui.renderMenu(buildMenuVM());
}

function enterMenu(): void {
  if (pendingResultTimer) {
    clearTimeout(pendingResultTimer);
    pendingResultTimer = 0;
  }
  autoMode = false;
  selectedType = null;
  selectedTowerId = null;
  lastResult = null;
  resultRecorded = false;
  pendingResultTimer = 0;
  gameState = createTdState();
  setPhase('menu');
  ui.closeModal();
  ui.resetHudCache();
  ui.setScreen('menu');
  scene.reset();
  scene.setMenuMode(true);
  scene.setTheme(menuTheme);
  if (scene.info().theme !== menuTheme) scene.setTheme(menuTheme);
  refreshMenu();
  appEl.dataset.theme = menuTheme;
  startMusic(menuTheme);
  syncDatasets();
  updateViewReport();
}

function chooseMenuTheme(next: ThemeId): void {
  if (!THEME_IDS.includes(next)) return;
  menuTheme = next;
  scene.setTheme(next);
  ui.setMenuTheme(next);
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
  const total = totalWaves(st);
  return {
    lang: options.lang,
    mode: st.mode,
    levelName: levelTitle(st.levelId),
    theme: st.theme,
    lives: st.lives,
    maxLives: st.maxLives,
    gold: st.gold,
    wave: Math.min(st.waveIndex + 1, total ?? 999),
    totalWaves: total,
    wavePhase: st.wavePhase,
    prepSec: Math.ceil(Math.max(0, st.prepMs) / 1000),
    speed: gameSpeed,
    paused: phase === 'paused',
    boss: lastWaveBoss && st.wavePhase !== 'prep',
  };
}

function buildShopVM(): ShopVM {
  return { lang: options.lang, selected: selectedType, gold: gameState.gold };
}

function buildTowerPanelVM(): TowerPanelVM | null {
  if (selectedTowerId == null) return null;
  const tw = gameState.towers.find((x) => x.id === selectedTowerId);
  if (!tw) {
    selectedTowerId = null;
    scene.setSelection(selectedType, null);
    return null;
  }
  const stats = towerStats(tw.type, tw.level);
  const cost = tw.level >= 3 ? null : upgradeCost(tw.type, tw.level);
  return {
    lang: options.lang,
    id: tw.id,
    type: tw.type,
    level: tw.level,
    range: stats.range,
    damage: stats.damage,
    fireMs: stats.fireMs,
    special: specialText(options.lang, tw.type, tw.level),
    upgradeCost: cost,
    canUpgrade: cost != null && gameState.gold >= cost,
    refund: Math.floor(tw.spent * 0.7),
  };
}

function startRun(opts: { mode: TdMode; levelId?: string; theme?: ThemeId; dateKey?: string; seed?: number }): void {
  if (pendingResultTimer) {
    clearTimeout(pendingResultTimer);
    pendingResultTimer = 0;
  }
  ui.closeModal();
  ui.resetHudCache();
  selectedType = null;
  selectedTowerId = null;
  autoMode = false;
  autoTimer = 0;
  lastResult = null;
  newBestFlag = false;
  resultRecorded = false;
  lastHealToastAt = 0;
  lastWaveBoss = false;
  lastRunOpts = { mode: opts.mode, levelId: opts.levelId, theme: opts.theme, dateKey: opts.dateKey };
  const st = createTdState();
  startTd(st, { mode: opts.mode, levelId: opts.levelId, theme: opts.theme, dateKey: opts.dateKey, seed: opts.seed });
  if (options.startGoldBonus > 0) st.gold += options.startGoldBonus;
  if (options.extraLives > 0) {
    st.lives += options.extraLives;
    st.maxLives += options.extraLives;
  }
  gameState = st;
  gameSpeed = options.startSpeed;
  menuTheme = st.theme;
  scene.reset();
  scene.setTheme(st.theme);
  scene.setMenuMode(false);
  scene.setSelection(null, null);
  setPhase('playing');
  ui.setScreen('play');
  appEl.dataset.theme = st.theme;
  resizeNow();
  startMusic(st.theme);
  cue('ui.confirm');
  haptic('light');
  const lvlName = levelTitle(st.levelId);
  ui.announce(`${lvlName} · ${t('menu.start')}`);
  syncDatasets();
}

function pauseGame(): void {
  if (phase !== 'playing') return;
  setPhase('paused');
  ui.renderPause({ lang: options.lang, levelName: levelTitle(gameState.levelId), mode: gameState.mode });
  haptic('light');
}

function resumeGame(): void {
  if (phase !== 'paused') return;
  ui.closeModal();
  setPhase('playing');
  lastFrameTime = performance.now();
  cue('ui.tap');
}

function restartRun(): void {
  const opts = { ...lastRunOpts, seed: lastRunOpts.mode === 'daily' ? undefined : undefined };
  startRun(opts);
}

function goMenuFromPause(): void {
  cue('ui.cancel');
  enterMenu();
}

function scheduleResult(delayMs: number): void {
  const res = gameState.result;
  if (!res || resultRecorded) return;
  if (pendingResultTimer) clearTimeout(pendingResultTimer);
  pendingResultTimer = window.setTimeout(() => {
    pendingResultTimer = 0;
    showResultNow();
  }, delayMs);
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
  if (!resultRecorded) {
    resultRecorded = true;
    const rec: RunRecordInput = {
      mode: res.mode,
      levelId: res.levelId,
      theme: res.theme,
      dateKey: gameState.dailyKey,
      won: res.won,
      stars: res.stars,
      score: res.score,
      wavesCleared: res.wavesCleared,
    };
    try {
      const r = recordRun(progress, rec);
      newBestFlag = r.newBest;
      saveProgress(storage, progress);
    } catch {
      newBestFlag = false;
    }
    haptic(res.won ? 'success' : 'warning');
  }
  selectedType = null;
  selectedTowerId = null;
  scene.setSelection(null, null);
  const next = res.mode === 'campaign' ? nextLevelId(res.levelId) : null;
  const hasNext = Boolean(next && res.won && isLevelUnlocked(progress, next));
  const vm: ResultVM = {
    lang: options.lang,
    mode: res.mode,
    won: res.won,
    stars: res.stars,
    score: res.score,
    kills: res.kills,
    wavesCleared: res.wavesCleared,
    goldEarned: res.goldEarned,
    lives: res.lives,
    maxLives: res.maxLives,
    newBest: newBestFlag,
    hasNext,
    title: levelTitle(res.levelId),
  };
  setPhase('result');
  appEl.dataset.result = res.won ? 'victory' : 'defeat';
  ui.setScreen('play');
  ui.showTowerPanel(null);
  ui.renderResult(vm);
  ui.announce(`${res.won ? t('result.victory') : t('result.defeat')} · ${t('result.score')} ${res.score}`);
  syncDatasets();
}

function forceResultNow(): TdResult | null {
  if (phase !== 'playing' && phase !== 'paused') return lastResult;
  autoMode = false;
  const res = finishTd(gameState, gameState.lives <= 0 ? 'defeat' : 'victory');
  drainEvents();
  if (pendingResultTimer) {
    clearTimeout(pendingResultTimer);
    pendingResultTimer = 0;
  }
  showResultNow();
  return res;
}

// ---------------------------------------------------------------------------
// 事件处理（内核事件 → 场景特效 / 音频 / 提示 / 播报）
// ---------------------------------------------------------------------------

function drainEvents(): void {
  const evs = drainTdEvents(gameState);
  for (const ev of evs) {
    scene.onEvent(ev);
    handleEvent(ev);
  }
}

function handleEvent(ev: TdEvent): void {
  switch (ev.type) {
    case 'wave-start': {
      lastWaveBoss = ev.boss;
      cue(ev.boss ? 'wave.boss' : 'wave.start');
      haptic(ev.boss ? 'warning' : 'light');
      ui.toast(ev.boss ? t('toast.boss') : t('toast.wave', { i: ev.wave }), ev.boss ? 'warn' : 'info');
      ui.announce(ev.boss ? t('toast.boss') : t('toast.wave', { i: ev.wave }));
      break;
    }
    case 'wave-clear': {
      lastWaveBoss = false;
      cue('wave.clear');
      ui.toast(t('toast.waveClear', { i: ev.wave, bonus: ev.bonus }), 'good');
      ui.announce(t('toast.waveClear', { i: ev.wave, bonus: ev.bonus }));
      break;
    }
    case 'tower-build': {
      cue('build');
      haptic('medium');
      ui.toast(t('toast.built', { name: towerName(options.lang, ev.tower) }), 'good');
      break;
    }
    case 'tower-upgrade': {
      cue('upgrade');
      haptic('medium');
      ui.toast(t('toast.upgraded', { name: towerName(options.lang, ev.tower), lv: ev.level }), 'good');
      break;
    }
    case 'tower-sell': {
      cue('sell');
      ui.toast(t('toast.sold', { refund: ev.refund }), 'info');
      break;
    }
    case 'tower-fire': {
      cue(ev.tower);
      break;
    }
    case 'enemy-die': {
      cue('enemy.die');
      break;
    }
    case 'gold': {
      const now = performance.now();
      if (ev.amount >= 10 && now - lastGoldCueAt > 140) {
        lastGoldCueAt = now;
        cue('gold');
      }
      break;
    }
    case 'enemy-leak': {
      cue('leak');
      haptic('error');
      ui.toast(t('toast.leak', { n: ev.leak }), 'warn');
      ui.announce(t('toast.leak', { n: ev.leak }));
      break;
    }
    case 'enemy-heal': {
      const now = performance.now();
      if (now - lastHealToastAt > 5000) {
        lastHealToastAt = now;
        ui.toast(t('toast.heal'), 'warn');
      }
      break;
    }
    case 'victory': {
      cue('victory');
      scheduleResult(520);
      break;
    }
    case 'defeat': {
      cue('defeat');
      scheduleResult(620);
      break;
    }
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// 选塔 / 建塔 / 点格
// ---------------------------------------------------------------------------

function clearSelection(): void {
  selectedType = null;
  selectedTowerId = null;
  scene.setSelection(null, null);
}

function selectTowerType(type: TowerType | null): void {
  if (type && !TOWER_TYPES.includes(type)) return;
  if (selectedType === type) {
    selectedType = null;
  } else {
    selectedType = type;
    selectedTowerId = null;
  }
  scene.setSelection(selectedType, selectedTowerId);
  if (selectedType) {
    const def = TOWER_DEFS[selectedType];
    ui.toast(t('toast.selected', { name: towerName(options.lang, selectedType) }), 'info');
    if (gameState.gold < def.cost) cue('ui.error');
    else cue('ui.tap');
  } else {
    cue('ui.cancel');
  }
  haptic('selection');
}

function selectTowerById(towerId: number): void {
  const tw = gameState.towers.find((x) => x.id === towerId);
  if (!tw) return;
  selectedTowerId = tw.id;
  selectedType = null;
  scene.setSelection(null, selectedTowerId);
  cue('ui.tap');
  haptic('selection');
}

function placementReasonText(reason: string): string {
  switch (reason) {
    case 'gold':
      return t('toast.noGold');
    case 'would_block':
      return t('toast.blocked');
    case 'occupied':
      return t('toast.occupied');
    case 'terrain':
    case 'bounds':
      return t('toast.terrain');
    default:
      return '';
  }
}

function tryBuild(col: number, row: number, type: TowerType | null): { ok: boolean; reason?: string } {
  if (phase !== 'playing' || gameState.phase !== 'playing') return { ok: false, reason: 'not_playing' };
  const tt = type ?? selectedType;
  if (!tt) return { ok: false, reason: 'no_type' };
  const res = buildTower(gameState, col, row, tt);
  if (res.ok) {
    drainEvents();
    return { ok: true };
  }
  const reason = res.reason ?? 'unknown';
  const msg = placementReasonText(reason);
  if (msg) ui.toast(msg, 'warn');
  ui.announce(msg);
  if (reason === 'gold') haptic('error');
  cue('ui.error');
  return { ok: false, reason };
}

function handleCellTap(col: number, row: number): void {
  if (phase !== 'playing' || gameState.phase !== 'playing') return;
  const cell = row * COLS + col;
  const existing = towerAtCell(gameState, cell);
  if (existing) {
    selectTowerById(existing.id);
    return;
  }
  if (selectedType) {
    const r = tryBuild(col, row, selectedType);
    if (r.ok) {
      haptic('light');
    }
    return;
  }
  if (selectedTowerId != null) {
    selectedTowerId = null;
    scene.setSelection(null, null);
    cue('ui.cancel');
  }
}

function onStagePointerDown(e: PointerEvent): void {
  if (phase !== 'playing') return;
  e.preventDefault();
  pointerDown = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
}

function onStagePointerUp(e: PointerEvent): void {
  if (!pointerDown || pointerDown.id !== e.pointerId) return;
  const dx = e.clientX - pointerDown.x;
  const dy = e.clientY - pointerDown.y;
  const dt = performance.now() - pointerDown.t;
  pointerDown = null;
  if (Math.hypot(dx, dy) > 16 || dt > 900) return;
  const rect = appEl.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  handleTapAt(x, y);
}

function handleTapAt(xCss: number, yCss: number): void {
  if (phase !== 'playing') return;
  const cell = scene.pickCell(xCss, yCss);
  if (!cell) {
    if (selectedTowerId != null || selectedType != null) {
      // 点岛外空白区域：取消选中
      clearSelection();
    }
    return;
  }
  handleCellTap(cell.col, cell.row);
}

// ---------------------------------------------------------------------------
// 全屏 / PWA
// ---------------------------------------------------------------------------

function syncFullscreen(on: boolean): void {
  if (on) appEl.dataset.fullscreen = '1';
  else delete appEl.dataset.fullscreen;
  if (ui.isModalOpen() && ui.modalKind() === 'settings') refreshSettingsSheet();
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
  const noSw = location.search.includes('nosw=1') || location.search.includes('probe=1') || location.port === '5177';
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
    ui.renderSettings({ lang: options.lang, options });
  }
}

function openSettings(from: 'menu' | 'pause'): void {
  settingsFrom = from;
  ui.renderSettings({ lang: options.lang, options });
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
  if (phase === 'paused') ui.renderPause({ lang: options.lang, levelName: levelTitle(gameState.levelId), mode: gameState.mode });
  else if (ui.modalKind() === 'settings') refreshSettingsSheet();
  else if (ui.modalKind() === 'howto') ui.renderHowto(options.lang);
  else if (ui.modalKind() === 'credits') ui.renderCredits(options.lang);
  else if (ui.modalKind() === 'levels') ui.renderLevelSelect({ lang: options.lang, progress });
  else if (ui.modalKind() === 'endless') ui.renderEndlessSelect({ lang: options.lang, progress });
  else if (ui.modalKind() === 'daily') {
    const dateKey = localDateKey(new Date());
    ui.renderDaily({ lang: options.lang, progress, dateKey, dailyTheme: getDailySetup(dateKey).theme });
  } else if (ui.modalKind() === 'result' && lastResult) showResultSheetOnly();
  ui.resetHudCache();
}

function showResultSheetOnly(): void {
  const res = lastResult;
  if (!res) return;
  const next = res.mode === 'campaign' ? nextLevelId(res.levelId) : null;
  const vm: ResultVM = {
    lang: options.lang,
    mode: res.mode,
    won: res.won,
    stars: res.stars,
    score: res.score,
    kills: res.kills,
    wavesCleared: res.wavesCleared,
    goldEarned: res.goldEarned,
    lives: res.lives,
    maxLives: res.maxLives,
    newBest: newBestFlag,
    hasNext: Boolean(next && res.won && isLevelUnlocked(progress, next)),
    title: levelTitle(res.levelId),
  };
  ui.renderResult(vm);
}

function closeModalAction(): void {
  const kind = ui.modalKind();
  ui.closeModal();
  if (kind === 'settings' && settingsFrom === 'pause' && phase === 'paused') {
    ui.renderPause({ lang: options.lang, levelName: levelTitle(gameState.levelId), mode: gameState.mode });
    settingsFrom = 'none';
    cue('ui.cancel');
    return;
  }
  settingsFrom = 'none';
  cue('ui.cancel');
  if (kind === 'result' && phase === 'result') {
    // 结算弹层不通过点背景关闭：重新渲染
    showResultSheetOnly();
    return;
  }
  if (phase === 'paused' && kind !== 'pause') {
    ui.renderPause({ lang: options.lang, levelName: levelTitle(gameState.levelId), mode: gameState.mode });
  }
}

// ---------------------------------------------------------------------------
// UI 动作
// ---------------------------------------------------------------------------

function handleAct(act: string, val?: string, id?: string): void {
  void audio?.unlockAndPreload();
  switch (act) {
    case 'menu-campaign': {
      cue('ui.confirm');
      ui.renderLevelSelect({ lang: options.lang, progress });
      break;
    }
    case 'menu-endless': {
      cue('ui.confirm');
      ui.renderEndlessSelect({ lang: options.lang, progress });
      break;
    }
    case 'menu-daily': {
      cue('ui.confirm');
      const dateKey = localDateKey(new Date());
      ui.renderDaily({ lang: options.lang, progress, dateKey, dailyTheme: getDailySetup(dateKey).theme });
      break;
    }
    case 'menu-theme': {
      if (val) chooseMenuTheme(val as ThemeId);
      break;
    }
    case 'menu-settings': {
      cue('ui.tap');
      openSettings('menu');
      break;
    }
    case 'menu-howto': {
      cue('ui.tap');
      ui.renderHowto(options.lang);
      break;
    }
    case 'menu-credits': {
      cue('ui.tap');
      ui.renderCredits(options.lang);
      break;
    }
    case 'menu-fullscreen': {
      toggleFullscreen();
      break;
    }
    case 'sheet-back': {
      closeModalAction();
      break;
    }
    case 'level-pick': {
      if (!val) break;
      if (!isLevelUnlocked(progress, val)) {
        cue('ui.error');
        ui.toast(t('level.lockedHint'), 'warn');
        haptic('error');
        break;
      }
      startRun({ mode: 'campaign', levelId: val });
      break;
    }
    case 'endless-pick': {
      if (!val) break;
      startRun({ mode: 'endless', theme: val as ThemeId });
      break;
    }
    case 'daily-start': {
      startRun({ mode: 'daily', dateKey: localDateKey(new Date()) });
      break;
    }
    case 'hud-pause': {
      if (phase === 'playing') pauseGame();
      else if (phase === 'paused') resumeGame();
      else if (phase === 'menu') enterMenu();
      break;
    }
    case 'hud-speed': {
      if (phase !== 'playing') break;
      gameSpeed = gameSpeed >= 3 ? 1 : gameSpeed + 1;
      cue('ui.toggle');
      haptic('light');
      break;
    }
    case 'hud-start-wave': {
      if (phase !== 'playing' || gameState.wavePhase !== 'prep') break;
      gameState.prepMs = Math.min(gameState.prepMs, 1);
      cue('ui.confirm');
      haptic('light');
      break;
    }
    case 'tower-select': {
      if (val && (TOWER_TYPES as readonly string[]).includes(val)) selectTowerType(val as TowerType);
      break;
    }
    case 'tower-deselect': {
      clearSelection();
      cue('ui.cancel');
      break;
    }
    case 'tower-upgrade': {
      const tid = id ? Number(id) : selectedTowerId;
      if (tid == null || Number.isNaN(tid)) break;
      const r = upgradeTower(gameState, tid);
      if (r.ok) {
        drainEvents();
      } else if (r.reason === 'gold') {
        ui.toast(t('toast.noGold'), 'warn');
        cue('ui.error');
        haptic('error');
      } else if (r.reason === 'max') {
        ui.toast(t('panel.max'), 'info');
        cue('ui.error');
      }
      break;
    }
    case 'tower-sell': {
      const tid = id ? Number(id) : selectedTowerId;
      if (tid == null || Number.isNaN(tid)) break;
      const r = sellTower(gameState, tid);
      if (r.ok) {
        drainEvents();
        selectedTowerId = null;
        scene.setSelection(selectedType, null);
        haptic('light');
      }
      break;
    }
    case 'pause-resume': {
      resumeGame();
      break;
    }
    case 'pause-restart': {
      restartRun();
      break;
    }
    case 'pause-settings': {
      cue('ui.tap');
      openSettings('pause');
      break;
    }
    case 'pause-menu': {
      goMenuFromPause();
      break;
    }
    case 'set-quality': {
      if (!val) break;
      applyQuality(val as QualitySetting);
      cue('ui.toggle');
      haptic('light');
      refreshSettingsSheet();
      break;
    }
    case 'set-lang': {
      if (val !== 'zh' && val !== 'en') break;
      options.lang = val as Lang;
      saveOptions(storage, options);
      cue('ui.toggle');
      refreshLangUI();
      break;
    }
    case 'set-haptics': {
      options.haptics = val !== '0';
      saveOptions(storage, options);
      refreshSettingsSheet();
      cue('ui.toggle');
      haptic('light');
      break;
    }
    case 'result-retry': {
      restartRun();
      break;
    }
    case 'result-next': {
      const res = lastResult;
      if (!res) break;
      const next = res.mode === 'campaign' ? nextLevelId(res.levelId) : null;
      if (next && isLevelUnlocked(progress, next)) {
        startRun({ mode: 'campaign', levelId: next });
      } else {
        enterMenu();
      }
      break;
    }
    case 'result-menu': {
      cue('ui.tap');
      enterMenu();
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
    if (ui.isModalOpen() && ui.modalKind() !== 'result') closeModalAction();
    else if (phase === 'playing') pauseGame();
    else if (phase === 'paused') resumeGame();
    return;
  }
  if (phase !== 'playing') return;
  if (e.key >= '1' && e.key <= '5') {
    const type = TOWER_TYPES[Number(e.key) - 1];
    if (type) selectTowerType(type);
  } else if (e.code === 'Space') {
    e.preventDefault();
    gameState.prepMs = Math.min(gameState.prepMs, 1);
    if (gameState.wavePhase !== 'prep') pauseGame();
  } else if (e.key === 's' || e.key === 'S') {
    handleAct('hud-speed');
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
    if (autoMode && gameState.phase === 'playing') {
      autoTimer += dtMs;
      if (autoTimer >= 130) {
        autoTimer = 0;
        const a = autoDecide(gameState);
        if (a) {
          if (a.kind === 'build' && a.col != null && a.row != null && a.towerType) buildTower(gameState, a.col, a.row, a.towerType);
          else if (a.kind === 'upgrade' && a.towerId != null) upgradeTower(gameState, a.towerId);
        }
        if (gameState.wavePhase === 'prep' && gameState.prepMs > 500) gameState.prepMs = 500;
      }
    }
    if (options.fastPrep && gameState.wavePhase === 'prep' && gameState.prepMs > 900) gameState.prepMs = 900;
    if (gameState.phase === 'playing') {
      stepTd(gameState, dtMs * gameSpeed);
    }
    drainEvents();
    if (gameState.phase !== 'playing' && !pendingResultTimer && !resultRecorded) {
      scheduleResult(480);
    }
  }

  const showHud = phase === 'playing' || phase === 'paused' || phase === 'result';
  try {
    scene.sync(phase === 'playing' || phase === 'paused' || phase === 'result' ? gameState : null, dtSec, {
      reducedMotion,
      menu: phase === 'menu' || phase === 'boot',
    });
    if (stage) {
      stage.render(now);
      if (!GOVERNOR_DISABLED) {
        const q = stage.reportFrameMs(dtMs);
        if (q !== lastQualityKey) {
          lastQualityKey = q;
          syncQualityDataset();
          scene.onQualityChanged();
        }
      }
    }
  } catch (err) {
    if (errors.length < 20) errors.push(`frame: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (showHud) {
    ui.updateHud(buildHudVM());
    ui.renderShop(buildShopVM());
    const panel = phase === 'playing' || phase === 'paused' ? buildTowerPanelVM() : null;
    ui.showTowerPanel(panel);
  }
  syncDatasets();
}

// ---------------------------------------------------------------------------
// 调试 API（验收脚本 / 截图 / Studio e2e）
// ---------------------------------------------------------------------------

function debugState(): Record<string, unknown> {
  const sum = tdSummary(gameState);
  return {
    ...sum,
    phase,
    appPhase: phase,
    dailyKey: gameState.dailyKey,
    score: liveScore(gameState),
    stars: gameState.result?.stars ?? 0,
    selectedType,
    selectedTowerId,
    speed: gameSpeed,
    paused: phase === 'paused',
    autoMode,
  };
}

function debugTapCell(col: number, row: number): Record<string, unknown> {
  const c = clamp(Math.floor(col), 0, COLS - 1);
  const r = clamp(Math.floor(row), 0, 7);
  handleCellTap(c, r);
  return { ok: true, state: debugState() };
}

function debugBuildCell(col: number, row: number, type: TowerType): Record<string, unknown> {
  const res = buildTower(gameState, Math.floor(col), Math.floor(row), type);
  if (res.ok) drainEvents();
  return { ok: res.ok, reason: res.reason ?? null, towerId: res.tower?.id ?? null };
}

function debugStart(mode: TdMode, opts: { levelId?: string; theme?: ThemeId; dateKey?: string; seed?: number } = {}): boolean {
  startRun({ mode, ...opts });
  return phase === 'playing';
}

const debug = {
  version: VERSION,
  ready: false,
  errors,
  getState: debugState,
  get levels() {
    return LEVELS.map((l) => ({
      id: l.id,
      theme: l.theme,
      chapter: l.chapter,
      name: l.nameZh,
      nameEn: l.nameEn,
      waves: l.waves.length,
      unlocked: isLevelUnlocked(progress, l.id),
      best: progress.levels[l.id] ?? null,
    }));
  },
  get modes() {
    return ['campaign', 'endless', 'daily'];
  },
  get progress() {
    return clone(progress);
  },
  get allCleared() {
    return allCleared(progress);
  },
  start: debugStart,
  startCampaign(levelId = 'grass-1'): boolean {
    return debugStart('campaign', { levelId });
  },
  startEndless(theme: ThemeId = 'grass'): boolean {
    return debugStart('endless', { theme });
  },
  startDaily(dateKey?: string): boolean {
    return debugStart('daily', { dateKey: dateKey ?? localDateKey(new Date()) });
  },
  setTheme(theme: ThemeId): boolean {
    if (!THEME_IDS.includes(theme)) return false;
    if (phase === 'menu') chooseMenuTheme(theme);
    return true;
  },
  setSpeed(n: number): number {
    gameSpeed = clamp(Math.round(Number(n) || 1), 1, 3);
    return gameSpeed;
  },
  getSpeed(): number {
    return gameSpeed;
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
  tapCell: debugTapCell,
  buildCell: debugBuildCell,
  upgrade(towerId?: number): Record<string, unknown> {
    const id = towerId ?? selectedTowerId;
    if (id == null) return { ok: false, reason: 'none' };
    const r = upgradeTower(gameState, id);
    if (r.ok) drainEvents();
    return r as unknown as Record<string, unknown>;
  },
  sell(towerId?: number): Record<string, unknown> {
    const id = towerId ?? selectedTowerId;
    if (id == null) return { ok: false, reason: 'none' };
    const r = sellTower(gameState, id);
    if (r.ok) drainEvents();
    return r as unknown as Record<string, unknown>;
  },
  selectTowerType(type: TowerType | null): boolean {
    if (type != null && !TOWER_TYPES.includes(type)) return false;
    selectTowerType(type);
    return true;
  },
  selectTower(towerId: number): boolean {
    selectTowerById(towerId);
    return selectedTowerId === towerId;
  },
  startWaveNow(): boolean {
    if (phase !== 'playing' || gameState.wavePhase !== 'prep') return false;
    gameState.prepMs = 1;
    return true;
  },
  autoPlay(on = true): boolean {
    autoMode = !!on;
    return autoMode;
  },
  autoStep(ms = 60000): Record<string, unknown> {
    // 同步推进自动演示（快进不渲染中间帧；用于离线验收）
    const r = autoPlay(gameState, ms, 50);
    drainEvents();
    if (gameState.result) {
      if (pendingResultTimer) {
        clearTimeout(pendingResultTimer);
        pendingResultTimer = 0;
      }
      showResultNow();
    }
    return r as unknown as Record<string, unknown>;
  },
  skipToResult(): TdResult | null {
    return forceResultNow();
  },
  finishWith(reason: 'victory' | 'defeat' | 'quit'): TdResult | null {
    if (phase !== 'playing' && phase !== 'paused') return lastResult;
    autoMode = false;
    finishTd(gameState, reason);
    drainEvents();
    if (pendingResultTimer) {
      clearTimeout(pendingResultTimer);
      pendingResultTimer = 0;
    }
    showResultNow();
    return gameState.result;
  },
  skipWave(): void {
    if (phase === 'playing' && gameState.wavePhase === 'prep') gameState.prepMs = 1;
  },
  sceneInfo: () => scene.info(),
  isReducedMotion: () => reducedMotion,
  stageStats: () => scene.stageStats(),
  frameReport: () => scene.frameReport(),
  selectionInfo: () => scene.selectionInfo(),
  get fullscreen() {
    return platform.fullscreen.isFullscreen;
  },
  toggleFullscreen,
  setQuality(setting: QualitySetting): string {
    applyQuality(setting);
    return stage.qualityPreset.key;
  },
  getAudioInfo: () => audio.director.describe(),
  settlementInfo: () => (lastResult ? { ...lastResult, newBest: newBestFlag } : null),
  hittestCell(col: number, row: number): { x: number; y: number } {
    const w = cellToWorld(col, row);
    const p = scene.worldToView(w.x, 0.02, w.z);
    return { x: p.x, y: p.y };
  },
  get dailyKey(): string {
    return localDateKey(new Date());
  },
  get phase(): string {
    return phase;
  },
  get dailyWaves(): number {
    return DAILY_WAVES;
  },
  get enemyTypes(): readonly EnemyType[] {
    return ENEMY_MODEL_IDS;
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
  /** 开发/截图用：从主题贴图 URL 读取已绑定清单 */
  textures(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const th of THEME_IDS) {
      out[th] = THEME_TEXTURES[th].groundBase;
    }
    return out;
  },
};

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
  ui = new AppUI(uiRootEl, handleAct);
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
      theme: 'cream',
      stylePack: 'natural',
      rig: 'follow',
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
      setBootProgress(0.1 + p.ratio * 0.8, `${t('boot.assets')} ${p.loaded}/${p.total}`);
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
    scene = new TdScene(stage, {
      env: { grass: glb('env-grass').scene, snow: glb('env-snow').scene, lava: glb('env-lava').scene },
      towers: { arrow: glb('tower-arrow').scene, cannon: glb('tower-cannon').scene, frost: glb('tower-frost').scene, tesla: glb('tower-tesla').scene, flame: glb('tower-flame').scene },
      enemies: {
        slime: glb('enemy-slime').scene,
        runner: glb('enemy-runner').scene,
        brute: glb('enemy-brute').scene,
        shield: glb('enemy-shield').scene,
        wisp: glb('enemy-wisp').scene,
        splitter: glb('enemy-splitter').scene,
        shaman: glb('enemy-shaman').scene,
        titan: glb('enemy-titan').scene,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, translate(options.lang, 'error.boot', { msg }));
    errors.push(`scene: ${msg}`);
    return;
  }
  setBootProgress(0.93, t('boot.loading'));
  await stage.environmentReady.catch(() => undefined);
  resizeNow();
  scene.onQualityChanged();
  updateViewReport();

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
  stageLayerEl.addEventListener('pointerup', onStagePointerUp, { passive: false });
  stageLayerEl.addEventListener('pointercancel', () => {
    pointerDown = null;
  });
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
  (window as unknown as { __td3d?: typeof debug }).__td3d = debug;
  (window as unknown as { __GAME_DESTROY__?: () => void }).__GAME_DESTROY__ = shutdown;
  (window as unknown as { __G3D_DESTROY__?: () => void }).__G3D_DESTROY__ = shutdown;
  appEl.dataset.ready = '1';
  enterMenu();

  const shortcut = new URLSearchParams(location.search).get('start');
  if (shortcut === 'campaign') {
    startRun({ mode: 'campaign', levelId: 'grass-1' });
  } else if (shortcut === 'endless') {
    startRun({ mode: 'endless', theme: (new URLSearchParams(location.search).get('theme') as ThemeId) || 'grass' });
  } else if (shortcut === 'daily') {
    startRun({ mode: 'daily', dateKey: localDateKey(new Date()) });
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