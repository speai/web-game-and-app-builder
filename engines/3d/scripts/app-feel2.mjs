#!/usr/bin/env node
// 0.11.0 AppFeel 2.0 + Capacitor 原生桥真实浏览器探针（npm run app-feel2）
// 依据 docs/02 §2.7 / docs/12 / docs/13：
//   对四款旗舰（apps/<slug>/dist）逐一实测：
//   A. 首装：Web 环境 data-native=0、SW 注册成功并被接管（controller 存在）、无更新/安装提示
//   B. SW 更新：服务器切换 sw.js 版本 → registration.update() → 仅 menu 阶段弹「发现新版本」底栏（游玩阶段不弹）→
//      点「立即更新」→ SKIP_WAITING → controllerchange reload → 新版本接管、旧 cache 清除、不再弹提示
//   C. 安装引导：合成 beforeinstallprompt（accepted / dismissed 两条路径）→ 安装胶囊显示与关闭、dismissed 落盘
//   D. iOS A2HS：iPhone UA 下 menu 一次性「安装到主屏幕」引导卡 → 点「知道了」落盘 → 刷新后永不再弹
//   E. Capacitor 原生壳（独立 profile + 注入 window.Capacitor mock）：data-native=1 / sw=native / 不注册 SW /
//      无 AppFeel DOM / StatusBar 主题色与亮度选字 / SplashScreen.hide / App.backButton → exitApp / App.appStateChange
//   F. 全程零未捕获异常、零控制台错误、应用 errors 数组为空
// 输出：docs/probes/<日期>-app-feel2.json；可选截图 docs/probes/<日期>-app-feel2-<slug>-*.png；有 fail 退出码 1。
// 用法：node scripts/app-feel2.mjs [--app=hoops] [--no-shots]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  Cdp,
  cleanup,
  createProfile,
  findEdge,
  launchEdge,
  localDateStamp,
  openPage,
  probesDir,
  root,
  sleep,
  startStaticServer,
} from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const appArg = [...args].find((a) => a.startsWith('--app='))?.slice(6) ?? null;
const shotsOn = !args.has('--no-shots');
const stamp = localDateStamp();
const ALL_SLUGS = ['lane-runner', 'tilt-maze', 'whack3d', 'hoops', 'hop-platform', 'match3-3d', 'sokoban3d', 'diorama', 'cube-turn', 'bowling', 'escape-room', 'td3d', 'pool3d', 'golf3d', 'rhythm3d', 'room-decor', 'kart-lap', 'idle-mine3d', 'hidden3d', 'rogue3d'];
const SLUGS = appArg ? ALL_SLUGS.filter((s) => s === appArg) : ALL_SLUGS;
if (SLUGS.length === 0) {
  console.error(`[app-feel2] 未知 --app=${appArg}，可选：${ALL_SLUGS.join(', ')}`);
  process.exit(2);
}
const GLOBAL_NAME = {
  'lane-runner': '__laneRunner',
  'tilt-maze': '__tiltMaze',
  whack3d: '__whack3d',
  hoops: '__hoops',
  'hop-platform': '__hopPlatform',
  'match3-3d': '__match3',
  sokoban3d: '__sokoban',
  diorama: '__diorama',
  'cube-turn': '__cubeTurn',
  bowling: '__bowling',
  'escape-room': '__escape',
  td3d: '__td3d',
  pool3d: '__pool3d',
  golf3d: '__golf3d',
  rhythm3d: '__rhythm3d',
  'room-decor': '__roomDecor',
  'kart-lap': '__kartLap',
  'idle-mine3d': '__idleMine3d',
  hidden3d: '__hidden3d',
  rogue3d: '__rogue3d',
};
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

const checks = [];
function check(app, group, name, ok, detail = '') {
  const row = { app, group, name, ok: !!ok, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) };
  checks.push(row);
  console.log(`[app-feel2] ${ok ? '✓' : '✗'} [${app} · ${group}] ${name}${row.detail ? ` — ${row.detail}` : ''}`);
  return !!ok;
}

/** 与 packages/platform/src/capacitor.ts isLightHexColor 同式：相对亮度 > 0.5 → 浅底深字（Capacitor Style.LIGHT） */
function isLightHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const ch = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * ch(((n >> 16) & 255) / 255) + 0.7152 * ch(((n >> 8) & 255) / 255) + 0.0722 * ch((n & 255) / 255) > 0.5;
}

const AF_UI = (kind) => `(() => {
  const root = document.getElementById('g3d-af');
  if (!root) return null;
  const card = root.querySelector('[data-af-card="${kind}"]');
  if (!card) return { missing: true, show: root.dataset.show, kind: root.dataset.kind };
  const btn = card.querySelector('.af-btn--primary');
  const x = card.querySelector('.af-btn--x');
  const rr = root.getBoundingClientRect();
  const cr = card.getBoundingClientRect();
  const br = btn ? btn.getBoundingClientRect() : null;
  const xr = x ? x.getBoundingClientRect() : null;
  const cs = getComputedStyle(root);
  const cs2 = getComputedStyle(card);
  const round = (r) => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right), b: Math.round(r.bottom) });
  return {
    show: root.dataset.show, kind: root.dataset.kind, hidden: card.hidden,
    title: (card.querySelector('strong') || card.querySelector('.af-guide__title') || {}).textContent || '',
    body: (card.querySelector('.af-text span') || card.querySelector('.af-guide__body') || {}).textContent || '',
    actionLabel: btn ? btn.textContent : '', actionAct: btn ? btn.dataset.afAct : '',
    dismissLabel: x ? (x.getAttribute('aria-label') || x.textContent || '') : '',
    rootRect: round(rr), cardRect: round(cr),
    actionSize: br ? { w: Math.round(br.width), h: Math.round(br.height) } : null,
    dismissSize: xr ? { w: Math.round(xr.width), h: Math.round(xr.height) } : null,
    inVp: cr.x >= -1 && cr.y >= -1 && cr.right <= innerWidth + 1 && cr.bottom <= innerHeight + 1,
    bottomGap: Math.round(innerHeight - cr.bottom),
    zIndex: cs.zIndex, rootPointer: cs.pointerEvents, cardPointer: cs2.pointerEvents, position: cs.position,
    rootBottomCss: cs.bottom, rootSafeVar: getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom').trim(),
    visible: cs2.display !== 'none' && Number(cs2.opacity) > 0.05 && cr.width > 0 && cr.height > 0 && cs.visibility !== 'hidden',
    viewport: { w: innerWidth, h: innerHeight },
  };
})()`;

const NATIVE_MOCK = `(() => {
  const calls = [];
  const listeners = {};
  window.__capCalls = calls;
  window.__capListeners = listeners;
  const mk = (plugin, methods) => {
    const obj = {};
    for (const m of methods) {
      obj[m] = (arg) => {
        calls.push([plugin, m, arg === undefined ? null : arg]);
        return Promise.resolve();
      };
    }
    obj.addListener = (event, cb) => {
      calls.push([plugin, 'addListener:' + event, null]);
      listeners[event] = cb;
      return Promise.resolve({ remove: () => Promise.resolve() });
    };
    return obj;
  };
  window.Capacitor = {
    isNativePlatform: () => true,
    getPlatform: () => 'android',
    Plugins: {
      StatusBar: mk('StatusBar', ['setStyle', 'setBackgroundColor', 'setOverlaysWebView']),
      SplashScreen: mk('SplashScreen', ['hide']),
      Haptics: mk('Haptics', ['impact', 'notification', 'selectionChanged']),
      App: mk('App', ['exitApp']),
    },
  };
})();`;

async function launchBrowser(prefix) {
  const profile = createProfile(prefix);
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  return { profile, edge, conn };
}

async function runApp(slug) {
  const appDir = join(root, 'apps', slug);
  const distDir = join(appDir, 'dist');
  const swFile = join(distDir, 'sw.js');
  const globalName = GLOBAL_NAME[slug];
  const shots = [];
  const scenarios = {};

  check(slug, 'setup', 'dist 存在（apps/<slug>/dist/index.html + sw.js）', existsSync(join(distDir, 'index.html')) && existsSync(swFile), distDir);

  const swBackup = readFileSync(swFile, 'utf8');
  const verMatch = /const VERSION = '([^']+)';/.exec(swBackup);
  const oldVersion = verMatch ? verMatch[1] : `${slug}-v0`;
  const newVersion = `${oldVersion}-probe`;
  const swPatched = swBackup.replace(`const VERSION = '${oldVersion}';`, `const VERSION = '${newVersion}';`);
  check(slug, 'setup', 'sw.js 可识别 VERSION 并可切换探针版本', swPatched !== swBackup, `${oldVersion} → ${newVersion}`);

  const server = await startStaticServer(distDir);
  const main = await launchBrowser(`g3d-af2-${slug}-`);
  const page = await openPage(main.conn, { width: 390, height: 844, dpr: 2 });

  try {
    const bootReady = (p) =>
      p.waitFor(
        "document.getElementById('app')?.dataset.ready === '1' && document.getElementById('app')?.dataset.phase === 'menu'",
        90000,
        `${slug} ready+menu`,
      );

    const appErrorsOf = async (p) => {
      try {
        const list = await p.evaluate(`[...(window.${globalName}?.errors ?? [])]`);
        return Array.isArray(list) ? list : [];
      } catch {
        return ['<errors probe failed>'];
      }
    };

    // =====================================================================
    // A. 首装：Web 环境 + SW 接管
    // =====================================================================
    await page.navigate(server.url);
    await bootReady(page);
    await page.waitFor("document.getElementById('app')?.dataset.sw === '1'", 15000, 'sw registered');
    await page.waitFor('!!navigator.serviceWorker.controller', 15000, 'sw controller claimed');
    const swReady = await page.evaluate(
      `navigator.serviceWorker.ready.then((r) => ({ active: r.active?.state ?? null, controller: !!navigator.serviceWorker.controller }))`,
      { awaitPromise: true },
    );
    const first = await page.evalJson(`(() => {
      const app = document.getElementById('app'); const root = document.getElementById('g3d-af');
      return { native: app.dataset.native, nativePlatform: app.dataset.nativePlatform, standalone: app.dataset.standalone, sw: app.dataset.sw,
        afInstall: app.dataset.afInstall, afUpdate: app.dataset.afUpdate, afPrompt: app.dataset.afPrompt,
        rootExists: !!root, rootShow: root?.dataset.show ?? null, rootKind: root?.dataset.kind ?? null,
        phase: app.dataset.phase };
    })()`);
    scenarios.firstLoad = { swReady, first };
    check(slug, 'first-load', 'Web：data-native=0 / nativePlatform=web / standalone=0', first.native === '0' && first.nativePlatform === 'web' && first.standalone === '0', first);
    check(slug, 'first-load', 'Service Worker 注册成功并接管（dataset.sw=1、active=activated、controller 存在）', first.sw === '1' && swReady?.controller === true && swReady?.active === 'activated', `${JSON.stringify(swReady)} sw=${first.sw}`);
    // 真实 Chromium 判定可安装时会自动派发 beforeinstallprompt：首屏允许出现安装胶囊，但不允许出现更新条或 iOS 引导
    check(slug, 'first-load', '首屏无更新提示（afUpdate=0）；若有浏览器原生安装事件则仅显示安装胶囊（不出现 update/a2hs）', first.afUpdate === '0' && (first.afPrompt === '' || (first.afPrompt === 'install' && first.rootKind === 'install' && first.afInstall === 'available')), `afPrompt=${first.afPrompt || '(空)'} afInstall=${first.afInstall} rootShow=${first.rootShow} rootKind=${first.rootKind || '(空)'}`);

    // =====================================================================
    // B. SW 更新：菜单阶段提示 → 游玩阶段隐藏 → 立即更新 → reload → 新 cache 接管
    // =====================================================================
    writeFileSync(swFile, swPatched, 'utf8');
    await page.evaluate("document.getElementById('app').dataset.phase = 'playing'; 1");
    // 无头软件 WebGL 下极重场景（如 hidden3d 1200+ draw calls）持续满帧 rAF 会饿死浏览器进程的 SW 更新任务：
    // 仅在 update() 握手期间把 rAF 节流到约 8fps，握手结束立即恢复；不改产品逻辑与任何断言。
    await page.evaluate("window.__af2Raf = window.requestAnimationFrame; window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 125); 1");
    try {
      await page.evaluate('navigator.serviceWorker.getRegistration().then((r) => r.update())', { awaitPromise: true });
    } finally {
      await page.evaluate('if (window.__af2Raf) { window.requestAnimationFrame = window.__af2Raf; delete window.__af2Raf; } 1');
    }
    let updateDetected = true;
    try {
      await page.waitFor("document.getElementById('app')?.dataset.afUpdate === '1'", 20000, 'update waiting detected');
    } catch {
      updateDetected = false;
    }
    const gated = await page.evalJson(`(() => {
      const app = document.getElementById('app'); const root = document.getElementById('g3d-af');
      return { afUpdate: app.dataset.afUpdate, afPrompt: app.dataset.afPrompt, rootShow: root?.dataset.show ?? null, rootKind: root?.dataset.kind ?? null };
    })()`);
    check(slug, 'update', '新版本 SW 进入 waiting 并被 AppFeel 检测（afUpdate=1）', updateDetected && gated.afUpdate === '1', JSON.stringify(gated));
    check(slug, 'update', '非 menu 阶段（data-phase=playing）不显示更新条', gated.afPrompt === '' && gated.rootShow === '0', JSON.stringify(gated));

    await page.evaluate("document.getElementById('app').dataset.phase = 'menu'; 1");
    let updateShown = true;
    try {
      await page.waitFor("document.getElementById('g3d-af')?.dataset.show === '1' && document.getElementById('g3d-af')?.dataset.kind === 'update'", 8000, 'update bar shown');
    } catch {
      updateShown = false;
    }
    await sleep(360); // 等 180ms 入场过渡结束再量几何/截图
    const updUI = await page.evalJson(AF_UI('update'));
    scenarios.updateUi = { gated, ui: updUI };
    check(slug, 'update', '回到主菜单后显示「发现新版本」更新条', updateShown && updUI?.visible === true && updUI?.kind === 'update', JSON.stringify({ show: updUI?.show, kind: updUI?.kind, hidden: updUI?.hidden, visible: updUI?.visible }));
    check(slug, 'update', '更新条文案：标题「发现新版本」/ 主按钮「立即更新」/ 副文案与关闭按钮 aria-label 非空', updUI?.title === '发现新版本' && updUI?.actionLabel === '立即更新' && String(updUI?.body ?? '').length > 0 && String(updUI?.dismissLabel ?? '').length > 0, JSON.stringify({ title: updUI?.title, body: updUI?.body, action: updUI?.actionLabel, dismiss: updUI?.dismissLabel }));
    check(slug, 'update', '更新条在视口内、贴合底部安全区上方（bottomGap 8–64px）、层级 z=72、容器不拦点击', updUI?.inVp === true && updUI?.bottomGap >= 8 && updUI?.bottomGap <= 64 && updUI?.zIndex === '72' && updUI?.rootPointer === 'none' && updUI?.cardPointer === 'auto', JSON.stringify({ rect: updUI?.cardRect, gap: updUI?.bottomGap, z: updUI?.zIndex, pointer: [updUI?.rootPointer, updUI?.cardPointer], bottomCss: updUI?.rootBottomCss, safeVar: updUI?.rootSafeVar }));
    check(slug, 'update', '更新条主按钮与关闭按钮触控目标 ≥48×48', (updUI?.actionSize?.w ?? 0) >= 48 && (updUI?.actionSize?.h ?? 0) >= 48 && (updUI?.dismissSize?.w ?? 0) >= 48 && (updUI?.dismissSize?.h ?? 0) >= 48, JSON.stringify({ action: updUI?.actionSize, dismiss: updUI?.dismissSize }));
    if (shotsOn && updUI?.visible) {
      const f = join(probesDir, `${stamp}-app-feel2-${slug}-update.png`);
      mkdirSync(probesDir, { recursive: true });
      await page.screenshot(f);
      shots.push(f.slice(root.length + 1).replaceAll('\\', '/'));
    }

    // 点「立即更新」→ SKIP_WAITING → controllerchange → reload
    const tUpdate = Date.now();
    await page.evaluate("window.__afPreReload = 1; document.querySelector('#g3d-af [data-af-act=\"update\"]').click(); 1");
    let reloaded = true;
    try {
      await page.waitFor(
        "window.__afPreReload !== 1 && document.getElementById('app')?.dataset.ready === '1' && document.getElementById('app')?.dataset.phase === 'menu'",
        30000,
        'reload after update',
      );
    } catch {
      reloaded = false;
    }
    await sleep(900);
    const post = await page.evalJson(`(async () => {
      const app = document.getElementById('app'); const root = document.getElementById('g3d-af');
      const keys = await caches.keys();
      const reg = await navigator.serviceWorker.getRegistration();
      return { reloadedReady: app.dataset.ready, phase: app.dataset.phase, sw: app.dataset.sw,
        afInstall: app.dataset.afInstall, afUpdate: app.dataset.afUpdate, afPrompt: app.dataset.afPrompt,
        rootShow: root?.dataset.show ?? null, rootKind: root?.dataset.kind ?? null,
        caches: keys, controller: !!navigator.serviceWorker.controller,
        activeState: reg?.active?.state ?? null, waiting: !!reg?.waiting, installing: !!reg?.installing };
    })()`, { awaitPromise: true });
    scenarios.updateAfter = { reloaded, elapsedMs: Date.now() - tUpdate, post };
    check(slug, 'update', '点「立即更新」后页面完成一次 reload 并回到主菜单', reloaded && post.reloadedReady === '1' && post.phase === 'menu' && post.controller === true, `${Date.now() - tUpdate}ms`);
    check(slug, 'update', `新版本 cache（${newVersion}）接管、旧 cache（${oldVersion}）已清除`, post.caches.includes(newVersion) && !post.caches.includes(oldVersion) && post.activeState === 'activated', JSON.stringify(post.caches));
    check(slug, 'update', '更新完成后不再提示更新（afUpdate=0、waiting 清空、不出现 update 卡片；浏览器可另行给出安装胶囊）', post.afUpdate === '0' && post.afPrompt !== 'update' && post.rootKind !== 'update' && post.waiting === false, JSON.stringify({ afUpdate: post.afUpdate, afPrompt: post.afPrompt, rootShow: post.rootShow, rootKind: post.rootKind, waiting: post.waiting }));

    // =====================================================================
    // C. 安装引导：beforeinstallprompt（accepted → installed；dismissed → 落盘）
    // =====================================================================
    await page.evaluate(`(() => {
      const ev = new Event('beforeinstallprompt');
      ev.prompt = () => { window.__afPromptCalled = true; return Promise.resolve(); };
      ev.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
      window.dispatchEvent(ev);
      return 1;
    })()`);
    let installShown = true;
    try {
      await page.waitFor("document.getElementById('app')?.dataset.afInstall === 'available' && document.getElementById('g3d-af')?.dataset.kind === 'install' && document.getElementById('g3d-af')?.dataset.show === '1'", 6000, 'install bar shown');
    } catch {
      installShown = false;
    }
    await sleep(360);
    const instUI = await page.evalJson(AF_UI('install'));
    check(slug, 'install', 'beforeinstallprompt 后主菜单底部出现「安装到主屏」胶囊（可用状态 available）', installShown && instUI?.visible === true && instUI?.kind === 'install', JSON.stringify({ show: instUI?.show, kind: instUI?.kind, visible: instUI?.visible }));
    check(slug, 'install', '安装条文案与触控目标：标题「安装到主屏」/ 主按钮「安装」/ 按钮 ≥48×48 / 在视口内', instUI?.title === '安装到主屏' && instUI?.actionLabel === '安装' && (instUI?.actionSize?.w ?? 0) >= 48 && (instUI?.actionSize?.h ?? 0) >= 48 && instUI?.inVp === true, JSON.stringify({ title: instUI?.title, action: instUI?.actionLabel, size: instUI?.actionSize, rect: instUI?.cardRect }));
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"install\"]').click(); 1");
    let installed = true;
    try {
      await page.waitFor("document.getElementById('app')?.dataset.afInstall === 'installed' && document.getElementById('g3d-af')?.dataset.show === '0'", 6000, 'install accepted');
    } catch {
      installed = false;
    }
    const acc = await page.evalJson("({ install: document.getElementById('app').dataset.afInstall, promptCalled: window.__afPromptCalled === true, show: document.getElementById('g3d-af')?.dataset.show ?? null, prompt: document.getElementById('app').dataset.afPrompt })");
    check(slug, 'install', '点「安装」→ 调用浏览器 prompt() 且 userChoice=accepted → 状态 installed、胶囊收起', installed && acc.install === 'installed' && acc.promptCalled === true && acc.show === '0' && acc.prompt === '', JSON.stringify(acc));

    await page.evaluate(`(() => {
      const ev = new Event('beforeinstallprompt');
      ev.prompt = () => Promise.resolve();
      ev.userChoice = Promise.resolve({ outcome: 'dismissed', platform: 'web' });
      window.dispatchEvent(ev);
      return 1;
    })()`);
    await page.waitFor("document.getElementById('app')?.dataset.afInstall === 'available'", 6000, 'second install prompt');
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"install\"]').click(); 1");
    let dismissed = true;
    try {
      await page.waitFor("document.getElementById('app')?.dataset.afInstall === 'dismissed' && document.getElementById('g3d-af')?.dataset.show === '0'", 6000, 'install dismissed');
    } catch {
      dismissed = false;
    }
    const dis = await page.evalJson("({ install: document.getElementById('app').dataset.afInstall, show: document.getElementById('g3d-af')?.dataset.show ?? null, stored: localStorage.getItem('g3d:af:install-dismissed') })");
    check(slug, 'install', '用户拒绝安装 → 状态 dismissed、胶囊收起且写入 g3d:af:install-dismissed=1', dismissed && dis.install === 'dismissed' && dis.show === '0' && dis.stored === '1', JSON.stringify(dis));

    // =====================================================================
    // D. iOS A2HS：iPhone UA 下的一次性引导卡
    // =====================================================================
    // iOS Safari 不会派发 beforeinstallprompt：注入文档级脚本拦截 Chromium 引擎的真实 BIP 事件，等价模拟 iOS 平台行为
    await page.evaluate("localStorage.removeItem('g3d:af:install-dismissed'); localStorage.removeItem('g3d:af:a2hs-dismissed'); 1");
    await page.s('Page.addScriptToEvaluateOnNewDocument', {
      source: "window.addEventListener('beforeinstallprompt', (e) => { try { e.preventDefault(); e.stopImmediatePropagation(); window.__afBipBlocked = (window.__afBipBlocked || 0) + 1; } catch (_) {} }, true);",
    });
    await page.s('Emulation.setUserAgentOverride', { userAgent: IPHONE_UA, platform: 'iPhone', acceptLanguage: 'zh-CN' });
    await page.navigate(`${server.url}?af=ios`);
    await bootReady(page);
    let iosDetected = true;
    try {
      await page.waitFor("document.getElementById('app')?.dataset.afInstall === 'ios' && document.getElementById('g3d-af')?.dataset.kind === 'a2hs' && document.getElementById('g3d-af')?.dataset.show === '1'", 8000, 'a2hs guide shown');
    } catch {
      iosDetected = false;
    }
    await sleep(360);
    const a2hsUI = await page.evalJson(AF_UI('a2hs'));
    scenarios.bipBlockedOnIos = await page.evaluate('window.__afBipBlocked ?? 0');
    scenarios.a2hsUi = a2hsUI;
    check(slug, 'a2hs', 'iPhone UA 主菜单出现「安装到主屏幕」引导卡（afInstall=ios）', iosDetected && a2hsUI?.visible === true && a2hsUI?.kind === 'a2hs', JSON.stringify({ install: await page.evaluate("document.getElementById('app').dataset.afInstall"), show: a2hsUI?.show, kind: a2hsUI?.kind, visible: a2hsUI?.visible }));
    check(slug, 'a2hs', '引导卡文案：标题「安装到主屏幕」/ 说明含「添加到主屏幕」/ 按钮「知道了」', a2hsUI?.title === '安装到主屏幕' && String(a2hsUI?.body ?? '').includes('添加到主屏幕') && a2hsUI?.actionLabel === '知道了', JSON.stringify({ title: a2hsUI?.title, body: a2hsUI?.body, action: a2hsUI?.actionLabel }));
    check(slug, 'a2hs', '引导卡在视口内、按钮 ≥48×48、容器不拦点击', a2hsUI?.inVp === true && (a2hsUI?.actionSize?.w ?? 0) >= 48 && (a2hsUI?.actionSize?.h ?? 0) >= 48 && a2hsUI?.rootPointer === 'none' && a2hsUI?.cardPointer === 'auto', JSON.stringify({ rect: a2hsUI?.cardRect, action: a2hsUI?.actionSize, gap: a2hsUI?.bottomGap }));
    if (shotsOn && a2hsUI?.visible && slug === 'hoops') {
      const f = join(probesDir, `${stamp}-app-feel2-${slug}-a2hs.png`);
      await page.screenshot(f);
      shots.push(f.slice(root.length + 1).replaceAll('\\', '/'));
    }
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-a2hs\"]').click(); 1");
    await sleep(350);
    const a2hsClosed = await page.evalJson("({ show: document.getElementById('g3d-af')?.dataset.show ?? null, prompt: document.getElementById('app').dataset.afPrompt, stored: localStorage.getItem('g3d:af:a2hs-dismissed'), install: document.getElementById('app').dataset.afInstall })");
    check(slug, 'a2hs', '点「知道了」→ 引导卡关闭并写入 g3d:af:a2hs-dismissed=1', a2hsClosed.show === '0' && a2hsClosed.prompt === '' && a2hsClosed.stored === '1', JSON.stringify(a2hsClosed));
    await page.navigate(`${server.url}?af=ios2`);
    await bootReady(page);
    await sleep(500);
    const a2hsAfterReload = await page.evalJson("({ install: document.getElementById('app').dataset.afInstall, prompt: document.getElementById('app').dataset.afPrompt, show: document.getElementById('g3d-af')?.dataset.show ?? null })");
    check(slug, 'a2hs', '刷新后不再出现 A2HS 引导（install=none、prompt 为空）', a2hsAfterReload.install === 'none' && a2hsAfterReload.prompt === '' && a2hsAfterReload.show === '0', JSON.stringify(a2hsAfterReload));
    await page.s('Emulation.setUserAgentOverride', { userAgent: '' });

    // 本 app 的 Web 运行时错误
    await sleep(300);
    const webAppErrors = await appErrorsOf(page);
    check(slug, 'runtime-web', 'Web 全流程零未捕获异常 / 零控制台错误 / 应用 errors 为空', page.exceptions.length === 0 && page.consoleErrors.length === 0 && webAppErrors.length === 0, `exceptions=${page.exceptions.length} consoleErrors=${page.consoleErrors.length} allowed=${page.allowedConsole.length} appErrors=${webAppErrors.length}${page.exceptions.length ? ' → ' + JSON.stringify(page.exceptions.slice(0, 2)) : ''}${page.consoleErrors.length ? ' → ' + JSON.stringify(page.consoleErrors.slice(0, 2)) : ''}`);

    // 恢复 sw.js（先于原生壳测试，避免污染 dist）
    writeFileSync(swFile, swBackup, 'utf8');

    // =====================================================================
    // E. Capacitor 原生壳 mock（独立 profile：干净 localStorage / 无 SW）
    // =====================================================================
    const native = await launchBrowser(`g3d-af2-${slug}-native-`);
    const npage = await openPage(native.conn, { width: 390, height: 844, dpr: 2 });
    try {
      await npage.s('Page.addScriptToEvaluateOnNewDocument', { source: NATIVE_MOCK });
      await npage.navigate(server.url);
      await bootReady(npage);
      await npage.waitFor("document.getElementById('app')?.dataset.sw === 'native'", 10000, 'native sw marker');
      await sleep(300);
      const nat = await npage.evalJson(`(async () => {
        const app = document.getElementById('app');
        const meta = document.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? '';
        const regs = await navigator.serviceWorker.getRegistrations().then((r) => r.length).catch(() => -1);
        return { native: app.dataset.native, nativePlatform: app.dataset.nativePlatform, standalone: app.dataset.standalone, sw: app.dataset.sw,
          afInstall: app.dataset.afInstall, afUpdate: app.dataset.afUpdate, afPrompt: app.dataset.afPrompt,
          afRoot: !!document.getElementById('g3d-af'), afStyle: !!document.getElementById('g3d-af-style'),
          cap: !!window.Capacitor, meta, regs, phase: app.dataset.phase,
          calls: window.__capCalls ?? [], listeners: Object.keys(window.__capListeners ?? {}) };
      })()`, { awaitPromise: true });
      scenarios.native = nat;
      const calls = nat.calls ?? [];
      const hasCall = (p, m) => calls.some((c) => c[0] === p && c[1] === m);
      const bgCall = calls.find((c) => c[0] === 'StatusBar' && c[1] === 'setBackgroundColor');
      const styleCall = calls.find((c) => c[0] === 'StatusBar' && c[1] === 'setStyle');
      const expectedStyle = isLightHex(nat.meta) ? 'LIGHT' : 'DARK';
      check(slug, 'native', '原生壳识别：data-native=1 / nativePlatform=android / standalone=1 / dataset.sw=native', nat.native === '1' && nat.nativePlatform === 'android' && nat.standalone === '1' && nat.sw === 'native', JSON.stringify({ native: nat.native, platform: nat.nativePlatform, standalone: nat.standalone, sw: nat.sw }));
      check(slug, 'native', '原生壳内不注册 Service Worker（getRegistrations=0）', nat.regs === 0, `registrations=${nat.regs}`);
      check(slug, 'native', '原生壳不挂载 AppFeel DOM（无 #g3d-af / 无样式表，afInstall=off、afPrompt 为空）', nat.afRoot === false && nat.afStyle === false && nat.afInstall === 'off' && nat.afPrompt === '' && nat.afUpdate === '0', JSON.stringify({ root: nat.afRoot, style: nat.afStyle, install: nat.afInstall, prompt: nat.afPrompt }));
      check(slug, 'native', 'StatusBar：以 meta[theme-color] 为主题色、按亮度选深/浅字（setOverlaysWebView + setBackgroundColor + setStyle）', hasCall('StatusBar', 'setOverlaysWebView') && bgCall?.[2]?.color === nat.meta && styleCall?.[2]?.style === expectedStyle && nat.meta.length > 0, `meta=${nat.meta} bg=${bgCall?.[2]?.color} style=${styleCall?.[2]?.style} expected=${expectedStyle}`);
      check(slug, 'native', 'SplashScreen.hide 在就绪时调用一次', calls.filter((c) => c[0] === 'SplashScreen' && c[1] === 'hide').length === 1, JSON.stringify(calls.filter((c) => c[0] === 'SplashScreen')));
      check(slug, 'native', 'App 插件监听 backButton 与 appStateChange', nat.listeners.includes('backButton') && nat.listeners.includes('appStateChange'), JSON.stringify(nat.listeners));

      const backRes = await npage.evaluate("(() => { const cb = window.__capListeners.backButton; if (typeof cb !== 'function') return { ok: false }; cb(); return { ok: true, exit: window.__capCalls.some((c) => c[0] === 'App' && c[1] === 'exitApp') }; })()");
      check(slug, 'native', '主菜单按原生返回键（handler 返回 true）→ 调用 App.exitApp', backRes?.ok === true && backRes?.exit === true, JSON.stringify(backRes));
      const stateRes = await npage.evaluate("(() => { const cb = window.__capListeners.appStateChange; if (typeof cb !== 'function') return { ok: false }; cb({ isActive: false }); cb({ isActive: true }); return { ok: true, phase: document.getElementById('app').dataset.phase }; })()");
      check(slug, 'native', 'appStateChange 前后台切换回调不抛错（菜单态保持 menu）', stateRes?.ok === true && stateRes?.phase === 'menu' && npage.exceptions.length === 0, JSON.stringify(stateRes));
      const nativeAppErrors = await appErrorsOf(npage);
      check(slug, 'native', '原生壳全流程零未捕获异常 / 零控制台错误 / 应用 errors 为空', npage.exceptions.length === 0 && npage.consoleErrors.length === 0 && nativeAppErrors.length === 0, `exceptions=${npage.exceptions.length} consoleErrors=${npage.consoleErrors.length} allowed=${npage.allowedConsole.length} appErrors=${nativeAppErrors.length}${npage.exceptions.length ? ' → ' + JSON.stringify(npage.exceptions.slice(0, 2)) : ''}${npage.consoleErrors.length ? ' → ' + JSON.stringify(npage.consoleErrors.slice(0, 2)) : ''}`);
    } finally {
      await cleanup(native.conn, native.edge, null, native.profile);
    }
    scenarios.shots = shots;
  } finally {
    // 无论成败都恢复 sw.js，避免探针版本残留进 dist / 打包
    try {
      writeFileSync(swFile, swBackup, 'utf8');
    } catch {
      /* ignore */
    }
    await cleanup(main.conn, main.edge, server, main.profile);
  }
}

async function main() {
  // 服务器按 app 逐个起；main 先收集整体结果
  for (const slug of SLUGS) {
    console.log(`\n[app-feel2] ===== ${slug} =====`);
    await runApp(slug);
  }
  const appRows = checks.filter((c) => c.app !== 'global');
  const byApp = {};
  for (const slug of SLUGS) {
    const list = appRows.filter((c) => c.app === slug);
    byApp[slug] = { ok: list.every((c) => c.ok), passed: list.filter((c) => c.ok).length, total: list.length, groups: [...new Set(list.map((c) => c.group))] };
  }
  const passed = appRows.filter((c) => c.ok).length;
  const failed = appRows.length - passed;
  const ok = failed === 0;
  const report = {
    generatedAt: new Date().toISOString(),
    suite: 'app-feel2',
    stamp,
    ok,
    passed,
    total: appRows.length,
    apps: byApp,
    checks,
  };
  mkdirSync(probesDir, { recursive: true });
  const reportFile = join(probesDir, `${stamp}-app-feel2.json`);
  writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`\n[app-feel2] ${ok ? 'PASS' : 'FAIL'} ${passed}/${appRows.length} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
  if (!ok) {
    console.log('[app-feel2] 失败项：');
    for (const c of appRows.filter((x) => !x.ok)) console.log(`  - [${c.app} · ${c.group}] ${c.name} — ${c.detail}`);
  }
  // 显式退出：清理阶段可能残留 keep-alive socket / 子进程句柄，不能依赖事件循环自然排空
  process.exit(ok ? 0 : 1);
}

main().catch((error) => {
  console.error('[app-feel2] FATAL', error?.stack ?? error);
  process.exit(1);
});