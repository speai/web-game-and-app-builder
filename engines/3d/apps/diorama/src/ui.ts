// diorama 界面层：主菜单 / HUD（评分 · 天空条 · 摆件托盘）/ 弹层（暂停 · 设置 · 说明 · 分享 · 主题挑战）/ 拍照模式与明信片。
// 所有可点区域 ≥ 44px 命中尺寸；弹层带焦点圈定与 aria-modal；成绩与操作播报走独立 aria-live 区域。

import { translate } from './i18n.js';
import { GRID_SIZE_CHOICES, type GameOptions, type Lang } from './options.js';
import { CATEGORY_INFO, DIORAMA_ITEMS, DIORAMA_THEMES, DIORAMA_WEATHERS, WEATHER_INFO, itemsByCategory, type ItemCategory, type Weather } from '@games3d/kernel-diorama';

export type SheetName = 'pause' | 'settings' | 'howto' | 'share' | 'themes' | 'none';
export type Phase = 'boot' | 'menu' | 'playing' | 'paused';

// 0.17.0 画质 2.0：物品栏图标由汉字占位升级为统一 24×24 线性矢量图标（2×2 逻辑网格，与 ICON 同风格）
const svg = (body: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ITEM_GLYPH: Record<string, string> = {
  'house-cottage': svg('<path d="M3 11.5L12 4l9 7.5"/><path d="M5.5 10.5V20h13v-9.5"/><path d="M10 20v-5h4v5"/><path d="M7.5 13.5h2v2h-2zM14.5 13.5h2v2h-2z"/>'),
  'house-cabin': svg('<path d="M12 4L3.5 20h17z"/><path d="M10 20v-5.5h4V20"/><path d="M8.4 14h7.2M7 17.5h10"/>'),
  windmill: svg('<circle cx="12" cy="11" r="1.6"/><path d="M12 11L8.2 4.2M12 11l6.8-1.2M12 11l-3 7M12 11l6 4.8"/><path d="M9.4 20l1-6.8h3.2l1 6.8z"/>'),
  lighthouse: svg('<path d="M9.5 20l1.5-10h2l1.5 10z"/><path d="M10.2 15h4.1M9.8 17.5h4.9"/><path d="M10.5 8h3v2h-3z"/><path d="M9.5 8L12 5l2.5 3"/><path d="M5.5 7L3.5 6M18.5 7l2-1"/>'),
  'tower-stone': svg('<path d="M7 20V8h10v12z"/><path d="M7 8V5h2v2h2V5h2v2h2V5h2v3"/><path d="M11 20v-4h2v4M10.5 11h3M10.5 14h3"/>'),
  chapel: svg('<path d="M7 20v-8h10v8z"/><path d="M5 12l7-4 7 4"/><path d="M12 3.5v4.5M10.2 5.5h3.6"/><path d="M10.5 20v-3.2a1.5 1.5 0 013 0V20"/>'),
  cafe: svg('<path d="M5 10h10v5a4 4 0 01-4 4H9a4 4 0 01-4-4z"/><path d="M15 11h2.2a2.2 2.2 0 010 4.4H15"/><path d="M8 4.5c-.8 1 .8 2 0 3M12 4.5c-.8 1 .8 2 0 3"/><path d="M4 20.5h13"/>'),
  barn: svg('<path d="M4 20V9l8-5 8 5v11z"/><path d="M4 9h16"/><path d="M9 20v-6h6v6"/><path d="M9 14l6 6M15 14l-6 6"/>'),
  'tree-pine': svg('<path d="M12 19v3"/><path d="M12 3l4 5h-2.4l3.4 4.5h-2.6L18 17H6l3.6-4.5H7L10.4 8H8z"/>'),
  'tree-oak': svg('<path d="M12 16v5M12 18l-2.4-2M12 18l2.4-2"/><path d="M12 4.2a5.3 5.3 0 015.3 5.3c0 2.3-1.4 3.6-2.5 4.2-1 .6-1.8.9-2.8.9s-1.8-.3-2.8-.9c-1.1-.6-2.5-1.9-2.5-4.2A5.3 5.3 0 0112 4.2z"/>'),
  'tree-sakura': svg('<path d="M12 17v4M12 19l-2-1.6M12 19l2-1.6"/><circle cx="12" cy="8.6" r="3.1"/><circle cx="8.4" cy="11.2" r="2.5"/><circle cx="15.6" cy="11.2" r="2.5"/><circle cx="9.6" cy="6.4" r="2.2"/><circle cx="14.4" cy="6.4" r="2.2"/>'),
  'tree-palm': svg('<path d="M12 21c0-5 1-9 3-12"/><path d="M15 9c-3-3-7-2-9 0M15 9c0-3 2-5 5-5M15 9c3-2 5-1 6 2M15 9c-3 0-5 2-6 4"/><circle cx="14.6" cy="11" r="1.1"/><circle cx="16.2" cy="12" r="1.1"/>'),
  'tree-birch': svg('<path d="M10 21l1.2-11M14 21l-1.2-11"/><path d="M12 3.2c2.6 0 4.4 2.2 4.4 5 0 2.6-1.8 4.6-4.4 4.6s-4.4-2-4.4-4.6c0-2.8 1.8-5 4.4-5z"/><path d="M9.6 14.5h1.6M12.9 16h1.6M9.7 18h1.5"/>'),
  bush: svg('<path d="M4 18.5h16"/><circle cx="8.2" cy="13.4" r="3.7"/><circle cx="13.6" cy="11.4" r="4.2"/><circle cx="16.4" cy="15.2" r="3.1"/><path d="M9.5 11.2h.1M14.5 9h.1M16.2 14h.1"/>'),
  flowers: svg('<circle cx="12" cy="11.6" r="1.9"/><circle cx="12" cy="7.3" r="1.8"/><circle cx="16.1" cy="10.1" r="1.8"/><circle cx="14.6" cy="14.9" r="1.8"/><circle cx="9.4" cy="14.9" r="1.8"/><circle cx="7.9" cy="10.1" r="1.8"/><path d="M12 14v6.5M12 17.5l-2.4-1.4"/>'),
  reeds: svg('<path d="M7.5 21V9M12 21V6M16.5 21V10"/><rect x="6.1" y="6" width="2.8" height="4" rx="1.4"/><rect x="10.6" y="3.2" width="2.8" height="4.2" rx="1.4"/><rect x="15.1" y="7" width="2.8" height="4" rx="1.4"/>'),
  dock: svg('<path d="M4 11.5h16M4 15h16M4 18.5h16"/><path d="M7 8.5v12.5M17 8.5v12.5"/><path d="M6 8.5h2.2M16 8.5h2.2"/>'),
  boat: svg('<path d="M3.5 15.5h17l-2.5 4H6z"/><path d="M12 4v11.5"/><path d="M13 5.5l5.5 7.5H13z"/><path d="M11 8L6.5 13H11z"/>'),
  'rock-s': svg('<path d="M3.5 19l3.5-4.2 3 2.6L14 11l5.5 8z"/><path d="M11 16l2.2-.8"/>'),
  'rock-l': svg('<path d="M5 19l2.5-7 4-4 4.5 2.5L19 19z"/><path d="M11.5 8l1 4.5 4-1"/><path d="M4 19h16"/>'),
  fence: svg('<path d="M6.5 6v14M12 6v14M17.5 6v14"/><path d="M6.5 6l1.3-1.8L9.1 6M12 6l1.3-1.8L14.5 6M17.5 6l1.3-1.8L20.1 6"/><path d="M3.8 10.5h16.4M3.8 15h16.4"/>'),
  bench: svg('<path d="M4 10.5h16v2.2H4zM5 6.5h14V9H5z"/><path d="M7 12.7V19M17 12.7V19"/><path d="M5 16h14"/>'),
  lamp: svg('<path d="M12 21V9"/><path d="M9 21h6"/><path d="M9.5 5.5h5l1 3.5h-7z"/><path d="M10.5 5.5L12 4l1.5 1.5"/>'),
  well: svg('<path d="M4 9l8-4 8 4"/><path d="M6.5 9v9M17.5 9v9"/><path d="M6.5 14c0-1.6 2.5-2.5 5.5-2.5s5.5.9 5.5 2.5v4H6.5z"/><path d="M10 16.5h4v2.4h-4z"/>'),
};

const ICON: Record<string, string> = {
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 016 6v1"/></svg>',
  redo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 7l5 5-5 5"/><path d="M20 12H10a6 6 0 00-6 6v1"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 8.5A2.5 2.5 0 015.5 6h1.6l1.2-1.8h5.4L14.9 6h3.6A2.5 2.5 0 0121 8.5v9A2.5 2.5 0 0118.5 20h-13A2.5 2.5 0 013 17.5z"/><circle cx="12" cy="13" r="3.4"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="12" r="2.6"/><circle cx="17.5" cy="6" r="2.6"/><circle cx="17.5" cy="18" r="2.6"/><path d="M8.3 10.8l6.9-3.6M8.3 13.2l6.9 3.6"/></svg>',
  fullscreen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  rotate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 10-2.6 5.9"/><path d="M20 6v6h-6"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9.5 7V4.8h5V7M6.5 7l1 12.2h9L17.5 7M10 11v5M14 11v5"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.4"/><path d="M12 7.4V12l3.2 2"/></svg>',
  clear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"/></svg>',
  rain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 14.5a4.2 4.2 0 01.6-8.35 5.2 5.2 0 0110 .9A3.9 3.9 0 0117 14.5z"/><path d="M8.5 17.4l-1 2.6M12.5 17.4l-1 2.6M16.5 17.4l-1 2.6"/></svg>',
  snow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4"/><path d="M10 4.6l2 1.4 2-1.4M10 19.4l2-1.4 2 1.4M4.6 10l1.4 2-1.4 2M19.4 10l-1.4 2 1.4 2"/></svg>',
  fog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M4 9h11a3 3 0 10-2.6-4.5"/><path d="M3 13h15M5 17h11"/><path d="M19 15.5h2"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.8l2.7 5.9 6.4.7-4.8 4.3 1.4 6.3L12 16.9 6.3 20l1.4-6.3L2.9 9.4l6.4-.7z"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.4"/><path d="M15.5 8.5V6.1A2.1 2.1 0 0013.4 4H6.1A2.1 2.1 0 004 6.1v7.3a2.1 2.1 0 002.1 2.1h2.4"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7.5 11l4.5 4.5L16.5 11M5 19.5h14"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12a7.5 7.5 0 0113-5.1M19.5 12a7.5 7.5 0 01-13 5.1"/><path d="M17.8 3.4l-.3 3.8-3.8-.4M6.2 20.6l.3-3.8 3.8.4"/></svg>',
  shutter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="5.2" fill="currentColor" stroke="none"/></svg>',
};

export interface BrandText {
  name: string;
  subtitle: string;
  tagline: string;
}

export interface ThemeCardModel {
  index: number;
  title: string;
  desc: string;
  best: number;
  goals: string[];
  done: boolean;
}

export interface MenuModel {
  brand: BrandText;
  hasSave: boolean;
  saveCount: number;
  gridSize: number;
  freeBest: number;
  daily: { dayKey: string; title: string; desc: string; doneToday: boolean; streak: number; bestScore: number; goals: string[] };
  themesLit: number;
  options: GameOptions;
}

export interface GoalsModel {
  title: string;
  items: Array<{ text: string; have: number; need: number; met: boolean }>;
  complete: boolean;
}

export interface HudModel {
  title: string;
  sub: string;
  score: number;
  rating: 0 | 1 | 2 | 3;
  items: number;
  maxItems: number;
  weather: Weather;
  timeOfDay: number;
  autoCycle: boolean;
  inHandCat: ItemCategory;
  inHandId: string | null;
  selected: { id: number; name: string } | null;
  canUndo: boolean;
  canRedo: boolean;
  goals: GoalsModel | null;
  fullscreen: boolean;
  themeMode: boolean;
}

export interface ShareModel {
  code: string;
  bytes: number;
  empty: boolean;
}

export interface UIHandlers {
  onStartFree(continueSave: boolean): void;
  onNewFreeIsland(): void;
  onStartDaily(): void;
  onOpenThemes(): void;
  onPlayTheme(index: number): void;
  onTogglePause(): void;
  onResume(): void;
  onRestart(): void;
  onToMenu(): void;
  onSelectItem(id: string | null): void;
  onCategory(cat: ItemCategory): void;
  onRotateSelected(): void;
  onRemoveSelected(): void;
  onUndo(): void;
  onRedo(): void;
  onSetWeather(w: Weather): void;
  onSetTime(t: number): void;
  onToggleAutoCycle(): void;
  onOpenSheet(name: SheetName): void;
  onCloseSheet(): void;
  onEnterPhoto(): void;
  onExitPhoto(): void;
  onShoot(): void;
  onDownloadPhoto(): void;
  onRetakePhoto(): void;
  onCopyShare(): void;
  onImportShare(code: string): void;
  onSetting<K extends keyof GameOptions>(key: K, value: GameOptions[K]): void;
  onSetMusic(v: number): void;
  onSetSfx(v: number): void;
  onFullscreen(): void;
  onGridSize(size: number): void;
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, html?: string): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (html !== undefined) el.innerHTML = html;
  return el;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

const FOCUSABLE = 'button:not([disabled]):not([hidden]), [href], input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export class DioramaUI {
  private readonly root: HTMLElement;
  private readonly handlers: UIHandlers;
  private lang: Lang = 'zh';
  private phase: Phase = 'boot';
  private sheet: SheetName = 'none';
  private lastFocus: HTMLElement | null = null;
  private hud: HudModel | null = null;
  private menu: MenuModel | null = null;
  private share: ShareModel | null = null;
  private themeCards: ThemeCardModel[] = [];
  private timeDragging = false;
  private photoCardVisible = false;
  private photoCardUrl = '';
  private musicVol = 0.7;
  private sfxVol = 0.85;
  private muted = false;

  // 常驻节点
  private readonly liveEl: HTMLDivElement;
  private readonly toastLayer: HTMLDivElement;
  private readonly popLayer: HTMLDivElement;
  private readonly sheetLayer: HTMLDivElement;
  private readonly photoLayer: HTMLDivElement;
  private menuEl: HTMLElement | null = null;
  private hudEl: HTMLElement | null = null;

  // HUD 引用
  private refs: Record<string, HTMLElement> = {};
  private paletteLang = '';
  private paletteSig = '';

  constructor(root: HTMLElement, handlers: UIHandlers) {
    this.root = root;
    this.handlers = handlers;
    this.liveEl = h('div', 'dio-live');
    this.liveEl.id = 'dio-live';
    this.liveEl.setAttribute('role', 'status');
    this.liveEl.setAttribute('aria-live', 'polite');
    this.liveEl.setAttribute('aria-atomic', 'true');
    this.toastLayer = h('div', 'dio-toasts');
    this.popLayer = h('div', 'dio-pops');
    this.sheetLayer = h('div', 'dio-sheet-layer');
    this.photoLayer = h('div', 'dio-photo');
    this.photoLayer.hidden = true;
    root.append(this.liveEl, this.popLayer, this.toastLayer, this.sheetLayer, this.photoLayer);
    this.bindGlobal();
  }

  get language(): Lang {
    return this.lang;
  }

  t(key: string, params?: Record<string, string | number>): string {
    return translate(this.lang, key, params);
  }

  // ------------------------------------------------------------ 全局键盘 / 焦点

  private bindGlobal(): void {
    window.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        if (this.photoCardVisible) {
          this.closePhotoCard();
          return;
        }
        if (this.sheet !== 'none') {
          this.handlers.onCloseSheet();
          return;
        }
      }
      if (this.sheet !== 'none' && ev.key === 'Tab') this.trapTab(ev);
      if (this.phase !== 'playing' || this.sheet !== 'none') return;
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (ev.key === 'r' || ev.key === 'R') {
        if (this.hud?.selected) this.handlers.onRotateSelected();
      } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
        if (this.hud?.selected) this.handlers.onRemoveSelected();
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
        ev.preventDefault();
        if (ev.shiftKey) this.handlers.onRedo();
        else this.handlers.onUndo();
      }
    });
  }

  private focusables(): HTMLElement[] {
    const scope = this.sheetLayer.querySelector('.dio-sheet') ?? this.photoLayer;
    if (!scope) return [];
    return [...scope.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
  }

  private trapTab(ev: KeyboardEvent): void {
    const list = this.focusables();
    if (list.length === 0) return;
    const first = list[0]!;
    const last = list[list.length - 1]!;
    const active = document.activeElement as HTMLElement | null;
    if (ev.shiftKey && active === first) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && active === last) {
      ev.preventDefault();
      first.focus();
    }
  }

  private setInert(on: boolean): void {
    for (const el of [this.menuEl, this.hudEl]) {
      if (!el) continue;
      if (on) el.setAttribute('inert', '');
      else el.removeAttribute('inert');
    }
  }

  // ------------------------------------------------------------ 阶段切换

  setPhase(phase: Phase): void {
    this.phase = phase;
    this.root.dataset.phase = phase;
    const app = document.getElementById('app');
    if (app) app.dataset.phase = phase;
    if (phase !== 'playing' && this.hudEl) {
      this.hudEl.hidden = true;
    }
    if (phase !== 'menu' && this.menuEl) {
      this.menuEl.hidden = true;
    }
  }

  setLang(lang: Lang): void {
    this.lang = lang;
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    this.paletteLang = '';
    if (this.menuEl && this.menu) this.renderMenu(this.menu);
    if (this.hudEl && this.hud) this.renderHud(this.hud, true);
    if (this.sheet !== 'none') this.showSheet(this.sheet);
  }

  // ------------------------------------------------------------ 主菜单

  renderMenu(model: MenuModel): void {
    this.menu = model;
    if (!this.menuEl) {
      this.menuEl = h('section', 'dio-menu');
      this.menuEl.setAttribute('aria-label', 'main menu');
      this.root.append(this.menuEl);
      this.menuEl.addEventListener('click', (ev) => {
        const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-action]');
        if (!t) return;
        const act = t.dataset.action;
        if (act === 'free') this.handlers.onStartFree(this.menu?.hasSave ?? false);
        else if (act === 'free-new') this.handlers.onNewFreeIsland();
        else if (act === 'daily') this.handlers.onStartDaily();
        else if (act === 'themes') this.handlers.onOpenThemes();
        else if (act === 'howto') this.handlers.onOpenSheet('howto');
        else if (act === 'settings') this.handlers.onOpenSheet('settings');
        else if (act === 'size') this.handlers.onGridSize(Number(t.dataset.size));
      });
      this.menuEl.addEventListener('keydown', (ev) => {
        if ((ev.key === 'Enter' || ev.key === ' ') && (ev.target as HTMLElement).dataset.action === 'free') {
          ev.preventDefault();
          this.handlers.onStartFree(this.menu?.hasSave ?? false);
        }
      });
    }
    this.menuEl.hidden = this.phase !== 'menu';
    const m = model;
    const t = (k: string, p?: Record<string, string | number>): string => this.t(k, p);
    const sizeChips = GRID_SIZE_CHOICES.map(
      (s) => `<button class="dio-chip ${m.gridSize === s ? 'is-on' : ''}" data-action="size" data-size="${s}" aria-pressed="${m.gridSize === s}">${s}×${s}</button>`,
    ).join('');
    this.menuEl.innerHTML = `
      <header class="dio-menu__head">
        <div class="dio-logo">
          <img class="dio-logo__img" src="./icons/icon-192.png" alt="" width="46" height="46" />
          <div class="dio-logo__txt">
            <div class="dio-logo__name">${esc(m.brand.name)}</div>
            <div class="dio-logo__sub">${esc(m.brand.subtitle || t('brand.sub'))}</div>
          </div>
        </div>
        <p class="dio-menu__tag">${esc(m.brand.tagline || t('menu.tagline'))}</p>
        <div class="dio-menu__tools">
          <button class="dio-ghostbtn" data-action="howto">${esc(t('menu.howto'))}</button>
          <button class="dio-ghostbtn" data-action="settings">${esc(t('menu.settings'))}</button>
        </div>
      </header>
      <div class="dio-menu__spacer" aria-hidden="true"></div>
      <div class="dio-menu__cards">
        <div class="dio-card dio-card--free">
          <button class="dio-card__main" data-action="free">
            <span class="dio-card__kicker">${esc(t('mode.free'))}</span>
            <span class="dio-card__title">${esc(m.hasSave ? t('mode.freeContinue', { n: m.saveCount }) : t('mode.freeFresh', { size: m.gridSize }))}</span>
            <span class="dio-card__sub">${esc(t('mode.freeDesc'))}${m.freeBest > 0 ? ' · ' + esc(t('mode.freeBest', { score: m.freeBest })) : ''}</span>
          </button>
          ${m.hasSave ? `<button class="dio-card__alt" data-action="free-new">${esc(t('btn.newIsland'))}</button>` : ''}
        </div>
        <div class="dio-card-row">
          <button class="dio-card dio-card--daily" data-action="daily">
            <span class="dio-card__kicker">${esc(t('mode.daily'))} · ${esc(m.daily.dayKey)}</span>
            <span class="dio-card__title">${esc(m.daily.title)}</span>
            <span class="dio-card__sub">${esc(m.daily.doneToday ? t('mode.dailyDone', { n: m.daily.streak }) : m.daily.streak > 0 ? t('mode.dailyStreak', { n: m.daily.streak }) : t('mode.dailyDesc'))}${m.daily.bestScore > 0 ? ' · ' + esc(t('mode.dailyBest', { score: m.daily.bestScore })) : ''}</span>
          </button>
          <button class="dio-card dio-card--themes" data-action="themes">
            <span class="dio-card__kicker">${esc(t('mode.themes'))}</span>
            <span class="dio-card__title">${esc(t('mode.themesDesc'))}</span>
            <span class="dio-card__sub">${esc(t('mode.themesCount', { n: m.themesLit }))}</span>
            <span class="dio-card__dots" aria-hidden="true">${DIORAMA_THEMES.map((_, i) => `<i class="${i < m.themesLit ? 'is-on' : ''}"></i>`).join('')}</span>
          </button>
        </div>
        <div class="dio-size-row">
          <span class="dio-size-row__label">${esc(t('mode.size'))}</span>
          ${sizeChips}
        </div>
      </div>`;
  }

  // ------------------------------------------------------------ HUD

  private buildHud(): void {
    const el = h('div', 'dio-hud');
    el.hidden = true;
    el.innerHTML = `
      <div class="dio-top">
        <button class="dio-iconbtn dio-top__menu" data-action="pause" aria-label="pause">${ICON.menu}</button>
        <div class="dio-title">
          <span class="dio-title__name"></span>
          <span class="dio-title__sub"></span>
        </div>
        <div class="dio-score" data-action="score" role="img" aria-label="score">
          <span class="dio-score__num">0</span>
          <span class="dio-score__rank"></span>
        </div>
      </div>
      <div class="dio-goals" hidden></div>
      <div class="dio-skybar">
        <div class="dio-weather" role="group" aria-label="weather"></div>
        <label class="dio-time">
          <span class="dio-time__ico" aria-hidden="true">${ICON.clock}</span>
          <input class="dio-time__range" type="range" min="0" max="23.5" step="0.5" value="9.5" aria-label="time of day" />
          <span class="dio-time__label">09:30</span>
        </label>
        <button class="dio-autobtn" data-action="auto" aria-pressed="true"></button>
      </div>
      <div class="dio-selbar" hidden>
        <span class="dio-selbar__name"></span>
        <div class="dio-selbar__btns">
          <button class="dio-pillbtn" data-action="rotate">${ICON.rotate}<span></span></button>
          <button class="dio-pillbtn dio-pillbtn--danger" data-action="remove">${ICON.trash}<span></span></button>
        </div>
      </div>
      <div class="dio-dock">
        <div class="dio-dock__bar">
          <span class="dio-hint"></span>
          <div class="dio-dock__tools">
            <button class="dio-tool" data-action="undo" aria-label="undo">${ICON.undo}</button>
            <button class="dio-tool" data-action="redo" aria-label="redo">${ICON.redo}</button>
            <button class="dio-tool dio-tool--primary" data-action="photo" aria-label="photo">${ICON.camera}</button>
            <button class="dio-tool" data-action="share" aria-label="share">${ICON.share}</button>
            <button class="dio-tool" data-action="fullscreen" aria-label="fullscreen">${ICON.fullscreen}</button>
          </div>
        </div>
        <div class="dio-tabs" role="tablist"></div>
        <div class="dio-grid" role="group"></div>
      </div>`;
    this.root.append(el);
    this.hudEl = el;

    const q = <T extends HTMLElement = HTMLElement>(sel: string): T => el.querySelector<T>(sel) ?? (h('div') as unknown as T);
    this.refs = {
      titleName: q('.dio-title__name'),
      titleSub: q('.dio-title__sub'),
      scoreNum: q('.dio-score__num'),
      scoreRank: q('.dio-score__rank'),
      scoreBox: q('.dio-score'),
      goals: q('.dio-goals'),
      weather: q('.dio-weather'),
      timeRange: q('.dio-time__range'),
      timeLabel: q('.dio-time__label'),
      autoBtn: q('.dio-autobtn'),
      selbar: q('.dio-selbar'),
      selName: q('.dio-selbar__name'),
      selRotate: q('.dio-selbar [data-action="rotate"] span'),
      selRemove: q('.dio-selbar [data-action="remove"] span'),
      hint: q('.dio-hint'),
      tabs: q('.dio-tabs'),
      grid: q('.dio-grid'),
      undo: q('[data-action="undo"]'),
      redo: q('[data-action="redo"]'),
      photo: q('[data-action="photo"]'),
      share: q('[data-action="share"]'),
      fullscreen: q('[data-action="fullscreen"]'),
      pause: q('[data-action="pause"]'),
      autoBox: q('.dio-autobtn'),
    };

    el.addEventListener('click', (ev) => {
      const target = (ev.target as HTMLElement).closest<HTMLElement>('[data-action], [data-item], [data-cat], [data-weather]');
      if (!target) return;
      if (target.dataset.weather) {
        this.handlers.onSetWeather(target.dataset.weather as Weather);
        return;
      }
      if (target.dataset.cat) {
        this.handlers.onCategory(target.dataset.cat as ItemCategory);
        return;
      }
      if (target.dataset.item) {
        const cur = this.hud?.inHandId ?? null;
        this.handlers.onSelectItem(cur === target.dataset.item ? null : target.dataset.item);
        return;
      }
      const act = target.dataset.action;
      if (act === 'pause') this.handlers.onTogglePause();
      else if (act === 'auto') this.handlers.onToggleAutoCycle();
      else if (act === 'rotate') this.handlers.onRotateSelected();
      else if (act === 'remove') this.handlers.onRemoveSelected();
      else if (act === 'undo') this.handlers.onUndo();
      else if (act === 'redo') this.handlers.onRedo();
      else if (act === 'photo') this.handlers.onEnterPhoto();
      else if (act === 'share') this.handlers.onOpenSheet('share');
      else if (act === 'fullscreen') this.handlers.onFullscreen();
    });

    const range = this.refs.timeRange as HTMLInputElement;
    range.addEventListener('pointerdown', () => {
      this.timeDragging = true;
    });
    const endDrag = (): void => {
      this.timeDragging = false;
    };
    range.addEventListener('pointerup', endDrag);
    range.addEventListener('pointercancel', endDrag);
    range.addEventListener('change', endDrag);
    range.addEventListener('input', () => {
      const v = Number(range.value);
      if (Number.isFinite(v)) this.handlers.onSetTime(v);
    });
    // 点滑轨不触发画布操作
    for (const stop of [q('.dio-skybar'), q('.dio-top'), q('.dio-dock'), q('.dio-selbar'), q('.dio-goals')]) {
      stop.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    }
  }

  renderHud(model: HudModel, force = false): void {
    if (!this.hudEl) this.buildHud();
    this.hud = model;
    const el = this.hudEl!;
    el.hidden = this.phase !== 'playing' || this.photoMode;
    const t = (k: string, p?: Record<string, string | number>): string => this.t(k, p);

    // 天气按钮
    const wSig = `${this.lang}|${model.weather}`;
    const wEl = this.refs.weather!;
    if (wEl.dataset.sig !== wSig) {
      wEl.dataset.sig = wSig;
      wEl.innerHTML = DIORAMA_WEATHERS.map((w) => {
        const name = this.lang === 'en' ? WEATHER_INFO[w].nameEn : WEATHER_INFO[w].name;
        return `<button class="dio-wbtn ${w === model.weather ? 'is-on' : ''}" data-weather="${w}" aria-label="${esc(name)}" aria-pressed="${w === model.weather}">${ICON[w]}<span>${esc(name)}</span></button>`;
      }).join('');
    }

    // 托盘（语言 / 分类 / 手上物品变化时重建）
    const pSig = `${this.lang}|${model.inHandCat}|${model.inHandId}`;
    if (force || pSig !== this.paletteSig) {
      this.paletteSig = pSig;
      const tabs = this.refs.tabs!;
      tabs.innerHTML = (['building', 'plant', 'prop'] as ItemCategory[]).map((cat) => {
        const name = this.lang === 'en' ? CATEGORY_INFO[cat].nameEn : CATEGORY_INFO[cat].name;
        const on = cat === model.inHandCat;
        return `<button class="dio-tab ${on ? 'is-on' : ''}" role="tab" aria-selected="${on}" data-cat="${cat}">${esc(name)}</button>`;
      }).join('');
      const grid = this.refs.grid!;
      grid.innerHTML = itemsByCategory(model.inHandCat).map((def) => {
        const name = this.lang === 'en' ? def.nameEn : def.name;
        const on = def.id === model.inHandId;
        return `<button class="dio-item ${on ? 'is-on' : ''} dio-cat--${def.cat}" data-item="${def.id}" aria-pressed="${on}" title="${esc(def.blurb)}">
          <span class="dio-item__glyph">${ITEM_GLYPH[def.id] ?? '·'}</span>
          <span class="dio-item__name">${esc(name)}</span>
        </button>`;
      }).join('');
    }

    // 标题 / 评分
    this.refs.titleName!.textContent = model.title;
    this.refs.titleSub!.textContent = model.sub;
    const prevScore = this.refs.scoreBox!.dataset.score;
    this.refs.scoreBox!.dataset.score = String(model.score);
    this.refs.scoreNum!.textContent = String(model.score);
    const rankName = t(`rank.${model.rating}`);
    this.refs.scoreRank!.innerHTML = `${esc(rankName)}<span class="dio-stars" aria-hidden="true">${[0, 1, 2].map((i) => `<i class="${i <= model.rating ? 'is-on' : ''}">${ICON.star}</i>`).join('')}</span>`;
    this.refs.scoreBox!.classList.toggle('is-bump', prevScore !== undefined && prevScore !== '' && Number(prevScore) !== model.score);
    if (prevScore !== undefined && prevScore !== '' && Number(prevScore) !== model.score && !force) {
      const box = this.refs.scoreBox!;
      box.classList.remove('is-bump');
      void box.offsetWidth;
      box.classList.add('is-bump');
    }
    this.refs.scoreBox!.setAttribute('aria-label', `${t('hud.score')} ${model.score} · ${rankName}`);

    // 主题目标条
    const goalsEl = this.refs.goals!;
    if (model.goals && model.goals.items.length > 0) {
      goalsEl.hidden = false;
      const g = model.goals;
      goalsEl.classList.toggle('is-done', g.complete);
      goalsEl.innerHTML =
        `<span class="dio-goals__title">${g.complete ? '★ ' + esc(t('pop.theme')) : esc(g.title)}</span>` +
        g.items.map((it) => `<span class="dio-goal ${it.met ? 'is-met' : ''}"><b>${it.met ? '✓' : `${it.have}/${it.need}`}</b>${esc(it.text)}</span>`).join('');
    } else {
      goalsEl.hidden = true;
    }

    // 天空条
    const range = this.refs.timeRange as HTMLInputElement;
    if (!this.timeDragging) range.value = String(model.timeOfDay);
    const hh = Math.floor(model.timeOfDay) % 24;
    const mm = Math.round((model.timeOfDay - Math.floor(model.timeOfDay)) * 60);
    this.refs.timeLabel!.textContent = `${String(hh).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`;
    const auto = this.refs.autoBox!;
    auto.classList.toggle('is-on', model.autoCycle);
    auto.setAttribute('aria-pressed', String(model.autoCycle));
    auto.title = model.autoCycle ? t('time.autoOn') : t('time.autoOff');
    auto.innerHTML = `${ICON.clock}<span>${model.autoCycle ? 'ON' : 'OFF'}</span>`;

    // 选中条
    const sel = this.refs.selbar!;
    if (model.selected) {
      sel.hidden = false;
      this.refs.selName!.textContent = t('sel.placed', { name: model.selected.name });
      this.refs.selRotate!.textContent = t('sel.rotate');
      this.refs.selRemove!.textContent = t('sel.remove');
    } else {
      sel.hidden = true;
    }

    // 工具按钮态
    const undo = this.refs.undo as HTMLButtonElement;
    const redo = this.refs.redo as HTMLButtonElement;
    undo.disabled = !model.canUndo;
    redo.disabled = !model.canRedo;
    undo.title = t('dock.undo');
    redo.title = t('dock.redo');
    (this.refs.photo as HTMLButtonElement).title = t('dock.photo');
    (this.refs.share as HTMLButtonElement).title = t('dock.share');
    const fs = this.refs.fullscreen as HTMLButtonElement;
    fs.title = t('dock.fullscreen');
    fs.classList.toggle('is-on', model.fullscreen);
    (this.refs.pause as HTMLButtonElement).title = t('sheet.pause');

    // 提示语
    const hint = this.refs.hint!;
    if (model.selected) hint.textContent = t('sel.hint');
    else if (model.inHandId) hint.textContent = t('palette.tapGrid');
    else hint.textContent = t('palette.lockedHint');
  }

  sceneInsets(): { top: number; bottom: number } {
    const h = window.innerHeight || 844;
    const w = window.innerWidth || 390;
    if (this.photoMode) {
      const cs = getComputedStyle(this.root);
      const safe = (n: string): number => { const v = parseFloat(cs.getPropertyValue(n)); return Number.isFinite(v) && v > 0 ? v : 0; };
      // 与 .dio-photo__frame 的四角取景框对齐（上 safeTop+68 / 下 safeBottom+132），再留 8px 呼吸
      return { top: Math.round(safe('--dio-safe-top') + 76), bottom: Math.round(safe('--dio-safe-bottom') + 140) };
    }
    if (this.phase === 'menu' || !this.hudEl) {
      const head = this.menuEl?.querySelector<HTMLElement>('.dio-menu__head');
      const cards = this.menuEl?.querySelector<HTMLElement>('.dio-menu__cards');
      if (head && cards) {
        const hr = head.getBoundingClientRect();
        const cr = cards.getBoundingClientRect();
        const top = Math.max(40, hr.bottom + 6);
        const bottom = Math.max(120, h - cr.top + 8);
        return { top: Math.round(top), bottom: Math.round(bottom) };
      }
      return { top: Math.round(Math.max(56, h * 0.07)), bottom: Math.round(Math.max(w < 520 ? h * 0.5 : h * 0.52, 300)) };
    }
    const skyEl = this.hudEl.querySelector<HTMLElement>('.dio-skybar');
    const goalsEl = this.hudEl.querySelector<HTMLElement>('.dio-goals');
    const dockEl = this.hudEl.querySelector<HTMLElement>('.dio-dock');
    let top = skyEl?.getBoundingClientRect().bottom ?? 140;
    if (goalsEl && !goalsEl.hidden) top = Math.max(top, goalsEl.getBoundingClientRect().bottom);
    let bottom = 200;
    if (dockEl) {
      const dr = dockEl.getBoundingClientRect();
      bottom = Math.max(0, h - dr.top) + 6;
    }
    return { top: Math.round(top + 4), bottom: Math.round(bottom) };
  }

  // ------------------------------------------------------------ 飘字 / Toast / 播报

  popAt(x: number, y: number, text: string, tone: 'good' | 'bad' = 'good'): void {
    const p = h('span', `dio-pop dio-pop--${tone}`, esc(text));
    p.style.left = `${Math.round(x)}px`;
    p.style.top = `${Math.round(y)}px`;
    this.popLayer.append(p);
    window.setTimeout(() => p.remove(), 950);
  }

  toast(text: string): void {
    const t = h('div', 'dio-toast', esc(text));
    this.toastLayer.append(t);
    while (this.toastLayer.children.length > 2) this.toastLayer.firstElementChild?.remove();
    window.setTimeout(() => t.classList.add('is-out'), 2000);
    window.setTimeout(() => t.remove(), 2350);
  }

  live(text: string): void {
    this.liveEl.textContent = '';
    window.setTimeout(() => {
      this.liveEl.textContent = text;
    }, 30);
  }

  // ------------------------------------------------------------ 弹层

  showSheet(name: SheetName): void {
    if (name === 'none') {
      this.closeSheet();
      return;
    }
    const first = this.sheet === 'none';
    if (first) this.lastFocus = document.activeElement as HTMLElement | null;
    this.sheet = name;
    this.setInert(true);
    this.sheetLayer.innerHTML = '';
    this.sheetLayer.hidden = false;
    this.root.dataset.sheet = name;
    const t = (k: string, p?: Record<string, string | number>): string => this.t(k, p);
    const wrap = h('div', 'dio-sheet', `<div class="dio-sheet__inner"><div class="dio-sheet__grip" aria-hidden="true"></div><div class="dio-sheet__body"></div></div>`);
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    const body = wrap.querySelector<HTMLElement>('.dio-sheet__body')!;
    let title = '';
    let html = '';
    if (name === 'pause') {
      title = t('sheet.pause');
      const hud = this.hud;
      html = `
        <div class="dio-sheet__head"><h2 id="dio-sheet-title">${esc(title)}</h2><button class="dio-xbtn" data-action="close" aria-label="${esc(t('btn.done'))}">${ICON.close}</button></div>
        ${hud ? `<div class="dio-pause-stats"><div><b>${hud.score}</b><span>${esc(t('hud.score'))}</span></div><div><b>${hud.items}/${hud.maxItems}</b><span>${esc(t('hud.items'))}</span></div><div><b>${esc(t(`rank.${hud.rating}`))}</b><span>${esc(t('hud.rating') ?? '等级')}</span></div></div>` : ''}
        <div class="dio-sheet__btns">
          <button class="dio-btn dio-btn--primary" data-action="resume">${esc(t('btn.resume'))}</button>
          <button class="dio-btn" data-action="share">${esc(t('btn.share'))}</button>
          <button class="dio-btn" data-action="settings">${esc(t('btn.settings'))}</button>
          <button class="dio-btn" data-action="howto">${esc(t('btn.howto'))}</button>
          <button class="dio-btn" data-action="restart">${esc(t('btn.restart'))}</button>
          <button class="dio-btn dio-btn--ghost" data-action="menu">${esc(t('btn.menu'))}</button>
        </div>`;
    } else if (name === 'settings') {
      title = t('sheet.settings');
      const o = this.menu?.options ?? null;
      const cur = o ?? ({ lang: this.lang, quality: 'auto', haptics: true, autoCycle: true, tiltShift: true, gridSize: 9, startTime: 9.5 } as GameOptions);
      const seg = (key: string, opts: Array<{ v: string; label: string }>, value: string): string =>
        `<div class="dio-seg" role="group">${opts.map((op) => `<button class="dio-seg__btn ${op.v === value ? 'is-on' : ''}" data-set="${key}" data-val="${op.v}" aria-pressed="${op.v === value}">${esc(op.label)}</button>`).join('')}</div>`;
      const toggle = (key: string, value: boolean, label: string): string =>
        `<div class="dio-row"><span>${esc(label)}</span><button class="dio-switch ${value ? 'is-on' : ''}" data-toggle="${key}" role="switch" aria-checked="${value}" aria-label="${esc(label)}"><i></i></button></div>`;
      html = `
        <div class="dio-sheet__head"><h2 id="dio-sheet-title">${esc(title)}</h2><button class="dio-xbtn" data-action="close" aria-label="${esc(t('btn.done'))}">${ICON.close}</button></div>
        <div class="dio-set">
          <div class="dio-set__label">${esc(t('settings.lang'))}</div>
          ${seg('lang', [{ v: 'zh', label: '中文' }, { v: 'en', label: 'English' }], cur.lang)}
          <div class="dio-set__label">${esc(t('settings.quality'))}</div>
          ${seg('quality', [{ v: 'auto', label: t('settings.qualityAuto') }, { v: 'ultra', label: t('settings.qualityUltra') }, { v: 'high', label: t('settings.qualityHigh') }, { v: 'smooth', label: t('settings.qualitySmooth') }], cur.quality)}
          ${toggle('tiltShift', cur.tiltShift, t('settings.tiltShift'))}
          ${toggle('autoCycle', cur.autoCycle, t('settings.autoCycle'))}
          ${toggle('haptics', cur.haptics, t('settings.haptics'))}
          <div class="dio-row"><span>${esc(t('settings.mute'))}</span><button class="dio-switch ${this.muted ? 'is-on' : ''}" data-toggle="mute" role="switch" aria-checked="${this.muted}" aria-label="${esc(t('settings.mute'))}"><i></i></button></div>
          <div class="dio-row"><span>${esc(t('settings.music'))}</span><input class="dio-slider" type="range" min="0" max="1" step="0.05" value="${this.musicVol}" data-audio="music" aria-label="${esc(t('settings.music'))}" /></div>
          <div class="dio-row"><span>${esc(t('settings.sfx'))}</span><input class="dio-slider" type="range" min="0" max="1" step="0.05" value="${this.sfxVol}" data-audio="sfx" aria-label="${esc(t('settings.sfx'))}" /></div>
          <button class="dio-btn dio-btn--wide" data-action="fullscreen2">${esc(t('settings.fullscreen'))}</button>
        </div>`;
    } else if (name === 'howto') {
      title = t('sheet.howto');
      const keys = ['howto.place', 'howto.camera', 'howto.rotate', 'howto.weather', 'howto.time', 'howto.score', 'howto.photo', 'howto.share'];
      html = `
        <div class="dio-sheet__head"><h2 id="dio-sheet-title">${esc(title)}</h2><button class="dio-xbtn" data-action="close" aria-label="${esc(t('btn.done'))}">${ICON.close}</button></div>
        <ol class="dio-howto">${keys.map((k, i) => `<li><b>${i + 1}</b><span>${esc(t(k))}</span></li>`).join('')}</ol>
        <button class="dio-btn dio-btn--primary dio-btn--wide" data-action="close">${esc(t('btn.done'))}</button>`;
    } else if (name === 'share') {
      title = t('share.title');
      html = `
        <div class="dio-sheet__head"><h2 id="dio-sheet-title">${esc(title)}</h2><button class="dio-xbtn" data-action="close" aria-label="${esc(t('btn.done'))}">${ICON.close}</button></div>
        <div class="dio-share">
          <div class="dio-set__label">${esc(t('share.myCode'))}</div>
          <div class="dio-share__code-row">
            <textarea class="dio-share__code" id="dio-share-code" readonly rows="2" spellcheck="false" aria-label="${esc(t('share.myCode'))}"></textarea>
            <button class="dio-btn dio-btn--primary dio-share__copy" data-action="copy">${ICON.copy}<span>${esc(t('share.copy'))}</span></button>
          </div>
          <div class="dio-share__meta" id="dio-share-meta"></div>
          <div class="dio-set__label">${esc(t('share.importTitle'))}</div>
          <textarea class="dio-share__import" id="dio-share-import" rows="2" spellcheck="false" placeholder="${esc(t('share.importPlaceholder'))}" aria-label="${esc(t('share.importPlaceholder'))}"></textarea>
          <div class="dio-share__err" id="dio-share-err" role="alert"></div>
          <button class="dio-btn dio-btn--wide" data-action="import">${esc(t('share.importBtn'))}</button>
        </div>`;
    } else if (name === 'themes') {
      title = t('themes.title');
      html = `
        <div class="dio-sheet__head"><h2 id="dio-sheet-title">${esc(title)}</h2><button class="dio-xbtn" data-action="close" aria-label="${esc(t('btn.done'))}">${ICON.close}</button></div>
        <p class="dio-themes__desc">${esc(t('themes.desc'))}</p>
        <div class="dio-themes">${this.themeCards
          .map(
            (c) => `<button class="dio-theme ${c.done ? 'is-done' : ''}" data-theme="${c.index}">
              <span class="dio-theme__no">${String(c.index + 1).padStart(2, '0')}</span>
              <span class="dio-theme__main">
                <span class="dio-theme__title">${esc(c.title)}${c.done ? ` <em>★ ${esc(t('themes.done'))}</em>` : ''}</span>
                <span class="dio-theme__desc">${esc(c.desc)}</span>
                <span class="dio-theme__goals">${c.goals.map((g) => `<i>${esc(g)}</i>`).join('')}</span>
              </span>
              <span class="dio-theme__best">${c.best > 0 ? esc(t('themes.best', { score: c.best })) : esc(t('themes.none'))}</span>
            </button>`,
          )
          .join('')}</div>`;
    }
    body.innerHTML = html;
    wrap.setAttribute('aria-labelledby', 'dio-sheet-title');
    this.sheetLayer.append(wrap);
    // 入场动画
    requestAnimationFrame(() => this.sheetLayer.classList.add('is-open'));

    // 弹层内事件
    const layer = this.sheetLayer;
    const onClick = (ev: Event): void => {
      const target = ev.target as HTMLElement;
      if (target === layer) {
        this.handlers.onCloseSheet();
        return;
      }
      const seg = target.closest<HTMLElement>('[data-set]');
      if (seg) {
        const key = seg.dataset.set!;
        const val = seg.dataset.val!;
        if (key === 'lang') this.handlers.onSetting('lang', val as GameOptions['lang']);
        else if (key === 'quality') this.handlers.onSetting('quality', val as GameOptions['quality']);
        return;
      }
      const tog = target.closest<HTMLElement>('[data-toggle]');
      if (tog) {
        const key = tog.dataset.toggle!;
        const on = !tog.classList.contains('is-on');
        if (key === 'mute') this.handlers.onSetting('mute' as never, on as never);
        else this.handlers.onSetting(key as keyof GameOptions, on as never);
        return;
      }
      const th = target.closest<HTMLElement>('[data-theme]');
      if (th) {
        this.handlers.onPlayTheme(Number(th.dataset.theme));
        return;
      }
      const btn = target.closest<HTMLElement>('[data-action]');
      if (!btn) return;
      const act = btn.dataset.action;
      if (act === 'close') this.handlers.onCloseSheet();
      else if (act === 'resume') this.handlers.onResume();
      else if (act === 'share') this.handlers.onOpenSheet('share');
      else if (act === 'settings') this.handlers.onOpenSheet('settings');
      else if (act === 'howto') this.handlers.onOpenSheet('howto');
      else if (act === 'restart') this.handlers.onRestart();
      else if (act === 'menu') this.handlers.onToMenu();
      else if (act === 'fullscreen2') this.handlers.onFullscreen();
      else if (act === 'copy') this.handlers.onCopyShare();
      else if (act === 'import') {
        const ta = this.sheetLayer.querySelector<HTMLTextAreaElement>('#dio-share-import');
        this.handlers.onImportShare(ta?.value ?? '');
      }
    };
    const onInput = (ev: Event): void => {
      const target = ev.target as HTMLElement;
      const audio = target.dataset.audio;
      if (audio === 'music') this.handlers.onSetMusic(Number((target as HTMLInputElement).value));
      else if (audio === 'sfx') this.handlers.onSetSfx(Number((target as HTMLInputElement).value));
    };
    layer.onclick = onClick;
    layer.oninput = onInput;
    if (name === 'share' && this.share) this.setShareData(this.share.code, this.share.bytes, this.share.empty);
    // 初始焦点
    requestAnimationFrame(() => {
      const list = this.focusables();
      (list[0] ?? wrap).focus?.();
    });
  }

  setThemeCards(cards: ThemeCardModel[]): void {
    this.themeCards = cards;
    if (this.sheet === 'themes') this.showSheet('themes');
  }

  setShareData(code: string, bytes: number, empty = false): void {
    this.share = { code, bytes, empty };
    if (this.sheet !== 'share') return;
    const ta = this.sheetLayer.querySelector<HTMLTextAreaElement>('#dio-share-code');
    const meta = this.sheetLayer.querySelector<HTMLElement>('#dio-share-meta');
    if (ta) ta.value = code;
    if (meta) meta.textContent = empty ? this.t('share.empty') : this.t('share.bytes', { bytes });
    const copy = this.sheetLayer.querySelector<HTMLButtonElement>('.dio-share__copy');
    if (copy) copy.disabled = empty || !code;
  }

  setShareError(text: string): void {
    const el = this.sheetLayer.querySelector<HTMLElement>('#dio-share-err');
    if (el) el.textContent = text;
  }

  setPhotoCard(url: string): void {
    this.photoCardUrl = url;
    this.photoCardVisible = true;
    this.photoLayer.innerHTML = `
      <div class="dio-photo__result" role="dialog" aria-modal="true" aria-label="${esc(this.t('photo.cardTitle'))}">
        <div class="dio-photo__shot"><img src="${url}" alt="${esc(this.t('photo.cardTitle'))}" /></div>
        <p class="dio-photo__saved">${esc(this.t('photo.saved'))}</p>
        <div class="dio-photo__row">
          <button class="dio-btn dio-btn--primary" data-paction="download">${ICON.download}<span>${esc(this.t('photo.download'))}</span></button>
          <button class="dio-btn" data-paction="retake">${esc(this.t('photo.retake'))}</button>
        </div>
      </div>`;
    this.photoLayer.hidden = false;
    this.photoLayer.classList.add('is-card');
    this.photoLayer.onclick = (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLElement>('[data-paction]');
      if (!btn) return;
      if (btn.dataset.paction === 'download') this.handlers.onDownloadPhoto();
      else this.handlers.onRetakePhoto();
    };
    requestAnimationFrame(() => this.photoLayer.querySelector<HTMLElement>('[data-paction="download"]')?.focus());
  }

  closePhotoCard(): void {
    this.photoCardVisible = false;
    this.photoCardUrl = '';
    this.photoLayer.classList.remove('is-card');
    this.renderPhotoOverlay();
    if (this.phase === 'playing') this.handlers.onRetakePhoto();
  }

  /** 拍照模式的纯取景界面（顶部退出 + 底部快门） */
  private photoMode = false;

  setPhotoMode(on: boolean): void {
    this.photoMode = !!on;
    if (on) {
      this.photoCardVisible = false;
      this.photoLayer.classList.remove('is-card');
      this.renderPhotoOverlay();
      this.photoLayer.hidden = false;
      if (this.hudEl) this.hudEl.hidden = true;
      this.setInert(true);
    } else {
      this.photoLayer.hidden = true;
      this.photoLayer.innerHTML = '';
      this.photoLayer.onclick = null;
      this.setInert(false);
      if (this.hudEl) this.hudEl.hidden = this.phase !== 'playing';
    }
  }

  private renderPhotoOverlay(): void {
    if (this.photoCardVisible) return;
    this.photoLayer.innerHTML = `
      <div class="dio-photo__top">
        <button class="dio-iconbtn" data-paction="exit" aria-label="${esc(this.t('photo.exit'))}">${ICON.back}</button>
        <div class="dio-photo__label">${esc(this.t('photo.title'))}</div>
        <div class="dio-photo__spacer"></div>
      </div>
      <div class="dio-photo__frame" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <div class="dio-photo__bottom">
        <p class="dio-photo__hint">${esc(this.t('photo.hint'))}</p>
        <button class="dio-shutter" data-paction="shoot" aria-label="${esc(this.t('photo.shoot'))}">${ICON.shutter}</button>
      </div>`;
    this.photoLayer.onclick = (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLElement>('[data-paction]');
      if (!btn) return;
      if (btn.dataset.paction === 'exit') this.handlers.onExitPhoto();
      else if (btn.dataset.paction === 'shoot') this.handlers.onShoot();
    };
    // 取景层空白处不拦截画布拖拽：只有顶部 / 底部条接收事件
  }

  closeSheet(): void {
    if (this.sheet === 'none') return;
    this.sheet = 'none';
    this.sheetLayer.classList.remove('is-open');
    this.sheetLayer.innerHTML = '';
    this.sheetLayer.hidden = true;
    this.sheetLayer.onclick = null;
    this.sheetLayer.oninput = null;
    this.root.dataset.sheet = 'none';
    this.setInert(false);
    try {
      this.lastFocus?.focus?.();
    } catch {
      /* ignore */
    }
  }

  get photoCardOpen(): boolean {
    return this.photoCardVisible;
  }

  /** 主控在继续取景前同步关闭明信片状态（不触发回调） */
  setPhotoCardOpen(v: boolean): void {
    this.photoCardVisible = !!v;
    if (!v) {
      this.photoCardUrl = '';
      this.photoLayer.classList.remove('is-card');
    }
  }

  setHudVisible(on: boolean): void {
    if (this.hudEl) this.hudEl.hidden = !on;
  }

  get openSheet(): SheetName {
    return this.sheet;
  }

  setAudioUI(muted: boolean, music: number, sfx: number): void {
    this.muted = muted;
    this.musicVol = music;
    this.sfxVol = sfx;
  }
}