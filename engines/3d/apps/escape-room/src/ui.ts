// 密室开门 UI 层：主菜单 / HUD / 线索卡 / 线索本 / 三位密码盘 / 关卡选择 / 设置 / 玩法 / 暂停 / 结算 / 提示 toast。
// 纯 DOM 模板 + 事件委托（data-act），不依赖任何框架。

import type { EscapeMode, ThemeId } from '@games3d/kernel-escape-room';
import type { GameOptions, Lang, LevelBest, ProgressRecord } from './options.js';
import { LEVELS, LEVEL_IDS } from '@games3d/kernel-escape-room';
import { translate, formatClock, formatDateKey } from './i18n.js';

export type UIAction =
  | 'menu-story'
  | 'menu-timed'
  | 'menu-daily'
  | 'menu-theme'
  | 'menu-settings'
  | 'menu-howto'
  | 'menu-credits'
  | 'menu-fullscreen'
  | 'hud-hint'
  | 'hud-pause'
  | 'hud-clues'
  | 'sheet-close'
  | 'inspect-close'
  | 'clues-close'
  | 'dial-inc'
  | 'dial-dec'
  | 'dial-submit'
  | 'dial-close'
  | 'level-pick'
  | 'pause-resume'
  | 'pause-restart'
  | 'pause-settings'
  | 'pause-quit'
  | 'result-next'
  | 'result-retry'
  | 'result-menu'
  | 'settings-close'
  | 'howto-close'
  | 'credits-close'
  | 'levels-close'
  | 'opt-quality'
  | 'opt-lang'
  | 'opt-haptics'
  | 'opt-mute'
  | 'opt-clue-mode'
  | 'opt-music'
  | 'opt-sfx'
  | 'opt-fullscreen';

export interface MenuVM {
  progress: ProgressRecord;
  theme: ThemeId;
  lang: Lang;
  todayKey: string;
}

export interface HudVM {
  lang: Lang;
  mode: EscapeMode;
  theme: ThemeId;
  levelId: string;
  levelTitle: string;
  chapter: number;
  elapsedMs: number;
  timeLeftMs: number;
  hintAvailable: boolean;
  hintWaitMs: number;
  hintsUsed: number;
  objectiveKey: string;
  inventory: string[];
  cluesCount: number;
  cluesTotal: number;
  guideVisible: boolean;
}

export interface InspectVM {
  lang: Lang;
  clueId: string;
  title: string;
  text: string;
  digitIndex: number | null;
  codeDigit: string | null;
  orderText: string | null;
  extra: boolean;
}

export interface ClueEntryVM {
  clueId: string;
  title: string;
  text: string;
  digitIndex: number | null;
  codeDigit: string | null;
  orderText: string | null;
  extra: boolean;
}

export interface SettingsVM {
  options: GameOptions;
  muted: boolean;
  musicVol: number;
  sfxVol: number;
}

export interface ResultVM {
  lang: Lang;
  mode: EscapeMode;
  escaped: boolean;
  reason: 'escaped' | 'time' | 'quit';
  stars: number;
  score: number;
  timeMs: number;
  hintsUsed: number;
  wrongCodes: number;
  roomsCleared: number;
  levelId: string;
  levelTitle: string;
  theme: ThemeId;
  chapter: number;
  isNewBest: boolean;
  isAllClear: boolean;
  targetSec: number;
  nextLevelId: string | null;
  dateKey: string;
  bestScore: number;
}

export type SheetContent =
  | { kind: 'inspect'; vm: InspectVM }
  | { kind: 'clues'; lang: Lang; entries: ClueEntryVM[] }
  | { kind: 'dial'; lang: Lang; digits: [number, number, number]; wrong: boolean; locked: boolean; title: string }
  | { kind: 'levels'; vm: MenuVM }
  | { kind: 'settings'; vm: SettingsVM; fromPause: boolean }
  | { kind: 'howto' }
  | { kind: 'pause'; lang: Lang; levelTitle: string }
  | { kind: 'result'; vm: ResultVM }
  | { kind: 'credits'; lang: Lang };

const ICON = {
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Zm8.6 4.9-.1-2.2 1.7-1.3-1.6-2.8-2 .7a7 7 0 0 0-1.9-1.1L16.4 4h-3.2l-.3 2.4a7 7 0 0 0-1.9 1.1l-2-.7L7.4 9.6l1.7 1.3a9 9 0 0 0 0 2.2l-1.7 1.3 1.6 2.8 2-.7a7 7 0 0 0 1.9 1.1l.3 2.4h3.2l.3-2.4a7 7 0 0 0 1.9-1.1l2 .7 1.6-2.8-1.7-1.3Z" fill="currentColor" opacity=".92"/></svg>',
  help: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Zm0 14.6a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Zm.2-10.2c2.2 0 3.7 1.3 3.7 3.2 0 1.4-.7 2.2-1.9 3-.9.6-1.2 1-1.2 1.8v.3h-2v-.4c0-1.5.6-2.3 1.8-3 .9-.6 1.3-1 1.3-1.7 0-.8-.6-1.4-1.7-1.4-1.2 0-1.9.7-2 1.9h-2c.1-2.3 1.7-3.7 4-3.7Z" fill="currentColor"/></svg>',
  full: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5v2H6v3H4Zm11-5h5v5h-2V6h-3V4ZM4 15h2v3h3v2H4v-5Zm14 0h2v5h-5v-2h3v-3ZM9 9h6v6H9V9Z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.6v14H7V5Zm6.4 0H17v14h-3.6V5Z" fill="currentColor"/></svg>',
  bulb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6a6.6 6.6 0 0 0-4 11.8c.7.6 1.1 1.2 1.2 2.1h5.6c.1-.9.5-1.5 1.2-2.1A6.6 6.6 0 0 0 12 2.6ZM9.6 18h4.8v1.1a1.4 1.4 0 0 1-1.4 1.4h-2a1.4 1.4 0 0 1-1.4-1.4V18Zm-.3-2.4h5.4v1.2H9.3v-1.2Z" fill="currentColor"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.2c2.6-.6 5 .1 7 1.9 2-1.8 4.4-2.5 7-1.9v14.6c-2.6-.6-5 .1-7 1.9-2-1.8-4.4-2.5-7-1.9V4.2Zm1.8 2.2v10.4c1.6-.1 3 .4 4.2 1.3V7.6c-1.2-.9-2.6-1.4-4.2-1.2Zm10.4 0c-1.6-.2-3 .3-4.2 1.2v10.5c1.2-.9 2.6-1.4 4.2-1.3V6.4Z" fill="currentColor"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V8a5 5 0 0 1 10 0v2h1.5v10h-13V10H7Zm2 0h6V8a3 3 0 0 0-6 0v2Zm2 3v3h2v-3h-2Z" fill="currentColor"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.8 2.8 5.8 6.4.9-4.6 4.4 1.1 6.3L12 17.2l-5.7 3 1.1-6.3L2.8 9.5l6.4-.9L12 2.8Z" fill="currentColor"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 15 7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 9 7 7 7-7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;'));
}

function starsHtml(stars: number, cls = ''): string {
  let out = `<span class="er-stars ${cls}">`;
  for (let i = 0; i < 3; i += 1) out += `<span class="er-star${i < stars ? ' is-on' : ''}">${ICON.star}</span>`;
  return `${out}</span>`;
}

export class AppUI {
  private readonly root: HTMLElement;
  private readonly onAct: (act: UIAction, val?: string) => void;
  private menuEl: HTMLElement | null = null;
  private hudEl: HTMLElement | null = null;
  private scrimEl: HTMLElement | null = null;
  private sheetEl: HTMLElement | null = null;
  private toastWrap: HTMLElement;
  private hudNodes: Record<string, HTMLElement | null> = {};
  private sheetKind: SheetContent['kind'] | null = null;
  private lastMenuTheme: ThemeId = 'study';
  private guideTimer = 0;
  private lastLang: Lang = 'zh';

  constructor(root: HTMLElement, onAct: (act: UIAction, val?: string) => void) {
    this.root = root;
    this.onAct = onAct;
    this.toastWrap = document.createElement('div');
    this.toastWrap.className = 'er-toasts';
    this.toastWrap.setAttribute('aria-live', 'polite');
    this.root.appendChild(this.toastWrap);

    this.root.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-act]');
      if (!target) return;
      const act = target.dataset.act as UIAction | undefined;
      if (!act) return;
      if (target.hasAttribute('disabled')) return;
      // 阻止点击穿透到 3D 场景的拖拽 / 拾取
      e.stopPropagation();
      this.onAct(act, target.dataset.val);
    });
    this.root.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement | null)?.closest('.er-menu, .er-hud, .er-sheet, .er-scrim')) e.stopPropagation();
    });
    this.root.addEventListener('input', (e) => {
      const input = e.target as HTMLInputElement | null;
      if (!input || input.dataset.optRange !== undefined) {
        if (!input) return;
        const act = input.dataset.optRange === 'music' ? 'opt-music' : input.dataset.optRange === 'sfx' ? 'opt-sfx' : null;
        if (act) this.onAct(act, input.value);
        return;
      }
    });
  }

  // -------------------------------------------------------------------------
  // 菜单
  // -------------------------------------------------------------------------

  showMenu(vm: MenuVM): void {
    this.closeSheet(true);
    this.clearHud();
    this.lastLang = vm.lang;
    this.lastMenuTheme = vm.theme;
    const t = (k: string, p?: Record<string, string | number>) => translate(vm.lang, k, p);
    const prog = vm.progress;
    const cleared = LEVEL_IDS.filter((id) => (prog.levels[id]?.plays ?? 0) > 0).length;
    const timedBest = prog.timed.plays > 0 ? prog.timed.score : 0;
    const dailyDone = prog.daily.dateKey === vm.todayKey && prog.daily.plays > 0 && prog.daily.score > 0;
    const dailyBest = dailyDone ? prog.daily.score : 0;
    const nextId = LEVEL_IDS.find((id) => (prog.levels[id]?.plays ?? 0) === 0) ?? LEVEL_IDS[LEVEL_IDS.length - 1]!;
    void nextId;

    if (!this.menuEl) {
      this.menuEl = document.createElement('div');
      this.menuEl.className = 'er-menu';
      this.root.insertBefore(this.menuEl, this.toastWrap);
    }
    this.menuEl.innerHTML = `
      <header class="er-brand">
        <div class="er-brand-kicker">MYSTERY ESCAPE · 3D PUZZLE</div>
        <h1 class="er-brand-title" data-brand-title>${esc(t('title'))}</h1>
        <div class="er-brand-sub" data-brand-sub>${esc(t('subtitle'))}</div>
        <div class="er-brand-tag">${esc(t('menu.tagline'))}</div>
      </header>
      <div class="er-theme-chips" role="tablist" aria-label="theme preview">
        ${(['study', 'lab', 'cabin'] as ThemeId[])
          .map(
            (th, i) => `
          <button type="button" class="er-theme-chip er-theme-${th}${th === vm.theme ? ' is-active' : ''}" data-act="menu-theme" data-val="${th}" role="tab" aria-selected="${th === vm.theme}">
            <span class="er-theme-orb"></span><span class="er-theme-name">${esc(t(`theme.${th}`))}</span><span class="er-theme-num">0${i + 1}</span>
          </button>`,
          )
          .join('')}
      </div>
      <div class="er-menu-mid" aria-hidden="true"></div>
      <div class="er-modes">
        <button type="button" class="er-mode-card er-mode-story" data-act="menu-story">
          <span class="er-mode-num">01</span>
          <span class="er-mode-body">
            <span class="er-mode-title">${esc(t('menu.story'))}</span>
            <span class="er-mode-desc">${esc(t('menu.storyDesc'))}</span>
            <span class="er-mode-meta"><b>${esc(t('menu.storyProgress', { done: cleared, total: LEVEL_IDS.length }))}</b><span class="er-mode-dots">${LEVEL_IDS.map((id, i) => `<i class="${(prog.levels[id]?.plays ?? 0) > 0 ? 'is-done' : i === cleared ? 'is-next' : ''}"></i>`).join('')}</span></span>
          </span>
          <span class="er-mode-go">${ICON.arrow}</span>
        </button>
        <button type="button" class="er-mode-card er-mode-timed" data-act="menu-timed">
          <span class="er-mode-num">02</span>
          <span class="er-mode-body">
            <span class="er-mode-title">${esc(t('menu.timed'))}</span>
            <span class="er-mode-desc">${esc(t('menu.timedDesc'))}</span>
            <span class="er-mode-meta"><b>${timedBest > 0 ? esc(t('menu.timedBest', { score: timedBest })) : esc(t('menu.dailyTodo'))}</b></span>
          </span>
          <span class="er-mode-go">${ICON.arrow}</span>
        </button>
        <button type="button" class="er-mode-card er-mode-daily" data-act="menu-daily">
          <span class="er-mode-num">03</span>
          <span class="er-mode-body">
            <span class="er-mode-title">${esc(t('menu.daily'))}<em class="er-mode-date">${esc(formatDateKey(vm.todayKey, vm.lang))}</em></span>
            <span class="er-mode-desc">${esc(t('menu.dailyDesc'))}</span>
            <span class="er-mode-meta"><b>${dailyDone ? esc(t('menu.dailyBest', { score: dailyBest })) : esc(t('menu.dailyTodo'))}</b></span>
          </span>
          <span class="er-mode-go">${ICON.arrow}</span>
        </button>
      </div>
      <footer class="er-menu-foot">
        <button type="button" class="er-foot-btn" data-act="menu-settings">${ICON.gear}<span>${esc(t('menu.settings'))}</span></button>
        <button type="button" class="er-foot-btn" data-act="menu-howto">${ICON.help}<span>${esc(t('menu.howto'))}</span></button>
        <button type="button" class="er-foot-btn" data-act="menu-fullscreen">${ICON.full}<span>${esc(t('settings.fullscreen'))}</span></button>
      </footer>`;
    this.menuEl.classList.add('is-on');
  }

  hideMenu(): void {
    if (this.menuEl) {
      this.menuEl.classList.remove('is-on');
      this.menuEl.innerHTML = '';
      this.menuEl.remove();
      this.menuEl = null;
    }
  }

  // -------------------------------------------------------------------------
  // HUD
  // -------------------------------------------------------------------------

  showGame(vm: HudVM): void {
    this.hideMenu();
    this.closeSheet(true);
    this.lastLang = vm.lang;
    this.clearHud();
    this.hudNodes = {};
    const hud = document.createElement('div');
    hud.className = 'er-hud';
    hud.innerHTML = `
      <div class="er-hud-top">
        <div class="er-room-chip">
          <span class="er-room-chapter" data-n="chapter"></span>
          <strong class="er-room-name" data-n="title"></strong>
        </div>
        <div class="er-timer" data-n="timer"><span class="er-timer-label" data-n="timerLabel"></span><b data-n="timerVal">00:00</b></div>
        <div class="er-hud-btns">
          <button type="button" class="er-icon-btn er-hint-btn" data-act="hud-hint" data-n="hintBtn" aria-label="hint">
            ${ICON.bulb}<span class="er-hint-label" data-n="hintLabel"></span>
          </button>
          <button type="button" class="er-icon-btn er-pause-btn" data-act="hud-pause" aria-label="pause">${ICON.pause}</button>
        </div>
      </div>
      <div class="er-objective"><span class="er-obj-tag" data-n="objTag"></span><span class="er-obj-text" data-n="objText"></span></div>
      <div class="er-guide" data-n="guide"></div>
      <div class="er-hud-bottom">
        <div class="er-bag">
          <div class="er-bag-label" data-n="bagLabel"></div>
          <div class="er-bag-items" data-n="bagItems"></div>
        </div>
        <button type="button" class="er-clue-btn" data-act="hud-clues">
          ${ICON.book}<span data-n="clueLabel"></span><i data-n="clueCount"></i>
        </button>
      </div>`;
    this.root.insertBefore(hud, this.toastWrap);
    this.hudEl = hud;
    for (const el of hud.querySelectorAll<HTMLElement>('[data-n]')) {
      this.hudNodes[el.dataset.n!] = el;
    }
    this.updateHud(vm);
  }

  private clearHud(): void {
    if (this.hudEl) {
      this.hudEl.remove();
      this.hudEl = null;
      this.hudNodes = {};
    }
    if (this.guideTimer) {
      window.clearTimeout(this.guideTimer);
      this.guideTimer = 0;
    }
  }

  hideGame(): void {
    this.clearHud();
  }

  updateHud(vm: HudVM): void {
    if (!this.hudEl) return;
    this.lastLang = vm.lang;
    const t = (k: string, p?: Record<string, string | number>) => translate(vm.lang, k, p);
    const n = this.hudNodes;
    if (n.chapter) n.chapter.textContent = `${t(`theme.${vm.theme}`)} · ${t('hud.room', { n: vm.chapter })}`;
    if (n.title) n.title.textContent = vm.levelTitle;
    const timed = vm.timeLeftMs >= 0;
    if (n.timerLabel) n.timerLabel.textContent = timed ? (vm.mode === 'daily' ? 'DAILY' : 'LIMIT') : 'TIME';
    if (n.timerVal) n.timerVal.textContent = formatClock(timed ? vm.timeLeftMs : vm.elapsedMs);
    if (n.timer) {
      n.timer.classList.toggle('is-timed', timed);
      n.timer.classList.toggle('is-warn', timed && vm.timeLeftMs <= 10000);
    }
    if (n.hintBtn && n.hintLabel) {
      const ready = vm.hintAvailable;
      n.hintBtn.classList.toggle('is-ready', ready);
      n.hintBtn.classList.toggle('is-wait', !ready);
      n.hintLabel.textContent = ready ? t('hud.hint') : t('hud.hintWait', { s: Math.ceil(vm.hintWaitMs / 1000) });
    }
    if (n.objTag) n.objTag.textContent = t('hud.objective');
    if (n.objText) n.objText.textContent = t(vm.objectiveKey);
    if (n.bagLabel) n.bagLabel.textContent = t('hud.bag');
    if (n.bagItems) {
      if (vm.inventory.length === 0) {
        n.bagItems.innerHTML = `<span class="er-bag-empty">${esc(t('hud.emptyBag'))}</span>`;
      } else {
        n.bagItems.innerHTML = vm.inventory.map((id) => `<span class="er-bag-chip"><i></i>${esc(t(`item.${id}`))}</span>`).join('');
      }
    }
    if (n.clueLabel) n.clueLabel.textContent = t('hud.clues');
    if (n.clueCount) n.clueCount.textContent = `${vm.cluesCount}/${vm.cluesTotal}`;
    if (n.guide) {
      n.guide.textContent = t('guide.look');
      n.guide.classList.toggle('is-on', vm.guideVisible);
    }
  }

  // -------------------------------------------------------------------------
  // 弹层
  // -------------------------------------------------------------------------

  openSheet(content: SheetContent): void {
    this.closeSheet(true);
    this.sheetKind = content.kind;
    if (!this.scrimEl) {
      this.scrimEl = document.createElement('div');
      this.scrimEl.className = 'er-scrim';
      this.root.insertBefore(this.scrimEl, this.toastWrap);
      this.scrimEl.addEventListener('click', (e) => {
        e.stopPropagation();
        // 点击遮罩只关闭可安全关闭的弹层（clues / levels / inspect）
        if (this.sheetKind === 'clues' || this.sheetKind === 'levels' || this.sheetKind === 'inspect') this.onAct('sheet-close');
      });
    }
    this.scrimEl.classList.add('is-on');
    const sheet = document.createElement('div');
    sheet.className = `er-sheet er-sheet-${content.kind}`;
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.innerHTML = this.sheetHtml(content);
    this.root.insertBefore(sheet, this.toastWrap);
    this.sheetEl = sheet;
    // 让输入控件与按钮不把事件穿透到 3D 层
    sheet.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  closeSheet(silent = false): void {
    if (this.sheetEl) {
      this.sheetEl.remove();
      this.sheetEl = null;
    }
    if (this.scrimEl) this.scrimEl.classList.remove('is-on');
    this.sheetKind = null;
    void silent;
  }

  currentSheet(): SheetContent['kind'] | null {
    return this.sheetKind;
  }

  updateDial(digits: [number, number, number], wrong: boolean, locked: boolean): void {
    if (!this.sheetEl || this.sheetKind !== 'dial') return;
    const wrap = this.sheetEl.querySelector<HTMLElement>('.er-dial-digits');
    if (wrap) {
      const cells = wrap.querySelectorAll<HTMLElement>('.er-dial-digit');
      cells.forEach((c, i) => {
        c.textContent = String(digits[i] ?? 0);
      });
    }
    const sheet = this.sheetEl;
    sheet.classList.toggle('is-locked', locked);
    const err = sheet.querySelector<HTMLElement>('.er-dial-error');
    if (err) {
      err.classList.toggle('is-on', wrong);
      if (wrong) {
        sheet.classList.remove('is-shake');
        // 触发重排以重新播放抖动动画
        void sheet.offsetWidth;
        sheet.classList.add('is-shake');
      }
    }
    const digitsWrap = sheet.querySelector<HTMLElement>('.er-dial-digits');
    if (digitsWrap) {
      digitsWrap.classList.remove('is-shake');
      if (wrong) {
        void digitsWrap.offsetWidth;
        digitsWrap.classList.add('is-shake');
      }
    }
  }

  private sheetHtml(c: SheetContent): string {
    const lang = 'vm' in c && c.vm && 'lang' in c.vm ? (c.vm as { lang: Lang }).lang : this.lastLang;
    const t = (k: string, p?: Record<string, string | number>) => translate(lang, k, p);
    switch (c.kind) {
      case 'inspect': {
        const v = c.vm;
        const tt = (k: string, p?: Record<string, string | number>) => translate(v.lang, k, p);
        return `
          <div class="er-sheet-head">
            <span class="er-sheet-kicker">${esc(tt('inspect.title'))}${v.digitIndex !== null ? ` · ${esc(tt('clues.digitLine', { n: v.digitIndex + 1, d: v.codeDigit ?? '' }))}` : ''}</span>
            <button type="button" class="er-sheet-x" data-act="inspect-close" aria-label="close">${ICON.close}</button>
          </div>
          <div class="er-inspect">
            <div class="er-inspect-glyph">${v.digitIndex !== null ? `<span>${esc(tt('clues.digitLine', { n: v.digitIndex + 1, d: '' }).replace(/·\s*$/, '').trim())}</span><b>${esc(v.codeDigit ?? '?')}</b>` : `<span>${esc(tt('clues.extraLine'))}</span><b>✓</b>`}</div>
            <h2 class="er-inspect-title">${esc(v.title)}</h2>
            <p class="er-inspect-text">${esc(v.text)}</p>
            ${v.orderText ? `<div class="er-inspect-order"><span>${esc(tt('clues.orderLine', { order: v.orderText }))}</span></div>` : ''}
          </div>
          <button type="button" class="er-btn er-btn-primary" data-act="inspect-close">${esc(tt('inspect.close'))}</button>`;
      }
      case 'clues': {
        const tt = (k: string, p?: Record<string, string | number>) => translate(c.lang, k, p);
        const body =
          c.entries.length === 0
            ? `<p class="er-empty">${esc(tt('clues.empty'))}</p>`
            : `<ul class="er-clue-list">${c.entries
                .map(
                  (e, i) => `
                <li class="er-clue-item${e.extra ? ' is-extra' : ''}">
                  <span class="er-clue-idx">${String(i + 1).padStart(2, '0')}</span>
                  <div class="er-clue-body">
                    <strong>${esc(e.title)}</strong>
                    <p>${esc(e.text)}</p>
                    ${e.orderText ? `<span class="er-clue-order">${esc(tt('clues.orderLine', { order: e.orderText }))}</span>` : ''}
                  </div>
                  ${e.digitIndex !== null ? `<span class="er-clue-digit"><i>${esc(tt('clues.digitLine', { n: e.digitIndex + 1, d: '' }).replace(/[·\s]+$/, ''))}</i><b>${esc(e.codeDigit ?? '?')}</b></span>` : ''}
                </li>`,
                )
                .join('')}</ul>`;
        return `
          <div class="er-sheet-head">
            <span class="er-sheet-kicker">${esc(tt('hud.clues'))}</span>
            <h2 class="er-sheet-title">${esc(tt('clues.title'))}</h2>
            <button type="button" class="er-sheet-x" data-act="clues-close" aria-label="close">${ICON.close}</button>
          </div>
          <div class="er-clues-scroll">${body}</div>
          <button type="button" class="er-btn er-btn-ghost" data-act="clues-close">${esc(tt('clues.close'))}</button>`;
      }
      case 'dial': {
        const tt = (k: string, p?: Record<string, string | number>) => translate(c.lang, k, p);
        const wheels = c.digits
          .map(
            (d, i) => `
          <div class="er-dial-col">
            <button type="button" class="er-dial-step" data-act="dial-inc" data-val="${i}" aria-label="increase">${ICON.up}</button>
            <button type="button" class="er-dial-digit" data-act="dial-inc" data-val="${i}" aria-label="digit">${d}</button>
            <button type="button" class="er-dial-step" data-act="dial-dec" data-val="${i}" aria-label="decrease">${ICON.down}</button>
            <span class="er-dial-pos">${esc(tt('clues.digitLine', { n: i + 1, d: '' }).replace(/·\s*$/, '').replace(/\s+/g, ' ').trim())}</span>
          </div>`,
          )
          .join('');
        return `
          <div class="er-sheet-head">
            <span class="er-sheet-kicker">${esc(tt('inspect.title'))} · 3 DIGITS</span>
            <h2 class="er-sheet-title">${esc(c.title || tt('dial.title'))}</h2>
            <button type="button" class="er-sheet-x" data-act="dial-close" aria-label="close">${ICON.close}</button>
          </div>
          <p class="er-dial-sub">${esc(tt('dial.subtitle'))}</p>
          <div class="er-dial-digits${c.wrong ? ' is-shake' : ''}">${wheels}</div>
          <p class="er-dial-error${c.wrong ? ' is-on' : ''}">${esc(tt('dial.wrong'))}</p>
          ${c.locked ? `<p class="er-dial-locked">${esc(tt('dial.locked'))}</p>` : ''}
          <div class="er-dial-actions">
            <button type="button" class="er-btn er-btn-ghost" data-act="dial-close">${esc(tt('dial.close'))}</button>
            <button type="button" class="er-btn er-btn-primary" data-act="dial-submit">${esc(tt('dial.enter'))}</button>
          </div>`;
      }
      case 'levels':
        return this.levelsHtml(c.vm);
      case 'settings':
        return this.settingsHtml(c.vm, c.fromPause);
      case 'howto': {
        const tt = (k: string, p?: Record<string, string | number>) => translate(lang, k, p);
        const lines = [1, 2, 3, 4, 5, 6, 7].map((i) => `<li><span>${i}</span><p>${esc(tt(`howto.p${i}`))}</p></li>`).join('');
        return `
          <div class="er-sheet-head">
            <span class="er-sheet-kicker">HOW TO PLAY</span>
            <h2 class="er-sheet-title">${esc(tt('howto.title'))}</h2>
            <button type="button" class="er-sheet-x" data-act="howto-close" aria-label="close">${ICON.close}</button>
          </div>
          <ol class="er-howto-list">${lines}</ol>
          <p class="er-howto-tip">${esc(tt('howto.controls'))}</p>
          <button type="button" class="er-btn er-btn-primary" data-act="howto-close">${esc(tt('howto.close'))}</button>`;
      }
      case 'pause': {
        const tt = (k: string, p?: Record<string, string | number>) => translate(c.lang, k, p);
        return `
          <div class="er-sheet-head">
            <span class="er-sheet-kicker">PAUSED</span>
            <h2 class="er-sheet-title">${esc(tt('pause.title'))}</h2>
            <p class="er-sheet-sub">${esc(c.levelTitle)}</p>
          </div>
          <div class="er-menu-btns">
            <button type="button" class="er-btn er-btn-primary" data-act="pause-resume">${esc(tt('pause.resume'))}</button>
            <button type="button" class="er-btn" data-act="pause-restart">${esc(tt('pause.restart'))}</button>
            <button type="button" class="er-btn" data-act="pause-settings">${esc(tt('pause.settings'))}</button>
            <button type="button" class="er-btn er-btn-ghost" data-act="pause-quit">${esc(tt('pause.quit'))}</button>
          </div>`;
      }
      case 'result':
        return this.resultHtml(c.vm);
      case 'credits': {
        const tt = (k: string, p?: Record<string, string | number>) => translate(c.lang, k, p);
        return `
          <div class="er-sheet-head">
            <span class="er-sheet-kicker">CREDITS & LICENSES</span>
            <h2 class="er-sheet-title">${esc(tt('credits.title'))}</h2>
            <button type="button" class="er-sheet-x" data-act="credits-close" aria-label="close">${ICON.close}</button>
          </div>
          <p class="er-credits-body">${esc(tt('credits.body'))}</p>
          <button type="button" class="er-btn er-btn-primary" data-act="credits-close">${esc(tt('settings.close'))}</button>`;
      }
      default:
        return '';
    }
  }

  private levelsHtml(vm: MenuVM): string {
    const t = (k: string, p?: Record<string, string | number>) => translate(vm.lang, k, p);
    const cleared = LEVEL_IDS.filter((id) => (vm.progress.levels[id]?.plays ?? 0) > 0).length;
    const groups = (['study', 'lab', 'cabin'] as ThemeId[])
      .map((th) => {
        const levels = LEVELS.filter((l) => l.theme === th);
        const cells = levels
          .map((l) => {
            const idx = LEVEL_IDS.indexOf(l.id);
            const prev = idx > 0 ? LEVEL_IDS[idx - 1]! : null;
            const unlocked = idx === 0 || !!(prev && (vm.progress.levels[prev]?.plays ?? 0) > 0);
            const best: LevelBest | null = vm.progress.levels[l.id] ?? null;
            const done = !!best && best.plays > 0;
            return `
            <button type="button" class="er-level-cell${unlocked ? '' : ' is-locked'}${done ? ' is-done' : ''}${l.id === vm.theme ? '' : ''}" data-act="level-pick" data-val="${l.id}" ${unlocked ? '' : 'disabled'}>
              <span class="er-level-ch">${esc(t('levels.chapter', { n: l.chapter }))}</span>
              <strong>${esc(t(`level.${l.id}.title`))}</strong>
              ${
                unlocked
                  ? `${done ? starsHtml(best!.stars, 'er-stars-sm') : `<span class="er-level-new">NEW</span>`}
                     ${done && best!.timeMs > 0 ? `<span class="er-level-time">${formatClock(best!.timeMs)}</span>` : ''}`
                  : `<span class="er-level-lock">${ICON.lock}</span><span class="er-level-locktxt">${esc(t('levels.locked'))}</span>`
              }
            </button>`;
          })
          .join('');
        return `
          <section class="er-level-group er-group-${th}">
            <header><span class="er-group-orb"></span><h3>${esc(t(`theme.${th}`))}</h3><p>${esc(t(`themeDesc.${th}`))}</p></header>
            <div class="er-level-grid">${cells}</div>
          </section>`;
      })
      .join('');
    return `
      <div class="er-sheet-head">
        <span class="er-sheet-kicker">CHAPTERS · ${cleared}/${LEVEL_IDS.length}</span>
        <h2 class="er-sheet-title">${esc(t('levels.title'))}</h2>
        <p class="er-sheet-sub">${esc(t('levels.subtitle', { done: cleared, total: LEVEL_IDS.length }))}</p>
        <button type="button" class="er-sheet-x" data-act="levels-close" aria-label="close">${ICON.close}</button>
      </div>
      <div class="er-levels-scroll">${groups}</div>
      <button type="button" class="er-btn er-btn-ghost" data-act="levels-close">${esc(t('levels.close'))}</button>`;
  }

  private settingsHtml(vm: SettingsVM, fromPause: boolean): string {
    const lang = vm.options.lang;
    const t = (k: string, p?: Record<string, string | number>) => translate(lang, k, p);
    const seg = (act: UIAction, current: string | number | boolean, items: { val: string | number | boolean; label: string }[]): string =>
      `<div class="er-seg">${items
        .map(
          (it) =>
            `<button type="button" class="er-seg-btn${String(it.val) === String(current) ? ' is-on' : ''}${typeof it.val === 'boolean' ? ' er-seg-toggle' : ''}" data-act="${act}" data-val="${String(it.val)}">${esc(it.label)}</button>`,
        )
        .join('')}</div>`;
    const o = vm.options;
    return `
      <div class="er-sheet-head">
        <span class="er-sheet-kicker">SETTINGS</span>
        <h2 class="er-sheet-title">${esc(t('settings.title'))}</h2>
        <button type="button" class="er-sheet-x" data-act="settings-close" aria-label="close">${ICON.close}</button>
      </div>
      <div class="er-settings-list">
        <div class="er-set-row">
          <label>${esc(t('settings.quality'))}</label>
          ${seg('opt-quality', o.quality, [
            { val: 'auto', label: t('settings.qualityAuto') },
            { val: 'ultra', label: t('settings.qualityUltra') },
            { val: 'high', label: t('settings.qualityHigh') },
            { val: 'smooth', label: t('settings.qualitySmooth') },
          ])}
        </div>
        <div class="er-set-row">
          <label>${esc(t('settings.lang'))}</label>
          ${seg('opt-lang', o.lang, [
            { val: 'zh', label: t('settings.langZh') },
            { val: 'en', label: t('settings.langEn') },
          ])}
        </div>
        <div class="er-set-row">
          <label>${esc(t('settings.clueMode'))}<small>${esc(t('settings.clueModeHint'))}</small></label>
          ${seg('opt-clue-mode', o.clueMode, [
            { val: 'marked', label: t('settings.clueMarked') },
            { val: 'subtle', label: t('settings.clueSubtle') },
            { val: 'minimal', label: t('settings.clueMinimal') },
          ])}
        </div>
        <div class="er-set-row er-set-inline">
          <label>${esc(t('settings.haptics'))}</label>
          ${seg('opt-haptics', o.haptics, [
            { val: true, label: t('settings.on') },
            { val: false, label: t('settings.off') },
          ])}
        </div>
        <div class="er-set-row er-set-inline">
          <label>${esc(t('settings.mute'))}</label>
          ${seg('opt-mute', vm.muted, [
            { val: false, label: t('settings.off') },
            { val: true, label: t('settings.on') },
          ])}
        </div>
        <div class="er-set-row">
          <label>${esc(t('settings.music'))}<b>${Math.round(vm.musicVol * 100)}%</b></label>
          <input class="er-range" type="range" min="0" max="100" step="1" value="${Math.round(vm.musicVol * 100)}" data-opt-range="music" aria-label="music volume" />
        </div>
        <div class="er-set-row">
          <label>${esc(t('settings.sfx'))}<b>${Math.round(vm.sfxVol * 100)}%</b></label>
          <input class="er-range" type="range" min="0" max="100" step="1" value="${Math.round(vm.sfxVol * 100)}" data-opt-range="sfx" aria-label="sfx volume" />
        </div>
        <div class="er-set-row er-set-inline">
          <label>${esc(t('settings.fullscreen'))}</label>
          <button type="button" class="er-mini-btn" data-act="opt-fullscreen">${ICON.full}<span>${esc(t('settings.fullscreen'))}</span></button>
        </div>
        <button type="button" class="er-link-btn" data-act="menu-credits">${esc(t('credits.title'))} →</button>
      </div>
      <button type="button" class="er-btn er-btn-primary" data-act="${fromPause ? 'settings-close' : 'settings-close'}">${esc(t('settings.close'))}</button>`;
  }

  private resultHtml(v: ResultVM): string {
    const t = (k: string, p?: Record<string, string | number>) => translate(v.lang, k, p);
    const title = v.reason === 'quit' ? t('result.quit') : !v.escaped ? (v.reason === 'time' ? t('result.timeUp') : t('result.failed')) : v.mode === 'timed' ? t('result.timedOver') : t('result.escaped');
    const sub =
      v.mode === 'story'
        ? `${t(`theme.${v.theme}`)} · ${t('levels.chapter', { n: v.chapter })} · ${v.levelTitle}`
        : v.mode === 'timed'
          ? `${t('mode.timed')} · ${t('menu.timedDesc').split('：')[0]}`
          : `${t('mode.daily')} · ${formatDateKey(v.dateKey, v.lang)}`;
    const stats: string[] = [];
    if (v.mode === 'story') {
      stats.push(`<div><span>${esc(t('result.time'))}</span><b>${formatClock(v.timeMs)}</b></div>`);
      stats.push(`<div><span>${esc(t('result.score'))}</span><b>${v.score}</b></div>`);
      stats.push(`<div><span>${esc(t('result.hints'))}</span><b>${v.hintsUsed}</b></div>`);
      stats.push(`<div><span>${esc(t('result.wrong'))}</span><b>${v.wrongCodes}</b></div>`);
    } else {
      stats.push(`<div><span>${esc(t('result.rooms'))}</span><b>${v.roomsCleared}</b></div>`);
      stats.push(`<div><span>${esc(v.mode === 'daily' ? 'result.score' : 'result.timedScore')}</span><b>${v.score}</b></div>`);
      stats.push(`<div><span>${esc(t('result.hints'))}</span><b>${v.hintsUsed}</b></div>`);
      stats.push(`<div><span>${esc(t('result.wrong'))}</span><b>${v.wrongCodes}</b></div>`);
    }
    const showStars = v.mode !== 'timed' && v.escaped;
    const nextBtn = v.mode === 'story' && v.escaped && v.nextLevelId ? `<button type="button" class="er-btn er-btn-primary" data-act="result-next">${esc(t('result.next'))} · ${esc(t(`level.${v.nextLevelId}.title`))}</button>` : '';
    const retryLabel = v.mode === 'story' && v.escaped && v.nextLevelId ? t('result.retry') : t('result.retry');
    return `
      <div class="er-result ${v.escaped ? 'is-win' : 'is-lose'}">
        <span class="er-result-kicker">${v.mode === 'story' ? `STORY · ${v.levelId.toUpperCase()}` : v.mode.toUpperCase()}</span>
        <h2 class="er-result-title">${esc(title)}</h2>
        <p class="er-result-sub">${esc(sub)}</p>
        ${showStars ? `<div class="er-result-stars">${starsHtml(v.stars, 'er-stars-lg')}${v.isNewBest ? `<em class="er-newbest">${esc(t('result.newBest'))}</em>` : ''}</div>` : ''}
        ${!showStars && v.isNewBest ? `<div class="er-result-stars"><em class="er-newbest">${esc(t('result.newBest'))}</em></div>` : ''}
        ${v.mode === 'story' && v.escaped ? `<p class="er-result-target">${esc(t('result.target', { sec: v.targetSec }))}</p>` : ''}
        ${v.isAllClear && v.mode === 'story' && v.escaped ? `<p class="er-result-clear">${esc(t('result.allClear'))}</p>` : ''}
        <div class="er-result-stats">${stats.join('')}</div>
        ${v.mode !== 'story' && v.bestScore > 0 ? `<p class="er-result-best">${esc(t('result.best'))} · ${v.bestScore}</p>` : ''}
        <div class="er-result-actions">
          ${nextBtn}
          <button type="button" class="er-btn${nextBtn ? '' : ' er-btn-primary'}" data-act="result-retry">${esc(retryLabel)}</button>
          <button type="button" class="er-btn er-btn-ghost" data-act="result-menu">${esc(t('result.menu'))}</button>
        </div>
      </div>`;
  }

  // -------------------------------------------------------------------------
  // Toast
  // -------------------------------------------------------------------------

  toast(text: string, kind: 'info' | 'good' | 'warn' | 'bad' = 'info'): void {
    const el = document.createElement('div');
    el.className = `er-toast er-toast-${kind}`;
    el.textContent = text;
    this.toastWrap.appendChild(el);
    while (this.toastWrap.children.length > 3) this.toastWrap.firstElementChild?.remove();
    window.setTimeout(() => {
      el.classList.add('is-out');
      window.setTimeout(() => el.remove(), 320);
    }, 1900);
  }

  /** 更新品牌标题（白标） */
  setBrand(name: string | null, subtitle: string | null): void {
    if (!this.menuEl) return;
    if (name) {
      const a = this.menuEl.querySelector<HTMLElement>('[data-brand-title]');
      if (a) a.textContent = name;
      const bootBrand = document.querySelector<HTMLElement>('.boot-brand');
      if (bootBrand) bootBrand.textContent = name;
    }
    if (subtitle) {
      const b = this.menuEl.querySelector<HTMLElement>('[data-brand-sub]');
      if (b) b.textContent = subtitle;
      const bootSub = document.querySelector<HTMLElement>('.boot-sub');
      if (bootSub) bootSub.textContent = subtitle;
    }
  }

  showGuideOnce(): void {
    const g = this.hudNodes.guide;
    if (!g) return;
    g.classList.add('is-on');
    if (this.guideTimer) window.clearTimeout(this.guideTimer);
    this.guideTimer = window.setTimeout(() => {
      g.classList.remove('is-on');
      this.guideTimer = 0;
    }, 5200);
  }

  menuTheme(): ThemeId {
    return this.lastMenuTheme;
  }
}

// re-export 供 main 做类型收窄
export type { ProgressRecord };