// WebPlatform：把浏览器平台能力汇总成一个门面；所有方法在能力缺失 / 被拒绝时都静默降级返回 false。
// 0.11.0：同一门面内自动探测 Capacitor 原生桥（window.Capacitor，不引入 npm 运行时依赖）：
//   kind='capacitor' 时返回键走 App.backButton、触觉走 Haptics、状态栏走 StatusBar、启动屏走 SplashScreen、前后台走 appStateChange；
//   原生壳内不注册 Service Worker（资源在本地包内）；Web 路径行为与 0.8.0 完全一致。

import {
  detectCapabilities,
  type CapabilityEnv,
  type PlatformCapabilities,
} from './capabilities.js';
import {
  BackInterceptor,
  FullscreenController,
  OrientationController,
  WakeLockController,
} from './controllers.js';
import {
  CapacitorNative,
  hapticCueForPattern,
  isLightHexColor,
  resolveCapacitor,
  type CapacitorStats,
  type NativeHapticCue,
  type NativePlatformName,
} from './capacitor.js';
import {
  registerServiceWorker,
  validateManifestFields,
  type ManifestValidation,
  type ServiceWorkerContainerLike,
  type ServiceWorkerRegisterResult,
} from './pwa.js';
import { SafeStorage } from './storage.js';

export type PlatformKind = 'web' | 'capacitor';

export class WebPlatform {
  readonly capabilities: PlatformCapabilities;
  readonly fullscreen: FullscreenController;
  readonly orientation: OrientationController;
  readonly wakeLock: WakeLockController;
  readonly storage: SafeStorage;
  /** 0.11.0：Capacitor 原生桥（Web 浏览器里为 null） */
  readonly native: CapacitorNative | null;
  readonly kind: PlatformKind;
  readonly nativePlatform: NativePlatformName;
  private backInterceptor: BackInterceptor | null = null;
  private disposeVisibility: (() => void) | null = null;

  constructor(env?: CapabilityEnv) {
    this.capabilities = detectCapabilities(env);
    const source = env && 'capacitor' in env
      ? { Capacitor: env.capacitor }
      : (typeof window !== 'undefined' ? window : undefined);
    const resolved = resolveCapacitor(source);
    this.native = resolved.native && resolved.bridge ? new CapacitorNative(resolved.bridge, resolved.platform) : null;
    this.kind = this.native ? 'capacitor' : 'web';
    this.nativePlatform = this.native ? resolved.platform : 'web';
    this.fullscreen = new FullscreenController();
    this.orientation = new OrientationController();
    this.wakeLock = new WakeLockController();
    let storageDriver: Storage | null = null;
    try {
      storageDriver = typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
      storageDriver = null;
    }
    this.storage = new SafeStorage(storageDriver);
    if (typeof document !== 'undefined') {
      const onVisibility = (): void => {
        if (document.visibilityState === 'visible') void this.wakeLock.handleVisibility(true);
      };
      document.addEventListener('visibilitychange', onVisibility);
      this.disposeVisibility = () => document.removeEventListener('visibilitychange', onVisibility);
    }
  }

  /** 是否运行在 Capacitor 原生壳（Android / iOS）里 */
  get isNative(): boolean {
    return this.native !== null;
  }

  get isStandalone(): boolean {
    return this.isNative || this.capabilities.standalone;
  }

  /** 把平台状态写到 App 根节点：data-native / data-native-platform / data-standalone，并同步状态栏主题色。 */
  attachToApp(appEl: HTMLElement, doc?: Document): void {
    appEl.dataset.native = this.isNative ? '1' : '0';
    appEl.dataset.nativePlatform = this.nativePlatform;
    appEl.dataset.standalone = this.isStandalone ? '1' : '0';
    this.syncStatusBarFromDocument(doc);
  }

  /** 以 meta[name=theme-color] 为唯一主题色来源同步原生状态栏（Web 上是无操作）。 */
  syncStatusBarFromDocument(doc?: Document): boolean {
    const d = doc ?? (typeof document !== 'undefined' ? document : undefined);
    if (!d) return false;
    const meta = d.querySelector('meta[name="theme-color"]');
    const color = meta?.getAttribute('content')?.trim() ?? '';
    if (!color) return false;
    return this.setStatusBar(color);
  }

  /** 设置原生状态栏：背景色 + 按亮度自动选深/浅文字（Web 返回 false）。 */
  setStatusBar(color: string, darkText?: boolean): boolean {
    if (!this.native) return false;
    return this.native.setStatusBar({ color, darkText: darkText ?? isLightHexColor(color) });
  }

  /** 隐藏原生启动屏（应用就绪后调用；Web 返回 false）。 */
  hideSplash(): boolean {
    return this.native ? this.native.hideSplash() : false;
  }

  /** 原生桥调用计数（探针 / 调试用；Web 返回 null）。 */
  nativeStats(): CapacitorStats | null {
    return this.native ? this.native.snapshot() : null;
  }

  async enterFullscreen(target?: HTMLElement): Promise<boolean> {
    return this.fullscreen.enter(target);
  }

  async exitFullscreen(): Promise<boolean> {
    return this.fullscreen.exit();
  }

  async toggleFullscreen(target?: HTMLElement): Promise<boolean> {
    return this.fullscreen.toggle(target);
  }

  async lockOrientation(type: 'portrait' | 'landscape' = 'portrait'): Promise<boolean> {
    return this.orientation.lock(type);
  }

  unlockOrientation(): void {
    this.orientation.unlock();
  }

  async acquireWakeLock(): Promise<boolean> {
    return this.wakeLock.acquire();
  }

  async releaseWakeLock(): Promise<void> {
    await this.wakeLock.release();
  }

  /**
   * 拦截返回键 / 返回手势；返回一个解除拦截的函数。
   * 原生壳：走 Capacitor App.backButton（handler 返回 true 才退出 App）；Web：history guard。
   */
  interceptBack(handler: () => boolean | void): () => void {
    if (this.native) {
      const off = this.native.onBack(handler);
      if (off) return off;
    }
    if (typeof window === 'undefined') return () => undefined;
    this.backInterceptor?.disable();
    const interceptor = new BackInterceptor(window.history, window);
    this.backInterceptor = interceptor;
    interceptor.enable(handler);
    return () => {
      interceptor.disable();
      if (this.backInterceptor === interceptor) this.backInterceptor = null;
    };
  }

  /** 前后台切换订阅：原生壳走 App.appStateChange，Web 走 visibilitychange；回调参数 true=前台。 */
  onAppStateChange(listener: (active: boolean) => void): () => void {
    if (this.native) {
      const off = this.native.onAppStateChange(listener);
      if (off) return off;
    }
    if (typeof document === 'undefined') return () => undefined;
    const onVisibility = (): void => listener(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }

  async registerServiceWorker(url = '/sw.js', scope = '/'): Promise<ServiceWorkerRegisterResult> {
    if (this.isNative) return { registered: false, reason: 'native' };
    const container = typeof navigator !== 'undefined' && 'serviceWorker' in navigator
      ? (navigator.serviceWorker as unknown as ServiceWorkerContainerLike)
      : undefined;
    return registerServiceWorker(container, url, scope);
  }

  validateManifest(manifest: Record<string, unknown>): ManifestValidation {
    return validateManifestFields(manifest);
  }

  /**
   * 触觉反馈：Web → navigator.vibrate（无用户手势 / 不支持返回 false）；
   * 原生壳 → 按节拍映射 Capacitor Haptics 语义 cue（light/medium/heavy/selection/success/warning/error）。
   */
  vibrate(pattern: number | number[]): boolean {
    const arr = typeof pattern === 'number' ? [pattern] : [...pattern];
    if (this.native && this.native.haptic(hapticCueForPattern(arr), arr)) return true;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    const activation = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation;
    if (activation && activation.hasBeenActive === false) return false;
    try {
      return navigator.vibrate(pattern);
    } catch {
      return false;
    }
  }

  /** 语义触觉 cue（Apps 的 Haptics 驱动可直接调用）：原生走插件，Web 回退到震动节拍。 */
  performHaptic(cue: NativeHapticCue, pattern: readonly number[] = [10]): boolean {
    if (this.native && this.native.haptic(cue, pattern)) return true;
    return this.vibrate([...pattern]);
  }

  dispose(): void {
    this.disposeVisibility?.();
    this.disposeVisibility = null;
    this.backInterceptor?.disable();
    this.backInterceptor = null;
    this.fullscreen.dispose();
    this.orientation.unlock();
    void this.wakeLock.dispose();
    this.native?.dispose();
  }
}

/** 0.11.0 推荐入口：自动选择 Capacitor 原生驱动或 Web 驱动（当前两者共用 WebPlatform 门面）。 */
export function createPlatform(env?: CapabilityEnv): WebPlatform {
  return new WebPlatform(env);
}