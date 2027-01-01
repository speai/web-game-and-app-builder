// 房间装扮（room-decor · Cozy Room）旗舰 16 主入口：
// 启动加载（38 个原创 Blender GLB + 壁纸/地板贴图 + 3 首原创 BGM 与 16 个音效）
// → 主菜单（三模式：自由装修 / 主题任务 / 每日挑战，3D 观赏样板间随模式换肤）
// → 装修（点家具卡 → 格子吸附幽灵 → 落下；选中可旋转/换色/删除；装修面板换壁纸/地板/昼夜；目标面板；六维评分；分享码；3D 拍照）
// → 主题达成结算（1–3 星）。玩法 / 评分 / 存档 / 分享码编解码全部在 @games3d/kernel-room-decor；
// 3D 只经 scene.ts；UI 只经 ui.ts；音频只经 audio.ts。

import './style.css';
import { AssetLoader3D, createStage3D, type LoadedAsset, type LoadedGlb, type Stage3D } from '@games3d/render';
import { createAppFeel, createPlatform, type AppFeel, type WebPlatform } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  ROOM_ITEMS,
  ROOM_ITEM_MAP,
  ROOM_TASKS,
  canPlace,
  clearItems,
  createRoomState,
  currentTask,
  dailyKeyFor,
  dailyTaskFor,
  deserializeSave,
  encodeShareCode,
  evaluateRoom,
  findItem,
  footprintOf,
  goalLabel,
  moveItem,
  parseShareCode,
  placeItem,
  redo,
  removeItem,
  resetRoom,
  rotateItem,
  roomTask,
  selectItem,
  serializeSave,
  setFlooring,
  setItemColor,
  setTime,
  setWallpaper,
  startDaily,
  startFree as kernelStartFree,
  startTask,
  starterRoom,
  toggleTime,
  totalBudgetSpent,
  undo,
  type ItemDef,
  type RoomMode,
  type RoomState,
  type TimeOfDay,
} from '@games3d/kernel-room-decor';
import { RoomAudio } from './audio.js';
import { translate } from './i18n.js';
import {
  CUE_FILES,
  DEFAULT_OPTIONS,
  MODEL_IDS,
  SAVE_KEY,
  artTextureUrl,
  bgmForWallpaper,
  flooringName,
  itemName,
  loadOptions,
  loadProgress,
  mergeWhitelabelOptions,
  modelUrl,
  recordRun,
  saveOptions,
  saveProgress,
  wallpaperName,
  type CueName,
  type GameOptions,
  type ProgressRecord,
} from './options.js';
import { RoomScene } from './scene.js';
import { RoomUI, type GoallessRow, type MenuModel, type PlayModel, type TaskRow } from './ui.js';

const VERSION = '1.1.0';
const wl = createWhitelabelRuntime('room-decor');
const selectedBgmUrl = wl.config?.assets?.bgm ? './assets/audio/bgm/studio-selected.mp3' : null;
const QS = new URLSearchParams(location.search);
const GOVERNOR_DISABLED = QS.get('governor') === '0';
const CAPTURE = QS.get('capture') === '1' || QS.has('capture');

type AppPhase = 'boot' | 'menu' | 'playing';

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
let ui: RoomUI;
let audio: RoomAudio;
let haptics: Haptics;
let stage: Stage3D;
let scene: RoomScene;
let options: GameOptions = { ...DEFAULT_OPTIONS };
let progress: ProgressRecord;
let reducedMotion = false;

let menuMode: RoomMode = 'free';
let savedState: RoomState | null = null;
let state: RoomState | null = null;

let placing: { itemId: string; rot: number; color: number } | null = null;
let ghostCell: { kind: 'floor'; x: number; z: number } | { kind: 'wall'; x: number; tier: number } | null = null;
let ghostValid = false;
let selectedUid: number | null = null;
let category: PlayModel['category'] = 'all';
let goalsOpen = false;

// 本次装修会话的结算记录（避免重复弹结算）
let awardBestScore = 0;
let awardTaskKey = '';
let pendingResultTimer = 0;

let viewW = 390;
let viewH = 844;
let viewShift = 0;
let resizeQueued = false;
let lastFrameTime = 0;
let rafId = 0;
let loopStarted = false;
let frameTick = 0;
let lastQualityKey = '';
let autoQualityNotified = false;

const cueLog: string[] = [];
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

function todayKey(): string {
  return dailyKeyFor(new Date());
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function haptic(cue: HapticCue): void {
  try {
    haptics?.trigger(cue);
  } catch {
    /* ignore */
  }
}

function playCue(cue: CueName, opts: { vol?: number; rate?: number; throttleMs?: number } = {}): void {
  cueLog.push(cue);
  if (cueLog.length > 120) cueLog.shift();
  try {
    audio?.playCue(cue, opts);
  } catch {
    /* ignore */
  }
}

function guardedVibrate(pattern: readonly number[], _cue?: HapticCue): boolean {
  hapticLog.push([...pattern]);
  if (hapticLog.length > 80) hapticLog.shift();
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
  const activation = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation;
  if (activation && activation.hasBeenActive === false) return false;
  try {
    return navigator.vibrate([...pattern]);
  } catch {
    return false;
  }
}

function unlockAudio(): void {
  if (!audio) return;
  void audio.unlock().then((ok) => {
    if (ok && phase === 'menu') refreshMenuBgm();
  });
  if (options.haptics) {
    /* 触感只随动作触发 */
  }
}

function setBootProgress(ratio: number, status: string): void {
  const pct = `${Math.round(clamp(ratio, 0, 1) * 100)}%`;
  if (bootBarEl) bootBarEl.style.width = pct;
  if (bootStatusEl) bootStatusEl.textContent = status;
}

function queueResize(): void {
  if (destroyed || resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    resizeNow();
  });
}

function readSafeArea(): { top: number; right: number; bottom: number; left: number } {
  try {
    const cs = getComputedStyle(document.documentElement);
    const px = (name: string): number => Number.parseFloat(cs.getPropertyValue(name)) || 0;
    return { top: px('--safe-top'), right: px('--safe-right'), bottom: px('--safe-bottom'), left: px('--safe-left') };
  } catch {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
}

function computeViewShift(p: AppPhase): number {
  const portrait = viewH >= viewW;
  const shortLandscape = !portrait && viewH <= 520;
  if (p === 'playing') return portrait ? -0.055 : shortLandscape ? 0.075 : 0.02;
  if (portrait) return viewH < 640 ? 0.1 : 0.045;
  return 0.025;
}

function resizeNow(): void {
  resizeQueued = false;
  viewW = Math.max(1, appEl.clientWidth || window.innerWidth);
  viewH = Math.max(1, appEl.clientHeight || window.innerHeight);
  if (stage) stage.resize(viewW, viewH, readSafeArea());
  if (scene) {
    viewShift = computeViewShift(phase);
    scene.resize(viewW, viewH);
    scene.setViewShift(viewShift);
  }
  updateViewReport();
}

function updateViewReport(): void {
  if (!scene) return;
  try {
    const r = scene.layoutReport(phase === 'playing');
    appEl.dataset.vfit = r.fits ? 'ok' : 'fail';
    appEl.dataset.vframe = `${r.left},${r.top},${r.right},${r.bottom}`;
  } catch {
    /* ignore */
  }
}

function qualityLabel(q: string): string {
  if (q === 'ultra') return translate('zh', 'settings.qualityUltra');
  if (q === 'high') return translate('zh', 'settings.qualityHigh');
  if (q === 'smooth') return translate('zh', 'settings.qualitySmooth');
  return q;
}

function syncQualityDataset(override?: string): void {
  if (!stage) return;
  const st = stage.getStats();
  const key = override ?? st.quality;
  appEl.dataset.quality = key;
  appEl.dataset.dpr = String(st.dpr);
  appEl.dataset.postfx = key === 'smooth' ? '0' : '1';
  lastQualityKey = key;
}

function syncDatasets(): void {
  const set = (key: string, val: string): void => {
    if (appEl.dataset[key] !== val) appEl.dataset[key] = val;
  };
  set('mode', state?.mode ?? menuMode);
  set('lang', options.lang);
  if (!state) {
    syncPreviewDatasets();
    delete appEl.dataset.items;
    delete appEl.dataset.score;
    delete appEl.dataset.stars;
    delete appEl.dataset.time;
    delete appEl.dataset.wallpaper;
    delete appEl.dataset.flooring;
    return;
  }
  const ev = evaluateRoom(state);
  set('time', state.time);
  set('wallpaper', String(state.wallpaper));
  set('flooring', String(state.flooring));
  set('items', String(state.items.length));
  set('score', String(ev.score));
  set('stars', String(ev.stars));
  set('spent', String(ev.spent));
  set('budget', String(ev.budget));
  set('goalsDone', `${ev.goals.filter((g) => g.done).length}/${ev.goals.length}`);
  set('placing', placing?.itemId ?? '');
  set('selected', selectedUid === null ? '' : String(selectedUid));
  set('modal', ui?.modalKind() ?? '');
  set('postfx', appEl.dataset.postfx ?? '');
}

function syncPreviewDatasets(): void {
  // 菜单观赏状态的 data-* 由 applyMenuShowcase 写入
}

// ---------------------------------------------------------------------------
// 阶段切换
// ---------------------------------------------------------------------------

function setPhase(p: AppPhase): void {
  if (destroyed) return;
  phase = p;
  appEl.dataset.phase = p;
  if (p === 'playing') appEl.dataset.playing = '1';
  else delete appEl.dataset.playing;
  if (scene) scene.setInteractMode(p === 'playing' ? 'play' : 'menu');
  viewShift = computeViewShift(p);
  if (scene) scene.setViewShift(viewShift);
  updateViewReport();
}

// ---------------------------------------------------------------------------
// 存档 / 菜单
// ---------------------------------------------------------------------------

function loadSaved(): RoomState | null {
  try {
    const raw = storage.getString(SAVE_KEY);
    if (!raw) return null;
    const s = deserializeSave(raw);
    if (!s) return null;
    if (s.mode === 'daily') return null; // 每日挑战不跨天恢复
    return s;
  } catch {
    return null;
  }
}

function persistSave(): void {
  if (!state) return;
  if (state.mode === 'daily') return;
  try {
    storage.setString(SAVE_KEY, serializeSave(state));
  } catch {
    /* ignore */
  }
}

function previewStateFor(mode: RoomMode): RoomState {
  const base = savedState?.mode === 'free' && savedState.items.length > 0 ? savedState : starterRoom();
  if (mode === 'free') return base;
  const task = mode === 'daily' ? dailyTaskFor(todayKey()) : ROOM_TASKS[0]!;
  return { ...base, wallpaper: task.wallpaper, flooring: task.flooring, time: task.time, items: base.items.map((p) => ({ ...p })) };
}

function applyMenuShowcase(): void {
  if (!scene) return;
  const show = savedState?.mode === 'free' && savedState.items.length > 0 ? savedState : options.starter || menuMode !== 'free' ? previewStateFor(menuMode) : null;
  if (show) {
    scene.sync(show);
    appEl.dataset.previewWallpaper = String(show.wallpaper);
    appEl.dataset.previewFlooring = String(show.flooring);
    appEl.dataset.previewTime = show.time;
  } else {
    scene.sync(createRoomState('free'));
  }
  refreshMenuBgm();
}

function buildMenuModel(): MenuModel {
  const key = todayKey();
  const daily = dailyTaskFor(key);
  const dailyBest = progress.daily.dayKey === key ? progress.daily : null;
  const stars = Object.values(progress.tasks).reduce((a, v) => a + v.stars, 0);
  return {
    lang: options.lang,
    mode: menuMode,
    brandTitle: t('brand.title'),
    brandSub: t('brand.sub'),
    freeBest: progress.freeBest,
    daily: {
      taskName: options.lang === 'en' ? daily.titleEn : daily.title,
      best: dailyBest?.best ?? 0,
      stars: dailyBest?.stars ?? 0,
    },
    taskStarsTotal: stars,
    taskMaxStars: ROOM_TASKS.length * 3,
    taskBestCount: Object.keys(progress.tasks).length,
    dailyKey: key,
    hasInstall: Boolean(appFeel?.state().install === 'available'),
  };
}

function refreshMenu(): void {
  ui.renderMenu(buildMenuModel());
  syncDatasets();
}

function refreshMenuBgm(): void {
  if (!audio || !scene) return;
  const wp = scene.getWallpaper();
  audio.playBgm(bgmForWallpaper(wp), 0.42);
}

function enterMenu(): void {
  state = null;
  placing = null;
  selectedUid = null;
  ghostCell = null;
  goalsOpen = false;
  if (pendingResultTimer) {
    window.clearTimeout(pendingResultTimer);
    pendingResultTimer = 0;
  }
  ui.closeModal();
  ui.clearToasts();
  if (scene) {
    scene.setPlacing(null);
    scene.setSelected(null);
  }
  if (audio) audio.stopBgm(0.35);
  uiRootEl.classList.remove('is-playing');
  setPhase('menu');
  applyMenuShowcase();
  refreshMenu();
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => refreshMenuBgm());
}

// ---------------------------------------------------------------------------
// 装修流程
// ---------------------------------------------------------------------------

function enterPlay(): void {
  if (!state) return;
  const s = state;
  selectedUid = null;
  placing = null;
  ghostCell = null;
  goalsOpen = false;
  category = 'all';
  awardBestScore = 0;
  awardTaskKey = `${s.mode}:${s.taskId ?? s.dayKey ?? ''}`;
  if (pendingResultTimer) {
    window.clearTimeout(pendingResultTimer);
    pendingResultTimer = 0;
  }
  ui.closeModal();
  ui.clearToasts();
  uiRootEl.classList.add('is-playing');
  setPhase('playing');
  scene.setSelected(null);
  scene.setPlacing(null);
  scene.sync(s);
  ui.renderPlay(buildPlayModel());
  resizeNow();
  syncDatasets();
  refreshPlayBgm();
  persistSave();
  announcePlayStart();
  refreshPlay();
}

function announcePlayStart(): void {
  if (!state) return;
  const lang = options.lang;
  if (state.mode === 'task') {
    const task = currentTask(state);
    if (task) ui.toast(t('toast.taskStarted', { name: lang === 'en' ? task.titleEn : task.title }), 'info');
  } else if (state.mode === 'daily') {
    const task = currentTask(state);
    if (task) ui.toast(t('toast.dailyStarted', { name: lang === 'en' ? task.titleEn : task.title }), 'info');
  }
}

function refreshPlayBgm(): void {
  if (!state || !audio) return;
  audio.playBgm(bgmForWallpaper(state.wallpaper), 0.4);
}

function startFree(keepLayout = true): void {
  let s: RoomState;
  if (keepLayout && state) {
    s = state;
    kernelStartFree(s, true);
  } else if (savedState && savedState.mode === 'free') {
    s = savedState;
    kernelStartFree(s, true);
  } else {
    s = options.starter ? starterRoom() : createRoomState('free');
    kernelStartFree(s, true);
  }
  state = s;
  enterPlay();
}

function startTaskMode(taskId: string): boolean {
  const task = roomTask(taskId);
  if (!task) {
    ui.toast(t('toast.notask'), 'warn');
    return false;
  }
  const s = createRoomState('free');
  const started = startTask(s, taskId);
  if (!started) {
    ui.toast(t('toast.notask'), 'warn');
    return false;
  }
  state = s;
  enterPlay();
  return true;
}

function startDailyMode(dayKey = todayKey()): void {
  const s = createRoomState('free');
  startDaily(s, dayKey);
  state = s;
  enterPlay();
}

function leaveToMenu(): void {
  if (state && state.mode !== 'daily') {
    const ev = evaluateRoom(state);
    if (ev.score > 0) {
      const res = recordRun(progress, { mode: state.mode, taskId: state.taskId, dayKey: state.dayKey, score: ev.score, stars: ev.stars });
      void res;
      saveProgress(storage, progress);
    }
  }
  savedState = loadSaved();
  enterMenu();
  playCue('ui-cancel', { vol: 0.6 });
}

// ---------------------------------------------------------------------------
// PlayModel / 结算
// ---------------------------------------------------------------------------

function buildPlayModel(): PlayModel {
  const s = state!;
  const lang = options.lang;
  const ev = evaluateRoom(s);
  const task = currentTask(s);
  let title = t('hud.free');
  if (s.mode === 'task' && task) title = lang === 'en' ? task.titleEn : task.title;
  else if (s.mode === 'daily' && task) title = `${t('hud.daily')} · ${lang === 'en' ? task.titleEn : task.title}`;
  const subtitle = s.mode === 'free' ? `${s.items.length} ${t('tasks.items', { n: s.items.length }).split(' ').slice(-1)[0] ?? ''}` : s.mode === 'daily' ? (task ? (lang === 'en' ? task.descEn : task.desc) : '') : (task ? (lang === 'en' ? task.descEn : task.desc) : '');
  const goals: GoallessRow[] = ev.goals.map((g) => ({ label: goalLabel(g.goal, lang), have: g.have, need: g.need, done: g.done }));
  const sel = selectedUid !== null ? findItem(s, selectedUid) : null;
  const selDef = sel ? ROOM_ITEM_MAP[sel.itemId] : null;
  const placeDef = placing ? ROOM_ITEM_MAP[placing.itemId] : null;
  return {
    lang,
    mode: s.mode,
    title,
    subtitle: s.mode === 'free' ? `${s.items.length} ${lang === 'en' ? 'items' : '件家具'}` : subtitle,
    score: ev.score,
    stars: ev.stars,
    spent: ev.spent,
    budget: ev.budget > 0 ? ev.budget : null,
    overBudget: ev.overBudget,
    canUndo: s.undoStack.length > 0,
    canRedo: s.redoStack.length > 0,
    time: s.time,
    placing: placing && placeDef ? { itemId: placing.itemId, def: placeDef, rot: placing.rot, color: placing.color } : null,
    selected: sel && selDef ? { uid: String(sel.uid), def: selDef, color: sel.color } : null,
    category,
    goals,
    goalsOpen,
    traySig: `${lang}|${options.lang}|${s.mode}`,
  };
}

function refreshPlay(): void {
  if (!state || phase !== 'playing') return;
  ui.updatePlay(buildPlayModel());
  syncDatasets();
}

/** 每次状态修改后的统一收尾：同步 3D → 自动保存 → 刷新 UI → 主题达成检查。 */
function afterMutate(opts: { checkResult?: boolean } = {}): void {
  if (!state) return;
  scene.sync(state);
  persistSave();
  refreshPlay();
  if (opts.checkResult !== false) checkTaskResult();
}

function checkTaskResult(): void {
  if (!state || state.mode === 'free' || phase !== 'playing') return;
  const ev = evaluateRoom(state);
  if (!ev.passed || ev.stars < 1) return;
  if (ev.score <= awardBestScore) return;
  const task = currentTask(state);
  if (!task) return;
  const key = `${state.mode}:${state.taskId ?? state.dayKey ?? ''}`;
  if (key !== awardTaskKey) {
    awardTaskKey = key;
    awardBestScore = 0;
  }
  const prevScore = awardBestScore;
  awardBestScore = ev.score;
  const res = recordRun(progress, { mode: state.mode, taskId: state.taskId, dayKey: state.dayKey, score: ev.score, stars: ev.stars });
  saveProgress(storage, progress);
  if (res.newBest && prevScore === 0) playCue('task-complete', { vol: 0.8 });
  else playCue('star', { vol: 0.8 });
  haptic('success');
  if (pendingResultTimer) window.clearTimeout(pendingResultTimer);
  const snapshot = { mode: state.mode, taskName: options.lang === 'en' ? task.titleEn : task.title, ev, newBest: res.newBest };
  pendingResultTimer = window.setTimeout(() => {
    pendingResultTimer = 0;
    if (destroyed || phase !== 'playing' || !state) return;
    if (ui.modalKind() === 'result') return;
    ui.openResult(options.lang, snapshot);
    syncDatasets();
  }, 520);
}

// ---------------------------------------------------------------------------
// 幽灵放置
// ---------------------------------------------------------------------------

function findDefaultGhostCell(def: ItemDef): typeof ghostCell {
  if (!state) return null;
  if (def.slot === 'wall') {
    const tier = def.tier ?? 0;
    const order = [1, 2, 3, 4, 0, 5];
    for (const x of order) {
      if (x + def.w > 6) continue;
      if (canPlace(state, def.id, x, tier, 0).ok) return { kind: 'wall', x, tier };
    }
    return null;
  }
  for (let dz = 0; dz < 4; dz += 1) {
    for (let dx = 0; dx < 5; dx += 1) {
      const cands: [number, number][] = [
        [2 + dx, 1 + dz],
        [2 - dx, 1 + dz],
        [2 + dx, 2 + dz],
        [2 - dx, 2 + dz],
      ];
      for (const [x, z] of cands) {
        if (x < 0 || z < 0 || x >= 6 || z >= 5) continue;
        if (canPlace(state, def.id, x, z, placing?.rot ?? 0).ok) return { kind: 'floor', x, z };
      }
    }
  }
  return null;
}

function refreshGhost(): void {
  if (!placing || !state) {
    scene.setPlacing(null);
    return;
  }
  const def = ROOM_ITEM_MAP[placing.itemId];
  if (!def) return;
  scene.setPlacing({ itemId: placing.itemId, rot: placing.rot, color: placing.color });
  if (!ghostCell) {
    const defCell = findDefaultGhostCell(def);
    ghostCell = defCell;
  }
  if (!ghostCell) {
    ghostValid = false;
    scene.setPlacingCell(null, false, placing);
    return;
  }
  const ok = ghostCell.kind === 'wall' ? canPlace(state, placing.itemId, ghostCell.x, ghostCell.tier, 0).ok : canPlace(state, placing.itemId, ghostCell.x, ghostCell.z, placing.rot).ok;
  ghostValid = ok;
  scene.setPlacingCell(ghostCell, ok, placing);
}

function updateGhostFromPoint(clientX: number, clientY: number): void {
  if (!placing || !state) return;
  const def = ROOM_ITEM_MAP[placing.itemId];
  if (!def) return;
  const pick = scene.pickAt(clientX, clientY);
  if (!pick) return;
  if (def.slot === 'wall') {
    if (!pick.wall) return;
    const tier = def.tier ?? pick.wall.tier;
    const x = clamp(pick.wall.x, 0, 6 - def.w);
    ghostCell = { kind: 'wall', x, tier };
  } else {
    let cell = pick.floor;
    if (!cell) {
      // 点到家具或墙面时，用家具脚下 / 房间中心兜底
      return;
    }
    const fp = footprintOf(def, placing.rot);
    const x = clamp(cell.x, 0, 6 - fp.w);
    const z = clamp(cell.z, 0, 5 - fp.d);
    ghostCell = { kind: 'floor', x, z };
  }
  refreshGhost();
}

function cancelPlacing(cue: CueName | null = 'ui-cancel'): void {
  if (!placing) return;
  placing = null;
  ghostCell = null;
  ghostValid = false;
  scene.setPlacing(null);
  if (cue) playCue(cue, { vol: 0.55 });
  refreshPlay();
}

function failReasonKey(reason: string | undefined): string {
  if (reason === 'bounds') return 'toast.bounds';
  if (reason === 'blocked') return 'toast.blocked';
  if (reason === 'limit') return 'toast.limit';
  return 'toast.unknown';
}

function placeOneAt(itemId: string, x: number, z: number, rot: number, color: number, cue = true): boolean {
  if (!state) return false;
  const res = placeItem(state, itemId, x, z, rot, color);
  if (!res.ok) {
    if (cue) {
      playCue('error', { vol: 0.7 });
      haptic('warning');
      ui.toast(t(failReasonKey(res.reason)), 'warn');
    }
    return false;
  }
  return true;
}

function tryPlaceAtGhost(): void {
  if (!placing || !state || !ghostCell) return;
  const def = ROOM_ITEM_MAP[placing.itemId];
  if (!def) return;
  if (state.items.length >= 40) {
    playCue('error', { vol: 0.7 });
    haptic('warning');
    ui.toast(t('toast.max'), 'warn');
    return;
  }
  const res = ghostCell.kind === 'wall' ? placeItem(state, placing.itemId, ghostCell.x, ghostCell.tier, 0, placing.color) : placeItem(state, placing.itemId, ghostCell.x, ghostCell.z, placing.rot, placing.color);
  if (!res.ok) {
    playCue('error', { vol: 0.7 });
    haptic('warning');
    ui.toast(t(failReasonKey(res.reason)), 'warn');
    return;
  }
  playCue('place', { vol: 0.85 });
  haptic('light');
  selectedUid = null;
  scene.setSelected(null);
  scene.sync(state);
  // 连续摆放：保持同一件家具在手上，重新选一个可放位置
  ghostCell = findDefaultGhostCell(def);
  refreshGhost();
  persistSave();
  refreshPlay();
  checkTaskResult();
}

function onPickItem(itemId: string): void {
  if (!state) return;
  const def = ROOM_ITEM_MAP[itemId];
  if (!def) return;
  if (placing && placing.itemId === itemId) {
    cancelPlacing('ui-cancel');
    return;
  }
  if (selectedUid !== null) {
    selectedUid = null;
    selectItem(state, null);
    scene.setSelected(null);
  }
  placing = { itemId, rot: 0, color: 0 };
  ghostCell = null;
  playCue('pick', { vol: 0.75 });
  haptic('selection');
  refreshPlay();
  refreshGhost();
  if (!ghostCell) {
    ui.toast(t(failReasonKey('blocked')), 'warn');
  }
}

function selectByUid(uid: number | null): void {
  if (!state) return;
  selectedUid = uid;
  selectItem(state, uid);
  scene.setSelected(uid);
  if (uid !== null) {
    playCue('pick', { vol: 0.6 });
    haptic('selection');
  } else {
    playCue('ui-tap', { vol: 0.4 });
  }
  refreshPlay();
}

// ---------------------------------------------------------------------------
// 弹层
// ---------------------------------------------------------------------------

function openTasksSheet(): void {
  const rows: TaskRow[] = ROOM_TASKS.map((task) => ({ task, lang: options.lang, best: progress.tasks[task.id] ?? null }));
  ui.openTasks(rows);
  playCue('ui-tap', { vol: 0.6 });
}

function openDailySheet(): void {
  const key = todayKey();
  const task = dailyTaskFor(key);
  const isToday = progress.daily.dayKey === key;
  ui.openDaily(options.lang, task, key, isToday ? { best: progress.daily.best, stars: progress.daily.stars } : null, isToday);
  playCue('ui-tap', { vol: 0.6 });
}

function openScoreSheet(): void {
  if (!state) return;
  const ev = evaluateRoom(state);
  const task = currentTask(state);
  const best = state.mode === 'task' && state.taskId ? (progress.tasks[state.taskId]?.best ?? 0) : state.mode === 'daily' && state.dayKey === todayKey() ? progress.daily.best : progress.freeBest;
  const title = state.mode === 'free' ? t('hud.free') : task ? (options.lang === 'en' ? task.titleEn : task.title) : '';
  ui.openScore(options.lang, ev, { title, best, freeMode: state.mode === 'free' });
  playCue('ui-tap', { vol: 0.6 });
}

function openDecorSheet(): void {
  if (!state) return;
  ui.openDecor(options.lang, { wallpaper: state.wallpaper, flooring: state.flooring, time: state.time, itemCount: state.items.length });
  playCue('ui-tap', { vol: 0.6 });
}

function openShareSheet(errorMsg: string | null = null): void {
  if (!state) return;
  let code: string | null = null;
  if (state.items.length > 0) {
    try {
      code = encodeShareCode(state);
    } catch {
      code = null;
    }
  }
  ui.openShare(options.lang, { code, error: errorMsg });
}

function copyText(text: string): void {
  const done = (): void => {
    ui.toast(t('toast.copied'), 'ok');
    playCue('ui-confirm', { vol: 0.6 });
    haptic('success');
  };
  try {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
      return;
    }
  } catch {
    /* fallthrough */
  }
  fallbackCopy(text, done);
}

function fallbackCopy(text: string, done: () => void): void {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    done();
  } catch {
    showExportCodeToast(text);
  }
}

function showExportCodeToast(code: string): void {
  ui.toast(code.slice(0, 42), 'info');
}

function importShareCode(text: string): void {
  const parsed = parseShareCode(text);
  if (!parsed) {
    ui.setShareError(options.lang, t('toast.importFail'));
    playCue('error', { vol: 0.7 });
    haptic('warning');
    return;
  }
  state = parsed;
  selectItem(state, null);
  selectedUid = null;
  placing = null;
  ghostCell = null;
  awardBestScore = 0;
  awardTaskKey = `${state.mode}:${state.taskId ?? state.dayKey ?? ''}`;
  ui.closeModal();
  scene.setPlacing(null);
  scene.setSelected(null);
  scene.sync(state);
  persistSave();
  refreshPlayBgm();
  refreshPlay();
  playCue('ui-confirm', { vol: 0.75 });
  haptic('success');
  ui.toast(t('toast.imported'), 'ok');
  if (state.mode !== 'daily') savedState = state;
  checkTaskResult();
}

function takePhoto(): void {
  if (!state) return;
  try {
    scene.render(16);
  } catch {
    /* ignore */
  }
  const dataUrl = scene.capturePhoto();
  if (!dataUrl) {
    playCue('error', { vol: 0.6 });
    ui.toast(t('toast.unknown'), 'warn');
    return;
  }
  playCue('photo', { vol: 0.85 });
  haptic('light');
  ui.openPhoto(options.lang, dataUrl);
}

// ---------------------------------------------------------------------------
// 设置
// ---------------------------------------------------------------------------

function openSettingsSheet(): void {
  ui.openSettings(options.lang, options);
  playCue('ui-tap', { vol: 0.6 });
}

function applyOptionsChange(patch: Partial<GameOptions>): void {
  options = { ...options, ...patch };
  saveOptions(storage, options);
  document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';
  if (haptics) haptics.setEnabled(options.haptics);
  if (patch.quality !== undefined && stage) {
    const q = stage.setQuality(options.quality);
    syncQualityDataset(q);
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => syncQualityDataset());
    autoQualityNotified = false;
    void q;
    if (scene) {
      scene.setPhotoTilt(options.photoTilt && (q === 'ultra' || q === 'high'));
      scene.resize(viewW, viewH);
    }
  }
  if (patch.photoTilt !== undefined && scene && stage) {
    const q = stage.getStats().quality;
    scene.setPhotoTilt(options.photoTilt && (q === 'ultra' || q === 'high'));
  }
  if (phase === 'menu') {
    applyMenuShowcase();
    refreshMenu();
  } else if (phase === 'playing') {
    if (patch.lang !== undefined) ui.renderPlay(buildPlayModel());
  }
  syncDatasets();
}

function handleSettingAction(act: string, el: HTMLElement): boolean {
  const v = el.dataset.v ?? '';
  switch (act) {
    case 'set-lang': {
      if (v !== 'zh' && v !== 'en') return true;
      if (options.lang !== v) {
        applyOptionsChange({ lang: v });
        playCue('ui-toggle', { vol: 0.6 });
        ui.openSettings(options.lang, options);
        if (phase === 'playing') ui.toast(t('toast.saved'), 'info');
      }
      return true;
    }
    case 'set-quality': {
      if (v !== 'auto' && v !== 'ultra' && v !== 'high' && v !== 'smooth') return true;
      applyOptionsChange({ quality: v as GameOptions['quality'] });
      playCue('ui-toggle', { vol: 0.6 });
      ui.openSettings(options.lang, options);
      ui.toast(`${t('settings.quality')}：${t(`settings.quality${v === 'auto' ? 'Auto' : v === 'ultra' ? 'Ultra' : v === 'high' ? 'High' : 'Smooth'}`)}`, 'info');
      return true;
    }
    case 'toggle-haptics': {
      applyOptionsChange({ haptics: !options.haptics });
      playCue('ui-toggle', { vol: 0.6 });
      ui.openSettings(options.lang, options);
      return true;
    }
    case 'toggle-starter': {
      applyOptionsChange({ starter: !options.starter });
      playCue('ui-toggle', { vol: 0.6 });
      ui.openSettings(options.lang, options);
      return true;
    }
    case 'toggle-tilt': {
      applyOptionsChange({ photoTilt: !options.photoTilt });
      playCue('ui-toggle', { vol: 0.6 });
      ui.openSettings(options.lang, options);
      return true;
    }
    case 'ask-reset-options': {
      ui.openConfirm(options.lang, 'reset');
      return true;
    }
    case 'do-reset-options': {
      options = { ...DEFAULT_OPTIONS };
      saveOptions(storage, options);
      document.documentElement.lang = 'zh-CN';
      if (haptics) haptics.setEnabled(options.haptics);
      if (stage) {
        const qr = stage.setQuality(options.quality);
        syncQualityDataset(qr);
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => syncQualityDataset());
      }
      if (scene) scene.setPhotoTilt(false);
      ui.toast(t('toast.resetOpts'), 'ok');
      playCue('ui-confirm', { vol: 0.6 });
      if (phase === 'menu') {
        applyMenuShowcase();
        refreshMenu();
      } else if (phase === 'playing') {
        ui.renderPlay(buildPlayModel());
        resizeNow();
      }
      ui.openSettings(options.lang, options);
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
  if (phase === 'menu') refreshMenu();
  queueResize();
}

function toggleFullscreen(): void {
  unlockAudio();
  if (!platform.fullscreen.isSupported) {
    ui.toast(t('menu.fullscreen'), 'warn');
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
  const noSw = location.search.includes('nosw=1') || location.search.includes('probe=1') || location.port === '5181';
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
// 动作分发
// ---------------------------------------------------------------------------

function handleAct(act: string, el: HTMLElement): void {
  if (destroyed) return;
  if (handleSettingAction(act, el)) return;
  unlockAudio();
  switch (act) {
    case 'menu-mode': {
      const m = el.dataset.mode as RoomMode | undefined;
      if (m === 'free' || m === 'task' || m === 'daily') {
        menuMode = m;
        playCue('ui-toggle', { vol: 0.55 });
        applyMenuShowcase();
        refreshMenu();
      }
      break;
    }
    case 'menu-start': {
      playCue('ui-confirm', { vol: 0.75 });
      if (menuMode === 'free') startFree();
      else if (menuMode === 'task') openTasksSheet();
      else openDailySheet();
      break;
    }
    case 'start-task': {
      const id = el.dataset.id ?? '';
      playCue('ui-confirm', { vol: 0.75 });
      ui.closeModal();
      startTaskMode(id);
      break;
    }
    case 'start-daily': {
      playCue('ui-confirm', { vol: 0.75 });
      ui.closeModal();
      startDailyMode();
      break;
    }
    case 'howto':
      ui.openHowto(options.lang);
      playCue('ui-tap', { vol: 0.6 });
      break;
    case 'settings':
      openSettingsSheet();
      break;
    case 'close-modal':
    case 'modal-bg':
      ui.closeModal();
      playCue('ui-cancel', { vol: 0.45 });
      syncDatasets();
      break;
    case 'fullscreen':
      toggleFullscreen();
      break;
    case 'install': {
      playCue('ui-tap', { vol: 0.6 });
      void appFeel?.promptInstall().then(() => {
        if (phase === 'menu') refreshMenu();
      });
      break;
    }
    case 'back':
      leaveToMenu();
      break;
    case 'pick-item': {
      const id = el.dataset.id;
      if (id) onPickItem(id);
      break;
    }
    case 'cancel-placing':
      cancelPlacing('ui-cancel');
      break;
    case 'category': {
      const cat = el.dataset.cat as PlayModel['category'] | undefined;
      if (cat) {
        category = cat;
        playCue('ui-tap', { vol: 0.5 });
        refreshPlay();
      }
      break;
    }
    case 'toggle-goals':
      goalsOpen = !goalsOpen;
      playCue('ui-tap', { vol: 0.5 });
      refreshPlay();
      break;
    case 'rotate': {
      if (!state || selectedUid === null) break;
      const res = rotateItem(state, selectedUid);
      if (res.ok) {
        playCue('rotate', { vol: 0.75 });
        haptic('light');
        afterMutate();
      } else {
        playCue('error', { vol: 0.6 });
      }
      break;
    }
    case 'recolor': {
      if (!state || selectedUid === null) break;
      const item = findItem(state, selectedUid);
      const def = item ? ROOM_ITEM_MAP[item.itemId] : null;
      if (!item || !def) break;
      const next = (item.color + 1) % def.palette.length;
      if (setItemColor(state, selectedUid, next)) {
        playCue('color', { vol: 0.75 });
        haptic('light');
        afterMutate();
      }
      break;
    }
    case 'remove': {
      if (!state || selectedUid === null) break;
      const item = findItem(state, selectedUid);
      const def = item ? ROOM_ITEM_MAP[item.itemId] : null;
      if (removeItem(state, selectedUid)) {
        selectedUid = null;
        scene.setSelected(null);
        playCue('delete', { vol: 0.75 });
        haptic('medium');
        afterMutate();
        if (def) ui.toast(t('toast.removed', { name: itemName(def, options.lang) }), 'info');
      }
      break;
    }
    case 'undo': {
      if (!state) break;
      if (undo(state)) {
        if (selectedUid !== null && !findItem(state, selectedUid)) {
          selectedUid = null;
          scene.setSelected(null);
        }
        if (placing) refreshGhost();
        playCue('ui-tap', { vol: 0.65 });
        afterMutate({ checkResult: true });
      }
      break;
    }
    case 'redo': {
      if (!state) break;
      if (redo(state)) {
        if (selectedUid !== null && !findItem(state, selectedUid)) {
          selectedUid = null;
          scene.setSelected(null);
        }
        if (placing) refreshGhost();
        playCue('ui-tap', { vol: 0.65 });
        afterMutate({ checkResult: true });
      }
      break;
    }
    case 'time': {
      if (!state) break;
      const next = toggleTime(state);
      playCue('daynight', { vol: 0.75 });
      haptic('light');
      ui.toast(next === 'night' ? `🌙 ${t('toast.night')}` : `☀️ ${t('toast.day')}`, 'info');
      afterMutate();
      break;
    }
    case 'decor':
      openDecorSheet();
      break;
    case 'score':
      openScoreSheet();
      break;
    case 'open-share':
      openShareSheet();
      playCue('ui-tap', { vol: 0.6 });
      break;
    case 'copy-share': {
      const codeEl = uiRootEl.querySelector('#rm-share-code');
      const code = codeEl?.textContent ?? '';
      if (code) copyText(code);
      break;
    }
    case 'import-share':
      importShareCode(ui.shareInputValue());
      break;
    case 'set-wallpaper': {
      if (!state) break;
      const i = Number(el.dataset.i);
      if (setWallpaper(state, i)) {
        scene.sync(state);
        if (state.wallpaper !== scene.getWallpaper()) { /* sync 内已切换 */ }
        refreshPlayBgm();
      }
      playCue('wallpaper', { vol: 0.8 });
      haptic('light');
      afterMutate();
      openDecorSheet();
      ui.toast(t('toast.wallpaper', { name: wallpaperName(state.wallpaper, options.lang) }), 'info');
      break;
    }
    case 'set-flooring': {
      if (!state) break;
      const i = Number(el.dataset.i);
      setFlooring(state, i);
      playCue('floor', { vol: 0.8 });
      haptic('light');
      afterMutate();
      openDecorSheet();
      ui.toast(t('toast.floor', { name: flooringName(state.flooring, options.lang) }), 'info');
      break;
    }
    case 'set-time': {
      if (!state) break;
      const v = el.dataset.v === 'night' ? 'night' : 'day';
      setTime(state, v);
      playCue('daynight', { vol: 0.8 });
      haptic('light');
      afterMutate();
      openDecorSheet();
      break;
    }
    case 'take-photo':
      takePhoto();
      break;
    case 'ask-clear':
      if (state) {
        ui.openConfirm(options.lang, 'clear', { items: state.items.length });
        playCue('ui-tap', { vol: 0.6 });
      }
      break;
    case 'do-clear': {
      if (!state) break;
      clearItems(state);
      if (selectedUid !== null) selectItem(state, null);
      selectedUid = null;
      scene.setSelected(null);
      ui.closeModal();
      playCue('delete', { vol: 0.75 });
      haptic('warning');
      afterMutate();
      ui.toast(t('toast.cleared'), 'info');
      break;
    }
    case 'result-tasks':
      ui.closeModal();
      openTasksSheet();
      break;
    case 'result-free': {
      if (!state) break;
      ui.closeModal();
      startFree(true);
      break;
    }
    case 'menu':
      ui.closeModal();
      leaveToMenu();
      break;
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// 指针 / 键盘输入
// ---------------------------------------------------------------------------

const pointers = new Map<number, { x: number; y: number }>();
let dragMode: 'orbit' | 'place' | 'pinch' | null = null;
let downX = 0;
let downY = 0;
let downAt = 0;
let lastX = 0;
let lastY = 0;
let moved = false;
let pinchStartDist = 1;
let pinchStartZoom = 1;
let multiTouch = false;

function canvasPoint(e: PointerEvent): { x: number; y: number } {
  return { x: e.clientX, y: e.clientY };
}

function onCanvasPointerDown(e: PointerEvent): void {
  if (phase !== 'playing' || ui.modalKind()) return;
  if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
  try {
    canvasEl.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
  const pt = canvasPoint(e);
  pointers.set(e.pointerId, pt);
  if (pointers.size === 2) {
    multiTouch = true;
    dragMode = 'pinch';
    const arr = [...pointers.values()];
    pinchStartDist = Math.max(8, Math.hypot(arr[0]!.x - arr[1]!.x, arr[0]!.y - arr[1]!.y));
    pinchStartZoom = scene.getZoom();
    scene.endOrbit();
    return;
  }
  if (pointers.size > 2) return;
  dragMode = placing ? 'place' : 'orbit';
  downX = lastX = pt.x;
  downY = lastY = pt.y;
  downAt = performance.now();
  moved = false;
  multiTouch = false;
  if (dragMode === 'place') updateGhostFromPoint(pt.x, pt.y);
}

function onCanvasPointerMove(e: PointerEvent): void {
  if (!pointers.has(e.pointerId)) return;
  const pt = canvasPoint(e);
  pointers.set(e.pointerId, pt);
  if (dragMode === 'pinch' && pointers.size >= 2) {
    const arr = [...pointers.values()];
    const dist = Math.max(8, Math.hypot(arr[0]!.x - arr[1]!.x, arr[0]!.y - arr[1]!.y));
    const want = clamp((pinchStartZoom * dist) / pinchStartDist, 0.72, 1.38);
    const cur = scene.getZoom();
    if (Math.abs(want - cur) > 0.005) scene.zoomBy(want / cur);
    moved = true;
    return;
  }
  if (dragMode === 'place') {
    if (Math.hypot(pt.x - downX, pt.y - downY) > 4) moved = true;
    updateGhostFromPoint(pt.x, pt.y);
    return;
  }
  if (dragMode === 'orbit') {
    const dx = pt.x - lastX;
    const dy = pt.y - lastY;
    if (Math.hypot(pt.x - downX, pt.y - downY) > 6) moved = true;
    if (moved) scene.orbitBy(dx, dy);
    lastX = pt.x;
    lastY = pt.y;
  }
}

function endPointer(e: PointerEvent, cancelled: boolean): void {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  try {
    canvasEl.releasePointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
  const wasMode = dragMode;
  if (pointers.size === 0) {
    dragMode = null;
    scene.endOrbit();
    if (!cancelled && wasMode === 'place' && placing && !multiTouch) {
      // 松手处吸附放下
      tryPlaceAtGhost();
    } else if (!cancelled && wasMode === 'orbit' && !moved && !multiTouch && performance.now() - downAt < 600) {
      handleCanvasTap(downX, downY);
    }
  } else if (pointers.size === 1) {
    // 双指变单指：恢复为旋转/放置（不触发点击）
    const [only] = [...pointers.values()];
    if (only) {
      lastX = only.x;
      lastY = only.y;
      downX = only.x;
      downY = only.y;
      dragMode = placing ? 'place' : 'orbit';
      moved = true;
    }
  }
}

function handleCanvasTap(x: number, y: number): void {
  if (!state) return;
  const pick = scene.pickAt(x, y);
  if (!pick) return;
  if (pick.uid) {
    const uid = Number(pick.uid);
    if (Number.isFinite(uid)) {
      selectByUid(selectedUid === uid ? null : uid);
    }
  } else if (selectedUid !== null) {
    selectByUid(null);
  }
}

function onWheel(e: WheelEvent): void {
  if (phase !== 'playing' || ui.modalKind()) return;
  e.preventDefault();
  scene.zoomBy(e.deltaY > 0 ? 0.93 : 1.075);
}

function onKeyDown(e: KeyboardEvent): void {
  if (destroyed) return;
  if (e.key === 'Escape') {
    if (ui.modalKind()) {
      ui.closeModal();
      syncDatasets();
      return;
    }
    if (phase === 'playing') {
      if (placing) cancelPlacing('ui-cancel');
      else if (selectedUid !== null) selectByUid(null);
      else leaveToMenu();
    }
    return;
  }
  const target = e.target as HTMLElement | null;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
  if (phase !== 'playing' || ui.modalKind() || !state) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') {
    e.preventDefault();
    handleAct(e.shiftKey ? 'redo' : 'undo', appEl);
    return;
  }
  if ((e.ctrlKey || e.metaKey) && k === 'y') {
    e.preventDefault();
    handleAct('redo', appEl);
    return;
  }
  if (k === 'r' && selectedUid !== null) handleAct('rotate', appEl);
  else if (k === 'c') handleAct('recolor', appEl);
  else if (k === 'delete' || k === 'backspace') {
    if (selectedUid !== null) {
      e.preventDefault();
      handleAct('remove', appEl);
    } else if (placing) cancelPlacing('ui-cancel');
  } else if (k === 't') handleAct('time', appEl);
  else if (k === 'p') openDecorSheet();
}

// ---------------------------------------------------------------------------
// 帧循环
// ---------------------------------------------------------------------------

function handleFrame(now: number): void {
  if (destroyed) return;
  rafId = requestAnimationFrame(handleFrame);
  const dt = lastFrameTime ? Math.min(100, now - lastFrameTime) : 16.7;
  lastFrameTime = now;
  if (!scene || !stage) return;
  try {
    scene.update(dt);
    scene.render(dt);
  } catch (err) {
    errors.push(`frame: ${err instanceof Error ? err.message : String(err)}`);
    return;
  }
  frameTick += 1;
  // 相机入场 / 轨道拖拽 / 视角复位都在缓动，取景体检定期跟随实际相机刷新（每 6 帧一次，8 个角点投影开销可忽略）
  if (frameTick % 6 === 0) updateViewReport();
  if (options.quality === 'auto' && !GOVERNOR_DISABLED && frameTick % 3 === 0) {
    const before = stage.getStats().quality;
    const after = stage.reportFrameMs(dt);
    if (after !== before) {
      syncQualityDataset(after);
      if (scene) {
        scene.setPhotoTilt(options.photoTilt && (after === 'ultra' || after === 'high'));
        scene.resize(viewW, viewH);
      }
      if (!autoQualityNotified) {
        autoQualityNotified = true;
        if (options.lang === 'zh' || true) ui.toast(`${t('settings.quality')} → ${qualityLabel(after)}`, 'info');
      }
    }
  }
}

function onVisibilityChange(active: boolean): void {
  if (active) {
    lastFrameTime = performance.now();
    lastQualityKey = stage ? stage.getStats().quality : '';
    if (audio) audio.resume();
    if (haptics) haptics.setEnabled(options.haptics);
    syncDatasets();
  } else {
    if (audio) audio.suspend();
  }
}

function refreshSettingsModal(): void {
  if (ui.modalKind() === 'settings') ui.openSettings(options.lang, options);
}

// ---------------------------------------------------------------------------
// 调试 / 探针 API（window.__roomDecor）
// ---------------------------------------------------------------------------

/** 展示用的精选布置（约 11 件，用于自动演示 / 测试；走内核 canPlace / placeItem）。 */
const SHOWCASE_ITEMS: readonly [string, number, number, number?, number?][] = [
  ['sofa-cozy', 1, 0, 0, 0],
  ['bookshelf', 4, 0, 0, 1],
  ['coffee-table', 2, 1, 0, 0],
  ['armchair', 0, 2, 0, 1],
  ['floor-lamp', 0, 4, 0, 0],
  ['monstera', 5, 1, 0, 0],
  ['rug-round', 1, 1, 0, 0],
  ['painting-a', 1, 0, 0, 0],
  ['painting-c', 4, 0, 0, 0],
  ['wall-clock', 4, 1, 0, 0],
  ['string-lights', 2, 1, 0, 0],
];

function debugAutoFurnish(): void {
  if (!state) return;
  clearItems(state);
  for (const [id, x, z, rot, color] of SHOWCASE_ITEMS) {
    const def = ROOM_ITEM_MAP[id];
    if (!def) continue;
    placeItem(state, id, x, z, rot ?? 0, color ?? 0);
  }
  selectedUid = null;
  scene.setSelected(null);
  afterMutate();
}

const debug = {
  version: VERSION,
  ready: false,
  errors,
  cueLog,
  hapticLog,
  stageStats(): Record<string, unknown> | null {
    return stage ? (stage.getStats() as unknown as Record<string, unknown>) : null;
  },
  get phase(): string {
    return appEl.dataset.phase ?? phase;
  },
  getState(): Record<string, unknown> {
    const s = state;
    const ev = s ? evaluateRoom(s) : null;
    return {
      appPhase: phase,
      mode: s?.mode ?? menuMode,
      taskId: s?.taskId ?? null,
      dayKey: s?.dayKey ?? null,
      dailyKey: todayKey(),
      wallpaper: s?.wallpaper ?? null,
      flooring: s?.flooring ?? null,
      time: s?.time ?? null,
      itemCount: s?.items.length ?? 0,
      items: s ? s.items.map((p) => ({ uid: p.uid, itemId: p.itemId, x: p.x, z: p.z, rot: p.rot, color: p.color })) : [],
      budgetSpent: s ? totalBudgetSpent(s) : 0,
      budget: ev?.budget ?? 0,
      overBudget: ev?.overBudget ?? false,
      score: ev?.score ?? 0,
      stars: ev?.stars ?? 0,
      passed: ev?.passed ?? false,
      breakdown: ev?.breakdown ?? null,
      dominantStyle: ev?.dominantStyle ?? null,
      goals: ev ? ev.goals.map((g) => ({ label: goalLabel(g.goal, 'zh'), have: g.have, need: g.need, done: g.done })) : [],
      suggestions: ev?.suggestions ?? [],
      placing: placing?.itemId ?? null,
      ghost: ghostCell,
      ghostValid,
      selectedUid,
      category,
      canUndo: s ? s.undoStack.length > 0 : false,
      canRedo: s ? s.redoStack.length > 0 : false,
      modal: ui ? ui.modalKind() : null,
      options: { ...options },
      settings: { ...options },
      progress: JSON.parse(JSON.stringify(progress)) as ProgressRecord,
      quality: stage ? stage.getStats().quality : '',
      qualitySetting: options.quality,
      audioUnlocked: audio ? audio.unlocked : false,
      bgm: audio ? audio.currentBgm() : null,
      cues: cueLog.length,
      lastCue: cueLog[cueLog.length - 1] ?? '',
      haptics: hapticLog.length,
      view: { w: viewW, h: viewH },
      layout: scene ? scene.layoutReport(phase === 'playing') : null,
      scene: scene ? scene.getStats() : null,
      whitelabel: {
        active: wl.config !== null,
        source: wl.source,
        template: wl.config?.template ?? null,
        brand: wl.config?.brand?.name ?? null,
        sw: wl.pwaAllowed(),
      },
    };
  },
  getLayout() {
    return scene ? scene.layoutReport(phase === 'playing') : null;
  },
  // ---- 菜单 / 弹层 ----
  setMenuMode(mode: RoomMode): void {
    if (mode !== 'free' && mode !== 'task' && mode !== 'daily') return;
    menuMode = mode;
    if (phase === 'menu') {
      applyMenuShowcase();
      refreshMenu();
    }
  },
  enterMenu(): void {
    leaveToMenu();
  },
  openTasks(): void {
    openTasksSheet();
  },
  openDaily(): void {
    openDailySheet();
  },
  openScore(): void {
    openScoreSheet();
  },
  openDecor(): void {
    openDecorSheet();
  },
  openSettings(): void {
    openSettingsSheet();
  },
  openHowto(): void {
    ui.openHowto(options.lang);
  },
  openShare(): void {
    openShareSheet();
  },
  closeModal(): void {
    ui.closeModal();
    syncDatasets();
  },
  // ---- 流程 ----
  startFree(): void {
    startFree(false);
  },
  startTask(id: string): boolean {
    return startTaskMode(id);
  },
  startDaily(dayKey?: string): void {
    startDailyMode(dayKey ?? todayKey());
  },
  autoFurnish(): void {
    debugAutoFurnish();
  },
  // ---- 摆放 ----
  pickItem(id: string): void {
    onPickItem(id);
  },
  cancelPlacing(): void {
    cancelPlacing('ui-cancel');
  },
  /** 直接在内核落下一件（测试用，同时刷新 3D / UI） */
  placeAt(itemId: string, x: number, z: number, rot = 0, color = 0): boolean {
    if (!state) return false;
    const ok = placeOneAt(itemId, x, z, rot, color, false);
    if (ok) afterMutate();
    return ok;
  },
  /** 模拟在画布坐标落下：把幽灵移到屏幕点 (x,y) 再放置 */
  ghostTo(x: number, y: number): void {
    updateGhostFromPoint(x, y);
    refreshPlay();
  },
  dropGhost(): void {
    tryPlaceAtGhost();
  },
  select(uid: number | null): void {
    selectByUid(uid);
  },
  rotateSelected(): boolean {
    if (!state || selectedUid === null) return false;
    const ok = rotateItem(state, selectedUid).ok;
    if (ok) afterMutate();
    return ok;
  },
  recolorSelected(): boolean {
    if (!state || selectedUid === null) return false;
    const item = findItem(state, selectedUid);
    const def = item ? ROOM_ITEM_MAP[item.itemId] : null;
    if (!item || !def) return false;
    const ok = setItemColor(state, selectedUid, (item.color + 1) % def.palette.length);
    if (ok) afterMutate();
    return ok;
  },
  removeSelected(): boolean {
    if (!state || selectedUid === null) return false;
    const ok = removeItem(state, selectedUid);
    if (ok) {
      selectedUid = null;
      scene.setSelected(null);
      afterMutate();
    }
    return ok;
  },
  moveItem(uid: number, x: number, z: number, rot?: number): boolean {
    if (!state) return false;
    const ok = moveItem(state, uid, x, z, rot).ok;
    if (ok) afterMutate();
    return ok;
  },
  undo(): boolean {
    if (!state || !undo(state)) return false;
    afterMutate();
    return true;
  },
  redo(): boolean {
    if (!state || !redo(state)) return false;
    afterMutate();
    return true;
  },
  clearRoom(): void {
    if (!state) return;
    clearItems(state);
    selectedUid = null;
    scene.setSelected(null);
    afterMutate();
  },
  // ---- 外观 ----
  setWallpaper(i: number): boolean {
    if (!state || !setWallpaper(state, i)) return false;
    afterMutate();
    refreshPlayBgm();
    return true;
  },
  setFlooring(i: number): boolean {
    if (!state || !setFlooring(state, i)) return false;
    afterMutate();
    return true;
  },
  setTime(v: TimeOfDay): boolean {
    if (!state || !setTime(state, v)) return false;
    afterMutate();
    return true;
  },
  // ---- 分享 / 照片 ----
  getShareCode(): string {
    return state ? encodeShareCode(state) : '';
  },
  importShare(code: string): boolean {
    const parsed = parseShareCode(code);
    if (!parsed) return false;
    importShareCode(code);
    return true;
  },
  takePhoto(): string {
    return scene ? scene.capturePhoto() : '';
  },
  // ---- 设置 ----
  setOptions(patch: Partial<GameOptions>): void {
    applyOptionsChange(patch);
    refreshSettingsModal();
  },
  resetProgress(): void {
    progress = { tasks: {}, daily: { dayKey: '', taskId: '', best: 0, stars: 0 }, freeBest: 0, plays: 0 };
    saveProgress(storage, progress);
  },
  getProgress(): ProgressRecord {
    return JSON.parse(JSON.stringify(progress)) as ProgressRecord;
  },
  /** 测试用：立即完成当前主题并弹结算（直接套用该主题参考解）。 */
  solveTask(): boolean {
    if (!state || state.mode === 'free') return false;
    const task = currentTask(state);
    if (!task) return false;
    // 每日挑战的任务 id 为 daily-YYYY-MM-DD（由基础主题派生），参考解按基础主题的 id 索引
    let sol = TASK_SOLUTIONS[task.id];
    if (!sol && task.daily) {
      const base = ROOM_TASKS.find(
        (t) => t.par === task.par && t.budget === task.budget && t.style === task.style && t.wallpaper === task.wallpaper && t.flooring === task.flooring && t.time === task.time && JSON.stringify(t.goals) === JSON.stringify(task.goals),
      );
      if (base) sol = TASK_SOLUTIONS[base.id];
    }
    if (!sol) return false;
    clearItems(state);
    setWallpaper(state, task.wallpaper, false);
    setFlooring(state, task.flooring, false);
    setTime(state, task.time, false);
    for (const [id, x, z, rot, color] of sol) {
      placeItem(state, id, x, z, rot ?? 0, color ?? 0);
    }
    selectedUid = null;
    scene.setSelected(null);
    afterMutate();
    return true;
  },
  toggleFullscreen(): void {
    toggleFullscreen();
  },
  orbit(az: number, el: number, zoom: number): void {
    scene.setOrbit(clamp(az, -0.95, 0.65), clamp(el, 0.22, 1.12), clamp(zoom, 0.72, 1.38));
  },
  resetView(): void {
    scene.resetView();
  },
};

/** 8 个主题的参考布置（与 kernel-room-decor 单测参考解同源：同一份手工编排，保证 3 星）。 */
const TASK_SOLUTIONS: Record<string, readonly [string, number, number, number?, number?][]> = {
  'cream-morning': [
    ['sofa-cozy', 2, 0], ['coffee-table', 2, 1], ['rug-round', 2, 1], ['monstera', 5, 0],
    ['floor-lamp', 0, 0], ['flower-vase', 5, 1], ['painting-a', 2, 0], ['armchair', 4, 2, 3], ['table-lamp', 3, 1],
  ],
  'botanical-corner': [
    ['monstera', 5, 0], ['fiddle-leaf', 0, 0], ['hanging-plant', 5, 1], ['armchair', 1, 1],
    ['bookshelf', 2, 0], ['rug-checker', 1, 1], ['painting-b', 1, 0], ['table-lamp', 4, 2],
    ['side-table', 4, 1], ['cactus', 0, 1],
  ],
  'dusk-reading': [
    ['desk-study', 0, 0], ['dining-chair', 2, 0], ['bookshelf', 4, 0], ['floor-lamp', 0, 2],
    ['painting-a', 0, 0], ['painting-d', 1, 0], ['rug-rect', 1, 1], ['armchair', 5, 1], ['candle-set', 4, 1],
  ],
  'tea-time': [
    ['dining-table', 2, 0], ['dining-chair', 1, 0], ['dining-chair', 4, 0], ['side-table', 1, 2],
    ['flower-vase', 2, 2], ['painting-c', 2, 0], ['candle-set', 3, 1], ['monstera', 5, 0], ['armchair', 0, 1],
  ],
  'boho-lounge': [
    ['beanbag', 0, 0], ['rug-rect', 1, 1], ['monstera', 5, 0], ['floor-lamp', 0, 2],
    ['string-lights', 2, 1], ['painting-a', 0, 0], ['painting-c', 1, 0], ['flower-vase', 4, 1], ['armchair', 1, 0],
  ],
  'minimal-studio': [
    ['bed-cozy', 0, 0], ['desk-study', 3, 0], ['stool', 5, 1], ['floor-lamp', 0, 2],
    ['mirror-round', 4, 0], ['cactus', 5, 0], ['rug-checker', 2, 1], ['side-table', 5, 2],
  ],
  'cozy-night': [
    ['sofa-cozy', 2, 0], ['armchair', 4, 2], ['rug-round', 2, 1], ['pendant-lamp', 1, 1],
    ['floor-lamp', 0, 0], ['painting-a', 2, 0], ['painting-c', 3, 0], ['monstera', 5, 0],
    ['coffee-table', 3, 1], ['flower-vase', 5, 1],
  ],
  'window-nook': [
    ['bench-window', 1, 0], ['side-table', 4, 0], ['cactus', 5, 0], ['flower-vase', 0, 0],
    ['hanging-plant', 5, 1], ['rug-checker', 2, 1], ['candle-set', 4, 1], ['painting-b', 2, 0], ['monstera', 0, 1],
  ],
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
  menuMode = options.defaultMode;
  document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';
  appEl.dataset.version = VERSION;
  appEl.dataset.lang = options.lang;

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
  ui = new RoomUI(uiRootEl);
  audio = new RoomAudio();
  audio.selectedBgmUrl = selectedBgmUrl;
  haptics = new Haptics({ enabled: options.haptics, vibrate: guardedVibrate });

  uiRootEl.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    const actEl = target?.closest('[data-act]') as HTMLElement | null;
    if (!actEl) return;
    const act = actEl.dataset.act ?? '';
    if (act === 'modal-bg' && target !== actEl) return;
    handleAct(act, actEl);
  });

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
      rig: 'orbit',
      reducedMotion,
      preserveDrawingBuffer: CAPTURE,
      onContextLost: () => {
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
  syncQualityDataset();
  setBootProgress(0.1, t('boot.loading'));

  const loader = new AssetLoader3D({ renderer: stage.renderer });
  let loaded: Map<string, LoadedAsset>;
  try {
    const tasks = MODEL_IDS.map((id) => ({ id, url: modelUrl(id), type: 'glb' as const }));
    loaded = await loader.preload(tasks, (p) => {
      setBootProgress(0.1 + p.ratio * 0.68, `${t('boot.assets')} ${p.loaded}/${p.total}`);
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, translate(options.lang, 'error.boot', { msg }));
    errors.push(`assets: ${msg}`);
    return;
  } finally {
    loader.dispose();
  }

  savedState = loadSaved();
  const glbMap = new Map<string, LoadedGlb>();
  for (const id of MODEL_IDS) {
    const a = loaded.get(id);
    if (a && !(a instanceof Object && 'then' in a) && 'scene' in (a as object)) glbMap.set(id, a as LoadedGlb);
  }
  try {
    scene = new RoomScene({
      stage,
      assets: glbMap,
      wallpaper: menuMode === 'free' ? 0 : previewStateFor(menuMode).wallpaper,
      flooring: menuMode === 'free' ? 0 : previewStateFor(menuMode).flooring,
      time: menuMode === 'free' ? 'day' : previewStateFor(menuMode).time,
      width: Math.max(1, appEl.clientWidth || window.innerWidth),
      height: Math.max(1, appEl.clientHeight || window.innerHeight),
      reducedMotion,
    });
    scene.setPhotoTilt(options.photoTilt && (stage.getStats().quality === 'ultra' || stage.getStats().quality === 'high'));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, translate(options.lang, 'error.boot', { msg }));
    errors.push(`scene: ${msg}`);
    return;
  }
  setBootProgress(0.82, t('boot.loading'));

  // 画布指针交互
  canvasEl.style.touchAction = 'none';
  canvasEl.addEventListener('pointerdown', onCanvasPointerDown);
  canvasEl.addEventListener('pointermove', onCanvasPointerMove);
  canvasEl.addEventListener('pointerup', (e) => endPointer(e, false));
  canvasEl.addEventListener('pointercancel', (e) => endPointer(e, true));
  canvasEl.addEventListener('wheel', onWheel, { passive: false });

  // 音频预取（16 SFX + 3 BGM），不阻塞首屏
  void audio
    .preloadAll((done, total) => {
      setBootProgress(0.82 + (done / Math.max(1, total)) * 0.14, t('boot.loading'));
    })
    .then(() => {
      if (phase === 'menu') refreshMenuBgm();
    })
    .catch(() => undefined);

  await Promise.race([scene.warmSurfaces().catch(() => undefined), new Promise<void>((r) => window.setTimeout(r, 3500))]);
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
    if (ui.modalKind()) {
      ui.closeModal();
      syncDatasets();
      return false;
    }
    if (phase === 'playing') {
      if (placing) {
        cancelPlacing('ui-cancel');
        return false;
      }
      if (selectedUid !== null) {
        selectByUid(null);
        return false;
      }
      leaveToMenu();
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
  (window as unknown as { __roomDecor?: typeof debug }).__roomDecor = debug;
  (window as unknown as { __GAME_DESTROY__?: () => void }).__GAME_DESTROY__ = shutdown;
  (window as unknown as { __G3D_DESTROY__?: () => void }).__G3D_DESTROY__ = shutdown;
  appEl.dataset.ready = '1';

  const qStart = QS.get('start');
  if (qStart === 'free' || qStart === 'task' || qStart === 'daily') menuMode = qStart;

  enterMenu();
  resizeNow();

  if (qStart === 'free') startFree();
  else if (qStart === 'daily') startDailyMode();
  else if (qStart === 'task') openTasksSheet();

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
  if (pendingResultTimer) window.clearTimeout(pendingResultTimer);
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
  delete (window as unknown as { __roomDecor?: unknown }).__roomDecor;
}

window.addEventListener('pagehide', () => {
  try {
    audio?.suspend();
  } catch {
    /* ignore */
  }
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => void boot());
} else {
  void boot();
}