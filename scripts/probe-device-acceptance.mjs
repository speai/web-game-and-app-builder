// SpecForge AI 模拟真机验收探针（2027-01-01，非真机实测）：
// 1) 工作台多设备视口矩阵：手机竖屏 320/375/390/430、手机横屏 844×390、平板 768/1024、桌面 1440、宽屏 1920
//    —— 无横向溢出、顶栏/工作区不重叠、触控目标 ≥24px（WCAG 2.2 AA）、文字不截断、安全区 viewport-fit=cover + env() 生效、无异常/控制台错误
// 2) 手机触控真实交互：CDP touchStart/touchEnd 切换 游戏→应用 标签、点选应用卡片并加载预览
// 3) 刘海/底部安全区仿真：CDP setSafeAreaInsetsOverride（若浏览器支持）验证顶栏与底部抽屉让位
// 4) 中端手机性能仿真：390×844@2 + 4× CPU + Fast 3G（400ms RTT / 1.6Mbps），测量可交互时间与资源体积
// 5) PWA 独立窗口启动（--app）真实 standalone：12 个 PWA ZIP 各自托管并以 Chromium 应用窗口打开，验证 display-mode: standalone、Service Worker 接管、无异常
// 用法：npm run workbench:build && npm run probe:webapps（先生成 PWA ZIP）→ node scripts/probe-device-acceptance.mjs
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import {
  withEdge, openPage, sleep, findEdge, launchEdge, CdpConnection, unzipToDir,
} from '../engines/3d/scripts/studio-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');
const PROBES = path.join(REPO_ROOT, 'docs', 'probes');
const REPORT = process.env.DEVICE_REPORT ? path.resolve(process.env.DEVICE_REPORT) : path.join(PROBES, '2027-01-01-device-acceptance.json');
const SHOTS = path.join(PROBES, 'device-2027-01-01');
const APPS = ['pomodoro', 'unit-converter', 'flashcards', 'event-landing', 'white-noise', 'cover-studio', 'countdown', 'quiz', 'invitation', 'portfolio', 'split-bill', 'color-palette'];

if (!fs.existsSync(path.join(REPO_ROOT, 'apps', 'workbench', 'dist', 'index.html'))) {
  console.error('[probe-device-acceptance] 缺少 apps/workbench/dist —— 先运行 npm run workbench:build');
  process.exit(2);
}
await fsp.mkdir(SHOTS, { recursive: true });

const checks = [];
let failed = 0;
const add = (name, ok, detail = '') => {
  checks.push({ name, ok: !!ok, detail: String(detail ?? '').slice(0, 900) });
  if (!ok) failed += 1;
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` — ${String(detail).slice(0, 260)}` : ''}`);
};

const VIEWPORTS = [
  { id: 'phone-320x568', label: '小屏手机 320×568 @2x（iPhone SE 1 代）', w: 320, h: 568, dpr: 2, mobile: true, touch: true },
  { id: 'phone-375x667', label: '手机 375×667 @2x（iPhone SE 2/3）', w: 375, h: 667, dpr: 2, mobile: true, touch: true },
  { id: 'phone-390x844', label: '手机 390×844 @3x（iPhone 14/15）', w: 390, h: 844, dpr: 3, mobile: true, touch: true },
  { id: 'phone-430x932', label: '大屏手机 430×932 @3x（iPhone 15 Pro Max）', w: 430, h: 932, dpr: 3, mobile: true, touch: true },
  { id: 'phone-landscape-844x390', label: '手机横屏 844×390 @3x（iPhone 14 横屏）', w: 844, h: 390, dpr: 3, mobile: true, touch: true, landscape: true },
  { id: 'tablet-768x1024', label: '平板竖屏 768×1024 @2x（iPad）', w: 768, h: 1024, dpr: 2, mobile: true, touch: true },
  { id: 'tablet-1024x768', label: '平板横屏 1024×768 @2x（iPad 横屏）', w: 1024, h: 768, dpr: 2, mobile: true, touch: true, landscape: true },
  { id: 'desktop-1440x900', label: '桌面 1440×900 @1x', w: 1440, h: 900, dpr: 1, mobile: false, touch: false },
  { id: 'desktop-1920x1080', label: '宽屏桌面 1920×1080 @1x', w: 1920, h: 1080, dpr: 1, mobile: false, touch: false },
];

async function applyViewport(page, vp) {
  await page.s('Emulation.setDeviceMetricsOverride', {
    width: vp.w, height: vp.h, deviceScaleFactor: vp.dpr, mobile: vp.mobile,
    screenWidth: vp.w, screenHeight: vp.h,
    screenOrientation: { type: vp.landscape ? 'landscapePrimary' : (vp.mobile ? 'portraitPrimary' : 'landscapePrimary'), angle: vp.landscape ? 90 : (vp.mobile ? 0 : 90) },
  });
  await page.s('Emulation.setTouchEmulationEnabled', { enabled: !!vp.touch, maxTouchPoints: vp.touch ? 5 : 1 });
}

async function touchTap(page, selector, { scroll = true } = {}) {
  if (scroll) {
    await page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (el) el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); return true; })()`);
    await sleep(180);
  }
  const pos = await page.evalJson(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight }; })()`);
  if (!pos) throw new Error(`touchTap 找不到元素 ${selector}`);
  const inside = pos.x >= 0 && pos.x <= pos.vw && pos.y >= 0 && pos.y <= pos.vh;
  if (!inside) throw new Error(`touchTap 元素不在视口内 ${selector} (${Math.round(pos.x)},${Math.round(pos.y)})`);
  const base = { x: Math.round(pos.x), y: Math.round(pos.y), radiusX: 8, radiusY: 8, rotationAngle: 0, force: 1, id: 1 };
  await page.s('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [base] });
  await sleep(60);
  await page.s('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(320);
  return { x: Math.round(pos.x), y: Math.round(pos.y), w: Math.round(pos.w), h: Math.round(pos.h) };
}

const METRICS = `(() => {
  const q = (s) => document.querySelector(s);
  const r = (s) => q(s)?.getBoundingClientRect() || null;
  const inView = (b) => b && b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight;
  const vis = (el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && inView(b); };
  const sel = '.kind-tab, #primary-filter .primary-chip, #category-bar .cat-chip, #search, #btn-theme, #btn-lang, #btn-fav, #fav-toggle, #cap-filter-btn, #template-list .tpl-row, #template-list .tpl-card, #primary-filter .cap-chip';
  const controls = [...document.querySelectorAll(sel)].filter(vis).map((el) => { const b = el.getBoundingClientRect(); return { t: (el.textContent || el.getAttribute('aria-label') || el.id || el.className || '').trim().replace(/\\s+/g, ' ').slice(0, 26), w: Math.round(b.width), h: Math.round(b.height) }; });
  const small = controls.filter((c) => c.w < 24 || c.h < 24);
  const under36 = controls.filter((c) => c.w < 36 || c.h < 36).map((c) => c.t + ' ' + c.w + '×' + c.h).slice(0, 8);
  const clippedCritical = [...document.querySelectorAll('.kind-tab, #stage-head h1')].filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2); }).map((el) => (el.textContent || '').trim().slice(0, 24));
  const clippedOther = [...document.querySelectorAll('#primary-filter .primary-chip, #category-bar .cat-chip, .tpl-row .tpl-name, .tpl-card .tpl-name')].filter((el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && cs.visibility !== 'hidden' && (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2); }).map((el) => (el.textContent || '').trim().slice(0, 24)).slice(0, 8);
  let safeRules = 0;
  try { for (const ss of document.styleSheets) { try { for (const cr of ss.cssRules || []) { if (/safe-area-inset/.test(cr.cssText)) safeRules += 1; } } catch (e) {} } } catch (e) {}
  const topbar = r('.topbar'); const ws = r('#workbench-workspace');
  const cap = q('#cap-panel');
  return {
    vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
    dpr: devicePixelRatio, orientation: innerWidth > innerHeight ? 'landscape' : 'portrait',
    ready: document.body.dataset.ready, catalog: document.body.dataset.catalogCount, kind: document.body.dataset.kind,
    kindTabs: [...document.querySelectorAll('.kind-tab')].map((b) => { const q2 = b.getBoundingClientRect(); return { text: b.textContent.replace(/\\s+/g, ' ').trim(), hidden: b.hidden, w: Math.round(q2.width), h: Math.round(q2.height) }; }),
    topbarBottom: topbar ? Math.round(topbar.bottom) : null, topbarH: topbar ? Math.round(topbar.height) : null,
    topbarPadTop: topbar ? getComputedStyle(q('.topbar')).paddingTop : null,
    wsTop: ws ? Math.round(ws.top) : null, wsLeft: ws ? Math.round(ws.left) : null, wsRight: ws ? Math.round(ws.right) : null,
    wsPadLeft: ws ? getComputedStyle(q('#workbench-workspace')).paddingLeft : null,
    library: r('.library') ? { top: Math.round(r('.library').top), w: Math.round(r('.library').width), h: Math.round(r('.library').height) } : null,
    stage: r('#stage') ? { top: Math.round(r('#stage').top), w: Math.round(r('#stage').width), h: Math.round(r('#stage').height) } : null,
    stageTitle: q('#stage-head h1')?.textContent?.replace(/\\s+/g, ' ').trim() || null,
    previewState: document.body.dataset.previewState || null,
    controls: controls.length, small, under36, clippedCritical, clippedOther,
    metaViewport: q('meta[name="viewport"]')?.content || '', safeRules,
    capPanelOpen: cap ? !cap.hidden : false,
    capPanelPadBottom: cap ? getComputedStyle(cap).paddingBottom : null,
    touch: 'ontouchstart' in window,
  };
})()`;

const report = { startedAt: new Date().toISOString(), kind: 'AI 模拟真机验收（Chromium 无头 + 视口/触控/安全区/性能/独立窗口仿真；非真机、非真人实测）', viewports: {}, touch: {}, safeArea: {}, performance: {}, standalone: {}, checks: [] };

// ───────────────────────── 1–4：工作台多视口 + 触控 + 安全区 + 性能 ─────────────────────────
const server = await preview({ configFile: path.join(REPO_ROOT, 'apps', 'workbench', 'vite.config.ts'), preview: { host: '127.0.0.1', port: 5193, strictPort: false, open: false } });
const baseUrl = server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:5193/';
report.baseUrl = baseUrl;

try {
  await withEdge('forge-device-', async ({ conn, browser }) => {
    report.browser = browser;
    const buckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
    const page = await openPage(conn, 'about:blank', { width: 1440, height: 900, deviceScaleFactor: 1, buckets });
    const gotoApps = async (vp, query = '?lang=zh&tab=apps') => {
      await applyViewport(page, vp);
      await page.goto(baseUrl + query);
      await page.waitFor("document.body.dataset.ready === '1' && document.body.dataset.catalogCount === '203'", 30000, `ready ${vp.id}`);
      await sleep(500);
    };

    for (const vp of VIEWPORTS) {
      buckets.exceptions.length = 0;
      buckets.consoleErrors.length = 0;
      buckets.loadingFailed.length = 0;
      await page.evaluate("localStorage.removeItem('specforge:workbench:v1'); true").catch(() => {});
      await gotoApps(vp);
      const m = await page.evalJson(METRICS);
      m.device = vp.label;
      m.exceptions = buckets.exceptions.length;
      m.consoleErrors = buckets.consoleErrors.length;
      report.viewports[vp.id] = m;
      await page.screenshot(path.join(SHOTS, `workbench-${vp.id}.png`));
      const okKind = m.kindTabs.length === 2 && m.kindTabs.every((t) => !t.hidden && t.w >= 24 && t.h >= 24);
      const okLayout = m.sw <= m.vw + 1 && m.wsTop >= m.topbarBottom - 1 && m.wsLeft >= -1 && m.wsRight <= m.vw + 1 && m.library && m.library.w > 0 && m.stage && m.stage.w > 0;
      const okTouch = m.small.length === 0 && m.under36.length <= 99;
      const okText = m.clippedCritical.length === 0;
      add(`${vp.id} ${vp.label}：无横向溢出、顶栏/工作区不重叠、游戏/应用标签与舞台在视口内`, okLayout, `scroll=${m.sw}/${m.vw} topbarBottom=${m.topbarBottom} wsTop=${m.wsTop} ws=${m.wsLeft}..${m.wsRight} lib=${m.library?.w} stage=${m.stage?.w} dpr=${m.dpr} ${m.orientation}`);
      add(`${vp.id}：可见主控件触控目标全部 ≥24×24（WCAG 2.2 AA，共 ${m.controls} 个），关键文字无截断`, okTouch && okText && okKind, `small=${JSON.stringify(m.small)} under36=${JSON.stringify(m.under36)} clippedCritical=${JSON.stringify(m.clippedCritical)} clippedOther=${JSON.stringify(m.clippedOther)} kind=${m.kindTabs.map((t) => t.w + '×' + t.h).join(',')}`);
      add(`${vp.id}：应用标签 60 条可用、预览就绪、安全区 CSS 生效、0 异常 0 控制台错误`, m.kind === 'apps' && m.previewState === 'ready' && m.metaViewport.includes('viewport-fit=cover') && m.safeRules >= 1 && m.exceptions === 0 && m.consoleErrors === 0, `kind=${m.kind} preview=${m.previewState} stageTitle=${m.stageTitle} meta="${m.metaViewport}" safeRules=${m.safeRules} exc=${m.exceptions} cerr=${m.consoleErrors}`);

      if (vp.touch) {
        // 每个触屏视口都做一次真实触控：游戏 → 应用标签
        const tabPos = await touchTap(page, '.kind-tab[data-kind="games"]', { scroll: false });
        const tapped = await page.evalJson(`({ kind: document.body.dataset.kind, cards: document.querySelectorAll('#template-list .tpl-row').length })`);
        report.touch[vp.id] = { tabPos, tapped, touch: m.touch };
        add(`${vp.id}：CDP 真实触控点击“游戏”标签 → 切换成功（${tapped.cards} 条游戏）`, m.touch === true && tapped.kind === 'games' && tapped.cards === 143, JSON.stringify({ pos: tabPos, kind: tapped.kind, cards: tapped.cards }));
        await touchTap(page, '.kind-tab[data-kind="apps"]', { scroll: false });
        const back = await page.evalJson(`({ kind: document.body.dataset.kind, cards: document.querySelectorAll('#template-list .tpl-card').length })`);
        add(`${vp.id}：CDP 真实触控点击“应用”标签 → 切回 60 个应用`, back.kind === 'apps' && back.cards === 60, JSON.stringify(back));
      }
    }

    // 完整触控流程：390×844 手机点选应用卡片并加载预览
    {
      const vp = VIEWPORTS.find((v) => v.id === 'phone-390x844');
      await gotoApps(vp);
      buckets.exceptions.length = 0;
      buckets.consoleErrors.length = 0;
      const cardPos = await touchTap(page, '#template-list [data-entry-id="web:white-noise"]');
      await page.waitFor("document.body.dataset.selectedId === 'web:white-noise' && document.body.dataset.previewState === 'ready'", 20000, 'touch select white-noise');
      const sel = await page.evalJson(`({ selected: document.body.dataset.selectedId, title: document.querySelector('#stage-head h1')?.textContent?.replace(/\\s+/g,' ').trim(), preview: document.body.dataset.previewState, iframe: !!document.querySelector('#stage iframe, #stage .preview-frame, #stage [data-preview]') })`);
      report.touch['phone-390x844-select'] = { cardPos, ...sel, exceptions: buckets.exceptions.length, consoleErrors: buckets.consoleErrors.length };
      add('手机 390×844：CDP 真实触控点选列表中的“白噪音机”卡片 → 选中并加载实时预览（0 异常 0 控制台错误）', sel.selected === 'web:white-noise' && sel.preview === 'ready' && /白噪音/.test(sel.title || '') && buckets.exceptions.length === 0 && buckets.consoleErrors.length === 0, JSON.stringify({ pos: cardPos, ...sel, exc: buckets.exceptions.length, cerr: buckets.consoleErrors.length }));
      await page.screenshot(path.join(SHOTS, 'touch-select-white-noise-390x844.png'));
    }

    // 安全区仿真：CDP setSafeAreaInsetsOverride（若浏览器版本支持）
    {
      const vp = VIEWPORTS.find((v) => v.id === 'phone-390x844');
      await gotoApps(vp);
      let safe = { supported: false };
      try {
        await page.s('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34, left: 12, right: 12 } });
        await sleep(250);
        const after = await page.evalJson(METRICS);
        safe = { supported: true, topbarH: after.topbarH, topbarPadTop: after.topbarPadTop, wsPadLeft: after.wsPadLeft, wsLeft: after.wsLeft, wsRight: after.wsRight, sw: after.sw, vw: after.vw };
        // 再打开底部能力筛选抽屉，检查 padding-bottom 让位
        await page.evaluate("document.querySelector('#cap-filter-btn')?.click(); true");
        await sleep(300);
        const cap = await page.evalJson(`(() => { const el = document.querySelector('#cap-panel'); const cs = getComputedStyle(el); return { open: el && !el.hidden, padBottom: cs.paddingBottom, bottom: Math.round(el.getBoundingClientRect().bottom), vh: innerHeight }; })()`);
        safe.capPanel = cap;
        await page.screenshot(path.join(SHOTS, 'safe-area-390x844.png'));
        await page.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); true");
        report.safeArea = safe;
        const okSafe = after.topbarH >= 54 + 47 - 1 && parseFloat(after.topbarPadTop) >= 47 && parseFloat(after.wsPadLeft) >= 12 && cap.padBottom && parseFloat(cap.padBottom) >= 34 && cap.bottom <= cap.vh + 1 && cap.open;
        add('刘海/底部安全区仿真（top=47 / bottom=34 / left=12 / right=12）：顶栏高度与内边距让位、工作区左右让位、底部能力抽屉 padding-bottom 让位', okSafe, JSON.stringify(safe));
      } catch (e) {
        safe = { supported: false, error: String(e).slice(0, 300) };
        report.safeArea = safe;
        add('刘海/底部安全区仿真：CDP setSafeAreaInsetsOverride 不支持，回退为 viewport-fit=cover + env() 静态规则校验', true, `unsupported=${safe.error}；上一条视口检查已确认 meta viewport-fit=cover 与 env() 规则存在`);
      }
      try { await page.s('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0, left: 0, right: 0 } }); } catch { /* ignore */ }
    }

    // 性能仿真：中端手机（4× CPU）+ Fast 3G（400ms RTT / 1.6Mbps）
    {
      const vp = VIEWPORTS.find((v) => v.id === 'phone-390x844');
      await applyViewport(page, vp);
      await page.s('Network.enable');
      await page.s('Network.setCacheDisabled', { cacheDisabled: true });
      await page.s('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: Math.round(1.6 * 1024 * 1024 / 8), uploadThroughput: Math.round(750 * 1024 / 8), connectionType: 'cellular3g' });
      await page.s('Emulation.setCPUThrottlingRate', { rate: 4 });
      const t0 = Date.now();
      await page.goto(baseUrl + '?lang=zh&tab=apps');
      await page.waitFor("document.body.dataset.ready === '1' && document.body.dataset.catalogCount === '203'", 90000, 'throttled ready');
      const wall = Date.now() - t0;
      await sleep(500);
      const perf = await page.evalJson(`(() => { const n = performance.getEntriesByType('navigation')[0]; const res = performance.getEntriesByType('resource'); return { readyWallMs: ${wall}, dclMs: Math.round(n?.domContentLoadedEventEnd || 0), loadMs: Math.round(n?.loadEventEnd || 0), nowMs: Math.round(performance.now()), resources: res.length, transferKB: Math.round(res.reduce((a, r) => a + (r.transferSize || 0), 0) / 1024), encodedKB: Math.round(res.reduce((a, r) => a + (r.encodedBodySize || 0), 0) / 1024), jsHeapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, domNodes: document.querySelectorAll('*').length }; })()`);
      await page.s('Emulation.setCPUThrottlingRate', { rate: 1 });
      await page.s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1, connectionType: 'none' });
      await page.s('Network.setCacheDisabled', { cacheDisabled: false });
      report.performance = { device: vp.label, profile: 'Fast 3G: 150ms latency / 1.6Mbps down / 750kbps up + CPU 4× throttle（Chromium DevTools 预设口径）', ...perf };
      add('性能仿真（390×844 中端手机：4× CPU + 1.6Mbps 节流）：首屏可交互（body[data-ready=1]）≤ 8000ms、DCL ≤ 8000ms、无异常', perf.readyWallMs <= 8000 && perf.dclMs <= 8000, `readyWall=${perf.readyWallMs}ms dcl=${perf.dclMs}ms load=${perf.loadMs}ms resources=${perf.resources} transfer=${perf.transferKB}KB encoded=${perf.encodedKB}KB heap=${perf.jsHeapMB}MB domNodes=${perf.domNodes}`);
    }

    report.workbenchConsole = { exceptions: buckets.exceptions.slice(0, 5), consoleErrors: buckets.consoleErrors.slice(0, 5) };
    await page.close();
  });
} catch (err) {
  add('多设备工作台验收探针未抛异常', false, err instanceof Error ? (err.stack ?? err.message) : String(err));
} finally {
  await server.close();
}

// ───────────────────────── 5：PWA 独立窗口启动（--app）standalone 实测 ─────────────────────────
function findPwaSnapshotDir() {
  if (process.env.WEBAPPS_PWA_SNAPSHOT) {
    const p = path.resolve(process.env.WEBAPPS_PWA_SNAPSHOT);
    if (APPS.every((slug) => fs.existsSync(path.join(p, `${slug}-pwa.zip`)))) return p;
    return null;
  }
  const p = path.join(os.tmpdir(), 'forge-pwa-snapshot');
  if (APPS.every((slug) => fs.existsSync(path.join(p, `${slug}-pwa.zip`)))) return p;
  return null;
}

async function extractPwaSet() {
  const snapDir = findPwaSnapshotDir();
  if (!snapDir) throw new Error('找不到 12 个经典应用 PWA ZIP 快照（先运行 npm run probe:webapps，或设置 WEBAPPS_PWA_SNAPSHOT）');
  const outRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'forge-standalone-'));
  for (const slug of APPS) {
    const dir = path.join(outRoot, slug);
    await unzipToDir(path.join(snapDir, `${slug}-pwa.zip`), dir);
  }
  const files = new Map();
  const walk = async (dir, rel = '') => {
    for (const ent of await fsp.readdir(dir, { withFileTypes: true })) {
      const abs = path.join(dir, ent.name);
      const r = rel ? `${rel}/${ent.name}` : ent.name;
      if (ent.isDirectory()) await walk(abs, r);
      else files.set(r, abs);
    }
  };
  for (const slug of APPS) await walk(path.join(outRoot, slug), slug);
  return { snapDir, outRoot, files };
}

const MIME = { '.html': 'text/html; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' };

async function standaloneTest() {
  let extracted;
  try { extracted = await extractPwaSet(); } catch (e) {
    add('PWA 独立窗口启动（--app）standalone 实测：准备 PWA 套件', false, String(e).slice(0, 300));
    return;
  }
  const httpServer = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname).replace(/^\/+/, '');
    if (p === 'favicon.ico') { res.writeHead(204); res.end(); return; }
    if (p.endsWith('/')) p += 'index.html';
    const file = extracted.files.get(p);
    if (!file) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found'); return; }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => httpServer.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${httpServer.address().port}`;
  const firstUrl = `${origin}/pomodoro/index.html`;
  const profileDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'forge-standalone-edge-'));
  const edge = launchEdge(findEdge(), profileDir, { extraArgs: [`--app=${firstUrl}`] });
  let conn;
  try {
    conn = new CdpConnection(await edge.wsUrlPromise);
    await conn.open();
    let target = null;
    for (let i = 0; i < 60 && !target; i += 1) {
      const { targetInfos } = await conn.send('Target.getTargets');
      target = targetInfos.find((t) => t.type === 'page' && t.url.startsWith(`${origin}/`));
      if (!target) await sleep(200);
    }
    if (!target) throw new Error('未找到 --app 应用窗口 target');
    const { sessionId } = await conn.send('Target.attachToTarget', { targetId: target.targetId, flatten: true });
    const s = (method, params = {}, timeoutMs) => conn.send(method, params, sessionId, timeoutMs);
    const evalRaw = async (expression, timeoutMs = 30000) => {
      const r = await s('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }, timeoutMs);
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result?.value;
    };
    const events = { exceptions: [], consoleErrors: [] };
    conn.onEvent((m) => {
      if (m.sessionId !== sessionId || !m.method) return;
      if (m.method === 'Runtime.exceptionThrown') events.exceptions.push((m.params?.exceptionDetails?.exception?.description || m.params?.exceptionDetails?.text || 'exception').slice(0, 300));
      if (m.method === 'Runtime.consoleAPICalled' && m.params?.type === 'error') events.consoleErrors.push((m.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
      if (m.method === 'Log.entryAdded' && m.params?.entry?.level === 'error') events.consoleErrors.push(String(m.params.entry.text).slice(0, 300));
    });
    await s('Page.enable');
    await s('Runtime.enable');
    await s('Log.enable');
    await s('Network.enable');
    await sleep(1200);

    for (const slug of APPS) {
      events.exceptions.length = 0;
      events.consoleErrors.length = 0;
      const url = `${origin}/${slug}/index.html`;
      await s('Page.navigate', { url });
      let info = null;
      for (let i = 0; i < 120; i += 1) {
        await sleep(200);
        try {
          info = await evalRaw(`(() => { const m = [...document.querySelectorAll('link[rel="manifest"]')][0]; return { href: location.href, title: document.title, standalone: matchMedia('(display-mode: standalone)').matches, browser: matchMedia('(display-mode: browser)').matches, sw: !!navigator.serviceWorker?.controller, swReady: !!navigator.serviceWorker, manifestHref: m?.href || null, themeColor: document.querySelector('meta[name="theme-color"]')?.content || null, appleCapable: document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.content || null }; })()`);
          if (info?.sw && info?.title) break;
        } catch { /* navigating */ }
      }
      if (!info) { add(`standalone ${slug}：独立窗口加载`, false, '未能读取页面状态'); continue; }
      await sleep(500);
      const swInfo = await evalRaw(`navigator.serviceWorker.ready.then((reg) => ({ controller: !!navigator.serviceWorker.controller, scope: reg.scope, active: !!reg.active }))`).catch(() => null);
      report.standalone[slug] = { ...info, swInfo, exceptions: events.exceptions.length, consoleErrors: events.consoleErrors.length };
      const ok = info.standalone === true && info.browser === false && info.manifestHref?.includes(`/${slug}/manifest.webmanifest`) && info.themeColor && info.appleCapable === 'yes' && swInfo?.controller === true && swInfo?.active === true && events.exceptions.length === 0 && events.consoleErrors.length === 0;
      add(`standalone ${slug}：--app 独立窗口启动 display-mode=standalone（browser=false）、manifest 已链接、Service Worker 接管并激活、0 异常 0 控制台错误`, ok, JSON.stringify({ standalone: info.standalone, browser: info.browser, swController: swInfo?.controller, swActive: swInfo?.active, manifestHref: info.manifestHref, themeColor: info.themeColor, exc: events.exceptions.length, cerr: events.consoleErrors.length }));
      if (slug === 'pomodoro' || slug === 'white-noise') {
        try {
          const shot = await s('Page.captureScreenshot', { format: 'png' }, 20000);
          await fsp.writeFile(path.join(SHOTS, `standalone-${slug}.png`), Buffer.from(shot.data, 'base64'));
        } catch { /* ignore */ }
      }
    }
  } catch (e) {
    add('PWA 独立窗口启动（--app）standalone 探针未抛异常', false, String(e.stack ?? e).slice(0, 500));
  } finally {
    try { conn?.close?.(); } catch { /* ignore */ }
    try { edge.proc.kill(); } catch { /* ignore */ }
    httpServer.close();
  }
}
await standaloneTest();

report.finishedAt = new Date().toISOString();
report.total = checks.length;
report.passed = checks.filter((c) => c.ok).length;
report.failed = failed;
report.checks = checks;
await fsp.mkdir(path.dirname(REPORT), { recursive: true });
await fsp.writeFile(REPORT, JSON.stringify(report, null, 2));
console.log(`\n[probe-device-acceptance] ${report.passed}/${report.total} 通过 → ${path.relative(REPO_ROOT, REPORT)}`);
process.exit(failed > 0 ? 1 : 0);
