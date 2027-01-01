// hop-platform UI 层：主菜单（三模式卡 + 12 关选择） / HUD / 触控方向与跳跃键 / 倒计时 / 面板（暂停/设置/玩法/结算） / 飘字 / 读屏播报。
// 只负责 DOM 与事件委托；玩法动作通过 actions.onAction 交回 main。

import type { HopState } from '@games3d/kernel-hop-platform';
import { translate } from './i18n.js';
import type { BestRecord, GameOptions, Lang, QualitySetting } from './options.js';

export type AppPhase = 'boot' | 'menu' | 'countdown' | 'playing' | 'paused' | 'result';
export type SheetKind = 'pause' | 'settings' | 'howto' | 'result' | null;

export interface LevelCardInfo {
  index: number;
  name: string;
  world: number;
  parMs: number;
  stars: number;
  best: { score: number; stars: number; rating: number; timeMs: number };
}

export interface MenuInfo {
  levels: LevelCardInfo[];
  bests: BestRecord;
  dateKey: string;
  dailyBest: number;
  lastLevel: number;
}

export interface ResultInfo {
  mode: 'level' | 'endless' | 'daily';
  cleared: boolean;
  reason: string;
  score: number;
  rating: number;
  stars: number;
  totalStars: number;
  timeMs: number;
  parMs: number;
  maxHeightM: number;
  levelIndex: number;
  levelName: string;
  isNewBest: boolean;
  canNext: boolean;
  dateKey: string;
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

export class AppUI {
  readonly rootEl: HTMLElement;
  private readonly actions: UIActions;
  private readonly textHook: TextHook;
  private readonly titleHook: () => string | null;
  private lang: Lang = 'zh';
  private phase: AppPhase = 'boot';
  private readonly hudEl: HTMLElement;
  private readonly controlsEl: HTMLElement;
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

  constructor(root: HTMLElement, actions: UIActions, textHook?: TextHook, titleHook?: () => string | null) {
    this.rootEl = root;
    this.actions = actions;
    this.textHook = textHook ?? ((_k, raw) => raw);
    this.titleHook = titleHook ?? (() => null);
    root.innerHTML = `
      <div class="hop-stage-ui">
        <div id="hud" class="hop-hud" hidden>
          <div class="hop-hud-row">
            <button class="hop-icon-btn" data-action="pause" aria-label="pause" id="hud-pause">II</button>
            <div class="hop-hud-pill hop-hud-level" id="hud-level"></div>
            <div class="hop-hud-pill hop-hud-height"><span class="hop-lbl" id="hud-height-l"></span><b id="hud-height-v">0m</b></div>
            <div class="hop-hud-pill hop-hud-stars">★ <b id="hud-stars-v">0/0</b></div>
            <div class="hop-hud-pill hop-hud-score"><span class="hop-lbl" id="hud-score-l"></span><b id="hud-score-v">0</b></div>
            <div class="hop-hud-pill hop-hud-time" id="hud-time-pill"><span class="hop-lbl" id="hud-time-l"></span><b id="hud-time-v">0:00</b></div>
            <div class="hop-hud-pill hop-hud-lives" id="hud-lives-pill"><span class="hop-lbl" id="hud-lives-l"></span><b id="hud-lives-v"></b></div>
          </div>
          <div class="hop-hud-flags" id="hud-flags"></div>
          <div class="hop-pills" id="popups"></div>
        </div>

        <div id="controls" class="hop-controls" hidden>
          <div class="hop-dpad">
            <button class="hop-pad-btn hop-left" data-touch="left" aria-label="left">◀</button>
            <button class="hop-pad-btn hop-right" data-touch="right" aria-label="right">▶</button>
          </div>
          <button class="hop-jump-btn" data-touch="jump" aria-label="jump"><span>跳</span></button>
        </div>

        <div id="menu" class="hop-menu" hidden>
          <div class="hop-menu-hero">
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
    this.controlsEl = root.querySelector('#controls') as HTMLElement;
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

  private text(key: string, params?: Record<string, string | number>): string {
    const raw = translate(this.lang, key, params);
    return this.textHook(key, raw, this.lang);
  }

  applyTexts(lang: Lang): void {
    this.lang = lang;
    const q = (id: string): HTMLElement => this.rootEl.querySelector(id) as HTMLElement;
    q('#hud-height-l').textContent = this.text('hud.height');
    q('#hud-score-l').textContent = this.text('hud.score');
    q('#hud-time-l').textContent = this.text('hud.time');
    q('#hud-lives-l').textContent = this.text('hud.lives');
    q('#menu-kicker').textContent = this.titleHook() ?? '3D GAME GENERATOR · 旗舰 05';
    q('#menu-title').textContent = this.text('menu.title');
    q('#menu-tagline').textContent = this.text('menu.tagline');
    q('#menu-howto').textContent = this.text('menu.howto');
    q('#menu-settings').textContent = this.text('menu.settings');
    q('#hud-pause').setAttribute('aria-label', this.text('sheet.pause'));
    const jump = this.rootEl.querySelector('.hop-jump-btn span') as HTMLElement | null;
    if (jump) jump.textContent = this.lang === 'en' ? 'JUMP' : '跳';
    if (this.menuInfo) this.renderMenu(this.menuInfo);
    if (this.sheetKindValue === 'settings' && this.settingsInfo) this.renderSettings(this.settingsInfo);
    if (this.sheetKindValue === 'howto') this.fillHowto();
    if (this.sheetKindValue === 'pause') this.fillPause();
    if (this.sheetKindValue === 'result' && this.resultInfo) this.renderResult(this.resultInfo);
  }

  setPhase(p: AppPhase): void {
    this.phase = p;
    this.menuEl.hidden = p !== 'menu';
    this.hudEl.hidden = !(p === 'playing' || p === 'paused' || p === 'countdown');
    this.controlsEl.hidden = !(p === 'playing');
    if (p !== 'countdown') this.showCountdown(null);
  }

  setMenuVisible(on: boolean): void {
    this.menuEl.hidden = !on;
  }

  // ------------------------------------------------------------------ 主菜单
  renderMenu(info: MenuInfo): void {
    this.menuInfo = info;
    const worldName = (w: number): string => this.text(`menu.world.${w === 0 ? 'garden' : w === 1 ? 'cloud' : 'night'}`);
    const modes = `
      <div class="hop-modes">
        <button class="hop-mode-card hop-mode-level" data-action="start" data-mode="level" data-level="${info.lastLevel}">
          <span class="hop-mode-ico">🏁</span>
          <span class="hop-mode-tx"><b>${esc(this.text('mode.level'))}</b><small>${esc(this.text('mode.levelDesc'))}</small></span>
          <span class="hop-mode-go">${esc(this.text('menu.best', { score: info.bests.level.score }))}</span>
        </button>
        <button class="hop-mode-card hop-mode-endless" data-action="start" data-mode="endless">
          <span class="hop-mode-ico">🗼</span>
          <span class="hop-mode-tx"><b>${esc(this.text('mode.endless'))}</b><small>${esc(this.text('mode.endlessDesc'))}</small></span>
          <span class="hop-mode-go">${esc(this.text('menu.best', { score: info.bests.endless.score }))}</span>
        </button>
        <button class="hop-mode-card hop-mode-daily" data-action="start" data-mode="daily">
          <span class="hop-mode-ico">☀️</span>
          <span class="hop-mode-tx"><b>${esc(this.text('mode.daily'))}</b><small>${esc(this.text('mode.dailyDesc'))}</small></span>
          <span class="hop-mode-go">${esc(this.text('menu.best', { score: info.dailyBest }))}</span>
        </button>
      </div>`;
    const groups = [0, 1, 2].map((w) => {
      const cards = info.levels
        .filter((l) => l.world === w)
        .map((l) => {
          const stars = '★'.repeat(Math.min(3, l.best.rating)) + '☆'.repeat(Math.max(0, 3 - Math.min(3, l.best.rating)));
          const best = l.best.score > 0 ? `${l.best.score}` : '—';
          return `<button class="hop-lvl hop-lvl-w${w}" data-action="start" data-mode="level" data-level="${l.index}" aria-label="${esc(l.name)}">
            <span class="hop-lvl-n">${l.index + 1}</span>
            <span class="hop-lvl-name">${esc(l.name)}</span>
            <span class="hop-lvl-meta"><i>${stars}</i><em>${best}</em></span>
          </button>`;
        })
        .join('');
      return `<div class="hop-world-group hop-world-w${w}">
        <div class="hop-world-head"><span class="hop-world-dot"></span><b>${esc(worldName(w))}</b><small>${w === 0 ? 'GARDEN' : w === 1 ? 'CLOUDSEA' : 'STARRY NIGHT'}</small></div>
        <div class="hop-lvl-grid">${cards}</div>
      </div>`;
    }).join('');
    (this.rootEl.querySelector('#menu-body') as HTMLElement).innerHTML = `${modes}<div class="hop-levels">${groups}</div>`;
  }

  // ------------------------------------------------------------------ HUD
  updateHud(state: HopState, label: string): void {
    const q = (id: string): HTMLElement => this.rootEl.querySelector(id) as HTMLElement;
    q('#hud-level').textContent = label;
    const heightM = Math.max(0, state.maxHeightM);
    q('#hud-height-v').textContent = `${heightM.toFixed(0)}m`;
    q('#hud-stars-v').textContent = `${state.collectedStars}/${state.totalStars}`;
    q('#hud-score-v').textContent = String(state.score);
    const hasTime = state.timeLimitMs > 0;
    q('#hud-time-pill').hidden = !hasTime;
    if (hasTime) {
      const sec = Math.max(0, Math.ceil(state.timeLeftMs / 1000));
      q('#hud-time-v').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
      q('#hud-time-pill').classList.toggle('is-low', state.timeLeftMs <= 10_000);
    }
    q('#hud-lives-pill').hidden = state.mode === 'level';
    if (state.mode !== 'level') q('#hud-lives-v').textContent = '♥'.repeat(Math.max(0, state.lives)) + '♡'.repeat(Math.max(0, state.maxLives - state.lives));
    const flags: string[] = [];
    flags.push(`<span class="hop-flag ${state.movingEnabled ? 'is-on' : ''}">${esc(this.text('hud.grind'))} ${esc(state.movingEnabled ? this.text('hud.on') : this.text('hud.off'))}</span>`);
    flags.push(`<span class="hop-flag ${state.allowDoubleJump ? 'is-on' : ''}">${esc(this.text('hud.dash'))} ${esc(state.allowDoubleJump ? this.text('hud.on') : this.text('hud.off'))}</span>`);
    const flagsEl = q('#hud-flags');
    const html = flags.join('');
    if (flagsEl.dataset.html !== html) {
      flagsEl.dataset.html = html;
      flagsEl.innerHTML = html;
    }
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
    // 重触发弹入动画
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
    const rows = ['howto.move', 'howto.jump', 'howto.double', 'howto.spring', 'howto.star', 'howto.goal', 'howto.daily'];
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

  /** 同步设置快照：仅当设置面板正处于打开状态时原地重绘；绝不主动弹出面板（0.11.0 同源修复） */
  renderSettings(info: SettingsInfo): void {
    this.settingsInfo = info;
    if (this.sheetKindValue !== 'settings' || this.sheetEl.hidden) return;
    this.paintSettings();
  }

  /** 打开设置面板并绘制内容（由 showSheet('settings') 入口调用） */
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
    const ratingStars = '★'.repeat(Math.max(0, Math.min(3, info.rating))) + '☆'.repeat(Math.max(0, 3 - Math.min(3, info.rating)));
    const title = info.cleared
      ? this.text('result.clear')
      : info.reason === 'timeout'
        ? this.text('result.timeout')
        : info.reason === 'lives'
          ? this.text('result.lives')
          : info.reason === 'fall'
            ? this.text('result.fall')
            : this.text('result.fail');
    const timeStr = `${(info.timeMs / 1000).toFixed(2)}s`;
    const stat = (label: string, value: string): string => `<div class="hop-stat"><small>${esc(label)}</small><b>${esc(value)}</b></div>`;
    const actions: string[] = [];
    if (info.canNext) actions.push(`<button class="hop-primary-btn" data-action="next">${esc(this.text('result.next'))}</button>`);
    actions.push(`<button class="${info.canNext ? 'hop-secondary-btn' : 'hop-primary-btn'}" data-action="restart">${esc(this.text('btn.retry'))}</button>`);
    actions.push(`<button class="hop-ghost-btn" data-action="menu">${esc(this.text('btn.menu'))}</button>`);
    this.sheetBodyEl.innerHTML = `
      <div class="hop-result-head hop-result-${info.cleared ? 'clear' : 'fail'}">
        <div class="hop-result-badge">${info.cleared ? '🏆' : '✨'}</div>
        <div><h3>${esc(title)}</h3><p>${esc(info.levelName)}${info.isNewBest ? ` · <b class="hop-newbest">${esc(this.text('result.newBest'))}</b>` : ''}</p></div>
      </div>
      ${info.mode === 'level' ? `<div class="hop-rating" aria-label="rating">${ratingStars}</div>` : ''}
      <div class="hop-stats-grid">
        ${stat(this.text('result.score'), String(info.score))}
        ${stat(this.text('result.stars'), `${info.stars}/${info.totalStars}`)}
        ${stat(this.text('result.time'), timeStr)}
        ${stat(this.text('result.height'), `${Math.round(info.maxHeightM)}m`)}
      </div>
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