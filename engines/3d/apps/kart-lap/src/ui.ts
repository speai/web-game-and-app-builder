// kart-lap UI 层：主菜单（模式 / 三主题赛道卡 / 纪录）/ HUD（圈数、名次、计时、速度、漂移蓄力、倒计时、提示）/
// 触控层（方向 + 漂移，Pointer Events + 指针捕获）/ 暂停与设置面板 / 结算卡（星级、数据网格、杯赛积分）。
// 只做 DOM 渲染与事件转发；品牌文案通过 hooks.t 走白标运行时，动作通过 data-act 交给 main 的 handleAct。

import type { KartMode, KartTrackId } from '@games3d/kernel-kart-lap';
import { KART_TRACKS } from '@games3d/kernel-kart-lap';
import type { GameOptions, Lang, QualitySetting } from './options.js';
import { QUALITY_IDS } from './options.js';

export type Screen = 'menu' | 'race' | 'paused' | 'result';
export type ModalKind = 'pause' | 'settings' | null;

export interface UiHooks {
  t(key: string, params?: Record<string, string | number>): string;
  lang(): Lang;
  onAct(act: string, el: HTMLElement): void;
  onTouch(control: 'left' | 'right' | 'drift', pressed: boolean): void;
}

export interface MenuModel {
  mode: KartMode;
  track: KartTrackId;
  trackBest: Record<KartTrackId, string>;
  trackStars: Record<KartTrackId, number>;
  meta: string;
  bannerUrls: Record<KartTrackId, string>;
  version: string;
  dailyTrack: KartTrackId;
}

export interface HudModel {
  lap: number;
  laps: number;
  pos: number;
  total: number;
  timeText: string;
  lapTimeText: string;
  bestLapText: string;
  speedKmh: number;
  speedRatio: number;
  drifting: boolean;
  driftCharge: number;
  driftReady: boolean;
  modeTag: string;
  finalLap: boolean;
}

export interface ResultRow {
  label: string;
  value: string;
}

export interface ResultModel {
  kicker: string;
  title: string;
  stars: number;
  posText: string;
  newBadge: string;
  rows: ResultRow[];
  cupRows: ResultRow[];
  cupTotalText: string;
  cupChampion: boolean;
  nextText: string;
  quitNote: string;
  quit: boolean;
  actions: { id: 'next' | 'again' | 'menu'; label: string; primary?: boolean }[];
}

const ICONS = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6zm8.2 4.9v-2.2l-2-.4a6.6 6.6 0 0 0-.7-1.6l1.2-1.7-1.6-1.6-1.7 1.2a6.6 6.6 0 0 0-1.6-.7l-.4-2h-2.2l-.4 2a6.6 6.6 0 0 0-1.6.7L7.7 6.2 6.1 7.8l1.2 1.7a6.6 6.6 0 0 0-.7 1.6l-2 .4v2.2l2 .4c.15.56.39 1.1.7 1.6l-1.2 1.7 1.6 1.6 1.7-1.2c.5.31 1.04.55 1.6.7l.4 2h2.2l.4-2a6.6 6.6 0 0 0 1.6-.7l1.7 1.2 1.6-1.6-1.2-1.7c.31-.5.55-1.04.7-1.6l2-.4z" fill="currentColor"/></svg>',
  expand: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5v2H6v3H4zm11-5h5v5h-2V6h-3V4zM4 15h2v3h3v2H4v-5zm14 0h2v5h-5v-2h3v-3z" fill="currentColor"/></svg>',
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4.5 7.5 12 15 19.5l2.1-2.1L11.7 12l5.4-5.4z" fill="currentColor"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.5 16.5 12 9 19.5l-2.1-2.1 5.4-5.4-5.4-5.4z" fill="currentColor"/></svg>',
  drift: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 16c2.5 0 3.2-2.2 4-4.4C9.8 9 11 6 14.5 6c2.2 0 3.6 1.3 4.3 3.2l-1.9.7c-.5-1.3-1.2-2-2.5-2-1.9 0-2.6 1.7-3.4 3.9-.9 2.5-2 4.8-5.2 4.8L5 16zm12.7-3.7 1.8-1.1 1.3 2.6-2.9.5.4-1.3-.6-.7z" fill="currentColor"/></svg>',
};

const TRACK_BLURB: Record<KartTrackId, string> = { coast: 'track.coast.sub', neon: 'track.neon.sub', snow: 'track.snow.sub' };

export class KartUI {
  readonly root: HTMLElement;
  private readonly ui: HTMLElement;
  private readonly hooks: UiHooks;
  private screen: Screen = 'menu';
  private modal: ModalKind = null;
  private bannerTimer = 0;
  private lapToastTimer = 0;
  private toastTimer = 0;
  private hudCache: Record<string, string> = {};
  private mode: KartMode = 'time';
  private track: KartTrackId = 'coast';

  constructor(root: HTMLElement, hooks: UiHooks) {
    this.root = root;
    this.hooks = hooks;
    root.innerHTML = this.template();
    this.ui = root.querySelector<HTMLElement>('.kl-ui')!;
    this.bindTouch();
    this.ui.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      const actEl = target?.closest<HTMLElement>('[data-act]');
      if (!actEl) return;
      e.preventDefault();
      hooks.onAct(actEl.dataset.act ?? '', actEl);
    });
    this.refreshTexts();
  }

  // ------------------------------------------------------------------------- 模板

  private template(): string {
    const t = this.hooks.t;
    const modes: KartMode[] = ['time', 'cup', 'daily'];
    const tracks = KART_TRACKS.map(
      (id) => `
      <button class="kl-card kl-track-card" data-act="pick-track" data-track="${id}" type="button">
        <span class="kl-track-art" data-track-art="${id}"></span>
        <span class="kl-track-body">
          <b class="kl-track-name" data-track-name="${id}"></b>
          <em class="kl-track-sub" data-track-sub="${id}"></em>
          <span class="kl-track-record" data-track-record="${id}"></span>
        </span>
        <span class="kl-track-stars" data-track-stars="${id}"></span>
      </button>`,
    ).join('');
    return `
<div class="kl-ui" data-screen="menu">
  <section class="kl-view kl-menu" data-view="menu" aria-label="main menu">
    <div class="kl-top">
      <div class="kl-brand">
        <span class="kl-brand-kicker" data-brand-sub></span>
        <h1 class="kl-brand-title" data-brand-title></h1>
      </div>
      <div class="kl-top-actions">
        <button class="kl-icon-btn" data-act="fullscreen" type="button" aria-label="Fullscreen">${ICONS.expand}</button>
        <button class="kl-icon-btn" data-act="settings" type="button" aria-label="Settings">${ICONS.gear}</button>
      </div>
    </div>
    <div class="kl-menu-main">
      <div class="kl-hero">
        <p class="kl-tagline" data-brand-tagline></p>
        <div class="kl-modes" role="tablist">
          ${modes
            .map(
              (m) =>
                `<button class="kl-mode" data-act="pick-mode" data-mode="${m}" role="tab" type="button"><b data-mode-label="${m}"></b><em data-mode-sub="${m}"></em></button>`,
            )
            .join('')}
        </div>
        <div class="kl-tracks">${tracks}</div>
        <div class="kl-meta" data-meta></div>
        <button class="kl-btn kl-btn--primary kl-cta" data-act="start" type="button"><span data-start-label></span>${ICONS.play}</button>
        <p class="kl-rule" data-rule></p>
      </div>
    </div>
    <div class="kl-menu-bottom"><span data-version></span><span data-hint></span></div>
  </section>

  <section class="kl-view kl-hud" data-view="hud" aria-label="race hud">
    <div class="kl-hud-top">
      <button class="kl-icon-btn kl-hud-pause" data-act="pause" type="button" aria-label="${t('menu.settings')} / pause">${ICONS.pause}</button>
      <div class="kl-hud-chip kl-hud-lap"><span data-hud-lap-label></span><b data-hud-lap></b></div>
      <div class="kl-hud-mode" data-hud-mode></div>
      <div class="kl-hud-chip kl-hud-pos"><b data-hud-pos></b></div>
    </div>
    <div class="kl-hud-time"><span data-hud-time-label></span><b data-hud-time>0:00.00</b><span class="kl-hud-laptime" data-hud-laptime></span><span class="kl-hud-sub" data-hud-sub></span></div>
    <div class="kl-hud-speed">
      <div class="kl-speed-num"><b data-hud-speed>0</b><span data-hud-unit></span></div>
      <div class="kl-speed-bar"><i data-hud-speedbar></i></div>
    </div>
    <div class="kl-hud-drift" data-hud-drift>
      <span data-hud-drift-label></span>
      <div class="kl-drift-bar"><i data-hud-driftbar></i></div>
    </div>
    <div class="kl-count" data-count hidden></div>
    <div class="kl-banner" data-banner hidden></div>
    <div class="kl-lap-toast" data-laptoast hidden></div>
  </section>

  <section class="kl-view kl-touch-layer" data-view="touch" aria-hidden="true">
    <button class="kl-touch kl-touch-left" data-touch="left" type="button" aria-label="left">${ICONS.left}</button>
    <button class="kl-touch kl-touch-right" data-touch="right" type="button" aria-label="right">${ICONS.right}</button>
    <button class="kl-touch kl-touch-drift" data-touch="drift" type="button" aria-label="drift">${ICONS.drift}<span data-drift-btn-label></span></button>
  </section>

  <div class="kl-modal" data-modal="pause" data-act="modal-bg" hidden>
    <div class="kl-panel kl-card" role="dialog" aria-modal="true">
      <h2 class="kl-panel-title" data-pause-title></h2>
      <button class="kl-btn kl-btn--primary kl-cta" data-act="resume" type="button"><span data-pause-resume></span></button>
      <button class="kl-btn" data-act="restart" type="button"><span data-pause-restart></span></button>
      <div class="kl-row"><span data-pause-sound></span><button class="kl-switch" data-act="toggle-sound" type="button"><i></i></button></div>
      <div class="kl-row"><span data-pause-haptics></span><button class="kl-switch" data-act="toggle-haptics" type="button"><i></i></button></div>
      <button class="kl-btn kl-btn--ghost" data-act="quit" type="button"><span data-pause-quit></span></button>
    </div>
  </div>

  <div class="kl-modal" data-modal="settings" data-act="modal-bg" hidden>
    <div class="kl-panel kl-card" role="dialog" aria-modal="true">
      <h2 class="kl-panel-title" data-settings-title></h2>
      <div class="kl-set-row">
        <span data-set-quality-label></span>
        <div class="kl-seg">${QUALITY_IDS.map((q) => `<button class="kl-seg__btn" data-act="set-quality" data-value="${q}" type="button" data-quality-label="${q}"></button>`).join('')}</div>
      </div>
      <div class="kl-set-row">
        <span data-set-sound-label></span>
        <button class="kl-switch" data-act="toggle-sound" type="button"><i></i></button>
      </div>
      <div class="kl-set-row">
        <span data-set-volume-label></span>
        <input class="kl-range" data-set="volume" type="range" min="0" max="100" step="5" aria-label="volume" />
      </div>
      <div class="kl-set-row">
        <span data-set-haptics-label></span>
        <button class="kl-switch" data-act="toggle-haptics" type="button"><i></i></button>
      </div>
      <div class="kl-set-row">
        <span data-set-assist-label></span>
        <button class="kl-switch" data-act="toggle-assist" type="button"><i></i></button>
      </div>
      <div class="kl-set-row">
        <span data-set-lang-label></span>
        <div class="kl-seg">
          <button class="kl-seg__btn" data-act="set-lang" data-value="zh" type="button" data-lang-label="zh"></button>
          <button class="kl-seg__btn" data-act="set-lang" data-value="en" type="button" data-lang-label="en"></button>
        </div>
      </div>
      <div class="kl-set-actions">
        <button class="kl-btn kl-btn--ghost" data-act="reset-save" type="button" data-reset-label></button>
        <button class="kl-btn kl-btn--primary kl-cta" data-act="close-modal" type="button" data-close-label></button>
      </div>
    </div>
  </div>

  <section class="kl-view kl-result" data-view="result" role="dialog" aria-modal="true" aria-label="result">
    <div class="kl-panel kl-card kl-result-card">
      <p class="kl-result-kicker" data-res-kicker></p>
      <h2 class="kl-result-title" data-res-title></h2>
      <div class="kl-stars" data-res-stars></div>
      <p class="kl-result-pos" data-res-pos></p>
      <div class="kl-new" data-res-new hidden></div>
      <div class="kl-res-grid" data-res-grid></div>
      <div class="kl-cup" data-res-cup hidden></div>
      <p class="kl-quit-note" data-res-quit hidden></p>
      <div class="kl-res-actions" data-res-actions></div>
    </div>
  </section>

  <div class="kl-toast" data-toastbox role="status" aria-live="polite" hidden></div>
</div>`;
  }

  // ------------------------------------------------------------------------- 文案刷新

  /** 重新写入全部静态文案（语言切换 / 白标品牌覆盖后调用）。 */
  refreshTexts(): void {
    const t = this.hooks.t;
    const q = <T extends HTMLElement>(sel: string): T | null => this.ui.querySelector<T>(sel);
    const set = (sel: string, text: string): void => {
      const el = q(sel);
      if (el) el.textContent = text;
    };
    set('[data-brand-sub]', t('brand.sub'));
    set('[data-brand-title]', t('brand.title'));
    set('[data-brand-tagline]', t('brand.tagline'));
    for (const m of ['time', 'cup', 'daily'] as const) {
      set(`[data-mode-label="${m}"]`, t(`mode.${m}`));
      set(`[data-mode-sub="${m}"]`, t(`mode.${m}.desc`));
    }
    for (const id of KART_TRACKS) {
      set(`[data-track-name="${id}"]`, t(`track.${id}`));
      set(`[data-track-sub="${id}"]`, t(TRACK_BLURB[id]));
    }
    set('[data-rule]', t('menu.starsRule', { a: 3, b: 2, c: 1 }));
    set('[data-hud-lap-label]', t('menu.laps'));
    set('[data-hud-time-label]', t('hud.time'));
    set('[data-hud-unit]', t('hud.kmh'));
    set('[data-hud-drift-label]', t('hud.drift'));
    set('[data-drift-btn-label]', t('hud.drift'));
    set('[data-pause-title]', t('pause.title'));
    set('[data-pause-resume]', t('pause.resume'));
    set('[data-pause-restart]', t('pause.restart'));
    set('[data-pause-quit]', t('pause.quit'));
    set('[data-pause-sound]', t('menu.sound'));
    set('[data-pause-haptics]', t('menu.haptics'));
    set('[data-settings-title]', t('menu.settings'));
    set('[data-set-quality-label]', t('menu.quality'));
    set('[data-set-sound-label]', t('menu.sound'));
    set('[data-set-volume-label]', t('menu.volume'));
    set('[data-set-haptics-label]', t('menu.haptics'));
    set('[data-set-assist-label]', t('menu.assist'));
    set('[data-set-lang-label]', t('menu.lang'));
    for (const id of QUALITY_IDS) set(`[data-quality-label="${id}"]`, t(`quality.${id}`));
    set('[data-lang-label="zh"]', t('lang.zh'));
    set('[data-lang-label="en"]', t('lang.en'));
    set('[data-reset-label]', t('menu.reset'));
    set('[data-close-label]', t('menu.close'));
    set('[data-hint]', '');
  }

  // ------------------------------------------------------------------------- 主菜单

  updateMenu(model: MenuModel): void {
    const t = this.hooks.t;
    this.mode = model.mode;
    this.track = model.track;
    this.ui.dataset.mode = model.mode;
    this.ui.dataset.track = model.track;
    for (const btn of this.ui.querySelectorAll<HTMLElement>('[data-act="pick-mode"]')) {
      const on = btn.dataset.mode === model.mode;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    for (const card of this.ui.querySelectorAll<HTMLElement>('[data-act="pick-track"]')) {
      const id = card.dataset.track as KartTrackId;
      const on = id === model.track;
      card.classList.toggle('is-on', on);
      card.setAttribute('aria-pressed', on ? 'true' : 'false');
      const art = card.querySelector<HTMLElement>('[data-track-art]');
      if (art && model.bannerUrls[id]) art.style.backgroundImage = `url("${model.bannerUrls[id]}")`;
      const rec = card.querySelector<HTMLElement>('[data-track-record]');
      if (rec) rec.textContent = model.trackBest[id] || t('menu.noRecord');
      const stars = card.querySelector<HTMLElement>('[data-track-stars]');
      if (stars) stars.innerHTML = this.starsHtml(model.trackStars[id] ?? 0, 'sm');
      card.classList.toggle('has-record', (model.trackStars[id] ?? 0) > 0);
    }
    const meta = this.ui.querySelector<HTMLElement>('[data-meta]');
    if (meta) meta.textContent = model.meta;
    const btn = this.ui.querySelector<HTMLElement>('[data-act="start"]');
    if (btn) btn.dataset.mode = model.mode;
    const label = this.ui.querySelector<HTMLElement>('[data-start-label]');
    if (label) {
      label.textContent = model.mode === 'cup' ? t('menu.startCup') : model.mode === 'daily' ? t('menu.startDaily') : t('menu.start');
    }
    const ver = this.ui.querySelector<HTMLElement>('[data-version]');
    if (ver) ver.textContent = `v${model.version} · ${t('brand.sub')}`;
    const dailyCard = this.ui.querySelector<HTMLElement>('[data-act="pick-track"]');
    void dailyCard;
  }

  setRule(text: string): void {
    const el = this.ui.querySelector<HTMLElement>('[data-rule]');
    if (el) el.textContent = text;
  }

  private starsHtml(n: number, variant: 'sm' | 'lg' = 'sm'): string {
    const count = Math.max(0, Math.min(3, Math.round(n)));
    const label = this.hooks.t(`star.${count}`);
    let out = `<span class="kl-stars-inner kl-stars--${variant}" role="img" aria-label="${label}">`;
    for (let i = 0; i < 3; i++) out += `<span class="kl-star${i < count ? ' is-on' : ''}">★</span>`;
    out += '</span>';
    return out;
  }

  setMode(mode: KartMode): void {
    this.mode = mode;
    this.ui.dataset.mode = mode;
    for (const btn of this.ui.querySelectorAll<HTMLElement>('[data-act="pick-mode"]')) {
      const on = btn.dataset.mode === mode;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    }
  }

  setTrack(track: KartTrackId): void {
    this.track = track;
    this.ui.dataset.track = track;
    for (const card of this.ui.querySelectorAll<HTMLElement>('[data-act="pick-track"]')) {
      const on = card.dataset.track === track;
      card.classList.toggle('is-on', on);
      card.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  // ------------------------------------------------------------------------- 画面切换 / 弹层

  screenName(): Screen {
    return this.screen;
  }

  setScreen(s: Screen): void {
    this.screen = s;
    this.ui.dataset.screen = s;
    if (s !== 'paused' && this.modal === 'pause') this.setModalHidden('pause', true);
    if (s === 'menu') {
      this.setModalHidden('settings', true);
      this.setModalHidden('pause', true);
      this.modal = null;
    }
  }

  private setModalHidden(kind: Exclude<ModalKind, null>, hidden: boolean): void {
    const el = this.ui.querySelector<HTMLElement>(`[data-modal="${kind}"]`);
    if (el) el.hidden = hidden;
  }

  modalKind(): ModalKind {
    return this.modal;
  }

  openModal(kind: ModalKind): void {
    this.setModalHidden('pause', kind !== 'pause');
    this.setModalHidden('settings', kind !== 'settings');
    this.modal = kind;
  }

  closeModal(): void {
    this.openModal(null);
  }

  // ------------------------------------------------------------------------- 设置

  updateSettings(opts: GameOptions): void {
    this.ui.dataset.sound = opts.sound ? '1' : '0';
    for (const el of this.ui.querySelectorAll<HTMLElement>('[data-act="toggle-sound"]')) {
      const sw = el.querySelector<HTMLElement>('i');
      el.dataset.on = opts.sound ? '1' : '0';
      el.setAttribute('aria-pressed', opts.sound ? 'true' : 'false');
      void sw;
    }
    for (const el of this.ui.querySelectorAll<HTMLElement>('[data-act="toggle-haptics"]')) {
      el.dataset.on = opts.haptics ? '1' : '0';
      el.setAttribute('aria-pressed', opts.haptics ? 'true' : 'false');
    }
    for (const el of this.ui.querySelectorAll<HTMLElement>('[data-act="toggle-assist"]')) {
      el.dataset.on = opts.assist ? '1' : '0';
      el.setAttribute('aria-pressed', opts.assist ? 'true' : 'false');
    }
    for (const el of this.ui.querySelectorAll<HTMLElement>('[data-act="set-quality"]')) {
      const on = el.dataset.value === opts.quality;
      el.classList.toggle('is-on', on);
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    for (const el of this.ui.querySelectorAll<HTMLElement>('[data-act="set-lang"]')) {
      const on = el.dataset.value === opts.lang;
      el.classList.toggle('is-on', on);
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    const range = this.ui.querySelector<HTMLInputElement>('[data-set="volume"]');
    if (range) range.value = String(Math.round(opts.volume * 100));
  }

  // ------------------------------------------------------------------------- HUD

  updateHud(h: HudModel): void {
    const t = this.hooks.t;
    const put = (sel: string, text: string): void => {
      if (this.hudCache[sel] === text) return;
      const el = this.ui.querySelector<HTMLElement>(sel);
      if (el) el.textContent = text;
      this.hudCache[sel] = text;
    };
    put('[data-hud-lap]', t('hud.lapShort', { lap: Math.max(1, Math.min(h.laps, h.lap)), laps: h.laps }));
    put('[data-hud-pos]', t('hud.pos', { pos: h.pos, total: h.total }));
    put('[data-hud-time]', h.timeText);
    put('[data-hud-laptime]', `${t('hud.thisLap')} ${h.lapTimeText}`);
    put('[data-hud-sub]', h.bestLapText);
    put('[data-hud-mode]', h.modeTag);
    put('[data-hud-speed]', String(h.speedKmh));
    const bar = this.ui.querySelector<HTMLElement>('[data-hud-speedbar]');
    if (bar) {
      const w = `${Math.round(Math.max(0, Math.min(1, h.speedRatio)) * 100)}%`;
      if (bar.style.width !== w) bar.style.width = w;
    }
    const driftEl = this.ui.querySelector<HTMLElement>('[data-hud-drift]');
    if (driftEl) {
      driftEl.classList.toggle('is-on', h.drifting);
      driftEl.classList.toggle('is-ready', h.driftReady);
      const fill = driftEl.querySelector<HTMLElement>('[data-hud-driftbar]');
      if (fill) fill.style.width = `${Math.round(Math.max(0, Math.min(1, h.driftCharge)) * 100)}%`;
    }
    const hud = this.ui.querySelector<HTMLElement>('[data-view="hud"]');
    if (hud) {
      hud.classList.toggle('is-boost', h.speedRatio > 1.02);
      hud.classList.toggle('is-final', h.finalLap);
    }
  }

  resetHudCache(): void {
    this.hudCache = {};
  }

  /** 倒计时 / 出发大字：text 为 null 时隐藏。go=true 用「出发！」金色放大样式。 */
  setCountdown(text: string | null, go = false): void {
    const el = this.ui.querySelector<HTMLElement>('[data-count]');
    if (!el) return;
    if (!text) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.textContent = text;
    el.classList.toggle('is-go', go);
    el.classList.remove('is-pop');
    // 强制重排以重启动画
    void el.offsetWidth;
    el.classList.add('is-pop');
  }

  /** 画面中央横幅（最后一圈 / 小喷 / 名次变化）。 */
  banner(text: string, ms = 1400): void {
    const el = this.ui.querySelector<HTMLElement>('[data-banner]');
    if (!el) return;
    el.hidden = false;
    el.textContent = text;
    el.classList.remove('is-show');
    void el.offsetWidth;
    el.classList.add('is-show');
    window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => {
      el.hidden = true;
      el.classList.remove('is-show');
    }, ms);
  }

  lapToast(text: string, ms = 1900): void {
    const el = this.ui.querySelector<HTMLElement>('[data-laptoast]');
    if (!el) return;
    el.hidden = false;
    el.textContent = text;
    el.classList.remove('is-show');
    void el.offsetWidth;
    el.classList.add('is-show');
    window.clearTimeout(this.lapToastTimer);
    this.lapToastTimer = window.setTimeout(() => {
      el.hidden = true;
      el.classList.remove('is-show');
    }, ms);
  }

  toast(text: string, kind: 'info' | 'warn' = 'info', ms = 2400): void {
    const el = this.ui.querySelector<HTMLElement>('[data-toastbox]');
    if (!el) return;
    el.hidden = false;
    el.textContent = text;
    el.dataset.kind = kind;
    el.classList.remove('is-show');
    void el.offsetWidth;
    el.classList.add('is-show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      el.hidden = true;
      el.classList.remove('is-show');
    }, ms);
  }

  // ------------------------------------------------------------------------- 结算

  renderResult(m: ResultModel): void {
    const q = <T extends HTMLElement>(sel: string): T => this.ui.querySelector<T>(sel)!;
    q('[data-res-kicker]').textContent = m.kicker;
    q('[data-res-title]').textContent = m.title;
    q('[data-res-stars]').innerHTML = m.quit ? '' : this.starsHtml(m.stars, 'lg');
    q('[data-res-stars]').hidden = m.quit;
    const pos = q('[data-res-pos]');
    pos.textContent = m.quit ? '' : m.posText;
    pos.hidden = m.quit;
    const nb = q('[data-res-new]');
    nb.hidden = !m.newBadge;
    nb.textContent = m.newBadge || '';
    const grid = q('[data-res-grid]');
    grid.innerHTML = '';
    for (const row of m.rows) {
      const d = document.createElement('div');
      d.className = 'kl-res-cell';
      const k = document.createElement('span');
      k.textContent = row.label;
      const v = document.createElement('b');
      v.textContent = row.value;
      d.append(k, v);
      grid.append(d);
    }
    const cup = q('[data-res-cup]');
    cup.hidden = m.cupRows.length === 0;
    cup.innerHTML = '';
    if (m.cupRows.length > 0) {
      const head = document.createElement('div');
      head.className = 'kl-cup-head';
      const total = document.createElement('b');
      total.textContent = m.cupTotalText;
      if (m.cupChampion) {
        const ch = document.createElement('em');
        ch.className = 'kl-cup-champion';
        ch.textContent = this.hooks.t('res.cupChampion');
        head.append(ch);
      }
      head.append(total);
      cup.append(head);
      for (const row of m.cupRows) {
        const d = document.createElement('div');
        d.className = 'kl-cup-row';
        const k = document.createElement('span');
        k.textContent = row.label;
        const v = document.createElement('b');
        v.textContent = row.value;
        d.append(k, v);
        cup.append(d);
      }
      if (m.nextText) {
        const nx = document.createElement('p');
        nx.className = 'kl-cup-next';
        nx.textContent = m.nextText;
        cup.append(nx);
      }
    }
    const quit = q('[data-res-quit]');
    quit.hidden = !m.quit;
    quit.textContent = m.quit ? m.quitNote : '';
    const actions = q('[data-res-actions]');
    actions.innerHTML = '';
    for (const a of m.actions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `kl-btn${a.primary ? ' kl-btn--primary kl-cta' : ''}`;
      b.dataset.act = a.id;
      b.textContent = a.label;
      actions.append(b);
    }
  }

  // ------------------------------------------------------------------------- 触控

  private bindTouch(): void {
    const buttons = this.ui.querySelectorAll<HTMLElement>('[data-touch]');
    for (const btn of buttons) {
      const control = btn.dataset.touch as 'left' | 'right' | 'drift';
      let activeId: number | null = null;
      const down = (e: PointerEvent): void => {
        if (this.screen !== 'race') return;
        e.preventDefault();
        activeId = e.pointerId;
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        btn.classList.add('is-down');
        this.hooks.onTouch(control, true);
      };
      const up = (e: PointerEvent): void => {
        if (activeId !== null && e.pointerId !== activeId) return;
        activeId = null;
        btn.classList.remove('is-down');
        this.hooks.onTouch(control, false);
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('lostpointercapture', up);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  /** 触控层指针全部松开（切后台 / 暂停时调用，避免方向粘键）。 */
  releaseTouches(): void {
    for (const btn of this.ui.querySelectorAll<HTMLElement>('[data-touch]')) btn.classList.remove('is-down');
  }

  /** 暂停时让触控层透明禁用；由 screen 控制，无需额外调用。 */
  dispose(): void {
    window.clearTimeout(this.bannerTimer);
    window.clearTimeout(this.lapToastTimer);
    window.clearTimeout(this.toastTimer);
    this.root.innerHTML = '';
  }
}