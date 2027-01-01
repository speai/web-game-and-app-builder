// 平台能力探测：纯函数，输入可注入环境，方便单测；浏览器里用默认全局环境。

export interface PlatformCapabilities {
  fullscreen: boolean;
  orientationLock: boolean;
  wakeLock: boolean;
  vibrate: boolean;
  serviceWorker: boolean;
  standalone: boolean;
  touch: boolean;
}

export interface CapabilityDocumentLike {
  fullscreenEnabled?: boolean;
  documentElement?: { requestFullscreen?: unknown };
}

export interface CapabilityNavigatorLike {
  wakeLock?: { request?: unknown };
  vibrate?: unknown;
  serviceWorker?: unknown;
  standalone?: boolean;
  maxTouchPoints?: number;
}

export interface CapabilityScreenLike {
  orientation?: { lock?: unknown };
}

export interface CapabilityEnv {
  document?: CapabilityDocumentLike;
  navigator?: CapabilityNavigatorLike;
  screen?: CapabilityScreenLike;
  matchMedia?: (query: string) => { matches: boolean };
  /** 0.11.0：注入 Capacitor 桥（单测 / 探针用）；省略时在浏览器里自动读 window.Capacitor。传 null 强制 Web 驱动。 */
  capacitor?: unknown;
}

function defaultEnv(): CapabilityEnv {
  return {
    document: typeof document !== 'undefined' ? (document as unknown as CapabilityDocumentLike) : undefined,
    navigator: typeof navigator !== 'undefined' ? (navigator as unknown as CapabilityNavigatorLike) : undefined,
    screen: typeof screen !== 'undefined' ? (screen as unknown as CapabilityScreenLike) : undefined,
    matchMedia: typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? (query: string) => window.matchMedia(query)
      : undefined,
  };
}

/** 是否以独立 App 形态运行（PWA standalone / fullscreen 或 iOS navigator.standalone） */
export function isStandaloneMode(env: CapabilityEnv = defaultEnv()): boolean {
  if (env.navigator?.standalone === true) return true;
  if (!env.matchMedia) return false;
  try {
    return env.matchMedia('(display-mode: standalone)').matches || env.matchMedia('(display-mode: fullscreen)').matches;
  } catch {
    return false;
  }
}

export function detectCapabilities(env: CapabilityEnv = defaultEnv()): PlatformCapabilities {
  const doc = env.document;
  const nav = env.navigator;
  const scr = env.screen;
  const touch = (nav?.maxTouchPoints ?? 0) > 0 || (() => {
    try {
      return env.matchMedia?.('(pointer: coarse)').matches === true;
    } catch {
      return false;
    }
  })();
  return {
    fullscreen: doc?.fullscreenEnabled === true && typeof doc.documentElement?.requestFullscreen === 'function',
    orientationLock: typeof scr?.orientation?.lock === 'function',
    wakeLock: typeof nav?.wakeLock?.request === 'function',
    vibrate: typeof nav?.vibrate === 'function',
    serviceWorker: nav?.serviceWorker !== undefined && nav?.serviceWorker !== null,
    standalone: isStandaloneMode(env),
    touch,
  };
}

/** 把 "portrait" / "portrait-primary" 等归一化；不合法返回 null */
export function normalizeOrientation(value: string): 'portrait' | 'landscape' | null {
  const lower = value.trim().toLowerCase();
  if (lower === 'portrait' || lower.startsWith('portrait-')) return 'portrait';
  if (lower === 'landscape' || lower.startsWith('landscape-')) return 'landscape';
  return null;
}