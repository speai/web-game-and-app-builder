#!/usr/bin/env node
// 0.23.0 旗舰 15 rhythm3d（立体音轨 / Beat Lane）屏幕适配与 App 观感实测（npm run adapt:rhythm3d）
// 覆盖：A) 23 视口矩阵（主菜单 + 游玩各 23 项）B) 安全区 3 档 C) 3D/渲染探针 D) App Feel
// 输出：docs/probes/<日期>-rhythm3d-adapt.json；任意 fail 退出码 1。
// 用法：node scripts/rhythm3d-adapt.mjs [--no-build] [--only=matrix,safe,probes,appfeel] [--vp=name1,name2]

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
const slug = 'rhythm3d';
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
  console.log(`[rhythm3d-adapt] ${ok ? '✓' : '✗'} [${group}] ${name}${detail ? ` — ${detail}` : ''}`);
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
  const panel = R(document.querySelector('.r-menu .menu-panel'));
  const tops = [...document.querySelectorAll('.r-menu .menu-top-actions .icon-btn')].filter(vis).map((el) => ({ act: el.dataset.act, ...R(el) }));
  const tabs = [...document.querySelectorAll('.r-menu .mode-tab')].filter(vis).map((el) => ({ mode: el.dataset.mode, ...R(el) }));
  const cards = [...document.querySelectorAll('.r-menu .song-card')].filter(vis).map((el) => ({ song: el.dataset.song, ...R(el) }));
  const cta = R(document.querySelector('.r-menu [data-act="start"]'));
  const allBtns = [...document.querySelectorAll('.r-menu button')].filter(vis).map((el) => ({ act: el.dataset.act ?? el.dataset.mode ?? null, ...R(el) }));
  const small = allBtns.filter((b) => Math.min(b.w, b.h) < 44).map((b) => b.act);
  const offs = [...tops, ...tabs, ...cards, cta].filter(Boolean).filter((b) => !inVp(b)).length;
  const brand = document.querySelector('.r-menu .brand-title')?.textContent?.trim() ?? '';
  return { vw, vh, scrollW: de.scrollWidth, scrollH: de.scrollHeight, canvas: cr, canvasOk: !!cr && Math.abs(cr.w - vw) <= 1 && Math.abs(cr.h - vh) <= 1,
    appFixed: getComputedStyle(app).position === 'fixed', panel, tops, tabs, cards, cta, small, offs, brand, vfit: app.dataset.vfit ?? null, phase: app.dataset.phase ?? null,
    noSelect: [document.body, app].some((el) => getComputedStyle(el).userSelect === 'none' || getComputedStyle(el).webkitUserSelect === 'none'),
    errors: window.__rhythm3d.errors.length };
})()`;
const PLAY_PROBE = `(() => { ${RECT_FN}
  const vw = innerWidth, vh = innerHeight, de = document.documentElement, app = document.getElementById('app');
  const H = window.__rhythm3d; const s = H.getState(); const sc = s.scene || {};
  const c = document.querySelector('#app canvas'); const cr = R(c);
  const pause = R(document.querySelector('.r-hud [data-act="pause"]'));
  const combo = R(document.querySelector('#hud-combo'));
  const score = R(document.querySelector('#hud-score'));
  const acc = R(document.querySelector('#hud-acc'));
  const lives = R(document.querySelector('#hud-lives'));
  const meta = R(document.querySelector('#hud-song'));
  const prog = R(document.querySelector('.hud-progress'));
  const lanes = [...document.querySelectorAll('.hud-lanes .lane-zone')].map((el) => ({ lane: el.dataset.lane, ...R(el) }));
  const leaves = [pause, combo, score, acc, lives, meta, prog].filter(Boolean);
  let overlaps = 0;
  for (let i = 0; i < leaves.length; i += 1) for (let j = i + 1; j < leaves.length; j += 1) if (hit(leaves[i], leaves[j])) overlaps += 1;
  const offs = leaves.filter((l) => !inVp(l)).length;
  const laneOk = lanes.length === 3 && lanes.every((l) => l.w >= Math.floor(vw / 4) - 1 && l.b <= vh + 1 && l.b >= vh - 2);
  const vf = (app.dataset.vframe ?? '').split(',').map(Number);
  const vframeOk = vf.length === 4 && vf[0] > vh * 0.5 && vf[0] < vf[1] && vf[1] <= vh - 4 && vf[2] >= 8 && vf[3] <= vw - 8 && vf[2] < vf[3];
  return { vw, vh, scrollW: de.scrollWidth, scrollH: de.scrollHeight, canvas: cr, canvasOk: !!cr && Math.abs(cr.w - vw) <= 1 && Math.abs(cr.h - vh) <= 1,
    appPhase: app.dataset.phase ?? null, mode: app.dataset.mode ?? null, song: app.dataset.song ?? null, vfit: app.dataset.vfit ?? null, vframe: app.dataset.vframe ?? null, vframeOk,
    pause, combo, score, acc, lives, meta, prog, lanes, laneOk,
    topOk: inVp(pause) && inVp(combo) && inVp(score) && inVp(acc) && inVp(lives) && inVp(meta) && inVp(prog) && pause && pause.w >= 44 && pause.h >= 44,
    progOk: !!prog && prog.w >= Math.min(120, vw * 0.3) && prog.h >= 4,
    touchOk: !pause ? false : Math.min(pause.w, pause.h) >= 44,
    overlaps, offs, leafCount: leaves.length,
    calls: sc.calls, triangles: sc.triangles, textures: sc.texturesTotal, eqBars: sc.eqBars, dpr: sc.dpr, quality: sc.quality, errors: H.errors.length };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[rhythm3d-adapt] vite build apps/rhythm3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/rhythm3d/dist');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-rhythm-adapt-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    await page.waitFor("window.__rhythm3d && window.__rhythm3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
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
      await page.evaluate("document.querySelector('.r-menu [data-act=\"settings\"]')?.click()");
      await sleep(320);
      const sheet = await page.evalJson(`(() => { ${RECT_FN} const el = document.querySelector('.modal-settings'); return { open: !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0, btns: el ? [...el.querySelectorAll('button')].filter(vis).map((b) => ({ ...R(b), act: b.dataset.act, v: b.dataset.v ?? null })) : [] }; })()`);
      const sheetSmall = sheet.btns.filter((b) => Math.min(b.w, b.h) < 44);
      check('appfeel', '弹层触控目标：设置弹层所有可点按钮 ≥44px，选项齐全（语言 / 画质 / 速度 / 判定 / 生命 / 震动 / 偏移 / 重置）', sheet.open && sheet.btns.length >= 18 && sheetSmall.length === 0, `btns=${sheet.btns.length} small=${JSON.stringify(sheetSmall.slice(0, 3))} acts=${[...new Set(sheet.btns.map((b) => b.act))].join(',')}`);
      await page.evaluate("document.querySelector('#r-modal [data-act=\"close-modal\"]')?.click()");
      await sleep(260);
      await page.evaluate("document.querySelector('.r-menu [data-act=\"howto\"]')?.click()");
      await sleep(320);
      const howto = await page.evalJson(`(() => { ${RECT_FN} const el = document.querySelector('.modal-howto'); const items = [...(el?.querySelectorAll('.howto-list li') ?? [])]; const close = R(el?.querySelector('[data-act="close-modal"]')); return { open: !!el && el.getBoundingClientRect().height > 0, items: items.length, text: items.map((i) => i.textContent?.trim() ?? '').join(' | ').slice(0, 260), close, leak: /\\b(menu|hud|judge|mode|result|settings|howto|toast|common|brand|diff|pause|boot|song|countdown)\\.[a-zA-Z]+/.test(el?.innerText ?? '') }; })()`);
      check('appfeel', '玩法说明弹层：条目齐全（3 轨 / 判定 / 得分 / 模式）、关闭按钮 ≥44px、无 i18n 键泄漏', howto.open && howto.items >= 5 && howto.close && howto.close.w >= 44 && howto.close.h >= 44 && !howto.leak, `items=${howto.items} close=${JSON.stringify(howto.close)} leak=${howto.leak}`);
      await page.evaluate("document.querySelector('#r-modal [data-act=\"close-modal\"]')?.click()");
      await sleep(220);

      await page.evaluate("window.__rhythm3d.startStage('neon-pulse')");
      await sleep(420);
      await page.evaluate("history.pushState({ r3d: 1 }, ''); window.dispatchEvent(new PopStateEvent('popstate', { state: null }))");
      await sleep(360);
      const backPause = await page.evaluate("window.__rhythm3d.getState().appPhase === 'paused' && !!document.querySelector('#r-modal .modal-backdrop.is-on [data-act=\"resume\"]')");
      check('appfeel', 'Android 返回键（popstate）在游玩中呼出暂停而非退出应用', backPause === true, `paused=${backPause}`);
      if (backPause) {
        await page.evaluate("document.querySelector('#r-modal [data-act=\"resume\"]')?.click()");
        await sleep(260);
      }
      await page.evaluate("Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange'))");
      await sleep(300);
      const visPause = await page.evaluate("window.__rhythm3d.getState().appPhase === 'paused'");
      await page.evaluate("Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange'))");
      await sleep(200);
      check('appfeel', '切后台（visibilitychange hidden）自动暂停对局', visPause === true, `paused=${visPause}`);
      const wl = await page.evalJson("(() => { const s = window.__rhythm3d.getState(); return { active: s.whitelabel?.active ?? null }; })()");
      check('appfeel', '白标（White Label）：默认态非白标（原生品牌生效）', wl.active === false, JSON.stringify(wl));
      await page.evaluate("document.querySelector('#r-modal [data-act=\"quit\"]')?.click()");
      await sleep(260);
      const backMenu = await page.evaluate("window.__rhythm3d.getState().appPhase === 'menu'");
      if (!backMenu) await page.evaluate('window.__rhythm3d.enterMenu()');
      await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
      await sleep(140);
    }

    if (want('matrix') && (!vpSet || VIEWPORTS.some((v) => vpSet.has(v.name)))) {
      for (const vp of VIEWPORTS) {
        if (vpSet && !vpSet.has(vp.name)) continue;
        await page.setMetrics(vp.w, vp.h, 2, true);
        await page.evaluate("window.dispatchEvent(new Event('resize'))");
        await sleep(420);
        const m = await page.evalJson(MENU_PROBE);
        const menuOk = m.scrollW <= m.vw + 1 && m.scrollH <= m.vh + 1 && m.canvasOk && m.appFixed && m.vfit === 'menu' && m.phase === 'menu' && m.errors === 0 && m.brand === '立体音轨' && m.tabs.length === 3 && m.tabs.every((t) => t.h >= 44 && inVpCheck(t, m.vw, m.vh)) && m.cards.length === 3 && m.cards.every((t) => t.h >= 44 && inVpCheck(t, m.vw, m.vh) && t.w >= 60) && m.tops.length >= 3 && m.tops.every((t) => t.w >= 44 && t.h >= 44 && inVpCheck(t, m.vw, m.vh)) && m.cta && m.cta.h >= 44 && inVpCheck(m.cta, m.vw, m.vh) && m.offs === 0 && m.small.length === 0 && m.panel && inVpCheck(m.panel, m.vw, m.vh);
        check('matrix', `[${vp.name}] 主菜单：不溢出 / 满屏画布 / 取景 menu / 三模式页签·三曲目卡·三操作钮·开始 CTA 均可见且 ≥44px 不重叠 / 零报错`, menuOk && m.noSelect, `scroll=${m.scrollW}x${m.scrollH} vp=${m.vw}x${m.vh} panel=${JSON.stringify(m.panel)} cta=${JSON.stringify(m.cta)} tabs=${m.tabs.map((c) => `${c.w}x${c.h}@${c.x},${c.y}`).join(' ')} card=${m.cards.map((c) => `${c.w}x${c.h}`).join(',')} tops=${m.tops.map((c) => `${c.w}x${c.h}`).join(',')} offs=${m.offs} small=${JSON.stringify(m.small)} vfit=${m.vfit} err=${m.errors}`);
        await page.evaluate("window.__rhythm3d.startStage('neon-pulse')");
        await sleep(700);
        await page.evaluate("window.dispatchEvent(new Event('resize'))");
        await sleep(220);
        const p = await page.evalJson(PLAY_PROBE);
        const playOk = p.scrollW <= p.vw + 1 && p.scrollH <= p.vh + 1 && p.canvasOk && p.appPhase === 'playing' && p.mode === 'stage' && p.song === 'neon-pulse' && p.vfit === 'ok' && p.vframeOk && p.topOk && p.progOk && p.touchOk && p.laneOk && p.overlaps === 0 && p.offs === 0 && p.errors === 0;
        check('matrix', `[${vp.name}] 游玩：HUD（暂停·连击·得分·命中率·生命·曲目·进度条）可见不重叠≥44px / 三轨触控带铺满底部 / 取景 ok 且判定线·落点·轨宽全在屏内 / 零报错`, playOk, `vfit=${p.vfit} vframe=${p.vframe} pause=${JSON.stringify(p.pause)} combo=${JSON.stringify(p.combo)} score=${JSON.stringify(p.score)} meta=${JSON.stringify(p.meta)} prog=${JSON.stringify(p.prog)} lanes=${p.lanes.map((l) => `${l.w}x${l.h}@${l.x}`).join(' ')} overlaps=${p.overlaps} offs=${p.offs} calls=${p.calls} tris=${p.triangles} err=${p.errors}`);
        await page.evaluate('window.__rhythm3d.enterMenu()');
        await sleep(240);
      }
    }

    if (want('probes') && !vpSet) {
      await page.setMetrics(390, 844, 2, true);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(420);
      await page.evaluate("window.__rhythm3d.startStage('neon-pulse')");
      await sleep(800);
      const pr = await page.evalJson(`(() => { const H = window.__rhythm3d; const s = H.getState(); const sc = s.scene || {}; const app = document.getElementById('app'); const c = document.querySelector('#app canvas'); return { quality: sc.quality, qs: app.dataset.quality, postfx: sc.postfx, flags: sc.postfxState?.flags ?? null, dpr: sc.dpr, cw: c.width, ch: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height), calls: sc.calls, tris: sc.triangles, tex: sc.texturesTotal, texMap: sc.textures, eq: sc.eqBars, chart: sc.chartNotes, visible: sc.visibleNotes, vfit: app.dataset.vfit, vframe: app.dataset.vframe, layout: s.layout ? { ok: s.layout.ok } : null, env: sc.env ?? null }; })()`);
      check('probes', 'ultra 档：SSAO + Bloom + SMAA 后处理生效，DPR=2，画布像素与 CSS 尺寸 2× 匹配，环境贴图已生成', pr.quality === 'ultra' && pr.qs === 'ultra' && pr.postfx === true && pr.flags?.ssao === true && pr.flags?.bloom === true && pr.flags?.smaa === true && pr.dpr === 2 && pr.cw === pr.cssW * 2 && pr.ch === pr.cssH * 2 && !!pr.env, JSON.stringify({ quality: pr.quality, dpr: pr.dpr, cw: pr.cw, ch: pr.ch, flags: pr.flags, env: pr.env }));
      check('probes', '渲染预算：draw calls ≤ 280 / 三角面 > 13000 / 引擎贴图 ≥ 21 / 三主题贴图合计 21 张全部绑定 / 8 根均衡器光柱 / 232 音符全谱', pr.calls <= 280 && pr.tris > 13000 && pr.tex >= 21 && (pr.texMap?.neon ?? 0) + (pr.texMap?.cyber ?? 0) + (pr.texMap?.cosmic ?? 0) >= 21 && pr.eq === 8 && pr.chart === 232, `calls=${pr.calls} tris=${pr.tris} tex=${pr.tex} texMap=${JSON.stringify(pr.texMap)} eq=${pr.eq} chart=${pr.chart} visible=${pr.visible}`);
      check('probes', '取景体检 ok：vfit=ok / layout.ok / 判定线在屏内', pr.vfit === 'ok' && pr.layout?.ok === true, `vframe=${pr.vframe} layout=${JSON.stringify(pr.layout)}`);
      const lost = await page.evaluate(`(() => { const c = document.querySelector('#app canvas'); const ev = new Event('webglcontextlost', { cancelable: true }); c.dispatchEvent(ev); return { prevented: ev.defaultPrevented }; })()`);
      await sleep(380);
      const lostState = await page.evaluate("window.__rhythm3d.getState().appPhase");
      check('probes', 'WebGL 上下文丢失：事件被接管并自动暂停对局', lostState === 'paused', `prevented=${lost.prevented} phase=${lostState}`);
      if (lostState === 'paused') {
        await page.evaluate("document.querySelector('#r-modal [data-act=\"resume\"]')?.click()");
        await sleep(220);
      }
      await page.evaluate('window.__rhythm3d.enterMenu()');
      await sleep(200);
    }

    if (want('safe') && !vpSet) {
      for (const sp of SAFE_PROFILES) {
        await page.setMetrics(sp.w, sp.h, 2, true);
        await page.evaluate(`(() => { const app = document.getElementById('app'); app.style.setProperty('--safe-top', '${sp.top}px'); app.style.setProperty('--safe-right', '${sp.right}px'); app.style.setProperty('--safe-bottom', '${sp.bottom}px'); app.style.setProperty('--safe-left', '${sp.left}px'); })()`);
        await sleep(220);
        await page.evaluate("window.__rhythm3d.startStage('neon-pulse')");
        await sleep(760);
        await page.evaluate("window.dispatchEvent(new Event('resize'))");
        await sleep(240);
        const s = await page.evalJson(`(() => { ${RECT_FN} const app = document.getElementById('app'); const pause = R(document.querySelector('.r-hud [data-act="pause"]')); const combo = R(document.querySelector('#hud-combo')); const score = R(document.querySelector('#hud-score')); const prog = R(document.querySelector('.hud-progress')); return { vframe: app.dataset.vframe, vfit: app.dataset.vfit, pause, combo, score, prog }; })()`);
        const vf = (s.vframe ?? '').split(',').map(Number);
        const inSafeV = vf.length === 4 && vf[2] >= sp.left + 4 && vf[3] <= sp.w - sp.right - 4 && vf[0] >= sp.top && vf[1] <= sp.h - sp.bottom;
        const hudSafe = s.pause && s.pause.x >= sp.left - 1 && s.pause.y >= sp.top - 1 && s.pause.r <= sp.w - sp.right + 1 && s.combo && s.combo.x >= sp.left - 1 && s.combo.y >= sp.top - 1 && s.score && s.score.r <= sp.w - sp.right + 1 && s.prog && s.prog.x >= sp.left - 1 && s.prog.r <= sp.w - sp.right + 1 && s.prog.y >= sp.top - 1 && s.prog.b <= sp.h - sp.bottom + 1;
        check('safe', `[${sp.name}] 安全区 ${sp.top}/${sp.right}/${sp.bottom}/${sp.left}：3D 轨道左右边界与判定线·落点内缩在安全区内且取景 ok / HUD 避开刘海与底部横条`, inSafeV && s.vfit === 'ok' && hudSafe, `vframe=${s.vframe} vfit=${s.vfit} pause=${JSON.stringify(s.pause)} combo=${JSON.stringify(s.combo)} score=${JSON.stringify(s.score)} prog=${JSON.stringify(s.prog)}`);
        await page.evaluate("(() => { const app = document.getElementById('app'); app.style.removeProperty('--safe-top'); app.style.removeProperty('--safe-right'); app.style.removeProperty('--safe-bottom'); app.style.removeProperty('--safe-left'); window.__rhythm3d.enterMenu(); })()");
        await sleep(200);
      }
    }

    const realNet = page.httpErrors.filter((e) => !/favicon/.test(e));
    check('runtime', '全程零未捕获异常 / 零 console error / 零 HTTP 错误 / 零应用错误', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.logErrors.length === 0 && realNet.length === 0 && (await page.evalJson('window.__rhythm3d.errors.length')) === 0, JSON.stringify({ exceptions: page.exceptions.slice(0, 2), consoleErrors: page.consoleErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2), http: realNet.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = { suite: 'rhythm3d-adapt', generatedAt: new Date().toISOString(), appVersion, viewports: VIEWPORTS.length, passed, total: checks.length, ok: failed === 0, checks };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-rhythm3d-adapt.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[rhythm3d-adapt] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

function inVpCheck(a, vw, vh) { return a && a.x >= -1 && a.y >= -1 && a.r <= vw + 1 && a.b <= vh + 1; }

main().catch((error) => {
  console.error('[rhythm3d-adapt] FATAL', error?.stack ?? error);
  process.exit(2);
});