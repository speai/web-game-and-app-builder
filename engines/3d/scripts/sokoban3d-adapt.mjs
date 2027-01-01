#!/usr/bin/env node
// 0.12.0 旗舰 07 sokoban3d（立体推箱 / Box Push 3D）屏幕适配与 App 观感实测（npm run adapt:sokoban3d）
// 依据 docs/02-旗舰质量契约.md §5 与 docs/10-3D屏幕适配与性能契约.md：
//   A 23 视口矩阵（菜单 + 游玩：不溢出 / 画布满屏 / 取景 vfit / 控件在视口与 ≥44px 触控目标 / 棋盘四角投影可见 / 零报错）
//   B 安全区 3 档（内联覆盖 --safe-* + resize：HUD / 控制条 / 取景 FrameBox 内缩）
//   C 3D 探针（vframe / quality / contextlost / first-frame）
//   D app-feel 14 项（manifest / standalone / fullscreen / no-scroll / no-zoom-no-select / safe-area / back→pause /
//     visibility-pause / wakelock-haptics / offline-pwa / touch-targets / splash-load / reduced-motion / 全屏一局 e2e）
//   E runtime 零未捕获异常 / 零控制台错误
// 只驱动 apps/sokoban3d/dist（默认先 vite build），零新增依赖（复用 scripts/lib-headless.mjs）。
// 输出：docs/probes/<日期>-sokoban3d-adapt.json；有任意 fail 时退出码 1。
// 用法：node scripts/sokoban3d-adapt.mjs [--no-build] [--only=matrix,safe,probes,appfeel] [--vp=name1,name2]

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
const slug = 'sokoban3d';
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
const SHEET_VIEWPORTS = [
  { name: 'iphone-15-390x844', w: 390, h: 844 },
  { name: 'iphone-se-320x568', w: 320, h: 568 },
  { name: 'phone-land-844x390', w: 844, h: 390 },
  { name: 'legacy-land-480x320', w: 480, h: 320 },
  { name: 'ipad-820x1180', w: 820, h: 1180 },
];

const checks = [];
function check(group, name, ok, detail = '') {
  checks.push({ group, name, ok: !!ok, detail: String(detail) });
  console.log(`[sokoban3d-adapt] ${ok ? '✓' : '✗'} [${group}] ${name}${detail ? ` — ${detail}` : ''}`);
}

// 页面内通用探针：几何与可点击控件
const RECT_FN = `
  const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right), b: Math.round(r.bottom) }; };
  const vis = (el) => { if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && r.width > 0 && r.height > 0; };
  const inVp = (a) => a && a.x >= -1 && a.y >= -1 && a.r <= innerWidth + 1 && a.b <= innerHeight + 1;
`;
const MENU_PROBE = `(() => { ${RECT_FN}
  const vw = innerWidth, vh = innerHeight, de = document.documentElement, app = document.getElementById('app');
  const c = document.querySelector('#app canvas'); const cr = R(c);
  const btns = [...document.querySelectorAll('#menu button')].filter(vis).map((el) => ({ cls: (el.id || el.className || '').toString().split(' ')[0], isLvl: el.classList.contains('sb-lvl'), label: (el.textContent || '').trim().slice(0, 16), ...R(el) }));
  const main = btns.filter((b) => !b.isLvl);
  const lvls = btns.filter((b) => b.isLvl);
  const small = main.filter((b) => Math.min(b.w, b.h) < 44).map((b) => b.cls + ':' + b.w + 'x' + b.h);
  const lvlMinW = vw < 375 ? 28 : vw < 520 ? 32 : 36;
  const badLvl = lvls.filter((b) => b.h < 44 || b.w < lvlMinW).map((b) => b.w + 'x' + b.h);
  const offs = btns.filter((b) => !inVp(b)).map((b) => b.cls + ':' + b.label);
  const ctaEl = document.querySelector('.sb-mode-level');
  const cta = R(ctaEl);
  const menu = document.getElementById('menu');
  const menuRect = R(menu);
  const frame = window.__sokoban.renderInfo().frame;
  return { vw, vh, scrollW: de.scrollWidth, scrollH: de.scrollHeight, canvas: cr, canvasOk: !!cr && Math.abs(cr.w - vw) <= 1 && Math.abs(cr.h - vh) <= 1,
    appFixed: getComputedStyle(app).position === 'fixed', menuOpen: !!menu && menu.hidden === false && vis(menu) && menuRect.w > 0,
    vfit: app.dataset.vfit ?? null, frame, cta, ctaIn: inVp(cta) && vis(ctaEl), btns: btns.length, mainBtns: main.length, lvls: lvls.length, lvlMin: lvls.length ? Math.min(...lvls.map((b) => b.w)) : 0, small, badLvl, offs, menuRect,
    noSelect: [document.body, app].some((el) => getComputedStyle(el).userSelect === 'none' || getComputedStyle(el).webkitUserSelect === 'none') };
})()`;
const PLAY_PROBE = `(() => { ${RECT_FN}
  const vw = innerWidth, vh = innerHeight, de = document.documentElement, app = document.getElementById('app');
  const H = window.__sokoban; const st = H.getState(); const c = document.querySelector('#app canvas'); const cr = R(c);
  const hudEl = document.getElementById('hud'); const hud = R(hudEl); const pauseEl = document.getElementById('hud-pause'); const pause = R(pauseEl);
  const dockEl = document.getElementById('controls'); const dock = R(dockEl);
  const dockBtns = dockEl ? [...dockEl.querySelectorAll('button')].filter(vis).map((el) => ({ cls: (el.id || el.className || '').toString().split(' ')[0], ...R(el) })) : [];
  const dockOk = !!dockEl && vis(dockEl) && inVp(dock) && dockBtns.length === 4 && dockBtns.every((b) => inVp(b) && Math.min(b.w, b.h) >= 44);
  const dpadEl = document.getElementById('dpad'); const dpad = R(dpadEl);
  const dpadBtns = dpadEl ? [...dpadEl.querySelectorAll('button')].filter(vis).map((el) => ({ cls: (el.className || '').toString().split(' ').slice(0, 2).join('.'), ...R(el) })) : [];
  const dpadOk = !!dpadEl && vis(dpadEl) && inVp(dpad) && dpadBtns.length === 4 && dpadBtns.every((b) => inVp(b) && Math.min(b.w, b.h) >= 42);
  const p1 = H.projectCell(0, 0), p2 = st ? H.projectCell(st.height - 1, st.width - 1) : null;
  const corners = [p1, p2].every((p) => p && p.visible && p.x > 0 && p.x < vw && p.y > 0 && p.y < vh);
  const info = H.renderInfo();
  return { vw, vh, scrollW: de.scrollWidth, scrollH: de.scrollHeight, canvas: cr, canvasOk: !!cr && Math.abs(cr.w - vw) <= 1 && Math.abs(cr.h - vh) <= 1,
    phase: st?.phase ?? null, appPhase: app.dataset.phase ?? null, quality: app.dataset.quality ?? null, vfit: app.dataset.vfit ?? null, frame: info.frame,
    hud, pause, hudIn: inVp(hud), pauseIn: inVp(pause) && pause.w >= 44 && pause.h >= 44, pauseSize: pause ? Math.min(pause.w, pause.h) : 0,
    hudOn: !!hudEl && hudEl.hidden === false && vis(hudEl), dock, dockBtns, dockOk, dpad, dpadBtns, dpadOk, corners, cornerPts: { p1, p2 },
    sheetHidden: document.getElementById('sheet').hidden === true };
})()`;
function frameIssues(frame, label, issues) {
  if (!frame) {
    issues.push({ code: `${label}-frame-missing` });
    return;
  }
  if (frame.ok !== true) issues.push({ code: `${label}-vfit`, detail: JSON.stringify(frame) });
}

async function main() {
  if (!noBuild) {
    console.log('[sokoban3d-adapt] vite build apps/sokoban3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/sokoban3d/dist');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-sokoban-adapt-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    const probeUrl = `${url}?probe=1&capture=1&governor=0`;
    const setMetrics = (w, h, dpr = 2) => page.setMetrics(w, h, dpr, true);
    const resetMedia = async () => {
      await page.s('Emulation.setEmulatedMedia', { features: [] }).catch(() => undefined);
    };
    const goto = async (target = probeUrl) => {
      await page.navigate(target);
      await page.waitFor("window.__sokoban && window.__sokoban.ready === true && document.getElementById('app')?.dataset.ready === '1'", 60000, 'ready');
      await sleep(340);
    };
    const startRun = async (mode = 'level', opts = { level: 0 }, waitMs = 560) => {
      await page.evaluate(`window.__sokoban.start('${mode}', ${JSON.stringify({ ...opts, skipCountdown: true })})`);
      await page.waitFor("window.__sokoban.getState()?.phase === 'playing' && document.getElementById('app').dataset.phase === 'playing'", 5000, 'playing');
      await sleep(waitMs);
    };
    const toMenu = async () => {
      await page.evaluate('window.__sokoban.autoInput(false)').catch(() => undefined);
      await page.evaluate('window.__sokoban.toMenu()').catch(() => undefined);
      await page.waitFor("document.getElementById('app').dataset.phase === 'menu'", 4000, 'menu').catch(() => undefined);
      await sleep(260);
    };
    const excBefore = () => page.exceptions.length + page.consoleErrors.length + page.logErrors.length;

    // =====================================================================
    // A. 23 视口矩阵
    // =====================================================================
    const matrix = [];
    if (want('matrix')) {
      for (const vp of VIEWPORTS.filter((v) => !vpSet || vpSet.has(v.name))) {
        const issues = [];
        const e0 = excBefore();
        await resetMedia();
        await setMetrics(vp.w, vp.h, 2);
        await goto();
        const m = await page.evalJson(MENU_PROBE);
        if (m.scrollW > m.vw + 1 || m.scrollH > m.vh + 1) issues.push({ code: 'menu-overflow', detail: `${m.scrollW}x${m.scrollH} > ${m.vw}x${m.vh}` });
        if (!m.canvasOk) issues.push({ code: 'menu-canvas', detail: JSON.stringify(m.canvas) });
        if (!m.menuOpen || !m.appFixed) issues.push({ code: 'menu-state', detail: `open=${m.menuOpen} fixed=${m.appFixed}` });
        if (!m.ctaIn) issues.push({ code: 'menu-cta-out', detail: JSON.stringify(m.cta) });
        if (m.offs.length > 0) issues.push({ code: 'menu-ctrl-out', detail: m.offs.join(',') });
        if (m.small.length > 0) issues.push({ code: 'menu-tiny-touch', detail: m.small.join(',') });
        if (m.lvls !== 24 || m.badLvl.length > 0) issues.push({ code: 'menu-lvl-touch', detail: `n=${m.lvls} minW=${m.lvlMin} bad=${m.badLvl.slice(0, 4).join(',')}` });
        frameIssues(m.frame, 'menu', issues);
        if (m.vfit !== 'ok') issues.push({ code: 'menu-vfit', detail: String(m.vfit) });

        await startRun('level');
        const p = await page.evalJson(PLAY_PROBE);
        if (p.phase !== 'playing' || p.appPhase !== 'playing') issues.push({ code: 'play-phase', detail: `${p.phase}/${p.appPhase}` });
        if (p.scrollW > p.vw + 1 || p.scrollH > p.vh + 1) issues.push({ code: 'play-overflow', detail: `${p.scrollW}x${p.scrollH}` });
        if (!p.canvasOk) issues.push({ code: 'play-canvas', detail: JSON.stringify(p.canvas) });
        if (!p.hudOn) issues.push({ code: 'hud-hidden' });
        if (!p.hudIn) issues.push({ code: 'hud-out', detail: JSON.stringify(p.hud) });
        if (!p.pauseIn) issues.push({ code: 'pause-btn', detail: JSON.stringify(p.pause) });
        if (!p.dockOk) issues.push({ code: 'dock', detail: JSON.stringify({ dock: p.dock, btns: p.dockBtns }) });
        if (!p.dpadOk) issues.push({ code: 'dpad', detail: JSON.stringify({ dpad: p.dpad, btns: p.dpadBtns }) });
        if (!p.corners) issues.push({ code: 'board-corners-out', detail: JSON.stringify(p.cornerPts) });
        if (!p.sheetHidden) issues.push({ code: 'sheet-shown' });
        frameIssues(p.frame, 'play', issues);
        if (p.vfit !== 'ok') issues.push({ code: 'play-vfit', detail: String(p.vfit) });
        if (excBefore() !== e0) issues.push({ code: 'errors' });
        const entry = { name: vp.name, w: vp.w, h: vp.h, menu: { cta: m.cta, btns: m.btns, lvls: m.lvls, lvlMinW: m.lvlMin, frameOk: m.frame?.ok === true, safe: m.frame?.safe ?? null, vfit: m.vfit, menuRect: m.menuRect }, play: { frameOk: p.frame?.ok === true, safe: p.frame?.safe ?? null, vfit: p.vfit, hud: p.hud, pause: p.pause, pauseSize: p.pauseSize, dock: p.dock, dpad: p.dpad, dpadBtns: p.dpadBtns, quality: p.quality, corners: p.corners }, issues };
        matrix.push(entry);
        console.log(`[sokoban3d-adapt] matrix ${vp.name} ${issues.length === 0 ? 'ok' : 'FLAG ' + JSON.stringify(issues)}`);
        await toMenu();
      }
    }
    const matrixFlagged = matrix.filter((m) => m.issues.length > 0);
    if (want('matrix')) {
      check('matrix', '23 视口 × sokoban3d（菜单 + 游玩：溢出 / 画布 / 取景 / 控件 / D-pad / 触控目标 / 棋盘四角可见）', matrixFlagged.length === 0, `flagged=${matrixFlagged.length}/${matrix.length}${matrixFlagged.length ? ' → ' + matrixFlagged.map((m) => `${m.name}[${m.issues.map((i) => i.code).join('|')}]`).join(' ; ') : ''}`);
    }

    // =====================================================================
    // B. 安全区 3 档
    // =====================================================================
    const safeResults = [];
    if (want('safe')) {
      const SAFE_PROBE = `(() => { ${RECT_FN}
        const app = document.getElementById('app'); const cs = getComputedStyle(app);
        const safe = { top: parseFloat(cs.getPropertyValue('--safe-top')) || 0, right: parseFloat(cs.getPropertyValue('--safe-right')) || 0, bottom: parseFloat(cs.getPropertyValue('--safe-bottom')) || 0, left: parseFloat(cs.getPropertyValue('--safe-left')) || 0 };
        const vw = innerWidth, vh = innerHeight;
        const exp = { x: safe.left, y: safe.top, r: vw - safe.right, b: vh - safe.bottom };
        const els = [...document.querySelectorAll('#menu:not([hidden]) button, #hud:not([hidden]) button, #controls:not([hidden]) button, #dpad:not([hidden]) button')].filter(vis).map((el) => ({ cls: (el.id || el.className || '').toString().split(' ')[0], ...R(el) }));
        const bad = els.filter((b) => b.x < exp.x - 1 || b.y < exp.y - 1 || b.r > exp.r + 1 || b.b > exp.b + 1).map((b) => b.cls + ':' + JSON.stringify([b.x, b.y, b.r, b.b]));
        const H = window.__sokoban; const frame = H.renderInfo().frame;
        return { safe, exp, total: els.length, badCount: bad.length, badSample: bad.slice(0, 4), frameOk: frame?.ok === true, frameSafe: frame?.safe ?? null, vfit: app.dataset.vfit ?? null, vframe: app.dataset.vframe ?? null, phase: app.dataset.phase };
      })()`;
      const insideRect = (a, r, tol = 1.5) => !!a && a.x >= r.x - tol && a.y >= r.y - tol && a.x + a.width <= r.r + tol && a.y + a.height <= r.b + tol;
      const areaRatio = (a, r) => (a && r && r.width > 0 && r.height > 0 ? (a.width * a.height) / (r.width * r.height) : 0);
      for (const sp of SAFE_PROFILES.filter((v) => !vpSet || vpSet.has(v.name))) {
        const issues = [];
        await resetMedia();
        await setMetrics(sp.w, sp.h, 2);
        await goto();
        await page.evaluate(`(() => { const a = document.getElementById('app'); a.style.setProperty('--safe-top', '${sp.top}px'); a.style.setProperty('--safe-right', '${sp.right}px'); a.style.setProperty('--safe-bottom', '${sp.bottom}px'); a.style.setProperty('--safe-left', '${sp.left}px'); window.dispatchEvent(new Event('resize')); })()`);
        await sleep(560);
        const m = await page.evalJson(SAFE_PROBE);
        const expectedSafe = { x: sp.left, y: sp.top, width: sp.w - sp.left - sp.right, height: sp.h - sp.top - sp.bottom, r: sp.w - sp.right, b: sp.h - sp.bottom };
        if (!insideRect(m.frameSafe, expectedSafe)) issues.push({ code: 'menu-safe-rect', detail: JSON.stringify(m.frameSafe) });
        if (areaRatio(m.frameSafe, expectedSafe) < 0.22) issues.push({ code: 'menu-safe-too-small', detail: JSON.stringify(m.frameSafe) });
        if (m.badCount > 0) issues.push({ code: 'menu-ctrl-in-safe', detail: JSON.stringify(m.badSample) });
        if (m.total < 5) issues.push({ code: 'menu-probe-empty', detail: String(m.total) });
        if (!(m.frameOk === true && m.vfit === 'ok')) issues.push({ code: 'menu-vfit', detail: `ok=${m.frameOk} vfit=${m.vfit}` });
        await startRun('level', { level: 0 }, 420);
        const p = await page.evalJson(SAFE_PROBE);
        if (!insideRect(p.frameSafe, expectedSafe)) issues.push({ code: 'play-safe-rect', detail: JSON.stringify(p.frameSafe) });
        if (areaRatio(p.frameSafe, expectedSafe) < 0.22) issues.push({ code: 'play-safe-too-small', detail: JSON.stringify(p.frameSafe) });
        if (!(p.frameOk === true && p.vfit === 'ok')) issues.push({ code: 'play-vfit', detail: `ok=${p.frameOk} vfit=${p.vfit}` });
        if (p.badCount > 0) issues.push({ code: 'play-ctrl-in-safe', detail: JSON.stringify(p.badSample) });
        if (p.total < 1) issues.push({ code: 'play-probe-empty', detail: String(p.total) });
        const entry = { name: sp.name, w: sp.w, h: sp.h, insets: { top: sp.top, right: sp.right, bottom: sp.bottom, left: sp.left }, menu: m, play: p, issues };
        safeResults.push(entry);
        check('safe-area', sp.name, issues.length === 0, issues.length ? JSON.stringify(issues) : `menuCtrls=${m.total} playCtrls=${p.total} safe=${JSON.stringify(p.frameSafe)}`);
        await page.evaluate("(() => { const a = document.getElementById('app'); for (const k of ['--safe-top','--safe-right','--safe-bottom','--safe-left']) a.style.removeProperty(k); window.dispatchEvent(new Event('resize')); })()").catch(() => undefined);
        await toMenu();
      }
    }

    // =====================================================================
    // C. 3D 探针
    // =====================================================================
    const probes = {};
    if (want('probes')) {
      // C1 vframe
      const vfSkipped = matrix.length === 0;
      const allFrame = vfSkipped || matrix.every((m) => m.menu.frameOk && m.play.frameOk && m.menu.vfit === 'ok' && m.play.vfit === 'ok' && m.play.corners);
      probes.vframe = { ok: allFrame, viewports: matrix.length, skipped: vfSkipped };
      check('3d', 'probe-1 vframe（3D 棋盘台投影安全框落在安全区内 + 棋盘四角可见：菜单 + 游玩双帧）', allFrame, vfSkipped ? 'skipped（本次未跑 matrix）' : `viewports=${matrix.length} failed=${matrix.filter((m) => !(m.menu.frameOk && m.play.frameOk && m.play.corners)).map((m) => m.name).join(',') || '—'}`);

      // C2 quality 三档
      {
        const issues = [];
        const info = {};
        await resetMedia();
        await setMetrics(390, 844, 2);
        await goto();
        await startRun('level', { level: 0 }, 420);
        for (const q of ['ultra', 'high', 'smooth']) {
          await page.evaluate(`window.__sokoban.setQuality('${q}')`);
          await sleep(720);
          info[q] = await page.evalJson(`(() => { const H = window.__sokoban; const st = H.stageStats(); const app = document.getElementById('app'); return { dataset: app.dataset.quality, quality: st.quality, dpr: st.dpr, postfx: st.postfx, flags: st.postfxState?.flags ?? null, calls: st.calls, triangles: st.triangles }; })()`);
        }
        if (!(info.ultra.quality === 'ultra' && info.ultra.flags?.ssao && info.ultra.flags?.bloom && info.ultra.flags?.smaa)) issues.push({ code: 'ultra', detail: JSON.stringify(info.ultra) });
        if (!(info.high.quality === 'high' && info.high.flags?.bloom === true && info.high.flags?.ssao === false && info.high.dpr <= 2)) issues.push({ code: 'high', detail: JSON.stringify(info.high) });
        if (!(info.smooth.quality === 'smooth' && info.smooth.dataset === 'smooth' && info.smooth.postfx === false && info.smooth.dpr <= 1.2)) issues.push({ code: 'smooth', detail: JSON.stringify(info.smooth) });
        // smooth 仍可玩：自动托管推箱推进一步并得分
        await page.evaluate('window.__sokoban.autoInput(true)');
        let score = 0;
        let movesDone = 0;
        let phase = '';
        for (let i = 0; i < 16; i += 1) {
          await sleep(380);
          const cur = await page.evalJson("(() => { const H = window.__sokoban; const st = H.getState(); return { score: st?.score ?? 0, moves: st?.moves ?? 0, phase: document.getElementById('app').dataset.phase }; })()");
          score = cur.score;
          movesDone = cur.moves;
          phase = cur.phase;
          if (phase === 'result' || score > 0) break;
        }
        await page.evaluate('window.__sokoban.autoInput(false)');
        if (!((phase === 'playing' || phase === 'result') && movesDone > 0 && score > 0)) issues.push({ code: 'smooth-play', detail: `phase=${phase} moves=${movesDone} score=${score}` });
        await page.evaluate("window.__sokoban.setQuality('ultra')");
        await sleep(450);
        probes.quality = { ok: issues.length === 0, info, smoothScore: score, issues };
        check('3d', 'probe-2 quality（ultra / high / smooth 三档 + DPR 上限 + smooth 仍可自动托管推箱得分）', issues.length === 0, issues.length ? JSON.stringify(issues) : `dpr=${info.ultra.dpr}/${info.high.dpr}/${info.smooth.dpr} ultraFlags=${JSON.stringify(info.ultra.flags)} smoothFlags=${JSON.stringify(info.smooth.flags)} smoothScore=${score}`);
        await toMenu();
      }

      // C3 contextlost
      {
        const issues = [];
        await resetMedia();
        await setMetrics(390, 844, 2);
        await goto();
        await page.evaluate("window.__sokoban.setQuality('ultra')");
        await sleep(500);
        await startRun('level', { level: 0 }, 650);
        const before = await page.evalJson("({ phase: document.getElementById('app').dataset.phase, score: window.__sokoban.getState().score, moves: window.__sokoban.getState().moves })");
        const excB = page.exceptions.length;
        const lost = await page.evalJson("(() => { const c = document.querySelector('#app canvas'); const gl = c.getContext('webgl2') || c.getContext('webgl'); if (!gl) return { ok: false, why: 'no gl' }; window.__glExt = gl.getExtension('WEBGL_lose_context'); if (!window.__glExt) return { ok: false, why: 'no ext' }; window.__glExt.loseContext(); return { ok: true, renderer: gl.getParameter(gl.VERSION) }; })()");
        await sleep(780);
        const during = await page.evalJson("({ phase: document.getElementById('app').dataset.phase, lost: window.__sokoban.contextLost(), pauseOpen: document.getElementById('sheet').hidden === false && document.getElementById('sheet').dataset.kind === 'pause' })");
        await page.evaluate('window.__glExt && window.__glExt.restoreContext()');
        await sleep(1250);
        const restored = await page.evalJson("({ phase: document.getElementById('app').dataset.phase, lost: window.__sokoban.contextLost(), tris: window.__sokoban.stageStats().triangles })");
        await page.evaluate('window.__sokoban.resume()').catch(() => undefined);
        await sleep(300);
        const after = await page.evalJson("(() => { const H = window.__sokoban; const st = H.getState(); const h = H.hint(); const r = h ? H.step(h.dir) : false; return { phase: document.getElementById('app').dataset.phase, score: H.getState()?.score ?? 0, moves: H.getState()?.moves ?? 0, ok: r === true }; })()");
        await toMenu();
        if (!lost.ok) issues.push({ code: 'ext', detail: JSON.stringify(lost) });
        if (during.lost !== true) issues.push({ code: 'lost-flag', detail: JSON.stringify(during) });
        if (during.phase !== 'paused') issues.push({ code: 'auto-pause', detail: `phase=${during.phase}` });
        if (!during.pauseOpen) issues.push({ code: 'pause-ui' });
        if (restored.lost !== false) issues.push({ code: 'restore-flag', detail: JSON.stringify(restored) });
        if (!(restored.tris > 1000)) issues.push({ code: 'restore-render', detail: JSON.stringify(restored) });
        if (!(after.phase === 'playing' && after.ok && after.moves > before.moves)) issues.push({ code: 'resume-play', detail: `phase=${after.phase} moves=${before.moves}→${after.moves}` });
        if (page.exceptions.length > excB) issues.push({ code: 'exceptions', detail: String(page.exceptions.length - excB) });
        probes.contextlost = { ok: issues.length === 0, lost, during, restored, before, after, issues };
        check('3d', 'probe-3 contextlost（丢上下文 → 自动暂停 → 恢复 → 续玩推进一步）', issues.length === 0, issues.length ? JSON.stringify(issues) : `moves ${before.moves}→${after.moves}, tris=${restored.tris}`);
      }

      // C4 first-frame
      {
        const issues = [];
        await resetMedia();
        await setMetrics(390, 844, 2);
        const t0 = Date.now();
        await page.navigate(probeUrl);
        await page.waitFor("window.__sokoban && window.__sokoban.ready === true && document.getElementById('app')?.dataset.ready === '1'", 30000, 'first frame ready');
        const loadMs = Date.now() - t0;
        await sleep(950);
        const info = await page.evalJson("(() => { const H = window.__sokoban; const st = H.stageStats(); const app = document.getElementById('app'); return { bootGone: !document.getElementById('boot'), version: app.dataset.version, quality: app.dataset.quality, calls: st.calls, triangles: st.triangles, postfx: st.postfx, errors: [...H.errors] }; })()");
        const indexHtml = readFileSync(join(distDir, 'index.html'), 'utf8');
        const splashOk = /id="boot"/.test(indexHtml) && /splash-portrait\.webp/.test(indexHtml) && /splash-landscape\.webp/.test(indexHtml) && existsSync(join(distDir, 'assets', 'ui', 'splash-portrait.webp')) && existsSync(join(distDir, 'assets', 'ui', 'splash-landscape.webp'));
        if (!(loadMs <= 3000)) issues.push({ code: 'load-ms', detail: String(loadMs) });
        if (!(info.bootGone && info.version === appVersion && info.triangles > 1000 && info.errors.length === 0)) issues.push({ code: 'boot-state', detail: JSON.stringify(info) });
        if (!splashOk) issues.push({ code: 'splash-assets' });
        probes.firstFrame = { ok: issues.length === 0, loadMs, info, splashOk, issues };
        check('3d', 'probe-4 first-frame（启动屏首绘即现 + 就绪后移除 + 首屏 ≤3s + 3D 首帧已渲染）', issues.length === 0, issues.length ? JSON.stringify(issues) : `loadMs=${loadMs} tris=${info.triangles} quality=${info.quality} splash=${splashOk}`);
      }
    }

    // =====================================================================
    // D. app-feel 14 项
    // =====================================================================
    const appFeel = [];
    const af = (id, name, ok, detail) => {
      appFeel.push({ id, name, ok: !!ok, detail: String(detail) });
      check('app-feel', `${id} ${name}`, ok, detail);
    };
    if (want('appfeel')) {
      // 01 manifest
      {
        const issues = [];
        const mf = await page.evalJson("(async () => { const r = await fetch('./manifest.webmanifest', { cache: 'no-store' }); const m = await r.json(); const links = { manifest: !!document.querySelector('link[rel=manifest]'), appleIcon: !!document.querySelector('link[rel=apple-touch-icon]'), appleCapable: !!document.querySelector('meta[name=apple-mobile-web-app-capable]') }; const iconStatus = []; for (const ic of (m.icons || [])) { const rr = await fetch(ic.src, { method: 'GET' }); iconStatus.push({ src: ic.src, ok: rr.ok }); } return { m, links, iconStatus }; })()", { awaitPromise: true });
        const m = mf.m;
        if (!(m.name && m.short_name && m.display === 'standalone' && m.start_url && m.theme_color && m.background_color && m.lang)) issues.push('fields');
        const sizes = (m.icons || []).map((i) => `${i.sizes}:${i.purpose || 'any'}`);
        if (!(sizes.some((x) => x.startsWith('192x192')) && sizes.some((x) => x.startsWith('512x512') && x.includes('any')) && sizes.some((x) => x.includes('maskable')) && sizes.some((x) => x.startsWith('180x180')))) issues.push('icons:' + sizes.join(','));
        if (!mf.iconStatus.every((i) => i.ok)) issues.push('icon-404');
        const sc = (m.shortcuts || []).map((s) => s.url || '');
        if (!(sc.some((u) => u.includes('start=level')) && sc.some((u) => u.includes('start=daily')) && sc.some((u) => u.includes('start=moves')))) issues.push('shortcuts:' + sc.join(','));
        if (!mf.links.manifest || !mf.links.appleIcon || !mf.links.appleCapable) issues.push('links:' + JSON.stringify(mf.links));
        await resetMedia();
        await setMetrics(390, 844, 2);
        await goto();
        af('01-manifest', 'manifest 字段齐全 + 快捷方式可直达（start=level / daily / moves）+ 图标 192/512/maskable/180 可访问', issues.length === 0, issues.length ? JSON.stringify(issues) : `icons=${m.icons.length} shortcuts=${sc.length}`);
      }
      // 02 standalone
      {
        const issues = [];
        const shim = await page.s('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const orig = window.matchMedia.bind(window); window.matchMedia = (q) => { if (String(q).includes('display-mode: standalone')) { return { matches: true, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false; } }; } return orig(q); }; })();` });
        await setMetrics(390, 844, 2);
        await goto();
        const so = await page.evalJson("({ mq: matchMedia('(display-mode: standalone)').matches, attr: document.getElementById('app').dataset.standalone })");
        await page.s('Page.removeScriptToEvaluateOnNewDocument', { identifier: shim.identifier }).catch(() => undefined);
        await resetMedia();
        await goto();
        const browserTab = await page.evalJson("({ mq: matchMedia('(display-mode: standalone)').matches, attr: document.getElementById('app').dataset.standalone })");
        if (!(so.mq === true && so.attr === '1')) issues.push('standalone:' + JSON.stringify(so));
        if (!(browserTab.mq === false && browserTab.attr === '0')) issues.push('browser:' + JSON.stringify(browserTab));
        af('02-standalone', 'display-mode: standalone 检测（PWA 启动 dataset.standalone=1，普通标签页=0；matchMedia 由测试脚本 shim 注入）', issues.length === 0, issues.length ? JSON.stringify(issues) : `standalone=${JSON.stringify(so)} tab=${JSON.stringify(browserTab)}`);
      }
      // 03 fullscreen button wiring
      {
        const issues = [];
        await resetMedia();
        await setMetrics(390, 844, 2);
        await goto();
        await page.evaluate("window.__sokoban.openSheet('settings')");
        await sleep(380);
        const fsBtn = await page.evalJson("(() => { const b = document.querySelector('#sheet [data-action=\"toggle-fullscreen\"].hop-toggle'); const r = b?.getBoundingClientRect(); return { exists: !!b, vis: !!b && r.width > 0 && r.height > 0, text: b?.textContent ?? '' }; })()");
        if (!fsBtn.exists || !fsBtn.vis) issues.push('missing-fullscreen-btn');
        await page.evaluate("document.querySelector('#sheet [data-action=\"toggle-fullscreen\"].hop-toggle')?.click()");
        await sleep(620);
        const on = await page.evalJson("({ fs: window.__sokoban.fullscreen(), attr: document.getElementById('app').dataset.fullscreen ?? null, label: document.querySelector('#sheet [data-action=\"toggle-fullscreen\"].hop-toggle')?.textContent ?? '' })");
        await page.evaluate("document.exitFullscreen ? document.exitFullscreen().catch(() => {}) : null");
        await sleep(520);
        await page.evaluate('window.__sokoban.closeSheet()');
        await sleep(220);
        const after = await page.evalJson("({ fs: window.__sokoban.fullscreen(), attr: document.getElementById('app').dataset.fullscreen ?? null })");
        af('03-fullscreen', '全屏按钮接线（设置面板内可点，进入/退出与状态同步；无头环境 requestFullscreen 以实测为准）', issues.length === 0, issues.length ? JSON.stringify(issues) : `btn="${fsBtn.text}" entered=${on.fs} attr=${on.attr} label="${on.label}" afterExit=${after.fs}`);
      }
      // 04 no-scroll (matrix)
      {
        const bad = matrix.filter((m) => m.issues.some((i) => i.code === 'menu-overflow' || i.code === 'play-overflow'));
        af('04-no-scroll', '全屏后不可滚动（23 视口菜单 + 游玩均无滚动溢出）', matrix.length > 0 && bad.length === 0, bad.length ? bad.map((m) => m.name).join(',') : `${matrix.length}/${matrix.length} scrollW/H ≤ viewport`);
      }
      // 05 no-zoom-no-select
      {
        const r = await page.evalJson(`(() => { ${RECT_FN}
          const vp = document.querySelector('meta[name="viewport"]')?.content ?? '';
          const app = document.getElementById('app'), body = document.body, de = document.documentElement;
          const csApp = getComputedStyle(app), csBody = getComputedStyle(body), csHtml = getComputedStyle(de);
          const ev1 = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.body.dispatchEvent(ev1);
          let ev2 = null; try { ev2 = new Event('gesturestart', { bubbles: true, cancelable: true }); document.body.dispatchEvent(ev2); } catch (e) {}
          return { vp, userSelectNone: [csApp, csBody, csHtml].some((c) => c.userSelect === 'none' || c.webkitUserSelect === 'none'), touchAction: [csHtml.touchAction, csBody.touchAction, csApp.touchAction], ctxPrevented: ev1.defaultPrevented, gesturePrevented: ev2 ? ev2.defaultPrevented : null, overscroll: [csHtml.overscrollBehavior, csBody.overscrollBehavior] };
        })()`);
        const issues = [];
        if (!(/user-scalable=no/.test(r.vp) && /maximum-scale=1/.test(r.vp) && /viewport-fit=cover/.test(r.vp))) issues.push('viewport:' + r.vp);
        if (!r.userSelectNone) issues.push('user-select');
        if (!r.ctxPrevented) issues.push('contextmenu');
        if (r.gesturePrevented === false) issues.push('gesturestart');
        af('05-no-zoom-no-select', '禁双击缩放 / 长按选中 / 右键菜单 / 双指手势（viewport-fit=cover + user-scalable=no + user-select:none + preventDefault）', issues.length === 0, issues.length ? JSON.stringify({ issues, r }) : `viewport ok, touchAction=${JSON.stringify(r.touchAction)}`);
      }
      // 06 safe-area
      {
        const bad = safeResults.filter((r) => r.issues.length > 0);
        af('06-safe-area', '安全区（刘海/圆角/手势条/横屏双耳）HUD 与控件内缩 + FrameBox 内缩（3 档）', safeResults.length > 0 && bad.length === 0, bad.length ? bad.map((r) => `${r.name}[${r.issues.map((i) => i.code).join('|')}]`).join(' ; ') : `${safeResults.length}/${safeResults.length} profiles ok`);
      }
      // 07 back-pause
      {
        const issues = [];
        await resetMedia();
        await setMetrics(390, 844, 2);
        await goto();
        await startRun('level', { level: 0 }, 460);
        const url0 = await page.evaluate('location.pathname + location.search');
        const hist0 = await page.evaluate('history.length');
        await page.evaluate('history.back()');
        await sleep(620);
        const s1 = await page.evalJson("({ phase: document.getElementById('app').dataset.phase, url: location.pathname + location.search, pauseOpen: document.getElementById('sheet').hidden === false && document.getElementById('sheet').dataset.kind === 'pause' })");
        if (s1.phase !== 'paused') issues.push('back#1 phase=' + s1.phase);
        if (!s1.pauseOpen) issues.push('pause-ui');
        if (s1.url !== url0) issues.push('navigated:' + s1.url);
        await page.evaluate('history.back()');
        await sleep(600);
        const s2 = await page.evalJson("({ phase: document.getElementById('app').dataset.phase, url: location.pathname + location.search, hist: history.length })");
        if (s2.phase !== 'playing') issues.push('back#2 phase=' + s2.phase);
        if (s2.url !== url0) issues.push('navigated#2:' + s2.url);
        await toMenu();
        af('07-back-pause', '返回键/返回手势：游玩中 → 暂停，再按 → 继续，不离开页面', issues.length === 0, issues.length ? JSON.stringify(issues) : `history ${hist0}→${s2.hist}, phase playing→paused→playing`);
      }
      // 08 visibility-pause (游玩中：计时暂停冻结)
      {
        const issues = [];
        await resetMedia();
        await setMetrics(390, 844, 2);
        await goto();
        await startRun('level', { level: 0 }, 420);
        const frozen = await page.evalJson(`(async () => {
          const app = document.getElementById('app');
          const prev = { phase: app.dataset.phase, timeMs: window.__sokoban.getState().timeMs };
          Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
          document.dispatchEvent(new Event('visibilitychange'));
          await new Promise((r) => setTimeout(r, 260));
          const hidden = { phase: app.dataset.phase, timeMs: window.__sokoban.getState().timeMs };
          await new Promise((r) => setTimeout(r, 800));
          const later = { phase: app.dataset.phase, timeMs: window.__sokoban.getState().timeMs };
          Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
          document.dispatchEvent(new Event('visibilitychange'));
          await new Promise((r) => setTimeout(r, 380));
          const back = { phase: app.dataset.phase, sheetOpen: document.getElementById('sheet').hidden === false, kind: document.getElementById('sheet').dataset.kind };
          return { prev, hidden, later, back };
        })()`, { awaitPromise: true });
        if (!(frozen.hidden.phase === 'paused' && frozen.later.phase === 'paused')) issues.push('not-paused:' + JSON.stringify(frozen));
        if (Math.abs(frozen.later.timeMs - frozen.hidden.timeMs) > 30) issues.push(`timer-not-frozen ${frozen.hidden.timeMs}→${frozen.later.timeMs}`);
        if (frozen.back.phase !== 'paused') issues.push('auto-resumed:' + frozen.back.phase);
        await page.evaluate('window.__sokoban.resume()');
        await sleep(350);
        const resumed = await page.evaluate("document.getElementById('app').dataset.phase");
        if (resumed !== 'playing') issues.push('resume:' + resumed);
        await toMenu();
        af('08-visibility-pause', '切后台/切标签自动暂停且计时冻结，回前台不自动续玩，手动继续可恢复', issues.length === 0, issues.length ? JSON.stringify(issues) : `timeMs 冻结 ${frozen.hidden.timeMs.toFixed(0)}→${frozen.later.timeMs.toFixed(0)}，手动 resume → ${resumed}`);
      }
      // 09 wakelock & haptics
      {
        const issues = [];
        const wlShim = await page.s('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { window.__wl = { req: 0, rel: 0 }; try { Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: () => { window.__wl.req += 1; return Promise.resolve({ released: false, release() { window.__wl.rel += 1; this.released = true; return Promise.resolve(); }, addEventListener() {} }); } } }); } catch (e) {} })();` });
        await resetMedia();
        await setMetrics(390, 844, 2);
        await goto();
        const h0 = await page.evalJson('window.__sokoban.hapticLog().length');
        await page.evaluate('window.__sokoban.setHaptics(true)');
        await startRun('level', { level: 0 }, 360);
        await page.evaluate('window.__sokoban.autoInput(true)');
        await page.waitFor('window.__sokoban.getState().moves > 0', 9000, 'haptic move').catch(() => undefined);
        await sleep(320);
        const h1 = await page.evalJson('window.__sokoban.hapticLog().length');
        const wl1 = await page.evalJson('({ ...window.__wl })');
        await page.evaluate('window.__sokoban.pause()');
        await sleep(520);
        const wl2 = await page.evalJson('({ ...window.__wl })');
        await page.evaluate('window.__sokoban.autoInput(false)');
        await page.evaluate('window.__sokoban.setHaptics(false)');
        await toMenu();
        await startRun('level', { level: 1 }, 300);
        const h2a = await page.evalJson('window.__sokoban.hapticLog().length');
        await page.evaluate('window.__sokoban.autoInput(true)');
        await page.waitFor('window.__sokoban.getState().moves > 0', 9000, 'no haptic move').catch(() => undefined);
        await sleep(280);
        const h2 = await page.evalJson('window.__sokoban.hapticLog().length');
        await page.evaluate('window.__sokoban.autoInput(false)');
        await page.s('Page.removeScriptToEvaluateOnNewDocument', { identifier: wlShim.identifier }).catch(() => undefined);
        await toMenu();
        if (!(h1 > h0)) issues.push(`haptic-on ${h0}→${h1}`);
        if (!(h2 === h2a)) issues.push(`haptic-off ${h2a}→${h2}`);
        if (!(wl1.req >= 1)) issues.push(`wakelock-req ${wl1.req}`);
        if (!(wl2.rel >= 1)) issues.push(`wakelock-rel ${wl2.rel}`);
        af('09-wakelock-haptics', '游玩时申请屏幕常亮、暂停释放；震动随设置开关（关后不再触发）', issues.length === 0, issues.length ? JSON.stringify(issues) : `wakeLock req=${wl1.req} rel=${wl2.rel}; haptic ${h0}→${h1}（关后 ${h2a}→${h2}）`);
      }
      // 10 offline-pwa
      {
        const issues = [];
        await resetMedia();
        await setMetrics(390, 844, 2);
        await page.navigate(`${url}?governor=0`);
        await page.waitFor("window.__sokoban && window.__sokoban.ready === true", 60000, 'real-path ready');
        await page.waitFor("document.getElementById('app')?.dataset.sw === '1'", 15000, 'sw registered').catch(() => undefined);
        await sleep(700);
        const sw = await page.evalJson("(async () => { const keys = await caches.keys(); let count = 0; const k = keys.find((x) => x.startsWith('sokoban3d-')); if (k) { const c = await caches.open(k); count = (await c.keys()).length; } return { sw: document.getElementById('app')?.dataset.sw, controller: !!navigator.serviceWorker.controller, key: k ?? null, count }; })()", { awaitPromise: true });
        if (!(sw.sw === '1' && sw.controller && sw.key === `sokoban3d-v${appVersion}` && sw.count >= 63)) issues.push(JSON.stringify(sw));
        af('10-offline-pwa', 'SW 注册 + 全量预缓存 + 接管页面（完整断网实测见 npm run smoke:sokoban3d:pwa）', issues.length === 0, issues.length ? JSON.stringify(issues) : `cache=${sw.key} entries=${sw.count} controller=${sw.controller}`);
      }
      // 11 touch-targets
      {
        const issues = [];
        const tiny = matrix.flatMap((m) => m.issues.filter((i) => i.code === 'menu-tiny-touch' || i.code === 'pause-btn' || i.code === 'dock' || i.code === 'dpad' || i.code === 'menu-lvl-touch').map((i) => `${m.name}:${i.code}:${i.detail}`));
        if (tiny.length > 0) issues.push(...tiny.slice(0, 4));
        const sheetResults = [];
        for (const vp of SHEET_VIEWPORTS) {
          await setMetrics(vp.w, vp.h, 2);
          await goto();
          await page.evaluate("window.__sokoban.openSheet('settings')");
          await sleep(440);
          const sh = await page.evalJson("(() => { const sheet = document.getElementById('sheet'); const card = sheet?.querySelector('.hop-sheet-card'); if (!sheet || sheet.hidden || sheet.dataset.kind !== 'settings' || !card) return { count: 0, tiny: [], out: ['no-open-sheet'] }; const els = [...card.querySelectorAll('button')].filter((el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; }); const rects = els.map((el) => { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = el.getBoundingClientRect(); return { label: (el.id || el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 14), w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y), r: Math.round(r.right), b: Math.round(r.bottom) }; }); return { count: rects.length, tiny: rects.filter((r) => Math.min(r.w, r.h) < 44).map((r) => r.label + ':' + r.w + 'x' + r.h), out: rects.filter((r) => r.x < -1 || r.r > innerWidth + 1 || r.y < -1 || r.b > innerHeight + 1).map((r) => r.label) }; })()");
          sheetResults.push({ vp: vp.name, ...sh });
          if (sh.count < 3) issues.push(`${vp.name}: too few buttons ${sh.count}`);
          if (sh.tiny.length > 0) issues.push(`${vp.name}: tiny ${sh.tiny.slice(0, 3).join(',')}`);
          if (sh.out.length > 0) issues.push(`${vp.name}: out ${sh.out.slice(0, 3).join(',')}`);
          await page.evaluate('window.__sokoban.closeSheet()');
          await sleep(220);
        }
        af('11-touch-targets', '主控件 ≥44px 且在视口内（23 视口菜单模式卡/页脚 + HUD 暂停键 + 底部四键工具条 + D-pad 四向键（≥42px）+ 5 视口设置面板；关卡条 24 格：格高 ≥44，格宽 ≥36 / 500px 以下 ≥32 / 375px 以下 ≥28；设置面板逐项滚动到可见后量尺寸）', issues.length === 0, issues.length ? JSON.stringify(issues.slice(0, 4)) : `23 视口 ok；设置面板按钮数 ${sheetResults.map((r) => r.count).join('/')}`);
      }
      // 12 splash-load
      {
        await resetMedia();
        await setMetrics(390, 844, 2);
        const t0 = Date.now();
        await page.navigate(probeUrl);
        await page.waitFor("window.__sokoban && window.__sokoban.ready === true && document.getElementById('app')?.dataset.ready === '1'", 30000, 'splash ready');
        const loadMs = Date.now() - t0;
        await sleep(900);
        const p = await page.evalJson("({ bootGone: !document.getElementById('boot'), errors: [...window.__sokoban.errors], version: window.__sokoban.version })");
        const indexHtml = readFileSync(join(distDir, 'index.html'), 'utf8');
        const hasBoot = /id="boot"/.test(indexHtml) && /splash-portrait\.webp/.test(indexHtml) && /splash-landscape\.webp/.test(indexHtml);
        const ok = hasBoot && p.bootGone && p.errors.length === 0 && p.version === appVersion && loadMs <= 3000;
        af('12-splash-load', '启动屏（品牌 + 图标 + 进度条，横竖双图）首绘即现、就绪后移除、首屏 ≤3.0s', ok, `bootInHtml=${hasBoot} bootGone=${p.bootGone} loadMs=${loadMs} version=${p.version}`);
      }
      // 13 reduced-motion
      {
        const issues = [];
        await setMetrics(390, 844, 2);
        await page.s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
        await goto();
        const rm = await page.evalJson("({ app: window.__sokoban.isReducedMotion(), mq: matchMedia('(prefers-reduced-motion: reduce)').matches })");
        if (!(rm.app === true && rm.mq === true)) issues.push(JSON.stringify(rm));
        await startRun('level', { level: 0 }, 420);
        const rmPlay = await page.evalJson("(() => { const H = window.__sokoban; const h = H.hint(); const r = h ? H.step(h.dir) : false; return { ok: r === true, moves: H.getState()?.moves ?? 0, phase: document.getElementById('app').dataset.phase }; })()");
        const moved = rmPlay.moves;
        const phase = rmPlay.phase;
        await sleep(650);
        const phaseLater = await page.evaluate("document.getElementById('app').dataset.phase");
        if (!(phase === 'playing' && phaseLater === 'playing' && rmPlay.ok && moved > 0)) issues.push(`play phase=${phase}->${phaseLater} moves=${moved}`);
        await resetMedia();
        await toMenu();
        af('13-reduced-motion', 'prefers-reduced-motion: reduce 生效且仍可正常游玩', issues.length === 0, issues.length ? JSON.stringify(issues) : `reducedMotion=true, moves=${moved}`);
      }
      // 14 full run e2e via real UI buttons
      {
        const issues = [];
        await resetMedia();
        await setMetrics(390, 844, 2);
        await goto();
        const steps = [];
        await page.evaluate("document.querySelector('.sb-mode-level')?.click()");
        try {
          await page.waitFor("['countdown','playing'].includes(document.getElementById('app').dataset.phase)", 4000, 'level start');
          if ((await page.evaluate("document.getElementById('app').dataset.phase")) === 'countdown') await page.evaluate('window.__sokoban.skipCountdown()');
          await page.waitFor("window.__sokoban.getState()?.phase === 'playing'", 4000, 'level playing');
          steps.push('levelCard→playing');
        } catch (e) { issues.push('level-start'); }
        // D-pad 真实点按一步（方向取 hint().dir，避开墙与箱子）
        const beforeTap = await page.evaluate('window.__sokoban.getState().moves');
        const tapDir = await page.evaluate('window.__sokoban.hint()?.dir ?? -1');
        if (tapDir >= 0) await page.evaluate(`document.querySelector('#dpad [data-dir="${tapDir}"]')?.click()`);
        await sleep(320);
        const afterTap = await page.evaluate('window.__sokoban.getState().moves');
        if (tapDir >= 0 && afterTap === beforeTap + 1) steps.push('dpadTap→moved'); else issues.push(`dpad-tap dir=${tapDir} ${beforeTap}→${afterTap}`);
        await page.evaluate('window.__sokoban.autoInput(true)');
        let scoreBefore = 0;
        let phaseBefore = 'playing';
        for (let i = 0; i < 20; i += 1) {
          await sleep(380);
          const cur = await page.evalJson("({ score: window.__sokoban.getState()?.score ?? 0, phase: document.getElementById('app').dataset.phase })");
          scoreBefore = cur.score;
          phaseBefore = cur.phase;
          if (phaseBefore === 'result') break;
        }
        await page.evaluate('window.__sokoban.autoInput(false)');
        if (phaseBefore === 'result' && scoreBefore > 0) steps.push('autoPush→clear'); else issues.push(`auto-clear phase=${phaseBefore} score=${scoreBefore}`);
        await sleep(260);
        if ((await page.evaluate("document.getElementById('app').dataset.phase")) === 'result') {
          await page.evaluate("document.querySelector('#sheet [data-action=next]')?.click()");
          await sleep(320);
          if ((await page.evaluate("document.getElementById('app').dataset.phase")) === 'countdown') await page.evaluate('window.__sokoban.skipCountdown()');
          await page.waitFor("window.__sokoban.getState()?.phase === 'playing' && window.__sokoban.level() === 1", 4000, 'next level playing').then(() => steps.push('nextBtn→level2')).catch(() => issues.push('next-btn'));
        } else issues.push('result-sheet');
        await page.evaluate("document.getElementById('hud-pause')?.click()");
        await sleep(400);
        const p1 = await page.evaluate("document.getElementById('app').dataset.phase === 'paused' && document.getElementById('sheet').dataset.kind === 'pause'");
        if (p1) steps.push('pauseBtn→paused'); else issues.push('pause-btn');
        await page.evaluate("document.querySelector('#sheet [data-action=resume]')?.click()");
        await sleep(400);
        const p2 = await page.evaluate("document.getElementById('app').dataset.phase === 'playing' && document.getElementById('sheet').hidden === true");
        if (p2) steps.push('resumeBtn→playing'); else issues.push('resume-btn');
        await page.evaluate("document.getElementById('hud-pause')?.click()");
        await sleep(360);
        await page.evaluate("document.querySelector('#sheet [data-action=menu]')?.click()");
        await sleep(480);
        const p3 = await page.evaluate("document.getElementById('app').dataset.phase === 'menu' && document.getElementById('menu').hidden === false");
        if (p3) steps.push('pauseMenuBtn→menu'); else issues.push('menu-btn');
        // 限步挑战 → 强制步数耗尽 → 结算 → 再来一局
        await page.evaluate("document.querySelector('.sb-mode-moves')?.click()");
        try {
          await page.waitFor("['countdown','playing'].includes(document.getElementById('app').dataset.phase)", 4000, 'moves start');
          if ((await page.evaluate("document.getElementById('app').dataset.phase")) === 'countdown') await page.evaluate('window.__sokoban.skipCountdown()');
          await page.waitFor("window.__sokoban.getState()?.phase === 'playing'", 4000, 'moves playing');
          steps.push('movesCard→playing');
        } catch (e) { issues.push('moves-start'); }
        await page.evaluate("window.__sokoban.forceFinish('moves')");
        await sleep(520);
        const p4 = await page.evaluate("document.getElementById('app').dataset.phase === 'result' && document.getElementById('sheet').hidden === false && document.getElementById('sheet').dataset.kind === 'result'");
        if (p4) steps.push('finish→result'); else issues.push('result-panel');
        await page.evaluate("document.querySelector('#sheet [data-action=restart]')?.click()");
        try {
          await page.waitFor("['countdown','playing'].includes(document.getElementById('app').dataset.phase)", 4000, 'retry start');
          if ((await page.evaluate("document.getElementById('app').dataset.phase")) === 'countdown') await page.evaluate('window.__sokoban.skipCountdown()');
          await page.waitFor("window.__sokoban.getState()?.phase === 'playing'", 4000, 'retry playing');
          steps.push('resultRetry→playing');
        } catch (e) { issues.push('result-retry'); }
        const retryState = await page.evalJson("({ moves: window.__sokoban.getState()?.moves, mode: window.__sokoban.getState()?.mode, budget: window.__sokoban.getState()?.budget })");
        if (!(retryState.moves === 0 && retryState.mode === 'moves' && retryState.budget > 0)) issues.push('retry-state:' + JSON.stringify(retryState));
        await page.evaluate("document.getElementById('hud-pause')?.click()");
        await sleep(360);
        await page.evaluate("document.querySelector('#sheet [data-action=menu]')?.click()");
        await sleep(420);
        const p5 = await page.evaluate("document.getElementById('app').dataset.phase === 'menu'");
        if (p5) steps.push('finalMenuBtn→menu'); else issues.push('final-menu');
        af('14-fullscreen-run-e2e', '真实 UI 按钮一局 e2e：关卡卡 → 倒计时跳过 → D-pad 走一步 → 自动托管通关 → 下一关 → 暂停 → 继续 → 暂停 → 主菜单 → 限步卡 → 失败结算 → 再来一局 → 主菜单', issues.length === 0, issues.length ? JSON.stringify({ issues, steps }) : `score=${scoreBefore} steps=${steps.join('→')}`);
      }
    }

    // =====================================================================
    // E. runtime
    // =====================================================================
    const appErrors = await page.evalJson('[...(window.__sokoban?.errors ?? [])]').catch(() => []);
    check('runtime', '零未捕获异常 / 零应用错误 / 零控制台错误（白名单：全屏 API 与自动播放策略）', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.logErrors.length === 0 && appErrors.length === 0, `exceptions=${page.exceptions.length} consoleErrors=${page.consoleErrors.length} logErrors=${page.logErrors.length} appErrors=${appErrors.length} allowed=${page.allowedConsole.length}${page.exceptions.length ? ' → ' + JSON.stringify(page.exceptions.slice(0, 2)) : ''}${page.consoleErrors.length ? ' → ' + JSON.stringify(page.consoleErrors.slice(0, 2)) : ''}`);

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'sokoban3d-adapt',
      version: appVersion,
      browser: await conn.send('Browser.getVersion').then((v) => v.product).catch(() => null),
      ok: failed === 0,
      passed,
      total: checks.length,
      matrix,
      safeProfiles: safeResults,
      probes,
      appFeel,
      checks,
      runtime: { exceptions: page.exceptions, consoleErrors: page.consoleErrors, logErrors: page.logErrors, appErrors, allowedConsole: page.allowedConsole },
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-sokoban3d-adapt.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[sokoban3d-adapt] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[sokoban3d-adapt] FATAL', error?.stack ?? error);
  process.exit(1);
});