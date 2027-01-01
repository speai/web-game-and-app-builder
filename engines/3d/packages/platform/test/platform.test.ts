import { describe, expect, it } from 'vitest';
import {
  BackInterceptor,
  BASELINE_PWA_MANIFEST,
  OrientationController,
  SafeStorage,
  WakeLockController,
  createMemoryStorage,
  detectCapabilities,
  isStandaloneMode,
  normalizeOrientation,
  registerServiceWorker,
  validateManifestFields,
  type BackEventTargetLike,
  type BackHistoryLike,
  type CapabilityEnv,
  type WakeLockLike,
  type WakeLockSentinelLike,
} from '@games3d/platform';

describe('detectCapabilities', () => {
  const fullEnv: CapabilityEnv = {
    document: { fullscreenEnabled: true, documentElement: { requestFullscreen: () => undefined } },
    navigator: { wakeLock: { request: () => undefined }, vibrate: () => true, serviceWorker: {}, maxTouchPoints: 5 },
    screen: { orientation: { lock: () => undefined } },
    matchMedia: (query) => ({ matches: query.includes('coarse') }),
  };

  it('reports every capability true in a fully featured env', () => {
    expect(detectCapabilities(fullEnv)).toEqual({
      fullscreen: true,
      orientationLock: true,
      wakeLock: true,
      vibrate: true,
      serviceWorker: true,
      standalone: false,
      touch: true,
    });
  });

  it('reports everything false in an empty env', () => {
    expect(detectCapabilities({})).toEqual({
      fullscreen: false,
      orientationLock: false,
      wakeLock: false,
      vibrate: false,
      serviceWorker: false,
      standalone: false,
      touch: false,
    });
  });

  it('detects standalone via display-mode matchMedia or iOS navigator.standalone', () => {
    expect(isStandaloneMode({ matchMedia: (q) => ({ matches: q.includes('standalone') }) })).toBe(true);
    expect(isStandaloneMode({ matchMedia: () => ({ matches: false }), navigator: { standalone: true } })).toBe(true);
    expect(isStandaloneMode({})).toBe(false);
  });

  it('normalizes orientation strings', () => {
    expect(normalizeOrientation('portrait')).toBe('portrait');
    expect(normalizeOrientation('portrait-primary')).toBe('portrait');
    expect(normalizeOrientation('Landscape')).toBe('landscape');
    expect(normalizeOrientation('landscape-secondary')).toBe('landscape');
    expect(normalizeOrientation('sideways')).toBeNull();
  });
});

describe('SafeStorage', () => {
  it('reads, writes, removes and round-trips JSON with a prefix', () => {
    const storage = new SafeStorage(createMemoryStorage(), 'p:');
    expect(storage.isPersistent).toBe(true);
    expect(storage.getString('a')).toBeNull();
    expect(storage.setString('a', '1')).toBe(true);
    expect(storage.getString('a')).toBe('1');
    expect(storage.setJson('cfg', { x: 1 })).toBe(true);
    expect(storage.getJson('cfg', { x: 0 })).toEqual({ x: 1 });
    storage.remove('a');
    expect(storage.getString('a')).toBeNull();
  });

  it('falls back when JSON is corrupt', () => {
    const driver = createMemoryStorage();
    driver.setItem('k:bad', '{not json');
    const storage = new SafeStorage(driver, 'k:');
    expect(storage.getJson('bad', { ok: true })).toEqual({ ok: true });
  });

  it('degrades when storage throws (private mode / quota)', () => {
    const driver = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('quota'); },
      removeItem: () => { throw new Error('blocked'); },
    };
    const storage = new SafeStorage(driver);
    expect(storage.isPersistent).toBe(false);
    expect(storage.getString('a')).toBeNull();
    expect(storage.setString('a', '1')).toBe(false);
    expect(() => storage.remove('a')).not.toThrow();
    expect(storage.getJson('a', 5)).toBe(5);
  });

  it('uses an in-memory fallback when no driver is provided', () => {
    const storage = new SafeStorage(null);
    expect(storage.setString('x', 'y')).toBe(true);
    expect(storage.getString('x')).toBe('y');
  });
});

function makeFakeDoc(options: { enabled?: boolean; request?: () => Promise<void>; exit?: () => Promise<void> } = {}) {
  const listeners = new Map<string, Set<() => void>>();
  const doc = {
    fullscreenEnabled: options.enabled ?? true,
    fullscreenElement: null as Element | null,
    documentElement: { requestFullscreen: options.request ?? (async () => { doc.fullscreenElement = doc.documentElement as unknown as Element; }) },
    exitFullscreen: options.exit ?? (async () => { doc.fullscreenElement = null; }),
    addEventListener: (type: string, listener: () => void) => { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type)?.add(listener); },
    removeEventListener: (type: string, listener: () => void) => { listeners.get(type)?.delete(listener); },
    emit: (type: string) => { for (const l of listeners.get(type) ?? []) l(); },
  };
  return doc;
}

describe('FullscreenController / OrientationController / WakeLockController', () => {
  it('enters, notifies, exits and toggles fullscreen', async () => {
    const { FullscreenController } = await import('@games3d/platform');
    const doc = makeFakeDoc();
    const controller = new FullscreenController(doc as never);
    expect(controller.isSupported).toBe(true);
    const seen: boolean[] = [];
    const off = controller.subscribe((v) => seen.push(v));
    expect(await controller.enter()).toBe(true);
    expect(controller.isFullscreen).toBe(true);
    doc.emit('fullscreenchange');
    expect(seen).toEqual([true]);
    expect(await controller.toggle()).toBe(true);
    expect(controller.isFullscreen).toBe(false);
    off();
    controller.dispose();
  });

  it('degrades gracefully when fullscreen is unsupported or rejected', async () => {
    const { FullscreenController } = await import('@games3d/platform');
    const unsupported = new FullscreenController(makeFakeDoc({ enabled: false }) as never);
    expect(unsupported.isSupported).toBe(false);
    expect(await unsupported.enter()).toBe(false);
    expect(await unsupported.exit()).toBe(false);
    const rejecting = new FullscreenController(makeFakeDoc({ request: async () => { throw new Error('NotAllowedError'); } }) as never);
    expect(await rejecting.enter()).toBe(false);
  });

  it('locks and unlocks orientation, returning false on rejection', async () => {
    const locked: string[] = [];
    let unlocked = false;
    const ok = new OrientationController({ lock: async (o) => { locked.push(o); }, unlock: () => { unlocked = true; } });
    expect(ok.isSupported).toBe(true);
    expect(await ok.lock('landscape-primary')).toBe(true);
    expect(locked).toEqual(['landscape']);
    ok.unlock();
    expect(unlocked).toBe(true);
    const failing = new OrientationController({ lock: async () => { throw new Error('no'); } });
    expect(await failing.lock()).toBe(false);
    expect(await new OrientationController(null).lock()).toBe(false);
  });

  it('acquires, re-acquires on visibility, and releases a wake lock', async () => {
    let requests = 0;
    let releases = 0;
    const sentinel: WakeLockSentinelLike = {
      released: false,
      release: async () => { sentinel.released = true; releases += 1; },
      addEventListener: () => undefined,
    };
    const lock: WakeLockLike = { request: async () => { requests += 1; sentinel.released = false; return sentinel; } };
    const controller = new WakeLockController(lock);
    expect(controller.isSupported).toBe(true);
    expect(await controller.acquire()).toBe(true);
    expect(controller.isActive).toBe(true);
    expect(await controller.acquire()).toBe(true); // already active
    expect(requests).toBe(1);
    await controller.release();
    expect(releases).toBe(1);
    expect(controller.isActive).toBe(false);
    expect(controller.isWanted).toBe(false);
    expect(await controller.handleVisibility(false)).toBe(false);
    // 重新申请后，模拟浏览器在切后台时自动释放 sentinel，再回前台应自动重申请
    expect(await controller.acquire()).toBe(true);
    expect(requests).toBe(2);
    sentinel.released = true;
    expect(controller.isActive).toBe(false);
    expect(await controller.handleVisibility(true)).toBe(true);
    expect(requests).toBe(3);
    await controller.dispose();
  });

  it('degrades when wake lock is unsupported or rejects', async () => {
    expect(await new WakeLockController(null).acquire()).toBe(false);
    const rejecting = new WakeLockController({ request: async () => { throw new Error('denied'); } });
    expect(await rejecting.acquire()).toBe(false);
    expect(rejecting.isActive).toBe(false);
  });
});

describe('BackInterceptor', () => {
  function setup() {
    const pushes: unknown[] = [];
    const listeners = new Set<() => void>();
    const history: BackHistoryLike = { pushState: (data) => { pushes.push(data); } };
    const target: BackEventTargetLike = {
      addEventListener: (type, listener) => { if (type === 'popstate') listeners.add(listener); },
      removeEventListener: (type, listener) => { if (type === 'popstate') listeners.delete(listener); },
    };
    const firePop = () => { for (const l of [...listeners]) l(); };
    return { pushes, listeners, history, target, firePop };
  }

  it('pushes a guard state, consumes back presses and re-arms', () => {
    const { pushes, listeners, history, target, firePop } = setup();
    let calls = 0;
    const interceptor = new BackInterceptor(history, target);
    interceptor.enable(() => { calls += 1; });
    expect(pushes).toHaveLength(1);
    expect(listeners.size).toBe(1);
    firePop();
    expect(calls).toBe(1);
    expect(pushes).toHaveLength(2);
    expect(interceptor.isActive).toBe(true);
    firePop();
    expect(calls).toBe(2);
    expect(pushes).toHaveLength(3);
  });

  it('releases the guard when the handler returns true', () => {
    const { pushes, listeners, history, target, firePop } = setup();
    const interceptor = new BackInterceptor(history, target);
    interceptor.enable(() => true);
    firePop();
    expect(pushes).toHaveLength(1);
    expect(listeners.size).toBe(0);
    expect(interceptor.isActive).toBe(false);
  });

  it('treats handler exceptions as consume and supports disable', () => {
    const { pushes, listeners, history, target, firePop } = setup();
    const interceptor = new BackInterceptor(history, target);
    interceptor.enable(() => { throw new Error('boom'); });
    firePop();
    expect(pushes).toHaveLength(2);
    interceptor.disable();
    expect(listeners.size).toBe(0);
    expect(interceptor.isActive).toBe(false);
  });
});

describe('PWA manifest validation', () => {
  it('accepts the baseline manifest', () => {
    const result = validateManifestFields(BASELINE_PWA_MANIFEST as unknown as Record<string, unknown>);
    expect(result).toEqual({ ok: true, errors: [], warnings: [] });
  });

  it('reports missing fields, bad display/colors and missing icon sizes', () => {
    const result = validateManifestFields({
      name: '',
      display: 'browser',
      orientation: 'diagonal',
      background_color: 'navy',
      theme_color: '#fff',
      icons: [{ src: 'a.svg', sizes: '64x64', type: 'image/svg+xml' }],
    });
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(8);
    expect(result.errors.some((e) => e.includes('short_name'))).toBe(true);
    expect(result.errors.some((e) => e.includes('192x192'))).toBe(true);
    expect(result.errors.some((e) => e.includes('512x512'))).toBe(true);
    expect(result.errors.some((e) => e.includes('image/png'))).toBe(true);
  });

  it('warns when no maskable icon or scope is provided', () => {
    const result = validateManifestFields({
      id: 'x',
      name: 'X',
      short_name: 'X',
      start_url: './',
      display: 'standalone',
      orientation: 'any',
      background_color: '#000000',
      theme_color: '#111111',
      icons: [
        { src: 'a.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: 'b.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.warnings.some((w) => w.includes('maskable'))).toBe(true);
    expect(result.warnings.some((w) => w.includes('scope'))).toBe(true);
  });

  it('registers service workers and degrades when unsupported or rejected', async () => {
    expect(await registerServiceWorker(undefined)).toEqual({ registered: false, reason: 'unsupported' });
    const calls: Array<[string, unknown]> = [];
    const fakeReg = { waiting: null, active: null, installing: null };
    const ok = await registerServiceWorker({ register: async (url, opts) => { calls.push([url, opts]); return fakeReg; } }, '/sw.js', '/app/');
    expect(ok.registered).toBe(true);
    expect(ok.registration).toBe(fakeReg);
    expect(calls).toEqual([['/sw.js', { scope: '/app/' }]]);
    const failed = await registerServiceWorker({ register: async () => { throw new Error('404'); } });
    expect(failed).toEqual({ registered: false, reason: '404' });
  });
});

// ---------------------------------------------------------------------------
// 0.11.0：Capacitor 原生桥 + AppFeel 纯函数
// ---------------------------------------------------------------------------

function makeFakeCapacitor(platform: string, withPlugins = true) {
  const calls: Array<{ plugin: string; method: string; arg?: unknown }> = [];
  const listeners: Array<{ plugin: string; event: string; cb: (data?: unknown) => void; removed: boolean }> = [];
  const mk = (plugin: string, methods: string[]) => {
    const obj: Record<string, unknown> = {};
    for (const m of methods) {
      obj[m] = (arg?: unknown) => {
        calls.push({ plugin, method: m, arg });
        return Promise.resolve({ ok: true });
      };
    }
    obj.addListener = (event: string, cb: (data?: unknown) => void) => {
      const entry = { plugin, event, cb, removed: false };
      listeners.push(entry);
      calls.push({ plugin, method: `addListener:${event}` });
      return Promise.resolve({ remove: async () => { entry.removed = true; } });
    };
    return obj;
  };
  const bridge = {
    isNativePlatform: () => true,
    getPlatform: () => platform,
    Plugins: withPlugins
      ? {
          StatusBar: mk('StatusBar', ['setStyle', 'setBackgroundColor', 'setOverlaysWebView']),
          SplashScreen: mk('SplashScreen', ['hide']),
          Haptics: mk('Haptics', ['impact', 'notification', 'selectionChanged']),
          App: mk('App', ['exitApp']),
        }
      : {},
  };
  return { bridge, calls, listeners };
}

describe('Capacitor bridge resolution & helpers', () => {
  it('resolves only native bridges and normalizes platform names', async () => {
    const { resolveCapacitor } = await import('@games3d/platform');
    expect(resolveCapacitor(undefined)).toEqual({ bridge: null, native: false, platform: 'web' });
    expect(resolveCapacitor({})).toEqual({ bridge: null, native: false, platform: 'web' });
    const webBridge = { isNativePlatform: () => false, getPlatform: () => 'web', Plugins: {} };
    expect(resolveCapacitor({ Capacitor: webBridge })).toEqual({ bridge: null, native: false, platform: 'web' });
    const android = makeFakeCapacitor('android');
    const res = resolveCapacitor({ Capacitor: android.bridge });
    expect(res.native).toBe(true);
    expect(res.platform).toBe('android');
    expect(res.bridge).toBe(android.bridge);
    expect(resolveCapacitor({ Capacitor: { isNativePlatform: () => { throw new Error('boom'); } } }).native).toBe(false);
    expect(resolveCapacitor({ Capacitor: { isNativePlatform: () => true, getPlatform: () => 'harmony' } }).platform).toBe('web');
  });

  it('maps haptic patterns to semantic Capacitor cues', async () => {
    const { hapticCueForPattern } = await import('@games3d/platform');
    expect(hapticCueForPattern([6])).toBe('selection');
    expect(hapticCueForPattern([10])).toBe('light');
    expect(hapticCueForPattern([22])).toBe('medium');
    expect(hapticCueForPattern([38])).toBe('heavy');
    expect(hapticCueForPattern([12, 40, 18])).toBe('success');
    expect(hapticCueForPattern([25, 50, 25])).toBe('warning');
    expect(hapticCueForPattern([45, 30, 45, 30, 60])).toBe('error');
    expect(hapticCueForPattern([15])).toBe('medium');
    expect(hapticCueForPattern([90])).toBe('heavy');
    expect(hapticCueForPattern([])).toBe('light');
  });

  it('detects light vs dark background colors for status bar text', async () => {
    const { isLightHexColor } = await import('@games3d/platform');
    expect(isLightHexColor('#fbf5e9')).toBe(true);
    expect(isLightHexColor('#ffffff')).toBe(true);
    expect(isLightHexColor('#070b18')).toBe(false);
    expect(isLightHexColor('#101528')).toBe(false);
    expect(isLightHexColor('not-a-color')).toBe(false);
  });
});

describe('CapacitorNative driver', () => {
  it('dispatches status bar, splash, haptics, back and app-state to Capacitor plugins', async () => {
    const { CapacitorNative } = await import('@games3d/platform');
    const fake = makeFakeCapacitor('ios');
    const native = new CapacitorNative(fake.bridge, 'ios');
    const tick = () => new Promise((r) => setTimeout(r, 0));

    expect(native.platform).toBe('ios');
    expect(native.has('StatusBar', 'setStyle')).toBe(true);
    expect(native.has('Nope', 'x')).toBe(false);
    expect(native.setStatusBar({ color: '#070b18', darkText: false })).toBe(true);
    expect(native.setStatusBar({ color: '#fbf5e9', darkText: true })).toBe(true);
    const styles = fake.calls.filter((c) => c.plugin === 'StatusBar' && c.method === 'setStyle').map((c) => (c.arg as { style: string }).style);
    expect(styles).toEqual(['DARK', 'LIGHT']);
    const bgs = fake.calls.filter((c) => c.method === 'setBackgroundColor').map((c) => (c.arg as { color: string }).color);
    expect(bgs).toEqual(['#070b18', '#fbf5e9']);

    expect(native.hideSplash()).toBe(true);
    expect(fake.calls.some((c) => c.plugin === 'SplashScreen' && c.method === 'hide')).toBe(true);

    expect(native.haptic('light')).toBe(true);
    expect(native.haptic('medium')).toBe(true);
    expect(native.haptic('heavy')).toBe(true);
    expect(native.haptic('success')).toBe(true);
    expect(native.haptic('warning')).toBe(true);
    expect(native.haptic('error')).toBe(true);
    expect(native.haptic('selection')).toBe(true);
    const hapticCalls = fake.calls.filter((c) => c.plugin === 'Haptics');
    expect(hapticCalls.map((c) => [c.method, c.arg])).toEqual([
      ['impact', { style: 'LIGHT' }],
      ['impact', { style: 'MEDIUM' }],
      ['impact', { style: 'HEAVY' }],
      ['notification', { type: 'SUCCESS' }],
      ['notification', { type: 'WARNING' }],
      ['notification', { type: 'ERROR' }],
      ['selectionChanged', undefined],
    ]);

    let allowBack = false;
    const seenState: boolean[] = [];
    const offBack = native.onBack(() => allowBack);
    const offState = native.onAppStateChange((active) => seenState.push(active));
    expect(offBack).not.toBeNull();
    expect(offState).not.toBeNull();
    await tick();
    const backEntry = fake.listeners.find((l) => l.event === 'backButton');
    const stateEntry = fake.listeners.find((l) => l.event === 'appStateChange');
    expect(backEntry).toBeDefined();
    backEntry?.cb();
    expect(fake.calls.some((c) => c.method === 'exitApp')).toBe(false);
    allowBack = true;
    backEntry?.cb();
    expect(fake.calls.some((c) => c.plugin === 'App' && c.method === 'exitApp')).toBe(true);
    stateEntry?.cb({ isActive: false });
    stateEntry?.cb({ isActive: true });
    expect(seenState).toEqual([false, true]);

    const snap = native.snapshot();
    expect(snap.statusBar).toBe(2);
    expect(snap.splash).toBe(1);
    expect(snap.haptics).toBe(7);
    expect(snap.backListeners).toBe(1);
    expect(snap.appStateListeners).toBe(1);
    expect(snap.lastHaptic).toBe('selection');
    expect(snap.lastStatusBar).toEqual({ color: '#fbf5e9', darkText: true });

    offBack?.();
    offState?.();
    await tick();
    expect(backEntry?.removed).toBe(true);
    expect(stateEntry?.removed).toBe(true);
    native.dispose();
  });

  it('degrades silently when plugins are missing or reject', async () => {
    const { CapacitorNative } = await import('@games3d/platform');
    const fake = makeFakeCapacitor('android', false);
    const native = new CapacitorNative(fake.bridge, 'android');
    expect(native.setStatusBar({ color: '#000000', darkText: false })).toBe(false);
    expect(native.hideSplash()).toBe(false);
    expect(native.haptic('light')).toBe(false);
    expect(native.exitApp()).toBe(false);
    expect(native.onBack(() => false)).toBeNull();
    expect(native.onAppStateChange(() => undefined)).toBeNull();
    expect(native.snapshot().errors).toBe(0);

    const rejecting = new CapacitorNative({
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: {
        StatusBar: { setStyle: () => Promise.reject(new Error('denied')), setBackgroundColor: () => { throw new Error('sync boom'); } },
      },
    }, 'android');
    // 已派发（返回 true），但插件拒绝/同步抛错都只记入 errors
    expect(rejecting.setStatusBar({ color: '#000000', darkText: false })).toBe(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(rejecting.snapshot().errors).toBeGreaterThanOrEqual(2);
    expect(rejecting.snapshot().statusBar).toBe(1);
    expect(() => rejecting.dispose()).not.toThrow();
  });
});

describe('WebPlatform with Capacitor bridge', () => {
  it('switches to native semantics when window.Capacitor is native', async () => {
    const { WebPlatform } = await import('@games3d/platform');
    const fake = makeFakeCapacitor('android');
    const platform = new WebPlatform({ capacitor: fake.bridge });
    expect(platform.kind).toBe('capacitor');
    expect(platform.isNative).toBe(true);
    expect(platform.isStandalone).toBe(true);
    expect(platform.nativePlatform).toBe('android');

    // 原生壳内不注册 SW
    expect(await platform.registerServiceWorker('./sw.js', './')).toEqual({ registered: false, reason: 'native' });
    // 触觉按节拍映射插件 cue
    expect(platform.vibrate([10])).toBe(true);
    expect(platform.vibrate([12, 40, 18])).toBe(true);
    expect(platform.vibrate([6])).toBe(true);
    const haptics = fake.calls.filter((c) => c.plugin === 'Haptics').map((c) => c.method);
    expect(haptics).toEqual(['impact', 'notification', 'selectionChanged']);
    // 状态栏 / 启动屏
    expect(platform.setStatusBar('#fbf5e9')).toBe(true);
    expect(fake.calls.find((c) => c.method === 'setStyle')?.arg).toEqual({ style: 'LIGHT' });
    expect(platform.setStatusBar('#070b18')).toBe(true);
    expect(fake.calls.filter((c) => c.method === 'setStyle')[1]?.arg).toEqual({ style: 'DARK' });
    expect(platform.hideSplash()).toBe(true);
    // 返回键走 App.backButton（不压 history）
    const off = platform.interceptBack(() => false);
    await new Promise((r) => setTimeout(r, 0));
    expect(fake.listeners.some((l) => l.event === 'backButton')).toBe(true);
    off();
    await new Promise((r) => setTimeout(r, 0));
    expect(fake.listeners.find((l) => l.event === 'backButton')?.removed).toBe(true);
    // 前后台：App.appStateChange
    const states: boolean[] = [];
    const offState = platform.onAppStateChange((a) => states.push(a));
    await new Promise((r) => setTimeout(r, 0));
    fake.listeners.find((l) => l.event === 'appStateChange')?.cb({ isActive: false });
    expect(states).toEqual([false]);
    offState();
    expect(platform.nativeStats()?.haptics).toBe(3);
    platform.dispose();
  });

  it('stays on web semantics when capacitor is absent or explicitly null', async () => {
    const { WebPlatform } = await import('@games3d/platform');
    const web = new WebPlatform({ capacitor: null });
    expect(web.kind).toBe('web');
    expect(web.isNative).toBe(false);
    expect(web.nativeStats()).toBeNull();
    expect(web.setStatusBar('#000000')).toBe(false);
    expect(web.hideSplash()).toBe(false);
    expect(web.vibrate([10])).toBe(false); // Node 环境没有 navigator.vibrate
    expect(await web.registerServiceWorker()).toEqual({ registered: false, reason: 'unsupported' });
    web.dispose();
  });
});

describe('AppFeel 2.0 helpers', () => {
  it('detects iOS / iPadOS devices for the manual Add-to-Home-Screen guide', async () => {
    const { isIosA2hsDevice } = await import('@games3d/platform');
    expect(isIosA2hsDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1', 5)).toBe(true);
    expect(isIosA2hsDevice('Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)', 5)).toBe(true);
    expect(isIosA2hsDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 5)).toBe(true);
    expect(isIosA2hsDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 0)).toBe(false);
    expect(isIosA2hsDevice('Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140.0 Mobile', 5)).toBe(false);
    expect(isIosA2hsDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/140.0', 0)).toBe(false);
  });

  it('provides matching zh / en label dictionaries', async () => {
    const { appFeelLabels } = await import('@games3d/platform');
    const zh = appFeelLabels('zh');
    const en = appFeelLabels('en');
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
    for (const value of Object.values(zh)) expect(value.length).toBeGreaterThan(0);
    for (const value of Object.values(en)) expect(value.length).toBeGreaterThan(0);
    expect(zh.a2hsTitle).toBe('安装到主屏幕');
    expect(en.updateAction).toBe('Update now');
  });

  it('returns an inert implementation on native hosts, static exports and SSR', async () => {
    const { createAppFeel } = await import('@games3d/platform');
    const { SafeStorage, createMemoryStorage } = await import('@games3d/platform');
    const storage = new SafeStorage(createMemoryStorage());
    const appEl = { dataset: {} as Record<string, string> } as unknown as HTMLElement;
    const nativePlatform = { isNative: true, isStandalone: true } as unknown as NeverPlatform;
    const inertNative = createAppFeel({ appEl, platform: nativePlatform as never, storage });
    expect(inertNative.enabled).toBe(false);
    expect(inertNative.state()).toEqual({ enabled: false, install: 'off', updatePending: false, prompt: null, a2hsDismissed: false });
    expect(await inertNative.promptInstall()).toBe('unavailable');
    expect(() => inertNative.applyUpdate()).not.toThrow();
    expect(() => inertNative.watchServiceWorker({ waiting: null })).not.toThrow();
    expect(() => inertNative.refresh()).not.toThrow();
    expect(() => inertNative.dispose()).not.toThrow();
    expect(appEl.dataset.afInstall).toBe('off');

    const webPlatform = { isNative: false, isStandalone: false } as unknown as NeverPlatform;
    const inertStatic = createAppFeel({ appEl, platform: webPlatform as never, storage, pwaAllowed: () => false });
    expect(inertStatic.enabled).toBe(false);
    expect(inertStatic.state().install).toBe('off');
  });
});

type NeverPlatform = import('@games3d/platform').WebPlatform;
