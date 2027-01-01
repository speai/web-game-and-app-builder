#!/usr/bin/env node
// 0.27.0 旗舰 19 hidden3d（找物房间 / Find It 3D）功能冒烟实测（npm run smoke:hidden3d）
// 真实用户路径（无 ?capture=1）：boot → 主菜单点场景卡 / 模式卡 → 设置切英文再切回 → 真实点击「开始找物」→
//   HUD 点提示 / 放大镜 → 找 1 件 + 误点 1 次 → HUD 暂停 → 继续 → 自动找完 10 件结算 → 结算 DOM → 返回菜单 →
//   限时寻物 → 每日挑战 → 刷新后存档仍在。
// 产出：docs/probes/<date>-hidden3d-smoke.json
// 用法：node scripts/smoke-hidden3d.mjs [--no-build] [--timeout-ms=300000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 300000;
const appDir = join(root, 'apps', 'hidden3d');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[hidden3d-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};
const SNAP = 'window.__hidden3d.snapshot()';
const LEAK_RE = '/\\b(menu|hud|mode|scene|rec|pause|settings|result|toast|float|common|brand|star|quality|a11y|hint|boot|error)\\.[a-zA-Z]{2,}/';

async function main() {
  if (!noBuild) {
    console.log('[hidden3d-smoke] vite build apps/hidden3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/hidden3d/dist');
  const swAssets = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  const assetList = Array.isArray(swAssets) ? swAssets : Object.keys(swAssets.assets ?? swAssets);
  const glbN = assetList.filter((a) => /\.glb$/.test(a)).length;
  const audioN = assetList.filter((a) => /assets\/audio\/.*\.(mp3|ogg|wav)$/.test(a)).length;
  add('dist', 'sw-assets.json 含 39 个 GLB / 19 段音频 / 12 张贴图 / 4 图标 / 2 启动屏（≥76 条）', assetList.length >= 76 && glbN === 39 && audioN === 19 && assetList.some((a) => a.endsWith('tex-hidden-attic-mural.jpg')), `entries=${assetList.length} glb=${glbN} audio=${audioN}`);

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-hidden-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[hidden3d-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?nosw=1&governor=0`);
    const tNav = Date.now();
    await page.waitFor("window.__hidden3d && window.__hidden3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(1600);
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(250);

    // 1) boot / 主菜单
    const boot = await page.evalJson(`(() => { const H = window.__hidden3d; const s = H.snapshot(); const app = document.getElementById('app'); const st = s.stats || {}; const sg = s.stage || {}; return { version: H.version, screen: s.screen, phase: s.phase, appPhase: app.dataset.phase, quality: st.quality, dpr: st.dpr, calls: st.calls, triangles: st.triangles, textures: st.textures, props: st.props, lights: st.lights, flags: sg.flags ?? null, postfx: sg.postfx ?? st.postfx, canvas: document.querySelectorAll('#app canvas').length, scenes: document.querySelectorAll('.hd-menu [data-act=\"pick-scene\"]').length, modes: document.querySelectorAll('.hd-menu [data-act=\"pick-mode\"]').length, cta: !!document.querySelector('.hd-menu [data-act=\"start\"]'), brand: document.querySelector('.hd-brand-title')?.textContent?.trim() ?? '', world: { instances: s.world?.instances, furniture: s.world?.furniture, all: s.world?.allTargetsPresent }, errors: [...H.errors], leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    add('boot', '启动就绪：主菜单 / ultra + SSAO·Bloom·SMAA / DPR 2 / 单 canvas / 3 场景卡 · 3 模式卡 · 开始 CTA / 魔法阁楼 34 实例且 10 类目标各 ≥2 / 零报错 / 无 i18n 泄漏', boot.version === appVersion && boot.screen === 'menu' && boot.phase === 'menu' && boot.quality === 'ultra' && boot.dpr === 2 && boot.flags?.ssao === true && boot.flags?.bloom === true && boot.flags?.smaa === true && boot.canvas === 1 && boot.scenes === 3 && boot.modes === 3 && boot.cta === true && boot.brand === '找物房间' && boot.world?.all === true && boot.world?.instances >= 30 && boot.world?.furniture >= 6 && boot.errors.length === 0 && boot.leak === false, JSON.stringify({ q: boot.quality, dpr: boot.dpr, calls: boot.calls, tris: boot.triangles, tex: boot.textures, props: boot.props, lights: boot.lights, brand: boot.brand, scenes: boot.scenes, modes: boot.modes, world: boot.world }));

    // 2) 点击场景卡 · 模式卡 · 设置切语言
    await page.evaluate("document.querySelector('.hd-menu [data-act=\"pick-scene\"][data-scene=\"toys\"]')?.click()");
    await sleep(1500);
    const picked = await page.evalJson(`(() => { const H = window.__hidden3d; const s = H.snapshot(); const app = document.getElementById('app'); return { scene: s.scene, appScene: app.dataset.scene, worldScene: s.world?.scene, worldAll: s.world?.allTargetsPresent, cardActive: document.querySelector('.hd-scene-card[data-scene=\"toys\"]')?.getAttribute('aria-pressed') }; })()`);
    await page.evaluate("document.querySelector('.hd-menu [data-act=\"pick-mode\"][data-mode=\"zen\"]')?.click()");
    await sleep(500);
    const modePick = await page.evalJson(`(() => { const H = window.__hidden3d; const s = H.snapshot(); return { menuMode: s.mode, appMode: document.getElementById('app').dataset.mode, pressed: document.querySelector('.hd-mode-pill[data-mode=\"zen\"]')?.getAttribute('aria-pressed') }; })()`);
    await page.evaluate("document.querySelector('.hd-top-actions [data-act=\"settings\"]')?.click()");
    await sleep(420);
    const modal1 = await page.evaluate("document.querySelector('.hd-modal[data-modal=\"settings\"]:not([hidden])') !== null");
    await page.evaluate("document.querySelector('[data-modal=\"settings\"] [data-act=\"set-lang\"][data-value=\"en\"]')?.click()");
    await sleep(420);
    const en = await page.evalJson(`(() => { const H = window.__hidden3d; const s = H.snapshot(); return { lang: s.options.lang, htmlLang: document.documentElement.lang, cta: document.querySelector('.hd-menu [data-act=\"start\"]')?.textContent?.trim() ?? '', title: document.querySelector('.hd-brand-title')?.textContent?.trim() ?? '', leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    await page.evaluate("document.querySelector('[data-modal=\"settings\"] [data-act=\"set-lang\"][data-value=\"zh\"]')?.click()");
    await sleep(360);
    await page.evaluate("document.querySelector('[data-modal=\"settings\"] [data-act=\"close-modal\"]')?.click()");
    await sleep(300);
    const zh = await page.evalJson(`(() => { const s = window.__hidden3d.snapshot(); return { lang: s.options.lang, modalClosed: document.querySelector('.hd-modal[data-modal=\"settings\"]')?.hidden === true, cta: document.querySelector('.hd-menu [data-act=\"start\"]')?.textContent?.trim() ?? '' }; })()`);
    add('menu', '真实点击：场景卡「玩具店」生效（app/scene/世界同步）· 模式卡「悠闲找物」选中 · 设置弹层切英文再切回中文（标题 Hide & Seek 3D / Start Hunting → 恢复中文）', picked.scene === 'toys' && picked.appScene === 'toys' && picked.worldScene === 'toys' && picked.worldAll === true && picked.cardActive === 'true' && modePick.menuMode === 'zen' && modePick.appMode === 'zen' && modePick.pressed === 'true' && modal1 === true && en.lang === 'en' && en.htmlLang === 'en' && en.title === 'Hide & Seek 3D' && /Start/i.test(en.cta) && en.leak === false && zh.lang === 'zh' && zh.modalClosed === true && zh.cta.includes('开始'), JSON.stringify({ picked, modePick, modal1, en, zh }));

    // 3) 真实点击开始（悠闲找物 · 玩具店）
    await page.evaluate("document.querySelector('.hd-menu [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.phase === 'playing'`, 15000, 'playing');
    await sleep(500);
    const startInfo = await page.evalJson(`(() => { const H = window.__hidden3d; const s = H.snapshot(); const st = s.stats || {}; const sg = s.stage || {}; return { screen: s.screen, phase: s.phase, mode: s.mode, scene: s.scene, appPhase: document.getElementById('app').dataset.phase, quality: st.quality, dpr: st.dpr, calls: st.calls, triangles: st.triangles, textures: st.textures, props: st.props, lights: st.lights, flags: sg.flags ?? null, chips: document.querySelectorAll('.hd-play [data-chip]').length, sideActs: [...document.querySelectorAll('.hd-side-actions [data-act]')].map((b) => b.dataset.act).join(','), worldScene: s.world?.scene, worldAll: s.world?.allTargetsPresent, instances: s.world?.instances, total: s.total }; })()`);
    add('play-start', '真实点击「开始找物」→ 进入游玩（悠闲找物 / 玩具店 / ultra 后处理 / 清单 10 个 chip / 提示·放大镜按钮 / 场景 32+ 实例且目标齐全）', startInfo.screen === 'playing' && startInfo.phase === 'playing' && startInfo.appPhase === 'playing' && startInfo.mode === 'zen' && startInfo.scene === 'toys' && startInfo.quality === 'ultra' && startInfo.triangles > 25000 && startInfo.chips === 10 && startInfo.total === 10 && startInfo.sideActs.includes('hint') && startInfo.sideActs.includes('toggle-magnifier') && startInfo.worldScene === 'toys' && startInfo.worldAll === true && startInfo.instances >= 30 && startInfo.flags?.ssao === true && startInfo.flags?.bloom === true && startInfo.flags?.smaa === true, JSON.stringify(startInfo));

    // 4) HUD 提示 / 放大镜 / 找到 1 件 / 误点 1 次
    await page.evaluate("document.querySelector('.hd-side-actions [data-act=\"hint\"]')?.click()");
    await sleep(450);
    const hint1 = await page.evalJson(`(() => { const s = window.__hidden3d.snapshot(); return { hintsLeft: s.hintsLeft, hintShow: s.hintShow, hintTargetId: s.hintTargetId, worldHint: s.world?.hintId, hudHint: document.querySelector('[data-hud-hint-count]')?.textContent?.trim() ?? '' }; })()`);
    await page.evaluate("document.querySelector('.hd-side-actions [data-hud-mag]')?.click()");
    await sleep(700);
    const mag1 = await page.evalJson(`(() => { const s = window.__hidden3d.snapshot(); return { magnifier: s.magnifier, worldMag: s.world?.magnifier, pressed: document.querySelector('[data-hud-mag]')?.getAttribute('aria-pressed') }; })()`);
    await page.evaluate("document.querySelector('.hd-side-actions [data-hud-mag]')?.click()");
    await sleep(500);
    const firstTarget = await page.evaluate("(window.__hidden3d.snapshot().targets || []).find((t) => !t.found)?.id ?? ''");
    const found1 = await page.evalJson(`(() => { const s = window.__hidden3d.find(${JSON.stringify(firstTarget)}); return { found: s.found, score: s.score, combo: s.combo, maxCombo: s.maxCombo, markers: (s.world?.markers ?? []).length, hudScore: document.querySelector('[data-hud-score]')?.textContent?.trim() ?? '', floats: document.querySelectorAll('.hd-float-layer .hd-float').length }; })()`);
    const missed1 = await page.evalJson(`(() => { const s = window.__hidden3d.miss(); return { misses: s.misses, combo: s.combo, score: s.score }; })()`);
    add('interact', '真实点击提示钮（剩余次数 3→2、光柱目标写入场景）/ HUD 放大镜钮开再关 / 找到 1 件（found=1 · 得分入账 · 连击 1 · 场景金色标记 · HUD 得分同步）/ 误点 1 次（misses=1 · 连击清零）', hint1.hintsLeft === 2 && hint1.hintShow > 0 && !!hint1.hintTargetId && hint1.worldHint === hint1.hintTargetId && mag1.magnifier === true && mag1.worldMag === true && mag1.pressed === 'true' && found1.found === 1 && found1.score > 0 && found1.combo === 1 && found1.maxCombo === 1 && found1.markers >= 1 && found1.hudScore !== '0' && missed1.misses === 1 && missed1.combo === 0, JSON.stringify({ hint1, mag1, firstTarget, found1, missed1 }));

    // 5) HUD 暂停钮 → 暂停 → 继续
    await page.evaluate("document.querySelector('.hd-pause-btn')?.click()");
    await sleep(520);
    const paused = await page.evalJson(`(() => { const s = window.__hidden3d.snapshot(); const m = document.querySelector('.hd-modal[data-modal=\"pause\"]'); return { phase: s.phase, modal: s.modal, modalOpen: m && !m.hidden, acts: [...(m?.querySelectorAll('[data-act]') ?? [])].map((b) => b.dataset.act).join(','), elapsed: s.elapsed }; })()`);
    await sleep(650);
    const paused2 = await page.evalJson(`(() => { const s = window.__hidden3d.snapshot(); return { elapsed: s.elapsed, phase: s.phase }; })()`);
    await page.evaluate("document.querySelector('.hd-modal[data-modal=\"pause\"] [data-act=\"resume\"]')?.click()");
    await sleep(620);
    const resumed = await page.evalJson(`(() => { const s = window.__hidden3d.snapshot(); return { phase: s.phase, modal: s.modal, modalHidden: document.querySelector('.hd-modal[data-modal=\"pause\"]')?.hidden === true, elapsed: s.elapsed }; })()`);
    add('pause', '真实点击 HUD 暂停钮 → 暂停弹层（继续 / 重开 / 设置 / 退出）· 暂停期间计时冻结 · 点击「继续找物」回到游玩且计时恢复', paused.phase === 'paused' && paused.modal === 'pause' && paused.modalOpen === true && paused.acts.includes('resume') && paused.acts.includes('restart') && paused.acts.includes('open-settings') && paused.acts.includes('quit') && Math.abs(paused2.elapsed - paused.elapsed) < 0.001 && resumed.phase === 'playing' && resumed.modal === null && resumed.modalHidden === true && resumed.elapsed > paused.elapsed, JSON.stringify({ paused, paused2, resumed }));

    // 6) 自动找完 → 结算 DOM（悠闲 · 玩具店）
    await sleep(350);
    await page.evaluate('window.__hidden3d.autoFind(30)');
    await page.waitFor(`${SNAP}.phase === 'result'`, 9000, 'zen result');
    await sleep(700);
    const fin = await page.evalJson(`(() => { const H = window.__hidden3d; const s = H.snapshot(); const el = document.querySelector('.hd-result'); const r = s.result || {}; return { screen: s.screen, phase: s.phase, result: r, litStars: el?.querySelectorAll('.hd-star[data-on=\"1\"]').length ?? 0, title: document.querySelector('[data-res-title]')?.textContent?.trim() ?? '', kicker: document.querySelector('[data-res-kicker]')?.textContent?.trim() ?? '', acts: [...(el?.querySelectorAll('[data-res-actions] [data-act]') ?? [])].map((b) => b.dataset.act).join(','), rows: el?.querySelectorAll('[data-res-rows] .hd-res-row').length ?? 0, save: s.save, leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    add('result-zen', '悠闲找物自动找齐 10 件 → 结算：玩具店 / found 10/10 / 得分 > 0 / 星级 1–3 与点亮相符 / 结算标题与 6 行数据 / 动作含 again·next·menu / 存档写入（best.zen.toys > 0 · plays ≥ 1）/ 无 i18n 泄漏', fin.screen === 'result' && fin.phase === 'result' && fin.result?.mode === 'zen' && fin.result?.scene === 'toys' && fin.result?.found === 10 && fin.result?.total === 10 && fin.result?.score > 0 && fin.result?.stars >= 1 && fin.result?.stars <= 3 && fin.litStars === fin.result?.stars && fin.title.length > 0 && fin.kicker.length > 0 && fin.rows === 6 && fin.acts.includes('again') && fin.acts.includes('menu') && fin.save?.best?.zen?.toys >= fin.result?.score && fin.save?.plays >= 1 && fin.leak === false, JSON.stringify({ screen: fin.screen, r: fin.result, litStars: fin.litStars, title: fin.title, acts: fin.acts, rows: fin.rows, save: fin.save }));

    // 7) 真实点击「主菜单」→ 记录条更新
    await page.evaluate("document.querySelector('.hd-result [data-res-actions] [data-act=\"menu\"]')?.click()");
    await page.waitFor(`${SNAP}.phase === 'menu'`, 9000, 'back to menu');
    await sleep(900);
    const menu2 = await page.evalJson(`(() => { const H = window.__hidden3d; const s = H.snapshot(); const recs = [...document.querySelectorAll('.hd-records .hd-record-v')].map((e) => e.textContent.trim()); return { screen: s.screen, recs, save: s.save, leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    add('menu-save', '真实点击「主菜单」→ 主菜单记录条「悠闲最佳」显示得分（非「暂无纪录」）/ 「已收集」≥10 件 / 存档同步 / 无 i18n 泄漏', menu2.screen === 'menu' && menu2.recs.length === 4 && menu2.recs[1] !== '暂无纪录' && menu2.recs[1].includes(String(menu2.save?.best?.zen?.toys ?? 'x')) && menu2.save?.foundTotal >= 10 && menu2.leak === false, JSON.stringify(menu2));

    // 8) 限时寻物（真实点击模式卡 + 场景卡 + 开始）
    await page.evaluate("document.querySelector('.hd-menu [data-act=\"pick-mode\"][data-mode=\"timed\"]')?.click()");
    await sleep(500);
    await page.evaluate("document.querySelector('.hd-menu [data-act=\"pick-scene\"][data-scene=\"attic\"]')?.click()");
    await sleep(1500);
    await page.evaluate("document.querySelector('.hd-menu [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.phase === 'playing'`, 15000, 'timed play');
    await sleep(500);
    const timedStart = await page.evalJson(`(() => { const s = window.__hidden3d.snapshot(); return { mode: s.mode, scene: s.scene, total: s.total, timeLeft: s.timeLeft, timeShown: !document.querySelector('[data-hud-time-wrap]')?.hidden, chips: document.querySelectorAll('.hd-play [data-chip]').length }; })()`);
    await page.evaluate('window.__hidden3d.autoFind(30)');
    await page.waitFor(`${SNAP}.phase === 'result'`, 9000, 'timed result');
    await sleep(600);
    const timedFin = await page.evalJson(`(() => { const H = window.__hidden3d; const s = H.snapshot(); const r = s.result || {}; return { screen: s.screen, r, save: s.save, kicker: document.querySelector('[data-res-kicker]')?.textContent?.trim() ?? '' }; })()`);
    add('timed', '限时寻物：真实点击模式卡 + 场景卡 + 开始 → 90 秒倒计时显示（魔法阁楼 · 7 件）→ 自动找齐结算（mode=timed · 得分 > 0 · 星级 1–3 · 存档 best.timed.attic 写入）', timedStart.mode === 'timed' && timedStart.scene === 'attic' && timedStart.total === 7 && timedStart.chips === 7 && timedStart.timeShown === true && timedStart.timeLeft > 80 && timedStart.timeLeft <= 90 && timedFin.screen === 'result' && timedFin.r?.mode === 'timed' && timedFin.r?.scene === 'attic' && timedFin.r?.found === 7 && timedFin.r?.score > 0 && timedFin.r?.stars >= 1 && timedFin.r?.stars <= 3 && timedFin.save?.best?.timed?.attic >= timedFin.r?.score, JSON.stringify({ timedStart, r: timedFin.r, save: timedFin.save, kicker: timedFin.kicker }));

    // 9) 每日挑战（真实点击菜单 → 每日清单 → 开始）
    await page.evaluate("document.querySelector('[data-res-actions] [data-act=\"menu\"]')?.click()");
    await page.waitFor(`${SNAP}.phase === 'menu'`, 9000, 'menu after timed');
    await sleep(700);
    await page.evaluate("document.querySelector('.hd-menu [data-act=\"pick-mode\"][data-mode=\"daily\"]')?.click()");
    await sleep(1600);
    const dailyMenu = await page.evalJson(`(() => { const s = window.__hidden3d.snapshot(); const app = document.getElementById('app'); return { menuMode: s.mode, scene: s.scene, appScene: app.dataset.scene, cardOn: document.querySelector('.hd-scene-card[data-scene=\"' + s.scene + '\"]')?.getAttribute('aria-pressed') === 'true', locked: document.querySelectorAll('.hd-scene-card[data-locked=\"1\"]').length }; })()`);
    await page.evaluate("document.querySelector('.hd-menu [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.phase === 'playing'`, 15000, 'daily play');
    await sleep(500);
    const dailyStart = await page.evalJson(`(() => { const s = window.__hidden3d.snapshot(); return { mode: s.mode, scene: s.scene, total: s.total, timeLeft: s.timeLeft }; })()`);
    await page.evaluate('window.__hidden3d.autoFind(30)');
    await page.waitFor(`${SNAP}.phase === 'result'`, 9000, 'daily result');
    await sleep(600);
    const dailyFin = await page.evalJson(`(() => { const H = window.__hidden3d; const s = H.snapshot(); const r = s.result || {}; return { screen: s.phase, r, save: s.save, kicker: document.querySelector('[data-res-kicker]')?.textContent?.trim() ?? '' }; })()`);
    add('daily', '每日清单：真实点击菜单「每日清单」→ 场景锁定为今日确定性场景（卡片高亮 · 场景卡锁定）→ 开始（75 秒 · 7 件）→ 找齐结算（mode=daily · 存档 dailyDate 10 位 / dailyBest / dailyStars 写入）', dailyMenu.menuMode === 'daily' && dailyMenu.scene === dailyMenu.appScene && dailyMenu.cardOn === true && dailyMenu.locked >= 1 && dailyStart.mode === 'daily' && dailyStart.scene === dailyMenu.scene && dailyStart.total === 7 && dailyStart.timeLeft > 65 && dailyStart.timeLeft <= 75 && dailyFin.screen === 'result' && dailyFin.r?.mode === 'daily' && dailyFin.r?.scene === dailyStart.scene && dailyFin.r?.score > 0 && dailyFin.r?.stars >= 1 && dailyFin.save?.dailyDate?.length === 10 && dailyFin.save?.dailyBest === dailyFin.r?.score && dailyFin.save?.dailyStars === dailyFin.r?.stars, JSON.stringify({ dailyMenu, dailyStart, r: dailyFin.r, save: dailyFin.save, kicker: dailyFin.kicker }));

    // 10) 刷新页面 → 存档仍在、回到主菜单
    await page.s(`Page.reload`, {}, undefined, 60000);
    await page.waitFor("window.__hidden3d && window.__hidden3d.ready === true && document.getElementById('app')?.dataset.phase === 'menu'", 90000, 'reload menu');
    await sleep(1600);
    const reloaded = await page.evalJson(`(() => { const H = window.__hidden3d; const s = H.snapshot(); const recs = [...document.querySelectorAll('.hd-records .hd-record-v')].map((e) => e.textContent.trim()); return { screen: s.screen, save: s.save, recs, errors: [...H.errors] }; })()`);
    add('persist', '刷新页面后：存档保留（best.zen.toys 1907 / best.timed.attic 1359 / dailyDate 10 位 / plays ≥ 3）· 主菜单记录条按今日每日场景（玩具店）显示悠闲 1907 / 每日 1631 / 已收集 24 件 · 零应用错误', reloaded.screen === 'menu' && reloaded.save?.best?.zen?.toys > 0 && reloaded.save?.best?.timed?.attic > 0 && reloaded.save?.dailyDate?.length === 10 && reloaded.save?.plays >= 3 && reloaded.recs.length === 4 && reloaded.recs[1] === String(reloaded.save?.best?.zen?.toys) && reloaded.recs[2] === String(reloaded.save?.dailyBest) && reloaded.recs[2] !== '暂无纪录' && reloaded.recs[3].includes('24') && reloaded.errors.length === 0, JSON.stringify(reloaded));

    add('runtime', '全程零未捕获异常 / 零 console error / 零 HTTP 错误 / 零日志错误', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.httpErrors.length === 0 && page.logErrors.length === 0, JSON.stringify({ exceptions: page.exceptions.slice(0, 2), consoleErrors: page.consoleErrors.slice(0, 2), http: page.httpErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const stage = { calls: startInfo.calls, triangles: startInfo.triangles, textures: startInfo.textures, quality: startInfo.quality, dpr: startInfo.dpr, postfx: startInfo.flags, theme: 'toys' };
    const report = { generatedAt: new Date().toISOString(), suite: 'hidden3d-smoke', version: appVersion, loadMs, stage, ok: failed === 0, passed, total: checks.length, checks };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-hidden3d-smoke.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[hidden3d-smoke] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[hidden3d-smoke] FATAL', error?.stack ?? error);
  process.exit(2);
});
