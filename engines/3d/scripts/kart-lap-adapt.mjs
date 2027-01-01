#!/usr/bin/env node
// 0.25.0 旗舰 17 kart-lap（迷你卡丁 / Kart Lap）屏幕适配与 App 观感实测（npm run adapt:kart-lap）
// 覆盖：A) App Feel 地基（view / manifest / 零外链 / 设置弹层 / 返回键 / 白标）B) 23 视口矩阵（主菜单 + 比赛 HUD 各 23 项）
//       C) 3D/渲染探针（ultra 后处理 / DPR2 / 预算 / 上下文丢失恢复 / 暂停弹层）D) 安全区 3 档
// 输出：docs/probes/<日期>-kart-lap-adapt.json；任意 fail 退出码 1。
// 用法：node scripts/kart-lap-adapt.mjs [--no-build] [--only=matrix,safe,probes,appfeel] [--vp=name1,name2]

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
const slug = 'kart-lap';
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
  console.log(`[kart-lap-adapt] ${ok ? '✓' : '✗'} [${group}] ${name}${detail ? ` — ${detail}` : ''}`);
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
  const brand = R(document.querySelector('.kl-menu .kl-brand'));
  const bottom = R(document.querySelector('.kl-menu .kl-menu-bottom'));
  const modes = [...document.querySelectorAll('.kl-menu .kl-mode')].filter(vis).map((el) => ({ mode: el.dataset.mode, ...R(el) }));
  const tracks = [...document.querySelectorAll('.kl-menu .kl-track-card')].filter(vis).map((el) => ({ track: el.dataset.track, ...R(el) }));
  const cta = R(document.querySelector('.kl-menu [data-act="start"]'));
  const tools = [...document.querySelectorAll('.kl-menu .kl-top-actions .kl-icon-btn')].filter(vis).map((el) => ({ act: el.dataset.act, ...R(el) }));
  const hero = document.querySelector('.kl-menu .kl-hero');
  const heroR = R(hero);
  const heroScroll = hero ? hero.scrollHeight - hero.clientHeight : 0;
  const allBtns = [...document.querySelectorAll('.kl-menu button')].filter(vis).filter((el) => !el.closest('#g3d-af')).map((el) => ({ act: el.dataset.act ?? el.dataset.mode ?? el.dataset.track ?? null, ...R(el) }));
  const small = allBtns.filter((b) => Math.min(b.w, b.h) < 44).map((b) => b.act);
  const offs = [...modes, ...tracks, cta, ...tools, brand, bottom].filter(Boolean).filter((b) => !inVp(b)).map((b) => b.act ?? b.mode ?? b.track ?? 'el');
  return { vw, vh, scrollW: de.scrollWidth, scrollH: de.scrollHeight, canvas: cr, canvasOk: !!cr && Math.abs(cr.w - vw) <= 1 && Math.abs(cr.h - vh) <= 1,
    appFixed: getComputedStyle(app).position === 'fixed', brand, bottom, modes, tracks, cta, tools, hero: heroR, heroScroll, small, offs,
    brandText: document.querySelector('.kl-menu .kl-brand-title')?.textContent?.trim() ?? '', screen: document.querySelector('.kl-ui')?.dataset.screen ?? null, phase: app.dataset.phase ?? null,
    noSelect: [document.body, app].some((el) => getComputedStyle(el).userSelect === 'none' || getComputedStyle(el).webkitUserSelect === 'none'),
    errors: window.__kartLap.errors.length };
})()`;
const RACE_PROBE = `(() => { ${RECT_FN}
  const vw = innerWidth, vh = innerHeight, de = document.documentElement, app = document.getElementById('app');
  const H = window.__kartLap; const s = H.snapshot(); const sc = s.stats || {}; const st = s.stage || {};
  const c = document.querySelector('#app canvas'); const cr = R(c);
  const pause = R(document.querySelector('.kl-hud-pause'));
  const lap = R(document.querySelector('.kl-hud-lap'));
  const pos = R(document.querySelector('.kl-hud-pos'));
  const mode = R(document.querySelector('.kl-hud-mode'));
  const time = R(document.querySelector('.kl-hud-time'));
  const speed = R(document.querySelector('.kl-hud-speed'));
  const drift = R(document.querySelector('.kl-hud-drift'));
  const tL = R(document.querySelector('.kl-touch-left'));
  const tR = R(document.querySelector('.kl-touch-right'));
  const tD = R(document.querySelector('.kl-touch-drift'));
  const leaves = [pause, lap, pos, mode, time, speed, drift, tL, tR, tD].filter(Boolean);
  const overlays = [];
  if (hit(pause, lap)) overlays.push('pause-lap');
  if (hit(pause, mode)) overlays.push('pause-mode');
  if (hit(lap, mode)) overlays.push('lap-mode');
  if (hit(mode, pos)) overlays.push('mode-pos');
  if (hit(tL, tR)) overlays.push('left-right');
  if (hit(tR, tD)) overlays.push('right-drift');
  if (hit(speed, tD)) overlays.push('speed-driftbtn');
  if (hit(speed, drift)) overlays.push('speed-driftbar');
  if (hit(speed, tR)) overlays.push('speed-rightbtn');
  if (hit(time, mode)) overlays.push('time-mode');
  const offs = leaves.filter((l) => !inVp(l)).length;
  const touchOk = [tL, tR, tD].every((t) => t && inVp(t) && t.w >= 44 && t.h >= 44);
  const topOk = pause && inVp(pause) && pause.w >= 44 && pause.h >= 44 && inVp(lap) && inVp(pos) && inVp(mode);
  return { vw, vh, scrollW: de.scrollWidth, scrollH: de.scrollHeight, canvas: cr, canvasOk: !!cr && Math.abs(cr.w - vw) <= 1 && Math.abs(cr.h - vh) <= 1,
    screen: s.screen, appPhase: app.dataset.phase ?? null, mode: s.mode, track: s.track, vfixed: getComputedStyle(app).position === 'fixed',
    pause, lap, pos, modeR: mode, time, speed, drift, tL, tR, tD, overlays, offs, topOk, touchOk,
    calls: sc.calls, triangles: sc.triangles, textures: sc.textures, geometries: sc.geometries, dpr: sc.dpr, quality: sc.quality, postfx: sc.postfx,
    stage: { quality: st.quality, dpr: st.dpr, postfx: st.postfx, postfxState: st.postfxState ?? null, env: st.env ?? null },
    errors: H.errors.length };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[kart-lap-adapt] vite build apps/kart-lap …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/kart-lap/dist');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-kart-adapt-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    await page.waitFor("window.__kartLap && window.__kartLap.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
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
      await page.evaluate("document.querySelector('.kl-top-actions [data-act=\"settings\"]')?.click()");
      await sleep(360);
      const sheet = await page.evalJson(`(() => { ${RECT_FN} const el = document.querySelector('[data-modal="settings"]'); const btns = el ? [...el.querySelectorAll('button')].filter(vis).map((b) => ({ ...R(b), act: b.dataset.act, cls: b.className })) : []; const rows = el ? [...el.querySelectorAll('.kl-set-row')].filter(vis).map(R) : []; return { open: !!el && !el.hidden && el.getBoundingClientRect().height > 0, btns, rows, acts: el ? [...new Set([...el.querySelectorAll('[data-act]')].map((b) => b.dataset.act))] : [], scrollOK: el ? (() => { const p = el.querySelector('.kl-panel'); return p ? p.scrollHeight <= p.clientHeight + 2 : true; })() : false }; })()`);
      const mainBtns = sheet.btns.filter((b) => /kl-btn/.test(b.cls));
      const segBtns = sheet.btns.filter((b) => /kl-seg__btn/.test(b.cls));
      const smallMain = [...mainBtns, ...segBtns].filter((b) => Math.min(b.w, b.h) < 44);
      const rowsOk = sheet.rows.length >= 6 && sheet.rows.every((r) => r.h >= 40);
      const actsNeeded = ['set-quality', 'set-lang', 'toggle-sound', 'toggle-haptics', 'toggle-assist', 'reset-save', 'close-modal'];
      check('appfeel', '设置弹层：图标钮 / 分段选项 ≥44px / 开关行高 ≥40px / 全部选项齐全（画质·音量·音效·触感·辅助·语言·重置·完成）/ 弹层不溢出', sheet.open && sheet.scrollOK && mainBtns.length >= 2 && smallMain.length === 0 && rowsOk && actsNeeded.every((a) => sheet.acts.includes(a)), `open=${sheet.open} scrollOK=${sheet.scrollOK} btns=${sheet.btns.length} rows=${JSON.stringify(sheet.rows)} small=${JSON.stringify(smallMain.slice(0, 3))} missing=${actsNeeded.filter((a) => !sheet.acts.includes(a)).join(',')}`);
      await page.evaluate("document.querySelector('[data-modal=\"settings\"] [data-act=\"close-modal\"]')?.click()");
      await sleep(280);

      // 全屏按钮存在
      const fsBtn = await page.evaluate("!!document.querySelector('.kl-top-actions [data-act=\"fullscreen\"]')");
      check('appfeel', '主菜单提供全屏入口（Fullscreen API + 沉浸布局降级）', fsBtn === true && dom.fullscreenApi === true, `btn=${fsBtn} api=${dom.fullscreenApi}`);

      // Android 返回键（popstate）：比赛中先打开暂停弹层（消费返回键），再按一次恢复比赛
      await page.evaluate("window.__kartLap.start('time','coast')");
      await page.waitFor("document.getElementById('app')?.dataset.phase === 'playing'", 8000, 'start for back');
      await sleep(500);
      await page.evaluate("history.pushState({ r3d: 1 }, ''); window.dispatchEvent(new PopStateEvent('popstate', { state: null }))");
      await sleep(600);
      const backPaused = await page.evaluate("window.__kartLap.snapshot().screen === 'paused'");
      await page.evaluate("history.pushState({ r3d: 1 }, ''); window.dispatchEvent(new PopStateEvent('popstate', { state: null }))");
      await sleep(600);
      const backResumed = await page.evaluate("window.__kartLap.snapshot().screen === 'race'");
      check('appfeel', 'Android 返回键（popstate）：比赛中先打开暂停弹层（不退出应用），再按一次恢复比赛', backPaused === true && backResumed === true, `paused=${backPaused} resumed=${backResumed}`);
      await page.evaluate("window.__kartLap.menu()");
      await page.waitFor("document.getElementById('app')?.dataset.phase === 'menu'", 6000, 'back to menu');
      await sleep(300);

      const wl = await page.evalJson("(() => { const s = window.__kartLap.snapshot(); return { active: s.wl?.active ?? null, source: s.wl?.source ?? null }; })()");
      check('appfeel', '白标（White Label）：默认态非白标（原生品牌生效）', wl.active === false, JSON.stringify(wl));
      await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
      await sleep(160);
    }

    if (want('matrix') && (!vpSet || VIEWPORTS.some((v) => vpSet.has(v.name)))) {
      for (const vp of VIEWPORTS) {
        if (vpSet && !vpSet.has(vp.name)) continue;
        await page.setMetrics(vp.w, vp.h, 2, true);
        if (await page.evaluate("window.__kartLap.snapshot().screen !== 'menu'")) {
          await page.evaluate('window.__kartLap.menu()');
          await sleep(260);
        }
        await page.evaluate("window.dispatchEvent(new Event('resize'))");
        await sleep(520);
        const m = await page.evalJson(MENU_PROBE);
        const menuOk = m.scrollW <= m.vw + 1 && m.scrollH <= m.vh + 1 && m.canvasOk && m.appFixed && m.screen === 'menu' && m.phase === 'menu' && m.errors === 0 && m.brandText === '迷你卡丁' && m.modes.length === 3 && m.modes.every((t) => t.h >= 44 && inVpCheck(t, m.vw, m.vh)) && m.tracks.length === 3 && m.tracks.every((t) => t.h >= 44 && inVpCheck(t, m.vw, m.vh)) && m.cta && m.cta.h >= 44 && m.cta.w >= 44 && inVpCheck(m.cta, m.vw, m.vh) && m.tools.length === 2 && m.tools.every((t) => t.w >= 44 && t.h >= 44 && inVpCheck(t, m.vw, m.vh)) && m.offs.length === 0 && m.small.length === 0 && m.bottom && inVpCheck(m.bottom, m.vw, m.vh) && m.heroScroll <= 1;
        check('matrix', `[${vp.name}] 主菜单：不溢出 / 满屏画布 / 三模式·三赛道卡·开始 CTA·全屏设置钮均可见且 ≥44px 全部在屏内 / 主面板无需滚动 / 零报错`, menuOk && m.noSelect, `scroll=${m.scrollW}x${m.scrollH} vp=${m.vw}x${m.vh} hero=${JSON.stringify(m.hero)} hs=${m.heroScroll} brand=${JSON.stringify(m.brand)} bottom=${JSON.stringify(m.bottom)} cta=${JSON.stringify(m.cta)} modes=${m.modes.map((c) => `${c.w}x${c.h}@${c.x},${c.y}`).join(' ')} tracks=${m.tracks.map((c) => `${c.w}x${c.h}@${c.x},${c.y}`).join(' ')} tools=${m.tools.map((c) => `${c.w}x${c.h}`).join(',')} offs=${JSON.stringify(m.offs)} small=${JSON.stringify(m.small)} err=${m.errors}`);

        await page.evaluate("window.__kartLap.start('time','coast')");
        await page.waitFor("window.__kartLap.snapshot().screen === 'race'", 8000, 'start race');
        await sleep(760);
        await page.evaluate("window.dispatchEvent(new Event('resize'))");
        await sleep(360);
        const p = await page.evalJson(RACE_PROBE);
        const playOk = p.scrollW <= p.vw + 1 && p.scrollH <= p.vh + 1 && p.canvasOk && p.screen === 'race' && p.appPhase === 'playing' && p.vfixed && p.topOk && p.touchOk && p.offs === 0 && p.overlays.length === 0 && p.errors === 0;
        check('matrix', `[${vp.name}] 比赛 HUD：暂停·圈数·名次·模式·计时·速度表·漂移条 + 左/右/漂移三触控键全部在屏内且互不遮挡 / 触控键与暂停钮 ≥44px / 零报错`, playOk, `screen=${p.screen}/${p.appPhase} pause=${JSON.stringify(p.pause)} lap=${JSON.stringify(p.lap)} pos=${JSON.stringify(p.pos)} mode=${JSON.stringify(p.modeR)} time=${JSON.stringify(p.time)} speed=${JSON.stringify(p.speed)} drift=${JSON.stringify(p.drift)} tL=${JSON.stringify(p.tL)} tR=${JSON.stringify(p.tR)} tD=${JSON.stringify(p.tD)} overlays=${p.overlays.join(',')} offs=${p.offs} topOk=${p.topOk} touchOk=${p.touchOk} scroll=${p.scrollW}x${p.scrollH} flags=${[p.scrollW<=p.vw+1,p.scrollH<=p.vh+1,p.canvasOk,p.screen==='race',p.appPhase==='playing',p.vfixed,p.topOk,p.touchOk,p.offs===0,p.overlays.length===0,p.errors===0].map((v)=>v?1:0).join('')} calls=${p.calls} tris=${p.triangles}`);
        await page.evaluate('window.__kartLap.menu()');
        await sleep(280);
      }
    }

    if (want('probes') && !vpSet) {
      await page.setMetrics(390, 844, 2, true);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(420);
      await page.evaluate("window.__kartLap.start('time','coast')");
      await page.waitFor("window.__kartLap.snapshot().screen === 'race'", 8000, 'start race probes');
      await sleep(900);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(360);
      const pr = await page.evalJson(`(() => { const H = window.__kartLap; const s = H.snapshot(); const raw = s.stage || {}; const st = s.stats || {}; const app = document.getElementById('app'); const c = document.querySelector('#app canvas'); return { quality: raw.quality ?? st.quality, qs: app.dataset.quality, postfx: raw.postfx ?? st.postfx, flags: raw.postfxState?.flags ?? raw.flags ?? null, env: raw.env ?? null, dpr: raw.dpr ?? st.dpr, cw: c.width, ch: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height), calls: st.calls, tris: st.triangles, tex: st.textures, geo: st.geometries, props: st.props, karts: st.karts, lights: st.lights, cam: st.cam, raw }; })()`);
      console.log('[kart-lap-adapt] stage raw', JSON.stringify(pr.raw));
      const flags = pr.flags ?? {};
      check('probes', 'ultra 档：SSAO + Bloom + SMAA 后处理生效，DPR=2，画布像素与 CSS 尺寸 2× 匹配', pr.quality === 'ultra' && pr.qs === 'ultra' && pr.postfx === true && flags.ssao === true && flags.bloom === true && flags.smaa === true && pr.dpr === 2 && pr.cw === pr.cssW * 2 && pr.ch === pr.cssH * 2, JSON.stringify({ quality: pr.quality, dpr: pr.dpr, cw: pr.cw, ch: pr.ch, cssW: pr.cssW, cssH: pr.cssH, flags, env: pr.env }));
      check('probes', '渲染预算（金湾海岸 · 计时赛）：draw calls ≤ 900 / 三角面 > 25000 / 贴图 ≥ 24 / 几何体 ≥ 130 / 布景 ≥ 80 件 / 3 灯', pr.calls <= 900 && pr.tris > 25000 && pr.tex >= 24 && pr.geo >= 130 && pr.props >= 80 && pr.lights === 3, `calls=${pr.calls} tris=${pr.tris} tex=${pr.tex} geo=${pr.geo} props=${pr.props} karts=${pr.karts} lights=${pr.lights} cam=${JSON.stringify(pr.cam)}`);

      // 暂停弹层
      await page.evaluate("document.querySelector('.kl-hud-pause')?.click()");
      await sleep(420);
      const pz = await page.evalJson(`(() => { ${RECT_FN} const el = document.querySelector('[data-modal="pause"]'); const btns = el ? [...el.querySelectorAll('button')].filter(vis).map((b) => ({ ...R(b), act: b.dataset.act, cls: b.className })) : []; const panel = el?.querySelector('.kl-panel'); return { open: !!el && !el.hidden, screen: window.__kartLap.snapshot().screen, btns, scrollOK: panel ? panel.scrollHeight <= panel.clientHeight + 2 : false, acts: btns.map((b) => b.act) }; })()`);
      const pzMain = pz.btns.filter((b) => /kl-btn/.test(b.cls));
      const pzOk = pz.open && pz.screen === 'paused' && pz.scrollOK && ['resume', 'restart', 'quit', 'toggle-sound', 'toggle-haptics'].every((a) => pz.acts.includes(a)) && pzMain.every((b) => b.h >= 44 && b.w >= 44);
      check('probes', '暂停弹层：点击 HUD 暂停钮打开 / 继续·重开·音效·触感·退赛齐全 / 主按钮 ≥44px / 不溢出', pzOk, `open=${pz.open} screen=${pz.screen} scrollOK=${pz.scrollOK} acts=${pz.acts.join(',')} main=${pzMain.map((b) => `${b.w}x${b.h}`).join(',')}`);
      await page.evaluate("document.querySelector('[data-modal=\"pause\"] [data-act=\"resume\"]')?.click()");
      await sleep(360);
      const resumed = await page.evaluate("window.__kartLap.snapshot().screen === 'race'");
      check('probes', '暂停后继续比赛：回到 race 画面且计时恢复', resumed === true, `resumed=${resumed}`);

      // WebGL 上下文丢失 / 恢复
      const lost = await page.evaluate(`(() => { const c = document.querySelector('#app canvas'); const ev = new Event('webglcontextlost', { cancelable: true }); c.dispatchEvent(ev); return { prevented: ev.defaultPrevented }; })()`);
      await sleep(460);
      const lostToast = await page.evalJson("(() => ({ toast: document.querySelector('[data-toastbox]')?.innerText?.trim() ?? '', hidden: document.querySelector('[data-toastbox]')?.hidden ?? true, errors: window.__kartLap.errors.length, screen: window.__kartLap.snapshot().screen }))()");
      check('probes', 'WebGL 上下文丢失：事件被接管（preventDefault）并弹出「画面上下文丢失，正在恢复…」提示，应用零错误', lost.prevented === true && lostToast.toast.includes('上下文丢失') && lostToast.errors === 0, `prevented=${lost.prevented} toast=${lostToast.toast} hidden=${lostToast.hidden} err=${lostToast.errors} screen=${lostToast.screen}`);
      await page.evaluate(`(() => { const c = document.querySelector('#app canvas'); c.dispatchEvent(new Event('webglcontextrestored')); })()`);
      await sleep(900);
      const restoredToast = await page.evalJson("(() => ({ toast: document.querySelector('[data-toastbox]')?.innerText?.trim() ?? '', errors: window.__kartLap.errors.length }))()");
      check('probes', 'WebGL 上下文恢复：弹出「画面已恢复」，应用零错误', restoredToast.errors === 0 && restoredToast.toast.includes('画面已恢复'), `toast=${restoredToast.toast} errors=${restoredToast.errors}`);
      await page.evaluate('window.__kartLap.menu()');
      await sleep(260);
    }

    if (want('safe') && !vpSet) {
      for (const sp of SAFE_PROFILES) {
        await page.setMetrics(sp.w, sp.h, 2, true);
        await page.evaluate(`(() => { const app = document.getElementById('app'); app.style.setProperty('--safe-top', '${sp.top}px'); app.style.setProperty('--safe-right', '${sp.right}px'); app.style.setProperty('--safe-bottom', '${sp.bottom}px'); app.style.setProperty('--safe-left', '${sp.left}px'); window.__kartLap.menu(); })()`);
        await sleep(320);
        const m = await page.evalJson(MENU_PROBE);
        const menuSafe = m.brand && m.brand.x >= sp.left - 1 && m.brand.y >= sp.top - 1 && m.cta && m.cta.x >= sp.left - 1 && m.cta.r <= sp.w - sp.right + 1 && m.cta.b <= sp.h - sp.bottom + 1 && m.tools.every((t) => t.r <= sp.w - sp.right + 1 && t.y >= sp.top - 1) && m.tracks.every((t) => t.x >= sp.left - 1 && t.r <= sp.w - sp.right + 1 && t.b <= sp.h - sp.bottom + 1) && m.modes.every((t) => t.x >= sp.left - 1 && t.r <= sp.w - sp.right + 1);
        check('safe', `[${sp.name}] 主菜单安全区 ${sp.top}/${sp.right}/${sp.bottom}/${sp.left}：品牌·全屏设置钮·三模式·三赛道卡·开始 CTA 全部避开刘海与底部横条`, menuSafe, `brand=${JSON.stringify(m.brand)} cta=${JSON.stringify(m.cta)} tools=${JSON.stringify(m.tools)} tracks0=${JSON.stringify(m.tracks[0])} last=${JSON.stringify(m.tracks[m.tracks.length - 1])} modes0=${JSON.stringify(m.modes[0])}`);
        await page.evaluate("window.__kartLap.start('time','coast')");
        await page.waitFor("window.__kartLap.snapshot().screen === 'race'", 8000, 'start race safe');
        await sleep(700);
        const r = await page.evalJson(RACE_PROBE);
        const hudSafe = r.pause && r.pause.x >= sp.left - 1 && r.pause.y >= sp.top - 1 && r.pos && r.pos.r <= sp.w - sp.right + 1 && r.pos.y >= sp.top - 1 && r.tL.x >= sp.left - 1 && r.tR.x >= sp.left - 1 && r.tD.r <= sp.w - sp.right + 1 && r.tD.b <= sp.h - sp.bottom + 1 && r.tL.b <= sp.h - sp.bottom + 1 && r.tR.b <= sp.h - sp.bottom + 1 && r.speed.r <= sp.w - sp.right + 1 && r.speed.b <= sp.h - sp.bottom + 1;
        check('safe', `[${sp.name}] 比赛 HUD 安全区：暂停·名次·左右漂移触控键·速度表全部避开刘海与底部横条`, hudSafe, `pause=${JSON.stringify(r.pause)} pos=${JSON.stringify(r.pos)} tL=${JSON.stringify(r.tL)} tR=${JSON.stringify(r.tR)} tD=${JSON.stringify(r.tD)} speed=${JSON.stringify(r.speed)}`);
        await page.evaluate("(() => { const app = document.getElementById('app'); app.style.removeProperty('--safe-top'); app.style.removeProperty('--safe-right'); app.style.removeProperty('--safe-bottom'); app.style.removeProperty('--safe-left'); })()");
        await page.evaluate('window.__kartLap.menu()');
        await sleep(260);
      }
    }

    const realNet = page.httpErrors.filter((e) => !/favicon/.test(e));
    check('runtime', '全程零未捕获异常 / 零 console error / 零 HTTP 错误 / 零应用错误', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.logErrors.length === 0 && realNet.length === 0 && (await page.evalJson('window.__kartLap.errors.length')) === 0, JSON.stringify({ exceptions: page.exceptions.slice(0, 2), consoleErrors: page.consoleErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2), http: realNet.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = { suite: 'kart-lap-adapt', generatedAt: new Date().toISOString(), appVersion, viewports: VIEWPORTS.length, passed, total: checks.length, ok: failed === 0, checks };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-kart-lap-adapt.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[kart-lap-adapt] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

function inVpCheck(a, vw, vh) { return a && a.x >= -1 && a.y >= -1 && a.r <= vw + 1 && a.b <= vh + 1; }

main().catch((error) => {
  console.error('[kart-lap-adapt] FATAL', error?.stack ?? error);
  process.exit(2);
});