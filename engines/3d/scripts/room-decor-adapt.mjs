#!/usr/bin/env node
// 0.24.0 旗舰 16 room-decor（房间装扮 / Cozy Room）屏幕适配与 App 观感实测（npm run adapt:room-decor）
// 覆盖：A) 23 视口矩阵（主菜单 + 装修游玩各 23 项）B) 安全区 3 档 C) 3D/渲染探针 D) App Feel
// 输出：docs/probes/<日期>-room-decor-adapt.json；任意 fail 退出码 1。
// 用法：node scripts/room-decor-adapt.mjs [--no-build] [--only=matrix,safe,probes,appfeel] [--vp=name1,name2]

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
const slug = 'room-decor';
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
  console.log(`[room-decor-adapt] ${ok ? '✓' : '✗'} [${group}] ${name}${detail ? ` — ${detail}` : ''}`);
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
  const bottom = R(document.querySelector('.rm-menu .rm-menu-bottom'));
  const brand = R(document.querySelector('.rm-menu .rm-brand'));
  const cards = [...document.querySelectorAll('.rm-menu .rm-modecard')].filter(vis).map((el) => ({ mode: el.dataset.mode, ...R(el) }));
  const cta = R(document.querySelector('.rm-menu [data-act="menu-start"]'));
  const tools = [...document.querySelectorAll('.rm-menu .rm-tool')].filter(vis).filter((el) => el.dataset.act !== 'install').map((el) => ({ act: el.dataset.act, ...R(el) }));
  const allBtns = [...document.querySelectorAll('.rm-menu button')].filter(vis).filter((el) => el.dataset.act !== 'install').map((el) => ({ act: el.dataset.act ?? el.dataset.mode ?? null, ...R(el) }));
  const small = allBtns.filter((b) => Math.min(b.w, b.h) < 44).map((b) => b.act);
  const offs = [...cards, cta, ...tools, brand].filter(Boolean).filter((b) => !inVp(b)).length;
  return { vw, vh, scrollW: de.scrollWidth, scrollH: de.scrollHeight, canvas: cr, canvasOk: !!cr && Math.abs(cr.w - vw) <= 1 && Math.abs(cr.h - vh) <= 1,
    appFixed: getComputedStyle(app).position === 'fixed', bottom, brand, cards, cta, tools, small, offs, brandText: document.querySelector('.rm-menu .rm-brand')?.textContent?.trim() ?? '', vfit: app.dataset.vfit ?? null, phase: app.dataset.phase ?? null,
    noSelect: [document.body, app].some((el) => getComputedStyle(el).userSelect === 'none' || getComputedStyle(el).webkitUserSelect === 'none'),
    errors: window.__roomDecor.errors.length };
})()`;
const PLAY_PROBE = `(() => { ${RECT_FN}
  const vw = innerWidth, vh = innerHeight, de = document.documentElement, app = document.getElementById('app');
  const H = window.__roomDecor; const s = H.getState(); const sc = s.scene || {};
  const c = document.querySelector('#app canvas'); const cr = R(c);
  const back = R(document.querySelector('.rm-play .rm-back'));
  const actions = [...document.querySelectorAll('.rm-play .rm-topactions .rm-iconbtn')].map((el) => ({ act: el.dataset.act, ...R(el) }));
  const scoreB = R(document.querySelector('.rm-play .rm-badge--score'));
  const budgetB = R(document.querySelector('.rm-play .rm-badge--budget'));
  const decor = R(document.querySelector('.rm-play .rm-decorbtn'));
  const tray = R(document.querySelector('.rm-play .rm-tray'));
  const cards = [...document.querySelectorAll('.rm-play .rm-tray .rm-card')].slice(0, 4).map((el) => R(el));
  const goals = R(document.querySelector('.rm-play .rm-goals'));
  const leaves = [back, scoreB, budgetB, decor, ...actions].filter(Boolean);
  const topButtons = [back, ...actions].filter(Boolean);
  const overlays = [];
  if (hit(decor, tray)) overlays.push('decor-tray');
  for (const card of cards) if (decor && hit(decor, card)) overlays.push('decor-card');
  let topHits = 0;
  for (let i = 0; i < topButtons.length; i += 1) for (let j = i + 1; j < topButtons.length; j += 1) if (hit(topButtons[i], topButtons[j])) topHits += 1;
  const offs = leaves.filter((l) => !inVp(l)).length;
  return { vw, vh, scrollW: de.scrollWidth, scrollH: de.scrollHeight, canvas: cr, canvasOk: !!cr && Math.abs(cr.w - vw) <= 1 && Math.abs(cr.h - vh) <= 1,
    appPhase: app.dataset.phase ?? null, mode: app.dataset.mode ?? null, vfit: app.dataset.vfit ?? null, vframe: app.dataset.vframe ?? null,
    layout: s.layout ? { fits: s.layout.fits, clipped: s.layout.clipped ?? [] } : null,
    back, actions, scoreB, budgetB, decor, tray, cards, goals, overlays, topHits, offs, leafCount: leaves.length,
    topOk: inVp(back) && back && back.w >= 44 && back.h >= 44 && actions.length === 3 && actions.every((a) => inVp(a) && a.w >= 44 && a.h >= 44),
    trayOk: !!tray && tray.b >= vh - 1 && tray.y < vh && cards.length > 0 && cards.every((cd) => cd.y >= 0 && cd.b <= vh + 1 && cd.w >= 80 && cd.h >= 44),
    decorOk: !!decor && inVp(decor) && decor.w >= 72 && decor.h >= 44,
    scoreOk: !scoreB || inVp(scoreB), budgetOk: !budgetB || inVp(budgetB),
    goalsOk: !goals || inVp(goals),
    calls: sc.calls, triangles: sc.triangles, textures: sc.textures, dpr: sc.dpr, quality: sc.quality, errors: H.errors.length };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[room-decor-adapt] vite build apps/room-decor …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/room-decor/dist');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-room-adapt-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    await page.waitFor("window.__roomDecor && window.__roomDecor.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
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
      check('appfeel', 'Web App Manifest：self-check ok / standalone / 自有图标与启动配置', dom.manifestOk === '1' && manifest.display === 'standalone' && manifest.icons >= 4 && !!dom.linkManifest, JSON.stringify(manifest));
      check('appfeel', '原生 App 观感地基：position:fixed 根容器 / 不可滚动溢出 / 不可选中 / iOS standalone / 单 canvas', dom.fixed && dom.bodyOverflow === 'hidden' && dom.touchAction === 'none' && dom.appleCapable === 'yes' && dom.canvasCount === 1, JSON.stringify({ fixed: dom.fixed, touchAction: dom.touchAction, apple: dom.appleCapable, overflow: dom.bodyOverflow }));
      check('appfeel', '零外链脚本/样式（全量本地资源，离线可安装）', dom.external.length === 0, JSON.stringify(dom.external));

      await page.evaluate("document.querySelector('.rm-menu [data-act=\"settings\"]')?.click()");
      await sleep(360);
      const sheet = await page.evalJson(`(() => { ${RECT_FN} const el = document.querySelector('.rm-modal--settings'); return { open: !!el && el.getBoundingClientRect().height > 0, btns: el ? [...el.querySelectorAll('button')].filter(vis).map((b) => ({ ...R(b), act: b.dataset.act, v: b.dataset.v ?? null })) : [], acts: el ? [...new Set([...el.querySelectorAll('[data-act]')].map((b) => b.dataset.act))] : [] }; })()`);
      const sheetSmall = sheet.btns.filter((b) => Math.min(b.w, b.h) < 44);
      check('appfeel', '弹层触控目标：设置弹层所有可点按钮 ≥44px，选项齐全（语言 / 画质 / 样板间起步 / 触感反馈 / 照片移轴 / 重置 / 关闭）', sheet.open && sheet.btns.length >= 10 && sheetSmall.length === 0 && ['set-lang', 'set-quality', 'toggle-starter', 'toggle-haptics', 'toggle-tilt', 'ask-reset-options'].every((a) => sheet.acts.includes(a)), `btns=${sheet.btns.length} small=${JSON.stringify(sheetSmall.slice(0, 3))} acts=${sheet.acts.join(',')}`);
      await page.evaluate("document.querySelector('.rm-modal--settings [data-act=\"close-modal\"]')?.click()");
      await sleep(280);

      await page.evaluate("document.querySelector('.rm-menu [data-act=\"howto\"]')?.click()");
      await sleep(360);
      const howto = await page.evalJson(`(() => { ${RECT_FN} const el = document.querySelector('.rm-modal--howto'); const items = [...(el?.querySelectorAll('.rm-howto li') ?? [])]; const close = R(el?.querySelector('[data-act="close-modal"]')); return { open: !!el && el.getBoundingClientRect().height > 0, items: items.length, close, leak: /\\b(menu|tray|hud|result|settings|howto|toast|common|brand|sheet|tasks|daily)\\.[a-zA-Z]+/.test(el?.innerText ?? '') }; })()`);
      check('appfeel', '玩法说明弹层：6 条玩法齐全（选家具 / 落位 / 旋转配色 / 昼夜 / 装修面板 / 主题评分）、关闭按钮 ≥44px、无 i18n 键泄漏', howto.open && howto.items === 6 && howto.close && howto.close.w >= 44 && howto.close.h >= 44 && !howto.leak, `items=${howto.items} close=${JSON.stringify(howto.close)} leak=${howto.leak}`);
      await page.evaluate("document.querySelector('.rm-modal--howto [data-act=\"close-modal\"]')?.click()");
      await sleep(260);

      // Android 返回键（popstate）在游玩中回到主菜单而非退出应用
      await page.evaluate("document.querySelector('.rm-menu [data-act=\"menu-start\"]')?.click()");
      await page.waitFor("document.getElementById('app')?.dataset.phase === 'playing'", 8000, 'start free for back');
      await sleep(420);
      await page.evaluate("history.pushState({ r3d: 1 }, ''); window.dispatchEvent(new PopStateEvent('popstate', { state: null }))");
      await sleep(480);
      const backMenu = await page.evaluate("window.__roomDecor.getState().appPhase === 'menu'");
      check('appfeel', 'Android 返回键（popstate）在游玩中返回主菜单而非退出应用', backMenu === true, `menu=${backMenu}`);

      const wl = await page.evalJson("(() => { const s = window.__roomDecor.getState(); return { active: s.whitelabel?.active ?? null }; })()");
      check('appfeel', '白标（White Label）：默认态非白标（原生品牌生效）', wl.active === false, JSON.stringify(wl));
      await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
      await sleep(160);
    }

    if (want('matrix') && (!vpSet || VIEWPORTS.some((v) => vpSet.has(v.name)))) {
      for (const vp of VIEWPORTS) {
        if (vpSet && !vpSet.has(vp.name)) continue;
        await page.setMetrics(vp.w, vp.h, 2, true);
        if (await page.evaluate("window.__roomDecor.getState().appPhase !== 'menu'")) {
          await page.evaluate('window.__roomDecor.enterMenu()');
          await sleep(220);
        }
        await page.evaluate("window.dispatchEvent(new Event('resize'))");
        await sleep(520);
        const m = await page.evalJson(MENU_PROBE);
        const menuOk = m.scrollW <= m.vw + 1 && m.scrollH <= m.vh + 1 && m.canvasOk && m.appFixed && m.vfit === 'ok' && m.phase === 'menu' && m.errors === 0 && m.brandText === '房间装扮' && m.cards.length === 3 && m.cards.every((t) => t.h >= 44 && inVpCheck(t, m.vw, m.vh)) && m.cta && m.cta.h >= 44 && inVpCheck(m.cta, m.vw, m.vh) && m.tools.length === 3 && m.tools.every((t) => t.w >= 44 && t.h >= 44 && inVpCheck(t, m.vw, m.vh)) && m.offs === 0 && m.small.length === 0 && m.bottom && inVpCheck(m.bottom, m.vw, m.vh);
        check('matrix', `[${vp.name}] 主菜单：不溢出 / 满屏画布 / 三模式卡·开始 CTA·三工具钮均可见且 ≥44px 全部在屏内 / 零报错`, menuOk && m.noSelect, `scroll=${m.scrollW}x${m.scrollH} vp=${m.vw}x${m.vh} brand=${JSON.stringify(m.brand)} bottom=${JSON.stringify(m.bottom)} cta=${JSON.stringify(m.cta)} cards=${m.cards.map((c) => `${c.w}x${c.h}@${c.x},${c.y}`).join(' ')} tools=${m.tools.map((c) => `${c.w}x${c.h}`).join(',')} offs=${m.offs} small=${JSON.stringify(m.small)} vfit=${m.vfit} err=${m.errors}`);

        await page.evaluate("window.__roomDecor.startTask('cozy-night'); window.__roomDecor.autoFurnish()");
        await page.waitFor("document.getElementById('app')?.dataset.phase === 'playing'", 8000, 'start task');
        await sleep(1000);
        await page.evaluate("window.dispatchEvent(new Event('resize'))");
        await sleep(420);
        const p = await page.evalJson(PLAY_PROBE);
        const playOk = p.scrollW <= p.vw + 1 && p.scrollH <= p.vh + 1 && p.canvasOk && p.appPhase === 'playing' && p.mode === 'task' && p.vfit === 'ok' && p.layout?.fits === true && (p.layout?.clipped?.length ?? 0) === 0 && p.topOk && p.trayOk && p.decorOk && p.scoreOk && p.budgetOk && p.goalsOk && p.overlays.length === 0 && p.topHits === 0 && p.offs === 0 && p.errors === 0;
        check('matrix', `[${vp.name}] 装修游玩：顶栏（返回·撤销·重做·昼夜 ≥44px）+ 得分 / 预算徽章 + 目标栏 + 装修按钮 + 底托盘家具卡全部在屏内且不重叠 / 房间 8 角点取景 fits / 零报错`, playOk, `vfit=${p.vfit} vframe=${p.vframe} layout=${JSON.stringify(p.layout)} back=${JSON.stringify(p.back)} actions=${p.actions.map((a) => `${a.w}x${a.h}@${a.x},${a.y}`).join(' ')} score=${JSON.stringify(p.scoreB)} budget=${JSON.stringify(p.budgetB)} decor=${JSON.stringify(p.decor)} tray=${JSON.stringify(p.tray)} cards=${p.cards.map((c) => `${c.w}x${c.h}@${c.x},${c.y}`).join(' ')} goals=${JSON.stringify(p.goals)} overlaps=${p.overlays.join(',')} topHits=${p.topHits} offs=${p.offs} scroll=${p.scrollW}x${p.scrollH} cOk=${p.canvasOk} ph=${p.appPhase}/${p.mode} flags=${[p.scrollW<=p.vw+1,p.scrollH<=p.vh+1,p.canvasOk,p.appPhase==='playing',p.mode==='task',p.vfit==='ok',p.layout?.fits===true,p.topOk,p.trayOk,p.decorOk,p.scoreOk,p.budgetOk,p.goalsOk,p.overlays.length===0,p.topHits===0,p.offs===0,p.errors===0].map((v)=>v?1:0).join('')} calls=${p.calls} tris=${p.triangles} err=${p.errors}`);
        await page.evaluate('window.__roomDecor.enterMenu()');
        await sleep(260);
      }
    }

    if (want('probes') && !vpSet) {
      await page.setMetrics(390, 844, 2, true);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(420);
      await page.evaluate("window.__roomDecor.startTask('cozy-night'); window.__roomDecor.autoFurnish()");
      await page.waitFor("document.getElementById('app')?.dataset.phase === 'playing'", 8000, 'start task probes');
      await sleep(1000);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(380);
      const pr = await page.evalJson(`(() => { const H = window.__roomDecor; const raw = H.stageStats ? H.stageStats() : {}; const s = H.getState(); const sc = s.scene || {}; const app = document.getElementById('app'); const c = document.querySelector('#app canvas'); return { quality: raw.quality, qs: app.dataset.quality, postfx: raw.postfx, flags: raw.postfxState?.flags ?? null, dpr: raw.dpr, cw: c.width, ch: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height), calls: raw.calls, tris: raw.triangles, tex: raw.textures, geo: raw.geometries, env: raw.env ?? null, items: s.itemCount, lights: s.scene?.lights ?? null, visible: s.scene?.items ?? 0, vfit: app.dataset.vfit, vframe: app.dataset.vframe, layout: s.layout ? { ok: s.layout.fits, clipped: s.layout.clipped ?? [] } : null, time: s.time, dayMix: sc.dayMix }; })()`);
      check('probes', 'ultra 档：SSAO + Bloom + SMAA + DoF 后处理生效，DPR=2，画布像素与 CSS 尺寸 2× 匹配，Blender 影棚 HDRI 2.0 环境光生效', pr.quality === 'ultra' && pr.qs === 'ultra' && pr.postfx === true && pr.flags?.ssao === true && pr.flags?.bloom === true && pr.flags?.smaa === true && pr.flags?.dof === true && pr.dpr === 2 && pr.cw === pr.cssW * 2 && pr.ch === pr.cssH * 2 && pr.env === 'studio-2', JSON.stringify({ quality: pr.quality, dpr: pr.dpr, cw: pr.cw, ch: pr.ch, flags: pr.flags, env: pr.env }));
      check('probes', '渲染预算：11 件家具场景 draw calls ≤ 450 / 三角面 > 30000 / 引擎贴图 ≥ 24 / 几何体 ≥ 90', pr.calls <= 450 && pr.tris > 30000 && pr.tex >= 24 && pr.geo >= 90 && pr.items === 11 && pr.visible === 11, `calls=${pr.calls} tris=${pr.tris} tex=${pr.tex} geo=${pr.geo} items=${pr.items} lights=${pr.lights}`);
      check('probes', '取景体检 ok：vfit=ok / layout.ok / clipped 为空（房间 8 角点全部落在取景安全框内）', pr.vfit === 'ok' && pr.layout?.ok === true && (pr.layout?.clipped?.length ?? 0) === 0, `vframe=${pr.vframe} layout=${JSON.stringify(pr.layout)}`);
      const lost = await page.evaluate(`(() => { const c = document.querySelector('#app canvas'); const ev = new Event('webglcontextlost', { cancelable: true }); c.dispatchEvent(ev); return { prevented: ev.defaultPrevented }; })()`);
      await sleep(420);
      const lostToast = await page.evalJson("(() => ({ toast: document.querySelector('.rm-toasts')?.innerText?.trim() ?? '', errors: window.__roomDecor.errors.length, active: document.getElementById('app').dataset.phase }))()");
      check('probes', 'WebGL 上下文丢失：事件被接管（preventDefault）并弹出「画面上下文已丢失，正在恢复…」提示，应用零错误', lost.prevented === true && lostToast.toast.includes('上下文已丢失') && lostToast.errors === 0 && lostToast.active === 'playing', `prevented=${lost.prevented} toast=${lostToast.toast} err=${lostToast.errors}`);
      await page.evaluate(`(() => { const c = document.querySelector('#app canvas'); c.dispatchEvent(new Event('webglcontextrestored')); })()`);
      await sleep(700);
      const restoredToast = await page.evalJson("(() => ({ toast: document.querySelector('.rm-toasts')?.innerText?.trim() ?? '', errors: window.__roomDecor.errors.length }))()");
      check('probes', 'WebGL 上下文恢复：重放 3D 场景并弹出「画面已恢复」，应用零错误', restoredToast.errors === 0 && restoredToast.toast.includes('画面已恢复'), `toast=${restoredToast.toast} errors=${restoredToast.errors}`);
      await page.evaluate('window.__roomDecor.enterMenu()');
      await sleep(240);
    }

    if (want('safe') && !vpSet) {
      for (const sp of SAFE_PROFILES) {
        await page.setMetrics(sp.w, sp.h, 2, true);
        await page.evaluate(`(() => { const app = document.getElementById('app'); app.style.setProperty('--safe-top', '${sp.top}px'); app.style.setProperty('--safe-right', '${sp.right}px'); app.style.setProperty('--safe-bottom', '${sp.bottom}px'); app.style.setProperty('--safe-left', '${sp.left}px'); window.__roomDecor.enterMenu(); })()`);
        await sleep(260);
        await page.evaluate("window.__roomDecor.startTask('cozy-night'); window.__roomDecor.autoFurnish()");
        await page.waitFor("document.getElementById('app')?.dataset.phase === 'playing'", 8000, 'start task safe');
        await sleep(1000);
        await page.evaluate("window.dispatchEvent(new Event('resize'))");
        await sleep(420);
        const s = await page.evalJson(`(() => { ${RECT_FN} const app = document.getElementById('app'); const back = R(document.querySelector('.rm-play .rm-back')); const actions = [...document.querySelectorAll('.rm-play .rm-topactions .rm-iconbtn')].map(R); const decor = R(document.querySelector('.rm-play .rm-decorbtn')); const cards = [...document.querySelectorAll('.rm-play .rm-tray .rm-card')].map(R); return { vframe: app.dataset.vframe, vfit: app.dataset.vfit, back, actions, decor, cards, tray: R(document.querySelector('.rm-play .rm-tray')), goals: R(document.querySelector('.rm-play .rm-goals')), leaked: getComputedStyle(app).getPropertyValue('--safe-top').trim() }; })()`);
        const vf = (s.vframe ?? '').split(',').map(Number);
        const inSafeV = vf.length === 4 && vf[0] >= sp.left + 4 && vf[2] <= sp.w - sp.right - 4 && vf[1] >= sp.top + 4 && vf[3] <= sp.h - sp.bottom - 4;
        const visCards = s.cards.filter((cd) => cd.r > 0 && cd.x < sp.w && cd.b > 0 && cd.y < sp.h);
        const hudSafe = s.back && s.back.x >= sp.left - 1 && s.back.y >= sp.top - 1 && s.actions.length === 3 && s.actions.every((a) => a.r <= sp.w - sp.right + 1 && a.y >= sp.top - 1) && s.decor && s.decor.r <= sp.w - sp.right + 1 && s.decor.b <= sp.h - sp.bottom + 1 && visCards.length >= 2 && visCards.every((cd) => cd.b <= sp.h - sp.bottom + 1 && cd.y >= 0) && s.cards[0].x >= sp.left - 1 && s.cards[0].r <= sp.w - sp.right + 1 && (!s.goals || s.goals.y >= sp.top - 1);
        check('safe', `[${sp.name}] 安全区 ${sp.top}/${sp.right}/${sp.bottom}/${sp.left}：3D 房间取景框内缩在安全区内且 vfit=ok / 返回·撤销重做昼夜·装修钮·家具卡全部避开刘海与底部横条`, inSafeV && s.vfit === 'ok' && hudSafe, `inV=${inSafeV} hud=${!!hudSafe} vframe=${s.vframe} vfit=${s.vfit} back=${JSON.stringify(s.back)} actions=${JSON.stringify(s.actions)} decor=${JSON.stringify(s.decor)} card0=${JSON.stringify(s.cards[0])} lastCard=${JSON.stringify(s.cards[s.cards.length - 1])} tray=${JSON.stringify(s.tray)} goals=${JSON.stringify(s.goals)}`);
        await page.evaluate("(() => { const app = document.getElementById('app'); app.style.removeProperty('--safe-top'); app.style.removeProperty('--safe-right'); app.style.removeProperty('--safe-bottom'); app.style.removeProperty('--safe-left'); window.__roomDecor.enterMenu(); })()");
        await sleep(220);
      }
    }

    const realNet = page.httpErrors.filter((e) => !/favicon/.test(e));
    check('runtime', '全程零未捕获异常 / 零 console error / 零 HTTP 错误 / 零应用错误', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.logErrors.length === 0 && realNet.length === 0 && (await page.evalJson('window.__roomDecor.errors.length')) === 0, JSON.stringify({ exceptions: page.exceptions.slice(0, 2), consoleErrors: page.consoleErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2), http: realNet.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = { suite: 'room-decor-adapt', generatedAt: new Date().toISOString(), appVersion, viewports: VIEWPORTS.length, passed, total: checks.length, ok: failed === 0, checks };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-room-decor-adapt.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[room-decor-adapt] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

function inVpCheck(a, vw, vh) { return a && a.x >= -1 && a.y >= -1 && a.r <= vw + 1 && a.b <= vh + 1; }

main().catch((error) => {
  console.error('[room-decor-adapt] FATAL', error?.stack ?? error);
  process.exit(2);
});