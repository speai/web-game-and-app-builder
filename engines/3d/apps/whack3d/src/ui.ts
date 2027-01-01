// 地鼠三洞（whack3d）UI 层：DOM 投影飘字 + HUD + 主菜单 + 倒计时 + 暂停 / 设置 / 玩法 / 结算面板。
// 全部界面由本文件构建，事件用 data-action 委托；无网络请求、无外部字体 / 图标资源。

import type { WhackMode, WhackState } from '@games3d/kernel-whack3d';
import { WHACK_STAR_THRESHOLDS } from '@games3d/kernel-whack3d';
import { formatDate, formatScore, translate } from './i18n.js';
import { bestFor, type BestRecord, type GameOptions, type Lang, type QualitySetting } from './options.js';

export type SheetKind = 'pause' | 'settings' | 'howto' | 'result' | null;

export interface UIActions {
  start(mode: WhackMode): void;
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
}

export interface SettingsView {
  options: GameOptions;
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  fullscreen: boolean;
}

export interface ResultInfo {
  mode: WhackMode;
  reason: 'time' | 'lives' | 'quit';
  score: number;
  stars: number;
  isNewBest: boolean;
  best: number;
  bestCombo: number;
  hits: number;
  goldenHits: number;
  bombsHit: number;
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
  clock:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.2v5.2l3.4 2"/></svg>',
  heart:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2c-.3 0-.6-.1-.8-.3C6.7 16.2 3.8 13.4 3.8 9.9 3.8 7.2 5.9 5 8.5 5c1.4 0 2.7.7 3.5 1.8C12.8 5.7 14.1 5 15.5 5c2.6 0 4.7 2.2 4.7 4.9 0 3.5-2.9 6.3-7.4 10-.2.2-.5.3-.8.3Z"/></svg>',
  calendar:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/><path d="M9 14.5h2M13.2 14.5h2"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.6v12.8L19 12 8.5 5.6Z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.4"/><rect x="13.5" y="5" width="4" height="14" rx="1.4"/></svg>',
};

function starsText(stars: number): string {
  const n = Math.max(0, Math.min(3, stars));
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`whack3d ui: missing #${id}`);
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
  private lastResult: ResultInfo | null = null;
  private lastView: SettingsView | null = null;
  private lastState: WhackState | null = null;
  private countdownValue: number | null = null;
  private countdownMode: WhackMode = 'classic';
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
<div id="popups" class="wh-popups" aria-hidden="true"></div>

<header id="hud" class="wh-hud" hidden>
  <div class="wh-hud__score">
    <span class="wh-hud__label" data-i18n="hud.score"></span>
    <strong id="hud-score" class="wh-hud__scorenum">0</strong>
  </div>
  <div class="wh-hud__mid">
    <div class="wh-timer" id="hud-timer">
      <div class="wh-timer__bar"><span id="hud-time-bar"></span></div>
      <b id="hud-time">60</b>
    </div>
    <div class="wh-hud__chips">
      <span id="hud-theme" class="wh-chip" data-theme="0"></span>
      <span id="hud-lives" class="wh-lives" hidden></span>
      <span id="hud-buff" class="wh-buff" hidden></span>
    </div>
  </div>
  <button id="pause-btn" class="wh-iconbtn" type="button" data-action="pause" data-i18n-aria="hud.pause" aria-label="暂停">${ICONS.pause}</button>
  <div id="hud-combo" class="wh-combo" hidden>
    <span class="wh-combo__label" data-i18n="hud.combo"></span>
    <b id="hud-combo-num">×2</b>
    <span id="hud-combo-pct" class="wh-combo__pct">+10%</span>
  </div>
</header>

<section id="menu" class="wh-menu" aria-label="主菜单">
  <div class="wh-menu__top">
    <div class="wh-brand">
      <div class="wh-brand__kicker">WHACK 3D · <span data-i18n="menu.tagline"></span></div>
      <h1 class="wh-brand__title" data-i18n="title"></h1>
    </div>
    <div class="wh-menu__tools">
      <button id="btn-howto" class="wh-btn wh-btn--ghost wh-btn--sm" type="button" data-action="open-howto" data-i18n="menu.howto"></button>
      <button id="btn-settings" class="wh-btn wh-btn--ghost wh-btn--sm" type="button" data-action="open-settings" data-i18n="menu.settings"></button>
    </div>
  </div>
  <div id="menu-cards" class="wh-menu__cards"></div>
</section>

<div id="countdown" class="wh-countdown" hidden aria-hidden="true">
  <div id="countdown-text" class="wh-countdown__text">3</div>
  <div id="countdown-sub" class="wh-countdown__sub"></div>
</div>

<div id="sheet" class="wh-sheet" hidden>
  <div id="sheet-backdrop" class="wh-sheet__backdrop" data-action="backdrop"></div>

  <div id="sheet-pause" class="wh-card wh-card--menu" role="dialog" aria-modal="true" aria-labelledby="pause-title" hidden>
    <div class="wh-card__title" id="pause-title" data-i18n="pause.title"></div>
    <div class="wh-card__stack">
      <button id="btn-resume" class="wh-btn wh-btn--primary wh-btn--lg" type="button" data-action="resume" data-i18n="pause.resume"></button>
      <button id="btn-restart" class="wh-btn wh-btn--soft" type="button" data-action="restart" data-i18n="pause.restart"></button>
      <button id="btn-pause-settings" class="wh-btn wh-btn--ghost" type="button" data-action="open-settings" data-i18n="pause.settings"></button>
      <button id="btn-quit" class="wh-btn wh-btn--ghost" type="button" data-action="quit" data-i18n="pause.quit"></button>
    </div>
  </div>

  <div id="sheet-settings" class="wh-card wh-card--wide" role="dialog" aria-modal="true" aria-labelledby="settings-title" hidden>
    <div class="wh-card__title" id="settings-title" data-i18n="settings.title"></div>
    <div class="wh-field">
      <span class="wh-field__label" data-i18n="settings.quality"></span>
      <div class="wh-seg" role="group" aria-labelledby="settings-title">
        <button class="wh-seg__btn" type="button" data-action="quality" data-quality="auto" data-i18n="settings.qualityAuto"></button>
        <button class="wh-seg__btn" type="button" data-action="quality" data-quality="ultra" data-i18n="settings.qualityUltra"></button>
        <button class="wh-seg__btn" type="button" data-action="quality" data-quality="high" data-i18n="settings.qualityHigh"></button>
        <button class="wh-seg__btn" type="button" data-action="quality" data-quality="smooth" data-i18n="settings.qualitySmooth"></button>
      </div>
    </div>
    <div class="wh-field">
      <span class="wh-field__label" data-i18n="settings.lang"></span>
      <div class="wh-seg" role="group">
        <button class="wh-seg__btn" type="button" data-action="lang" data-lang="zh" data-i18n="settings.langZh"></button>
        <button class="wh-seg__btn" type="button" data-action="lang" data-lang="en" data-i18n="settings.langEn"></button>
      </div>
    </div>
    <div class="wh-field wh-field--row">
      <span class="wh-field__label" data-i18n="settings.haptics"></span>
      <button id="toggle-haptics" class="wh-switch" type="button" role="switch" aria-checked="true" data-action="haptics"><i></i><em id="haptics-state"></em></button>
    </div>
    <div class="wh-field wh-field--row">
      <span class="wh-field__label" data-i18n="settings.mute"></span>
      <button id="btn-mute" class="wh-switch" type="button" role="switch" aria-checked="false" data-action="mute"><i></i><em id="mute-state"></em></button>
    </div>
    <label class="wh-field wh-field--slider">
      <span class="wh-field__line"><span data-i18n="settings.music"></span><b id="music-val">70%</b></span>
      <input id="music-range" type="range" min="0" max="100" step="5" value="70" data-action="music" />
    </label>
    <label class="wh-field wh-field--slider">
      <span class="wh-field__line"><span data-i18n="settings.sfx"></span><b id="sfx-val">80%</b></span>
      <input id="sfx-range" type="range" min="0" max="100" step="5" value="80" data-action="sfx" />
    </label>
    <div class="wh-field wh-field--row wh-field--full">
      <span class="wh-field__label" data-i18n="settings.fullscreen"></span>
      <button id="btn-fullscreen" class="wh-btn wh-btn--soft wh-btn--sm" type="button" data-action="fullscreen"><span data-i18n="settings.fullscreen"></span> · <em id="fs-state"></em></button>
    </div>
    <button id="btn-settings-close" class="wh-btn wh-btn--primary" type="button" data-action="close" data-i18n="settings.close"></button>
  </div>

  <div id="sheet-howto" class="wh-card wh-card--wide" role="dialog" aria-modal="true" aria-labelledby="howto-title" hidden>
    <div class="wh-card__title" id="howto-title" data-i18n="howto.title"></div>
    <ul class="wh-howto">
      <li data-i18n="howto.p1"></li>
      <li data-i18n="howto.p2"></li>
      <li data-i18n="howto.p3"></li>
      <li data-i18n="howto.p4"></li>
      <li data-i18n="howto.p5"></li>
    </ul>
    <button id="btn-howto-close" class="wh-btn wh-btn--primary" type="button" data-action="close" data-i18n="howto.close"></button>
  </div>

  <div id="sheet-result" class="wh-card wh-card--result" role="dialog" aria-modal="true" aria-labelledby="result-title" hidden>
    <div class="wh-result__ribbon" id="result-title"></div>
    <div class="wh-stars wh-stars--lg" id="result-stars" data-stars="0">☆☆☆</div>
    <div class="wh-result__scorewrap">
      <span class="wh-result__scorelabel" data-i18n="result.score"></span>
      <strong id="result-score" class="wh-result__scorenum">0</strong>
      <span id="result-newbest" class="wh-newbest" data-i18n="result.newBest" hidden></span>
    </div>
    <div class="wh-result__best"><span data-i18n="result.best"></span> <b id="result-best">0</b></div>
    <div class="wh-result__hint" id="result-hint" hidden></div>
    <div class="wh-result__grid">
      <div><span data-i18n="result.combo"></span><b id="result-combo">0</b></div>
      <div><span data-i18n="result.hits"></span><b id="result-hits">0</b></div>
      <div><span data-i18n="result.golden"></span><b id="result-golden">0</b></div>
      <div><span data-i18n="result.bombs"></span><b id="result-bombs">0</b></div>
      <div><span data-i18n="result.accuracy"></span><b id="result-acc">0%</b></div>
    </div>
    <div class="wh-result__actions">
      <button id="btn-result-retry" class="wh-btn wh-btn--primary wh-btn--lg" type="button" data-action="restart" data-i18n="result.retry"></button>
      <button id="btn-result-menu" class="wh-btn wh-btn--soft" type="button" data-action="quit" data-i18n="result.menu"></button>
    </div>
  </div>
</div>

<div id="toast" class="wh-toast" role="status" aria-live="polite"></div>
<div id="live" class="wh-sr" aria-live="polite"></div>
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
          this.actions.start((target.dataset.mode as WhackMode) ?? 'classic');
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

    // 键盘：Esc 关面板；Tab 在弹层内循环（焦点陷阱）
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
        const nodes = [...card.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(
          (n) => n.offsetParent !== null,
        );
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

  // -------------------------------------------------------------------------
  // 语言与静态文案
  // -------------------------------------------------------------------------

  applyTexts(lang: Lang): void {
    this.lang = lang;
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    document.title = this.titleHook?.(lang) ?? (lang === 'en' ? 'Whack 3D · 地鼠三洞' : '地鼠三洞 · Whack 3D');
    for (const node of this.rootEl.querySelectorAll<HTMLElement>('[data-i18n]')) {
      node.textContent = this.t(node.dataset.i18n ?? '');
    }
    for (const node of this.rootEl.querySelectorAll<HTMLElement>('[data-i18n-aria]')) {
      node.setAttribute('aria-label', this.t(node.dataset.i18nAria ?? ''));
    }
    if (this.lastBests) this.renderMenu(this.lastBests, this.lastDateKey);
    if (this.lastView) this.renderSettings(this.lastView);
    if (this.lastResult) this.renderResult(this.lastResult);
    if (this.lastState) {
      this.hudCache = {};
      this.updateHud(this.lastState);
    }
    if (this.countdownValue !== null) this.showCountdown(this.countdownValue, this.countdownMode);
  }

  // -------------------------------------------------------------------------
  // 阶段 / 面板
  // -------------------------------------------------------------------------

  get sheetKind(): SheetKind {
    return this.sheet;
  }

  setPhase(phase: string): void {
    this.phase = phase;
    const menu = el('menu');
    const hud = el('hud');
    menu.hidden = phase !== 'menu';
    hud.hidden = !(phase === 'countdown' || phase === 'playing' || phase === 'paused');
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
      if (this.focusBeforeSheet && document.contains(this.focusBeforeSheet)) {
        this.focusBeforeSheet.focus({ preventScroll: true });
      }
      this.focusBeforeSheet = null;
      return;
    }
    const card = this.cardOf(kind);
    const auto = card.querySelector<HTMLElement>('.wh-btn--primary, button');
    auto?.focus({ preventScroll: true });
  }

  setCountdownHidden(hidden: boolean): void {
    el('countdown').hidden = hidden;
    if (hidden) {
      this.countdownValue = null;
      return;
    }
    this.countdownValue = this.countdownValue ?? -1;
  }

  /** n = 3/2/1 数字；0 = “开锤！/ GO!”；null 隐藏。 */
  showCountdown(n: number | null, mode?: WhackMode): void {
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
    // 重触发缩放动画
    text.classList.remove('is-pop');
    void text.offsetWidth;
    text.classList.add('is-pop');
  }

  setFullscreenBadge(): void {
    // 由 renderSettings 统一刷新；此方法保留给快捷调用
    if (this.lastView) this.renderSettings(this.lastView);
  }

  // -------------------------------------------------------------------------
  // 主菜单
  // -------------------------------------------------------------------------

  renderMenu(bests: BestRecord, dateKey: string): void {
    this.lastBests = bests;
    this.lastDateKey = dateKey;
    const cards = el('menu-cards');
    const modes: Array<{ mode: WhackMode; id: string; icon: string; accent: string }> = [
      { mode: 'classic', id: 'btn-classic', icon: 'clock', accent: 'amber' },
      { mode: 'survival', id: 'btn-survival', icon: 'heart', accent: 'coral' },
      { mode: 'daily', id: 'btn-daily', icon: 'calendar', accent: 'mint' },
    ];
    cards.innerHTML = modes
      .map(({ mode, id, icon, accent }) => {
        const best = bestFor(bests, mode, dateKey);
        const dateHtml = mode === 'daily' ? `<span class="wh-mode__date">${formatDate(this.lang, dateKey)}</span>` : '';
        return `
<button type="button" id="${id}" class="wh-mode wh-mode--${accent}" data-action="start" data-mode="${mode}">
  <span class="wh-mode__icon">${ICONS[icon]}</span>
  <span class="wh-mode__body">
    <span class="wh-mode__name" data-i18n="menu.${mode}"></span>
    <span class="wh-mode__desc" data-i18n="menu.${mode}Desc"></span>
    <span class="wh-mode__meta">
      <span class="wh-stars" data-stars="${best.stars}" aria-hidden="true">${starsText(best.stars)}</span>
      <span class="wh-mode__best"><span data-i18n="menu.best"></span> <b>${formatScore(best.score)}</b></span>
      ${dateHtml}
    </span>
  </span>
  <span class="wh-mode__go" aria-hidden="true">${ICONS.play}</span>
</button>`;
      })
      .join('');
    for (const node of cards.querySelectorAll<HTMLElement>('[data-i18n]')) node.textContent = this.t(node.dataset.i18n ?? '');
  }

  // -------------------------------------------------------------------------
  // HUD
  // -------------------------------------------------------------------------

  private setCached(key: string, apply: () => void): void {
    if (this.hudCache[key] === '1') return;
    this.hudCache[key] = '1';
    apply();
  }

  updateHud(state: WhackState): void {
    this.lastState = state;
    const scoreStr = formatScore(state.score);
    this.setCached(`score:${scoreStr}`, () => {
      const n = el('hud-score');
      n.textContent = scoreStr;
      n.classList.remove('is-bump');
      void n.offsetWidth;
      if (state.score > 0) n.classList.add('is-bump');
    });

    // 时间 / 进度条
    const survival = state.mode === 'survival';
    const timeStr = survival
      ? `${String(Math.floor(state.elapsedMs / 60000)).padStart(1, '0')}:${String(Math.floor((state.elapsedMs % 60000) / 1000)).padStart(2, '0')}`
      : state.freezeMs > 0
        ? `${(state.timeLeftMs / 1000).toFixed(1)}`
        : String(Math.ceil(Math.max(0, state.timeLeftMs) / 1000));
    const ratio = survival ? Math.min(1, state.elapsedMs / 45000) : state.timeLimitMs > 0 ? Math.max(0, Math.min(1, state.timeLeftMs / state.timeLimitMs)) : 0;
    const low = !survival && state.timeLeftMs <= 10000 && state.phase === 'playing';
    this.setCached(`time:${timeStr}|${ratio.toFixed(3)}|${low ? 1 : 0}|${state.freezeMs > 0 ? 1 : 0}`, () => {
      el('hud-time').textContent = timeStr;
      const bar = el('hud-time-bar');
      bar.style.width = `${(ratio * 100).toFixed(1)}%`;
      const timer = el('hud-timer');
      timer.dataset.low = low ? '1' : '0';
      timer.dataset.frozen = state.freezeMs > 0 ? '1' : '0';
    });

    // 连击
    const comboOn = state.combo >= 2;
    const bonus = Math.min(state.combo, 15) * 10;
    this.setCached(`combo:${comboOn ? `${state.combo}|${bonus}` : '0'}`, () => {
      const box = el('hud-combo');
      box.hidden = !comboOn;
      box.dataset.hot = state.combo >= 8 ? '1' : '0';
      if (comboOn) {
        el('hud-combo-num').textContent = `×${state.combo}`;
        el('hud-combo-pct').textContent = `+${bonus}%`;
      }
    });

    // 场景标签
    this.setCached(`theme:${state.theme}`, () => {
      const chip = el('hud-theme');
      chip.textContent = this.t(`theme.${['garden', 'kitchen', 'workshop'][state.theme] ?? 'garden'}`);
      chip.dataset.theme = String(state.theme);
    });

    // 生命（生存模式）
    const livesOn = survival;
    const livesStr = livesOn ? `${state.lives}|${state.maxLives}` : '0';
    this.setCached(`lives:${livesStr}`, () => {
      const box = el('hud-lives');
      box.hidden = !livesOn;
      if (livesOn) {
        box.innerHTML = Array.from({ length: state.maxLives }, (_, i) => `<i data-on="${i < state.lives ? '1' : '0'}"></i>`).join('');
        box.dataset.low = state.lives <= 1 ? '1' : '0';
        box.setAttribute('aria-label', `${this.t('hud.lives')} ${state.lives}/${state.maxLives}`);
      }
    });

    // 道具 buff
    const parts: string[] = [];
    let buffKey = '';
    if (state.freezeMs > 0) {
      parts.push(`${this.t('hud.powerFrozen', { s: (state.freezeMs / 1000).toFixed(1) })}`);
      buffKey = buffKey || 'freeze';
    }
    if (state.doubleMs > 0) {
      parts.push(`${this.t('hud.powerDouble', { s: (state.doubleMs / 1000).toFixed(1) })}`);
      buffKey = buffKey || 'double';
    }
    if (state.hammerMs > 0) {
      parts.push(`${this.t('hud.powerHammer', { s: (state.hammerMs / 1000).toFixed(1) })}`);
      buffKey = buffKey || 'hammer';
    }
    const buffStr = buffKey ? `${buffKey}|${parts.join(' · ')}` : '0';
    this.setCached(`buff:${buffStr}`, () => {
      const box = el('hud-buff');
      box.hidden = !buffKey;
      if (buffKey) {
        box.textContent = parts.join(' · ');
        box.dataset.buff = buffKey;
      }
    });
  }

  // -------------------------------------------------------------------------
  // 结算 / 设置
  // -------------------------------------------------------------------------

  renderResult(info: ResultInfo): void {
    this.lastResult = info;
    el('result-title').textContent = info.reason === 'lives' ? this.t('result.livesOut') : this.t('result.timeUp');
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
    el('result-combo').textContent = String(info.bestCombo);
    el('result-hits').textContent = String(info.hits);
    el('result-golden').textContent = String(info.goldenHits);
    el('result-bombs').textContent = String(info.bombsHit);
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

  /** 进度环 / 星级阈值工具（供 main 计算“距下一星还差多少分”）。 */
  static nextStarGap(mode: WhackMode, score: number): number | null {
    const th = WHACK_STAR_THRESHOLDS[mode];
    for (const t of th) {
      if (score < t) return Math.ceil(t - score);
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // DOM 投影飘字 / 提示 / 无障碍播报
  // -------------------------------------------------------------------------

  popup(opts: PopupOptions): void {
    const node = document.createElement('div');
    node.className = `wh-popup wh-popup--${opts.variant ?? 'normal'}${opts.reduced ? ' is-reduced' : ''}`;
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

  /** 当前屏幕上的飘字数量（探针 / 调试用）。 */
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