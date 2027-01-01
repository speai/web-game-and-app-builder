// tilt-maze UI 层：主菜单 / HUD / 倒计时 / 暂停 / 过关结算 / 结果 / 设置 / 玩法说明 / 关卡选择 / 吐司 / 无障碍播报。
// 纯 DOM 构建（不依赖框架），全部类名以 tm- 前缀；安全区通过 #app 上的 --safe-* 变量驱动。

import { AriaAnnouncer, getFocusableElements } from '@games3d/ui';
import { formatScore, formatTime, translate } from './i18n.js';
import type { GameOptions, Lang, QualitySetting, Scheme } from './options.js';
import type { TiltMazeMode } from '@games3d/kernel-tilt-maze';

export type Phase = 'boot' | 'menu' | 'starting' | 'playing' | 'paused' | 'clear' | 'result';
export type SheetKind = 'settings' | 'howto' | 'levels';

export interface HudView {
  mode: TiltMazeMode;
  levelIndex: number;
  totalLevels: number;
  levelName: string;
  dateText: string;
  score: number;
  best: number;
  starsGot: number;
  starsTotal: number;
  potentialStars: 1 | 2 | 3;
  timeLeftMs: number | null;
  falls: number;
  flipperRemainMs: number | null;
}

export interface MenuView {
  campaignLevel: number;
  campaignLevelName: string;
  campaignStars: number;
  totalStars: number;
  totalLevels: number;
  dailyDate: string;
  dailyScore: number;
  timeBest: number;
  timeLevels: number;
}

export interface PauseView {
  levelName: string;
  score: number;
  starsGot: number;
  starsTotal: number;
  falls: number;
}

export interface ClearView {
  levelName: string;
  levelIndex: number;
  totalLevels: number;
  stars: number;
  potentialStars: number;
  scoreDelta: number;
  totalScore: number;
  elapsedMs: number;
  parMs: number;
  timeBonus: number;
  isFinal: boolean;
  isNewBest: boolean;
}

export interface ResultView {
  mode: TiltMazeMode;
  reason: 'timeup' | 'allClear' | 'over' | 'daily';
  score: number;
  best: number;
  isNewRecord: boolean;
  levelsCleared: number;
  stars: number;
  falls: number;
  timeMs: number;
  dateText: string;
}

export interface LevelCell {
  index: number;
  name: string;
  theme: number;
  unlocked: boolean;
  stars: number;
  bestScore: number;
}

export interface AudioState {
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
}

export interface UIActions {
  onContinue: () => void;
  onStartMode: (mode: TiltMazeMode) => void;
  onSelectLevel: (index: number) => void;
  onNextLevel: () => void;
  onRetryLevel: () => void;
  onRetryRun: () => void;
  onResume: () => void;
  onRestart: () => void;
  onExitToMenu: () => void;
  onOptionsChanged: (patch: Partial<GameOptions>) => void;
  onToggleMute: () => void;
  onSetMusicVolume: (v: number) => void;
  onSetSfxVolume: (v: number) => void;
  onToggleFullscreen: () => void;
  onLangToggle: () => void;
  onHudPause: () => void;
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

export class AppUI {
  readonly announcer: AriaAnnouncer;
  lastAnnouncement: string | null = null;

  private readonly appEl: HTMLElement;
  private readonly uiRoot: HTMLElement;
  private readonly actions: UIActions;
  private readonly textHook?: (key: string, translated: string, lang: Lang) => string;

  private lang: Lang = 'zh';
  private options: GameOptions | null = null;
  private phase: Phase = 'boot';
  private audioState: AudioState = { muted: false, musicVolume: 0.7, sfxVolume: 0.8 };
  private fullscreen = false;
  private sheet: SheetKind | null = null;
  private sheetClosedAt = 0;
  private lastFocus: HTMLElement | null = null;
  private hudCache = '';
  private levelsView: LevelCell[] = [];
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private goTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  // 关键节点
  private readonly hud: HTMLElement;
  private readonly hudLevel: HTMLElement;
  private readonly hudScoreVal: HTMLElement;
  private readonly hudBestVal: HTMLElement;
  private readonly hudStars: HTMLElement[] = [];
  private readonly hudTimer: HTMLElement;
  private readonly hudTimerFill: HTMLElement;
  private readonly hudTimerText: HTMLElement;
  private readonly hudFalls: HTMLElement;
  private readonly hudFlipper: HTMLElement;

  private readonly menuScreen: HTMLElement;
  private readonly modeCards: Record<string, HTMLElement> = {};
  private readonly playBtnLabel: HTMLElement;
  private readonly playBtnSub: HTMLElement;
  private readonly dailySub: HTMLElement;
  private readonly timeSub: HTMLElement;
  private readonly menuStars: HTMLElement;

  private readonly countdownEl: HTMLElement;
  private readonly countdownText: HTMLElement;

  private readonly pauseScreen: HTMLElement;
  private readonly pauseStats: HTMLElement;
  private readonly pauseTitle: HTMLElement;
  private readonly pauseBtns: Record<string, HTMLElement> = {};

  private readonly clearScreen: HTMLElement;
  private readonly clearTitle: HTMLElement;
  private readonly clearStars: HTMLElement[] = [];
  private readonly clearStats: HTMLElement;
  private readonly clearHint: HTMLElement;
  private readonly clearNextBtn: HTMLButtonElement;
  private readonly clearRetryBtn: HTMLButtonElement;
  private readonly clearMenuBtn: HTMLButtonElement;

  private readonly resultScreen: HTMLElement;
  private readonly resultTitle: HTMLElement;
  private readonly resultBadge: HTMLElement;
  private readonly resultScore: HTMLElement;
  private readonly resultGrid: HTMLElement;
  private readonly resultAgainBtn: HTMLButtonElement;
  private readonly resultMenuBtn: HTMLButtonElement;

  private readonly backdrop: HTMLElement;
  private readonly sheets: Record<SheetKind, HTMLElement>;
  private readonly sheetTitles: Partial<Record<SheetKind, HTMLElement>> = {};
  private readonly levelsGrid: HTMLElement;
  private readonly levelsTitle: HTMLElement;
  private readonly levelsCloseBtn: HTMLButtonElement;
  private readonly howtoTitle: HTMLElement;
  private readonly howtoLines: HTMLElement[] = [];
  private readonly howtoCloseBtn: HTMLButtonElement;
  private readonly settingsTitle: HTMLElement;
  private readonly settingsCloseBtn: HTMLButtonElement;
  private readonly settingsRows: {
    qualityLabel: HTMLElement;
    qualityBtns: Record<string, HTMLButtonElement>;
    schemeLabel: HTMLElement;
    schemeBtns: Record<string, HTMLButtonElement>;
    hapticsLabel: HTMLElement;
    hapticsBtn: HTMLButtonElement;
    langLabel: HTMLElement;
    langBtn: HTMLButtonElement;
    musicLabel: HTMLElement;
    musicInput: HTMLInputElement;
    sfxLabel: HTMLElement;
    sfxInput: HTMLInputElement;
    muteLabel: HTMLElement;
    muteBtn: HTMLButtonElement;
    fullscreenLabel: HTMLElement;
    fullscreenBtn: HTMLButtonElement;
  };

  private readonly toastEl: HTMLElement;
  private readonly flashEl: HTMLElement;

  constructor(args: {
    app: HTMLElement;
    stageEl: HTMLElement;
    actions: UIActions;
    textHook?: (key: string, translated: string, lang: Lang) => string;
  }) {
    this.appEl = args.app;
    this.actions = args.actions;
    this.textHook = args.textHook;
    const root = document.getElementById('ui');
    if (!root) throw new Error('missing #ui root');
    this.uiRoot = root;
    this.announcer = new AriaAnnouncer({ politeness: 'polite' });

    // ---------------- HUD ----------------
    this.hud = h('div', 'tm-hud');
    const hudTop = h('div', 'tm-hud__top');
    const hudLeft = h('div', 'tm-hud__left');
    const levelPill = h('div', 'tm-pill tm-level-chip');
    this.hudLevel = h('span', 'tm-level-chip__text', '');
    levelPill.append(this.hudLevel);
    this.hudStars = [];
    const starRow = h('div', 'tm-stars');
    for (let i = 0; i < 3; i += 1) {
      const s = h('span', 'tm-star', '★');
      s.setAttribute('aria-hidden', 'true');
      this.hudStars.push(s);
      starRow.append(s);
    }
    levelPill.append(starRow);
    hudLeft.append(levelPill);

    const hudRight = h('div', 'tm-hud__right');
    const scorePill = h('div', 'tm-pill tm-score');
    const scoreLabel = h('span', 'tm-score__label', '');
    scoreLabel.dataset.i18n = 'hud.score';
    this.hudScoreVal = h('strong', 'tm-score__value', '0');
    scorePill.append(scoreLabel, this.hudScoreVal);
    const pauseBtn = h('button', 'tm-iconbtn tm-hud__pause');
    pauseBtn.type = 'button';
    pauseBtn.setAttribute('aria-label', '暂停');
    pauseBtn.innerHTML = '<span class="tm-iconbtn__bars" aria-hidden="true"><i></i><i></i></span>';
    pauseBtn.addEventListener('click', () => this.actions.onHudPause());
    hudRight.append(scorePill, pauseBtn);

    hudTop.append(hudLeft, hudRight);

    // 第二行：最佳 / 倒计时 / 落坑 / 翻板提示
    const hudSub = h('div', 'tm-hud__sub');
    const bestWrap = h('div', 'tm-mini');
    const bestLabel = h('span', 'tm-mini__label', '');
    bestLabel.dataset.i18n = 'hud.best';
    this.hudBestVal = h('strong', 'tm-mini__value', '0');
    bestWrap.append(bestLabel, this.hudBestVal);
    this.hudFalls = h('div', 'tm-mini tm-mini--falls');
    this.hudTimer = h('div', 'tm-timer');
    const timerBar = h('div', 'tm-timer__bar');
    this.hudTimerFill = h('span', 'tm-timer__fill');
    timerBar.append(this.hudTimerFill);
    this.hudTimerText = h('span', 'tm-timer__text', '');
    this.hudTimer.append(timerBar, this.hudTimerText);
    this.hudFlipper = h('div', 'tm-mini tm-mini--flipper', '');
    hudSub.append(bestWrap, this.hudTimer, this.hudFalls, this.hudFlipper);
    this.hud.append(hudTop, hudSub);
    this.uiRoot.append(this.hud);

    // ---------------- 主菜单 ----------------
    this.menuScreen = h('section', 'tm-screen tm-menu');
    this.menuScreen.id = 'screen-menu';
    const brand = h('div', 'tm-brand');
    const brandIcon = h('img', 'tm-brand__icon') as HTMLImageElement;
    brandIcon.src = './icons/icon-192.png';
    brandIcon.alt = '';
    brandIcon.width = 64;
    brandIcon.height = 64;
    const brandText = h('div', 'tm-brand__text');
    const brandTitle = h('div', 'tm-brand__title', '');
    brandTitle.dataset.i18n = 'brand.title';
    const brandSub = h('div', 'tm-brand__sub', '');
    brandSub.dataset.i18n = 'brand.sub';
    brandText.append(brandTitle, brandSub);
    brand.append(brandIcon, brandText);
    const tagline = h('p', 'tm-tagline', '');
    tagline.dataset.i18n = 'brand.tagline';
    this.menuStars = h('div', 'tm-menustars', '');
    brand.append(tagline, this.menuStars);

    const menuBody = h('div', 'tm-menu__body');

    // 主 CTA：继续战役
    const playBtn = h('button', 'tm-cta');
    playBtn.type = 'button';
    playBtn.dataset.act = 'continue';
    const playIcon = h('span', 'tm-cta__glow', '');
    playIcon.setAttribute('aria-hidden', 'true');
    const playText = h('span', 'tm-cta__text');
    this.playBtnLabel = h('span', 'tm-cta__label', '');
    this.playBtnSub = h('span', 'tm-cta__sub', '');
    playText.append(this.playBtnLabel, this.playBtnSub);
    const playArrow = h('span', 'tm-cta__arrow', '▶');
    playArrow.setAttribute('aria-hidden', 'true');
    playBtn.append(playIcon, playText, playArrow);
    playBtn.addEventListener('click', () => this.actions.onContinue());
    menuBody.append(playBtn);

    // 三模式卡片
    const modes = h('div', 'tm-modes');
    const modeDefs: Array<{ mode: TiltMazeMode; titleKey: string; descKey: string }> = [
      { mode: 'campaign', titleKey: 'mode.campaign', descKey: 'mode.campaign.desc' },
      { mode: 'daily', titleKey: 'mode.daily', descKey: 'mode.daily.desc' },
      { mode: 'time-attack', titleKey: 'mode.time', descKey: 'mode.time.desc' },
    ];
    for (const def of modeDefs) {
      const card = h('button', 'tm-mode');
      card.type = 'button';
      card.dataset.mode = def.mode;
      const title = h('span', 'tm-mode__title', '');
      title.dataset.i18n = def.titleKey;
      const desc = h('span', 'tm-mode__desc', '');
      desc.dataset.i18n = def.descKey;
      const sub = h('span', 'tm-mode__sub', '');
      if (def.mode === 'daily') sub.classList.add('tm-daily-sub');
      if (def.mode === 'time-attack') sub.classList.add('tm-time-sub');
      card.append(title, desc, sub);
      card.addEventListener('click', () => this.actions.onStartMode(def.mode));
      this.modeCards[def.mode] = card;
      modes.append(card);
    }
    this.dailySub = modes.querySelector('.tm-daily-sub') as HTMLElement;
    this.timeSub = modes.querySelector('.tm-time-sub') as HTMLElement;
    menuBody.append(modes);

    // 次级按钮行
    const chips = h('div', 'tm-chips');
    const chipDefs: Array<{ id: string; key: string; onClick: () => void }> = [
      { id: 'levels', key: 'menu.levels', onClick: () => this.openSheet('levels') },
      { id: 'howto', key: 'menu.howto', onClick: () => this.openSheet('howto') },
      { id: 'settings', key: 'menu.settings', onClick: () => this.openSheet('settings') },
    ];
    for (const def of chipDefs) {
      const chip = h('button', 'tm-chipbtn');
      chip.type = 'button';
      chip.dataset.act = def.id;
      chip.textContent = '';
      chip.dataset.i18n = def.key;
      chip.addEventListener('click', def.onClick);
      chips.append(chip);
    }
    menuBody.append(chips);
    const menuFoot = h('div', 'tm-menu__foot', 'v0.19.0 · 3D Game Generator');
    this.menuScreen.append(brand, menuBody, menuFoot);
    this.uiRoot.append(this.menuScreen);

    // ---------------- 倒计时 ----------------
    this.countdownEl = h('div', 'tm-countdown');
    this.countdownEl.setAttribute('aria-hidden', 'true');
    this.countdownText = h('div', 'tm-countdown__text', '');
    this.countdownEl.append(this.countdownText);
    this.uiRoot.append(this.countdownEl);

    // ---------------- 暂停 ----------------
    this.pauseScreen = h('section', 'tm-screen tm-pause');
    this.pauseScreen.id = 'screen-pause';
    const pauseCard = h('div', 'tm-panel tm-pause__card');
    pauseCard.setAttribute('role', 'dialog');
    pauseCard.setAttribute('aria-modal', 'true');
    this.pauseTitle = h('h2', 'tm-panel__title', '');
    this.pauseTitle.dataset.i18n = 'pause.title';
    this.pauseStats = h('div', 'tm-statline', '');
    const pauseList = h('div', 'tm-actions');
    const pauseDefs: Array<{ id: string; key: string; cls: string; onClick: () => void }> = [
      { id: 'resume', key: 'pause.resume', cls: 'tm-btn tm-btn--primary', onClick: () => this.actions.onResume() },
      { id: 'restart', key: 'pause.restart', cls: 'tm-btn', onClick: () => this.actions.onRestart() },
      { id: 'settings', key: 'pause.settings', cls: 'tm-btn tm-btn--ghost', onClick: () => this.openSheet('settings') },
      { id: 'howto', key: 'pause.howto', cls: 'tm-btn tm-btn--ghost', onClick: () => this.openSheet('howto') },
      { id: 'menu', key: 'pause.menu', cls: 'tm-btn tm-btn--ghost', onClick: () => this.actions.onExitToMenu() },
    ];
    for (const def of pauseDefs) {
      const btn = h('button', def.cls);
      btn.type = 'button';
      btn.dataset.act = def.id;
      btn.dataset.i18n = def.key;
      btn.addEventListener('click', def.onClick);
      this.pauseBtns[def.id] = btn;
      pauseList.append(btn);
    }
    pauseCard.append(this.pauseTitle, this.pauseStats, pauseList);
    this.pauseScreen.append(pauseCard);
    this.uiRoot.append(this.pauseScreen);

    // ---------------- 过关 ----------------
    this.clearScreen = h('section', 'tm-screen tm-clear');
    this.clearScreen.id = 'screen-clear';
    const clearCard = h('div', 'tm-panel tm-clear__card');
    clearCard.setAttribute('role', 'dialog');
    clearCard.setAttribute('aria-modal', 'true');
    this.clearTitle = h('h2', 'tm-panel__title tm-clear__title', '');
    const clearStarsRow = h('div', 'tm-bigstars');
    for (let i = 0; i < 3; i += 1) {
      const s = h('span', 'tm-bigstar', '★');
      s.setAttribute('aria-hidden', 'true');
      this.clearStars.push(s);
      clearStarsRow.append(s);
    }
    this.clearStats = h('div', 'tm-clear__stats', '');
    this.clearHint = h('div', 'tm-clear__hint', '');
    const clearBtns = h('div', 'tm-actions tm-actions--row');
    this.clearNextBtn = h('button', 'tm-btn tm-btn--primary');
    this.clearNextBtn.type = 'button';
    this.clearNextBtn.dataset.act = 'next';
    this.clearNextBtn.dataset.i18n = 'clear.next';
    this.clearNextBtn.addEventListener('click', () => this.actions.onNextLevel());
    this.clearRetryBtn = h('button', 'tm-btn');
    this.clearRetryBtn.type = 'button';
    this.clearRetryBtn.dataset.act = 'retry';
    this.clearRetryBtn.dataset.i18n = 'clear.retry';
    this.clearRetryBtn.addEventListener('click', () => this.actions.onRetryLevel());
    this.clearMenuBtn = h('button', 'tm-btn tm-btn--ghost');
    this.clearMenuBtn.type = 'button';
    this.clearMenuBtn.dataset.act = 'menu';
    this.clearMenuBtn.dataset.i18n = 'clear.menu';
    this.clearMenuBtn.addEventListener('click', () => this.actions.onExitToMenu());
    clearBtns.append(this.clearMenuBtn, this.clearRetryBtn, this.clearNextBtn);
    clearCard.append(this.clearTitle, clearStarsRow, this.clearStats, this.clearHint, clearBtns);
    this.clearScreen.append(clearCard);
    this.uiRoot.append(this.clearScreen);

    // ---------------- 结果 ----------------
    this.resultScreen = h('section', 'tm-screen tm-result');
    this.resultScreen.id = 'screen-result';
    const resCard = h('div', 'tm-panel tm-result__card');
    resCard.setAttribute('role', 'dialog');
    resCard.setAttribute('aria-modal', 'true');
    this.resultTitle = h('h2', 'tm-panel__title', '');
    this.resultBadge = h('div', 'tm-badge', '');
    const resScoreWrap = h('div', 'tm-result__score');
    const resScoreLabel = h('span', 'tm-result__scorelabel', '');
    resScoreLabel.dataset.i18n = 'result.score';
    this.resultScore = h('strong', 'tm-result__scorevalue', '0');
    resScoreWrap.append(resScoreLabel, this.resultScore);
    this.resultGrid = h('div', 'tm-result__grid', '');
    const resBtns = h('div', 'tm-actions');
    this.resultAgainBtn = h('button', 'tm-btn tm-btn--primary');
    this.resultAgainBtn.type = 'button';
    this.resultAgainBtn.dataset.act = 'again';
    this.resultAgainBtn.dataset.i18n = 'result.again';
    this.resultAgainBtn.addEventListener('click', () => this.actions.onRetryRun());
    this.resultMenuBtn = h('button', 'tm-btn');
    this.resultMenuBtn.type = 'button';
    this.resultMenuBtn.dataset.act = 'menu';
    this.resultMenuBtn.dataset.i18n = 'result.menu';
    this.resultMenuBtn.addEventListener('click', () => this.actions.onExitToMenu());
    resBtns.append(this.resultAgainBtn, this.resultMenuBtn);
    resCard.append(this.resultTitle, this.resultBadge, resScoreWrap, this.resultGrid, resBtns);
    this.resultScreen.append(resCard);
    this.uiRoot.append(this.resultScreen);

    // ---------------- 面板（设置 / 玩法 / 关卡） ----------------
    this.backdrop = h('div', 'tm-backdrop');
    this.backdrop.addEventListener('click', () => this.closeSheet());
    this.uiRoot.append(this.backdrop);
    this.sheets = {} as Record<SheetKind, HTMLElement>;

    // 设置
    const settingsSheet = h('section', 'tm-sheet tm-sheet--settings');
    settingsSheet.id = 'sheet-settings';
    settingsSheet.setAttribute('role', 'dialog');
    settingsSheet.setAttribute('aria-modal', 'true');
    this.settingsTitle = h('h2', 'tm-sheet__title', '');
    this.settingsTitle.dataset.i18n = 'settings.title';
    const sBody = h('div', 'tm-sheet__body');

    // 画质
    const qLabel = h('span', 'tm-field__label', '');
    qLabel.dataset.i18n = 'settings.quality';
    const qSeg = h('div', 'tm-seg');
    const qBtns: Record<string, HTMLButtonElement> = {};
    for (const q of ['auto', 'ultra', 'high', 'smooth'] as QualitySetting[]) {
      const b = h('button', 'tm-seg__btn');
      b.type = 'button';
      b.dataset.q = q;
      b.dataset.i18n = `quality.${q}`;
      b.addEventListener('click', () => this.actions.onOptionsChanged({ quality: q }));
      qBtns[q] = b;
      qSeg.append(b);
    }
    sBody.append(this.field(qLabel, qSeg));

    // 操控
    const schemeLabel = h('span', 'tm-field__label', '');
    schemeLabel.dataset.i18n = 'settings.scheme';
    const schemeSeg = h('div', 'tm-seg');
    const schemeBtns: Record<string, HTMLButtonElement> = {};
    for (const sc of ['drag', 'pad', 'both'] as Scheme[]) {
      const b = h('button', 'tm-seg__btn');
      b.type = 'button';
      b.dataset.scheme = sc;
      b.dataset.i18n = `scheme.${sc}`;
      b.addEventListener('click', () => this.actions.onOptionsChanged({ scheme: sc }));
      schemeBtns[sc] = b;
      schemeSeg.append(b);
    }
    sBody.append(this.field(schemeLabel, schemeSeg));

    // 触感
    const hapLabel = h('span', 'tm-field__label', '');
    hapLabel.dataset.i18n = 'settings.haptics';
    const hapBtn = h('button', 'tm-togglebtn');
    hapBtn.type = 'button';
    hapBtn.dataset.act = 'haptics';
    hapBtn.addEventListener('click', () => this.actions.onOptionsChanged({ haptics: !(this.options?.haptics ?? true) }));
    sBody.append(this.field(hapLabel, hapBtn));

    // 语言
    const langLabel = h('span', 'tm-field__label', '');
    langLabel.dataset.i18n = 'settings.language';
    const langBtn = h('button', 'tm-togglebtn tm-togglebtn--lang');
    langBtn.type = 'button';
    langBtn.dataset.act = 'lang';
    langBtn.addEventListener('click', () => this.actions.onLangToggle());
    sBody.append(this.field(langLabel, langBtn));

    // 音乐 / 音效 / 静音
    const musicLabel = h('span', 'tm-field__label', '');
    musicLabel.dataset.i18n = 'settings.music';
    const musicInput = h('input', 'tm-slider');
    musicInput.type = 'range';
    musicInput.min = '0';
    musicInput.max = '100';
    musicInput.step = '5';
    musicInput.setAttribute('aria-label', 'Music');
    musicInput.addEventListener('input', () => this.actions.onSetMusicVolume(Number(musicInput.value) / 100));
    sBody.append(this.field(musicLabel, musicInput));

    const sfxLabel = h('span', 'tm-field__label', '');
    sfxLabel.dataset.i18n = 'settings.sfx';
    const sfxInput = h('input', 'tm-slider');
    sfxInput.type = 'range';
    sfxInput.min = '0';
    sfxInput.max = '100';
    sfxInput.step = '5';
    sfxInput.setAttribute('aria-label', 'Sound FX');
    sfxInput.addEventListener('input', () => this.actions.onSetSfxVolume(Number(sfxInput.value) / 100));
    sBody.append(this.field(sfxLabel, sfxInput));

    const muteLabel = h('span', 'tm-field__label', '');
    muteLabel.dataset.i18n = 'settings.mute';
    const muteBtn = h('button', 'tm-togglebtn');
    muteBtn.type = 'button';
    muteBtn.dataset.act = 'mute';
    muteBtn.addEventListener('click', () => this.actions.onToggleMute());
    sBody.append(this.field(muteLabel, muteBtn));

    const fsLabel = h('span', 'tm-field__label', '');
    fsLabel.dataset.i18n = 'settings.fullscreen';
    const fsBtn = h('button', 'tm-togglebtn');
    fsBtn.type = 'button';
    fsBtn.dataset.act = 'fullscreen';
    fsBtn.addEventListener('click', () => this.actions.onToggleFullscreen());
    sBody.append(this.field(fsLabel, fsBtn));

    this.settingsCloseBtn = h('button', 'tm-btn tm-btn--primary tm-sheet__close', '');
    this.settingsCloseBtn.type = 'button';
    this.settingsCloseBtn.dataset.i18n = 'settings.close';
    this.settingsCloseBtn.addEventListener('click', () => this.closeSheet());
    const settingsHead = h('div', 'tm-sheet__head');
    settingsHead.append(this.settingsTitle, this.settingsCloseBtn);
    settingsSheet.append(settingsHead, sBody);
    this.sheets.settings = settingsSheet;
    this.sheetTitles.settings = this.settingsTitle;
    this.settingsRows = {
      qualityLabel: qLabel,
      qualityBtns: qBtns,
      schemeLabel,
      schemeBtns,
      hapticsLabel: hapLabel,
      hapticsBtn: hapBtn,
      langLabel,
      langBtn,
      musicLabel,
      musicInput,
      sfxLabel,
      sfxInput,
      muteLabel,
      muteBtn,
      fullscreenLabel: fsLabel,
      fullscreenBtn: fsBtn,
    };

    // 玩法说明
    const howtoSheet = h('section', 'tm-sheet tm-sheet--howto');
    howtoSheet.id = 'sheet-howto';
    howtoSheet.setAttribute('role', 'dialog');
    howtoSheet.setAttribute('aria-modal', 'true');
    this.howtoTitle = h('h2', 'tm-sheet__title', '');
    this.howtoTitle.dataset.i18n = 'howto.title';
    const howtoBody = h('div', 'tm-sheet__body tm-howto');
    for (let i = 1; i <= 6; i += 1) {
      const line = h('p', 'tm-howto__line', '');
      line.dataset.i18n = `howto.p${i}`;
      this.howtoLines.push(line);
      howtoBody.append(line);
    }
    this.howtoCloseBtn = h('button', 'tm-btn tm-btn--primary tm-sheet__close', '');
    this.howtoCloseBtn.type = 'button';
    this.howtoCloseBtn.dataset.i18n = 'howto.close';
    this.howtoCloseBtn.addEventListener('click', () => this.closeSheet());
    const howtoHead = h('div', 'tm-sheet__head');
    howtoHead.append(this.howtoTitle, this.howtoCloseBtn);
    howtoSheet.append(howtoHead, howtoBody);
    this.sheets.howto = howtoSheet;
    this.sheetTitles.howto = this.howtoTitle;

    // 关卡选择
    const levelsSheet = h('section', 'tm-sheet tm-sheet--levels');
    levelsSheet.id = 'sheet-levels';
    levelsSheet.setAttribute('role', 'dialog');
    levelsSheet.setAttribute('aria-modal', 'true');
    this.levelsTitle = h('h2', 'tm-sheet__title', '');
    this.levelsTitle.dataset.i18n = 'levels.title';
    this.levelsCloseBtn = h('button', 'tm-btn tm-btn--primary tm-sheet__close', '');
    this.levelsCloseBtn.type = 'button';
    this.levelsCloseBtn.dataset.i18n = 'levels.close';
    this.levelsCloseBtn.addEventListener('click', () => this.closeSheet());
    const levelsHead = h('div', 'tm-sheet__head');
    levelsHead.append(this.levelsTitle, this.levelsCloseBtn);
    this.levelsGrid = h('div', 'tm-levels');
    levelsSheet.append(levelsHead, this.levelsGrid);
    this.sheets.levels = levelsSheet;
    this.sheetTitles.levels = this.levelsTitle;

    this.uiRoot.append(this.sheets.settings, this.sheets.howto, this.sheets.levels);

    // 吐司 / 受击闪烁
    this.toastEl = h('div', 'tm-toast');
    this.toastEl.setAttribute('role', 'status');
    this.uiRoot.append(this.toastEl);
    this.flashEl = h('div', 'tm-flash');
    this.uiRoot.append(this.flashEl);

    this.uiRoot.append(this.announcer.element);
    window.addEventListener('keydown', this.onKeyDown, true);
    this.setPhase('boot');
  }

  private field(label: HTMLElement, control: HTMLElement): HTMLElement {
    const row = h('div', 'tm-field');
    row.append(label, control);
    return row;
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.sheet) return;
    if (e.key === 'Escape') {
      this.closeSheet();
      e.stopPropagation();
      return;
    }
    if (e.key === 'Tab') {
      const sheetEl = this.sheets[this.sheet];
      const focusables = getFocusableElements(sheetEl).filter((n) => !(n as HTMLButtonElement).disabled);
      if (focusables.length === 0) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey && (active === first || !sheetEl.contains(active))) {
        last.focus();
        e.preventDefault();
      } else if (!e.shiftKey && (active === last || !sheetEl.contains(active))) {
        first.focus();
        e.preventDefault();
      }
    }
  };

  private t(key: string, params?: Record<string, string | number>): string {
    const translated = translate(this.lang, key, params);
    return this.textHook ? this.textHook(key, translated, this.lang) : translated;
  }

  // -------------------------------------------------------------------------
  // 语言 / 选项 / 状态
  // -------------------------------------------------------------------------

  setLang(lang: Lang): void {
    this.lang = lang;
    this.applyStaticText();
    this.renderAudioState();
    this.renderOptions();
    this.renderLevelsSheet();
  }

  private applyStaticText(): void {
    this.uiRoot.querySelectorAll<HTMLElement>('[data-i18n]').forEach((node) => {
      const key = node.dataset.i18n;
      if (key) node.textContent = this.t(key);
    });
    this.pauseBtns.resume && setText(this.pauseBtns.resume, this.t('pause.resume'));
  }

  setOptions(options: GameOptions): void {
    this.options = options;
    this.renderOptions();
  }

  private renderOptions(): void {
    const o = this.options;
    if (!o) return;
    const r = this.settingsRows;
    for (const [q, b] of Object.entries(r.qualityBtns)) {
      b.classList.toggle('is-active', o.quality === q);
      b.setAttribute('aria-pressed', o.quality === q ? 'true' : 'false');
    }
    for (const [sc, b] of Object.entries(r.schemeBtns)) {
      b.classList.toggle('is-active', o.scheme === sc);
      b.setAttribute('aria-pressed', o.scheme === sc ? 'true' : 'false');
    }
    r.hapticsBtn.textContent = o.haptics ? this.t('settings.on') : this.t('settings.off');
    r.hapticsBtn.classList.toggle('is-on', o.haptics);
    r.langBtn.textContent = o.lang === 'zh' ? this.t('lang.zh') : this.t('lang.en');
    r.muteBtn.textContent = this.audioState.muted ? this.t('settings.on') : this.t('settings.off');
    r.muteBtn.classList.toggle('is-on', this.audioState.muted);
    r.fullscreenBtn.textContent = this.fullscreen ? this.t('settings.on') : this.t('settings.off');
    r.fullscreenBtn.classList.toggle('is-on', this.fullscreen);
  }

  setAudioState(state: AudioState): void {
    this.audioState = state;
    this.renderAudioState();
    this.renderOptions();
  }

  private renderAudioState(): void {
    const r = this.settingsRows;
    const mv = Math.round(this.audioState.musicVolume * 100);
    const sv = Math.round(this.audioState.sfxVolume * 100);
    if (Number(r.musicInput.value) !== mv) r.musicInput.value = String(mv);
    if (Number(r.sfxInput.value) !== sv) r.sfxInput.value = String(sv);
  }

  setFullscreen(on: boolean): void {
    this.fullscreen = on;
    this.renderOptions();
  }

  setPhase(phase: Phase): void {
    this.phase = phase;
    this.appEl.dataset.phase = phase;
    this.uiRoot.dataset.phase = phase;
    this.menuScreen.classList.toggle('is-open', phase === 'menu');
    this.pauseScreen.classList.toggle('is-open', phase === 'paused');
    this.clearScreen.classList.toggle('is-open', phase === 'clear');
    this.resultScreen.classList.toggle('is-open', phase === 'result');
    this.hud.classList.toggle('is-on', phase === 'playing' || phase === 'paused' || phase === 'starting');
    if (phase !== 'menu' && phase !== 'boot') {
      // 进入对局后关闭任何面板
      if (this.sheet) this.closeSheet(false);
    }
    this.renderOptions();
  }

  // -------------------------------------------------------------------------
  // HUD
  // -------------------------------------------------------------------------

  updateHud(view: HudView): void {
    const key = `${view.mode}|${view.levelIndex}|${view.levelName}|${view.dateText}|${view.score}|${view.best}|${view.starsGot}|${view.starsTotal}|${view.potentialStars}|${view.timeLeftMs === null ? 'x' : Math.ceil(view.timeLeftMs / 250)}|${view.falls}|${view.flipperRemainMs === null ? '' : view.flipperRemainMs > 0 ? 1 : 0}`;
    if (key === this.hudCache) return;
    this.hudCache = key;
    if (view.mode === 'campaign') {
      setText(this.hudLevel, this.t('hud.level', { n: view.levelIndex + 1, name: view.levelName }));
    } else if (view.mode === 'daily') {
      setText(this.hudLevel, this.t('hud.daily', { date: view.dateText }));
    } else {
      setText(this.hudLevel, this.t('hud.time', { n: view.levelIndex + 1 }));
    }
    setText(this.hudScoreVal, formatScore(view.score));
    setText(this.hudBestVal, formatScore(Math.max(view.best, view.score)));
    for (let i = 0; i < this.hudStars.length; i += 1) {
      this.hudStars[i]!.classList.toggle('is-on', i < view.starsGot && i < view.potentialStars);
    }
    // 倒计时（限时模式）
    if (view.timeLeftMs === null) {
      this.hudTimer.classList.remove('is-on');
    } else {
      this.hudTimer.classList.add('is-on');
      const pct = Math.max(0, Math.min(1, view.timeLeftMs / 60000));
      this.hudTimerFill.style.transform = `scaleX(${pct.toFixed(3)})`;
      this.hudTimer.classList.toggle('is-low', view.timeLeftMs <= 10000);
      setText(this.hudTimerText, `${Math.max(0, Math.ceil(view.timeLeftMs / 1000))}s`);
    }
    this.hudFalls.textContent = view.falls > 0 ? `${this.t('hud.falls')} ${view.falls}` : '';
    if (view.flipperRemainMs !== null) {
      this.hudFlipper.classList.add('is-on');
      const open = view.flipperRemainMs > 0;
      this.hudFlipper.textContent = open ? this.t('hud.flipperOpen') : this.t('hud.flipperHole');
      this.hudFlipper.classList.toggle('is-open', open);
      this.hudFlipper.classList.toggle('is-hole', !open);
    } else {
      this.hudFlipper.classList.remove('is-on');
    }
  }

  resetHudCache(): void {
    this.hudCache = '';
  }

  // -------------------------------------------------------------------------
  // 主菜单
  // -------------------------------------------------------------------------

  setMenu(view: MenuView): void {
    const levelName = view.campaignLevelName;
    const isFresh = view.campaignLevel === 0 && view.campaignStars === 0;
    setText(this.playBtnLabel, isFresh ? this.t('menu.playNew') : this.t('menu.play'));
    setText(this.playBtnSub, this.t('menu.playSub', { n: view.campaignLevel + 1, total: view.totalLevels, name: levelName }));
    setText(this.dailySub, view.dailyScore > 0 ? this.t('menu.dailySub', { date: view.dailyDate, score: formatScore(view.dailyScore) }) : this.t('menu.dailySubNone', { date: view.dailyDate }));
    setText(this.timeSub, this.t('menu.timeSub', { score: formatScore(view.timeBest), n: view.timeLevels }));
    setText(this.menuStars, this.t('menu.stars', { n: view.campaignStars, total: view.totalStars }));
  }

  // -------------------------------------------------------------------------
  // 倒计时
  // -------------------------------------------------------------------------

  showCountdown(info: { kind: 'ready' | 'num' | 'go'; text: string } | null): void {
    if (this.goTimer !== null) {
      clearTimeout(this.goTimer);
      this.goTimer = null;
    }
    if (!info) {
      this.countdownEl.classList.remove('is-on');
      return;
    }
    this.countdownEl.dataset.kind = info.kind;
    setText(this.countdownText, info.text);
    this.countdownEl.classList.add('is-on');
    // 重新触发弹入动画
    this.countdownText.classList.remove('tm-pop');
    void this.countdownText.offsetWidth;
    this.countdownText.classList.add('tm-pop');
  }

  // -------------------------------------------------------------------------
  // 暂停 / 过关 / 结果
  // -------------------------------------------------------------------------

  setPauseStats(view: PauseView): void {
    this.pauseStats.textContent = `${view.levelName} · ${this.t('hud.score')} ${formatScore(view.score)} · ★ ${view.starsGot}/${view.starsTotal}${view.falls > 0 ? ` · ${this.t('hud.falls')} ${view.falls}` : ''}`;
  }

  showClear(view: ClearView): void {
    setText(this.clearTitle, view.isFinal ? this.t('clear.allTitle') : this.t('clear.title'));
    for (let i = 0; i < 3; i += 1) {
      this.clearStars[i]!.classList.toggle('is-on', i < view.stars);
      this.clearStars[i]!.style.animationDelay = `${i * 0.13 + 0.1}s`;
    }
    const final = view.levelIndex + 1 >= view.totalLevels;
    this.clearStats.innerHTML = '';
    const rows: Array<[string, string]> = [
      [this.t('clear.starsEarned'), '★'.repeat(view.stars) + '☆'.repeat(3 - view.stars)],
      [this.t('clear.time', { t: formatTime(view.elapsedMs) }), this.t('clear.par', { t: formatTime(view.parMs) })],
      [this.t('clear.timeBonus'), `+${formatScore(view.timeBonus)}`],
      [this.t('hud.score'), `+${formatScore(view.scoreDelta)}`],
    ];
    for (const [k, v] of rows) {
      const row = h('div', 'tm-kv');
      row.append(h('span', 'tm-kv__k', k), h('strong', 'tm-kv__v', v));
      this.clearStats.append(row);
    }
    if (final && view.isFinal) {
      setText(this.clearHint, this.t('clear.finalLevel'));
      this.clearNextBtn.dataset.i18n = 'clear.finalLevel';
      setText(this.clearNextBtn, this.t('clear.finalLevel'));
      this.clearNextBtn.style.display = '';
    } else {
      setText(this.clearHint, view.isNewBest ? this.t('toast.newRecord') : '');
      this.clearNextBtn.style.display = '';
      delete this.clearNextBtn.dataset.i18n;
      setText(this.clearNextBtn, this.t('clear.next'));
      this.clearRetryBtn.style.display = '';
    }
    this.clearScreen.classList.add('is-open');
  }

  showResult(view: ResultView): void {
    const titleKey = view.reason === 'timeup' ? 'result.timeup' : view.reason === 'allClear' ? 'result.allClear' : 'result.title';
    setText(this.resultTitle, this.t(titleKey));
    this.resultBadge.textContent = view.isNewRecord ? this.t('result.newRecord') : '';
    this.resultBadge.classList.toggle('is-on', view.isNewRecord);
    setText(this.resultScore, formatScore(view.score));
    this.resultGrid.innerHTML = '';
    const items: Array<[string, string]> = [
      [this.t('result.best'), formatScore(view.best)],
      [this.t('result.cleared'), String(view.levelsCleared)],
      [this.t('result.stars'), String(view.stars)],
      [this.t('result.falls'), String(view.falls)],
    ];
    for (const [k, v] of items) {
      const cell = h('div', 'tm-stat');
      cell.append(h('span', 'tm-stat__k', k), h('strong', 'tm-stat__v', v));
      this.resultGrid.append(cell);
    }
    if (view.mode === 'daily') {
      setText(this.resultAgainBtn, this.t('result.menu'));
      this.resultAgainBtn.style.display = 'none';
    } else {
      this.resultAgainBtn.style.display = '';
      setText(this.resultAgainBtn, this.t('result.again'));
    }
    this.resultScreen.classList.add('is-open');
  }

  // -------------------------------------------------------------------------
  // 面板
  // -------------------------------------------------------------------------

  setLevels(cells: LevelCell[]): void {
    this.levelsView = cells;
    this.renderLevelsSheet();
  }

  private renderLevelsSheet(): void {
    this.levelsGrid.innerHTML = '';
    for (const cell of this.levelsView) {
      const btn = h('button', 'tm-levelcard');
      btn.type = 'button';
      btn.dataset.level = String(cell.index);
      btn.classList.toggle('is-locked', !cell.unlocked);
      btn.classList.toggle('is-done', cell.stars > 0);
      btn.disabled = !cell.unlocked;
      const num = h('span', 'tm-levelcard__num', String(cell.index + 1));
      const name = h('span', 'tm-levelcard__name', cell.name);
      const stars = h('span', 'tm-levelcard__stars', '★'.repeat(cell.stars) + '☆'.repeat(3 - cell.stars));
      const sub = h('span', 'tm-levelcard__sub', !cell.unlocked ? this.t('levels.locked') : cell.stars > 0 ? this.t('levels.best', { score: formatScore(cell.bestScore) }) : this.t('levels.none'));
      btn.append(num, name, stars, sub);
      btn.addEventListener('click', () => {
        if (!cell.unlocked) return;
        this.closeSheet();
        this.actions.onSelectLevel(cell.index);
      });
      this.levelsGrid.append(btn);
    }
  }

  openSheet(kind: SheetKind): void {
    if (this.sheet && this.sheet !== kind) this.closeSheet(false);
    this.sheet = kind;
    this.lastFocus = (document.activeElement as HTMLElement | null) ?? null;
    this.backdrop.classList.add('is-open');
    for (const k of Object.keys(this.sheets) as SheetKind[]) {
      this.sheets[k].classList.toggle('is-open', k === kind);
    }
    this.uiRoot.dataset.sheet = kind;
    this.renderOptions();
    if (kind === 'levels') this.renderLevelsSheet();
    const sheetEl = this.sheets[kind];
    const focusables = getFocusableElements(sheetEl);
    const target = focusables[0] ?? sheetEl;
    setTimeout(() => {
      try {
        target.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    }, 30);
  }

  closeSheet(withFocus = true): void {
    if (!this.sheet) return;
    this.sheet = null;
    this.sheetClosedAt = performance.now();
    this.backdrop.classList.remove('is-open');
    for (const k of Object.keys(this.sheets) as SheetKind[]) this.sheets[k].classList.remove('is-open');
    delete this.uiRoot.dataset.sheet;
    if (withFocus && this.lastFocus) {
      try {
        this.lastFocus.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    }
    this.lastFocus = null;
  }

  isSheetOpen(): boolean {
    return this.sheet !== null;
  }

  sheetClosedRecently(): boolean {
    return performance.now() - this.sheetClosedAt < 260;
  }

  // -------------------------------------------------------------------------
  // 吐司 / 播报 / 受击
  // -------------------------------------------------------------------------

  toast(text: string, tone: 'info' | 'gold' | 'warn' = 'info'): void {
    if (!text) return;
    this.toastEl.textContent = text;
    this.toastEl.dataset.tone = tone;
    this.toastEl.classList.add('is-on');
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastTimer = null;
      this.toastEl.classList.remove('is-on');
    }, 1500);
  }

  announce(text: string): void {
    this.lastAnnouncement = text;
    try {
      this.announcer.announce(text);
    } catch {
      /* ignore */
    }
  }

  flashHit(): void {
    this.flashEl.classList.remove('tm-flash--go');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('tm-flash--go');
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('keydown', this.onKeyDown, true);
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    if (this.goTimer !== null) clearTimeout(this.goTimer);
    this.announcer.dispose();
  }
}