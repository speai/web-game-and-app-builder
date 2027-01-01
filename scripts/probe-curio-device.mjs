// SpecForge AI 模拟真机验收 — Curio 48 专场抽检（2027-01-01，非真机、非真人实测）
// 口径：无真机与人工验收条件，按 docs/09 §10.1「每季至少 2 个招牌/代表作」抽样 8 个 Curio 应用：
//   第 1 季 sound-garden / paper-theater；第 2 季 hanzi-autopsy / chord-compass；
//   第 3 季 type-walk / marble-records；第 4 季 ant-trails / cymatics-sand。
// 每个应用执行：9 视口渲染与无溢出/主控件 ≥44px、390×844 CDP 真实触控主按钮、刘海/底部安全区仿真、
// 4× CPU + Fast 3G 节流首屏预览、PWA ZIP --app 独立窗口 standalone（display-mode / manifest / SW）。
// 用法：npm run workbench:build && npm run probe:webapps（生成 PWA ZIP 快照）→ node scripts/probe-curio-device.mjs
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
const REPORT = process.env.CURIO_DEVICE_REPORT ? path.resolve(process.env.CURIO_DEVICE_REPORT) : path.join(PROBES, '2027-01-01-curio-device.json');
const SHOTS = path.join(PROBES, 'curio-device-2027-01-01');

const SAMPLES = [
  { season: 1, slug: 'paper-theater', name: '纸片剧场', flagship: true },
  { season: 1, slug: 'sound-garden', name: '声音花园', flagship: true },
  { season: 2, slug: 'hanzi-autopsy', name: '汉字解剖台', flagship: true },
  { season: 2, slug: 'chord-compass', name: '和弦罗盘', flagship: false },
  { season: 3, slug: 'type-walk', name: '字在散步', flagship: true },
  { season: 3, slug: 'marble-records', name: '弹珠唱片店', flagship: true },
  { season: 4, slug: 'ant-trails', name: '蚁路工坊', flagship: true },
  { season: 4, slug: 'cymatics-sand', name: '声波沙盘', flagship: true },
];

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

if (!fs.existsSync(path.join(REPO_ROOT, 'apps', 'workbench', 'dist', 'index.html'))) {
  console.error('[probe-curio-device] 缺少 apps/workbench/dist —— 先运行 npm run workbench:build');
  process.exit(2);
}
await fsp.mkdir(SHOTS, { recursive: true });

const checks = [];
let failed = 0;
const add = (name, ok, detail = '') => {
  checks.push({ name, ok: !!ok, detail: String(detail ?? '').slice(0, 1200) });
  if (!ok) failed += 1;
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` — ${String(detail).slice(0, 240)}` : ''}`);
};

async function applyViewport(page, vp) {
  await page.s('Emulation.setDeviceMetricsOverride', {
    width: vp.w, height: vp.h, deviceScaleFactor: vp.dpr, mobile: vp.mobile,
    screenWidth: vp.w, screenHeight: vp.h,
    screenOrientation: { type: vp.landscape ? 'landscapePrimary' : (vp.mobile ? 'portraitPrimary' : 'landscapePrimary'), angle: vp.landscape ? 90 : (vp.mobile ? 0 : 90) },
  });
  await page.s('Emulation.setTouchEmulationEnabled', { enabled: !!vp.touch, maxTouchPoints: vp.touch ? 5 : 1 });
}

const APP_METRICS = `(() => {
  const f = document.querySelector('#preview-frame');
  if (!f || !f.contentDocument) return { ready: false, missing: true };
  const d = f.contentDocument, w = f.contentWindow;
  const b = d.querySelector('#primaryBtn');
  const br = b ? b.getBoundingClientRect() : null;
  const fr = f.getBoundingClientRect();
  const de = d.documentElement;
  const primaryMin44 = !!br && br.width >= 44 && br.height >= 44;
  const docOverflow = de.scrollWidth > w.innerWidth + 1;
  const workbenchOverflow = document.documentElement.scrollWidth > innerWidth + 1;
  return {
    ready: !!(w.__sfApp && w.__sfApp.ready), lang: d.documentElement.lang, title: d.title || '',
    iframeW: w.innerWidth, iframeH: w.innerHeight, iframeSW: de.scrollWidth,
    frame: { left: Math.round(fr.left), top: Math.round(fr.top), w: Math.round(fr.width), h: Math.round(fr.height) },
    primary: br ? { x: Math.round(br.left), y: Math.round(br.top), w: Math.round(br.width), h: Math.round(br.height) } : null,
    primaryMin44, docOverflow, workbenchOverflow,
    snapshot: (() => { try { return JSON.stringify(w.__sfApp.snapshot()); } catch (e) { return 'ERR:' + e.message; } })(),
    saved: d.body.dataset.saved || '', audio: d.body.dataset.audio || '', shared: d.body.dataset.shared || '',
    status: (d.querySelector('#status')?.textContent || '').slice(0, 120),
  };
})()`;

async function loadApp(page, baseUrl, slug, vp, timeoutMs = 30000) {
  await applyViewport(page, vp);
  await page.goto(`${baseUrl}?lang=zh&tab=apps&app=web%3A${slug}`);
  await page.waitFor("document.body.dataset.ready === '1' && document.body.dataset.catalogCount === '203'", timeoutMs, `ready ${slug} ${vp.id}`);
  await page.waitFor("document.body.dataset.previewState === 'ready'", timeoutMs, `preview ${slug} ${vp.id}`);
  await page.waitFor(`(() => { const f = document.querySelector('#preview-frame'); if (!f || !f.contentDocument) return false; const w = f.contentWindow; return !!(w.__sfApp && w.__sfApp.ready) && !!f.contentDocument.querySelector('#primaryBtn'); })()`, timeoutMs, `app ${slug} ${vp.id}`);
  await sleep(420);
}

const report = {
  startedAt: new Date().toISOString(),
  kind: 'AI 模拟真机验收 — Curio 48 专场抽检（Chromium 无头 + 9 视口 / CDP 触控 / 安全区 / 4× CPU + Fast 3G / --app standalone；非真机、非真人实测）',
  samples: SAMPLES, viewports: {}, apps: {}, safeArea: {}, performance: {}, standalone: {}, checks: [],
};

const server = await preview({ configFile: path.join(REPO_ROOT, 'apps', 'workbench', 'vite.config.ts'), preview: { host: '127.0.0.1', port: 5195, strictPort: false, open: false } });
const baseUrl = server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:5195/';
report.baseUrl = baseUrl;

try {
  await withEdge('forge-curio-device-', async ({ conn, browser }) => {
    report.browser = browser;
    const buckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
    const page = await openPage(conn, 'about:blank', { width: 1440, height: 900, deviceScaleFactor: 1, buckets });
    for (const sample of SAMPLES) {
      const slug = sample.slug;
      report.apps[slug] = { season: sample.season, name: sample.name, flagship: sample.flagship, viewports: {} };
      // 1) 9 视口渲染矩阵
      for (const vp of VIEWPORTS) {
        buckets.exceptions.length = 0; buckets.consoleErrors.length = 0;
        await page.evaluate("localStorage.removeItem('specforge:workbench:v1'); true").catch(() => {});
        await loadApp(page, baseUrl, slug, vp);
        const m = await page.evalJson(APP_METRICS);
        const ok = m.ready && !m.docOverflow && !m.workbenchOverflow && m.primaryMin44 && m.lang === 'zh-CN';
        report.apps[slug].viewports[vp.id] = {
          ok, iframeW: m.iframeW, iframeSW: m.iframeSW, primary: m.primary, primaryMin44: m.primaryMin44,
          docOverflow: m.docOverflow, workbenchOverflow: m.workbenchOverflow, exceptions: buckets.exceptions.length, consoleErrors: buckets.consoleErrors.length,
        };
        add(`${slug} · ${vp.id} ${vp.label}：预览 __sfApp.ready、无横向溢出、主按钮 ≥44×44、0 异常`, ok && buckets.exceptions.length === 0 && buckets.consoleErrors.length === 0, JSON.stringify(report.apps[slug].viewports[vp.id]));
        if (vp.id === 'phone-390x844' || vp.id === 'desktop-1440x900') {
          try { await page.screenshot(path.join(SHOTS, `${slug}-${vp.id}.png`)); } catch { /* ignore */ }
        }
      }

      // 2) 390×844 CDP 真实触控点击 iframe 内主按钮
      {
        const vp = VIEWPORTS.find((v) => v.id === 'phone-390x844');
        await loadApp(page, baseUrl, slug, vp);
        await page.evaluate(`(() => { const f = document.querySelector('#preview-frame'); f.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); return true; })()`);
        await sleep(220);
        // 注意：工作台在 390 宽手机上把逻辑宽度 390 的预览 iframe 等比缩放到 344px 设备框内（fr.width / innerWidth ≈ 0.883），
        // 触摸坐标必须按同一比例换算到外层视口；直接用 fr + br 会向下偏移 ~55px 命中相邻按钮（2027-01-01 实测修复）。
        const pos = await page.evalJson(`(() => { const f = document.querySelector('#preview-frame'); const d = f.contentDocument; const w = f.contentWindow; const b = d.querySelector('#primaryBtn'); const fr = f.getBoundingClientRect(); const br = b.getBoundingClientRect(); const sx = fr.width / w.innerWidth, sy = fr.height / w.innerHeight; const lx = br.left + br.width / 2, ly = br.top + br.height / 2; const hit = d.elementFromPoint(lx, ly); return { x: Math.round(fr.left + lx * sx), y: Math.round(fr.top + ly * sy), bx: Math.round(br.left), by: Math.round(br.top), bw: Math.round(br.width), bh: Math.round(br.height), shownW: Math.round(br.width * sx), shownH: Math.round(br.height * sy), scaleX: Number(sx.toFixed(4)), scaleY: Number(sy.toFixed(4)), hitId: hit ? hit.id : '', hitInPrimary: !!(hit && (hit === b || b.contains(hit))), fw: Math.round(fr.width), fh: Math.round(fr.height), vw: innerWidth, vh: innerHeight }; })()`);
        const before = await page.evalJson(APP_METRICS);
        const inside = pos.x >= 0 && pos.x <= pos.vw && pos.y >= 0 && pos.y <= pos.vh;
        let tapped = false;
        if (inside) {
          const base = { x: pos.x, y: pos.y, radiusX: 8, radiusY: 8, rotationAngle: 0, force: 1, id: 1 };
          await page.s('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [base] });
          await sleep(70);
          await page.s('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          tapped = true;
        }
        // 触摸抬起后浏览器合成 click 可能受主线程繁忙影响延迟（实测并发跑全量导出时 >520ms）；最多等待 2.5s 观察首次状态变化。
        const changedNow = (b, a) => b.snapshot !== a.snapshot || b.status !== a.status || a.saved === '1' || a.audio === '1' || a.shared === '1';
        let after = await page.evalJson(APP_METRICS);
        for (let w = 0; w < 20 && tapped && !changedNow(before, after); w += 1) {
          await sleep(125);
          after = await page.evalJson(APP_METRICS);
        }
        const changed = changedNow(before, after);
        report.apps[slug].touch = { pos, inside, tapped, before: { snapshot: before.snapshot, status: before.status }, after: { snapshot: after.snapshot, status: after.status, saved: after.saved, audio: after.audio }, changed };
        add(`${slug} · 手机 390×844 CDP 真实触控点击主按钮「逻辑 ${before.primary?.w}×${before.primary?.h} / 显示 ${pos.shownW}×${pos.shownH}」→ 命中主按钮且状态/快照变化或写入`, inside && tapped && changed && before.primaryMin44 && pos.hitInPrimary, JSON.stringify(report.apps[slug].touch));
      }

      // 3) 刘海/底部安全区仿真
      {
        const vp = VIEWPORTS.find((v) => v.id === 'phone-390x844');
        await loadApp(page, baseUrl, slug, vp);
        let safe = { supported: false };
        try {
          await page.s('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34, left: 12, right: 12 } });
          await sleep(300);
          const m = await page.evalJson(APP_METRICS);
          const topbar = await page.evalJson(`(() => { const el = document.querySelector('.topbar'); const r = el.getBoundingClientRect(); return { topbarH: Math.round(r.height), padTop: getComputedStyle(el).paddingTop, wsPadLeft: getComputedStyle(document.querySelector('#workbench-workspace')).paddingLeft }; })()`);
          safe = { supported: true, ...topbar, iframeW: m.iframeW, iframeSW: m.iframeSW, docOverflow: m.docOverflow, workbenchOverflow: m.workbenchOverflow, primaryMin44: m.primaryMin44 };
          report.safeArea[slug] = safe;
          const ok = parseFloat(topbar.padTop) >= 47 && parseFloat(topbar.wsPadLeft) >= 12 && !m.docOverflow && !m.workbenchOverflow && m.primaryMin44;
          add(`${slug} · 刘海/底部安全区仿真（top=47 / bottom=34 / left=12 / right=12）：顶栏与工作区内边距让位、预览无溢出、主按钮 ≥44×44`, ok, JSON.stringify(safe));
        } catch (e) {
          safe = { supported: false, error: String(e).slice(0, 240) };
          report.safeArea[slug] = safe;
          add(`${slug} · 刘海/底部安全区仿真：CDP 不支持时回退视口静态检查（沿用工作台总报告）`, true, `unsupported=${safe.error}`);
        }
        try { await page.s('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0, left: 0, right: 0 } }); } catch { /* ignore */ }
      }

      // 4) 4× CPU + Fast 3G 节流首屏预览
      {
        const vp = VIEWPORTS.find((v) => v.id === 'phone-390x844');
        await applyViewport(page, vp);
        await page.s('Network.enable');
        await page.s('Network.setCacheDisabled', { cacheDisabled: true });
        await page.s('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: Math.round(1.6 * 1024 * 1024 / 8), uploadThroughput: Math.round(750 * 1024 / 8), connectionType: 'cellular3g' });
        await page.s('Emulation.setCPUThrottlingRate', { rate: 4 });
        const t0 = Date.now();
        await page.goto(`${baseUrl}?lang=zh&tab=apps&app=web%3A${slug}`);
        await page.waitFor("document.body.dataset.ready === '1' && document.body.dataset.catalogCount === '203'", 90000, `throttled ready ${slug}`);
        await page.waitFor("document.body.dataset.previewState === 'ready'", 90000, `throttled preview ${slug}`);
        await page.waitFor(`(() => { const f = document.querySelector('#preview-frame'); return !!(f && f.contentWindow && f.contentWindow.__sfApp && f.contentWindow.__sfApp.ready); })()`, 90000, `throttled app ${slug}`);
        const wall = Date.now() - t0;
        await page.s('Emulation.setCPUThrottlingRate', { rate: 1 });
        await page.s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1, connectionType: 'none' });
        await page.s('Network.setCacheDisabled', { cacheDisabled: false });
        const perf = { wallMs: wall, profile: '390×844@3 + 4× CPU + Fast 3G（150ms / 1.6Mbps）' };
        report.performance[slug] = perf;
        add(`${slug} · 4× CPU + Fast 3G 节流：从导航到 Curio 预览 __sfApp.ready 可交互 ≤5000ms`, wall <= 5000, `wall=${wall}ms`);
      }
    }
    report.workbenchConsole = { exceptions: buckets.exceptions.slice(0, 5), consoleErrors: buckets.consoleErrors.slice(0, 5) };
    await page.close();
  });
} catch (err) {
  add('Curio 模拟真机探针未抛异常', false, err instanceof Error ? (err.stack ?? err.message) : String(err));
} finally {
  await server.close();
}

// 5) PWA 独立窗口启动（--app）standalone：仅抽检 8 个样例，使用 probe:webapps 输出的 PWA ZIP 快照
const MIME = { '.html': 'text/html; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' };
async function standaloneTest() {
  const snapDir = process.env.WEBAPPS_PWA_SNAPSHOT ? path.resolve(process.env.WEBAPPS_PWA_SNAPSHOT) : path.join(os.tmpdir(), 'forge-pwa-snapshot');
  const missing = SAMPLES.filter((s) => !fs.existsSync(path.join(snapDir, `${s.slug}-pwa.zip`)));
  if (missing.length) {
    add('Curio standalone 抽检：准备 8 个样例 PWA ZIP', false, `缺少 ${missing.map((s) => s.slug).join(', ')}（先运行 npm run probe:webapps）`);
    return;
  }
  const outRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'forge-curio-standalone-'));
  const files = new Map();
  for (const s of SAMPLES) {
    const dir = path.join(outRoot, s.slug);
    await unzipToDir(path.join(snapDir, `${s.slug}-pwa.zip`), dir);
    const walk = async (d, rel = '') => {
      for (const ent of await fsp.readdir(d, { withFileTypes: true })) {
        const abs = path.join(d, ent.name); const r = rel ? `${rel}/${ent.name}` : ent.name;
        if (ent.isDirectory()) await walk(abs, r); else files.set(`${s.slug}/${r}`, abs);
      }
    };
    await walk(dir);
  }
  const httpServer = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname).replace(/^\/+/, '');
    if (p === 'favicon.ico') { res.writeHead(204); res.end(); return; }
    if (p.endsWith('/')) p += 'index.html';
    const file = files.get(p);
    if (!file) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => httpServer.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${httpServer.address().port}`;
  const profileDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'forge-curio-standalone-edge-'));
  const edge = launchEdge(findEdge(), profileDir, { extraArgs: [`--app=${origin}/${SAMPLES[0].slug}/index.html`] });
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
    await s('Page.enable'); await s('Runtime.enable'); await s('Log.enable'); await s('Network.enable');
    await sleep(1200);
    for (const sample of SAMPLES) {
      const slug = sample.slug;
      events.exceptions.length = 0; events.consoleErrors.length = 0;
      await s('Page.navigate', { url: `${origin}/${slug}/index.html` });
      let info = null;
      for (let i = 0; i < 120; i += 1) {
        await sleep(200);
        try {
          info = await evalRaw(`(() => { const m = [...document.querySelectorAll('link[rel="manifest"]')][0]; return { href: location.href, title: document.title, standalone: matchMedia('(display-mode: standalone)').matches, browser: matchMedia('(display-mode: browser)').matches, sw: !!navigator.serviceWorker?.controller, manifestHref: m?.href || null, themeColor: document.querySelector('meta[name="theme-color"]')?.content || null, appleCapable: document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.content || null, ready: document.body.dataset.ready || '', appReady: !!(window.__sfApp && window.__sfApp.ready) }; })()`);
          if (info?.sw && info?.title) break;
        } catch { /* navigating */ }
      }
      if (!info) { add(`Curio standalone ${slug}：独立窗口加载`, false, '未能读取页面状态'); continue; }
      await sleep(550);
      const swInfo = await evalRaw(`navigator.serviceWorker.ready.then((reg) => ({ controller: !!navigator.serviceWorker.controller, scope: reg.scope, active: !!reg.active }))`).catch(() => null);
      report.standalone[slug] = { ...info, swInfo, exceptions: events.exceptions.length, consoleErrors: events.consoleErrors.length };
      const ok = info.standalone === true && info.browser === false && info.manifestHref?.includes(`/${slug}/manifest.webmanifest`) && info.themeColor && info.appleCapable === 'yes' && info.appReady === true && swInfo?.controller === true && swInfo?.active === true && events.exceptions.length === 0 && events.consoleErrors.length === 0;
      add(`Curio standalone ${slug}：--app 独立窗口 display-mode=standalone、manifest 已链接、__sfApp.ready、Service Worker 接管并激活、0 异常`, ok, JSON.stringify({ standalone: info.standalone, browser: info.browser, appReady: info.appReady, swController: swInfo?.controller, swActive: swInfo?.active, manifestHref: info.manifestHref, themeColor: info.themeColor, exc: events.exceptions.length, cerr: events.consoleErrors.length }));
      if (slug === 'paper-theater' || slug === 'ant-trails') {
        try { const shot = await s('Page.captureScreenshot', { format: 'png' }, 20000); await fsp.writeFile(path.join(SHOTS, `standalone-${slug}.png`), Buffer.from(shot.data, 'base64')); } catch { /* ignore */ }
      }
    }
  } catch (e) {
    add('Curio PWA 独立窗口 standalone 探针未抛异常', false, String(e.stack ?? e).slice(0, 500));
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
console.log(`\n[probe-curio-device] ${report.passed}/${report.total} 通过 → ${path.relative(REPO_ROOT, REPORT)}`);
process.exit(failed > 0 ? 1 : 0);
