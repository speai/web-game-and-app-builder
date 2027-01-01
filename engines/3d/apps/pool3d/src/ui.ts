// pool3d UI 层：主菜单 / HUD / 暂停 / 结算 / 设置 / 玩法 / 关于 + Toast。
// 纯 DOM（pointer-events 只落在控件上），3D 台面拖动区域由 main.ts 在 #stage 上处理。

import type { PoolMode, ThemeId } from '@games3d/kernel-pool3d';
import { translate } from './i18n.js';
import type { GameOptions, GuideSetting, Lang, ProgressRecord, QualitySetting } from './options.js';

export type ModalKind = 'none' | 'pause' | 'result' | 'settings' | 'howto' | 'credits';

export interface MenuVM {
  lang: Lang;
  theme: ThemeId;
  progress: ProgressRecord;
  options: GameOptions;
  dateKey: string;
  isFullscreen: boolean;
}

export interface HudVM {
  lang: Lang;
  mode: PoolMode;
  theme: ThemeId;
  shotsLeft: number;
  shotCount: number;
  maxShots: number;
  score: number;
  streak: number;
  pocketedCount: number;
  totalBalls: number;
  timeLeftSec: number;
  timerTotalSec: number;
  power: number;
  aiming: boolean;
  autoMode: boolean;
  guideMode: GuideSetting;
}

export interface PauseVM {
  lang: Lang;
  mode: PoolMode;
  theme: ThemeId;
  score: number;
  pocketedCount: number;
}

export interface ResultVM {
  lang: Lang;
  mode: PoolMode;
  theme: ThemeId;
  won: boolean;
  stars: number;
  score: number;
  ballsPocketed: number;
  shotsUsed: number;
  maxShots: number;
  bestStreak: number;
  newBest: boolean;
  dateKey: string;
  timedSeconds: number;
}

const ICON_PAUSE = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.4" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1.4" fill="currentColor"/></svg>';
const ICON_HINT = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const ICON_SHOOT = '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><circle cx="16" cy="16" r="11" fill="currentColor"/><path d="M11.5 10.5l10 5.5-10 5.5z" fill="#1a1108"/></svg>';
const ICON_AUTO = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M7 5.5l11 6.5-11 6.5z" fill="currentColor"/><rect x="19" y="5.5" width="2.2" height="13" rx="1" fill="currentColor"/></svg>';
const ICON_FS = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
}

export const THEME_ORDER: readonly ThemeId[] = ['classic', 'neon', 'royal'];

export class AppUI {
  private readonly root: HTMLElement;
  private readonly onAct: (act: string, val?: string, id?: string) => void;
  private readonly base: HTMLElement;
  private readonly menuLayer: HTMLElement;
  private readonly hudLayer: HTMLElement;
  private readonly modalLayer: HTMLElement;
  private readonly toastLayer: HTMLElement;
  private modal: ModalKind = 'none';
  private toastTimer = 0;
  private hudBuilt = false;
  private hudCache: Record<string, string> = {};
  private powerEl: HTMLInputElement | null = null;
  private powerDragging = false;
  private settingsFrom: 'menu' | 'pause' | 'none' = 'none';

  constructor(root: HTMLElement, onAct: (act: string, val?: string, id?: string) => void) {
    this.root = root;
    this.onAct = onAct;
    this.base = document.createElement('div');
    this.base.className = 'pool-ui';
    this.menuLayer = document.createElement('div');
    this.menuLayer.className = 'pool-menu-layer';
    this.hudLayer = document.createElement('div');
    this.hudLayer.className = 'pool-hud-layer';
    this.modalLayer = document.createElement('div');
    this.modalLayer.className = 'pool-modal-layer';
    this.toastLayer = document.createElement('div');
    this.toastLayer.className = 'pool-toast-layer';
    this.toastLayer.setAttribute('aria-live', 'polite');
    this.base.append(this.menuLayer, this.hudLayer, this.modalLayer, this.toastLayer);
    this.root.appendChild(this.base);

    this.base.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement | null)?.closest?.('[data-act]') as HTMLElement | null;
      if (!el) return;
      const act = el.dataset.act;
      if (!act) return;
      if (el.hasAttribute('data-modal-backdrop')) {
        if (this.modal === 'pause' || this.modal === 'settings' || this.modal === 'howto' || this.modal === 'credits') {
          e.stopPropagation();
          this.onAct('modal-close');
        }
        return;
      }
      e.stopPropagation();
      this.onAct(act, el.dataset.val, el.dataset.id);
    });
    this.base.addEventListener(
      'pointerdown',
      (e) => {
        const t = e.target as HTMLElement | null;
        if (t && t.id === 'pool-power') this.powerDragging = true;
      },
      { passive: true },
    );
    window.addEventListener(
      'pointerup',
      () => {
        this.powerDragging = false;
      },
      { passive: true },
    );
    this.base.addEventListener('input', (e) => {
      const t = e.target as HTMLInputElement | null;
      if (t && t.id === 'pool-power') this.onAct('power', t.value);
    });
  }

  modalKind(): ModalKind {
    return this.modal;
  }

  isModalOpen(): boolean {
    return this.modal !== 'none';
  }

  isSettingsFromModal(): boolean {
    return this.settingsFrom === 'menu' || this.settingsFrom === 'pause';
  }

  private setModal(kind: ModalKind, html = '', cls = ''): void {
    this.modal = kind;
    if (kind === 'none') {
      this.modalLayer.innerHTML = '';
      this.modalLayer.dataset.open = '0';
      return;
    }
    this.modalLayer.dataset.open = '1';
    this.modalLayer.dataset.kind = kind;
    this.modalLayer.innerHTML = `<div class="pool-modal-backdrop" data-act="modal-back" data-modal-backdrop="1"></div><section class="pool-modal pool-modal-${kind} ${cls}" role="dialog" aria-modal="true" tabindex="-1">${html}</section>`;
    const panel = this.modalLayer.querySelector('.pool-modal') as HTMLElement | null;
    panel?.focus({ preventScroll: true });
  }

  closeModal(): void {
    this.setModal('none');
  }

  hideMenu(): void {
    this.menuLayer.innerHTML = '';
    this.menuLayer.dataset.show = '0';
  }

  renderMenu(vm: MenuVM): void {
    const t = (k: string, p?: Record<string, string | number>): string => translate(vm.lang, k, p);
    this.hudLayer.innerHTML = '';
    this.hudBuilt = false;
    this.hudCache = {};
    this.powerEl = null;
    const themeBtn = (id: ThemeId): string => {
      const active = vm.theme === id;
      return `<button class="pool-theme-pill${active ? ' is-active' : ''}" data-act="theme" data-val="${id}" role="tab" aria-selected="${active ? 'true' : 'false'}" aria-label="${esc(t(`theme.${id}`))}">
        <span class="pool-theme-dot pool-theme-dot-${id}"></span>
        <span class="pool-theme-name">${esc(t(`theme.${id}`))}</span>
      </button>`;
    };
    const best = vm.progress.clear;
    const bestLine = best && best.plays > 0 ? `<b>${best.stars > 0 ? '★'.repeat(best.stars) + '☆'.repeat(3 - best.stars) : '—'}</b><span>${best.score} 分</span>` : `<span>${esc(t('menu.bestNone'))}</span>`;
    const dailyToday = vm.progress.daily.dateKey === vm.dateKey && vm.progress.daily.plays > 0 ? ` · ${esc(t('menu.dailyLine', { score: vm.progress.daily.score }))}` : '';
    this.menuLayer.dataset.show = '1';
    this.menuLayer.innerHTML = `
      <div class="pool-menu pool-theme-${vm.theme}">
        <div class="pool-menu-inner">
          <header class="pool-brand">
            <div class="pool-kicker">${esc(t('brand.kicker'))}</div>
            <h1 class="pool-title">${esc(t('brand.title'))}</h1>
            <div class="pool-sub">${esc(t('brand.sub'))}</div>
            <p class="pool-tagline">${esc(t('brand.tagline'))}</p>
          </header>
          <div class="pool-menu-spacer"></div>
          <section class="pool-menu-deck">
            <div class="pool-theme-row" role="tablist" aria-label="Theme">${THEME_ORDER.map(themeBtn).join('')}</div>
            <div class="pool-menu-best"><span class="pool-best-label">${esc(t('menu.best'))}</span><span class="pool-best-val">${bestLine}</span></div>
            <button class="pool-cta" data-act="start" data-val="clear">
              <span class="pool-cta-main">${esc(t('menu.start'))}</span>
              <span class="pool-cta-sub">${esc(t('mode.clear.desc', { n: vm.options.shotLimit }))}</span>
            </button>
            <div class="pool-menu-grid">
              <button class="pool-cta pool-cta-soft" data-act="start" data-val="timed">
                <span class="pool-cta-main">${esc(t('menu.timed'))}</span>
                <span class="pool-cta-sub">${esc(t('mode.timed.desc', { n: vm.options.timedSeconds }))}</span>
              </button>
              <button class="pool-cta pool-cta-soft" data-act="start" data-val="daily">
                <span class="pool-cta-main">${esc(t('menu.daily'))}</span>
                <span class="pool-cta-sub">${esc(t('mode.daily.desc', { date: vm.dateKey.slice(5) }))}${dailyToday}</span>
              </button>
            </div>
            <div class="pool-menu-util">
              <button class="pool-util-btn" data-act="howto">${esc(t('menu.howto'))}</button>
              <button class="pool-util-btn" data-act="settings">${esc(t('menu.settings'))}</button>
              <button class="pool-util-btn" data-act="fullscreen">${esc(t('menu.fullscreen'))}</button>
              <button class="pool-util-btn" data-act="credits">${esc(t('mode.timed')) === '' ? '' : 'ⓘ'}</button>
            </div>
          </section>
        </div>
      </div>`;
  }

  private buildHud(vm: HudVM): void {
    const t = (k: string, p?: Record<string, string | number>): string => translate(vm.lang, k, p);
    const timed = vm.mode === 'timed';
    this.hudLayer.innerHTML = `
      <div class="pool-hud pool-theme-${vm.theme}" data-mode="${vm.mode}">
        <header class="pool-topbar">
          <div class="pool-top-left">
            <span class="pool-chip pool-chip-mode">${esc(t(`mode.${vm.mode}`))}</span>
            <span class="pool-chip pool-chip-theme">${esc(t(`theme.${vm.theme}`))}</span>
          </div>
          <div class="pool-top-center">
            <div class="pool-main-stat">
              <b id="pool-shots">${timed ? '--' : vm.shotsLeft}</b>
              <span id="pool-main-label">${esc(timed ? t('hud.time') : t('hud.shots'))}</span>
            </div>
          </div>
          <div class="pool-top-right">
            <div class="pool-score-box"><span>${esc(t('hud.score'))}</span><b id="pool-score">${vm.score}</b></div>
            <button class="pool-icon-btn" data-act="pause" aria-label="${esc(t('hud.pause'))}">${ICON_PAUSE}</button>
          </div>
        </header>
        <div class="pool-subhud">
          <span class="pool-sub-item" id="pool-shotno">${esc(t('hud.shotNo', { n: vm.shotCount + 1 }))}</span>
          <span class="pool-sub-item" id="pool-balls">${esc(t('hud.balls'))} 0/${vm.totalBalls}</span>
          <span class="pool-sub-item pool-streak" id="pool-streak" hidden>${esc(t('hud.streak'))} ×2</span>
        </div>
        <footer class="pool-deck">
          <div class="pool-power-box">
            <div class="pool-power-head"><span>${esc(t('hud.powerTitle'))}</span><b id="pool-power-pct">${Math.round(vm.power * 100)}%</b></div>
            <div class="pool-power-track">
              <input id="pool-power" class="pool-range" type="range" min="8" max="100" step="1" value="${Math.round(vm.power * 100)}" aria-label="${esc(t('hud.power'))}" />
            </div>
            <div class="pool-power-scale"><span>轻</span><span>中</span><span>满</span></div>
          </div>
          <div class="pool-deck-actions">
            <button class="pool-act pool-act-side" data-act="hint" aria-label="${esc(t('hud.hint'))}"><span class="pool-act-ico">${ICON_HINT}</span><span class="pool-act-label">${esc(t('hud.hint'))}</span></button>
            <button class="pool-act pool-act-shoot" data-act="shoot" aria-label="${esc(t('hud.shoot'))}"><span class="pool-act-ico">${ICON_SHOOT}</span><b>${esc(t('hud.shoot'))}</b></button>
            <button class="pool-act pool-act-side" data-act="auto" aria-label="${esc(t('hud.auto'))}"><span class="pool-act-ico">${ICON_AUTO}</span><span class="pool-act-label" id="pool-auto-label">${esc(t('hud.auto'))}</span></button>
          </div>
        </footer>
        <div class="pool-aim-tip" id="pool-aim-tip">${esc(t('hud.aimHint'))}</div>
      </div>`;
    this.hudBuilt = true;
    this.hudCache = {};
    this.powerEl = this.hudLayer.querySelector('#pool-power') as HTMLInputElement | null;
  }

  private setText(id: string, text: string): void {
    const key = `t:${id}`;
    if (this.hudCache[key] === text) return;
    this.hudCache[key] = text;
    const el = this.hudLayer.querySelector(`#${id}`);
    if (el) el.textContent = text;
  }

  updateHud(vm: HudVM): void {
    if (!this.hudBuilt) this.buildHud(vm);
    const t = (k: string, p?: Record<string, string | number>): string => translate(vm.lang, k, p);
    const timed = vm.mode === 'timed';
    if (timed) {
      const sec = Math.max(0, Math.ceil(vm.timeLeftSec));
      const mm = Math.floor(sec / 60);
      const ss = sec % 60;
      this.setText('pool-shots', `${mm}:${String(ss).padStart(2, '0')}`);
      this.setText('pool-main-label', t('hud.time'));
    } else {
      this.setText('pool-shots', String(Math.max(0, vm.shotsLeft)));
      this.setText('pool-main-label', t('hud.shots'));
    }
    this.setText('pool-score', String(vm.score));
    this.setText('pool-shotno', t('hud.shotNo', { n: vm.shotCount + 1 }));
    this.setText('pool-balls', `${t('hud.balls')} ${vm.pocketedCount}/${vm.totalBalls}`);
    const streakEl = this.hudLayer.querySelector('#pool-streak') as HTMLElement | null;
    if (streakEl) {
      const show = vm.streak >= 2;
      if (streakEl.hidden === show) streakEl.hidden = !show;
      if (show) this.setText('pool-streak', `${t('hud.streak')} ×${vm.streak}`);
    }
    const pct = Math.round(vm.power * 100);
    this.setText('pool-power-pct', `${pct}%`);
    if (this.powerEl && !this.powerDragging && Number(this.powerEl.value) !== pct) this.powerEl.value = String(pct);
    const pctVar = `${pct}%`;
    if (this.hudCache['powerVar'] !== pctVar) {
      this.hudCache['powerVar'] = pctVar;
      this.powerEl?.style.setProperty('--pool-pct', pctVar);
    }
    const autoLabel = vm.autoMode ? t('hud.autoOn') : t('hud.auto');
    this.setText('pool-auto-label', autoLabel);
    const autoBtn = this.hudLayer.querySelector('[data-act="auto"]') as HTMLElement | null;
    if (autoBtn) {
      const on = vm.autoMode ? '1' : '0';
      if (autoBtn.dataset.on !== on) autoBtn.dataset.on = on;
    }
    const shootBtn = this.hudLayer.querySelector('[data-act="shoot"]') as HTMLButtonElement | null;
    if (shootBtn) {
      const disabled = !vm.aiming;
      if (shootBtn.disabled !== disabled) shootBtn.disabled = disabled;
    }
    const tip = this.hudLayer.querySelector('#pool-aim-tip') as HTMLElement | null;
    if (tip) {
      const txt = !vm.aiming ? '' : vm.guideMode === 'off' ? t('hud.guideOff') : t('hud.aimHint');
      if (this.hudCache['tip'] !== txt) {
        this.hudCache['tip'] = txt;
        tip.textContent = txt;
        tip.hidden = txt === '';
      }
    }
  }

  showHud(show: boolean): void {
    this.hudLayer.style.display = show ? '' : 'none';
  }

  resetHudCache(): void {
    this.hudCache = {};
  }

  // ---- 暂停 ----
  renderPause(vm: PauseVM): void {
    const t = (k: string): string => translate(vm.lang, k);
    this.settingsFrom = 'none';
    this.setModal(
      'pause',
      `<h2 class="pool-modal-title">${esc(t('pause.title'))}</h2>
       <p class="pool-modal-sub">${esc(t('pause.sub'))}</p>
       <div class="pool-pause-stats">
         <div><span>${esc(t('hud.score'))}</span><b>${vm.score}</b></div>
         <div><span>${esc(t('hud.balls'))}</span><b>${vm.pocketedCount}/15</b></div>
       </div>
       <div class="pool-modal-actions">
         <button class="pool-btn-main" data-act="resume">${esc(t('pause.resume'))}</button>
         <button class="pool-btn-ghost" data-act="restart">${esc(t('pause.restart'))}</button>
         <button class="pool-btn-ghost" data-act="open-settings" data-val="pause">${esc(t('pause.settings'))}</button>
         <button class="pool-btn-ghost" data-act="to-menu">${esc(t('pause.menu'))}</button>
       </div>`,
    );
  }

  // ---- 结算 ----
  renderResult(vm: ResultVM): void {
    const t = (k: string): string => translate(vm.lang, k);
    const titleKey = vm.mode === 'timed' ? 'result.timedEnd' : vm.mode === 'daily' ? (vm.won ? 'result.dailyWin' : 'result.dailyLose') : vm.won ? 'result.clearWin' : 'result.clearLose';
    const stars = [0, 1, 2].map((i) => `<span class="pool-star${i < vm.stars ? ' is-on' : ''}">★</span>`).join('');
    const shotsLine = vm.mode === 'timed' ? `${vm.shotsUsed}` : `${vm.shotsUsed}/${vm.maxShots}`;
    this.setModal(
      'result',
      `<div class="pool-result-top">
         <div class="pool-result-mode">${esc(t(`mode.${vm.mode}`))} · ${esc(t(`theme.${vm.theme}`))}</div>
         <h2 class="pool-modal-title">${esc(t(titleKey))}</h2>
         <div class="pool-stars" aria-label="${esc(t('result.stars'))}">${stars}</div>
         ${vm.newBest ? `<div class="pool-newbest">${esc(t('result.newBest'))}</div>` : ''}
       </div>
       <div class="pool-result-score"><span>${esc(t('result.score'))}</span><b>${vm.score}</b></div>
       <div class="pool-result-grid">
         <div><span>${esc(t('result.balls'))}</span><b>${vm.ballsPocketed}/15</b></div>
         <div><span>${esc(t('result.shots'))}</span><b>${shotsLine}</b></div>
         <div><span>${esc(t('result.streak'))}</span><b>×${Math.max(1, vm.bestStreak)}</b></div>
       </div>
       <div class="pool-modal-actions">
         <button class="pool-btn-main" data-act="restart">${esc(t('result.playAgain'))}</button>
         <button class="pool-btn-ghost" data-act="to-menu">${esc(t('result.menu'))}</button>
       </div>`,
      vm.won ? 'is-win' : 'is-lose',
    );
  }

  // ---- 设置 ----
  renderSettings(vm: { lang: Lang; options: GameOptions; from: 'menu' | 'pause' }): void {
    const t = (k: string): string => translate(vm.lang, k);
    this.settingsFrom = vm.from;
    const seg = (act: string, current: string, items: Array<{ v: string; label: string }>): string =>
      `<div class="pool-seg" role="group">${items
        .map((it) => `<button class="pool-seg-btn${it.v === current ? ' is-on' : ''}" data-act="${act}" data-val="${it.v}">${esc(it.label)}</button>`)
        .join('')}</div>`;
    const q: QualitySetting = vm.options.quality;
    this.setModal(
      'settings',
      `<h2 class="pool-modal-title">${esc(t('settings.title'))}</h2>
       <div class="pool-set-row"><div class="pool-set-label">${esc(t('settings.quality'))}</div>${seg('quality', q, [
         { v: 'auto', label: t('settings.quality.auto') },
         { v: 'ultra', label: t('settings.quality.ultra') },
         { v: 'high', label: t('settings.quality.high') },
         { v: 'smooth', label: t('settings.quality.smooth') },
       ])}</div>
       <div class="pool-set-row"><div class="pool-set-label">${esc(t('settings.lang'))}</div>${seg('lang', vm.options.lang, [
         { v: 'zh', label: t('settings.lang.zh') },
         { v: 'en', label: t('settings.lang.en') },
       ])}</div>
       <div class="pool-set-row"><div class="pool-set-label">${esc(t('settings.guide'))}</div>${seg('guide', vm.options.guide, [
         { v: 'full', label: t('settings.guide.full') },
         { v: 'short', label: t('settings.guide.short') },
         { v: 'off', label: t('settings.guide.off') },
       ])}</div>
       <div class="pool-set-row"><div class="pool-set-label">${esc(t('settings.haptics'))}</div>${seg('haptics', vm.options.haptics ? '1' : '0', [
         { v: '1', label: t('settings.on') },
         { v: '0', label: t('settings.off') },
       ])}</div>
       <div class="pool-modal-actions">
         <button class="pool-btn-main" data-act="modal-close">${esc(t('settings.close'))}</button>
       </div>`,
      'pool-modal-settings',
    );
  }

  renderHowto(lang: Lang): void {
    const t = (k: string): string => translate(lang, k);
    const rows = ['howto.s1', 'howto.s2', 'howto.s3', 'howto.s4', 'howto.s5']
      .map((k, i) => `<li class="pool-howto-step"><span class="pool-step-no">${i + 1}</span><span>${esc(t(k))}</span></li>`)
      .join('');
    this.setModal(
      'howto',
      `<h2 class="pool-modal-title">${esc(t('howto.title'))}</h2>
       <ol class="pool-howto-list">${rows}</ol>
       <div class="pool-modal-actions"><button class="pool-btn-main" data-act="modal-close">${esc(t('howto.close'))}</button></div>`,
      'pool-modal-howto',
    );
  }

  renderCredits(lang: Lang): void {
    const t = (k: string): string => translate(lang, k);
    this.setModal(
      'credits',
      `<h2 class="pool-modal-title">${esc(t('credits.title'))}</h2>
       <p class="pool-credits-body">${esc(t('credits.body'))}</p>
       <div class="pool-modal-actions"><button class="pool-btn-main" data-act="modal-close">${esc(t('credits.close'))}</button></div>`,
      'pool-modal-credits',
    );
  }

  toast(msg: string, kind: 'info' | 'warn' | 'good' = 'info', ms = 1700): void {
    this.toastLayer.innerHTML = `<div class="pool-toast pool-toast-${kind}">${esc(msg)}</div>`;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastLayer.innerHTML = '';
      this.toastTimer = 0;
    }, ms);
  }

  modalEl(): HTMLElement | null {
    return this.modalLayer.querySelector('.pool-modal') as HTMLElement | null;
  }
}
