// 0.2.0 无头 Edge 冒烟页：在真实浏览器里验证
//   渲染：Stage3D 极高档建舞台 → 首帧非空 → GLB + KTX2 加载 → 三档画质切换 → 自动降档 → 外观切换 → dispose 计数回落
//   UI：6 主题 token 真实计算值 → Dialog 焦点陷阱 / Esc / 焦点归还 / aria-live → Chrome / HUD
//   平台：能力检测 / 全屏降级 / 返回拦截 / Wake Lock / 存储 / PWA manifest 校验
//   input / audio：真实浏览器键盘事件 → KeyboardInput 动作；AudioDirector 解锁与 duck
// 结果写到 window.__SMOKE_REPORT__；DOM 截屏就绪后由 CDP 调 window.__SMOKE_FINISH__() 做释放断言。

import '@games3d/ui/tokens.css';
import {
  ACESFilmicToneMapping,
  Box3,
  BoxGeometry,
  CircleGeometry,
  Color,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Texture,
  TorusGeometry,
  Vector3,
} from 'three';
import {
  AssetLoader3D,
  createStage3D,
  THEME_KEYS as RENDER_THEME_KEYS,
  type Stage3D,
  type StageStats,
} from '@games3d/render';
import {
  DialogController,
  GameChrome,
  Hud,
  THEME_KEYS,
  UI_THEMES,
  applyTheme,
  themeToCssVars,
} from '@games3d/ui';
import { WebPlatform } from '@games3d/platform';
import { KeyboardInput } from '@games3d/input';
import { AudioDirector, NoopAudioDriver } from '@games3d/audio';

interface SmokeCheck {
  name: string;
  ok: boolean;
  detail?: unknown;
}

interface SmokeReport {
  done: boolean;
  screenshotReady: boolean;
  ok: boolean;
  checks: SmokeCheck[];
  errors: string[];
  info: Record<string, unknown>;
}

declare global {
  interface Window {
    __SMOKE_REPORT__?: SmokeReport;
    __SMOKE_FINISH__?: () => Promise<void>;
  }
}

const report: SmokeReport = {
  done: false,
  screenshotReady: false,
  ok: false,
  checks: [],
  errors: [],
  info: {},
};
window.__SMOKE_REPORT__ = report;

window.addEventListener('error', (event) => {
  report.errors.push(`window.error: ${event.message}`);
});
window.addEventListener('unhandledrejection', (event) => {
  report.errors.push(`unhandledrejection: ${String(event.reason)}`);
});

function check(name: string, ok: boolean, detail?: unknown): boolean {
  report.checks.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) });
  return Boolean(ok);
}

function errorText(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(predicate: () => boolean, timeoutMs = 2000): Promise<boolean> {
  const start = performance.now();
  while (performance.now() - start < timeoutMs) {
    if (predicate()) return true;
    await sleep(20);
  }
  return predicate();
}

function waitFrames(count: number): Promise<void> {
  return new Promise((resolve) => {
    let left = count;
    const tick = (): void => {
      left -= 1;
      if (left <= 0) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

let stage: Stage3D | null = null;
let loader: AssetLoader3D | null = null;
let chrome: GameChrome | null = null;
let hud: Hud | null = null;
let dialog: DialogController | null = null;
let platform: WebPlatform | null = null;
let keyboard: KeyboardInput | null = null;
let audioDriver: NoopAudioDriver | null = null;
let audio: AudioDirector | null = null;
let frameStats: StageStats | null = null;
let textureTrackedCount = 0;

function activeCheckCount(): number {
  return report.checks.filter((c) => c.ok).length;
}

async function run(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) throw new Error('#app not found');
  const t0 = performance.now();

  // ------------------------------------------------------------------ 壳层 + 画布
  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  canvas.setAttribute('data-smoke-canvas', '1');
  app.append(canvas);

  let audioUnlockAttempts = 0;
  let fullscreenAttempts = 0;
  let fullscreenLastPromise: Promise<boolean> | null = null;
  chrome = new GameChrome({
    root: app,
    title: '霓虹展厅',
    tagline: '0.2.0 旗舰渲染底座 · 无头 Edge 冒烟',
    startLabel: '开始体验',
    onStart: () => {
      audioUnlockAttempts += 1;
      void audio?.unlock();
      void platform?.acquireWakeLock();
    },
    onFullscreen: () => {
      fullscreenAttempts += 1;
      fullscreenLastPromise = platform ? platform.toggleFullscreen(chrome?.root) : Promise.resolve(false);
    },
    onMuteToggle: (muted) => {
      audio?.setMuted(muted);
    },
    onPauseToggle: () => {
      void dialog;
    },
  });
  const root = chrome.root;
  root.prepend(canvas);

  hud = new Hud(root);
  hud.setScore(0, false);
  hud.setTimer(42);

  platform = new WebPlatform();
  audioDriver = new NoopAudioDriver();
  audio = new AudioDirector({
    driver: audioDriver,
    storage: {
      getItem: (key: string) => platform!.storage.getString(key),
      setItem: (key: string, value: string) => {
        platform!.storage.setString(key, value);
      },
    },
  });
  keyboard = new KeyboardInput({ target: window });

  // ------------------------------------------------------------------ 渲染：建舞台
  const cssWidth = Math.max(1, window.innerWidth);
  const cssHeight = Math.max(1, window.innerHeight);
  stage = createStage3D({
    canvas,
    width: cssWidth,
    height: cssHeight,
    quality: 'ultra',
    theme: 'midnight',
    stylePack: 'neon',
    rig: 'orbit',
    preserveDrawingBuffer: true,
    pixelRatio: 2,
  });
  const gl = stage.renderer.getContext();
  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const gpuRenderer = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : 'unknown';
  report.info.env = {
    ua: navigator.userAgent,
    viewport: [cssWidth, cssHeight],
    devicePixelRatio: window.devicePixelRatio,
    webgl: gl.getParameter(gl.VERSION),
    gpu: gpuRenderer,
    glsl: gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
  };

  check('render/stage-created', stage.quality === 'ultra' && stage.renderer.capabilities.isWebGL2, {
    quality: stage.quality,
    dpr: stage.getStats().dpr,
    toneMapping: stage.renderer.toneMapping === ACESFilmicToneMapping,
    shadowMap: stage.renderer.shadowMap.enabled,
    shadowSize: stage.qualityPreset.shadowMapSize,
    outputColorSpace: stage.renderer.outputColorSpace === SRGBColorSpace,
    box: stage.box,
  });
  check('render/postfx-ultra-pass-chain', stage.qualityPreset.postfx.ssao && stage.qualityPreset.postfx.bloom && stage.qualityPreset.postfx.smaa, stage.qualityPreset.postfx);

  // ------------------------------------------------------------------ 资产：GLB + KTX2
  loader = new AssetLoader3D({ renderer: stage.renderer });
  const [glb, ktxTexture] = await Promise.all([
    loader.loadGlb('./fixtures/smoke-probe.glb', 'smoke-probe'),
    loader.loadKtx2Texture('./fixtures/smoke-texture.ktx2'),
  ]);
  let meshCount = 0;
  let vertexCount = 0;
  let triangleCount = 0;
  const glbBox = new Box3().setFromObject(glb.scene);
  const glbSize = glbBox.getSize(new Vector3());
  const glbCenter = glbBox.getCenter(new Vector3());
  const maxDim = Math.max(glbSize.x, glbSize.y, glbSize.z, 0.0001);
  const scale = 2.15 / maxDim;
  const groundY = -0.95;
  glb.scene.scale.setScalar(scale);
  glb.scene.position.set(-glbCenter.x * scale, groundY - glbBox.min.y * scale, -glbCenter.z * scale);
  glb.scene.traverse((object) => {
    const mesh = object as Mesh;
    if (mesh.isMesh) {
      meshCount += 1;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const geometry = mesh.geometry;
      vertexCount += geometry.attributes.position?.count ?? 0;
      triangleCount += geometry.index ? geometry.index.count / 3 : (geometry.attributes.position?.count ?? 0) / 3;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        for (const value of Object.values(material)) {
          if (value instanceof Texture) stage.trackTexture(value);
        }
      }
    }
  });
  stage.track(glb.scene);
  stage.scene.add(glb.scene);

  check('render/glb-loaded', meshCount >= 1 && vertexCount > 0 && triangleCount > 0, {
    id: glb.id,
    meshes: meshCount,
    vertices: vertexCount,
    triangles: Math.round(triangleCount),
    animations: glb.animations.length,
    fitScale: Number(scale.toFixed(4)),
  });

  const ktxW = (ktxTexture.image as { width?: number } | undefined)?.width ?? 0;
  const ktxH = (ktxTexture.image as { height?: number } | undefined)?.height ?? 0;
  stage.trackTexture(ktxTexture);
  check('render/ktx2-texture-loaded', ktxW === 64 && ktxH === 64 && ktxTexture.colorSpace === SRGBColorSpace, {
    width: ktxW,
    height: ktxH,
    colorSpace: ktxTexture.colorSpace,
    flipY: ktxTexture.flipY,
    isDataTexture: (ktxTexture as unknown as { isDataTexture?: boolean }).isDataTexture === true,
  });

  // ------------------------------------------------------------------ 场景布置（用 KTX2 贴图做全息面板 + 发光环 + 地面）
  const ground = new Mesh(
    new CircleGeometry(7, 72),
    new MeshStandardMaterial({ color: 0x111a30, roughness: 0.38, metalness: 0.42 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = groundY;
  ground.receiveShadow = true;
  stage.track(ground);
  stage.scene.add(ground);

  const ring = new Mesh(
    new TorusGeometry(1.42, 0.032, 16, 160),
    new MeshStandardMaterial({
      color: 0x0a1a24,
      emissive: new Color(UI_THEMES.midnight.highlight),
      emissiveIntensity: 5.5,
      roughness: 0.3,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = groundY + 0.025;
  stage.track(ring);
  stage.scene.add(ring);

  const holo = new Mesh(
    new BoxGeometry(0.86, 0.86, 0.86),
    new MeshStandardMaterial({
      map: ktxTexture,
      emissive: new Color(0xffffff),
      emissiveMap: ktxTexture,
      emissiveIntensity: 0.85,
      roughness: 0.28,
      metalness: 0.25,
    }),
  );
  holo.position.set(1.02, 0.32, 0.42);
  holo.rotation.set(0.24, 0.62, 0.1);
  holo.castShadow = true;
  stage.track(holo);
  stage.scene.add(holo);

  const plinth = new Mesh(
    new PlaneGeometry(3.4, 3.4),
    new MeshStandardMaterial({ color: 0x0d1428, roughness: 0.5, metalness: 0.55 }),
  );
  plinth.rotation.x = -Math.PI / 2;
  plinth.position.y = groundY + 0.004;
  plinth.receiveShadow = true;
  stage.track(plinth);
  stage.scene.add(plinth);

  stage.updateCamera({ position: [0, 0, 0] }, 0);

  // ------------------------------------------------------------------ 首帧：像素非空 + renderer.info
  for (let i = 0; i < 3; i += 1) {
    stage.updateCamera({ position: [0, 0.1, 0] }, 1000 / 60);
    frameStats = stage.render(1000 / 60);
  }
  const bufW = gl.drawingBufferWidth;
  const bufH = gl.drawingBufferHeight;
  const pixels = new Uint8Array(bufW * bufH * 4);
  gl.readPixels(0, 0, bufW, bufH, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  let nonBg = 0;
  let sumLum = 0;
  let sumLumSq = 0;
  const bgR = pixels[0];
  const bgG = pixels[1];
  const bgB = pixels[2];
  const colorBuckets = new Set<number>();
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sumLum += lum;
    sumLumSq += lum * lum;
    if (Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB) > 24) nonBg += 1;
    colorBuckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
  }
  const pixelCount = bufW * bufH;
  const nonBgRatio = nonBg / pixelCount;
  const meanLum = sumLum / pixelCount;
  const stdLum = Math.sqrt(Math.max(0, sumLumSq / pixelCount - meanLum * meanLum));
  const centerOffset = (Math.floor(bufH / 2) * bufW + Math.floor(bufW / 2)) * 4;
  const centerPixel = [pixels[centerOffset], pixels[centerOffset + 1], pixels[centerOffset + 2]];
  report.info.firstFrame = {
    buffer: [bufW, bufH],
    nonBgRatio: Number(nonBgRatio.toFixed(4)),
    meanLum: Number(meanLum.toFixed(2)),
    stdLum: Number(stdLum.toFixed(2)),
    colorBuckets: colorBuckets.size,
    centerPixel,
    background: [bgR, bgG, bgB],
    stats: summarizeStats(frameStats),
  };
  check('render/first-frame-non-empty', nonBgRatio > 0.03 && stdLum > 4 && colorBuckets.size > 24, {
    nonBgRatio: Number(nonBgRatio.toFixed(4)),
    stdLum: Number(stdLum.toFixed(2)),
    colorBuckets: colorBuckets.size,
    centerPixel,
  });
  check('render/first-frame-renderer-info', Boolean(frameStats) && frameStats!.calls >= 3 && frameStats!.triangles > 1000 && frameStats!.programs > 0 && frameStats!.postfxState.active && frameStats!.postfxState.passes === 5, summarizeStats(frameStats));
  check('render/first-frame-postfx-flags', frameStats!.postfxState.flags.ssao && frameStats!.postfxState.flags.bloom && frameStats!.postfxState.flags.smaa, frameStats!.postfxState);

  // ------------------------------------------------------------------ 三档画质切换
  const ultraStats = frameStats!;
  stage.setQuality('high');
  for (let i = 0; i < 2; i += 1) frameStats = stage.render(1000 / 60);
  const highStats = frameStats;
  check(
    'render/quality-high',
    highStats.quality === 'high' &&
      highStats.dpr === 1.5 &&
      highStats.postfxState.active === true &&
      highStats.postfxState.flags.ssao === false &&
      highStats.postfxState.flags.bloom === true &&
      highStats.postfxState.flags.smaa === true &&
      gl.drawingBufferWidth === Math.round(cssWidth * 1.5) &&
      stage.qualityPreset.shadowMapSize === 2048 &&
      highStats.calls > 0,
    summarizeStats(highStats),
  );

  stage.setQuality('smooth');
  frameStats = stage.render(1000 / 60);
  const smoothStats = frameStats;
  check(
    'render/quality-smooth',
    smoothStats.quality === 'smooth' &&
      smoothStats.dpr === 1 &&
      smoothStats.postfx === false &&
      smoothStats.postfxState.passes === 0 &&
      gl.drawingBufferWidth === cssWidth &&
      stage.qualityPreset.shadowMapSize === 1024 &&
      smoothStats.calls > 0,
    summarizeStats(smoothStats),
  );

  stage.setQuality('ultra');
  frameStats = stage.render(1000 / 60);
  const backUltra = frameStats;
  check(
    'render/quality-back-to-ultra',
    backUltra.quality === 'ultra' &&
      backUltra.dpr === 2 &&
      backUltra.postfxState.active === true &&
      backUltra.postfxState.flags.ssao === true &&
      backUltra.postfxState.passes === 5 &&
      gl.drawingBufferWidth === cssWidth * 2,
    summarizeStats(backUltra),
  );

  // 帧率守卫：连续 50 帧 × 60ms = 3000ms 低帧 → ultra 自动降 high；手动切回 ultra 重置计数
  let lastQ = stage.quality;
  for (let i = 0; i < 50; i += 1) lastQ = stage.reportFrameMs(60);
  check('render/governor-auto-lowers-ultra-to-high', lastQ === 'high' && stage.quality === 'high', {
    lastQ,
    governor: 'ultra→high after 3000ms sustained <45fps',
  });
  stage.setQuality('ultra');
  const afterReset = stage.reportFrameMs(16.7);
  check('render/governor-manual-reset-stays-ultra', afterReset === 'ultra' && stage.quality === 'ultra', { quality: afterReset });

  // ------------------------------------------------------------------ 外观切换（主题 × 调色）
  const beforeLook = stage.currentLook;
  stage.setLook('ember', 'dusk');
  const emberLook = stage.currentLook;
  frameStats = stage.render(1000 / 60);
  check(
    'render/look-switch',
    emberLook.theme === 'ember' &&
      emberLook.stylePack === 'dusk' &&
      emberLook.style.background !== beforeLook.style.background &&
      frameStats.postfxState.bloom.strength === emberLook.style.bloom.strength &&
      frameStats.calls > 0,
    {
      theme: emberLook.theme,
      stylePack: emberLook.stylePack,
      background: emberLook.style.background,
      bloomStrength: frameStats.postfxState.bloom.strength,
    },
  );
  stage.setLook('midnight', 'neon');
  frameStats = stage.render(1000 / 60);

  // ------------------------------------------------------------------ UI：6 主题真实 CSS 计算值
  const rootStyle = document.documentElement.style;
  const themeResults: Array<{ key: string; accent: string; bg: string; mode: string }> = [];
  for (const key of THEME_KEYS) {
    applyTheme(document.documentElement, key);
    const vars = themeToCssVars(key);
    for (const varName of Object.keys(vars)) rootStyle.removeProperty(varName);
    const computed = getComputedStyle(document.documentElement);
    themeResults.push({
      key,
      accent: computed.getPropertyValue('--accent').trim().toLowerCase(),
      bg: computed.getPropertyValue('--bg').trim().toLowerCase(),
      mode: document.documentElement.dataset.themeMode ?? '',
    });
  }
  applyTheme(document.documentElement, 'midnight');
  const themesOk = themeResults.every((t) => {
    const expected = UI_THEMES[t.key as keyof typeof UI_THEMES];
    return t.accent === expected.accent && t.bg === expected.bg && t.mode === expected.mode && document.documentElement.dataset.theme === 'midnight';
  });
  check('ui/theme-css-tokens-6', themesOk && themeResults.length === 6 && JSON.stringify(THEME_KEYS) === JSON.stringify(RENDER_THEME_KEYS), themeResults);

  // ------------------------------------------------------------------ UI：Dialog 焦点陷阱 / Esc / 焦点归还 / 播报
  const trigger = document.createElement('button');
  trigger.textContent = '打开弹窗';
  trigger.dataset.smokeTrigger = '1';
  chrome.topBar.append(trigger);
  trigger.focus();
  const dialogHost = chrome.root;
  dialog = new DialogController(dialogHost);
  let dialogAction = '';
  let dialogCloses = 0;
  dialog.open({
    title: '暂停菜单',
    body: '焦点陷阱与 aria-live 冒烟',
    trigger,
    actions: [
      { id: 'resume', label: '继续', primary: true },
      { id: 'restart', label: '重新开始' },
    ],
    onAction: (id) => {
      dialogAction = id;
    },
    onClose: () => {
      dialogCloses += 1;
    },
  });
  const dialogEl = dialog.dialogElement;
  const activeAction = (): string | null =>
    document.activeElement instanceof HTMLElement ? document.activeElement.dataset.action ?? null : null;
  const openFocus = activeAction();
  const ariaModal = dialogEl?.getAttribute('aria-modal') === 'true' && dialogEl?.getAttribute('role') === 'dialog';
  const labelledBy = dialogEl?.getAttribute('aria-labelledby');
  const titleEl = labelledBy ? document.getElementById(labelledBy) : null;
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
  const focusAfterTab = activeAction();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
  const focusAfterShiftTab = activeAction();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  const closedByEsc = !dialog.isOpen && dialog.dialogElement === null;
  const focusRestored = document.activeElement === trigger;
  await sleep(45);
  const anuncio = dialog.announcer.lastMessage;
  check(
    'ui/dialog-open-focus',
    dialogEl !== null && ariaModal && titleEl?.textContent === '暂停菜单' && openFocus === 'resume' && dialogEl?.textContent?.includes('焦点陷阱') === true,
    { openFocus, ariaModal, title: titleEl?.textContent ?? null },
  );
  check('ui/dialog-tab-trap-cycles', focusAfterTab === 'restart' && focusAfterShiftTab === 'resume', { focusAfterTab, focusAfterShiftTab });
  check('ui/dialog-escape-close-restores-focus', closedByEsc && focusRestored && dialogCloses === 1, { closedByEsc, focusRestored, dialogCloses, dialogAction });
  check('ui/dialog-aria-live-announced', anuncio === '暂停菜单', { lastMessage: anuncio });
  // 再开一次并用主按钮真实点击关闭
  dialog.open({
    title: '结算',
    actions: [
      { id: 'share', label: '分享' },
      { id: 'again', label: '再来一局', primary: true },
    ],
    trigger,
    onAction: (id) => {
      dialogAction = id;
    },
  });
  (dialog.dialogElement?.querySelector('[data-action="again"]') as HTMLButtonElement | null)?.click();
  check('ui/dialog-primary-action-click', dialogAction === 'again' && !dialog.isOpen && document.activeElement === trigger, { dialogAction, isOpen: dialog.isOpen });
  dialog.dispose();
  dialog = null;
  trigger.remove();

  // ------------------------------------------------------------------ UI：Chrome / HUD 状态联动
  let chromePauseSeen: boolean | null = null;
  const pauseBtn = chrome.pauseButton;
  if (pauseBtn) {
    pauseBtn.click();
  }
  chrome.setPaused(false);
  chrome.setMuted(true);
  const mutedPressed = chrome.muteButton?.getAttribute('aria-pressed');
  chrome.setMuted(false);
  chrome.setFullscreen(false);
  hud.setScore(1280, false);
  hud.setBest(2048);
  hud.setCombo(5);
  hud.setObjective('收集 3 枚水晶');
  hud.setTimer(42);
  const hudValues = {
    score: hud.getValue('score'),
    best: hud.getValue('best'),
    combo: hud.getValue('combo'),
    timer: hud.getValue('timer'),
    objective: hud.getValue('objective'),
  };
  check(
    'ui/chrome-hud-state',
    pauseBtn !== null &&
      chrome.fullscreenButton?.dataset.action === 'fullscreen' &&
      mutedPressed === 'true' &&
      chrome.muteButton?.getAttribute('aria-pressed') === 'false' &&
      hudValues.score === '1280' &&
      hudValues.best === '2048' &&
      hudValues.combo === '×5' &&
      hudValues.objective === '收集 3 枚水晶',
    { mutedPressed, hudValues, chromeState: chrome.state, chromePauseSeen },
  );
  void chromePauseSeen;

  // ------------------------------------------------------------------ 平台：能力 / 存储 / 全屏 / Wake Lock / 返回拦截 / PWA manifest
  const caps = platform.capabilities;
  check(
    'platform/capabilities-detected',
    typeof caps.fullscreen === 'boolean' &&
      typeof caps.orientationLock === 'boolean' &&
      typeof caps.wakeLock === 'boolean' &&
      typeof caps.vibrate === 'boolean' &&
      typeof caps.serviceWorker === 'boolean' &&
      typeof caps.touch === 'boolean',
    caps,
  );
  const stored = platform.storage.setString('smoke.key', 'ok');
  check('platform/storage-roundtrip', stored && platform.storage.getString('smoke.key') === 'ok', { persistent: platform.storage.isPersistent });

  const fsButton = chrome.fullscreenButton;
  let fsButtonResult = false;
  if (fsButton) {
    fsButton.click();
    fsButtonResult = fullscreenLastPromise ? await fullscreenLastPromise : false;
  }
  if (platform.fullscreen.isFullscreen) await platform.exitFullscreen();
  check(
    'platform/fullscreen-button-wires-and-degrades',
    fullscreenAttempts === 1 && typeof fsButtonResult === 'boolean' && typeof platform.fullscreen.isSupported === 'boolean',
    { supported: platform.fullscreen.isSupported, enabled: document.fullscreenEnabled, attempts: fullscreenAttempts, entered: fsButtonResult },
  );

  const wakeResult = await platform.acquireWakeLock();
  const wakeWantedAfterAcquire = platform.wakeLock.isWanted;
  await platform.releaseWakeLock();
  check(
    'platform/wake-lock-attempt-and-release',
    typeof wakeResult === 'boolean' && wakeWantedAfterAcquire === true && platform.wakeLock.isWanted === false && platform.wakeLock.isActive === false,
    { supported: platform.wakeLock.isSupported, acquired: wakeResult, wantedAfterRelease: platform.wakeLock.isWanted },
  );

  const orientationResult = await platform.lockOrientation('landscape');
  platform.unlockOrientation();
  // 不调用 navigator.vibrate：无用户手势时 Chromium 会记一条 intervention 日志（真机由真实触控触发）
  check('platform/orientation-degrades-silently', typeof orientationResult === 'boolean' && typeof platform.capabilities.vibrate === 'boolean', {
    orientationLock: platform.capabilities.orientationLock,
    orientationResult,
    vibrateCapability: platform.capabilities.vibrate,
  });

  // 返回拦截：第 1 次消费并重新压栈；第 2 次处理器返回 true → 放行并解除监听
  let backConsumed = 0;
  const releaseFirst = platform.interceptBack(() => {
    backConsumed += 1;
  });
  const guardArmed = history.state !== null && typeof history.state === 'object';
  history.back();
  const consumedOk = await waitFor(() => backConsumed === 1, 2000);
  releaseFirst();
  let backAllowed = 0;
  platform.interceptBack(() => {
    backAllowed += 1;
    return true;
  });
  history.back();
  const allowedOk = await waitFor(() => backAllowed === 1, 2000);
  check('platform/back-interceptor-consume-then-release', guardArmed && consumedOk && allowedOk, { guardArmed, consumedOk, allowedOk });

  const manifestResponse = await fetch('./manifest.webmanifest');
  const manifestJson = (await manifestResponse.json()) as Record<string, unknown>;
  const manifestCheck = platform.validateManifest(manifestJson);
  check('platform/pwa-manifest-valid', manifestResponse.ok && manifestCheck.ok && manifestCheck.errors.length === 0, manifestCheck);

  // ------------------------------------------------------------------ input：真实键盘事件
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp' }));
  const keyDownWhileHeld = keyboard.isDown('right') && keyboard.isDown('up');
  const keyAxis = keyboard.axis();
  const keyPressedConsume = keyboard.consumePressed();
  const keyPressedSecondConsume = keyboard.consumePressed();
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp' }));
  const keyReleased = keyboard.axis();
  check(
    'input/keyboard-real-events',
    keyDownWhileHeld &&
      Math.abs(keyAxis.x - Math.SQRT1_2) < 1e-6 &&
      Math.abs(keyAxis.y + Math.SQRT1_2) < 1e-6 &&
      keyPressedConsume.includes('right') &&
      keyPressedConsume.includes('up') &&
      keyPressedSecondConsume.length === 0 &&
      keyReleased.x === 0 &&
      keyReleased.y === 0 &&
      !keyboard.isDown('right') &&
      !keyboard.isDown('up'),
    { axis: keyAxis, consumed: keyPressedConsume, secondConsume: keyPressedSecondConsume, released: keyReleased },
  );

  // ------------------------------------------------------------------ audio：start 回调解锁 → 播放 cue → duck
  const startButton = chrome.startButton;
  startButton?.click();
  await sleep(10);
  const cueOk = audio.playCue('game.coin');
  audio.playMusic('bgm-main');
  audio.duck(0.5);
  const ducked = audio.effectiveMusicVolume();
  audio.unduck();
  check(
    'audio/unlock-on-start-and-duck',
    audioUnlockAttempts === 1 &&
      audio.unlocked &&
      cueOk &&
      audio.currentMusic === 'bgm-main' &&
      typeof ducked === 'number' &&
      audioDriver.calls.includes('cue:game.coin') &&
      audioDriver.calls.includes('music:bgm-main'),
    { unlockAttempts: audioUnlockAttempts, unlocked: audio.unlocked, cueOk, currentMusic: audio.currentMusic, duckedVolume: ducked, calls: audioDriver.calls.slice(-6) },
  );

  // ------------------------------------------------------------------ 最终画面（留给 CDP 截图）
  await waitFrames(2);
  chrome.hideSplash();
  chrome.setTitle('霓虹展厅');
  stage.setLook('midnight', 'neon');
  stage.updateCamera({ position: [0, 0.1, 0] }, 1000 / 60);
  frameStats = stage.render(1000 / 60);
  hud.setScore(1280, false);
  hud.setBest(2048);
  hud.setCombo(5);
  hud.setTimer(42);
  hud.setObjective('收集 3 枚水晶');
  hud.showToast('旗舰渲染底座 · 0.2.0', 60000);
  await waitFrames(2);
  report.info.finalStats = summarizeStats(frameStats);
  report.info.elapsedMsBeforeScreenshot = Math.round(performance.now() - t0);
  report.screenshotReady = true;
  report.info.checksBeforeDispose = activeCheckCount();

  window.__SMOKE_FINISH__ = async () => {
    try {
      if (!stage) throw new Error('stage missing');
      const trackedBefore = stage.tracked.counts();
      frameStats = stage.render(1000 / 60);
      textureTrackedCount = trackedBefore.texture;
      const preDispose = {
        tracked: trackedBefore,
        infoGeometries: stage.renderer.info.memory.geometries,
        infoTextures: stage.renderer.info.memory.textures,
      };
      check('render/resources-tracked-before-dispose', trackedBefore.geometry >= 4 && trackedBefore.material >= 4 && trackedBefore.texture >= 2 && trackedBefore.renderTarget >= 1, preDispose);
      loader?.dispose();
      loader = null;
      stage.dispose();
      keyboard?.dispose();
      keyboard = null;
      audio?.dispose();
      chrome?.dispose();
      hud?.dispose();
      platform?.dispose();
      const trackedAfter = stage.tracked.counts();
      const statsAfterDispose = stage.render(1000 / 60);
      check(
        'render/dispose-releases-resources',
        stage.isDisposed &&
          trackedAfter.total === 0 &&
          trackedAfter.geometry === 0 &&
          trackedAfter.texture === 0 &&
          trackedAfter.material === 0 &&
          trackedAfter.renderTarget === 0 &&
          statsAfterDispose.quality === 'ultra',
        { after: trackedAfter, infoAfter: { geometries: stage.renderer.info.memory.geometries, textures: stage.renderer.info.memory.textures }, textureTrackedCount },
      );
    } catch (error) {
      report.errors.push(`finish: ${errorText(error)}`);
    } finally {
      report.info.elapsedMs = Math.round(performance.now() - t0);
      const failed = report.checks.filter((c) => !c.ok);
      report.ok = failed.length === 0 && report.errors.length === 0;
      report.done = true;
    }
  };
}

function summarizeStats(stats: StageStats | null): Record<string, unknown> | null {
  if (!stats) return null;
  return {
    quality: stats.quality,
    width: stats.width,
    height: stats.height,
    dpr: stats.dpr,
    postfx: stats.postfx,
    postfxState: stats.postfxState,
    calls: stats.calls,
    triangles: stats.triangles,
    points: stats.points,
    geometries: stats.geometries,
    textures: stats.textures,
    programs: stats.programs,
    frameMs: Number(stats.frameMs.toFixed(2)),
    tracked: stats.tracked,
  };
}

run().catch((error) => {
  report.errors.push(`run: ${errorText(error)}`);
  report.ok = false;
  report.done = true;
  report.screenshotReady = false;
});