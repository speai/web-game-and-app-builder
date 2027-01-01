// sokoban3d UI 层：主菜单（三模式卡 + 3 章 24 关选择） / HUD（步数 / 标准步数或剩余步数 / 用时 / 归位进度） / 底部工具栏（撤销 / 提示 / 重置 / 全屏）+ 方向键 D-pad / 倒计时 / 面板（暂停/设置/玩法/结算） / 飘字 / 读屏播报。
// 只负责 DOM 与事件委托；玩法动作通过 actions.onAction 交回 main。

import type { SokobanState } from '@games3d/kernel-sokoban3d';
import { translate } from './i18n.js';
import type { BestRecord, GameOptions, Lang, QualitySetting } from './options.js';

export type AppPhase = 'boot' | 'menu' | 'countdown' | 'playing' | 'paused' | 'result';
export type SheetKind = 'pause' | 'settings' | 'howto' | 'result' | null;

export interface LevelCardInfo {
  index: number;
  name: string;
  chapter: number;
  unlocked: boolean;
  stars: number;
  score: number;
  bestMoves: number;
}

export interface MenuInfo {
  levels: LevelCardInfo[];
  bests: BestRecord;
  startLevel: number;
  starsTotal: number;
  starsMax: number;
  dayKey: string;
  dailyDoneToday: boolean;
  dailyStreak: number;
  dailyBestScore: number;
  movesCompleted: number;
  movesBestScore: number;
  cleared: number;
}

export interface ResultInfo {
  mode: 'level' | 'daily' | 'moves';
  cleared: boolean;
  reason: string;
  score: number;
  rating: number;
  moves: number;
  pushes: number;
  par: number;
  budget: number;
  timeMs: number;
  levelIndex: number;
  levelName: string;
  isNewBest: boolean;
  canNext: boolean;
  dayKey: string;
  streak: number;
}

export interface SettingsInfo {
  options: GameOptions;
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  fullscreen: boolean;
}

export interface UIActions {
  onAction(action: string, data: Record<string, string>, value?: string): void;
}

type TextHook = (key: string, raw: string, lang: Lang) => string;

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

function fmtTime(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

const CHAPTER_KEYS = ['cabin', 'garden', 'igloo'] as const;
const CHAPTER_EN = ['HEARTH CABIN', 'MOSSY COURTYARD', 'AURORA IGLOO'];
const CHAPTER_ICON = ['🔥', '🌿', '❄️'];
const DIR_ARROW = ['▲', '▶', '▼', '◀'];

export class AppUI {
  readonly rootEl: HTMLElement;
  private readonly actions: UIActions;
  private readonly textHook: TextHook;
  private readonly titleHook: () => string | null;
  private lang: Lang = 'zh';
  private phase: AppPhase = 'boot';
  private readonly hudEl: HTMLElement;
  private readonly dockEl: HTMLElement;
  private readonly dpadEl: HTMLElement;
  private readonly menuEl: HTMLElement;
  private readonly countdownEl: HTMLElement;
  private readonly sheetEl: HTMLElement;
  private readonly sheetTitleEl: HTMLElement;
  private readonly sheetBodyEl: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly liveEl: HTMLElement;
  private readonly popupsEl: HTMLElement;
  private readonly hudTitleEl: HTMLElement;
  private sheetKindValue: SheetKind = null;
  private settingsInfo: SettingsInfo | null = null;
  private resultInfo: ResultInfo | null = null;
  private menuInfo: MenuInfo | null = null;
  private toastTimer = 0;
  private countdownValue: number | null = null;
  private countdownTimer = 0;
  private lastHintKey = '';

  constructor(root: HTMLElement, actions: UIActions, textHook?: TextHook, titleHook?: () => string | null) {
    this.rootEl = root;
    this.actions = actions;
    this.textHook = textHook ?? ((_k, raw) => raw);
    this.titleHook = titleHook ?? (() => null);
    root.innerHTML = `
      <div class="hop-stage-ui sb-ui">
        <div id="hud" class="hop-hud sb-hud" hidden>
          <div class="hop-hud-row">
            <button class="hop-icon-btn" data-action="pause" aria-label="pause" id="hud-pause">II</button>
            <div class="hop-hud-pill hop-hud-level sb-hud-title" id="hud-level"></div>
            <div class="hop-hud-pill sb-hud-moves" id="hud-moves-pill"><span class="hop-lbl" id="hud-moves-l"></span><b id="hud-moves-v">0</b><span class="sb-par-mini" id="hud-par-mini"></span></div>
            <div class="hop-hud-pill sb-hud-par" id="hud-par-pill"><span class="hop-lbl" id="hud-par-l"></span><b id="hud-par-v">0</b></div>
            <div class="hop-hud-pill hop-hud-time sb-hud-time"><span class="hop-lbl" id="hud-time-l"></span><b id="hud-time-v">0:00</b></div>
            <div class="hop-hud-pill sb-hud-goal"><span class="hop-lbl" id="hud-goal-l"></span><b id="hud-goal-v">0 / 0</b></div>
          </div>
          <div class="sb-goal-bar" id="hud-goal"><i id="hud-goal-fill"></i></div>
          <div class="hop-pills sb-pops" id="popups"></div>
        </div>

        <div id="dpad" class="sb-dpad" hidden>
          <button class="sb-dpad-btn sb-dpad-u" data-action="step" data-dir="0" aria-label="up">${DIR_ARROW[0]}</button>
          <button class="sb-dpad-btn sb-dpad-r" data-action="step" data-dir="1" aria-label="right">${DIR_ARROW[1]}</button>
          <button class="sb-dpad-btn sb-dpad-d" data-action="step" data-dir="2" aria-label="down">${DIR_ARROW[2]}</button>
          <button class="sb-dpad-btn sb-dpad-l" data-action="step" data-dir="3" aria-label="left">${DIR_ARROW[3]}</button>
        </div>

        <div id="controls" class="sb-dock" hidden>
          <button class="sb-dock-btn" data-action="undo" id="dock-undo"><i>↩</i><span></span></button>
          <button class="sb-dock-btn sb-dock-hint" data-action="hint" id="dock-hint"><i>💡</i><span></span></button>
          <button class="sb-dock-btn" data-action="reset" id="dock-reset"><i>⟲</i><span></span></button>
          <button class="sb-dock-btn" data-action="toggle-fullscreen" id="dock-full"><i>⛶</i><span></span></button>
        </div>

        <div id="menu" class="hop-menu sb-menu" hidden>
          <div class="hop-menu-hero sb-hero">
            <p class="hop-kicker" id="menu-kicker"></p>
            <h1 class="hop-title" id="menu-title"></h1>
            <p class="hop-tagline" id="menu-tagline"></p>
          </div>
          <div class="hop-menu-body" id="menu-body"></div>
          <div class="hop-menu-foot">
            <button class="hop-ghost-btn" data-action="sheet" data-kind="howto" id="menu-howto"></button>
            <button class="hop-ghost-btn" data-action="sheet" data-kind="settings" id="menu-settings"></button>
          </div>
        </div>

        <div id="countdown" class="hop-countdown" hidden><div class="hop-countdown-num" id="countdown-num"></div></div>
        <div id="sheet" class="hop-sheet" hidden>
          <div class="hop-sheet-card" role="dialog" aria-modal="true">
            <div class="hop-sheet-head"><h2 id="sheet-title"></h2><button class="hop-icon-btn" data-action="close-sheet" aria-label="close">✕</button></div>
            <div class="hop-sheet-body" id="sheet-body"></div>
          </div>
        </div>
        <div id="toast" class="hop-toast" role="status" aria-live="off" hidden></div>
        <div id="live" class="hop-live" aria-live="polite" aria-atomic="true"></div>
      </div>`;
    this.hudEl = root.querySelector('#hud') as HTMLElement;
    this.dockEl = root.querySelector('#controls') as HTMLElement;
    this.dpadEl = root.querySelector('#dpad') as HTMLElement;
    this.menuEl = root.querySelector('#menu') as HTMLElement;
    this.countdownEl = root.querySelector('#countdown') as HTMLElement;
    this.sheetEl = root.querySelector('#sheet') as HTMLElement;
    this.sheetTitleEl = root.querySelector('#sheet-title') as HTMLElement;
    this.sheetBodyEl = root.querySelector('#sheet-body') as HTMLElement;
    this.toastEl = root.querySelector('#toast') as HTMLElement;
    this.liveEl = root.querySelector('#live') as HTMLElement;
    this.popupsEl = root.querySelector('#popups') as HTMLElement;
    this.hudTitleEl = root.querySelector('#hud-level') as HTMLElement;

    root.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement | null)?.closest?.('[data-action]') as HTMLElement | null;
      if (!target) return;
      const action = target.dataset.action ?? '';
      const data: Record<string, string> = {};
      for (const [k, v] of Object.entries(target.dataset)) if (k !== 'action' && v !== undefined) data[k] = v;
      this.actions.onAction(action, data);
    });
    root.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement | null;
      if (!target || !target.dataset.action) return;
      this.actions.onAction(target.dataset.action, { ...target.dataset } as Record<string, string>, target.value);
    });
  }

  get sheetKind(): SheetKind {
    return this.sheetKindValue;
  }

  get popupCount(): number {
    return this.popupsEl.childElementCount;
  }

  private text(key: string, params?: Record<string, string | number>): string {
    const raw = translate(this.lang, key, params);
    return this.textHook(key, raw, this.lang);
  }

  applyTexts(lang: Lang): void {
    this.lang = lang;
    const q = (id: string): HTMLElement => this.rootEl.querySelector(id) as HTMLElement;
    q('#hud-moves-l').textContent = this.text('hud.moves');
    q('#hud-time-l').textContent = this.text('hud.time');
    q('#hud-goal-l').textContent = this.text('hud.goal');
    q('#hud-par-l').textContent = this.text('hud.par', { par: this.parValueText });
    q('#menu-kicker').textContent = this.titleHook() ?? '3D GAME GENERATOR · 旗舰 07';
    q('#menu-title').textContent = this.text('menu.title');
    q('#menu-tagline').textContent = this.text('menu.tagline');
    q('#menu-howto').textContent = this.text('menu.howto');
    q('#menu-settings').textContent = this.text('menu.settings');
    q('#hud-pause').setAttribute('aria-label', this.text('sheet.pause'));
    (q('#dock-undo').querySelector('span') as HTMLElement).textContent = this.text('dock.undo');
    (q('#dock-hint').querySelector('span') as HTMLElement).textContent = this.text('dock.hint');
    (q('#dock-reset').querySelector('span') as HTMLElement).textContent = this.text('dock.reset');
    (q('#dock-full').querySelector('span') as HTMLElement).textContent = this.text('dock.fullscreen');
    if (this.menuInfo) this.renderMenu(this.menuInfo);
    if (this.sheetKindValue === 'settings' && this.settingsInfo) this.renderSettings(this.settingsInfo);
    if (this.sheetKindValue === 'howto') this.fillHowto();
    if (this.sheetKindValue === 'pause') this.fillPause();
    if (this.sheetKindValue === 'result' && this.resultInfo) this.renderResult(this.resultInfo);
  }

  private parValueText = '';

  setPhase(p: AppPhase): void {
    this.phase = p;
    this.menuEl.hidden = p !== 'menu';
    this.hudEl.hidden = !(p === 'playing' || p === 'paused' || p === 'countdown');
    this.dockEl.hidden = p !== 'playing';
    this.dpadEl.hidden = p !== 'playing';
    this.rootEl.classList.toggle('is-playing', p === 'playing');
    if (p !== 'countdown') this.showCountdown(null);
  }

  // ------------------------------------------------------------------ 主菜单
  renderMenu(info: MenuInfo): void {
    this.menuInfo = info;
    const chapterName = (ch: number): string => this.text(`menu.chapter.${CHAPTER_KEYS[ch] ?? 'cabin'}`);
    const dailyLine = info.dailyDoneToday
      ? this.text('menu.dailyDoneToday', { n: info.dailyStreak })
      : info.dailyStreak > 0
        ? this.text('menu.dailyStreak', { n: info.dailyStreak })
        : this.text('menu.dailyBest', { score: info.dailyBestScore });
    const modes = `
      <div class="hop-modes sb-modes">
        <button class="hop-mode-card sb-mode-level" data-action="start" data-mode="level" data-level="${info.startLevel}">
          <span class="hop-mode-ico">📦</span>
          <span class="hop-mode-tx"><b>${esc(this.text('mode.level'))}</b><small>${esc(this.text('menu.continue', { n: info.startLevel + 1 }))} · ${esc(this.text('menu.clearedCount', { n: info.cleared, max: 24 }))}</small></span>
          <span class="hop-mode-go">${esc(this.text('menu.bestStars', { n: info.starsTotal, max: info.starsMax }))}</span>
        </button>
        <button class="hop-mode-card sb-mode-daily" data-action="start" data-mode="daily">
          <span class="hop-mode-ico">🗓️</span>
          <span class="hop-mode-tx"><b>${esc(this.text('mode.daily'))}</b><small>${esc(this.text('mode.dailyDesc'))}</small></span>
          <span class="hop-mode-go">${esc(dailyLine)}</span>
        </button>
        <button class="hop-mode-card sb-mode-moves" data-action="start" data-mode="moves">
          <span class="hop-mode-ico">⏱️</span>
          <span class="hop-mode-tx"><b>${esc(this.text('mode.moves'))}</b><small>${esc(this.text('mode.movesDesc'))}</small></span>
          <span class="hop-mode-go">${esc(info.movesBestScore > 0 ? this.text('menu.best', { score: info.movesBestScore }) : this.text('menu.movesBest', { n: info.movesCompleted }))}</span>
        </button>
      </div>`;
    const groups = [0, 1, 2]
      .map((ch) => {
        const cards = info.levels
          .filter((l) => l.chapter === ch)
          .map((l) => {
            const full = Math.max(0, Math.min(3, l.stars || 0));
            const stars = `<i class="sb-lvl-stars">${'★'.repeat(full)}${'·'.repeat(3 - full)}</i>`;
            const best = l.score > 0 ? `<em class="sb-lvl-best">${l.score}</em>` : '<em class="sb-lvl-best is-empty">—</em>';
            const next = l.index === info.startLevel && l.unlocked ? ' is-next' : '';
            const lock = l.unlocked ? '' : ' is-locked';
            const aria = l.unlocked
              ? `${this.text('menu.levelN', { n: l.index + 1 })} ${chapterName(ch)}`
              : `${this.text('menu.levelN', { n: l.index + 1 })} · ${this.text('menu.locked')}`;
            return `<button class="sb-lvl sb-lvl-w${ch}${next}${lock}" data-action="start" data-mode="level" data-level="${l.index}" aria-label="${esc(aria)}"${l.unlocked ? '' : ' disabled'}>
            <b class="sb-lvl-n">${l.unlocked ? l.index + 1 : '🔒'}</b>
            ${stars}
            ${best}
          </button>`;
          })
          .join('');
        return `<div class="hop-world-group sb-world-w${ch}">
        <div class="hop-world-head"><span class="hop-world-dot"></span><b>${CHAPTER_ICON[ch]} ${esc(chapterName(ch))}</b><small>${CHAPTER_EN[ch]}</small></div>
        <div class="sb-lvl-grid">${cards}</div>
      </div>`;
      })
      .join('');
    (this.rootEl.querySelector('#menu-body') as HTMLElement).innerHTML = `${modes}<div class="hop-levels sb-levels">${groups}</div>`;
  }

  // ------------------------------------------------------------------ HUD
  updateHud(state: SokobanState, label: string, undoLeft = Number.POSITIVE_INFINITY): void {
    const q = (id: string): HTMLElement => this.rootEl.querySelector(id) as HTMLElement;
    this.hudTitleEl.textContent = label;
    const movesMode = state.mode === 'moves';
    const budget = state.budget;
    q('#hud-moves-v').textContent = movesMode ? `${Math.max(0, budget - state.moves)}` : String(state.moves);
    q('#hud-moves-l').textContent = this.text(movesMode ? 'hud.left' : 'hud.moves');
    q('#hud-par-mini').textContent = movesMode ? '' : ` / ${state.par}`;
    q('#hud-moves-pill').classList.toggle('is-low', movesMode && budget - state.moves <= 3);
    q('#hud-moves-pill').classList.toggle('is-over', !movesMode && state.moves > state.par);
    const parText = String(state.par);
    if (parText !== this.parValueText) {
      this.parValueText = parText;
      q('#hud-par-l').textContent = this.text('hud.par', { par: state.par });
    }
    q('#hud-par-v').textContent = `${state.par}`;
    q('#hud-par-pill').classList.toggle('is-done', state.moves > 0 && state.moves <= state.par);
    q('#hud-time-v').textContent = fmtTime(state.timeMs);
    const total = state.boxes.length;
    q('#hud-goal-v').textContent = `${state.boxesOnGoal} / ${total}`;
    const pct = total > 0 ? Math.max(0, Math.min(100, (state.boxesOnGoal / total) * 100)) : 0;
    q('#hud-goal-fill').style.width = `${pct.toFixed(1)}%`;
    q('#hud-goal').classList.toggle('is-done', total > 0 && state.boxesOnGoal >= total);
    q('#dock-undo').classList.toggle('is-off', state.undoStack.length === 0 || undoLeft <= 0);
    // 提示按钮状态
    const hintKey = `${state.hintsUsed}|${state.phase}`;
    if (hintKey !== this.lastHintKey) {
      this.lastHintKey = hintKey;
      q('#dock-hint').classList.toggle('is-used', state.hintsUsed > 0);
    }
    void label;
  }

  // ------------------------------------------------------------------ 倒计时
  showCountdown(n: number | null, text?: string): void {
    window.clearTimeout(this.countdownTimer);
    this.countdownValue = n;
    if (n === null) {
      this.countdownEl.hidden = true;
      this.countdownEl.classList.remove('is-pop');
      return;
    }
    const num = this.rootEl.querySelector('#countdown-num') as HTMLElement;
    const label = text ?? (n > 0 ? String(n) : this.text('countdown.go'));
    num.textContent = label;
    this.countdownEl.hidden = false;
    this.countdownEl.dataset.value = String(n);
    this.countdownEl.classList.remove('is-pop');
    void this.countdownEl.offsetWidth;
    this.countdownEl.classList.add('is-pop');
    this.countdownEl.classList.toggle('is-go', n <= 0);
  }

  // ------------------------------------------------------------------ 面板
  private open(kind: Exclude<SheetKind, null>, titleKey: string): void {
    this.sheetKindValue = kind;
    this.sheetEl.hidden = false;
    this.sheetEl.dataset.kind = kind;
    this.sheetTitleEl.textContent = this.text(titleKey);
  }

  showSheet(kind: SheetKind): void {
    if (kind === null) {
      this.sheetKindValue = null;
      this.sheetEl.hidden = true;
      return;
    }
    if (kind === 'settings' && this.settingsInfo) this.paintSettings();
    else if (kind === 'howto') {
      this.open('howto', 'sheet.howto');
      this.fillHowto();
    } else if (kind === 'pause') {
      this.open('pause', 'sheet.pause');
      this.fillPause();
    } else if (kind === 'result' && this.resultInfo) {
      this.renderResult(this.resultInfo);
    }
  }

  private fillHowto(): void {
    const rows = ['howto.move', 'howto.swipe', 'howto.push', 'howto.goal', 'howto.undo', 'howto.stars', 'howto.moves', 'howto.daily'];
    this.sheetBodyEl.innerHTML = `<ul class="hop-howto">${rows.map((k) => `<li>${esc(this.text(k))}</li>`).join('')}</ul>
      <div class="hop-sheet-actions"><button class="hop-primary-btn" data-action="close-sheet">${esc(this.text('btn.done'))}</button></div>`;
  }

  private fillPause(): void {
    this.sheetBodyEl.innerHTML = `<div class="hop-sheet-actions hop-stack">
      <button class="hop-primary-btn" data-action="resume">${esc(this.text('btn.resume'))}</button>
      <button class="hop-secondary-btn" data-action="restart">${esc(this.text('btn.restart'))}</button>
      <div class="hop-row2">
        <button class="hop-secondary-btn" data-action="sheet" data-kind="settings">${esc(this.text('btn.settings'))}</button>
        <button class="hop-secondary-btn" data-action="sheet" data-kind="howto">${esc(this.text('btn.howto'))}</button>
      </div>
      <button class="hop-ghost-btn" data-action="menu">${esc(this.text('btn.menu'))}</button>
    </div>`;
  }

  /** 同步设置快照：仅当设置面板正处于打开状态时原地重绘；绝不主动弹出面板（0.11.0 修的 bug，勿回退） */
  renderSettings(info: SettingsInfo): void {
    this.settingsInfo = info;
    if (this.sheetKindValue !== 'settings' || this.sheetEl.hidden) return;
    this.paintSettings();
  }

  private paintSettings(): void {
    const info = this.settingsInfo;
    if (!info) return;
    this.open('settings', 'sheet.settings');
    const o = info.options;
    const opt = (v: QualitySetting, key: string): string => `<button class="hop-seg ${o.quality === v ? 'is-on' : ''}" data-action="set-quality" data-value="${v}">${esc(this.text(key))}</button>`;
    this.sheetBodyEl.innerHTML = `
      <div class="hop-set-row"><span>${esc(this.text('settings.lang'))}</span><button class="hop-seg is-on" data-action="toggle-lang">${esc(this.text('btn.lang'))}</button></div>
      <div class="hop-set-block"><span>${esc(this.text('settings.quality'))}</span><div class="hop-segs">${opt('auto', 'settings.qualityAuto')}${opt('ultra', 'settings.qualityUltra')}${opt('high', 'settings.qualityHigh')}${opt('smooth', 'settings.qualitySmooth')}</div></div>
      <div class="hop-set-row"><span>${esc(this.text('settings.haptics'))}</span><button class="hop-toggle ${o.haptics ? 'is-on' : ''}" data-action="toggle-haptics">${esc(this.text(o.haptics ? 'settings.on' : 'settings.off'))}</button></div>
      <div class="hop-set-row"><span>${esc(this.text('settings.mute'))}</span><button class="hop-toggle ${info.muted ? 'is-on' : ''}" data-action="toggle-mute">${esc(this.text(info.muted ? 'settings.on' : 'settings.off'))}</button></div>
      <label class="hop-set-slider"><span>${esc(this.text('settings.music'))}</span><input type="range" min="0" max="100" value="${Math.round(info.musicVolume * 100)}" data-action="music-volume" /></label>
      <label class="hop-set-slider"><span>${esc(this.text('settings.sfx'))}</span><input type="range" min="0" max="100" value="${Math.round(info.sfxVolume * 100)}" data-action="sfx-volume" /></label>
      <div class="hop-set-row"><span>${esc(this.text('settings.fullscreen'))}</span><button class="hop-toggle ${info.fullscreen ? 'is-on' : ''}" data-action="toggle-fullscreen">${esc(this.text(info.fullscreen ? 'settings.on' : 'settings.off'))}</button></div>
      <div class="hop-sheet-actions"><button class="hop-primary-btn" data-action="close-sheet">${esc(this.text('btn.done'))}</button></div>`;
  }

  renderResult(info: ResultInfo): void {
    this.resultInfo = info;
    this.open('result', 'sheet.result');
    const stars = Math.max(0, Math.min(3, info.rating));
    const ratingStars = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    const title = info.cleared
      ? this.text('result.clear')
      : info.reason === 'moves'
        ? this.text('result.moves')
        : this.text('result.fail');
    const subtitle = info.mode === 'level'
      ? this.text('result.modeLevel', { n: info.levelIndex + 1, name: info.levelName })
      : info.mode === 'daily'
        ? this.text('result.day', { day: info.dayKey })
        : this.text('result.modeMoves', { n: info.levelIndex + 1 });
    const stat = (label: string, value: string): string => `<div class="hop-stat"><small>${esc(label)}</small><b>${esc(value)}</b></div>`;
    const stats: string[] = [stat(this.text('result.score'), String(info.score))];
    if (info.mode === 'moves') stats.push(stat(this.text('result.budget'), String(info.budget)));
    stats.push(stat(this.text('result.movesLabel'), String(info.moves)));
    stats.push(stat(this.text('result.par'), String(info.par)));
    stats.push(stat(this.text('result.pushes'), String(info.pushes)));
    stats.push(stat(this.text('result.time'), fmtTime(info.timeMs)));
    const actions: string[] = [];
    if (info.canNext) actions.push(`<button class="hop-primary-btn" data-action="next">${esc(this.text('btn.next'))}</button>`);
    actions.push(`<button class="${info.canNext ? 'hop-secondary-btn' : 'hop-primary-btn'}" data-action="restart">${esc(this.text('btn.retry'))}</button>`);
    actions.push(`<button class="hop-ghost-btn" data-action="menu">${esc(this.text('btn.menu'))}</button>`);
    const badge = info.cleared ? (stars >= 3 ? '🏆' : stars >= 2 ? '✨' : '📦') : '💤';
    const extra: string[] = [];
    if (info.isNewBest) extra.push(`<b class="hop-newbest">${esc(this.text('result.newBest'))}</b>`);
    if (info.mode === 'daily' && info.cleared && info.streak > 0) extra.push(`<b class="sb-streak">${esc(this.text('result.streak', { n: info.streak }))}</b>`);
    this.sheetBodyEl.innerHTML = `
      <div class="hop-result-head ${info.cleared ? 'hop-result-clear' : 'hop-result-fail'}">
        <div class="hop-result-badge">${badge}</div>
        <div><h3>${esc(title)}</h3><p>${esc(subtitle)}${extra.length ? ` · ${extra.join(' · ')}` : ''}</p></div>
      </div>
      ${info.cleared ? `<div class="hop-rating" aria-label="rating">${ratingStars}</div>` : ''}
      <div class="hop-stats-grid">${stats.join('')}</div>
      <div class="hop-sheet-actions hop-stack">${actions.join('')}</div>`;
  }

  // ------------------------------------------------------------------ 飘字 / toast / 播报
  popup(text: string, kind: 'star' | 'gold' | 'danger' | 'info' | 'life' = 'info'): void {
    const el = document.createElement('span');
    el.className = `hop-popup hop-popup-${kind}`;
    el.textContent = text;
    this.popupsEl.appendChild(el);
    while (this.popupsEl.childElementCount > 4) this.popupsEl.firstElementChild?.remove();
    window.setTimeout(() => el.remove(), 1100);
  }

  clearPopups(): void {
    this.popupsEl.replaceChildren();
  }

  toast(msg: string): void {
    window.clearTimeout(this.toastTimer);
    this.toastEl.textContent = msg;
    this.toastEl.hidden = false;
    this.toastEl.classList.add('is-show');
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('is-show');
      this.toastEl.hidden = true;
    }, 1800);
  }

  announce(msg: string): void {
    this.liveEl.textContent = '';
    window.setTimeout(() => {
      this.liveEl.textContent = msg;
    }, 30);
  }

  get currentCountdown(): number | null {
    return this.countdownValue;
  }
}