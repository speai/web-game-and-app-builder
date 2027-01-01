// 保龄球道（bowling）UI 层：DOM 投影飘字 + HUD + 旋转三键 + 主菜单（三模式 / 三球馆）+ 倒计时 + 暂停 / 设置 / 玩法 / 结算面板。
// 全部界面由本文件构建，事件用 data-action 委托；无网络请求、无外部字体 / 图标资源。

import type { BowlingMode, BowlingState } from '@games3d/kernel-bowling';
import { comboMultiplier, nextStarGap } from '@games3d/kernel-bowling';
import { formatDate, formatScore, translate } from './i18n.js';
import { THEME_IDS, bestFor, type BestRecord, type GameOptions, type Lang, type QualitySetting, type ThemeId } from './options.js';

export type SheetKind = 'pause' | 'settings' | 'howto' | 'result' | null;
export type SpinChoice = -1 | 0 | 1;

export interface UIActions {
  start(mode: BowlingMode): void;
  pause(): void;
  resume(): void;
  restart(): void;
  quit(): void;
  openSettings(): void;
  openHowto(): void;
  closeSheet(): void;
  setQuality(q: QualitySetting): void;
  setLang(l: Lang): void;
  toggleHaptics(): void;
  toggleMute(): void;
  fullscreen(): void;
  setMusic(v: number): void;
  setSfx(v: number): void;
  setSpin(spin: SpinChoice): void;
  setTheme(theme: ThemeId): void;
}

export interface SettingsView {
  options: GameOptions;
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  fullscreen: boolean;
}

export interface ResultInfo {
  mode: BowlingMode;
  reason: 'time' | 'done' | 'quit';
  score: number;
  stars: number;
  isNewBest: boolean;
  best: number;
  strikes: number;
  spares: number;
  bestCombo: number;
  balls: number;
  pins: number;
  accuracy: number;
  nextStar: number | null;
}

export interface PopupOptions {
  text: string;
  x: number;
  y: number;
  variant?: 'normal' | 'gold' | 'bomb' | 'buff' | 'miss';
  reduced?: boolean;
}

const ICONS: Record<string, string> = {
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.2v5.2l3.4 2"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/><path d="M9 14.5h2M13.2 14.5h2"/></svg>',
  strike: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8c1.6 0 2.6 1.1 2.6 2.6 0 1.2-.6 2-1.3 2.9 1.3 1.2 2.3 3.3 2.7 5.9.5 3.2-.1 5.6-1 6.9H9c-.9-1.3-1.5-3.7-1-6.9.4-2.6 1.4-4.7 2.7-5.9-.7-.9-1.3-1.7-1.3-2.9C9.4 3.9 10.4 2.8 12 2.8Z"/><path d="M8.9 7.6h6.2M9 10h6" opacity=".55"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.6v12.8L19 12 8.5 5.6Z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.4"/><rect x="13.5" y="5" width="4" height="14" rx="1.4"/></svg>',
};

function starsText(stars: number): string {
  const n = Math.max(0, Math.min(3, stars));
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`bowling ui: missing #${id}`);
  return found as T;
}

export class AppUI {
  readonly rootEl: HTMLElement;
  private readonly actions: UIActions;
  private lang: Lang = 'zh';
  private phase = 'boot';
  private sheet: SheetKind = null;
  private focusBeforeSheet: HTMLElement | null = null;
  private lastBests: BestRecord | null = null;
  private lastDateKey = '';
  private lastTheme: ThemeId = 'neon';
  private lastResult: ResultInfo | null = null;
  private lastView: SettingsView | null = null;
  private lastState: BowlingState | null = null;
  private countdownValue: number | null = null;
  private countdownMode: BowlingMode = 'classic';
  private hudCache: Record<string, string> = {};
  private toastTimer: number | null = null;
  private popupSeq = 0;
  private readonly popupsEl: HTMLElement;
  private readonly textHook?: (key: string, translated: string, lang: Lang) => string;
  private readonly titleHook?: (lang: Lang) => string | null;

  constructor(root: HTMLElement, actions: UIActions, textHook?: (key: string, translated: string, lang: Lang) => string, titleHook?: (lang: Lang) => string | null) {
    this.rootEl = root;
    this.actions = actions;
    this.textHook = textHook;
    this.titleHook = titleHook;
    this.rootEl.innerHTML = this.template();
    this.popupsEl = el('popups');
    this.bind();
  }

  private template(): string {
    return `
<div id="popups" class="bl-popups" aria-hidden="true"></div>

<header id="hud" class="bl-hud" hidden>
  <div class="bl-hud__score">
    <span class="bl-hud__label" data-i18n="hud.score"></span>
    <strong id="hud-score" class="bl-hud__scorenum">0</strong>
  </div>
  <div class="bl-hud__mid">
    <div class="bl-timer" id="hud-timer">
      <div class="bl-timer__bar"><span id="hud-time-bar"></span></div>
      <b id="hud-time">60</b>
    </div>
    <div class="bl-hud__chips">
      <span id="hud-court" class="bl-chip" data-theme="0"></span>
      <span id="hud-frame" class="bl-chip" data-mode="classic"></span>
    </div>
  </div>
  <button id="pause-btn" class="bl-iconbtn" type="button" data-action="pause" data-i18n-aria="hud.pause" aria-label="暂停">${ICONS.pause}</button>
  <div id="hud-combo" class="bl-combo" hidden>
    <span class="bl-combo__label" data-i18n="hud.combo"></span>
    <b id="hud-combo-num">×2</b>
    <span id="hud-combo-pct" class="bl-combo__pct">连中 3</span>
  </div>
</header>

<div id="hud-acc" class="bl-hud__acc" hidden>
  <span data-i18n="hud.accuracy"></span> <b id="hud-acc-num">—</b>
</div>
<div id="spin-dock" class="bl-spindock" hidden role="group" aria-label="旋转">
  <button class="bl-spinbtn" type="button" data-action="spin" data-spin="-1"><i>↶</i><span data-i18n="hud.spinLeft"></span></button>
  <button class="bl-spinbtn is-on" type="button" data-action="spin" data-spin="0"><i>↑</i><span data-i18n="hud.spinStraight"></span></button>
  <button class="bl-spinbtn" type="button" data-action="spin" data-spin="1"><i>↷</i><span data-i18n="hud.spinRight"></span></button>
</div>
<div id="aim-hint" class="bl-aimhint" hidden></div>

<section id="menu" class="bl-menu" aria-label="主菜单">
  <div class="bl-menu__top">
    <div class="bl-brand">
      <div class="bl-brand__kicker">STRIKE LANE 3D · <span data-i18n="menu.tagline"></span></div>
      <h1 class="bl-brand__title" data-i18n="title"></h1>
    </div>
    <div class="bl-menu__tools">
      <button id="btn-howto" class="bl-btn bl-btn--ghost bl-btn--sm" type="button" data-action="open-howto" data-i18n="menu.howto"></button>
      <button id="btn-settings" class="bl-btn bl-btn--ghost bl-btn--sm" type="button" data-action="open-settings" data-i18n="menu.settings"></button>
    </div>
  </div>
  <div id="menu-themes" class="bl-menu__themes" role="group"></div>
  <div id="menu-cards" class="bl-menu__cards"></div>
</section>

<div id="countdown" class="bl-countdown" hidden aria-hidden="true">
  <div id="countdown-text" class="bl-countdown__text">3</div>
  <div id="countdown-sub" class="bl-countdown__sub"></div>
</div>

<div id="sheet" class="bl-sheet" hidden>
  <div id="sheet-backdrop" class="bl-sheet__backdrop" data-action="backdrop"></div>

  <div id="sheet-pause" class="bl-card bl-card--menu" role="dialog" aria-modal="true" aria-labelledby="pause-title" hidden>
    <div class="bl-card__title" id="pause-title" data-i18n="pause.title"></div>
    <div class="bl-card__stack">
      <button id="btn-resume" class="bl-btn bl-btn--primary bl-btn--lg" type="button" data-action="resume" data-i18n="pause.resume"></button>
      <button id="btn-restart" class="bl-btn bl-btn--soft" type="button" data-action="restart" data-i18n="pause.restart"></button>
      <button id="btn-pause-settings" class="bl-btn bl-btn--ghost" type="button" data-action="open-settings" data-i18n="pause.settings"></button>
      <button id="btn-quit" class="bl-btn bl-btn--ghost" type="button" data-action="quit" data-i18n="pause.quit"></button>
    </div>
  </div>

  <div id="sheet-settings" class="bl-card bl-card--wide" role="dialog" aria-modal="true" aria-labelledby="settings-title" hidden>
    <div class="bl-card__title" id="settings-title" data-i18n="settings.title"></div>
    <div class="bl-field">
      <span class="bl-field__label" data-i18n="settings.quality"></span>
      <div class="bl-seg" role="group" aria-labelledby="settings-title">
        <button class="bl-seg__btn" type="button" data-action="quality" data-quality="auto" data-i18n="settings.qualityAuto"></button>
        <button class="bl-seg__btn" type="button" data-action="quality" data-quality="ultra" data-i18n="settings.qualityUltra"></button>
        <button class="bl-seg__btn" type="button" data-action="quality" data-quality="high" data-i18n="settings.qualityHigh"></button>
        <button class="bl-seg__btn" type="button" data-action="quality" data-quality="smooth" data-i18n="settings.qualitySmooth"></button>
      </div>
    </div>
    <div class="bl-field">
      <span class="bl-field__label" data-i18n="settings.lang"></span>
      <div class="bl-seg" role="group">
        <button class="bl-seg__btn" type="button" data-action="lang" data-lang="zh" data-i18n="settings.langZh"></button>
        <button class="bl-seg__btn" type="button" data-action="lang" data-lang="en" data-i18n="settings.langEn"></button>
      </div>
    </div>
    <div class="bl-field bl-field--row">
      <span class="bl-field__label" data-i18n="settings.haptics"></span>
      <button id="toggle-haptics" class="bl-switch" type="button" role="switch" aria-checked="true" data-action="haptics"><i></i><em id="haptics-state"></em></button>
    </div>
    <div class="bl-field bl-field--row">
      <span class="bl-field__label" data-i18n="settings.mute"></span>
      <button id="btn-mute" class="bl-switch" type="button" role="switch" aria-checked="false" data-action="mute"><i></i><em id="mute-state"></em></button>
    </div>
    <label class="bl-field bl-field--slider">
      <span class="bl-field__line"><span data-i18n="settings.music"></span><b id="music-val">70%</b></span>
      <input id="music-range" type="range" min="0" max="100" step="5" value="70" data-action="music" />
    </label>
    <label class="bl-field bl-field--slider">
      <span class="bl-field__line"><span data-i18n="settings.sfx"></span><b id="sfx-val">80%</b></span>
      <input id="sfx-range" type="range" min="0" max="100" step="5" value="80" data-action="sfx" />
    </label>
    <div class="bl-field bl-field--row bl-field--full">
      <span class="bl-field__label" data-i18n="settings.fullscreen"></span>
      <button id="btn-fullscreen" class="bl-btn bl-btn--soft bl-btn--sm" type="button" data-action="fullscreen"><span data-i18n="settings.fullscreen"></span> · <em id="fs-state"></em></button>
    </div>
    <button id="btn-settings-close" class="bl-btn bl-btn--primary" type="button" data-action="close" data-i18n="settings.close"></button>
  </div>

  <div id="sheet-howto" class="bl-card bl-card--wide" role="dialog" aria-modal="true" aria-labelledby="howto-title" hidden>
    <div class="bl-card__title" id="howto-title" data-i18n="howto.title"></div>
    <ul class="bl-howto">
      <li data-i18n="howto.p1"></li>
      <li data-i18n="howto.p2"></li>
      <li data-i18n="howto.p3"></li>
      <li data-i18n="howto.p4"></li>
      <li data-i18n="howto.p5"></li>
    </ul>
    <button id="btn-howto-close" class="bl-btn bl-btn--primary" type="button" data-action="close" data-i18n="howto.close"></button>
  </div>

  <div id="sheet-result" class="bl-card bl-card--result" role="dialog" aria-modal="true" aria-labelledby="result-title" hidden>
    <div class="bl-result__ribbon" id="result-title"></div>
    <div class="bl-stars bl-stars--lg" id="result-stars" data-stars="0">☆☆☆</div>
    <div class="bl-result__scorewrap">
      <span class="bl-result__scorelabel" data-i18n="result.score"></span>
      <strong id="result-score" class="bl-result__scorenum">0</strong>
      <span id="result-newbest" class="bl-newbest" data-i18n="result.newBest" hidden></span>
    </div>
    <div class="bl-result__best"><span data-i18n="result.best"></span> <b id="result-best">0</b></div>
    <div class="bl-result__hint" id="result-hint" hidden></div>
    <div class="bl-result__grid">
      <div><span data-i18n="result.strikes"></span><b id="result-strikes">0</b></div>
      <div><span data-i18n="result.spares"></span><b id="result-spares">0</b></div>
      <div><span data-i18n="result.combo"></span><b id="result-combo">0</b></div>
      <div><span data-i18n="result.balls"></span><b id="result-balls">0</b></div>
      <div><span data-i18n="result.pins"></span><b id="result-pins">0</b></div>
      <div><span data-i18n="result.accuracy"></span><b id="result-acc">0%</b></div>
    </div>
    <div class="bl-result__actions">
      <button id="btn-result-retry" class="bl-btn bl-btn--primary bl-btn--lg" type="button" data-action="restart" data-i18n="result.retry"></button>
      <button id="btn-result-menu" class="bl-btn bl-btn--soft" type="button" data-action="quit" data-i18n="result.menu"></button>
    </div>
  </div>
</div>

<div id="toast" class="bl-toast" role="status" aria-live="polite"></div>
<div id="live" class="bl-sr" aria-live="polite"></div>
`;
  }

  private bind(): void {
    this.rootEl.addEventListener('click', (ev) => {
      const target = (ev.target as HTMLElement | null)?.closest?.('[data-action]') as HTMLElement | null;
      if (!target || !this.rootEl.contains(target)) return;
      const action = target.dataset.action ?? '';
      if (target instanceof HTMLButtonElement && target.disabled) return;
      switch (action) {
        case 'start':
          this.actions.start((target.dataset.mode as BowlingMode) ?? 'classic');
          break;
        case 'pause':
          this.actions.pause();
          break;
        case 'resume':
          this.actions.resume();
          break;
        case 'restart':
          this.actions.restart();
          break;
        case 'quit':
          this.actions.quit();
          break;
        case 'open-settings':
          this.actions.openSettings();
          break;
        case 'open-howto':
          this.actions.openHowto();
          break;
        case 'close':
          this.actions.closeSheet();
          break;
        case 'backdrop':
          if (this.sheet !== 'result') this.actions.closeSheet();
          break;
        case 'quality':
          this.actions.setQuality((target.dataset.quality as QualitySetting) ?? 'auto');
          break;
        case 'lang':
          this.actions.setLang((target.dataset.lang as Lang) ?? 'zh');
          break;
        case 'haptics':
          this.actions.toggleHaptics();
          break;
        case 'mute':
          this.actions.toggleMute();
          break;
        case 'fullscreen':
          this.actions.fullscreen();
          break;
        case 'spin': {
          const v = Number(target.dataset.spin);
          this.actions.setSpin(v === -1 ? -1 : v === 1 ? 1 : 0);
          break;
        }
        case 'theme':
          this.actions.setTheme((target.dataset.theme as ThemeId) ?? 'neon');
          break;
        default:
          break;
      }
    });

    const onRange = (ev: Event): void => {
      const target = ev.target as HTMLInputElement | null;
      if (!target || target.tagName !== 'INPUT') return;
      const action = target.dataset.action;
      const v = Math.max(0, Math.min(1, Number(target.value) / 100));
      if (action === 'music') this.actions.setMusic(v);
      else if (action === 'sfx') this.actions.setSfx(v);
    };
    this.rootEl.addEventListener('input', onRange);
    this.rootEl.addEventListener('change', onRange);

    document.addEventListener('keydown', (ev) => {
      if (!this.sheet) return;
      if (ev.key === 'Escape') {
        if (this.sheet !== 'result') {
          ev.preventDefault();
          this.actions.closeSheet();
        }
        return;
      }
      if (ev.key === 'Tab') {
        const card = this.cardOf(this.sheet);
        if (!card) return;
        const nodes = [...card.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((n) => n.offsetParent !== null);
        if (nodes.length === 0) return;
        const first = nodes[0]!;
        const last = nodes[nodes.length - 1]!;
        const active = document.activeElement as HTMLElement | null;
        if (ev.shiftKey && (active === first || !card.contains(active))) {
          ev.preventDefault();
          last.focus();
        } else if (!ev.shiftKey && active === last) {
          ev.preventDefault();
          first.focus();
        }
      }
    });
  }

  private t(key: string, params?: Record<string, string | number>): string {
    const raw = translate(this.lang, key, params);
    return this.textHook ? this.textHook(key, raw, this.lang) : raw;
  }

  applyTexts(lang: Lang): void {
    this.lang = lang;
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    document.title = this.titleHook?.(lang) ?? (lang === 'en' ? 'Strike Lane 3D · 保龄球道' : '保龄球道 · Strike Lane 3D');
    for (const node of this.rootEl.querySelectorAll<HTMLElement>('[data-i18n]')) node.textContent = this.t(node.dataset.i18n ?? '');
    for (const node of this.rootEl.querySelectorAll<HTMLElement>('[data-i18n-aria]')) node.setAttribute('aria-label', this.t(node.dataset.i18nAria ?? ''));
    const hint = el('aim-hint');
    if (!hint.hidden) hint.textContent = this.t('howto.p1');
    if (this.lastBests) this.renderMenu(this.lastBests, this.lastDateKey, this.lastTheme);
    if (this.lastView) this.renderSettings(this.lastView);
    if (this.lastResult) this.renderResult(this.lastResult);
    if (this.lastState) {
      this.hudCache = {};
      this.updateHud(this.lastState, this.lastTheme, 0);
    }
    if (this.countdownValue !== null) this.showCountdown(this.countdownValue, this.countdownMode);
  }

  get sheetKind(): SheetKind {
    return this.sheet;
  }

  setPhase(phase: string): void {
    this.phase = phase;
    const menu = el('menu');
    const hud = el('hud');
    menu.hidden = phase !== 'menu';
    hud.hidden = !(phase === 'countdown' || phase === 'playing' || phase === 'paused');
    el('spin-dock').hidden = !(phase === 'playing' || phase === 'paused');
    if (phase !== 'playing') el('hud-acc').hidden = true;
    if (phase !== 'playing' && phase !== 'paused') this.setAimHint(false);
    this.rootEl.dataset.phase = phase;
    if (phase === 'menu') this.lastState = null;
  }

  private cardOf(kind: Exclude<SheetKind, null>): HTMLElement {
    return el(`sheet-${kind}`);
  }

  showSheet(kind: SheetKind): void {
    const sheetRoot = el('sheet');
    const prev = this.sheet;
    if (prev === kind) return;
    if (prev === null && kind !== null) {
      this.focusBeforeSheet = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    for (const k of ['pause', 'settings', 'howto', 'result'] as const) this.cardOf(k).hidden = k !== kind;
    this.sheet = kind;
    sheetRoot.hidden = kind === null;
    if (kind === null) {
      if (this.focusBeforeSheet && document.contains(this.focusBeforeSheet)) this.focusBeforeSheet.focus({ preventScroll: true });
      this.focusBeforeSheet = null;
      return;
    }
    const card = this.cardOf(kind);
    card.querySelector<HTMLElement>('.bl-btn--primary, button')?.focus({ preventScroll: true });
  }

  showCountdown(n: number | null, mode?: BowlingMode): void {
    const box = el('countdown');
    if (n === null) {
      box.hidden = true;
      this.countdownValue = null;
      return;
    }
    if (mode) this.countdownMode = mode;
    box.hidden = false;
    this.countdownValue = n;
    const text = el('countdown-text');
    const sub = el('countdown-sub');
    text.textContent = n > 0 ? String(n) : this.t('countdown.go');
    text.dataset.kind = n > 0 ? 'num' : 'go';
    sub.textContent = n > 0 ? this.t(`mode.${this.countdownMode}`) : '';
    text.classList.remove('is-pop');
    void text.offsetWidth;
    text.classList.add('is-pop');
  }

  setAimHint(on: boolean): void {
    const hint = el('aim-hint');
    if (hint.hidden === !on) return;
    hint.hidden = !on;
    if (on) hint.textContent = this.t('howto.p1');
  }

  renderMenu(bests: BestRecord, dateKey: string, theme: ThemeId): void {
    this.lastBests = bests;
    this.lastDateKey = dateKey;
    this.lastTheme = theme;
    const themes = el('menu-themes');
    themes.innerHTML = THEME_IDS.map((t) => `<button type="button" class="bl-theme-chip${t === theme ? ' is-on' : ''}" data-action="theme" data-theme="${t}" aria-pressed="${t === theme ? 'true' : 'false'}"><span data-i18n="theme.${t}"></span></button>`).join('');
    for (const node of themes.querySelectorAll<HTMLElement>('[data-i18n]')) node.textContent = this.t(node.dataset.i18n ?? '');

    const cards = el('menu-cards');
    const modes: Array<{ mode: BowlingMode; id: string; icon: string; accent: string }> = [
      { mode: 'classic', id: 'btn-classic', icon: 'strike', accent: 'amber' },
      { mode: 'timed', id: 'btn-timed', icon: 'clock', accent: 'coral' },
      { mode: 'daily', id: 'btn-daily', icon: 'calendar', accent: 'mint' },
    ];
    cards.innerHTML = modes
      .map(({ mode, id, icon, accent }) => {
        const best = bestFor(bests, mode, dateKey);
        const dateHtml = mode === 'daily' ? `<span class="bl-mode__date">${formatDate(this.lang, dateKey)}</span>` : '';
        return `
<button type="button" id="${id}" class="bl-mode bl-mode--${accent}" data-action="start" data-mode="${mode}">
  <span class="bl-mode__icon">${ICONS[icon]}</span>
  <span class="bl-mode__body">
    <span class="bl-mode__name" data-i18n="menu.${mode}"></span>
    <span class="bl-mode__desc" data-i18n="menu.${mode}Desc"></span>
    <span class="bl-mode__meta">
      <span class="bl-stars" data-stars="${best.stars}" aria-hidden="true">${starsText(best.stars)}</span>
      <span class="bl-mode__best"><span data-i18n="menu.best"></span> <b>${formatScore(best.score)}</b></span>
      ${dateHtml}
    </span>
  </span>
  <span class="bl-mode__go" aria-hidden="true">${ICONS.play}</span>
</button>`;
      })
      .join('');
    for (const node of cards.querySelectorAll<HTMLElement>('[data-i18n]')) node.textContent = this.t(node.dataset.i18n ?? '');
  }

  private setCached(field: string, value: string, apply: () => void): void {
    if (this.hudCache[field] === value) return;
    this.hudCache[field] = value;
    apply();
  }

  setSpinDock(spin: SpinChoice): void {
    for (const btn of this.rootEl.querySelectorAll<HTMLButtonElement>('[data-action="spin"]')) {
      const v = Number(btn.dataset.spin);
      const on = (v === 0 && spin === 0) || (v === 1 && spin > 0) || (v === -1 && spin < 0);
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  updateHud(state: BowlingState, theme: ThemeId, spin: number): void {
    this.lastState = state;
    this.lastTheme = theme;
    this.setSpinDock(spin > 0 ? 1 : spin < 0 ? -1 : 0);
    const scoreStr = formatScore(state.score);
    this.setCached('score', scoreStr, () => {
      const n = el('hud-score');
      n.textContent = scoreStr;
      n.classList.remove('is-bump');
      void n.offsetWidth;
      if (state.score > 0) n.classList.add('is-bump');
    });

    const timed = state.mode === 'timed';
    const timeStr = timed ? String(Math.ceil(Math.max(0, state.timeLeftMs) / 1000)) : `${Math.min(10, state.frame + 1)}/10`;
    const ratio = timed ? (state.timeLimitMs > 0 ? Math.max(0, Math.min(1, state.timeLeftMs / state.timeLimitMs)) : 0) : Math.max(0, Math.min(1, (Math.min(10, state.frame + 1)) / 10));
    const low = timed && state.timeLeftMs <= 10000 && state.phase === 'playing';
    this.setCached('time', `${timeStr}|${ratio.toFixed(3)}|${low ? 1 : 0}|${state.mode}`, () => {
      el('hud-time').textContent = timeStr;
      el('hud-time-bar').style.width = `${(ratio * 100).toFixed(1)}%`;
      const timer = el('hud-timer');
      timer.dataset.low = low ? '1' : '0';
      timer.dataset.kind = timed ? 'time' : 'frame';
    });

    const comboOn = state.strikeRun >= 2;
    const mult = comboMultiplier(state.strikeRun);
    this.setCached('combo', comboOn ? `${state.strikeRun}|${mult}|${this.lang}` : 'off', () => {
      const box = el('hud-combo');
      box.hidden = !comboOn;
      box.dataset.hot = state.strikeRun >= 5 ? '1' : '0';
      if (comboOn) {
        el('hud-combo-num').textContent = `×${mult}`;
        el('hud-combo-pct').textContent = this.t('hud.streakCount', { n: state.strikeRun });
      }
    });

    this.setCached('court', `${theme}|${this.lang}`, () => {
      const chip = el('hud-court');
      chip.textContent = this.t(`theme.${theme}`);
      chip.dataset.theme = String(theme === 'wood' ? 1 : theme === 'space' ? 2 : 0);
    });

    const frameTxt = state.mode === 'timed' ? this.t('hud.round', { n: state.frame + 1 }) : this.t('hud.frameBall', { n: Math.min(10, state.frame + 1), m: Math.min(3, state.ballInFrame + 1) });
    this.setCached('frame', `${frameTxt}|${state.mode}|${state.frame}|${state.ballInFrame}|${this.lang}`, () => {
      const chip = el('hud-frame');
      chip.textContent = frameTxt;
      chip.dataset.mode = state.mode;
    });

    const pins = state.rolls.reduce((a, b) => a + b, 0);
    const maxPins = Math.max(1, state.ballsThrown * 10);
    const accStr = state.ballsThrown > 0 ? `${Math.round((pins / maxPins) * 100)}%` : '—';
    this.setCached('acc', `${accStr}|${state.ballsThrown > 0 ? 1 : 0}`, () => {
      const box = el('hud-acc');
      box.hidden = !(this.phase === 'playing' || this.phase === 'paused');
      el('hud-acc-num').textContent = accStr;
    });
  }

  renderResult(info: ResultInfo): void {
    this.lastResult = info;
    el('result-title').textContent = info.reason === 'time' ? this.t('result.timeUp') : info.reason === 'done' ? this.t('result.done') : this.t('result.quit');
    const stars = el('result-stars');
    stars.dataset.stars = String(info.stars);
    stars.textContent = starsText(info.stars);
    el('result-score').textContent = formatScore(info.score);
    el('result-newbest').hidden = !info.isNewBest;
    el('result-best').textContent = formatScore(info.best);
    const hint = el('result-hint');
    if (info.nextStar !== null && info.nextStar > 0) {
      hint.hidden = false;
      hint.textContent = this.t('result.recordBrake', { n: formatScore(info.nextStar) });
    } else {
      hint.hidden = true;
      hint.textContent = '';
    }
    el('result-strikes').textContent = String(info.strikes);
    el('result-spares').textContent = String(info.spares);
    el('result-combo').textContent = String(info.bestCombo);
    el('result-balls').textContent = String(info.balls);
    el('result-pins').textContent = String(info.pins);
    el('result-acc').textContent = `${Math.round(Math.max(0, Math.min(1, info.accuracy)) * 100)}%`;
  }

  renderSettings(view: SettingsView): void {
    this.lastView = view;
    for (const btn of this.rootEl.querySelectorAll<HTMLButtonElement>('[data-action="quality"]')) {
      const on = btn.dataset.quality === view.options.quality;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    for (const btn of this.rootEl.querySelectorAll<HTMLButtonElement>('[data-action="lang"]')) {
      const on = btn.dataset.lang === view.options.lang;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    const hap = el<HTMLButtonElement>('toggle-haptics');
    hap.dataset.on = view.options.haptics ? '1' : '0';
    hap.setAttribute('aria-checked', view.options.haptics ? 'true' : 'false');
    el('haptics-state').textContent = view.options.haptics ? this.t('settings.on') : this.t('settings.off');
    const mute = el<HTMLButtonElement>('btn-mute');
    mute.dataset.on = view.muted ? '1' : '0';
    mute.setAttribute('aria-checked', view.muted ? 'true' : 'false');
    el('mute-state').textContent = view.muted ? this.t('settings.on') : this.t('settings.off');
    const musicPct = Math.round(view.musicVolume * 100);
    const sfxPct = Math.round(view.sfxVolume * 100);
    el<HTMLInputElement>('music-range').value = String(musicPct);
    el<HTMLInputElement>('sfx-range').value = String(sfxPct);
    el('music-val').textContent = `${musicPct}%`;
    el('sfx-val').textContent = `${sfxPct}%`;
    el('fs-state').textContent = view.fullscreen ? this.t('settings.on') : this.t('settings.off');
  }

  static nextStarGap(mode: BowlingMode, score: number): number | null {
    return nextStarGap(mode, score);
  }

  popup(opts: PopupOptions): void {
    const node = document.createElement('div');
    node.className = `bl-popup bl-popup--${opts.variant ?? 'normal'}${opts.reduced ? ' is-reduced' : ''}`;
    node.textContent = opts.text;
    node.style.left = `${opts.x.toFixed(1)}px`;
    node.style.top = `${opts.y.toFixed(1)}px`;
    this.popupsEl.appendChild(node);
    this.popupSeq += 1;
    while (this.popupsEl.childElementCount > 18) this.popupsEl.firstElementChild?.remove();
    const id = this.popupSeq;
    window.setTimeout(() => {
      if (node.isConnected && node.dataset.keep !== '1') node.remove();
    }, 900);
    void id;
  }

  get popupCount(): number {
    return this.popupsEl.childElementCount;
  }

  clearPopups(): void {
    this.popupsEl.replaceChildren();
  }

  toast(text: string): void {
    const node = el('toast');
    node.textContent = text;
    node.classList.add('is-show');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      node.classList.remove('is-show');
      this.toastTimer = null;
    }, 1900);
  }

  announce(text: string): void {
    const live = el('live');
    live.textContent = '';
    window.setTimeout(() => {
      live.textContent = text;
    }, 30);
  }
}