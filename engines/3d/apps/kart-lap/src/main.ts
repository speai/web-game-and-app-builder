// 迷你卡丁（kart-lap · Kart Lap）旗舰 17 主入口：
// 启动加载（22 个原创 Blender GLB + ComfyUI 三主题天空/路面/法线/横幅贴图 + 3 首 BGM 与 16 个音效）
// → 主菜单（三模式：计时赛 / 杯赛 / 每日赛道，三主题赛道卡与本地纪录）
// → 发车倒计时（3-2-1-GO 发车灯）→ 3 圈街机卡丁车（漂移蓄力小喷 / 加速带 / 3 名 AI 对手 / 触控与键盘）
// → 结算（星级、数据、杯赛积分、本地榜）。玩法 / 物理 / 评分 / 存档模型全部在 @games3d/kernel-kart-lap；
// 3D 只经 scene.ts；UI 只经 ui.ts；音频只经 audio.ts。

import './style.css';
import { AssetLoader3D, createStage3D, type LoadedAsset, type LoadedGlb, type Stage3D } from '@games3d/render';
import { createAppFeel, createPlatform, type AppFeel, type WebPlatform } from '@games3d/platform';
import { Haptics, prefersReducedMotion, type HapticCue } from '@games3d/ui';
import { createWhitelabelRuntime } from '@games3d/studio-core';
import {
  BASE_MAX_SPEED,
  KART_TRACKS,
  advanceCup,
  autopilotInput,
  createCup,
  createRace,
  dailyLaps,
  dailyTrackId,
  drainRaceEvents,
  finishRace,
  formatTime,
  getTrack,
  raceSummary,
  setPlayerInput,
  simulateAutopilot,
  stepRace,
  trackStarTimes,
  type KartMode,
  type KartTrackId,
  type RaceEvent,
  type RaceResult,
  type RaceState,
} from '@games3d/kernel-kart-lap';
import { KartAudio } from './audio.js';
import { translate } from './i18n.js';
import {
  DEFAULT_OPTIONS,
  MODEL_IDS,
  assetUrl,
  bannerTextureUrl,
  emptySave,
  loadOptions,
  loadSave,
  mergeWhitelabelOptions,
  modelUrl,
  recordResult,
  saveOptions,
  saveProgress,
  type GameOptions,
  type KartSave,
  type RecordOutcome,
} from './options.js';
import { KartScene } from './scene.js';
import { KartUI, type HudModel, type MenuModel, type ResultModel, type ResultRow } from './ui.js';

const VERSION = '1.1.0';
const wl = createWhitelabelRuntime('kart-lap');
const selectedBgmUrl = wl.config?.assets?.bgm ? './assets/audio/bgm/studio-selected.mp3' : null;
const QS = new URLSearchParams(location.search);
const CAPTURE = QS.get('capture') === '1' || QS.has('capture');

type AppPhase = 'boot' | 'menu' | 'playing' | 'paused' | 'result';

const appEl = document.getElementById('app') as HTMLElement;
const canvasEl = document.getElementById('gl') as HTMLCanvasElement;
const uiRootEl = document.getElementById('ui') as HTMLElement;
const bootEl = document.getElementById('boot');
const bootBarEl = document.getElementById('boot-bar');
const bootStatusEl = document.getElementById('boot-status');

let platform: WebPlatform | null = null;
let storage = null as unknown as WebPlatform['storage'];
let options: GameOptions = { ...DEFAULT_OPTIONS };
let save: KartSave = emptySave();
let ui: KartUI | null = null;
let audio: KartAudio | null = null;
let haptics: Haptics | null = null;
let stage: Stage3D | null = null;
let scene: KartScene | null = null;
let appFeel: AppFeel | null = null;

let phase: AppPhase = 'boot';
let menuMode: KartMode = 'time';
let menuTrack: KartTrackId = 'coast';
let menuRace: RaceState | null = null;
let race: RaceState | null = null;
let activeTrackId: KartTrackId | null = null;

let rafId = 0;
let lastTs = 0;
let destroyed = false;
let reducedMotion = false;
let resizeQueued = false;
let viewW = 1;
let viewH = 1;

let resultShown = false;
let resultPending = false;
let resultTimer = 0;
let goHideTimer = 0;
let lastCountdown: number | null = null;
let lastResultModel: ResultModel | null = null;
let lastOutcome: RecordOutcome | null = null;
let lastResult: RaceResult | null = null;
let lastWinCue = false;

let debugAuto = false;
let runToken = 0;

const errors: string[] = [];
const hapticLog: number[][] = [];
const keyLog: string[] = [];
const keys = new Set<string>();
const touchState = { left: false, right: false, drift: false };

// ---------------------------------------------------------------------------
// 工具
// ---------------------------------------------------------------------------

function t(key: string, params?: Record<string, string | number>): string {
  const brand = wl.brandText(key);
  if (brand !== null) return brand;
  return translate(options.lang, key, params);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function todayKey(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function haptic(cue: HapticCue): void {
  if (!options.haptics) return;
  try {
    haptics?.trigger(cue);
  } catch {
    /* ignore */
  }
}

function playCue(cue: string, opts: { volume?: number; rate?: number; throttleMs?: number } = {}): void {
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
  try {
    audio.unlock();
  } catch {
    /* ignore */
  }
  if (phase === 'menu') refreshMenuBgm();
}

function setBootProgress(ratio: number, status: string): void {
  const pct = `${Math.round(clamp(ratio, 0, 1) * 100)}%`;
  if (bootBarEl) bootBarEl.style.width = pct;
  if (bootStatusEl) bootStatusEl.textContent = status;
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

function queueResize(): void {
  if (destroyed || resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    resizeNow();
  });
}

function resizeNow(): void {
  resizeQueued = false;
  viewW = Math.max(1, appEl.clientWidth || window.innerWidth);
  viewH = Math.max(1, appEl.clientHeight || window.innerHeight);
  if (stage) stage.resize(viewW, viewH, readSafeArea());
  if (scene) scene.onResize(viewW, viewH);
}

function syncQualityDataset(override?: string): void {
  if (!stage) return;
  const q = override ?? stage.getStats().quality;
  appEl.dataset.quality = q;
}

function setAppPhase(p: AppPhase): void {
  phase = p;
  appEl.dataset.screen = p;
  if (p === 'result') {
    appEl.dataset.phase = 'result';
    appEl.dataset.result = '1';
    return;
  }
  delete appEl.dataset.result;
  if (p === 'menu') appEl.dataset.phase = 'menu';
  else if (p === 'boot') appEl.dataset.phase = 'boot';
  else appEl.dataset.phase = 'playing';
}

// ---------------------------------------------------------------------------
// 主菜单
// ---------------------------------------------------------------------------

function trackName(id: KartTrackId): string {
  return t(`track.${id}`);
}

function menuDailyTrack(): KartTrackId {
  return dailyTrackId(todayKey());
}

function refreshMenu(): void {
  if (!ui) return;
  const today = todayKey();
  const dTrack = dailyTrackId(today);
  const trackBest = {} as Record<KartTrackId, string>;
  const trackStars = {} as Record<KartTrackId, number>;
  const bannerUrls = {} as Record<KartTrackId, string>;
  for (const id of KART_TRACKS) {
    const rec = save.tracks[id];
    trackBest[id] = rec ? `${t('menu.best', { time: formatTime(rec.bestTime) })} · ${t('menu.bestLap', { time: formatTime(rec.bestLap) })}` : '';
    trackStars[id] = rec?.stars ?? 0;
    bannerUrls[id] = assetUrl(bannerTextureUrl(id));
  }
  let meta = '';
  if (menuMode === 'time') {
    const rec = save.tracks[menuTrack];
    meta = rec
      ? `${trackName(menuTrack)} · ${t('menu.best', { time: formatTime(rec.bestTime) })} · ${t('menu.bestLap', { time: formatTime(rec.bestLap) })} · ${t(`star.${rec.stars}`)}`
      : `${trackName(menuTrack)} · ${t('menu.noRecord')}`;
  } else if (menuMode === 'cup') {
    meta = save.cup ? `${t('menu.cupBest', { pts: save.cup.points, stars: save.cup.stars })}` : t('menu.noRecord');
  } else {
    if (save.daily && save.daily.dateKey === today) {
      meta = `${t('menu.dailyToday')} · ${t('menu.dailyDone', { score: save.daily.score, stars: save.daily.stars })} · ${trackName(save.daily.trackId)}`;
    } else {
      meta = `${t('menu.dailyToday')} · ${t('menu.dailyLocked', { track: trackName(dTrack) })}`;
    }
  }
  const star = trackStarTimes(menuTrack);
  ui.setRule(t('menu.starsRule', { a: formatTime(star[0]), b: formatTime(star[1]), c: formatTime(star[2]) }));
  const model: MenuModel = {
    mode: menuMode,
    track: menuTrack,
    trackBest,
    trackStars,
    meta,
    bannerUrls,
    version: VERSION,
    dailyTrack: dTrack,
  };
  ui.updateMenu(model);
}

function refreshMenuBgm(): void {
  if (!audio) return;
  if (phase === 'menu') audio.startBgm(menuTrack);
}

function previewMenuRace(): void {
  menuRace = createRace({ mode: 'time', trackId: menuTrack, laps: getTrack(menuTrack).laps, rivals: 3 });
}

async function ensureTrack(id: KartTrackId): Promise<void> {
  if (!scene) return;
  if (activeTrackId === id && scene.isReady()) return;
  activeTrackId = id;
  await scene.setTrack(id);
}

async function enterMenu(): Promise<void> {
  if (destroyed) return;
  runToken += 1;
  window.clearTimeout(resultTimer);
  window.clearTimeout(goHideTimer);
  resultPending = false;
  resultShown = false;
  race = null;
  releaseAllInputs();
  debugAuto = false;
  if (audio) {
    audio.stopEngine();
    audio.resumeBgm();
  }
  setAppPhase('menu');
  ui?.closeModal();
  ui?.setCountdown(null);
  ui?.setScreen('menu');
  if (options.mode === 'daily') {
    menuMode = 'daily';
    menuTrack = menuDailyTrack();
  }
  appEl.dataset.mode = menuMode;
  appEl.dataset.track = menuTrack;
  try {
    await ensureTrack(menuTrack);
  } catch (err) {
    errors.push(`menu track: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (destroyed || phase !== 'menu') return;
  previewMenuRace();
  scene?.resetCamera();
  refreshMenu();
  refreshMenuBgm();
}

async function pickMenuTrack(id: KartTrackId): Promise<void> {
  if (!(KART_TRACKS as readonly string[]).includes(id)) return;
  if (menuMode === 'daily') {
    id = menuDailyTrack();
  }
  menuTrack = id;
  appEl.dataset.track = id;
  if (ui) ui.setTrack(id);
  refreshMenu();
  try {
    await ensureTrack(id);
  } catch (err) {
    errors.push(`pick track: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (phase !== 'menu') return;
  previewMenuRace();
  scene?.resetCamera();
  refreshMenuBgm();
}

async function pickMenuMode(m: KartMode): Promise<void> {
  menuMode = m;
  appEl.dataset.mode = m;
  if (ui) ui.setMode(m);
  if (m === 'daily') {
    menuTrack = menuDailyTrack();
    appEl.dataset.track = menuTrack;
    if (ui) ui.setTrack(menuTrack);
    try {
      await ensureTrack(menuTrack);
    } catch (err) {
      errors.push(`daily track: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (phase !== 'menu') return;
    previewMenuRace();
    scene?.resetCamera();
    refreshMenuBgm();
  }
  refreshMenu();
}

// ---------------------------------------------------------------------------
// 比赛生命周期
// ---------------------------------------------------------------------------

function releaseAllInputs(): void {
  keys.clear();
  touchState.left = false;
  touchState.right = false;
  touchState.drift = false;
  ui?.releaseTouches();
}

function readInput(): { steer: number; brake: number; drift: boolean } {
  const left = keys.has('ArrowLeft') || keys.has('KeyA') || touchState.left;
  const right = keys.has('ArrowRight') || keys.has('KeyD') || touchState.right;
  const drift = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight') || touchState.drift;
  const brake = keys.has('ArrowDown') || keys.has('KeyS');
  let steer = (right ? 1 : 0) - (left ? 1 : 0);
  if (!options.assist && Math.abs(steer) > 0) steer = clamp(steer * 1.08, -1, 1);
  return { steer, brake: brake ? 1 : 0, drift };
}

async function startRace(mode: KartMode, trackOverride?: KartTrackId): Promise<boolean> {
  if (destroyed || !ui) return false;
  const token = ++runToken;
  window.clearTimeout(resultTimer);
  window.clearTimeout(goHideTimer);
  ui.closeModal();
  ui.setCountdown(null);
  releaseAllInputs();
  resultShown = false;
  resultPending = false;
  lastOutcome = null;
  lastResult = null;
  lastCountdown = null;
  debugAuto = false;
  const today = todayKey();
  let next: RaceState;
  if (mode === 'cup') {
    next = createCup(today);
  } else if (mode === 'daily') {
    const id = dailyTrackId(today);
    next = createRace({ mode: 'daily', trackId: id, laps: dailyLaps(today), dateKey: today });
  } else {
    const id = trackOverride && (KART_TRACKS as readonly string[]).includes(trackOverride) ? trackOverride : menuTrack;
    next = createRace({ mode: 'time', trackId: id, laps: getTrack(id).laps });
  }
  race = next;
  menuMode = mode;
  appEl.dataset.mode = mode;
  appEl.dataset.track = next.trackId;
  setBootLikeBusy(true);
  try {
    await ensureTrack(next.trackId);
  } catch (err) {
    errors.push(`race track: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (token !== runToken || destroyed) return false;
  setBootLikeBusy(false);
  setAppPhase('playing');
  ui.setScreen('race');
  ui.resetHudCache();
  scene?.resetCamera();
  audio?.startBgm(next.trackId);
  audio?.holdBgm();
  audio?.startEngine();
  lastTs = 0;
  updateHud(next);
  return true;
}

function setBootLikeBusy(busy: boolean): void {
  if (busy) appEl.dataset.busy = '1';
  else delete appEl.dataset.busy;
}

function pauseRace(): void {
  if (!race || phase !== 'playing' || race.phase === 'finished' || !ui) return;
  releaseAllInputs();
  setAppPhase('paused');
  ui.setScreen('paused');
  ui.openModal('pause');
  audio?.stopEngine();
  audio?.holdBgm();
  playCue('ui-tap', { volume: 0.6 });
}

function resumeRace(): void {
  if (!race || phase !== 'paused' || !ui) return;
  ui.closeModal();
  ui.setScreen('race');
  setAppPhase('playing');
  audio?.startEngine();
  audio?.resumeBgm();
  lastTs = 0;
}

async function nextCupRound(): Promise<void> {
  if (!race || race.mode !== 'cup' || !race.result || race.result.cupDone || !ui) return;
  const next = advanceCup(race);
  if (next === race) return;
  const token = ++runToken;
  window.clearTimeout(resultTimer);
  releaseAllInputs();
  resultShown = false;
  resultPending = false;
  lastOutcome = null;
  lastResult = null;
  lastCountdown = null;
  race = next;
  appEl.dataset.track = next.trackId;
  try {
    await ensureTrack(next.trackId);
  } catch (err) {
    errors.push(`cup track: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (token !== runToken || destroyed) return;
  ui.closeModal();
  ui.setCountdown(null);
  ui.resetHudCache();
  ui.setScreen('race');
  setAppPhase('playing');
  scene?.resetCamera();
  audio?.startBgm(next.trackId);
  audio?.holdBgm();
  audio?.startEngine();
  lastTs = 0;
  updateHud(next);
}

// ---------------------------------------------------------------------------
// 事件 / HUD
// ---------------------------------------------------------------------------

function handleEvents(evs: RaceEvent[]): void {
  if (!race || !ui) return;
  const playerId = race.karts[race.playerIdx]?.id ?? 0;
  for (const ev of evs) {
    switch (ev.type) {
      case 'go': {
        audio?.resumeBgm();
        playCue('go', { volume: 1 });
        ui.setCountdown(t('hud.go'), true);
        haptic('success');
        window.clearTimeout(goHideTimer);
        goHideTimer = window.setTimeout(() => ui?.setCountdown(null), 1000);
        break;
      }
      case 'lap': {
        if (ev.kartId !== playerId) break;
        if (ev.lap >= race.laps) break;
        const isFinal = ev.lap === race.laps - 1;
        ui.lapToast(`${t('hud.lap', { lap: ev.lap + 1, laps: race.laps })} · ${formatTime(ev.lapTime)}`);
        playCue('lap', { volume: 0.85 });
        if (isFinal) {
          playCue('final-lap', { volume: 0.9 });
          ui.banner(t('hud.finalLap'), 1600);
          haptic('heavy');
        } else {
          haptic('light');
        }
        break;
      }
      case 'drift-start': {
        if (ev.kartId === playerId) playCue('drift', { volume: 0.45, throttleMs: 240 });
        break;
      }
      case 'drift-boost': {
        if (ev.kartId !== playerId) break;
        playCue('drift-boost', { volume: 0.9 });
        ui.banner(t('hud.driftBoost'), 760);
        haptic('medium');
        break;
      }
      case 'boost': {
        if (ev.kartId === playerId) {
          playCue('boost', { volume: 0.78, throttleMs: 220 });
          haptic('light');
        }
        break;
      }
      case 'wall': {
        if (ev.kartId === playerId) {
          playCue('wall', { volume: 0.8, throttleMs: 180 });
          haptic('heavy');
        }
        break;
      }
      case 'bump': {
        if (ev.kartId === playerId || ev.otherId === playerId) {
          playCue('bump', { volume: 0.72, throttleMs: 160 });
          haptic('medium');
        }
        break;
      }
      default:
        break;
    }
  }
}

function updateHud(r: RaceState): void {
  if (!ui) return;
  const s = raceSummary(r);
  const p = r.karts[r.playerIdx];
  let lapTime = 0;
  if (p) {
    if (r.phase === 'racing') lapTime = Math.max(0, r.time - p.lapStart);
    else if (r.phase === 'finished') lapTime = p.lapTimes.length >= r.laps ? p.lapTimes[p.lapTimes.length - 1] ?? 0 : Math.max(0, r.time - p.lapStart);
  }
  const pid = p?.id ?? 0;
  let modeTag = `${trackName(r.trackId)} · ${t('menu.laps')}`;
  if (r.mode === 'cup') {
    modeTag = `${t('hud.cup', { round: r.raceIndex + 1, rounds: r.tracks.length })} · ${t('hud.cupPoints', { pts: r.cupPoints[pid] ?? 0 })}`;
  } else if (r.mode === 'daily') {
    modeTag = t('hud.daily', { track: trackName(r.trackId) });
  }
  const speedKmh = Math.round(Math.abs(p?.speed ?? 0) * 3.6);
  const hud: HudModel = {
    lap: s.lap,
    laps: s.laps,
    pos: s.position,
    total: s.totalKarts,
    timeText: formatTime(r.time),
    lapTimeText: formatTime(lapTime),
    bestLapText: `${t('hud.bestLap')} ${s.bestLap > 0 ? formatTime(s.bestLap) : '--:--.--'}`,
    speedKmh,
    speedRatio: Math.abs(p?.speed ?? 0) / BASE_MAX_SPEED,
    drifting: !!p?.drifting,
    driftCharge: (p?.driftCharge ?? 0) / 1.25,
    driftReady: (p?.driftCharge ?? 0) >= 0.45,
    modeTag,
    finalLap: s.lap >= s.laps && r.phase !== 'countdown',
  };
  ui.updateHud(hud);
}

// ---------------------------------------------------------------------------
// 结算
// ---------------------------------------------------------------------------

function starRowsForCup(r: RaceState): ResultRow[] {
  const order = r.karts.map((k, i) => ({ k, i, pts: r.cupPoints[k.id] ?? 0 })).sort((a, b) => b.pts - a.pts);
  return order.map((o, rank) => ({
    label: `${rank + 1}. ${options.lang === 'zh' ? o.k.name : o.k.nameEn}${o.k.isPlayer ? ' ★' : ''}`,
    value: `${o.pts} ${t('unit.pts')}`,
  }));
}

function buildResultModel(result: RaceResult): ResultModel {
  const r = race;
  const p = r?.karts[r.playerIdx];
  const quit = result.quit;
  const playerName = p ? (options.lang === 'zh' ? p.name : p.nameEn) : '';
  const isCup = result.mode === 'cup';
  const nextTrackId = r && isCup && r.raceIndex < r.tracks.length - 1 ? r.tracks[r.raceIndex + 1] : null;
  const rows: ResultRow[] = [
    { label: t('res.time'), value: formatTime(result.totalTime) },
    { label: t('res.bestLap'), value: formatTime(result.bestLap || result.totalTime) },
    { label: t('res.topSpeed'), value: `${Math.round(result.topSpeed * 3.6)} ${t('unit.kmh')}` },
    { label: t('res.boosts'), value: `${result.boosts}` },
    { label: t('res.driftBoosts'), value: `${result.driftBoosts}` },
    { label: t('res.wallHits'), value: `${result.wallHits}` },
    { label: t('res.score'), value: `${result.score}` },
  ];
  const cupRows = isCup && r ? starRowsForCup(r) : [];
  let champion = false;
  if (isCup && r && result.cupDone) {
    const sorted = [...r.cupPoints];
    const best = Math.max(...sorted);
    champion = (r.cupPoints[p?.id ?? 0] ?? 0) === best;
  }
  let newBadge = '';
  if (!quit && lastOutcome) {
    if (lastOutcome.newBestCup) newBadge = t('res.newBest');
    else if (lastOutcome.newBestTime) newBadge = t('res.newBest');
    else if (lastOutcome.newBestLap) newBadge = t('res.newLap');
    else if (lastOutcome.newDailyBest) newBadge = t('res.newBest');
  }
  const kicker = isCup
    ? t('res.cupRound', { round: (result.cupRound ?? r?.raceIndex ?? 0) + 1, track: trackName(result.trackId) })
    : `${trackName(result.trackId)} · ${t(`mode.${result.mode}`)}`;
  const actions: ResultModel['actions'] = [];
  if (isCup && !quit && !result.cupDone) actions.push({ id: 'next', label: t('res.next'), primary: true });
  actions.push({ id: 'again', label: t('res.again'), primary: actions.length === 0 });
  actions.push({ id: 'menu', label: t('res.menu') });
  return {
    kicker: `${kicker}${playerName ? ` · ${playerName}` : ''}`,
    title: quit ? t('res.titleQuit') : result.won ? t('res.title') : t('res.titleLose'),
    stars: result.stars,
    posText: t('res.pos', { pos: result.position, total: result.totalKarts }),
    newBadge,
    rows,
    cupRows,
    cupTotalText: `${t('res.cupTotal')} ${result.cupTotal ?? 0} ${t('unit.pts')}`,
    cupChampion: champion && !quit,
    nextText: nextTrackId && !quit && !result.cupDone ? t('res.cupNext', { track: trackName(nextTrackId) }) : '',
    quitNote: t('res.quitNote'),
    quit,
    actions,
  };
}

function showResult(result: RaceResult): void {
  if (!ui) return;
  window.clearTimeout(resultTimer);
  resultPending = false;
  resultShown = true;
  lastResult = result;
  if (!result.quit) {
    const outcome = recordResult(save, result);
    save = outcome.save;
    lastOutcome = outcome;
    saveProgress(storage, save);
  } else {
    lastOutcome = null;
  }
  releaseAllInputs();
  audio?.stopEngine();
  audio?.resumeBgm();
  setAppPhase('result');
  ui.closeModal();
  ui.setCountdown(null);
  ui.setScreen('result');
  const win = !result.quit && (result.won || result.stars >= 2);
  lastWinCue = win;
  if (result.quit) playCue('ui-cancel', { volume: 0.8 });
  else {
    playCue(win ? 'win' : 'lose', { volume: 0.9 });
    if (result.stars > 0) window.setTimeout(() => playCue('star', { volume: 0.8 }), 320);
  }
  if (!result.quit) haptic(win ? 'success' : 'light');
  lastResultModel = buildResultModel(result);
  ui.renderResult(lastResultModel);
  appEl.dataset.resultTitle = result.quit ? 'quit' : result.won ? 'win' : 'finish';
}

// ---------------------------------------------------------------------------
// 全屏 / PWA
// ---------------------------------------------------------------------------

function syncFullscreen(on: boolean): void {
  if (on) appEl.dataset.fullscreen = '1';
  else delete appEl.dataset.fullscreen;
  queueResize();
}

function toggleFullscreen(): void {
  if (!platform) return;
  if (!platform.fullscreen.isSupported) {
    ui?.toast(t('toast.fullscreenUnsupported'), 'warn');
    playCue('ui-cancel', { volume: 0.6 });
    return;
  }
  void platform.toggleFullscreen(appEl).then((ok) => {
    const on = platform!.fullscreen.isFullscreen;
    syncFullscreen(on);
    if (ok && on) void platform!.acquireWakeLock().catch(() => undefined);
    playCue(ok ? 'ui-confirm' : 'ui-cancel', { volume: 0.6 });
  });
}

async function configurePwa(): Promise<void> {
  if (!platform) return;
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
  const noSw = location.search.includes('nosw=1') || location.search.includes('probe=1') || location.port === '5182';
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
  if (destroyed || !ui) return;
  unlockAudio();
  switch (act) {
    case 'pick-mode': {
      const m = el.dataset.mode as KartMode | undefined;
      if (m === 'time' || m === 'cup' || m === 'daily') {
        playCue('ui-tap', { volume: 0.6 });
        void pickMenuMode(m);
      }
      break;
    }
    case 'pick-track': {
      const id = el.dataset.track as KartTrackId | undefined;
      if (id) {
        playCue('ui-tap', { volume: 0.6 });
        if (menuMode !== 'daily') void pickMenuTrack(id);
      }
      break;
    }
    case 'start': {
      playCue('ui-confirm', { volume: 0.8 });
      void startRace(menuMode);
      break;
    }
    case 'fullscreen': {
      toggleFullscreen();
      break;
    }
    case 'settings': {
      playCue('ui-tap', { volume: 0.6 });
      ui.openModal('settings');
      break;
    }
    case 'close-modal': {
      playCue('ui-cancel', { volume: 0.6 });
      ui.closeModal();
      break;
    }
    case 'modal-bg': {
      if (ui.modalKind() === 'settings') ui.closeModal();
      break;
    }
    case 'pause': {
      pauseRace();
      break;
    }
    case 'resume': {
      playCue('ui-confirm', { volume: 0.7 });
      resumeRace();
      break;
    }
    case 'restart': {
      if (!race) break;
      playCue('ui-confirm', { volume: 0.75 });
      const m = race.mode;
      const id = race.trackId;
      void startRace(m, m === 'time' ? id : undefined);
      break;
    }
    case 'quit': {
      if (!race) break;
      playCue('ui-cancel', { volume: 0.7 });
      finishRace(race);
      if (race.result) showResult(race.result);
      break;
    }
    case 'next': {
      playCue('ui-confirm', { volume: 0.8 });
      void nextCupRound();
      break;
    }
    case 'again': {
      if (!race) break;
      playCue('ui-confirm', { volume: 0.8 });
      const m = race.mode;
      const id = race.trackId;
      void startRace(m === 'time' ? 'time' : m, m === 'time' ? id : undefined);
      break;
    }
    case 'menu': {
      playCue('ui-cancel', { volume: 0.65 });
      void enterMenu();
      break;
    }
    case 'toggle-sound': {
      options.sound = !options.sound;
      applyOptions(true);
      break;
    }
    case 'toggle-haptics': {
      options.haptics = !options.haptics;
      applyOptions(true);
      if (options.haptics) haptic('selection');
      break;
    }
    case 'toggle-assist': {
      options.assist = !options.assist;
      applyOptions(true);
      break;
    }
    case 'set-quality': {
      const q = el.dataset.value as GameOptions['quality'] | undefined;
      if (q === 'auto' || q === 'ultra' || q === 'high' || q === 'smooth') {
        options.quality = q;
        applyOptions(true);
        try {
          stage?.setQuality(q);
        } catch {
          /* ignore */
        }
        resizeNow();
        syncQualityDataset();
        playCue('ui-tap', { volume: 0.6 });
        if (ui) ui.updateSettings(options);
      }
      break;
    }
    case 'set-lang': {
      const l = el.dataset.value;
      if (l === 'zh' || l === 'en') {
        options.lang = l;
        applyOptions(true);
        playCue('ui-tap', { volume: 0.6 });
      }
      break;
    }
    case 'reset-save': {
      save = emptySave();
      saveProgress(storage, save);
      refreshMenu();
      playCue('ui-confirm', { volume: 0.65 });
      break;
    }
    default:
      break;
  }
}

function applyOptions(persist: boolean): void {
  if (!ui) return;
  if (persist) saveOptions(storage, options);
  document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';
  appEl.dataset.lang = options.lang;
  appEl.dataset.haptics = options.haptics ? '1' : '0';
  appEl.dataset.assist = options.assist ? '1' : '0';
  audio?.setEnabled(options.sound);
  audio?.setVolume(options.volume);
  haptics?.setEnabled(options.haptics);
  ui.refreshTexts();
  ui.updateSettings(options);
  refreshMenu();
  if (phase === 'result' && lastResultModel && lastResult) {
    lastResultModel = buildResultModel(lastResult);
    ui.renderResult(lastResultModel);
  }
}

// ---------------------------------------------------------------------------
// 键盘 / 触控 / 可见性
// ---------------------------------------------------------------------------

function onKeyDown(e: KeyboardEvent): void {
  if (destroyed || !ui) return;
  const code = e.code;
  const target = e.target as HTMLElement | null;
  const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
  if (code === 'Escape') {
    if (ui.modalKind() === 'pause') {
      resumeRace();
      return;
    }
    if (ui.modalKind()) {
      ui.closeModal();
      return;
    }
    if (phase === 'playing') {
      pauseRace();
      return;
    }
    if (phase === 'paused') {
      resumeRace();
      return;
    }
    if (phase === 'result') {
      void enterMenu();
    }
    return;
  }
  if (typing) return;
  if (code === 'Enter' && phase === 'menu' && !ui.modalKind()) {
    if (!(target && target.closest('[data-act]'))) {
      e.preventDefault();
      handleAct('start', appEl);
    }
    return;
  }
  if (phase === 'playing' && race) {
    if (code.startsWith('Arrow') || code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') e.preventDefault();
  }
  if (!keys.has(code)) keyLog.push(code);
  if (keyLog.length > 80) keyLog.shift();
  keys.add(code);
}

function onKeyUp(e: KeyboardEvent): void {
  keys.delete(e.code);
}

function onTouch(control: 'left' | 'right' | 'drift', pressed: boolean): void {
  unlockAudio();
  touchState[control] = pressed;
  if (pressed) haptic('selection');
}

function onVisibilityChange(active: boolean): void {
  if (destroyed) return;
  if (active) {
    lastTs = 0;
    audio?.resume();
    if (stage) syncQualityDataset();
  } else {
    if (phase === 'playing') pauseRace();
    audio?.suspend();
  }
}

// ---------------------------------------------------------------------------
// 调试 / 验收 API（window.__kartLap）
// ---------------------------------------------------------------------------

function debugSnapshot(): Record<string, unknown> {
  const r = race;
  const p = r?.karts[r.playerIdx];
  const s = r ? raceSummary(r) : null;
  return {
    version: VERSION,
    phase,
    screen: ui?.screenName() ?? null,
    mode: r?.mode ?? menuMode,
    track: r?.trackId ?? menuTrack,
    raceTrack: r?.trackId ?? null,
    racePhase: r?.phase ?? null,
    lap: s?.lap ?? null,
    laps: s?.laps ?? null,
    position: s?.position ?? null,
    totalKarts: s?.totalKarts ?? null,
    time: r?.time ?? null,
    speed: p?.speed ?? null,
    drifting: p?.drifting ?? false,
    driftCharge: p?.driftCharge ?? 0,
    boost: p?.boost ?? 0,
    autopilot: debugAuto,
    result: r?.result
      ? {
          mode: r.result.mode,
          trackId: r.result.trackId,
          position: r.result.position,
          totalTime: r.result.totalTime,
          bestLap: r.result.bestLap,
          stars: r.result.stars,
          score: r.result.score,
          quit: r.result.quit,
          won: r.result.won,
          cupRound: r.result.cupRound ?? null,
          cupTotal: r.result.cupTotal ?? null,
          cupDone: r.result.cupDone ?? false,
        }
      : null,
    canNext: !!(r && r.mode === 'cup' && r.result && !r.result.quit && !r.result.cupDone),
    save: { tracks: Object.keys(save.tracks).length, cup: save.cup, daily: save.daily, plays: save.plays },
    options: { ...options },
    stats: scene?.stats() ?? null,
    stage: stage?.getStats() ?? null,
    scene: { ready: scene?.isReady() ?? false, track: scene?.currentTrack() ?? null },
    wl: { active: wl.config !== null, source: wl.source, brand: wl.config?.brand?.name ?? null, sw: wl.pwaAllowed() },
  };
}

const debug = {
  version: VERSION,
  ready: false,
  errors,
  keyLog,
  hapticLog,
  get cueLog(): string[] {
    return audio?.cueLog ?? [];
  },
  get bgmLog(): KartTrackId[] {
    return audio?.bgmLog ?? [];
  },
  get phase(): AppPhase {
    return phase;
  },
  get mode(): KartMode {
    return race?.mode ?? menuMode;
  },
  get track(): KartTrackId {
    return race?.trackId ?? menuTrack;
  },
  get auto(): boolean {
    return debugAuto;
  },
  setAuto(on: boolean): void {
    debugAuto = on === true;
  },
  setTouch(control: 'left' | 'right' | 'drift', pressed: boolean): void {
    onTouch(control, pressed);
  },
  setVolume(v: number): void {
    options.volume = clamp(v, 0, 1);
    audio?.setVolume(options.volume);
    ui?.updateSettings(options);
  },
  snapshot(): Record<string, unknown> {
    return debugSnapshot();
  },
  world(): Record<string, unknown> {
    return scene?.debugWorld() ?? {};
  },
  toggle(name: string, visible: boolean): void {
    scene?.debugToggle(name, visible === true);
  },
  near(radius: number): { name: string; d: number; y: number; sc: number }[] {
    return scene?.debugNear(radius) ?? [];
  },
  ray(): { name: string; dist: number; py: number }[] {
    return scene?.debugRay() ?? [];
  },
  start(mode: KartMode = 'time', track?: KartTrackId): Promise<boolean> {
    return startRace(mode, track);
  },
  async pickTrack(track: KartTrackId): Promise<void> {
    await pickMenuTrack(track);
  },
  async pickMode(mode: KartMode): Promise<void> {
    await pickMenuMode(mode);
  },
  next(): Promise<void> {
    return nextCupRound();
  },
  menu(): Promise<void> {
    return enterMenu();
  },
  pause(): void {
    pauseRace();
  },
  resume(): void {
    resumeRace();
  },
  /** 同步把当前比赛交给自动驾驶跑到完赛并进入结算（用于自动化快速验收，不依赖真实等待几十秒）。 */
  autoFinish(maxSeconds = 400): Record<string, unknown> | null {
    if (!race) return null;
    let guard = 0;
    while (race.phase !== 'finished' && guard < maxSeconds * 30) {
      guard += 1;
      if (race.phase === 'racing') setPlayerInput(race, autopilotInput(race));
      stepRace(race, 1 / 30);
      handleEvents(drainRaceEvents(race));
    }
    if (race.result && !resultShown) {
      showResult(race.result);
    }
    return debugSnapshot();
  },
  /** 不碰 DOM 的纯内核预演（存档写入前的参考成绩）。 */
  simulate(mode: KartMode, track?: KartTrackId): RaceResult | null {
    const today = todayKey();
    const r =
      mode === 'cup'
        ? createCup(today)
        : mode === 'daily'
          ? createRace({ mode: 'daily', trackId: dailyTrackId(today), laps: dailyLaps(today), dateKey: today })
          : createRace({ mode: 'time', trackId: track ?? menuTrack, laps: getTrack(track ?? menuTrack).laps });
    if (mode === 'cup') {
      simulateAutopilot(r);
      if (r.result) return r.result;
      return null;
    }
    simulateAutopilot(r);
    return r.result;
  },
};

// ---------------------------------------------------------------------------
// 主循环
// ---------------------------------------------------------------------------

function handleFrame(ts: number): void {
  if (destroyed) return;
  rafId = requestAnimationFrame(handleFrame);
  const dtMs = lastTs > 0 ? Math.min(50, ts - lastTs) : 16.667;
  lastTs = ts;
  const dt = dtMs / 1000;
  const now = ts / 1000;

  if (!scene || !ui || !stage) return;

  if (phase === 'playing' && race) {
    if (race.phase === 'countdown') {
      const n = Math.max(1, Math.ceil(race.countdown));
      if (lastCountdown !== n) {
        lastCountdown = n;
        ui.setCountdown(String(n));
        playCue('countdown', { volume: 0.9 });
        haptic('light');
      }
    }
    if (race.phase !== 'finished') {
      if (debugAuto) setPlayerInput(race, autopilotInput(race));
      else {
        const inp = readInput();
        setPlayerInput(race, { steer: inp.steer, throttle: 1, brake: inp.brake, drift: inp.drift });
      }
      stepRace(race, dt);
      const evs = drainRaceEvents(race);
      if (evs.length) handleEvents(evs);
    }
    updateHud(race);
    const p = race.karts[race.playerIdx];
    if (p) audio?.setEngine(Math.abs(p.speed) / BASE_MAX_SPEED, p.boost > 0);
    if (race.phase === 'finished' && race.result && !resultShown && !resultPending) {
      resultPending = true;
      const target = race;
      resultTimer = window.setTimeout(() => {
        resultPending = false;
        if (race === target && race.result && !resultShown && phase === 'playing') showResult(race.result);
      }, 900);
    }
    scene.update(dt, race, 'race', now);
  } else if (phase === 'paused' && race) {
    scene.update(0, race, 'race', now);
  } else if (phase === 'result' && race) {
    scene.update(dt, race, 'race', now);
  } else if (menuRace) {
    scene.update(dt, menuRace, 'menu', now);
  }

  const stats = stage.render(dtMs);
  if (stats.quality !== appEl.dataset.quality) syncQualityDataset(stats.quality);
}

// ---------------------------------------------------------------------------
// 启动 / 关闭
// ---------------------------------------------------------------------------

async function boot(): Promise<void> {
  setBootProgress(0.03, translate('zh', 'boot.wake'));
  platform = createPlatform();
  platform.attachToApp(appEl);
  storage = platform.storage;
  options = mergeWhitelabelOptions(loadOptions(storage), wl.config);
  save = loadSave(storage);
  menuMode = options.mode;
  menuTrack = menuMode === 'daily' ? dailyTrackId(todayKey()) : options.track;
  appEl.dataset.version = VERSION;
  appEl.dataset.lang = options.lang;
  appEl.dataset.mode = menuMode;
  appEl.dataset.track = menuTrack;
  document.documentElement.lang = options.lang === 'zh' ? 'zh-CN' : 'en';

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
        scene?.setReducedMotion(reducedMotion);
      });
    } catch {
      /* ignore */
    }
  }

  ui = new KartUI(uiRootEl, {
    t: (key, params) => t(key, params),
    lang: () => options.lang,
    onAct: (act, el) => handleAct(act, el),
    onTouch: (control, pressed) => onTouch(control, pressed),
  });
  audio = new KartAudio();
  audio.selectedBgmUrl = selectedBgmUrl;
  audio.enabled = options.sound;
  audio.volume = options.volume;
  haptics = new Haptics({ enabled: options.haptics, vibrate: guardedVibrate });
  ui.updateSettings(options);
  refreshMenu();

  uiRootEl.addEventListener('input', (e) => {
    const target = e.target as HTMLInputElement | null;
    if (!target || target.dataset.set !== 'volume') return;
    options.volume = clamp(Number(target.value) / 100, 0, 1);
    saveOptions(storage, options);
    audio?.setVolume(options.volume);
  });

  const hints = {
    deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    hardwareConcurrency: typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : undefined,
  };
  viewW = Math.max(1, appEl.clientWidth || window.innerWidth);
  viewH = Math.max(1, appEl.clientHeight || window.innerHeight);
  try {
    stage = createStage3D({
      canvas: canvasEl,
      width: viewW,
      height: viewH,
      quality: options.quality,
      qualityHints: hints,
      theme: 'midnight',
      stylePack: 'natural',
      rig: 'follow',
      reducedMotion,
      preserveDrawingBuffer: CAPTURE,
      onContextLost: () => {
        ui?.toast(t('toast.contextLost'), 'warn');
      },
      onContextRestored: () => {
        ui?.toast(t('toast.contextRestored'), 'info');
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
      setBootProgress(0.1 + p.ratio * 0.66, t('boot.assets', { done: p.loaded, total: p.total }));
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, t('boot.error', { msg }));
    errors.push(`assets: ${msg}`);
    return;
  } finally {
    loader.dispose();
  }

  const glbMap = new Map<string, LoadedGlb>();
  for (const id of MODEL_IDS) {
    const a = loaded.get(id);
    if (a && !(a instanceof Object && 'then' in a) && 'scene' in (a as object)) glbMap.set(id, a as LoadedGlb);
  }
  try {
    scene = new KartScene({
      stage,
      assets: glbMap,
      width: viewW,
      height: viewH,
      reducedMotion,
    });
    activeTrackId = menuTrack;
    await scene.setTrack(menuTrack);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setBootProgress(1, t('boot.error', { msg }));
    errors.push(`scene: ${msg}`);
    return;
  }
  setBootProgress(0.86, t('boot.loading'));

  if (CAPTURE) canvasEl.style.touchAction = 'none';

  // 事件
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
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => releaseAllInputs());
  canvasEl.addEventListener('pointerdown', () => unlockAudio());

  platform.fullscreen.subscribe((on) => {
    syncFullscreen(on);
    if (on) void platform?.acquireWakeLock().catch(() => undefined);
  });
  platform.interceptBack(() => {
    if (ui?.modalKind() === 'pause') {
      resumeRace();
      return false;
    }
    if (ui?.modalKind()) {
      ui.closeModal();
      return false;
    }
    if (phase === 'playing') {
      pauseRace();
      return false;
    }
    if (phase === 'paused') {
      resumeRace();
      return false;
    }
    if (phase === 'result') {
      void enterMenu();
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

  setBootProgress(0.94, t('boot.ready'));
  await Promise.race([stage.environmentReady.catch(() => undefined), new Promise<void>((r) => window.setTimeout(r, 2500))]);
  await enterMenu();
  resizeNow();

  const qStart = QS.get('start');
  if (qStart === 'cup' || qStart === 'daily' || qStart === 'time') {
    await startRace(qStart as KartMode);
  } else if (qStart === 'auto') {
    await startRace('time', menuTrack);
    debugAuto = true;
  }

  debug.ready = true;
  (window as unknown as { __kartLap?: typeof debug }).__kartLap = debug;
  (window as unknown as { __GAME_DESTROY__?: () => void }).__GAME_DESTROY__ = shutdown;
  (window as unknown as { __G3D_DESTROY__?: () => void }).__G3D_DESTROY__ = shutdown;
  appEl.dataset.ready = '1';

  setBootProgress(1, t('boot.ready'));
  platform.hideSplash();
  if (bootEl) {
    setTimeout(() => {
      bootEl.classList.add('is-done');
      setTimeout(() => bootEl.remove(), 600);
    }, 80);
  }

  lastFrameTimeReset();
  rafId = requestAnimationFrame(handleFrame);
}

function lastFrameTimeReset(): void {
  lastTs = 0;
}

/** 供调试 / 测试清理。 */
function shutdown(): void {
  if (destroyed) return;
  destroyed = true;
  cancelAnimationFrame(rafId);
  window.clearTimeout(resultTimer);
  window.clearTimeout(goHideTimer);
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
  try {
    ui?.dispose();
  } catch {
    /* ignore */
  }
  delete (window as unknown as { __kartLap?: unknown }).__kartLap;
  delete (window as unknown as { __GAME_DESTROY__?: unknown }).__GAME_DESTROY__;
  delete (window as unknown as { __G3D_DESTROY__?: unknown }).__G3D_DESTROY__;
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