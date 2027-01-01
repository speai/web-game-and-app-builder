#!/usr/bin/env node
// 0.16.0 补齐：旗舰 05 hop-platform（高空跳台）多视口 / 安全区 / 3D 取景适配验收（npm run adapt:hop-platform）
// 说明：0.10.0 起 package.json 引用本脚本但文件缺失，0.16.0 屏幕适配专项补齐。
// 1) 23 个视口（直屏 / 宽屏 / 折叠屏 / 小平板 / 大平板 / 横屏）：主菜单态逐一检查 vfit=ok、无滚动溢出、菜单与模式卡完整在视口内且触控 ≥ 44px
// 2) 5 个关键视口游玩态：3D 取景 frame.ok、vfit=ok、HUD 与左/右/跳三键在视口内且 ≥ 44px、无滚动溢出
// 3) 3 个刘海 / 圆角安全区档案：菜单与游玩控件让开安全区，3D 取景保持 ok
// 4) 全程零应用错误 / 零控制台错误
// 产出：docs/probes/<date>-hop-platform-adapt.json；全部通过退出码 0。
// 用法：node scripts/hop-platform-adapt.mjs [--no-build] [--timeout-ms=300000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 300000;
const appDir = join(root, 'apps', 'hop-platform');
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
const PLAY_VP = ['iphone-se-320x568', 'iphone-15-390x844', 'fold-inner-673x841', 'phone-land-844x390', 'ipad-pro129-land-1366x1024'];
const SAFE_PROFILES = [
  { name: 'safe-notch-390x844', w: 390, h: 844, top: 47, right: 0, bottom: 34, left: 0 },
  { name: 'safe-notch-844x390-land', w: 844, h: 390, top: 0, right: 47, bottom: 21, left: 47 },
  { name: 'safe-ipad-820x1180', w: 820, h: 1180, top: 24, right: 0, bottom: 20, left: 0 },
];

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[hop-platform-adapt] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[hop-platform-adapt] vite build apps/hop-platform …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/hop-platform/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-hop-platform-adapt-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[hop-platform-adapt] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?probe=1&capture=1&governor=0`);
    await page.waitFor("window.__hopPlatform && window.__hopPlatform.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    await sleep(800);

    const setVp = async (w, h, safe = null) => {
      await page.s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
      await page.evaluate(`(() => { const a = document.getElementById('app'); const s = ${JSON.stringify(safe)}; if (s) { a.style.setProperty('--safe-top', s.top + 'px'); a.style.setProperty('--safe-right', s.right + 'px'); a.style.setProperty('--safe-bottom', s.bottom + 'px'); a.style.setProperty('--safe-left', s.left + 'px'); } else { a.style.removeProperty('--safe-top'); a.style.removeProperty('--safe-right'); a.style.removeProperty('--safe-bottom'); a.style.removeProperty('--safe-left'); } window.dispatchEvent(new Event('resize')); })()`);
      await sleep(280);
    };

    const probe = (mode) => page.evalJson(`(() => {
      const H = window.__hopPlatform; const app = document.getElementById('app');
      const vw = window.innerWidth, vh = window.innerHeight, de = document.documentElement;
      const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
      const info = H.renderInfo();
      const menu = document.getElementById('menu');
      const menuVisible = !!menu && !menu.hidden;
      const modeCards = [...document.querySelectorAll('.hop-mode-card')].map(rect);
      const footBtns = [...document.querySelectorAll('.hop-menu-foot button')].map(rect);
      const touchBtns = [...document.querySelectorAll('[data-touch]')].map(rect);
      const pauseBtn = rect(document.querySelector('#hud-pause'));
      const controls = document.getElementById('controls');
      const ped = (r) => { const a = r.safe ?? r; return a && typeof a.x === 'number' ? { x: a.x, y: a.y, width: a.width, height: a.height } : null; };
      return {
        vw, vh, phase: app.dataset.phase, vfit: app.dataset.vfit ?? '', vframe: app.dataset.vframe ?? '',
        frameOk: info.frame?.ok === true, frameSafe: ped(info.frame ?? {}),
        calls: info.stats?.calls ?? 0, tris: info.stats?.triangles ?? 0,
        scrollW: de.scrollWidth, scrollH: de.scrollHeight, bodyScrollW: document.body.scrollWidth, bodyScrollH: document.body.scrollHeight,
        menuVisible, menuRect: menuVisible ? rect(menu) : null, modeCards, footBtns,
        controlsVisible: !!controls && !controls.hidden, touchBtns, pauseBtn,
        errors: [...H.errors],
      };
    })()`);

    const inVp = (r, vw, vh, min = 40) => !!r && r.l >= -1 && r.t >= -1 && r.r <= vw + 1 && r.b <= vh + 1 && r.w >= min && r.h >= min;
    const inSafe = (r, vw, vh, s) => !!r && r.l >= s.left - 1 && r.t >= s.top - 1 && r.r <= vw - s.right + 1 && r.b <= vh - s.bottom + 1;
    const noScroll = (p) => p.scrollW <= p.vw + 1 && p.bodyScrollW <= p.vw + 1 && p.scrollH <= p.vh + 1 && p.bodyScrollH <= p.vh + 1;

    // 1) 菜单：23 视口
    const matrix = [];
    const bad = [];
    for (const vp of VIEWPORTS) {
      await page.evaluate("window.__hopPlatform.toMenu()");
      await setVp(vp.w, vp.h);
      const p = await probe('menu');
      const cardsOk = p.modeCards.length >= 3 && p.modeCards.every((r) => inVp(r, vp.w, vp.h, 44));
      const footOk = p.footBtns.length >= 2 && p.footBtns.every((r) => inVp(r, vp.w, vp.h, 40));
      const menuOk = p.menuVisible && !!p.menuRect && p.menuRect.l >= -1 && p.menuRect.t >= -1 && p.menuRect.r <= vp.w + 1 && p.menuRect.b <= vp.h + 1;
      const ok = p.phase === 'menu' && p.vfit === 'ok' && p.frameOk && noScroll(p) && menuOk && cardsOk && footOk;
      matrix.push({ name: vp.name, w: vp.w, h: vp.h, ok, vfit: p.vfit, frameOk: p.frameOk, calls: p.calls, cards: p.modeCards.length });
      if (!ok) bad.push({ name: vp.name, vfit: p.vfit, frameOk: p.frameOk, scroll: [p.scrollW, p.scrollH, p.bodyScrollW, p.bodyScrollH], menuOk, cardsOk, footOk, menuRect: p.menuRect, modeCards: p.modeCards, footBtns: p.footBtns });
    }
    add('matrix', '23 视口 × hop-platform 主菜单：vfit=ok · 取景 ok · 无滚动溢出 · 菜单/模式卡/底栏按钮在视口内且触控 ≥ 44/40px', bad.length === 0, `ok=${matrix.filter((m) => m.ok).length}/${VIEWPORTS.length}${bad.length ? ' :: ' + JSON.stringify(bad.slice(0, 2)) : ''}`);

    // 2) 游玩态：5 个关键视口
    const play = [];
    const playBad = [];
    for (const name of PLAY_VP) {
      const vp = VIEWPORTS.find((v) => v.name === name);
      await page.evaluate("window.__hopPlatform.toMenu()");
      await setVp(vp.w, vp.h);
      await page.evaluate("window.__hopPlatform.start('level', { level: 0, skipCountdown: true })");
      await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 6000, 'playing');
      await sleep(450);
      const p = await probe('playing');
      const touchOk = p.touchBtns.length === 3 && p.touchBtns.every((r) => inVp(r, vp.w, vp.h, 44));
      const pauseOk = inVp(p.pauseBtn, vp.w, vp.h, 40);
      const ok = p.phase === 'playing' && p.vfit === 'ok' && p.frameOk && noScroll(p) && p.controlsVisible && touchOk && pauseOk;
      play.push({ name, w: vp.w, h: vp.h, ok, vfit: p.vfit, frameOk: p.frameOk, calls: p.calls, tris: p.tris });
      if (!ok) playBad.push({ name, phase: p.phase, vfit: p.vfit, frameOk: p.frameOk, scroll: [p.scrollW, p.scrollH], touchBtns: p.touchBtns, pauseBtn: p.pauseBtn, controlsVisible: p.controlsVisible });
    }
    add('play', '5 个关键视口游玩态：3D 取景 ok · vfit=ok · HUD 暂停键与左/右/跳三键在视口内且 ≥ 44px · 无滚动溢出', playBad.length === 0, `ok=${play.filter((p) => p.ok).length}/${PLAY_VP.length}${playBad.length ? ' :: ' + JSON.stringify(playBad.slice(0, 2)) : ''}`);

    // 3) 安全区档案：菜单 + 游玩
    const safeRows = [];
    const safeBad = [];
    for (const s of SAFE_PROFILES) {
      await page.evaluate("window.__hopPlatform.toMenu()");
      await setVp(s.w, s.h, s);
      const pm = await probe('menu');
      const cardsOk = pm.modeCards.length >= 3 && pm.modeCards.every((r) => inSafe(r, s.w, s.h, s));
      const footOk = pm.footBtns.length >= 2 && pm.footBtns.every((r) => inSafe(r, s.w, s.h, s));
      await page.evaluate("window.__hopPlatform.start('level', { level: 0, skipCountdown: true })");
      await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 6000, 'playing safe');
      await sleep(450);
      const pp = await probe('playing');
      const touchOk = pp.touchBtns.length === 3 && pp.touchBtns.every((r) => inSafe(r, s.w, s.h, s));
      const pauseOk = inSafe(pp.pauseBtn, s.w, s.h, s);
      const ok = pm.vfit === 'ok' && pm.frameOk && cardsOk && footOk && pp.vfit === 'ok' && pp.frameOk && touchOk && pauseOk && noScroll(pm) && noScroll(pp);
      safeRows.push({ name: s.name, ok, menuVfit: pm.vfit, playVfit: pp.vfit, cardsOk, footOk, touchOk, pauseOk });
      if (!ok) safeBad.push(safeRows[safeRows.length - 1]);
    }
    add('safe-area', '3 个安全区档案（刘海竖屏 / 刘海横屏 / iPad）：菜单模式卡与底栏、游玩左/右/跳键与暂停键让开安全区，取景仍 ok', safeBad.length === 0, `ok=${safeRows.filter((r) => r.ok).length}/${SAFE_PROFILES.length}${safeBad.length ? ' :: ' + JSON.stringify(safeBad) : ''}`);

    // 4) 画质三档 + 取景
    await page.evaluate("window.__hopPlatform.toMenu()");
    await setVp(390, 844, null);
    const quality = {};
    for (const q of ['ultra', 'high', 'smooth']) {
      await page.evaluate(`window.__hopPlatform.setQuality('${q}')`);
      await sleep(500);
      const p = await probe('menu');
      quality[q] = { quality: await page.evaluate("window.__hopPlatform.renderInfo().quality"), calls: p.calls, tris: p.tris, vfit: p.vfit, frameOk: p.frameOk };
    }
    const qOk = quality.ultra.vfit === 'ok' && quality.high.vfit === 'ok' && quality.smooth.vfit === 'ok' && quality.ultra.frameOk && quality.high.frameOk && quality.smooth.frameOk && quality.ultra.calls <= 140;
    add('probe-quality', '画质三档切换（ultra / high / smooth）取景仍 ok，ultra draw calls ≤ 140', qOk, JSON.stringify(quality));

    // 5) 错误
    const appErrors = await page.evaluate('window.__hopPlatform.errors.length');
    const pageErrors = [...page.exceptions, ...page.consoleErrors, ...page.logErrors, ...page.loadingFailed, ...page.httpErrors];
    add('errors', '全程零应用错误 / 零控制台错误 / 零网络失败', appErrors === 0 && pageErrors.length === 0, `H.errors=${appErrors} pageErrors=${pageErrors.length}${pageErrors.length ? ' :: ' + pageErrors.slice(0, 3).join(' | ') : ''}`);

    const ok = checks.every((c) => c.ok);
    const report = {
      suite: 'hop-platform-adapt',
      app: 'hop-platform',
      version: appVersion,
      date: stamp,
      ok,
      passed: checks.filter((c) => c.ok).length,
      total: checks.length,
      viewports: matrix,
      play,
      safeAreas: safeRows,
      quality,
      checks,
    };
    mkdirSync(probesDir, { recursive: true });
    writeFileSync(join(probesDir, `${stamp}-hop-platform-adapt.json`), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[hop-platform-adapt] ${ok ? 'PASS' : 'FAIL'} ${report.passed}/${report.total} → docs/probes/${stamp}-hop-platform-adapt.json`);
    if (!ok) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile).catch(() => {});
  }
}

main().catch((err) => {
  console.error('[hop-platform-adapt] fatal:', err?.stack ?? err);
  process.exit(1);
});