// 小岛沙盘 · Tiny Isle 3D（旗舰 08 · 0.16.0）—— 应用主控：状态机、输入（拖拽环绕 / 点击摆放）、
// 音频 / 触感 / 白标 / PWA / 自动存档与分享码 / 拍照明信片 / 调试钩子 window.__diorama。

import './style.css';
import { STUDIO_SELECTED_BGM_URL, setStudioSelectedBgmUrl } from './options.js';
import { AssetLoader3D, applySharedTextures, createStage3D, type LoadedAsset, type LoadedGlb, type SharedTextureMaterialBinding, type SharedTextureSet, type Stage3D } from '@games3d/render';
import { createAppFeel, createPlatform, type AppFeel, type WebPlatform } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  CATEGORY_INFO,
  DIORAMA_ITEMS,
  DIORAMA_ITEM_MAP,
  DIORAMA_THEME_COUNT,
  DIORAMA_THEMES,
  WEATHER_INFO,
  canPlace,
  canRedo,
  canUndo,
  createDiorama,
  dailyKeyFor,
  drainDioramaEvents,
  encodeShareCodeDetailed,
  evaluateDiorama,
  generateDailyTheme,
  itemsByCategory,
  itemDef,
  maxItemsFor,
  placeItem,
  redoDiorama,
  removeItem,
  resetIsland,
  restoreFromShareCode,
  rotateItem,
  selectItemAt,
  setAutoCycle as kSetAutoCycle,
  setTimeOfDay as kSetTimeOfDay,
  setWeather as kSetWeather,
  themeByIndex,
  themeGoalStatus,
  tickDiorama,
  undoDiorama,
  type DailyTheme,
  type DioramaEvent,
  type DioramaScore,
  type DioramaState,
  type ItemCategory,
  type ThemeGoal,
  type Weather,
} from '@games3d/kernel-diorama';
import type { Lang, QualitySetting } from './options.js';
import {
  DEFAULT_OPTIONS,
  MODEL_IDS,
  PHOTO_WATERMARK_KEY,
  SAVE_KEY,
  bgmFor,
  loadBests,
  loadOptions,
  mergeWhitelabelOptions,
  modelUrl,
  recordResult,
  saveOptions,
  totalThemeScore,
  type GameOptions,
  type ModelId,
} from './options.js';
import { createAppAudio, type AppAudio } from './audio.js';
import { translate } from './i18n.js';
import { DioramaScene } from './scene.js';
import { DioramaUI, type BrandText, type GoalsModel, type HudModel, type MenuModel, type Phase, type SheetName, type ThemeCardModel, type UIHandlers } from './ui.js';

const VERSION = '1.1.0';
const wl = createWhitelabelRuntime('diorama');
const selectedBgmUrl = wl.config?.assets?.bgm ? STUDIO_SELECTED_BGM_URL : undefined;
setStudioSelectedBgmUrl(selectedBgmUrl);
const CAPTURE = location.search.includes('capture=1');

const appEl = document.getElementById('app') as HTMLElement;
const canvasEl = document.getElementById('gl') as HTMLCanvasElement;
const bootEl = document.getElementById('boot') as HTMLElement | null;
const bootBarEl = document.getElementById('boot-bar');
const bootStatusEl = document.getElementById('boot-status');

type PlayMode = 'free' | 'daily' | 'theme';

let destroyed = false;
let platform: WebPlatform;
let appFeel: AppFeel | null = null;
let storage: WebPlatform['storage'];
let audio: AppAudio;
let haptics: Haptics;
let stage: Stage3D;
let scene: DioramaScene;
// 0.16.0 视觉升级：GLB 只导出几何 + 材质名，1024² 基色 / 512² 法线贴图运行时按材质名共享绑定（见 @games3d/render applySharedTextures）
let sharedTextureSet: SharedTextureSet | null = null;
const SHARED_TEXTURE_BINDINGS: SharedTextureMaterialBinding[] = [
  { material: 'PedestalWood', file: 'tex-diorama-wood.jpg', normal: true },
  { material: 'GrassTop', file: 'tex-diorama-grass.jpg', normal: true },
  { material: 'SandTop', file: 'tex-diorama-sand.jpg', normal: true },
  { material: 'WaterTop', file: 'tex-diorama-water.jpg', normal: true, emissive: 0.22 },
  { material: 'RockTop', file: 'tex-diorama-rock.jpg', normal: true },
  { material: 'PathTop', file: 'tex-diorama-path.jpg', normal: true },
  { material: 'Plaster', file: 'tex-diorama-plaster.jpg', normal: true },
  { material: 'RoofTiles', file: 'tex-diorama-roof.jpg', normal: true },
  { material: 'StoneBrick', file: 'tex-diorama-stone.jpg', normal: true },
  { material: 'WoodPlank', file: 'tex-diorama-wood.jpg', normal: true },
  { material: 'TowerStone', file: 'tex-diorama-stone.jpg', normal: true },
  { material: 'DockWood', file: 'tex-diorama-wood.jpg', normal: true },
  { material: 'WellStone', file: 'tex-diorama-stone.jpg', normal: true },
];
let ui: DioramaUI;

let phase: Phase = 'boot';
let options: GameOptions = DEFAULT_OPTIONS;
let reducedMotion = false;
let playMode: PlayMode = 'free';
let state: DioramaState | null = null;
let evaluation: DioramaScore | null = null;
let attractState: DioramaState | null = null;
let attractSource: 'demo' | 'save' = 'demo';
let selectedItemId: string | null = null;
let inHandCat: ItemCategory = 'building';
let selectedPlacedId: number | null = null;

let photoMode = false;
let photoDataUrl = '';
let photoSeq = 0;
let sheetReturn: 'none' | 'pause' | 'menu' = 'none';

let autoInput = false;
let autoTimer = 0;
let autoCursor = 0;
let autoPlan: string[] = [];

let saveTimer = 0;
let lastRating = 0;
let bestNotified = false;
let lastTimeCue = 0;

let rafId = 0;
let lastFrameTime = 0;
let loopStarted = false;
let fpsEstimate = 60;
let lastQualityKey = '';
let wakeLockHeld = false;
let resizeQueued = false;
let unlockBound = false;
let unlockedOnce = false;
let hudTickAcc = 0;
let bgmTickAt = 0;
let viewW = 390;
let viewH = 844;

const errors: string[] = [];
const hapticLog: number[][] = [];

// ---------------------------------------------------------------------------
// 基础工具：翻译（白标优先）/ 音效 / 触感 / 读档
// ---------------------------------------------------------------------------

function t(key: string, params?: Record<string, string | number>): string {
  const brand = wl.brandText(key);
  if (brand !== null) return brand;
  return translate(options?.lang ?? 'zh', key, params);
}

function brandText(): BrandText {
  const sub = wl.brandText('subtitle');
  const tag = wl.brandText('tagline');
  return {
    name: wlText('menu.title', translate(options.lang, 'menu.title')),
    subtitle: sub ?? translate(options.lang, 'brand.sub'),
    tagline: tag ?? translate(options.lang, 'menu.tagline'),
  };
}

function wlText(key: string, raw: string): string {
  const brand = wl.brandText(key);
  return brand !== null ? brand : raw;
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
    /* 音频失败不影响玩法 */
  }
}

type DioHaptic = 'light' | 'medium' | 'heavy' | 'select' | 'success' | 'warning' | 'error' | HapticCue;

function haptic(c: DioHaptic): void {
  try {
    haptics?.trigger(c as HapticCue);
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

function todayKey(): string {
  return dailyKeyFor(new Date());
}

function itemName(id: string): string {
  const def = itemDef(id);
  if (!def) return id;
  return options.lang === 'en' ? def.nameEn : def.name;
}

function categoryName(cat: ItemCategory): string {
  return options.lang === 'en' ? CATEGORY_INFO[cat].nameEn : CATEGORY_INFO[cat].name;
}

function weatherName(w: Weather): string {
  return options.lang === 'en' ? WEATHER_INFO[w].nameEn : WEATHER_INFO[w].name;
}

function themeTitle(theme: Pick<DailyTheme, 'title' | 'titleEn' | 'index'>): string {
  if (options.lang === 'en' && theme.titleEn) return theme.titleEn;
  return theme.title;
}

function themeDesc(theme: Pick<DailyTheme, 'desc' | 'descEn' | 'index'>): string {
  if (options.lang === 'en' && theme.descEn) return theme.descEn;
  return theme.desc;
}

function goalText(goal: ThemeGoal): string {
  if (goal.kind === 'category') return t('themes.goalCat', { name: categoryName(goal.key as ItemCategory), n: goal.count });
  return t('themes.goalItem', { name: itemName(goal.key), n: goal.count });
}

function acquireWakeLock(): void {
  if (wakeLockHeld) return;
  wakeLockHeld = true;
  void platform.acquireWakeLock().catch(() => {
    /* ignore */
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
// 选项
// ---------------------------------------------------------------------------

function applyOptionsPatch(patch: Partial<GameOptions> & { mute?: boolean }, withCue = false): void {
  if ('mute' in patch) {
    audio.director.setMuted(!!patch.mute);
    delete patch.mute;
  }
  const prev = options;
  options = { ...options, ...patch };
  saveOptions(storage, options);
  if (options.lang !== prev.lang) {
    ui.setLang(options.lang);
    refreshMenu();
    refreshHud();
    if (ui.openSheet !== 'none') ui.showSheet(ui.openSheet);
  }
  if (options.quality !== prev.quality) {
    stage.setQuality(options.quality);
    lastQualityKey = stage.qualityPreset.key;
    appEl.dataset.quality = lastQualityKey;
    ui.toast(t('toast.quality', { label: qualityLabel(lastQualityKey) }));
  }
  if (options.haptics !== prev.haptics) haptics.setEnabled(options.haptics);
  if (options.tiltShift !== prev.tiltShift) applyTiltShift();
  if (options.autoCycle !== prev.autoCycle && state) kSetAutoCycle(state, options.autoCycle);
  auditAudioUI();
  if (withCue) cue('ui.toggle');
}

function qualityLabel(key: string): string {
  if (key === 'ultra') return t('settings.qualityUltra');
  if (key === 'high') return t('settings.qualityHigh');
  return t('settings.qualitySmooth');
}

function auditAudioUI(): void {
  ui.setAudioUI(audio.director.muted, audio.director.musicVolume, audio.director.sfxVolume);
}

function applyTiltShift(): void {
  if (!scene) return;
  const on = photoMode ? true : options.tiltShift;
  scene.setTiltShift(on);
}

// ---------------------------------------------------------------------------
// 自动存档 / 读档
// ---------------------------------------------------------------------------

interface SaveBlob {
  code: string;
  count: number;
  savedAt: number;
}

function readSave(): { state: DioramaState; count: number } | null {
  try {
    const blob = storage.getJson<SaveBlob | null>(SAVE_KEY, null);
    if (!blob || typeof blob.code !== 'string') return null;
    const res = restoreFromShareCode(blob.code);
    if (!res.ok || res.state.items.length === 0) return null;
    return { state: res.state, count: res.state.items.length };
  } catch {
    return null;
  }
}

function saveNow(silent = true): boolean {
  if (!state || playMode !== 'free' || state.items.length === 0) return false;
  try {
    const { code } = encodeShareCodeDetailed(state);
    storage.setJson(SAVE_KEY, { code, count: state.items.length, savedAt: Date.now() } satisfies SaveBlob);
    if (!silent) ui.toast(t('toast.saved'));
    return true;
  } catch {
    return false;
  }
}

function scheduleSave(): void {
  if (playMode !== 'free') return;
  saveTimer = 600;
}

function clearSave(): void {
  storage.setJson(SAVE_KEY, null);
  if (attractSource === 'save') buildAttract();
}

// ---------------------------------------------------------------------------
// 菜单 / HUD 数据
// ---------------------------------------------------------------------------

function buildAttract(): void {
  const saved = readSave();
  if (saved) {
    attractSource = 'save';
    attractState = saved.state;
    attractState.autoCycle = false;
    attractState.undoStack.length = 0;
    attractState.redoStack.length = 0;
    drainDioramaEvents(attractState);
    return;
  }
  attractSource = 'demo';
  const demo = createDiorama({ mode: 'free', size: 9, seed: 20261028, timeOfDay: 9.5, weather: 'clear' });
  autoDecorate(demo, 15);
  demo.undoStack.length = 0;
  demo.redoStack.length = 0;
  drainDioramaEvents(demo);
  demo.autoCycle = false;
  demo.timeOfDay = 9.5;
  attractState = demo;
}

function menuModel(): MenuModel {
  const bests = loadBests(storage);
  const saved = readSave();
  const dayKey = todayKey();
  const daily = generateDailyTheme(dayKey);
  const dDone = bests.daily.lastDay === dayKey;
  const themesLit = bests.themes.filter((s) => s > 0).length;
  return {
    brand: brandText(),
    hasSave: !!saved,
    saveCount: saved?.count ?? 0,
    gridSize: options.gridSize,
    freeBest: bests.freeBest,
    daily: {
      dayKey,
      title: themeTitle(daily),
      desc: themeDesc(daily),
      doneToday: dDone,
      streak: bests.daily.streak,
      bestScore: bests.daily.bestScore,
      goals: daily.goals.map(goalText),
    },
    themesLit,
    options,
  };
}

function refreshMenu(): void {
  if (!ui) return;
  buildAttract();
  ui.renderMenu(menuModel());
  if (phase === 'menu' && scene) {
    syncInsets();
    updateViewReport();
  }
}

function goalsModel(): GoalsModel | null {
  if (!state || !state.theme) return null;
  const statuses = evaluation?.themeGoals ?? [];
  if (statuses.length === 0) return null;
  return {
    title: t('hud.themeGoals'),
    complete: !!evaluation?.themeComplete,
    items: statuses.map((s) => ({ text: goalText(s.goal), have: s.have, need: s.goal.count, met: s.met })),
  };
}

function hudModel(): HudModel {
  const st = state!;
  const ev = evaluation!;
  const maxItems = maxItemsFor(st.size);
  const selPlaced = selectedPlacedId != null ? st.items.find((it) => it.id === selectedPlacedId) ?? null : null;
  let title = t('hud.freeTitle', { size: st.size });
  let sub = `${ev.counts.total}/${maxItems} ${t('hud.items')} · ${weatherName(st.weather)}`;
  if (playMode === 'daily' && st.theme) {
    title = t('hud.dailyTitle', { title: themeTitle(st.theme) });
    sub = `${st.dayKey ?? ''} · ${weatherName(st.weather)}`;
  } else if (playMode === 'theme' && st.theme) {
    title = t('hud.themeTitle', { title: themeTitle(st.theme) });
    sub = `${ev.counts.total}/${maxItems} ${t('hud.items')} · ${weatherName(st.weather)}`;
  }
  return {
    title,
    sub,
    score: ev.score,
    rating: ev.rating,
    items: ev.counts.total,
    maxItems,
    weather: st.weather,
    timeOfDay: st.timeOfDay,
    autoCycle: st.autoCycle,
    inHandCat,
    inHandId: selectedItemId,
    selected: selPlaced ? { id: selPlaced.id, name: itemName(selPlaced.item) } : null,
    canUndo: canUndo(st),
    canRedo: canRedo(st),
    goals: goalsModel(),
    fullscreen: appEl.dataset.fullscreen === '1',
    themeMode: !!st.theme,
  };
}

function refreshHud(force = false): void {
  if (!ui || !state || !evaluation) return;
  ui.renderHud(hudModel(), force);
  ui.setPhase(phase);
  scene?.setSelected(selectedPlacedId);
  syncInsets();
  updateViewReport();
}

function syncInsets(): void {
  if (!scene || !ui) return;
  if (photoMode) {
    scene.setInsets(60, 130);
    return;
  }
  const ins = ui.sceneInsets();
  scene.setInsets(ins.top, ins.bottom);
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

// ---------------------------------------------------------------------------
// 自动布景（菜单背景 / 自动演示 / 验收脚本）
// ---------------------------------------------------------------------------

const DECOR_PLAN = [
  'windmill',
  'house-cottage',
  'cafe',
  'lighthouse',
  'tree-oak',
  'tree-pine',
  'tree-sakura',
  'flowers',
  'lamp',
  'bench',
  'well',
  'fence',
  'bush',
  'tree-birch',
  'house-cabin',
  'dock',
  'boat',
  'tree-palm',
  'reeds',
  'rock-s',
  'rock-l',
  'tower-stone',
  'chapel',
  'barn',
];

function cellNeighbors(state: DioramaState, x: number, y: number): { water: number; land: number; plant: number; building: number; dock: number; path: number } {
  const out = { water: 0, land: 0, plant: 0, building: 0, dock: 0, path: 0 };
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [dx, dy] of dirs) {
    const nx = x + dx!;
    const ny = y + dy!;
    if (nx < 0 || ny < 0 || nx >= state.size || ny >= state.size) continue;
    const t = state.terrain[ny * state.size + nx];
    if (t === 'water') out.water += 1;
    else if (t === 'path') {
      out.path += 1;
      out.land += 1;
    } else out.land += 1;
    const it = state.items.find((o) => o.x === nx && o.y === ny);
    if (it) {
      const def = DIORAMA_ITEM_MAP[it.item];
      if (it.item === 'dock') out.dock += 1;
      if (def?.cat === 'plant') out.plant += 1;
      if (def?.cat === 'building') out.building += 1;
    }
  }
  return out;
}

function scoreCellFor(state: DioramaState, itemId: string, x: number, y: number): number {
  const half = (state.size - 1) / 2;
  const dc = Math.hypot(x - half, y - half);
  const def = DIORAMA_ITEM_MAP[itemId];
  if (!def) return -1e9;
  const nb = cellNeighbors(state, x, y);
  let s = -dc * 1.2;
  // 轻微抖动，避免每次都是完全对称的摆法
  s += ((x * 73 + y * 131 + itemId.length * 17) % 11) * 0.22;
  if (def.cat === 'building') {
    s += nb.path * 1.6 + (nb.building > 0 ? 0.4 : 0) - (itemId === 'windmill' || itemId === 'lighthouse' ? -dc * 1.5 : 0);
    if (itemId === 'lighthouse') s += nb.water * 2.6;
    if (itemId === 'cafe') s += nb.path * 2.2;
  } else if (def.cat === 'plant') {
    s += nb.building * 1.5 + nb.plant * 0.5;
    if (itemId === 'tree-sakura') s += nb.path * 1.5;
  } else {
    if (itemId === 'dock') s = nb.land * 3 - dc * 0.6 + ((x + y) % 2) * 0.3;
    else if (itemId === 'boat') s = nb.dock * 5 + nb.water * 0.6 - dc * 0.8;
    else if (itemId === 'lighthouse') s += nb.water * 2;
    else if (itemId === 'reeds') s = nb.water > 0 ? nb.land * 1.5 - dc * 0.4 : -1e9;
    else if (itemId === 'rock-s') s = nb.water > 0 ? 2 - dc * 0.3 : -1e9;
    else if (itemId === 'lamp') s += nb.path * 2 + nb.building * 1.2;
    else if (itemId === 'bench') s += nb.path * 2.4 + nb.plant * 0.6;
    else if (itemId === 'well') s += nb.building * 2.2;
    else if (itemId === 'fence') s += nb.path * 1.2 + nb.building * 0.8 - dc * 0.4;
    else if (itemId === 'rock-l') s += nb.plant * 0.6;
  }
  return s;
}

function bestCellFor(state: DioramaState, itemId: string): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bestScore = -1e8;
  for (let y = 0; y < state.size; y += 1) {
    for (let x = 0; x < state.size; x += 1) {
      if (!canPlace(state, itemId, x, y).ok) continue;
      const s = scoreCellFor(state, itemId, x, y);
      if (s > bestScore) {
        bestScore = s;
        best = { x, y };
      }
    }
  }
  if (!best || bestScore < -1e6) return null;
  return best;
}

/** 先补齐主题目标（item 直接摆该物品；category 轮流取该分类里尚未用到的物品）；每日 / 主题挑战的自动演示靠它通关 */
function placeGoalItems(target: DioramaState, stopAt: number): number {
  let placed = 0;
  const limit = Math.min(stopAt, maxItemsFor(target.size));
  const catCursor: Record<string, number> = {};
  for (let pass = 0; pass < 3 && target.items.length < limit; pass += 1) {
    const statuses = themeGoalStatus(target);
    let progressed = false;
    for (const st of statuses) {
      const goal = st.goal;
      let need = goal.count - st.have;
      while (need > 0 && target.items.length < limit) {
        let id: string | null = null;
        if (goal.kind === 'item') id = itemDef(goal.key) ? goal.key : null;
        else {
          const pool = itemsByCategory(goal.key as ItemCategory);
          if (pool.length > 0) {
            const cur = catCursor[goal.key] ?? 0;
            id = pool[cur % pool.length]!.id;
            catCursor[goal.key] = cur + 1;
          }
        }
        if (!id) break;
        const cell = bestCellFor(target, id);
        if (!cell || !placeItem(target, id, cell.x, cell.y, (cell.x + cell.y) % 4)) break;
        placed += 1;
        need -= 1;
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  return placed;
}

/** 在当前沙盘上按 PLAN 顺序尽可能摆满 maxItems 件（不产生事件残留；调用方自行清理 undo/events） */
function autoDecorate(target: DioramaState, maxItems: number): number {
  let placed = 0;
  if (target.theme) placed += placeGoalItems(target, maxItems);
  let round = 0;
  while (target.items.length < Math.min(maxItems, maxItemsFor(target.size)) && round < 6) {
    let progressed = false;
    for (const id of DECOR_PLAN) {
      if (target.items.length >= maxItems) break;
      if (round === 0 && target.items.some((it) => it.item === id)) continue;
      const cell = bestCellFor(target, id);
      if (!cell) continue;
      if (placeItem(target, id, cell.x, cell.y, (cell.x + cell.y) % 4)) {
        placed += 1;
        progressed = true;
      }
    }
    round += 1;
    if (!progressed) break;
  }
  return placed;
}

// ---------------------------------------------------------------------------
// 进入 / 退出各阶段
// ---------------------------------------------------------------------------

function setPhase(p: Phase): void {
  phase = p;
  ui.setPhase(p);
}

function resetInteraction(): void {
  selectedItemId = null;
  selectedPlacedId = null;
  scene.setSelected(null);
  scene.setHover(null);
}

function enterPlaying(mode: PlayMode): void {
  playMode = mode;
  resetInteraction();
  photoMode = false;
  ui.setPhotoMode(false);
  if (!state) return;
  kSetAutoCycle(state, options.autoCycle);
  state.timeOfDay = ((state.timeOfDay % 24) + 24) % 24;
  evaluation = evaluateDiorama(state);
  lastRating = evaluation.rating;
  bestNotified = false;
  drainDioramaEvents(state);
  scene.setMode(false, false);
  setPhase('playing');
  applyTiltShift();
  refreshHud(true);
  ensureBgm(true);
  const ev = evaluation;
  ui.live(`${t('hud.score')} ${ev.score} · ${t(`rank.${ev.rating}`)}`);
}

function startFree(continueSave: boolean, overrides: { size?: number; seed?: number; timeOfDay?: number; weather?: Weather } = {}): void {
  const saved = continueSave ? readSave() : null;
  if (saved) {
    state = saved.state;
    ui.toast(t('toast.restored'));
  } else {
    const size = overrides.size ?? options.gridSize;
    const seed = overrides.seed ?? ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);
    state = createDiorama({ mode: 'free', size, seed, timeOfDay: overrides.timeOfDay ?? options.startTime, weather: overrides.weather ?? 'clear' });
    state.autoCycle = options.autoCycle;
  }
  enterPlaying('free');
}

function startDaily(dayKey?: string, now?: Date): void {
  const key = dayKey ?? dailyKeyFor(now ?? new Date());
  state = createDiorama({ mode: 'daily', dayKey: key });
  enterPlaying('daily');
}

function startTheme(index: number): void {
  const i = clamp(Math.round(index), 0, DIORAMA_THEME_COUNT - 1);
  const tpl = DIORAMA_THEMES[i]!;
  const st = createDiorama({ mode: 'free', size: 9, seed: tpl.seed, timeOfDay: options.startTime });
  st.theme = themeByIndex(i, tpl.seed);
  state = st;
  enterPlaying('theme');
}

function toMenu(): void {
  if (ui.openSheet !== 'none') ui.closeSheet();
  if (photoMode) {
    photoMode = false;
    ui.setPhotoMode(false);
  }
  if (state && playMode === 'free') saveNow(true);
  state = null;
  evaluation = null;
  sheetReturn = 'none';
  resetInteraction();
  stopBgm();
  if (scene) scene.setMode(true, false);
  setPhase('menu');
  refreshMenu();
}

function pause(): void {
  if (phase !== 'playing' || photoMode) return;
  if (state && playMode === 'free') saveNow(true);
  setPhase('paused');
  sheetReturn = 'none';
  refreshHud();
  ui.showSheet('pause');
  cue('ui.tap');
}

function resume(): void {
  if (phase !== 'paused') return;
  sheetReturn = 'none';
  setPhase('playing');
  refreshHud();
}

function restartLevel(): void {
  ui.closeSheet();
  sheetReturn = 'none';
  if (!state) return;
  if (playMode === 'daily') {
    startDaily(state.dayKey ?? undefined);
    return;
  }
  if (playMode === 'theme' && state.theme) {
    startTheme(state.theme.index);
    return;
  }
  if (resetIsland(state)) {
    selectedPlacedId = null;
    scene.setSelected(null);
    handlePostMutation(state.items.length === 0 ? 0 : evaluation?.score ?? 0, true);
    ui.toast(t('pop.reset'));
  }
  setPhase('playing');
  refreshHud();
}

// ---------------------------------------------------------------------------
// 画质 / BGM / 可见性
// ---------------------------------------------------------------------------

function ensureBgm(force = false): void {
  if (phase === 'menu' || !state) return;
  const now = performance.now();
  if (!force && now - bgmTickAt < 1800) return;
  bgmTickAt = now;
  const key = bgmFor(playMode === 'free' ? 'free' : playMode === 'daily' ? 'daily' : 'theme', state.timeOfDay);
  if (audio.director.currentMusic !== key.id) {
    try {
      audio.director.playMusic(key.id, { url: key.url, loop: true, volume: 1 });
    } catch {
      /* ignore */
    }
  }
}

function stopBgm(): void {
  try {
    audio?.director.stopMusic();
  } catch {
    /* ignore */
  }
}

function syncFullscreen(on: boolean): void {
  if (on) appEl.dataset.fullscreen = '1';
  else delete appEl.dataset.fullscreen;
  if (phase !== 'boot' && state && evaluation) refreshHud();
}

function toggleFullscreen(): void {
  if (!platform.fullscreen.isSupported) {
    ui.toast(t('toast.fullscreenFail'));
    return;
  }
  void platform.toggleFullscreen(appEl).then((ok) => {
    const on = platform.fullscreen.isFullscreen;
    syncFullscreen(on);
    if (on) acquireWakeLock();
    else releaseWakeLock();
    if (ok) cue('ui.toggle');
  });
}

function onVisibilityChange(active: boolean): void {
  const hidden = active === undefined ? document.visibilityState === 'hidden' : !active;
  try {
    audio?.director.handleVisibility(hidden);
  } catch {
    /* ignore */
  }
  if (hidden) {
    if (saveTimer > 0 && playMode === 'free') saveNow(true);
    if (phase === 'playing' && !photoMode) pause();
    releaseWakeLock();
  } else if (appEl.dataset.fullscreen === '1') {
    acquireWakeLock();
  }
}

function onFirstGesture(): void {
  if (unlockedOnce) return;
  unlockedOnce = true;
  void audio.unlockAndPreload().then(() => {
    if (phase !== 'menu' && state) ensureBgm(true);
    // 首次解锁后把导演音量同步到 UI
    auditAudioUI();
  });
}

// ---------------------------------------------------------------------------
// 摆放 / 选择 / 撤回 的玩法操作
// ---------------------------------------------------------------------------

function currentScore(): number {
  return evaluation?.score ?? 0;
}

function popAtCell(x: number, y: number, text: string, tone: 'good' | 'bad' = 'good', lift = 1.05): void {
  if (!state) return;
  const p = scene.projectCell(x, y, lift);
  if (!p.visible) return;
  ui.popAt(p.x, p.y, text, tone);
}

function announcePlace(itemId: string): void {
  if (!state || !evaluation) return;
  ui.live(t('live.placed', { name: itemName(itemId), score: evaluation.score }));
}

function handlePostMutation(prevScore: number, silent = false): void {
  if (!state) return;
  const events = drainDioramaEvents(state);
  let themeJustDone = false;
  let resetJust = false;
  let placeEv: Extract<DioramaEvent, { type: 'place' }> | null = null;
  let removeEv: Extract<DioramaEvent, { type: 'remove' }> | null = null;
  let rotateEv: boolean = false;
  for (const ev of events) {
    if (ev.type === 'place') placeEv = ev;
    else if (ev.type === 'remove') removeEv = ev;
    else if (ev.type === 'rotate') rotateEv = true;
    else if (ev.type === 'themeComplete') themeJustDone = true;
    else if (ev.type === 'reset') resetJust = true;
    else if (ev.type === 'undo') cue('game.powerdown');
    else if (ev.type === 'redo') cue('obj.magnet');
    else if (ev.type === 'import') cue('ui.confirm');
  }
  if (placeEv && !silent) {
    cue('game.score');
    haptic('light');
  }
  if (removeEv && !silent) {
    cue('obj.wood-break');
    haptic('light');
  }
  if (rotateEv && !silent) {
    cue('game.slide');
    haptic('light');
  }
  if (resetJust && !silent) cue('obj.explosion');

  const prevEval = evaluation;
  const prevRating = lastRating;
  evaluation = evaluateDiorama(state);
  const score = evaluation.score;

  scene.emitEvents(events, state);
  if (events.length > 0) scene.setSelected(selectedPlacedId);

  // 分数飘字
  if (!silent) {
    const delta = score - prevScore;
    if (delta !== 0) {
      if (placeEv) popAtCell(placeEv.x, placeEv.y, delta > 0 ? `+${delta}` : `${delta}`, delta > 0 ? 'good' : 'bad', 1.15);
      else if (removeEv) popAtCell(removeEv.x, removeEv.y, `${delta}`, 'bad', 0.9);
      else if (rotateEv || events.some((e) => e.type === 'undo' || e.type === 'redo')) {
        const p = scene.projectCell((state.size - 1) / 2, (state.size - 1) / 2, 1.6);
        ui.popAt(p.x, p.y, delta > 0 ? `+${delta}` : `${delta}`, delta > 0 ? 'good' : 'bad');
      }
    }
    if (evaluation.rating > prevRating) {
      ui.toast(t('pop.rankUp', { name: t(`rank.${evaluation.rating}`) }));
      cue('ui.win');
      haptic('success');
    }
  }
  lastRating = evaluation.rating;

  // 纪录与主题达成
  if (themeJustDone && state.theme) {
    const rec = recordResult(storage, {
      mode: playMode === 'daily' ? 'daily' : 'theme',
      dayKey: state.dayKey ?? '',
      themeIndex: state.theme.index,
      score,
      themeComplete: true,
    });
    if (playMode === 'daily') {
      ui.toast(t('toast.dailyDone', { n: rec.streak }));
      ui.live(t('toast.dailyDone', { n: rec.streak }));
    } else {
      ui.toast(t('toast.themeDone', { title: themeTitle(state.theme) }));
      ui.live(t('live.theme', { title: themeTitle(state.theme) }));
    }
    haptic('success');
    // 1.2.0-rc：主题达成时通知导出层播放所选片尾视频（若用户选了片尾；未选 / reduced-motion 时为无操作）
    try { window.dispatchEvent(new Event('g3d:outro')); } catch { /* 忽略 */ }
  } else if (events.some((e) => e.type === 'place' || e.type === 'remove' || e.type === 'rotate' || e.type === 'undo' || e.type === 'redo')) {
    // 非达成时刻：仍写入最好成绩（每日仅记录已达成，见 recordResult）；首次刷新自由沙盘最高分给一次轻提示
    const rec = recordResult(storage, {
      mode: playMode,
      dayKey: state.dayKey ?? '',
      themeIndex: playMode === 'theme' && state.theme ? state.theme.index : -1,
      score,
      themeComplete: !!evaluation.themeComplete,
    });
    if (playMode === 'free' && rec.isNewBest && score > 0) {
      if (!bestNotified && prevScore > 0) {
        bestNotified = true;
        ui.toast(t('toast.newBest'));
      } else if (prevScore === 0) {
        bestNotified = true;
      }
    }
  }
  void prevEval;

  if (placeEv) announcePlace(placeEv.item);
  else if (removeEv) ui.live(t('live.removed', { name: itemName(removeEv.item) }));

  if (state.items.length === 0 && selectedPlacedId != null) {
    selectedPlacedId = null;
    scene.setSelected(null);
  }
  if (selectedPlacedId != null && !state.items.some((it) => it.id === selectedPlacedId)) {
    selectedPlacedId = null;
    scene.setSelected(null);
  }
  scheduleSave();
  refreshHud();
}

function tryPlace(itemId: string, x: number, y: number, rot = 0): { ok: boolean; reason?: string; id?: number; score?: number } {
  if (!state || !evaluation) return { ok: false, reason: 'no-state' };
  if (phase !== 'playing' || photoMode) return { ok: false, reason: 'not-playing' };
  const check = canPlace(state, itemId, x, y);
  if (!check.ok) {
    const reason = check.reason ?? 'terrain';
    cue('ui.error');
    haptic('error');
    popAtCell(x, y, t(`place.fail.${reason}`), 'bad', 0.5);
    scene.emitTap(x, y, state, false);
    if (reason === 'limit') ui.toast(t('toast.limitReached', { max: maxItemsFor(state.size) }));
    ui.live(t(`place.fail.${reason}`));
    return { ok: false, reason };
  }
  const prevScore = evaluation.score;
  const ok = placeItem(state, itemId, x, y, rot);
  if (!ok) return { ok: false, reason: 'place-failed' };
  const id = state.nextId - 1;
  handlePostMutation(prevScore);
  return { ok: true, id, score: evaluation?.score };
}

function selectInHand(id: string | null): void {
  if (id !== null && !DIORAMA_ITEM_MAP[id]) return;
  selectedItemId = id;
  if (id !== null) {
    selectedPlacedId = null;
    scene.setSelected(null);
    inHandCat = DIORAMA_ITEM_MAP[id]!.cat;
    if (ui.openSheet !== 'none') ui.closeSheet();
    cue('ui.tap');
    haptic('select');
  } else {
    cue('ui.cancel');
  }
  scene.setHover(null);
  refreshHud();
}

function selectPlacedAt(x: number, y: number): boolean {
  if (!state) return false;
  const it = selectItemAt(state, x, y);
  if (!it) return false;
  selectedPlacedId = it.id;
  selectedItemId = null;
  scene.setSelected(it.id);
  cue('ui.tap');
  haptic('select');
  ui.live(t('sel.placed', { name: itemName(it.item) }));
  refreshHud();
  return true;
}

function rotateSelected(): boolean {
  if (!state || !evaluation || selectedPlacedId == null) return false;
  const prevScore = evaluation.score;
  if (!rotateItem(state, selectedPlacedId)) return false;
  handlePostMutation(prevScore);
  return true;
}

function removeSelected(): boolean {
  if (!state || !evaluation || selectedPlacedId == null) return false;
  const id = selectedPlacedId;
  const prevScore = evaluation.score;
  if (!removeItem(state, id)) return false;
  selectedPlacedId = null;
  scene.setSelected(null);
  handlePostMutation(prevScore);
  return true;
}

function doUndo(): boolean {
  if (!state || !evaluation || canUndo(state) === false) return false;
  const prevScore = evaluation.score;
  if (!undoDiorama(state)) return false;
  handlePostMutation(prevScore);
  return true;
}

function doRedo(): boolean {
  if (!state || !evaluation || canRedo(state) === false) return false;
  const prevScore = evaluation.score;
  if (!redoDiorama(state)) return false;
  handlePostMutation(prevScore);
  return true;
}

function changeWeather(w: Weather): boolean {
  if (!state || !evaluation) return false;
  const prevScore = evaluation.score;
  if (!kSetWeather(state, w)) return false;
  drainDioramaEvents(state);
  evaluation = evaluateDiorama(state);
  cue('game.splash');
  haptic('light');
  const p = scene.projectCell(Math.floor(state.size / 2), Math.floor(state.size / 2), 1.7);
  ui.popAt(p.x, p.y, `☁ ${weatherName(w)}`);
  ui.live(t('live.weather', { name: weatherName(w) }));
  handlePostMutation(prevScore, true);
  return true;
}

function changeTime(value: number, fromSlider = false): boolean {
  if (!state || !evaluation) return false;
  const wasAuto = state.autoCycle;
  if (wasAuto && fromSlider) {
    state.autoCycle = false;
    options = { ...options, autoCycle: false };
    saveOptions(storage, options);
  }
  const prevScore = evaluation.score;
  const changed = kSetTimeOfDay(state, value);
  if (!changed) {
    if (wasAuto && fromSlider) refreshHud();
    return false;
  }
  drainDioramaEvents(state);
  const now = performance.now();
  if (!fromSlider || now - lastTimeCue > 140) {
    lastTimeCue = now;
    cue('game.shield');
  }
  handlePostMutation(prevScore, true);
  if (fromSlider) haptic('light');
  return true;
}

function toggleAutoCycle(): void {
  if (!state) return;
  const next = !state.autoCycle;
  kSetAutoCycle(state, next);
  options = { ...options, autoCycle: next };
  saveOptions(storage, options);
  cue('ui.toggle');
  haptic('select');
  ui.toast(t(next ? 'time.autoOn' : 'time.autoOff'));
  refreshHud();
}

// ---------------------------------------------------------------------------
// 分享码 / 导入
// ---------------------------------------------------------------------------

function shareModel(): { code: string; bytes: number; empty: boolean } {
  if (!state || state.items.length === 0) return { code: '', bytes: 0, empty: true };
  try {
    const r = encodeShareCodeDetailed(state);
    return { code: r.code, bytes: r.bytes, empty: false };
  } catch {
    return { code: '', bytes: 0, empty: true };
  }
}

function openShareSheet(): void {
  sheetReturn = phase === 'menu' ? 'menu' : phase === 'paused' ? 'pause' : 'none';
  if (phase === 'paused') sheetReturn = 'pause';
  const sm = shareModel();
  ui.showSheet('share');
  ui.setShareData(sm.code, sm.bytes, sm.empty);
  cue('ui.tap');
}

function copyShare(): void {
  const sm = shareModel();
  if (sm.empty) return;
  const done = (): void => {
    cue('ui.confirm');
    haptic('light');
    ui.toast(t('share.copied'));
    ui.live(t('share.copied'));
  };
  const fallback = (): void => {
    const ta = document.getElementById('dio-share-code') as HTMLTextAreaElement | null;
    if (ta) {
      ta.focus();
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      if (ok) {
        done();
        return;
      }
    }
    ui.toast(t('share.copyFail'));
  };
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(sm.code).then(done).catch(fallback);
  } else {
    fallback();
  }
}

function importShare(raw: string): { ok: boolean; error?: string } {
  const res = restoreFromShareCode(raw);
  if (!res.ok) {
    ui.setShareError(t('share.importFail', { reason: res.error }));
    cue('ui.error');
    haptic('error');
    return { ok: false, error: res.error };
  }
  const st = res.state;
  state = st;
  playMode = st.mode === 'daily' ? 'daily' : 'free';
  photoMode = false;
  ui.closeSheet();
  sheetReturn = 'none';
  resetInteraction();
  evaluation = evaluateDiorama(st);
  lastRating = evaluation.rating;
  drainDioramaEvents(st);
  ui.setPhase('playing');
  scene.setMode(false, false);
  applyTiltShift();
  refreshHud(true);
  ensureBgm(true);
  cue('ui.unlock');
  haptic('success');
  ui.toast(t('share.importOk', { n: st.items.length }));
  ui.live(t('live.import', { n: st.items.length }));
  if (playMode === 'free') saveNow(true);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// 拍照模式
// ---------------------------------------------------------------------------

function enterPhoto(): void {
  if (phase !== 'playing' || !state || !evaluation) return;
  photoMode = true;
  photoDataUrl = '';
  selectedPlacedId = null;
  selectedItemId = null;
  scene.setSelected(null);
  scene.setHover(null);
  scene.setMode(false, true);
  applyTiltShift();
  ui.setHudVisible(false);
  ui.setPhotoMode(true);
  syncInsets();
  ui.live(t('photo.title'));
  cue('ui.tap');
  haptic('select');
}

function exitPhoto(): void {
  if (!photoMode) return;
  photoMode = false;
  ui.setPhotoMode(false);
  scene.setMode(false, false);
  applyTiltShift();
  refreshHud();
  updateViewReport();
}

function composePostcard(raw: string): void {
  const seq = ++photoSeq;
  const img = new Image();
  img.onload = () => {
    if (seq !== photoSeq || destroyed) return;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) {
      photoDataUrl = raw;
      return;
    }
    ctx.drawImage(img, 0, 0, w, h);
    const s = Math.max(1, Math.min(w, h) / 390);
    // 底部渐晕 + 水印
    const grad = ctx.createLinearGradient(0, h - 120 * s, 0, h);
    grad.addColorStop(0, 'rgba(6,20,34,0)');
    grad.addColorStop(1, 'rgba(6,20,34,0.62)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, h - 120 * s, w, 120 * s);
    const wm = translate(options.lang, 'photo.watermark');
    ctx.font = `900 ${Math.round(22 * s)}px "PingFang SC","Microsoft YaHei UI",system-ui,sans-serif`;
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(255,248,236,0.96)';
    ctx.shadowColor = 'rgba(4,16,28,0.65)';
    ctx.shadowBlur = 10 * s;
    ctx.shadowOffsetY = 2 * s;
    const pad = Math.round(20 * s);
    ctx.fillText(wm, pad, h - pad - Math.round(16 * s));
    // 左侧小太阳徽标
    ctx.beginPath();
    ctx.arc(pad + Math.round(9 * s), h - pad - Math.round(46 * s), Math.round(8 * s), 0, Math.PI * 2);
    ctx.fillStyle = '#ffb35c';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.font = `700 ${Math.round(12 * s)}px "PingFang SC","Microsoft YaHei UI",system-ui,sans-serif`;
    ctx.fillStyle = 'rgba(255,244,226,0.82)';
    ctx.fillText('TINY ISLE 3D · v1.1.0', pad + Math.round(24 * s), h - pad - Math.round(41 * s));
    ctx.textAlign = 'right';
    const d = new Date();
    const stamp = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
    ctx.fillText(stamp, w - pad, h - pad - Math.round(16 * s));
    ctx.textAlign = 'left';
    try {
      photoDataUrl = c.toDataURL('image/jpeg', 0.92);
    } catch {
      photoDataUrl = raw;
    }
    if (photoMode) ui.setPhotoCard(photoDataUrl);
    ui.live(t('live.photo'));
  };
  img.onerror = () => {
    if (seq !== photoSeq) return;
    photoDataUrl = raw;
    if (photoMode) ui.setPhotoCard(photoDataUrl);
  };
  img.src = raw;
}

function shoot(): boolean {
  if (!photoMode || !state || !stage) return false;
  try {
    scene.sync(state, 0);
    stage.render(16.7);
    const raw = canvasEl.toDataURL('image/png');
    cue('beat.perfect');
    haptic('medium');
    const p = scene.projectCell(Math.floor(state.size / 2), Math.floor(state.size / 2), 1.2);
    ui.popAt(p.x, p.y, t('pop.photo'));
    composePostcard(raw);
    return true;
  } catch (err) {
    errors.push(`shoot: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

function downloadPhoto(): void {
  if (!photoDataUrl) return;
  try {
    const a = document.createElement('a');
    a.href = photoDataUrl;
    a.download = `tiny-isle-${Date.now()}.jpg`;
    document.body.append(a);
    a.click();
    a.remove();
    cue('ui.confirm');
    haptic('light');
  } catch {
    ui.toast(t('share.copyFail'));
  }
}

function retakePhoto(): void {
  photoDataUrl = '';
  photoCardOpenReset();
  ui.setPhotoCardOpen(false);
  ui.setPhotoMode(true);
}

function photoCardOpenReset(): void {
  /* 占位：保持与 ui 内部状态同步的可读调用点 */
}

// ---------------------------------------------------------------------------
// 主题挑战卡片
// ---------------------------------------------------------------------------

function themeCards(): ThemeCardModel[] {
  const bests = loadBests(storage);
  return DIORAMA_THEMES.map((tpl, i) => ({
    index: i,
    title: options.lang === 'en' ? tpl.titleEn : tpl.title,
    desc: options.lang === 'en' ? tpl.descEn : tpl.desc,
    best: bests.themes[i] ?? 0,
    goals: tpl.goals.map(goalText),
    done: (bests.themes[i] ?? 0) > 0,
  }));
}

function openThemesSheet(): void {
  sheetReturn = phase === 'menu' ? 'menu' : phase === 'paused' ? 'pause' : 'none';
  ui.setThemeCards(themeCards());
  ui.showSheet('themes');
  cue('ui.tap');
}

function closeSheetFlow(): void {
  const cur = ui.openSheet;
  if (cur === 'none') return;
  ui.closeSheet();
  if (cur === 'pause') {
    if (phase === 'paused') {
      phase = 'playing';
      ui.setPhase('playing');
      refreshHud();
    }
    sheetReturn = 'none';
    cue('ui.cancel');
    return;
  }
  if (phase === 'paused') {
    ui.showSheet('pause');
    return;
  }
  sheetReturn = 'none';
  cue('ui.cancel');
}

function openSheetFlow(name: SheetName): void {
  if (name === 'none') {
    closeSheetFlow();
    return;
  }
  if (name === 'settings' || name === 'howto') {
    sheetReturn = phase === 'menu' ? 'menu' : 'pause';
  }
  const ins = ui.sceneInsets();
  void ins;
  ui.showSheet(name);
  cue('ui.tap');
}

function applyThemePlay(index: number): void {
  ui.closeSheet();
  sheetReturn = 'none';
  startTheme(index);
  cue('ui.go');
  haptic('select');
}

// ---------------------------------------------------------------------------
// UI 回调
// ---------------------------------------------------------------------------

const uiHandlers: UIHandlers = {
  onStartFree(continueSave) {
    onFirstGesture();
    cue('ui.go');
    haptic('medium');
    startFree(continueSave);
  },
  onNewFreeIsland() {
    onFirstGesture();
    cue('ui.go');
    haptic('medium');
    clearSaveOnNew();
    startFree(false);
  },
  onStartDaily() {
    onFirstGesture();
    cue('ui.go');
    haptic('medium');
    startDaily();
  },
  onOpenThemes() {
    onFirstGesture();
    openThemesSheet();
  },
  onPlayTheme(index) {
    onFirstGesture();
    applyThemePlay(index);
  },
  onTogglePause() {
    if (phase === 'playing') pause();
    else if (phase === 'paused') resume();
  },
  onResume() {
    cue('ui.confirm');
    resume();
  },
  onRestart() {
    cue('ui.confirm');
    restartLevel();
  },
  onToMenu() {
    cue('ui.cancel');
    toMenu();
  },
  onSelectItem(id) {
    selectInHand(id);
  },
  onCategory(cat) {
    inHandCat = cat;
    if (selectedItemId && DIORAMA_ITEM_MAP[selectedItemId]?.cat !== cat) selectedItemId = null;
    cue('ui.tap');
    refreshHud();
  },
  onRotateSelected() {
    rotateSelected();
  },
  onRemoveSelected() {
    removeSelected();
  },
  onUndo() {
    doUndo();
  },
  onRedo() {
    doRedo();
  },
  onSetWeather(w) {
    changeWeather(w);
  },
  onSetTime(v) {
    changeTime(v, true);
  },
  onToggleAutoCycle() {
    toggleAutoCycle();
  },
  onOpenSheet(name) {
    if (name === 'share') openShareSheet();
    else if (name === 'themes') openThemesSheet();
    else openSheetFlow(name);
  },
  onCloseSheet() {
    closeSheetFlow();
  },
  onEnterPhoto() {
    enterPhoto();
  },
  onExitPhoto() {
    exitPhoto();
  },
  onShoot() {
    shoot();
  },
  onDownloadPhoto() {
    downloadPhoto();
  },
  onRetakePhoto() {
    retakePhoto();
  },
  onCopyShare() {
    copyShare();
  },
  onImportShare(code) {
    const r = importShare(code);
    void r;
  },
  onSetting(key, value) {
    if ((key as string) === 'mute') {
      applyOptionsPatch({ mute: value as unknown as boolean });
    } else {
      applyOptionsPatch({ [key]: value } as Partial<GameOptions>);
      if (key === 'autoCycle' && state) {
        // 开/关后给出反馈
        ui.toast(t(value ? 'time.autoOn' : 'time.autoOff'));
      }
    }
    cue('ui.toggle');
    haptic('select');
    if (ui.openSheet === 'settings') ui.showSheet('settings');
  },
  onSetMusic(v) {
    audio.director.setMusicVolume(clamp(v, 0, 1));
    auditAudioUI();
  },
  onSetSfx(v) {
    audio.director.setSfxVolume(clamp(v, 0, 1));
    auditAudioUI();
  },
  onFullscreen() {
    toggleFullscreen();
  },
  onGridSize(size) {
    applyOptionsPatch({ gridSize: size });
    cue('ui.toggle');
    haptic('select');
    refreshMenu();
  },
};

function clearSaveOnNew(): void {
  // 新岛不立刻清掉旧存档：等新岛真的摆上第一件、自动存档时才覆盖；此处仅确保恢复不会误读旧档
  saveTimer = 0;
}

// ---------------------------------------------------------------------------
// 指针输入：拖拽环绕 / 捏合 / 滚轮 / 点击摆放
// ---------------------------------------------------------------------------

interface PointerTrack {
  x: number;
  y: number;
  sx: number;
  sy: number;
  t: number;
  moved: boolean;
  type: string;
}
const pointers = new Map<number, PointerTrack>();
let pinchDist = 0;
let tapGuardUntil = 0;

const UI_BLOCK_SELECTOR = '.dio-dock, .dio-top, .dio-skybar, .dio-goals, .dio-selbar, .dio-menu, .dio-sheet-layer, .dio-sheet, .dio-photo__top, .dio-photo__bottom, .dio-photo__result, .dio-toast, .dio-btn, .dio-iconbtn';

function canvasRect(): { left: number; top: number; width: number; height: number } {
  const r = canvasEl.getBoundingClientRect();
  return { left: r.left, top: r.top, width: Math.max(1, r.width), height: Math.max(1, r.height) };
}

function pointerBlocked(ev: PointerEvent): boolean {
  if (destroyed) return true;
  if (phase !== 'playing') return true;
  if (ui.openSheet !== 'none') return true;
  if (boardBlocked()) return true;
  const el = ev.target as HTMLElement | null;
  if (el && typeof el.closest === 'function' && el.closest(UI_BLOCK_SELECTOR)) return true;
  return false;
}

function boardBlocked(): boolean {
  return ui.photoCardOpen;
}

function onPointerDown(ev: PointerEvent): void {
  if (pointerBlocked(ev)) return;
  if (ev.pointerType === 'mouse' && ev.button !== 0) return;
  onFirstGesture();
  pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, sx: ev.clientX, sy: ev.clientY, t: performance.now(), moved: false, type: ev.pointerType });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchDist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
  }
  if (ev.pointerType === 'mouse' && pointers.size === 1) updateHoverFromPointer(ev.clientX, ev.clientY);
}

function updateHoverFromPointer(cx: number, cy: number): void {
  if (!state || photoMode || !selectedItemId || phase !== 'playing') {
    scene.setHover(null);
    return;
  }
  const cell = scene.pickCell(cx, cy, canvasRect());
  if (!cell) {
    scene.setHover(null);
    return;
  }
  scene.setHover({ x: cell.x, y: cell.y, valid: canPlace(state, selectedItemId, cell.x, cell.y).ok });
}

function onPointerMove(ev: PointerEvent): void {
  const rec = pointers.get(ev.pointerId);
  if (!rec) {
    if (ev.pointerType === 'mouse' && phase === 'playing' && ui.openSheet === 'none' && !photoMode) updateHoverFromPointer(ev.clientX, ev.clientY);
    return;
  }
  const dx = ev.clientX - rec.x;
  const dy = ev.clientY - rec.y;
  rec.x = ev.clientX;
  rec.y = ev.clientY;
  if (!rec.moved && Math.hypot(ev.clientX - rec.sx, ev.clientY - rec.sy) > 7) rec.moved = true;

  if (pointers.size >= 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
    if (pinchDist > 0 && d > 0) {
      scene.zoomBy(pinchDist / d);
      pinchDist = d;
    }
    scene.setHover(null);
    return;
  }
  if (rec.moved && (ev.pointerType !== 'mouse' || ev.buttons === 1)) {
    scene.orbitBy(dx, dy);
    scene.setHover(null);
  } else if (ev.pointerType === 'mouse' && !photoMode) {
    updateHoverFromPointer(ev.clientX, ev.clientY);
  }
}

function finishPointer(ev: PointerEvent, cancelled: boolean): void {
  const rec = pointers.get(ev.pointerId);
  pointers.delete(ev.pointerId);
  if (pointers.size < 2) pinchDist = 0;
  if (!rec || cancelled) return;
  const dur = performance.now() - rec.t;
  const isTap = !rec.moved && dur < 600 && pointers.size === 0;
  if (isTap) handleTap(ev.clientX, ev.clientY);
}

function onPointerUp(ev: PointerEvent): void {
  finishPointer(ev, false);
}

function onWheel(ev: WheelEvent): void {
  if (phase !== 'playing' || ui.openSheet !== 'none' || boardBlocked()) return;
  const el = ev.target as HTMLElement | null;
  if (el && typeof el.closest === 'function' && el.closest(UI_BLOCK_SELECTOR)) return;
  ev.preventDefault();
  scene.zoomBy(ev.deltaY > 0 ? 1.08 : 0.925);
}

/** 点击画布：命中已摆物品→选中；手上有摆件且格子可放→摆放+保留手上物品；空点→取消选中 */
function handleTap(clientX: number, clientY: number, debugForce = false): { ok: boolean; action: string; reason?: string; cell?: { x: number; y: number } } {
  if (!state || !evaluation) return { ok: false, action: 'none' };
  if (!debugForce && (phase !== 'playing' || photoMode || ui.openSheet !== 'none' || boardBlocked())) return { ok: false, action: 'blocked' };
  const cell = scene.pickCell(clientX, clientY, canvasRect());
  if (!cell) {
    if (selectedPlacedId != null) {
      selectedPlacedId = null;
      scene.setSelected(null);
      refreshHud();
    }
    return { ok: false, action: 'miss' };
  }
  const existing = selectItemAt(state, cell.x, cell.y);
  if (existing) {
    selectPlacedAt(cell.x, cell.y);
    return { ok: true, action: 'select', cell };
  }
  if (selectedItemId) {
    const r = tryPlace(selectedItemId, cell.x, cell.y, 0);
    if (r.ok) {
      scene.emitTap(cell.x, cell.y, state, true);
      return { ok: true, action: 'place', cell };
    }
    return { ok: false, action: 'place', reason: r.reason, cell };
  }
  if (selectedPlacedId != null) {
    selectedPlacedId = null;
    scene.setSelected(null);
    cue('ui.cancel');
    refreshHud();
    return { ok: true, action: 'deselect', cell };
  }
  return { ok: true, action: 'empty', cell };
}

function onKeyDown(ev: KeyboardEvent): void {
  if (phase !== 'playing' || ui.openSheet !== 'none' || photoMode) return;
  const tag = (ev.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (ev.key >= '1' && ev.key <= '8') {
    const list = itemsByCategory(inHandCat);
    const def = list[Number(ev.key) - 1];
    if (def) selectInHand(def.id === selectedItemId ? null : def.id);
  } else if (ev.key === 'Tab') {
    ev.preventDefault();
    const order: ItemCategory[] = ['building', 'plant', 'prop'];
    inHandCat = order[(order.indexOf(inHandCat) + 1) % order.length]!;
    if (selectedItemId && DIORAMA_ITEM_MAP[selectedItemId]?.cat !== inHandCat) selectedItemId = null;
    refreshHud();
  } else if (ev.key === '[' || ev.key === ']') {
    scene.orbitBy(ev.key === '[' ? 36 : -36, 0);
  }
}

// ---------------------------------------------------------------------------
// 自动演示（autoInput）：验收脚本 / 单文件 / Studio 预览用
// ---------------------------------------------------------------------------

function updateAutoInput(dtMs: number): void {
  if (!autoInput || phase !== 'playing' || photoMode || !state || !evaluation) return;
  autoTimer -= dtMs;
  if (autoTimer > 0) return;
  autoTimer = 110;
  if (state.items.length >= maxItemsFor(state.size)) return;
  for (let tries = 0; tries < DECOR_PLAN.length; tries += 1) {
    const id = autoPlan[autoCursor % autoPlan.length] ?? DECOR_PLAN[0]!;
    autoCursor += 1;
    if (state.items.some((it) => it.item === id)) continue;
    const cell = bestCellFor(state, id);
    if (!cell) continue;
    const prev = evaluation.score;
    if (placeItem(state, id, cell.x, cell.y, (cell.x + cell.y) % 4)) {
      handlePostMutation(prev);
    }
    return;
  }
}

// ---------------------------------------------------------------------------
// 主循环
// ---------------------------------------------------------------------------

function handleFrame(ts: number): void {
  rafId = requestAnimationFrame(handleFrame);
  if (!stage || destroyed) return;
  const dt = lastFrameTime ? Math.min(100, Math.max(0, ts - lastFrameTime)) : 16.7;
  lastFrameTime = ts;
  if (dt > 0) fpsEstimate = fpsEstimate * 0.92 + (1000 / dt) * 0.08;

  if (phase === 'menu' && attractState) {
    scene.sync(attractState, dt);
  } else if (state) {
    if (phase === 'playing') {
      const before = state.timeOfDay;
      if (state.autoCycle && !photoMode) {
        tickDiorama(state, dt);
        if (Math.abs(state.timeOfDay - before) > 1e-4) {
          hudTickAcc += dt;
          if (hudTickAcc > 180) {
            hudTickAcc = 0;
            ui.renderHud(hudModel(), false);
          }
        }
      }
      // 自动存档倒计时
      if (saveTimer > 0) {
        saveTimer -= dt;
        if (saveTimer <= 0) {
          saveTimer = 0;
          saveNow(true);
        }
      }
      updateAutoInput(dt);
      ensureBgm(false);
    }
    scene.sync(state, dt);
  }
  stage.render(dt);
  // 0.17.1：每帧同步取景报告（原来每 20 帧一次），避免视口切换 / 菜单重排后 dataset.vfit 滞后于真实取景结果
  updateViewReport();
}

// ---------------------------------------------------------------------------
// 视口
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
  if (scene) {
    scene.setViewport(viewW, viewH);
    syncInsets();
  }
  if (ui && phase === 'playing' && state && evaluation && !photoMode) ui.renderHud(hudModel(), false);
  updateViewReport();
}

// ---------------------------------------------------------------------------
// 调试钩子 window.__diorama
// ---------------------------------------------------------------------------

const debug = {
  version: VERSION,
  ready: false,
  errors,
  start(mode: 'free' | 'daily' | 'theme' | 'photo', opts: { size?: number; seed?: number; dayKey?: string; themeIndex?: number; autoCycle?: boolean; timeOfDay?: number; weather?: Weather } = {}): boolean {
    try {
      onFirstGesture();
      if (mode === 'daily') {
        startDaily(opts.dayKey);
      } else if (mode === 'theme') {
        startTheme(opts.themeIndex ?? 0);
      } else {
        startFree(false, { size: opts.size, seed: opts.seed, timeOfDay: opts.timeOfDay, weather: opts.weather });
      }
      if (!state) return false;
      if (typeof opts.autoCycle === 'boolean') kSetAutoCycle(state, opts.autoCycle);
      if (mode === 'photo') {
        enterPhoto();
      }
      refreshHud();
      return true;
    } catch (err) {
      errors.push(`start: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  },
  startFree(opts: { size?: number; seed?: number; timeOfDay?: number; weather?: Weather } = {}): boolean {
    return debug.start('free', opts);
  },
  startDaily(dayKey?: string, now?: Date): boolean {
    try {
      onFirstGesture();
      startDaily(dayKey, now);
      refreshHud();
      return true;
    } catch (err) {
      errors.push(`startDaily: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  },
  startTheme(index: number): boolean {
    return debug.start('theme', { themeIndex: index });
  },
  toMenu(): void {
    toMenu();
  },
  pause(): void {
    pause();
  },
  resume(): void {
    resume();
  },
  restart(): void {
    restartLevel();
  },
  resetIsland(): boolean {
    if (!state || !evaluation) return false;
    const prev = evaluation.score;
    const ok = resetIsland(state);
    if (ok) {
      selectedPlacedId = null;
      handlePostMutation(prev);
    }
    return ok;
  },
  phase(): Phase {
    return phase;
  },
  playMode(): PlayMode {
    return playMode;
  },
  getState(): Record<string, unknown> | null {
    if (!state || !evaluation) return { phase, playMode, items: [], score: 0 };
    const ev = evaluation;
    const sel = selectedPlacedId != null ? state.items.find((it) => it.id === selectedPlacedId) ?? null : null;
    return {
      phase,
      playMode,
      mode: state.mode,
      size: state.size,
      seed: state.seed,
      weather: state.weather,
      timeOfDay: state.timeOfDay,
      autoCycle: state.autoCycle,
      dayKey: state.dayKey,
      theme: state.theme ? { index: state.theme.index, id: state.theme.id, title: state.theme.title, titleEn: state.theme.titleEn } : null,
      items: state.items.map((it) => ({ ...it })),
      itemCount: state.items.length,
      maxItems: maxItemsFor(state.size),
      score: ev.score,
      rating: ev.rating,
      counts: { ...ev.counts },
      themeComplete: ev.themeComplete,
      themeGoals: ev.themeGoals.map((g) => ({ kind: g.goal.kind, key: g.goal.key, count: g.goal.count, have: g.have, met: g.met })),
      synergies: ev.synergies.map((s) => ({ ...s })),
      inHandId: selectedItemId,
      inHandCat,
      selected: sel ? { id: sel.id, item: sel.item, x: sel.x, y: sel.y, rot: sel.rot } : null,
      canUndo: canUndo(state),
      canRedo: canRedo(state),
      photoMode,
      photoCardOpen: ui?.photoCardOpen ?? false,
      photoDataUrl: photoDataUrl ? 'data:…' : '',
      fps: Math.round(fpsEstimate),
      sheet: ui?.openSheet ?? 'none',
      fullscreen: appEl.dataset.fullscreen === '1',
      saved: saveTimer > 0,
    };
  },
  evaluation(): DioramaScore | null {
    return evaluation ? JSON.parse(JSON.stringify(evaluation)) as DioramaScore : null;
  },
  selectItem(id: string | null): boolean {
    if (id !== null && !DIORAMA_ITEM_MAP[id]) return false;
    selectInHand(id);
    return true;
  },
  setCategory(cat: ItemCategory): boolean {
    if (cat !== 'building' && cat !== 'plant' && cat !== 'prop') return false;
    inHandCat = cat;
    if (selectedItemId && DIORAMA_ITEM_MAP[selectedItemId]?.cat !== cat) selectedItemId = null;
    refreshHud();
    return true;
  },
  place(x: number, y: number, rot = 0, itemId?: string): { ok: boolean; reason?: string; id?: number; score?: number } {
    const id = itemId ?? selectedItemId;
    if (!id) return { ok: false, reason: 'no-item' };
    if (phase !== 'playing') return { ok: false, reason: 'not-playing' };
    if (itemId && inHandCat !== DIORAMA_ITEM_MAP[itemId]?.cat) inHandCat = DIORAMA_ITEM_MAP[itemId]?.cat ?? inHandCat;
    return tryPlace(id, x, y, rot);
  },
  bestCell(itemId: string): { x: number; y: number } | null {
    return state ? bestCellFor(state, itemId) : null;
  },
  cellsFor(itemId: string): Array<{ x: number; y: number }> {
    if (!state) return [];
    const out: Array<{ x: number; y: number }> = [];
    for (let y = 0; y < state.size; y += 1) for (let x = 0; x < state.size; x += 1) if (canPlace(state, itemId, x, y).ok) out.push({ x, y });
    return out;
  },
  selectAt(x: number, y: number): boolean {
    return selectPlacedAt(x, y);
  },
  rotateSelected(): boolean {
    return rotateSelected();
  },
  removeSelected(): boolean {
    return removeSelected();
  },
  removeAt(x: number, y: number): boolean {
    if (!state || !evaluation) return false;
    const it = selectItemAt(state, x, y);
    if (!it) return false;
    const prev = evaluation.score;
    if (!removeItem(state, it.id)) return false;
    if (selectedPlacedId === it.id) {
      selectedPlacedId = null;
      scene.setSelected(null);
    }
    handlePostMutation(prev);
    return true;
  },
  undo(): boolean {
    return doUndo();
  },
  redo(): boolean {
    return doRedo();
  },
  setWeather(w: Weather): boolean {
    return changeWeather(w);
  },
  setTimeOfDay(t: number): boolean {
    return changeTime(t, false);
  },
  setAutoCycle(on: boolean): void {
    if (!state) return;
    kSetAutoCycle(state, !!on);
    options = { ...options, autoCycle: !!on };
    saveOptions(storage, options);
    refreshHud();
  },
  autoInput(on: boolean): void {
    autoInput = !!on;
    autoPlan = DECOR_PLAN.slice();
    autoCursor = 0;
    autoTimer = 0;
  },
  autoPlaceAll(maxItems?: number): number {
    if (!state) return 0;
    const before = state.items.length;
    const prev = evaluation?.score ?? 0;
    const target = maxItems ?? maxItemsFor(state.size);
    // 直接批量摆放并按一次提交刷新（自动演示与截图用）；主题模式下先补齐目标
    let placed = 0;
    const limit = Math.min(target, maxItemsFor(state.size));
    if (state.theme) placed += placeGoalItems(state, limit);
    let round = 0;
    while (state.items.length < limit && round < 8) {
      let progressed = false;
      for (const id of DECOR_PLAN) {
        if (state.items.length >= limit) break;
        if (round === 0 && state.items.some((it) => it.item === id)) continue;
        const cell = bestCellFor(state, id);
        if (cell && placeItem(state, id, cell.x, cell.y, (cell.x + cell.y) % 4)) {
          placed += 1;
          progressed = true;
        }
      }
      round += 1;
      if (!progressed) break;
    }
    if (placed > 0) handlePostMutation(prev);
    void before;
    return placed;
  },
  enterPhoto(): boolean {
    enterPhoto();
    return photoMode;
  },
  exitPhoto(): void {
    exitPhoto();
  },
  shoot(): boolean {
    return shoot();
  },
  photoDataUrl(): string {
    return photoDataUrl;
  },
  downloadPhoto(): void {
    downloadPhoto();
  },
  shareInfo(): { code: string; bytes: number; empty: boolean } {
    return shareModel();
  },
  importCode(code: string): { ok: boolean; error?: string } {
    return importShare(code);
  },
  save(): boolean {
    return saveNow(false);
  },
  hasSave(): boolean {
    return !!readSave();
  },
  clearSave(): void {
    clearSave();
  },
  openSheet(name: SheetName): void {
    if (name === 'share') openShareSheet();
    else if (name === 'themes') openThemesSheet();
    else openSheetFlow(name);
  },
  closeSheet(): void {
    closeSheetFlow();
  },
  sheet(): SheetName {
    return ui?.openSheet ?? 'none';
  },
  tapCell(x: number, y: number): { ok: boolean; action: string; reason?: string } {
    if (!state) return { ok: false, action: 'none' };
    const p = scene.projectCell(x, y, 0.05);
    const r = canvasRect();
    return handleTap(r.left + p.x, r.top + p.y, true);
  },
  screenToCell(clientX: number, clientY: number): { x: number; y: number } | null {
    return scene.pickCell(clientX, clientY, canvasRect());
  },
  projectCell(x: number, y: number, lift = 0.2): { x: number; y: number; visible: boolean } {
    return scene.projectCell(x, y, lift);
  },
  cellRect(): { left: number; top: number; width: number; height: number } {
    return canvasRect();
  },
  orbit(dx: number, dy: number): void {
    scene.orbitBy(dx, dy);
  },
  zoomBy(f: number): void {
    scene.zoomBy(f);
  },
  resetCamera(): void {
    scene.resetCamera();
  },
  camera(): ReturnType<DioramaScene['getCameraInfo']> {
    return scene.getCameraInfo();
  },
  insets(): { top: number; bottom: number } {
    return ui.sceneInsets();
  },
  _stage(): unknown {
    return stage;
  },
  stageStats(): ReturnType<Stage3D['getStats']> {
    return stage.getStats();
  },
  frame(): { fps: number; phase: Phase; view: { width: number; height: number }; vfit: string; vframe: string; dpr: number } {
    return { fps: Math.round(fpsEstimate), phase, view: { width: viewW, height: viewH }, vfit: appEl.dataset.vfit ?? '', vframe: appEl.dataset.vframe ?? '', dpr: stage.getStats().dpr };
  },
  renderInfo(): { quality: string; stats: ReturnType<Stage3D['getStats']>; scene: ReturnType<DioramaScene['info']>; frame: ReturnType<DioramaScene['frameReport']> } {
    return { quality: stage.qualityPreset.key, stats: stage.getStats(), scene: scene.info(), frame: scene.frameReport() };
  },
  sceneGeo(): ReturnType<DioramaScene['info']> {
    return scene.info();
  },
  setQuality(q: QualitySetting): string {
    applyOptionsPatch({ quality: q });
    return lastQualityKey;
  },
  setHaptics(on: boolean): boolean {
    applyOptionsPatch({ haptics: !!on });
    return options.haptics;
  },
  setOptions(patch: Partial<GameOptions> & { mute?: boolean }): GameOptions {
    applyOptionsPatch({ ...patch });
    return { ...options };
  },
  options(): GameOptions {
    return { ...options };
  },
  hapticLog(): number[][] {
    return hapticLog.map((p) => [...p]);
  },
  isReducedMotion(): boolean {
    return reducedMotion;
  },
  audioState(): ReturnType<AppAudio['director']['describe']> {
    return audio.director.describe();
  },
  audioUnlocked(): boolean {
    return unlockedOnce;
  },
  bests(): ReturnType<typeof loadBests> {
    return loadBests(storage);
  },
  themeScore(): number {
    return totalThemeScore(loadBests(storage));
  },
  wiped(): void {
    storage.setJson('diorama.best.v1', null);
    storage.setJson(SAVE_KEY, null);
    storage.setJson('diorama.audio.v1', null);
    refreshMenu();
  },
  fullscreen(): boolean {
    return platform.fullscreen.isFullscreen;
  },
  enterFullscreen(): boolean {
    toggleFullscreen();
    return platform.fullscreen.isFullscreen;
  },
  contextLost(): boolean {
    return stage.isContextLost;
  },
  whitelabel(): { active: boolean; source: string; template: string | null; brand: string | null; sw: boolean } {
    return { active: wl.config !== null, source: wl.source, template: wl.config?.template ?? null, brand: wl.config?.brand.name ?? null, sw: wl.pwaAllowed() };
  },
  attract(): { source: string; items: number; score: number } | null {
    if (!attractState) return null;
    return { source: attractSource, items: attractState.items.length, score: evaluateDiorama(attractState).score };
  },
  attractItems(): Array<{ item: string; x: number; y: number }> {
    return attractState ? attractState.items.map((it) => ({ item: it.item, x: it.x, y: it.y })) : [];
  },
  themeList(): Array<{ index: number; id: string; title: string; titleEn: string; goals: number }> {
    return DIORAMA_THEMES.map((tpl, i) => ({ index: i, id: tpl.id, title: tpl.title, titleEn: tpl.titleEn, goals: tpl.goals.length }));
  },
  itemList(): Array<{ id: string; cat: string; name: string; nameEn: string }> {
    return DIORAMA_ITEMS.map((d) => ({ id: d.id, cat: d.cat, name: d.name, nameEn: d.nameEn }));
  },
};

declare global {
  interface Window {
    __diorama?: typeof debug;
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
  setBootProgress(0.03, translate('zh', 'boot.wake'));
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
  if (wl.config) {
    document.title = `${wl.config.brand.name} · ${wl.config.brand.subtitle}`;
  }
  setBootProgress(0.06, translate(options.lang, 'boot.wake'));

  audio = createAppAudio(storage, selectedBgmUrl);
  haptics = new Haptics({ enabled: options.haptics, vibrate: guardedVibrate });

  ui = new DioramaUI(document.getElementById('ui') as HTMLElement, uiHandlers);
  ui.setLang(options.lang);
  auditAudioUI();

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
        if (phase === 'playing' && !photoMode) pause();
        ui.toast(t('toast.contextLost'));
      },
      onContextRestored: () => {
        ui.toast(t('toast.contextRestored'));
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, translate(options.lang, 'error.webgl'));
    errors.push(`webgl: ${msg}`);
    return;
  }
  lastQualityKey = stage.qualityPreset.key;
  appEl.dataset.quality = lastQualityKey;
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
    setBootProgress(1, translate(options.lang, 'error.boot', { msg }));
    errors.push(`assets: ${msg}`);
    return;
  } finally {
    loader.dispose();
  }

  const assets: Record<string, LoadedGlb> = {};
  for (const id of MODEL_IDS) assets[id] = lookupAsset(loaded, id);

  try {
    sharedTextureSet = await applySharedTextures(Object.values(assets), SHARED_TEXTURE_BINDINGS);
    scene = new DioramaScene(stage, assets, { reducedMotion });
    await scene.initBackdrop();
  } catch (err) {
    const st = err instanceof Error ? err.stack ?? err.message : String(err);
    setBootProgress(1, `scene: ${st}`);
    errors.push(`scene: ${st}`);
    return;
  }
  scene.setMode(true, false);
  resizeNow();
  applyTiltShift();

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
  window.addEventListener('pointercancel', (ev) => finishPointer(ev as PointerEvent, true));
  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('blur', () => {
    pointers.clear();
    pinchDist = 0;
  });

  platform.fullscreen.subscribe((on) => {
    syncFullscreen(on);
    if (on) acquireWakeLock();
  });

  platform.interceptBack(() => {
    if (ui.photoCardOpen) {
      ui.closePhotoCard();
      return false;
    }
    if (photoMode) {
      exitPhoto();
      return false;
    }
    if (ui.openSheet !== 'none') {
      closeSheetFlow();
      return false;
    }
    if (phase === 'paused') {
      resume();
      return false;
    }
    if (phase === 'playing') {
      pause();
      return false;
    }
    return phase === 'menu';
  });

  window.addEventListener('pointerdown', onFirstGesture, true);
  window.addEventListener('keydown', onFirstGesture, true);
  unlockBound = true;
  void unlockBound;

  void configurePwa();

  setBootProgress(1, t('boot.ready'));
  debug.ready = true;
  window.__diorama = debug;
  appEl.dataset.ready = '1';
  appEl.dataset.version = VERSION;
  setPhase('boot');
  setPhase('menu');
  refreshMenu();

  platform.hideSplash();
  if (bootEl) {
    window.setTimeout(() => {
      bootEl.classList.add('is-done');
      window.setTimeout(() => bootEl.remove(), 600);
    }, 80);
  }

  // PWA 快捷方式：?start=free / daily / photo
  const shortcut = new URLSearchParams(location.search).get('start');
  if (shortcut === 'free') startFree(false);
  else if (shortcut === 'daily') startDaily();
  else if (shortcut === 'photo') {
    startFree(false, { seed: 20261028 });
    if (state) {
      autoDecorate(state, 15);
      state.undoStack.length = 0;
      drainDioramaEvents(state);
      evaluation = evaluateDiorama(state);
      refreshHud(true);
      enterPhoto();
    }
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
  if (stage) stage.dispose();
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

// 引用 PHOTO_WATERMARK_KEY 以保留未来自定义水印文案的存档键位（避免未使用告警）
void PHOTO_WATERMARK_KEY;