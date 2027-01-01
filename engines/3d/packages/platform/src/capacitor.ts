// Capacitor 原生桥驱动（0.11.0）：只通过运行时 window.Capacitor / Plugins 访问原生插件，
// 不把 @capacitor/core 打进 Web 包；插件缺失、被拒绝或抛错时全部静默降级并记入 stats.errors。
// 约定：Web 侧依旧零运行时依赖（仅 three），原生壳依赖只存在于独立的 platforms/capacitor 子工程。

export type NativePlatformName = 'android' | 'ios' | 'web';

export type NativeHapticCue = 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error' | 'selection';

export interface NativeListenerHandle {
  remove?: () => Promise<void> | void;
}

export interface CapacitorPluginLike {
  addListener?: (eventName: string, listener: (data?: unknown) => void) => Promise<NativeListenerHandle> | NativeListenerHandle;
  [method: string]: unknown;
}

export interface CapacitorBridgeLike {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: Record<string, unknown>;
}

export interface CapacitorStatusBarSpec {
  color: string;
  darkText: boolean;
}

export interface CapacitorStats {
  statusBar: number;
  splash: number;
  haptics: number;
  backListeners: number;
  appStateListeners: number;
  exitApp: number;
  errors: number;
  lastHaptic: string | null;
  lastStatusBar: CapacitorStatusBarSpec | null;
}

export interface CapacitorResolution {
  bridge: CapacitorBridgeLike | null;
  native: boolean;
  platform: NativePlatformName;
}

/** 从 window（或注入对象）解析 Capacitor 桥；只有 isNativePlatform() === true 才视为原生壳。 */
export function resolveCapacitor(source: unknown): CapacitorResolution {
  const cap = source && typeof source === 'object' ? (source as { Capacitor?: unknown }).Capacitor : undefined;
  if (!cap || typeof cap !== 'object') return { bridge: null, native: false, platform: 'web' };
  const bridge = cap as CapacitorBridgeLike;
  let native = false;
  try {
    native = typeof bridge.isNativePlatform === 'function' && bridge.isNativePlatform() === true;
  } catch {
    native = false;
  }
  if (!native) return { bridge: null, native: false, platform: 'web' };
  let platform: NativePlatformName = 'web';
  try {
    const raw = typeof bridge.getPlatform === 'function' ? String(bridge.getPlatform()) : '';
    platform = raw === 'android' || raw === 'ios' ? raw : 'web';
  } catch {
    platform = 'web';
  }
  return { bridge, native: true, platform };
}

/** 与 @games3d/ui HAPTIC_PATTERNS 同表：把 Web 震动节拍映射成 Capacitor Haptics 语义 cue。 */
export const HAPTIC_CUE_BY_PATTERN: ReadonlyArray<readonly [readonly number[], NativeHapticCue]> = [
  [[6], 'selection'],
  [[10], 'light'],
  [[22], 'medium'],
  [[38], 'heavy'],
  [[12, 40, 18], 'success'],
  [[25, 50, 25], 'warning'],
  [[45, 30, 45, 30, 60], 'error'],
];

export function hapticCueForPattern(pattern: readonly number[]): NativeHapticCue {
  for (const [candidate, cue] of HAPTIC_CUE_BY_PATTERN) {
    if (candidate.length === pattern.length && candidate.every((v, i) => v === pattern[i])) return cue;
  }
  const longest = pattern.length ? Math.max(...pattern) : 0;
  return longest <= 12 ? 'light' : longest <= 30 ? 'medium' : 'heavy';
}

/** #rrggbb 是否偏亮（相对亮度 > 0.5）→ 状态栏需用深色文字 */
export function isLightHexColor(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return false;
  const n = parseInt(m[1] as string, 16);
  const channel = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const r = channel(((n >> 16) & 255) / 255);
  const g = channel(((n >> 8) & 255) / 255);
  const b = channel((n & 255) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5;
}

const IMPACT_STYLE: Record<'light' | 'medium' | 'heavy', string> = {
  light: 'LIGHT',
  medium: 'MEDIUM',
  heavy: 'HEAVY',
};

const NOTIFICATION_TYPE: Record<'success' | 'warning' | 'error', string> = {
  success: 'SUCCESS',
  warning: 'WARNING',
  error: 'ERROR',
};

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return !!value && (typeof value === 'object' || typeof value === 'function') && typeof (value as PromiseLike<unknown>).then === 'function';
}

/**
 * Capacitor 原生桥门面：StatusBar / SplashScreen / App / Haptics。
 * 所有方法同步返回 boolean（是否已派发），异步失败只记 errors，不抛异常。
 */
export class CapacitorNative {
  readonly platform: NativePlatformName;
  private readonly bridge: CapacitorBridgeLike;
  private readonly stats: CapacitorStats = {
    statusBar: 0,
    splash: 0,
    haptics: 0,
    backListeners: 0,
    appStateListeners: 0,
    exitApp: 0,
    errors: 0,
    lastHaptic: null,
    lastStatusBar: null,
  };
  private readonly handles: NativeListenerHandle[] = [];
  private disposed = false;

  constructor(bridge: CapacitorBridgeLike, platform: NativePlatformName = 'web') {
    this.bridge = bridge;
    this.platform = platform;
  }

  snapshot(): CapacitorStats {
    return { ...this.stats, lastStatusBar: this.stats.lastStatusBar ? { ...this.stats.lastStatusBar } : null };
  }

  plugin(name: string): CapacitorPluginLike | null {
    try {
      const plugins = this.bridge.Plugins;
      if (!plugins || typeof plugins !== 'object') return null;
      const plugin = plugins[name];
      return plugin && typeof plugin === 'object' ? (plugin as CapacitorPluginLike) : null;
    } catch {
      return null;
    }
  }

  has(pluginName: string, method: string): boolean {
    const plugin = this.plugin(pluginName);
    return !!plugin && typeof plugin[method] === 'function';
  }

  private dispatch(pluginName: string, method: string, arg?: Record<string, unknown>): boolean {
    if (this.disposed) return false;
    const plugin = this.plugin(pluginName);
    const fn = plugin?.[method];
    if (!plugin || typeof fn !== 'function') return false;
    try {
      const result = (fn as (this: CapacitorPluginLike, options?: Record<string, unknown>) => unknown).call(plugin, arg);
      if (isThenable(result)) {
        result.then(undefined, () => {
          this.stats.errors += 1;
        });
      }
      return true;
    } catch {
      this.stats.errors += 1;
      return false;
    }
  }

  /** 沉浸式状态栏：实心主题色背景 + 按背景亮度自动选深/浅文字（Capacitor Style.DARK = 浅色字）。 */
  setStatusBar(spec: CapacitorStatusBarSpec): boolean {
    if (!spec.color) return false;
    const overlays = this.dispatch('StatusBar', 'setOverlaysWebView', { overlay: false });
    const bg = this.dispatch('StatusBar', 'setBackgroundColor', { color: spec.color });
    const style = this.dispatch('StatusBar', 'setStyle', { style: spec.darkText ? 'LIGHT' : 'DARK' });
    const ok = overlays || bg || style;
    if (ok) {
      this.stats.statusBar += 1;
      this.stats.lastStatusBar = { color: spec.color, darkText: spec.darkText };
    }
    return ok;
  }

  hideSplash(): boolean {
    const ok = this.dispatch('SplashScreen', 'hide', { fadeOutDuration: 180 });
    if (ok) this.stats.splash += 1;
    return ok;
  }

  haptic(cue: NativeHapticCue, pattern: readonly number[] = []): boolean {
    let ok = false;
    if (cue === 'selection') {
      ok = this.dispatch('Haptics', 'selectionChanged');
    } else if (cue === 'success' || cue === 'warning' || cue === 'error') {
      ok = this.dispatch('Haptics', 'notification', { type: NOTIFICATION_TYPE[cue] });
    } else {
      ok = this.dispatch('Haptics', 'impact', { style: IMPACT_STYLE[cue] });
    }
    if (ok) {
      this.stats.haptics += 1;
      this.stats.lastHaptic = cue;
    } else if (pattern.length) {
      this.stats.lastHaptic = null;
    }
    return ok;
  }

  private listen(
    pluginName: string,
    eventName: string,
    listener: (data: unknown) => void,
    onHandle?: () => void,
  ): (() => void) | null {
    if (this.disposed) return null;
    const plugin = this.plugin(pluginName);
    if (!plugin || typeof plugin.addListener !== 'function') return null;
    let disposed = false;
    let handle: NativeListenerHandle | null = null;
    try {
      const result = plugin.addListener(eventName, (data?: unknown) => {
        if (!disposed) listener(data);
      });
      if (isThenable(result)) {
        result.then(
          (h) => {
            const resolved = h as NativeListenerHandle | null | undefined;
            if (!resolved) return;
            if (disposed) {
              void Promise.resolve(resolved.remove?.()).catch(() => undefined);
            } else {
              handle = resolved;
              this.handles.push(resolved);
            }
          },
          () => {
            this.stats.errors += 1;
          },
        );
      } else if (result && typeof result === 'object') {
        handle = result as NativeListenerHandle;
        this.handles.push(handle);
      }
    } catch {
      this.stats.errors += 1;
      return null;
    }
    onHandle?.();
    return () => {
      disposed = true;
      if (handle) {
        try {
          const r = handle.remove?.();
          if (isThenable(r)) r.then(undefined, () => undefined);
        } catch {
          /* ignore */
        }
      }
    };
  }

  /** 原生返回键：handler 返回 true 才退出 App；无 App 插件返回 null（调用方回退 history 拦截）。 */
  onBack(handler: () => boolean | void): (() => void) | null {
    const off = this.listen('App', 'backButton', () => {
      let allow = false;
      try {
        allow = handler() === true;
      } catch {
        allow = false;
      }
      if (allow) this.exitApp();
    });
    if (off) this.stats.backListeners += 1;
    return off;
  }

  /** 原生前后台切换：与 Web 的 visibilitychange 同语义。 */
  onAppStateChange(listener: (active: boolean) => void): (() => void) | null {
    const off = this.listen('App', 'appStateChange', (data) => {
      const active = !(data && typeof data === 'object' && (data as { isActive?: unknown }).isActive === false);
      listener(active);
    });
    if (off) this.stats.appStateListeners += 1;
    return off;
  }

  exitApp(): boolean {
    const ok = this.dispatch('App', 'exitApp');
    if (ok) this.stats.exitApp += 1;
    return ok;
  }

  dispose(): void {
    this.disposed = true;
    for (const h of this.handles.splice(0)) {
      try {
        const r = h.remove?.();
        if (isThenable(r)) r.then(undefined, () => undefined);
      } catch {
        /* ignore */
      }
    }
  }
}