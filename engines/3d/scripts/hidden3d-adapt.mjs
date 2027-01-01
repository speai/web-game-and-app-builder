#!/usr/bin/env node
// 0.27.0 旗舰 19 hidden3d（找物房间 / Find It 3D）屏幕适配与 App 观感实测（npm run adapt:hidden3d）
// 覆盖：A) App Feel 地基（view / manifest / 零外链 / 设置弹层 / 返回键 / 白标）B) 23 视口矩阵（主菜单 + 游玩 HUD 各 23 项）
//       C) 3D/渲染探针（ultra 后处理 / DPR2 / 预算 / 上下文丢失恢复 / 暂停弹层）D) 安全区 3 档
// 输出：docs/probes/<日期>-hidden3d-adapt.json；任意 fail 退出码 1。
// 用法：node scripts/hidden3d-adapt.mjs [--no-build] [--only=matrix,safe,probes,appfeel] [--vp=name1,name2]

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
const slug = 'hidden3d';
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
  console.log(`[hidden3d-adapt] ${ok ? '✓' : '✗'} [${group}] ${name}${detail ? ` — ${detail}` : ''}`);
}

const RECT_FN = `
  const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right), b: Math.round(r.bottom) }; };
  const vis = (el) => { if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && r.width > 0 && r.height > 0; };
  const inVp = (a) => a && a.x >= -1 && a.y >= -1 && a.r <= innerWidth + 1 && a.b <= innerHeight + 1;
  const contains = (a, b) => a.x <= b.x + 0.5 && a.y <= b.y + 0.5 && a.r >= b.r - 0.5 && a.b >= b.b - 0.5;
  const hit = (a, b) => !!a && !!b && !contains(a, b) && !contains(b, a) && (a.r > b.x + 1 && b.r > a.x + 1) && (a.b > b.y + 1 && b.b > a.y + 1);
`;
const MENU_PROBE = `(() => { ${RECT_FN}
  const vw = innerWidth, vh = innerHeight, de = document.documentElement, app = document.getElementById('app');
  const c = document.querySelector('#app canvas'); const cr = R(c);
  const body = document.querySelector('.hd-menu .hd-menu-body');
  const bodyR = body ? body.getBoundingClientRect() : null;
  const brand = R(document.querySelector('.hd-menu .hd-brand'));
  const inkOf = (sel) => { const el = document.querySelector(sel); if (!el || !el.firstChild) return null; const rg = document.createRange(); rg.selectNodeContents(el); return R({ getBoundingClientRect: () => rg.getBoundingClientRect() }); };
  const brandInk = [inkOf('.hd-menu .hd-brand-kicker'), inkOf('.hd-menu .hd-brand-title'), inkOf('.hd-menu .hd-brand-tag')].filter(Boolean);
  const foot = R(document.querySelector('.hd-menu .hd-menu-foot'));
  const modes = [...document.querySelectorAll('.hd-menu .hd-mode-pill')].filter(vis).map((el) => ({ mode: el.dataset.mode, ...R(el) }));
  const scenes = [...document.querySelectorAll('.hd-menu .hd-scene-card')].filter(vis).map((el) => ({ scene: el.dataset.scene, ...R(el) }));
  const cta = R(document.querySelector('.hd-menu [data-act="start"]'));
  const tools = [...document.querySelectorAll('.hd-menu .hd-top-actions .hd-icon-btn')].filter(vis).map((el) => ({ act: el.dataset.act, ...R(el) }));
  const recs = R(document.querySelector('.hd-menu .hd-records'));
  const overlaps = [];
  for (const t of tools) {
    if (hit(t, recs)) overlaps.push(t.act + '-records');
    if (brandInk.some((b) => hit(t, b))) overlaps.push(t.act + '-brand');
    if (hit(t, cta)) overlaps.push(t.act + '-cta');
    for (const m of modes) if (hit(t, m)) overlaps.push(t.act + '-mode');
    for (const th of scenes) if (hit(t, th)) overlaps.push(t.act + '-scene');
  }
  const allBtns = [...document.querySelectorAll('.hd-menu button')].filter(vis).filter((el) => !el.closest('#g3d-af')).map((el) => ({ act: el.dataset.act ?? null, ...R(el) }));
  const small = allBtns.filter((b) => Math.min(b.w, b.h) < 44).map((b) => b.act);
  const sc = body ? body.scrollTop : 0;
  const ch = body ? body.clientHeight : vh;
  const sh = body ? body.scrollHeight : vh;
  const reachBottom = bodyR ? Math.max(...[...modes, ...scenes, cta].filter(Boolean).map((b) => b.b - bodyR.y + sc)) : 0;
  const fits = sh <= ch + 1;
  const scrollable = sh > ch + 1 && getComputedStyle(body).overflowY !== 'visible' && sh - ch <= 200;
  const horizOffs = [...modes, ...scenes, cta, ...tools, brand, foot].filter(Boolean).filter((b) => b.x < -1 || b.r > vw + 1).map((b) => b.act ?? b.scene ?? b.mode ?? 'el');
  const topOffs = [...tools, brand].filter(Boolean).filter((b) => b.y < -1).map((b) => b.act ?? 'el');
  const vertOffs = fits ? [...modes, ...scenes, cta, foot].filter(Boolean).filter((b) => !inVp(b)).map((b) => b.act ?? b.scene ?? b.mode ?? 'el') : [];
  return { vw, vh, scrollW: de.scrollWidth, scrollH: de.scrollHeight, canvas: cr, canvasOk: !!cr && Math.abs(cr.w - vw) <= 1 && Math.abs(cr.h - vh) <= 1,
    appFixed: getComputedStyle(app).position === 'fixed', brand, foot, modes, scenes, cta, tools, recs, overlaps, fits, scrollable, clientH: ch, scrollBodyH: sh, reachBottom, horizOffs, topOffs, vertOffs, small,
    brandText: document.querySelector('.hd-menu .hd-brand-title')?.textContent?.trim() ?? '', screen: document.querySelector('.hd-ui')?.dataset.screen ?? app.dataset.phase ?? null, phase: app.dataset.phase ?? null,
    noSelect: [document.body, app].some((el) => getComputedStyle(el).userSelect === 'none' || getComputedStyle(el).webkitUserSelect === 'none'),
    errors: window.__hidden3d.errors.length };
})()`;
const PLAY_PROBE = `(() => { ${RECT_FN}
  const vw = innerWidth, vh = innerHeight, de = document.documentElement, app = document.getElementById('app');
  const H = window.__hidden3d; const s = H.snapshot(); const sc = s.stats || {}; const st = s.stage || {};
  const c = document.querySelector('#app canvas'); const cr = R(c);
  const pause = R(document.querySelector('.hd-pause-btn'));
  const mode = vis(document.querySelector('.hd-hud-mode')) ? R(document.querySelector('.hd-hud-mode')) : null;
  const score = R(document.querySelector('.hd-hud-score'));
  const timer = R(document.querySelector('.hd-timer'));
  const prog = R(document.querySelector('.hd-progress-wrap'));
  const tools = [...document.querySelectorAll('.hd-side-actions .hd-tool-btn')].filter(vis).map((el) => ({ act: el.dataset.act, ...R(el) }));
  const targets = R(document.querySelector('.hd-targets'));
  const hudTop = R(document.querySelector('.hd-hud-top'));
  const hudSub = R(document.querySelector('.hd-hud-sub'));
  const chips = [...document.querySelectorAll('.hd-targets .hd-chip')].filter(vis).length;
  const leaves = [pause, mode, score, timer, prog, ...tools, targets].filter(Boolean);
  const overlays = [];
  if (hit(pause, mode)) overlays.push('pause-mode');
  if (hit(pause, score)) overlays.push('pause-score');
  if (hit(mode, score)) overlays.push('mode-score');
  if (hit(timer, prog)) overlays.push('timer-prog');
  if (hit(hudTop, hudSub)) overlays.push('hudtop-hudsub');
  if (hit(hudSub, targets)) overlays.push('hudsub-targets');
  for (const t of tools) {
    if (hit(t, targets)) overlays.push(t.act + '-targets');
    if (hit(t, hudSub)) overlays.push(t.act + '-hudsub');
    if (hit(t, hudTop)) overlays.push(t.act + '-hudtop');
  }
  if (tools.length >= 2 && hit(tools[0], tools[1])) overlays.push('tool-tool');
  const offs = leaves.filter((l) => !inVp(l)).length;
  const pauseOk = pause && inVp(pause) && pause.w >= 44 && pause.h >= 44;
  const toolsOk = tools.length === 2 && tools.every((u) => u.w >= 44 && u.h >= 44 && inVp(u));
  const topOk = pauseOk && score && inVp(score) && timer && inVp(timer) && prog && inVp(prog) && hudTop && inVp(hudTop);
  const targetsOk = targets && targets.w >= 120 && targets.h >= 44 && inVp(targets);
  return { vw, vh, scrollW: de.scrollWidth, scrollH: de.scrollHeight, canvas: cr, canvasOk: !!cr && Math.abs(cr.w - vw) <= 1 && Math.abs(cr.h - vh) <= 1,
    screen: s.screen, appPhase: app.dataset.phase ?? null, phase: s.phase, mode: s.mode, scene: s.scene, vfixed: getComputedStyle(app).position === 'fixed',
    pause, modeR: mode, score, timer, prog, tools, targets, hudTop, hudSub, chips, overlays, offs, topOk, toolsOk, targetsOk,
    worldAll: s.world?.allTargetsPresent === true, instances: s.world?.instances ?? 0, total: s.total ?? 0,
    calls: sc.calls, triangles: sc.triangles, textures: sc.textures, geometries: sc.geometries, props: sc.props, lights: sc.lights, dpr: sc.dpr, quality: sc.quality, postfx: sc.postfx,
    flags: st.flags ?? null, errors: H.errors.length };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[hidden3d-adapt] vite build apps/hidden3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/hidden3d/dist');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-hidden-adapt-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    await page.waitFor("window.__hidden3d && window.__hidden3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    await sleep(900);

    if (want('appfeel') && !vpSet) {
      const dom = await page.evalJson(`(() => {
        const meta = (n) => document.querySelector('meta[name="' + n + '"]')?.getAttribute('content') ?? null;
        const app = document.getElementById('app');
        const linkManifest = document.querySelector('link[rel="manifest"]')?.getAttribute('href') ?? null;
        return {
          viewport: meta('viewport'), themeColor: meta('theme-color'), appleCapable: meta('apple-mobile-web-app-capable'), appleStatus: meta('apple-mobile-web-app-status-bar-style'),
          manifestOk: app.dataset.manifestOk ?? null, linkManifest, htmlLang: document.documentElement.lang,
          fixed: getComputedStyle(app).position === 'fixed', bodyOverflow: getComputedStyle(document.body).overflow,
          touchAction: getComputedStyle(app).touchAction, title: document.title,
          fullscreenApi: typeof document.documentElement.requestFullscreen === 'function',
          canvasCount: document.querySelectorAll('canvas').length, external: [...document.querySelectorAll('script[src],link[href]')].map((e) => e.src || e.href).filter((u) => /^https?:\\/\\//.test(u) && !u.startsWith(location.origin)),
        };
      })()`);
      const manifest = await page.evalJson("fetch('./manifest.webmanifest').then((r) => r.json()).then((m) => ({ name: m.name, short: m.short_name, display: m.display, orientation: m.orientation ?? null, start: m.start_url, scope: m.scope, icons: (m.icons ?? []).length, theme: m.theme_color, bg: m.background_color }))", { awaitPromise: true });
      check('appfeel', 'viewport 元信息：viewport-fit=cover + 禁止缩放 + 状态栏主题色', /viewport-fit=cover/.test(dom.viewport ?? '') && /user-scalable=no/.test(dom.viewport ?? '') && !!dom.themeColor, `viewport=${dom.viewport}`);
      check('appfeel', 'Web App Manifest：display=standalone / 自有图标与启动配置 / link manifest', dom.manifestOk === '1' && manifest.display === 'standalone' && manifest.icons >= 4 && !!dom.linkManifest, JSON.stringify(manifest));
      check('appfeel', '原生 App 观感地基：position:fixed 根容器 / 不可滚动溢出 / touch-action:none / iOS standalone / 单 canvas', dom.fixed && dom.bodyOverflow === 'hidden' && dom.touchAction === 'none' && dom.appleCapable === 'yes' && dom.canvasCount === 1, JSON.stringify({ fixed: dom.fixed, touchAction: dom.touchAction, apple: dom.appleCapable, overflow: dom.bodyOverflow, canvas: dom.canvasCount }));
      check('appfeel', '零外链脚本/样式（全量本地资源，离线可安装）', dom.external.length === 0, JSON.stringify(dom.external));

      // 设置弹层
      await page.evaluate("document.querySelector('.hd-top-actions [data-act=\"settings\"]')?.click()");
      await sleep(360);
      const sheet = await page.evalJson(`(() => { ${RECT_FN} const el = document.querySelector('[data-modal="settings"]'); const btns = el ? [...el.querySelectorAll('button')].filter(vis).map((b) => ({ ...R(b), act: b.dataset.act, cls: b.className })) : []; const rows = el ? [...el.querySelectorAll('.hd-set-row')].filter(vis).map(R) : []; const card = el?.querySelector('.hd-modal-card'); return { open: !!el && !el.hidden && el.getBoundingClientRect().height > 0, btns, rows, acts: el ? [...new Set([...el.querySelectorAll('[data-act]')].map((b) => b.dataset.act))] : [], hasVolume: !!el?.querySelector('input[data-set="volume"]'), scrollOK: card ? card.scrollHeight <= card.clientHeight + 2 : false }; })()`);
      const mainBtns = sheet.btns.filter((b) => /hd-btn/.test(b.cls));
      const segBtns = sheet.btns.filter((b) => /hd-seg-btn/.test(b.cls));
      const smallMain = [...mainBtns, ...segBtns].filter((b) => Math.min(b.w, b.h) < 44);
      const rowsOk = sheet.rows.length >= 6 && sheet.rows.every((r) => r.h >= 40);
      const actsNeeded = ['set-quality', 'set-lang', 'toggle-sound', 'toggle-haptics', 'toggle-autotap', 'close-modal'];
      check('appfeel', '设置弹层：图标钮 / 分段选项 ≥44px / 开关行高 ≥40px / 全部选项齐全（画质·音量·音效·触感·自动找物·放大镜·语言·完成）/ 弹层不溢出', sheet.open && sheet.scrollOK && mainBtns.length >= 1 && smallMain.length === 0 && rowsOk && sheet.hasVolume && actsNeeded.every((a) => sheet.acts.includes(a)), `open=${sheet.open} scrollOK=${sheet.scrollOK} btns=${sheet.btns.length} rows=${JSON.stringify(sheet.rows)} small=${JSON.stringify(smallMain.slice(0, 3))} missing=${actsNeeded.filter((a) => !sheet.acts.includes(a)).join(',')}`);
      await page.evaluate("document.querySelector('[data-modal=\"settings\"] [data-act=\"close-modal\"]')?.click()");
      await sleep(280);

      // 全屏按钮存在
      const fsBtn = await page.evaluate("!!document.querySelector('.hd-top-actions [data-act=\"fullscreen\"]')");
      check('appfeel', '主菜单提供全屏入口（Fullscreen API + 沉浸布局降级）', fsBtn === true && dom.fullscreenApi === true, `btn=${fsBtn} api=${dom.fullscreenApi}`);

      // Android 返回键（popstate）
      await page.evaluate("window.__hidden3d.start('timed', 'attic')");
      await page.waitFor("window.__hidden3d.snapshot().phase === 'playing'", 9000, 'start for back');
      await sleep(500);
      await page.evaluate("history.pushState({ r3d: 1 }, ''); window.dispatchEvent(new PopStateEvent('popstate', { state: null }))");
      await sleep(600);
      const backPaused = await page.evaluate("(() => { const s = window.__hidden3d.snapshot(); return s.phase === 'paused' && s.modal === 'pause'; })()");
      await page.evaluate("history.pushState({ r3d: 1 }, ''); window.dispatchEvent(new PopStateEvent('popstate', { state: null }))");
      await sleep(600);
      const backResumed = await page.evaluate("(() => { const s = window.__hidden3d.snapshot(); return s.phase === 'playing' && s.modal === null; })()");
      check('appfeel', 'Android 返回键（popstate）：游玩中先打开暂停弹层（不退出应用），再按一次恢复游玩', backPaused === true && backResumed === true, `paused=${backPaused} resumed=${backResumed}`);
      await page.evaluate("window.__hidden3d.menu()");
      await page.waitFor("document.getElementById('app')?.dataset.phase === 'menu'", 6000, 'back to menu');
      await sleep(300);

      const wl = await page.evalJson("(() => { const s = window.__hidden3d.snapshot(); return { active: s.wl?.active ?? null, source: s.wl?.source ?? null }; })()");
      check('appfeel', '白标（White Label）：默认态非白标（原生品牌生效）', wl.active === false, JSON.stringify(wl));
      await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
      await sleep(160);
    }

    if (want('matrix') && (!vpSet || VIEWPORTS.some((v) => vpSet.has(v.name)))) {
      for (const vp of VIEWPORTS) {
        if (vpSet && !vpSet.has(vp.name)) continue;
        await page.setMetrics(vp.w, vp.h, 2, true);
        if (await page.evaluate("window.__hidden3d.snapshot().phase !== 'menu'")) {
          await page.evaluate('window.__hidden3d.menu()');
          await sleep(260);
        }
        await page.evaluate("document.querySelector('.hd-menu .hd-menu-body')?.scrollTo(0, 0); window.dispatchEvent(new Event('resize'))");
        await sleep(520);
        const m = await page.evalJson(MENU_PROBE);
        const menuOk = m.scrollW <= m.vw + 1 && m.scrollH <= m.vh + 1 && m.canvasOk && m.appFixed && m.screen === 'menu' && m.phase === 'menu' && m.errors === 0 && m.brandText === '找物房间' && m.modes.length === 3 && m.modes.every((t) => t.h >= 44) && m.scenes.length === 3 && m.scenes.every((t) => t.h >= 44) && m.cta && m.cta.h >= 44 && m.cta.w >= 44 && m.tools.length === 2 && m.tools.every((t) => t.w >= 44 && t.h >= 44) && m.overlaps.length === 0 && m.horizOffs.length === 0 && m.topOffs.length === 0 && m.vertOffs.length === 0 && m.small.length === 0 && m.foot && (m.fits || (m.scrollable && m.reachBottom <= m.scrollBodyH + 2));
        check('matrix', `[${vp.name}] 主菜单：无横溢 / 满屏画布 / 三场景卡·三模式卡·开始 CTA·全屏设置钮均 ≥44px 且可达 / 不越界 / 零报错`, menuOk && m.noSelect, `scroll=${m.scrollW}x${m.scrollH} vp=${m.vw}x${m.vh} body=${m.clientH}/${m.scrollBodyH} fits=${m.fits} scrollable=${m.scrollable} reach=${Math.round(m.reachBottom)} brand=${JSON.stringify(m.brand)} foot=${JSON.stringify(m.foot)} cta=${JSON.stringify(m.cta)} modes=${m.modes.map((c) => `${c.w}x${c.h}@${c.x},${c.y}`).join(' ')} scenes=${m.scenes.map((c) => `${c.w}x${c.h}@${c.x},${c.y}`).join(' ')} tools=${m.tools.map((c) => `${c.w}x${c.h}`).join(',')} hOffs=${JSON.stringify(m.horizOffs)} overlaps=${JSON.stringify(m.overlaps)} tOffs=${JSON.stringify(m.topOffs)} vOffs=${JSON.stringify(m.vertOffs)} small=${JSON.stringify(m.small)} err=${m.errors}`);

        await page.evaluate("window.__hidden3d.start('timed', 'attic')");
        await page.waitFor("window.__hidden3d.snapshot().phase === 'playing'", 9000, 'start play');
        await sleep(760);
        await page.evaluate("window.dispatchEvent(new Event('resize'))");
        await sleep(360);
        const p = await page.evalJson(PLAY_PROBE);
        const playOk = p.scrollW <= p.vw + 1 && p.scrollH <= p.vh + 1 && p.canvasOk && p.screen === 'playing' && p.appPhase === 'playing' && p.phase === 'playing' && p.vfixed && p.topOk && p.toolsOk && p.targetsOk && p.offs === 0 && p.overlays.length === 0 && p.errors === 0 && p.worldAll && p.instances >= 30 && p.chips === 7 && p.total === 7;
        check('matrix', `[${vp.name}] 游玩 HUD：暂停·场景·得分·计时·进度·提示放大镜双钮·清单面板全部在屏内且互不遮挡 / 触控钮 ≥44px / 7 个清单 chip / 零报错`, playOk, `screen=${p.screen}/${p.appPhase}/${p.phase} pause=${JSON.stringify(p.pause)} mode=${JSON.stringify(p.modeR)} score=${JSON.stringify(p.score)} timer=${JSON.stringify(p.timer)} prog=${JSON.stringify(p.prog)} tools=${p.tools.map((u) => `${u.w}x${u.h}@${u.x},${u.y}`).join(' ')} targets=${JSON.stringify(p.targets)} chips=${p.chips} overlays=${p.overlays.join(',')} offs=${p.offs} topOk=${p.topOk} toolsOk=${p.toolsOk} targetsOk=${p.targetsOk} worldAll=${p.worldAll} inst=${p.instances} flags=${[p.scrollW<=p.vw+1,p.scrollH<=p.vh+1,p.canvasOk,p.screen==='playing',p.appPhase==='playing',p.vfixed,p.topOk,p.toolsOk,p.targetsOk,p.offs===0,p.overlays.length===0,p.errors===0,p.worldAll,p.chips===7].map((v)=>v?1:0).join('')} calls=${p.calls} tris=${p.triangles}`);
        await page.evaluate('window.__hidden3d.menu()');
        await sleep(280);
      }
    }

    if (want('probes') && !vpSet) {
      await page.setMetrics(390, 844, 2, true);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(420);
      await page.evaluate("window.__hidden3d.start('timed', 'attic')");
      await page.waitFor("window.__hidden3d.snapshot().phase === 'playing'", 9000, 'start play probes');
      await sleep(900);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(360);
      const pr = await page.evalJson(`(() => { const H = window.__hidden3d; const s = H.snapshot(); const raw = s.stage || {}; const st = s.stats || {}; const app = document.getElementById('app'); const c = document.querySelector('#app canvas'); return { quality: raw.quality ?? st.quality, qs: app.dataset.quality, postfx: raw.postfx ?? st.postfx, flags: raw.flags ?? st.flags ?? null, dpr: raw.dpr ?? st.dpr, cw: c.width, ch: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height), calls: st.calls, tris: st.triangles, tex: st.textures, geo: st.geometries, props: st.props, lights: st.lights, cam: st.cam, raw }; })()`);
      console.log('[hidden3d-adapt] stage raw', JSON.stringify(pr.raw));
      const flags = pr.flags ?? {};
      check('probes', 'ultra 档：SSAO + Bloom + SMAA 后处理生效，DPR=2，画布像素与 CSS 尺寸 2× 匹配', pr.quality === 'ultra' && pr.qs === 'ultra' && pr.postfx === true && flags.ssao === true && flags.bloom === true && flags.smaa === true && pr.dpr === 2 && pr.cw === pr.cssW * 2 && pr.ch === pr.cssH * 2, JSON.stringify({ quality: pr.quality, dpr: pr.dpr, cw: pr.cw, ch: pr.ch, cssW: pr.cssW, cssH: pr.cssH, flags }));
      check('probes', '渲染预算（魔法阁楼 · 限时寻物）：draw calls ≤ 1600 / 三角面 > 25000 / 贴图 ≥ 20 / 几何体 ≥ 150 / 布景 ≥ 40 件 / 6 灯', pr.calls <= 1600 && pr.tris > 25000 && pr.tex >= 20 && pr.geo >= 150 && pr.props >= 40 && pr.lights === 6, `calls=${pr.calls} tris=${pr.tris} tex=${pr.tex} geo=${pr.geo} props=${pr.props} lights=${pr.lights} cam=${JSON.stringify(pr.cam)}`);

      // 暂停弹层
      await page.evaluate("document.querySelector('.hd-pause-btn')?.click()");
      await sleep(420);
      const pz = await page.evalJson(`(() => { ${RECT_FN} const el = document.querySelector('[data-modal="pause"]'); const btns = el ? [...el.querySelectorAll('button')].filter(vis).map((b) => ({ ...R(b), act: b.dataset.act, cls: b.className })) : []; const card = el?.querySelector('.hd-modal-card'); return { open: !!el && !el.hidden, phase: window.__hidden3d.snapshot().phase, modal: window.__hidden3d.snapshot().modal, btns, scrollOK: card ? card.scrollHeight <= card.clientHeight + 2 : false, acts: btns.map((b) => b.act) }; })()`);
      const pzMain = pz.btns.filter((b) => /hd-btn/.test(b.cls));
      const pzOk = pz.open && pz.phase === 'paused' && pz.modal === 'pause' && pz.scrollOK && ['resume', 'restart', 'open-settings', 'quit'].every((a) => pz.acts.includes(a)) && pzMain.every((b) => b.h >= 44 && b.w >= 44);
      check('probes', '暂停弹层：点击 HUD 暂停钮打开 / 继续·重开·设置·退出齐全 / 主按钮 ≥44px / 不溢出', pzOk, `open=${pz.open} phase=${pz.phase}/${pz.modal} scrollOK=${pz.scrollOK} acts=${pz.acts.join(',')} main=${pzMain.map((b) => `${b.w}x${b.h}`).join(',')}`);
      await page.evaluate("document.querySelector('[data-modal=\"pause\"] [data-act=\"resume\"]')?.click()");
      await sleep(360);
      const resumed = await page.evaluate("(() => { const s = window.__hidden3d.snapshot(); return s.phase === 'playing' && s.modal === null; })()");
      check('probes', '暂停后继续找物：回到游玩状态且弹层关闭', resumed === true, `resumed=${resumed}`);

      // WebGL 上下文丢失 / 恢复
      const lost = await page.evaluate(`(() => { const c = document.querySelector('#app canvas'); const ev = new Event('webglcontextlost', { cancelable: true }); c.dispatchEvent(ev); return { prevented: ev.defaultPrevented }; })()`);
      await sleep(460);
      const lostToast = await page.evalJson("(() => ({ toast: document.querySelector('.hd-toast')?.textContent?.trim() ?? '', shown: document.querySelector('.hd-toast')?.classList.contains('is-show') ?? false, errors: window.__hidden3d.errors.length, phase: window.__hidden3d.snapshot().phase }))()");
      check('probes', 'WebGL 上下文丢失：事件被接管（preventDefault）并弹出图形中断恢复提示（画面暂时中断，正在恢复…），应用零错误', lost.prevented === true && lostToast.shown === true && lostToast.toast.includes('正在恢复') && lostToast.errors === 0, `prevented=${lost.prevented} toast=${lostToast.toast} shown=${lostToast.shown} err=${lostToast.errors} phase=${lostToast.phase}`);
      await page.evaluate(`(() => { const c = document.querySelector('#app canvas'); c.dispatchEvent(new Event('webglcontextrestored')); })()`);
      await sleep(900);
      const restoredToast = await page.evalJson("(() => ({ toast: document.querySelector('.hd-toast')?.textContent?.trim() ?? '', errors: window.__hidden3d.errors.length }))()");
      check('probes', 'WebGL 上下文恢复：弹出「图形上下文已恢复」，应用零错误', restoredToast.errors === 0 && restoredToast.toast.includes('已恢复'), `toast=${restoredToast.toast} errors=${restoredToast.errors}`);
      await page.evaluate('window.__hidden3d.menu()');
      await sleep(260);
    }

    if (want('safe') && !vpSet) {
      for (const sp of SAFE_PROFILES) {
        await page.setMetrics(sp.w, sp.h, 2, true);
        await page.evaluate(`(() => { const app = document.getElementById('app'); app.style.setProperty('--safe-top', '${sp.top}px'); app.style.setProperty('--safe-right', '${sp.right}px'); app.style.setProperty('--safe-bottom', '${sp.bottom}px'); app.style.setProperty('--safe-left', '${sp.left}px'); window.__hidden3d.menu(); })()`);
        await sleep(320);
        await page.evaluate("document.querySelector('.hd-menu .hd-menu-body')?.scrollTo(0, 0); window.dispatchEvent(new Event('resize'))");
        await sleep(360);
        const m = await page.evalJson(MENU_PROBE);
        const menuSafe = m.brand && m.brand.y >= sp.top - 1 && m.cta && m.cta.x >= sp.left - 1 && m.cta.r <= sp.w - sp.right + 1 && m.cta.b <= sp.h - sp.bottom + 1 && m.tools.every((t) => t.r <= sp.w - sp.right + 1 && t.y >= sp.top - 1) && m.scenes.every((t) => t.x >= sp.left - 1 && t.r <= sp.w - sp.right + 1) && m.modes.every((t) => t.x >= sp.left - 1 && t.r <= sp.w - sp.right + 1);
        check('safe', `[${sp.name}] 主菜单安全区 ${sp.top}/${sp.right}/${sp.bottom}/${sp.left}：品牌·全屏设置钮·三场景卡·三模式卡·开始 CTA 全部避开刘海与底部横条`, menuSafe, `brand=${JSON.stringify(m.brand)} cta=${JSON.stringify(m.cta)} tools=${JSON.stringify(m.tools)} scenes0=${JSON.stringify(m.scenes[0])} last=${JSON.stringify(m.scenes[m.scenes.length - 1])} modes0=${JSON.stringify(m.modes[0])}`);
        await page.evaluate("window.__hidden3d.start('timed', 'attic')");
        await page.waitFor("window.__hidden3d.snapshot().phase === 'playing'", 9000, 'start play safe');
        await sleep(700);
        const r = await page.evalJson(PLAY_PROBE);
        const inSafe = (b) => b && b.x >= sp.left - 1 && b.r <= sp.w - sp.right + 1 && b.y >= sp.top - 1 && b.b <= sp.h - sp.bottom + 1;
        const hudSafe = inSafe(r.pause) && inSafe(r.score) && inSafe(r.timer) && inSafe(r.prog) && inSafe(r.targets) && r.tools.length === 2 && r.tools.every(inSafe);
        check('safe', `[${sp.name}] 游玩 HUD 安全区：暂停·得分·计时·进度·提示/放大镜钮·清单面板全部避开刘海与底部横条`, hudSafe, `pause=${JSON.stringify(r.pause)} score=${JSON.stringify(r.score)} timer=${JSON.stringify(r.timer)} prog=${JSON.stringify(r.prog)} tools=${JSON.stringify(r.tools)} targets=${JSON.stringify(r.targets)}`);
        await page.evaluate("(() => { const app = document.getElementById('app'); app.style.removeProperty('--safe-top'); app.style.removeProperty('--safe-right'); app.style.removeProperty('--safe-bottom'); app.style.removeProperty('--safe-left'); })()");
        await page.evaluate('window.__hidden3d.menu()');
        await sleep(260);
      }
    }

    const realNet = page.httpErrors.filter((e) => !/favicon/.test(e));
    check('runtime', '全程零未捕获异常 / 零 console error / 零 HTTP 错误 / 零应用错误', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.logErrors.length === 0 && realNet.length === 0 && (await page.evalJson('window.__hidden3d.errors.length')) === 0, JSON.stringify({ exceptions: page.exceptions.slice(0, 2), consoleErrors: page.consoleErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2), http: realNet.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = { suite: 'hidden3d-adapt', generatedAt: new Date().toISOString(), appVersion, viewports: VIEWPORTS.length, passed, total: checks.length, ok: failed === 0, checks };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-hidden3d-adapt.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[hidden3d-adapt] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[hidden3d-adapt] FATAL', error?.stack ?? error);
  process.exit(2);
});
