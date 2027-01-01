// AppUI：全部界面（启动后主菜单 / HUD / 倒计时 / 暂停 / 结算 / 设置 / 玩法），纯 DOM + @games3d/ui 的 el / AriaAnnouncer。

import { AriaAnnouncer, el, getFocusableElements, type Child } from '@games3d/ui';
import { MODE_PARAMS, type LaneRunnerMode } from '@games3d/kernel-lane-runner';
import { formatScore, translate, type Lang } from './i18n.js';
import type { GameOptions, RunStats } from './options.js';

export type Phase = 'boot' | 'menu' | 'starting' | 'playing' | 'paused' | 'dying' | 'result';
export type SheetKind = 'settings' | 'howto';

export interface HudView {
  mode: LaneRunnerMode;
  score: number;
  best: number;
  combo: number;
  mult: number;
  dist: number;
  coins: number;
  surge01: number;
  surgeMs: number;
  shield: number;
  magnetMs: number;
  /** 计时模式剩余毫秒；非计时模式为 null */
  timeMs: number | null;
  speed: number;
}

export interface RunSummary {
  mode: LaneRunnerMode;
  dailyKey: string;
  score: number;
  best: number;
  previousBest: number;
  isNewRecord: boolean;
  dist: number;
  coins: number;
  bestCombo: number;
  nearMiss: number;
  dashes: number;
  dodges: number;
  /** 计时结束（true）还是撞击结束（false） */
  timeUp: boolean;
}

export interface BestsView {
  endless: RunStats | null;
  timeRush: RunStats | null;
  daily: RunStats | null;
}

export interface AudioStateView {
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
}

export interface UIActions {
  onStartMode(mode: LaneRunnerMode): void;
  onResume(): void;
  onRestart(): void;
  onExitToMenu(): void;
  onOptionsChanged(patch: Partial<GameOptions>): void;
  onToggleMute(): void;
  onSetMusicVolume(v: number): void;
  onSetSfxVolume(v: number): void;
  onToggleFullscreen(): void;
  onLangToggle(): void;
  onHudPause(): void;
}

const HOWTO_KEYS: ReadonlyArray<readonly [string, string]> = [
  ['move', 'lane'],
  ['jump', 'jump'],
  ['slide', 'slide'],
  ['block', 'block'],
  ['coin', 'coin'],
  ['shield', 'shield'],
  ['magnet', 'magnet'],
  ['surge', 'surge'],
  ['nearMiss', 'near'],
  ['combo', 'combo'],
  ['theme', 'theme'],
];

const MODE_ORDER: readonly LaneRunnerMode[] = ['endless', 'daily', 'time-rush'];

type SegOption = { value: string; label: string };

export class AppUI {
  readonly app: HTMLElement;
  readonly stage: HTMLElement;
  private readonly actions: UIActions;
  private readonly announcer: AriaAnnouncer;
  private readonly textHook?: (key: string, translated: string, lang: Lang) => string;

  private readonly menuScreen: HTMLElement;
  private readonly pauseScreen: HTMLElement;
  private readonly resultScreen: HTMLElement;
  private readonly hudEl: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly countdownEl: HTMLElement;
  private readonly countdownNum: HTMLElement;
  private readonly countdownHint: HTMLElement;
  private readonly flashEl: HTMLElement;
  private readonly sheetEl: HTMLElement;
  private readonly sheetTitle: HTMLElement;
  private readonly sheetBody: HTMLElement;
  private readonly sheetDone: HTMLElement;

  private readonly modeCards = new Map<LaneRunnerMode, { btn: HTMLButtonElement; badge: HTMLElement; name: HTMLElement; desc: HTMLElement; meta: HTMLElement; cta: HTMLElement }>();

  // 文案引用节点
  private readonly txt: Record<string, HTMLElement> = {};
  private readonly hudTxt: Record<string, HTMLElement> = {};

  private phase: Phase = 'boot';
  private lang: Lang = 'zh';
  private options: GameOptions | null = null;
  private audioState: AudioStateView = { muted: false, musicVolume: 0.7, sfxVolume: 0.8 };
  private bests: BestsView = { endless: null, timeRush: null, daily: null };
  private dailyDateText = '';
  private dailySeconds = MODE_PARAMS.daily.rushSeconds;
  private sheet: SheetKind | null = null;
  private sheetTrigger: HTMLElement | null = null;
  private sheetClosedAt = -10000;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | null = null;
  private countdownTimer: ReturnType<typeof setTimeout> | null = null;
  private hudCache = new Map<string, string>();
  private readonly keyHandler: (e: KeyboardEvent) => void;

  constructor(opts: {
    app: HTMLElement;
    stage: HTMLElement;
    actions: UIActions;
    textHook?: (key: string, translated: string, lang: Lang) => string;
  }) {
    this.app = opts.app;
    this.stage = opts.stage;
    this.actions = opts.actions;
    this.textHook = opts.textHook;
    this.announcer = new AriaAnnouncer({ politeness: 'polite' });

    // 触摸按钮层（放进 stage，手势与按钮同层）
    const controls = el('div', { className: 'lr-touch', attrs: { 'aria-label': 'touch controls' } });
    controls.append(
      el('button', { className: 'lr-tbtn lr-tbtn--left', text: '◀', attrs: { 'data-cmd': 'lane-left', type: 'button', 'aria-label': 'left' } }),
      el('div', { className: 'lr-touch__mid' }, ),
    );
    const mid = controls.querySelector<HTMLElement>('.lr-touch__mid')!;
    mid.append(
      el('button', { className: 'lr-tbtn lr-tbtn--slide', text: '▼', attrs: { 'data-cmd': 'slide', type: 'button', 'aria-label': 'slide' } }),
      el('button', { className: 'lr-tbtn lr-tbtn--jump', text: '▲', attrs: { 'data-cmd': 'jump', type: 'button', 'aria-label': 'jump' } }),
    );
    controls.append(el('button', { className: 'lr-tbtn lr-tbtn--right', text: '▶', attrs: { 'data-cmd': 'lane-right', type: 'button', 'aria-label': 'right' } }));
    this.stage.append(controls);

    // ---------------- HUD ----------------
    this.hudEl = el('div', { className: 'lr-hud2', attrs: { 'aria-hidden': 'true' } });
    const hudPause = el('button', { className: 'lr-hud2__pause', text: '❚❚', attrs: { type: 'button', 'aria-label': 'pause' }, on: { click: () => this.actions.onHudPause() } });
    hudPause.tabIndex = -1;
    this.hudTxt.scoreLabel = el('span', { className: 'lr-hud2__label' });
    this.hudTxt.score = el('span', { className: 'lr-hud2__value', text: '0' });
    this.hudTxt.bestLabel = el('span', { className: 'lr-chip__k' });
    this.hudTxt.best = el('b', { className: 'lr-chip__v', text: '0' });
    const top = el('div', { className: 'lr-hud2__top' });
    const hudScoreBox = el('div', { className: 'lr-hud2__score' });
    hudScoreBox.append(this.hudTxt.scoreLabel!, this.hudTxt.score!);
    const hudBestBox = el('div', { className: 'lr-hud2__best' });
    hudBestBox.append(this.hudTxt.bestLabel!, this.hudTxt.best!);
    top.append(hudPause, hudScoreBox, hudBestBox);
    this.hudTxt.combo = el('span', { className: 'lr-pill lr-pill--combo', text: '×1' });
    this.hudTxt.dist = el('span', { className: 'lr-pill', text: '0m' });
    this.hudTxt.time = el('span', { className: 'lr-pill lr-pill--time', text: '' });
    this.hudTxt.daily = el('span', { className: 'lr-pill lr-pill--daily', text: '' });
    this.hudTxt.coins = el('span', { className: 'lr-pill lr-pill--coin', text: '0' });
    const sub = el('div', { className: 'lr-hud2__sub' });
    sub.append(this.hudTxt.combo!, this.hudTxt.dist!, this.hudTxt.time!, this.hudTxt.daily!, this.hudTxt.coins!);
    this.hudTxt.surgeLabel = el('span', { className: 'lr-surge__label', text: '' });
    this.hudTxt.surgeState = el('b', { className: 'lr-surge__state', text: '' });
    this.hudTxt.surgeFill = el('span', { className: 'lr-surge__fill' });
    const surgeBar = el('div', { className: 'lr-surge__bar' });
    surgeBar.append(this.hudTxt.surgeFill!);
    const surgeWrap = el('div', { className: 'lr-surge' });
    surgeWrap.append(this.hudTxt.surgeLabel!, surgeBar, this.hudTxt.surgeState!);
    this.hudTxt.shield = el('span', { className: 'lr-power lr-power--shield' });
    this.hudTxt.magnet = el('span', { className: 'lr-power lr-power--magnet' });
    const powers = el('div', { className: 'lr-hud2__powers' });
    powers.append(this.hudTxt.shield!, this.hudTxt.magnet!);
    this.hudEl.append(top, sub, surgeWrap, powers, el('div', { className: 'lr-speedlines' }));

    this.toastEl = el('div', { className: 'lr-toast', attrs: { role: 'status', 'aria-live': 'off' } });
    this.countdownNum = el('div', { className: 'lr-countdown__num' });
    this.countdownHint = el('div', { className: 'lr-countdown__hint' });
    this.countdownEl = el('div', { className: 'lr-countdown', attrs: { 'aria-hidden': 'true' } });
    this.countdownEl.append(this.countdownHint, this.countdownNum);
    this.flashEl = el('div', { className: 'lr-flash' });

    // ---------------- 主菜单 ----------------
    this.menuScreen = el('section', { className: 'lr-screen lr-screen--menu', attrs: { id: 'screen-menu' } });

    // 构建顶部栏
    const bestWrap = el('div', { className: 'lr-topbar__best' });
    this.txt.bestLabel = el('span', { className: 'lr-topbar__k' });
    this.txt.best = el('b', { className: 'lr-topbar__v', text: '0' });
    bestWrap.append(this.txt.bestLabel, this.txt.best);
    const langBtn = el('button', { className: 'lr-chipbtn lr-chipbtn--text', text: 'EN', attrs: { type: 'button', 'aria-label': 'language' }, on: { click: () => this.actions.onLangToggle() } });
    this.txt.langBtn = langBtn;
    this.txt.muteBtn = el('button', { className: 'lr-chipbtn', text: '♪', attrs: { type: 'button', 'aria-label': 'mute' }, on: { click: () => this.actions.onToggleMute() } });
    this.txt.fsBtn = el('button', { className: 'lr-chipbtn', text: '⛶', attrs: { type: 'button', 'aria-label': 'fullscreen' }, on: { click: () => this.actions.onToggleFullscreen() } });
    const setBtn = el('button', { className: 'lr-chipbtn', text: '⚙', attrs: { type: 'button', 'aria-label': 'settings' }, on: { click: () => this.openSheet('settings', setBtn) } });
    this.txt.settingsBtn = setBtn;
    const topActions = el('div', { className: 'lr-topbar__actions' });
    topActions.append(this.txt.langBtn!, this.txt.muteBtn!, this.txt.fsBtn!, setBtn);
    const topbar = el('header', { className: 'lr-topbar' });
    topbar.append(bestWrap, topActions);

    const hero = el('div', { className: 'lr-menu__hero' });
    this.txt.tagline = el('div', { className: 'lr-tagline' });
    this.txt.title = el('h1', { className: 'lr-menu__title' });
    this.txt.subtitle = el('div', { className: 'lr-menu__sub' });
    hero.append(this.txt.tagline, this.txt.title, this.txt.subtitle);

    const modes = el('div', { className: 'lr-modes', attrs: { role: 'group' } });
    this.txt.modesLabel = el('div', { className: 'lr-modes__label' });
    modes.append(this.txt.modesLabel);
    for (const mode of MODE_ORDER) {
      const badge = el('span', { className: 'lr-mode__badge' });
      const name = el('span', { className: 'lr-mode__name' });
      const desc = el('span', { className: 'lr-mode__desc' });
      const meta = el('span', { className: 'lr-mode__meta' });
      const cta = el('span', { className: 'lr-mode__cta' });
      const btn = el('button', { className: `lr-mode lr-mode--${mode}`, attrs: { type: 'button', 'data-mode': mode }, on: { click: () => this.actions.onStartMode(mode) } });
      const row = el('span', { className: 'lr-mode__top' });
      row.append(name, badge);
      btn.append(row, desc);
      const foot = el('span', { className: 'lr-mode__foot' });
      foot.append(meta, cta);
      btn.append(foot);
      modes.append(btn);
      this.modeCards.set(mode, { btn, badge, name, desc, meta, cta });
    }

    const howtoBtn = el('button', { className: 'lr-btn lr-btn--ghost lr-btn--sm', attrs: { type: 'button' }, on: { click: () => this.openSheet('howto', howtoBtn) } });
    this.txt.howtoBtn = howtoBtn;
    this.txt.menuHint = el('div', { className: 'lr-menu__hint', text: 'v0.19.0 · 旗舰 01 · lane-runner' });
    const foot = el('footer', { className: 'lr-menu__foot' });
    foot.append(howtoBtn, this.txt.menuHint);
    this.menuScreen.append(topbar, hero, modes, foot);

    // ---------------- 暂停 ----------------
    this.pauseScreen = el('section', { className: 'lr-screen lr-screen--overlay', attrs: { id: 'screen-pause', role: 'dialog', 'aria-modal': 'true' } });
    const pausePanel = el('div', { className: 'lr-panel lr-panel--pause' });
    this.txt.pauseTitle = el('h2', { className: 'lr-panel__title' });
    this.txt.pauseSub = el('p', { className: 'lr-panel__sub' });
    this.txt.pauseStats = el('div', { className: 'lr-pause__stats' });
    const pauseResume = el('button', { className: 'lr-btn lr-btn--primary', text: '', attrs: { type: 'button' }, on: { click: () => this.actions.onResume() } });
    const pauseRestart = el('button', { className: 'lr-btn', text: '', attrs: { type: 'button' }, on: { click: () => this.actions.onRestart() } });
    const pauseSettings = el('button', { className: 'lr-btn', text: '', attrs: { type: 'button' }, on: { click: () => this.openSheet('settings', pauseSettings) } });
    const pauseExit = el('button', { className: 'lr-btn lr-btn--ghost', text: '', attrs: { type: 'button' }, on: { click: () => this.actions.onExitToMenu() } });
    this.txt.pauseResume = pauseResume;
    this.txt.pauseRestart = pauseRestart;
    this.txt.pauseSettings = pauseSettings;
    this.txt.pauseExit = pauseExit;
    const pauseActions = el('div', { className: 'lr-panel__actions' });
    pauseActions.append(pauseResume, pauseRestart, pauseSettings, pauseExit);
    pausePanel.append(this.txt.pauseTitle, this.txt.pauseSub, this.txt.pauseStats, pauseActions);
    this.pauseScreen.append(pausePanel);

    // ---------------- 结算 ----------------
    this.resultScreen = el('section', { className: 'lr-screen lr-screen--overlay', attrs: { id: 'screen-result', role: 'dialog', 'aria-modal': 'true' } });
    const resultPanel = el('div', { className: 'lr-panel lr-panel--result' });
    this.txt.resultRecord = el('div', { className: 'lr-record lr-record--hidden' });
    this.txt.resultTitle = el('h2', { className: 'lr-panel__title lr-panel__title--result' });
    this.txt.resultScoreLabel = el('span', { className: 'lr-result__label' });
    this.txt.resultScore = el('b', { className: 'lr-result__score', text: '0' });
    const scoreBox = el('div', { className: 'lr-result__scorebox' });
    scoreBox.append(this.txt.resultScoreLabel, this.txt.resultScore);
    this.txt.resultNote = el('div', { className: 'lr-result__note' });
    this.txt.resultGrid = el('div', { className: 'lr-result__grid' });
    const resultRetry = el('button', { className: 'lr-btn lr-btn--primary', text: '', attrs: { type: 'button' }, on: { click: () => this.actions.onRestart() } });
    const resultMenu = el('button', { className: 'lr-btn lr-btn--ghost', text: '', attrs: { type: 'button' }, on: { click: () => this.actions.onExitToMenu() } });
    this.txt.resultRetry = resultRetry;
    this.txt.resultMenu = resultMenu;
    const resultActions = el('div', { className: 'lr-panel__actions' });
    resultActions.append(resultRetry, resultMenu);
    resultPanel.append(this.txt.resultRecord, this.txt.resultTitle, scoreBox, this.txt.resultNote, this.txt.resultGrid, resultActions);
    this.resultScreen.append(resultPanel);

    // ---------------- 面板（设置 / 玩法） ----------------
    this.sheetEl = el('div', { className: 'lr-sheet', attrs: { id: 'sheet' } });
    this.sheetEl.hidden = true;
    const backdrop = el('div', { className: 'lr-sheet__backdrop', on: { click: () => this.closeSheet() } });
    this.sheetTitle = el('h2', { className: 'lr-sheet__title', attrs: { id: 'sheet-title' } });
    const sheetClose = el('button', { className: 'lr-chipbtn', text: '✕', attrs: { type: 'button', 'aria-label': 'close' }, on: { click: () => this.closeSheet() } });
    const sheetHead = el('header', { className: 'lr-sheet__head' });
    sheetHead.append(this.sheetTitle, sheetClose);
    this.sheetBody = el('div', { className: 'lr-sheet__body' });
    this.sheetDone = el('button', { className: 'lr-btn lr-btn--primary', text: '', attrs: { type: 'button' }, on: { click: () => this.closeSheet() } });
    const sheetFoot = el('footer', { className: 'lr-sheet__foot' });
    sheetFoot.append(this.sheetDone);
    const sheetPanel = el('div', { className: 'lr-sheet__panel', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sheet-title' } });
    sheetPanel.append(sheetHead, this.sheetBody, sheetFoot);
    this.sheetEl.append(backdrop, sheetPanel);

    // ---------------- 挂载 ----------------
    const ui = this.app.querySelector<HTMLElement>('#ui');
    const host = ui ?? this.app;
    host.append(this.hudEl, this.flashEl, this.toastEl, this.countdownEl, this.menuScreen, this.pauseScreen, this.resultScreen, this.sheetEl);

    // ---------------- 事件委托 ----------------
    this.sheetBody.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (!target || typeof target.closest !== 'function') return;
      const seg = target.closest<HTMLElement>('[data-seg]');
      if (seg) {
        const key = seg.dataset.seg as keyof GameOptions | undefined;
        const raw = seg.dataset.value;
        if (!key || raw === undefined) return;
        if (key === 'startTheme') this.actions.onOptionsChanged({ startTheme: Number(raw) as -1 | 0 | 1 | 2 });
        else if (key === 'lang') this.actions.onOptionsChanged({ lang: raw as Lang });
        else this.actions.onOptionsChanged({ [key]: raw } as Partial<GameOptions>);
        return;
      }
      const toggle = target.closest<HTMLElement>('[data-toggle]');
      if (toggle) {
        const key = toggle.dataset.toggle as 'powerUps' | 'nearMiss' | 'assistShield' | 'haptics' | 'audioMuted' | undefined;
        if (!key) return;
        if (key === 'audioMuted') {
          this.actions.onToggleMute();
        } else if (this.options) {
          this.actions.onOptionsChanged({ [key]: !this.options[key] } as Partial<GameOptions>);
        }
      }
    });
    this.sheetBody.addEventListener('input', (e) => {
      const target = e.target as HTMLElement | null;
      if (!target || target.tagName !== 'INPUT') return;
      const input = target as HTMLInputElement;
      const range = input.dataset.range;
      if (!range) return;
      const v = Math.max(0, Math.min(1, Number(input.value) / 100));
      if (range === 'music') {
        this.audioState.musicVolume = v;
        this.actions.onSetMusicVolume(v);
      } else if (range === 'sfx') {
        this.audioState.sfxVolume = v;
        this.actions.onSetSfxVolume(v);
      }
    });

    this.keyHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.sheet) {
        e.preventDefault();
        this.closeSheet();
        return;
      }
      if (e.key === 'Tab' && this.sheet) {
        const panel = this.sheetEl.querySelector<HTMLElement>('.lr-sheet__panel');
        if (!panel) return;
        const focusables = getFocusableElements(panel);
        if (focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey && (active === first || !panel.contains(active))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', this.keyHandler);

    this.app.dataset.phase = 'boot';
    this.applyStaticTexts();
  }

  // -------------------------------------------------------------------------
  // 基础
  // -------------------------------------------------------------------------

  private t(key: string, params?: Record<string, string | number>): string {
    const translated = translate(this.lang, key, params);
    return this.textHook ? this.textHook(key, translated, this.lang) : translated;
  }

  getPhase(): Phase {
    return this.phase;
  }

  isSheetOpen(): boolean {
    return this.sheet !== null;
  }

  /** 刚刚（180ms 内）因 Esc / 关闭按钮关掉了面板：用于避免同一次 Esc 被当成「继续游戏」 */
  sheetClosedRecently(): boolean {
    return performance.now() - this.sheetClosedAt < 180;
  }

  announce(text: string): void {
    this.announcer.announce(text);
  }

  get lastAnnouncement(): string | null {
    return this.announcer.lastMessage;
  }

  private focusSoon(node: HTMLElement | null | undefined): void {
    if (!node) return;
    setTimeout(() => {
      try {
        // 沙箱 iframe 里无用户手势的 focus() 会触发 Permissions Policy 违规并污染控制台；有交互后再接管焦点。
        const activation = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation;
        if (activation && activation.hasBeenActive === false) return;
        node.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    }, 30);
  }

  // -------------------------------------------------------------------------
  // 语言 / 静态文案
  // -------------------------------------------------------------------------

  private applyStaticTexts(): void {
    const set = (key: string, text: string): void => {
      const node = this.txt[key];
      if (node) node.textContent = text;
    };
    set('bestLabel', this.t('menu.best'));
    set('tagline', this.t('menu.tagline'));
    set('title', this.t('app.title'));
    set('subtitle', this.lang === 'zh' ? `LANE DASH · v0.19.0` : `车道疾跑 · v0.19.0`);
    set('modesLabel', this.t('menu.chooseMode'));
    set('howtoBtn', this.t('menu.howto'));
    set('langBtn', this.t('menu.langSwitch'));
    set('pauseTitle', this.t('pause.title'));
    set('pauseSub', this.t('pause.subtitle'));
    set('pauseResume', this.t('common.resume'));
    set('pauseRestart', this.t('common.restart'));
    set('pauseSettings', this.t('pause.settings'));
    set('pauseExit', this.t('pause.exit'));
    set('resultScoreLabel', this.t('result.score'));
    set('resultRetry', this.t('result.retry'));
    set('resultMenu', this.t('result.menu'));
    set('resultRecord', this.t('result.newRecord'));
    this.sheetDone.textContent = this.t('common.done');

    const muteBtn = this.txt.muteBtn;
    if (muteBtn) {
      muteBtn.textContent = this.audioState.muted ? '✕♪' : '♪';
      muteBtn.classList.toggle('is-off', this.audioState.muted);
      muteBtn.setAttribute('aria-label', this.audioState.muted ? this.t('menu.muted') : this.t('common.sound'));
      muteBtn.setAttribute('aria-pressed', String(this.audioState.muted));
    }
    const fsBtn = this.txt.fsBtn;
    if (fsBtn) fsBtn.setAttribute('aria-label', this.t('menu.fullscreen'));

    // HUD 标签
    this.hudTxt.scoreLabel!.textContent = this.t('hud.score');
    this.hudTxt.bestLabel!.textContent = this.t('hud.best');
    this.hudTxt.surgeLabel!.textContent = this.t('hud.surge');
    this.hudTxt.time!.textContent = '';
    this.hudTxt.daily!.textContent = this.t('hud.daily');
    this.hudCache.clear();
  }

  setLang(lang: Lang): void {
    this.lang = lang;
    this.applyStaticTexts();
    this.refreshMenu();
    if (this.sheet) this.renderSheet();
    if (this.phase === 'paused') this.refreshPauseStats();
  }

  // -------------------------------------------------------------------------
  // 选项 / 音频 / 全屏 / 最佳成绩
  // -------------------------------------------------------------------------

  setOptions(options: GameOptions): void {
    this.options = { ...options };
    this.syncSettingsState();
  }

  setAudioState(state: AudioStateView): void {
    this.audioState = { ...state };
    this.applyStaticTexts();
    this.syncSettingsState();
  }

  setFullscreen(on: boolean): void {
    const fsBtn = this.txt.fsBtn;
    if (fsBtn) {
      fsBtn.classList.toggle('is-on', on);
      fsBtn.setAttribute('aria-pressed', String(on));
      fsBtn.setAttribute('aria-label', on ? this.t('common.exitFullscreen') : this.t('common.fullscreen'));
    }
  }

  setBests(bests: BestsView, dailyDateText: string, dailySeconds?: number): void {
    this.bests = bests;
    this.dailyDateText = dailyDateText;
    if (dailySeconds !== undefined) this.dailySeconds = dailySeconds;
    this.refreshMenu();
  }

  private bestScoreOf(mode: LaneRunnerMode): number {
    if (mode === 'endless') return this.bests.endless?.score ?? 0;
    if (mode === 'time-rush') return this.bests.timeRush?.score ?? 0;
    return this.bests.daily?.score ?? 0;
  }

  refreshMenu(): void {
    this.txt.best!.textContent = formatScore(this.bests.endless?.score ?? 0);
    for (const mode of MODE_ORDER) {
      const card = this.modeCards.get(mode);
      if (!card) continue;
      card.name.textContent = this.t(`mode.${mode}.name`);
      card.desc.textContent = this.t(`mode.${mode}.desc`);
      card.cta.textContent = this.t('menu.play');
      if (mode === 'daily') {
        card.badge.textContent = `${this.t('common.today')} ${formatScore(this.bestScoreOf('daily'))}`;
        card.meta.textContent = this.t('mode.daily.meta', { date: this.dailyDateText, best: formatScore(this.bestScoreOf('daily')) });
      } else if (mode === 'time-rush') {
        card.badge.textContent = `${this.t('common.best')} ${formatScore(this.bestScoreOf('time-rush'))}`;
        card.meta.textContent = this.t('mode.time-rush.meta', { seconds: this.options?.rushSeconds ?? MODE_PARAMS['time-rush'].rushSeconds });
      } else {
        card.badge.textContent = `${this.t('common.best')} ${formatScore(this.bestScoreOf('endless'))}`;
        card.meta.textContent = this.t('mode.endless.meta');
      }
    }
    this.txt.menuHint!.textContent = `v0.19.0 · ${this.t('app.subtitle')}`;
  }

  // -------------------------------------------------------------------------
  // 阶段切换
  // -------------------------------------------------------------------------

  setPhase(phase: Phase): void {
    this.phase = phase;
    this.app.dataset.phase = phase;
    this.menuScreen.hidden = phase !== 'menu';
    this.pauseScreen.hidden = phase !== 'paused';
    this.resultScreen.hidden = phase !== 'result';
    if (phase !== 'starting' && phase !== 'playing') this.showCountdown(null);
    if (phase === 'menu') {
      this.closeSheet(false);
      this.refreshMenu();
      this.focusSoon(this.modeCards.get('endless')?.btn);
    } else if (phase === 'paused') {
      this.refreshPauseStats();
      this.focusSoon(this.txt.pauseResume);
    } else if (phase === 'result') {
      this.focusSoon(this.txt.resultRetry);
    } else if (phase === 'playing') {
      this.closeSheet(false);
      try {
        (document.activeElement as HTMLElement | null)?.blur?.();
      } catch {
        /* ignore */
      }
    }
  }

  // -------------------------------------------------------------------------
  // 倒计时
  // -------------------------------------------------------------------------

  showCountdown(state: { kind: 'ready' | 'num' | 'go'; text: string } | null): void {
    if (this.countdownTimer !== null) {
      clearTimeout(this.countdownTimer);
      this.countdownTimer = null;
    }
    if (!state) {
      this.countdownEl.classList.remove('is-show', 'is-go', 'is-num');
      return;
    }
    this.countdownEl.classList.remove('is-show', 'is-go', 'is-num');
    // 强制重排以重新触发动画
    void this.countdownEl.offsetWidth;
    this.countdownNum.textContent = state.text;
    this.countdownHint.textContent = state.kind === 'go' ? '' : this.t('countdown.hint');
    this.countdownEl.classList.add('is-show', state.kind === 'go' ? 'is-go' : 'is-num');
    // 下一帧加动画类
    this.countdownTimer = setTimeout(() => {
      this.countdownEl.classList.add('is-pop');
      this.countdownTimer = null;
    }, 16);
  }

  // -------------------------------------------------------------------------
  // HUD
  // -------------------------------------------------------------------------

  private setCached(node: HTMLElement, key: string, text: string): void {
    if (this.hudCache.get(key) === text) return;
    this.hudCache.set(key, text);
    node.textContent = text;
  }

  resetHudCache(): void {
    this.hudCache.clear();
  }

  updateHud(v: HudView): void {
    this.setCached(this.hudTxt.score!, 'score', formatScore(v.score));
    this.setCached(this.hudTxt.best!, 'best', formatScore(Math.max(v.best, v.score)));
    this.setCached(this.hudTxt.combo!, 'combo', `×${v.mult}`);
    const comboTxt = `${this.t('hud.combo')} ${v.combo}`;
    if (this.hudCache.get('comboTitle') !== comboTxt) {
      this.hudCache.set('comboTitle', comboTxt);
      this.hudTxt.combo!.title = comboTxt;
    }
    this.hudTxt.combo!.classList.toggle('is-hot', v.mult >= 3);
    this.setCached(this.hudTxt.dist!, 'dist', `${Math.floor(v.dist)}m`);
    this.setCached(this.hudTxt.coins!, 'coins', `◆ ${v.coins}`);
    if (v.timeMs !== null) {
      const sec = Math.max(0, v.timeMs) / 1000;
      this.hudTxt.time!.hidden = false;
      this.setCached(this.hudTxt.time!, 'time', `${this.t('hud.time')} ${sec < 10 ? sec.toFixed(1) : Math.ceil(sec)}s`);
      this.hudTxt.time!.classList.toggle('is-low', sec < 10);
    } else {
      this.hudTxt.time!.hidden = true;
      this.hudCache.delete('time');
    }
    this.hudTxt.daily!.hidden = v.mode !== 'daily';
    // 疾风槽
    const pct = Math.round(Math.max(0, Math.min(1, v.surge01)) * 100);
    if (this.hudCache.get('surgeFill') !== String(pct)) {
      this.hudCache.set('surgeFill', String(pct));
      (this.hudTxt.surgeFill as HTMLElement).style.width = `${pct}%`;
    }
    const surgeActive = v.surgeMs > 0;
    const ready = v.surge01 >= 1;
    const surgeState = surgeActive ? `${(v.surgeMs / 1000).toFixed(1)}s` : ready ? this.t('hud.ready') : `${pct}%`;
    this.setCached(this.hudTxt.surgeState!, 'surgeState', surgeState);
    this.hudEl.classList.toggle('is-surge', surgeActive);
    this.hudEl.classList.toggle('is-surge-ready', ready && !surgeActive);
    this.hudEl.classList.toggle('is-fast', v.speed > 26);
    // 道具
    this.hudTxt.shield!.hidden = v.shield <= 0;
    this.setCached(this.hudTxt.shield!, 'shield', `${this.t('hud.shield')} ×${v.shield}`);
    this.hudTxt.magnet!.hidden = v.magnetMs <= 0;
    this.setCached(this.hudTxt.magnet!, 'magnet', `${this.t('hud.magnet')} ${(v.magnetMs / 1000).toFixed(1)}s`);
  }

  // -------------------------------------------------------------------------
  // 暂停 / 结算
  // -------------------------------------------------------------------------

  private lastPauseStats: { score: number; dist: number; coins: number; best: number } | null = null;

  setPauseStats(stats: { score: number; dist: number; coins: number; best: number }): void {
    this.lastPauseStats = stats;
    this.refreshPauseStats();
  }

  private refreshPauseStats(): void {
    const s = this.lastPauseStats;
    if (!s) return;
    this.txt.pauseStats!.replaceChildren(
      this.pauseStat(this.t('hud.score'), formatScore(s.score)),
      this.pauseStat(this.t('common.best'), formatScore(Math.max(s.best, s.score))),
      this.pauseStat(this.t('hud.dist'), `${Math.floor(s.dist)}m`),
      this.pauseStat(this.t('hud.coins'), String(s.coins)),
    );
  }

  private pauseStat(label: string, value: string): HTMLElement {
    const box = el('div', { className: 'lr-pause__stat' });
    box.append(el('span', { text: label }), el('b', { text: value }));
    return box;
  }

  showResult(summary: RunSummary): void {
    const record = this.txt.resultRecord!;
    record.classList.toggle('lr-record--hidden', !summary.isNewRecord);
    this.txt.resultTitle!.textContent = summary.timeUp ? this.t('result.timeTitle') : this.t('result.hitTitle');
    this.txt.resultTitle!.classList.toggle('is-timeup', summary.timeUp);
    this.txt.resultScore!.textContent = formatScore(summary.score);

    const notes: string[] = [];
    if (summary.mode === 'daily') notes.push(this.t('result.dailyNote', { date: summary.dailyKey }));
    if (summary.isNewRecord) {
      if (summary.previousBest > 0) notes.push(this.t('result.improved', { n: formatScore(summary.score - summary.previousBest) }));
    } else {
      notes.push(this.t('result.bestLabel', { n: formatScore(summary.best) }));
    }
    this.txt.resultNote!.textContent = notes.join(' · ');

    const cells: Array<[string, string]> = [
      [summary.mode === 'daily' ? this.t('result.dailyBest') : this.t('result.best'), formatScore(summary.best)],
      [this.t('result.dist'), `${Math.floor(summary.dist)}m`],
      [this.t('result.coins'), String(summary.coins)],
      [this.t('result.bestCombo'), String(summary.bestCombo)],
      [this.t('result.nearMiss'), String(summary.nearMiss)],
      [this.t('result.dashes'), String(summary.dashes)],
      [this.t('result.dodges'), String(summary.dodges)],
    ];
    const grid = this.txt.resultGrid!;
    grid.replaceChildren();
    for (const [label, value] of cells) {
      const cell = el('div', { className: 'lr-result__cell' });
      cell.append(el('span', { className: 'lr-result__k', text: label }), el('b', { className: 'lr-result__v', text: value }));
      grid.append(cell);
    }
  }

  // -------------------------------------------------------------------------
  // 提示 / 受击闪屏
  // -------------------------------------------------------------------------

  toast(text: string, tone: 'info' | 'gold' | 'warn' = 'info'): void {
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    this.toastEl.textContent = text;
    this.toastEl.dataset.tone = tone;
    this.toastEl.classList.remove('is-show');
    void this.toastEl.offsetWidth;
    this.toastEl.classList.add('is-show');
    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.remove('is-show');
      this.toastTimer = null;
    }, 1450);
  }

  flashHit(): void {
    if (this.flashTimer !== null) clearTimeout(this.flashTimer);
    this.flashEl.classList.remove('is-hit');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('is-hit');
    this.flashTimer = setTimeout(() => {
      this.flashEl.classList.remove('is-hit');
      this.flashTimer = null;
    }, 320);
  }

  // -------------------------------------------------------------------------
  // 面板：设置 / 玩法
  // -------------------------------------------------------------------------

  openSheet(kind: SheetKind, trigger?: HTMLElement): void {
    this.sheet = kind;
    this.sheetTrigger = trigger ?? (document.activeElement as HTMLElement | null);
    this.sheetEl.hidden = false;
    this.app.dataset.sheet = kind;
    this.renderSheet();
    this.focusSoon(this.sheetBody.querySelector<HTMLElement>('[data-seg]') ?? this.sheetDone);
  }

  closeSheet(restoreFocus = true): void {
    if (!this.sheet) return;
    this.sheet = null;
    this.sheetClosedAt = performance.now();
    this.sheetEl.hidden = true;
    delete this.app.dataset.sheet;
    this.sheetBody.replaceChildren();
    if (restoreFocus) this.focusSoon(this.sheetTrigger);
    this.sheetTrigger = null;
  }

  private renderSheet(): void {
    if (!this.sheet) return;
    this.sheetTitle.textContent = this.t(this.sheet === 'settings' ? 'settings.title' : 'howto.title');
    this.sheetBody.replaceChildren();
    this.sheetBody.scrollTop = 0;
    if (this.sheet === 'settings') this.renderSettings(this.sheetBody);
    else this.renderHowto(this.sheetBody);
  }

  private segRow(key: string, label: string, options: readonly SegOption[], stacked = false): HTMLElement {
    const row = el('div', { className: 'lr-set__row' });
    row.append(el('div', { className: 'lr-set__label', text: label }));
    const seg = el('div', { className: `lr-seg${stacked ? ' lr-seg--stack' : ''}`, attrs: { role: 'radiogroup', 'aria-label': label } });
    for (const opt of options) {
      seg.append(el('button', { className: 'lr-seg__btn', text: opt.label, attrs: { type: 'button', 'data-seg': key, 'data-value': opt.value, role: 'radio' } }));
    }
    row.append(seg);
    return row;
  }

  private toggleRow(key: string, label: string): HTMLElement {
    const row = el('div', { className: 'lr-set__row lr-set__row--toggle' });
    row.append(el('div', { className: 'lr-set__label', text: label }));
    row.append(el('button', { className: 'lr-switch', attrs: { type: 'button', role: 'switch', 'data-toggle': key, 'aria-label': label } }, ));
    return row;
  }

  private rangeRow(key: 'music' | 'sfx', label: string): HTMLElement {
    const row = el('div', { className: 'lr-set__row lr-set__row--range' });
    row.append(el('div', { className: 'lr-set__label', text: label }));
    const input = el('input', { className: 'lr-range', attrs: { type: 'range', min: '0', max: '100', step: '1', 'data-range': key, 'aria-label': label } });
    input.value = String(Math.round((key === 'music' ? this.audioState.musicVolume : this.audioState.sfxVolume) * 100));
    row.append(input);
    return row;
  }

  private renderSettings(body: HTMLElement): void {
    const o = this.options;
    if (!o) return;
    body.append(
      el('h3', { className: 'lr-set__section', text: this.t('settings.gameplay') }),
      this.segRow('difficulty', this.t('settings.difficulty'), [
        { value: 'relaxed', label: this.t('diff.relaxed') },
        { value: 'standard', label: this.t('diff.standard') },
        { value: 'intense', label: this.t('diff.intense') },
      ]),
      this.segRow('scheme', this.t('settings.scheme'), [
        { value: 'both', label: this.t('scheme.both') },
        { value: 'swipe', label: this.t('scheme.swipe') },
        { value: 'buttons', label: this.t('scheme.buttons') },
      ]),
      this.segRow(
        'startTheme',
        this.t('settings.startTheme'),
        [
          { value: '-1', label: this.t('theme.random') },
          { value: '0', label: this.t('theme.0') },
          { value: '1', label: this.t('theme.1') },
          { value: '2', label: this.t('theme.2') },
        ],
        true,
      ),
      this.toggleRow('powerUps', this.t('settings.powerUps')),
      this.toggleRow('nearMiss', this.t('settings.nearMiss')),
      this.toggleRow('assistShield', this.t('settings.assistShield')),
      el('h3', { className: 'lr-set__section', text: this.t('settings.display') }),
      this.segRow(
        'quality',
        this.t('settings.quality'),
        [
          { value: 'auto', label: this.t('quality.auto') },
          { value: 'ultra', label: this.t('quality.ultra') },
          { value: 'high', label: this.t('quality.high') },
          { value: 'smooth', label: this.t('quality.smooth') },
        ],
        true,
      ),
      this.segRow('lang', this.t('settings.language'), [
        { value: 'zh', label: '简体中文' },
        { value: 'en', label: 'English' },
      ]),
      this.toggleRow('haptics', this.t('settings.haptics')),
      this.toggleRow('audioMuted', this.t('settings.mute')),
      this.rangeRow('music', this.t('settings.music')),
      this.rangeRow('sfx', this.t('settings.sfx')),
      el('p', { className: 'lr-set__tip', text: this.t('settings.tip') }),
    );
    this.syncSettingsState();
  }

  private syncSettingsState(): void {
    if (!this.sheet || this.sheet !== 'settings') return;
    const o = this.options;
    const body = this.sheetBody;
    for (const btn of body.querySelectorAll<HTMLButtonElement>('[data-seg]')) {
      const key = btn.dataset.seg as keyof GameOptions | undefined;
      const value = btn.dataset.value;
      if (!key || value === undefined || !o) continue;
      const current = String(o[key]);
      const on = current === value;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-checked', String(on));
    }
    for (const sw of body.querySelectorAll<HTMLButtonElement>('[data-toggle]')) {
      const key = sw.dataset.toggle;
      if (!key) continue;
      let on = false;
      if (key === 'audioMuted') on = this.audioState.muted;
      else if (o) on = Boolean(o[key as keyof GameOptions]);
      sw.classList.toggle('is-on', on);
      sw.setAttribute('aria-checked', String(on));
    }
    for (const input of body.querySelectorAll<HTMLInputElement>('[data-range]')) {
      if (document.activeElement === input) continue;
      const range = input.dataset.range;
      const v = range === 'music' ? this.audioState.musicVolume : this.audioState.sfxVolume;
      input.value = String(Math.round(v * 100));
    }
  }

  private renderHowto(body: HTMLElement): void {
    body.append(el('p', { className: 'lr-howto__intro', text: this.t('howto.intro') }));
    const list = el('ol', { className: 'lr-howto__list' });
    for (const [key, cls] of HOWTO_KEYS) {
      const item = el('li', { className: `lr-howto__item lr-howto__item--${cls}` });
      item.append(el('b', { className: 'lr-howto__name', text: this.t(`howto.${key}.title`) }), el('span', { className: 'lr-howto__desc', text: this.t(`howto.${key}.desc`) }));
      list.append(item);
    }
    body.append(list);
  }

  dispose(): void {
    document.removeEventListener('keydown', this.keyHandler);
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    if (this.flashTimer !== null) clearTimeout(this.flashTimer);
    if (this.countdownTimer !== null) clearTimeout(this.countdownTimer);
    this.announcer.dispose();
  }
}

export type { Child };