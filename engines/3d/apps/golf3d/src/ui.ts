// golf3d UI 层：主菜单（三世界切换 + 三模式入口）/ HUD（洞数 / 杆数 / 标准杆 / 风 / 沙坑 / 力度条 / 提示 / 托管 / 出杆）
// / 弹层（暂停 / 结算 / 设置 / 玩法 / 版权）/ Toast。纯 DOM + 内联 SVG，事件委托统一走 [data-act]。

import { GOLF_WORLDS, type GolfMode, type GolfResult, type GolfWorld } from '@games3d/kernel-golf3d';
import { translate, type Lang } from './i18n.js';
import { ART_URLS, WORLD_TEXTURES, type GameOptions, type ProgressRecord } from './options.js';

export type ModalKind = 'none' | 'pause' | 'result' | 'settings' | 'howto' | 'credits';

export interface MenuVM {
  lang: Lang;
  world: GolfWorld;
  progress: ProgressRecord;
  options: GameOptions;
  dateKey: string;
  isFullscreen: boolean;
  tourPar: number;
  dailyHoleName: string;
  dailyPar: number;
}

export interface HudVM {
  lang: Lang;
  mode: GolfMode;
  world: GolfWorld;
  holeIndex: number;
  holeTotal: number;
  holeName: string;
  par: number;
  strokes: number;
  maxStrokes: number;
  totalToPar: number;
  score: number;
  aces: number;
  power: number;
  phase: 'aiming' | 'rolling' | 'holed' | 'ended';
  autoMode: boolean;
  wind: { x: number; z: number };
  inSand: boolean;
  showNext: boolean;
  lastHoleText: string;
}

export interface PauseVM {
  lang: Lang;
  mode: GolfMode;
  world: GolfWorld;
  holeIndex: number;
  holeTotal: number;
  holeName: string;
  par: number;
  strokes: number;
}

export interface ResultVM {
  lang: Lang;
  mode: GolfMode;
  world: GolfWorld;
  won: boolean;
  quit: boolean;
  stars: number;
  score: number;
  res: GolfResult;
  newBest: boolean;
  dateKey: string;
  holeName: string;
}

const ICON_PAUSE =
  '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor"/></svg>';
const ICON_HINT =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 2.5a6.5 6.5 0 0 0-3.9 11.7c.6.45 1 1.05 1 1.8v.5h5.8v-.5c0-.75.4-1.35 1-1.8A6.5 6.5 0 0 0 12 2.5Z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9.2 19.2h5.6M10.2 21.4h3.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const ICON_SHOOT =
  '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="8" cy="16.5" r="3.2" fill="currentColor"/><path d="M10.5 14 19 5.5M14 5.5h5v5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_AUTO =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7 5.2v13.6L19 12 7 5.2Z" fill="currentColor"/></svg>';
const ICON_FS =
  '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_FLAG =
  '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M7 21V3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M7 4.2c4-1.6 6 1.6 10.5 0v7.6c-4.5 1.6-6.5-1.6-10.5 0V4.2Z" fill="currentColor"/><ellipse cx="12" cy="21" rx="7" ry="1.4" fill="currentColor" opacity=".4"/></svg>';
const ICON_STAR =
  '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.05 1.1-6.5-4.7-4.6 6.5-.95L12 2.6Z"/></svg>';
const ICON_WIND =
  '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M3 8h11a2.6 2.6 0 1 0-2.4-3.6M3 12h16a2.6 2.6 0 1 1-2.4 3.6M3 16h9a2.2 2.2 0 1 1-2 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

function esc(s: unknown): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function fmtSigned(n: number): string {
  if (n > 0) return `+${n}`;
  if (n === 0) return 'E';
  return `${n}`;
}

function starsHtml(n: number, cls = ''): string {
  let out = `<span class="golf-stars ${cls}" aria-label="${n}">`;
  for (let i = 0; i < 3; i += 1) out += `<span class="golf-star${i < n ? ' is-on' : ''}">${ICON_STAR}</span>`;
  out += '</span>';
  return out;
}

export class GolfUI {
  private readonly root: HTMLElement;
  private readonly onAct: (act: string, val?: string) => void;
  private readonly uiEl: HTMLElement;
  private readonly menuLayer: HTMLElement;
  private readonly hudLayer: HTMLElement;
  private readonly modalLayer: HTMLElement;
  private readonly toastLayer: HTMLElement;
  private kind: ModalKind = 'none';
  private hudBuilt = false;
  private hudCache = '';
  private powerDragging = false;
  private toastTimer = 0;

  constructor(root: HTMLElement, onAct: (act: string, val?: string) => void) {
    this.root = root;
    this.onAct = onAct;
    this.uiEl = document.createElement('div');
    this.uiEl.className = 'golf-ui';
    this.uiEl.innerHTML =
      '<div class="golf-menu-layer" data-show="0"></div>' +
      '<div class="golf-hud-layer" data-show="0"></div>' +
      '<div class="golf-modal-layer" data-open="0"></div>' +
      '<div class="golf-toast-layer" aria-live="polite"></div>';
    root.appendChild(this.uiEl);
    this.menuLayer = this.uiEl.querySelector('.golf-menu-layer') as HTMLElement;
    this.hudLayer = this.uiEl.querySelector('.golf-hud-layer') as HTMLElement;
    this.modalLayer = this.uiEl.querySelector('.golf-modal-layer') as HTMLElement;
    this.toastLayer = this.uiEl.querySelector('.golf-toast-layer') as HTMLElement;

    this.uiEl.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement | null)?.closest?.('[data-act]') as HTMLElement | null;
      if (!target || !this.uiEl.contains(target)) return;
      e.preventDefault();
      const act = target.dataset.act ?? '';
      const val = target.dataset.val;
      if (act === 'modal-backdrop') {
        if (this.kind === 'result') return;
        this.onAct('modal-close');
        return;
      }
      this.onAct(act, val);
    });
    this.uiEl.addEventListener('input', (e) => {
      const t = e.target as HTMLInputElement | null;
      if (t && t.id === 'golf-power') {
        this.onAct('power', t.value);
        this.paintPower(Number(t.value));
      }
    });
    this.uiEl.addEventListener(
      'pointerdown',
      (e) => {
        const t = e.target as HTMLElement | null;
        if (t && t.id === 'golf-power') this.powerDragging = true;
      },
      { passive: true },
    );
    const release = (): void => {
      this.powerDragging = false;
    };
    window.addEventListener('pointerup', release, { passive: true });
    window.addEventListener('pointercancel', release, { passive: true });
  }

  // ------------------------------------------------------------- 主菜单

  renderMenu(vm: MenuVM): void {
    const t = (k: string, p?: Record<string, string | number>): string => translate(vm.lang, k, p);
    const prog = vm.progress;
    const tourTitle = vm.options.tourHoles === 9 ? t('menu.tour.title9') : t('menu.tour.title');
    const tourSub = vm.options.tourHoles === 9 ? t('menu.tour.sub9', { par: vm.tourPar }) : t('menu.tour.sub', { par: vm.tourPar });
    const tourMeta =
      prog.tour.plays > 0 && prog.tour.stars > 0
        ? `${starsHtml(prog.tour.stars)}<span>${esc(t('menu.tour.meta', { score: prog.tour.score, toPar: fmtSigned(prog.tour.bestToPar) }))}</span>`
        : `<span class="golf-cta-hint">${esc(tourSub)}</span>`;
    const dailyDone = prog.daily.dateKey === vm.dateKey && prog.daily.plays > 0;
    const dailySub = dailyDone && prog.daily.bestStrokes > 0
      ? t('menu.daily.done', { strokes: prog.daily.bestStrokes, score: prog.daily.score })
      : t('menu.daily.sub', { hole: vm.dailyHoleName });
    const dailyStars = dailyDone ? starsHtml(prog.daily.stars, 'golf-stars-sm') : '';
    const aceSub = prog.ace.plays > 0 && prog.ace.bestAces > 0 ? t('menu.ace.meta', { aces: prog.ace.bestAces }) : t('menu.ace.sub');
    const aceStars = prog.ace.plays > 0 && prog.ace.stars > 0 ? starsHtml(prog.ace.stars, 'golf-stars-sm') : '';

    const worldPills = GOLF_WORLDS.map((w) => {
      const art = ART_URLS[w] ?? WORLD_TEXTURES[w].art;
      const label = t(`world.${w}`);
      const en = t(`world.${w}.en`);
      return (
        `<button type="button" class="golf-world-pill${w === vm.world ? ' is-active' : ''}" data-act="world" data-val="${w}">` +
        `<span class="golf-world-thumb" style="background-image:url('${esc(art)}')"></span>` +
        `<span class="golf-world-text"><span class="golf-world-name">${esc(label)}</span><span class="golf-world-en">${esc(en)}</span></span>` +
        `</button>`
      );
    }).join('');

    this.menuLayer.innerHTML =
      '<div class="golf-menu">' +
      '<div class="golf-menu-inner">' +
      '<header class="golf-brand">' +
      `<div class="golf-kicker">${esc(t('brand.kicker'))}</div>` +
      `<h1 class="golf-title">${esc(t('brand.title'))}</h1>` +
      `<div class="golf-sub">${esc(t('brand.sub'))}</div>` +
      `<div class="golf-tagline">${esc(t('brand.tagline'))}</div>` +
      '</header>' +
      '<div class="golf-menu-deck">' +
      `<div class="golf-world-label">${esc(t('menu.worldLabel'))}</div>` +
      `<div class="golf-world-row" role="tablist">${worldPills}</div>` +
      '<div class="golf-cta-list">' +
      `<button type="button" class="golf-cta golf-cta-primary" data-act="start" data-val="tour">` +
      `<span class="golf-cta-ico">${ICON_FLAG}</span>` +
      `<span class="golf-cta-body"><span class="golf-cta-title">${esc(tourTitle)}</span><span class="golf-cta-sub">${esc(tourSub)}</span></span>` +
      `<span class="golf-cta-meta">${tourMeta}</span>` +
      `<span class="golf-cta-chev">›</span>` +
      '</button>' +
      '<div class="golf-cta-grid">' +
      `<button type="button" class="golf-cta golf-cta-soft" data-act="start" data-val="daily">` +
      `<span class="golf-cta-title">${esc(t('menu.daily.title'))}</span>` +
      `<span class="golf-cta-sub">${esc(dailySub)}</span>${dailyStars}` +
      '</button>' +
      `<button type="button" class="golf-cta golf-cta-soft" data-act="start" data-val="ace">` +
      `<span class="golf-cta-title">${esc(t('menu.ace.title'))}</span>` +
      `<span class="golf-cta-sub">${esc(aceSub)}</span>${aceStars}` +
      '</button>' +
      '</div>' +
      '</div>' +
      '<div class="golf-menu-links">' +
      `<button type="button" class="golf-link-btn" data-act="howto">${esc(t('menu.howto'))}</button>` +
      `<button type="button" class="golf-link-btn" data-act="settings">${esc(t('menu.settings'))}</button>` +
      `<button type="button" class="golf-link-btn" data-act="fullscreen">${ICON_FS}<span>${esc(vm.isFullscreen ? t('menu.fullscreenExit') : t('menu.fullscreen'))}</span></button>` +
      `<button type="button" class="golf-link-btn" data-act="credits">${esc(t('menu.credits'))}</button>` +
      '</div>' +
      '</div>' +
      '</div>' +
      '</div>';
    this.menuLayer.dataset.show = '1';
    const menuEl = this.menuLayer.querySelector('.golf-menu') as HTMLElement | null;
    if (menuEl) menuEl.dataset.world = vm.world;
  }

  hideMenu(): void {
    this.menuLayer.dataset.show = '0';
  }

  // ------------------------------------------------------------- HUD

  buildHud(): void {
    if (this.hudBuilt) return;
    this.hudBuilt = true;
    this.hudLayer.innerHTML =
      '<div class="golf-hud">' +
      '<div class="golf-hud-head">' +
      '<div class="golf-hud-top">' +
      `<button type="button" class="golf-icon-btn" data-act="pause" aria-label="pause">${ICON_PAUSE}</button>` +
      '<div class="golf-hud-center">' +
      '<div class="golf-hud-holeline"><span class="golf-hud-hole" id="golf-hole-chip"></span><span class="golf-hud-world" id="golf-world-chip"></span></div>' +
      '<div class="golf-hud-name" id="golf-hole-name"></div>' +
      '</div>' +
      '<div class="golf-hud-right">' +
      '<div class="golf-strokes-box"><span class="golf-strokes-v" id="golf-strokes">0</span><span class="golf-strokes-l" id="golf-strokes-l">杆</span></div>' +
      '<div class="golf-hud-chips"><span class="golf-chip" id="golf-par-chip"></span><span class="golf-chip" id="golf-total-chip"></span></div>' +
      '</div>' +
      '</div>' +
      '<div class="golf-hud-tags">' +
      '<span class="golf-tag" id="golf-score-chip"></span>' +
      '<span class="golf-tag golf-tag-wind" id="golf-wind-chip"></span>' +
      '<span class="golf-tag golf-tag-sand" id="golf-sand-chip" hidden></span>' +
      '</div>' +
      '</div>' +
      '<div class="golf-hud-bottom">' +
      '<div class="golf-status-row"><div class="golf-status" id="golf-status"></div>' +
      `<button type="button" class="golf-next-btn" id="golf-next-btn" data-act="advance" hidden></button></div>` +
      '<div class="golf-controls">' +
      `<button type="button" class="golf-ctrl-btn" data-act="hint" id="golf-hint-btn"><span class="golf-ctrl-ico">${ICON_HINT}</span><span class="golf-ctrl-txt" id="golf-hint-txt"></span></button>` +
      '<div class="golf-power-wrap">' +
      `<input id="golf-power" class="golf-power" type="range" min="8" max="100" step="1" value="62" />` +
      '<span class="golf-power-val" id="golf-power-val">62%</span>' +
      '</div>' +
      `<button type="button" class="golf-shoot-btn" data-act="shoot" id="golf-shoot-btn"><span class="golf-ctrl-ico">${ICON_SHOOT}</span><span class="golf-ctrl-txt" id="golf-shoot-txt"></span></button>` +
      `<button type="button" class="golf-ctrl-btn" data-act="auto" id="golf-auto-btn"><span class="golf-ctrl-ico">${ICON_AUTO}</span><span class="golf-ctrl-txt" id="golf-auto-txt"></span></button>` +
      '</div>' +
      '</div>' +
      '</div>';
  }

  showHud(on: boolean): void {
    this.buildHud();
    this.hudLayer.dataset.show = on ? '1' : '0';
  }

  resetHudCache(): void {
    this.hudCache = '';
  }

  private paintPower(pct: number): void {
    const el = this.hudLayer.querySelector('#golf-power') as HTMLInputElement | null;
    if (el) el.style.setProperty('--p', `${Math.max(0, Math.min(100, pct))}%`);
    const val = this.hudLayer.querySelector('#golf-power-val');
    if (val) val.textContent = `${Math.round(pct)}%`;
  }

  updateHud(vm: HudVM): void {
    if (!this.hudBuilt) this.buildHud();
    const t = (k: string, p?: Record<string, string | number>): string => translate(vm.lang, k, p);
    const pct = Math.round(vm.power * 100);
    const windMag = Math.hypot(vm.wind.x, vm.wind.z);
    const windDeg = Math.round((Math.atan2(vm.wind.z, vm.wind.x) * 180) / Math.PI);
    const key = [
      vm.lang,
      vm.mode,
      vm.world,
      vm.holeIndex,
      vm.holeTotal,
      vm.holeName,
      vm.par,
      vm.strokes,
      vm.totalToPar,
      vm.score,
      vm.aces,
      pct,
      vm.phase,
      vm.autoMode,
      windDeg,
      Math.round(windMag * 100),
      vm.inSand,
      vm.showNext,
      vm.lastHoleText,
    ].join('|');
    if (key === this.hudCache) return;
    this.hudCache = key;

    const q = (id: string): HTMLElement | null => this.hudLayer.querySelector(`#${id}`);
    const worldName = t(`world.${vm.world}`);
    const holeChip = vm.mode === 'ace' ? t('hud.aceTag', { i: vm.holeIndex + 1, n: vm.holeTotal }) : vm.mode === 'daily' ? t('hud.dailyTag') : t('hud.hole', { i: vm.holeIndex + 1, n: vm.holeTotal });
    const set = (id: string, text: string): void => {
      const el = q(id);
      if (el && el.textContent !== text) el.textContent = text;
    };
    set('golf-hole-chip', holeChip);
    set('golf-world-chip', `· ${worldName}`);
    set('golf-hole-name', vm.holeName);
    set('golf-strokes', String(vm.strokes));
    set('golf-strokes-l', t('hud.strokeUnit'));
    set('golf-par-chip', t('hud.par', { par: vm.par }));
    const totalTxt = vm.mode === 'tour' ? `${t('hud.total')} ${fmtSigned(vm.totalToPar)}` : vm.mode === 'ace' ? `${vm.aces}/${vm.holeTotal} ACE` : t('menu.daily.title');
    set('golf-total-chip', totalTxt);
    set('golf-score-chip', `${t('hud.score')} ${vm.score}`);
    // 风
    const windEl = q('golf-wind-chip');
    if (windEl) {
      if (windMag > 0.03) {
        windEl.innerHTML = `${ICON_WIND}<span class="golf-wind-arrow" style="transform:rotate(${windDeg}deg)">➤</span><span>${esc(t('hud.wind'))} ${windMag.toFixed(2)}</span>`;
        windEl.classList.remove('is-dim');
      } else {
        windEl.innerHTML = `${ICON_WIND}<span>${esc(t('hud.windNone'))}</span>`;
        windEl.classList.add('is-dim');
      }
    }
    const sandEl = q('golf-sand-chip');
    if (sandEl) {
      sandEl.hidden = !vm.inSand;
      sandEl.textContent = t('hud.sand');
    }
    // 状态行
    let status = '';
    if (vm.phase === 'aiming') status = vm.autoMode ? t('hud.autoPlaying') : t('hud.aimHint');
    else if (vm.phase === 'rolling') status = t('hud.rolling');
    else status = vm.lastHoleText || '';
    const stEl = q('golf-status');
    if (stEl && stEl.textContent !== status) stEl.textContent = status;
    const nextEl = q('golf-next-btn');
    if (nextEl) {
      nextEl.hidden = !vm.showNext;
      if (vm.showNext) nextEl.textContent = t('hud.nextHole');
    }
    // 控件
    const powerEl = q('golf-power') as HTMLInputElement | null;
    if (powerEl) {
      if (!this.powerDragging && Number(powerEl.value) !== pct) powerEl.value = String(pct);
      powerEl.style.setProperty('--p', `${pct}%`);
      powerEl.disabled = vm.phase !== 'aiming';
    }
    set('golf-power-val', `${pct}%`);
    set('golf-hint-txt', t('hud.hint'));
    set('golf-shoot-txt', t('hud.shoot'));
    set('golf-auto-txt', t('hud.auto'));
    const hintBtn = q('golf-hint-btn') as HTMLButtonElement | null;
    if (hintBtn) hintBtn.disabled = vm.phase !== 'aiming';
    const shootBtn = q('golf-shoot-btn') as HTMLButtonElement | null;
    if (shootBtn) {
      shootBtn.disabled = vm.phase !== 'aiming';
      shootBtn.classList.toggle('is-ready', vm.phase === 'aiming');
    }
    const autoBtn = q('golf-auto-btn') as HTMLButtonElement | null;
    if (autoBtn) autoBtn.classList.toggle('is-on', vm.autoMode);
  }

  // ------------------------------------------------------------- 弹层

  modalKind(): ModalKind {
    return this.kind;
  }

  isModalOpen(): boolean {
    return this.kind !== 'none';
  }

  modalEl(): HTMLElement | null {
    return this.modalLayer.querySelector('.golf-modal') as HTMLElement | null;
  }

  private setModal(kind: ModalKind, html: string, cls = ''): void {
    this.kind = kind;
    this.modalLayer.dataset.open = '1';
    this.modalLayer.innerHTML = `<div class="golf-modal-backdrop" data-act="modal-backdrop"></div><div class="golf-modal ${cls}" role="dialog" aria-modal="true">${html}</div>`;
  }

  closeModal(): void {
    this.kind = 'none';
    this.modalLayer.dataset.open = '0';
    this.modalLayer.innerHTML = '';
  }

  renderPause(vm: PauseVM): void {
    const t = (k: string, p?: Record<string, string | number>): string => translate(vm.lang, k, p);
    this.setModal(
      'pause',
      '<div class="golf-sheet">' +
        `<div class="golf-sheet-kicker">${esc(t('hud.pause'))}</div>` +
        `<h2 class="golf-sheet-title">${esc(vm.holeName)}</h2>` +
        `<p class="golf-sheet-sub">${esc(t('pause.sub', { hole: t('hud.hole', { i: vm.holeIndex + 1, n: vm.holeTotal }), par: vm.par, strokes: vm.strokes }))}</p>` +
        '<div class="golf-sheet-actions">' +
        `<button type="button" class="golf-btn golf-btn-primary" data-act="resume">${esc(t('pause.resume'))}</button>` +
        `<button type="button" class="golf-btn" data-act="restart">${esc(t('pause.restart'))}</button>` +
        `<button type="button" class="golf-btn" data-act="open-settings">${esc(t('pause.settings'))}</button>` +
        `<button type="button" class="golf-btn golf-btn-ghost" data-act="to-menu">${esc(t('pause.toMenu'))}</button>` +
        '</div>' +
        '</div>',
      'golf-modal-sheet',
    );
  }

  renderResult(vm: ResultVM): void {
    const t = (k: string, p?: Record<string, string | number>): string => translate(vm.lang, k, p);
    const res = vm.res;
    let title = '';
    if (vm.quit) title = t('result.quit');
    else if (vm.mode === 'tour') title = vm.won ? t('result.tour.win') : t('result.tour.lose');
    else if (vm.mode === 'daily') title = vm.won ? t('result.daily.win') : t('result.daily.lose');
    else title = t('result.ace.title');
    const rows: Array<[string, string]> = [];
    if (vm.mode === 'tour') {
      rows.push([t('result.strokes'), String(res.totalStrokes)]);
      rows.push([t('result.toPar'), fmtSigned(res.toPar)]);
      rows.push([t('result.aces'), String(res.aces)]);
      rows.push([t('result.birdies'), String(res.birdies)]);
    } else if (vm.mode === 'daily') {
      rows.push([t('result.dailyStrokes'), String(res.totalStrokes)]);
      rows.push([t('result.par'), String(res.par)]);
      rows.push([t('result.toPar'), fmtSigned(res.toPar)]);
      rows.push([t('result.date'), vm.dateKey]);
    } else {
      rows.push([t('result.aceHoles'), `${res.aces}/${res.holesTotal}`]);
      rows.push([t('result.streak'), String(res.bestAceStreak)]);
      rows.push([t('result.score'), String(res.score)]);
    }
    const modeLabel = vm.mode === 'tour' ? t('menu.tour.title') : vm.mode === 'daily' ? t('menu.daily.title') : t('menu.ace.title');
    const grid = rows.map(([k, v]) => `<div class="golf-res-cell"><span class="golf-res-k">${esc(k)}</span><span class="golf-res-v">${esc(v)}</span></div>`).join('');
    this.setModal(
      'result',
      `<div class="golf-result${vm.won ? ' is-win' : ' is-lose'}">` +
        `<div class="golf-result-kicker">${esc(modeLabel)}</div>` +
        `<div class="golf-result-starwrap">${starsHtml(vm.stars)}</div>` +
        `<h2 class="golf-result-title">${esc(title)}</h2>` +
        (vm.newBest ? `<div class="golf-result-best">${esc(t('result.newBest'))}</div>` : '') +
        `<div class="golf-result-score"><span class="golf-result-score-v">${vm.score}</span><span class="golf-result-score-l">${esc(t('result.score'))}</span></div>` +
        `<div class="golf-result-grid">${grid}</div>` +
        '<div class="golf-result-actions">' +
        `<button type="button" class="golf-btn golf-btn-primary" data-act="restart">${esc(t('result.again'))}</button>` +
        `<button type="button" class="golf-btn" data-act="to-menu">${esc(t('result.menu'))}</button>` +
        '</div>' +
        '</div>',
      'golf-modal-result',
    );
  }

  renderSettings(args: { lang: Lang; options: GameOptions; from: 'menu' | 'pause' }): void {
    const { lang, options: o, from } = args;
    const t = (k: string, p?: Record<string, string | number>): string => translate(lang, k, p);
    const seg = (act: string, cur: string | number, items: Array<{ v: string | number; label: string }>): string =>
      `<div class="golf-seg" role="group">${items
        .map((it) => `<button type="button" class="golf-seg-btn${String(it.v) === String(cur) ? ' is-on' : ''}" data-act="${act}" data-val="${esc(it.v)}">${esc(it.label)}</button>`)
        .join('')}</div>`;
    const row = (label: string, control: string): string => `<div class="golf-set-row"><div class="golf-set-label">${esc(label)}</div>${control}</div>`;
    const body =
      '<div class="golf-sheet golf-settings-sheet">' +
      `<div class="golf-sheet-head"><h2 class="golf-sheet-title">${esc(t('settings.title'))}</h2>` +
      `<button type="button" class="golf-modal-x" data-act="modal-close" aria-label="${esc(t('modal.close'))}">✕</button></div>` +
      '<div class="golf-set-list">' +
      row(
        t('settings.quality'),
        seg('quality', o.quality, [
          { v: 'auto', label: t('settings.quality.auto') },
          { v: 'ultra', label: t('settings.quality.ultra') },
          { v: 'high', label: t('settings.quality.high') },
          { v: 'smooth', label: t('settings.quality.smooth') },
        ]),
      ) +
      row(
        t('settings.guide'),
        seg('guide', o.guide, [
          { v: 'full', label: t('settings.guide.full') },
          { v: 'short', label: t('settings.guide.short') },
          { v: 'off', label: t('settings.guide.off') },
        ]),
      ) +
      row(
        t('settings.tourHoles'),
        seg('tourHoles', o.tourHoles, [
          { v: 18, label: t('settings.tourHoles.18') },
          { v: 9, label: t('settings.tourHoles.9') },
        ]),
      ) +
      row(t('settings.autoAdvance'), seg('autoAdvance', o.autoAdvance ? 1 : 0, [{ v: 1, label: t('settings.on') }, { v: 0, label: t('settings.off') }])) +
      row(t('settings.haptics'), seg('haptics', o.haptics ? 1 : 0, [{ v: 1, label: t('settings.on') }, { v: 0, label: t('settings.off') }])) +
      row(
        t('settings.lang'),
        seg('lang', o.lang, [
          { v: 'zh', label: t('settings.lang.zh') },
          { v: 'en', label: t('settings.lang.en') },
        ]),
      ) +
      '</div>' +
      `<p class="golf-set-note">${esc(t('settings.note'))}</p>` +
      (from === 'pause'
        ? `<div class="golf-sheet-actions"><button type="button" class="golf-btn golf-btn-primary" data-act="modal-close">${esc(t('settings.close'))}</button></div>`
        : '') +
      '</div>';
    this.setModal('settings', body, 'golf-modal-sheet golf-modal-settings');
  }

  renderHowto(lang: Lang): void {
    const t = (k: string): string => translate(lang, k);
    const steps: Array<[string, string]> = [
      ['howto.s1t', 'howto.s1'],
      ['howto.s2t', 'howto.s2'],
      ['howto.s3t', 'howto.s3'],
      ['howto.s4t', 'howto.s4'],
      ['howto.s5t', 'howto.s5'],
    ];
    const list = steps.map(([a, b], i) => `<li class="golf-howto-item"><span class="golf-howto-n">${i + 1}</span><div><div class="golf-howto-t">${esc(t(a))}</div><div class="golf-howto-d">${esc(t(b))}</div></div></li>`).join('');
    this.setModal(
      'howto',
      '<div class="golf-sheet golf-howto-sheet">' +
        `<div class="golf-sheet-head"><h2 class="golf-sheet-title">${esc(t('howto.title'))}</h2>` +
        `<button type="button" class="golf-modal-x" data-act="modal-close" aria-label="${esc(t('modal.close'))}">✕</button></div>` +
        `<ol class="golf-howto-list">${list}</ol>` +
        `<div class="golf-sheet-actions"><button type="button" class="golf-btn golf-btn-primary" data-act="modal-close">${esc(t('howto.close'))}</button></div>` +
        '</div>',
      'golf-modal-sheet',
    );
  }

  renderCredits(lang: Lang): void {
    const t = (k: string): string => translate(lang, k);
    const paras = t('credits.body')
      .split('\n')
      .map((p) => `<p>${esc(p)}</p>`)
      .join('');
    this.setModal(
      'credits',
      '<div class="golf-sheet golf-credits-sheet">' +
        `<div class="golf-sheet-head"><h2 class="golf-sheet-title">${esc(t('credits.title'))}</h2>` +
        `<button type="button" class="golf-modal-x" data-act="modal-close" aria-label="${esc(t('modal.close'))}">✕</button></div>` +
        `<div class="golf-credits-body">${paras}</div>` +
        `<div class="golf-sheet-actions"><button type="button" class="golf-btn golf-btn-primary" data-act="modal-close">${esc(t('credits.close'))}</button></div>` +
        '</div>',
      'golf-modal-sheet',
    );
  }

  toast(msg: string, kind: 'info' | 'good' | 'warn' = 'info', ms = 1500): void {
    const el = document.createElement('div');
    el.className = `golf-toast golf-toast-${kind}`;
    el.textContent = msg;
    while (this.toastLayer.children.length >= 3) this.toastLayer.removeChild(this.toastLayer.firstChild as ChildNode);
    this.toastLayer.appendChild(el);
    window.setTimeout(() => {
      el.classList.add('is-out');
      window.setTimeout(() => el.remove(), 260);
    }, Math.max(400, ms));
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
  }
}