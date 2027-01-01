// GameChrome：全屏 App 壳层（启动屏 / 顶栏 / 全屏 / 静音 / 暂停）。
// 只负责 DOM 与状态展示，不直接调 Fullscreen / Audio；平台动作由调用方注入回调（platform 里的 WebPlatform 提供）。

import { el } from './dom.js';

export interface GameChromeOptions {
  root: HTMLElement;
  title: string;
  tagline?: string;
  startLabel?: string;
  showSplash?: boolean;
  initialMuted?: boolean;
  initialPaused?: boolean;
  initialFullscreen?: boolean;
  showMute?: boolean;
  showPause?: boolean;
  showFullscreen?: boolean;
  onStart?: () => void;
  onFullscreen?: () => void;
  onMuteToggle?: (muted: boolean) => void;
  onPauseToggle?: (paused: boolean) => void;
}

export interface ChromeState {
  started: boolean;
  muted: boolean;
  paused: boolean;
  fullscreen: boolean;
}

export class GameChrome {
  readonly root: HTMLElement;
  readonly topBar: HTMLElement;
  readonly titleEl: HTMLElement;
  readonly fullscreenButton: HTMLButtonElement | null;
  readonly muteButton: HTMLButtonElement | null;
  readonly pauseButton: HTMLButtonElement | null;
  readonly splash: HTMLElement;
  readonly startButton: HTMLButtonElement | null;
  readonly taglineEl: HTMLElement | null;
  private internalState: ChromeState;

  constructor(options: GameChromeOptions) {
    this.root = el('div', { className: 'game-root', attrs: { 'data-game-root': '1' } });
    options.root.append(this.root);
    this.internalState = {
      started: options.showSplash === false,
      muted: options.initialMuted ?? false,
      paused: options.initialPaused ?? false,
      fullscreen: options.initialFullscreen ?? false,
    };

    this.topBar = el('header', { className: 'g3d-chrome', attrs: { 'data-chrome': 'top' } });
    this.titleEl = el('div', { className: 'g3d-chrome__title', text: options.title });
    this.topBar.append(this.titleEl);

    this.fullscreenButton = options.showFullscreen === false
      ? null
      : el('button', {
          className: 'g3d-btn',
          text: '全屏',
          attrs: { type: 'button', 'data-action': 'fullscreen', 'aria-label': '进入全屏', 'aria-pressed': 'false' },
          on: {
            click: () => {
              options.onFullscreen?.();
            },
          },
        });
    this.muteButton = options.showMute === false
      ? null
      : el('button', {
          className: 'g3d-btn',
          text: '声音',
          attrs: { type: 'button', 'data-action': 'mute', 'aria-label': '静音', 'aria-pressed': 'false' },
          on: {
            click: () => {
              const next = !this.internalState.muted;
              this.setMuted(next);
              options.onMuteToggle?.(next);
            },
          },
        });
    this.pauseButton = options.showPause === false
      ? null
      : el('button', {
          className: 'g3d-btn',
          text: '暂停',
          attrs: { type: 'button', 'data-action': 'pause', 'aria-label': '暂停', 'aria-pressed': 'false' },
          on: {
            click: () => {
              const next = !this.internalState.paused;
              this.setPaused(next);
              options.onPauseToggle?.(next);
            },
          },
        });
    for (const button of [this.pauseButton, this.muteButton, this.fullscreenButton]) {
      if (button) this.topBar.append(button);
    }

    this.splash = el('section', { className: 'g3d-splash', attrs: { 'data-chrome': 'splash', 'aria-label': '开始界面' } });
    this.taglineEl = options.tagline === undefined ? null : el('p', { className: 'g3d-splash__tagline', text: options.tagline });
    this.startButton = el('button', {
      className: 'g3d-btn g3d-btn--primary',
      text: options.startLabel ?? '开始游戏',
      attrs: { type: 'button', 'data-action': 'start' },
      on: {
        click: () => {
          this.hideSplash();
          options.onStart?.();
        },
      },
    });
    this.splash.append(el('h1', { className: 'g3d-splash__title', text: options.title }));
    if (this.taglineEl) this.splash.append(this.taglineEl);
    this.splash.append(this.startButton);
    this.splash.hidden = options.showSplash === false;

    this.root.append(this.topBar, this.splash);
    this.setMuted(this.internalState.muted);
    this.setPaused(this.internalState.paused);
    this.setFullscreen(this.internalState.fullscreen);
  }

  get state(): ChromeState {
    return { ...this.internalState };
  }

  setTitle(title: string): void {
    this.titleEl.textContent = title;
    const heading = this.splash.querySelector('h1');
    if (heading) heading.textContent = title;
  }

  setMuted(muted: boolean): void {
    this.internalState.muted = muted;
    if (!this.muteButton) return;
    this.muteButton.setAttribute('aria-pressed', String(muted));
    this.muteButton.setAttribute('aria-label', muted ? '取消静音' : '静音');
    this.muteButton.textContent = muted ? '静音中' : '声音';
  }

  setPaused(paused: boolean): void {
    this.internalState.paused = paused;
    if (!this.pauseButton) return;
    this.pauseButton.setAttribute('aria-pressed', String(paused));
    this.pauseButton.setAttribute('aria-label', paused ? '继续游戏' : '暂停游戏');
    this.pauseButton.textContent = paused ? '继续' : '暂停';
  }

  setFullscreen(fullscreen: boolean): void {
    this.internalState.fullscreen = fullscreen;
    if (!this.fullscreenButton) return;
    this.fullscreenButton.setAttribute('aria-pressed', String(fullscreen));
    this.fullscreenButton.setAttribute('aria-label', fullscreen ? '退出全屏' : '进入全屏');
    this.fullscreenButton.textContent = fullscreen ? '退出全屏' : '全屏';
  }

  showSplash(): void {
    this.internalState.started = false;
    this.splash.hidden = false;
  }

  hideSplash(): void {
    this.internalState.started = true;
    this.splash.hidden = true;
  }

  /** 重新展示启动屏并等待 start 回调（换皮 / 重开用） */
  restart(): void {
    this.internalState.started = false;
    this.splash.hidden = false;
    this.startButton?.focus();
  }

  dispose(): void {
    this.root.remove();
  }
}
