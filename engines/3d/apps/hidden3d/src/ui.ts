// hidden3d UI 层：主菜单（场景卡 / 模式 / 记录）、游玩 HUD（得分 / 计时 / 进度 / 清单 / 提示 / 放大镜）、
// 暂停 / 设置弹层、结算页、飘字与 toast。只负责 DOM；状态由 main.ts 注入。

import type { HiddenMode, SceneId } from '@games3d/kernel-hidden3d';
import { itemDef } from '@games3d/kernel-hidden3d';
import type { GameOptions } from './options.js';

export type ScreenName = 'menu' | 'play' | 'result';
export type ModalKind = 'settings' | 'pause' | null;

export interface UIHooks {
  t: (key: string, params?: Record<string, string | number>) => string;
  lang: () => 'zh' | 'en';
  onAct: (act: string, el: HTMLElement) => void;
  assetUrl: (u: string) => string;
}

export interface MenuModel {
  mode: HiddenMode;
  scene: SceneId;
  dailyScene: SceneId;
  records: { timed: string; zen: string; daily: string; found: string };
  muralUrls: Record<SceneId, string>;
}

export interface HudModel {
  mode: HiddenMode;
  sceneLabel: string;
  score: number;
  combo: number;
  timeLeft: number | null;
  timeText: string;
  elapsed: number;
  found: number;
  total: number;
  hintsLeft: number;
  hintCooldown: number;
  hintShow: number;
  magnifier: boolean;
  autoFind: boolean;
}

export interface ResultVM {
  mode: HiddenMode;
  scene: SceneId;
  kicker: string;
  title: string;
  stars: number;
  rows: { label: string; value: string }[];
  newBest: boolean;
  newBestLabel: string;
  canNext: boolean;
  won: boolean;
  reason: string;
}

export interface TargetVM {
  id: string;
  name: string;
  found: boolean;
}

const MODES: readonly HiddenMode[] = ['timed', 'zen', 'daily'];
const SCENES: readonly SceneId[] = ['attic', 'toys', 'sub'];
const QUALITIES = ['auto', 'ultra', 'high', 'smooth'] as const;

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));
}

export class HiddenUI {
  readonly root: HTMLElement;
  private readonly hooks: UIHooks;
  private screen: ScreenName = 'menu';
  private modal: ModalKind = null;
  private paused = false;
  private toasts: HTMLElement[] = [];
  private toastTimer = 0;
  private lastHudKey = '';
  private lastAria = '';

  constructor(root: HTMLElement, hooks: UIHooks) {
    this.root = root;
    this.hooks = hooks;
    this.root.classList.add('hd-ui');
    this.root.innerHTML = `
      <div class="hd-screens">
        <section class="hd-menu" data-screen="menu"></section>
        <section class="hd-play" data-screen="play" hidden></section>
        <section class="hd-result" data-screen="result" hidden></section>
      </div>
      <div class="hd-float-layer" aria-hidden="true"></div>
      <div class="hd-toast" role="status" aria-live="polite"></div>
      <div class="hd-aria" role="status" aria-live="polite" aria-atomic="true"></div>
      <div class="hd-modal-host">${this.modalHostHTML()}</div>
    `;
    this.root.addEventListener('click', this.onClick);
  }

  dispose(): void {
    this.root.removeEventListener('click', this.onClick);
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
    const sceneCards = SCENES.map((s) => {
      const active = s === model.scene;
      const locked = model.mode === 'daily' && active;
      const badge = model.mode === 'daily' && s === model.dailyScene
        ? `<span class="hd-scene-daily">${esc(t('scene.dailyLock'))}</span>`
        : '';
      return `
        <button type="button" class="hd-scene-card" data-act="pick-scene" data-scene="${s}" aria-pressed="${active}" data-active="${active}" data-locked="${locked ? '1' : '0'}" ${locked ? 'disabled' : ''} style="--mural:url('${esc(model.muralUrls[s])}')">
          <span class="hd-scene-img" aria-hidden="true"></span>
          <span class="hd-scene-shade" aria-hidden="true"></span>
          ${badge}
          <span class="hd-scene-text">
            <span class="hd-scene-name">${esc(t(`scene.${s}.name`))}</span>
            <span class="hd-scene-tag">${esc(t(`scene.${s}.tag`))}</span>
          </span>
          <span class="hd-check" aria-hidden="true"></span>
        </button>`;
    }).join('');
    const modePills = MODES.map((m) => {
      const active = m === model.mode;
      return `
        <button type="button" class="hd-mode-pill" data-act="pick-mode" data-mode="${m}" aria-pressed="${active}" data-active="${active}">
          <span class="hd-mode-name">${esc(t(`mode.${m}.name`))}</span>
          <span class="hd-mode-desc">${esc(t(`mode.${m}.desc`))}</span>
        </button>`;
    }).join('');
    const rec = model.records;
    const startLabel = model.mode === 'daily' ? t('menu.startDaily') : t('menu.start');
    const html = `
      <div class="hd-menu-scrim"></div>
      <header class="hd-top-actions">
        <button type="button" class="hd-icon-btn" data-act="settings" aria-label="${esc(t('menu.settings'))}"><span class="hd-ico hd-ico-gear" aria-hidden="true"></span></button>
        <button type="button" class="hd-icon-btn" data-act="fullscreen" aria-label="${esc(t('menu.fullscreen'))}"><span class="hd-ico hd-ico-fs" aria-hidden="true"></span></button>
      </header>
      <div class="hd-menu-body">
        <div class="hd-brand">
          <div class="hd-brand-kicker">${esc(t('brand.kicker'))}</div>
          <h1 class="hd-brand-title">${esc(t('brand.title'))}</h1>
          <div class="hd-brand-tag">${esc(t('menu.tagline'))}</div>
        </div>
        <div class="hd-menu-panel">
          <div class="hd-records" aria-label="${esc(t('rec.found'))}">
            <div class="hd-record"><span class="hd-record-k">${esc(t('rec.timed'))}</span><span class="hd-record-v" data-rec="timed">${esc(rec.timed)}</span></div>
            <div class="hd-record"><span class="hd-record-k">${esc(t('rec.zen'))}</span><span class="hd-record-v" data-rec="zen">${esc(rec.zen)}</span></div>
            <div class="hd-record"><span class="hd-record-k">${esc(t('rec.daily'))}</span><span class="hd-record-v" data-rec="daily">${esc(rec.daily)}</span></div>
            <div class="hd-record"><span class="hd-record-k">${esc(t('rec.found'))}</span><span class="hd-record-v" data-rec="found">${esc(rec.found)}</span></div>
          </div>
          <div class="hd-menu-section">
            <div class="hd-section-title">${esc(t('menu.scene'))}</div>
            <div class="hd-scenes" role="group" aria-label="${esc(t('menu.scene'))}">${sceneCards}</div>
          </div>
          <div class="hd-menu-section">
            <div class="hd-section-title">${esc(t('menu.mode'))}</div>
            <div class="hd-modes" role="group" aria-label="${esc(t('menu.mode'))}">${modePills}</div>
          </div>
          <div class="hd-menu-foot">
            <button type="button" class="hd-btn hd-btn-primary hd-btn-start" data-act="start">
              <span class="hd-btn-glow" aria-hidden="true"></span>
              <span class="hd-btn-label">${esc(startLabel)}</span>
            </button>
            <div class="hd-menu-note">${esc(t('menu.footer'))}</div>
          </div>
        </div>
      </div>
    `;
    const sec = this.root.querySelector<HTMLElement>('.hd-menu');
    if (sec) sec.innerHTML = html;
    this.showScreen('menu');
  }

  // ------------------------------------------------------------------------- 游玩 HUD

  renderPlayShell(): void {
    const t = this.hooks.t;
    const sec = this.root.querySelector<HTMLElement>('.hd-play');
    if (!sec) return;
    sec.innerHTML = `
      <div class="hd-hud" data-pick-pass="1">
        <div class="hd-hud-top">
          <button type="button" class="hd-icon-btn hd-pause-btn" data-act="pause" aria-label="${esc(t('hud.pause'))}"><span class="hd-ico hd-ico-pause" aria-hidden="true"></span></button>
          <div class="hd-hud-mode"><span data-hud-mode></span></div>
          <div class="hd-hud-score">
            <span class="hd-score-label">${esc(t('hud.score'))}</span>
            <span class="hd-score-val" data-hud-score>0</span>
            <span class="hd-combo" data-hud-combo hidden></span>
          </div>
        </div>
        <div class="hd-hud-sub">
          <div class="hd-timer" data-hud-time-wrap>
            <span class="hd-timer-label" data-hud-time-label>${esc(t('hud.time'))}</span>
            <span class="hd-timer-val" data-hud-time>90</span>
            <span class="hd-timer-unit">${esc(t('hud.unitSec'))}</span>
          </div>
          <div class="hd-progress-wrap">
            <div class="hd-progress-meta"><span>${esc(t('hud.found'))}</span><span data-hud-progress-label>0 / 7</span></div>
            <div class="hd-progress"><span class="hd-progress-fill" data-hud-fill></span></div>
          </div>
        </div>
      </div>
      <div class="hd-side-actions">
        <button type="button" class="hd-tool-btn" data-act="hint" data-hud-hint data-hint-state="ready">
          <span class="hd-tool-ico hd-ico-hint" aria-hidden="true"></span>
          <span class="hd-tool-label">${esc(t('hud.hint'))}</span>
          <span class="hd-tool-count" data-hud-hint-count>×3</span>
        </button>
        <button type="button" class="hd-tool-btn" data-act="toggle-magnifier" data-hud-mag data-on="false" aria-pressed="false">
          <span class="hd-tool-ico hd-ico-mag" aria-hidden="true"></span>
          <span class="hd-tool-label">${esc(t('hud.magnifier'))}</span>
        </button>
      </div>
      <div class="hd-targets">
        <div class="hd-targets-head"><span class="hd-targets-title" data-hud-list-title>${esc(t('hud.list'))}</span><span class="hd-targets-hint" data-hud-hintline>${esc(t('hint.tap'))}</span></div>
        <div class="hd-chip-row" data-hud-chips role="list"></div>
      </div>
    `;
    this.lastHudKey = '';
    this.showScreen('play');
  }

  /** 构建目标清单 chips（对局开始时调用一次）。 */
  renderTargets(targets: readonly TargetVM[], hintId: string | null = null): void {
    const host = this.root.querySelector<HTMLElement>('[data-hud-chips]');
    if (!host) return;
    host.innerHTML = targets.map((tg) => `
      <span class="hd-chip" role="listitem" data-chip="${esc(tg.id)}" data-found="${tg.found ? '1' : '0'}"${hintId === tg.id ? ' data-hint="1"' : ''}>
        <span class="hd-chip-dot" aria-hidden="true"></span>
        <span class="hd-chip-name">${esc(tg.name)}</span>
      </span>`).join('');
  }

  /** 同步 chip 找到状态与提示高亮。 */
  syncTargets(targets: readonly { id: string; found: boolean }[], hintId: string | null): void {
    for (const tg of targets) {
      const chip = this.root.querySelector<HTMLElement>(`[data-chip="${tg.id}"]`);
      if (!chip) continue;
      const f = tg.found ? '1' : '0';
      if (chip.dataset.found !== f) {
        chip.dataset.found = f;
        if (tg.found) {
          chip.classList.remove('is-pop');
          void chip.offsetWidth;
          chip.classList.add('is-pop');
        }
      }
      if (hintId === tg.id) chip.dataset.hint = '1';
      else delete chip.dataset.hint;
    }
  }

  private modalHostHTML(): string {
    const t = this.hooks.t;
    return `
      <div class="hd-modal" data-modal="pause" hidden>
        <div class="hd-modal-card hd-pause-card" role="dialog" aria-modal="true">
          <div class="hd-modal-badge hd-badge-pause" aria-hidden="true"></div>
          <h2 class="hd-modal-title">${esc(t('pause.title'))}</h2>
          <p class="hd-modal-sub">${esc(t('pause.sub'))}</p>
          <div class="hd-modal-actions">
            <button type="button" class="hd-btn hd-btn-primary" data-act="resume">${esc(t('pause.resume'))}</button>
            <button type="button" class="hd-btn" data-act="restart">${esc(t('pause.restart'))}</button>
            <button type="button" class="hd-btn" data-act="open-settings">${esc(t('pause.settings'))}</button>
            <button type="button" class="hd-btn hd-btn-ghost" data-act="quit">${esc(t('pause.quit'))}</button>
          </div>
        </div>
      </div>
      <div class="hd-modal" data-modal="settings" hidden>
        <div class="hd-modal-card hd-settings-card" role="dialog" aria-modal="true">
          <h2 class="hd-modal-title">${esc(t('settings.title'))}</h2>
          <div class="hd-set-row">
            <span class="hd-set-label">${esc(t('settings.lang'))}</span>
            <div class="hd-seg" role="group">
              <button type="button" class="hd-seg-btn" data-act="set-lang" data-value="zh">${esc(t('settings.lang.zh'))}</button>
              <button type="button" class="hd-seg-btn" data-act="set-lang" data-value="en">${esc(t('settings.lang.en'))}</button>
            </div>
          </div>
          <div class="hd-set-row hd-set-col">
            <span class="hd-set-label">${esc(t('settings.quality'))}</span>
            <div class="hd-seg hd-seg-4" role="group">
              ${QUALITIES.map((q) => `<button type="button" class="hd-seg-btn" data-act="set-quality" data-value="${q}">${esc(t(`settings.quality.${q}`))}</button>`).join('')}
            </div>
          </div>
          <div class="hd-set-row">
            <span class="hd-set-label">${esc(t('settings.sound'))}</span>
            <button type="button" class="hd-switch" data-act="toggle-sound" data-on="true" aria-pressed="true"><span class="hd-switch-knob"></span></button>
          </div>
          <div class="hd-set-row">
            <span class="hd-set-label">${esc(t('settings.haptics'))}</span>
            <button type="button" class="hd-switch" data-act="toggle-haptics" data-on="true" aria-pressed="true"><span class="hd-switch-knob"></span></button>
          </div>
          <div class="hd-set-row">
            <span class="hd-set-label">${esc(t('settings.autoFind'))}<small class="hd-set-hint">${esc(t('settings.autoFindHint'))}</small></span>
            <button type="button" class="hd-switch" data-act="toggle-autotap" data-on="false" aria-pressed="false"><span class="hd-switch-knob"></span></button>
          </div>
          <div class="hd-set-row">
            <span class="hd-set-label">${esc(t('settings.magnifier'))}<small class="hd-set-hint">${esc(t('settings.magnifierHint'))}</small></span>
            <button type="button" class="hd-switch" data-act="toggle-magnifier" data-on="false" aria-pressed="false"><span class="hd-switch-knob"></span></button>
          </div>
          <div class="hd-set-row">
            <span class="hd-set-label">${esc(t('settings.volume'))}</span>
            <input class="hd-range" type="range" min="0" max="100" step="1" value="80" data-set="volume" aria-label="${esc(t('settings.volume'))}" />
          </div>
          <div class="hd-modal-actions">
            <button type="button" class="hd-btn hd-btn-primary" data-act="close-modal">${esc(t('settings.close'))}</button>
          </div>
        </div>
      </div>
    `;
  }

  updateHud(m: HudModel): void {
    const sec = this.root.querySelector<HTMLElement>('.hd-play');
    if (!sec) return;
    const key = [
      m.mode, m.sceneLabel, m.score, m.combo, m.timeText, m.found, m.total,
      m.hintsLeft, m.hintCooldown, m.hintShow, m.magnifier, m.autoFind,
    ].join('|');
    if (key === this.lastHudKey) return;
    this.lastHudKey = key;
    const q = <T extends HTMLElement>(sel: string) => sec.querySelector<T>(sel);
    const setText = (sel: string, v: string) => {
      const el = q(sel);
      if (el && el.textContent !== v) el.textContent = v;
    };
    setText('[data-hud-mode]', m.sceneLabel);
    setText('[data-hud-score]', String(m.score));
    const comboEl = q<HTMLElement>('[data-hud-combo]');
    if (comboEl) {
      comboEl.hidden = m.combo < 2;
      if (m.combo >= 2) comboEl.textContent = `${this.hooks.t('hud.combo')} ×${Math.min(m.combo, 5)}`;
    }
    setText('[data-hud-time]', m.timeText);
    const tw = q<HTMLElement>('[data-hud-time-wrap]');
    if (tw) {
      tw.dataset.urgent = m.timeLeft !== null && m.timeLeft <= 10 ? '1' : '0';
      tw.dataset.zen = m.timeLeft === null ? '1' : '0';
      const lbl = tw.querySelector<HTMLElement>('[data-hud-time-label]');
      if (lbl) lbl.textContent = this.hooks.t(m.timeLeft === null ? 'hud.elapsed' : 'hud.time');
    }
    setText('[data-hud-progress-label]', `${m.found} / ${m.total}`);
    const fill = q<HTMLElement>('[data-hud-fill]');
    if (fill) fill.style.width = `${m.total > 0 ? Math.max(0, Math.min(100, (m.found / m.total) * 100)).toFixed(1) : '0'}%`;
    const hintBtn = q<HTMLElement>('[data-hud-hint]');
    if (hintBtn) {
      const cd = Math.ceil(m.hintCooldown);
      const state = m.hintsLeft <= 0 ? 'empty' : cd > 0 ? 'cooldown' : 'ready';
      hintBtn.dataset.hintState = state;
      const cnt = hintBtn.querySelector<HTMLElement>('[data-hud-hint-count]');
      if (cnt) cnt.textContent = state === 'cooldown' ? `${cd}s` : state === 'empty' ? '×0' : `×${m.hintsLeft}`;
    }
    const magBtn = q<HTMLElement>('[data-hud-mag]');
    if (magBtn) {
      magBtn.dataset.on = m.magnifier ? 'true' : 'false';
      magBtn.setAttribute('aria-pressed', m.magnifier ? 'true' : 'false');
    }
    const hintLine = q<HTMLElement>('[data-hud-hintline]');
    if (hintLine) {
      const t = this.hooks.t;
      hintLine.textContent = m.autoFind ? t('float.hint') : m.mode === 'zen' ? t('hint.zen') : m.mode === 'daily' ? t('hint.daily') : t('hint.tap');
    }
  }

  /** 提示冷却中时给提示按钮一个拒绝脉冲。 */
  pulseHintDeny(): void {
    const btn = this.root.querySelector<HTMLElement>('[data-act="hint"]');
    if (!btn) return;
    btn.classList.remove('is-deny');
    void btn.offsetWidth;
    btn.classList.add('is-deny');
  }

  // ------------------------------------------------------------------------- 飘字 / toast / aria-live

  floatText(x: number, y: number, text: string, kind: 'found' | 'miss' | 'combo' | 'hint' | 'zen' = 'found'): void {
    const layer = this.root.querySelector<HTMLElement>('.hd-float-layer');
    if (!layer) return;
    const span = document.createElement('span');
    span.className = `hd-float hd-float-${kind}`;
    span.textContent = text;
    span.style.left = `${Math.round(x)}px`;
    span.style.top = `${Math.round(y)}px`;
    layer.appendChild(span);
    while (layer.childElementCount > 28) layer.firstElementChild?.remove();
    window.setTimeout(() => span.remove(), 860);
  }

  toast(text: string, kind: 'info' | 'warn' | 'ok' = 'info'): void {
    const el = this.root.querySelector<HTMLElement>('.hd-toast');
    if (!el) return;
    el.textContent = text;
    el.dataset.kind = kind;
    el.classList.add('is-show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('is-show'), 1900);
  }

  /** 成绩播报（读屏 aria-live，不重复同一句）。 */
  announce(text: string): void {
    const el = this.root.querySelector<HTMLElement>('.hd-aria');
    if (!el) return;
    if (text === this.lastAria) text = `${text} `;
    this.lastAria = text;
    el.textContent = text;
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
    const host = this.root.querySelector<HTMLElement>('.hd-modal[data-modal="settings"]');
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
    sw('toggle-autotap', opts.autoFind);
    sw('toggle-magnifier', opts.magnifier);
    const range = host.querySelector<HTMLInputElement>('input[data-set="volume"]');
    if (range) range.value = String(Math.round(opts.volume * 100));
  }

  // ------------------------------------------------------------------------- 结算

  showResult(vm: ResultVM): void {
    const t = this.hooks.t;
    const stars = [0, 1, 2].map((i) => `<span class="hd-star" data-on="${i < vm.stars ? '1' : '0'}" aria-hidden="true"></span>`).join('');
    const rows = vm.rows.map((r) => `<div class="hd-res-row"><span class="hd-res-k">${esc(r.label)}</span><span class="hd-res-v">${esc(r.value)}</span></div>`).join('');
    const sec = this.root.querySelector<HTMLElement>('.hd-result');
    if (!sec) return;
    sec.dataset.won = vm.won ? '1' : '0';
    sec.dataset.mode = vm.mode;
    sec.dataset.scene = vm.scene;
    sec.dataset.reason = vm.reason;
    sec.innerHTML = `
      <div class="hd-result-scrim"></div>
      <div class="hd-result-card" role="dialog" aria-modal="true" aria-label="${esc(vm.title)}">
        <div class="hd-res-kicker" data-res-kicker>${esc(vm.kicker)}</div>
        <h2 class="hd-res-title" data-res-title>${esc(vm.title)}</h2>
        <div class="hd-res-stars" data-res-stars aria-label="${esc(t('a11y.stars', { n: vm.stars }))}">${stars}</div>
        ${vm.newBest ? `<div class="hd-res-new" data-res-new>★ ${esc(vm.newBestLabel)}</div>` : ''}
        <div class="hd-res-rows" data-res-rows>${rows}</div>
        <div class="hd-res-actions" data-res-actions>
          ${vm.canNext ? `<button type="button" class="hd-btn hd-btn-primary" data-act="next">${esc(t('result.next'))}</button>` : ''}
          <button type="button" class="hd-btn ${vm.canNext ? '' : 'hd-btn-primary'}" data-act="again">${esc(t('result.again'))}</button>
          <button type="button" class="hd-btn hd-btn-ghost" data-act="menu">${esc(t('result.menu'))}</button>
        </div>
      </div>
    `;
    this.showScreen('result');
  }
}