#!/usr/bin/env node
// 0.15.0 旗舰 09 cube-turn（方块转面 / Cube Turn 3D）多视口 / 安全区 / 3D 探针 / App 手感适配验收（npm run adapt:cube-turn）
// 1) 23 个视口（直屏 / 宽屏 / 折叠屏 / 小平板 / 大平板 / 横屏）：主菜单与游玩态逐一切换，检查
//    vfit=ok · 取景包围盒落在画布内 · 主菜单不出血 · 无横竖滚动溢出 · 六面键 / 工具键 / HUD 胶囊不越界且触控尺寸达标
// 2) 3 个刘海 / 圆角安全区档案（--safe-top/right/bottom/left）：取景与 HUD / Dock 让开安全区
// 3) 3D 探针：菜单 / 游玩 / 三展台主题取景、draw calls 预算、提示亮环 + 射线拾取、画质档位切换
// 4) App 手感：减少动效偏好、触感日志、视口 meta、user-select、contextmenu、全屏 / 音频状态、通关纪录写入
// 产出：docs/probes/<date>-cube-turn-adapt.json；全部通过退出码 0。
// 用法：node scripts/cube-turn-adapt.mjs [--no-build] [--timeout-ms=300000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 300000;
const appDir = join(root, 'apps', 'cube-turn');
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
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[cube-turn-adapt] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[cube-turn-adapt] vite build apps/cube-turn …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/cube-turn/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-cube-turn-adapt-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[cube-turn-adapt] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?probe=1&capture=1&governor=0`);
    await page.waitFor("window.__cubeTurn && window.__cubeTurn.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(900);

    const setVp = async (w, h, safe = null) => {
      await page.s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
      await page.evaluate(`(() => { const a = document.getElementById('app'); const s = ${JSON.stringify(safe)}; if (s) { a.style.setProperty('--safe-top', s.top + 'px'); a.style.setProperty('--safe-right', s.right + 'px'); a.style.setProperty('--safe-bottom', s.bottom + 'px'); a.style.setProperty('--safe-left', s.left + 'px'); } else { a.style.removeProperty('--safe-top'); a.style.removeProperty('--safe-right'); a.style.removeProperty('--safe-bottom'); a.style.removeProperty('--safe-left'); } window.dispatchEvent(new Event('resize')); })()`);
      await sleep(280);
    };

    const probe = (mode) => page.evalJson(`(() => {
      const H = window.__cubeTurn; const app = document.getElementById('app');
      const vw = window.innerWidth, vh = window.innerHeight;
      const de = document.documentElement;
      const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
      const info = H.info(); const frame = H.frameReport();
      const inVp = (r) => !!r && r.l >= -1 && r.t >= -1 && r.r <= vw + 1 && r.b <= vh + 1 && r.w > 0 && r.h > 0;
      const hudOn = ${JSON.stringify(mode)} === 'play';
      const menuEl = document.getElementById('menu');
      const menuR = rect(menuEl);
      const cards = [...document.querySelectorAll('.ct-menu [data-action="start"]')].map(rect);
      const themes = [...document.querySelectorAll('.ct-menu [data-action="set-theme"]')].map(rect);
      const hud = hudOn ? rect(document.getElementById('hud')) : null;
      const pills = hudOn ? ['#hud-pause', '#hud-level', '#hud-goal'].map((s) => rect(document.querySelector(s))) : [];
      const dock = hudOn ? rect(document.getElementById('controls')) : null;
      const faces = hudOn ? [...document.querySelectorAll('#controls .ct-face')].map(rect) : [];
      const tools = hudOn ? [...document.querySelectorAll('#controls .ct-tools .m3-dock-btn')].map(rect) : [];
      const menuOk = ${JSON.stringify(mode)} === 'menu' ? (menuEl.hidden === false && inVp(menuR) && cards.length === 3 && cards.every((r) => inVp(r) && r.w >= 72 && r.h >= 44) && themes.length === 3 && themes.every((r) => inVp(r) && r.w >= 44 && r.h >= 40)) : true;
      return {
        vw, vh, phase: app.dataset.phase, vfit: app.dataset.vfit, frame,
        calls: info.calls, tris: info.triangles,
        dist: info.distance, az: info.azDeg, el: info.elevationDeg, iw: info.viewW, ih: info.viewH,
        scrollW: de.scrollWidth, scrollH: de.scrollHeight, bodyScrollW: document.body.scrollWidth, bodyScrollH: document.body.scrollHeight,
        menuOk, menuR, cards, themes, hud, pills, dock, faces, tools,
        inVp: { dock: inVp(dock), hud: inVp(hud), pills: pills.length === 3 && pills.every(inVp), faces: faces.length === 6 && faces.every(inVp), tools: tools.length === 3 && tools.every(inVp) },
        errors: [...H.errors],
      };
    })()`);

    // 1) 23 视口 × 菜单 / 游玩
    const matrix = [];
    for (const vp of VIEWPORTS) {
      await setVp(vp.w, vp.h);
      if ((await page.evaluate('window.__cubeTurn.phase()')) !== 'menu') {
        await page.evaluate('window.__cubeTurn.menu()');
        await sleep(300);
      }
      const m = await probe('menu');
      await page.evaluate("window.__cubeTurn.start('timed', { skipCountdown: true, seed: 7 }); window.__cubeTurn.finishScramble();");
      await sleep(420);
      const p = await probe('play');
      const row = { name: vp.name, w: vp.w, h: vp.h, menu: m, play: p };
      matrix.push(row);
      const vpOk = (x) => x.vfit === 'ok' && x.frame?.ok === true;
      const noScroll = (x) => x.scrollW <= x.vw + 1 && x.scrollH <= x.vh + 1 && x.bodyScrollW <= x.vw + 1 && x.bodyScrollH <= x.vh + 1;
      const minFace = vp.h <= 430 && vp.w > vp.h ? 32 : 36;
      const hudIn = p.inVp.dock && p.inVp.hud && p.inVp.pills && p.inVp.faces && p.faces.every((r) => r.w >= minFace && r.h >= minFace) && p.inVp.tools && p.tools.every((r) => r.w >= 44 && r.h >= 30);
      const ok = vpOk(m) && vpOk(p) && noScroll(m) && noScroll(p) && m.menuOk && hudIn && m.errors.length === 0 && p.errors.length === 0;
      add('vp', `${vp.name}（${vp.w}×${vp.h}）菜单 + 游玩双态：取景 ok / 菜单与 HUD / Dock 不越界 / 无滚动溢出 / 触控尺寸达标`, ok, `menu vfit=${m.vfit} frame=${m.frame?.ok} fill=${m.frame?.fill} safe=${JSON.stringify(m.frame?.safe)} band=${JSON.stringify(m.frame?.band)} dist=${m.dist} az=${m.az} el=${m.el} iw=${m.iw} ih=${m.ih} menuOk=${m.menuOk} cards=${JSON.stringify(m.cards?.map((c) => [c.l, c.t, c.w, c.h]))} themes=${JSON.stringify(m.themes?.map((c) => [c.w, c.h]))} play vfit=${p.vfit} frame=${p.frame?.ok} fill=${p.frame?.fill} safe=${JSON.stringify(p.frame?.safe)} calls=${p.calls} inVp=${JSON.stringify(p.inVp)} faces=${JSON.stringify(p.faces?.map((c) => [c.w, c.h]))}`);
    }
    add('vp', '23 个视口矩阵：全部取景 ok 且无滚动溢出（含横屏 320 高、折叠屏、大平板 1366×1024）', matrix.every((r) => r.menu.vfit === 'ok' && r.play.vfit === 'ok' && r.menu.frame?.ok === true && r.play.frame?.ok === true && r.menu.scrollW <= r.menu.vw + 1 && r.play.scrollW <= r.play.vw + 1), `viewports=${matrix.length}`);

    // 2) 安全区档案（刘海 / 圆角）
    for (const sp of SAFE_PROFILES) {
      await setVp(sp.w, sp.h, sp);
      if ((await page.evaluate('window.__cubeTurn.phase()')) !== 'menu') {
        await page.evaluate('window.__cubeTurn.menu()');
        await sleep(300);
      }
      const m = await probe('menu');
      await page.evaluate("window.__cubeTurn.start('timed', { skipCountdown: true, seed: 7 }); window.__cubeTurn.finishScramble();");
      await sleep(420);
      const p = await probe('play');
      const insets = await page.evaluate('window.__cubeTurn.info().insets');
      const topMin = Math.min(...p.pills.map((r) => r.t));
      const safeOk = p.frame?.ok === true && p.inVp.dock && p.inVp.pills && p.hud.t >= sp.top - 1 && p.dock.b <= sp.h - sp.bottom + 1 && topMin >= sp.top - 1 && p.frame.safe.y >= sp.top - 1 && p.frame.safe.y + p.frame.safe.height <= sp.h - sp.bottom + 1;
      add('safe', `${sp.name}：HUD 与取景让开安全区（top=${sp.top} bottom=${sp.bottom}），frame.ok 且 HUD / Dock 都在安全区内`, m.vfit === 'ok' && safeOk, `insets=${JSON.stringify(insets)} safe=${JSON.stringify(p.frame?.safe)} hud=${JSON.stringify(p.hud)} dock=${JSON.stringify(p.dock)}`);
    }
    await setVp(390, 844, null);

    // 3) 3D 探针：菜单 / 游玩 / 三主题 / 提示 + 射线拾取 / 画质切换
    await page.evaluate('window.__cubeTurn.menu()');
    await sleep(380);
    const p3d = await page.evalJson(`(async () => {
      const H = window.__cubeTurn; const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const app = document.getElementById('app'); const out = {};
      out.menu = { vfit: app.dataset.vfit, frame: H.frameReport(), calls: H.stageStats().calls, tris: H.stageStats().triangles };
      H.setOptions({ quality: 'ultra' }); await sleep(500);
      H.start('timed', { skipCountdown: true, seed: 11 }); H.finishScramble(); await sleep(450);
      out.play = { vfit: app.dataset.vfit, frame: H.frameReport(), calls: H.stageStats().calls, tris: H.stageStats().triangles, quality: app.dataset.quality };
      out.themes = {};
      for (const th of ['wood', 'crystal', 'gold']) {
        H.setTheme(th); await sleep(380);
        const i = H.info();
        out.themes[th] = { theme: i.theme, ds: app.dataset.theme, vfit: app.dataset.vfit, frame: H.frameReport(), calls: H.stageStats().calls, tris: H.stageStats().triangles };
      }
      // 提示 + 射线拾取（默认机位可见 F / R / U 面中心贴纸）
      const mv = H.hint(); await sleep(220);
      const hint = { mv, face: H.info().hintFace };
      const pf = H.projectFace('F'); const r = H.canvasRect();
      const pickF = H.pickAt(pf.x + r.left, pf.y + r.top);
      const pickR = (() => { const q = H.projectFace('R'); return H.pickAt(q.x + r.left, q.y + r.top); })();
      const beforeTurn = H.getState().moves;
      H.turnMove(mv); H.finishAnimations(); await sleep(200);
      out.hint = { ...hint, pickF, pickR, beforeTurn, afterMoves: H.getState().moves, hintAfter: H.info().hintFace };
      // 画质档位
      H.setOptions({ quality: 'smooth' }); await sleep(520);
      out.smooth = { ds: app.dataset.quality, q: H.info().quality, calls: H.stageStats().calls };
      H.setOptions({ quality: 'ultra' }); await sleep(560);
      out.backUltra = { ds: app.dataset.quality, q: H.info().quality, calls: H.stageStats().calls, frame: H.frameReport(), vfit: app.dataset.vfit };
      return out;
    })()`, { awaitPromise: true });
    add('3d', '菜单 / 游玩双态取景：vfit=ok、frame.ok、魔方包围盒完整在画布内', p3d.menu.vfit === 'ok' && p3d.menu.frame?.ok === true && p3d.play.vfit === 'ok' && p3d.play.frame?.ok === true, `menu=${JSON.stringify(p3d.menu.frame?.safe)} play=${JSON.stringify(p3d.play.frame?.safe)}`);
    add('3d', '三展台主题（胡桃木 / 冰水晶 / 鎏金）：切主题后场景与 dataset 同步、取景 ok、draw calls ≤ 140', ['wood', 'crystal', 'gold'].every((k) => p3d.themes[k].theme === k && p3d.themes[k].ds === k && p3d.themes[k].vfit === 'ok' && p3d.themes[k].frame?.ok === true && p3d.themes[k].calls <= 140 && p3d.themes[k].tris >= 15000), JSON.stringify(Object.fromEntries(Object.entries(p3d.themes).map(([k, v]) => [k, { calls: v.calls, tris: v.tris, vfit: v.vfit }]))));
    add('3d', '提示亮环 + 沿提示走一步 + 射线拾取：hint 返回走法且 hintFace 亮环、走一步后提示清除；projectFace→pickAt 命中 F 与 R 面', !!p3d.hint.mv && !!p3d.hint.face && p3d.hint.afterMoves === p3d.hint.beforeTurn + 1 && p3d.hint.hintAfter === null && p3d.hint.pickF === 'F' && p3d.hint.pickR === 'R', JSON.stringify(p3d.hint));
    add('3d', '画质档位：ultra → smooth → ultra，dataset / info 档位同步、ultra 下 draw calls ≤ 140 且取景 ok', p3d.play.quality === 'ultra' && p3d.play.calls <= 140 && p3d.smooth.ds === 'smooth' && p3d.smooth.q === 'smooth' && p3d.backUltra.ds === 'ultra' && p3d.backUltra.q === 'ultra' && p3d.backUltra.calls <= 140 && p3d.backUltra.frame?.ok === true && p3d.backUltra.vfit === 'ok', `ultra=${p3d.play.calls} smooth=${p3d.smooth.calls} backUltra=${p3d.backUltra.calls}`);

    // 4) App 手感：减少动效 / 触感 / 视口 meta / 禁止手势 / 纪录 / 音频与全屏
    const feel = await page.evalJson(`(async () => {
      const H = window.__cubeTurn; const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const out = {}; const app = document.getElementById('app');
      out.meta = document.querySelector('meta[name="viewport"]')?.content ?? '';
      out.userSelect = getComputedStyle(app).userSelect || getComputedStyle(app).webkitUserSelect || '';
      out.fns = { contextLost: typeof H.contextLost === 'function', fullscreen: typeof H.fullscreen === 'function', enterFullscreen: typeof H.enterFullscreen === 'function', audioState: typeof H.audioState === 'function' };
      let prevented = false; const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); app.dispatchEvent(ev); prevented = ev.defaultPrevented; out.ctxPrevented = prevented;
      let gPrevented = false; const ge = new Event('gesturestart', { bubbles: true, cancelable: true }); document.dispatchEvent(ge); gPrevented = ge.defaultPrevented; out.gesturePrevented = gPrevented;
      const before = H.hapticLog().length;
      H.turn('U', false); H.finishAnimations(); await sleep(160);
      out.haptics = { before, after: H.hapticLog().length };
      out.audio = H.audioState();
      H.forceFinish('solved'); await sleep(420);
      out.res = H.lastResult(); out.bests = H.bests();
      out.reduced = H.reducedMotion();
      return out;
    })()`, { awaitPromise: true });
    add('feel', '视口 meta（viewport-fit=cover + user-scalable=no + maximum-scale=1）/ user-select none / 禁用右键与双指缩放', /viewport-fit=cover/.test(feel.meta) && /user-scalable=no/.test(feel.meta) && /maximum-scale=1/.test(feel.meta) && /none/i.test(feel.userSelect) && feel.ctxPrevented === true && feel.gesturePrevented === true, JSON.stringify({ meta: feel.meta, userSelect: feel.userSelect, ctx: feel.ctxPrevented, gesture: feel.gesturePrevented }));
    add('feel', '触感反馈：真实转层写入 vibration 触感日志', feel.haptics.after > feel.haptics.before, JSON.stringify(feel.haptics));
    add('feel', '音频状态可读、全屏 / 上下文丢失 / 进入全屏 API 齐备', !!feel.audio && typeof feel.audio.unlocked === 'boolean' && Object.values(feel.fns).every(Boolean), JSON.stringify({ audio: feel.audio, fns: feel.fns }));
    add('feel', '通关结算写入本地最佳（forceFinish(solved) → lastResult.cleared 且 bests.timed.score 同步）', feel.res?.cleared === true && feel.res?.score > 0 && feel.bests?.timed?.score === feel.res?.score, JSON.stringify({ res: { cleared: feel.res?.cleared, score: feel.res?.score, rating: feel.res?.rating }, best: feel.bests?.timed }));

    // 减少动效偏好：通过 CDP 模拟 prefers-reduced-motion: reduce 并重载
    await page.evaluate('window.__cubeTurn.menu()');
    await sleep(260);
    await page.s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await page.s('Page.reload', {}, undefined, 60000);
    await page.waitFor("window.__cubeTurn && window.__cubeTurn.ready === true && document.getElementById('app')?.dataset.ready === '1'", 60000, 'reload reduced-motion');
    await sleep(700);
    const rm = await page.evalJson("(() => ({ reduced: window.__cubeTurn.reducedMotion(), phase: window.__cubeTurn.phase(), vfit: document.getElementById('app').dataset.vfit, errors: [...window.__cubeTurn.errors] }))()");
    await page.s('Emulation.setEmulatedMedia', { features: [] });
    add('feel', 'prefers-reduced-motion: reduce：应用识别并进入低动效模式，仍能正常就绪（主菜单 + 取景 ok）', rm.reduced === true && rm.phase === 'menu' && rm.vfit === 'ok' && rm.errors.length === 0, JSON.stringify(rm));

    const re = await page.evaluate('window.__cubeTurn.errors');
    const pageErrors = [...page.exceptions, ...page.consoleErrors, ...page.logErrors, ...page.loadingFailed, ...page.httpErrors];
    add('errors', '全程零应用错误 / 零控制台错误 / 零网络失败', re.length === 0 && pageErrors.length === 0, `H.errors=${re.length} pageErrors=${pageErrors.length}${pageErrors.length ? ' :: ' + pageErrors.slice(0, 3).join(' | ') : ''}`);

    const ok = checks.every((c) => c.ok);
    const report = { app: 'cube-turn', version: appVersion, date: stamp, ok, passed: checks.filter((c) => c.ok).length, total: checks.length, viewports: matrix.length, checks };
    mkdirSync(probesDir, { recursive: true });
    writeFileSync(join(probesDir, `${stamp}-cube-turn-adapt.json`), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[cube-turn-adapt] ${ok ? 'PASS' : 'FAIL'} ${report.passed}/${report.total} → docs/probes/${stamp}-cube-turn-adapt.json`);
    if (!ok) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile).catch(() => {});
  }
}

main().catch((err) => {
  console.error('[cube-turn-adapt] fatal:', err?.stack ?? err);
  process.exit(1);
});