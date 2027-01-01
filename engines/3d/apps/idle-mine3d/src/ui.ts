// idle-mine3d UI 层：主菜单（模式卡 / 主题卡 / 纪录 / 开始）、游玩 HUD（矿量 / 深度 / 层进度 / 限时 / 4 升级）、
// 暂停 / 设置 / 离线收益弹层、结算页、飘字与 toast。只负责 DOM；状态由 main.ts 注入。

import type { MineMode, MineTheme, UpgradeId } from '@games3d/kernel-idle-mine3d';
import type { GameOptions } from './options.js';

export type ScreenName = 'menu' | 'play' | 'result';
export type ModalKind = 'settings' | 'pause' | 'offline' | null;

export interface UIHooks {
  t: (key: string, params?: Record<string, string | number>) => string;
  lang: () => 'zh' | 'en';
  onAct: (act: string, el: HTMLElement) => void;
  onTap: (clientX: number, clientY: number) => void;
  assetUrl: (u: string) => string;
}

export interface MenuModel {
  mode: MineMode;
  theme: MineTheme;
  hasProgress: boolean;
  records: { bestDepth: string; bestOre: string; rushBest: string; dailyBest: string };
  gemUrls: Record<MineTheme, string>;
}

export interface UpgradeVM {
  id: UpgradeId;
  name: string;
  desc: string;
  lv: string;
  cost: string;
  affordable: boolean;
}

export interface HudModel {
  mode: MineMode;
  theme: MineTheme;
  oreText: string;
  rateText: string;
  totalText: string;
  depth: number;
  layerPct: number;
  layerLabel: string;
  timeLeft: number | null;
  timeText: string;
  critPct: number;
  autoTap: boolean;
  upgrades: UpgradeVM[];
}

export interface ResultVM {
  mode: MineMode;
  theme: MineTheme;
  kicker: string;
  title: string;
  stars: number;
  rows: { label: string; value: string }[];
  newBest: boolean;
  newBestLabel: string;
  canNext: boolean;
  won: boolean;
}

export interface OfflineVM {
  timeText: string;
  oreText: string;
  capped: boolean;
}

const MODES: readonly MineMode[] = ['mine', 'rush', 'daily'];
const THEMES: readonly MineTheme[] = ['crystal', 'gold', 'lava'];
const QUALITIES = ['auto', 'ultra', 'high', 'smooth'] as const;

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));
}

export class MineUI {
  readonly root: HTMLElement;
  private readonly hooks: UIHooks;
  private screen: ScreenName = 'menu';
  private modal: ModalKind = null;
  private paused = false;
  private settingsOpen = false;
  private toasts: HTMLElement[] = [];
  private toastTimer = 0;
  private lastHudKey = '';

  constructor(root: HTMLElement, hooks: UIHooks) {
    this.root = root;
    this.hooks = hooks;
    this.root.classList.add('im-ui');
    this.root.innerHTML = `
      <div class="im-screens">
        <section class="im-menu" data-screen="menu"></section>
        <section class="im-play" data-screen="play" hidden></section>
        <section class="im-result" data-screen="result" hidden></section>
      </div>
      <div class="im-float-layer" aria-hidden="true"></div>
      <div class="im-toast" role="status" aria-live="polite"></div>
      <div class="im-modal-host">${this.modalHostHTML()}</div>
    `;
    this.root.addEventListener('click', this.onClick);
    this.root.addEventListener('pointerdown', this.onPointerDown);
  }

  dispose(): void {
    this.root.removeEventListener('click', this.onClick);
    this.root.removeEventListener('pointerdown', this.onPointerDown);
    window.clearTimeout(this.toastTimer);
  }

  private onClick = (e: Event): void => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const el = target.closest('[data-act]') as HTMLElement | null;
    if (!el || !this.root.contains(el)) return;
    const act = el.dataset.act ?? '';
    if (!act) return;
    e.preventDefault();
    e.stopPropagation();
    this.hooks.onAct(act, el);
  };

  private onPointerDown = (e: PointerEvent): void => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const zone = target.closest('[data-tap-zone]') as HTMLElement | null;
    if (!zone) return;
    if (this.modal || this.paused) return;
    e.preventDefault();
    this.hooks.onTap(e.clientX, e.clientY);
  };

  // ------------------------------------------------------------------------- 屏幕

  screenName(): ScreenName {
    return this.screen;
  }

  modalKind(): ModalKind {
    return this.modal;
  }

  private showScreen(name: ScreenName): void {
    this.screen = name;
    this.root.dataset.screen = name;
    for (const sec of Array.from(this.root.querySelectorAll<HTMLElement>('[data-screen]'))) {
      sec.hidden = sec.dataset.screen !== name;
    }
  }

  // ------------------------------------------------------------------------- 主菜单

  renderMenu(model: MenuModel): void {
    const t = this.hooks.t;
    const modeCards = MODES.map((m) => {
      const active = m === model.mode;
      const short = m === 'mine' ? '' : `<span class="im-pill">${esc(t(`mode.${m}.short`))}</span>`;
      return `
        <button type="button" class="im-mode-card" data-act="pick-mode" data-mode="${m}" aria-pressed="${active}" data-active="${active}">
          <span class="im-mode-icon im-mode-icon-${m}" aria-hidden="true"></span>
          <span class="im-mode-text">
            <span class="im-mode-name">${esc(t(`mode.${m}.name`))}${short}</span>
            <span class="im-mode-desc">${esc(t(`mode.${m}.desc`))}</span>
          </span>
          <span class="im-check" aria-hidden="true"></span>
        </button>`;
    }).join('');
    const themeCards = THEMES.map((th) => {
      const active = th === model.theme;
      const locked = model.mode === 'daily' && active;
      return `
        <button type="button" class="im-theme-card" data-act="pick-theme" data-theme="${th}" aria-pressed="${active}" data-active="${active}" ${locked ? 'disabled' : ''} style="--gem:url('${esc(model.gemUrls[th])}')">
          <span class="im-theme-img" aria-hidden="true"></span>
          <span class="im-theme-name">${esc(t(`theme.${th}.name`))}</span>
          <span class="im-theme-sub"${model.mode === 'daily' ? '' : ' hidden'}>${esc(locked ? t('mode.daily.short') : '')}</span>
          <span class="im-check" aria-hidden="true"></span>
        </button>`;
    }).join('');
    const startLabel = model.mode === 'mine' && model.hasProgress ? t('menu.continue') : t('menu.start');
    const rec = model.records;
    const html = `
      <div class="im-menu-scrim"></div>
      <header class="im-top-actions">
        <button type="button" class="im-icon-btn" data-act="settings" aria-label="${esc(t('menu.settings'))}"><span class="im-ico im-ico-gear" aria-hidden="true"></span></button>
        <button type="button" class="im-icon-btn" data-act="fullscreen" aria-label="${esc(t('menu.fullscreen'))}"><span class="im-ico im-ico-fs" aria-hidden="true"></span></button>
      </header>
      <div class="im-menu-body">
        <div class="im-brand">
          <div class="im-brand-kicker">${esc(t('brand.sub'))}</div>
          <h1 class="im-brand-title">${esc(t('brand.title'))}</h1>
          <div class="im-brand-tag">${esc(t('menu.tagline'))}</div>
        </div>
        <div class="im-records" aria-label="${esc(t('menu.bestOre'))}">
          <div class="im-record"><span class="im-record-k">${esc(t('menu.bestDepth'))}</span><span class="im-record-v">${esc(rec.bestDepth)}</span></div>
          <div class="im-record"><span class="im-record-k">${esc(t('menu.bestOre'))}</span><span class="im-record-v">${esc(rec.bestOre)}</span></div>
          <div class="im-record"><span class="im-record-k">${esc(t('menu.rushBest'))}</span><span class="im-record-v">${esc(rec.rushBest)}</span></div>
          <div class="im-record"><span class="im-record-k">${esc(t('menu.dailyBest'))}</span><span class="im-record-v">${esc(rec.dailyBest)}</span></div>
        </div>
        <div class="im-menu-section">
          <div class="im-section-title">${esc(t('menu.mode'))}</div>
          <div class="im-modes" role="group" aria-label="${esc(t('menu.mode'))}">${modeCards}</div>
        </div>
        <div class="im-menu-section">
          <div class="im-section-title">${esc(t('menu.theme'))}</div>
          <div class="im-themes" role="group" aria-label="${esc(t('menu.theme'))}">${themeCards}</div>
        </div>
        <div class="im-menu-foot">
          <button type="button" class="im-btn im-btn-primary im-btn-start" data-act="start">
            <span class="im-btn-glow" aria-hidden="true"></span>
            <span class="im-btn-label">${esc(startLabel)}</span>
          </button>
          <div class="im-menu-note">${esc(t('menu.footer'))}</div>
        </div>
      </div>
    `;
    const sec = this.root.querySelector<HTMLElement>('.im-menu');
    if (sec) sec.innerHTML = html;
    this.showScreen('menu');
  }

  // ------------------------------------------------------------------------- 游玩 HUD

  renderPlayShell(): void {
    const t = this.hooks.t;
    const up = (id: UpgradeId) => `
      <button type="button" class="im-up" data-act="buy" data-up="${id}" data-affordable="false">
        <span class="im-up-icon im-up-icon-${id}" aria-hidden="true"></span>
        <span class="im-up-main">
          <span class="im-up-name">${esc(t(`up.${id}.name`))}</span>
          <span class="im-up-desc">${esc(t(`up.${id}.desc`))}</span>
        </span>
        <span class="im-up-side">
          <span class="im-up-lv" data-up-lv="${id}">Lv.0</span>
          <span class="im-up-cost" data-up-cost="${id}">0</span>
        </span>
      </button>`;
    const sec = this.root.querySelector<HTMLElement>('.im-play');
    if (!sec) return;
    sec.innerHTML = `
      <div class="im-tap-zone" data-tap-zone="1" role="button" aria-label="${esc(t('a11y.vein'))}"></div>
      <div class="im-hud">
        <div class="im-hud-top">
          <button type="button" class="im-icon-btn im-pause-btn" data-act="pause" aria-label="${esc(t('hud.pause'))}"><span class="im-ico im-ico-pause" aria-hidden="true"></span></button>
          <div class="im-hud-mode"><span data-hud-mode>${esc(t('hud.mine'))}</span></div>
          <div class="im-hud-ore">
            <span class="im-ore-label">${esc(t('hud.ore'))}</span>
            <span class="im-ore-count" data-hud-ore>0</span>
            <span class="im-ore-rate" data-hud-rate>+0/s</span>
          </div>
        </div>
        <div class="im-hud-sub">
          <div class="im-depth">
            <span class="im-depth-label">${esc(t('hud.depth'))}</span>
            <span class="im-depth-val" data-hud-depth>1</span>
            <span class="im-depth-unit">${esc(t('result.depthUnit'))}</span>
          </div>
          <div class="im-timer" data-hud-time-wrap hidden>
            <span class="im-timer-label">${esc(t('hud.time'))}</span>
            <span class="im-timer-val" data-hud-time>60</span>
          </div>
          <div class="im-total">${esc(t('hud.total'))} <span data-hud-total>0</span></div>
        </div>
        <div class="im-progress-wrap">
          <div class="im-progress-meta"><span>${esc(t('hud.layerProgress'))}</span><span data-hud-progress-label>0 / 60</span></div>
          <div class="im-progress"><span class="im-progress-fill" data-hud-fill></span></div>
        </div>
      </div>
      <div class="im-fx-crit-badge" data-hud-crit hidden></div>
      <div class="im-tap-hint" data-hud-hint>${esc(t('hint.tap'))}</div>
      <div class="im-upgrades" role="group" aria-label="${esc(t('up.title'))}">
        ${up('pick')}${up('miner')}${up('cart')}${up('lamp')}
      </div>
    `;
    this.lastHudKey = '';
    this.showScreen('play');
  }

  private modalHostHTML(): string {
    const t = this.hooks.t;
    return `
      <div class="im-modal" data-modal="pause" hidden>
        <div class="im-modal-card im-pause-card" role="dialog" aria-modal="true">
          <div class="im-modal-badge im-badge-pause" aria-hidden="true"></div>
          <h2 class="im-modal-title">${esc(t('pause.title'))}</h2>
          <p class="im-modal-sub">${esc(t('pause.saved'))}</p>
          <div class="im-modal-actions">
            <button type="button" class="im-btn im-btn-primary" data-act="resume">${esc(t('pause.resume'))}</button>
            <button type="button" class="im-btn" data-act="restart">${esc(t('pause.restart'))}</button>
            <button type="button" class="im-btn" data-act="open-settings">${esc(t('pause.settings'))}</button>
            <button type="button" class="im-btn im-btn-ghost" data-act="quit">${esc(t('pause.quit'))}</button>
          </div>
        </div>
      </div>
      <div class="im-modal" data-modal="settings" hidden>
        <div class="im-modal-card im-settings-card" role="dialog" aria-modal="true">
          <h2 class="im-modal-title">${esc(t('settings.title'))}</h2>
          <div class="im-set-row">
            <span class="im-set-label">${esc(t('settings.lang'))}</span>
            <div class="im-seg" role="group">
              <button type="button" class="im-seg-btn" data-act="set-lang" data-value="zh">${esc(t('settings.lang.zh'))}</button>
              <button type="button" class="im-seg-btn" data-act="set-lang" data-value="en">${esc(t('settings.lang.en'))}</button>
            </div>
          </div>
          <div class="im-set-row im-set-col">
            <span class="im-set-label">${esc(t('settings.quality'))}</span>
            <div class="im-seg im-seg-4" role="group">
              ${QUALITIES.map((q) => `<button type="button" class="im-seg-btn" data-act="set-quality" data-value="${q}">${esc(t(`settings.quality.${q}`))}</button>`).join('')}
            </div>
          </div>
          <div class="im-set-row">
            <span class="im-set-label">${esc(t('settings.sound'))}</span>
            <button type="button" class="im-switch" data-act="toggle-sound" data-on="true"><span class="im-switch-knob"></span></button>
          </div>
          <div class="im-set-row">
            <span class="im-set-label">${esc(t('settings.haptics'))}</span>
            <button type="button" class="im-switch" data-act="toggle-haptics" data-on="true"><span class="im-switch-knob"></span></button>
          </div>
          <div class="im-set-row">
            <span class="im-set-label">${esc(t('settings.autoTap'))}<small class="im-set-hint">${esc(t('settings.autoTapHint'))}</small></span>
            <button type="button" class="im-switch" data-act="toggle-autotap" data-on="false"><span class="im-switch-knob"></span></button>
          </div>
          <div class="im-set-row">
            <span class="im-set-label">${esc(t('settings.volume'))}</span>
            <input class="im-range" type="range" min="0" max="100" step="1" value="80" data-set="volume" aria-label="${esc(t('settings.volume'))}" />
          </div>
          <div class="im-modal-actions">
            <button type="button" class="im-btn im-btn-primary" data-act="close-modal">${esc(t('settings.close'))}</button>
          </div>
        </div>
      </div>
      <div class="im-modal" data-modal="offline" hidden>
        <div class="im-modal-card im-offline-card">
          <div class="im-offline-icon" aria-hidden="true"></div>
          <h2 class="im-modal-title">${esc(t('offline.title'))}</h2>
          <p class="im-modal-sub" data-offline-desc></p>
          <div class="im-offline-amount" data-offline-amount>+0</div>
          <div class="im-offline-label">${esc(t('offline.earned'))}</div>
          <div class="im-modal-actions">
            <button type="button" class="im-btn im-btn-primary" data-act="claim-offline">${esc(t('offline.claim'))}</button>
          </div>
        </div>
      </div>
    `;
  }

  updateHud(m: HudModel): void {
    const sec = this.root.querySelector<HTMLElement>('.im-play');
    if (!sec) return;
    const key = [
      m.mode, m.theme, m.oreText, m.rateText, m.totalText, m.depth, Math.round(m.layerPct * 100), m.layerLabel,
      m.timeLeft === null ? 'x' : Math.ceil(m.timeLeft), m.critPct, m.autoTap,
      m.upgrades.map((u) => `${u.lv}:${u.cost}:${u.affordable ? 1 : 0}:${u.desc}`).join(','),
    ].join('|');
    if (key === this.lastHudKey) return;
    this.lastHudKey = key;
    const q = <T extends HTMLElement>(sel: string) => sec.querySelector<T>(sel);
    const t = this.hooks.t;
    const setText = (sel: string, v: string) => { const el = q(sel); if (el && el.textContent !== v) el.textContent = v; };
    setText('[data-hud-mode]', t(m.mode === 'mine' ? 'hud.mine' : m.mode === 'rush' ? 'hud.rush' : 'hud.daily'));
    setText('[data-hud-ore]', m.oreText);
    setText('[data-hud-rate]', `${m.rateText}${t('hud.perSec')}`);
    setText('[data-hud-depth]', String(m.depth));
    setText('[data-hud-total]', m.totalText);
    setText('[data-hud-progress-label]', m.layerLabel);
    const fill = q('[data-hud-fill]');
    if (fill) fill.style.width = `${Math.max(0, Math.min(100, m.layerPct * 100)).toFixed(1)}%`;
    const tw = q('[data-hud-time-wrap]');
    if (tw) tw.hidden = m.timeLeft === null;
    setText('[data-hud-time]', m.timeText);
    const twEl = q<HTMLElement>('[data-hud-time-wrap]');
    if (twEl) twEl.dataset.urgent = m.timeLeft !== null && m.timeLeft <= 10 ? '1' : '0';
    const badge = q<HTMLElement>('[data-hud-crit]');
    if (badge) {
      badge.hidden = false;
      badge.textContent = `${t('hud.crit')} · ${Math.round(m.critPct * 100)}%`;
    }
    const hint = q<HTMLElement>('[data-hud-hint]');
    if (hint) hint.textContent = m.autoTap ? t('hint.tapAuto') : t('hint.tap');
    for (const u of m.upgrades) {
      const btn = sec.querySelector<HTMLElement>(`[data-act="buy"][data-up="${u.id}"]`);
      if (!btn) continue;
      btn.dataset.affordable = u.affordable ? 'true' : 'false';
      const name = btn.querySelector<HTMLElement>('.im-up-name');
      if (name && name.textContent !== u.name) name.textContent = u.name;
      const desc = btn.querySelector<HTMLElement>('.im-up-desc');
      if (desc && desc.textContent !== u.desc) desc.textContent = u.desc;
      const lv = btn.querySelector<HTMLElement>('[data-up-lv]');
      if (lv && lv.textContent !== u.lv) lv.textContent = u.lv;
      const cost = btn.querySelector<HTMLElement>('[data-up-cost]');
      if (cost && cost.textContent !== u.cost) cost.textContent = u.cost;
    }
  }

  pulseUpgradeDeny(id: UpgradeId): void {
    const btn = this.root.querySelector<HTMLElement>(`.im-play [data-act="buy"][data-up="${id}"]`);
    if (!btn) return;
    btn.classList.remove('is-deny');
    void btn.offsetWidth;
    btn.classList.add('is-deny');
  }

  // ------------------------------------------------------------------------- 飘字 / toast

  floatText(x: number, y: number, text: string, kind: 'normal' | 'crit' | 'bonus' | 'mine' = 'normal'): void {
    const layer = this.root.querySelector<HTMLElement>('.im-float-layer');
    if (!layer) return;
    const span = document.createElement('span');
    span.className = `im-float im-float-${kind}`;
    span.textContent = text;
    span.style.left = `${x}px`;
    span.style.top = `${y}px`;
    layer.appendChild(span);
    while (layer.childElementCount > 28) layer.firstElementChild?.remove();
    window.setTimeout(() => span.remove(), 820);
  }

  toast(text: string, kind: 'info' | 'warn' | 'ok' = 'info'): void {
    const el = this.root.querySelector<HTMLElement>('.im-toast');
    if (!el) return;
    el.textContent = text;
    el.dataset.kind = kind;
    el.classList.add('is-show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('is-show'), 1900);
  }

  // ------------------------------------------------------------------------- 弹层

  openModal(kind: Exclude<ModalKind, null>): void {
    this.modal = kind;
    for (const m of Array.from(this.root.querySelectorAll<HTMLElement>('[data-modal]'))) {
      m.hidden = m.dataset.modal !== kind;
    }
    this.root.dataset.modal = kind;
  }

  closeModal(): void {
    this.modal = null;
    for (const m of Array.from(this.root.querySelectorAll<HTMLElement>('[data-modal]'))) m.hidden = true;
    delete this.root.dataset.modal;
  }

  setPaused(on: boolean): void {
    this.paused = on;
    this.root.dataset.paused = on ? '1' : '0';
    if (on) this.openModal('pause');
    else if (this.modal === 'pause') this.closeModal();
  }

  updateSettings(opts: GameOptions): void {
    const host = this.root.querySelector<HTMLElement>('.im-modal[data-modal="settings"]');
    if (!host) return;
    for (const b of Array.from(host.querySelectorAll<HTMLElement>('[data-act="set-lang"]'))) {
      b.dataset.active = b.dataset.value === opts.lang ? 'true' : 'false';
    }
    for (const b of Array.from(host.querySelectorAll<HTMLElement>('[data-act="set-quality"]'))) {
      b.dataset.active = b.dataset.value === opts.quality ? 'true' : 'false';
    }
    const sw = (act: string, on: boolean) => {
      const el = host.querySelector<HTMLElement>(`[data-act="${act}"]`);
      if (el) {
        el.dataset.on = on ? 'true' : 'false';
        el.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    };
    sw('toggle-sound', opts.sound);
    sw('toggle-haptics', opts.haptics);
    sw('toggle-autotap', opts.autoTap);
    const range = host.querySelector<HTMLInputElement>('input[data-set="volume"]');
    if (range) range.value = String(Math.round(opts.volume * 100));
  }

  // ------------------------------------------------------------------------- 离线收益

  showOffline(vm: OfflineVM): void {
    const host = this.root.querySelector<HTMLElement>('.im-modal[data-modal="offline"]');
    if (!host) return;
    const t = this.hooks.t;
    const desc = host.querySelector<HTMLElement>('[data-offline-desc]');
    if (desc) desc.textContent = t('offline.desc', { time: vm.timeText }) + (vm.capped ? ` ${t('offline.capped')}` : '');
    const amt = host.querySelector<HTMLElement>('[data-offline-amount]');
    if (amt) amt.textContent = t('offline.ore', { n: vm.oreText });
    this.lastHudKey = '';
    this.openModal('offline');
  }

  // ------------------------------------------------------------------------- 结算

  showResult(vm: ResultVM): void {
    const t = this.hooks.t;
    const stars = [0, 1, 2].map((i) => `<span class="im-star" data-on="${i < vm.stars ? '1' : '0'}" aria-hidden="true"></span>`).join('');
    const rows = vm.rows.map((r) => `<div class="im-res-row"><span class="im-res-k">${esc(r.label)}</span><span class="im-res-v">${esc(r.value)}</span></div>`).join('');
    const sec = this.root.querySelector<HTMLElement>('.im-result');
    if (!sec) return;
    sec.dataset.won = vm.won ? '1' : '0';
    sec.dataset.mode = vm.mode;
    sec.dataset.theme = vm.theme;
    sec.innerHTML = `
      <div class="im-result-scrim"></div>
      <div class="im-result-card" role="dialog" aria-modal="true">
        <div class="im-res-kicker" data-res-kicker>${esc(vm.kicker)}</div>
        <h2 class="im-res-title" data-res-title>${esc(vm.title)}</h2>
        <div class="im-res-stars" data-res-stars aria-label="${esc(t('a11y.stars', { n: vm.stars }))}">${stars}</div>
        ${vm.newBest ? `<div class="im-res-new" data-res-new>★ ${esc(vm.newBestLabel)}</div>` : ''}
        <div class="im-res-rows" data-res-rows>${rows}</div>
        <div class="im-res-actions" data-res-actions>
          ${vm.canNext ? `<button type="button" class="im-btn im-btn-primary" data-act="next">${esc(t('result.next'))}</button>` : ''}
          <button type="button" class="im-btn ${vm.canNext ? '' : 'im-btn-primary'}" data-act="again">${esc(t('result.again'))}</button>
          <button type="button" class="im-btn im-btn-ghost" data-act="menu">${esc(t('result.menu'))}</button>
        </div>
      </div>
    `;
    this.showScreen('result');
  }
}