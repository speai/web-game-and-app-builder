// 全屏 / 方向锁 / Wake Lock / 返回拦截：浏览器能力缺失或被拒绝时全部静默降级返回 false，不抛未捕获异常。

import { normalizeOrientation } from './capabilities.js';

type FullscreenElement = HTMLElement & {
  requestFullscreen?: () => Promise<void>;
};

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

export interface FullscreenChangeSource {
  addEventListener(type: 'fullscreenchange', listener: () => void): void;
  removeEventListener(type: 'fullscreenchange', listener: () => void): void;
  documentElement: FullscreenElement;
  fullscreenEnabled?: boolean;
  fullscreenElement?: Element | null;
  exitFullscreen?: () => Promise<void>;
}

export class FullscreenController {
  private readonly doc: FullscreenChangeSource;
  private readonly listeners = new Set<(fullscreen: boolean) => void>();
  private readonly onChange = (): void => {
    for (const listener of [...this.listeners]) listener(this.isFullscreen);
  };

  constructor(doc?: FullscreenChangeSource) {
    const fallback = (typeof document !== 'undefined' ? document : null) as FullscreenDocument | null;
    if (doc) {
      this.doc = doc;
    } else if (fallback) {
      this.doc = fallback as unknown as FullscreenChangeSource;
    } else {
      this.doc = { addEventListener: () => undefined, removeEventListener: () => undefined, documentElement: {} as FullscreenElement };
    }
    this.doc.addEventListener('fullscreenchange', this.onChange);
  }

  get isSupported(): boolean {
    return this.doc.fullscreenEnabled === true && typeof this.doc.documentElement?.requestFullscreen === 'function';
  }

  get isFullscreen(): boolean {
    return this.doc.fullscreenElement !== null && this.doc.fullscreenElement !== undefined;
  }

  subscribe(listener: (fullscreen: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async enter(target?: HTMLElement): Promise<boolean> {
    if (!this.isSupported) return false;
    const element = (target ?? this.doc.documentElement) as FullscreenElement;
    if (typeof element.requestFullscreen !== 'function') return false;
    try {
      await element.requestFullscreen();
      return this.isFullscreen;
    } catch {
      return false;
    }
  }

  async exit(): Promise<boolean> {
    if (!this.isFullscreen || typeof this.doc.exitFullscreen !== 'function') return false;
    try {
      await this.doc.exitFullscreen();
      return !this.isFullscreen;
    } catch {
      return false;
    }
  }

  async toggle(target?: HTMLElement): Promise<boolean> {
    return this.isFullscreen ? this.exit() : this.enter(target);
  }

  dispose(): void {
    this.listeners.clear();
    this.doc.removeEventListener('fullscreenchange', this.onChange);
  }
}

export interface ScreenOrientationLike {
  lock?: (orientation: string) => Promise<void>;
  unlock?: () => void;
}

export class OrientationController {
  private readonly orientation: ScreenOrientationLike | null;

  constructor(orientation?: ScreenOrientationLike | null) {
    if (orientation !== undefined) {
      this.orientation = orientation;
    } else if (typeof screen !== 'undefined' && screen.orientation) {
      this.orientation = screen.orientation as unknown as ScreenOrientationLike;
    } else {
      this.orientation = null;
    }
  }

  get isSupported(): boolean {
    return typeof this.orientation?.lock === 'function';
  }

  async lock(type: 'portrait' | 'landscape' | string = 'portrait'): Promise<boolean> {
    if (!this.isSupported || !this.orientation?.lock) return false;
    const normalized = normalizeOrientation(type) ?? 'portrait';
    try {
      await this.orientation.lock(normalized);
      return true;
    } catch {
      return false;
    }
  }

  unlock(): void {
    try {
      this.orientation?.unlock?.();
    } catch {
      // 忽略
    }
  }
}

export interface WakeLockSentinelLike {
  released?: boolean;
  release(): Promise<void>;
  addEventListener?(type: 'release', listener: () => void): void;
}

export interface WakeLockLike {
  request(type: 'screen'): Promise<WakeLockSentinelLike>;
}

export class WakeLockController {
  private readonly wakeLock: WakeLockLike | null;
  private sentinel: WakeLockSentinelLike | null = null;
  private wanted = false;
  private disposed = false;

  constructor(wakeLock?: WakeLockLike | null) {
    if (wakeLock !== undefined) {
      this.wakeLock = wakeLock;
    } else if (typeof navigator !== 'undefined' && 'wakeLock' in navigator && navigator.wakeLock) {
      this.wakeLock = navigator.wakeLock as unknown as WakeLockLike;
    } else {
      this.wakeLock = null;
    }
  }

  get isSupported(): boolean {
    return this.wakeLock !== null && typeof this.wakeLock.request === 'function';
  }

  get isActive(): boolean {
    return this.sentinel !== null && this.sentinel.released !== true;
  }

  get isWanted(): boolean {
    return this.wanted;
  }

  async acquire(): Promise<boolean> {
    if (this.disposed) return false;
    this.wanted = true;
    if (!this.isSupported || !this.wakeLock) return false;
    if (this.isActive) return true;
    try {
      const sentinel = await this.wakeLock.request('screen');
      if (this.disposed || !this.wanted) {
        await sentinel.release();
        return false;
      }
      this.sentinel = sentinel;
      sentinel.addEventListener?.('release', () => {
        if (this.sentinel === sentinel) this.sentinel = null;
      });
      return true;
    } catch {
      return false;
    }
  }

  async release(): Promise<void> {
    this.wanted = false;
    const current = this.sentinel;
    this.sentinel = null;
    if (!current) return;
    try {
      await current.release();
    } catch {
      // 忽略
    }
  }

  /** 切回前台时若用户仍希望常亮则重新申请（浏览器会在切后台时自动释放 Wake Lock） */
  async handleVisibility(visible: boolean): Promise<boolean> {
    if (visible && this.wanted) return this.acquire();
    return this.isActive;
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    await this.release();
  }
}

export interface BackHistoryLike {
  pushState(data: unknown, unused: string, url?: string | URL | null): void;
}

export interface BackEventTargetLike {
  addEventListener(type: 'popstate', listener: () => void): void;
  removeEventListener(type: 'popstate', listener: () => void): void;
}

/** 返回拦截：压入一条 guard 历史记录；popstate 时先问 handler，返回 true 才放行，否则重新压栈并消费事件 */
export class BackInterceptor {
  private readonly guardState: unknown;
  private active = false;
  private handler: (() => boolean | void) | null = null;
  private readonly onPopState = (): void => {
    if (!this.active) return;
    let allow = false;
    try {
      allow = this.handler?.() === true;
    } catch {
      allow = false;
    }
    if (allow) {
      this.disable();
    } else {
      try {
        this.history.pushState(this.guardState, '');
      } catch {
        // 某些环境 pushState 被禁止：至少不要抛错
      }
    }
  };

  constructor(
    private readonly history: BackHistoryLike,
    private readonly target: BackEventTargetLike,
    guardState: unknown = { __g3dBackGuard: true },
  ) {
    this.guardState = guardState;
  }

  get isActive(): boolean {
    return this.active;
  }

  enable(handler: () => boolean | void): void {
    if (this.active) return;
    this.active = true;
    this.handler = handler;
    this.history.pushState(this.guardState, '');
    this.target.addEventListener('popstate', this.onPopState);
  }

  disable(): void {
    if (!this.active) return;
    this.active = false;
    this.handler = null;
    this.target.removeEventListener('popstate', this.onPopState);
  }
}