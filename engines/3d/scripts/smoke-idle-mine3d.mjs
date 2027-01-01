#!/usr/bin/env node
// 0.26.0 旗舰 18 idle-mine3d（放置小矿 / Idle Mine 3D）功能冒烟实测（npm run smoke:idle-mine3d）
// 真实用户路径（无 ?capture=1）：boot → 主菜单点主题卡 / 模式卡 → 设置切英文再切回 → 真实点击「开始挖矿」→ 真实 Pointer 敲矿脉 →
//   点击升级卡购买 → HUD 暂停钮 → 继续 → 自动收工结算 → 结算 DOM → 返回菜单 → 矿潮冲刺 → 每日矿脉 → 刷新后存档仍在。
// 产出：docs/probes/<date>-idle-mine3d-smoke.json
// 用法：node scripts/smoke-idle-mine3d.mjs [--no-build] [--timeout-ms=240000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 240000;
const appDir = join(root, 'apps', 'idle-mine3d');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[idle-mine3d-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};
const SNAP = 'window.__idleMine3d.snapshot()';
const LEAK_RE = '/\\b(menu|hud|mode|theme|up|pause|settings|offline|result|toast|common|brand|star|quality|a11y|hint|boot|error)\\.[a-zA-Z]{2,}/';

async function main() {
  if (!noBuild) {
    console.log('[idle-mine3d-smoke] vite build apps/idle-mine3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/idle-mine3d/dist');
  const swAssets = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  const assetList = Array.isArray(swAssets) ? swAssets : Object.keys(swAssets.assets ?? swAssets);
  add('dist', 'sw-assets.json 含 22 个 GLB / 19 段音频 / 12 张贴图 / 4 图标 / 2 启动屏（59 条）', assetList.length >= 59 && assetList.filter((a) => /\.glb$/.test(a)).length === 22 && assetList.filter((a) => /assets\/audio\/.*\.(mp3|ogg|wav)$/.test(a)).length === 19 && assetList.some((a) => a.endsWith('tex-idlemine-cave-crystal.jpg')), `entries=${assetList.length} glb=${assetList.filter((a) => /\.glb$/.test(a)).length} audio=${assetList.filter((a) => /\.(mp3|ogg|wav)$/.test(a)).length}`);

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-idle-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[idle-mine3d-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?nosw=1&governor=0`);
    const tNav = Date.now();
    await page.waitFor("window.__idleMine3d && window.__idleMine3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(1600);
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(250);

    // 1) boot / 主菜单
    const boot = await page.evalJson(`(() => { const H = window.__idleMine3d; const s = H.snapshot(); const app = document.getElementById('app'); const st = s.stats || {}; const sg = s.stage || {}; return { version: H.version, screen: s.screen, phase: s.phase, appPhase: app.dataset.phase, quality: st.quality, dpr: st.dpr, calls: st.calls, triangles: st.triangles, textures: st.textures, props: st.props, lights: st.lights, env: sg.env ?? null, flags: sg.postfxState?.flags ?? sg.flags ?? null, postfx: sg.postfx ?? st.postfx, canvas: document.querySelectorAll('#app canvas').length, themes: document.querySelectorAll('.im-menu [data-act=\"pick-theme\"]').length, modes: document.querySelectorAll('.im-menu [data-act=\"pick-mode\"]').length, cta: !!document.querySelector('.im-menu [data-act=\"start\"]'), brand: document.querySelector('.im-brand-title')?.textContent?.trim() ?? '', wl: s.wl?.active ?? null, errors: [...H.errors], leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    add('boot', '启动就绪：主菜单 / ultra + SSAO·Bloom·SMAA / DPR 2 / 单 canvas / 3 模式 · 3 主题卡 · 开始 CTA / 零报错 / 无 i18n 泄漏 / 白标默认关', boot.version === appVersion && boot.screen === 'menu' && boot.phase === 'menu' && boot.quality === 'ultra' && boot.dpr === 2 && boot.flags?.ssao === true && boot.flags?.bloom === true && boot.flags?.smaa === true && boot.canvas === 1 && boot.themes === 3 && boot.modes === 3 && boot.cta === true && boot.brand === '放置小矿' && boot.wl === false && boot.errors.length === 0 && boot.leak === false, JSON.stringify({ q: boot.quality, dpr: boot.dpr, calls: boot.calls, tris: boot.triangles, tex: boot.textures, props: boot.props, lights: boot.lights, env: boot.env, brand: boot.brand, themes: boot.themes, modes: boot.modes }));

    // 2) 点击主题卡 · 模式卡 · 设置切语言
    await page.evaluate("document.querySelector('.im-menu [data-act=\"pick-theme\"][data-theme=\"gold\"]')?.click()");
    await sleep(1600);
    const picked = await page.evalJson(`(() => { const H = window.__idleMine3d; const s = H.snapshot(); const app = document.getElementById('app'); return { theme: s.theme, menuTheme: s.menuTheme, appTheme: app.dataset.theme, sceneTheme: s.scene?.theme, cardActive: document.querySelector('.im-theme-card[data-theme=\"gold\"]')?.getAttribute('aria-pressed') }; })()`);
    await page.evaluate("document.querySelector('.im-menu [data-act=\"pick-mode\"][data-mode=\"rush\"]')?.click()");
    await sleep(500);
    const modePick = await page.evalJson(`(() => { const H = window.__idleMine3d; const s = H.snapshot(); return { menuMode: s.menuMode, appMode: document.getElementById('app').dataset.mode, pressed: document.querySelector('.im-mode-card[data-mode=\"rush\"]')?.getAttribute('aria-pressed') }; })()`);
    await page.evaluate("document.querySelector('.im-menu [data-act=\"pick-mode\"][data-mode=\"mine\"]')?.click()");
    await sleep(400);
    await page.evaluate("document.querySelector('.im-top-actions [data-act=\"settings\"]')?.click()");
    await sleep(420);
    const modal1 = await page.evaluate("document.querySelector('.im-modal[data-modal=\"settings\"]:not([hidden])') !== null");
    await page.evaluate("document.querySelector('[data-modal=\"settings\"] [data-act=\"set-lang\"][data-value=\"en\"]')?.click()");
    await sleep(420);
    const en = await page.evalJson(`(() => { const H = window.__idleMine3d; const s = H.snapshot(); return { lang: s.options.lang, htmlLang: document.documentElement.lang, cta: document.querySelector('.im-menu [data-act=\"start\"]')?.textContent?.trim() ?? '', title: document.querySelector('.im-brand-title')?.textContent?.trim() ?? '', leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    await page.evaluate("document.querySelector('[data-modal=\"settings\"] [data-act=\"set-lang\"][data-value=\"zh\"]')?.click()");
    await sleep(360);
    await page.evaluate("document.querySelector('[data-modal=\"settings\"] [data-act=\"close-modal\"]')?.click()");
    await sleep(300);
    const zh = await page.evalJson(`(() => { const s = window.__idleMine3d.snapshot(); return { lang: s.options.lang, modalClosed: document.querySelector('.im-modal[data-modal=\"settings\"]')?.hidden === true, cta: document.querySelector('.im-menu [data-act=\"start\"]')?.textContent?.trim() ?? '' }; })()`);
    add('menu', '真实点击：主题卡「落日金峡谷」生效（app/scene/卡片同步）· 模式卡「矿潮冲刺」/「经典放置」切换 · 设置弹层切英文再切回中文（标题与开始按钮随语言切换）', picked.theme === 'gold' && picked.menuTheme === 'gold' && picked.appTheme === 'gold' && picked.sceneTheme === 'gold' && picked.cardActive === 'true' && modePick.menuMode === 'rush' && modePick.appMode === 'rush' && modePick.pressed === 'true' && modal1 === true && en.lang === 'en' && en.htmlLang === 'en' && en.title === 'Idle Mine' && /Start/i.test(en.cta) && en.leak === false && zh.lang === 'zh' && zh.modalClosed === true && zh.cta.includes('开始'), JSON.stringify({ picked, modePick, modal1, en, zh }));

    // 3) 真实点击开始（经典放置 · 落日金峡谷）
    await page.evaluate("document.querySelector('.im-menu [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.screen === 'play'`, 15000, 'play screen');
    const startInfo = await page.evalJson(`(() => { const H = window.__idleMine3d; const s = H.snapshot(); const st = s.stats || {}; const sg = s.stage || {}; return { screen: s.screen, phase: s.phase, mode: s.mode, theme: s.theme, appPhase: document.getElementById('app').dataset.phase, quality: st.quality, dpr: st.dpr, calls: st.calls, triangles: st.triangles, textures: st.textures, props: st.props, lights: st.lights, flags: sg.postfxState?.flags ?? sg.flags ?? null, upCards: document.querySelectorAll('.im-play .im-up').length, tapZone: !!document.querySelector('.im-play [data-tap-zone]'), hudOre: document.querySelector('[data-hud-ore]')?.textContent?.trim() ?? '', depth: s.depth }; })()`);
    add('play-start', '真实点击「开始挖矿」→ 进入游玩（经典放置 / 落日金峡谷 / ultra 后处理 / 4 张升级卡 + 点击区可见 / 5 灯 / 布景与贴图加载）', startInfo.screen === 'play' && startInfo.phase === 'playing' && startInfo.appPhase === 'playing' && startInfo.mode === 'mine' && startInfo.theme === 'gold' && startInfo.quality === 'ultra' && startInfo.triangles > 25000 && startInfo.props >= 24 && startInfo.lights === 5 && startInfo.flags?.ssao === true && startInfo.flags?.bloom === true && startInfo.flags?.smaa === true && startInfo.upCards === 4 && startInfo.tapZone === true && startInfo.depth === 1, JSON.stringify(startInfo));

    // 4) 真实 Pointer 敲矿脉 70 次 + 点击升级卡购买矿镐
    const tapRes = await page.evaluate("(() => { const z = document.querySelector('.im-play [data-tap-zone]'); if (!z) return { ok: false }; for (let i = 0; i < 70; i += 1) { z.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 100 + i, pointerType: 'touch', isPrimary: true, clientX: 195, clientY: 430 })); z.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 100 + i, pointerType: 'touch', isPrimary: true, clientX: 195, clientY: 430 })); } return { ok: true }; })()");
    await sleep(350);
    const afterTap = await page.evalJson(`(() => { const s = window.__idleMine3d.snapshot(); const before = document.querySelector('.im-up[data-up=\"pick\"]')?.getAttribute('data-affordable'); return { clicks: s.clicks, ore: s.ore, depth: s.depth, before, hudOre: document.querySelector('[data-hud-ore]')?.textContent?.trim() ?? '', floats: document.querySelectorAll('.im-float-layer .im-float').length }; })()`);
    await page.evaluate("document.querySelector('.im-up[data-up=\"pick\"]')?.click()");
    await sleep(400);
    const afterBuy = await page.evalJson(`(() => { const s = window.__idleMine3d.snapshot(); return { pick: s.upgrades?.pick ?? 0, lvText: document.querySelector('[data-up-lv=\"pick\"]')?.textContent?.trim() ?? '', ore: s.ore }; })()`);
    add('tap-buy', '真实 Pointer 敲矿脉 70 次：clicks=70 / 矿石入账 / HUD 同步 / 升级卡进入可买高亮 · 点击「精钢矿镐」升级卡：pick Lv.1（DOM Lv 文本同步）', tapRes.ok === true && afterTap.clicks === 70 && afterTap.ore > 0 && afterTap.before === 'true' && afterTap.hudOre !== '0' && afterBuy.pick === 1 && /Lv\.?\s*1/.test(afterBuy.lvText), JSON.stringify({ afterTap, afterBuy }));

    // 5) HUD 暂停钮 → 暂停 → 继续
    await page.evaluate("document.querySelector('.im-pause-btn')?.click()");
    await sleep(520);
    const paused = await page.evalJson(`(() => { const s = window.__idleMine3d.snapshot(); const m = document.querySelector('.im-modal[data-modal=\"pause\"]'); return { phase: s.phase, modal: s.modal, modalOpen: m && !m.hidden, acts: [...(m?.querySelectorAll('[data-act]') ?? [])].map((b) => b.dataset.act).join(','), elapsed: s.elapsed }; })()`);
    await sleep(650);
    const paused2 = await page.evalJson(`(() => { const s = window.__idleMine3d.snapshot(); return { elapsed: s.elapsed, phase: s.phase }; })()`);
    await page.evaluate("document.querySelector('.im-modal[data-modal=\"pause\"] [data-act=\"resume\"]')?.click()");
    await sleep(620);
    const resumed = await page.evalJson(`(() => { const s = window.__idleMine3d.snapshot(); return { phase: s.phase, modal: s.modal, modalHidden: document.querySelector('.im-modal[data-modal=\"pause\"]')?.hidden === true, elapsed: s.elapsed }; })()`);
    add('pause', '真实点击 HUD 暂停钮 → 暂停弹层（继续 / 重开 / 设置 / 退出结算）· 暂停期间游玩计时冻结 · 点击「继续」回到游玩且计时恢复', paused.phase === 'paused' && paused.modal === 'pause' && paused.modalOpen === true && paused.acts.includes('resume') && paused.acts.includes('restart') && paused.acts.includes('open-settings') && paused.acts.includes('quit') && Math.abs(paused2.elapsed - paused.elapsed) < 0.001 && resumed.phase === 'playing' && resumed.modal === null && resumed.modalHidden === true && resumed.elapsed > paused.elapsed, JSON.stringify({ paused, paused2, resumed }));

    // 6) 自动收工 → 结算 DOM
    await sleep(400);
    const fin = await page.evalJson(`(() => { const H = window.__idleMine3d; const s = H.autoFinish(45); const el = document.querySelector('.im-result'); const r = s.result || {}; return { screen: s.screen, phase: s.phase, result: r, litStars: el?.querySelectorAll('.im-star[data-on=\"1\"]').length ?? 0, title: document.querySelector('[data-res-title]')?.textContent?.trim() ?? '', kicker: document.querySelector('[data-res-kicker]')?.textContent?.trim() ?? '', acts: [...(el?.querySelectorAll('[data-res-actions] [data-act]') ?? [])].map((b) => b.dataset.act).join(','), save: s.save, leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    add('result-mine', '自动收工 → 结算：经典放置 / 落日金峡谷 / 深度与总矿石 > 0 / 星级 0–3 与点亮相符 / 结算 DOM 标题与行数据 / 动作含 again·next·menu / 存档写入（bestDepth ≥ 1 · plays ≥ 1）/ 无 i18n 泄漏', fin.screen === 'result' && fin.phase === 'result' && fin.result?.mode === 'mine' && fin.result?.theme === 'gold' && fin.result?.depth >= 1 && fin.result?.totalOre > 0 && fin.result?.stars >= 0 && fin.result?.stars <= 3 && fin.litStars === fin.result?.stars && fin.title.length > 0 && fin.kicker.length > 0 && fin.acts.includes('again') && fin.acts.includes('next') && fin.acts.includes('menu') && fin.save?.bestDepth >= 1 && fin.save?.plays >= 1 && fin.leak === false, JSON.stringify({ screen: fin.screen, r: fin.result, litStars: fin.litStars, title: fin.title, acts: fin.acts, save: fin.save }));

    // 7) 真实点击「返回主菜单」→ 最佳层数显示在记录条
    await page.evaluate("document.querySelector('.im-result [data-res-actions] [data-act=\"menu\"]')?.click()");
    await page.waitFor(`${SNAP}.screen === 'menu'`, 9000, 'back to menu');
    await sleep(900);
    const menu2 = await page.evalJson(`(() => { const H = window.__idleMine3d; const s = H.snapshot(); const recs = [...document.querySelectorAll('.im-records .im-record-v')].map((e) => e.textContent.trim()); return { screen: s.screen, recs, save: s.save, hasProgress: s.save?.hasProgress, leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    add('menu-save', '真实点击「返回主菜单」→ 主菜单记录条显示最佳层数（非「尚无纪录」）/ 存档同步 / 无 i18n 泄漏', menu2.screen === 'menu' && menu2.recs[0] !== '尚无纪录' && /层/.test(menu2.recs[0]) && menu2.save?.bestDepth >= 1 && menu2.save?.plays >= 1 && menu2.leak === false, JSON.stringify(menu2));

    // 8) 矿潮冲刺（真实点击模式卡 + 开始 + 自动完赛）
    await page.evaluate("document.querySelector('.im-menu [data-act=\"pick-mode\"][data-mode=\"rush\"]')?.click()");
    await sleep(700);
    await page.evaluate("document.querySelector('.im-menu [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.screen === 'play'`, 15000, 'rush play');
    await sleep(500);
    const rushStart = await page.evalJson(`(() => { const s = window.__idleMine3d.snapshot(); return { mode: s.mode, theme: s.theme, timeLeft: s.timeLeft, timerShown: !document.querySelector('[data-hud-time-wrap]')?.hidden }; })()`);
    const rushFin = await page.evalJson(`(() => { const H = window.__idleMine3d; const s = H.autoFinish(75); const r = s.result || {}; return { screen: s.screen, r, save: s.save, kicker: document.querySelector('[data-res-kicker]')?.textContent?.trim() ?? '' }; })()`);
    add('rush', '矿潮冲刺：真实点击模式卡 + 开始 → 60 秒倒计时显示（落日金峡谷）→ 托管 75 秒完赛结算（mode=rush · 总矿石 > 0 · 星级 1–3 · 存档 rushBest/rushStars 写入）', rushStart.mode === 'rush' && rushStart.theme === 'gold' && rushStart.timeLeft > 50 && rushStart.timeLeft <= 60 && rushStart.timerShown === true && rushFin.screen === 'result' && rushFin.r?.mode === 'rush' && rushFin.r?.theme === 'gold' && rushFin.r?.totalOre > 0 && rushFin.r?.stars >= 1 && rushFin.r?.stars <= 3 && rushFin.save?.rushBest >= rushFin.r?.totalOre && rushFin.save?.rushStars === rushFin.r?.stars, JSON.stringify({ rushStart, r: rushFin.r, save: rushFin.save, kicker: rushFin.kicker }));

    // 9) 每日矿脉（真实点击菜单 → 每日矿脉 → 开始）
    await page.evaluate("document.querySelector('[data-res-actions] [data-act=\"menu\"]')?.click()");
    await page.waitFor(`${SNAP}.screen === 'menu'`, 9000, 'menu after rush');
    await sleep(700);
    await page.evaluate("document.querySelector('.im-menu [data-act=\"pick-mode\"][data-mode=\"daily\"]')?.click()");
    await sleep(1600);
    const dailyMenu = await page.evalJson(`(() => { const s = window.__idleMine3d.snapshot(); const app = document.getElementById('app'); return { menuMode: s.menuMode, theme: s.theme, appTheme: app.dataset.theme, cardOn: document.querySelector('.im-theme-card[data-theme=\"' + s.theme + '\"]')?.getAttribute('aria-pressed') === 'true', locked: document.querySelectorAll('.im-theme-card:disabled').length }; })()`);
    await page.evaluate("document.querySelector('.im-menu [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.screen === 'play'`, 15000, 'daily play');
    await sleep(500);
    const dailyStart = await page.evalJson(`(() => { const s = window.__idleMine3d.snapshot(); return { mode: s.mode, theme: s.theme, timeLeft: s.timeLeft }; })()`);
    const dailyFin = await page.evalJson(`(() => { const H = window.__idleMine3d; const s = H.autoFinish(85); const r = s.result || {}; return { screen: s.screen, r, save: s.save, kicker: document.querySelector('[data-res-kicker]')?.textContent?.trim() ?? '' }; })()`);
    add('daily', '每日矿脉：真实点击菜单「每日矿脉」→ 主题锁定为今日确定性主题（卡片高亮 · 主题卡锁定）→ 开始（75 秒倒计时）→ 完赛结算（mode=daily · 存档 dailyDate/dailyBest/dailyStars 写入）', dailyMenu.menuMode === 'daily' && dailyMenu.theme === dailyMenu.appTheme && dailyMenu.cardOn === true && dailyMenu.locked >= 1 && dailyStart.mode === 'daily' && dailyStart.theme === dailyMenu.theme && dailyStart.timeLeft > 65 && dailyStart.timeLeft <= 75 && dailyFin.screen === 'result' && dailyFin.r?.mode === 'daily' && dailyFin.r?.theme === dailyStart.theme && dailyFin.r?.totalOre > 0 && dailyFin.r?.stars >= 1 && dailyFin.save?.dailyDate?.length === 10 && dailyFin.save?.dailyBest === dailyFin.r?.totalOre && dailyFin.save?.dailyStars === dailyFin.r?.stars, JSON.stringify({ dailyMenu, dailyStart, r: dailyFin.r, save: dailyFin.save, kicker: dailyFin.kicker }));

    // 10) 刷新页面 → 存档仍在、回到主菜单
    await page.s(`Page.reload`, {}, undefined, 60000);
    await page.waitFor("window.__idleMine3d && window.__idleMine3d.ready === true && document.getElementById('app')?.dataset.phase === 'menu'", 90000, 'reload menu');
    await sleep(1400);
    const reloaded = await page.evalJson(`(() => { const H = window.__idleMine3d; const s = H.snapshot(); const recs = [...document.querySelectorAll('.im-records .im-record-v')].map((e) => e.textContent.trim()); return { screen: s.screen, save: s.save, recs, errors: [...H.errors] }; })()`);
    add('persist', '刷新页面后：存档保留（bestDepth ≥ 1 / plays ≥ 1 / rushBest > 0 / dailyDate 10 位）· 主菜单记录条四项均非「尚无纪录」· 零应用错误', reloaded.screen === 'menu' && reloaded.save?.bestDepth >= 1 && reloaded.save?.plays >= 1 && reloaded.save?.rushBest > 0 && reloaded.save?.dailyDate?.length === 10 && reloaded.recs.length === 4 && reloaded.recs.every((r) => r !== '尚无纪录') && reloaded.errors.length === 0, JSON.stringify(reloaded));

    add('runtime', '全程零未捕获异常 / 零 console error / 零 HTTP 错误 / 零日志错误', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.httpErrors.length === 0 && page.logErrors.length === 0, JSON.stringify({ exceptions: page.exceptions.slice(0, 2), consoleErrors: page.consoleErrors.slice(0, 2), http: page.httpErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const stage = { calls: startInfo.calls, triangles: startInfo.triangles, textures: startInfo.textures, quality: startInfo.quality, dpr: startInfo.dpr, postfx: startInfo.flags, theme: 'gold' };
    const report = { generatedAt: new Date().toISOString(), suite: 'idle-mine3d-smoke', version: appVersion, loadMs, stage, ok: failed === 0, passed, total: checks.length, checks };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-idle-mine3d-smoke.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[idle-mine3d-smoke] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[idle-mine3d-smoke] FATAL', error?.stack ?? error);
  process.exit(2);
});
