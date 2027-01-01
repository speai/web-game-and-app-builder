// HUD：分数 / 最高分 / 连击 / 计时 / 目标 + Toast + aria-live 成绩播报。

import { el } from './dom.js';
import { AriaAnnouncer } from './a11y.js';

export interface HudLabels {
  score: string;
  best: string;
  combo: string;
  timer: string;
  objective: string;
}

const DEFAULT_LABELS: HudLabels = {
  score: '分数',
  best: '最高',
  combo: '连击',
  timer: '时间',
  objective: '目标',
};

export interface HudOptions {
  labels?: Partial<HudLabels>;
  announcer?: AriaAnnouncer;
}

export class Hud {
  readonly root: HTMLElement;
  readonly toastEl: HTMLElement;
  readonly announcer: AriaAnnouncer;
  private readonly announcerOwned: boolean;
  private readonly chips: Record<'score' | 'best' | 'combo' | 'timer' | 'objective', HTMLElement>;
  private readonly values: Record<'score' | 'best' | 'combo' | 'timer' | 'objective', HTMLElement>;
  private readonly labels: HudLabels;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(root: HTMLElement, options: HudOptions = {}) {
    this.labels = { ...DEFAULT_LABELS, ...options.labels };
    this.root = el('div', { className: 'g3d-hud', attrs: { 'data-hud': '1' } });
    root.append(this.root);
    this.announcerOwned = !options.announcer;
    this.announcer = options.announcer ?? new AriaAnnouncer();
    this.toastEl = el('div', { className: 'g3d-toast', attrs: { role: 'status', 'aria-live': 'polite', 'data-show': '0' } });
    root.append(this.toastEl);

    const makeChip = (key: 'score' | 'best' | 'combo' | 'timer' | 'objective', label: string, hidden: boolean): { chip: HTMLElement; value: HTMLElement } => {
      const value = el('span', { className: 'g3d-hud__value', text: '0' });
      const chip = el('div', {
        className: 'g3d-hud__chip',
        attrs: { 'data-hud-chip': key, hidden },
        children: [el('span', { className: 'g3d-hud__label', text: label }), value],
      });
      return { chip, value };
    };
    const score = makeChip('score', this.labels.score, false);
    const best = makeChip('best', this.labels.best, true);
    const combo = makeChip('combo', this.labels.combo, true);
    const timer = makeChip('timer', this.labels.timer, false);
    const objective = makeChip('objective', this.labels.objective, true);
    this.root.append(score.chip, best.chip, combo.chip, timer.chip, objective.chip);
    this.chips = { score: score.chip, best: best.chip, combo: combo.chip, timer: timer.chip, objective: objective.chip };
    this.values = { score: score.value, best: best.value, combo: combo.value, timer: timer.value, objective: objective.value };
  }

  private showChip(key: 'score' | 'best' | 'combo' | 'timer' | 'objective'): void {
    this.chips[key].hidden = false;
  }

  private hideChip(key: 'score' | 'best' | 'combo' | 'timer' | 'objective'): void {
    this.chips[key].hidden = true;
  }

  setScore(score: number, announce = false): void {
    const rounded = Math.max(0, Math.round(score));
    this.values.score.textContent = String(rounded);
    if (announce) this.announce(`${this.labels.score} ${rounded}`);
  }

  setBest(best: number | null): void {
    if (best === null) {
      this.hideChip('best');
      return;
    }
    this.showChip('best');
    this.values.best.textContent = String(Math.max(0, Math.round(best)));
  }

  setCombo(combo: number | null): void {
    if (combo === null || combo <= 0) {
      this.hideChip('combo');
      return;
    }
    this.showChip('combo');
    this.values.combo.textContent = `×${Math.round(combo)}`;
  }

  setTimer(seconds: number | null): void {
    if (seconds === null) {
      this.hideChip('timer');
      return;
    }
    this.showChip('timer');
    const safe = Math.max(0, seconds);
    this.values.timer.textContent = safe < 10 ? safe.toFixed(1) : String(Math.ceil(safe));
  }

  setObjective(text: string | null): void {
    if (text === null || text.trim() === '') {
      this.hideChip('objective');
      return;
    }
    this.showChip('objective');
    this.values.objective.textContent = text;
  }

  announce(text: string): void {
    this.announcer.announce(text);
  }

  announceNow(text: string): void {
    this.announcer.announceNow(text);
  }

  showToast(text: string, ms = 1600): void {
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    this.toastEl.textContent = text;
    this.toastEl.dataset.show = '1';
    this.toastTimer = setTimeout(() => {
      this.toastEl.dataset.show = '0';
      this.toastTimer = null;
    }, Math.max(0, ms));
  }

  hideToast(): void {
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    this.toastTimer = null;
    this.toastEl.dataset.show = '0';
  }

  getValue(key: 'score' | 'best' | 'combo' | 'timer' | 'objective'): string {
    return this.values[key].textContent ?? '';
  }

  dispose(): void {
    this.hideToast();
    this.root.remove();
    this.toastEl.remove();
    if (this.announcerOwned) this.announcer.dispose();
  }
}