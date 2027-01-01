#!/usr/bin/env node
// 0.13.0 旗舰 08 diorama（小岛沙盘 / Tiny Isle 3D）多视口 / 安全区 / 3D 探针 / App 手感适配验收（npm run adapt:diorama）
// 1) 23 个视口（直屏 / 宽屏 / 折叠屏 / 小平板 / 大平板 / 横屏）：主菜单与游玩态逐一切换，检查
//    vfit=ok · 取景包围盒落在安全区 · 无横竖滚动溢出 · 主操作按钮 ≥ 40px · 托盘四键 / 分类页签 / 天气键不越界
// 2) 3 个刘海 / 圆角安全区档案（--safe-top/right/bottom/left）：取景与 HUD 让开安全区
// 3) 3D 探针：菜单 / 游玩 / 拍照三态取景、postfx 开关、draw calls 预算、天气粒子、昼夜灯光
// 4) App 手感：减少动效偏好、触感日志、视口 meta、user-select、contextmenu、全屏 / 音频状态、保存与分享码回读
// 产出：docs/probes/<date>-diorama-adapt.json；全部通过退出码 0。
// 用法：node scripts/diorama-adapt.mjs [--no-build] [--timeout-ms=300000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 300000;
const appDir = join(root, 'apps', 'diorama');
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
  console.log(`[diorama-adapt] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[diorama-adapt] vite build apps/diorama …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/diorama/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-diorama-adapt-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[diorama-adapt] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?probe=1&capture=1&governor=0`);
    await page.waitFor("window.__diorama && window.__diorama.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    await sleep(900);

    const setVp = async (w, h, safe = null) => {
      await page.s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
      await page.evaluate(`(() => { const a = document.getElementById('app'); const s = ${JSON.stringify(safe)}; if (s) { a.style.setProperty('--safe-top', s.top + 'px'); a.style.setProperty('--safe-right', s.right + 'px'); a.style.setProperty('--safe-bottom', s.bottom + 'px'); a.style.setProperty('--safe-left', s.left + 'px'); } else { a.style.removeProperty('--safe-top'); a.style.removeProperty('--safe-right'); a.style.removeProperty('--safe-bottom'); a.style.removeProperty('--safe-left'); } window.dispatchEvent(new Event('resize')); })()`);
      await sleep(260);
    };

    const probe = (mode) => page.evalJson(`(() => {
      const H = window.__diorama; const app = document.getElementById('app');
      const vw = window.innerWidth, vh = window.innerHeight;
      const de = document.documentElement;
      const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
      const info = H.renderInfo();
      const hud = document.querySelector('.dio-hud');
      const hudOn = !!hud && hud.hidden === false;
      const dock = hudOn ? rect(document.querySelector('.dio-dock')) : null;
      const sky = hudOn ? rect(document.querySelector('.dio-skybar')) : null;
      const top = hudOn ? rect(document.querySelector('.dio-top')) : null;
      const tools = hudOn ? [...document.querySelectorAll('.dio-dock__tools .dio-tool')].map((b) => rect(b)) : [];
      const weather = hudOn ? [...document.querySelectorAll('.dio-weather [data-weather]')].map((b) => rect(b)) : [];
      const tabs = hudOn ? [...document.querySelectorAll('.dio-tabs [data-cat]')].map((b) => rect(b)) : [];
      const items = hudOn ? [...document.querySelectorAll('.dio-grid [data-item]')].map((b) => rect(b)) : [];
      const inVp = (r) => !!r && r.l >= -1 && r.t >= -1 && r.r <= vw + 1 && r.b <= vh + 1 && r.w > 0 && r.h > 0;
      const menuEl = document.querySelector('.dio-menu');
      const menuOk = ${JSON.stringify(mode)} === 'menu' ? (!!menuEl && menuEl.hidden === false && (() => { const r = menuEl.getBoundingClientRect(); return r.left >= -1 && r.right <= vw + 1 && r.top >= -1 && r.bottom <= vh + 1; })()) : true;
      return {
        vw, vh, phase: app.dataset.phase, vfit: app.dataset.vfit, frame: info.frame, calls: info.stats.calls, tris: info.stats.triangles,
        scrollW: de.scrollWidth, scrollH: de.scrollHeight, bodyScrollW: document.body.scrollWidth, bodyScrollH: document.body.scrollHeight,
        menuOk, dock, sky, top, tools, weather, tabs, items, inVp: { dock: inVp(dock), sky: inVp(sky), top: inVp(top) },
        menuRects: [...document.querySelectorAll('.dio-menu__cards .dio-card')].map(rect),
        errors: [...H.errors],
      };
    })()`);

    // 1) 23 视口 × 菜单 / 游玩
    const matrix = [];
    for (const vp of VIEWPORTS) {
      await setVp(vp.w, vp.h);
      if (await page.evaluate('window.__diorama.phase()') !== 'menu') {
        await page.evaluate('window.__diorama.toMenu()');
        await sleep(320);
      }
      const m = await probe('menu');
      await page.evaluate("window.__diorama.startFree({ seed: 20261028, size: 9, timeOfDay: 10, weather: 'clear' }); window.__diorama.setAutoCycle(false); window.__diorama.autoPlaceAll(8);");
      await sleep(520);
      const p = await probe('play');
      const row = { name: vp.name, w: vp.w, h: vp.h, menu: m, play: p };
      matrix.push(row);
      const vpOk = (x) => x.vfit === 'ok' && x.frame?.ok === true;
      const noScroll = (x) => x.scrollW <= x.vw + 1 && x.scrollH <= x.vh + 1 && x.bodyScrollW <= x.vw + 1 && x.bodyScrollH <= x.vh + 1;
      const hudIn = p.inVp.dock && p.inVp.sky && p.inVp.top && p.tools.length === 5 && p.tools.every((r) => r.w >= 40 && r.h >= 40) && p.weather.length === 4 && p.weather.every((r) => r.w >= 36 && r.h >= 36) && p.tabs.length === 3 && p.items.length >= 6 && p.items.every((r) => r.w >= 36 && r.h >= 40);
      const menuIn = m.menuOk && m.menuRects.length >= 3 && m.menuRects.every((r) => r.l >= -1 && r.r <= vp.w + 1 && r.w >= 60);
      const ok = vpOk(m) && vpOk(p) && noScroll(m) && noScroll(p) && menuIn && hudIn && m.errors.length === 0 && p.errors.length === 0;
      add('vp', `${vp.name}（${vp.w}×${vp.h}）菜单 + 游玩双态：取景 ok / 无滚动溢出 / 主按钮 ≥ 40px / 托盘与天气条不越界`, ok, `menu vfit=${m.vfit} frame=${m.frame?.ok} play vfit=${p.vfit} frame=${p.frame?.ok} calls=${p.calls} dock=${JSON.stringify(p.dock)} sky=${JSON.stringify(p.sky)}`);
    }
    add('vp', '23 个视口矩阵：全部取景 ok 且无滚动溢出（含横屏 320 高、折叠屏、大平板 1366×1024）', matrix.every((r) => r.menu.vfit === 'ok' && r.play.vfit === 'ok' && r.menu.frame?.ok === true && r.play.frame?.ok === true && r.menu.scrollW <= r.menu.vw + 1 && r.play.scrollW <= r.play.vw + 1), `viewports=${matrix.length}`);

    // 2) 安全区档案（刘海 / 圆角）
    for (const sp of SAFE_PROFILES) {
      await setVp(sp.w, sp.h, sp);
      if (await page.evaluate('window.__diorama.phase()') !== 'menu') {
        await page.evaluate('window.__diorama.toMenu()');
        await sleep(300);
      }
      const m = await probe('menu');
      await page.evaluate("window.__diorama.startFree({ seed: 20261028, size: 9, timeOfDay: 10, weather: 'clear' }); window.__diorama.setAutoCycle(false); window.__diorama.autoPlaceAll(6);");
      await sleep(520);
      const p = await probe('play');
      const insets = await page.evalJson('window.__diorama.insets()');
      const safeOk = p.frame?.ok === true && p.inVp.dock && p.inVp.sky && p.inVp.top && p.top.t >= sp.top - 1 && p.sky.t >= sp.top - 1 && p.dock.b <= sp.h - sp.bottom + 1 && p.frame.safe.y >= sp.top && p.frame.safe.y + p.frame.safe.height <= sp.h - sp.bottom;
      add('safe', `${sp.name}：HUD 与取景让开安全区（top=${sp.top} bottom=${sp.bottom}），frame.ok 且托盘 / 天空条 / 顶栏都在安全区内`, m.vfit === 'ok' && safeOk, `insets=${JSON.stringify(insets)} safe=${JSON.stringify(p.frame?.safe)} top=${JSON.stringify(p.top)} dock=${JSON.stringify(p.dock)}`);
    }
    await setVp(390, 844, null);

    // 3) 3D 探针：菜单 / 游玩 / 拍照、后处理、预算、天气粒子、昼夜
    await page.evaluate('window.__diorama.toMenu()');
    await sleep(420);
    const p3d = await page.evalJson(`(async () => {
      const H = window.__diorama; const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const out = {};
      out.menu = { vfit: document.getElementById('app').dataset.vfit, frame: H.renderInfo().frame, calls: H.stageStats().calls, postfx: H.stageStats().postfx, flags: H.stageStats().postfxState?.flags ?? null, attract: H.attract() };
      H.setQuality('ultra'); await sleep(600);
      H.startFree({ seed: 20261028, size: 9, timeOfDay: 10, weather: 'clear' }); H.setAutoCycle(false); H.autoPlaceAll(12); await sleep(700);
      out.play = { frame: H.renderInfo().frame, calls: H.stageStats().calls, tris: H.stageStats().triangles, postfx: H.stageStats().postfx, flags: H.stageStats().postfxState?.flags ?? null };
      H.setWeather('snow'); await sleep(520); out.snow = H.sceneGeo();
      H.setWeather('fog'); await sleep(520); out.fog = H.sceneGeo();
      H.setWeather('clear'); H.setTimeOfDay(21.5); await sleep(520); out.night = H.sceneGeo();
      H.setTimeOfDay(10); await sleep(420);
      H.enterPhoto(); await sleep(650); out.photo = { frame: H.renderInfo().frame, hudHidden: document.querySelector('.dio-hud')?.hidden === true, flags: H.stageStats().postfxState?.flags ?? null, insets: H.insets() };
      H.exitPhoto(); await sleep(420); out.afterPhoto = H.getState();
      H.setQuality('smooth'); await sleep(650); out.smooth = { postfx: H.stageStats().postfx, calls: H.stageStats().calls };
      H.setQuality('ultra'); await sleep(600); out.backUltra = { postfx: H.stageStats().postfx, flags: H.stageStats().postfxState?.flags ?? null, frame: H.renderInfo().frame };
      return out;
    })()`, { awaitPromise: true });
    add('3d', '菜单 / 游玩 / 拍照三态取景：vfit=ok、frame.ok、小岛包围盒在安全区内', p3d.menu.vfit === 'ok' && p3d.menu.frame?.ok === true && p3d.play.frame?.ok === true && p3d.photo.frame?.ok === true && p3d.backUltra.frame?.ok === true, `menu=${JSON.stringify(p3d.menu.frame?.bounds)} play=${JSON.stringify(p3d.play.frame?.bounds)} photo=${JSON.stringify(p3d.photo.frame?.bounds)}`);
    add('3d', '画质与后处理：ultra 开 SSAO / Bloom / SMAA（拍照叠加移轴），smooth 全关；游玩 12 件 draw calls ≤ 140', p3d.play.postfx === true && p3d.play.flags?.ssao === true && p3d.play.flags?.bloom === true && p3d.play.flags?.smaa === true && p3d.photo.flags?.dof === true && p3d.photo.hudHidden === true && p3d.smooth.postfx === false && p3d.backUltra.postfx === true && p3d.play.calls <= 140, `play calls=${p3d.play.calls} tris=${p3d.play.tris} flags=${JSON.stringify(p3d.play.flags)} photoFlags=${JSON.stringify(p3d.photo.flags)} smoothPostfx=${p3d.smooth.postfx}`);
    add('3d', '天气与昼夜探针：落雪 / 薄雾粒子 > 0、星空夜 21:30 night ≥ 0.9 且 lightsOn ≥ 0.9；退出拍照恢复游玩', p3d.snow.weather === 'snow' && p3d.snow.weatherPoints > 0 && p3d.fog.weather === 'fog' && p3d.fog.weatherPoints > 0 && p3d.night.night >= 0.9 && p3d.night.lightsOn >= 0.9 && p3d.afterPhoto.photoMode === false && p3d.afterPhoto.phase === 'playing' && p3d.afterPhoto.hudHidden === undefined, `snow=${p3d.snow.weatherPoints} fog=${p3d.fog.weatherPoints} night=${p3d.night.night}/${p3d.night.lightsOn} afterPhoto=${p3d.afterPhoto.phase}/${p3d.afterPhoto.photoMode}`);

    // 4) App 手感：减少动效 / 触感 / 视口 meta / 禁止手势 / 存档 / 分享码
    const feel = await page.evalJson(`(async () => {
      const H = window.__diorama; const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const out = {};
      const meta = document.querySelector('meta[name="viewport"]')?.content ?? '';
      out.meta = meta;
      out.userSelect = getComputedStyle(document.getElementById('app')).userSelect || getComputedStyle(document.getElementById('app')).webkitUserSelect || '';
      out.hasCtx = typeof H.contextLost === 'function';
      let prevented = false; const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.getElementById('app').dispatchEvent(ev); prevented = ev.defaultPrevented; out.ctxPrevented = prevented;
      let gPrevented = false; const ge = new Event('gesturestart', { bubbles: true, cancelable: true }); document.dispatchEvent(ge); gPrevented = ge.defaultPrevented; out.gesturePrevented = gPrevented;
      const before = H.hapticLog().length; H.setHaptics(true);
      H.setWeather('rain'); await sleep(200); H.setWeather('clear'); await sleep(200);
      out.haptics = { before, after: H.hapticLog().length, log: H.hapticLog().slice(-4) };
      out.audio = { unlocked: H.audioUnlocked(), state: H.audioState() };
      out.fsFn = typeof H.enterFullscreen === 'function' && typeof H.fullscreen === 'function';
      H.save(); out.hasSave = H.hasSave();
      const info = H.shareInfo(); out.share = { len: info.code.length, bytes: info.bytes, empty: info.empty };
      out.bests = H.bests();
      out.reduced = H.isReducedMotion();
      return out;
    })()`, { awaitPromise: true });
    add('feel', '视口 meta（viewport-fit=cover + user-scalable=no + maximum-scale=1）/ user-select none / 禁用右键与双指缩放', /viewport-fit=cover/.test(feel.meta) && /user-scalable=no/.test(feel.meta) && /maximum-scale=1/.test(feel.meta) && /none/i.test(feel.userSelect) && feel.ctxPrevented === true && feel.gesturePrevented === true, JSON.stringify({ meta: feel.meta, userSelect: feel.userSelect, ctx: feel.ctxPrevented, gesture: feel.gesturePrevented }));
    add('feel', '触感反馈：交互触发 vibration 记录（雨 / 晴切换写入触感日志）', feel.haptics.after > feel.haptics.before && feel.haptics.log.length > 0, JSON.stringify(feel.haptics));
    add('feel', '音频：首次手势后解锁，BGM / SFX 状态可读；全屏 API 可调用', feel.audio.unlocked === true && !!feel.audio.state && feel.fsFn === true, JSON.stringify(feel.audio));
    add('feel', '存档与分享码：手动存档写入、分享码非空且体积合理（< 2KB）', feel.hasSave === true && feel.share.empty === false && feel.share.len >= 12 && feel.share.bytes > 0 && feel.share.bytes < 2048, JSON.stringify(feel.share));

    // 减少动效偏好：通过 CDP 模拟 prefers-reduced-motion: reduce 并重载
    await page.s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await page.s('Page.reload', {}, undefined, 60000);
    await page.waitFor("window.__diorama && window.__diorama.ready === true && document.getElementById('app')?.dataset.ready === '1'", 60000, 'reload reduced-motion');
    await sleep(700);
    const rm = await page.evalJson("(() => ({ reduced: window.__diorama.isReducedMotion(), phase: window.__diorama.phase(), vfit: document.getElementById('app').dataset.vfit, errors: [...window.__diorama.errors] }))()");
    await page.s('Emulation.setEmulatedMedia', { features: [] });
    add('feel', 'prefers-reduced-motion: reduce：应用识别并进入低动效模式，仍能正常就绪', rm.reduced === true && rm.phase === 'menu' && rm.vfit === 'ok' && rm.errors.length === 0, JSON.stringify(rm));

    const re = await page.evalJson("window.__diorama.errors");
    const pageErrors = [...page.exceptions, ...page.consoleErrors, ...page.logErrors, ...page.loadingFailed, ...page.httpErrors];
    add('errors', '全程零应用错误 / 零控制台错误 / 零网络失败', re.length === 0 && pageErrors.length === 0, `H.errors=${re.length} pageErrors=${pageErrors.length}${pageErrors.length ? ' :: ' + pageErrors.slice(0, 3).join(' | ') : ''}`);

    const ok = checks.every((c) => c.ok);
    const report = { app: 'diorama', version: appVersion, date: stamp, ok, passed: checks.filter((c) => c.ok).length, total: checks.length, viewports: matrix.length, checks };
    mkdirSync(probesDir, { recursive: true });
    writeFileSync(join(probesDir, `${stamp}-diorama-adapt.json`), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[diorama-adapt] ${ok ? 'PASS' : 'FAIL'} ${report.passed}/${report.total} → docs/probes/${stamp}-diorama-adapt.json`);
    if (!ok) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile).catch(() => {});
  }
}

main().catch((err) => {
  console.error('[diorama-adapt] fatal:', err?.stack ?? err);
  process.exit(1);
});