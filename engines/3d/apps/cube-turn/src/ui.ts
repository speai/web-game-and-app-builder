// cube-turn UI 层：主菜单（三模式卡 + 三主题展台选择） / HUD（得分 / 剩余步数或时间 / 复原进度 6 面） / 底部转层 Dock（六面 + 方向 + 提示 + 全屏） / 倒计时 / 面板（暂停/设置/玩法/结算） / 飘字 / 读屏播报。
// 只负责 DOM 与事件委托；玩法动作通过 actions.onAction 交回 main。

import { CUBE_FACES, solvedFaceCount, type CubeMode, type CubeMove, type CubeTurnState, type CubeFailReason } from '@games3d/kernel-cube-turn';
import { translate } from './i18n.js';
import { CUBE_THEMES, type BestRecord, type CubeThemeId, type GameOptions, type Lang, type QualitySetting } from './options.js';

export type AppPhase = 'boot' | 'menu' | 'countdown' | 'playing' | 'paused' | 'result';
export type SheetKind = 'pause' | 'settings' | 'howto' | 'result' | null;

export interface MenuInfo {
  bests: BestRecord;
  timedSeconds: number;
  movesBudget: number;
  theme: CubeThemeId;
  dailyKey: string;
  depthTimed: number;
  depthMoves: number;
  depthDaily: number;
}

export interface ResultInfo {
  mode: CubeMode;
  cleared: boolean;
  reason: 'solved' | CubeFailReason;
  score: number;
  rating: number;
  timeMs: number;
  moves: number;
  depth: number;
  dayKey: string;
  isNewBest: boolean;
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

const FACE_GLYPH: Record<string, string> = { U: '▲', D: '▼', L: '◀', R: '▶', F: '◆', B: '◇' };
/** Dock 面键顺序：上 / 下 / 左 / 右 / 前 / 后 */
export const DOCK_FACES = ['U', 'D', 'L', 'R', 'F', 'B'] as const;

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

export class AppUI {
  readonly rootEl: HTMLElement;
  private readonly actions: UIActions;
  private readonly textHook: TextHook;
  private readonly titleHook: () => string | null;
  private lang: Lang = 'zh';
  private phase: AppPhase = 'boot';
  private readonly hudEl: HTMLElement;
  private readonly dockEl: HTMLElement;
  private readonly menuEl: HTMLElement;
  private readonly countdownEl: HTMLElement;
  private readonly sheetEl: HTMLElement;
  private readonly sheetTitleEl: HTMLElement;
  private readonly sheetBodyEl: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly liveEl: HTMLElement;
  private readonly popupsEl: HTMLElement;
  private sheetKindValue: SheetKind = null;
  private settingsInfo: SettingsInfo | null = null;
  private resultInfo: ResultInfo | null = null;
  private menuInfo: MenuInfo | null = null;
  private toastTimer = 0;
  private countdownValue: number | null = null;
  private countdownTimer = 0;
  private dirPrime = false;

  constructor(root: HTMLElement, actions: UIActions, textHook?: TextHook, titleHook?: () => string | null) {
    this.rootEl = root;
    this.actions = actions;
    this.textHook = textHook ?? ((_k, raw) => raw);
    this.titleHook = titleHook ?? (() => null);
    const faces = DOCK_FACES.map((f) => `<button class="ct-face" data-action="turn" data-face="${f}" aria-label="${f}"><i>${FACE_GLYPH[f] ?? f}</i><span data-face-l="${f}"></span></button>`).join('');
    root.innerHTML = `
      <div class="hop-stage-ui m3-ui ct-ui">
        <div id="hud" class="hop-hud m3-hud" hidden>
          <div class="hop-hud-row">
            <button class="hop-icon-btn" data-action="pause" aria-label="pause" id="hud-pause">II</button>
            <div class="hop-hud-pill hop-hud-level m3-hud-title" id="hud-level"></div>
            <div class="hop-hud-pill m3-hud-score"><span class="hop-lbl" id="hud-score-l"></span><b id="hud-score-v">0</b></div>
            <div class="hop-hud-pill hop-hud-time" id="hud-time-pill"><span class="hop-lbl" id="hud-time-l"></span><b id="hud-time-v">0:00</b></div>
            <div class="hop-hud-pill m3-hud-moves" id="hud-moves-pill"><span class="hop-lbl" id="hud-moves-l"></span><b id="hud-moves-v">0</b></div>
            <div class="hop-hud-pill m3-hud-stage" id="hud-stage-pill" hidden><span class="hop-lbl" id="hud-stage-l"></span><b id="hud-stage-v">0</b></div>
          </div>
          <div class="m3-goal ct-goal" id="hud-goal">
            <div class="m3-goal-head"><span id="hud-goal-l"></span><b id="hud-goal-v">0 / 6</b></div>
            <div class="m3-goal-bar"><i id="hud-goal-fill"></i></div>
          </div>
          <div class="m3-combo ct-banner" id="hud-combo" hidden></div>
          <div class="hop-pills m3-pops" id="popups"></div>
        </div>

        <div id="controls" class="ct-dock" hidden>
          <div class="ct-faces" role="group">${faces}</div>
          <div class="m3-dock ct-tools">
            <button class="m3-dock-btn ct-dir" data-action="toggle-dir" id="dock-dir" aria-pressed="false"><i id="dock-dir-ico">↻</i><span id="dock-dir-tx"></span></button>
            <button class="m3-dock-btn m3-dock-hint" data-action="hint" id="dock-hint"><i>💡</i><span></span></button>
            <button class="m3-dock-btn" data-action="toggle-fullscreen" id="dock-full"><i>⛶</i><span></span></button>
          </div>
        </div>

        <div id="menu" class="hop-menu m3-menu ct-menu" hidden>
          <div class="hop-menu-hero m3-hero">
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
    this.menuEl = root.querySelector('#menu') as HTMLElement;
    this.countdownEl = root.querySelector('#countdown') as HTMLElement;
    this.sheetEl = root.querySelector('#sheet') as HTMLElement;
    this.sheetTitleEl = root.querySelector('#sheet-title') as HTMLElement;
    this.sheetBodyEl = root.querySelector('#sheet-body') as HTMLElement;
    this.toastEl = root.querySelector('#toast') as HTMLElement;
    this.liveEl = root.querySelector('#live') as HTMLElement;
    this.popupsEl = root.querySelector('#popups') as HTMLElement;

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

  get dirIsPrime(): boolean {
    return this.dirPrime;
  }

  private text(key: string, params?: Record<string, string | number>): string {
    const raw = translate(this.lang, key, params);
    return this.textHook(key, raw, this.lang);
  }

  applyTexts(lang: Lang): void {
    this.lang = lang;
    const q = (id: string): HTMLElement => this.rootEl.querySelector(id) as HTMLElement;
    q('#hud-score-l').textContent = this.text('hud.score');
    q('#hud-moves-l').textContent = this.text('hud.moves');
    q('#hud-time-l').textContent = this.text('hud.time');
    q('#hud-stage-l').textContent = '';
    q('#hud-goal-l').textContent = this.text('hud.target');
    q('#menu-kicker').textContent = this.titleHook() ?? '3D GAME GENERATOR · 旗舰 09';
    q('#menu-title').textContent = this.text('menu.title');
    q('#menu-tagline').textContent = this.text('menu.tagline');
    q('#menu-howto').textContent = this.text('menu.howto');
    q('#menu-settings').textContent = this.text('menu.settings');
    q('#hud-pause').setAttribute('aria-label', this.text('sheet.pause'));
    (q('#dock-hint').querySelector('span') as HTMLElement).textContent = this.text('hud.hint');
    (q('#dock-full').querySelector('span') as HTMLElement).textContent = this.text('hud.fullscreen');
    for (const f of DOCK_FACES) {
      const el = this.rootEl.querySelector(`[data-face-l="${f}"]`) as HTMLElement | null;
      if (el) el.textContent = this.text(`face.${f}`);
      const btn = this.rootEl.querySelector(`.ct-face[data-face="${f}"]`) as HTMLElement | null;
      if (btn) btn.setAttribute('aria-label', `${this.text(`face.${f}`)} ${this.text(this.dirPrime ? 'move.ccw' : 'move.cw')}`);
    }
    this.paintDir();
    if (this.menuInfo) this.renderMenu(this.menuInfo);
    if (this.sheetKindValue === 'settings' && this.settingsInfo) this.paintSettings();
    if (this.sheetKindValue === 'howto') this.fillHowto();
    if (this.sheetKindValue === 'pause') this.fillPause();
    if (this.sheetKindValue === 'result' && this.resultInfo) this.renderResult(this.resultInfo);
  }

  setPhase(p: AppPhase): void {
    this.phase = p;
    this.rootEl.dataset.phase = p;
    this.menuEl.hidden = p !== 'menu';
    this.hudEl.hidden = !(p === 'playing' || p === 'paused' || p === 'countdown');
    this.dockEl.hidden = !(p === 'playing');
    if (p !== 'countdown') this.showCountdown(null);
  }

  get currentPhase(): AppPhase {
    return this.phase;
  }

  // ------------------------------------------------------------------ 方向切换（↻ 顺时针 / ↺ 逆时针）
  setDir(prime: boolean): void {
    this.dirPrime = prime;
    this.paintDir();
  }

  private paintDir(): void {
    const ico = this.rootEl.querySelector('#dock-dir-ico') as HTMLElement | null;
    const tx = this.rootEl.querySelector('#dock-dir-tx') as HTMLElement | null;
    const btn = this.rootEl.querySelector('#dock-dir') as HTMLElement | null;
    if (ico) ico.textContent = this.dirPrime ? '↺' : '↻';
    if (tx) tx.textContent = this.text(this.dirPrime ? 'hud.dirCcw' : 'hud.dirCw');
    if (btn) {
      btn.classList.toggle('is-prime', this.dirPrime);
      btn.setAttribute('aria-pressed', String(this.dirPrime));
    }
    for (const f of DOCK_FACES) {
      const b = this.rootEl.querySelector(`.ct-face[data-face="${f}"]`) as HTMLElement | null;
      if (b) b.setAttribute('aria-label', `${this.text(`face.${f}`)} ${this.text(this.dirPrime ? 'move.ccw' : 'move.cw')}`);
    }
  }

  // ------------------------------------------------------------------ 主菜单
  renderMenu(info: MenuInfo): void {
    this.menuInfo = info;
    const depth = (n: number): number => n;
    const modes = `
      <div class="hop-modes m3-modes ct-modes">
        <button class="hop-mode-card hop-mode-endless m3-mode-timed ct-mode-timed" data-action="start" data-mode="timed">
          <span class="hop-mode-ico">⏱️</span>
          <span class="hop-mode-tx"><b>${esc(this.text('mode.timed'))}</b><small>${esc(this.text('mode.timedDesc', { sec: info.timedSeconds, depth: depth(info.depthTimed) }))}</small></span>
          <span class="hop-mode-go">${esc(this.text('menu.best', { score: info.bests.timed.score }))}</span>
        </button>
        <button class="hop-mode-card hop-mode-level m3-mode-level ct-mode-moves" data-action="start" data-mode="moves">
          <span class="hop-mode-ico">🎯</span>
          <span class="hop-mode-tx"><b>${esc(this.text('mode.moves'))}</b><small>${esc(this.text('mode.movesDesc', { moves: info.movesBudget, depth: depth(info.depthMoves) }))}</small></span>
          <span class="hop-mode-go">${esc(this.text('menu.best', { score: info.bests.moves.score }))}</span>
        </button>
        <button class="hop-mode-card hop-mode-daily m3-mode-endless ct-mode-daily" data-action="start" data-mode="daily">
          <span class="hop-mode-ico">📅</span>
          <span class="hop-mode-tx"><b>${esc(this.text('mode.daily'))}</b><small>${esc(this.text('mode.dailyDesc', { date: this.formatDay(info.dailyKey), depth: depth(info.depthDaily) }))}</small></span>
          <span class="hop-mode-go">${esc(this.text('menu.best', { score: info.bests.daily.dayKey === info.dailyKey ? info.bests.daily.score : 0 }))}</span>
        </button>
      </div>`;
    const themeBtn = (id: CubeThemeId): string => {
      const on = info.theme === id;
      return `<button class="ct-theme ct-theme-${id}${on ? ' is-on' : ''}" data-action="set-theme" data-theme="${id}" aria-pressed="${on}">
        <i class="ct-swatch" aria-hidden="true"></i>
        <b>${esc(this.text(`theme.${id}`))}</b>
        <small>${esc(this.text(`theme.${id}Sub`))}</small>
      </button>`;
    };
    const themes = `
      <div class="ct-themes" role="group" aria-label="${esc(this.text('menu.themes'))}">
        <div class="ct-themes-head"><span>${esc(this.text('menu.themes'))}</span><small>STAGE THEME</small></div>
        <div class="ct-theme-row">${CUBE_THEMES.map(themeBtn).join('')}</div>
      </div>`;
    (this.rootEl.querySelector('#menu-body') as HTMLElement).innerHTML = `${modes}${themes}`;
  }

  private formatDay(key: string): string {
    if (key.length !== 8) return key;
    return `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}`;
  }

  // ------------------------------------------------------------------ HUD
  updateHud(state: CubeTurnState, label: string): void {
    const q = (id: string): HTMLElement => this.rootEl.querySelector(id) as HTMLElement;
    q('#hud-level').textContent = label;
    // 对局中得分 = 已复原面数 × 120（实时反馈，不改内核）；通关/结算后直接显示内核最终得分
    q('#hud-score-v').textContent = String(state.score > 0 ? state.score : solvedFaceCount(state) * 120);
    const timed = state.mode === 'timed' || state.mode === 'daily';
    q('#hud-time-pill').hidden = !timed;
    if (timed) {
      const sec = Math.max(0, Math.ceil(state.timeLeftMs / 1000));
      q('#hud-time-v').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
      q('#hud-time-pill').classList.toggle('is-low', state.timeLeftMs <= 10_000);
    }
    q('#hud-moves-pill').hidden = timed;
    if (!timed) {
      q('#hud-moves-v').textContent = String(Math.max(0, state.movesLeft));
      q('#hud-moves-pill').classList.toggle('is-low', state.movesLeft <= 5);
    }
    q('#hud-stage-pill').hidden = true;
    const faces = solvedFaceCount(state);
    q('#hud-goal-v').textContent = `${faces} / 6`;
    q('#hud-goal-fill').style.width = `${((faces / 6) * 100).toFixed(1)}%`;
    q('#hud-goal').classList.toggle('is-done', faces >= 6);
  }

  /** 顶部提示条（HUD 第三行）：打乱进度 / 提示 / 面复原播报。null 隐藏。 */
  setBanner(text: string | null, kind: 'hint' | 'info' = 'hint'): void {
    const combo = this.rootEl.querySelector('#hud-combo') as HTMLElement;
    if (!text) {
      combo.hidden = true;
      return;
    }
    combo.hidden = false;
    combo.textContent = text;
    combo.dataset.kind = kind;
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
    if (kind === 'settings') {
      if (this.settingsInfo) this.paintSettings();
    } else if (kind === 'howto') {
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
    const o = this.settingsInfo?.options;
    const params = { sec: o?.timedSeconds ?? 90, moves: o?.movesBudget ?? 28 };
    const rows = ['howto.tap', 'howto.keys', 'howto.drag', 'howto.goal', 'howto.timed', 'howto.moves', 'howto.daily', 'howto.hint'];
    this.sheetBodyEl.innerHTML = `<ul class="hop-howto">${rows.map((k) => `<li>${esc(this.text(k, params))}</li>`).join('')}</ul>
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

  /** 同步设置快照：仅当设置面板正处于打开状态时原地重绘；绝不主动弹出面板 */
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
    const r = Math.max(0, Math.min(3, info.rating));
    const ratingStars = '★'.repeat(r) + '☆'.repeat(3 - r);
    const title = info.cleared ? this.text('result.clear') : info.reason === 'timeout' ? this.text('result.timeout') : info.reason === 'moves' ? this.text('result.moves') : this.text('result.fail');
    const modeKey = info.mode === 'timed' ? 'result.timed' : info.mode === 'moves' ? 'result.movesMode' : 'result.daily';
    const modeLabel = info.mode === 'daily' ? `${this.text(modeKey)} · ${this.formatDay(info.dayKey)}` : this.text(modeKey);
    const stat = (label: string, value: string): string => `<div class="hop-stat"><small>${esc(label)}</small><b>${esc(value)}</b></div>`;
    const stats = [
      stat(this.text('result.score'), String(info.score)),
      stat(this.text('result.time'), `${(info.timeMs / 1000).toFixed(1)}s`),
      stat(this.text('result.movesUsed'), String(info.moves)),
      stat(this.text('result.depth'), String(info.depth)),
    ];
    const badge = info.cleared ? (r >= 3 ? '🏆' : '✨') : '✨';
    this.sheetBodyEl.innerHTML = `
      <div class="hop-result-head ${info.cleared ? 'hop-result-clear' : 'hop-result-fail'}">
        <div class="hop-result-badge">${badge}</div>
        <div><h3>${esc(title)}</h3><p>${esc(modeLabel)}${info.isNewBest ? ` · <b class="hop-newbest">${esc(this.text('result.newBest'))}</b>` : ''}</p></div>
      </div>
      ${info.cleared && r > 0 ? `<div class="hop-rating" aria-label="rating">${ratingStars}</div>` : ''}
      <div class="hop-stats-grid">${stats.join('')}</div>
      <div class="hop-sheet-actions hop-stack">
        <button class="hop-primary-btn" data-action="restart">${esc(this.text('btn.retry'))}</button>
        <button class="hop-ghost-btn" data-action="menu">${esc(this.text('btn.menu'))}</button>
      </div>`;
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

export { CUBE_FACES };
export type { CubeMove };