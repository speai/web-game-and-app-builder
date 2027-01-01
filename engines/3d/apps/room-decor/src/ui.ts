// room-decor DOM 界面：主菜单 / 装修 HUD（顶栏、目标、底托盘、快捷条、装修按钮）/ 底部抽屉式弹层（设置、玩法、主题列表、评分、装修、分享码、照片、结算）
// 全部用字符串模板渲染 + 事件委托（data-act），不引入任何 UI 框架；所有可点目标 ≥ 44px。

import {
  BREAKDOWN_LABELS,
  CATEGORY_LABELS,
  ROOM_TASKS,
  STYLE_LABELS,
  WALLPAPERS,
  FLOORINGS,
  goalLabel,
  type ItemCategory,
  type ItemDef,
  type RoomEvaluation,
  type RoomMode,
  type RoomTask,
  type StyleTag,
  type TimeOfDay,
} from '@games3d/kernel-room-decor';
import { translate, type Lang } from './i18n.js';
import {
  CATEGORY_TABS,
  ITEM_LIST,
  artTextureUrl,
  assetUrl,
  flooringName,
  itemName,
  wallpaperName,
  type GameOptions,
  type ProgressRecord,
} from './options.js';

export function esc(v: unknown): string {
  return String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const ICON_PATHS: Record<string, string> = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  undo: '<path d="M9 7L4 12l5 5"/><path d="M4 12h9a5.5 5.5 0 015.5 5.5V19"/>',
  redo: '<path d="M15 7l5 5-5 5"/><path d="M20 12h-9a5.5 5.5 0 00-5.5 5.5V19"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/>',
  moon: '<path d="M20.2 14.6A8.3 8.3 0 019.4 3.8 8.4 8.4 0 1020.2 14.6z"/>',
  rotate: '<path d="M4 12a8 8 0 0113.7-5.6L20 8.5"/><path d="M20 4v4.5h-4.5"/><path d="M20 12a8 8 0 01-13.7 5.6L4 15.5"/><path d="M4 20v-4.5h4.5"/>',
  palette: '<path d="M12 3a9 9 0 100 18c1.3 0 2-.8 2-1.8 0-.9-.6-1.6-.6-2.2 0-.8.6-1.3 1.6-1.3H17a4 4 0 004-4C21 6.7 17 3 12 3z"/><circle cx="7.6" cy="11.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="10.6" cy="7.6" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="7.8" r="1.1" fill="currentColor" stroke="none"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.2 7l1 13h9.6l1-13"/><path d="M10 11v5.5M14 11v5.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  share: '<path d="M12 15.5V4"/><path d="M8 8l4-4 4 4"/><path d="M5 13v6.5h14V13"/>',
  camera: '<path d="M3.5 8.5h4L9 6h6l1.5 2.5h4v10.5h-17z"/><circle cx="12" cy="13.5" r="3.2"/>',
  gear: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h7M15 17h5"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="13" cy="17" r="2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r="0.9" fill="currentColor" stroke="none"/>',
  home: '<path d="M3.5 11.2L12 4l8.5 7.2V20h-5.6v-5.8H9.1V20H3.5z"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  decor: '<path d="M4 5.5h11a1.5 1.5 0 011.5 1.5v3A1.5 1.5 0 0115 11.5H4z"/><path d="M16.5 8.5H19a1 1 0 011 1v3a1 1 0 01-1 1h-6.5v3"/><path d="M10.8 16.5h3.4v4.5h-3.4z"/>',
  flag: '<path d="M6 21V4"/><path d="M6 4.5h11l-2.4 3.8L17 12H6"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>',
  download: '<path d="M12 4v11"/><path d="M7 10.5l5 5 5-5"/><path d="M5 20h14"/>',
  copy: '<rect x="9" y="9" width="10.5" height="11.5" rx="2"/><path d="M5.5 15.5V5.5a1.5 1.5 0 011.5-1.5h9"/>',
  play: '<path d="M7 4.8l12 7.2-12 7.2z" fill="currentColor" stroke="none"/>',
  palette2: '<path d="M12 3a9 9 0 100 18c1.3 0 2-.8 2-1.8 0-.9-.6-1.6-.6-2.2 0-.8.6-1.3 1.6-1.3H17a4 4 0 004-4C21 6.7 17 3 12 3z"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 010 6M18 6.5a8 8 0 010 11"/>',
};

export function icon(name: string, size = 22): string {
  const body = ICON_PATHS[name] ?? ICON_PATHS.info!;
  return `<svg class="rm-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export interface MenuModel {
  lang: Lang;
  mode: RoomMode;
  brandTitle: string;
  brandSub: string;
  freeBest: number;
  daily: { taskName: string; best: number; stars: number };
  taskStarsTotal: number;
  taskMaxStars: number;
  taskBestCount: number;
  dailyKey: string;
  hasInstall: boolean;
}

export interface GoallessRow {
  label: string;
  have: number;
  need: number;
  done: boolean;
}

export interface PlayModel {
  lang: Lang;
  mode: RoomMode;
  title: string;
  subtitle: string;
  score: number;
  stars: number;
  spent: number;
  budget: number | null;
  overBudget: boolean;
  canUndo: boolean;
  canRedo: boolean;
  time: TimeOfDay;
  placing: { itemId: string; def: ItemDef; rot: number; color: number } | null;
  selected: { uid: string; def: ItemDef; color: number } | null;
  category: ItemCategory | 'all';
  goals: GoallessRow[];
  goalsOpen: boolean;
  traySig: string;
}

export interface TaskRow {
  task: RoomTask;
  lang: Lang;
  best: { best: number; stars: number } | null;
}

const T = (lang: Lang, key: string, params?: Record<string, string | number>) => translate(lang, key, params);

const STARS = (n: number): string => {
  let s = '';
  for (let i = 0; i < 3; i += 1) s += `<span class="rm-star ${i < n ? 'is-on' : ''}">★</span>`;
  return s;
};

function catLabel(lang: Lang, cat: ItemCategory | 'all'): string {
  if (cat === 'all') return T(lang, 'tray.all');
  if (lang === 'en') return CATEGORY_LABELS[cat]?.en ?? cat;
  return CATEGORY_LABELS[cat]?.zh ?? cat;
}

function paletteDots(def: ItemDef, active?: number): string {
  return `<span class="rm-dots">${def.palette
    .map((c, i) => `<i style="background:${esc(c)}" class="${active === i ? 'is-on' : ''}"></i>`)
    .join('')}</span>`;
}

export class RoomUI {
  private readonly root: HTMLElement;
  private readonly modalRoot: HTMLElement;
  private readonly toastRoot: HTMLElement;
  private readonly live: HTMLElement;
  private modal: string | null = null;
  private refs: Record<string, HTMLElement | null> = {};
  private lastTraySig = '';
  private lastPlacingId = '';
  private lastCat: ItemCategory | 'all' = 'all';
  private menuHtml = '';

  constructor(root: HTMLElement) {
    this.root = root;
    root.innerHTML = `<div class="rm-screens"></div><div class="rm-modal-root"></div><div class="rm-toasts" aria-live="polite"></div><div class="rm-sr" role="status" aria-live="polite"></div>`;
    this.modalRoot = root.querySelector('.rm-modal-root') as HTMLElement;
    this.toastRoot = root.querySelector('.rm-toasts') as HTMLElement;
    this.live = root.querySelector('.rm-sr') as HTMLElement;
  }

  private get screens(): HTMLElement {
    return this.root.querySelector('.rm-screens') as HTMLElement;
  }

  private ref(name: string): HTMLElement | null {
    return (this.refs[name] ??= this.root.querySelector(`[data-ref="${name}"]`));
  }

  announce(text: string): void {
    if (this.live) this.live.textContent = text;
  }

  // -------------------------------------------------------------------------
  // 主菜单
  // -------------------------------------------------------------------------

  renderMenu(m: MenuModel): void {
    const lang = m.lang;
    const dailyLine = m.daily.best > 0 ? T(lang, 'menu.best') + ` ${m.daily.best}` : T(lang, 'menu.noRecord');
    const taskLine = m.taskBestCount > 0 ? `${m.taskStarsTotal}/${m.taskMaxStars} ★` : T(lang, 'menu.noRecord');
    const freeLine = m.freeBest > 0 ? T(lang, 'menu.freeBest', { n: m.freeBest }) : T(lang, 'menu.noRecord');
    const cta = (mode: RoomMode): string => {
      if (mode === 'free') return m.freeBest > 0 ? T(lang, 'menu.continue') : T(lang, 'menu.startFree');
      if (mode === 'task') return T(lang, 'menu.startTask');
      return T(lang, 'menu.startDaily');
    };
    const card = (mode: RoomMode, ico: string, title: string, desc: string, meta: string, extra = ''): string => `
      <button class="rm-modecard ${m.mode === mode ? 'is-active' : ''}" data-act="menu-mode" data-mode="${mode}" aria-pressed="${m.mode === mode ? 'true' : 'false'}">
        <span class="rm-mode-ico">${icon(ico, 26)}</span>
        <span class="rm-mode-text"><b>${esc(title)}</b><small>${esc(desc)}</small></span>
        <span class="rm-mode-meta">${extra}${esc(meta)}</span>
      </button>`;
    const html = `
      <section class="rm-menu" aria-label="${esc(T(lang, 'brand.title'))}">
        <div class="rm-menu-top">
          <div class="rm-menu-kicker">${icon('sparkle', 14)}<span>${esc(m.brandSub)}</span></div>
          <h1 class="rm-brand">${esc(m.brandTitle)}</h1>
          <div class="rm-brandsub">${esc(m.brandSub)}</div>
          <p class="rm-tagline">${esc(T(lang, 'brand.tagline'))}</p>
        </div>
        <div class="rm-menu-bottom">
          <div class="rm-modes" role="group" aria-label="${esc(T(lang, 'brand.title'))}">
            ${card('free', 'home', T(lang, 'menu.modeFree'), T(lang, 'menu.modeFreeDesc'), freeLine)}
            ${card('task', 'flag', T(lang, 'menu.modeTask'), T(lang, 'menu.modeTaskDesc'), taskLine)}
            ${card('daily', 'sparkle', T(lang, 'menu.modeDaily'), `${T(lang, 'menu.today')} · ${m.daily.taskName}`, dailyLine)}
          </div>
          <button class="rm-cta" data-act="menu-start">
            <span>${esc(cta(m.mode))}</span>${icon('arrow', 22)}
          </button>
          <div class="rm-menu-tools">
            <button class="rm-tool" data-act="howto">${icon('info', 18)}<span>${esc(T(lang, 'menu.howto'))}</span></button>
            <button class="rm-tool" data-act="settings">${icon('gear', 18)}<span>${esc(T(lang, 'menu.settings'))}</span></button>
            <button class="rm-tool" data-act="fullscreen">${icon('expand', 18)}<span>${esc(T(lang, 'menu.fullscreen'))}</span></button>
            ${m.hasInstall ? `<button class="rm-tool rm-tool--install" data-act="install">${icon('download', 18)}<span>${esc(lang === 'en' ? 'Install App' : '安装到桌面')}</span></button>` : ''}
          </div>
          <div class="rm-menu-ver">旗舰 16 · Cozy Room · v0.27.0</div>
        </div>
      </section>`;
    if (html !== this.menuHtml) {
      this.menuHtml = html;
      this.screens.innerHTML = html;
      this.refs = {};
    }
  }

  // -------------------------------------------------------------------------
  // 装修界面
  // -------------------------------------------------------------------------

  private trayHtml(m: PlayModel): string {
    const lang = m.lang;
    const cats = CATEGORY_TABS.map((c) => `<button class="rm-cat ${m.category === c ? 'is-active' : ''}" data-act="category" data-cat="${c}" aria-pressed="${m.category === c ? 'true' : 'false'}">${esc(catLabel(lang, c))}</button>`).join('');
    const cards = ITEM_LIST.filter((d) => m.category === 'all' || d.cat === m.category)
      .map((d) => {
        const active = m.placing?.itemId === d.id;
        const art = artTextureUrl(d.id);
        const swatch = art
          ? `<span class="rm-card-swatch rm-card-swatch--img"><img src="${esc(assetUrl(art))}" alt="" draggable="false" /></span>`
          : `<span class="rm-card-swatch" style="--c:${esc(d.palette[0])};--c2:${esc(d.palette[1] ?? d.palette[0])}"><i></i></span>`;
        return `<button class="rm-card ${active ? 'is-active' : ''}" data-act="pick-item" data-id="${d.id}" aria-pressed="${active ? 'true' : 'false'}">
          ${swatch}
          <span class="rm-card-text"><b>${esc(itemName(d, lang))}</b><small>${esc(T(lang, 'tray.price', { n: d.budget }))}${d.slot === 'wall' ? ` · ${d.tier === 1 ? '↑' : '↓'}` : ''}</small></span>
        </button>`;
      })
      .join('');
    return `<div class="rm-cats" role="tablist" aria-label="${esc(T(lang, 'tray.all'))}">${cats}</div><div class="rm-cards" role="group">${cards}</div>`;
  }

  renderPlay(m: PlayModel): void {
    const lang = m.lang;
    this.menuHtml = '';
    this.lastTraySig = '';
    this.lastPlacingId = m.placing?.itemId ?? '';
    this.lastCat = m.category;
    const html = `
      <section class="rm-play" data-playing="1" aria-label="${esc(T(lang, 'a11y.region'))}">
        <header class="rm-topbar">
          <button class="rm-iconbtn rm-back" data-act="back" aria-label="${esc(T(lang, 'hud.back'))}">${icon('back', 24)}</button>
          <div class="rm-titlewrap">
            <div class="rm-roomname" data-ref="roomname"></div>
            <div class="rm-roommode" data-ref="roommode"></div>
          </div>
          <div class="rm-badges">
            <button class="rm-badge rm-badge--score" data-act="score" aria-label="${esc(T(lang, 'score.title'))}">
              <span class="rm-badge-k">${esc(T(lang, 'hud.score'))}</span>
              <b data-ref="score">0</b>
              <span class="rm-stars rm-stars--sm" data-ref="scoreStars"></span>
            </button>
            <span class="rm-badge rm-badge--budget" data-ref="budgetChip">
              <span class="rm-badge-k">${esc(T(lang, 'hud.budget'))}</span>
              <b data-ref="budget"></b>
            </span>
          </div>
          <div class="rm-topactions">
            <button class="rm-iconbtn" data-act="undo" data-ref="undoBtn" aria-label="${esc(T(lang, 'common.undo'))}">${icon('undo', 22)}</button>
            <button class="rm-iconbtn" data-act="redo" data-ref="redoBtn" aria-label="${esc(T(lang, 'common.redo'))}">${icon('redo', 22)}</button>
            <button class="rm-iconbtn" data-act="time" data-ref="timeBtn" aria-label="${esc(T(lang, 'sheet.time'))}"></button>
          </div>
        </header>
        <div class="rm-hint" data-ref="hint" hidden></div>
        <aside class="rm-goals" data-ref="goals" hidden></aside>
        <div class="rm-quickbar" data-ref="quickbar" hidden></div>
        <button class="rm-decorbtn" data-act="decor" aria-label="${esc(T(lang, 'sheet.decorTitle'))}">${icon('decor', 24)}<span>${esc(T(lang, 'hud.decor'))}</span></button>
        <footer class="rm-tray" data-ref="tray"></footer>
      </section>`;
    this.screens.innerHTML = html;
    this.refs = {};
    this.updatePlay(m);
  }

  updatePlay(m: PlayModel): void {
    const lang = m.lang;
    const set = (name: string, text: string): void => {
      const el = this.ref(name);
      if (el && el.textContent !== text) el.textContent = text;
    };
    set('roomname', m.title);
    set('roommode', m.subtitle);
    set('score', String(m.score));
    const starsEl = this.ref('scoreStars');
    if (starsEl) starsEl.innerHTML = STARS(m.stars);
    const chip = this.ref('budgetChip');
    if (chip) {
      chip.hidden = m.budget === null;
      chip.classList.toggle('is-over', m.overBudget);
      set('budget', m.budget === null ? '' : `¥${m.spent}/${m.budget}`);
    }
    const undo = this.ref('undoBtn') as HTMLButtonElement | null;
    const redo = this.ref('redoBtn') as HTMLButtonElement | null;
    if (undo) undo.disabled = !m.canUndo;
    if (redo) redo.disabled = !m.canRedo;
    const timeBtn = this.ref('timeBtn');
    if (timeBtn) {
      const wantNight = m.time === 'day';
      timeBtn.innerHTML = wantNight ? icon('moon', 22) : icon('sun', 22);
      timeBtn.title = wantNight ? T(lang, 'hud.night') : T(lang, 'hud.day');
      timeBtn.setAttribute('aria-label', `${T(lang, 'sheet.time')}：${m.time === 'day' ? T(lang, 'hud.day') : T(lang, 'hud.night')} → ${wantNight ? T(lang, 'hud.night') : T(lang, 'hud.day')}`);
    }

    // 提示条
    const hint = this.ref('hint');
    if (hint) {
      const showHint = Boolean(m.placing) || Boolean(m.selected);
      hint.hidden = !showHint;
      if (showHint) {
        const html = m.placing
          ? `${icon('plus', 18)}<span class="rm-hint-text"><b>${esc(T(lang, 'tray.placing', { name: itemName(m.placing.def, lang) }))}</b><small>${esc(T(lang, 'tray.placingHint'))}</small></span><button class="rm-hint-done" data-act="cancel-placing">${esc(T(lang, 'common.done'))}</button>`
          : `${icon('check', 18)}<span class="rm-hint-text"><b>${esc(T(lang, 'tray.selected', { name: itemName(m.selected!.def, lang) }))}</b></span>`;
        if (hint.dataset.sig !== html) {
          hint.dataset.sig = html;
          hint.innerHTML = html;
        }
      } else {
        hint.dataset.sig = '';
      }
    }

    // 目标面板
    const goals = this.ref('goals');
    if (goals) {
      if (m.goals.length === 0) {
        goals.hidden = true;
        goals.innerHTML = '';
      } else {
        goals.hidden = false;
        const done = m.goals.filter((g) => g.done).length;
        const sig = JSON.stringify([m.goals, m.goalsOpen, lang, done]);
        if (goals.dataset.sig !== sig) {
          goals.dataset.sig = sig;
          goals.classList.toggle('is-open', m.goalsOpen);
          const rows = m.goals
            .map((g) => `<li class="${g.done ? 'is-done' : ''}"><span class="rm-goal-check">${g.done ? icon('check', 14) : ''}</span><span class="rm-goal-label">${esc(g.label)}</span><span class="rm-goal-count">${g.have}/${g.need}</span></li>`)
            .join('');
          goals.innerHTML = `<button class="rm-goals-toggle" data-act="toggle-goals" aria-expanded="${m.goalsOpen ? 'true' : 'false'}">${icon('target', 18)}<b>${esc(T(lang, 'hud.goals'))}</b><span class="rm-goals-count">${done}/${m.goals.length}</span><span class="rm-goals-caret">▾</span></button><ul class="rm-goal-list">${rows}</ul>`;
        }
      }
    }

    // 快捷条
    const quick = this.ref('quickbar');
    if (quick) {
      if (!m.selected) {
        quick.hidden = true;
        quick.innerHTML = '';
      } else {
        const d = m.selected.def;
        const canRotate = d.slot !== 'wall';
        const html = `<span class="rm-quick-name">${esc(itemName(d, lang))}</span>
          ${canRotate ? `<button class="rm-quick-btn" data-act="rotate" aria-label="${esc(T(lang, 'common.rotate'))}">${icon('rotate', 22)}<span>${esc(T(lang, 'common.rotate'))}</span></button>` : ''}
          <button class="rm-quick-btn" data-act="recolor" aria-label="${esc(T(lang, 'common.color'))}">${icon('palette', 22)}<span>${esc(T(lang, 'common.color'))}</span></button>
          <button class="rm-quick-btn rm-quick-btn--danger" data-act="remove" aria-label="${esc(T(lang, 'common.delete'))}">${icon('trash', 22)}<span>${esc(T(lang, 'common.delete'))}</span></button>`;
        if (quick.dataset.sig !== html) {
          quick.dataset.sig = html;
          quick.innerHTML = html;
        }
        quick.hidden = false;
        // 宽色点提示
        quick.title = `${d.name} · ${d.palette.join(' / ')}`;
      }
    }

    // 播放区状态类（控制装饰按钮避让）
    const play = this.root.querySelector('.rm-play');
    if (play) {
      play.classList.toggle('has-quickbar', Boolean(m.selected));
      play.classList.toggle('is-placing', Boolean(m.placing));
    }

    // 底托盘
    const tray = this.ref('tray');
    if (tray) {
      const sig = `${m.traySig}|${m.category}|${m.placing?.itemId ?? ''}`;
      if (sig !== this.lastTraySig) {
        const prevCats = tray.querySelector('.rm-cats');
        const prevScroll = prevCats ? prevCats.scrollLeft : 0;
        tray.innerHTML = this.trayHtml(m);
        this.lastTraySig = sig;
        const cats = tray.querySelector('.rm-cats');
        if (cats && this.lastCat === m.category) cats.scrollLeft = prevScroll;
        else {
          const active = tray.querySelector('.rm-cat.is-active');
          if (active && typeof (active as HTMLElement).scrollIntoView === 'function') {
            try {
              (active as HTMLElement).scrollIntoView({ block: 'nearest', inline: 'center' });
            } catch {
              /* ignore */
            }
          }
        }
        this.lastCat = m.category;
        this.lastPlacingId = m.placing?.itemId ?? '';
      }
    }
  }

  // -------------------------------------------------------------------------
  // 弹层
  // -------------------------------------------------------------------------

  private openModal(kind: string, title: string, body: string, opts: { accent?: string; wide?: boolean; sub?: string } = {}): void {
    this.modal = kind;
    const appEl = document.getElementById('app');
    if (appEl) {
      if (kind === 'result') appEl.dataset.result = '1';
      else delete appEl.dataset.result;
    }
    this.modalRoot.innerHTML = `
      <div class="rm-modal-bg" data-act="modal-bg">
        <div class="rm-modal rm-modal--${kind} ${opts.wide ? 'rm-modal--wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}" data-stop="1">
          <div class="rm-modal-head">
            <div class="rm-modal-titles"><h2>${esc(title)}</h2>${opts.sub ? `<p>${esc(opts.sub)}</p>` : ''}</div>
            <button class="rm-iconbtn rm-modal-close" data-act="close-modal" aria-label="${esc(T('zh', 'common.close'))}">${icon('close', 22)}</button>
          </div>
          <div class="rm-modal-body">${body}</div>
        </div>
      </div>`;
    requestAnimationFrame(() => {
      const bg = this.modalRoot.querySelector('.rm-modal-bg');
      if (bg) bg.classList.add('is-in');
    });
  }

  closeModal(): void {
    const wasResult = this.modal === 'result';
    this.modal = null;
    this.modalRoot.innerHTML = '';
    if (wasResult) {
      const appEl = document.getElementById('app');
      if (appEl) delete appEl.dataset.result;
    }
  }

  modalKind(): string | null {
    return this.modal;
  }

  openHowto(lang: Lang): void {
    const lines = ['l1', 'l2', 'l3', 'l4', 'l5', 'l6'].map((k, i) => `<li><span class="rm-howto-n">${i + 1}</span><p>${esc(T(lang, `howto.${k}`))}</p></li>`).join('');
    this.openModal('howto', T(lang, 'howto.title'), `<ol class="rm-howto">${lines}</ol><div class="rm-modal-foot"><button class="rm-btn rm-btn--primary" data-act="close-modal">${esc(T(lang, 'common.ok'))}</button></div>`);
  }

  openSettings(lang: Lang, options: GameOptions): void {
    const seg = (act: string, cur: string, items: { v: string; label: string }[]): string =>
      `<div class="rm-seg">${items.map((it) => `<button class="rm-seg-btn ${cur === it.v ? 'is-on' : ''}" data-act="${act}" data-v="${it.v}" aria-pressed="${cur === it.v}">${esc(it.label)}</button>`).join('')}</div>`;
    const tog = (act: string, on: boolean, label: string, hint: string): string => `
      <div class="rm-setrow"><div class="rm-settxt"><b>${esc(label)}</b><small>${esc(hint)}</small></div>
      <button class="rm-switch ${on ? 'is-on' : ''}" data-act="${act}" role="switch" aria-checked="${on}" aria-label="${esc(label)}"><span></span></button></div>`;
    const body = `
      <div class="rm-setgroup">
        <h3>${esc(T(lang, 'settings.lang'))}</h3>
        ${seg('set-lang', options.lang, [
          { v: 'zh', label: T(lang, 'settings.langZh') },
          { v: 'en', label: T(lang, 'settings.langEn') },
        ])}
      </div>
      <div class="rm-setgroup">
        <h3>${esc(T(lang, 'settings.quality'))}</h3>
        ${seg('set-quality', options.quality, [
          { v: 'auto', label: T(lang, 'settings.qualityAuto') },
          { v: 'ultra', label: T(lang, 'settings.qualityUltra') },
          { v: 'high', label: T(lang, 'settings.qualityHigh') },
          { v: 'smooth', label: T(lang, 'settings.qualitySmooth') },
        ])}
      </div>
      <div class="rm-setgroup">
        ${tog('toggle-haptics', options.haptics, T(lang, 'settings.haptics'), lang === 'en' ? 'Subtle vibration on actions (if supported)' : '操作成功时轻震反馈（需设备支持）')}
        ${tog('toggle-starter', options.starter, T(lang, 'settings.starter'), T(lang, 'settings.starterHint'))}
        ${tog('toggle-tilt', options.photoTilt, T(lang, 'settings.tilt'), T(lang, 'settings.tiltHint'))}
      </div>
      <p class="rm-sethint">${esc(T(lang, 'settings.hint'))}</p>
      <div class="rm-modal-foot rm-modal-foot--split">
        <button class="rm-btn" data-act="ask-reset-options">${esc(T(lang, 'settings.reset'))}</button>
        <button class="rm-btn rm-btn--primary" data-act="close-modal">${esc(T(lang, 'common.done'))}</button>
      </div>`;
    this.openModal('settings', T(lang, 'settings.title'), body);
  }

  openTasks(rows: TaskRow[]): void {
    const lang = rows[0]?.lang ?? 'zh';
    const cards = rows
      .map(({ task, best }) => {
        const style = lang === 'en' ? STYLE_LABELS[task.style as StyleTag]?.en ?? task.style : STYLE_LABELS[task.style as StyleTag]?.zh ?? task.style;
        const name = lang === 'en' ? task.titleEn : task.title;
        const desc = lang === 'en' ? task.descEn : task.desc;
        const bestLine = best ? T(lang, 'tasks.best', { s: best.stars, n: best.best }) : T(lang, 'menu.noRecord');
        return `<button class="rm-task" data-act="start-task" data-id="${esc(task.id)}">
          <span class="rm-task-ico">${icon('flag', 22)}</span>
          <span class="rm-task-body">
            <span class="rm-task-top"><b>${esc(name)}</b><span class="rm-task-style">${esc(style)}</span></span>
            <small class="rm-task-desc">${esc(desc)}</small>
            <span class="rm-task-meta"><span>${esc(T(lang, 'tasks.budget', { n: task.budget }))}</span><span>${esc(T(lang, 'tasks.par', { n: task.par }))}</span><span>${esc(bestLine)}</span></span>
          </span>
          <span class="rm-task-go">${icon('arrow', 20)}</span>
        </button>`;
      })
      .join('');
    this.openModal('tasks', T(lang, 'tasks.title'), `<p class="rm-lead">${esc(T(lang, 'tasks.desc'))}</p><div class="rm-task-list">${cards}</div>`, { wide: true, sub: `${rows.length} ${lang === 'en' ? 'themes' : '个主题'}` });
  }

  openDaily(lang: Lang, task: RoomTask, dayKey: string, todayBest: { best: number; stars: number } | null, isToday: boolean): void {
    const name = lang === 'en' ? task.titleEn : task.title;
    const desc = lang === 'en' ? task.descEn : task.desc;
    const style = lang === 'en' ? STYLE_LABELS[task.style]?.en ?? task.style : STYLE_LABELS[task.style]?.zh ?? task.style;
    const bestLine = isToday && todayBest && todayBest.best > 0 ? T(lang, 'daily.done', { n: todayBest.best, s: todayBest.stars }) : T(lang, 'menu.noRecord');
    const goals = task.goals.map((g) => `<li>${esc(goalLabel(g, lang))} <b>×${g.count}</b></li>`).join('');
    const body = `
      <div class="rm-daily-card">
        <div class="rm-daily-badge">${icon('sparkle', 16)}<span>${esc(dayKey)}</span></div>
        <h3>${esc(name)}</h3>
        <p>${esc(desc)}</p>
        <div class="rm-daily-meta"><span>${esc(T(lang, 'tasks.budget', { n: task.budget }))}</span><span>${esc(T(lang, 'tasks.par', { n: task.par }))}</span><span>${esc(style)}</span></div>
        <ul class="rm-daily-goals">${goals}</ul>
        <div class="rm-daily-best">${icon('target', 18)}<span>${esc(bestLine)}</span></div>
      </div>
      <p class="rm-lead">${esc(T(lang, 'daily.note'))}</p>
      <div class="rm-modal-foot"><button class="rm-btn rm-btn--primary rm-btn--lg" data-act="start-daily">${icon('play', 18)}<span>${esc(T(lang, 'daily.start'))}</span></button></div>`;
    this.openModal('daily', T(lang, 'daily.title'), body, { sub: T(lang, 'daily.today') });
  }

  openScore(lang: Lang, ev: RoomEvaluation, context: { title: string; best: number; freeMode: boolean }): void {
    const rows = (Object.keys(ev.breakdown) as (keyof RoomEvaluation['breakdown'])[])
      .map((k) => {
        const val = ev.breakdown[k];
        const max = ev.maxBreakdown[k];
        const label = BREAKDOWN_LABELS[k]?.[lang] ?? k;
        const pct = Math.max(0, Math.min(100, Math.round((val / Math.max(1, max)) * 100)));
        return `<div class="rm-bar-row"><span class="rm-bar-label">${esc(label)}</span><div class="rm-bar"><i style="width:${pct}%"></i></div><span class="rm-bar-val">${val}<small>/${max}</small></span></div>`;
      })
      .join('');
    const styleLabel = lang === 'en' ? STYLE_LABELS[ev.dominantStyle]?.en ?? ev.dominantStyle : STYLE_LABELS[ev.dominantStyle]?.zh ?? ev.dominantStyle;
    const tips = ev.suggestions.length > 0 ? `<div class="rm-tips"><h3>${esc(T(lang, 'score.suggestions'))}</h3><ul>${ev.suggestions.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>` : '';
    const sub = `${context.title} · ${T(lang, 'score.style', { style: styleLabel })}`;
    const body = `
      <div class="rm-score-hero">
        <div class="rm-score-num"><b>${ev.score}</b><small>/ 1000</small></div>
        <div class="rm-score-stars">${STARS(ev.stars)}</div>
        <div class="rm-score-cap">${esc(T(lang, 'score.stars', { n: ev.stars }))}${context.best > 0 ? ` · ${esc(T(lang, 'menu.best'))} ${context.best}` : ''}</div>
      </div>
      <div class="rm-bars">${rows}</div>
      ${tips}
      <div class="rm-modal-foot rm-modal-foot--split">
        <button class="rm-btn" data-act="decor">${icon('decor', 18)}<span>${esc(T(lang, 'score.share'))}</span></button>
        <button class="rm-btn rm-btn--primary" data-act="close-modal">${esc(T(lang, 'score.continue'))}</button>
      </div>`;
    this.openModal('score', T(lang, 'score.title'), body, { sub });
  }

  openDecor(lang: Lang, m: { wallpaper: number; flooring: number; time: TimeOfDay; itemCount: number }): void {
    const wallThumbs = ['cream', 'sage', 'dusk'];
    const floorThumbs = ['oak', 'terrazzo', 'walnut'];
    const wall = WALLPAPERS.map((w, i) => `
      <button class="rm-thumb ${m.wallpaper === i ? 'is-on' : ''}" data-act="set-wallpaper" data-i="${i}" aria-pressed="${m.wallpaper === i}">
        <span class="rm-thumb-img"><img src="${esc(assetUrl(`./assets/textures/tex-roomdecor-wall-${wallThumbs[i]}.jpg`))}" alt="" draggable="false" loading="lazy" /></span>
        <span class="rm-thumb-name">${esc(wallpaperName(i, lang))}</span>
        ${m.wallpaper === i ? `<span class="rm-thumb-check">${icon('check', 14)}</span>` : ''}
      </button>`).join('');
    const floor = FLOORINGS.map((_f, i) => `
      <button class="rm-thumb ${m.flooring === i ? 'is-on' : ''}" data-act="set-flooring" data-i="${i}" aria-pressed="${m.flooring === i}">
        <span class="rm-thumb-img"><img src="${esc(assetUrl(`./assets/textures/tex-roomdecor-floor-${floorThumbs[i]}.jpg`))}" alt="" draggable="false" loading="lazy" /></span>
        <span class="rm-thumb-name">${esc(flooringName(i, lang))}</span>
        ${m.flooring === i ? `<span class="rm-thumb-check">${icon('check', 14)}</span>` : ''}
      </button>`).join('');
    const body = `
      <div class="rm-decor-sec"><h3>${esc(T(lang, 'sheet.wallpaper'))}</h3><div class="rm-thumbs">${wall}</div></div>
      <div class="rm-decor-sec"><h3>${esc(T(lang, 'sheet.flooring'))}</h3><div class="rm-thumbs">${floor}</div></div>
      <div class="rm-decor-sec"><h3>${esc(T(lang, 'sheet.time'))}</h3>
        <div class="rm-seg rm-seg--daynight">
          <button class="rm-seg-btn ${m.time === 'day' ? 'is-on' : ''}" data-act="set-time" data-v="day" aria-pressed="${m.time === 'day'}">${icon('sun', 18)}<span>${esc(T(lang, 'hud.day'))}</span></button>
          <button class="rm-seg-btn ${m.time === 'night' ? 'is-on' : ''}" data-act="set-time" data-v="night" aria-pressed="${m.time === 'night'}">${icon('moon', 18)}<span>${esc(T(lang, 'hud.night'))}</span></button>
        </div>
      </div>
      <div class="rm-decor-sec"><h3>${esc(T(lang, 'sheet.actions'))}</h3>
        <div class="rm-actions-grid">
          <button class="rm-action" data-act="open-share">${icon('share', 24)}<span>${esc(T(lang, 'sheet.share'))}</span></button>
          <button class="rm-action" data-act="take-photo">${icon('camera', 24)}<span>${esc(T(lang, 'sheet.photo'))}</span></button>
          <button class="rm-action" data-act="score">${icon('target', 24)}<span>${esc(T(lang, 'sheet.score'))}</span></button>
          <button class="rm-action rm-action--danger" data-act="ask-clear">${icon('trash', 24)}<span>${esc(T(lang, 'sheet.clear'))}</span></button>
        </div>
      </div>`;
    this.openModal('decor', T(lang, 'sheet.decorTitle'), body);
  }

  openShare(lang: Lang, data: { code: string | null; error?: string | null }): void {
    const has = Boolean(data.code);
    const body = `
      <p class="rm-lead">${esc(T(lang, 'sheet.shareDesc'))}</p>
      ${has
        ? `<div class="rm-codebox"><code id="rm-share-code">${esc(data.code)}</code></div>
           <button class="rm-btn rm-btn--primary rm-btn--lg rm-btn--block" data-act="copy-share">${icon('copy', 18)}<span>${esc(T(lang, 'sheet.copy'))}</span></button>`
        : `<div class="rm-empty">${icon('share', 26)}<span>${esc(T(lang, 'toast.noShare'))}</span></div>`}
      <div class="rm-divider"><span>${esc(T(lang, 'sheet.import'))}</span></div>
      <textarea id="rm-share-input" class="rm-codeinput" rows="2" maxlength="320" placeholder="${esc(T(lang, 'sheet.importPlaceholder'))}" spellcheck="false" autocomplete="off" autocapitalize="characters"></textarea>
      ${data.error ? `<p class="rm-error">${esc(data.error)}</p>` : ''}
      <button class="rm-btn rm-btn--block" data-act="import-share">${icon('download', 18)}<span>${esc(T(lang, 'sheet.import'))}</span></button>`;
    this.openModal('share', T(lang, 'sheet.shareTitle'), body);
  }

  openPhoto(lang: Lang, dataUrl: string): void {
    const body = `
      <div class="rm-photo"><img src="${dataUrl}" alt="${esc(T(lang, 'sheet.photoTitle'))}" draggable="false" /></div>
      <p class="rm-lead">${esc(T(lang, 'sheet.photoDesc'))}</p>
      <div class="rm-modal-foot rm-modal-foot--split">
        <a class="rm-btn rm-btn--primary" id="rm-photo-save" href="${dataUrl}" download="cozy-room.png">${icon('download', 18)}<span>${esc(T(lang, 'sheet.download'))}</span></a>
        <button class="rm-btn" data-act="close-modal">${esc(T(lang, 'sheet.retake'))}</button>
      </div>`;
    this.openModal('photo', T(lang, 'sheet.photoTitle'), body, { wide: true });
  }

  openResult(lang: Lang, data: { mode: RoomMode; taskName: string; ev: RoomEvaluation; newBest: boolean }): void {
    const ev = data.ev;
    const isDaily = data.mode === 'daily';
    const rows = (Object.keys(ev.breakdown) as (keyof RoomEvaluation['breakdown'])[])
      .map((k) => {
        const val = ev.breakdown[k];
        const max = ev.maxBreakdown[k];
        return `<div class="rm-mbar"><span>${esc(BREAKDOWN_LABELS[k]?.[lang] ?? k)}</span><b>${val}<small>/${max}</small></b><i style="width:${Math.round((val / Math.max(1, max)) * 100)}%"></i></div>`;
      })
      .join('');
    const body = `
      <div class="rm-result">
        <div class="rm-result-stars">${STARS(ev.stars)}</div>
        <div class="rm-result-score"><b>${ev.score}</b><small>${esc(T(lang, 'result.score'))}</small></div>
        ${data.newBest ? `<div class="rm-newbest">${icon('sparkle', 16)}<span>${esc(T(lang, 'result.newBest'))}</span></div>` : ''}
        <p class="rm-result-line">${esc(T(lang, 'result.par', { n: data.taskName, cur: ev.score }))}</p>
        <div class="rm-mbars">${rows}</div>
        <div class="rm-result-actions">
          <button class="rm-btn rm-btn--primary rm-btn--lg rm-btn--block" data-act="close-modal">${esc(T(lang, 'result.continue'))}</button>
          <div class="rm-result-sub">
            ${isDaily ? `<button class="rm-btn" data-act="result-free">${esc(T(lang, 'result.free'))}</button>` : `<button class="rm-btn" data-act="result-tasks">${esc(T(lang, 'result.tasks'))}</button>`}
            <button class="rm-btn" data-act="menu">${esc(T(lang, 'result.menu'))}</button>
          </div>
        </div>
      </div>`;
    this.openModal('result', isDaily ? T(lang, 'result.titleDaily') : T(lang, 'result.title'), body, { sub: data.taskName });
  }

  openConfirm(lang: Lang, kind: 'clear' | 'reset', detail?: { items: number }): void {
    const isClear = kind === 'clear';
    const title = isClear ? T(lang, 'confirm.clearTitle') : T(lang, 'confirm.resetTitle');
    const desc = isClear ? T(lang, 'confirm.clearDesc') : T(lang, 'confirm.resetDesc');
    const act = isClear ? 'do-clear' : 'do-reset-options';
    const body = `
      <p class="rm-lead">${esc(desc)}</p>
      ${isClear && detail ? `<div class="rm-empty">${icon('trash', 24)}<span>${esc(T('zh', 'tasks.items', { n: detail.items }).replace('件', lang === 'en' ? 'items' : '件'))}</span></div>` : ''}
      <div class="rm-modal-foot rm-modal-foot--split">
        <button class="rm-btn" data-act="close-modal">${esc(T(lang, 'common.cancel'))}</button>
        <button class="rm-btn ${isClear ? 'rm-btn--danger' : 'rm-btn--primary'}" data-act="${act}">${esc(isClear ? T(lang, 'confirm.clearOk') : T(lang, 'common.confirm'))}</button>
      </div>`;
    this.openModal(isClear ? 'confirm-clear' : 'confirm-reset', title, body);
  }

  refreshLang(lang: Lang): void {
    const close = this.root.querySelector('.rm-modal-close');
    if (close) close.setAttribute('aria-label', T(lang, 'common.close'));
  }

  toast(msg: string, tone: 'ok' | 'warn' | 'info' = 'ok'): void {
    const el = document.createElement('div');
    el.className = `rm-toast rm-toast--${tone}`;
    el.textContent = msg;
    this.toastRoot.appendChild(el);
    while (this.toastRoot.children.length > 3) this.toastRoot.firstElementChild?.remove();
    requestAnimationFrame(() => el.classList.add('is-in'));
    window.setTimeout(() => {
      el.classList.remove('is-in');
      window.setTimeout(() => el.remove(), 320);
    }, 1900);
    this.announce(msg);
  }

  clearToasts(): void {
    this.toastRoot.innerHTML = '';
  }

  /** 读取分享码输入框内容（弹层内） */
  shareInputValue(): string {
    const el = this.root.querySelector('#rm-share-input') as HTMLTextAreaElement | null;
    return el?.value ?? '';
  }

  setShareError(lang: Lang, message: string): void {
    const box = this.root.querySelector('.rm-modal--share .rm-modal-body');
    if (!box) return;
    let err = box.querySelector('.rm-error');
    if (!err) {
      err = document.createElement('p');
      err.className = 'rm-error';
      const btn = box.querySelector('[data-act="import-share"]');
      box.insertBefore(err, btn);
    }
    err.textContent = message;
  }

  destroy(): void {
    this.root.innerHTML = '';
  }
}

export { ROOM_TASKS };