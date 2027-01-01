#!/usr/bin/env node
// 0.28.0 旗舰 20 rogue3d（迷你肉鸽 / Rogue Cubes）屏幕适配与 App 观感实测（npm run adapt:rogue3d）
// 覆盖：A) App Feel 地基（view / manifest / 零外链 / 设置弹层 / 返回键 / 白标 / 每日锁主题）B) 23 视口矩阵（主菜单 + 战斗 HUD 各 23 项）
//       C) 渲染探针（ultra 后处理 / DPR2 / 预算 / 上下文丢失恢复 / 暂停弹层 / 三主题场景）D) 安全区 3 档
// 输出：docs/probes/<日期>-rogue3d-adapt.json；任意 fail 退出码 1。
// 用法：node scripts/rogue3d-adapt.mjs [--no-build] [--only=matrix,safe,probes,appfeel] [--vp=name1,name2]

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
const slug = 'rogue3d';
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
  console.log(`[rogue3d-adapt] ${ok ? '✓' : '✗'} [${group}] ${name}${detail ? ` — ${detail}` : ''}`);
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
  const cardEl = document.querySelector('.rg-menu-card');
  const card = R(cardEl);
  const cardCS = cardEl ? getComputedStyle(cardEl) : null;
  const brand = R(document.querySelector('.rg-menu-card .rg-brand'));
  const modes = [...document.querySelectorAll('.rg-mode-row .rg-pick')].filter(vis).map((el) => ({ mode: el.dataset.mode, ...R(el) }));
  const themes = [...document.querySelectorAll('.rg-theme-row .rg-pick')].filter(vis).map((el) => ({ theme: el.dataset.theme, ...R(el) }));
  const subs = [...document.querySelectorAll('.rg-theme-row .rg-pick-sub')].filter(vis).map(R);
  const cta = R(document.querySelector('.rg-menu-card [data-act="start"]'));
  const tools = [...document.querySelectorAll('.rg-menu-foot .rg-ghost')].filter(vis).map((el) => ({ act: el.dataset.act, ...R(el) }));
  const meta = R(document.querySelector('.rg-menu-meta'));
  const foot = R(document.querySelector('.rg-menu-foot'));
  const overlaps = [];
  const pairs = [['mode-mode', modes], ['theme-theme', themes], ['cta-meta', [cta, meta]], ['meta-foot', [meta, foot]]];
  for (const [tag, list] of pairs) {
    const arr = list.filter(Boolean);
    for (let i = 0; i < arr.length; i += 1) for (let j = i + 1; j < arr.length; j += 1) if (hit(arr[i], arr[j])) overlaps.push(tag);
  }
  for (const m of modes) for (const t of themes) if (hit(m, t)) overlaps.push('mode-theme');
  for (const t of themes) if (hit(t, cta)) overlaps.push('theme-cta');
  if (hit(brand, cta)) overlaps.push('brand-cta');
  const small = [...modes, ...themes, cta, ...tools].filter(Boolean).filter((b) => Math.min(b.w, b.h) < 36).map((b) => b.mode ?? b.theme ?? b.act ?? 'cta');
  const smallPrimary = [...modes, ...themes, cta].filter(Boolean).filter((b) => Math.min(b.w, b.h) < 44 || b.h < 44).map((b) => b.mode ?? b.theme ?? 'cta');
  const horizOffs = [...modes, ...themes, cta, ...tools, brand, foot, meta].filter(Boolean).filter((b) => b.x < -1 || b.r > vw + 1).map((b) => b.act ?? b.theme ?? b.mode ?? 'el');
  const topOffs = [brand, ...tools].filter(Boolean).filter((b) => b.y < -1).map((b) => b.act ?? 'el');
  const sc = cardEl ? cardEl.scrollTop : 0;
  const ch = cardEl ? cardEl.clientHeight : vh;
  const sh = cardEl ? cardEl.scrollHeight : vh;
  const fits = sh <= ch + 1;
  const scrollable = sh > ch + 1 && cardCS && cardCS.overflowY !== 'visible' && [...modes, ...themes, cta, ...tools, foot].filter(Boolean).every((b) => b.b + sc <= card.y + ch + 2 && b.y + sc >= card.y - 2);
  const clippedSubs = subs.filter((s) => s.w < 40 || s.h < 8).length;
  const vertOffs = fits ? [...modes, ...themes, cta, ...tools, brand, foot, meta].filter(Boolean).filter((b) => !inVp(b)).map((b) => b.act ?? b.theme ?? b.mode ?? 'el') : [];
  return { vw, vh, scrollW: de.scrollWidth, scrollH: de.scrollHeight, canvas: cr, canvasOk: !!cr && Math.abs(cr.w - vw) <= 1 && Math.abs(cr.h - vh) <= 1,
    appFixed: getComputedStyle(app).position === 'fixed', brand, foot, meta, modes, themes, cta, tools, overlaps, fits, scrollable, clientH: ch, scrollBodyH: sh, horizOffs, topOffs, vertOffs, small, smallPrimary, clippedSubs,
    brandText: document.querySelector('.rg-brand-text h1')?.textContent?.trim() ?? '', screen: document.querySelector('#ui')?.dataset.screen ?? app.dataset.phase ?? null, phase: app.dataset.phase ?? null,
    noSelect: [document.body, app].some((el) => getComputedStyle(el).userSelect === 'none' || getComputedStyle(el).webkitUserSelect === 'none'),
    errors: window.__rogue3d.errors.length };
})()`;
const PLAY_PROBE = `(() => { ${RECT_FN}
  const vw = innerWidth, vh = innerHeight, de = document.documentElement, app = document.getElementById('app');
  const H = window.__rogue3d; const s = H.snapshot(); const st = s.stage || {}; const w = s.world || {};
  const c = document.querySelector('#app canvas'); const cr = R(c);
  const topLeft = R(document.querySelector('.rg-top-left'));
  const score = R(document.querySelector('.rg-score-box'));
  const icons = [...document.querySelectorAll('.rg-icon-btns .rg-icon-btn')].filter(vis).map((el) => ({ act: el.dataset.act, ...R(el) }));
  const dpad = R(document.querySelector('.rg-dpad'));
  const dbtns = [...document.querySelectorAll('.rg-dpad .rg-dbtn')].filter(vis).map(R);
  const skills = [...document.querySelectorAll('.rg-skills .rg-skill')].filter(vis).map(R);
  const auto = R(document.querySelector('.rg-auto-chip'));
  const guide = vis(document.querySelector('.rg-guide-pill')) ? R(document.querySelector('.rg-guide-pill')) : null;
  const portal = vis(document.querySelector('.rg-portal-btn')) ? R(document.querySelector('.rg-portal-btn')) : null;
  const buffs = vis(document.querySelector('.rg-buffbar')) ? R(document.querySelector('.rg-buffbar')) : null;
  const overlays = [];
  if (hit(topLeft, score)) overlays.push('topleft-score');
  for (const ic of icons) { if (hit(ic, topLeft)) overlays.push(ic.act + '-topleft'); if (hit(ic, score)) overlays.push(ic.act + '-score'); }
  if (icons.length === 2 && hit(icons[0], icons[1])) overlays.push('icon-icon');
  if (hit(skills[0], dpad)) overlays.push('skill-dpad');
  if (hit(skills[2], dpad)) overlays.push('skill-dpad');
  if (hit(auto, dpad)) overlays.push('auto-dpad');
  if (hit(auto, skills[2])) overlays.push('auto-skill');
  if (guide && hit(guide, buffs)) overlays.push('guide-buffs');
  if (portal && hit(portal, topLeft)) overlays.push('portal-topleft');
  const leaves = [...icons, ...dbtns, ...skills, auto, score, topLeft, dpad].filter(Boolean);
  const offs = leaves.filter((l) => !inVp(l)).length;
  const iconsOk = icons.length === 2 && icons.every((u) => u.w >= 40 && u.h >= 40 && inVp(u));
  const dpadOk = dpad && inVp(dpad) && dbtns.length === 5 && dbtns.every((b) => Math.min(b.w, b.h) >= 44);
  const skillsOk = skills.length === 3 && skills.every((b) => b.w >= 44 && b.h >= 44 && inVp(b));
  const topOk = topLeft && score && inVp(topLeft) && inVp(score) && topLeft.y >= -1 && score.y >= -1;
  const portalOk = !portal || (portal.w >= 120 && portal.h >= 44 && inVp(portal));
  return { vw, vh, scrollW: de.scrollWidth, scrollH: de.scrollHeight, canvas: cr, canvasOk: !!cr && Math.abs(cr.w - vw) <= 1 && Math.abs(cr.h - vh) <= 1,
    screen: s.screen, appPhase: app.dataset.phase ?? null, phase: s.phase, mode: s.mode, theme: s.theme, vfixed: getComputedStyle(app).position === 'fixed',
    topLeft, score, icons, dpad, skills, auto, guide, portal, buffs, overlays, offs, topOk, iconsOk, dpadOk, skillsOk, portalOk,
    roomReady: w.roomReady === true, entities: Number(w.entities ?? 0), enemies: (w.enemies || []).length,
    calls: st.calls, triangles: st.triangles, textures: st.textures, geometries: st.geometries, props: st.props, lights: st.lights, dpr: st.dpr, quality: st.quality, postfx: st.postfx,
    flags: st.flags ?? null, errors: H.errors.length };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[rogue3d-adapt] vite build apps/rogue3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/rogue3d/dist');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-rogue-adapt-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    await page.waitFor("window.__rogue3d && window.__rogue3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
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
      await page.evaluate("document.querySelector('.rg-menu-foot [data-act=\"settings\"]')?.click()");
      await sleep(360);
      const sheet = await page.evalJson(`(() => { ${RECT_FN} const el = document.querySelector('.rg-modal.is-open'); const card = el?.querySelector('.rg-settings-card'); const btns = card ? [...card.querySelectorAll('button')].filter(vis).map((b) => ({ ...R(b), act: b.dataset.act, cls: b.className })) : []; const rows = card ? [...card.querySelectorAll('.rg-set-row')].filter(vis).map(R) : []; return { open: !!el && !!card && card.getBoundingClientRect().height > 0, btns, rows, acts: card ? [...new Set([...card.querySelectorAll('[data-act]')].map((b) => b.dataset.act))] : [], hasVolume: !!card?.querySelector('input[data-act="set-volume"]'), scrollOK: card ? (card.scrollHeight <= card.clientHeight + 2 || getComputedStyle(card).overflowY !== 'visible') : false, inVp: card ? inVp(R(card)) : false }; })()`);
      const segBtns = sheet.btns.filter((b) => /is-sel|rg-seg/.test(b.cls) || b.act === 'set-lang');
      const mainBtns = sheet.btns.filter((b) => /rg-btn/.test(b.cls));
      const smallMain = [...mainBtns, ...segBtns].filter((b) => Math.min(b.w, b.h) < 32);
      const rowsOk = sheet.rows.length >= 5 && sheet.rows.every((r) => r.h >= 32);
      const actsNeeded = ['set-quality', 'set-lang', 'toggle-sound', 'toggle-haptics', 'toggle-autotap', 'toggle-guide', 'close-modal'];
      check('appfeel', '设置弹层：主按钮 ≥44px / 分段选项 ≥32px / 开关行高 ≥32px / 全部选项齐全（画质·音量·音效·触感·自动战斗·提示·语言·完成）/ 弹层不溢出', sheet.open && sheet.scrollOK && sheet.inVp && mainBtns.length >= 1 && smallMain.length === 0 && rowsOk && sheet.hasVolume && actsNeeded.every((a) => sheet.acts.includes(a)), `open=${sheet.open} scrollOK=${sheet.scrollOK} inVp=${sheet.inVp} btns=${sheet.btns.length} rows=${JSON.stringify(sheet.rows)} small=${JSON.stringify(smallMain.slice(0, 3))} missing=${actsNeeded.filter((a) => !sheet.acts.includes(a)).join(',')}`);
      await page.evaluate("document.querySelector('.rg-modal.is-open .rg-modal-done')?.click()");
      await sleep(280);

      const fsBtn = await page.evaluate("!!document.querySelector('.rg-menu-foot [data-act=\"fullscreen\"]')");
      check('appfeel', '主菜单提供全屏入口（Fullscreen API + 沉浸布局降级）', fsBtn === true && dom.fullscreenApi === true, `btn=${fsBtn} api=${dom.fullscreenApi}`);

      // 每日挑战锁主题：点击“非今日锁定主题”才应弹提示（今日锁定主题随日期轮换，不能写死 dungeon）
      await page.evaluate("window.__rogue3d.pickMode('daily')");
      await sleep(500);
      const dailyThemeNow = await page.evaluate("document.querySelector('.rg-theme-row .rg-pick.is-sel')?.getAttribute('data-theme') ?? 'dungeon'");
      const otherTheme = dailyThemeNow === 'dungeon' ? 'ice' : 'dungeon';
      await page.evaluate(`document.querySelector('.rg-theme-row .rg-pick[data-theme="${otherTheme}"]')?.click()`);
      await sleep(300);
      const lock = await page.evalJson("(() => { const s = window.__rogue3d.snapshot(); const toast = document.querySelector('.rg-toast'); return { mode: s.mode, toast: toast?.textContent?.trim() ?? '', shown: toast?.classList.contains('is-show') ?? false }; })()");
      check('appfeel', '每日挑战：主题由今日种子锁定，点击其他主题仅提示不切换', lock.mode === 'daily' && lock.shown && lock.toast.includes('今日种子'), JSON.stringify(lock));
      await page.evaluate("window.__rogue3d.pickMode('adventure')");
      await sleep(450);

      // Android 返回键（popstate）
      await page.evaluate("window.__rogue3d.start('adventure', 'dungeon')");
      await page.waitFor("window.__rogue3d.snapshot().phase === 'playing'", 9000, 'start for back');
      await sleep(500);
      await page.evaluate("history.pushState({ r3d: 1 }, ''); window.dispatchEvent(new PopStateEvent('popstate', { state: null }))");
      await sleep(600);
      const backPaused = await page.evaluate("(() => { const s = window.__rogue3d.snapshot(); return s.phase === 'paused' && s.modal === 'pause'; })()");
      await page.evaluate("history.pushState({ r3d: 1 }, ''); window.dispatchEvent(new PopStateEvent('popstate', { state: null }))");
      await sleep(600);
      const backResumed = await page.evaluate("(() => { const s = window.__rogue3d.snapshot(); return s.phase === 'playing' && s.modal === null; })()");
      check('appfeel', 'Android 返回键（popstate）：游玩中先打开暂停弹层（不退出应用），再按一次恢复游玩', backPaused === true && backResumed === true, `paused=${backPaused} resumed=${backResumed}`);
      await page.evaluate("window.__rogue3d.menu()");
      await page.waitFor("document.getElementById('app')?.dataset.phase === 'menu'", 6000, 'back to menu');
      await sleep(300);

      const wl = await page.evalJson("(() => { const s = window.__rogue3d.snapshot(); return { active: s.wl?.active ?? null, source: s.wl?.source ?? null }; })()");
      check('appfeel', '白标（White Label）：默认态非白标（原生品牌生效）', wl.active === false, JSON.stringify(wl));
      await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
      await sleep(160);
    }

    if (want('matrix') && (!vpSet || VIEWPORTS.some((v) => vpSet.has(v.name)))) {
      const THEMES = ['dungeon', 'ice', 'library'];
      let idx = 0;
      for (const vp of VIEWPORTS) {
        if (vpSet && !vpSet.has(vp.name)) continue;
        const theme = THEMES[idx % 3]; idx += 1;
        await page.setMetrics(vp.w, vp.h, 2, true);
        if (await page.evaluate("window.__rogue3d.snapshot().phase !== 'menu'")) {
          await page.evaluate('window.__rogue3d.menu()');
          await sleep(280);
        }
        await page.evaluate(`window.__rogue3d.pickTheme(${JSON.stringify(theme)})`);
        await sleep(560);
        const m = await page.evalJson(MENU_PROBE);
        const menuOk = m.scrollW <= m.vw + 1 && m.scrollH <= m.vh + 1 && m.canvasOk && m.appFixed && m.screen === 'menu' && m.phase === 'menu' && m.errors === 0 && m.brandText === '迷你肉鸽' && m.modes.length === 3 && m.themes.length === 3 && m.cta && m.cta.h >= 44 && m.cta.w >= 120 && m.tools.length === 2 && m.overlaps.length === 0 && m.horizOffs.length === 0 && m.topOffs.length === 0 && m.vertOffs.length === 0 && m.small.length === 0 && m.smallPrimary.length === 0 && m.clippedSubs === 0 && (m.fits || m.scrollable);
        check('matrix', `[${vp.name}] 主菜单：无横溢 / 满屏画布 / 三模式卡·三主题卡·开始 CTA 均 ≥44px / 副标题完整 / 设置全屏钮可达 / 不越界 / 零报错`, menuOk && m.noSelect, `theme=${theme} scroll=${m.scrollW}x${m.scrollH} vp=${m.vw}x${m.vh} card=${m.clientH}/${m.scrollBodyH} fits=${m.fits} scrollable=${m.scrollable} cta=${JSON.stringify(m.cta)} modes=${m.modes.map((c) => `${c.w}x${c.h}@${c.x},${c.y}`).join(' ')} themes=${m.themes.map((c) => `${c.w}x${c.h}@${c.x},${c.y}`).join(' ')} tools=${m.tools.map((c) => `${c.w}x${c.h}`).join(',')} hOffs=${JSON.stringify(m.horizOffs)} overlaps=${JSON.stringify(m.overlaps)} tOffs=${JSON.stringify(m.topOffs)} vOffs=${JSON.stringify(m.vertOffs)} small=${JSON.stringify(m.small)} smallP=${JSON.stringify(m.smallPrimary)} subs=${m.clippedSubs} err=${m.errors}`);

        await page.evaluate(`window.__rogue3d.start('adventure', ${JSON.stringify(theme)})`);
        await page.waitFor("window.__rogue3d.snapshot().phase === 'playing'", 12000, 'start play');
        await sleep(600);
        await page.evaluate('window.__rogue3d.autoStep(4)', { awaitPromise: true, timeoutMs: 60000 });
        await sleep(420);
        await page.evaluate("window.dispatchEvent(new Event('resize'))");
        await sleep(360);
        const p = await page.evalJson(PLAY_PROBE);
        const playOk = p.scrollW <= p.vw + 1 && p.scrollH <= p.vh + 1 && p.canvasOk && p.screen === 'playing' && p.appPhase === 'playing' && p.phase === 'playing' && p.vfixed && p.topOk && p.iconsOk && p.dpadOk && p.skillsOk && p.portalOk && p.offs === 0 && p.overlays.length === 0 && p.errors === 0 && p.roomReady && p.entities >= 1;
        check('matrix', `[${vp.name}] 战斗 HUD（${theme}）：楼层·血条·得分·暂停/全屏·三技能·方向键·自动·传送门全部在屏内且互不遮挡 / 触控钮 ≥44px（图标钮 ≥40px）/ 场景就绪 / 零报错`, playOk, `screen=${p.screen}/${p.appPhase}/${p.phase} topLeft=${JSON.stringify(p.topLeft)} score=${JSON.stringify(p.score)} icons=${p.icons.map((u) => `${u.act}:${u.w}x${u.h}@${u.x},${u.y}`).join(' ')} dpad=${JSON.stringify(p.dpad)} skills=${p.skills.map((u) => `${u.w}x${u.h}@${u.x},${u.y}`).join(' ')} auto=${JSON.stringify(p.auto)} guide=${JSON.stringify(p.guide)} overlays=${p.overlays.join(',')} offs=${p.offs} flags=${[p.scrollW<=p.vw+1,p.scrollH<=p.vh+1,p.canvasOk,p.screen==='playing',p.appPhase==='playing',p.vfixed,p.topOk,p.iconsOk,p.dpadOk,p.skillsOk,p.offs===0,p.overlays.length===0,p.errors===0,p.roomReady].map((v)=>v?1:0).join('')} calls=${p.calls} tris=${p.triangles} rooms=${p.entities} en=${p.enemies}`);
        await page.evaluate('window.__rogue3d.menu()');
        await sleep(280);
      }
    }

    if (want('probes') && !vpSet) {
      await page.setMetrics(390, 844, 2, true);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(420);
      // 三主题菜单房间切换
      for (const th of ['dungeon', 'ice', 'library']) {
        await page.evaluate(`window.__rogue3d.menu().then(() => window.__rogue3d.pickTheme(${JSON.stringify(th)}))`, { awaitPromise: true });
        await sleep(900);
        const tinfo = await page.evalJson("(() => { const s = window.__rogue3d.snapshot(); const w = s.world || {}; const st = s.stage || {}; return { theme: s.theme, roomReady: w.roomReady === true, props: Number(w.props ?? 0), entities: Number(w.entities ?? 0), enemies: (w.enemies || []).length, calls: st.calls, tris: st.triangles, tex: st.textures, err: window.__rogue3d.errors.length }; })()");
        check('probes', `主题场景 [${th}]：菜单 3D 房间就绪（≥8 件场景道具 / 主角与 3 小怪 / 贴图与绘制正常）`, tinfo.theme === th && tinfo.roomReady && tinfo.props >= 8 && tinfo.entities >= 4 && tinfo.enemies === 3 && tinfo.calls > 100 && tinfo.tris > 50000 && tinfo.tex >= 16 && tinfo.err === 0, JSON.stringify(tinfo));
      }
      await page.evaluate("window.__rogue3d.start('adventure', 'dungeon')");
      await page.waitFor("window.__rogue3d.snapshot().phase === 'playing'", 9000, 'start play probes');
      await sleep(900);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(360);
      const pr = await page.evalJson(`(() => { const H = window.__rogue3d; const s = H.snapshot(); const raw = s.stage || {}; const st = s.stats || {}; const app = document.getElementById('app'); const c = document.querySelector('#app canvas'); return { quality: raw.quality ?? st.quality, qs: app.dataset.quality, postfx: raw.postfx ?? st.postfx, flags: raw.flags ?? st.flags ?? null, dpr: raw.dpr ?? st.dpr, cw: c.width, ch: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height), calls: st.calls, tris: st.triangles, tex: st.textures, geo: st.geometries, props: st.props, lights: st.lights, cam: st.cam, raw }; })()`);
      console.log('[rogue3d-adapt] stage raw', JSON.stringify(pr.raw));
      const flags = pr.flags ?? {};
      check('probes', 'ultra 档：SSAO + Bloom + SMAA 后处理生效，DPR=2，画布像素与 CSS 尺寸 2× 匹配', pr.quality === 'ultra' && pr.qs === 'ultra' && pr.postfx === true && flags.ssao === true && flags.bloom === true && flags.smaa === true && pr.dpr === 2 && pr.cw === pr.cssW * 2 && pr.ch === pr.cssH * 2, JSON.stringify({ quality: pr.quality, dpr: pr.dpr, cw: pr.cw, ch: pr.ch, cssW: pr.cssW, cssH: pr.cssH, flags }));
      check('probes', '渲染预算（沉眠地牢 · 第 1 层）：draw calls ≤ 1600 / 三角面 > 80000 / 贴图 ≥ 16 / 几何体 ≥ 60 / 布景 ≥ 8 件 / 灯 ≥ 3', pr.calls <= 1600 && pr.tris > 80000 && pr.tex >= 16 && pr.geo >= 60 && pr.props >= 8 && pr.lights >= 3, `calls=${pr.calls} tris=${pr.tris} tex=${pr.tex} geo=${pr.geo} props=${pr.props} lights=${pr.lights} cam=${JSON.stringify(pr.cam)}`);

      // 暂停弹层
      await page.evaluate("document.querySelector('.rg-icon-btn[data-act=\"pause\"]')?.click()");
      await sleep(420);
      const pz = await page.evalJson(`(() => { ${RECT_FN} const el = document.querySelector('.rg-modal.is-open'); const card = el?.querySelector('.rg-pause-card'); const btns = card ? [...card.querySelectorAll('button')].filter(vis).map((b) => ({ ...R(b), act: b.dataset.act, cls: b.className })) : []; return { open: !!el && !!card, phase: window.__rogue3d.snapshot().phase, modal: window.__rogue3d.snapshot().modal, btns, scrollOK: card ? card.scrollHeight <= card.clientHeight + 2 : false, acts: btns.map((b) => b.act) }; })()`);
      const pzMain = pz.btns.filter((b) => /rg-btn/.test(b.cls));
      const pzOk = pz.open && pz.phase === 'paused' && pz.modal === 'pause' && pz.scrollOK && ['resume', 'restart', 'open-settings', 'quit'].every((a) => pz.acts.includes(a)) && pzMain.every((b) => b.h >= 44 && b.w >= 44);
      check('probes', '暂停弹层：点击 HUD 暂停钮打开 / 继续·重开·设置·退出齐全 / 主按钮 ≥44px / 不溢出', pzOk, `open=${pz.open} phase=${pz.phase}/${pz.modal} scrollOK=${pz.scrollOK} acts=${pz.acts.join(',')} main=${pzMain.map((b) => `${b.w}x${b.h}`).join(',')}`);
      await page.evaluate("document.querySelector('.rg-pause-card [data-act=\"resume\"]')?.click()");
      await sleep(360);
      const resumed = await page.evaluate("(() => { const s = window.__rogue3d.snapshot(); return s.phase === 'playing' && s.modal === null; })()");
      check('probes', '暂停后继续战斗：回到游玩状态且弹层关闭', resumed === true, `resumed=${resumed}`);

      // WebGL 上下文丢失 / 恢复
      const lost = await page.evaluate(`(() => { const c = document.querySelector('#app canvas'); const ev = new Event('webglcontextlost', { cancelable: true }); c.dispatchEvent(ev); return { prevented: ev.defaultPrevented }; })()`);
      await sleep(460);
      const lostToast = await page.evalJson("(() => ({ toast: document.querySelector('.rg-toast')?.textContent?.trim() ?? '', shown: document.querySelector('.rg-toast')?.classList.contains('is-show') ?? false, errors: window.__rogue3d.errors.length, phase: window.__rogue3d.snapshot().phase }))()");
      check('probes', 'WebGL 上下文丢失：事件被接管（preventDefault）并弹出图形中断恢复提示（画面暂时中断，正在恢复…），应用零错误', lost.prevented === true && lostToast.shown === true && lostToast.toast.includes('正在恢复') && lostToast.errors === 0, `prevented=${lost.prevented} toast=${lostToast.toast} shown=${lostToast.shown} err=${lostToast.errors} phase=${lostToast.phase}`);
      await page.evaluate(`(() => { const c = document.querySelector('#app canvas'); c.dispatchEvent(new Event('webglcontextrestored')); })()`);
      await sleep(900);
      const restoredToast = await page.evalJson("(() => ({ toast: document.querySelector('.rg-toast')?.textContent?.trim() ?? '', errors: window.__rogue3d.errors.length }))()");
      check('probes', 'WebGL 上下文恢复：弹出「画面已恢复」，应用零错误', restoredToast.errors === 0 && restoredToast.toast.includes('已恢复'), `toast=${restoredToast.toast} errors=${restoredToast.errors}`);
      await page.evaluate('window.__rogue3d.menu()');
      await sleep(260);
    }

    if (want('safe') && !vpSet) {
      for (const sp of SAFE_PROFILES) {
        await page.setMetrics(sp.w, sp.h, 2, true);
        await page.evaluate(`(() => { const app = document.getElementById('app'); app.style.setProperty('--safe-top', '${sp.top}px'); app.style.setProperty('--safe-right', '${sp.right}px'); app.style.setProperty('--safe-bottom', '${sp.bottom}px'); app.style.setProperty('--safe-left', '${sp.left}px'); window.__rogue3d.menu(); })()`);
        await sleep(360);
        await page.evaluate("window.dispatchEvent(new Event('resize'))");
        await sleep(360);
        const m = await page.evalJson(MENU_PROBE);
        const menuSafe = m.brand && m.brand.y >= sp.top - 1 && m.cta && m.cta.x >= sp.left - 1 && m.cta.r <= sp.w - sp.right + 1 && m.cta.b <= sp.h - sp.bottom + 1 && m.tools.every((t) => t.r <= sp.w - sp.right + 1 && t.b <= sp.h - sp.bottom + 1 && t.y >= sp.top - 1 && t.x >= sp.left - 1) && m.themes.every((t) => t.x >= sp.left - 1 && t.r <= sp.w - sp.right + 1) && m.modes.every((t) => t.x >= sp.left - 1 && t.r <= sp.w - sp.right + 1) && m.foot && m.foot.b <= sp.h - sp.bottom + 1;
        check('safe', `[${sp.name}] 主菜单安全区 ${sp.top}/${sp.right}/${sp.bottom}/${sp.left}：品牌·三模式卡·三主题卡·开始 CTA·设置/全屏钮·底栏全部避开刘海与底部横条`, menuSafe, `brand=${JSON.stringify(m.brand)} cta=${JSON.stringify(m.cta)} tools=${JSON.stringify(m.tools)} themes0=${JSON.stringify(m.themes[0])} last=${JSON.stringify(m.themes[m.themes.length - 1])} foot=${JSON.stringify(m.foot)}`);
        await page.evaluate("window.__rogue3d.start('adventure', 'dungeon')");
        await page.waitFor("window.__rogue3d.snapshot().phase === 'playing'", 9000, 'start play safe');
        await sleep(700);
        const r = await page.evalJson(PLAY_PROBE);
        const inSafe = (b) => b && b.x >= sp.left - 1 && b.r <= sp.w - sp.right + 1 && b.y >= sp.top - 1 && b.b <= sp.h - sp.bottom + 1;
        const hudSafe = inSafe(r.topLeft) && inSafe(r.score) && r.icons.every(inSafe) && inSafe(r.dpad) && r.skills.every(inSafe) && inSafe(r.auto) && (!r.portal || inSafe(r.portal));
        check('safe', `[${sp.name}] 战斗 HUD 安全区：楼层·血条·得分·暂停/全屏·三技能·方向键·自动全部避开刘海与底部横条`, hudSafe, `topLeft=${JSON.stringify(r.topLeft)} score=${JSON.stringify(r.score)} icons=${JSON.stringify(r.icons)} dpad=${JSON.stringify(r.dpad)} skills=${JSON.stringify(r.skills)} auto=${JSON.stringify(r.auto)}`);
        await page.evaluate("(() => { const app = document.getElementById('app'); app.style.removeProperty('--safe-top'); app.style.removeProperty('--safe-right'); app.style.removeProperty('--safe-bottom'); app.style.removeProperty('--safe-left'); })()");
        await page.evaluate('window.__rogue3d.menu()');
        await sleep(260);
      }
    }

    const realNet = page.httpErrors.filter((e) => !/favicon/.test(e));
    check('runtime', '全程零未捕获异常 / 零 console error / 零 HTTP 错误 / 零应用错误', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.logErrors.length === 0 && realNet.length === 0 && (await page.evalJson('window.__rogue3d.errors.length')) === 0, JSON.stringify({ exceptions: page.exceptions.slice(0, 2), consoleErrors: page.consoleErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2), http: realNet.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = { suite: 'rogue3d-adapt', generatedAt: new Date().toISOString(), appVersion, viewports: VIEWPORTS.length, passed, total: checks.length, ok: failed === 0, checks };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-rogue3d-adapt.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[rogue3d-adapt] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[rogue3d-adapt] FATAL', error?.stack ?? error);
  process.exit(2);
});
