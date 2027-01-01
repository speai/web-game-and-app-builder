// rhythm3d UI 层：主菜单（三模式 + 三曲目卡）/ 游玩 HUD（分数、连击、判定弹字、进度、轨道触控区、倒计时）/ 暂停 / 设置 / 玩法 / 结算。
// 纯 DOM（innerHTML 模板 + 事件委托），不触碰 three；文案全部走 i18n.ts。

import {
  GRADE_ORDER,
  getSong,
  type Grade,
  type JudgePreset,
  type RhythmMode,
  type RhythmResult,
  type SongId,
  type SongMeta,
} from '@games3d/kernel-rhythm3d';
import { translate, type Lang } from './i18n.js';
import { ART_URLS, JUDGE_LIST, SONG_LIST, THEME_BY_SONG, type GameOptions, type ProgressRecord, type QualitySetting } from './options.js';

export interface UIHandlers {
  onLane(lane: number): void;
  onAct(act: string, el: HTMLElement): void;
}

export interface MenuVM {
  lang: Lang;
  mode: RhythmMode;
  songId: SongId;
  daily: { dateKey: string; songId: SongId; seed: number; notes: number };
  endless: { songId: SongId; notes: number; durationMs: number; livesLabel: string };
  progress: ProgressRecord;
  brand: { title: string; sub: string; tagline: string };
  isFullscreen: boolean;
}

export interface PauseVM {
  lang: Lang;
  mode: RhythmMode;
  songTitle: string;
  score: number;
  accuracy: number;
  combo: number;
}

export interface ResultVM {
  lang: Lang;
  result: RhythmResult;
  songTitle: string;
  newBest: boolean;
  nextSongId: SongId | null;
}

export interface HudVM {
  lang: Lang;
  score: number;
  accuracy: number;
  combo: number;
  livesLeft: number;
  livesMax: number;
  progress: number;
  mode: RhythmMode;
  songTitle: string;
  judge: JudgePreset;
  speed: number;
  timeMs: number;
  durationMs: number;
}

export type PopKind = 'perfect' | 'great' | 'good' | 'miss' | 'empty' | 'gold' | 'combo';

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;'));
}

function fmtNum(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

function fmtPct(acc: number): string {
  return `${(acc * 100).toFixed(1)}%`;
}

function fmtTime(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function starsStr(n: number): string {
  const k = Math.max(0, Math.min(3, Math.round(n)));
  return '★'.repeat(k) + '☆'.repeat(3 - k);
}

export class RhythmUI {
  private readonly root: HTMLElement;
  private readonly handlers: UIHandlers;
  private readonly menuEl: HTMLElement;
  private readonly hudEl: HTMLElement;
  private readonly resultEl: HTMLElement;
  private readonly modalEl: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly popsEl: HTMLElement;
  private readonly cdEl: HTMLElement;
  private screenName: 'menu' | 'hud' | 'result' | null = null;
  private modalKind: 'pause' | 'settings' | 'howto' | null = null;
  private lastCombo = 0;
  private toastTimer = 0;
  private cdTimer = 0;

  constructor(root: HTMLElement, handlers: UIHandlers) {
    this.root = root;
    this.handlers = handlers;
    root.innerHTML = `
      <div class="r-menu" data-screen="menu"></div>
      <div class="r-hud" data-screen="hud">
        <div class="hud-top">
          <button class="hud-pause" data-act="pause" aria-label="pause"><span class="hud-pause-icon">❚❚</span></button>
          <div class="hud-center">
            <div class="hud-combo" id="hud-combo-wrap"><span id="hud-combo">0</span><small data-i18n="hud.combo">连击</small></div>
          </div>
          <div class="hud-right">
            <div class="hud-score" id="hud-score">0</div>
            <div class="hud-acc"><span id="hud-acc">100.0%</span></div>
          </div>
        </div>
        <div class="hud-meta">
          <span class="hud-chip hud-chip-song" id="hud-song"></span>
          <span class="hud-chip hud-chip-lives" id="hud-lives"></span>
          <span class="hud-chip" id="hud-speed"></span>
          <span class="hud-chip" id="hud-judge-mode"></span>
        </div>
        <div class="hud-progress"><span id="hud-progress"></span></div>
        <div class="hud-pops" id="hud-pops" aria-hidden="true"></div>
        <div class="hud-lanes" id="hud-lanes">
          <button class="lane-zone" data-lane="0" tabindex="-1" aria-label="Lane 1"><span class="lane-key">A</span></button>
          <button class="lane-zone" data-lane="1" tabindex="-1" aria-label="Lane 2"><span class="lane-key">S</span></button>
          <button class="lane-zone" data-lane="2" tabindex="-1" aria-label="Lane 3"><span class="lane-key">D</span></button>
        </div>
        <div class="countdown" id="countdown" aria-live="assertive"><div class="countdown-main" id="countdown-main"></div><div class="countdown-sub" id="countdown-sub"></div></div>
      </div>
      <div class="r-result" data-screen="result"></div>
      <div class="r-modal" id="r-modal"></div>
      <div class="r-toast" id="r-toast" role="status" aria-live="polite"></div>
    `;
    this.menuEl = root.querySelector('.r-menu') as HTMLElement;
    this.hudEl = root.querySelector('.r-hud') as HTMLElement;
    this.resultEl = root.querySelector('.r-result') as HTMLElement;
    this.modalEl = root.querySelector('#r-modal') as HTMLElement;
    this.toastEl = root.querySelector('#r-toast') as HTMLElement;
    this.popsEl = root.querySelector('#hud-pops') as HTMLElement;
    this.cdEl = root.querySelector('#countdown') as HTMLElement;

    root.addEventListener(
      'pointerdown',
      (e) => {
        const t = e.target as HTMLElement | null;
        const zone = t?.closest?.('.lane-zone') as HTMLElement | null;
        if (zone && this.screenName === 'hud' && this.modalKind === null) {
          e.preventDefault();
          const lane = Number(zone.dataset.lane);
          if (lane >= 0 && lane <= 2) this.handlers.onLane(lane);
        }
      },
      { passive: false },
    );
    root.addEventListener('click', (e) => {
      const t = e.target as HTMLElement | null;
      const el = t?.closest?.('[data-act]') as HTMLElement | null;
      if (!el) return;
      e.preventDefault();
      this.handlers.onAct(el.dataset.act ?? '', el);
    });
  }

  // ------------------------------------------------------------------ 屏幕切换

  setScreen(name: 'menu' | 'hud' | 'result' | null): void {
    this.screenName = name;
    for (const [k, el] of [
      ['menu', this.menuEl],
      ['hud', this.hudEl],
      ['result', this.resultEl],
    ] as const) {
      el.classList.toggle('is-on', k === name);
    }
    this.root.dataset.screen = name ?? 'none';
  }

  isModalOpen(): boolean {
    return this.modalKind !== null;
  }

  modalKindNow(): 'pause' | 'settings' | 'howto' | null {
    return this.modalKind;
  }

  private openModal(kind: 'pause' | 'settings' | 'howto', inner: string): void {
    this.modalKind = kind;
    this.modalEl.innerHTML = `<div class="modal-backdrop is-on" data-modal="${kind}"><div class="modal modal-${kind}" role="dialog" aria-modal="true">${inner}</div></div>`;
    this.root.dataset.modal = kind;
  }

  closeModal(): void {
    this.modalKind = null;
    this.modalEl.innerHTML = '';
    delete this.root.dataset.modal;
  }

  // ------------------------------------------------------------------ 主菜单

  renderMenu(vm: MenuVM): void {
    const brand = vm.brand;
    const t = (k: string, p?: Record<string, string | number>): string => translate(vm.lang, k, p);
    const lang = vm.lang;
    const songName = (s: SongMeta): string => (lang === 'en' ? s.titleEn : s.title);
    const modeBtn = (mode: RhythmMode, label: string, sub: string, sym: string): string => `
      <button class="mode-tab ${vm.mode === mode ? 'is-active' : ''}" data-act="mode" data-mode="${mode}" role="tab" aria-selected="${vm.mode === mode}">
        <span class="mode-sym">${sym}</span><span class="mode-name">${esc(label)}</span><small>${esc(sub)}</small>
      </button>`;

    let detail = '';
    if (vm.mode === 'stage') {
      const cards = SONG_LIST.map((id) => {
        const s = getSong(id);
        const best = vm.progress.songs[id];
        const theme = THEME_BY_SONG[id];
        const active = vm.songId === id;
        const bestTxt = best && best.plays > 0 ? `${fmtNum(best.score)} · ${starsStr(best.stars)}` : t('menu.noRecord');
        return `
          <button class="song-card ${active ? 'is-active' : ''}" data-act="song" data-song="${id}" style="--c1:${s.color};--c2:${s.color2};--art:url('${ART_URLS[theme]}')">
            <span class="song-art"></span>
            <span class="song-body">
              <span class="song-name">${esc(songName(s))}</span>
              <span class="song-sub">${esc(t('menu.difficulty'))} ${esc(t(`diff.${s.difficulty}`))} · ${s.bpm} BPM</span>
              <span class="song-meta">${esc(t('menu.notes'))} ${s.starsLabel} · ${fmtTime(s.durationMs)}</span>
              <span class="song-best">${esc(t('menu.best'))} <b>${esc(bestTxt)}</b></span>
            </span>
          </button>`;
      }).join('');
      detail = `<div class="song-row" role="listbox" aria-label="${esc(t('menu.chooseSong'))}">${cards}</div>`;
    } else if (vm.mode === 'daily') {
      const s = getSong(vm.daily.songId);
      const b = vm.progress.daily;
      const isToday = b.dateKey === vm.daily.dateKey && b.plays > 0;
      const bestTxt = isToday ? `${fmtNum(b.score)} · ${starsStr(b.stars)}` : t('menu.noRecord');
      detail = `
        <div class="info-card" style="--c1:${s.color};--c2:${s.color2};--art:url('${ART_URLS[THEME_BY_SONG[vm.daily.songId]]}')">
          <div class="info-art"></div>
          <div class="info-body">
            <div class="info-kicker">${esc(t('menu.today'))} · ${esc(vm.daily.dateKey)}</div>
            <div class="info-title">${esc(songName(s))}</div>
            <div class="info-grid">
              <span>${esc(t('menu.bpm'))} <b>${s.bpm}</b></span>
              <span>${esc(t('menu.notes'))} <b>${vm.daily.notes}</b></span>
              <span>${esc(t('menu.seed'))} <b>${vm.daily.seed.toString(16).toUpperCase()}</b></span>
              <span>${esc(t('menu.best'))} <b>${esc(bestTxt)}</b></span>
            </div>
            <div class="info-desc">${esc(t('menu.modeDailyDesc'))}</div>
          </div>
        </div>`;
    } else {
      const s = getSong(vm.endless.songId);
      const b = vm.progress.endless;
      const bestTxt = b.plays > 0 ? `${fmtNum(b.score)} · ${starsStr(b.stars)}` : t('menu.noRecord');
      detail = `
        <div class="info-card" style="--c1:${s.color};--c2:${s.color2};--art:url('${ART_URLS[THEME_BY_SONG[vm.endless.songId]]}')">
          <div class="info-art"></div>
          <div class="info-body">
            <div class="info-kicker">${esc(t('mode.endless'))} · 90s</div>
            <div class="info-title">${esc(songName(s))}</div>
            <div class="info-grid">
              <span>${esc(t('menu.endlessLives'))} <b>${esc(vm.endless.livesLabel)}</b></span>
              <span>${esc(t('menu.notes'))} <b>${vm.endless.notes}</b></span>
              <span>${esc(t('menu.endlessBest'))} <b>${esc(bestTxt)}</b></span>
            </div>
            <div class="info-desc">${esc(t('menu.modeEndlessDesc'))}</div>
          </div>
        </div>`;
    }

    const ctaKey = vm.mode === 'stage' ? 'menu.start' : vm.mode === 'daily' ? 'menu.startDaily' : 'menu.startEndless';
    this.menuEl.innerHTML = `
      <div class="menu-top">
        <div class="brand">
          <img class="brand-icon" src="./icons/icon-192.png" alt="" width="40" height="40" />
          <div class="brand-text">
            <div class="brand-title">${esc(brand.title)}</div>
            <div class="brand-sub">${esc(brand.sub)} · ${esc(brand.title)}</div>
          </div>
        </div>
        <div class="menu-top-actions">
          <button class="icon-btn" data-act="howto" aria-label="${esc(t('menu.howto'))}" title="${esc(t('menu.howto'))}">?</button>
          <button class="icon-btn" data-act="settings" aria-label="${esc(t('menu.settings'))}" title="${esc(t('menu.settings'))}">⚙</button>
          <button class="icon-btn ${vm.isFullscreen ? 'is-on' : ''}" data-act="fullscreen" aria-label="${esc(t('menu.fullscreen'))}" title="${esc(t('menu.fullscreen'))}">⛶</button>
        </div>
      </div>
      <div class="menu-spacer"></div>
      <section class="menu-panel">
        <div class="mode-tabs" role="tablist">
          ${modeBtn('stage', t('menu.modeStage'), t('menu.modeStageDesc'), '♪')}
          ${modeBtn('daily', t('menu.modeDaily'), t('menu.modeDailyDesc'), '★')}
          ${modeBtn('endless', t('menu.modeEndless'), t('menu.modeEndlessDesc'), '∞')}
        </div>
        <div class="mode-detail">${detail}</div>
        <div class="menu-cta-row">
          <button class="cta" data-act="start"><span class="cta-glow"></span><span class="cta-label">${esc(t(ctaKey))}</span></button>
        </div>
      </section>
    `;
    this.root.dataset.menuMode = vm.mode;
  }

  // ------------------------------------------------------------------ HUD

  showCountdown(main: string, sub: string, big: boolean): void {
    const m = this.cdEl.querySelector('#countdown-main') as HTMLElement;
    const s = this.cdEl.querySelector('#countdown-sub') as HTMLElement;
    m.textContent = main;
    s.textContent = sub;
    this.cdEl.classList.add('is-on');
    this.cdEl.classList.toggle('is-go', big);
    // 重新触发弹入动画
    this.cdEl.classList.remove('tick');
    void this.cdEl.offsetWidth;
    this.cdEl.classList.add('tick');
    if (this.cdTimer) window.clearTimeout(this.cdTimer);
    this.cdTimer = 0;
  }

  hideCountdown(): void {
    this.cdEl.classList.remove('is-on', 'is-go', 'tick');
  }

  showHudShell(vm: HudVM): void {
    const t = (k: string): string => translate(vm.lang, k);
    const songEl = this.hudEl.querySelector('#hud-song') as HTMLElement;
    const speedEl = this.hudEl.querySelector('#hud-speed') as HTMLElement;
    const judgeEl = this.hudEl.querySelector('#hud-judge-mode') as HTMLElement;
    songEl.textContent = vm.songTitle;
    speedEl.textContent = `${t('hud.speed')} ${vm.speed}`;
    judgeEl.textContent = `${t('hud.judge')} ${t(`settings.judge${vm.judge.charAt(0).toUpperCase() + vm.judge.slice(1)}`)}`;
    this.lastCombo = -1;
    this.popsEl.innerHTML = '';
  }

  updateHud(vm: HudVM): void {
    const set = (id: string, text: string): void => {
      const el = this.hudEl.querySelector(`#${id}`) as HTMLElement | null;
      if (el && el.textContent !== text) el.textContent = text;
    };
    set('hud-score', fmtNum(vm.score));
    set('hud-acc', fmtPct(vm.accuracy));
    set('hud-combo', String(vm.combo));
    const w = this.hudEl.querySelector('#hud-progress') as HTMLElement | null;
    if (w) w.style.width = `${Math.max(0, Math.min(100, vm.progress * 100)).toFixed(2)}%`;
    const comboWrap = this.hudEl.querySelector('#hud-combo-wrap') as HTMLElement | null;
    if (comboWrap && vm.combo !== this.lastCombo) {
      comboWrap.classList.remove('bump');
      if (vm.combo > this.lastCombo && vm.combo > 0) {
        void comboWrap.offsetWidth;
        comboWrap.classList.add('bump');
        comboWrap.classList.toggle('hot', vm.combo >= 10);
      }
      this.lastCombo = vm.combo;
    }
    const livesEl = this.hudEl.querySelector('#hud-lives') as HTMLElement | null;
    if (livesEl) {
      if (vm.mode === 'endless' && vm.livesMax > 0) {
        livesEl.style.display = '';
        const full = '♥'.repeat(Math.max(0, vm.livesLeft));
        const empty = '♡'.repeat(Math.max(0, vm.livesMax - vm.livesLeft));
        if (livesEl.textContent !== full + empty) livesEl.textContent = full + empty;
        livesEl.classList.toggle('danger', vm.livesLeft <= 1);
      } else if (vm.mode === 'endless') {
        livesEl.style.display = '';
        if (livesEl.textContent !== '∞') livesEl.textContent = '∞';
        livesEl.classList.remove('danger');
      } else {
        livesEl.style.display = 'none';
      }
    }
  }

  pop(kind: PopKind, text: string, lane = 1, sub = ''): void {
    const d = document.createElement('div');
    d.className = `pop pop-${kind}`;
    if (kind === 'combo') {
      d.style.left = '50%';
      d.textContent = text;
    } else {
      d.style.left = `${((lane + 0.5) / 3) * 100}%`;
      d.innerHTML = `<span class="pop-main">${esc(text)}</span>${sub ? `<span class="pop-sub">${esc(sub)}</span>` : ''}`;
    }
    this.popsEl.appendChild(d);
    while (this.popsEl.children.length > 14) this.popsEl.firstElementChild?.remove();
    window.setTimeout(() => d.remove(), 760);
  }

  // ------------------------------------------------------------------ 暂停 / 设置 / 玩法

  renderPause(vm: PauseVM): void {
    const t = (k: string): string => translate(vm.lang, k);
    this.openModal(
      'pause',
      `
      <h2 class="modal-title">${esc(t('pause.title'))}</h2>
      <div class="pause-song">${esc(vm.songTitle)} · ${esc(t(`mode.${vm.mode}`))}</div>
      <div class="pause-stats">
        <div><small>${esc(t('hud.score'))}</small><b>${fmtNum(vm.score)}</b></div>
        <div><small>${esc(t('hud.acc'))}</small><b>${fmtPct(vm.accuracy)}</b></div>
        <div><small>${esc(t('hud.combo'))}</small><b>${vm.combo}</b></div>
      </div>
      <div class="modal-actions">
        <button class="btn primary" data-act="resume">${esc(t('pause.resume'))}</button>
        <button class="btn" data-act="restart">${esc(t('pause.restart'))}</button>
        <button class="btn" data-act="settings">${esc(t('pause.settings'))}</button>
        <button class="btn ghost" data-act="quit">${esc(t('pause.quit'))}</button>
      </div>`,
    );
  }

  renderSettings(vm: { lang: Lang; options: GameOptions; from: 'menu' | 'pause' }): void {
    const t = (k: string): string => translate(vm.lang, k);
    const o = vm.options;
    const seg = (act: string, cur: string, items: { v: string; label: string }[]): string =>
      `<div class="seg" role="group">${items
        .map((it) => `<button class="seg-btn ${cur === it.v ? 'is-active' : ''}" data-act="${act}" data-v="${it.v}">${esc(it.label)}</button>`)
        .join('')}</div>`;
    this.openModal(
      'settings',
      `
      <h2 class="modal-title">${esc(t('settings.title'))}</h2>
      <div class="settings-body">
        <div class="set-row"><label>${esc(t('settings.lang'))}</label>${seg('set-lang', o.lang, [
          { v: 'zh', label: t('settings.langZh') },
          { v: 'en', label: t('settings.langEn') },
        ])}</div>
        <div class="set-row"><label>${esc(t('settings.quality'))}</label>${seg('set-quality', o.quality, [
          { v: 'auto', label: t('settings.qualityAuto') },
          { v: 'ultra', label: t('settings.qualityUltra') },
          { v: 'high', label: t('settings.qualityHigh') },
          { v: 'smooth', label: t('settings.qualitySmooth') },
        ])}</div>
        <div class="set-row"><label>${esc(t('settings.speed'))}</label>${seg('set-speed', String(o.speed), [
          { v: '1', label: '1' },
          { v: '2', label: '2' },
          { v: '3', label: '3' },
          { v: '4', label: '4' },
        ])}</div>
        <div class="set-row"><label>${esc(t('settings.judge'))}</label>${seg('set-judge', o.judge, [
          { v: 'strict', label: t('settings.judgeStrict') },
          { v: 'normal', label: t('settings.judgeNormal') },
          { v: 'relaxed', label: t('settings.judgeRelaxed') },
        ])}</div>
        <div class="set-row"><label>${esc(t('settings.lives'))}</label>${seg('set-lives', String(o.lives), [
          { v: '3', label: '3' },
          { v: '5', label: '5' },
          { v: '0', label: t('settings.livesInf') },
        ])}</div>
        <div class="set-row"><label>${esc(t('settings.haptics'))}</label>${seg('toggle-haptics', o.haptics ? 'on' : 'off', [
          { v: 'on', label: t('common.on') },
          { v: 'off', label: t('common.off') },
        ])}</div>
        <div class="set-row set-row-offset">
          <label>${esc(t('settings.offset'))}</label>
          <div class="stepper">
            <button class="step-btn" data-act="offset-dec" data-v="-5">−5</button>
            <button class="step-btn" data-act="offset-dec" data-v="-1">−1</button>
            <span class="step-val" id="offset-val">${o.offsetMs > 0 ? '+' : ''}${o.offsetMs} ms</span>
            <button class="step-btn" data-act="offset-inc" data-v="1">+1</button>
            <button class="step-btn" data-act="offset-inc" data-v="5">+5</button>
          </div>
          <small class="set-hint">${esc(t('settings.offsetHint'))}</small>
        </div>
      </div>
      <div class="modal-actions modal-actions-row">
        <button class="btn ghost" data-act="reset-options">${esc(t('settings.reset'))}</button>
        <button class="btn primary" data-act="close-modal">${esc(t('common.close'))}</button>
      </div>`,
    );
  }

  renderHowto(lang: Lang): void {
    const t = (k: string): string => translate(lang, k);
    const lines = [1, 2, 3, 4, 5, 6].map((i) => `<li>${esc(t(`howto.l${i}`))}</li>`).join('');
    this.openModal(
      'howto',
      `
      <h2 class="modal-title">${esc(t('howto.title'))}</h2>
      <ol class="howto-list">${lines}</ol>
      <div class="modal-actions"><button class="btn primary" data-act="close-modal">${esc(t('common.close'))}</button></div>`,
    );
  }

  // ------------------------------------------------------------------ 结算

  renderResult(vm: ResultVM): void {
    const r = vm.result;
    const lang = vm.lang;
    const t = (k: string, p?: Record<string, string | number>): string => translate(lang, k, p);
    const failed = !r.passed;
    const titleKey = failed
      ? r.mode === 'endless'
        ? 'result.titleEndlessFail'
        : r.mode === 'daily'
          ? 'result.titleDailyFail'
          : 'result.titleStageFail'
      : r.mode === 'endless'
        ? 'result.titleEndless'
        : r.mode === 'daily'
          ? 'result.titleDaily'
          : 'result.titleStage';
    const gradeIdx = Math.max(0, GRADE_ORDER.indexOf(r.grade as Grade));
    const gradeClass = `grade-${r.grade.replace('+', 'p')}`;
    const c = r.counts;
    const showEndless = r.mode === 'endless';
    const metaBits: string[] = [];
    if (r.mode === 'daily') {
      metaBits.push(`${t('result.date')} ${r.dateKey}`);
      metaBits.push(`${t('result.seed')} ${r.chartSeed.toString(16).toUpperCase()}`);
    } else if (r.mode === 'endless') {
      metaBits.push(`${t('result.seed')} ${(r.chartSeed & 0xffff).toString(16).toUpperCase()}`);
    }
    this.resultEl.innerHTML = `
      <div class="result-sheet">
        <div class="result-head">
          <div class="result-mode">${esc(t(`mode.${r.mode}`))} · ${esc(vm.songTitle)}</div>
          <h2 class="result-title">${esc(t(titleKey))}</h2>
          <div class="result-verdict ${failed ? 'is-fail' : 'is-pass'}">${esc(r.reason === 'quit' ? t('result.quit') : failed ? (r.reason === 'lives' ? t('result.endlessLives') : t('result.failed')) : t('result.passed'))}</div>
        </div>
        <div class="result-main">
          <div class="result-grade-wrap">
            <div class="result-grade ${gradeClass}" data-grade="${esc(r.grade)}" data-grade-idx="${gradeIdx}">${esc(r.grade)}</div>
            <div class="result-stars ${failed ? 'is-zero' : ''}">${failed ? '☆☆☆' : starsStr(r.stars)}</div>
            ${vm.newBest ? `<div class="result-newbest">${esc(t('result.newBest'))}</div>` : ''}
          </div>
          <div class="result-score-wrap">
            <small>${esc(t('result.score'))}</small>
            <div class="result-score" id="result-score" data-score="${r.score}">${fmtNum(r.score)}</div>
            <div class="result-chips">
              <span><small>${esc(t('result.accuracy'))}</small><b>${fmtPct(r.accuracy)}</b></span>
              <span><small>${esc(t('result.maxCombo'))}</small><b>${r.maxCombo}</b></span>
              <span><small>${esc(t('result.notes'))}</small><b>${r.counts.perfect + r.counts.great + r.counts.good + r.counts.miss}</b></span>
              <span><small>${esc(t('result.played'))}</small><b>${fmtTime(r.playedMs)}</b></span>
            </div>
            ${metaBits.length > 0 ? `<div class="result-meta">${esc(metaBits.join(' · '))}</div>` : ''}
          </div>
        </div>
        <div class="result-counts">
          <span class="cnt cnt-perfect"><small>${esc(t('judge.perfect'))}</small><b>${c.perfect}</b></span>
          <span class="cnt cnt-great"><small>${esc(t('judge.great'))}</small><b>${c.great}</b></span>
          <span class="cnt cnt-good"><small>${esc(t('judge.good'))}</small><b>${c.good}</b></span>
          <span class="cnt cnt-miss"><small>${esc(t('judge.miss'))}</small><b>${c.miss}</b></span>
          ${showEndless ? `<span class="cnt cnt-empty"><small>${esc(t('judge.empty'))}</small><b>${c.empty}</b></span>` : ''}
        </div>
        <div class="result-actions">
          <button class="btn primary" data-act="retry">${esc(t('result.retry'))}</button>
          ${vm.nextSongId ? `<button class="btn" data-act="next" data-next="${vm.nextSongId}">${esc(t('result.nextSong'))}</button>` : ''}
          <button class="btn ghost" data-act="menu">${esc(t('result.menu'))}</button>
        </div>
      </div>
    `;
    this.root.dataset.resultGrade = r.grade;
    this.root.dataset.resultPassed = r.passed ? '1' : '0';
  }

  // ------------------------------------------------------------------ 提示

  toast(text: string, kind: 'info' | 'warn' = 'info'): void {
    this.toastEl.textContent = text;
    this.toastEl.className = `r-toast is-on ${kind}`;
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.className = 'r-toast';
    }, 2200);
  }

  currentScreen(): 'menu' | 'hud' | 'result' | null {
    return this.screenName;
  }
}