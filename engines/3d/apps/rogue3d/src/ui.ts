// rogue3d UI 层：主菜单 / 战斗 HUD / 祝福三选一 / 暂停与设置 / 结算 / 敌人血条 / 飘字 / Toast。
// 纯 DOM 模板 + 事件委托，无框架；所有可点元素带 data-act（或 data-press 走 pointerdown 即时响应）。

import type { EnemyState, RogueMode, RogueResult, RogueState, ThemeId } from '@games3d/kernel-rogue3d';
import {
  BLESSING_DEFS,
  BUILD_DEFS,
  ENEMY_DEFS,
  MODE_DEFS,
  SKILL_DEFS,
  THEME_DEFS,
  activeBuilds,
  blessingDef,
  heroStats,
  starsForScore,
} from '@games3d/kernel-rogue3d';
import type { GameOptions, Lang, RogueSave } from './options.js';
import type { EnemyAnchor, SceneFloater } from './scene.js';

export interface MenuVM {
  mode: RogueMode;
  theme: ThemeId;
  options: GameOptions;
  save: RogueSave;
  version: string;
  todayKey: string;
  dailyTheme: ThemeId;
}

export interface HudContext {
  lang: Lang;
  guide: boolean;
  auto: boolean;
}

type TFunc = (key: string, params?: Record<string, string | number>) => string;

const ICONS: Record<string, string> = {
  sword: '<path d="M14.5 3.5 20 3l-.5 5.5L9 19H5v-4L14.5 3.5Z"/><path d="m13 7 4 4M3 21l3-3"/>',
  fang: '<path d="M12 3c3 4 6 6.5 6 10a6 6 0 0 1-12 0c0-3.5 3-6 6-10Z"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.4 3 7.6 7.5 9.5 4.5-1.9 7.5-5.1 7.5-9.5V6L12 3Z"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  whirl: '<path d="M12 3a9 9 0 1 1-8.5 6"/><path d="M3.5 3v6h6"/><path d="M12 12 18 7"/>',
  snow: '<path d="M12 2v20M3.5 7l17 10M20.5 7l-17 10"/><path d="m9 4 3 2 3-2M9 20l3-2 3 2"/>',
  boot: '<path d="M7 4v8l-2 3.5V20h14v-3.5L13 13V4"/><path d="M7 9h6"/>',
  aegis: '<path d="M12 3 4.5 6v5.5c0 4.4 3 7.6 7.5 9.5 4.5-1.9 7.5-5.1 7.5-9.5V6L12 3Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v10M9.5 9.5h4a2 2 0 0 1 0 4h-3a2 2 0 0 0 0 4h4"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5Z"/>',
  heart: '<path d="M12 20.5S3.5 15.5 3.5 9.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2.5c0 6-8.5 11-8.5 11Z"/>',
  spear: '<path d="M4 20 17 7M14 4l6 0 0 6M6.5 15.5l2 2M8 14l2 2"/>',
  up: '<path d="m6 14 6-6 6 6"/>',
  down: '<path d="m6 10 6 6 6-6"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m10 6 6 6-6 6"/>',
  wait: '<path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  portal: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17 4.2 4.2 0 0 1 0-8.5 2 2 0 0 0 0-4"/>',
  auto: '<path d="m7 4 12 8-12 8V4Z"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8L12 3Z"/>',
  skull: '<path d="M12 3a7.5 7.5 0 0 0-7.5 7.5c0 2.6 1.2 4.5 3 5.6V20h9v-3.9c1.8-1.1 3-3 3-5.6A7.5 7.5 0 0 0 12 3Z"/><circle cx="9" cy="11" r="1.4"/><circle cx="15" cy="11" r="1.4"/><path d="M10 20v-2.5M14 20v-2.5"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.2"/><path d="M20 4v7h-7"/>',
  home: '<path d="M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4v-9.5Z"/>',
  flame: '<path d="M12 3c2.5 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3.2 2-4.5.4 1.2 1 1.8 1.8 2.2C10.8 7 11 5 12 3Z"/>',
};

function icon(name: string, cls = 'rg-ico'): string {
  const body = ICONS[name] ?? ICONS.star;
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));
}

function langOf(lang: Lang): 'zh' | 'en' {
  return lang === 'en' ? 'en' : 'zh';
}

function defName(d: { name: string; nameEn: string }, lang: Lang): string {
  return langOf(lang) === 'en' ? d.nameEn : d.name;
}

function defDesc(d: { desc: string; descEn: string }, lang: Lang): string {
  return langOf(lang) === 'en' ? d.descEn : d.desc;
}

const THEME_ICON: Record<ThemeId, string> = { dungeon: 'flame', ice: 'snow', library: 'book' };
const SKILL_ICON: Record<string, string> = { nova: 'snow', whirl: 'whirl', guard: 'aegis' };

export class RogueUI {
  private readonly root: HTMLElement;
  private readonly t: TFunc;
  private readonly getLang: () => Lang;
  onAction: ((act: string, el: HTMLElement) => void) | null = null;

  private screen: 'boot' | 'menu' | 'play' | 'result' = 'boot';
  private modal: string | null = null;
  private enemyBars = new Map<number, HTMLElement>();
  private toastTimer = 0;
  private floatTimers = new Set<number>();
  private settingsReturn: string | null = null;
  private rootReady = false;
  private elMenu!: HTMLElement;
  private elHud!: HTMLElement;
  private elResult!: HTMLElement;
  private elModal!: HTMLElement;
  private elBars!: HTMLElement;
  private elFloats!: HTMLElement;
  private elToast!: HTMLElement;
  private elLive!: HTMLElement;
  private lastHudCtx: HudContext | null = null;

  constructor(root: HTMLElement, t: TFunc, getLang: () => Lang) {
    this.root = root;
    this.t = t;
    this.getLang = getLang;
    this.mount();
  }

  private mount(): void {
    if (this.rootReady) return;
    this.rootReady = true;
    this.root.innerHTML = `
      <div class="rg-menu-wrap" aria-hidden="false"></div>
      <div class="rg-hud" aria-hidden="true"></div>
      <div class="rg-result" role="dialog" aria-modal="true" aria-hidden="true"></div>
      <div class="rg-ebars" aria-hidden="true"></div>
      <div class="rg-floaters" aria-hidden="true"></div>
      <div class="rg-modal" aria-hidden="true"></div>
      <div class="rg-toast" role="status" aria-live="polite"></div>
      <div class="rg-live sr-only" aria-live="polite"></div>`;
    this.elMenu = this.root.querySelector('.rg-menu-wrap') as HTMLElement;
    this.elHud = this.root.querySelector('.rg-hud') as HTMLElement;
    this.elResult = this.root.querySelector('.rg-result') as HTMLElement;
    this.elModal = this.root.querySelector('.rg-modal') as HTMLElement;
    this.elBars = this.root.querySelector('.rg-ebars') as HTMLElement;
    this.elFloats = this.root.querySelector('.rg-floaters') as HTMLElement;
    this.elToast = this.root.querySelector('.rg-toast') as HTMLElement;
    this.elLive = this.root.querySelector('.rg-live') as HTMLElement;
    this.root.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      const el = target?.closest('[data-act]') as HTMLElement | null;
      if (!el) return;
      if (el.hasAttribute('disabled') || el.dataset.disabled === '1') return;
      const act = el.dataset.act;
      if (act) this.onAction?.(act, el);
    });
    this.root.addEventListener('pointerdown', (e) => {
      const target = e.target as HTMLElement | null;
      const el = target?.closest('[data-press]') as HTMLElement | null;
      if (!el) return;
      if (el.hasAttribute('disabled') || el.dataset.disabled === '1') return;
      e.preventDefault();
      const act = el.dataset.press;
      if (act) this.onAction?.(act, el);
    });
    this.root.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement | null;
      if (target && target.dataset.act === 'set-volume') this.onAction?.('set-volume', target);
    });
  }

  setScreen(screen: 'boot' | 'menu' | 'play' | 'result'): void {
    this.screen = screen;
    this.root.dataset.screen = screen;
    this.elMenu.setAttribute('aria-hidden', screen === 'menu' ? 'false' : 'true');
    this.elHud.setAttribute('aria-hidden', screen === 'play' ? 'false' : 'true');
    this.elResult.setAttribute('aria-hidden', screen === 'result' ? 'false' : 'true');
    if (screen !== 'play') {
      this.elBars.classList.remove('is-on');
      for (const el of this.enemyBars.values()) el.style.display = 'none';
    } else {
      this.elBars.classList.add('is-on');
    }
  }

  // ------------------------------------------------------------------------- 主菜单

  renderMenu(vm: MenuVM): void {
    const lang = vm.options.lang;
    const t = this.t;
    const mode = vm.mode;
    const theme = mode === 'daily' ? vm.dailyTheme : vm.theme;
    const best = mode === 'daily' ? vm.save.dailyBest : mode === 'endless' ? vm.save.endlessBest : vm.save.adventure[theme];
    const modeCards = (['adventure', 'daily', 'endless'] as RogueMode[]).map((m) => {
      const sel = m === mode;
      const d = MODE_DEFS[m];
      const sub = t(`menu.${m}`);
      return `<button class="rg-pick ${sel ? 'is-sel' : ''}" data-act="pick-mode" data-mode="${m}" aria-pressed="${sel}">
        <span class="rg-pick-ico">${icon(m === 'adventure' ? 'sword' : m === 'daily' ? 'star' : 'portal')}</span>
        <span class="rg-pick-name">${esc(defName(d, lang))}</span>
        <span class="rg-pick-sub">${esc(sub)}</span>
        ${m === 'daily' ? `<span class="rg-pick-badge">${esc(t('menu.daily').replace('每日种子 ×1.2', '×1.2').replace('Daily seed ×1.2', '×1.2'))}</span>` : ''}
      </button>`;
    }).join('');
    const themeCards = (['dungeon', 'ice', 'library'] as ThemeId[]).map((th) => {
      const sel = theme === th;
      const locked = mode === 'daily' && th !== vm.dailyTheme;
      const d = THEME_DEFS[th];
      const tb = vm.save.adventure[th];
      const stars = tb.stars > 0 ? '★'.repeat(tb.stars) + '☆'.repeat(3 - tb.stars) : '';
      return `<button class="rg-pick rg-theme-pick ${sel ? 'is-sel' : ''} ${locked ? 'is-dim' : ''}" data-act="pick-theme" data-theme="${th}" aria-pressed="${sel}">
        <span class="rg-pick-ico">${icon(THEME_ICON[th])}</span>
        <span class="rg-pick-name">${esc(defName(d, lang))}</span>
        <span class="rg-pick-sub">${tb.score > 0 ? `${esc(t('menu.best', { score: tb.score, stars: tb.stars, floor: tb.floor }))}` : esc(stars || '—')}</span>
      </button>`;
    }).join('');
    const dailyInfo = mode === 'daily'
      ? `<p class="rg-daily-hint">${esc(t('menu.dailyHint', { date: vm.todayKey, theme: defName(THEME_DEFS[vm.dailyTheme], lang) }))}</p>`
      : '';
    const bestLine = best.score > 0
      ? t('menu.best', { score: best.score, stars: best.stars, floor: best.floor })
      : t('menu.noBest');
    const buildsFound = BUILD_DEFS.filter((b) => vm.save.buildsFound.includes(b.id)).length;
    this.elMenu.innerHTML = `
      <div class="rg-menu-card">
        <header class="rg-brand">
          <span class="rg-brand-mark">${icon('sword')}</span>
          <div class="rg-brand-text">
            <h1>${esc(t('brand.name'))}</h1>
            <p class="rg-brand-en">${esc(t('brand.nameEn'))}</p>
          </div>
          <span class="rg-brand-tag">${esc(t('brand.tag'))}</span>
        </header>
        <p class="rg-tagline">${esc(t('menu.title'))}</p>
        <p class="rg-subtitle">${esc(t('menu.subtitle'))}</p>

        <div class="rg-section-label"><span>${esc(t('menu.mode'))}</span></div>
        <div class="rg-pick-row rg-mode-row">${modeCards}</div>
        <div class="rg-section-label"><span>${esc(t('menu.theme'))}</span></div>
        <div class="rg-pick-row rg-theme-row">${themeCards}</div>
        ${dailyInfo}

        <div class="rg-menu-cta">
          <button class="rg-btn rg-btn-primary rg-btn-start" data-act="start">
            ${icon(mode === 'daily' ? 'star' : 'sword')}
            <span>${esc(t(mode === 'daily' ? 'menu.startDaily' : 'menu.start'))}</span>
          </button>
        </div>
        <div class="rg-menu-meta">
          <span class="rg-best-line">${icon('star')} ${esc(bestLine)}</span>
          <span class="rg-builds-line">${icon('book')} ${esc(t('menu.builds', { n: buildsFound }))}</span>
        </div>
        <p class="rg-footnote">${esc(t('menu.footnote'))}</p>
        <div class="rg-menu-foot">
          <button class="rg-ghost" data-act="settings">${icon('gear')}<span>${esc(t('menu.settings'))}</span></button>
          <button class="rg-ghost" data-act="fullscreen">${icon('expand')}<span>${esc(t('menu.fullscreen'))}</span></button>
          <span class="rg-ver">${esc(t('menu.version', { ver: vm.version }))}</span>
        </div>
      </div>`;
  }

  // ------------------------------------------------------------------------- 战斗 HUD

  renderPlayShell(state: RogueState, ctx: HudContext, bestScore: number): void {
    const t = this.t;
    const skills = (['nova', 'whirl', 'guard'] as const).map((id) => {
      const d = SKILL_DEFS[id];
      return `<button class="rg-skill" data-act="skill" data-skill="${id}" aria-label="${esc(t('a11y.skill', { name: defName(d, ctx.lang), state: t('hud.ready') }))}">
        <span class="rg-skill-ico">${icon(SKILL_ICON[id] ?? 'star')}</span>
        <span class="rg-skill-name">${esc(t(`hud.skill.${id}`))}</span>
        <span class="rg-skill-cd" data-cd="${id}"></span>
      </button>`;
    }).join('');
    this.elHud.innerHTML = `
      <div class="rg-hud-top">
        <div class="rg-top-left">
          <div class="rg-floor-row">
            <span class="rg-floor-chip" id="rg-floor-chip">${esc(t('hud.floor', { n: state.floor }))}</span>
            <span class="rg-theme-chip" id="rg-theme-chip"></span>
          </div>
          <div class="rg-hp-cluster">
            <div class="rg-hpbar"><i id="rg-hp-fill"></i><span id="rg-hp-text"></span></div>
            <span class="rg-shield-chip" id="rg-shield-chip" hidden></span>
          </div>
          <div class="rg-stat-row">
            <span class="rg-stat" id="rg-stat-atk"></span>
            <span class="rg-stat" id="rg-stat-def"></span>
            <span class="rg-stat" id="rg-stat-crit"></span>
          </div>
        </div>
        <div class="rg-top-right">
          <div class="rg-score-box"><span class="rg-score-label">${esc(t('hud.score'))}</span><b id="rg-score">0</b><span id="rg-kills"></span></div>
          <div class="rg-icon-btns">
            <button class="rg-icon-btn" data-act="pause" aria-label="${esc(t('hud.pause'))}">${icon('pause')}</button>
            <button class="rg-icon-btn" data-act="fullscreen" aria-label="${esc(t('hud.fullscreen'))}">${icon('expand')}</button>
          </div>
        </div>
      </div>
      <div class="rg-buffbar" id="rg-buffs"></div>
      <div class="rg-guide-pill" id="rg-guide"></div>
      <button class="rg-portal-btn" id="rg-portal-btn" data-act="descend" hidden>
        <span class="rg-portal-ico">${icon('portal')}</span>
        <span class="rg-portal-text">${esc(t('hud.portalBtn'))}</span>
      </button>
      <div class="rg-hud-bottom">
        <div class="rg-bottom-left">
          <div class="rg-skills">${skills}</div>
          <button class="rg-auto-chip" id="rg-auto-chip" data-act="toggle-auto">
            ${icon('auto')}<span>${esc(t('hud.auto'))}</span><b id="rg-auto-state"></b>
          </button>
        </div>
        <div class="rg-dpad" role="group" aria-label="${esc(t('a11y.dpad'))}">
          <button class="rg-dbtn rg-dbtn-up" data-press="move" data-dx="0" data-dz="-1" aria-label="${esc(t('a11y.moveUp'))}">${icon('up')}</button>
          <button class="rg-dbtn rg-dbtn-left" data-press="move" data-dx="-1" data-dz="0" aria-label="${esc(t('a11y.moveLeft'))}">${icon('left')}</button>
          <button class="rg-dbtn rg-dbtn-wait" data-act="wait" aria-label="${esc(t('hud.wait'))}">${icon('wait')}<span>${esc(t('hud.wait'))}</span></button>
          <button class="rg-dbtn rg-dbtn-right" data-press="move" data-dx="1" data-dz="0" aria-label="${esc(t('a11y.moveRight'))}">${icon('right')}</button>
          <button class="rg-dbtn rg-dbtn-down" data-press="move" data-dx="0" data-dz="1" aria-label="${esc(t('a11y.moveDown'))}">${icon('down')}</button>
        </div>
      </div>`;
    void bestScore;
    this.lastHudCtx = null;
    this.updateHud(state, ctx);
  }

  updateHud(state: RogueState, ctx: HudContext): void {
    const t = this.t;
    const lang = ctx.lang;
    this.lastHudCtx = ctx;
    const q = (sel: string): HTMLElement | null => this.elHud.querySelector(sel) as HTMLElement | null;
    const stats = heroStats(state);
    const floorEl = q('#rg-floor-chip');
    if (floorEl) floorEl.textContent = state.mode === 'endless' ? t('hud.floorEndless', { n: state.floor }) : t('hud.floor', { n: state.floor });
    const themeEl = q('#rg-theme-chip');
    if (themeEl) themeEl.textContent = defName(THEME_DEFS[state.theme], lang);
    const fill = q('#rg-hp-fill');
    const ratio = stats.maxHp > 0 ? Math.max(0, Math.min(1, state.hero.hp / stats.maxHp)) : 0;
    if (fill) {
      fill.style.width = `${(ratio * 100).toFixed(1)}%`;
      fill.dataset.low = ratio <= 0.3 ? '1' : '0';
    }
    const hpText = q('#rg-hp-text');
    if (hpText) hpText.textContent = `${Math.max(0, state.hero.hp)} / ${stats.maxHp}`;
    const shieldEl = q('#rg-shield-chip');
    if (shieldEl) {
      shieldEl.hidden = !(state.hero.shield > 0);
      shieldEl.textContent = `🛡 ${state.hero.shield}`;
    }
    const set = (sel: string, text: string): void => {
      const el = q(sel);
      if (el) el.textContent = text;
    };
    set('#rg-stat-atk', t('hud.atk', { n: stats.atk }));
    set('#rg-stat-def', t('hud.def', { n: stats.def }));
    set('#rg-stat-crit', t('hud.crit', { n: Math.round(stats.crit * 100) }));
    set('#rg-score', String(state.score));
    set('#rg-kills', t('hud.kills', { n: state.kills }));
    // 技能冷却
    for (const id of ['nova', 'whirl', 'guard'] as const) {
      const btn = this.elHud.querySelector(`[data-skill="${id}"]`) as HTMLButtonElement | null;
      if (!btn) continue;
      const cd = state.cooldowns[id] ?? 0;
      const locked = cd > 0 || state.phase !== 'battle' || state.finished;
      btn.disabled = locked;
      btn.dataset.disabled = locked ? '1' : '0';
      btn.dataset.cd = String(cd);
      btn.classList.toggle('is-cooling', cd > 0);
      const cdEl = btn.querySelector(`[data-cd="${id}"]`) as HTMLElement | null;
      if (cdEl) cdEl.textContent = cd > 0 ? String(cd) : '';
      btn.setAttribute('aria-label', t('a11y.skill', { name: defName(SKILL_DEFS[id], lang), state: cd > 0 ? t('hud.cd', { n: cd }) : t('hud.ready') }));
    }
    // 祝福 / Build
    const buffs = q('#rg-buffs');
    if (buffs) {
      const builds = activeBuilds(state.blessings);
      const chips = state.blessings.map((bid) => {
        const d = blessingDef(bid);
        if (!d) return '';
        return `<span class="rg-buff" title="${esc(defName(d, lang))} · ${esc(defDesc(d, lang))}">${icon(d.icon)}<span>${esc(defName(d, lang))}</span></span>`;
      });
      const buildChips = builds.map((b) => {
        return `<span class="rg-build-chip" title="${esc(defDesc(b, lang))}">${icon('star')}<span>${esc(defName(b, lang))}</span></span>`;
      });
      buffs.innerHTML = `${buildChips.join('')}${chips.join('')}`;
      buffs.dataset.count = String(state.blessings.length + builds.length);
    }
    // 传送门按钮
    const portal = q('#rg-portal-btn');
    if (portal) {
      portal.hidden = state.phase !== 'cleared';
      const text = portal.querySelector('.rg-portal-text');
      if (text) text.textContent = state.floor >= 10 && state.mode !== 'endless' ? t('hud.portalBtn') : t('hud.portalBtn');
    }
    // 新手提示
    const guide = q('#rg-guide');
    if (guide) {
      let tip = '';
      if (state.phase === 'cleared') tip = t('hud.guide.portal');
      else if (state.phase === 'blessing') tip = t('hud.guide.blessing');
      else if (state.phase === 'battle') {
        const boss = state.enemies.some((e) => e.boss);
        if (boss && state.turn < 2) tip = t('hud.guide.boss');
        else if (state.turn <= 2) tip = t('hud.guide.move');
        else if (state.turn <= 8) tip = t('hud.guide.skill');
        else tip = '';
      }
      const on = !!ctx.guide && !!tip && state.phase === 'battle' && state.mode !== 'daily';
      guide.textContent = on ? tip : '';
      guide.hidden = !on;
    }
    const autoBtn = q('#rg-auto-chip');
    if (autoBtn) {
      autoBtn.classList.toggle('is-on', ctx.auto);
      const st = q('#rg-auto-state');
      if (st) st.textContent = ctx.auto ? 'ON' : 'OFF';
    }
  }

  setHudVisible(on: boolean): void {
    this.elHud.classList.toggle('is-live', on);
  }

  // ------------------------------------------------------------------------- 敌人血条 / 飘字

  syncEnemyBars(anchors: EnemyAnchor[], enemies: readonly EnemyState[], lang: Lang): void {
    const alive = new Set<number>();
    for (const a of anchors) alive.add(a.uid);
    for (const [uid, el] of [...this.enemyBars]) {
      if (!alive.has(uid)) {
        el.remove();
        this.enemyBars.delete(uid);
      }
    }
    for (const a of anchors) {
      let el = this.enemyBars.get(a.uid);
      if (!el) {
        el = document.createElement('div');
        el.className = `rg-ebar${a.boss ? ' is-boss' : ''}`;
        el.innerHTML = '<span class="rg-ebar-name"></span><i class="rg-ebar-track"><b></b></i>';
        this.elBars.appendChild(el);
        this.enemyBars.set(a.uid, el);
      }
      const src = enemies.find((e) => e.uid === a.uid);
      const nameEl = el.firstElementChild as HTMLElement;
      const fill = el.querySelector('b') as HTMLElement;
      const nm = src ? defName(ENEMY_DEFS[src.type] ?? { name: src.name, nameEn: src.nameEn }, lang) : '';
      if (nameEl.textContent !== nm) nameEl.textContent = nm;
      el.classList.toggle('is-boss', a.boss);
      fill.style.width = `${Math.max(0, Math.min(100, a.ratio * 100)).toFixed(0)}%`;
      const show = this.screen === 'play' && a.visible;
      el.style.display = show ? 'flex' : 'none';
      if (show) el.style.transform = `translate3d(${(a.x - 34).toFixed(1)}px, ${(a.y - 26).toFixed(1)}px, 0)`;
    }
  }

  spawnFloater(f: SceneFloater): void {
    if (!f.visible || !Number.isFinite(f.x) || !Number.isFinite(f.y)) return;
    const el = document.createElement('div');
    el.className = `rg-floater is-${f.kind}`;
    el.textContent = f.text;
    const jitter = ((el.textContent?.length ?? 1) * 7) % 18 - 9;
    el.style.left = `${(f.x + jitter).toFixed(1)}px`;
    el.style.top = `${f.y.toFixed(1)}px`;
    this.elFloats.appendChild(el);
    const timer = window.setTimeout(() => {
      el.remove();
      this.floatTimers.delete(timer);
    }, 860);
    this.floatTimers.add(timer);
  }

  // ------------------------------------------------------------------------- 祝福三选一

  renderBlessing(state: RogueState): void {
    const lang = this.lastHudCtx?.lang ?? this.getLang();
    const t = this.t;
    const before = new Set(activeBuilds(state.blessings).map((b) => b.id));
    const cards = state.blessingChoices.map((bid, idx) => {
      const d = blessingDef(bid);
      if (!d) return '';
      const newBuilds = activeBuilds([...state.blessings, bid]).filter((b) => !before.has(b.id));
      const buildHints = newBuilds.map((bd) => {
        return `<span class="rg-bless-build">${esc(t('blessing.build', { name: defName(bd, lang) }))}</span>
          <span class="rg-bless-builddesc">${esc(defDesc(bd, lang))}</span>`;
      }).join('');
      return `<button class="rg-bless-card${newBuilds.length ? ' has-build' : ''}" data-act="blessing" data-id="${bid}" style="--i:${idx}">
        <span class="rg-bless-glow"></span>
        <span class="rg-bless-ico">${icon(d.icon)}</span>
        <span class="rg-bless-name">${esc(defName(d, lang))}</span>
        <span class="rg-bless-desc">${esc(defDesc(d, lang))}</span>
        ${buildHints}
        <span class="rg-bless-cta">${esc(t('blessing.pick'))}</span>
      </button>`;
    }).join('');
    this.elModal.innerHTML = `
      <div class="rg-blessing" role="dialog" aria-modal="true" aria-label="${esc(t('blessing.title'))}">
        <div class="rg-bless-head">
          <span class="rg-bless-kicker">${icon('star')} ${esc(t('blessing.title'))}</span>
          <p class="rg-bless-sub">${esc(t('blessing.sub', { n: state.floor, picked: state.blessings.length }))}</p>
        </div>
        <div class="rg-bless-row">${cards}</div>
      </div>`;
    this.elModal.classList.add('is-open');
    this.elModal.setAttribute('aria-hidden', 'false');
    this.modal = 'blessing';
    const first = this.elModal.querySelector('.rg-bless-card') as HTMLElement | null;
    window.setTimeout(() => first?.focus(), 30);
  }

  // ------------------------------------------------------------------------- 暂停 / 设置 / 确认

  openModal(kind: 'pause' | 'settings' | 'confirm-quit', options?: GameOptions, state?: RogueState | null): void {
    const t = this.t;
    const lang = options?.lang ?? this.getLang();
    if (kind === 'pause' && state) {
      this.elModal.innerHTML = `
        <div class="rg-modal-backdrop" data-act="close-modal"></div>
        <div class="rg-modal-card rg-pause-card" role="dialog" aria-modal="true" aria-label="${esc(t('pause.title'))}">
          <h2 class="rg-modal-title">${esc(t('pause.title'))}</h2>
          <p class="rg-modal-sub">${esc(t('pause.summary', { floor: state.floor, score: state.score, kills: state.kills }))}</p>
          <div class="rg-pause-actions">
            <button class="rg-btn rg-btn-primary" data-act="resume">${icon('auto')}<span>${esc(t('pause.resume'))}</span></button>
            <button class="rg-btn" data-act="restart">${icon('refresh')}<span>${esc(t('pause.restart'))}</span></button>
            <button class="rg-btn" data-act="open-settings">${icon('gear')}<span>${esc(t('pause.settings'))}</span></button>
            <button class="rg-btn rg-btn-danger" data-act="quit">${icon('close')}<span>${esc(t('pause.quit'))}</span></button>
          </div>
        </div>`;
    } else if (kind === 'settings' && options) {
      this.elModal.innerHTML = `
        <div class="rg-modal-backdrop" data-act="close-modal"></div>
        <div class="rg-modal-card rg-settings-card" role="dialog" aria-modal="true" aria-label="${esc(t('settings.title'))}">
          <h2 class="rg-modal-title">${esc(t('settings.title'))}</h2>
          <div class="rg-set-row"><span>${icon('sound')}<span>${esc(t('settings.sound'))}</span></span>
            <button class="rg-switch ${options.sound ? 'is-on' : ''}" data-act="toggle-sound" aria-pressed="${options.sound}"><b></b></button></div>
          <div class="rg-set-row rg-set-volume"><span>${icon('music')}<span>${esc(t('settings.volume'))}</span></span>
            <input type="range" min="0" max="100" step="5" value="${Math.round(options.volume * 100)}" data-act="set-volume" aria-label="${esc(t('settings.volume'))}" /></div>
          <div class="rg-set-row"><span>${icon('auto')}<span>${esc(t('settings.haptics'))}</span></span>
            <button class="rg-switch ${options.haptics ? 'is-on' : ''}" data-act="toggle-haptics" aria-pressed="${options.haptics}"><b></b></button></div>
          <div class="rg-set-row"><span>${icon('sword')}<span>${esc(t('settings.auto'))}</span></span>
            <button class="rg-switch ${options.autoPlay ? 'is-on' : ''}" data-act="toggle-autotap" aria-pressed="${options.autoPlay}"><b></b></button></div>
          <div class="rg-set-row"><span>${icon('book')}<span>${esc(t('settings.guide'))}</span></span>
            <button class="rg-switch ${options.guide ? 'is-on' : ''}" data-act="toggle-guide" aria-pressed="${options.guide}"><b></b></button></div>
          <div class="rg-set-seg"><span class="rg-set-label">${esc(t('settings.quality'))}</span>
            <div class="rg-seg">${(['auto', 'ultra', 'high', 'smooth'] as const).map((q) => `<button class="${options.quality === q ? 'is-sel' : ''}" data-act="set-quality" data-value="${q}">${esc(t(`settings.quality.${q}`))}</button>`).join('')}</div>
          </div>
          <div class="rg-set-seg"><span class="rg-set-label">${esc(t('settings.lang'))}</span>
            <div class="rg-seg rg-seg-2"><button class="${lang === 'zh' ? 'is-sel' : ''}" data-act="set-lang" data-value="zh">中文</button><button class="${lang === 'en' ? 'is-sel' : ''}" data-act="set-lang" data-value="en">EN</button></div>
          </div>
          <button class="rg-btn rg-btn-primary rg-modal-done" data-act="close-modal">${esc(t('settings.close'))}</button>
        </div>`;
    } else if (kind === 'confirm-quit') {
      this.elModal.innerHTML = `
        <div class="rg-modal-backdrop" data-act="close-modal"></div>
        <div class="rg-modal-card rg-confirm-card" role="alertdialog" aria-modal="true">
          <p class="rg-confirm-text">${esc(t('modal.confirmQuit'))}</p>
          <div class="rg-confirm-actions">
            <button class="rg-btn rg-btn-danger" data-act="confirm-quit">${esc(t('common.yes'))}</button>
            <button class="rg-btn" data-act="close-modal">${esc(t('common.no'))}</button>
          </div>
        </div>`;
    } else {
      return;
    }
    this.modal = kind === 'confirm-quit' ? 'confirm' : kind;
    this.elModal.classList.add('is-open');
    this.elModal.setAttribute('aria-hidden', 'false');
    const focusEl = this.elModal.querySelector('.rg-btn-primary, .rg-switch, button') as HTMLElement | null;
    window.setTimeout(() => focusEl?.focus(), 30);
  }

  openSettings(options: GameOptions, from: 'menu' | 'pause'): void {
    this.settingsReturn = from === 'pause' ? 'pause' : null;
    this.openModal('settings', options);
  }

  updateSettings(options: GameOptions, lang: Lang): void {
    void lang;
    if (this.modal === 'settings') {
      const fromPause = this.settingsReturn === 'pause';
      this.openModal('settings', options);
      this.settingsReturn = fromPause ? 'pause' : null;
    }
  }

  closeModal(): void {
    this.modal = null;
    this.elModal.classList.remove('is-open');
    this.elModal.setAttribute('aria-hidden', 'true');
    this.elModal.innerHTML = '';
  }

  modalKind(): string | null {
    return this.modal;
  }

  // ------------------------------------------------------------------------- 结算

  renderResult(result: RogueResult, save: RogueSave, newBest: boolean, lang: Lang, canNext: boolean): void {
    const t = this.t;
    const won = result.won;
    const titleKey = result.reason === 'victory' ? 'result.victory' : result.reason === 'quit' ? 'result.quit' : 'result.defeat';
    const subKey = result.reason === 'victory' ? 'result.subVictory' : result.reason === 'quit' ? 'result.subQuit' : 'result.subDefeat';
    const best = result.mode === 'daily' ? save.dailyBest : result.mode === 'endless' ? save.endlessBest : save.adventure[result.theme];
    const modeName = defName(MODE_DEFS[result.mode], lang);
    const themeName = defName(THEME_DEFS[result.theme], lang);
    const stars = result.stars;
    const starHtml = [1, 2, 3].map((i) => `<span class="rg-star ${i <= stars ? 'is-on' : ''}" style="--i:${i}">${icon('star')}</span>`).join('');
    const buildChips = result.builds.map((bid) => {
      const bd = BUILD_DEFS.find((x) => x.id === bid);
      return bd ? `<span class="rg-res-chip is-build">${icon('star')}${esc(defName(bd, lang))}</span>` : '';
    }).join('');
    const blessChips = result.blessings.map((bid) => {
      const d = blessingDef(bid);
      return d ? `<span class="rg-res-chip">${icon(d.icon)}${esc(defName(d, lang))}</span>` : '';
    }).join('');
    const source = result.mode === 'daily' ? `${t('result.share', { date: result.dateKey ?? '', score: result.score })}` : '';
    this.elResult.innerHTML = `
      <div class="rg-res-card ${won ? 'is-win' : 'is-lose'}">
        <span class="rg-res-kicker">${esc(modeName)} · ${esc(themeName)}</span>
        <h2 class="rg-res-title">${esc(t(titleKey))}</h2>
        <p class="rg-res-sub">${esc(t(subKey, { floor: result.floor }))}</p>
        ${newBest ? `<span class="rg-newbest">${icon('flame')} ${esc(t('result.newBest'))}</span>` : ''}
        <div class="rg-res-stars" aria-label="${esc(t('result.stars', { n: stars }))}">${starHtml}</div>
        <div class="rg-res-score-wrap">
          <span class="rg-res-score-label">${esc(t('result.score'))}</span>
          <b class="rg-res-score">${result.score}</b>
          <span class="rg-res-best">${esc(t('result.best'))} · ${best.score}</span>
        </div>
        <div class="rg-res-grid">
          <div><span>${esc(t('result.floor'))}</span><b>${result.floor}</b></div>
          <div><span>${esc(t('result.kills'))}</span><b>${result.kills}</b></div>
          <div><span>${esc(t('result.turns'))}</span><b>${result.turns}</b></div>
          <div><span>${esc(t('result.hp'))}</span><b>${Math.max(0, result.hp)} / ${result.maxHp}</b></div>
        </div>
        <div class="rg-res-section">
          <span class="rg-res-section-label">${esc(t('result.builds'))}</span>
          <div class="rg-res-chips">${buildChips || `<span class="rg-res-empty">${esc(t('result.noBuilds'))}</span>`}</div>
        </div>
        <div class="rg-res-section">
          <span class="rg-res-section-label">${esc(t('result.blessings'))} · ${result.blessings.length}</span>
          <div class="rg-res-chips">${blessChips || `<span class="rg-res-empty">—</span>`}</div>
        </div>
        ${source ? `<p class="rg-res-share">${esc(source)}</p>` : ''}
        <div class="rg-res-actions">
          <button class="rg-btn rg-btn-primary" data-act="again">${icon('refresh')}<span>${esc(t('result.again'))}</span></button>
          ${canNext ? `<button class="rg-btn" data-act="next">${icon('right')}<span>${esc(t('result.next'))}</span></button>` : ''}
          <button class="rg-btn rg-ghost-dark" data-act="menu">${icon('home')}<span>${esc(t('result.menu'))}</span></button>
        </div>
      </div>`;
    void starsForScore;
  }

  toast(msg: string, kind: 'info' | 'good' | 'warn' = 'info'): void {
    this.elToast.textContent = msg;
    this.elToast.dataset.kind = kind;
    this.elToast.classList.add('is-show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.elToast.classList.remove('is-show'), 1900);
  }

  announce(text: string): void {
    this.elLive.textContent = '';
    window.setTimeout(() => {
      this.elLive.textContent = text;
    }, 20);
  }

  liveScore(state: RogueState, lang: Lang): void {
    const t = this.t;
    const boss = state.enemies.find((e) => e.boss);
    if (state.phase === 'victory') {
      this.announce(`${t('hud.phase.victory')} ${state.score}`);
    } else if (state.phase === 'defeat') {
      this.announce(`${t('hud.phase.defeat')} ${state.score}`);
    } else if (state.phase === 'cleared') {
      this.announce(`${t('hud.phase.cleared')} ${state.score}`);
    } else if (boss && state.turn === 1) {
      this.announce(defName(ENEMY_DEFS['boss-cube'], lang));
    }
  }

  dispose(): void {
    window.clearTimeout(this.toastTimer);
    for (const timer of this.floatTimers) window.clearTimeout(timer);
    this.floatTimers.clear();
  }
}
