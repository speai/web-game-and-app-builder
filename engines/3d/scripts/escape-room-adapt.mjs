#!/usr/bin/env node
// 0.19.0 旗舰 11 escape-room（密室开门 / One Room Out 3D）屏幕适配与 App 观感实测（npm run adapt:escape-room）
//   A 23 视口矩阵（菜单 + 游玩：不溢出 / 画布满屏 / 取景 vfit / 控件在视口与 ≥44px 触控目标 / HUD 不重叠 / 零报错）
//   B 安全区 3 档（--safe-* 内联覆盖 + resize：阶段安全框 vframe 内缩且取景仍 ok）
//   C 3D 探针（ultra 后处理 / DPR / draw calls / 三角面 / 贴图 / 热点环 / WebGL 上下文丢失自动暂停）
//   D App Feel（viewport-fit / manifest / 不可滚动不可选中 / 触控目标 / reduced-motion / 无外链 / 全屏 API）
// 输出：docs/probes/<日期>-escape-room-adapt.json；任意 fail 退出码 1。
// 用法：node scripts/escape-room-adapt.mjs [--no-build] [--only=matrix,safe,probes,appfeel] [--vp=name1,name2]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const onlyArg = [...args].find((a) => a.startsWith('--only='))?.slice(7) ?? null;
const onlySet = onlyArg ? new Set(onlyArg.split(',')) : null;
const vpArg = [...args].find((a) => a.startsWith('--vp='))?.slice(5) ?? null;
const vpSet = vpArg ? new Set(vpArg.split(',')) : null;
const want = (k) => !onlySet || onlySet.has(k);
const slug = 'escape-room';
const appDir = join(root, 'apps', slug);
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const VIEWPORTS = [
  { name: 'iphone-se-320x568', w: 320, h: 568 },
  { name: 'android-360x640', w: 360, h: 640 },
  { name: 'iphone-15-390x844', w: 390, h: 844 },
  { name: 'promax-430x932', w: 430, h: 932 },
  { name: 'fold-cover-344x882', w: 344, h: 882 },
  { name: 'fold-inner-673x841', w: 673, h: 841 },
  { name: 'fold-inner-841x673-land', w: 841, h: 673 },
  { name: 'phone-land-844x390', w: 844, h: 390 },
  { name: 'legacy-land-480x320', w: 480, h: 320 },
  { name: 'iphone-se-land-568x320', w: 568, h: 320 },
  { name: 'iphone-8-land-667x375', w: 667, h: 375 },
  { name: 'iphone-x-land-812x375', w: 812, h: 375 },
  { name: 'promax-land-932x430', w: 932, h: 430 },
  { name: 'fold-cover-land-882x344', w: 882, h: 344 },
  { name: 'ipad-mini-744x1133', w: 744, h: 1133 },
  { name: 'ipad-mini-land-1133x744', w: 1133, h: 744 },
  { name: 'ipad-768x1024', w: 768, h: 1024 },
  { name: 'ipad-1024x768-land', w: 1024, h: 768 },
  { name: 'ipad-820x1180', w: 820, h: 1180 },
  { name: 'ipad-1180x820-land', w: 1180, h: 820 },
  { name: 'ipad-pro11-834x1194', w: 834, h: 1194 },
  { name: 'ipad-pro129-1024x1366', w: 1024, h: 1366 },
  { name: 'ipad-pro129-land-1366x1024', w: 1366, h: 1024 },
];
const SAFE_PROFILES = [
  { name: 'safe-notch-390x844', w: 390, h: 844, top: 47, right: 0, bottom: 34, left: 0 },
  { name: 'safe-notch-844x390-land', w: 844, h: 390, top: 0, right: 47, bottom: 21, left: 47 },
  { name: 'safe-ipad-820x1180', w: 820, h: 1180, top: 24, right: 0, bottom: 20, left: 0 },
];

const checks = [];
function check(group, name, ok, detail = '') {
  checks.push({ group, name, ok: !!ok, detail: String(detail) });
  console.log(`[escape-room-adapt] ${ok ? '✓' : '✗'} [${group}] ${name}${detail ? ` — ${detail}` : ''}`);
}

const RECT_FN = `
  const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right), b: Math.round(r.bottom) }; };
  const vis = (el) => { if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && r.width > 0 && r.height > 0; };
  const inVp = (a) => a && a.x >= -1 && a.y >= -1 && a.r <= innerWidth + 1 && a.b <= innerHeight + 1;
`;
const MENU_PROBE = `(() => { ${RECT_FN}
  const vw = innerWidth, vh = innerHeight, de = document.documentElement, app = document.getElementById('app');
  const c = document.querySelector('#app canvas'); const cr = R(c);
  const chips = [...document.querySelectorAll('.er-theme-chip')].filter(vis).map((el) => ({ val: el.dataset.val, ...R(el) }));
  const cards = [...document.querySelectorAll('.er-mode-card')].filter(vis).map((el) => ({ act: el.dataset.act, ...R(el) }));
  const foot = [...document.querySelectorAll('.er-menu-foot .er-foot-btn')].filter(vis).map((el) => ({ ...R(el) }));
  const menuRect = R(document.querySelector('.er-menu'));
  const allBtns = [...document.querySelectorAll('.er-menu button')].filter(vis).map((el) => ({ ...R(el) }));
  const small = allBtns.filter((b) => Math.min(b.w, b.h) < 44).length;
  const offs = allBtns.filter((b) => !inVp(b)).length;
  return { vw, vh, scrollW: de.scrollWidth, scrollH: de.scrollHeight, canvas: cr, canvasOk: !!cr && Math.abs(cr.w - vw) <= 1 && Math.abs(cr.h - vh) <= 1,
    appFixed: getComputedStyle(app).position === 'fixed', menuRect, chips, cards, foot, small, offs, vfit: app.dataset.vfit ?? null,
    noSelect: [document.body, app].some((el) => getComputedStyle(el).userSelect === 'none' || getComputedStyle(el).webkitUserSelect === 'none'),
    errors: window.__escape.errors.length };
})()`;
const PLAY_PROBE = `(() => { ${RECT_FN}
  const vw = innerWidth, vh = innerHeight, de = document.documentElement, app = document.getElementById('app');
  const H = window.__escape; const s = H.getState(); const st = H.stageStats(); const si = H.sceneInfo();
  const c = document.querySelector('#app canvas'); const cr = R(c);
  const chip = R(document.querySelector('.er-room-chip')); const timer = R(document.querySelector('.er-timer'));
  const hint = R(document.querySelector('[data-act="hud-hint"]')); const pause = R(document.querySelector('[data-act="hud-pause"]'));
  const clues = R(document.querySelector('[data-act="hud-clues"]')); const bag = R(document.querySelector('.er-bag'));
  const obj = R(document.querySelector('.er-objective'));
  const overlap = chip && timer ? (chip.r > timer.x + 1 && timer.r > chip.x + 1) && (chip.b > timer.y + 1 && timer.b > chip.y + 1) : true;
  return { vw, vh, scrollW: de.scrollWidth, scrollH: de.scrollHeight, canvas: cr, canvasOk: !!cr && Math.abs(cr.w - vw) <= 1 && Math.abs(cr.h - vh) <= 1,
    appPhase: app.dataset.phase ?? null, level: s.levelId, theme: s.theme, quality: app.dataset.quality ?? null, vfit: app.dataset.vfit ?? null,
    vframe: app.dataset.vframe ?? null, frameOk: si.frame?.ok ?? null, hotspots: si.hotspots, rings: si.ringsVisible, inView: si.hotspotsInView, merged: si.mergedStatic,
    chip, timer, hint, pause, clues, bag, obj, overlap,
    topOk: inVp(chip) && inVp(timer) && inVp(hint) && inVp(pause) && !overlap, touchOk: hint && pause && Math.min(hint.w, hint.h) >= 44 && Math.min(pause.w, pause.h) >= 44,
    bottomOk: inVp(clues) && inVp(bag) && Math.min(clues.w, clues.h) >= 44 && chip && timer && chip.h >= 44,
    calls: st.calls, triangles: st.triangles, textures: st.textures, dpr: st.dpr, postfx: st.postfx, errors: H.errors.length };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[escape-room-adapt] vite build apps/escape-room …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/escape-room/dist');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-esc-adapt-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0`);
    await page.waitFor("window.__escape && window.__escape.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    await sleep(700);

    if (want('appfeel') && !vpSet) {
      // ------------------------------------------------------------------ D) App Feel
      const dom = await page.evalJson(`(() => {
        const meta = (n) => document.querySelector('meta[name="' + n + '"]')?.getAttribute('content') ?? null;
        const app = document.getElementById('app');
        const linkManifest = document.querySelector('link[rel="manifest"]')?.getAttribute('href') ?? null;
        return {
          viewport: meta('viewport'), themeColor: meta('theme-color'), appleCapable: meta('apple-mobile-web-app-capable'), appleStatus: meta('apple-mobile-web-app-status-bar-style'),
          manifestOk: app.dataset.manifestOk ?? null, linkManifest, htmlLang: document.documentElement.lang,
          fixed: getComputedStyle(app).position === 'fixed', bodyOverflow: getComputedStyle(document.body).overflow,
          touchAction: getComputedStyle(app).touchAction, title: document.title,
          reduced: window.__escape.isReducedMotion(), fullscreenApi: typeof document.documentElement.requestFullscreen === 'function',
          canvasCount: document.querySelectorAll('canvas').length, external: [...document.querySelectorAll('script[src],link[href]')].map((e) => e.src || e.href).filter((u) => /^https?:\\/\\//.test(u) && !u.startsWith(location.origin)),
          manifest: null,
        };
      })()`);
      const manifest = await page.evalJson("fetch('./manifest.webmanifest').then((r) => r.json()).then((m) => ({ name: m.name, short: m.short_name, display: m.display, orientation: m.orientation ?? null, start: m.start_url, scope: m.scope, icons: (m.icons ?? []).length, theme: m.theme_color, bg: m.background_color }))", { awaitPromise: true });
      check('appfeel', 'viewport 元信息：viewport-fit=cover + 禁止缩放 + 状态栏主题色', /viewport-fit=cover/.test(dom.viewport ?? '') && /user-scalable=no/.test(dom.viewport ?? '') && !!dom.themeColor, `viewport=${dom.viewport}`);
      check('appfeel', 'Web App Manifest：self-check ok / standalone / 自有图标与启动配置', dom.manifestOk === '1' && manifest.display === 'standalone' && manifest.icons >= 4 && !!dom.linkManifest, JSON.stringify(manifest));
      check('appfeel', '原生 App 观感地基：position:fixed 根容器 / 不可滚动溢出 / 不可选中 / iOS standalone', dom.fixed && dom.bodyOverflow === 'hidden' && dom.touchAction === 'none' && dom.appleCapable === 'yes' && dom.canvasCount === 1, JSON.stringify({ fixed: dom.fixed, touchAction: dom.touchAction, apple: dom.appleCapable }));
      check('appfeel', '零外链脚本/样式（全量本地资源，离线可安装）', dom.external.length === 0, JSON.stringify(dom.external));
      // reduced-motion
      await page.s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await sleep(160);
      const rmOn = await page.evaluate('window.__escape.isReducedMotion()');
      await page.s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
      await sleep(160);
      const rmOff = await page.evaluate('window.__escape.isReducedMotion()');
      check('appfeel', 'prefers-reduced-motion：系统开启时场景与动效读到 reduced=true，恢复后回到 false', rmOn === true && rmOff === false, JSON.stringify({ rmOn, rmOff }));
      // touch targets in sheet (settings) on 390x844
      await page.evaluate("document.querySelector('[data-act=\"menu-settings\"]')?.click()");
      await sleep(300);
      const sheet = await page.evalJson(`(() => { ${RECT_FN} const el = document.querySelector('.er-sheet-settings'); return { open: !!el, btns: [...el.querySelectorAll('button')].filter(vis).map((b) => ({ ...R(b), act: b.dataset.act })) }; })()`);
      const sheetSmall = sheet.btns.filter((b) => Math.min(b.w, b.h) < 44);
      check('appfeel', '弹层触控目标：设置弹层所有可点按钮 ≥44px', sheet.open && sheet.btns.length >= 6 && sheetSmall.length === 0, `btns=${sheet.btns.length} small=${JSON.stringify(sheetSmall.slice(0, 3))}`);
      await page.evaluate("document.querySelector('[data-act=\"settings-close\"]')?.click()");
      await sleep(160);
      // back button → pause during play
      await page.evaluate("window.__escape.start('story', { levelId: 'study-1' })");
      await sleep(600);
      await page.evaluate("history.pushState({ er: 1 }, ''); window.dispatchEvent(new PopStateEvent('popstate', { state: null }))");
      await sleep(320);
      const backPause = await page.evaluate("window.__escape.getState().appPhase === 'paused' || !!document.querySelector('.er-sheet-pause')");
      check('appfeel', 'Android 返回键（popstate）在游玩中呼出暂停而非退出应用', backPause === true, `paused=${backPause}`);
      if (backPause) {
        await page.evaluate("document.querySelector('[data-act=\"pause-resume\"]')?.click()");
        await sleep(220);
      }
      // visibility hidden → auto pause
      await page.evaluate("Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange'))");
      await sleep(260);
      const visPause = await page.evaluate("window.__escape.getState().appPhase === 'paused'");
      await page.evaluate("Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange'))");
      await sleep(180);
      check('appfeel', '切后台（visibilitychange hidden）自动暂停对局', visPause === true, `paused=${visPause}`);
      await page.evaluate('window.__escape.toMenu()');
      await sleep(240);
      await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
      await sleep(120);
    }

    if (want('matrix') && (!vpSet || VIEWPORTS.some((v) => vpSet.has(v.name)))) {
      // ------------------------------------------------------------------ A) 23 视口矩阵
      for (const vp of VIEWPORTS) {
        if (vpSet && !vpSet.has(vp.name)) continue;
        await page.setMetrics(vp.w, vp.h, 2, true);
        await page.evaluate("window.dispatchEvent(new Event('resize'))");
        await sleep(360);
        const m = await page.evalJson(MENU_PROBE);
        const menuOk = m.scrollW <= m.vw + 1 && m.scrollH <= m.vh + 1 && m.canvasOk && m.appFixed && m.vfit === 'ok' && m.errors === 0 && m.cards.length === 3 && m.cards.every((c) => c.w >= 180 && c.h >= 44 && inVpCheck(c, m.vw, m.vh)) && m.chips.length === 3 && m.chips.every((c) => c.h >= 44 && inVpCheck(c, m.vw, m.vh)) && m.foot.every((c) => c.h >= 44 && inVpCheck(c, m.vw, m.vh)) && m.offs === 0 && m.small === 0;
        check('matrix', `[${vp.name}] 主菜单：不溢出 / 满屏画布 / 取景 ok / 三主题三模式卡均可见且 ≥44px / 零报错`, menuOk && m.noSelect, `scroll=${m.scrollW}x${m.scrollH} vp=${m.vw}x${m.vh} cards=${m.cards.map((c) => `${c.w}x${c.h}`).join(',')} chips=${m.chips.map((c) => `${c.w}x${c.h}`).join(',')} foot=${m.foot.map((c) => `${c.w}x${c.h}`).join(',')} offs=${m.offs} small=${m.small} vfit=${m.vfit} err=${m.errors}`);
        await page.evaluate("window.__escape.start('story', { levelId: 'study-1' })");
        await sleep(480);
        await page.evaluate("window.dispatchEvent(new Event('resize'))");
        await sleep(140);
        const p = await page.evalJson(PLAY_PROBE);
        const playOk = p.scrollW <= p.vw + 1 && p.scrollH <= p.vh + 1 && p.canvasOk && p.appPhase === 'playing' && p.vfit === 'ok' && p.topOk && p.touchOk && p.bottomOk && p.rings === 11 && p.inView >= 4 && p.errors === 0;
        check('matrix', `[${vp.name}] 游玩：HUD 不溢出且房间条/计时器不重叠 / 暂停·提示·线索按钮 ≥44px / 11 热点环与 ≥4 可见 / 零报错`, playOk, `vfit=${p.vfit} vframe=${p.vframe} phase=${p.appPhase} top=${p.topOk} touch=${p.touchOk} bottom=${p.bottomOk} canvas=${p.canvasOk} scroll=${p.scrollW}x${p.scrollH}/${p.vw}x${p.vh} chip=${JSON.stringify(p.chip)} timer=${JSON.stringify(p.timer)} hint=${JSON.stringify(p.hint)} pause=${JSON.stringify(p.pause)} clues=${JSON.stringify(p.clues)} bag=${JSON.stringify(p.bag)} overlap=${p.overlap} rings=${p.rings} inView=${p.inView} calls=${p.calls} err=${p.errors}`);
        await page.evaluate('window.__escape.toMenu()');
        await sleep(220);
      }
    }

    if (want('probes') && !vpSet) {
      // ------------------------------------------------------------------ C) 3D 探针
      await page.setMetrics(390, 844, 2, true);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(400);
      await page.evaluate("window.__escape.start('story', { levelId: 'study-1' })");
      await sleep(650);
      const pr = await page.evalJson(`(() => { const H = window.__escape; const st = H.stageStats(); const app = document.getElementById('app'); const c = document.querySelector('#app canvas'); return { quality: app.dataset.quality, postfx: st.postfx, flags: st.postfxState?.flags ?? null, dpr: st.dpr, cw: c.width, ch: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height), calls: st.calls, tris: st.triangles, tex: st.textures, env: st.env ?? null, vfit: app.dataset.vfit, vframe: app.dataset.vframe, si: H.sceneInfo() }; })()`);
      check('probes', 'ultra 档：SSAO + Bloom + SMAA 后处理生效，DPR=2，画布像素与 CSS 尺寸 2× 匹配', pr.quality === 'ultra' && pr.postfx === true && pr.flags?.ssao === true && pr.flags?.bloom === true && pr.flags?.smaa === true && pr.dpr === 2 && pr.cw === pr.cssW * 2 && pr.ch === pr.cssH * 2, JSON.stringify({ quality: pr.quality, dpr: pr.dpr, cw: pr.cw, ch: pr.ch, flags: pr.flags }));
      check('probes', '渲染预算：draw calls ≤ 260 / 三角面 > 20k / 贴图 ≥ 25 / 6 张主题贴图已绑定', pr.calls <= 260 && pr.tris > 20000 && pr.tex >= 25 && pr.si.texturesBound.length === 6, `calls=${pr.calls} tris=${pr.tris} tex=${pr.tex} env=${pr.env}`);
      check('probes', '取景体检 ok：vframe 全屏 + 热点环 11/11 就位 + 房间静态合批 ≥150', pr.vfit === 'ok' && pr.vframe === '0,0,390,844' && pr.si.ringsVisible === 11 && pr.si.mergedStatic >= 150, `vframe=${pr.vframe} rings=${pr.si.ringsVisible} merged=${pr.si.mergedStatic}`);
      // WebGL context lost → auto pause
      const lost = await page.evaluate(`(() => { const c = document.querySelector('#app canvas'); const ev = new Event('webglcontextlost', { cancelable: true }); c.dispatchEvent(ev); return { prevented: ev.defaultPrevented }; })()`);
      await sleep(350);
      const lostState = await page.evaluate("window.__escape.getState().appPhase");
      check('probes', 'WebGL 上下文丢失：事件被接管并自动暂停对局', lostState === 'paused', `prevented=${lost.prevented} phase=${lostState}`);
      if (lostState === 'paused') {
        await page.evaluate("document.querySelector('[data-act=\"pause-resume\"]')?.click()");
        await sleep(200);
      }
      await page.evaluate('window.__escape.toMenu()');
      await sleep(200);
    }

    if (want('safe') && !vpSet) {
      // ------------------------------------------------------------------ B) 安全区 3 档
      for (const sp of SAFE_PROFILES) {
        await page.setMetrics(sp.w, sp.h, 2, true);
        await page.evaluate(`(() => { const app = document.getElementById('app'); app.style.setProperty('--safe-top', '${sp.top}px'); app.style.setProperty('--safe-right', '${sp.right}px'); app.style.setProperty('--safe-bottom', '${sp.bottom}px'); app.style.setProperty('--safe-left', '${sp.left}px'); })()`);
        await sleep(200);
        await page.evaluate("window.__escape.start('story', { levelId: 'study-1' })");
        await sleep(520);
        await page.evaluate("window.dispatchEvent(new Event('resize'))");
        await sleep(220);
        const s = await page.evalJson(`(() => { ${RECT_FN} const app = document.getElementById('app'); const chip = R(document.querySelector('.er-room-chip')); const timer = R(document.querySelector('.er-timer')); const hints = R(document.querySelector('[data-act="hud-hint"]')); const pause = R(document.querySelector('[data-act="hud-pause"]')); const clues = R(document.querySelector('[data-act="hud-clues"]')); const bag = R(document.querySelector('.er-bag')); return { vframe: app.dataset.vframe, vfit: app.dataset.vfit, chip, timer, hints, pause, clues, bag }; })()`);
        const expW = sp.w - sp.left - sp.right;
        const expH = sp.h - sp.top - sp.bottom;
        const vf = (s.vframe ?? '').split(',').map(Number);
        const frameInset = vf.length === 4 && Math.abs(vf[0] - sp.left) <= 1 && Math.abs(vf[1] - sp.top) <= 1 && Math.abs(vf[2] - expW) <= 1 && Math.abs(vf[3] - expH) <= 1;
        const hudSafe = s.chip && s.chip.x >= sp.left - 1 && s.chip.y >= sp.top - 1 && s.pause && s.pause.r <= sp.w - sp.right + 1 && s.clues && s.clues.b <= sp.h - sp.bottom + 1 && s.bag.x >= sp.left - 1;
        check('safe', `[${sp.name}] 安全区 ${sp.top}/${sp.right}/${sp.bottom}/${sp.left}：3D 安全框内缩到 ${expW}×${expH} 且取景 ok / HUD 控件避开刘海与底部横条`, frameInset && s.vfit === 'ok' && hudSafe, `vframe=${s.vframe} vfit=${s.vfit} chip=${JSON.stringify(s.chip)} pause=${JSON.stringify(s.pause)} clues=${JSON.stringify(s.clues)}`);
        await page.evaluate("(() => { const app = document.getElementById('app'); app.style.removeProperty('--safe-top'); app.style.removeProperty('--safe-right'); app.style.removeProperty('--safe-bottom'); app.style.removeProperty('--safe-left'); window.__escape.toMenu(); })()");
        await sleep(180);
      }
    }

    const realNet = page.httpErrors.filter((e) => !/favicon/.test(e));
    check('runtime', '全程零未捕获异常 / 零 console error / 零 HTTP 错误 / 零应用错误', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.logErrors.length === 0 && realNet.length === 0 && (await page.evalJson('window.__escape.errors.length')) === 0, JSON.stringify({ exceptions: page.exceptions.slice(0, 2), consoleErrors: page.consoleErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2), http: realNet.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = { suite: 'escape-room-adapt', generatedAt: new Date().toISOString(), appVersion, viewports: VIEWPORTS.length, passed, total: checks.length, ok: failed === 0, checks };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-escape-room-adapt.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[escape-room-adapt] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

function inVpCheck(a, vw, vh) { return a && a.x >= -1 && a.y >= -1 && a.r <= vw + 1 && a.b <= vh + 1; }

main().catch((error) => {
  console.error('[escape-room-adapt] FATAL', error?.stack ?? error);
  process.exit(2);
});