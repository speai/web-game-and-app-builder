// match3-3d UI 层：主菜单（三模式卡 + 3 章 24 关选择） / HUD（得分 / 步数或计时 / 目标进度 / 连锁） / 底部工具栏 / 倒计时 / 面板（暂停/设置/玩法/结算） / 飘字 / 读屏播报。
// 只负责 DOM 与事件委托；玩法动作通过 actions.onAction 交回 main。

import type { Match3State } from '@games3d/kernel-match3-3d';
import { translate } from './i18n.js';
import type { BestRecord, GameOptions, Lang, QualitySetting } from './options.js';

export type AppPhase = 'boot' | 'menu' | 'countdown' | 'playing' | 'paused' | 'result';
export type SheetKind = 'pause' | 'settings' | 'howto' | 'result' | null;

export interface LevelCardInfo {
  index: number;
  name: string;
  chapter: number;
  target: number;
  moves: number;
  best: { score: number; stars: number; rating: number };
}

export interface MenuInfo {
  levels: LevelCardInfo[];
  bests: BestRecord;
  timedSeconds: number;
  endlessMoves: number;
  startLevel: number;
  starsTotal: number;
  starsMax: number;
}

export interface ResultInfo {
  mode: 'level' | 'timed' | 'endless';
  cleared: boolean;
  reason: string;
  score: number;
  target: number;
  rating: number;
  movesLeft: number;
  stage: number;
  maxChain: number;
  timeMs: number;
  levelIndex: number;
  levelName: string;
  isNewBest: boolean;
  canNext: boolean;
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

  constructor(root: HTMLElement, actions: UIActions, textHook?: TextHook, titleHook?: () => string | null) {
    this.rootEl = root;
    this.actions = actions;
    this.textHook = textHook ?? ((_k, raw) => raw);
    this.titleHook = titleHook ?? (() => null);
    root.innerHTML = `
      <div class="hop-stage-ui m3-ui">
        <div id="hud" class="hop-hud m3-hud" hidden>
          <div class="hop-hud-row">
            <button class="hop-icon-btn" data-action="pause" aria-label="pause" id="hud-pause">II</button>
            <div class="hop-hud-pill hop-hud-level m3-hud-title" id="hud-level"></div>
            <div class="hop-hud-pill m3-hud-score"><span class="hop-lbl" id="hud-score-l"></span><b id="hud-score-v">0</b></div>
            <div class="hop-hud-pill hop-hud-time" id="hud-time-pill"><span class="hop-lbl" id="hud-time-l"></span><b id="hud-time-v">0:00</b></div>
            <div class="hop-hud-pill m3-hud-moves" id="hud-moves-pill"><span class="hop-lbl" id="hud-moves-l"></span><b id="hud-moves-v">0</b></div>
            <div class="hop-hud-pill m3-hud-stage" id="hud-stage-pill"><span class="hop-lbl" id="hud-stage-l"></span><b id="hud-stage-v">1</b></div>
          </div>
          <div class="m3-goal" id="hud-goal">
            <div class="m3-goal-head"><span id="hud-goal-l"></span><b id="hud-goal-v">0 / 0</b></div>
            <div class="m3-goal-bar"><i id="hud-goal-fill"></i></div>
          </div>
          <div class="m3-combo" id="hud-combo" hidden></div>
          <div class="hop-pills m3-pops" id="popups"></div>
        </div>

        <div id="controls" class="m3-dock" hidden>
          <button class="m3-dock-btn m3-dock-hint" data-action="hint" id="dock-hint"><i>💡</i><span></span></button>
          <button class="m3-dock-btn" data-action="restart" id="dock-restart"><i>↻</i><span></span></button>
          <button class="m3-dock-btn" data-action="toggle-fullscreen" id="dock-full"><i>⛶</i><span></span></button>
        </div>

        <div id="menu" class="hop-menu m3-menu" hidden>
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
    q('#hud-stage-l').textContent = this.text('hud.stage');
    q('#hud-goal-l').textContent = this.text('hud.target');
    q('#menu-kicker').textContent = this.titleHook() ?? '3D GAME GENERATOR · 旗舰 06';
    q('#menu-title').textContent = this.text('menu.title');
    q('#menu-tagline').textContent = this.text('menu.tagline');
    q('#menu-howto').textContent = this.text('menu.howto');
    q('#menu-settings').textContent = this.text('menu.settings');
    q('#hud-pause').setAttribute('aria-label', this.text('sheet.pause'));
    (q('#dock-hint').querySelector('span') as HTMLElement).textContent = this.text('hud.hint');
    (q('#dock-restart').querySelector('span') as HTMLElement).textContent = this.text('btn.restart');
    (q('#dock-full').querySelector('span') as HTMLElement).textContent = this.text('hud.fullscreen');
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
    this.dockEl.hidden = !(p === 'playing');
    if (p !== 'countdown') this.showCountdown(null);
  }

  // ------------------------------------------------------------------ 主菜单
  renderMenu(info: MenuInfo): void {
    this.menuInfo = info;
    const chapterName = (ch: number): string => this.text(`menu.chapter.${ch === 0 ? 'candy' : ch === 1 ? 'ice' : 'night'}`);
    const chapterEn = ['CANDY COURTYARD', 'FROST WORKSHOP', 'STARLIT DESSERT BAR'];
    const modes = `
      <div class="hop-modes m3-modes">
        <button class="hop-mode-card hop-mode-level m3-mode-level" data-action="start" data-mode="level" data-level="${info.startLevel}">
          <span class="hop-mode-ico">🍬</span>
          <span class="hop-mode-tx"><b>${esc(this.text('mode.level'))}</b><small>${esc(this.text('mode.levelDesc'))}</small></span>
          <span class="hop-mode-go">${esc(this.text('menu.best', { score: info.bests.levels.reduce((m, l) => Math.max(m, l.score), 0) }))}</span>
        </button>
        <button class="hop-mode-card hop-mode-endless m3-mode-timed" data-action="start" data-mode="timed">
          <span class="hop-mode-ico">⏱️</span>
          <span class="hop-mode-tx"><b>${esc(this.text('mode.timed'))}</b><small>${esc(this.text('mode.timedDesc', { sec: info.timedSeconds }))}</small></span>
          <span class="hop-mode-go">${esc(this.text('menu.best', { score: info.bests.timed.score }))}</span>
        </button>
        <button class="hop-mode-card hop-mode-daily m3-mode-endless" data-action="start" data-mode="endless">
          <span class="hop-mode-ico">💎</span>
          <span class="hop-mode-tx"><b>${esc(this.text('mode.endless'))}</b><small>${esc(this.text('mode.endlessDesc', { moves: info.endlessMoves }))}</small></span>
          <span class="hop-mode-go">${esc(this.text('menu.best', { score: info.bests.endless.score }))}</span>
        </button>
      </div>`;
    const groups = [0, 1, 2]
      .map((ch) => {
        const cards = info.levels
          .filter((l) => l.chapter === ch)
          .map((l) => {
            const full = Math.max(0, Math.min(3, l.best.stars || 0));
            const stars = `<i class="m3-lvl-stars">${'★'.repeat(full)}${'·'.repeat(3 - full)}</i>`;
            const best = l.best.score > 0 ? `<em class="m3-lvl-best">${l.best.score}</em>` : '<em class="m3-lvl-best is-empty">—</em>';
            const next = l.index === info.startLevel ? ' is-next' : '';
            return `<button class="m3-lvl m3-lvl-w${ch}${next}" data-action="start" data-mode="level" data-level="${l.index}" aria-label="${esc(this.text('menu.levelN', { n: l.index + 1 }))} ${esc(this.text('menu.chapter.candy'))}">
            <b class="m3-lvl-n">${l.index + 1}</b>
            ${stars}
            ${best}
          </button>`;
          })
          .join('');
        return `<div class="hop-world-group m3-world-w${ch}">
        <div class="hop-world-head"><span class="hop-world-dot"></span><b>${esc(chapterName(ch))}</b><small>${chapterEn[ch]}</small></div>
        <div class="m3-lvl-grid">${cards}</div>
      </div>`;
      })
      .join('');
    (this.rootEl.querySelector('#menu-body') as HTMLElement).innerHTML = `${modes}<div class="hop-levels m3-levels">${groups}</div>`;

  }

  // ------------------------------------------------------------------ HUD
  updateHud(state: Match3State, label: string): void {
    const q = (id: string): HTMLElement => this.rootEl.querySelector(id) as HTMLElement;
    q('#hud-level').textContent = label;
    q('#hud-score-v').textContent = String(state.score);
    const timed = state.mode === 'timed';
    const endless = state.mode === 'endless';
    q('#hud-time-pill').hidden = !timed;
    if (timed) {
      const sec = Math.max(0, Math.ceil(state.timeLeftMs / 1000));
      q('#hud-time-v').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
      q('#hud-time-pill').classList.toggle('is-low', state.timeLeftMs <= 10_000);
    }
    q('#hud-moves-pill').hidden = timed;
    if (!timed) {
      q('#hud-moves-v').textContent = String(Math.max(0, state.movesLeft));
      q('#hud-moves-pill').classList.toggle('is-low', state.movesLeft <= 3);
    }
    q('#hud-stage-pill').hidden = !endless;
    if (endless) q('#hud-stage-v').textContent = String(state.stage);
    const goal = endless ? state.endlessTarget : state.target;
    q('#hud-goal-v').textContent = `${Math.min(state.score, goal)} / ${goal}`;
    const pct = goal > 0 ? Math.max(0, Math.min(100, (state.score / goal) * 100)) : 0;
    q('#hud-goal-fill').style.width = `${pct.toFixed(1)}%`;
    q('#hud-goal').classList.toggle('is-done', state.score >= goal);
    const combo = q('#hud-combo');
    if (state.combo >= 2) {
      combo.hidden = false;
      combo.textContent = this.text('pop.combo', { n: state.combo });
      combo.dataset.n = String(state.combo);
    } else {
      combo.hidden = true;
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
    const rows = ['howto.swap', 'howto.match', 'howto.special', 'howto.rainbow', 'howto.level', 'howto.timed', 'howto.endless', 'howto.hint'];
    this.sheetBodyEl.innerHTML = `<ul class="hop-howto">${rows.map((k) => `<li>${esc(this.text(k, { sec: this.settingsInfo?.options.timedSeconds ?? 90 }))}</li>`).join('')}</ul>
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

  /** 同步设置快照：仅当设置面板正处于打开状态时原地重绘；绝不主动弹出面板（修 0.11.0 同步画质误弹设置面板） */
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
    const title = info.mode === 'level'
      ? info.cleared
        ? this.text('result.clear')
        : info.reason === 'moves'
          ? this.text('result.moves')
          : this.text('result.fail')
      : info.mode === 'timed'
        ? this.text('result.timeout')
        : this.text('result.moves');
    const stat = (label: string, value: string): string => `<div class="hop-stat"><small>${esc(label)}</small><b>${esc(value)}</b></div>`;
    const stats: string[] = [stat(this.text('result.score'), String(info.score))];
    if (info.mode === 'level') {
      stats.push(stat(this.text('result.target'), String(info.target)));
      stats.push(stat(this.text('result.movesLeft'), String(Math.max(0, info.movesLeft))));
      stats.push(stat(this.text('result.chain'), `×${Math.max(1, info.maxChain)}`));
    } else if (info.mode === 'timed') {
      stats.push(stat(this.text('result.chain'), `×${Math.max(1, info.maxChain)}`));
      stats.push(stat(this.text('result.time'), `${(info.timeMs / 1000).toFixed(1)}s`));
    } else {
      stats.push(stat(this.text('result.stage'), String(Math.max(1, info.stage))));
      stats.push(stat(this.text('result.chain'), `×${Math.max(1, info.maxChain)}`));
    }
    const actions: string[] = [];
    if (info.canNext) actions.push(`<button class="hop-primary-btn" data-action="next">${esc(this.text('result.next'))}</button>`);
    actions.push(`<button class="${info.canNext ? 'hop-secondary-btn' : 'hop-primary-btn'}" data-action="restart">${esc(this.text('btn.retry'))}</button>`);
    actions.push(`<button class="hop-ghost-btn" data-action="menu">${esc(this.text('btn.menu'))}</button>`);
    const badge = info.cleared || info.mode !== 'level' ? (info.rating >= 3 || info.mode === 'timed' ? '🏆' : '✨') : '✨';
    this.sheetBodyEl.innerHTML = `
      <div class="hop-result-head ${info.cleared || info.mode !== 'level' ? 'hop-result-clear' : 'hop-result-fail'}">
        <div class="hop-result-badge">${badge}</div>
        <div><h3>${esc(title)}</h3><p>${esc(info.levelName)}${info.isNewBest ? ` · <b class="hop-newbest">${esc(this.text('result.newBest'))}</b>` : ''}</p></div>
      </div>
      ${info.mode === 'level' || (info.mode === 'timed' && info.rating > 0) ? `<div class="hop-rating" aria-label="rating">${ratingStars}</div>` : ''}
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