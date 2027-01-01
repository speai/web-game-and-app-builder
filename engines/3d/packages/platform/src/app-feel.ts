// AppFeel 2.0（0.11.0）：PWA 安装引导（Android/Chromium 自定义安装条 + iOS 一次性「添加到主屏幕」卡片）
// 与 Service Worker 新版本更新提示（「发现新版本 · 立即更新」→ SKIP_WAITING → controllerchange → 一次性 reload）。
// 放在 @games3d/platform 内（零第三方依赖）；只在 menu 阶段显示，不遮挡玩法 HUD；原生壳 / 静态包 / 单文件不启用。

import type { SafeStorage } from './storage.js';
import type { ServiceWorkerLike, ServiceWorkerRegistrationLike } from './pwa.js';
import type { WebPlatform } from './web-platform.js';

export type AppFeelLang = 'zh' | 'en';
export type AppFeelInstallState = 'off' | 'none' | 'available' | 'ios' | 'dismissed' | 'installed' | 'standalone';
export type AppFeelPromptKind = 'update' | 'install' | 'a2hs' | null;

export interface BeforeInstallPromptEventLike extends Event {
  prompt?: () => Promise<void>;
  userChoice?: Promise<{ outcome?: string; platform?: string }>;
}

export interface AppFeelOptions {
  appEl: HTMLElement;
  platform: WebPlatform;
  storage: SafeStorage;
  /** 白标 PWA 开关：静态站点包 / 单文件导出返回 false（禁用安装与更新提示） */
  pwaAllowed?: () => boolean;
  lang?: () => AppFeelLang;
  /** 可注入的测试替身 */
  win?: Window;
  doc?: Document;
  reload?: () => void;
  keyPrefix?: string;
}

export interface AppFeelState {
  enabled: boolean;
  install: AppFeelInstallState;
  updatePending: boolean;
  prompt: AppFeelPromptKind;
  a2hsDismissed: boolean;
}

export interface AppFeel {
  readonly enabled: boolean;
  state(): AppFeelState;
  /** 触发浏览器安装弹窗（供自定义入口调用）；返回用户选择结果 */
  promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'>;
  /** 应用更新：通知 waiting SW skipWaiting，controllerchange 后一次性 reload */
  applyUpdate(): void;
  /** 注册成功后挂接 SW 更新监听 */
  watchServiceWorker(registration: ServiceWorkerRegistrationLike | null | undefined): void;
  /** 手动刷新当前提示（语言切换 / 白标配置变化后调用；MutationObserver 已自动监听 data-phase） */
  refresh(): void;
  dispose(): void;
}

export interface AppFeelLabels {
  updateTitle: string;
  updateBody: string;
  updateAction: string;
  dismissUpdate: string;
  installTitle: string;
  installBody: string;
  installAction: string;
  dismissInstall: string;
  a2hsTitle: string;
  a2hsBody: string;
  a2hsHint: string;
  a2hsAction: string;
  dismissA2hs: string;
}

const LABELS: Record<AppFeelLang, AppFeelLabels> = {
  zh: {
    updateTitle: '发现新版本',
    updateBody: '重启即可用上最新内容',
    updateAction: '立即更新',
    dismissUpdate: '稍后更新',
    installTitle: '安装到主屏',
    installBody: '全屏启动 · 离线可玩',
    installAction: '安装',
    dismissInstall: '不再提示安装',
    a2hsTitle: '安装到主屏幕',
    a2hsBody: '点底部「分享」→「添加到主屏幕」，即可全屏离线启动，像原生 App 一样玩。',
    a2hsHint: '分享菜单',
    a2hsAction: '知道了',
    dismissA2hs: '关闭安装引导',
  },
  en: {
    updateTitle: 'Update available',
    updateBody: 'Restart to get the latest version',
    updateAction: 'Update now',
    dismissUpdate: 'Later',
    installTitle: 'Install to Home Screen',
    installBody: 'Fullscreen launch · Play offline',
    installAction: 'Install',
    dismissInstall: 'Do not suggest installing',
    a2hsTitle: 'Add to Home Screen',
    a2hsBody: 'Tap Share → Add to Home Screen to launch fullscreen and play offline, just like a native app.',
    a2hsHint: 'Share menu',
    a2hsAction: 'Got it',
    dismissA2hs: 'Dismiss install guide',
  },
};

/** iOS / iPadOS（桌面模式 UA 像 Mac + 多触点）判定：只有这些设备需要手动「添加到主屏幕」引导。 */
export function isIosA2hsDevice(userAgent: string, maxTouchPoints = 0): boolean {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return true;
  return /Macintosh/i.test(userAgent) && maxTouchPoints > 1;
}

export function appFeelLabels(lang: AppFeelLang): AppFeelLabels {
  return LABELS[lang] ?? LABELS.zh;
}

const STYLE_ID = 'g3d-af-style';
const ROOT_ID = 'g3d-af';

const CSS = `
#${ROOT_ID}{position:fixed;left:0;right:0;bottom:calc(var(--safe-bottom,env(safe-area-inset-bottom,0px)) + 12px);z-index:72;display:flex;flex-direction:column;align-items:center;gap:10px;padding:0 max(12px,var(--safe-left,env(safe-area-inset-left,0px))) 0 max(12px,var(--safe-right,env(safe-area-inset-right,0px)));pointer-events:none;font-family:var(--font-ui,"PingFang SC","HarmonyOS Sans SC","Noto Sans SC",system-ui,-apple-system,sans-serif);visibility:hidden;opacity:0;transform:translateY(12px);transition:opacity 180ms ease,transform 180ms ease,visibility 0s linear 180ms}
#${ROOT_ID}[data-show="1"]{visibility:visible;opacity:1;transform:none;transition:opacity 180ms ease,transform 180ms ease,visibility 0s}
#${ROOT_ID} [hidden]{display:none!important}
#${ROOT_ID} .af-card{pointer-events:auto;display:flex;align-items:center;gap:10px;width:min(440px,100%);box-sizing:border-box;padding:8px 8px 8px 14px;border-radius:24px;border:1px solid color-mix(in srgb,var(--wl-line,#3a4668) 75%,transparent);background:color-mix(in srgb,var(--wl-panel,#121a30) 94%,transparent);color:var(--wl-ink,#eef3ff);box-shadow:0 18px 48px rgb(0 0 0 / 46%),inset 0 1px 0 rgb(255 255 255 / 10%);-webkit-backdrop-filter:blur(18px) saturate(1.25);backdrop-filter:blur(18px) saturate(1.25)}
#${ROOT_ID} .af-ico{flex:none;width:36px;height:36px;border-radius:12px;display:grid;place-items:center;color:var(--wl-accent-ink,#04202a);background:linear-gradient(145deg,var(--wl-accent-top,var(--wl-accent,#38e8ff)),var(--wl-accent,#38e8ff) 55%,var(--wl-accent-strong,#1f9fbf));box-shadow:0 6px 16px var(--wl-accent-soft,rgb(56 232 255 / 28%))}
#${ROOT_ID} .af-ico svg{width:20px;height:20px;display:block}
#${ROOT_ID} .af-text{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px;line-height:1.25}
#${ROOT_ID} .af-text strong{font-size:14px;font-weight:800;letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#${ROOT_ID} .af-text span{font-size:11.5px;font-weight:600;opacity:.78;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#${ROOT_ID} button{font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
#${ROOT_ID} .af-btn{flex:none;min-width:48px;min-height:48px;padding:0 16px;border-radius:999px;border:0;font-size:13.5px;font-weight:800;letter-spacing:.02em;display:inline-flex;align-items:center;justify-content:center;transition:transform 120ms ease,filter 120ms ease}
#${ROOT_ID} .af-btn:active{transform:scale(.96)}
#${ROOT_ID} .af-btn:focus-visible{outline:3px solid var(--wl-accent,#38e8ff);outline-offset:2px}
#${ROOT_ID} .af-btn--primary{color:var(--wl-accent-ink,#04202a);background:linear-gradient(180deg,var(--wl-accent-top,var(--wl-accent,#38e8ff)),var(--wl-accent-strong,#1f9fbf));box-shadow:0 6px 18px var(--wl-accent-soft,rgb(56 232 255 / 26%)),inset 0 -2px 0 rgb(0 0 0 / 18%)}
#${ROOT_ID} .af-btn--x{width:48px;padding:0;background:transparent;color:inherit;opacity:.72;font-size:17px;font-weight:700}
#${ROOT_ID} .af-btn--x:hover{opacity:1}
#${ROOT_ID} .af-guide{pointer-events:auto;width:min(420px,100%);box-sizing:border-box;padding:18px 16px 14px;border-radius:28px;border:1px solid color-mix(in srgb,var(--wl-line,#3a4668) 75%,transparent);background:color-mix(in srgb,var(--wl-panel,#121a30) 96%,transparent);color:var(--wl-ink,#eef3ff);box-shadow:0 24px 64px rgb(0 0 0 / 52%),inset 0 1px 0 rgb(255 255 255 / 10%);-webkit-backdrop-filter:blur(20px) saturate(1.25);backdrop-filter:blur(20px) saturate(1.25);display:flex;flex-direction:column;gap:10px}
#${ROOT_ID} .af-guide__head{display:flex;align-items:center;gap:12px}
#${ROOT_ID} .af-guide__title{margin:0;font-size:18px;font-weight:900;letter-spacing:.01em}
#${ROOT_ID} .af-guide__body{margin:0;font-size:13px;font-weight:600;line-height:1.55;opacity:.86}
#${ROOT_ID} .af-guide__row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:2px}
#${ROOT_ID} .af-guide__hint{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;opacity:.72}
#${ROOT_ID} .af-guide__hint svg{width:16px;height:16px}
`;

function iconSvg(kind: 'update' | 'install' | 'share'): string {
  if (kind === 'update') {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v4"/><path d="M12 17v4"/><path d="M3 12h4"/><path d="M17 12h4"/><path d="M12 7l2.2 2.8L12 17l-2.2-7.2L12 7z"/></svg>';
  }
  if (kind === 'install') {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v11"/><path d="M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19h14"/></svg>';
  }
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4"/><path d="M8 7.5L12 3.5l4 4"/><path d="M6 12v7h12v-7"/></svg>';
}

function makeButton(doc: Document, className: string, act: string, text: string): HTMLButtonElement {
  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.dataset.afAct = act;
  btn.textContent = text;
  return btn;
}

interface InlineCard {
  card: HTMLElement;
  title: HTMLElement;
  body: HTMLElement;
  action: HTMLButtonElement;
  dismiss: HTMLButtonElement;
}

function makeCard(doc: Document, kind: 'update' | 'install'): InlineCard {
  const card = doc.createElement('section');
  card.className = 'af-card';
  card.dataset.afCard = kind;
  card.setAttribute('role', 'status');
  card.setAttribute('aria-live', 'polite');
  card.hidden = true;

  const ico = doc.createElement('span');
  ico.className = 'af-ico';
  ico.setAttribute('aria-hidden', 'true');
  ico.innerHTML = iconSvg(kind);

  const text = doc.createElement('div');
  text.className = 'af-text';
  const title = doc.createElement('strong');
  const body = doc.createElement('span');
  text.append(title, body);

  const action = makeButton(doc, 'af-btn af-btn--primary', kind, '');
  const dismiss = makeButton(doc, 'af-btn af-btn--x', `dismiss-${kind}`, '✕');
  card.append(ico, text, action, dismiss);
  return { card, title, body, action, dismiss };
}

/** 创建 AppFeel 提示层；不支持的宿主（SSR / 原生壳 / 静态包 / 单文件）返回惰性实例。 */
export function createAppFeel(options: AppFeelOptions): AppFeel {
  const doc = options.doc ?? (typeof document !== 'undefined' ? document : undefined);
  const win = options.win ?? (typeof window !== 'undefined' ? window : undefined);
  const appEl = options.appEl;
  const enabled = !!doc && !!win && !options.platform.isNative && (options.pwaAllowed ? options.pwaAllowed() !== false : true);
  const keyPrefix = options.keyPrefix ?? 'af:';
  const keyA2hs = `${keyPrefix}a2hs-dismissed`;
  const keyInstall = `${keyPrefix}install-dismissed`;

  let installState: AppFeelInstallState = 'off';
  let promptKind: AppFeelPromptKind = null;
  let updatePending = false;
  let a2hsDismissed = false;
  let a2hsConsumed = false;
  let updateDismissed = false;
  let deferredPrompt: BeforeInstallPromptEventLike | null = null;
  let waitingWorker: ServiceWorkerLike | null = null;
  let registration: ServiceWorkerRegistrationLike | null = null;
  let acceptedUpdate = false;
  let reloading = false;
  let reloadTimer: number | null = null;
  let disposed = false;
  let root: HTMLElement | null = null;
  let updateCard: InlineCard | null = null;
  let installCard: InlineCard | null = null;
  let a2hsGuide: HTMLElement | null = null;
  let a2hsActionBtn: HTMLButtonElement | null = null;
  const disposers: Array<() => void> = [];

  let doPromptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'> = async () => 'unavailable';
  let doApplyUpdate: () => void = () => undefined;
  let doWatch: (reg: ServiceWorkerRegistrationLike | null | undefined) => void = () => undefined;
  let doRefresh: () => void = () => undefined;
  let doDispose: () => void = () => undefined;

  if (enabled && doc && win) {
    a2hsDismissed = options.storage.getString(keyA2hs) === '1';

    const labels = (): AppFeelLabels => appFeelLabels(options.lang?.() ?? 'zh');

    const applyLabels = (): void => {
      if (!doc) return;
      const t = labels();
      if (updateCard) {
        updateCard.title.textContent = t.updateTitle;
        updateCard.body.textContent = t.updateBody;
        updateCard.action.textContent = t.updateAction;
        updateCard.dismiss.setAttribute('aria-label', t.dismissUpdate);
      }
      if (installCard) {
        installCard.title.textContent = t.installTitle;
        installCard.body.textContent = t.installBody;
        installCard.action.textContent = t.installAction;
        installCard.dismiss.setAttribute('aria-label', t.dismissInstall);
      }
      if (a2hsGuide && a2hsActionBtn) {
        const title = a2hsGuide.querySelector('.af-guide__title');
        const body = a2hsGuide.querySelector('.af-guide__body');
        const hintText = a2hsGuide.querySelector('.af-guide__hint span');
        if (title) title.textContent = t.a2hsTitle;
        if (body) body.textContent = t.a2hsBody;
        if (hintText) hintText.textContent = t.a2hsHint;
        a2hsActionBtn.textContent = t.a2hsAction;
        a2hsActionBtn.setAttribute('aria-label', t.dismissA2hs);
      }
    };

    const computePrompt = (): AppFeelPromptKind => {
      if (disposed) return null;
      if (appEl.dataset.phase !== 'menu') return null;
      if (updatePending && !updateDismissed) return 'update';
      if (installState === 'available') return 'install';
      if (installState === 'ios' && !a2hsDismissed && !a2hsConsumed) return 'a2hs';
      return null;
    };

    const render = (): void => {
      if (disposed) return;
      if (installState === 'available' || installState === 'ios') {
        if (options.platform.isStandalone) installState = 'standalone';
      }
      const next = computePrompt();
      if (next === 'a2hs' && promptKind !== 'a2hs') a2hsConsumed = true;
      promptKind = next;
      appEl.dataset.afInstall = installState;
      appEl.dataset.afUpdate = updatePending ? '1' : '0';
      appEl.dataset.afPrompt = next ?? '';
      if (!root || !updateCard || !installCard || !a2hsGuide) return;
      applyLabels();
      updateCard.card.hidden = next !== 'update';
      installCard.card.hidden = next !== 'install';
      a2hsGuide.hidden = next !== 'a2hs';
      root.dataset.kind = next ?? '';
      root.dataset.show = next ? '1' : '0';
      root.dataset.install = installState;
      root.dataset.update = updatePending ? '1' : '0';
    };

    const reloadNow = (): void => {
      if (reloading) return;
      reloading = true;
      if (options.reload) options.reload();
      else win.location.reload();
    };

    const applyUpdate = (): void => {
      if (reloading || acceptedUpdate) return;
      acceptedUpdate = true;
      updateDismissed = true;
      render();
      const worker = waitingWorker ?? registration?.waiting ?? null;
      if (reloadTimer !== null) {
        try {
          win.clearTimeout(reloadTimer);
        } catch {
          /* ignore */
        }
      }
      if (!worker || typeof worker.postMessage !== 'function') {
        reloadNow();
        return;
      }
      try {
        worker.postMessage({ type: 'SKIP_WAITING' });
      } catch {
        reloadNow();
        return;
      }
      // 兜底：1.5s 内 controllerchange 未到达也直接 reload（避免卡死）
      reloadTimer = win.setTimeout(() => reloadNow(), 1500);
    };

    const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
      const ev = deferredPrompt;
      if (!ev || typeof ev.prompt !== 'function') return 'unavailable';
      deferredPrompt = null;
      try {
        await ev.prompt();
        const choice = ev.userChoice ? await ev.userChoice : { outcome: 'dismissed' };
        if (choice?.outcome === 'accepted') {
          installState = 'installed';
          render();
          return 'accepted';
        }
        options.storage.setString(keyInstall, '1');
        installState = 'dismissed';
        render();
        return 'dismissed';
      } catch {
        render();
        return 'unavailable';
      }
    };

    const evaluateInstallState = (): void => {
      if (options.platform.isStandalone) {
        installState = 'standalone';
      } else if (deferredPrompt) {
        installState = 'available';
      } else if (installState === 'available') {
        installState = 'none';
      } else if (installState === 'off' || installState === 'none') {
        const ua = (() => {
          try {
            return navigator.userAgent || '';
          } catch {
            return '';
          }
        })();
        const touch = (() => {
          try {
            return navigator.maxTouchPoints || 0;
          } catch {
            return 0;
          }
        })();
        if (isIosA2hsDevice(ua, touch) && !a2hsDismissed && options.storage.getString(keyInstall) !== '1') {
          installState = 'ios';
        } else {
          installState = 'none';
        }
      }
      render();
    };

    const evaluateWaiting = (): void => {
      const reg = registration;
      const waiting = reg?.waiting ?? null;
      // 首装（尚无 active worker，也没有旧版本在跑）时的状态迁移不是更新：只有已存在 active worker 才算「新版本等待中」
      if (!reg || !waiting || !reg.active) return;
      if (waitingWorker === waiting && updatePending) return;
      waitingWorker = waiting;
      updateDismissed = false;
      updatePending = true;
      render();
    };

    const onBeforeInstallPrompt = (ev: Event): void => {
      try {
        ev.preventDefault();
      } catch {
        /* ignore */
      }
      deferredPrompt = ev as BeforeInstallPromptEventLike;
      updateDismissed = false;
      installState = 'available';
      render();
    };

    const onAppInstalled = (): void => {
      deferredPrompt = null;
      installState = 'installed';
      render();
    };

    const onControllerChange = (): void => {
      if (reloading) return;
      if (acceptedUpdate) {
        if (reloadTimer !== null) {
          try {
            win.clearTimeout(reloadTimer);
          } catch {
            /* ignore */
          }
        }
        reloadNow();
        return;
      }
      // 首装完成（SW 自动 skipWaiting + claim）：不重载；若已有 waiting 则照常提示
      evaluateWaiting();
    };

    const onRootClick = (ev: Event): void => {
      const target = ev.target as HTMLElement | null;
      const btn = target?.closest?.('[data-af-act]') as HTMLElement | null;
      if (!btn) return;
      ev.preventDefault();
      ev.stopPropagation();
      const act = btn.dataset.afAct;
      if (act === 'update') {
        applyUpdate();
      } else if (act === 'dismiss-update') {
        updateDismissed = true;
        render();
      } else if (act === 'install') {
        void promptInstall();
      } else if (act === 'dismiss-install') {
        options.storage.setString(keyInstall, '1');
        installState = 'dismissed';
        deferredPrompt = null;
        render();
      } else if (act === 'dismiss-a2hs') {
        a2hsDismissed = true;
        options.storage.setString(keyA2hs, '1');
        render();
      }
    };

    const onVisibility = (): void => {
      if (doc.visibilityState === 'visible') render();
    };

    // --- DOM 构建 ---
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    doc.head.appendChild(style);

    root = doc.createElement('div');
    root.id = ROOT_ID;
    root.dataset.show = '0';
    root.dataset.kind = '';
    updateCard = makeCard(doc, 'update');
    installCard = makeCard(doc, 'install');
    root.append(updateCard.card, installCard.card);

    a2hsGuide = doc.createElement('section');
    a2hsGuide.className = 'af-guide';
    a2hsGuide.dataset.afCard = 'a2hs';
    a2hsGuide.setAttribute('role', 'dialog');
    a2hsGuide.setAttribute('aria-modal', 'false');
    a2hsGuide.setAttribute('aria-labelledby', 'af-guide-title');
    a2hsGuide.hidden = true;
    const head = doc.createElement('div');
    head.className = 'af-guide__head';
    const ico = doc.createElement('span');
    ico.className = 'af-ico';
    ico.setAttribute('aria-hidden', 'true');
    ico.innerHTML = iconSvg('install');
    const title = doc.createElement('h2');
    title.className = 'af-guide__title';
    title.id = 'af-guide-title';
    head.append(ico, title);
    const body = doc.createElement('p');
    body.className = 'af-guide__body';
    const row = doc.createElement('div');
    row.className = 'af-guide__row';
    const hint = doc.createElement('span');
    hint.className = 'af-guide__hint';
    hint.innerHTML = `${iconSvg('share')}<span></span>`;
    a2hsActionBtn = makeButton(doc, 'af-btn af-btn--primary', 'dismiss-a2hs', '');
    row.append(hint, a2hsActionBtn);
    a2hsGuide.append(head, body, row);
    root.append(a2hsGuide);
    root.addEventListener('click', onRootClick);
    doc.body.appendChild(root);

    // --- 事件挂载 ---
    win.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    win.addEventListener('appinstalled', onAppInstalled);
    disposers.push(() => win.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt));
    disposers.push(() => win.removeEventListener('appinstalled', onAppInstalled));
    try {
      const sw = navigator.serviceWorker;
      if (sw && typeof sw.addEventListener === 'function') {
        sw.addEventListener('controllerchange', onControllerChange);
        disposers.push(() => sw.removeEventListener?.('controllerchange', onControllerChange));
      }
    } catch {
      /* ignore */
    }
    try {
      doc.addEventListener('visibilitychange', onVisibility);
      disposers.push(() => doc.removeEventListener('visibilitychange', onVisibility));
    } catch {
      /* ignore */
    }
    if (typeof MutationObserver !== 'undefined') {
      const mo = new MutationObserver(() => render());
      mo.observe(appEl, { attributes: true, attributeFilter: ['data-phase'] });
      disposers.push(() => mo.disconnect());
    }

    doPromptInstall = promptInstall;
    doApplyUpdate = applyUpdate;
    doWatch = (reg) => {
      if (!reg || disposed) return;
      registration = reg;
      reg.addEventListener?.('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener?.('statechange', () => {
          if (installing.state !== 'installed') return;
          // 首装时 worker 走到 installed 后立即 skipWaiting → activating：等 180ms 让状态落定，避免把首装误判成「有更新」
          win.setTimeout(() => {
            if (disposed) return;
            if (reg.waiting === installing) evaluateWaiting();
          }, 180);
        });
      });
      evaluateWaiting();
    };
    doRefresh = () => {
      if (disposed) return;
      evaluateInstallState();
    };
    doDispose = () => {
      if (disposed) return;
      disposed = true;
      if (reloadTimer !== null) {
        try {
          win.clearTimeout(reloadTimer);
        } catch {
          /* ignore */
        }
        reloadTimer = null;
      }
      for (const off of disposers.splice(0)) {
        try {
          off();
        } catch {
          /* ignore */
        }
      }
      if (root) {
        root.removeEventListener('click', onRootClick);
        root.remove();
        root = null;
      }
      const styleEl = doc.getElementById(STYLE_ID);
      if (styleEl) styleEl.remove();
      updateCard = null;
      installCard = null;
      a2hsGuide = null;
      a2hsActionBtn = null;
      promptKind = null;
    };

    evaluateInstallState();
  } else {
    installState = 'off';
    try {
      appEl.dataset.afInstall = 'off';
      appEl.dataset.afUpdate = '0';
      appEl.dataset.afPrompt = '';
    } catch {
      /* ignore */
    }
  }

  return {
    enabled,
    state(): AppFeelState {
      return { enabled, install: installState, updatePending, prompt: promptKind, a2hsDismissed };
    },
    promptInstall: () => doPromptInstall(),
    applyUpdate: () => doApplyUpdate(),
    watchServiceWorker: (reg) => doWatch(reg),
    refresh: () => doRefresh(),
    dispose: () => doDispose(),
  };
}