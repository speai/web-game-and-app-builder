// td3d UI 层：纯 DOM（无框架）。主菜单 / 关卡选择 / 顶栏 HUD / 5 塔商店 / 塔详情面板 / 暂停 / 设置 / 玩法 / 名单 / 结算 / toast / aria-live。
// 所有交互元素带 data-act，点击统一回调 onAct(act, val?, id?)。

import {
  LEVELS,
  LEVEL_IDS,
  TOWER_DEFS,
  TOWER_TYPES,
  upgradeCost,
  towerStats,
  type LevelDef,
  type ThemeId,
  type TowerType,
} from '@games3d/kernel-td3d';
import { starsText, translate } from './i18n.js';
import {
  THEME_IDS,
  isLevelUnlocked,
  type GameOptions,
  type Lang,
  type ProgressRecord,
  type QualitySetting,
} from './options.js';

export type UIActionHandler = (act: string, val?: string, id?: string) => void;

export interface MenuVM {
  lang: Lang;
  version: string;
  theme: ThemeId;
  dateKey: string;
  dailyTheme: ThemeId;
  progress: ProgressRecord;
  brandName: string | null;
  brandSub: string | null;
}

export interface HudVM {
  lang: Lang;
  mode: 'campaign' | 'endless' | 'daily';
  levelName: string;
  theme: ThemeId;
  lives: number;
  maxLives: number;
  gold: number;
  wave: number;
  totalWaves: number | null;
  wavePhase: 'prep' | 'spawning' | 'clearing';
  prepSec: number;
  speed: number;
  paused: boolean;
  boss: boolean;
}

export interface ShopVM {
  lang: Lang;
  selected: TowerType | null;
  gold: number;
}

export interface TowerPanelVM {
  lang: Lang;
  id: number;
  type: TowerType;
  level: number;
  range: number;
  damage: number;
  fireMs: number;
  special: string;
  upgradeCost: number | null;
  canUpgrade: boolean;
  refund: number;
}

export interface ResultVM {
  lang: Lang;
  mode: 'campaign' | 'endless' | 'daily';
  won: boolean;
  stars: number;
  score: number;
  kills: number;
  wavesCleared: number;
  goldEarned: number;
  lives: number;
  maxLives: number;
  newBest: boolean;
  hasNext: boolean;
  title: string;
}

export interface LevelSelectVM {
  lang: Lang;
  progress: ProgressRecord;
  /** 仅显示指定主题（战役进入时）或全部 */
  theme?: ThemeId;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function towerName(lang: Lang, type: TowerType): string {
  return translate(lang, `tower.${type}`);
}

export function specialText(lang: Lang, type: TowerType, level: number): string {
  const s = towerStats(type, level);
  switch (type) {
    case 'cannon':
      return translate(lang, 'panel.special.cannon', { v: s.splash.toFixed(1) });
    case 'frost':
      return translate(lang, 'panel.special.frost', { v: Math.round((1 - s.slowFactor) * 100), ms: (s.slowMs / 1000).toFixed(1) });
    case 'tesla':
      return translate(lang, 'panel.special.tesla', { v: s.chain });
    case 'flame':
      return translate(lang, 'panel.special.flame', { v: s.burnDps.toFixed(1) });
    default:
      return translate(lang, 'panel.special.arrow');
  }
}

export function themeName(lang: Lang, theme: ThemeId): string {
  return translate(lang, `theme.${theme}`);
}

export class AppUI {
  private readonly root: HTMLElement;
  private readonly onAct: UIActionHandler;
  private readonly menuEl: HTMLElement;
  private readonly hudEl: HTMLElement;
  private readonly shopEl: HTMLElement;
  private readonly modalEl: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly srEl: HTMLElement;
  private readonly topbarEl: HTMLElement;
  private readonly wavebarEl: HTMLElement;
  private readonly tpanelEl: HTMLElement;

  private brandName: string | null = null;
  private brandSub: string | null = null;
  private lang: Lang = 'zh';
  private lastHudKey = '';
  private lastShopKey = '';
  private lastPanelKey = '';
  private toastTimer = 0;
  private menuTheme: ThemeId = 'grass';

  constructor(root: HTMLElement, onAct: UIActionHandler) {
    this.root = root;
    this.onAct = onAct;
    root.innerHTML = `
      <div class="td-ui" data-screen="boot">
        <div class="td-menu" id="td-menu" hidden></div>
        <div class="td-hud" id="td-hud" hidden>
          <div class="td-topbar" id="td-topbar"></div>
          <div class="td-wavebar" id="td-wavebar"></div>
          <div class="td-tpanel" id="td-tpanel" hidden></div>
        </div>
        <div class="td-shop" id="td-shop" hidden></div>
        <div class="td-modal" id="td-modal" hidden></div>
        <div class="td-toast" id="td-toast" role="status" hidden></div>
        <div class="td-sr" id="td-sr" aria-live="polite"></div>
      </div>`;
    this.menuEl = root.querySelector('#td-menu') as HTMLElement;
    this.hudEl = root.querySelector('#td-hud') as HTMLElement;
    this.shopEl = root.querySelector('#td-shop') as HTMLElement;
    this.modalEl = root.querySelector('#td-modal') as HTMLElement;
    this.toastEl = root.querySelector('#td-toast') as HTMLElement;
    this.srEl = root.querySelector('#td-sr') as HTMLElement;
    this.topbarEl = root.querySelector('#td-topbar') as HTMLElement;
    this.wavebarEl = root.querySelector('#td-wavebar') as HTMLElement;
    this.tpanelEl = root.querySelector('#td-tpanel') as HTMLElement;

    root.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const el = target.closest('[data-act]') as HTMLElement | null;
      if (!el) return;
      const act = el.dataset.act;
      if (!act) return;
      e.preventDefault();
      e.stopPropagation();
      this.onAct(act, el.dataset.val, el.dataset.id);
    });
  }

  setBrand(name: string | null, sub: string | null): void {
    this.brandName = name;
    this.brandSub = sub;
  }

  private t(key: string, params?: Record<string, string | number>): string {
    return translate(this.lang, key, params);
  }

  setScreen(screen: 'boot' | 'menu' | 'play' | 'result'): void {
    const ui = this.root.querySelector('.td-ui') as HTMLElement;
    ui.dataset.screen = screen;
    this.menuEl.hidden = screen !== 'menu';
    this.hudEl.hidden = screen === 'menu' || screen === 'boot';
    this.shopEl.hidden = screen === 'menu' || screen === 'boot';
    if (screen === 'menu') {
      this.tpanelEl.hidden = true;
      this.closeModal();
    }
  }

  // -------------------------------------------------------------------------
  // 主菜单
  // -------------------------------------------------------------------------

  renderMenu(vm: MenuVM): void {
    this.lang = vm.lang;
    this.menuTheme = vm.theme;
    const t = (k: string, p?: Record<string, string | number>): string => translate(vm.lang, k, p);
    const title = vm.brandName ?? t('brand.title');
    const sub = vm.brandSub ?? t('brand.sub');
    const cleared = LEVEL_IDS.filter((id) => (vm.progress.levels[id]?.stars ?? 0) > 0).length;
    const dailyCur = vm.progress.daily.dateKey === vm.dateKey ? vm.progress.daily : null;
    const themeChips = THEME_IDS.map(
      (th) => `<button type="button" class="td-chip${th === vm.theme ? ' is-on' : ''}" data-act="menu-theme" data-val="${th}" aria-pressed="${th === vm.theme}">
        <span class="td-chip-dot td-dot-${th}"></span>${esc(t(`theme.${th}`))}</button>`,
    ).join('');
    const endlessBest = THEME_IDS.map((th) => (vm.progress.endless[th]?.waves ?? 0) > 0)
      .map((on, i) => (on ? vm.progress.endless[THEME_IDS[i]!]!.waves : 0));
    const bestEndless = Math.max(0, ...endlessBest);
    const bestScore = Math.max(0, ...endlessBest.map((w, i) => (w > 0 ? vm.progress.endless[THEME_IDS[i]!]!.score : 0)));
    this.menuEl.innerHTML = `
      <div class="td-menu-inner td-menu-theme-${vm.theme}">
        <header class="td-brand">
          <div class="td-brand-kicker">${esc(t('brand.tag'))}</div>
          <h1 class="td-brand-title">${esc(title)}</h1>
          <div class="td-brand-sub">${esc(sub)}</div>
          <div class="td-brand-progress">${esc(t('menu.campaignTag'))} ${cleared}/12${bestEndless > 0 ? ` · ${esc(t('menu.best', { waves: bestEndless, score: bestScore }))}` : ''}</div>
        </header>
        <div class="td-menu-themes" role="group" aria-label="${esc(t('menu.themePreview'))}">${themeChips}</div>
        <div class="td-menu-cards">
          <button type="button" class="td-mode-card td-mode-campaign" data-act="menu-campaign">
            <span class="td-mode-glyph">✦</span>
            <span class="td-mode-body"><span class="td-mode-title">${esc(t('menu.campaign'))}</span><span class="td-mode-desc">${esc(t('menu.campaignDesc'))}</span></span>
            <span class="td-mode-tag">${cleared}/12</span>
          </button>
          <button type="button" class="td-mode-card td-mode-endless" data-act="menu-endless">
            <span class="td-mode-glyph">∞</span>
            <span class="td-mode-body"><span class="td-mode-title">${esc(t('menu.endless'))}</span><span class="td-mode-desc">${esc(t('menu.endlessDesc'))}</span></span>
            <span class="td-mode-tag">${bestEndless > 0 ? `W${bestEndless}` : '∞'}</span>
          </button>
          <button type="button" class="td-mode-card td-mode-daily" data-act="menu-daily">
            <span class="td-mode-glyph">☀</span>
            <span class="td-mode-body"><span class="td-mode-title">${esc(t('menu.daily'))}</span><span class="td-mode-desc">${esc(t('menu.dailyDesc'))}</span></span>
            <span class="td-mode-tag">${dailyCur ? starsText(dailyCur.stars) : esc(vm.dateKey.slice(5))}</span>
          </button>
        </div>
        <div class="td-menu-utils">
          <button type="button" class="td-util-btn" data-act="menu-settings">⚙ ${esc(t('menu.settings'))}</button>
          <button type="button" class="td-util-btn" data-act="menu-howto">? ${esc(t('menu.howto'))}</button>
          <button type="button" class="td-util-btn" data-act="menu-credits">★ ${esc(t('menu.credits'))}</button>
          <button type="button" class="td-util-btn" data-act="menu-fullscreen">▣ ${esc(t('menu.fullscreen'))}</button>
        </div>
        <div class="td-menu-foot">v${esc(vm.version)}</div>
      </div>`;
  }

  /** 仅切换菜单主题高亮（不整体重绘，防止打断按钮按压态） */
  setMenuTheme(theme: ThemeId): void {
    this.menuTheme = theme;
    const inner = this.menuEl.querySelector('.td-menu-inner');
    if (inner) {
      for (const th of THEME_IDS) inner.classList.remove(`td-menu-theme-${th}`);
      inner.classList.add(`td-menu-theme-${theme}`);
    }
    this.menuEl.querySelectorAll<HTMLElement>('.td-chip').forEach((el) => {
      const on = el.dataset.val === theme;
      el.classList.toggle('is-on', on);
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  // -------------------------------------------------------------------------
  // HUD / 商店
  // -------------------------------------------------------------------------

  updateHud(h: HudVM): void {
    this.lang = h.lang;
    const waveLabel = h.totalWaves != null ? translate(h.lang, 'hud.waveFmt', { i: Math.min(h.wave, h.totalWaves), n: h.totalWaves }) : `${h.wave} · ∞`;
    const speedLabel = `${h.speed}×`;
    const key = [h.lang, h.mode, h.levelName, h.lives, h.maxLives, h.gold, waveLabel, h.wavePhase, h.prepSec, h.speed, h.paused, h.boss].join('|');
    if (key === this.lastHudKey) return;
    this.lastHudKey = key;

    const top = `
      <div class="td-stat td-stat-life" aria-label="${esc(translate(h.lang, 'hud.lives'))}"><span class="td-ico td-ico-life">♥</span><b data-k="lives">${h.lives}</b></div>
      <div class="td-stat td-stat-gold" aria-label="${esc(translate(h.lang, 'hud.gold'))}"><span class="td-ico td-ico-gold">币</span><b data-k="gold">${h.gold}</b></div>
      <div class="td-stat td-stat-wave" aria-label="${esc(translate(h.lang, 'hud.wave'))}"><span class="td-wave-cap">${esc(translate(h.lang, 'hud.wave'))}</span><b data-k="wave">${esc(waveLabel)}</b></div>
      <button type="button" class="td-hbtn td-speed" data-act="hud-speed" aria-label="${esc(translate(h.lang, 'hud.speed'))} ${speedLabel}"><span data-k="speed">${speedLabel}</span></button>
      <button type="button" class="td-hbtn td-pause" data-act="hud-pause" aria-label="${esc(h.paused ? translate(h.lang, 'hud.resume') : translate(h.lang, 'hud.pause'))}">${h.paused ? '▶' : '❚❚'}</button>`;
    this.topbarEl.innerHTML = top;
    this.topbarEl.dataset.theme = h.theme;

    let waveInner = '';
    if (h.wavePhase === 'prep') {
      waveInner = `<span class="td-wave-text">${esc(translate(h.lang, 'hud.prep', { s: Math.max(0, h.prepSec) }))}</span>
        <button type="button" class="td-wave-send" data-act="hud-start-wave">${esc(translate(h.lang, 'hud.startWave'))} ▶</button>`;
    } else {
      const status = h.wavePhase === 'spawning' ? translate(h.lang, 'hud.spawning') : translate(h.lang, 'hud.clearing');
      waveInner = `<span class="td-wave-live">${h.boss ? `<b class="td-boss-tag">${esc(translate(h.lang, 'hud.boss'))}</b>` : ''}<span class="td-wave-text">${esc(status)}</span></span>`;
    }
    this.wavebarEl.innerHTML = waveInner;
    this.wavebarEl.dataset.boss = h.boss ? '1' : '0';
    this.root.querySelector('.td-ui')?.setAttribute('data-mode', h.mode);
  }

  renderShop(vm: ShopVM): void {
    const affordMask = TOWER_TYPES.map((tp) => (vm.gold >= TOWER_DEFS[tp].cost ? '1' : '0')).join('');
    const key = `${vm.lang}|${vm.selected ?? '-'}|${affordMask}`;
    if (key !== this.lastShopKey) {
      this.lastShopKey = key;
      const btns = TOWER_TYPES.map((tp) => {
        const def = TOWER_DEFS[tp];
        const poor = vm.gold < def.cost;
        const on = vm.selected === tp;
        return `<button type="button" class="td-shop-btn td-shop-${tp}${on ? ' is-on' : ''}${poor ? ' is-poor' : ''}" data-act="tower-select" data-val="${tp}" aria-pressed="${on}" aria-label="${esc(towerName(vm.lang, tp))} ${def.cost}">
          <span class="td-shop-glyph">${def.glyph}</span>
          <span class="td-shop-name">${esc(towerName(vm.lang, tp))}</span>
          <span class="td-shop-cost">${def.cost}</span>
        </button>`;
      }).join('');
      this.shopEl.innerHTML = `<div class="td-shop-inner" aria-label="${esc(translate(vm.lang, 'shop.title'))}">${btns}</div>`;
    } else {
      // 金币变化时只更新可负担样式
      this.shopEl.querySelectorAll<HTMLElement>('.td-shop-btn').forEach((el, i) => {
        const tp = TOWER_TYPES[i]!;
        el.classList.toggle('is-poor', vm.gold < TOWER_DEFS[tp].cost);
      });
    }
  }

  showTowerPanel(vm: TowerPanelVM | null): void {
    if (!vm) {
      if (this.lastPanelKey !== '') {
        this.lastPanelKey = '';
        this.tpanelEl.hidden = true;
        this.tpanelEl.innerHTML = '';
      }
      return;
    }
    const key = [vm.lang, vm.id, vm.level, vm.upgradeCost, vm.canUpgrade, vm.refund].join('|');
    if (key === this.lastPanelKey) return;
    this.lastPanelKey = key;
    const t = (k: string, p?: Record<string, string | number>): string => translate(vm.lang, k, p);
    const def = TOWER_DEFS[vm.type];
    const rate = (1000 / vm.fireMs).toFixed(1);
    const upg = vm.upgradeCost == null ? `<span class="td-tp-max">${esc(t('panel.max'))}</span>` : `<button type="button" class="td-tp-btn td-tp-up${vm.canUpgrade ? '' : ' is-poor'}" data-act="tower-upgrade" data-id="${vm.id}"><span>${esc(t('panel.upgrade', { cost: vm.upgradeCost }))}</span></button>`;
    this.tpanelEl.innerHTML = `
      <div class="td-tp-head">
        <span class="td-tp-glyph td-shop-${vm.type}">${def.glyph}</span>
        <span class="td-tp-title"><b>${esc(towerName(vm.lang, vm.type))}</b><small>${esc(t('panel.level', { lv: vm.level }))} · ${starsText(vm.level)}</small></span>
        <button type="button" class="td-tp-close" data-act="tower-deselect" aria-label="${esc(t('common.close'))}">×</button>
      </div>
      <div class="td-tp-stats">
        <div><small>${esc(t('panel.dmg'))}</small><b>${Math.round(vm.damage)}</b></div>
        <div><small>${esc(t('panel.range'))}</small><b>${vm.range.toFixed(1)}</b></div>
        <div><small>${esc(t('panel.rate'))}</small><b>${rate}/s</b></div>
        <div class="td-tp-special"><small>${esc(t('panel.special'))}</small><b>${esc(vm.special)}</b></div>
      </div>
      <div class="td-tp-actions">
        ${upg}
        <button type="button" class="td-tp-btn td-tp-sell" data-act="tower-sell" data-id="${vm.id}"><span>${esc(t('panel.sell', { refund: vm.refund }))}</span></button>
      </div>`;
    this.tpanelEl.hidden = false;
  }

  // -------------------------------------------------------------------------
  // 弹层
  // -------------------------------------------------------------------------

  private openModal(html: string, kind: string): void {
    this.modalEl.innerHTML = `<div class="td-backdrop" data-act="sheet-back"></div><div class="td-sheet td-sheet-${kind}" role="dialog" aria-modal="true">${html}</div>`;
    this.modalEl.hidden = false;
    this.modalEl.dataset.open = '1';
    this.modalEl.dataset.kind = kind;
  }

  closeModal(): void {
    if (this.modalEl.hidden) return;
    this.modalEl.hidden = true;
    this.modalEl.dataset.open = '0';
    this.modalEl.dataset.kind = '';
    this.modalEl.innerHTML = '';
  }

  isModalOpen(): boolean {
    return !this.modalEl.hidden;
  }

  modalKind(): string {
    return this.modalEl.dataset.kind ?? '';
  }

  renderLevelSelect(vm: LevelSelectVM): void {
    this.lang = vm.lang;
    const t = (k: string, p?: Record<string, string | number>): string => translate(vm.lang, k, p);
    const themes = vm.theme ? [vm.theme] : THEME_IDS;
    const cols = themes
      .map((th) => {
        const cards = LEVEL_IDS.filter((id) => LEVELS.find((l) => l.id === id)?.theme === th)
          .map((id) => {
            const lvl = LEVELS.find((l) => l.id === id) as LevelDef;
            const unlocked = isLevelUnlocked(vm.progress, id);
            const best = vm.progress.levels[id];
            const stars = best?.stars ?? 0;
            return `<button type="button" class="td-lvl-card${unlocked ? '' : ' is-locked'}${stars > 0 ? ' is-clear' : ''}" data-act="level-pick" data-val="${id}" ${unlocked ? '' : 'aria-disabled="true"'}>
              <span class="td-lvl-chap">${esc(t(`chapter.${lvl.chapter}`))}</span>
              <span class="td-lvl-name">${esc(vm.lang === 'zh' ? lvl.nameZh : lvl.nameEn)}</span>
              <span class="td-lvl-stars">${unlocked ? (stars > 0 ? starsText(stars) : '☆☆☆') : '· · ·'}</span>
              <span class="td-lvl-meta">${unlocked ? (stars > 0 ? esc(t('level.best', { stars, score: best?.score ?? 0 })) : esc(t('level.waves', { n: lvl.waves.length }))) : esc(t('level.lockedHint'))}</span>
            </button>`;
          })
          .join('');
        return `<div class="td-lvl-col td-lvl-col-${th}"><div class="td-lvl-col-head"><span class="td-chip-dot td-dot-${th}"></span>${esc(t(`theme.${th}`))}</div>${cards}</div>`;
      })
      .join('');
    this.openModal(
      `<div class="td-sheet-head"><h2>${esc(t('level.title'))}</h2><small>${esc(t('level.sub'))}</small><button type="button" class="td-sheet-x" data-act="sheet-back" aria-label="${esc(t('common.close'))}">×</button></div>
       <div class="td-lvl-grid">${cols}</div>`,
      'levels',
    );
  }

  renderEndlessSelect(vm: { lang: Lang; progress: ProgressRecord }): void {
    this.lang = vm.lang;
    const t = (k: string, p?: Record<string, string | number>): string => translate(vm.lang, k, p);
    const cards = THEME_IDS.map((th) => {
      const best = vm.progress.endless[th];
      return `<button type="button" class="td-endless-card td-lvl-col-${th}" data-act="endless-pick" data-val="${th}">
        <span class="td-chip-dot td-dot-${th}"></span>
        <span class="td-endless-name">${esc(t(`theme.${th}`))}</span>
        <span class="td-endless-desc">${esc(t(`theme.${th}.desc`))}</span>
        <span class="td-endless-best">${best && best.waves > 0 ? esc(t('menu.best', { waves: best.waves, score: best.score })) : esc(t('level.noBest'))}</span>
        <span class="td-endless-go">${esc(t('level.play'))} ▶</span>
      </button>`;
    }).join('');
    this.openModal(
      `<div class="td-sheet-head"><h2>${esc(t('level.endlessTitle'))}</h2><small>${esc(t('menu.endlessDesc'))}</small><button type="button" class="td-sheet-x" data-act="sheet-back" aria-label="${esc(t('common.close'))}">×</button></div>
       <div class="td-endless-grid">${cards}</div>`,
      'endless',
    );
  }

  renderDaily(vm: { lang: Lang; progress: ProgressRecord; dateKey: string; dailyTheme: ThemeId }): void {
    this.lang = vm.lang;
    const t = (k: string, p?: Record<string, string | number>): string => translate(vm.lang, k, p);
    const best = vm.progress.daily.dateKey === vm.dateKey ? vm.progress.daily : null;
    this.openModal(
      `<div class="td-sheet-head"><h2>${esc(t('level.dailyTitle'))}</h2><small>${esc(vm.dateKey)}</small><button type="button" class="td-sheet-x" data-act="sheet-back" aria-label="${esc(t('common.close'))}">×</button></div>
       <div class="td-daily-card td-lvl-col-${vm.dailyTheme}">
         <div class="td-daily-theme"><span class="td-chip-dot td-dot-${vm.dailyTheme}"></span>${esc(t(`theme.${vm.dailyTheme}`))}</div>
         <p class="td-daily-desc">${esc(t('menu.dailyDesc'))}</p>
         <div class="td-daily-best">${best && best.plays > 0 ? esc(t('menu.dailyDone', { stars: best.stars, score: best.score })) : esc(t('level.noBest'))}</div>
         <button type="button" class="td-primary" data-act="daily-start">${esc(t('level.play'))} ▶</button>
       </div>`,
      'daily',
    );
  }

  renderPause(vm: { lang: Lang; levelName: string; mode: string }): void {
    this.lang = vm.lang;
    const t = (k: string): string => translate(vm.lang, k);
    this.openModal(
      `<div class="td-sheet-head"><h2>${esc(t('pause.title'))}</h2><small>${esc(vm.levelName)}</small></div>
       <div class="td-pause-body">
         <button type="button" class="td-primary" data-act="pause-resume">▶ ${esc(t('pause.resume'))}</button>
         <button type="button" class="td-ghost" data-act="pause-restart">↻ ${esc(t('pause.restart'))}</button>
         <button type="button" class="td-ghost" data-act="pause-settings">⚙ ${esc(t('pause.settings'))}</button>
         <button type="button" class="td-ghost" data-act="pause-menu">← ${esc(t('pause.menu'))}</button>
       </div>`,
      'pause',
    );
  }

  renderSettings(vm: { lang: Lang; options: GameOptions }): void {
    this.lang = vm.lang;
    const t = (k: string): string => translate(vm.lang, k);
    const q = (key: QualitySetting, label: string): string =>
      `<button type="button" class="td-seg${vm.options.quality === key ? ' is-on' : ''}" data-act="set-quality" data-val="${key}" aria-pressed="${vm.options.quality === key}">${esc(label)}</button>`;
    const langs = (['zh', 'en'] as Lang[])
      .map((l) => `<button type="button" class="td-seg${vm.options.lang === l ? ' is-on' : ''}" data-act="set-lang" data-val="${l}" aria-pressed="${vm.options.lang === l}">${l === 'zh' ? '中文' : 'EN'}</button>`)
      .join('');
    const hap = `<button type="button" class="td-seg${vm.options.haptics ? ' is-on' : ''}" data-act="set-haptics" data-val="${vm.options.haptics ? '0' : '1'}" aria-pressed="${vm.options.haptics}">${esc(vm.options.haptics ? t('common.on') : t('common.off'))}</button>`;
    this.openModal(
      `<div class="td-sheet-head"><h2>${esc(t('settings.title'))}</h2><button type="button" class="td-sheet-x" data-act="sheet-back" aria-label="${esc(t('common.close'))}">×</button></div>
       <div class="td-set-row"><span>${esc(t('settings.lang'))}</span><div class="td-seg-group">${langs}</div></div>
       <div class="td-set-row"><span>${esc(t('settings.quality'))}</span><div class="td-seg-group">
         ${q('auto', t('settings.quality.auto'))}${q('ultra', t('settings.quality.ultra'))}${q('high', t('settings.quality.high'))}${q('smooth', t('settings.quality.smooth'))}
       </div></div>
       <div class="td-set-row"><span>${esc(t('settings.haptics'))}</span><div class="td-seg-group">${hap}</div></div>
       <div class="td-sheet-foot"><button type="button" class="td-ghost" data-act="sheet-back">${esc(t('common.close'))}</button></div>`,
      'settings',
    );
  }

  renderHowto(lang: Lang): void {
    this.lang = lang;
    const t = (k: string): string => translate(lang, k);
    const lines = [1, 2, 3, 4, 5].map((i) => `<p>${esc(t(`howto.${i}`))}</p>`).join('');
    this.openModal(
      `<div class="td-sheet-head"><h2>${esc(t('howto.title'))}</h2><button type="button" class="td-sheet-x" data-act="sheet-back" aria-label="${esc(t('common.close'))}">×</button></div>
       <div class="td-howto">${lines}</div>
       <div class="td-sheet-foot"><button type="button" class="td-primary" data-act="sheet-back">${esc(t('common.close'))}</button></div>`,
      'howto',
    );
  }

  renderCredits(lang: Lang): void {
    this.lang = lang;
    const t = (k: string): string => translate(lang, k);
    const body = t('credits.body')
      .split('\n')
      .map((line) => (line.trim() ? `<p>${esc(line)}</p>` : '<div class="td-credits-gap"></div>'))
      .join('');
    this.openModal(
      `<div class="td-sheet-head"><h2>${esc(t('credits.title'))}</h2><button type="button" class="td-sheet-x" data-act="sheet-back" aria-label="${esc(t('common.close'))}">×</button></div>
       <div class="td-credits">${body}</div>
       <div class="td-sheet-foot"><button type="button" class="td-primary" data-act="sheet-back">${esc(t('common.close'))}</button></div>`,
      'credits',
    );
  }

  renderResult(vm: ResultVM): void {
    this.lang = vm.lang;
    const t = (k: string, p?: Record<string, string | number>): string => translate(vm.lang, k, p);
    const won = vm.won;
    const stars = Array.from({ length: 3 }, (_, i) => `<span class="td-star${i < vm.stars ? ' is-on' : ''}">★</span>`).join('');
    const buttons: string[] = [];
    if (won && vm.hasNext) buttons.push(`<button type="button" class="td-primary" data-act="result-next">${esc(t('result.next'))} ▶</button>`);
    buttons.push(`<button type="button" class="${won && vm.hasNext ? 'td-ghost' : 'td-primary'}" data-act="result-retry">↻ ${esc(t('result.retry'))}</button>`);
    buttons.push(`<button type="button" class="td-ghost" data-act="result-menu">← ${esc(t('result.menu'))}</button>`);
    this.openModal(
      `<div class="td-result td-result-${won ? 'win' : 'lose'}">
         <div class="td-result-kicker">${esc(vm.title)}</div>
         <h2 class="td-result-title">${esc(t(won ? 'result.victory' : vm.mode === 'endless' ? 'result.endlessOver' : 'result.defeat'))}</h2>
         <div class="td-result-stars" aria-label="${esc(t('result.stars'))}">${stars}</div>
         ${vm.newBest ? `<div class="td-result-best">${esc(t('result.newBest'))}</div>` : ''}
         <div class="td-result-grid">
           <div><small>${esc(t('result.score'))}</small><b data-k="score">${vm.score}</b></div>
           <div><small>${esc(t('result.kills'))}</small><b>${vm.kills}</b></div>
           <div><small>${esc(t('result.waves'))}</small><b>${vm.wavesCleared}</b></div>
           <div><small>${esc(t('result.gold'))}</small><b>${vm.goldEarned}</b></div>
           <div><small>${esc(t('result.lives'))}</small><b>${vm.lives}/${vm.maxLives}</b></div>
         </div>
         <div class="td-result-actions">${buttons.join('')}</div>
       </div>`,
      'result',
    );
  }

  // -------------------------------------------------------------------------
  // Toast / 播报
  // -------------------------------------------------------------------------

  toast(msg: string, kind: 'info' | 'good' | 'warn' = 'info'): void {
    this.toastEl.textContent = msg;
    this.toastEl.className = `td-toast td-toast-${kind} is-show`;
    this.toastEl.hidden = false;
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('is-show');
      this.toastTimer = window.setTimeout(() => {
        this.toastEl.hidden = true;
      }, 260);
    }, 1900);
  }

  announce(text: string): void {
    this.srEl.textContent = '';
    window.setTimeout(() => {
      this.srEl.textContent = text;
    }, 30);
  }

  resetHudCache(): void {
    this.lastHudKey = '';
    this.lastShopKey = '';
    this.lastPanelKey = '';
  }
}